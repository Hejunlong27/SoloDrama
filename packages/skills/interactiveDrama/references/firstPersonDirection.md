# 第一人称导演规范

## 核心原则

第一人称不是把普通镜头文案前面加一个 `POV`。镜头必须像玩家的眼睛一样工作：

1. 镜头位置来自玩家身体。
2. 镜头朝向来自玩家视线。
3. 镜头运动来自呼吸、转头、走路、伸手、后退或失去平衡。
4. 玩家能看到的信息，必须通过视线、声音、触感或已有记忆获得。
5. 玩家做出的选择，必须在随后的可见或可听结果中留下痕迹。

## 玩家契约

写清以下字段：

- 玩家身份：职业、关系、当前处境和叙事目的。
- 眼睛高度：站立、坐下、蹲伏、受伤或交通工具中的高度。
- 惯用手：左手、右手、双手或不显示手。
- 可见身体：允许出现的手、手臂、袖口、腿、鞋尖或衣物边缘。
- 相机风格：呼吸、步态、转头、跑动、倒下和镜头稳定性。
- 运动规则：所有位移必须由身体动作解释。
- 听觉视角：双耳位置、呼吸、衣料、脚步、空间回声和遮挡。
- 禁止项：项目特有的视角破坏表达。

## 场景 POV 状态

每个场景入口至少记录：

| 字段 | 作用 |
| --- | --- |
| `eyeHeight` | 当前眼睛高度 |
| `bodyState` | 站立、蹲伏、受伤、被束缚等 |
| `facing` | 面向和空间关系 |
| `hands` | 双手位置和动作能力 |
| `heldItems` | 当前持物 |
| `knownFacts` | 玩家此刻真正知道的信息 |
| `immediateGoal` | 玩家当前想完成的具体动作 |

`knownFacts` 不是作者全知设定。玩家尚未看到、听到或推断出的信息不能写入。

## 镜头设计

每个分镜必须回答：

- 玩家为什么现在看向这里？
- 玩家正在做什么，动作如何改变画面？
- 视线目标是什么，是否有前景遮挡？
- 镜头运动类型、幅度和速度是什么？
- 画面中允许出现哪些身体部位？
- 上一片段结束时的高度、朝向、双手和持物是什么？
- 场景地理、NPC 位置和光线是否连续？

推荐表达：

```text
First-person POV, eye-level. The player slowly raises the right hand holding the recorder while the left hand stays on the door frame. The camera tilts up with a small amplitude at slow speed as the player follows a sound toward the ceiling. The player's breathing and sleeve rustle remain close to the microphone.
```

避免表达：

- `third-person view`
- `over-the-shoulder shot`
- `reverse shot`
- `objective camera`
- `the camera orbits the player`
- `shows the player from behind`
- 无来源的无人机式、摇臂式或穿墙运动

## 选择与后果

第一人称选择应尽量表现为玩家能执行的行动：

- 看、听、触碰、拿起、放下、靠近、后退、开门、说谎、沉默。
- 选项应出现在片段结束之后，不能截断正在播放的视频。
- 选择后尽快出现第一人称反馈：NPC 反应、环境变化、信息揭露、身体状态或风险变化。
- 汇合点必须记住玩家此前获得或失去的东西。

## 失败信号

出现以下任一情况，必须回到分镜阶段修复：

- 玩家突然看见自己完整身体或面部。
- NPC 在没有声音、影子或视线路径时出现在玩家背后。
- 镜头在玩家没有移动时自行穿行。
- 眼睛高度在片段之间无解释变化。
- 双手或持物消失、换手或改变形状。
- 声音没有空间位置，或配乐压过玩家呼吸和动作反馈。
- 选择后没有可感知后果。