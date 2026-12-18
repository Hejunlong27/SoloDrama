# 互动剧情母版 Schema

## 硬性规则

1. 所有互动影游固定使用玩家第一人称视角，顶层必须有 `firstPerson` 制作契约。
2. 每个场景都必须有 `povState`，写清玩家在场景入口时的高度、身体、面向、双手、持物、已知事实和即时目标。
3. 每个使用生成视频的场景，`shots` 必须与 `clips` 一一对应，数量和端口顺序一致。
4. 每个分镜时长为 4–15 秒，并选择一个 H3 创作模式：`T2VA`、`I2VA`、`FL2VA`、`L2VA` 或 `Ref2VA`。
5. `integrated_multimodal_description` 必须明确 `POV`、`first-person` 或 `eye-level`，并写清玩家动作、视线目标、相机运动、连续性和第一人称声音环境。
6. 分镜描述属于单次视频生成，只使用 `[Shot 1]`；不得在同一提示词里写 `[Shot 2]` 等跨片段编号。
7. 选项只发生在场景最后一个视频片段之后。一个场景不能同时设置 `nextSceneId` 和 `choices`。
8. 不得编造平台限制、作品案例或未经验证的制作结论。

## 顶层

```ts
type InteractiveDramaProject = {
  kind: "solodramaInteractiveDrama";
  version: 1;
  revision: number;
  title: string;
  startSceneId: string;
  firstPerson: FirstPersonProjectSettings;
  scenes: DramaScene[];
  updatedAt: number;
};
```

- `revision` 和 `updatedAt` 写入时由插件更新；Skill 可以先填 `0`。
- `scenes` 至少 1 个、最多 200 个。
- 所有 ID 使用 UUID 字符串。
- `startSceneId` 必须存在于 `scenes`。

## 第一人称项目契约

```ts
type FirstPersonProjectSettings = {
  perspective: "firstPerson";
  protagonist: string;
  eyeHeight: string;
  handedness: "left" | "right" | "both" | "none";
  visibleBodyParts: string;
  cameraStyle: string;
  movementRules: string;
  audioPerspective: string;
  forbiddenBreaks: string[];
};
```

输入要求：

- `protagonist`：玩家在故事中是谁，不需要写玩家外貌。
- `eyeHeight`：玩家站立、坐下或蹲伏时的基准眼睛高度。
- `visibleBodyParts`：允许进入画面的手、手臂、鞋尖或衣物边缘。`n- `playerOutfit`：玩家固定的外套、内搭、袖口、饰品和持物，所有片段保持一致。`n- `characterReferences`：角色四视图、玩家手部服装参考和环境参考；禁止只依赖单张定妆照。`n- 角色四视图默认版式：左侧 40% 正面特写，右侧 60% 平均分成三份，从左到右为正面全身、侧面全身、背面全身。`n- `referencePrompt` 必须保存这条四视图生成提示词；玩家参考使用左侧手部/躯干特写版本。
- `cameraStyle`：眼睛高度的呼吸、头部转动、步态和镜头稳定性。
- `movementRules`：镜头必须由身体动作驱动，不能出现无来源漂移或环绕。
- `audioPerspective`：以玩家双耳为中心的声音、呼吸、衣料摩擦和空间遮挡。
- `forbiddenBreaks`：项目特有的视角破坏词，例如特定题材中禁止的镜头。

## 场景

```ts
type DramaScene = {
  id: string;
  title: string;
  clips: DramaClip[];
  nextSceneId?: string;
  choices: DramaChoice[];
  povState: FirstPersonPovState;
  shots: FirstPersonShot[];
};
```

```ts
type FirstPersonPovState = {
  eyeHeight: string;
  bodyState: string;
  facing: string;
  hands: string;
  heldItems: string;
  knownFacts: string;
  immediateGoal: string;
};
```

