# 工程文件怎么写

```
工作文件夹/
  engine/                 渲染引擎，init 自动建，不用改
  videos/<英文名>/
    scene.json            分镜
    voice.wav  voice.srt  配音和字幕
    script.txt            没配音时用，一行一句
    world.png  clip.mp4   背景和素材，名字随意
    character/
      character.json  talk.png  point.png ……
  out/<英文名>/           成片和自查图
```

## character.json

```json
{
  "name": "角色名",
  "asymmetric": true,
  "poses": {
    "full":  { "src": "full.png",  "body": "full" },
    "talk":  { "src": "talk.png",  "open": "talk-open.png", "blink": "talk-blink.png", "body": "half" },
    "point": { "src": "point.png", "body": "half" }
  }
}
```

- `body`：`full` 全身，`half` 半身。
- `open`、`blink` 可以不写。要和 `src` 同尺寸；整张图，或者只有嘴、眼睛的透明图都行。
- `asymmetric: true`：左右不对称，检查时不许翻转。
- 姿势名自己起。

## scene.json

```json
{
  "size": [1920, 1080], "fps": 30,
  "audio": "voice.wav", "srt": "voice.srt", "character": "character",
  "shots": [
    { "id": "S01", "source": { "src": "clip.mp4" } },
    {
      "id": "S02", "start": "其实",
      "world": "world.png",
      "source": { "src": "clip.mp4", "box": [48, 9, 44, 44] },
      "reveal": 1.3,
      "cards": [{ "text": "提示词", "at": "提示词", "x": 62, "y": 66 }],
      "actors": [
        { "enter": "popup", "at": "讲解员", "out": "接下来", "x": 24,
          "poses": [{ "pose": "talk" }, { "pose": "point", "at": "提示词" }] }
      ],
      "leave": "turn"
    }
  ]
}
```

**时间**：写秒数（从成片开头算），或者写字幕里的一个词。写词时，从这一镜（离场、换姿势则从上一个动作）往后找第一次出现的地方，位置按字数估算，误差大约零点几秒。要卡得更准，就直接写秒数。每一镜到下一镜的 `start` 结束。

**坐标**：都是画面的百分比，左上角是 0,0。竖屏就把 `size` 改成 `[1080, 1920]`，角色和字卡的默认大小会跟着变。

**字幕占的位置**：贴着画面底部，单行大约占 91%–96% 的高度。横屏一行约 31 个字，竖屏约 17 个字，超过会折成两行，往上多占一截。角色的脸和字卡放在 88% 以上的位置。竖屏的字幕每条写 8–14 个字最稳。

**总长**：不写 `duration` 时，按配音长度再多留 0.3 秒。写得比配音短，后面的会被截掉；写得更长，多出来的部分没有声音。

### 镜头

| 字段 | 含义 |
|---|---|
| `id` | 镜头号，显示在审片版左上角 |
| `start` | 开始时间。第一镜不用写 |
| `world` | 背景图，和画布同比例。角色和素材都放在它上面 |
| `background` | 没有背景图时的底色 |
| `source` | 素材，视频或图片。`src` 文件；`from` 从素材第几秒放；`box` 位置 `[左, 上, 宽, 高]`，不写就是满屏；`radius` 圆角，按成片像素算 |
| `reveal` | 拉远用几秒。开始时素材满屏，再拉远露出整个 `world`。`box` 的宽高百分比要一样 |
| `cards` | 弹出的字卡或图。`text` 或 `src`；`at`、`out`；`x`、`y` 是中心点；`size` 字高，占画面高度的百分比，横屏默认 5，一般 4–7；竖屏默认 3.4，一般 3–4；不自动换行，要换行就写 `\n`；`w` 图片宽，占画面宽度的百分比，默认 20；`color`、`background`；`front: true` 盖在角色前面 |
| `actors` | 角色，见下 |
| `leave` | 怎么换到下一镜，不写就直接切。`turn` 整个画面像一页纸翻走；`pull` 角色抓住画面边缘拉开；`push` 角色顶着画面推走。最后一镜用不了 |
| `leavePose` | `pull`、`push` 时角色用哪个姿势。不写就依次找叫 `pull` / `push` 的姿势，再找 `point` |
| `leaveHand` | 姿势图里手伸向哪边，`right`（默认）或 `left` |

