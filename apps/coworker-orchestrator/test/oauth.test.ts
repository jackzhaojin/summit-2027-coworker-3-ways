import { test } from "node:test";
import assert from "node:assert/strict";
import { tempDir } from "./helpers.js";

process.env.ORCH_ADOBE_AUTH_DIR = tempDir();
const { escapeHtml } = await import("../src/server/coworker/oauth.js");

test("text from the OAuth callback URL is escaped before it is shown", () => {
  assert.equal(escapeHtml(`<script>alert("x")</script> & 'y'`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;");
});
