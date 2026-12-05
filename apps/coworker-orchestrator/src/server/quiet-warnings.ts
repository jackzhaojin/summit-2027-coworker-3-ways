/**
 * The SDK warns CLAUDE_SDK_CAN_USE_TOOL_SHADOWED when exact tool names in allowedTools skip
 * canUseTool. Here that is intended: read-only and story tools are pre-approved, and
 * canUseTool is the deny-by-default net for everything else. Drop that one warning only.
 */
const original = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
  const opts = rest[0];
  const code = typeof opts === "object" && opts !== null ? (opts as { code?: string }).code : rest[1];
  if (code === "CLAUDE_SDK_CAN_USE_TOOL_SHADOWED") return;
  if (typeof warning === "string" && warning.includes("canUseTool will not be invoked for")) return;
  return (original as (...a: unknown[]) => void)(warning, ...rest);
}) as typeof process.emitWarning;