上一镜和这一镜用同一段视频、又没写 `from` 时，会接着放，不会跳回开头。拉远就靠这个接得上。素材的声音不会放出来。

背景图里要给素材留好位置，比如一个空画框，再把 `box` 对准它。

### 角色拉开、推走画面

```json
{ "id": "S03", "start": "第一步", "source": { "src": "clip.mp4" },
  "actors": [{ "enter": "popup", "at": "点", "x": 24, "poses": [{ "pose": "talk" }] }],
  "leave": "pull" }
```

- 由这一镜的最后一个角色来做，所以不要给这个角色写 `out`。
- 换镜前约 0.5 秒，角色自动跑到画面边上抓住；到下一镜的 `start`，画面开始动。`pull` 再走 0.7 秒，`push` 再走 0.9 秒，走完角色也出画了。
- 手伸向右时，`pull` 从右往左拉，`push` 从左往右推。手伸向左就反过来。
- 下一镜的角色要等上一镜的角色走完再出场，不然会同时看到两个人，`check` 会拦。
- 全身立着的角色，伸手那张也要是全身图。

### 角色

| 字段 | 含义 |
|---|---|
| `enter` | `stand` 从脚底立起来，像纸立牌，只用全身图；`popup` 从画面下沿弹上来，用半身图 |
| `at` / `out` | 出场和离场时间。不写 `out` 就留到这一镜结束，跟画面一起切走 |
| `exit` | `fold` 倒下（`stand` 默认）、`drop` 落下去（`popup` 默认）、`none` |
| `x` | 角色中线的横向位置 |
| `foot` | 图片下边缘的位置。`stand` 横屏默认 88、竖屏 82；`popup` 横屏默认 106、竖屏 104，不能小于 104 |
| `height` | 图片高度占画面高度的百分比。`stand` 横屏默认 72、竖屏 34；`popup` 横屏默认 88、竖屏 48 |
| `poses` | 姿势和换姿势的时间，第一个不用写 `at`。`stand` 和 `popup` 都能换姿势。`flip: true` 左右翻转 |
| `sticker` | 白色描边，默认开 |

### 全局开关

`labels` 镜头号、`subtitles` 字幕、`sfx` 音效，默认都开，写 `false` 关掉。`duration` 指定总秒数。`font` 用自己的字体文件，不写就用系统里的中文字体。

## 常见问题

- **AI 助手在沙箱里运行时，`init` 报 403，或 `sheet`、`still`、`render` 报 ErrorEvent**：安装要联网，渲染要启动本机浏览器，沙箱会拦。按工具的正常流程申请在沙箱外运行这几条命令。`new`、`draft`、`check`、`cutout` 不受影响。
- **拼图里角色消失了一帧**：换姿势时正好转到侧面，薄得看不见，是设计好的。连着两帧以上看不见才是问题。
- **字幕里找不到某个词**：要和 `voice.srt` 里写的一模一样，不能跨两条字幕。
- **安装很慢**：第一次要下载几百 MB。国内网络先运行 `npm config set registry https://registry.npmmirror.com`。
- **渲染用的浏览器下载不了**：把环境变量 `ENTRANCE_BROWSER` 设成本机 Chrome 的完整路径，再运行 `init`。
- **系统没有中文字体**（多见于 Linux）：放一个字体文件，在 `font` 里写文件名。
- **想用到自己的 Remotion 工程里**：复制 `engine/src/entrance.tsx` 和 `types.ts`，动作都在里面。
