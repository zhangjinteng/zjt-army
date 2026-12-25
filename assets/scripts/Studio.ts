import {
  _decorator,
  Component,
  Node,
  Sprite,
  SpriteFrame,
  UITransform,
  Texture2D,
  ImageAsset,
  view,
  ResolutionPolicy,
} from "cc";
import type { Lab } from "./lab";
import { launchBattle } from "./BattlePage";
@_decorator.ccclass("Studio")
export class Studio extends Component {
  private lab: Pick<Lab, "tick">;
  start() {
    const host = window as any;
    if (document.getElementById("cards") && !host.battleActive) {
      view.setDesignResolutionSize(900, 900, ResolutionPolicy.FIXED_HEIGHT);
      view.resizeWithBrowserSize(true);
      const stage = new Node("云关之战");
      stage.layer = this.node.layer;
      this.node.addChild(stage);
      const sprite = stage.addComponent(Sprite);
      sprite.sizeMode = Sprite.SizeMode.CUSTOM;
      const cv = document.createElement("canvas");
      let tex: Texture2D;
      this.lab = launchBattle(cv, () => {
        if (!tex || tex.width !== cv.width || tex.height !== cv.height) {
          sprite.spriteFrame?.destroy();
          tex?.destroy();
          tex = new Texture2D();
          tex.image = new ImageAsset(cv);
          const frame = new SpriteFrame();
          frame.texture = tex;
          sprite.spriteFrame = frame;
          stage.getComponent(UITransform).setContentSize(view.getVisibleSize());
        } else tex.uploadData(cv);
      });
      return;
    }
    if (!host.InkPreview || host.inkActive) return;
    try {
      view.setDesignResolutionSize(1120, 504, ResolutionPolicy.SHOW_ALL);
      const cv = document.createElement("canvas");
      cv.width = 1680;
      cv.height = 756;
      const tex = new Texture2D();
      tex.image = new ImageAsset(cv);
      const frame = new SpriteFrame();
      frame.texture = tex;
      const stage = new Node("演武场");
      stage.layer = this.node.layer;
      this.node.addChild(stage);
      const s = stage.addComponent(Sprite);
      s.sizeMode = Sprite.SizeMode.CUSTOM;
      s.spriteFrame = frame;
      stage.getComponent(UITransform).setContentSize(1120, 504);
      this.lab = host.InkPreview.launch(cv, () => tex.uploadData(cv));
    } catch (error) {
      console.error(error);
      host.InkPreview.fallback();
    }
  }
  update(dt: number) {
    this.lab?.tick(dt);
  }
}
