# 制作可切换的桌宠角色

想先试完整互动，可以直接导入[像素小助手](../../examples/plugins/character-full)。它带有眨眼、瞳孔跟随、任务表情、挥手、四类语录和五组换装。切到「丁香紫」会提供星星发饰，未声明的挥手动作随之隐藏。

[English](characters.en.md)

1. 在「龙娘插件」里导出制作模板，打开 [examples/plugins/character](../../examples/plugins/character)。替换 `assets/idle.webp`。也可以用透明 PNG，记得一起修改清单里的路径。
2. 在 `manifest.json` 填写角色名、作者、简介、版本和唯一编号，例如 `lin.green-tea`。使用格式 3。一个包只表示一个角色。保留同一个编号，升高版本号即可更新。
3. 把 `manifest.json` 和 `assets` 压缩成 ZIP。不要加 `rules.json`、脚本或多余文件。可在源码仓库运行 `npm run check:plugin -- examples/plugins/character`。
4. 在「龙娘插件」导入 ZIP 并选「安装并启用」，到「陪伴配置」点击角色头像。没有单独指定 `icon` 时沿用待机图。

## 可选的互动

只需填写清单里已有的 `character.portrait.idle`。下面展示如何替换整个 `character` 字段的内容。没有对应图片时删掉该项。

```json
{
  "portrait": {
    "idle": "assets/idle.webp",
    "bodyMotion": { "x": 72, "y": 60 },
    "happy": "assets/success.webp",
    "sad": "assets/failure.webp",
    "blink": "assets/closed.webp",
    "gaze": { "pupils": "assets/pupils.webp", "x": 8, "y": 4 },
    "motions": [
      { "id": "wave", "name": "挥手", "frames": [
        { "image": "assets/up.webp", "ms": 350 },
        { "image": "assets/down.webp", "ms": 180 }
      ] }
    ]
  },
  "slots": {
    "clothes": { "label": "衣服", "choices": [
      { "id": "plain", "name": "原版" },
      { "id": "coat", "name": "外套", "layer": "assets/coat.webp" }
    ] }
  },
  "dialogue": { "chat": ["你好呀"], "complete": ["完成啦"] }
}
```

- 待机、闭眼、成败表情和动作帧都是相同尺寸的透明整图。视线跟随需要把双瞳单独画在透明图层上，待机底图保留眼白。用 `x`、`y` 指定双瞳的水平和垂直移动上限，各 0 到 96 像素。
- 可选的 `portrait.bodyMotion` 让整张立绘和叠加层随鼠标轻摆、呼吸，并在任务表情时点头或缩身。使用此字段的包需要支持该字段的宿主版本。`x`、`y` 是原图左上角起算的双眼中点，取整数，分别小于原图宽、高且不小于 0。像素小助手的原图为 144 × 144，双眼中点为 (72, 60)。无需瞳孔层。每个替换 `portrait` 单独声明，省略时沿用旧版行为。关闭动画反馈会停止身体动作，关闭眼睛跟随会让身体回正并保留待机起伏。
- 自定义动作从右键「动作」菜单播放。每个造型最多 16 个动作，每个动作 1 到 120 帧，单帧 16 到 5000 毫秒，总长不超过 30 秒。语录按 `chat`、`complete`、`cancelled`、`error` 分组轮换。
- 部件按 `preset`、`style`、`hair`、`clothes`、`eyes` 排列。每组有名称和 1 到 48 个选项。第一个可用选项是默认值。用 `layer` 添加与底图对齐的透明层，用 `icon` 提供缩略图。整套和画风选项可用独立的 `portrait` 取代原来的整组动作图。用 `"when": {"style":"paper"}` 把选项限定于前面已声明的某种画风。
- 素材直接放在 `assets/` 下，使用静态 PNG 或 WebP。单图最大 2 MiB，宽高各不超过 2048 像素，清单最大 128 KiB。角色 ZIP 最多 384 项，压缩前后各不超过 64 MiB。所有图像合计不超过 268435456 像素。
