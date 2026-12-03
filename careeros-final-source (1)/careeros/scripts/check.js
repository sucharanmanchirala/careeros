import { readdir, readFile, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
async function files(dir) {
  return (await Promise.all((await readdir(dir, { withFileTypes: true })).filter(e => e.name !== "node_modules" && e.name !== ".git").map(e => e.isDirectory() ? files(path.join(dir, e.name)) : path.join(dir, e.name)))).flat();
}
const all = await files(root);
for (const file of all.filter(p => p.endsWith(".js"))) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || `Syntax failed: ${file}`);
}
const html = await readFile(path.join(root, "public/index.html"), "utf8");
for (const [, asset] of html.matchAll(/(?:src|href)="\.\/([^"#]+)"/g)) await access(path.join(root, "public", asset));
const routes = JSON.parse(await readFile(path.join(root, "public/manus-routes.json"), "utf8"));
if (!routes.routes.some(r => r.path === "/")) throw new Error("Missing root route");
for (const file of all.filter(p => p.includes("/public/") && /\.(js|html|json)$/.test(p))) {
  const text = await readFile(file, "utf8");
  if (/sk-(?:proj-)?[A-Za-z0-9_-]{30,}/.test(text) || /Bearer\s+[A-Za-z0-9_-]{30,}/.test(text)) throw new Error(`Possible private credential in ${file}`);
}
console.log("PASS: JavaScript syntax, HTML entry assets, route manifest, and public credential-pattern checks.");
