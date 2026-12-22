import crypto from "node:crypto";
import tls from "node:tls";

/**
 * TLS helpers for the PostgreSQL connection.
 *
 * Verification is always on for remote databases. The only customisation is the
 * set of trusted CA certificates: the Supabase CA (DATABASE_CA_CERT) is added to
 * Node's default roots. Hostname and certificate-chain checks are never disabled.
 */

const PEM_CERT = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/g;

/** Query parameters that `pg` reads from the connection string and that would replace our explicit `ssl` option. */
const TLS_QUERY_PARAMS = new Set([
  "ssl",
  "sslmode",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "sslnegotiation",
  "sslpassword",
  "uselibpqcompat",
  "usessl",
]);

export type CaStatus = "missing" | "invalid" | "valid";

export interface CaDiagnostic {
  /** "missing": not set. "invalid": set but not a parseable certificate. "valid": at least one certificate parsed. */
  status: CaStatus;
  /** Number of certificates that parsed. Never includes certificate contents. */
  certificates: number;
}

/**
 * Turns a DATABASE_CA_CERT value into PEM text. Accepts real line breaks, literal
 * `\n` escapes (common when pasted into a single-line environment variable),
 * Windows line endings, surrounding quotes, or a base64-encoded PEM.
 */
export function normalizePem(raw: string): string {
  let value = raw.trim();
  if (value.length >= 2 && (value.startsWith('"') || value.startsWith("'")) && value.endsWith(value[0])) {
    value = value.slice(1, -1).trim();
  }
  value = value.replace(/\\r\\n|\\n/g, "\n").replace(/\r\n?/g, "\n").trim();
  if (value.length > 0 && !value.includes("-----BEGIN")) {
    // Possibly base64 of the whole PEM file.
    const decoded = Buffer.from(value.replace(/\s+/g, ""), "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) value = decoded.replace(/\r\n?/g, "\n").trim();
  }
  return value;
}

/** Returns the PEM certificate blocks that parse as X.509 certificates. */
function parseCertificates(pem: string): string[] {
  const blocks: string[] = [];
  for (const match of pem.matchAll(PEM_CERT)) {
    const block = `-----BEGIN CERTIFICATE-----\n${match[1].replace(/\s+/g, "")}\n-----END CERTIFICATE-----`;
    try {
      new crypto.X509Certificate(block);
      blocks.push(block);
    } catch {
      // Skip blocks that do not parse; the caller decides whether that is fatal.
    }
  }
  return blocks;
}

/** Reports whether the CA variable is present and parseable. Safe to log: no certificate content. */
export function diagnoseCaCert(raw: string | undefined): CaDiagnostic {
  if (!raw || raw.trim().length === 0) return { status: "missing", certificates: 0 };
  const certificates = parseCertificates(normalizePem(raw)).length;
  return certificates > 0 ? { status: "valid", certificates } : { status: "invalid", certificates: 0 };
}

/** Parses the CA certificates. Throws a generic error (no certificate or secret content) when the value is set but invalid. */
export function parseCaCerts(raw: string | undefined): string[] {
  if (!raw || raw.trim().length === 0) return [];
  const certs = parseCertificates(normalizePem(raw));
  if (certs.length === 0) {
    throw new Error("DATABASE_CA_CERT is set but does not contain a valid PEM X.509 certificate");
  }
  return certs;
}

/** Removes TLS query parameters from a postgres URL. The rest of the URL is kept byte-for-byte. */
export function stripTlsParams(url: string): string {
  const q = url.indexOf("?");
  if (q === -1) return url;
  const base = url.slice(0, q);
  const kept = url
    .slice(q + 1)
    .split("&")
    .filter((pair) => pair.length > 0)
    .filter((pair) => !TLS_QUERY_PARAMS.has(decodeURIComponent(pair.split("=")[0]).toLowerCase()));
  return kept.length > 0 ? `${base}?${kept.join("&")}` : base;
}

export interface PgConnection {
  connectionString: string;
  ssl: { rejectUnauthorized: true; ca: string[] };
}

/**
 * Builds the connection options for a remote PostgreSQL host. The explicit `ssl`
 * object is the only TLS source: the URL's sslmode/sslrootcert are removed so `pg`
 * cannot replace it. Throws if the CA variable is set but invalid.
 */
export function buildRemoteConnection(url: string, caPem: string | undefined): PgConnection {
  const customCas = parseCaCerts(caPem);
  return {
    connectionString: stripTlsParams(url),
    ssl: {
      rejectUnauthorized: true,
      // Keep Node's default public roots so providers using a public certificate still work,
      // and add the database CA. Verification and hostname checks stay on.
      ca: [...tls.rootCertificates, ...customCas],
    },
  };
}

/** Error codes Node/OpenSSL use when a server certificate chain cannot be verified. */
const TLS_VERIFY_CODES = new Set([
  "SELF_SIGNED_CERT_IN_CHAIN",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_GET_ISSUER_CERT",
  "CERT_HAS_EXPIRED",
  "ERR_TLS_CERT_ALTNAME_INVALID",
]);

/**
 * Wraps a database startup error with an actionable hint when it is a TLS verification failure.
 * The message contains the error code and the CA status only: never the certificate, the URL or the password.
 */
export function explainDatabaseError(err: unknown, caRaw: string | undefined): Error {
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code !== "string" || !TLS_VERIFY_CODES.has(code)) {
    return err instanceof Error ? err : new Error(String(err));
  }
  const ca = diagnoseCaCert(caRaw);
  const hint =
    ca.status === "missing"
      ? "DATABASE_CA_CERT is not set. Add the Supabase CA certificate (Database settings, SSL Configuration) as a Production variable."
      : ca.status === "invalid"
        ? "DATABASE_CA_CERT is set but is not a valid PEM certificate. Paste the full certificate, including the BEGIN and END lines."
        : "DATABASE_CA_CERT is set but does not verify this server. Download the CA again for the project in DATABASE_URL and update the variable.";
  return new Error(`Database TLS verification failed (${code}). ${hint}`);
}
