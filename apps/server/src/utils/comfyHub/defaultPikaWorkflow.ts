const pikaSourceWorkflow: Record<string, unknown> = {
  "id": "5f0e92b1-2fb7-4c6a-95a2-e577ffed51b2",
  "revision": 0,
  "last_node_id": 273,
  "last_link_id": 476,
  "nodes": [
    {
      "id": 148,
      "type": "ModelAttentionBackend",
      "pos": [
        -2626.8304864090474,
        4769.408820808322
      ],
      "size": [
        210,
        58
      ],
      "flags": {},
      "order": 21,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 310
        },
        {
          "label": "attention",
          "name": "attention",
          "type": "COMBO",
          "widget": {
            "name": "attention"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "links": [
            295
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ModelAttentionBackend",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "comfy kitchen attention"
      ],
      "widgets_values_named": {
        "attention": "comfy kitchen attention"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 123,
      "type": "KSamplerSelect",
      "pos": [
        -1258.1862267231832,
        4767.3260782126345
      ],
      "size": [
        230,
        90
      ],
      "flags": {},
      "order": 0,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "采样器",
          "name": "SAMPLER",
          "type": "SAMPLER",
          "links": [
            349
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "KSamplerSelect",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "euler"
      ],
      "widgets_values_named": {
        "sampler_name": "euler"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 173,
      "type": "ConditioningZeroOut",
      "pos": [
        -1258.1862267231832,
        4907.3260782126345
      ],
      "size": [
        230,
        60
      ],
      "flags": {},
      "order": 29,
      "mode": 0,
      "inputs": [
        {
          "label": "条件",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 345
        }
      ],
      "outputs": [
        {
          "label": "条件",
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            346
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ConditioningZeroOut",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 145,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -2391.5702962277514,
        4750.663668306599
      ],
      "size": [
        221.9689772296233,
        82
      ],
      "flags": {},
      "order": 26,
      "mode": 0,
      "inputs": [
        {
          "label": "模型",
          "name": "model",
          "type": "MODEL",
          "link": 295
        }
      ],
      "outputs": [
        {
          "label": "模型",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            471
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "cnr_id": "comfy-core",
        "models": [
          {
            "name": "minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors",
            "directory": "loras",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/loras/minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors"
          }
        ],
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "pika_h3_flex_ref2va_comfy_bf16.safetensors",
        1
      ],
      "widgets_values_named": {
        "lora_name": "pika_h3_flex_ref2va_comfy_bf16.safetensors",
        "strength_model": 1
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 128,
      "type": "CLIPLoader",
      "pos": [
        -3114.3227162685944,
        4873.408388923049
      ],
      "size": [
        408.8328058951629,
        106
      ],
      "flags": {},
      "order": 1,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "CLIP",
          "name": "CLIP",
          "type": "CLIP",
          "links": [
            272
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPLoader",
        "cnr_id": "comfy-core",
        "models": [
          {
            "name": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
            "directory": "text_encoders",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"
          }
        ],
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
        "minimax",
        "default"
      ],
      "widgets_values_named": {
        "clip_name": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
        "type": "minimax",
        "device": "default"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 131,
      "type": "ComfyMathExpression",
      "pos": [
        -2634.6876287082277,
        5611.483897101623
      ],
      "size": [
        230,
        94
      ],
      "flags": {
        "collapsed": true
      },
      "order": 25,
      "mode": 0,
      "inputs": [
        {
          "label": "values.a",
          "name": "values.a",
          "type": "FLOAT,INT,BOOLEAN",
          "link": 261
        },
        {
          "name": "values.b",
          "shape": 7,
          "type": "FLOAT,INT,BOOLEAN",
          "link": null
        },
        {
          "label": "expression",
          "name": "expression",
          "type": "STRING",
          "widget": {
            "name": "expression"
          },
          "link": null
        },
        {
          "name": "values",
          "type": "COMFY_AUTOGROW_V3",
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "FLOAT",
          "name": "FLOAT",
          "type": "FLOAT",
          "links": []
        },
        {
          "label": "INT",
          "name": "INT",
          "type": "INT",
          "links": [
            275,
            303
          ]
        },
        {
          "label": "BOOL",
          "name": "BOOL",
          "type": "BOOLEAN",
          "links": []
        }
      ],
      "properties": {
        "Node name for S&R": "ComfyMathExpression",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17"
      ],
      "widgets_values_named": {
        "expression": "max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 230,
      "type": "LoadImage",
      "pos": [
        -1751.8753932465822,
        5862.161529238853
      ],
      "size": [
        270,
        320
      ],
      "flags": {},
      "order": 2,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            465
          ]
        },
        {
          "label": "遮罩",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "guhaiImageValue": "0 (1).png"
      },
      "widgets_values": [
        "0 (1).png",
        "image"
      ],
      "widgets_values_named": {
        "image": "0 (1).png",
        "upload": "image"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 229,
      "type": "LoadImage",
      "pos": [
        -2054.9762674348144,
        5864.579955700037
      ],
      "size": [
        270,
        320
      ],
      "flags": {},
      "order": 3,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            464
          ]
        },
        {
          "label": "遮罩",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "guhaiImageValue": "0 (1).png"
      },
      "widgets_values": [
        "0 (1).png",
        "image"
      ],
      "widgets_values_named": {
        "image": "0 (1).png",
        "upload": "image"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 232,
      "type": "LoadImage",
      "pos": [
        -2342.5578409736295,
        5859.060655050621
      ],
      "size": [
        270,
        320
      ],
      "flags": {},
      "order": 4,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            463
          ]
        },
        {
          "label": "遮罩",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "guhaiImageValue": "0 (1).png"
      },
      "widgets_values": [
        "0 (1).png",
        "image"
      ],
      "widgets_values_named": {
        "image": "0 (1).png",
        "upload": "image"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 127,
      "type": "UNETLoader",
      "pos": [
        -3118.876139304363,
        4743.041155355208
      ],
      "size": [
        410.3506135737525,
        82
      ],
      "flags": {},
      "order": 5,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "模型",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            310
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "models": [
          {
            "name": "minimax_h3_ref2va_pruned_int8_convrot.safetensors",
            "directory": "diffusion_models",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors"
          }
        ],
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "minimax_h3_fl2va_int8_convrot.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "minimax_h3_fl2va_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 216,
      "type": "PrimitiveStringMultiline",
      "pos": [
        -3114.68762870823,
        5311.483897101623
      ],
      "size": [
        420,
        760
      ],
      "flags": {},
      "order": 6,
      "mode": 0,
      "inputs": [
        {
          "label": "value",
          "name": "value",
          "type": "STRING",
          "widget": {
            "name": "value"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "STRING",
          "name": "STRING",
          "type": "STRING",
          "links": [
            397
          ]
        }
      ],
      "title": "Input Text (Prompt)",
      "properties": {
        "Node name for S&R": "PrimitiveStringMultiline",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "【参考图】\n图1为渡魂茶局旧神残影少女定妆造型（粉发、毛茸茸白耳、发簪、金边红纹和服与浅色内衬、手持折扇）；图2为日式木制茶室与庭院场景参考（低矮木桌、茶具、樱花枝、敞开拉门、雾中石灯笼）；图3为金色折扇与白瓷茶具道具参考。参考图只锁定人物身份、服装、场景结构与道具外形，不引入参考图里的其他人物或构图排版。\n\n【画面】\n写实电影感奇幻短剧，3:4画幅，东方奇幻宿命世界观，低饱和暖灰底色混入清冷雾气与暗金描边，克制疏离氛围；延续本集统一光影。\n\n【镜头与时间轴】\n第001集第1/4段，共12.0秒：\n00-06秒：镜头1｜中景偏特写 → 极缓呼吸推镜｜正前方微俯机位，贴合原图构图调度\n\n* 时长：00—06秒（本镜6秒）\n* 镜头焦距：50mm电影定焦镜头（全画幅等效）。\n* 视角：正面平视微俯。\n* 视觉机位/镜头位置：机位位于木桌前方约1.8米处，少女跪坐偏左，茶具与樱花枝居右前景，拉门与石灯笼在左后景虚化。\n* 视觉主体锁：锁定图1少女身份与服化道、图3折扇归属、图2茶室空间结构。\n* 光影：午后侧逆自然光穿门入室，勾勒粉发与耳毛轮廓，茶烟呈半透明冷白丝状升腾。\n* 人物朝向：【渡魂女】躯干微侧向桌，视线直视镜头正前方。\n* 镜头描述与情绪表演：她左掌托腮，折扇抵住下颌，胸口随慢呼吸微起，白耳尖端轻颤一下，神情冷冽克制。\n* 台词：“茶凉了三回，你才记起回家的路？”（平静微冷，口型清晰）\n* 动作/音效：茶烟袅袅升起，远处古寺钟声低鸣一声，木廊风极轻。禁止BGM，禁止背景音乐、配乐，仅保留原文台词、VO及必要的真实环境音和动作音效。\n* 背景留位/画外锚点：来客留白在镜头前侧画外，不入镜、不抢焦，防多余人影穿帮。\n* 末帧衔接：维持托腮与折扇抵颌姿态，无缝接续镜头2。\n\n06-12秒：镜头2｜近景 → 缓推至胸口特写｜微侧前机位，保持轴线连续\n\n* 时长：06—12秒（本镜6秒）\n* 镜头焦距：85mm电影定焦镜头（全画幅等效）。\n* 视角：斜向微侧视角。\n* 视觉机位/镜头位置：沿原轴线推进至距少女约1.2米，景深收窄，背景石灯笼化作柔和光斑。\n* 视觉主体锁：延续图1少女与图3折扇，茶桌瓷杯保持原位不移。\n* 光影：侧逆光略收，暗部层次加深，金边袖口与发饰反光克制显现。\n* 人物朝向：【渡魂女】视线锁定画外来客方向，微压下颌。\n* 镜头描述与情绪表演：她指节微收，目光由疏离转为审视，眼睫轻眨后定格压迫感。\n* 台词：“这具皮囊，借得够久了。”（低沉压迫，尾音收紧）\n* 动作/音效：瓷杯桌面极轻微震、衣料摩挲声与茶汤细响。禁止BGM，禁止背景音乐、配乐，仅保留原文台词、VO及必要的真实环境音和动作音效。\n* 背景留位/画外锚点：右侧樱花枝虚化留作景深遮挡，画面内无新增人物或道具。\n* 末帧衔接：定格冷冽凝视与微抬扇骨的预备态，衔接第2段开场。\n\n【声音】\n真实同期声与中文台词，口型与台词对齐；无背景音乐、无字幕、无屏幕文字。音效：远钟低鸣、茶烟轻响、衣料微摩、瓷杯极轻震颤；环境音延续；渡魂女：（冷冽克制）茶凉了三回，你才记起回家的路？（低沉压迫）这具皮囊，借得够久了。；\n\n【必须保持】\n人物面容、发型、服装全程一致；场景光线与道具位置连贯；动作起终状态清楚；不换脸、不多出手指、不出现多余人物。"
      ],
      "widgets_values_named": {
        "value": "【参考图】\n图1为渡魂茶局旧神残影少女定妆造型（粉发、毛茸茸白耳、发簪、金边红纹和服与浅色内衬、手持折扇）；图2为日式木制茶室与庭院场景参考（低矮木桌、茶具、樱花枝、敞开拉门、雾中石灯笼）；图3为金色折扇与白瓷茶具道具参考。参考图只锁定人物身份、服装、场景结构与道具外形，不引入参考图里的其他人物或构图排版。\n\n【画面】\n写实电影感奇幻短剧，3:4画幅，东方奇幻宿命世界观，低饱和暖灰底色混入清冷雾气与暗金描边，克制疏离氛围；延续本集统一光影。\n\n【镜头与时间轴】\n第001集第1/4段，共12.0秒：\n00-06秒：镜头1｜中景偏特写 → 极缓呼吸推镜｜正前方微俯机位，贴合原图构图调度\n\n* 时长：00—06秒（本镜6秒）\n* 镜头焦距：50mm电影定焦镜头（全画幅等效）。\n* 视角：正面平视微俯。\n* 视觉机位/镜头位置：机位位于木桌前方约1.8米处，少女跪坐偏左，茶具与樱花枝居右前景，拉门与石灯笼在左后景虚化。\n* 视觉主体锁：锁定图1少女身份与服化道、图3折扇归属、图2茶室空间结构。\n* 光影：午后侧逆自然光穿门入室，勾勒粉发与耳毛轮廓，茶烟呈半透明冷白丝状升腾。\n* 人物朝向：【渡魂女】躯干微侧向桌，视线直视镜头正前方。\n* 镜头描述与情绪表演：她左掌托腮，折扇抵住下颌，胸口随慢呼吸微起，白耳尖端轻颤一下，神情冷冽克制。\n* 台词：“茶凉了三回，你才记起回家的路？”（平静微冷，口型清晰）\n* 动作/音效：茶烟袅袅升起，远处古寺钟声低鸣一声，木廊风极轻。禁止BGM，禁止背景音乐、配乐，仅保留原文台词、VO及必要的真实环境音和动作音效。\n* 背景留位/画外锚点：来客留白在镜头前侧画外，不入镜、不抢焦，防多余人影穿帮。\n* 末帧衔接：维持托腮与折扇抵颌姿态，无缝接续镜头2。\n\n06-12秒：镜头2｜近景 → 缓推至胸口特写｜微侧前机位，保持轴线连续\n\n* 时长：06—12秒（本镜6秒）\n* 镜头焦距：85mm电影定焦镜头（全画幅等效）。\n* 视角：斜向微侧视角。\n* 视觉机位/镜头位置：沿原轴线推进至距少女约1.2米，景深收窄，背景石灯笼化作柔和光斑。\n* 视觉主体锁：延续图1少女与图3折扇，茶桌瓷杯保持原位不移。\n* 光影：侧逆光略收，暗部层次加深，金边袖口与发饰反光克制显现。\n* 人物朝向：【渡魂女】视线锁定画外来客方向，微压下颌。\n* 镜头描述与情绪表演：她指节微收，目光由疏离转为审视，眼睫轻眨后定格压迫感。\n* 台词：“这具皮囊，借得够久了。”（低沉压迫，尾音收紧）\n* 动作/音效：瓷杯桌面极轻微震、衣料摩挲声与茶汤细响。禁止BGM，禁止背景音乐、配乐，仅保留原文台词、VO及必要的真实环境音和动作音效。\n* 背景留位/画外锚点：右侧樱花枝虚化留作景深遮挡，画面内无新增人物或道具。\n* 末帧衔接：定格冷冽凝视与微抬扇骨的预备态，衔接第2段开场。\n\n【声音】\n真实同期声与中文台词，口型与台词对齐；无背景音乐、无字幕、无屏幕文字。音效：远钟低鸣、茶烟轻响、衣料微摩、瓷杯极轻震颤；环境音延续；渡魂女：（冷冽克制）茶凉了三回，你才记起回家的路？（低沉压迫）这具皮囊，借得够久了。；\n\n【必须保持】\n人物面容、发型、服装全程一致；场景光线与道具位置连贯；动作起终状态清楚；不换脸、不多出手指、不出现多余人物。"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 115,
      "type": "ResolutionSelector",
      "pos": [
        -2674.6876287082277,
        5311.483897101623
      ],
      "size": [
        270,
        170
      ],
      "flags": {},
      "order": 7,
      "mode": 0,
      "showAdvanced": false,
      "inputs": [
        {
          "label": "aspect_ratio",
          "name": "aspect_ratio",
          "type": "COMBO",
          "widget": {
            "name": "aspect_ratio"
          },
          "link": null
        },
        {
          "label": "megapixels",
          "name": "megapixels",
          "type": "FLOAT",
          "widget": {
            "name": "megapixels"
          },
          "link": null
        },
        {
          "label": "multiple",
          "name": "multiple",
          "type": "INT",
          "widget": {
            "name": "multiple"
          },
          "link": null
        },
        {
          "label": "preview",
          "name": "preview",
          "shape": 7,
          "type": "RESOLUTION_PREVIEW",
          "widget": {
            "name": "preview"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "links": [
            276
          ]
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "links": [
            277
          ]
        }
      ],
      "title": "Resolution Selector (Size)",
      "properties": {
        "Node name for S&R": "ResolutionSelector",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "9:16 (Portrait Widescreen)",
        1,
        32
      ],
      "widgets_values_named": {
        "aspect_ratio": "9:16 (Portrait Widescreen)",
        "megapixels": 1,
        "multiple": 32
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 153,
      "type": "ModelPreviewOverrideKJ",
      "pos": [
        -2087.4518426430473,
        4767.045730681723
      ],
      "size": [
        430,
        560
      ],
      "flags": {},
      "order": 32,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 454
        },
        {
          "label": "vae",
          "name": "vae",
          "shape": 7,
          "type": "VAE",
          "link": null
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "shape": 7,
          "type": "VAE",
          "link": null
        },
        {
          "label": "max_resolution",
          "name": "max_resolution",
          "type": "INT",
          "widget": {
            "name": "max_resolution"
          },
          "link": null
        },
        {
          "label": "jpeg_quality",
          "name": "jpeg_quality",
          "type": "INT",
          "widget": {
            "name": "jpeg_quality"
          },
          "link": null
        },
        {
          "label": "suppress_default_preview",
          "name": "suppress_default_preview",
          "type": "BOOLEAN",
          "widget": {
            "name": "suppress_default_preview"
          },
          "link": null
        },
        {
          "label": "preview_frames",
          "name": "preview_frames",
          "type": "INT",
          "widget": {
            "name": "preview_frames"
          },
          "link": 303
        },
        {
          "label": "preview_fps",
          "name": "preview_fps",
          "type": "INT",
          "widget": {
            "name": "preview_fps"
          },
          "link": null
        },
        {
          "label": "tiny_vae",
          "name": "tiny_vae",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "tiny_vae"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "MODEL",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            344,
            408
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ModelPreviewOverrideKJ",
        "cnr_id": "comfyui-kjnodes",
        "ver": "57105374f47d0fbb49c9c3926fb981702e0a4b5c",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {
          "preview_frames": true
        },
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        },
        "kjPovPanelH": 60
      },
      "widgets_values": [
        1024,
        80,
        true,
        1,
        12,
        "taeh3.safetensors",
        ""
      ],
      "widgets_values_named": {
        "max_resolution": 1024,
        "jpeg_quality": 80,
        "suppress_default_preview": true,
        "preview_frames": 1,
        "preview_fps": 12,
        "tiny_vae": "taeh3.safetensors",
        "preview": ""
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 122,
      "type": "VAEDecode",
      "pos": [
        -321.5430032860258,
        4884.6039660314655
      ],
      "size": [
        230,
        80
      ],
      "flags": {
        "collapsed": false
      },
      "order": 35,
      "mode": 0,
      "inputs": [
        {
          "label": "Latent",
          "name": "samples",
          "type": "LATENT",
          "link": 351
        },
        {
          "label": "VAE",
          "name": "vae",
          "type": "VAE",
          "link": 394
        }
      ],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            432
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecode",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 121,
      "type": "VAEDecodeAudio",
      "pos": [
        -311.5430032860258,
        5184.6039660314655
      ],
      "size": [
        230,
        80
      ],
      "flags": {
        "collapsed": false
      },
      "order": 36,
      "mode": 0,
      "inputs": [
        {
          "label": "Latent",
          "name": "samples",
          "type": "LATENT",
          "link": 353
        },
        {
          "label": "VAE",
          "name": "vae",
          "type": "VAE",
          "link": 369
        }
      ],
      "outputs": [
        {
          "label": "音频",
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            433
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecodeAudio",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 249,
      "type": "CreateVideo",
      "pos": [
        -341.54300328602557,
        5004.6039660314655
      ],
      "size": [
        270,
        174
      ],
      "flags": {},
      "order": 37,
      "mode": 0,
      "inputs": [
        {
          "label": "images",
          "name": "images",
          "type": "IMAGE",
          "link": 432
        },
        {
          "label": "audio",
          "name": "audio",
          "shape": 7,
          "type": "AUDIO",
          "link": 433
        },
        {
          "label": "fps",
          "name": "fps",
          "type": "FLOAT",
          "widget": {
            "name": "fps"
          },
          "link": null
        },
        {
          "label": "bit_depth",
          "name": "bit_depth",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "bit_depth"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "VIDEO",
          "name": "VIDEO",
          "type": "VIDEO",
          "links": [
            434
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CreateVideo",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        24,
        8,
        "sRGB",
        "auto",
        "none"
      ],
      "widgets_values_named": {
        "fps": 24,
        "bit_depth": 8,
        "color_space": "sRGB",
        "chroma_subsampling": "auto",
        "codec": "none"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 247,
      "type": "Any Switch (rgthree)",
      "pos": [
        -844.6055961637287,
        5460.043550817211
      ],
      "size": [
        270,
        110
      ],
      "flags": {},
      "order": 38,
      "mode": 0,
      "inputs": [
        {
          "dir": 3,
          "label": "输入_01",
          "name": "any_01",
          "type": "VIDEO",
          "link": 434
        },
        {
          "dir": 3,
          "label": "输入_02",
          "name": "any_02",
          "type": "VIDEO",
          "link": null
        },
        {
          "dir": 3,
          "label": "输入_03",
          "name": "any_03",
          "type": "VIDEO",
          "link": null
        },
        {
          "dir": 3,
          "label": "输入_04",
          "name": "any_04",
          "type": "VIDEO",
          "link": null
        },
        {
          "dir": 3,
          "name": "any_05",
          "type": "VIDEO",
          "link": null
        }
      ],
      "outputs": [
        {
          "dir": 4,
          "label": "VIDEO",
          "name": "*",
          "shape": 3,
          "type": "VIDEO",
          "links": [
            435
          ]
        }
      ],
      "properties": {
        "cnr_id": "rgthree-comfy",
        "ver": "2c5342a8cb0eaecaabf61435a5f37dd594c510ba",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 136,
      "type": "MiniMaxH3ReferenceToVideo",
      "pos": [
        -1598.186226723183,
        4767.3260782126345
      ],
      "size": [
        320,
        604
      ],
      "flags": {},
      "order": 27,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 272
        },
        {
          "label": "vae",
          "name": "vae",
          "shape": 7,
          "type": "VAE",
          "link": 395
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "shape": 7,
          "type": "VAE",
          "link": 368
        },
        {
          "label": "ref_images.ref_image_0",
          "name": "ref_images.ref_image_0",
          "shape": 7,
          "type": "IMAGE",
          "link": 457
        },
        {
          "name": "ref_images.ref_image_1",
          "shape": 7,
          "type": "IMAGE",
          "link": 459
        },
        {
          "name": "ref_images.ref_image_2",
          "shape": 7,
          "type": "IMAGE",
          "link": 461
        },
        {
          "label": "ref_videos.ref_video_0",
          "name": "ref_videos.ref_video_0",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        },
        {
          "label": "ref_video_audios.ref_video_audio_0",
          "name": "ref_video_audios.ref_video_audio_0",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "ref_audios.ref_audio_0",
          "name": "ref_audios.ref_audio_0",
          "shape": 7,
          "type": "AUDIO",
          "link": 474
        },
        {
          "name": "ref_audios.ref_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": 475
        },
        {
          "name": "ref_audios.ref_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": 476
        },
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "widget": {
            "name": "prompt"
          },
          "link": 397
        },
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 276
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 277
        },
        {
          "label": "length",
          "name": "length",
          "type": "INT",
          "widget": {
            "name": "length"
          },
          "link": 275
        },
        {
          "label": "ref_image_size",
          "name": "ref_image_size",
          "type": "COMBO",
          "widget": {
            "name": "ref_image_size"
          },
          "link": null
        },
        {
          "name": "ref_images.ref_image_3",
          "shape": 7,
          "type": "IMAGE",
          "link": 466
        },
        {
          "name": "ref_images.ref_image_4",
          "shape": 7,
          "type": "IMAGE",
          "link": 469
        },
        {
          "name": "ref_images.ref_image_5",
          "shape": 7,
          "type": "IMAGE",
          "link": 468
        },
        {
          "name": "ref_images.ref_image_6",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        },
        {
          "name": "ref_video_audios.ref_video_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "name": "ref_video_audios.ref_video_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "name": "ref_images",
          "type": "COMFY_AUTOGROW_V3",
          "link": null
        },
        {
          "name": "ref_videos",
          "type": "COMFY_AUTOGROW_V3",
          "link": null
        },
        {
          "name": "ref_video_audios",
          "type": "COMFY_AUTOGROW_V3",
          "link": null
        },
        {
          "name": "ref_audios",
          "type": "COMFY_AUTOGROW_V3",
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "links": [
            343,
            345
          ]
        },
        {
          "label": "LATENT",
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            348
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3ReferenceToVideo",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {
          "width": true,
          "length": true,
          "prompt": true,
          "height": true
        },
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "",
        1344,
        768,
        124,
        "max"
      ],
      "widgets_values_named": {
        "prompt": "",
        "width": 1344,
        "height": 768,
        "length": 124,
        "ref_image_size": "max"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 215,
      "type": "VAELoader",
      "pos": [
        -3114.300556276475,
        5026.701424462509
      ],
      "size": [
        404.27938285939626,
        58
      ],
      "flags": {},
      "order": 8,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "VAE",
          "type": "VAE",
          "links": [
            394,
            395,
            396
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "models": [
          {
            "directory_invalid": true,
            "name": "minimax_h3_video_vae_fp16.safetensors",
            "directory": "vae",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/vae/minimax_h3_video_vae_fp16.safetensors"
          }
        ],
        "ver": "0.33.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "minimax_h3_video_vae_int8_convrot.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "minimax_h3_video_vae_int8_convrot.safetensors"
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 184,
      "type": "VAELoader",
      "pos": [
        -3109.7551157003254,
        5144.359555205722
      ],
      "size": [
        395.17253678786255,
        58
      ],
      "flags": {},
      "order": 9,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "VAE",
          "type": "VAE",
          "links": [
            368,
            369
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "minimax_h3_audio_vae_fp32.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "minimax_h3_audio_vae_fp32.safetensors"
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 228,
      "type": "LoadImage",
      "pos": [
        -2058.6139883173832,
        5461.674704342617
      ],
      "size": [
        270,
        320
      ],
      "flags": {},
      "order": 10,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            458
          ]
        },
        {
          "label": "遮罩",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "guhaiImageValue": "jimeng-2026-10-10-7712-cinematic full-body shot, young female C....png"
      },
      "widgets_values": [
        "jimeng-2026-10-10-7712-cinematic full-body shot, young female C....png",
        "image"
      ],
      "widgets_values_named": {
        "image": "jimeng-2026-10-10-7712-cinematic full-body shot, young female C....png",
        "upload": "image"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 231,
      "type": "LoadImage",
      "pos": [
        -1751.1227613398437,
        5460.385225741544
      ],
      "size": [
        270,
        320
      ],
      "flags": {},
      "order": 11,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            460
          ]
        },
        {
          "label": "遮罩",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "guhaiImageValue": "jimeng-2026-10-09-3800-场景描述：空间结构为地势起伏剧烈、乱石嶙峋的后山竹林洼地与深处陡峭断崖。主要自然....png"
      },
      "widgets_values": [
        "jimeng-2026-10-09-3800-场景描述：空间结构为地势起伏剧烈、乱石嶙峋的后山竹林洼地与深处陡峭断崖。主要自然....png",
        "image"
      ],
      "widgets_values_named": {
        "image": "jimeng-2026-10-09-3800-场景描述：空间结构为地势起伏剧烈、乱石嶙峋的后山竹林洼地与深处陡峭断崖。主要自然....png",
        "upload": "image"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 227,
      "type": "LoadImage",
      "pos": [
        -2330.829327093625,
        5467.005847015349
      ],
      "size": [
        244.39392824182187,
        326
      ],
      "flags": {},
      "order": 12,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "label": "图像",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            456
          ]
        },
        {
          "label": "遮罩",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "guhaiImageValue": "MODE01_MOSS_SFT_20261228163506_00001_.png"
      },
      "widgets_values": [
        "MODE01_MOSS_SFT_20261228163506_00001_.png",
        "image"
      ],
      "widgets_values_named": {
        "image": "MODE01_MOSS_SFT_20261228163506_00001_.png",
        "upload": "image"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 132,
      "type": "PrimitiveFloat",
      "pos": [
        -2674.6876287082277,
        5541.483897101623
      ],
      "size": [
        270,
        90
      ],
      "flags": {},
      "order": 13,
      "mode": 0,
      "inputs": [
        {
          "label": "value",
          "name": "value",
          "type": "FLOAT",
          "widget": {
            "name": "value"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "FLOAT",
          "name": "FLOAT",
          "type": "FLOAT",
          "links": [
            261
          ]
        }
      ],
      "title": "Float (Duration)",
      "properties": {
        "Node name for S&R": "PrimitiveFloat",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        10
      ],
      "widgets_values_named": {
        "value": 10
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 248,
      "type": "SaveVideo",
      "pos": [
        -1108.9038392944992,
        5458.552335163361
      ],
      "size": [
        210,
        494.25
      ],
      "flags": {},
      "order": 39,
      "mode": 0,
      "inputs": [
        {
          "label": "video",
          "name": "video",
          "type": "VIDEO",
          "link": 435
        },
        {
          "label": "filename_prefix",
          "name": "filename_prefix",
          "type": "STRING",
          "widget": {
            "name": "filename_prefix"
          },
          "link": null
        },
        {
          "label": "format",
          "name": "format",
          "type": "COMFY_DYNAMICCOMBO_V3",
          "widget": {
            "name": "format"
          },
          "link": null
        },
        {
          "label": "codec",
          "name": "codec",
          "shape": 7,
          "type": "COMFY_DYNAMICCOMBO_V3",
          "widget": {
            "name": "codec"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "video_url",
          "name": "video",
          "type": "VIDEO",
          "links": null
        },
        {
          "label": "video",
          "name": "video",
          "type": "VIDEO",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "SaveVideo",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "LQ-",
        "auto",
        "auto",
        "auto"
      ],
      "widgets_values_named": {
        "filename_prefix": "LQ-",
        "format": "auto",
        "format.codec": "auto",
        "codec": "auto"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 226,
      "type": "MarkdownNote",
      "pos": [
        -423.060810964615,
        4756.121773710056
      ],
      "size": [
        470,
        560
      ],
      "flags": {},
      "order": 14,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "- **seed (666)**：随机种子，决定初始噪声。\n- **生成后控制 (fixed)**：ComfyUI 标准种子策略：`fixed`=每次生成种子不变（可复现）；另有 `randomize/increment/decrement` 等。\n- **cfg (1.0)**：Classifier‑Free Guidance 强度。1.0 相当于不做引导（少步蒸馏模型的典型用法）；调高会增强提示词遵循度，但少步模型上容易出伪影。代码默认是 5.0，你这里改成了 1.0。\n- **transition_step (6)**：低分辨率阶段执行的去噪步数，即论文中的过渡边界 $t_r$。含义：前 6 步在低分辨率跑，第 7 步起 lift 到全分辨率继续。对 N 步调度有效范围为 1~N‑1；论文对 8 步模型用 6，H3 属于实验性沿用。调大=更省算力但过渡更晚，调小=更早进入全分辨率、更慢但更稳。\n- **lowres_scale (0.50)**：低分辨率前缀的空间缩放。0.5 = 宽高各减半 = token 数约 1/4（省约 4 倍计算）。范围 0.25~1.0；设 1.0 则不缩放但仍会执行过渡和重新加噪。\n- **rho (0.00)**：伪影感知校正比例——过渡时把“风险最高”的时空位置中多大比例向像素‑VAE 锚点校正。0 = 完全跳过像素路由和校正，只依赖外部 latent 上采样器（H3 的默认做法，省一次 VAE 往返）。若用 `upscaler_model=none` 走论文 SelfLift‑zero 路线，建议从 ~0.6 起步。\n- **w_min (0.50) / w_max (1.00)**：被选中掩码内校正强度的下限/上限（约束）$0\\le w\\_min\\le w\\_max\\le1$。$w\\_max=1$ 表示最高风险位置完全拉向像素锚点，$w\\_min$ 是最低校正力度。论文图像设置是 0.5/1.0；代码注释提到 H3 因 nearest‑lift 误差分布广，有时需要 $w\\_min=1.0$。注意：当前 rho=0，这两个值实际不生效；把两者都设 0 也会跳过像素路由。\n- **upscaler_model (minimax_h3_bf16_CONSERVATIVE_v5.safetensors)**：过渡时把低分辨率 latent 抬升到目标分辨率的学习型 3D 卷积直接上采样器。选 `none` 则用最近邻插值（论文 SelfLift‑zero 路线）。你这里加载了外部 H3 checkpoint；代码提示\"外部 upscaler + rho>0\"属于混合实验，并非论文定义的配置。\n- **highres_tiling（高分辨率分块：关闭）**：可选实验开关。开启后在高分辨率准备阶段按可用显存自动选 1~8 个空间 tile 分块处理，用于省显存；音频输入和参考保持完整，但只保留第一个 tile 的音频预测，质量和速度可能变化。当前关闭=全分辨率一次性处理。\n"
      ],
      "widgets_values_named": {
        "text": "- **seed (666)**：随机种子，决定初始噪声。\n- **生成后控制 (fixed)**：ComfyUI 标准种子策略：`fixed`=每次生成种子不变（可复现）；另有 `randomize/increment/decrement` 等。\n- **cfg (1.0)**：Classifier‑Free Guidance 强度。1.0 相当于不做引导（少步蒸馏模型的典型用法）；调高会增强提示词遵循度，但少步模型上容易出伪影。代码默认是 5.0，你这里改成了 1.0。\n- **transition_step (6)**：低分辨率阶段执行的去噪步数，即论文中的过渡边界 $t_r$。含义：前 6 步在低分辨率跑，第 7 步起 lift 到全分辨率继续。对 N 步调度有效范围为 1~N‑1；论文对 8 步模型用 6，H3 属于实验性沿用。调大=更省算力但过渡更晚，调小=更早进入全分辨率、更慢但更稳。\n- **lowres_scale (0.50)**：低分辨率前缀的空间缩放。0.5 = 宽高各减半 = token 数约 1/4（省约 4 倍计算）。范围 0.25~1.0；设 1.0 则不缩放但仍会执行过渡和重新加噪。\n- **rho (0.00)**：伪影感知校正比例——过渡时把“风险最高”的时空位置中多大比例向像素‑VAE 锚点校正。0 = 完全跳过像素路由和校正，只依赖外部 latent 上采样器（H3 的默认做法，省一次 VAE 往返）。若用 `upscaler_model=none` 走论文 SelfLift‑zero 路线，建议从 ~0.6 起步。\n- **w_min (0.50) / w_max (1.00)**：被选中掩码内校正强度的下限/上限（约束）$0\\le w\\_min\\le w\\_max\\le1$。$w\\_max=1$ 表示最高风险位置完全拉向像素锚点，$w\\_min$ 是最低校正力度。论文图像设置是 0.5/1.0；代码注释提到 H3 因 nearest‑lift 误差分布广，有时需要 $w\\_min=1.0$。注意：当前 rho=0，这两个值实际不生效；把两者都设 0 也会跳过像素路由。\n- **upscaler_model (minimax_h3_bf16_CONSERVATIVE_v5.safetensors)**：过渡时把低分辨率 latent 抬升到目标分辨率的学习型 3D 卷积直接上采样器。选 `none` 则用最近邻插值（论文 SelfLift‑zero 路线）。你这里加载了外部 H3 checkpoint；代码提示\"外部 upscaler + rho>0\"属于混合实验，并非论文定义的配置。\n- **highres_tiling（高分辨率分块：关闭）**：可选实验开关。开启后在高分辨率准备阶段按可用显存自动选 1~8 个空间 tile 分块处理，用于省显存；音频输入和参考保持完整，但只保留第一个 tile 的音频预测，质量和速度可能变化。当前关闭=全分辨率一次性处理。\n"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 171,
      "type": "SelfLiftH3Sampler",
      "pos": [
        -971.5430032860257,
        4754.6039660314655
      ],
      "size": [
        540,
        560
      ],
      "flags": {},
      "order": 34,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 344
        },
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "link": 343
        },
        {
          "label": "negative",
          "name": "negative",
          "type": "CONDITIONING",
          "link": 346
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 396
        },
        {
          "label": "latent_image",
          "name": "latent_image",
          "type": "LATENT",
          "link": 348
        },
        {
          "label": "sampler",
          "name": "sampler",
          "type": "SAMPLER",
          "link": 349
        },
        {
          "label": "sigmas",
          "name": "sigmas",
          "type": "SIGMAS",
          "link": 473
        },
        {
          "label": "model_hires",
          "name": "model_hires",
          "shape": 7,
          "type": "MODEL",
          "link": null
        },
        {
          "label": "seed",
          "name": "seed",
          "type": "INT",
          "widget": {
            "name": "seed"
          },
          "link": null
        },
        {
          "label": "cfg",
          "name": "cfg",
          "type": "FLOAT",
          "widget": {
            "name": "cfg"
          },
          "link": null
        },
        {
          "label": "transition_step",
          "name": "transition_step",
          "type": "INT",
          "widget": {
            "name": "transition_step"
          },
          "link": null
        },
        {
          "label": "lowres_scale",
          "name": "lowres_scale",
          "type": "FLOAT",
          "widget": {
            "name": "lowres_scale"
          },
          "link": null
        },
        {
          "label": "rho",
          "name": "rho",
          "type": "FLOAT",
          "widget": {
            "name": "rho"
          },
          "link": null
        },
        {
          "label": "w_min",
          "name": "w_min",
          "type": "FLOAT",
          "widget": {
            "name": "w_min"
          },
          "link": null
        },
        {
          "label": "w_max",
          "name": "w_max",
          "type": "FLOAT",
          "widget": {
            "name": "w_max"
          },
          "link": null
        },
        {
          "label": "upscaler_model",
          "name": "upscaler_model",
          "type": "COMBO",
          "widget": {
            "name": "upscaler_model"
          },
          "link": null
        },
        {
          "label": "highres_tiling",
          "name": "highres_tiling",
          "shape": 7,
          "type": "BOOLEAN",
          "widget": {
            "name": "highres_tiling"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "LATENT",
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            351,
            353
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "SelfLiftH3Sampler",
        "ver": "b143ed2731438e606c7a6c70ee580a1f86e7bf72",
        "widget_ue_connectable": {},
        "aux_id": "facok/comfyui-SelfLift"
      },
      "widgets_values": [
        416796761428559,
        "randomize",
        1,
        6,
        0.4,
        0,
        0.5,
        1,
        "h3_upscaler_lms_v0.1.safetensors",
        false,
        true
      ],
      "widgets_values_named": {
        "seed": 416796761428559,
        "control_after_generate": "randomize",
        "cfg": 1,
        "transition_step": 6,
        "lowres_scale": 0.4,
        "rho": 0,
        "w_min": 0.5,
        "w_max": 1,
        "upscaler_model": "h3_upscaler_lms_v0.1.safetensors",
        "highres_tiling": false,
        "upscaler_unload": true
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 222,
      "type": "MiniMaxLowVRAMAttention",
      "pos": [
        -2625.428501254573,
        5007.756880325692
      ],
      "size": [
        320,
        60
      ],
      "flags": {},
      "order": 30,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 472
        },
        {
          "label": "head_chunks",
          "name": "head_chunks",
          "type": "INT",
          "widget": {
            "name": "head_chunks"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "links": [
            404
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxLowVRAMAttention",
        "cnr_id": "comfyui-kjnodes",
        "ver": "57105374f47d0fbb49c9c3926fb981702e0a4b5c",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        2
      ],
      "widgets_values_named": {
        "head_chunks": 2
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 221,
      "type": "MiniMaxChunkFeedForward",
      "pos": [
        -2624.048676092219,
        5119.136705488043
      ],
      "size": [
        320,
        90
      ],
      "flags": {},
      "order": 31,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 404
        },
        {
          "label": "chunks",
          "name": "chunks",
          "type": "INT",
          "widget": {
            "name": "chunks"
          },
          "link": null
        },
        {
          "label": "seq_threshold",
          "name": "seq_threshold",
          "type": "INT",
          "widget": {
            "name": "seq_threshold"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "links": [
            454
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxChunkFeedForward",
        "cnr_id": "comfyui-kjnodes",
        "ver": "57105374f47d0fbb49c9c3926fb981702e0a4b5c",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        2,
        4096
      ],
      "widgets_values_named": {
        "chunks": 2,
        "seq_threshold": 4096
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 223,
      "type": "BasicScheduler",
      "pos": [
        -1258.1862267231832,
        5027.3260782126345
      ],
      "size": [
        230,
        110
      ],
      "flags": {},
      "order": 33,
      "mode": 0,
      "inputs": [
        {
          "label": "模型",
          "name": "model",
          "type": "MODEL",
          "link": 408
        }
      ],
      "outputs": [
        {
          "label": "Sigmas",
          "name": "SIGMAS",
          "type": "SIGMAS",
          "links": [
            473
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "BasicScheduler",
        "cnr_id": "comfy-core",
        "ver": "0.34.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "simple",
        8,
        1
      ],
      "widgets_values_named": {
        "scheduler": "simple",
        "steps": 8,
        "denoise": 1
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 259,
      "type": "ImageScale",
      "pos": [
        -2157.971180554309,
        5508.985368849737
      ],
      "size": [
        270,
        130
      ],
      "flags": {
        "collapsed": true
      },
      "order": 24,
      "mode": 0,
      "inputs": [
        {
          "name": "image",
          "type": "IMAGE",
          "link": 456
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            457
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScale",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "nearest-exact",
        512,
        512,
        "disabled"
      ],
      "widgets_values_named": {
        "upscale_method": "nearest-exact",
        "width": 512,
        "height": 512,
        "crop": "disabled"
      }
    },
    {
      "id": 260,
      "type": "ImageScale",
      "pos": [
        -1861.444724820338,
        5500.693096866215
      ],
      "size": [
        270,
        130
      ],
      "flags": {
        "collapsed": true
      },
      "order": 22,
      "mode": 0,
      "inputs": [
        {
          "name": "image",
          "type": "IMAGE",
          "link": 458
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            459
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScale",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "nearest-exact",
        512,
        512,
        "disabled"
      ],
      "widgets_values_named": {
        "upscale_method": "nearest-exact",
        "width": 512,
        "height": 512,
        "crop": "disabled"
      }
    },
    {
      "id": 261,
      "type": "ImageScale",
      "pos": [
        -1593.6244605453458,
        5508.786623820489
      ],
      "size": [
        270,
        130
      ],
      "flags": {
        "collapsed": true
      },
      "order": 23,
      "mode": 0,
      "inputs": [
        {
          "name": "image",
          "type": "IMAGE",
          "link": 460
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            461
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScale",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "nearest-exact",
        512,
        512,
        "disabled"
      ],
      "widgets_values_named": {
        "upscale_method": "nearest-exact",
        "width": 512,
        "height": 512,
        "crop": "disabled"
      }
    },
    {
      "id": 262,
      "type": "ImageScale",
      "pos": [
        -2194.7104575386143,
        5894.045764814751
      ],
      "size": [
        270,
        130
      ],
      "flags": {
        "collapsed": true
      },
      "order": 20,
      "mode": 0,
      "inputs": [
        {
          "name": "image",
          "type": "IMAGE",
          "link": 463
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            466
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScale",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "nearest-exact",
        512,
        512,
        "disabled"
      ],
      "widgets_values_named": {
        "upscale_method": "nearest-exact",
        "width": 512,
        "height": 512,
        "crop": "disabled"
      }
    },
    {
      "id": 263,
      "type": "ImageScale",
      "pos": [
        -1619.4613473533811,
        5913.018360797117
      ],
      "size": [
        270,
        130
      ],
      "flags": {
        "collapsed": true
      },
      "order": 18,
      "mode": 0,
      "inputs": [
        {
          "name": "image",
          "type": "IMAGE",
          "link": 465
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            468
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScale",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "nearest-exact",
        512,
        512,
        "disabled"
      ],
      "widgets_values_named": {
        "upscale_method": "nearest-exact",
        "width": 512,
        "height": 512,
        "crop": "disabled"
      }
    },
    {
      "id": 264,
      "type": "ImageScale",
      "pos": [
        -1900.2557678923467,
        5891.010149457574
      ],
      "size": [
        268.48219232141105,
        130
      ],
      "flags": {
        "collapsed": true
      },
      "order": 19,
      "mode": 0,
      "inputs": [
        {
          "name": "image",
          "type": "IMAGE",
          "link": 464
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            469
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScale",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "nearest-exact",
        512,
        512,
        "disabled"
      ],
      "widgets_values_named": {
        "upscale_method": "nearest-exact",
        "width": 512,
        "height": 512,
        "crop": "disabled"
      }
    },
    {
      "id": 270,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -2632.5164417242736,
        4872.782196370855
      ],
      "size": [
        214.71219575969417,
        82
      ],
      "flags": {},
      "order": 28,
      "mode": 0,
      "inputs": [
        {
          "label": "模型",
          "name": "model",
          "type": "MODEL",
          "link": 471
        }
      ],
      "outputs": [
        {
          "label": "模型",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            472
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "models": [
          {
            "name": "minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/loras/minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors",
            "directory": "loras"
          }
        ],
        "widget_ue_connectable": {},
        "ttNbgOverride": {
          "bgcolor": "#653",
          "groupcolor": "#b58b2a",
          "color": "#432"
        }
      },
      "widgets_values": [
        "VBVR_H3_attn_only.safetensors",
        0.75
      ],
      "widgets_values_named": {
        "lora_name": "VBVR_H3_attn_only.safetensors",
        "strength_model": 0.75
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 271,
      "type": "LoadAudio",
      "pos": [
        -2360.844582768561,
        6311.065423011536
      ],
      "size": [
        270,
        136
      ],
      "flags": {},
      "order": 15,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            474
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoadAudio"
      },
      "widgets_values": [
        "E001_母版.mp4",
        ""
      ],
      "widgets_values_named": {
        "audio": "E001_母版.mp4",
        "upload": ""
      }
    },
    {
      "id": 272,
      "type": "LoadAudio",
      "pos": [
        -2038.655973478805,
        6311.547985131764
      ],
      "size": [
        270,
        136
      ],
      "flags": {},
      "order": 16,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            475
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoadAudio"
      },
      "widgets_values": [
        "E001_母版.mp4",
        ""
      ],
      "widgets_values_named": {
        "audio": "E001_母版.mp4",
        "upload": ""
      }
    },
    {
      "id": 273,
      "type": "LoadAudio",
      "pos": [
        -1718.1890743747426,
        6311.547985131761
      ],
      "size": [
        270,
        136
      ],
      "flags": {},
      "order": 17,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            476
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoadAudio"
      },
      "widgets_values": [
        "E001_母版.mp4",
        ""
      ],
      "widgets_values_named": {
        "audio": "E001_母版.mp4",
        "upload": ""
      }
    }
  ],
  "links": [
    [
      295,
      148,
      0,
      145,
      0,
      "MODEL"
    ],
    [
      310,
      127,
      0,
      148,
      0,
      "MODEL"
    ],
    [
      343,
      136,
      0,
      171,
      1,
      "CONDITIONING"
    ],
    [
      344,
      153,
      0,
      171,
      0,
      "MODEL"
    ],
    [
      345,
      136,
      0,
      173,
      0,
      "CONDITIONING"
    ],
    [
      346,
      173,
      0,
      171,
      2,
      "CONDITIONING"
    ],
    [
      348,
      136,
      1,
      171,
      4,
      "LATENT"
    ],
    [
      349,
      123,
      0,
      171,
      5,
      "SAMPLER"
    ],
    [
      351,
      171,
      0,
      122,
      0,
      "LATENT"
    ],
    [
      353,
      171,
      0,
      121,
      0,
      "LATENT"
    ],
    [
      369,
      184,
      0,
      121,
      1,
      "VAE"
    ],
    [
      394,
      215,
      0,
      122,
      1,
      "VAE"
    ],
    [
      396,
      215,
      0,
      171,
      3,
      "VAE"
    ],
    [
      404,
      222,
      0,
      221,
      0,
      "MODEL"
    ],
    [
      408,
      153,
      0,
      223,
      0,
      "MODEL"
    ],
    [
      432,
      122,
      0,
      249,
      0,
      "IMAGE"
    ],
    [
      454,
      221,
      0,
      153,
      0,
      "MODEL"
    ],
    [
      456,
      227,
      0,
      259,
      0,
      "IMAGE"
    ],
    [
      458,
      228,
      0,
      260,
      0,
      "IMAGE"
    ],
    [
      460,
      231,
      0,
      261,
      0,
      "IMAGE"
    ],
    [
      463,
      232,
      0,
      262,
      0,
      "IMAGE"
    ],
    [
      464,
      229,
      0,
      264,
      0,
      "IMAGE"
    ],
    [
      465,
      230,
      0,
      263,
      0,
      "IMAGE"
    ],
    [
      303,
      131,
      1,
      153,
      6,
      "INT"
    ],
    [
      433,
      121,
      0,
      249,
      1,
      "AUDIO"
    ],
    [
      471,
      145,
      0,
      270,
      0,
      "MODEL"
    ],
    [
      472,
      270,
      0,
      222,
      0,
      "MODEL"
    ],
    [
      473,
      223,
      0,
      171,
      6,
      "SIGMAS"
    ],
    [
      261,
      132,
      0,
      131,
      0,
      "FLOAT"
    ],
    [
      435,
      247,
      0,
      248,
      0,
      "VIDEO"
    ],
    [
      272,
      128,
      0,
      136,
      0,
      "CLIP"
    ],
    [
      395,
      215,
      0,
      136,
      1,
      "VAE"
    ],
    [
      368,
      184,
      0,
      136,
      2,
      "VAE"
    ],
    [
      457,
      259,
      0,
      136,
      3,
      "IMAGE"
    ],
    [
      459,
      260,
      0,
      136,
      4,
      "IMAGE"
    ],
    [
      461,
      261,
      0,
      136,
      5,
      "IMAGE"
    ],
    [
      397,
      216,
      0,
      136,
      11,
      "STRING"
    ],
    [
      276,
      115,
      0,
      136,
      12,
      "INT"
    ],
    [
      277,
      115,
      1,
      136,
      13,
      "INT"
    ],
    [
      275,
      131,
      1,
      136,
      14,
      "INT"
    ],
    [
      466,
      262,
      0,
      136,
      16,
      "IMAGE"
    ],
    [
      469,
      264,
      0,
      136,
      17,
      "IMAGE"
    ],
    [
      468,
      263,
      0,
      136,
      18,
      "IMAGE"
    ],
    [
      434,
      249,
      0,
      247,
      0,
      "VIDEO"
    ],
    [
      474,
      271,
      0,
      136,
      8,
      "AUDIO"
    ],
    [
      475,
      272,
      0,
      136,
      9,
      "AUDIO"
    ],
    [
      476,
      273,
      0,
      136,
      10,
      "AUDIO"
    ]
  ],
  "groups": [
    {
      "id": 9,
      "title": "Group",
      "bounding": [
        -2131.952459503851,
        4683.527826589097,
        1126.5258831053736,
        664.82192321411
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 10,
      "title": "双采",
      "bounding": [
        -981.5430032860254,
        4684.6039660314655,
        1040,
        680
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 12,
      "title": "Models",
      "bounding": [
        -3128.876139304363,
        4673.041155355208,
        471.7918478549659,
        551.9671546418367
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 13,
      "title": "LoRAs",
      "bounding": [
        -2636.830486409047,
        4680.663668306599,
        479.38088624790726,
        165.37385327905213
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 14,
      "title": "Low And high",
      "bounding": [
        -2635.428501254573,
        4937.756880325692,
        341.37982516235365,
        281.37982516235115
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 15,
      "title": "Images",
      "bounding": [
        -2363.5964422724587,
        5359.060655050622,
        899.9999999999995,
        840
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 16,
      "title": "Imput",
      "bounding": [
        -3124.68762870823,
        5241.483897101623,
        730,
        840
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 17,
      "title": "1图像1",
      "bounding": [
        -2340.829327093625,
        5397.005847015349,
        300.85814653931584,
        406
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 18,
      "title": "1图像2",
      "bounding": [
        -2068.6139883173832,
        5391.674704342617,
        325.16926349704545,
        400
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 19,
      "title": "1图像3",
      "bounding": [
        -1761.1227613398437,
        5390.385225741544,
        290,
        400
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 20,
      "title": "1图像4",
      "bounding": [
        -2352.5578409736295,
        5789.060655050621,
        290,
        400
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 21,
      "title": "1图像5",
      "bounding": [
        -2064.9762674348144,
        5794.579955700037,
        290,
        400
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 22,
      "title": "1图像6",
      "bounding": [
        -1761.8753932465822,
        5792.161529238853,
        290,
        400
      ],
      "color": "#3f789e",
      "flags": {}
    }
  ],
  "config": {},
  "extra": {
    "VHS_KeepIntermediate": true,
    "links_added_by_ue": [],
    "KKvideo_latentpreview": false,
    "VHS_MetadataImage": true,
    "ue_links": [],
    "KKvideo_latentpreviewrate": 0,
    "pixaromaGroups": [],
    "0246.VERSION": [
      0,
      0,
      4
    ],
    "VHS_latentpreviewrate": 0,
    "frontendVersion": "1.57.4",
    "VHS_latentpreview": false,
    "ds": {
      "scale": 0.5445000000000063,
      "offset": [
        3600.8314070364986,
        -4983.574721267386
      ]
    }
  },
  "version": 0.4,
  "seed_widgets": {
    "171": 0
  }
};

export default pikaSourceWorkflow;
