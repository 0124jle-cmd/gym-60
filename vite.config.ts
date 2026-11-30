import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export default defineConfig({
  base: "/gym-60/",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "gym60-offline",
      apply: "build",
      generateBundle(_options, bundle) {
        const files = ["./", "./index.html", "./manifest.webmanifest",
          ...Object.keys(bundle).filter(name => name.startsWith("assets/")).map(name => "./" + name)];
        const version = createHash("sha256").update(JSON.stringify(files))
          .update(readFileSync("index.html")).update(readFileSync("public/manifest.webmanifest")).digest("hex").slice(0, 16);
        this.emitFile({
          type: "asset",
          fileName: "sw.js",
          source: `
const prefix = "gym60:" + self.registration.scope + ":";
const cacheName = prefix + ${JSON.stringify(version)};
const files = ${JSON.stringify(files)};
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(files.map(path => new Request(new URL(path, self.registration.scope), { cache: "reload" })))
  ));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(new URL("./", self.registration.scope))) || fetch(request)
    ));
    return;
  }
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request)) || fetch(request)));
});`,
        });
      },
    },
  ],
});
