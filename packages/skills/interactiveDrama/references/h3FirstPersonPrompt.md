# H3 第一人称提示词

## 来源与边界

仓库中的 `packages/nodeShared/src/h3PromptGuides.ts` 已保存 MiniMax H3 官方 `h3-prompt-writing` 指南。官方仓库没有单独的“第一人称 Skill”；第一人称通过官方相机运动类型 `POV` 和清晰的视线、身体、动作、声音描述实现。

本规范在官方字段、模式、顺序和标签规则上增加第一人称制作约束。不要改名、重排或删减官方核心字段。

## 模式

| 模式 | 必要输入 | 输出结构 |
| --- | --- | --- |
| `T2VA` | 完整文本时间线 | 三字段 |
| `I2VA` | `<Picture 1>` 首帧 | 首帧对齐指令 + 三字段 |
| `FL2VA` | `<Picture 1>` 首帧、`<Picture 2>` 尾帧 | 首尾帧对齐指令 + 三字段 |
| `L2VA` | `<Picture 1>` 尾帧 | 尾帧对齐指令 + 三字段 |
| `Ref2VA` | 至少一个图片、视频或音频参考 | 六段式 |

## 基础模式字段顺序

```text
integrated_multimodal_description: [Shot 1] ...

overall_soundscape: ...

non_diegetic_music: ...
```

### `integrated_multimodal_description`

写清：

- 第一人称 `POV`、`first-person` 或 `eye-level`。
- 玩家身份、眼睛高度和身体状态。
- 玩家动作、双手、持物和视线目标。
- 镜头运动类型、幅度和速度。
- 环境、NPC、遮挡、光线和可见事件。
- 对白、唱歌和叙事内声音在时间线上的位置。

### `overall_soundscape`

写清：

- 玩家呼吸、衣料摩擦和脚步。
- 动作声、物体接触声和环境空间。
- 声源在玩家双耳空间中的方向、距离和遮挡。
- 对白所在片段和说话者。

### `non_diegetic_music`

只写观众能听到、角色听不到的音乐。没有时写 `N/A`。有音乐时写乐器、速度、动态和变化，不要与叙事内声音混写。

## 首帧与尾帧对齐

I2VA 第一行：

```text
For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.
```

FL2VA 第一行必须说明 `<Picture 1>` 对齐 0.00 秒，`<Picture 2>` 对齐片段结束时间。

L2VA 第一行必须说明 `<Picture 1>` 对齐片段结束时间。

对齐指令后空一行，再写三个核心字段。参考图是约束，不是让模型直接把整张图当作最终构图复制。

## Ref2VA 六段顺序

```text
subject_definitions:
summary:
retention_analysis:
detailed_description:
overall_soundscape:
non_diegetic_music:
```

- `subject_definitions`：定义 `<Subject N>`、`<Picture N>`、`<Video N>`、`<Audio N>` 的内容和用途。
- `summary`：概述目标视频、参考关系和第一人称连续性。
- `retention_analysis`：逐项写 `fully_preserved`、`partially_preserved` 或 `reference`。
- `detailed_description`：按播放顺序写镜头、动作、视线、环境、光线、相机和声音。
- 后两段与基础模式相同。

## 标签规则

- 图片：`<Picture 1>`、`<Picture 2>`。
- 视频：`<Video 1>`、`<Video 2>`。
- 音频：`<Audio 1>`、`<Audio 2>`。
- 可复用主体：`<Subject 1>`、`<Subject 2>`。
- 标签必须在所有段落中保持同一编号和含义。
- 已声明标签必须在对应段落中有定义或保留分析。
- 不得使用未声明的标签。
- `T2VA` 不声明参考素材；`I2VA`、`FL2VA`、`L2VA` 只使用要求的图片标签。

## 单片段时间规则

互动影游按视频片段生成。每个片段提示词只对应一个 `FirstPersonShot`，因此：

- 使用 `[Shot 1]`。
- 不使用 `[Shot 2]`、`[Shot 3]` 等跨片段编号。
- 描述总时长必须与分镜 `duration` 一致。
- 4–15 秒是互动影游分镜的长度范围。
- 需要多个镜头时拆成多个片段，由剧情连接器或选择器连接。

## 第一人称模板

```text
integrated_multimodal_description: [Shot 1] First-person POV, eye-level, live-action cinematic. The player stands before a half-open wooden door, right hand on the handle and left hand holding a recorder. The camera moves forward with small amplitude at slow speed as the player pushes the door open. The player's gaze drops toward shattered glass on the floor.

overall_soundscape: Close first-person breathing and fabric rustle continue; the door hinge creaks from the front-right, and glass fragments shift underfoot in a damp enclosed room.

non_diegetic_music: A low sustained drone at slow tempo, no melodic resolution.
```

## 生成前检查

- 分镜数、视频片段数和端口顺序一致。
- 模式与参考标签匹配。
- 时长在 4–15 秒内。
- 有 `POV`、`first-person` 或 `eye-level`。
- 有眼睛高度、身体、双手、持物、动作、视线、相机和连续性。
- 有第一人称声音环境。
- 没有第三人称、反打、过肩、客观机位或无来源环绕。
- 没有未声明或重复的参考标签。