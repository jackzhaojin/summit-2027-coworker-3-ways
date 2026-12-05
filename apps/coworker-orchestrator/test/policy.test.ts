import { test } from "node:test";
import assert from "node:assert/strict";
import type { Connection } from "../src/server/coworker/connect.js";
import { MOCK_TOOLS } from "../src/server/coworker/mock.js";
import { decideTools, fqName, parseFq } from "../src/server/engine/policy.js";

const coworker = { key: "coworker", tools: MOCK_TOOLS } as unknown as Connection;
const decisions = (actions: "off" | "ask" | "allow") => Object.fromEntries(decideTools(coworker, actions).map((t) => [t.name, t.decision]));

test("read-only Coworker lookups are always allowed", () => {
  for (const a of ["off", "ask", "allow"] as const) {
    const d = decisions(a);
    for (const t of ["core_list_orgs", "core_list_sub_orgs", "core_list_sandboxes", "core_list_dataviews", "core_list_workfront_instances"]) {
      assert.equal(d[t], "allow", `${t} with ${a}`);
    }
  }
});

test("ask_aep_agent follows the run's policy", () => {
  assert.equal(decisions("off").ask_aep_agent, "deny");
  assert.equal(decisions("ask").ask_aep_agent, "ask");
  assert.equal(decisions("allow").ask_aep_agent, "allow");
});

test("get_suspend_resolution is never allowed, even though it is marked read-only", () => {
  for (const a of ["off", "ask", "allow"] as const) assert.equal(decisions(a).get_suspend_resolution, "deny");
});

test("AEM write and destructive tools are denied; reads are allowed", () => {
  const aem = {
    key: "aem",
    tools: [
      { name: "read-api", annotations: { readOnlyHint: true } },
      { name: "write-api", annotations: { readOnlyHint: false } },
      { name: "delete-api", annotations: { destructiveHint: true } },
      { name: "list-aem-environments", annotations: { readOnlyHint: true } },
      { name: "update-page", annotations: { readOnlyHint: true } }, // a write verb wins over the hint
    ],
  } as unknown as Connection;
  const d = Object.fromEntries(decideTools(aem, "allow").map((t) => [t.name, t.decision]));
  assert.deepEqual(d, { "read-api": "allow", "write-api": "deny", "delete-api": "deny", "list-aem-environments": "allow", "update-page": "deny" });
});

test("fully qualified names round-trip", () => {
  assert.equal(fqName("coworker", "ask_aep_agent"), "mcp__coworker__ask_aep_agent");
  assert.deepEqual(parseFq("mcp__coworker__ask_aep_agent"), { server: "coworker", tool: "ask_aep_agent" });
  assert.deepEqual(parseFq("mcp__aem__list-aem-environments"), { server: "aem", tool: "list-aem-environments" });
  assert.deepEqual(parseFq("Bash"), { server: null, tool: "Bash" });
});
