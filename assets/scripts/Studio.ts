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
import { launchBattle } from "./BattlePage";
@_decorator.ccclass("Studio")
export class Studio extends Component {
  private battle: ReturnType<typeof launchBattle>;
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
      this.battle = launchBattle(cv, () => {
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
    }
  }
  update(dt: number) {
    this.battle?.tick(dt);
  }
}
