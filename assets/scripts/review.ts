import { Arena } from "./arena";
import { Frames, loadImage } from "./frames";
import { black, red, ids } from "./motion";
import type { C } from "./ink";
type Report = {
  windows: Record<string, { start: number; length: number; row: number; note: string }>;
  byFrame: Record<string, number[]>;
};
export class Review {
  refs: HTMLImageElement;
  report: Report;
  async load() {
    [this.refs, this.report] = await Promise.all([
      loadImage("art/review.png"),
      fetch("art/review.json?v=troopsHD2").then((r) => r.json()),
    ]);
  }
  supports(g: number, a: number) {
    return !!this.report.windows[g + "-" + ids[a]];
  }
  length(g: number, a: number) {
    return this.report.windows[g + "-" + ids[a]].length;
  }
  draw(c: C, frames: Frames, g: number, a: number, f: number) {
    const id = g + "-" + ids[a],
      index = this.report.windows[id].start + f;
    const score = this.report.byFrame[id][f];
    c.save();
    c.setTransform(c.canvas.width / 1120, 0, 0, c.canvas.height / 504, 0, 0);
    c.drawImage(frames.plate, 0, 0, 1120, 504);
    c.fillStyle = "#fbf5e4d9";
    c.fillRect(0, 0, 1120, 504);
    c.fillStyle = "#624c383b";
    c.fillRect(559, 80, 2, 345);
    c.textAlign = "center";
    c.font = 'bold 25px "Songti SC",serif';
    c.fillStyle = black;
    c.fillText("录像原帧", 280, 97);
    c.fillStyle = red;
    c.fillText("高清逐帧", 840, 97);
    const scale = 1.04;
    c.drawImage(
      this.refs,
      f * 64,
      this.report.windows[id].row * 48,
      64,
      48,
      280 - 192 * scale,
      260 - 144 * scale,
      384 * scale,
      288 * scale,
    );
    c.save();
    c.translate(840, 260);
    c.scale(scale, scale);
    c.beginPath();
    c.rect(-192, -156, 384, 300);
    c.clip();
    new Arena(c, frames).actor(g, a, f, true);
    c.restore();
    c.font = '22px "Songti SC",serif';
    c.fillStyle = black;
    c.fillText("原片第 " + index + " 帧　·　" + (index / 30).toFixed(2) + " 秒", 280, 453);
    c.fillStyle = red;
    c.fillText(
      score == null ? this.report.windows[id].note : "同片段字形重合度　" + score.toFixed(1) + "%",
      840,
      453,
    );
    c.restore();
  }
}
