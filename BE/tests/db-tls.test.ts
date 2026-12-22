import { describe, expect, it } from "vitest";
import tls from "node:tls";
import pg from "pg";
import {
  buildRemoteConnection,
  diagnoseCaCert,
  normalizePem,
  parseCaCerts,
  stripTlsParams,
} from "../src/db/tls.js";
import { openDatabase } from "../src/db/index.js";

// A real, public root certificate from Node's bundled trust store. Used only as a valid PEM fixture.
const VALID_PEM = tls.rootCertificates[0];
const REMOTE_URL = "postgres://postgres.exampleref:secret-pass@aws-0-eu.pooler.supabase.com:6543/postgres";

describe("DATABASE_CA_CERT: missing", () => {
  it("reports missing for undefined, empty and whitespace values", () => {
    expect(diagnoseCaCert(undefined)).toEqual({ status: "missing", certificates: 0 });
    expect(diagnoseCaCert("")).toEqual({ status: "missing", certificates: 0 });
    expect(diagnoseCaCert("   \n  ")).toEqual({ status: "missing", certificates: 0 });
  });

  it("adds no custom CA when the variable is missing", () => {
    expect(parseCaCerts(undefined)).toEqual([]);
    expect(parseCaCerts("")).toEqual([]);
  });
});

describe("DATABASE_CA_CERT: malformed", () => {
  const malformed = [
    "not a certificate",
    "-----BEGIN CERTIFICATE-----\n!!!not base64!!!\n-----END CERTIFICATE-----",
    "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----",
    "-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----",
  ];

  for (const value of malformed) {
    it(`reports invalid for: ${value.slice(0, 30).replace(/\n/g, " ")}`, () => {
      expect(diagnoseCaCert(value)).toEqual({ status: "invalid", certificates: 0 });
    });
  }

  it("throws a generic error without echoing the value", () => {
    const secretish = "-----BEGIN CERTIFICATE-----\nSECRETVALUE\n-----END CERTIFICATE-----";
    let message = "";
    try {
      parseCaCerts(secretish);
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain("DATABASE_CA_CERT is set but does not contain a valid PEM");
    expect(message).not.toContain("SECRETVALUE");
  });

  it("refuses to open a remote database with an invalid CA instead of silently falling back", async () => {
    await expect(openDatabase(REMOTE_URL, { sslCa: "garbage" })).rejects.toThrow(/DATABASE_CA_CERT is set but/);
  });
});

describe("DATABASE_CA_CERT: valid", () => {
  it("reports valid with the certificate count", () => {
    expect(diagnoseCaCert(VALID_PEM)).toEqual({ status: "valid", certificates: 1 });
  });

  it("accepts literal \\n escapes from a single-line environment variable", () => {
    const oneLine = VALID_PEM.replace(/\n/g, "\\n");
    expect(oneLine).not.toContain("\n");
    expect(normalizePem(oneLine)).toBe(VALID_PEM);
    expect(diagnoseCaCert(oneLine)).toEqual({ status: "valid", certificates: 1 });
  });

  it("accepts CRLF line endings, surrounding quotes and base64-encoded PEM", () => {
    expect(normalizePem(VALID_PEM.replace(/\n/g, "\r\n"))).toBe(VALID_PEM);
    expect(normalizePem(`"${VALID_PEM}"`)).toBe(VALID_PEM);
    expect(normalizePem(Buffer.from(VALID_PEM).toString("base64"))).toBe(VALID_PEM);
    expect(diagnoseCaCert(Buffer.from(VALID_PEM).toString("base64"))).toEqual({ status: "valid", certificates: 1 });
  });

  it("counts every valid certificate in a bundle", () => {
    const bundle = `${VALID_PEM}\n${tls.rootCertificates[1]}`;
    expect(diagnoseCaCert(bundle).certificates).toBe(2);
  });
});

describe("remote connection TLS", () => {
  it("strips sslmode and other TLS query parameters, keeping the rest of the URL", () => {
    expect(stripTlsParams(`${REMOTE_URL}?sslmode=require`)).toBe(REMOTE_URL);
    expect(stripTlsParams(`${REMOTE_URL}?pgbouncer=true&sslmode=verify-full&sslrootcert=/x.pem`)).toBe(
      `${REMOTE_URL}?pgbouncer=true`,
    );
    expect(stripTlsParams(REMOTE_URL)).toBe(REMOTE_URL);
  });

  it("keeps verification on and passes the database CA as a trusted root", () => {
    const conn = buildRemoteConnection(`${REMOTE_URL}?sslmode=require`, VALID_PEM);
    expect(conn.ssl.rejectUnauthorized).toBe(true);
    expect(conn.ssl.ca).toContain(VALID_PEM);
    // Public roots remain trusted, so verification is no weaker than the default.
    expect(conn.ssl.ca.length).toBe(tls.rootCertificates.length + 1);
    expect(conn.connectionString).not.toContain("sslmode");
  });

  it("the TLS config that pg actually uses keeps the CA (root-cause regression guard)", () => {
    const conn = buildRemoteConnection(`${REMOTE_URL}?sslmode=require`, VALID_PEM);
    const client = new pg.Client({ connectionString: conn.connectionString, ssl: conn.ssl });
    const effective = client.connectionParameters.ssl as { ca?: string | string[]; rejectUnauthorized?: boolean };
    expect(effective.rejectUnauthorized).toBe(true);
    expect(effective.ca).toEqual(conn.ssl.ca);
    expect(effective).not.toHaveProperty("checkServerIdentity");
  });

  it("shows why the URL must be stripped: sslmode in the URL drops the explicit CA", () => {
    const client = new pg.Client({
      connectionString: `${REMOTE_URL}?sslmode=require`,
      ssl: { rejectUnauthorized: true, ca: [VALID_PEM] },
    });
    const effective = client.connectionParameters.ssl as { ca?: unknown };
    expect(effective.ca).toBeUndefined();
  });

  it("does not use checkServerIdentity overrides (hostname verification stays on)", () => {
    const conn = buildRemoteConnection(REMOTE_URL, VALID_PEM);
    expect(conn.ssl).not.toHaveProperty("checkServerIdentity");
  });
});

describe("health diagnostic", () => {
  it("reports the CA status without exposing certificate content", async () => {
    const { createApp } = await import("../src/app.js");
    const { default: request } = await import("supertest");
    const res = await request(createApp()).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.database.tls.caCert).toBe("missing");
    expect(JSON.stringify(res.body)).not.toContain("BEGIN");
  });
});
