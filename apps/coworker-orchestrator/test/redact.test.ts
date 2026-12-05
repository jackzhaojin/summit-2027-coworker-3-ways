import { test } from "node:test";
import assert from "node:assert/strict";
import { redactClip, redactText, redactValue } from "../src/shared/redact.js";

// All ids below are made up in the real formats.
test("masks IMS org ids, also inside AEP sub-org ids", () => {
  assert.equal(redactText("org 0123456789ABCDEF01234567@AdobeOrg"), "org <org-id>@AdobeOrg");
  assert.equal(redactText("AEP_0123456789ABCDEF01234567@AdobeOrg"), "AEP_<org-id>@AdobeOrg");
});

test("masks IMS user ids, episode ids, AEM hosts, Workfront hosts and emails", () => {
  assert.equal(redactText("0123456789ABCDEF01234567@abcdef0123456789abcd.e"), "<user-id>");
  assert.equal(redactText("https://experience.adobe.com/coworker/1234567890123456789"), "https://experience.adobe.com/coworker/<episode-id>");
  assert.equal(redactText("author-p12345-e67890.adobeaemcloud.com"), "author-p<program>-e<env>.adobeaemcloud.com");
  assert.equal(redactText("https://acme-demo.my.workfront.com/x"), "https://<instance>.my.workfront.com/x");
  assert.equal(redactText("mail someone@example.com now"), "mail <email> now");
});

test("masks org ids in URL paths and the signatures of signed URLs", () => {
  const url = "https://store.example.net/blobs/0123456789ABCDEF01234567_AdobeOrg/abc?se=2026-12-05T06%3A45%3A31Z&sp=r&sig=AbC%2Bdef%3D&rsct=text/markdown";
  assert.equal(
    redactText(url),
    "https://store.example.net/blobs/<org-id>_AdobeOrg/abc?se=2026-12-05T06%3A45%3A31Z&sp=r&sig=<signature>&rsct=text/markdown",
  );
  assert.equal(redactText("x 0123456789ABCDEF01234567%40AdobeOrg"), "x <org-id>%40AdobeOrg");
  assert.equal(redactText("[plan](https://a.example/f?X-Amz-Signature=abc123)"), "[plan](https://a.example/f?X-Amz-Signature=<signature>)");
});

test("leaves short numbers, the mock org id and plain text alone", () => {
  assert.equal(redactText("48,200 profiles in 2026"), "48,200 profiles in 2026");
  assert.equal(redactText("00000000000000000000DEMO@AdobeOrg"), "00000000000000000000DEMO@AdobeOrg");
});

test("masks extra terms and walks nested values", () => {
  assert.equal(redactText("Example Org Name trial", ["Example Org Name"]), "<redacted> trial");
  assert.deepEqual(redactValue({ a: ["x someone@example.com"], b: 3 }), { a: ["x <email>"], b: 3 });
});

test("masking happens before cutting, so a cut can never show part of an id", () => {
  const id = "0123456789ABCDEF01234567@AdobeOrg";
  const json = JSON.stringify({ message: "x".repeat(40), org_id: id });
  const cut = json.indexOf(id) + 12; // a cut in the middle of the id
  const naive = redactText(json.slice(0, cut)); // the wrong order
  assert.ok(naive.includes("0123456789AB"), "cutting first leaks the start of the id");
  const right = redactClip(json, cut);
  assert.ok(!right.includes("0123456789AB"));
  assert.ok(right.startsWith('{"message"'));
  assert.equal(redactClip("short", 10), "short");
  assert.equal(redactClip("a  b\n c", 10), "a b c");
  assert.equal(redactClip(id, 100, [], false), id, "off means raw");
});
