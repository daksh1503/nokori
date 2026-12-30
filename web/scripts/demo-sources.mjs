// Which Go code the demo in public/demo was compiled from, to notice when it is
// older than the code (tests/unit/demo-engine.test.ts).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const api = new URL("../../api/", import.meta.url);
const record = new URL("demo-sources.json", import.meta.url);
export const recordFile = fileURLToPath(record);

/** One hash over the Go files of these packages that are part of the demo. */
export function hashOf(packages) {
  const hash = createHash("sha256");
  for (const folder of [...packages].sort())
    for (const name of readdirSync(new URL(`${folder}/`, api)).sort()) {
      if (!name.endsWith(".go") || name.endsWith("_test.go")) continue;
      const code = readFileSync(new URL(`${folder}/${name}`, api), "utf8").replace(/\r\n/g, "\n");
      if (!code.startsWith("//go:build !js")) hash.update(`${folder}/${name}\n${code}`);
    }
  return hash.digest("hex");
}

export const recorded = () => JSON.parse(readFileSync(record, "utf8"));
