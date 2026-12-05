/**
 * Masks instance identifiers for screen recordings and shared screenshots. Applied by the
 * dashboard to everything it shows while "Mask ids" is on (the default), and by the
 * fixture export. The run logs on disk keep the real values (they are local and gitignored).
 */
const RULES: Array<[RegExp, string]> = [
  // IMS user ids: <24 hex>@<hex>.e
  [/\b[0-9A-F]{24}@[0-9a-f]{16,}\.e\b/g, "<user-id>"],
  // IMS org ids (also inside AEP_<org>@AdobeOrg sub-org ids, and in URL paths as <org>_AdobeOrg
  // or <org>%40AdobeOrg, as in the signed links Coworker returns for files it writes)
  [/[0-9A-F]{24}(@|_|%40)AdobeOrg/g, "<org-id>$1AdobeOrg"],
  // The signature of a signed URL (Azure SAS and the like): it grants access until it expires
  [/([?&](?:sig|signature|X-Amz-Signature)=)[^&\s"'<>)\]]+/gi, "$1<signature>"],
  // Coworker episode / turn ids: long decimal ids
  [/\b\d{16,21}\b/g, "<episode-id>"],
  // AEM Cloud Service hosts
  [/\b(author|publish|preview)-p\d+-e\d+/g, "$1-p<program>-e<env>"],
  // Workfront instances
  [/\b[a-z0-9-]+\.my\.workfront\.com\b/g, "<instance>.my.workfront.com"],
  // Email addresses
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "<email>"],
];

export function redactText(text: string, extraTerms: string[] = []): string {
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep);
  for (const term of extraTerms) {
    const t = term.trim();
    if (t.length < 3) continue;
    out = out.split(t).join("<redacted>");
  }
  return out;
}

/**
 * Mask, then cut to `max` characters. Always in this order: cutting first can split an id so
 * the mask pattern no longer matches it, and a partial id would then be shown.
 */
export function redactClip(text: string, max: number, extraTerms: string[] = [], on = true): string {
  const t = (on ? redactText(text, extraTerms) : text).replace(/\s+/g, " ");
  return t.length > max ? `${t.slice(0, max)}...` : t;
}

/** Deep-redact any JSON value. */
export function redactValue<T>(value: T, extraTerms: string[] = []): T {
  if (typeof value === "string") return redactText(value, extraTerms) as T;
  if (Array.isArray(value)) return value.map((v) => redactValue(v, extraTerms)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactValue(v, extraTerms)])) as T;
  }
  return value;
}