- `povState` 描述场景开始时的玩家世界状态，不描述摄像机本身的独立人格。
- `knownFacts` 只能写玩家此刻真正知道的信息，避免把作者全知信息泄露给玩家。
- `immediateGoal` 是玩家在当前场景想完成的具体动作，不是抽象剧情目标。`n- `spaceLayout`：门、镜台、沙发、人物站位和玩家入口方向。`n- `screenDirection`：固定 180° 轴线和画面左右关系。`n- `lightDirection`：主光、补光、窗外光和环境光方向。`n- `entryAnchor` / `exitAnchor`：连接器两端的匹配镜头，必须描述同一空间位置、服装、双手和光线。
- 同一个场景不能同时使用 `nextSceneId` 和 `choices`。
- 场景没有两者时是结局。
- `clips` 最多 64 个，`shots` 最多 64 个。

## 视频片段

```ts
type DramaClip = {
  id: string;
  title: string;
  sourceNodeId?: string;
  path?: string;
  mimeType: string;
  prompt: string;
};
```

- 绑定现有视频生成节点时填 `sourceNodeId`。
- 使用工作区已有视频时填 `path`，路径必须是工作区相对路径。
- 媒体尚未绑定时可以两者都不填；这时可以规划，但导出前必须补齐。
- `prompt` 可由插件根据对应 `shot` 自动组装；策划阶段应优先把结构化信息写入 `shots`。
- `mimeType` 默认 `video/mp4`。

## 第一人称分镜

```ts
type FirstPersonShot = {
  id: string;
  title: string;
  duration: number;
  generationMode: "T2VA" | "I2VA" | "FL2VA" | "L2VA" | "Ref2VA";
  action: string;
  gazeTarget: string;
  cameraMotion: string;
  continuity: string;
  references: FirstPersonReference[];
  prompt: {
    integratedMultimodalDescription: string;
    overallSoundscape: string;
    nonDiegeticMusic: string;
  };
};
```

