---
name: character-entrance
description: "让固定角色（IP、吉祥物、虚拟讲解员）在视频里自然出场：先判断角色该不该出现、以什么身份、从哪里来，再用写好的动作渲染成片（镜头从素材拉远、立起、弹出、转身换姿势、跟配音张嘴、离场）。用户说“角色怎么出场”“IP 什么时候出现”“让我的角色讲解这条视频”“给角色做出场动画”“填出场卡”“给角色补姿势图”时使用。不写口播稿，不配音，不做数字人，不剪真人视频。"
---

# 角色出场

一句话：**角色从内容里长出来，一出场就干活。** 内容是主角，角色负责带路。

下面用 `<skill>` 表示本文件所在的文件夹。所有命令都在用户的工作文件夹里运行。

## 先看用户要什么

| 用户要什么 | 读什么 | 交什么 |
|---|---|---|
| 判断角色什么时候出、怎么出 | [references/rules.md](references/rules.md) | 出场卡 + 逐镜表，不用装任何东西 |
| 给角色画姿势图 | [references/poses.md](references/poses.md) | 提示词，或检查过的透明底图 |
| 做出能看的视频 | 三份都读，按下面的步骤做 | 审片版视频 |
| 只想看看效果 | 不用读 | 跑示例，见最后一节 |

## 做成视频的步骤

1. **要齐材料**：口播稿或配音、能展示内容的素材（录屏、成品、照片、原片）、角色图。缺什么就说缺什么，不拿示例机器人冒充用户的角色。用户没说有的素材，不当成有；要补拍、补录的单独列出来。
2. **填出场卡和逐镜表**：按 rules.md 填好给用户看。**用户同意后再往下做**，因为背景图和分镜都跟着它走。用户已经说了直接做，就写明你替他定了哪几样，继续做。
3. **装引擎**（每个工作文件夹一次，要有 Node 18 以上，要联网）：`node <skill>/scripts/entrance.mjs init`
4. **建工程**：`node <skill>/scripts/entrance.mjs new <英文名>`，把素材放进 `videos/<英文名>/`，按 [references/scene.md](references/scene.md) 写 `character/character.json` 和 `scene.json`。
   - 角色图是纯色底的，用 `cutout` 抠成透明底，见 poses.md。
   - 有配音：放 `voice.wav`（mp3、m4a 也行，在 scene.json 里写文件名），字幕放 `voice.srt`。
   - 没配音：把稿子写进 `script.txt`，一行一句，运行 `draft <英文名>`，得到占位音和估算字幕。改了稿子重跑要加 `--force`。交付时说明这是占位音。
5. **检查**：`check <英文名>`。`✗` 必须改；`!` 逐条看，不改要说得出理由。
6. **看图**：`sheet <英文名>`，然后**真的打开拼图看**，对照 rules.md 最后的检查清单。`sheet` 和 `render` 要启动本机浏览器，在沙箱里会失败，见 scene.md 的常见问题。看不清的用 `still <英文名> --at 秒数`。
7. **导出**：20 秒的片子大约要一两分钟，放到后台跑，别因为没输出就中断。想先快看，用 `render <英文名> --fast`（半尺寸）。正式用 `render <英文名>`，左上角带镜头号，方便用户说“S03 改一下”。用户说定稿后再用 `render <英文名> --final` 导出不带镜头号的版本。

成片和自查图在工作文件夹的 `out/<英文名>/`，每次自动加版本号，不覆盖旧的。

## 规矩

- 只用用户自己的角色，或用户有权使用的角色。示例机器人只用来看效果。
- 每期的身份和场景重新想，不照搬示例里的展厅，也不照搬上一期。
- 不改 `engine/src` 里的动作来凑一个镜头。scene.json 做不到的，先告诉用户。
- 没看过图、没听过声音，就直说没看、没听。

## 跑示例

```
node <skill>/scripts/entrance.mjs init
node <skill>/scripts/entrance.mjs new demo --demo
node <skill>/scripts/entrance.mjs draft demo
node <skill>/scripts/entrance.mjs render demo
```
