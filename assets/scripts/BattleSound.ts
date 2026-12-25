import type { Battle } from "./Battle";
import { dealInterval, Drop, travel } from "./CardMotion";

// Offset and unpitched duration in the single, local mono effects sheet.
const clips = {
  paper: [0, 0.23], bell: [0.28, 0.75], string: [1.08, 0.44], swing: [1.57, 0.53],
  wood: [2.15, 0.15], grit: [2.35, 0.87], bash: [3.27, 1.11],
};
const preference = "zjt-army.muted";

export class BattleSound {
  private context?: AudioContext;
  private bus?: GainNode;
  private buffer?: AudioBuffer;
  private samples?: Promise<ArrayBuffer | undefined>;
  private muted = false;
  private until = new Map<string, number>();
  private ready = false;

  constructor(private button: HTMLElement) {
    try { this.muted = localStorage.getItem(preference) === "1"; } catch {}
    this.sync();
    if (!this.muted) this.preload();
    button.onclick = () => {
      this.muted = !this.muted;
      try { localStorage.setItem(preference, this.muted ? "1" : "0"); } catch {}
      this.sync();
      if (!this.muted) this.unlock();
    };
    // Mobile browsers may permit playback only on release of a touch.
    for (const event of ["pointerdown", "pointerup", "keydown"])
      document.addEventListener(event, () => this.unlock(), true);
  }

  private preload() {
    // Download while the player looks at the camp. AudioContext still needs a gesture.
    return this.samples ??= fetch("sfx/battle.wav")
      .then(r => r.ok ? r.arrayBuffer() : undefined)
      .catch(() => undefined);
  }

  reset() {
    this.ready = false;
    this.until.clear();
  }

  private sync() {
    this.button.dataset.muted = String(this.muted);
    this.button.setAttribute("aria-pressed", String(this.muted));
    this.button.title = this.muted ? "打开音效" : "关闭音效";
    this.button.setAttribute("aria-label", this.button.title);
    if (this.bus) this.bus.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.context!.currentTime, 0.008);
  }

  private unlock() {
    if (this.muted) return;
    if (!this.context) {
      const Context = window.AudioContext || (window as any).webkitAudioContext;
      if (!Context) return;
      try {
        const ctx: AudioContext = this.context = new Context();
        this.bus = ctx.createGain();
        this.bus.gain.value = 0.72;
        this.bus.connect(ctx.destination);
        this.preload().then(bytes => {
          if (!bytes) throw new Error("Missing battle.wav");
          return ctx.decodeAudioData(bytes);
        })
          .then(buffer => { this.buffer = buffer; })
          .catch(() => { this.button.title = "音效加载失败"; });
      } catch { return; }
    }
    if (this.context.state !== "running") this.context.resume().catch(() => {});
  }

  private play(name: keyof typeof clips, volume: number, rate = 1, delay = 0, trim = 1) {
    const ctx = this.context;
    if (!ctx || !this.buffer || this.muted || ctx.state !== "running") return;
    const [offset, length] = clips[name];
    const node = ctx.createBufferSource(), gain = ctx.createGain();
    node.buffer = this.buffer;
    node.playbackRate.value = rate;
    const at = ctx.currentTime + delay, end = at + length * trim / rate;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.setValueAtTime(volume, end - 0.025);
    gain.gain.linearRampToValueAtTime(0, end);
    node.connect(gain).connect(this.bus!);
    node.start(at, offset);
    node.stop(end);
  }

  // Use real time to limit bursts from crowded encounters, even at 3×.
  private allow(group: string, delay: number) {
    const now = this.context!.currentTime;
    if (now < (this.until.get(group) || 0)) return false;
    this.until.set(group, now + delay);
    return true;
  }

  lift() { this.play("paper", 0.24, 1.42); }
  cancel() { this.play("wood", 0.19, 0.76); }
  recruit(count: number) {
    this.play("paper", 0.30);
    this.play("wood", 0.24, 1.12, 0.06);
    for (let i = 0; i < count; i++) {
      this.play("paper", 0.11, 1.45, i * dealInterval, 0.55);
      this.play("wood", 0.18, 1 + i * 0.11, travel.draw + i * dealInterval, 0.7);
    }
  }
  drop(action: Drop, level: number, max: number) {
    if (action === "dig") this.play("grit", 0.38, 1.23, travel.dig);
    else if (action === "merge") {
      this.play("swing", 0.23, 1.48);
      this.play("wood", 0.46, 0.84, travel.merge);
      this.play("bell", 0.2 + level * 0.035, 0.7 + 0.09 * level, 0.18);
      if (level === max) this.play("bash", 0.22, 0.74, 0.18);
      if (!this.muted && window.matchMedia("(pointer: coarse)").matches && navigator.vibrate)
        navigator.vibrate(level === max ? [14, 28, 22] : 10);
    } else this.play("wood", 0.45, action === "store" ? 1.38 : 1, travel[action]);
  }

  observe(b: Battle) {
    const ready = b.buns >= b.cost && b.hand.some(c => !c);
    if (ready && !this.ready) this.play("bell", 0.15, 1.38, 0, 0.5);
    this.ready = ready;
    if (this.muted || !this.buffer) return;
    for (const flight of b.flights) {
      if (flight.age || !this.allow("spawn", 0.14)) continue;
      const n = flight.squad.length;
      this.play("swing", flight.squad[0].team ? 0.075 : 0.11 + 0.02 * n, 1.55 - 0.09 * n);
      this.play("grit", 0.14, 1.46, 0.12, 0.52);
    }
    if (b.shots.some(s => !s.time) && this.allow("release", 0.16)) this.play("string", 0.13, 1.28);
    for (const e of b.effects) {
      if (e.style === "charge" && !e.side && e.time <= 1 / 30 && this.allow("step", 0.14))
        this.play("wood", 0.18, 1.23);
      if (e.time || e.style !== "hit") continue;
      if (!e.target) {
        if (this.allow("wall", 0.28)) this.play("grit", 0.26, 0.83, 0, 0.68);
        continue;
      }
      if (!this.allow("contact", 0.072)) continue;
      if (e.kind === 0) this.play("wood", 0.25, 0.88);
      if (e.kind === 1) this.play("bash", 0.26, 0.82, 0, 0.36);
      if (e.kind === 2) {
        this.play("paper", 0.24, 1.5);
        this.play("bash", 0.12, 1.75, 0.05, 0.35);
      }
    }
  }

  finish(b: Battle) {
    if (b.hp.indexOf(0) >= 0) {
      this.play("bash", 0.47, 0.69);
      this.play("grit", 0.56, 0.8, 0.05);
    }
    if (b.phase === "win") this.play("bell", 0.4, 0.74, 0.5);
  }
}
