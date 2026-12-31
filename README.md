# 角色出场 character-entrance

让你自己的固定角色，在视频里自然地出场、讲解、离场。

![示例：镜头从素材拉远，角色弹出来指给你看，再翻页离场](docs/preview.gif)

给 AI 助手用的 skill，适用于 Claude Code、Codex、反重力（Antigravity）等支持 `SKILL.md` 的工具。

## 它做两件事

1. **帮你判断**：这期角色是谁、从哪里来、哪些镜头该出现、哪些不该。
2. **帮你做出来**：镜头从素材拉远、角色立起或弹出、转身换姿势、跟着配音张嘴、离场，直接导出视频。

## 只想试试：用提示词版

不用安装。打开 [提示词版.md](提示词版.md)，复制整段发给任意 AI，再贴上你的稿子。它会告诉你角色什么时候出现、以什么身份出现，并给出姿势图的提示词。它只给方案，不出视频。

## 安装 skill 版

Claude Code，在终端运行：

```bash
git clone https://github.com/moyingyao66/character-entrance.git ~/.claude/skills/character-entrance
```

反重力，在你的工作文件夹里运行：

```bash
git clone https://github.com/moyingyao66/character-entrance.git .agents/skills/character-entrance
```

不会用 git，就点本页绿色的 Code 按钮，选 Download ZIP，解压后把文件夹改名为 `character-entrance`，放进同样的位置。其他工具的 skill 目录看它自己的说明。

要导出视频，电脑上还要有 [Node.js](https://nodejs.org) 18 或更新的版本。第一次会自动下载约 700MB 的渲染引擎。

## 第一次用

新建一个空文件夹，打开你的 AI 助手，说：

> 用 character-entrance 跑一遍示例给我看。

再换成你自己的：

> 用 character-entrance，把这篇稿子做成视频。角色图、素材和配音都在这个文件夹里。

## 你要准备

- 口播稿，最好有配音和字幕文件（.srt）
- 能展示内容的素材：录屏、照片、成品视频
- 角色图：讲解、指向、思考、惊讶，都要透明底。没有的话，skill 里有出图提示词

## 说明

- 不带口播写作、配音和生图功能。
- 示例里的机器人、展厅和齿轮动画都是为这个 skill 画的。
- 目前只在一台 Mac 上测过，Windows 和 Linux 还没试。遇到问题请提 Issue。
- 反重力这类带安全沙箱的工具，会拦住安装和渲染，需要你在弹窗里同意放行。
- 渲染用的是 Remotion。个人和小团队免费，公司到一定规模要买授权，以 [remotion.dev](https://www.remotion.dev/docs/license) 的条款为准。

## 许可

[MIT](LICENSE)。可以免费使用、修改和商用，保留署名就行。Remotion 是第三方软件，按它自己的条款。
