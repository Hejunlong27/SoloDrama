# 互动剧情母版 Schema

## 顶层

```ts
type InteractiveDramaProject = {
  kind: "solodramaInteractiveDrama";
  version: 1;
  revision: number;
  title: string;
  startSceneId: string;
  scenes: DramaScene[];
  updatedAt: number;
};
```

- `revision` 和 `updatedAt` 写入时由插件更新；Skill 可以先填 `0`。
- `scenes` 至少 1 个、最多 200 个。
- 所有 ID 使用 UUID 字符串。
- `startSceneId` 必须存在于 `scenes`。

## 场景

```ts
type DramaScene = {
  id: string;
  title: string;
  clips: DramaClip[];
  nextSceneId?: string;
  choices: DramaChoice[];
};
```

- `nextSceneId` 表示自动续接。
- `choices` 表示互动选择。
- 同一个场景不能同时使用 `nextSceneId` 和 `choices`。
- 场景没有两者时是结局。
- `clips` 最多 64 个。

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
- `mimeType` 默认 `video/mp4`。

## 互动选项

```ts
type DramaChoice = {
  id: string;
  label: string;
  targetSceneId: string;
};
```

- 每个场景最多 8 个选项。
- `label` 不能为空。
- `targetSceneId` 必须指向真实场景。

## 完整示例

```json
{
  "kind": "solodramaInteractiveDrama",
  "version": 1,
  "revision": 0,
  "title": "雨夜来客",
  "startSceneId": "10000000-0000-4000-8000-000000000001",
  "updatedAt": 0,
  "scenes": [
    {
      "id": "10000000-0000-4000-8000-000000000001",
      "title": "开场 · 门铃响起",
      "clips": [
        {
          "id": "20000000-0000-4000-8000-000000000001",
          "title": "雨夜门前",
          "sourceNodeId": "生成节点 ID",
          "mimeType": "video/mp4",
          "prompt": "雨夜，主角独自在家，门铃突然响起。"
        }
      ],
      "choices": [
        {
          "id": "30000000-0000-4000-8000-000000000001",
          "label": "开门",
          "targetSceneId": "10000000-0000-4000-8000-000000000002"
        },
        {
          "id": "30000000-0000-4000-8000-000000000002",
          "label": "从猫眼观察",
          "targetSceneId": "10000000-0000-4000-8000-000000000003"
        }
      ]
    },
    {
      "id": "10000000-0000-4000-8000-000000000002",
      "title": "分支 · 开门",
      "clips": [],
      "choices": [],
      "nextSceneId": "10000000-0000-4000-8000-000000000004"
    },
    {
      "id": "10000000-0000-4000-8000-000000000003",
      "title": "分支 · 猫眼",
      "clips": [],
      "choices": []
    },
    {
      "id": "10000000-0000-4000-8000-000000000004",
      "title": "结局 · 来客",
      "clips": [],
      "choices": []
    }
  ]
}
```

## 写入规则

Skill 只负责生成母版。实际制作时通过总控节点的 `node:applyStoryPlan` 创建真实的“互动影游 · 场景”节点和画布连线；不要直接编辑画布 JSON。写入后再由用户在画布中连接视频节点、入口端口和分支端口，并调用 `node:getStory` 与 `node:validateStory` 核对实际结果。
