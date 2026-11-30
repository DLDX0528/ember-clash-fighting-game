# Ember Clash · 烈焰对决

[![make.fun competition](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![make.fun rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/DLDX0528/ember-clash-fighting-game/rank.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![make.fun reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/DLDX0528/ember-clash-fighting-game/reward.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)

一台电脑、一个键盘、两个人的 2D 对战格斗游戏。纯静态文件、离线可玩，
无任何网络请求、无外部资源、无音频/图片文件——所有画面由 Canvas 2D
程序绘制，所有音效由 WebAudio 即时合成。

## 玩法

- 两名角色同屏对战：左边 **Ember 烈焰拳手**（快速、中距离牵制，必杀是
  远程火球「烈焰弹」），右边 **Gale 疾风重拳**（重击、近身压制，必杀是
  突进撞击「疾风冲撞」）。
- 三局两胜，每局 60 秒倒计时；血条、气槽、回合点数、KO 与胜负横幅齐全。
- 标题屏选「1 — VS CPU（电脑对战）」或「2 — 2 PLAYERS（双人对战）」，
  鼠标点选或按数字键，回车开始；终局按 R 再战、按 Esc 回标题。

## 操作

| | P1 Ember | P2 Gale |
|---|---|---|
| 移动 | A / D | ← / → |
| 跳 | W | ↑ |
| 防御（蹲防） | S | ↓ |
| 轻拳 | F | K |
| 重踢 | G | L |
| 必杀 | R | ;（分号） |

防御成功只受 chip 伤害；命中涨气，气满 50 即可放必杀（耗气 50）；
75 帧内连续命中计连击，2 连以上显示 “N HITS!”。

## 本地运行

```sh
node serve.ts
# 打开 http://localhost:8080
```

## 截图

`shots.json` 列出四张截图的拍摄地址（`?shot=<场景>&seed=1`）：
`1-clash.jpg` 对战中段（封面）、`2-title.jpg` 标题屏、
`3-ko.jpg` KO 瞬间、`4-win.jpg` 终局。场景用脚本输入按真实规则把
对局推演到固定帧后定格，种子固定、可复现。

## 文件结构

```
game/index.html        页面壳：1280×720 画布 + 加载入口脚本
game/src/config.js     常量：画布、地面、竞技场、角色数值、配色、按键映射、随机数
game/src/moves.js      招式表 + 招式查询小函数
game/src/fighter.js    角色类：状态机、物理、身体框与攻击框
game/src/combat.js     对局类：回合流程、命中结算、火球、顿帧、计时、KO、连击
game/src/ai.js         电脑对手
game/src/particles.js  粒子：命中火花、格挡火花、尘土、余烬、伤害数字、冲击环
game/src/audio.js      程序化音效
game/src/render.js     绘制：舞台、角色姿态、火球、HUD、横幅、标题屏
game/src/shots.js      截图场景
game/src/main.js       接线：屏幕切换、60Hz 定步长循环、输入处理、截图钩子
main.ts                交件程序（make.fun kit starter）
serve.ts               本地静态服务器（make.fun kit starter）
vendor/makefun-game.ts make.fun dossier 库（kit 原样保留）
```

## 参赛

本作品参加 [make.fun](https://make.fun) 的
[Best two-player fighting game](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
比赛。交件：`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`。
