# 字兵演武 · 单机对战

弓、盾、刀三兵种的单机自动战斗游戏，支持鼠标和触屏操作，横竖屏自适应。入口为 `battle.html`。

## 快速运行

使用 Node.js 22.12+ 和 npm，安装依赖后可直接构建 Canvas 版，无需安装 Cocos Creator。

```sh
npm ci
npm test
npm run build:lite
python3 -m http.server 8080 --bind 127.0.0.1 --directory build/lite
```

打开 [本地对战页](http://127.0.0.1:8080/battle.html)。也可使用其他静态 HTTP 服务托管该目录。

## Cocos Creator 版

安装 Cocos Creator 3.8.7，设置环境变量 `CREATOR` 指向编辑器可执行文件。在已执行 `npm ci` 的项目目录运行：

```sh
npm run build
python3 -m http.server 8080 --bind 127.0.0.1 --directory build/ink
```

访问同一地址。该版本优先使用 Cocos，浏览器不支持 WebGL 时回退到 Canvas。两种构建共用战斗、绘制和输入代码。

## 源码

- [Battle.ts](assets/scripts/Battle.ts)：招兵、布阵、行军、战斗和城防。
- [BattleArt.ts](assets/scripts/BattleArt.ts)、[BattlePage.ts](assets/scripts/BattlePage.ts)：战场渲染、操作和结算。
- [Studio.ts](assets/scripts/Studio.ts)、[Studio.scene](assets/Studio.scene)：Cocos 入口及场景。
- [web](web/)：对战网页和运行素材。构建时从 [lite.ts](tools/lite.ts) 重新打包备用脚本。
- [check-battle.mjs](tools/check-battle.mjs)：战斗逻辑回归测试。

仓库已包含运行所需的图集。构建和运行不需要原始视频、动作预览台或本机缓存。
