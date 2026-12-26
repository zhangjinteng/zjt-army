import type { Battle } from "./Battle";

const el = (id: string) => document.getElementById(id)!;

export class BattleReport {
  private deployed = [0, 0, 0];

  // Called once after each logic tick. Count the actual squad, including partial waves.
  observe(b: Battle) {
    for (const { age, squad } of b.flights)
      if (age === 0 && squad[0].team === 0) this.deployed[squad[0].kind] += squad.length;
  }

  show(b: Battle, retired = false) {
    const dialog = el("battle-dialog");
    dialog.dataset.result = b.phase;
    const [own, enemy] = b.hp;
    const reason = !own && !enemy ? "两城同破" : !own ? "我方城防耗尽" : !enemy ? "攻破敌城"
      : own === enemy ? "双方城防相同" : own > enemy ? "我方城防领先" : "敌方城防领先";
    if (retired) el("battle-title").textContent = "鸣金收兵";
    else if (b.phase === "loss" && own > 0) el("battle-title").textContent = "惜败一局";
    const seconds = Math.floor(b.time);
    const clock = [Math.floor(seconds / 60), seconds % 60].map(n => (n < 10 ? "0" : "") + n).join(":");
    el("outcome").textContent = (retired ? "主动撤退" : reason) + "　·　用时 " + clock;
    const max = b.config.rules.health;
    document.querySelectorAll<HTMLElement>("#report .defenses b").forEach((node, i) => {
      node.textContent = String(b.hp[i]);
      node.style.setProperty("--hp", String(b.hp[i] / max));
    });
    el("deployed").textContent = String(this.deployed.reduce((n, count) => n + count, 0));
    el("kills").textContent = String(b.kills);
    el("siege").textContent = String(max - enemy);

    // Troops that have left camp but have not landed yet are still alive.
    const alive = b.counts[0].slice();
    for (const { squad } of b.flights)
      if (squad[0].team === 0) alive[squad[0].kind] += squad.length;
    const body = document.querySelector<HTMLTableSectionElement>("#report tbody")!;
    body.textContent = "";
    this.deployed.forEach((total, i) => {
      const row = body.insertRow();
      const kind = document.createElement("th");
      kind.scope = "row";
      kind.textContent = b.types[i].name;
      row.appendChild(kind);
      for (const n of [total, total - alive[i], alive[i]]) row.insertCell().textContent = String(n);
    });
    el("report").hidden = false;
  }

  // Closing a help or pause dialog must never reset this match's tally.
  clear() {
    delete el("battle-dialog").dataset.result;
    el("report").hidden = true;
  }
}
