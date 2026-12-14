import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const www = path.join(root, "www");

await fs.rm(www, { recursive: true, force: true });
await fs.mkdir(www, { recursive: true });

// Archivos públicos y panel de administración.
// El panel debe viajar dentro de la APK junto con sus hojas de estilo y scripts.
for (const file of [
  "index.html",
  "admin.html",
  "admin.css",
  "admin.js",
  "admin-modules.js",
  "branding-public.js",
  "musica-estilista.mp3",
  "manifest.webmanifest",
  "service-worker.js"
]) {
  await fs.copyFile(path.join(root, file), path.join(www, file));
}

await fs.cp(path.join(root, "images"), path.join(www, "images"), { recursive: true });

for (const file of ["index.html", "admin.html", "admin.css", "admin.js", "admin-modules.js"]) {
  await fs.access(path.join(www, file));
}

console.log("Sitio público y panel de administración de Lystla preparados para Android.");
