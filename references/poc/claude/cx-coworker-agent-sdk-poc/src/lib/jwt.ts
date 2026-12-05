/**
 * Local JWT decoding for debugging. Decodes header and claims only; never
 * prints the token or its signature, and never sends it anywhere.
 */
export interface DecodedJwt {
  header: Record<string, unknown>;
  claims: Record<string, unknown>;
}

function b64urlJson(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

export function decodeJwt(token: string): DecodedJwt | undefined {
  const parts = token.split(".");
  if (parts.length !== 3) return undefined;
  try {
    return { header: b64urlJson(parts[0]!), claims: b64urlJson(parts[1]!) };
  } catch {
    return undefined;
  }
}

/** One-line description of a token: format and length, never the value. */
export function describeToken(token: string | undefined): string {
  if (!token) return "absent";
  const jwt = decodeJwt(token);
  return jwt ? `JWT (${String(jwt.header.alg ?? "?")}), ${token.length} chars` : `opaque, ${token.length} chars`;
}

function ts(v: unknown): string {
  if (typeof v !== "number" && typeof v !== "string") return String(v);
  let n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (n > 1e12) n = n / 1000; // Adobe IMS uses milliseconds in some claims
  const d = new Date(n * 1000);
  const mins = Math.round((d.getTime() - Date.now()) / 60000);
  const rel = mins >= 0 ? `in ${mins} min` : `${-mins} min ago`;
  return `${d.toISOString()} (${rel})`;
}

const TIME_CLAIMS = new Set(["exp", "iat", "nbf", "auth_time", "created_at", "expires_in_at"]);
/** Claims that are themselves secrets or are too noisy to show. */
const HIDE = new Set(["at_hash", "c_hash", "nonce"]);
/**
 * Claims that carry token material. Adobe's AEM OAuth server wraps the
 * encrypted IMS token inside its own JWT as `token` (+ token_kid, token_iv),
 * so `token` must never be printed even though it is ciphertext.
 */
const SECRET_CLAIM = /^(token|access_token|refresh_token|id_token|client_secret|secret|password|code)$/i;
const MAX_SHOWN = 160;

function shown(k: string, v: unknown): string {
  const text = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (SECRET_CLAIM.test(k)) return `<hidden: token material, ${text.length} chars>`;
  if (text.length > MAX_SHOWN) return `<hidden: ${text.length} chars>`;
  return text;
}

/** Human-readable claim report. Adobe IMS puts expiry as created_at + expires_in (ms). */
export function claimReport(decoded: DecodedJwt): string[] {
  const out: string[] = [];
  const h = decoded.header;
  out.push(`header: alg=${h.alg ?? "?"} typ=${h.typ ?? "?"} kid=${h.kid ?? "?"}${h.x5u ? ` x5u=${h.x5u}` : ""}`);
  const c = decoded.claims;
  for (const [k, v] of Object.entries(c)) {
    if (HIDE.has(k)) continue;
    const val = TIME_CLAIMS.has(k) ? ts(v) : shown(k, v);
    out.push(`${k}: ${val}`);
  }
  if (c.created_at !== undefined && c.expires_in !== undefined) {
    const exp = Number(c.created_at) + Number(c.expires_in);
    out.push(`(derived) IMS expiry = created_at + expires_in: ${ts(exp)}`);
  }
  return out;
}

/** The claims that matter when access fails. */
export function keyClaims(decoded: DecodedJwt): Record<string, unknown> {
  const c = decoded.claims;
  const pick = (...keys: string[]) => keys.find((k) => c[k] !== undefined);
  const exp =
    c.exp !== undefined
      ? ts(c.exp)
      : c.created_at !== undefined && c.expires_in !== undefined
        ? ts(Number(c.created_at) + Number(c.expires_in))
        : "(none)";
  return {
    issuer: c.iss ?? "(none)",
    audience: c.aud ?? "(none)",
    client_id: c.client_id ?? c.azp ?? "(none)",
    subject: c.sub ?? c.user_id ?? "(none)",
    scopes: c.scope ?? c.scp ?? "(none)",
    org: pick("org", "org_id", "ims_org", "imsOrg", "orgId") ? c[pick("org", "org_id", "ims_org", "imsOrg", "orgId")!] : "(none)",
    type: c.type ?? "(none)",
    expires: exp,
  };
}
