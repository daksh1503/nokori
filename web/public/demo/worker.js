// The API of "Try the demo", in the visitor's own browser (SPEC §9.4): Nokori's
// Go code as WebAssembly, with made-up data in memory. The page sends requests
// and gets answers as messages; nothing here talks to the real API.
importScripts("wasm_exec.js");

async function start() {
  const go = new Go();
  const ready = new Promise((resolve) => {
    self.nokoriReady = resolve;
  });
  const file = await fetch("api.wasm.gz");
  if (!file.ok) throw new Error(`demo engine: ${file.status}`);
  const engine = new Response(file.body.pipeThrough(new DecompressionStream("gzip")), {
    headers: { "Content-Type": "application/wasm" },
  });
  const { instance } = await WebAssembly.instantiateStreaming(engine, go.importObject);
  void go.run(instance);
  await ready;
}

const started = start().then(
  () => true,
  () => self.postMessage({ failed: true }),
);

self.onmessage = async ({ data: { id, now, method, path, body } }) => {
  if (!(await started)) return; // the page has been told
  const [status, answer] = self.nokoriRequest(now, method, path, body);
  self.postMessage({ id, status, body: answer });
};
