// Copies the canonical cricket engine into the backend and frontend packages.
// Both apps deploy independently, so each needs its own copy of the file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "shared/cricket/engine.js"), "utf8");
const header = "// GENERATED FILE. Edit shared/cricket/engine.js and run `node scripts/sync-cricket-engine.mjs`.\n";

for (const target of ["apps/backend/utils/cricketEngine.js", "apps/frontend/src/utils/cricketEngine.js"]) {
  fs.writeFileSync(path.join(root, target), header + source);
  console.log("wrote", target);
}
