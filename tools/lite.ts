import { launchBattle } from "../assets/scripts/BattlePage";
if (!(window as any).battleActive) {
  const canvas = document.createElement("canvas");
  document.querySelector("#GameDiv")!.replaceChildren(canvas);
  const page = launchBattle(canvas, () => {});
  let last = performance.now();
  function frame(t: number) {
    page.tick((t - last) / 1000);
    last = t;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
