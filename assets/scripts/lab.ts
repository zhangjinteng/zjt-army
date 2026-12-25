import { Review } from "./review";
import { period } from "./bannerMotion";
import { Standard } from "./banner";
import { Arena } from "./arena";
import { Frames } from "./frames";
import { actions, counts, names, cell, widePose } from "./motion";
const byId = (id: string) => document.getElementById(id);
const input = (id: string) => byId(id) as HTMLInputElement;
const active = (node: HTMLElement, on: boolean) => node.setAttribute("aria-pressed", String(on));
const num = (n: number) => ("0" + n).slice(-2);
const list = (key: string) => Array.from(document.querySelectorAll<HTMLElement>("#" + key + " button"));
export class Lab {
  reviewing = new URLSearchParams(location.search).has("compare");
  review = new Review();
  g = this.reviewing || new URLSearchParams(location.search).has("hd") ? 0 : 3;
  banner = new Standard();
  get flag() {
    return this.g === 3;
  }
  get length() {
    return this.reviewing ? this.review.length(this.g, this.a) : this.flag ? this.banner.count : counts[this.a];
  }
  get canvas() {
    return this.arena.ctx;
  }
  a = 2;
  frame = 0;
  speed = 1;
  loop = true;
  playing = true;
  small = false;
  ready = false;
  ticket = 0;
  arena: Arena;
  frames = new Frames();
  constructor(
    canvas: HTMLCanvasElement,
    private push: () => void,
  ) {
    this.arena = new Arena(canvas.getContext("2d"), this.frames);
  }
  async init() {
    await Promise.all([this.frames.load(), this.banner.load(), this.review.load()]);
    const flag = this.banner;
    const controls: Record<string, () => void> = {
      stand: () => {
        flag.travel = false;
        this.frame %= period;
      },
      travel: () => {
        flag.travel = true;
        flag.reference = false;
        this.frame = 0;
      },
      redFlag: () => {
        flag.blue = false;
      },
      blueFlag: () => {
        flag.blue = true;
        flag.reference = false;
      },
      flip: () => {
        flag.reverse = !flag.reverse;
        flag.reference = false;
      },
      source: () => {
        flag.reference = !flag.reference;
        this.small = false;
        flag.travel = false;
        flag.blue = false;
        flag.reverse = false;
        this.frame %= period;
      },
    };
    for (const id of Object.keys(controls))
      byId(id).onclick = () => {
        controls[id]();
        this.refresh();
      };
    for (const id of ["units", "moves"]) {
      list(id).forEach(
        (btn, i) =>
          (btn.onclick = () => {
            if (id === "units") {
              if (this.flag !== (i === 3)) {
                this.small = false;
                this.banner.reference = false;
              }
              this.g = i;
            } else this.a = i;
            this.frame = 0;
            this.playing = true;
            this.refresh();
          }),
      );
    }
    byId("original").onclick = () => {
      this.reviewing = !this.reviewing;
      this.frame %= this.length;
      this.small = false;
      this.refresh();
    };
    byId("army").onclick = () => {
      this.reviewing = false;
      this.small = !this.small;
      this.refresh();
    };
    byId("loop").onclick = () => {
      this.loop = !this.loop;
      this.sync();
    };
    byId("speed").onchange = () => (this.speed = Number(input("speed").value));
    byId("play").onclick = () => {
      if (!this.playing && Math.floor(this.frame) === this.length - 1) this.frame = 0;
      this.playing = !this.playing;
      this.sync();
      this.paint();
    };
    byId("prev").onclick = () => this.seek(Math.floor(this.frame) - 1);
    byId("next").onclick = () => this.seek(Math.floor(this.frame) + 1);
    input("progress").oninput = () => this.seek(+input("progress").value);
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).tagName === "SELECT") return;
      const btn = ({ Space: "play", ArrowLeft: "prev", ArrowRight: "next" } as Record<string, string>)[e.code];
      if (btn) {
        e.preventDefault();
        byId(btn).click();
      }
      if (e.code === "KeyR") {
        const btn = byId(this.flag ? "source" : "original");
        if (!btn.hidden) btn.click();
      }
      if (!this.flag && /^[1-8]$/.test(e.key)) list("moves")[+e.key - 1].click();
    });
    await this.refresh();
    document.body.classList.add("ready");
  }
  sync() {
    for (const [i, id] of ["units", "moves"].entries()) {
      list(id).forEach((el, j) => active(el, j === [this.g, this.a][i]));
    }
    const flag = this.banner;
    byId("moves").hidden = byId("moveHeading").hidden = this.flag;
    byId("flags").hidden = byId("flagHeading").hidden = !this.flag;
    const controls = [!flag.travel, flag.travel, !flag.blue, flag.blue, flag.reverse, flag.reference];
    list("flags").forEach((btn, i) => active(btn, controls[i]));
    byId("caption").textContent = flag.travel
      ? "往返巡营　·　4 个步态周期"
      : flag.reference
        ? "左侧为录像原帧，右侧为高清逐帧"
        : "录像 9.60–10.20 秒　·　19 帧跑步循环";
    byId("original").hidden = this.flag || !this.review.supports(this.g, this.a);
    active(byId("original"), this.reviewing);
    byId("shortcuts").innerHTML =
      "<kbd>空格</kbd> 播放 / 暂停　<kbd>←</kbd> <kbd>→</kbd> 逐帧　" +
      (this.flag ? "<kbd>R</kbd> 原片对照" : "<kbd>1–8</kbd> 切换动作");
    byId("army").title = this.flag ? "按录像中的角色尺寸显示" : "按战场比例预览一队字兵";

    active(byId("army"), this.small);
    active(byId("loop"), this.loop);
    byId("play").classList.toggle("running", this.playing);
    const title = (this.playing ? "暂停" : "播放") + " (空格)";
    byId("play").title = title;
    byId("play").setAttribute("aria-label", title);
    byId("current").textContent = this.flag
      ? "帅旗 · " + (flag.travel ? "往返跑" : "原地跑")
      : names[this.g] + " · " + actions[this.a];
    byId("method").textContent = this.reviewing
      ? "原片对照"
      : !this.flag && this.a === 5
        ? "格挡推定 · 高清逐帧"
        : "高清逐帧";
    input("progress").max = String(this.length - 1);
    byId("total").textContent = num(this.length);
  }
  async refresh() {
    if (this.flag || !this.review.supports(this.g, this.a)) this.reviewing = false;
    const ticket = ++this.ticket;
    this.ready = false;
    this.sync();
    if (!this.flag) {
      const sheet = await this.frames.loadSheet(this.g, this.a);
      if (ticket !== this.ticket) return;
      this.frames.sheet = sheet;
    }
    this.renderStrip();
    this.ready = true;
    this.paint();
  }
  renderStrip() {
    const strip = byId("strip");
    const total = this.flag ? period : this.length;
    const key = this.flag ? (this.banner.blue ? "blue" : "red") : [this.g, this.a, total].join("-");
    if (strip.dataset.clip === key) return;
    strip.dataset.clip = key;
    strip.classList.toggle("troops", !this.flag);
    strip.style.setProperty("--cols", String(Math.ceil(total / Math.ceil(total / 20))));
    strip.replaceChildren();
    byId("dimensions").textContent = (this.flag ? "640 × 864" : cell + " × " + cell) + "　·　" + total + " 帧";
    for (let i = 0; i < total; i++) {
      const tile = document.createElement("button");
      tile.title = "第 " + (i + 1) + " 帧";
      tile.setAttribute("aria-label", tile.title);
      const thumb = document.createElement("canvas");
      thumb.width = 120;
      thumb.height = this.flag ? 162 : 120;
      const c = thumb.getContext("2d")!;
      c.imageSmoothingQuality = "high";
      if (this.flag) this.banner.thumbnail(c, i);
      else {
        c.translate(60, 60);
        const scale = widePose(this.g, this.a) ? 0.34 : this.a === 6 ? 0.28 : 0.49;
        c.scale(scale, scale);
        if (this.a === 7) {
          const p = this.frames.position(this.g, this.a, i);
          c.translate(-p.x, -p.y);
        }
        this.frames.body(c, this.g, this.a, i);
      }
      tile.append(thumb, document.createTextNode(num(i + 1)));
      tile.onclick = () => this.seek(this.flag ? Math.floor(this.frame / period) * period + i : i);
      strip.append(tile);
    }
  }
  seek(t: number) {
    this.frame = (t + this.length) % this.length;
    this.playing = false;
    this.sync();
    this.paint();
  }
  tick(dt: number) {
    if (!this.ready || !this.playing) return;
    const old = Math.floor(this.frame);
    this.frame += Math.min(0.15, dt) * 30 * this.speed;
    if (this.frame >= this.length) {
      if (this.loop) this.frame %= this.length;
      else {
        this.playing = false;
        this.frame = this.length - 1;
        this.sync();
      }
    }
    if (old !== Math.floor(this.frame)) this.paint();
  }
  paint() {
    if (!this.ready) return;
    const f = Math.floor(this.frame),
      n = this.length;
    if (this.flag) {
      this.banner.draw(this.canvas, this.frames.plate, f, this.small);
    } else if (this.reviewing) this.review.draw(this.canvas, this.frames, this.g, this.a, f);
    else this.arena.draw(this.g, this.a, f, this.small);
    const strip = byId("strip");
    const prev = strip.querySelector('[aria-pressed="true"]') as HTMLElement;
    const next = strip.children[this.flag ? f % period : f] as HTMLElement;
    if (prev !== next) {
      if (prev) active(prev, false);
      active(next, true);
    }
    strip.classList.toggle("flipped", this.flag && this.banner.reverse !== (this.banner.travel && f >= n / 2));
    this.push();
    byId("frame").textContent = num(f + 1);
    input("progress").value = String(f);
    input("progress").style.setProperty("--pct", (f / (n - 1)) * 100 + "%");
  }
}
export function launch(cv: HTMLCanvasElement, upload: () => void) {
  (window as any).inkActive = true;
  const lab = new Lab(cv, upload);
  lab.init().catch((error) => {
    console.error(error);
    byId("loading").textContent = "资源加载失败，请刷新重试";
  });
  return lab;
}
export function fallback() {
  if ((window as any).inkActive) return;
  const cv = document.createElement("canvas");
  cv.width = 1680;
  cv.height = 756;
  byId("stage").appendChild(cv);
  byId("GameDiv").hidden = true;
  byId("engine").textContent = "Canvas 2D";
  const lab = launch(cv, () => {});
  let last = performance.now();
  function run(now: number) {
    lab.tick((now - last) / 1000);
    last = now;
    requestAnimationFrame(run);
  }
  requestAnimationFrame(run);
}
