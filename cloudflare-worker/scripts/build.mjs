import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { createHash } from "node:crypto";

const root = new URL("../", import.meta.url);
const outDir = new URL("../dist/", import.meta.url);
const entry = new URL("../src/index.js", import.meta.url);

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

await build({
  entryPoints: [entry.pathname],
  outfile: new URL("../dist/worker.js", import.meta.url).pathname,
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  target: ["es2022"],
  sourcemap: false,
  legalComments: "none",
});

const bundle = await readFile(new URL("../dist/worker.js", import.meta.url));
const sha256 = createHash("sha256").update(bundle).digest("hex");
await writeFile(
  new URL("../dist/manifest.json", import.meta.url),
  JSON.stringify({
    entrypoint: "worker.js",
    bytes: bundle.byteLength,
    sha256,
    dependencies: {
      openpgp: "6.4.0",
      fflate: "0.8.2"
    }
  }, null, 2) + "\n"
);

console.log("Built Worker bundle:", bundle.byteLength, "bytes");
console.log("SHA-256:", sha256);
