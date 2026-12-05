/**
 * Start the dashboard server.
 *
 *   npm start          build the dashboard, then serve it and the API on http://127.0.0.1:4280
 *   npm run dev        API here, dashboard with hot reload on http://127.0.0.1:4281
 *
 * Listens on 127.0.0.1 only unless HOST says otherwise. Set WEBHOOK_SECRET before exposing it.
 */
import "./quiet-warnings.js";
import { serve } from "@hono/node-server";
import { createApp, coworkerSignIn } from "./app.js";
import { APP_NAME, APP_VERSION, SDK_VERSION, describeClaudeToken, loadConfig } from "./config.js";
import { RunManager } from "./runs/run-manager.js";

const boot = loadConfig();
const manager = new RunManager();
manager.scan();
manager.startWatching();
const app = createApp({ manager });

serve({ fetch: app.fetch, port: boot.port, hostname: boot.host }, (info) => {
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(boot.host);
  console.log(`\n${APP_NAME} ${APP_VERSION} (Agent SDK ${SDK_VERSION ?? "?"})`);
  console.log(`  dashboard   http://${boot.host === "::1" ? "[::1]" : boot.host}:${info.port}`);
  console.log(`  Claude      ${describeClaudeToken(boot.oauthToken)}${boot.tokenFile ? "" : " (set CLAUDE_CODE_OAUTH_TOKEN in .env)"}`);
  console.log(`  Coworker    default ${boot.coworkerMode}; live sign-in: ${coworkerSignIn("coworker").signedIn ? "yes" : "no (npm run adobe:login)"}`);
  console.log(`  runs        ${manager.list().length} on disk`);
  if (!loopback) {
    console.log(`  remote      API from other hosts: ${boot.dashboardToken ? "needs DASHBOARD_TOKEN" : "refused (set DASHBOARD_TOKEN)"}; webhooks: ${boot.webhookSecret ? "need WEBHOOK_SECRET" : "refused (set WEBHOOK_SECRET)"}`);
    if (!boot.allowedHosts.length) console.log("  note        add the host:port people will use to ALLOWED_HOSTS");
  }
});
