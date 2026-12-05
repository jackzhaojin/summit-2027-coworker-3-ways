import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The POC folder (two levels up from src/lib). */
export const POC_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
