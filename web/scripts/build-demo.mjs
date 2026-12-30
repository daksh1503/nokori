// Compiles api/cmd/demo to WebAssembly for "Try the demo" (SPEC §9.4).
// Usage: cd api && make demo
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { hashOf, recordFile } from "./demo-sources.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const go = (...args) =>
  execFileSync("go", args, {
    cwd: at("../../api"),
    env: { ...process.env, GOOS: "js", GOARCH: "wasm" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();

const folder = mkdtempSync(join(tmpdir(), "nokori-demo-"));
try {
  const wasm = join(folder, "api.wasm");
  go("build", "-trimpath", "-ldflags=-s -w", "-o", wasm, "./cmd/demo");
  const packed = gzipSync(readFileSync(wasm), { level: 9 });
  writeFileSync(at("../public/demo/api.wasm.gz"), packed);
  // Go's own loader; it has to be of the same Go version as the compiler.
  copyFileSync(
    join(go("env", "GOROOT"), "lib/wasm/wasm_exec.js"),
    at("../public/demo/wasm_exec.js"),
  );

  const main = go("list", "-m");
  const packages = go("list", "-deps", "./cmd/demo")
    .split("\n")
    .filter((name) => name.startsWith(`${main}/`))
    .map((name) => name.slice(main.length + 1))
    .sort();
  writeFileSync(recordFile, `${JSON.stringify({ packages, hash: hashOf(packages) }, null, 2)}\n`);
  console.log(`web/public/demo/api.wasm.gz: ${(packed.length / 1e6).toFixed(1)} MB`);
} finally {
  rmSync(folder, { recursive: true });
}