- `action`：玩家做了什么，以及动作导致什么可见变化。
- `gazeTarget`：玩家此刻看哪里，为什么看那里。
- `cameraMotion`：镜头运动类型、幅度和速度，必须由身体或头部动作产生。
- `continuity`：眼睛高度、朝向、双手、持物、NPC 位置、光线和上一片段结尾状态。`n- `dialogue`：独立台词字段，包含说话者、台词和表演提示；不写入 H3 画面提示词，避免模型烧录字幕。`n- H3 画面和声音字段只使用正向描述；`forbiddenBreaks` 仅用于校验，不拼入提示词。`n- 连接器目标场景必须有 `entryAnchor`，带出口连接器的场景必须有 `exitAnchor`。
- `overallSoundscape`：呼吸、衣料、脚步、动作声、环境声和空间遮挡。
- `nonDiegeticMusic`：只有观众能听到的配乐；没有时填 `N/A`。

### H3 模式与参考标签

```ts
type FirstPersonReference = {
  id: string;
  label: string;
  role: "character" | "environment" | "prop" | "style" | "video" | "audio";
  description: string;
  retention: "fullyPreserved" | "partiallyPreserved" | "reference";
};
```

- `T2VA`：纯文本生成，不声明参考素材。
- `I2VA`：必须提供 `<Picture 1>`，作为 0.00 秒首帧。
- `FL2VA`：必须提供 `<Picture 1>` 和 `<Picture 2>`，分别作为首帧和尾帧。
- `L2VA`：必须提供 `<Picture 1>`，作为结尾帧。
- `Ref2VA`：至少一个参考素材，可使用 `<Picture N>`、`<Video N>`、`<Audio N>`。
- 标签必须唯一且格式合法；标签定义、保留分析和描述必须使用同一套编号。
- 参考图只提供身份、环境、道具或风格锚点，除非明确要求，否则不能直接当作分镜画面复制。

## 互动选项

```ts
type DramaChoice = {
  id: string;
  label: string;
  targetSceneId: string;
};
```

- 每个场景最多 8 个选项。
- `label` 必须是玩家能理解的第一人称行动或判断。
- 选项必须改变信息、关系、资源、风险或结局之一。
- `targetSceneId` 必须指向真实场景。

## 完整示例

```json
{
  "kind": "solodramaInteractiveDrama",
  "version": 1,
  "revision": 0,
  "title": "门后的声音",
  "startSceneId": "10000000-0000-4000-8000-000000000001",
  "updatedAt": 0,
  "firstPerson": {
    "perspective": "firstPerson",
    "protagonist": "玩家扮演的夜班录音师",
    "eyeHeight": "约 1.68m 站立",
    "handedness": "right",
    "visibleBodyParts": "双手、双臂、鞋尖和外套袖口；不显示玩家面部",
    "cameraStyle": "眼睛高度，带轻微呼吸、转头和步态起伏",
    "movementRules": "镜头位移必须由玩家身体动作产生，禁止无来源环绕和第三人称跟拍",
    "audioPerspective": "以玩家双耳为中心，保留呼吸、衣料摩擦、脚步和门内空间回声",
    "forbiddenBreaks": ["第三人称", "反打", "过肩", "客观机位"]
  },
  "scenes": [
    {
      "id": "10000000-0000-4000-8000-000000000001",
      "title": "门外",
      "clips": [
        {
          "id": "20000000-0000-4000-8000-000000000001",
          "title": "推门前",
          "sourceNodeId": "生成节点 ID",
          "mimeType": "video/mp4",
          "prompt": ""
        }
      ],
      "choices": [
        {
          "id": "30000000-0000-4000-8000-000000000001",
          "label": "推门进入",
          "targetSceneId": "10000000-0000-4000-8000-000000000002"
        }
      ],
      "povState": {
        "eyeHeight": "约 1.68m 站立",
        "bodyState": "站立，肩颈紧绷",
        "facing": "面向半开的木门",
        "hands": "右手握门把，左手扶门框",
        "heldItems": "右手拿着录音笔",
        "knownFacts": "门内刚刚传来玻璃碎裂声",
        "immediateGoal": "确认门内是否有人"
      },
      "shots": [
        {
          "id": "40000000-0000-4000-8000-000000000001",
          "title": "靠近门缝",
          "duration": 5,
          "generationMode": "T2VA",
          "action": "玩家缓慢推门，探头看向地面碎裂的玻璃",
          "gazeTarget": "门缝下沿和地面的玻璃碎片",
          "cameraMotion": "POV forward tracking, small amplitude, slow speed, motivated by the player's step",
          "continuity": "眼睛高度保持约 1.68m，右手持录音笔，门轴声从右前方转到正前方",
          "references": [],
          "prompt": {
            "integratedMultimodalDescription": "[Shot 1] First-person POV, eye-level, live-action cinematic. The player pushes a half-open wooden door and looks down at shattered glass. The camera moves forward with small amplitude at slow speed as the player takes one cautious step.",
            "overallSoundscape": "Close first-person breathing and fabric rustle continue; the door hinge creaks and glass fragments shift underfoot in a damp enclosed room.",
            "nonDiegeticMusic": "A low sustained drone at slow tempo, no melodic resolution."
          }
        }
      ]
    },
    {
      "id": "10000000-0000-4000-8000-000000000002",
      "title": "门内",
      "clips": [],
      "choices": [],
      "povState": {
        "eyeHeight": "约 1.68m 站立",
        "bodyState": "站在门内，呼吸加快",
        "facing": "面向黑暗房间中央",
        "hands": "右手举起录音笔，左手自然下垂",
        "heldItems": "录音笔",
        "knownFacts": "玻璃已经碎裂，房间内有人移动过",
        "immediateGoal": "寻找声音来源"
      },
      "shots": []
    }
  ]
}
```

## 写入规则

Skill 只负责生成母版。实际制作时通过总控节点的 `node:applyStoryPlan` 创建真实的“互动影游 · 场景”节点和画布连线；不要直接编辑画布 JSON。写入后再由用户在画布中连接视频节点、入口端口和分支端口，并调用 `node:getStory` 与 `node:validateStory` 核对实际结果。生成前必须通过第一人称门禁；不得绕过校验直接调用 `node:startGeneration`。