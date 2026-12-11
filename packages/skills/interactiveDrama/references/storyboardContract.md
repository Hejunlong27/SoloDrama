# 分镜契约

## 数据层级

```text
项目 firstPerson
  └─ 场景 povState
       ├─ 视频片段 clips
       └─ 第一人称分镜 shots
```

生成视频时，`clips` 和 `shots` 按端口顺序一一对应。

## 每个分镜的必要输入

| 字段 | 输入问题 | 输出要求 |
| --- | --- | --- |
| `title` | 这个片段发生了什么 | 简短、可识别 |
| `duration` | 片段多长 | 4–15 秒 |
| `generationMode` | 使用哪种 H3 输入模式 | T2VA/I2VA/FL2VA/L2VA/Ref2VA |
| `action` | 玩家做了什么 | 一个明确动作和可见变化 |
| `gazeTarget` | 玩家看向哪里 | 具体人、物、方向或空间位置 |
| `cameraMotion` | 镜头如何运动 | 类型、幅度、速度、身体来源 |
| `continuity` | 与前后片段如何接上 | 高度、朝向、手、持物、NPC、光线 |
| `references` | 模型依赖什么稳定素材 | 标签、角色、说明、保留方式 |
| `prompt` | 最终给 H3 什么 | 三字段或六段式 |

## 单片段设计

每个片段只承担一个清晰的注意力变化或行动结果：

```text
玩家看到什么
  → 想做什么
  → 伸出手/移动/后退
  → 画面和声音发生什么变化
  → 片段在哪个动作边界结束
```

不在一个 4–15 秒片段里塞入多个无关联事件。需要“发现 → 决定 → 执行”时，优先拆成多个片段或场景。

## 连续性台账

同一场景的记录至少包括：

- 眼睛高度。
- 身体姿态。
- 面向和空间位置。
- 左手、右手和持物。
- 当前视线目标。
- 已知事实。
- NPC 位置和朝向。
- 主光源方向。
- 环境声源。
- 上一片段最后一帧的状态。

跨场景时，如果玩家没有移动、昏迷、换装或拾取物品，连续性必须保留。

## 选择边界

- 选择只发生在场景全部视频片段播放完成后。
- 选项是玩家能执行的第一人称行动。
- 选择后进入的新场景要有新的 `povState`。
- 共享汇合场景必须通过状态字段、对白、道具或环境变化回收前史。
- 不能让选择只改变一句台词，却不改变信息、关系、资源、风险或结局。

## 镜头运动写法

推荐：

```text
POV forward tracking, small amplitude, slow speed, motivated by one cautious step.
POV handheld turn to the right, medium amplitude, fast speed, motivated by a sudden sound.
POV tilt down, small amplitude, slow speed, as the player looks at the recorder.
POV backward tracking, medium amplitude, fast speed, as the player retreats and loses balance.
```

避免：

```text
Cinematic camera orbits the player.
The camera cuts to a third-person view.
The camera flies through the wall.
Reverse shot of the player.
```

## 导出门禁

生成或导出前检查：

- 每个生成节点都有分镜。
- 分镜数量与片段数量一致。
- 顺序与端口顺序一致。
- 时长与片段配置一致。
- 所有提示词符合 H3 字段顺序。
- 第一人称视角和连续性字段完整。
- 参考标签合法且数量符合模式要求。