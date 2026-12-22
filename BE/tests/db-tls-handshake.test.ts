import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import pg from "pg";
import { buildRemoteConnection, explainDatabaseError } from "../src/db/tls.js";

/**
 * Regression test for the production failure
 * "[boot] failed to start self-signed certificate in certificate chain".
 *
 * A local endpoint speaks just enough of the PostgreSQL protocol (SSLRequest -> 'S', then TLS).
 * Its certificate chain includes its own root CA, as Supabase's does. The real `pg` client connects
 * with the same options production uses. Verification stays on in every case.
 */

const MARKER = "TLS_HANDSHAKE_VERIFIED";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fb-tls-"));
const f = (name: string) => path.join(dir, name);

function openssl(args: string[]) {
  execFileSync("openssl", args, { cwd: dir, stdio: "ignore" });
}

function errorResponse(message: string): Buffer {
  const body = Buffer.concat([
    Buffer.from("SFATAL\0"),
    Buffer.from("C28000\0"),
    Buffer.from(`M${message}\0`),
    Buffer.from("\0"),
  ]);
  const len = Buffer.alloc(4);
  len.writeInt32BE(body.length + 4);
  return Buffer.concat([Buffer.from("E"), len, body]);
}

let server: net.Server;
let port = 0;
let caPem = "";
let otherCaPem = "";

beforeAll(async () => {
  openssl(["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", f("ca.key"), "-out", f("ca.pem"), "-days", "2", "-subj", "/CN=Flow Board Test Root CA"]);
  openssl(["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", f("other.key"), "-out", f("other.pem"), "-days", "2", "-subj", "/CN=Unrelated Test Root"]);
  openssl(["req", "-newkey", "rsa:2048", "-nodes", "-keyout", f("srv.key"), "-out", f("srv.csr"), "-subj", "/CN=127.0.0.1"]);
  fs.writeFileSync(f("ext.cnf"), "subjectAltName=IP:127.0.0.1,DNS:localhost\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n");
  openssl(["x509", "-req", "-in", f("srv.csr"), "-CA", f("ca.pem"), "-CAkey", f("ca.key"), "-CAcreateserial", "-out", f("srv.pem"), "-days", "2", "-extfile", f("ext.cnf")]);

  const key = fs.readFileSync(f("srv.key"));
  // Leaf first, then the issuing root: the same shape as a chain that ends in a self-signed root.
  const chain = Buffer.concat([fs.readFileSync(f("srv.pem")), fs.readFileSync(f("ca.pem"))]);
  caPem = fs.readFileSync(f("ca.pem"), "utf8");
  otherCaPem = fs.readFileSync(f("other.pem"), "utf8");

  server = net.createServer((sock) => {
    sock.once("data", (buf) => {
      const isSslRequest = buf.length === 8 && buf.readInt32BE(4) === 80877103;
      if (!isSslRequest) return sock.end();
      sock.write("S");
      const tlsSock = new tls.TLSSocket(sock, { isServer: true, key, cert: chain, minVersion: "TLSv1.2" });
      tlsSock.on("error", () => undefined);
      tlsSock.once("data", () => tlsSock.end(errorResponse(MARKER)));
    });
    sock.on("error", () => undefined);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  port = (server.address() as net.AddressInfo).port;
}, 60_000);

afterAll(() => {
  server?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const url = () => `postgres://app_user:not-a-real-password@127.0.0.1:${port}/postgres`;

/** Connects with `pg` and reports whether TLS verification passed (the server then answers with the marker). */
async function connectWith(connectionString: string, ssl: unknown) {
  const client = new pg.Client({ connectionString, ssl: ssl as pg.ClientConfig["ssl"] });
  try {
    await client.connect();
    await client.end().catch(() => undefined);
    return { ok: true as const, code: undefined, message: "" };
  } catch (err) {
    const e = err as { code?: string; message: string };
    return { ok: e.message === MARKER ? true : false, code: e.code, message: e.message };
  } finally {
    await client.end().catch(() => undefined);
  }
}

describe("production TLS failure: regression", () => {
  it("reproduces the production error when the URL's sslmode replaces the explicit CA", async () => {
    // This is the previous code path: explicit ssl with the CA, but the URL carries sslmode=require.
    const result = await connectWith(`${url()}?sslmode=require`, { rejectUnauthorized: true, ca: [caPem] });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("SELF_SIGNED_CERT_IN_CHAIN");
    expect(result.message).toBe("self-signed certificate in certificate chain");
  });

  it("verifies the server when DATABASE_CA_CERT is set, even if the URL has sslmode=require", async () => {
    const conn = buildRemoteConnection(`${url()}?sslmode=require`, caPem);
    const result = await connectWith(conn.connectionString, conn.ssl);
    expect(result).toMatchObject({ ok: true, message: MARKER });
  });

  it("fails with the TLS verification error when DATABASE_CA_CERT is missing", async () => {
    const conn = buildRemoteConnection(`${url()}?sslmode=require`, undefined);
    const result = await connectWith(conn.connectionString, conn.ssl);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("SELF_SIGNED_CERT_IN_CHAIN");
  });

  it("still rejects the server when DATABASE_CA_CERT is a different CA", async () => {
    const conn = buildRemoteConnection(`${url()}?sslmode=require`, otherCaPem);
    const result = await connectWith(conn.connectionString, conn.ssl);
    expect(result.ok).toBe(false);
    expect(result.code).toBe("SELF_SIGNED_CERT_IN_CHAIN");
  });

  it("gives an actionable startup error that names the CA state and no secret", () => {
    const original = Object.assign(new Error("self-signed certificate in certificate chain"), {
      code: "SELF_SIGNED_CERT_IN_CHAIN",
    });
    const missing = explainDatabaseError(original, undefined);
    expect(missing.message).toContain("SELF_SIGNED_CERT_IN_CHAIN");
    expect(missing.message).toContain("DATABASE_CA_CERT is not set");

    const wrong = explainDatabaseError(original, otherCaPem);
    expect(wrong.message).toContain("does not verify this server");
    expect(wrong.message).not.toContain("BEGIN CERTIFICATE");

    const malformed = explainDatabaseError(original, "not pem");
    expect(malformed.message).toContain("not a valid PEM");
  });

  it("passes non-TLS errors through unchanged", () => {
    const original = Object.assign(new Error("password authentication failed"), { code: "28P01" });
    expect(explainDatabaseError(original, caPem)).toBe(original);
  });
});
