// Publish only generated browser files, never server source, tests, or credentials.
import { readFile, readdir, mkdir, writeFile, rm, cp } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "public");
const output = path.join(root, "site");
const names = (await readdir(source)).filter(name => /\.(js|css|svg)$/.test(name)).sort();
const hash = createHash("sha256");
for (const name of names) { hash.update(name); hash.update(await readFile(path.join(source, name))); }
const version = hash.digest("hex").slice(0, 16);
const assetDir = `assets/${version}`;
await rm(output, { recursive: true, force: true });
await mkdir(path.join(output, assetDir), { recursive: true });
for (const name of names) await cp(path.join(source, name), path.join(output, assetDir, name));
const html = (await readFile(path.join(source, "index.html"), "utf8")).replaceAll('href="./styles.css"', `href="./${assetDir}/styles.css"`).replaceAll('href="./logo.svg"', `href="./${assetDir}/logo.svg"`).replaceAll('src="./app.js"', `src="./${assetDir}/app.js"`);
await writeFile(path.join(output, "index.html"), html);
await cp(path.join(source, "manus-routes.json"), path.join(output, "manus-routes.json"));
await writeFile(path.join(output, "release.json"), JSON.stringify({ version, mode: "local-deterministic", source: "public/", assets: names }, null, 2) + "\n");
console.log(`Static release ready: site/ (${assetDir}, ${names.length} assets)`);
