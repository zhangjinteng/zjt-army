# 字兵演武 · 单机对战

弓、盾、刀三兵种的单机自动战斗游戏，支持鼠标和触屏操作，横竖屏自适应。入口为 `battle.html`。

## 兵种数值

编辑 [web/battle-config.json](web/battle-config.json)。两军共用一套数据，数组从左往右为 1 至 6 级。只填 5 项时，第 6 级沿用第 5 级的值。JSON 不支持注释或尾逗号。

| 字段 | 单位和规则 |
| --- | --- |
| 攻击距离 | 战场逻辑距离，所有等级共用。竖屏基准为 432 × 960，按单位中心判断起手。 |
| 攻击速度 | 各兵种独立的正数倍率，所有等级共用。默认 1，填 1.5 约快 50%，填 0.5 为半速。同步调整出手、收招和攻击间隔，包括攻城；不改变每击伤害或箭矢飞行速度。 |
| 移动速度 | 每游戏秒移动的基础距离。行军时有个体差异，追敌、避让也会影响速度。 |
| 每次巡营产兵进度 | 分级填 1 至 300 的整数。帅旗每踩到兵营一次增加该数，满 300 出一批，余量保留。例如 100 需 3 次，150 需 2 次。 |
| 每批产兵数量 | 分级填正整数，实际出兵受本方剩余名额限制（弓 30、盾 20、刀 24）。 |
| 攻击力、血量 | 分级填正数，允许小数。攻击力乘以减伤或攻城系数后再四舍五入。 |
| 对目标减伤百分比 | 外层兵种是攻击方，内层是受击方。弓兵下的盾兵填 30 表示箭打盾只造成 70% 伤害。范围 0 到 100，不作用于城防。 |

用 `node tools/check-battle.mjs --check-config` 单独检查配置。`npm test` 分别模拟历史基准和当前配置，原始破城时间断言仅用于历史基准。

两种构建都会复制这份 JSON。已构建的网站只需替换与 `battle.html` 同目录的 `battle-config.json` 并刷新页面，无需重编译。局内重新开始沿用本次加载的数值。若文件无效，页面会提示配置错误。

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
