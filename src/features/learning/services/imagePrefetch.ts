import { Image } from "expo-image";

// Only explicit image fields, not voice/video URLs or arbitrary text.
export function collectImageUrls(value: unknown): string[] {
  const urls = new Set<string>();
  function visit(node: unknown): void {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    for (const [key, child] of Object.entries(node)) {
      if (/(?:image_?url|cover_?url)$/i.test(key) && typeof child === "string") {
        const url = child.trim();
        if (/^https?:\/\//i.test(url)) urls.add(url);
      } else if (typeof child === "object") visit(child);
    }
  }
  visit(value);
  return [...urls];
}

// Serialize prefetch requests across rapid navigation. No permanent cache-hit
// assumption: native cache eviction is possible.
let pending: Promise<void> = Promise.resolve();
export function prefetchLessonImages(urls: string[], cancelled: () => boolean): Promise<void> {
  const run = async () => {
    for (const uri of [...new Set(urls)].slice(0, 12)) {
      if (cancelled()) return;
      try {
        if (await Image.getCachePathAsync(uri)) continue;
        if (cancelled()) return;
        const start = Date.now();
        const ok = await Image.prefetch(uri, "disk");
        if (__DEV__) console.log("[ImagePrefetch]", ok ? "ready" : "failed", `${Date.now() - start}ms`, uri);
      } catch {
        // Prefetch failure must never block the activity.
      }
    }
  };
  pending = pending.then(run, run);
  return pending;
}
