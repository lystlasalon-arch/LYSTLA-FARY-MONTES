import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const www = path.join(root, "www");

await fs.rm(www, { recursive: true, force: true });
await fs.mkdir(www, { recursive: true });

for (const file of ["index.html", "branding-public.js", "musica-estilista.mp3", "manifest.webmanifest", "service-worker.js"]) {
  await fs.copyFile(path.join(root, file), path.join(www, file));
}

await fs.cp(path.join(root, "images"), path.join(www, "images"), { recursive: true });

console.log("Sitio público de Lystla preparado para Android.");
