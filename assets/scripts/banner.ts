import { period, columns, width, height, density } from "./bannerMotion";
import { loadImage } from "./frames";
import type { C } from "./ink";

export class Standard {
  private images: HTMLImageElement[] = [];
  blue = false;
  reverse = false;
  travel = false;
  reference = false;
  get count() {
    return this.travel ? period * 4 : period;
  }
  async load() {
    this.images = await Promise.all(
      ["red-hd", "blue-hd", "reference"].map((file) => loadImage("art/banner/" + file + ".png")),
    );
  }
  thumbnail(c: C, index: number) {
    const col = index % columns,
      row = Math.floor(index / columns);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.imageSmoothingQuality = "high";
    c.drawImage(
      this.images[this.blue ? 1 : 0],
      col * width * density,
      row * height * density,
      width * density,
      height * density,
      0,
      0,
      c.canvas.width,
      c.canvas.height,
    );
  }
  draw(c: C, bg: HTMLImageElement, frame: number, small: boolean) {
    const cell = frame % period,
      ratio = frame / this.count;
    const sign = (this.reverse ? -1 : 1) * (this.travel && ratio >= 0.5 ? -1 : 1);
    const scale = small ? 1 : this.reference ? 3.22 : 3.87;
    const floor = small ? 279 : this.reference ? 389 : 424;
    const shift = this.travel ? (Math.abs(ratio * 4 - 2) - 1) * (this.reverse ? -1 : 1) * 300 : 0;
    c.save();
    c.setTransform(c.canvas.width / 1120, 0, 0, c.canvas.height / 504, 0, 0);
    c.drawImage(bg, 0, 0, 1120, 504);
    c.fillStyle = "#faf5e57a";
    c.fillRect(0, 0, 1120, 504);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.textAlign = "center";
    c.font = 'bold 24px "Songti SC",serif';
    if (this.reference) {
      c.fillStyle = "#63523b45";
      c.fillRect(559, 82, 1.5, 381);
      c.fillStyle = "#22312c";
      c.fillText("原片 · " + ((288 + cell) / 30).toFixed(2) + " 秒", 280, 462);
      c.fillStyle = "#a53021";
      c.fillText("高清逐帧", 840, 462);
    }
    for (const ref of this.reference ? [true, false] : [false]) {
      c.save();
      c.translate((this.reference ? (ref ? 280 : 840) : 560) + shift, floor);
      c.scale(sign * scale, scale);
      c.translate(-36, -96);
      const factor = ref ? 1 : density;
      if (ref) {
        c.beginPath();
        c.roundRect(0, 0, width, height - 3, 2);
        c.clip();
      } else {
        c.fillStyle = "#31252547";
        c.beginPath();
        c.ellipse(37, 96, 13, 2.65, 0, 0, Math.PI * 2);
        c.fill();
      }
      const w = width * factor,
        h = height * factor;
      c.drawImage(
        this.images[ref ? 2 : this.blue ? 1 : 0],
        (cell % columns) * w,
        Math.floor(cell / columns) * h,
        w,
        h,
        0,
        0,
        width,
        height,
      );
      c.restore();
    }
    c.restore();
  }
}
