import type { C } from "./ink";
import { ids, cell, widePose } from "./motion";
export async function loadImage(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
export class Frames {
  targets: HTMLImageElement;
  contact: HTMLImageElement;
  private atlas: Record<string, { columns: number; frames: number[] }>;
  plate: HTMLImageElement;
  sheet: HTMLImageElement;
  private cache = new Map<string, Promise<HTMLImageElement>>();
  private offsets: Record<string, [number, number][]>;
  async load() {
    [this.targets, this.atlas, this.contact, this.plate, this.offsets] = await Promise.all([
      loadImage("art/targets.png"),
      fetch("art/atlas.json").then((r) => r.json()),
      loadImage("art/contact.png"),
      loadImage("art/valley.jpg"),
      fetch("art/offsets.json").then((r) => r.json()),
    ]);
  }
  loadSheet(g: number, a: number) {
    const path = "art/" + g + "-" + ids[a] + ".png";
    if (!this.cache.has(path)) {
      if (this.cache.size >= 3) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(path, loadImage(path));
    }
    return this.cache.get(path)!;
  }
  position(g: number, a: number, f: number) {
    const [x, y] = this.offsets[g + "-" + ids[a]][f];
    return { x, y };
  }
  crop(g: number, a: number, f: number) {
    const { columns, frames } = this.atlas[g + "-" + ids[a]];
    const i = frames[f];
    return { x: (i % columns) * cell, y: Math.floor(i / columns) * cell };
  }
  body(c: C, g: number, a: number, f: number) {
    const p = this.position(g, a, f);
    const crop = this.crop(g, a, f);
    const size = 320 / (widePose(g, a) ? 0.94 : 1.24);
    c.drawImage(this.sheet, crop.x, crop.y, cell, cell, p.x - size / 2, p.y - size / 2, size, size);
    return p;
  }
}
