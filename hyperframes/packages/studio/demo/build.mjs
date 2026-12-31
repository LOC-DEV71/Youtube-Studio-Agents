/** Builds the interface-only demo into docs/, which GitHub Pages serves. Run: bun packages/studio/demo/build.mjs */
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../../../../docs");
process.chdir(resolve(HERE, ".."));
delete process.env.VITE_HYPERFRAMES_LANG;
process.env.VITE_HYPERFRAMES_LOCAL_ONLY = "1";
process.env.VITE_HYPERFRAMES_NO_TELEMETRY = "1";
await build({
  base: "./",
  build: { outDir: OUT, emptyOutDir: true },
  // The visitor chooses the language, so it is read when the page opens (see demo.js).
  define: { "import.meta.env.VITE_HYPERFRAMES_LANG": "window.DEMO_LANG" },
});
// The page lives in a folder of the site, so pictures asked for from its root need the way from here.
for (const file of readdirSync(join(OUT, "assets")).filter((name) => name.endsWith(".js"))) {
  const at = join(OUT, "assets", file);
  const code = readFileSync(at, "utf8");
  if (code.includes("`/icons/")) writeFileSync(at, code.replaceAll("`/icons/", "`./icons/"));
}
const words = JSON.stringify(readFileSync(join(HERE, "en.txt"), "utf8").replace(/\r/g, ""));
writeFileSync(
  join(OUT, "demo.js"),
  `window.DEMO_ENGLISH=${words};\n${readFileSync(join(HERE, "demo.js"), "utf8")}`,
);
copyFileSync(join(HERE, "demo.css"), join(OUT, "demo.css"));
const page = readFileSync(join(OUT, "index.html"), "utf8");
const ready = page
  .replace("<title>Youtube Create</title>", "<title>Youtube Create: live demo</title>")
  .replace(
    '<script type="module"',
    '<script src="./demo.js"></script>\n    <link rel="stylesheet" href="./demo.css">\n    <script type="module"',
  );
if (!ready.includes("demo.js"))
  throw new Error("The page has changed: the demo could not be added.");
writeFileSync(join(OUT, "index.html"), ready);
writeFileSync(join(OUT, ".nojekyll"), "");
