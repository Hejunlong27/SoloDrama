import { parseComfyJsonWithReport } from "@solodrama/providers/comfyWorkflow";
import type { RuntimeComfyWorkflow } from "./store";
import pikaSourceWorkflow from "./defaultPikaWorkflow";
import minimaxImageSourceWorkflow from "./defaultMiniMaxImageWorkflow";
import rtxVsrSourceWorkflow from "./defaultRtxVsrWorkflow";
import seedvrSourceWorkflow from "./defaultSeedvrWorkflow";

const mossSourceWorkflow: Record<string, unknown> = {
  "id": "87ca06ba-464b-4ce1-9f8b-1c0344ca7cfa",
  "revision": 0,
  "last_node_id": 300,
  "last_link_id": 468,
  "nodes": [
    {
      "id": 16,
      "type": "KSampler",
      "pos": [
        1084.0000280147062,
        277.10978520451937
      ],
      "size": [
        231.61403140471202,
        650.7331806125109
      ],
      "flags": {
        "disabled": false
      },
      "order": 10,
      "mode": 0,
      "inputs": [
        {
          "name": "model",
          "type": "MODEL",
          "link": 460
        },
        {
          "name": "positive",
          "type": "CONDITIONING",
          "link": 20
        },
        {
          "name": "negative",
          "type": "CONDITIONING",
          "link": 21
        },
        {
          "name": "latent_image",
          "type": "LATENT",
          "link": 22
        },
        {
          "name": "seed",
          "type": "INT",
          "widget": {
            "name": "seed"
          },
          "link": 23
        }
      ],
      "outputs": [
        {
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            27
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "KSampler",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        666,
        "randomize",
        25,
        2.5,
        "er_sde",
        "simple",
        1
      ],
      "widgets_values_named": {
        "seed": 666,
        "control_after_generate": "randomize",
        "steps": 25,
        "cfg": 2.5,
        "sampler_name": "er_sde",
        "scheduler": "simple",
        "denoise": 1
      }
    },
    {
      "id": 19,
      "type": "ResolutionSelector",
      "pos": [
        0,
        444
      ],
      "size": [
        321.71334462104113,
        150
      ],
      "flags": {
        "disabled": false
      },
      "order": 0,
      "mode": 0,
      "showAdvanced": true,
      "inputs": [],
      "outputs": [
        {
          "name": "width",
          "type": "INT",
          "links": [
            25
          ]
        },
        {
          "name": "height",
          "type": "INT",
          "links": [
            26
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ResolutionSelector",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        "16:9 (Widescreen)",
        2,
        16
      ],
      "widgets_values_named": {
        "aspect_ratio": "16:9 (Widescreen)",
        "megapixels": 2,
        "multiple": 16
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 20,
      "type": "Seed (rgthree)",
      "pos": [
        706.2407716146923,
        494.99536111887204
      ],
      "size": [
        327.23364744743856,
        130
      ],
      "flags": {
        "disabled": false
      },
      "order": 1,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "dir": 4,
          "label": "随机种",
          "name": "SEED",
          "shape": 3,
          "type": "INT",
          "links": [
            23
          ]
        }
      ],
      "properties": {
        "randomMax": 1125899906842624,
        "randomMin": 0,
        "aux_id": "rgthree/rgthree-comfy",
        "ver": "8ff50e4521881eca1fe26aec9615fc9362474931",
        "cnr_id": "rgthree-comfy",
        "ue_properties": {
          "widget_ue_connectable": {},
          "version": "7.5.2",
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        -1,
        "",
        "",
        ""
      ],
      "widgets_values_named": {
        "seed": -1,
        "🎲 Randomize Each Time": "",
        "🎲 New Fixed Random": "",
        "USE_LAST_SEED": ""
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 22,
      "type": "EmptyLatentImage",
      "pos": [
        852.7172858751111,
        440.0701374693417
      ],
      "size": [
        274.03676623268393,
        106
      ],
      "flags": {
        "collapsed": true,
        "disabled": false
      },
      "order": 6,
      "mode": 0,
      "inputs": [
        {
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 25
        },
        {
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 26
        }
      ],
      "outputs": [
        {
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            22
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "EmptyLatentImage",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        1024,
        1024,
        1
      ],
      "widgets_values_named": {
        "width": 1024,
        "height": 1024,
        "batch_size": 1
      }
    },
    {
      "id": 23,
      "type": "VAEDecode",
      "pos": [
        1391.6529405661167,
        291.97673760725075
      ],
      "size": [
        140,
        46
      ],
      "flags": {
        "collapsed": true,
        "disabled": false
      },
      "order": 11,
      "mode": 0,
      "inputs": [
        {
          "name": "samples",
          "type": "LATENT",
          "link": 27
        },
        {
          "name": "vae",
          "type": "VAE",
          "link": 28
        }
      ],
      "outputs": [
        {
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            467,
            468
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "color": "#332922",
      "bgcolor": "#593930"
    },
    {
      "id": 25,
      "type": "CLIPTextEncode",
      "pos": [
        852.7172858751111,
        360.0701374693417
      ],
      "size": [
        210,
        88
      ],
      "flags": {
        "collapsed": true,
        "disabled": false
      },
      "order": 9,
      "mode": 0,
      "inputs": [
        {
          "name": "clip",
          "type": "CLIP",
          "link": 30
        },
        {
          "name": "text",
          "type": "STRING",
          "widget": {
            "name": "text"
          },
          "link": 85
        }
      ],
      "outputs": [
        {
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            20
          ]
        }
      ],
      "title": "提示词",
      "properties": {
        "Node name for S&R": "CLIPTextEncode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        ""
      ],
      "widgets_values_named": {
        "text": ""
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 26,
      "type": "CLIPTextEncode",
      "pos": [
        852.7172858751111,
        400.0701374693417
      ],
      "size": [
        472.8817504183196,
        88
      ],
      "flags": {
        "collapsed": true,
        "disabled": false
      },
      "order": 8,
      "mode": 0,
      "inputs": [
        {
          "name": "clip",
          "type": "CLIP",
          "link": 31
        }
      ],
      "outputs": [
        {
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            21
          ]
        }
      ],
      "title": "负面提示词",
      "properties": {
        "Node name for S&R": "CLIPTextEncode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        "worst quality, bad anatomy, watermark, jpeg artifact\n\n"
      ],
      "widgets_values_named": {
        "text": "worst quality, bad anatomy, watermark, jpeg artifact\n\n"
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 27,
      "type": "VAELoader",
      "pos": [
        378.62286762384815,
        189.35920185917806
      ],
      "size": [
        247.1190513327083,
        58
      ],
      "flags": {
        "disabled": false
      },
      "order": 2,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "VAE",
          "type": "VAE",
          "links": [
            28
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        "flux2-vae.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "flux2-vae.safetensors"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 28,
      "type": "UNETLoader",
      "pos": [
        0,
        330
      ],
      "size": [
        321.41810494751047,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 3,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            459
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        "Moss-dirtyMoss_int8_convrot.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "Moss-dirtyMoss_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 29,
      "type": "CLIPLoader",
      "pos": [
        0.8954302432552339,
        181.64368001326767
      ],
      "size": [
        350.9917272929864,
        110.56669424060169
      ],
      "flags": {
        "disabled": false
      },
      "order": 4,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "CLIP",
          "type": "CLIP",
          "links": [
            30,
            31
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPLoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0"
      },
      "widgets_values": [
        "qwen3.5_9b_w4a8_gptq.safetensors",
        "moss_image",
        "default"
      ],
      "widgets_values_named": {
        "clip_name": "qwen3.5_9b_w4a8_gptq.safetensors",
        "type": "moss_image",
        "device": "default"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 76,
      "type": "PrimitiveStringMultiline",
      "pos": [
        0,
        630
      ],
      "size": [
        565.3300854588567,
        410.4946309207684
      ],
      "flags": {
        "disabled": false
      },
      "order": 5,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "STRING",
          "type": "STRING",
          "links": [
            85
          ]
        }
      ],
      "title": "提示词",
      "properties": {
        "Node name for S&R": "PrimitiveStringMultiline",
        "cnr_id": "comfy-core",
        "ver": "0.16.3",
        "enableTabs": false,
        "tabWidth": 65,
        "tabXOffset": 10,
        "hasSecondTab": false,
        "secondTabText": "Send Back",
        "secondTabOffset": 80,
        "secondTabWidth": 65,
        "ue_properties": {
          "widget_ue_connectable": {},
          "version": "7.7",
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "A realistic close-up reference photo of a standard\nChinese elevator floor button panel. Brushed stainless\nsteel surface. Circular buttons numbered 1 through 18\nin two vertical columns. Below the number buttons:\ndoor open button, door close button, alarm button\n(yellow bell symbol). One button (floor 6) is slightly\npressed. Cold white fluorescent lighting.\nAspect ratio: 16:9. Photorealistic style.\nNegative prompt: no hand, no reflections of people,\nno text other than floor numbers and symbols,\nno watermark."
      ],
      "widgets_values_named": {
        "value": "A realistic close-up reference photo of a standard\nChinese elevator floor button panel. Brushed stainless\nsteel surface. Circular buttons numbered 1 through 18\nin two vertical columns. Below the number buttons:\ndoor open button, door close button, alarm button\n(yellow bell symbol). One button (floor 6) is slightly\npressed. Cold white fluorescent lighting.\nAspect ratio: 16:9. Photorealistic style.\nNegative prompt: no hand, no reflections of people,\nno text other than floor numbers and symbols,\nno watermark."
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 83,
      "type": "PreviewImage",
      "pos": [
        1764,
        340
      ],
      "size": [
        377.9989020105513,
        711.6858130204196
      ],
      "flags": {
        "disabled": false
      },
      "order": 12,
      "mode": 0,
      "inputs": [
        {
          "name": "images",
          "type": "IMAGE",
          "link": 467
        }
      ],
      "outputs": [
        {
          "name": "images",
          "type": "IMAGE",
          "links": []
        }
      ],
      "properties": {
        "Node name for S&R": "PreviewImage",
        "cnr_id": "comfy-core",
        "ver": "0.42.0"
      }
    },
    {
      "id": 287,
      "type": "SaveImageAdvanced",
      "pos": [
        1391.3547488185802,
        376.99182000572836
      ],
      "size": [
        270,
        342
      ],
      "flags": {
        "disabled": false
      },
      "order": 13,
      "mode": 0,
      "inputs": [
        {
          "name": "images",
          "type": "IMAGE",
          "link": 468
        }
      ],
      "outputs": [
        {
          "name": "images",
          "type": "IMAGE",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "SaveImageAdvanced"
      },
      "widgets_values": [
        "MOSS",
        "png",
        "8-bit",
        "sRGB"
      ],
      "widgets_values_named": {
        "filename_prefix": "MOSS",
        "format": "png",
        "format.bit_depth": "8-bit",
        "format.input_color_space": "sRGB"
      }
    },
    {
      "id": 300,
      "type": "TESpeedMoss",
      "pos": [
        381.3468417471655,
        338.59777759025
      ],
      "size": [
        277.53125,
        246
      ],
      "flags": {},
      "order": 7,
      "mode": 0,
      "inputs": [
        {
          "name": "model",
          "type": "MODEL",
          "link": 459
        }
      ],
      "outputs": [
        {
          "name": "model",
          "type": "MODEL",
          "links": [
            460
          ]
        },
        {
          "name": "status",
          "type": "STRING",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "TESpeedMoss"
      },
      "widgets_values": [
        "default",
        "te_predictor 2",
        0.12,
        0.2,
        0.8,
        0.06,
        false,
        false
      ],
      "widgets_values_named": {
        "attention": "default",
        "step_cache": "te_predictor 2",
        "reuse_threshold": 0.12,
        "start_percent": 0.2,
        "end_percent": 0.8,
        "predictor_error_limit": 0.06,
        "uncond_cache": false,
        "verbose": false
      }
    }
  ],
  "links": [
    [
      20,
      25,
      0,
      16,
      1,
      "CONDITIONING"
    ],
    [
      21,
      26,
      0,
      16,
      2,
      "CONDITIONING"
    ],
    [
      22,
      22,
      0,
      16,
      3,
      "LATENT"
    ],
    [
      23,
      20,
      0,
      16,
      4,
      "INT"
    ],
    [
      25,
      19,
      0,
      22,
      0,
      "INT"
    ],
    [
      26,
      19,
      1,
      22,
      1,
      "INT"
    ],
    [
      27,
      16,
      0,
      23,
      0,
      "LATENT"
    ],
    [
      28,
      27,
      0,
      23,
      1,
      "VAE"
    ],
    [
      30,
      29,
      0,
      25,
      0,
      "CLIP"
    ],
    [
      31,
      29,
      0,
      26,
      0,
      "CLIP"
    ],
    [
      85,
      76,
      0,
      25,
      1,
      "STRING"
    ],
    [
      459,
      28,
      0,
      300,
      0,
      "MODEL"
    ],
    [
      460,
      300,
      0,
      16,
      0,
      "MODEL"
    ],
    [
      467,
      23,
      0,
      83,
      0,
      "IMAGE"
    ],
    [
      468,
      23,
      0,
      287,
      0,
      "IMAGE"
    ]
  ],
  "groups": [
    {
      "id": 2,
      "title": "MOSS-Image-SFT文生图-25步",
      "bounding": [
        -30,
        100,
        2202,
        982
      ],
      "color": "#3f789e",
      "flags": {}
    }
  ],
  "config": {},
  "extra": {
    "ds": {
      "scale": 0.5730855330117238,
      "offset": [
        350.01710883905685,
        391.2935000108281
      ]
    },
    "frontendVersion": "1.57.6",
    "VHS_latentpreview": false,
    "VHS_latentpreviewrate": 0,
    "VHS_MetadataImage": true,
    "VHS_KeepIntermediate": true
  },
  "version": 0.4
};
const qwenApiWorkflow: Record<string, unknown> = {
  "13": {
    "inputs": {
      "aspect_ratio": "3:4 (Portrait Standard)",
      "megapixels": 2,
      "multiple": 8
    },
    "class_type": "ResolutionSelector",
    "_meta": {
      "title": "分辨率选择器"
    }
  },
  "470": {
    "inputs": {
      "unet_name": "qwen_image_2.1_turbo_int8_convrot.safetensors",
      "weight_dtype": "default"
    },
    "class_type": "UNETLoader",
    "_meta": {
      "title": "UNet加载器"
    }
  },
  "471": {
    "inputs": {
      "prompt": [
        "488",
        0
      ],
      "negative_prompt": "",
      "resolution": 1024,
      "clip": [
        "472",
        0
      ],
      "images.image_1": [
        "489",
        0
      ],
      "images.image_2": [
        "490",
        0
      ],
      "images.image_3": [
        "499",
        0
      ],
      "images.image_4": [
        "500",
        0
      ],
      "vae": [
        "473",
        0
      ]
    },
    "class_type": "TextEncodeQwenImage21",
    "_meta": {
      "title": "文本编码 Qwen Image 2.1"
    }
  },
  "472": {
    "inputs": {
      "clip_name": "qwen3vl_8b_int8_convrot.safetensors",
      "type": "qwen_image",
      "device": "default"
    },
    "class_type": "CLIPLoader",
    "_meta": {
      "title": "加载CLIP"
    }
  },
  "473": {
    "inputs": {
      "vae_name": "qwen_image_2.1_vae_bf16.safetensors"
    },
    "class_type": "VAELoader",
    "_meta": {
      "title": "加载VAE"
    }
  },
  "474": {
    "inputs": {
      "width": [
        "13",
        0
      ],
      "height": [
        "13",
        1
      ],
      "batch_size": 1
    },
    "class_type": "EmptyLatentImage",
    "_meta": {
      "title": "空Latent图像"
    }
  },
  "475": {
    "inputs": {
      "samples": [
        "497",
        0
      ],
      "vae": [
        "473",
        0
      ]
    },
    "class_type": "VAEDecode",
    "_meta": {
      "title": "VAE解码"
    }
  },
  "487": {
    "inputs": {
      "filename_prefix": "ComfyUI",
      "images": [
        "475",
        0
      ]
    },
    "class_type": "SaveImage",
    "_meta": {
      "title": "保存图像"
    }
  },
  "488": {
    "inputs": {
      "value": "竖版3:4短剧商业封面，都市家庭情感题材，电影感影视海报。画面中必须恰好出现五个人物：一名成年女性与四名成年男性兄弟，共五人，不要多也不要少。女主位于画面前景中央，约30岁左右，面部清晰突出，五官自然真实，发型整洁，穿着简洁优雅的米白色针织上衣与深色外套，气质克制、坚定，眼神略带疲惫但不哭泣，呈现离婚后重新被家人接住时的复杂情绪。四名成年男性兄弟站在女主两侧与后方，形成保护性半包围构图：左右各一名，后方两名，人物之间有前后层次，不并排机械站立；他们穿着不同款式的深色都市秋冬外套，表情关切、克制、可靠，不使用统一微笑或僵硬摆拍。最近的一位兄弟可自然做出轻扶门框或递外套的动作，手部结构自然，不遮挡女主面部。\n\n背景为现代城市住宅入口或门廊，门外是冷蓝灰色都市夜景，门内透出温暖的金色家庭灯光，形成“门外冷、门内暖”的空间对比，象征回归与守护。女主面部使用柔和主光，四名兄弟使用轮廓光与较暗的环境光，背景适度虚化，人物与背景清晰分离。整体色彩为冷蓝灰与暖金对比，画面干净、有层次，具有真实摄影质感和电影海报质感，皮肤自然、服装材质清晰，避免过度磨皮和塑料感。\n\n标题必须准确、完整地生成西班牙语原文，不得改写、漏字或增加文字：Divorciada: mis cuatro hermanos me llevan a casa。标题放置在画面底部安全区，居中排版，分三行：第一行“Divorciada:”，第二行“mis cuatro hermanos”，第三行“me llevan a casa”。第一行字号最大，使用现代电影感粗体无衬线字体，白色字配深灰描边和轻微阴影；第二、三行字号稍小但清晰可读，暖白色，保持统一字体气质。标题不得遮挡女主面部，不得添加宣传语、集数、平台Logo、水印或无关文字。女主面部位于画面上方三分之一中央，标题位于底部约五分之一区域，确保缩略图裁切时人物和标题均安全可见。整体要求高点击商业短剧封面、专业影视宣传物料、清晰视觉层级、自然光影、真实人物比例和高级构图。"
    },
    "class_type": "PrimitiveStringMultiline",
    "_meta": {
      "title": "字符串（多行）"
    }
  },
  "489": {
    "inputs": {
      "image": "char_01_four_00.png"
    },
    "class_type": "LoadImage",
    "_meta": {
      "title": "加载图像"
    }
  },
  "490": {
    "inputs": {
      "image": "char_02_four_00.png"
    },
    "class_type": "LoadImage",
    "_meta": {
      "title": "加载图像"
    }
  },
  "492": {
    "inputs": {
      "switch": [
        "494",
        0
      ],
      "on_false": [
        "471",
        2
      ],
      "on_true": [
        "474",
        0
      ]
    },
    "class_type": "ComfySwitchNode",
    "_meta": {
      "title": "切换"
    }
  },
  "494": {
    "inputs": {
      "value": true
    },
    "class_type": "PrimitiveBoolean",
    "_meta": {
      "title": "自定义比例"
    }
  },
  "495": {
    "inputs": {
      "sampler_name": "euler"
    },
    "class_type": "KSamplerSelect",
    "_meta": {
      "title": "K采样器选择"
    }
  },
  "496": {
    "inputs": {
      "sigmas": "1.0,0.978453,0.95418,0.926626,0.89508,0.845148,0.704534,0.414568,0"
    },
    "class_type": "ManualSigmas",
    "_meta": {
      "title": "自定义Sigmas"
    }
  },
  "497": {
    "inputs": {
      "add_noise": true,
      "noise_seed": 1001791701491090,
      "cfg": 1,
      "model": [
        "470",
        0
      ],
      "positive": [
        "471",
        0
      ],
      "negative": [
        "471",
        1
      ],
      "sampler": [
        "495",
        0
      ],
      "sigmas": [
        "496",
        0
      ],
      "latent_image": [
        "492",
        0
      ]
    },
    "class_type": "SamplerCustom",
    "_meta": {
      "title": "自定义采样器"
    }
  },
  "499": {
    "inputs": {
      "image": "char_01_four_00.png"
    },
    "class_type": "LoadImage",
    "_meta": {
      "title": "加载图像"
    }
  },
  "500": {
    "inputs": {
      "image": "char_01_four_00.png"
    },
    "class_type": "LoadImage",
    "_meta": {
      "title": "加载图像"
    }
  }
};
const minimaxSourceWorkflow: Record<string, unknown> = {
  "id": "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e",
  "revision": 0,
  "last_node_id": 291,
  "last_link_id": 477,
  "nodes": [
    {
      "id": 121,
      "type": "VAEDecodeAudio",
      "pos": [
        480,
        5191.111328125
      ],
      "size": [
        230,
        60
      ],
      "flags": {
        "collapsed": false,
        "disabled": false
      },
      "order": 39,
      "mode": 0,
      "inputs": [
        {
          "label": "samples",
          "name": "samples",
          "type": "LATENT",
          "link": 281
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 314
        }
      ],
      "outputs": [
        {
          "label": "AUDIO",
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            304
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecodeAudio",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 122,
      "type": "VAEDecode",
      "pos": [
        480,
        5071.111328125
      ],
      "size": [
        230,
        60
      ],
      "flags": {
        "collapsed": false,
        "disabled": false
      },
      "order": 38,
      "mode": 0,
      "inputs": [
        {
          "label": "samples",
          "name": "samples",
          "type": "LATENT",
          "link": 280
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 310
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            303
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecode",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 154,
      "type": "MiniMaxH3MemoryEfficientSageAttentionPatch",
      "pos": [
        -1812.8428955078125,
        4925.369140625
      ],
      "size": [
        377.2330078125,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 23,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 305
        }
      ],
      "outputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "links": [
            299
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3MemoryEfficientSageAttentionPatch",
        "cnr_id": "comfyui-kjnodes",
        "ver": "b8b887cee3bb697c35002a29cc66bd35514b3ebe",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 129,
      "type": "RandomNoise",
      "pos": [
        -261.11187744140625,
        4937.1435546875
      ],
      "size": [
        360,
        90
      ],
      "flags": {
        "disabled": false
      },
      "order": 0,
      "mode": 0,
      "inputs": [
        {
          "label": "noise_seed",
          "name": "noise_seed",
          "type": "INT",
          "widget": {
            "name": "noise_seed"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "NOISE",
          "name": "NOISE",
          "type": "NOISE",
          "links": [
            253
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "RandomNoise",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "noise_seed": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        231729625627332,
        "randomize"
      ],
      "widgets_values_named": {
        "noise_seed": 231729625627332,
        "control_after_generate": "randomize"
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 126,
      "type": "BasicGuider",
      "pos": [
        -257.6908264160156,
        5083.416015625
      ],
      "size": [
        360,
        60
      ],
      "flags": {
        "disabled": false
      },
      "order": 36,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 476
        },
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 270
        }
      ],
      "outputs": [
        {
          "label": "GUIDER",
          "name": "GUIDER",
          "type": "GUIDER",
          "links": [
            254
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "BasicGuider",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 150,
      "type": "VAELoader",
      "pos": [
        -2570.7333984375,
        5422.51904296875
      ],
      "size": [
        650,
        70
      ],
      "flags": {
        "disabled": false
      },
      "order": 1,
      "mode": 0,
      "inputs": [
        {
          "label": "vae_name",
          "name": "vae_name",
          "type": "COMBO",
          "widget": {
            "name": "vae_name"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "VAE",
          "name": "VAE",
          "type": "VAE",
          "links": [
            311
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "models": [
          {
            "name": "minimax_h3_audio_vae_fp32.safetensors",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/vae/minimax_h3_audio_vae_fp32.safetensors",
            "directory": "vae"
          }
        ],
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "widget_ue_connectable": {
          "vae_name": true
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
      "id": 164,
      "type": "Reroute",
      "pos": [
        -904.203369140625,
        5300.87939453125
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 22,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "link": 307
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "VAE",
          "links": [
            308,
            309
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 165,
      "type": "Reroute",
      "pos": [
        323.9926452636719,
        5298.55078125
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 30,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "link": 309
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "VAE",
          "links": [
            310
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 167,
      "type": "Reroute",
      "pos": [
        327.3442687988281,
        5405.43359375
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 29,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "link": 313
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "VAE",
          "links": [
            314
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 166,
      "type": "Reroute",
      "pos": [
        -898.992431640625,
        5414.15771484375
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 20,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "link": 311
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "VAE",
          "links": [
            312,
            313
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 148,
      "type": "CLIPLoader",
      "pos": [
        -2560.7333984375,
        5112.5185546875
      ],
      "size": [
        640,
        120
      ],
      "flags": {
        "disabled": false
      },
      "order": 2,
      "mode": 0,
      "inputs": [
        {
          "label": "clip_name",
          "name": "clip_name",
          "type": "COMBO",
          "widget": {
            "name": "clip_name"
          },
          "link": null
        },
        {
          "label": "type",
          "name": "type",
          "type": "COMBO",
          "widget": {
            "name": "type"
          },
          "link": null
        },
        {
          "label": "device",
          "name": "device",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "device"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "CLIP",
          "name": "CLIP",
          "type": "CLIP",
          "links": [
            315
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPLoader",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "models": [
          {
            "name": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
            "directory": "text_encoders"
          }
        ],
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "widget_ue_connectable": {
          "type": true,
          "device": true,
          "clip_name": true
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
      "id": 172,
      "type": "Reroute",
      "pos": [
        -908.2430419921876,
        5667.9189453125
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 28,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "widget": {
            "name": "value"
          },
          "link": 322
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "INT",
          "links": [
            323
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 173,
      "type": "Reroute",
      "pos": [
        -907.395751953125,
        5704.37158203125
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 24,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "widget": {
            "name": "value"
          },
          "link": 324
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "STRING",
          "links": [
            325
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 171,
      "type": "Reroute",
      "pos": [
        -908.11865234375,
        5629.96728515625
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 27,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "widget": {
            "name": "value"
          },
          "link": 320
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "INT",
          "links": [
            321
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 168,
      "type": "Reroute",
      "pos": [
        -782.654541015625,
        5111.552734375
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 21,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "link": 315
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "CLIP",
          "links": [
            316
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 136,
      "type": "MiniMaxH3ReferenceToVideo",
      "pos": [
        -727.8175048828125,
        4953.025390625
      ],
      "size": [
        410,
        484
      ],
      "flags": {
        "disabled": false
      },
      "order": 32,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 316
        },
        {
          "label": "vae",
          "name": "vae",
          "shape": 7,
          "type": "VAE",
          "link": 308
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "shape": 7,
          "type": "VAE",
          "link": 312
        },
        {
          "label": "ref_images.ref_image_0",
          "name": "ref_images.ref_image_0",
          "shape": 7,
          "type": "IMAGE",
          "link": 470
        },
        {
          "label": "ref_image_1",
          "name": "ref_images.ref_image_1",
          "shape": 7,
          "type": "IMAGE",
          "link": 471
        },
        {
          "label": "ref_image_2",
          "name": "ref_images.ref_image_2",
          "shape": 7,
          "type": "IMAGE",
          "link": 472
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
          "link": null
        },
        {
          "label": "ref_audios.ref_audio_1",
          "name": "ref_audios.ref_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "ref_audios.ref_audio_2",
          "name": "ref_audios.ref_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "widget": {
            "name": "prompt"
          },
          "link": 325
        },
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 321
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 323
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
          "label": "ref_image_3",
          "name": "ref_images.ref_image_3",
          "shape": 7,
          "type": "IMAGE",
          "link": 473
        },
        {
          "label": "ref_image_4",
          "name": "ref_images.ref_image_4",
          "shape": 7,
          "type": "IMAGE",
          "link": 474
        },
        {
          "label": "ref_image_5",
          "name": "ref_images.ref_image_5",
          "shape": 7,
          "type": "IMAGE",
          "link": 475
        },
        {
          "label": "ref_image_6",
          "name": "ref_images.ref_image_6",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "links": [
            270
          ]
        },
        {
          "label": "LATENT",
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            271
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3ReferenceToVideo",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "width": true,
            "height": true,
            "length": true,
            "prompt": true,
            "ref_image_size": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "",
        1344,
        768,
        124,
        "match"
      ],
      "widgets_values_named": {
        "prompt": "",
        "width": 1344,
        "height": 768,
        "length": 124,
        "ref_image_size": "match"
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 149,
      "type": "VAELoader",
      "pos": [
        -2560.7333984375,
        5302.5185546875
      ],
      "size": [
        640,
        70
      ],
      "flags": {
        "disabled": false
      },
      "order": 3,
      "mode": 0,
      "inputs": [
        {
          "label": "vae_name",
          "name": "vae_name",
          "type": "COMBO",
          "widget": {
            "name": "vae_name"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "VAE",
          "name": "VAE",
          "type": "VAE",
          "links": [
            307
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "models": [
          {
            "name": "minimax_h3_video_vae_fp16.safetensors",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/vae/minimax_h3_video_vae_fp16.safetensors",
            "directory": "vae"
          }
        ],
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "widget_ue_connectable": {
          "vae_name": true
        }
      },
      "widgets_values": [
        "minimax_h3_video_vae_fp16.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "minimax_h3_video_vae_fp16.safetensors"
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 155,
      "type": "SolAttnMiniMax",
      "pos": [
        -1428.8629087040877,
        4910.864049422479
      ],
      "size": [
        250.2197723388672,
        342
      ],
      "flags": {
        "collapsed": false,
        "disabled": false
      },
      "order": 33,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 301
        },
        {
          "label": "tau_profile",
          "name": "tau_profile",
          "shape": 7,
          "type": "STRING"
        },
        {
          "label": "tau",
          "name": "tau",
          "type": "FLOAT",
          "widget": {
            "name": "tau"
          }
        },
        {
          "label": "start_percent",
          "name": "start_percent",
          "type": "FLOAT",
          "widget": {
            "name": "start_percent"
          }
        },
        {
          "label": "end_percent",
          "name": "end_percent",
          "type": "FLOAT",
          "widget": {
            "name": "end_percent"
          }
        },
        {
          "label": "min_tokens",
          "name": "min_tokens",
          "type": "INT",
          "widget": {
            "name": "min_tokens"
          }
        },
        {
          "label": "sink_conditioning",
          "name": "sink_conditioning",
          "type": "COMBO",
          "widget": {
            "name": "sink_conditioning"
          }
        },
        {
          "label": "morton",
          "name": "morton",
          "type": "BOOLEAN",
          "widget": {
            "name": "morton"
          }
        },
        {
          "label": "morton_curve",
          "name": "morton_curve",
          "type": "COMBO",
          "widget": {
            "name": "morton_curve"
          }
        },
        {
          "label": "centroid_tail",
          "name": "centroid_tail",
          "type": "BOOLEAN",
          "widget": {
            "name": "centroid_tail"
          }
        },
        {
          "label": "routed_cap_percent",
          "name": "routed_cap_percent",
          "type": "INT",
          "widget": {
            "name": "routed_cap_percent"
          }
        },
        {
          "label": "reuse_qkv_memory",
          "name": "reuse_qkv_memory",
          "type": "BOOLEAN",
          "widget": {
            "name": "reuse_qkv_memory"
          }
        },
        {
          "label": "verbose",
          "name": "verbose",
          "type": "BOOLEAN",
          "widget": {
            "name": "verbose"
          }
        },
        {
          "label": "dense_blocks",
          "name": "dense_blocks",
          "type": "STRING",
          "widget": {
            "name": "dense_blocks"
          }
        }
      ],
      "outputs": [
        {
          "label": "MODEL",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            477
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "SolAttnMiniMax",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        1.3,
        0.2,
        0.9,
        12288,
        "exact_kv_and_rows",
        false,
        "2d_frame",
        true,
        0,
        false,
        false,
        ""
      ],
      "widgets_values_named": {
        "tau": 1.3,
        "start_percent": 0.2,
        "end_percent": 0.9,
        "min_tokens": 12288,
        "sink_conditioning": "exact_kv_and_rows",
        "morton": false,
        "morton_curve": "2d_frame",
        "centroid_tail": true,
        "routed_cap_percent": 0,
        "reuse_qkv_memory": false,
        "verbose": false,
        "dense_blocks": ""
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 125,
      "type": "SamplerCustomAdvanced",
      "pos": [
        157.47669982910156,
        4957.544921875
      ],
      "size": [
        230,
        248.75
      ],
      "flags": {
        "disabled": false
      },
      "order": 37,
      "mode": 0,
      "inputs": [
        {
          "label": "noise",
          "name": "noise",
          "type": "NOISE",
          "link": 253
        },
        {
          "label": "guider",
          "name": "guider",
          "type": "GUIDER",
          "link": 254
        },
        {
          "label": "sampler",
          "name": "sampler",
          "type": "SAMPLER",
          "link": 255
        },
        {
          "label": "sigmas",
          "name": "sigmas",
          "type": "SIGMAS",
          "link": 256
        },
        {
          "label": "latent_image",
          "name": "latent_image",
          "type": "LATENT",
          "link": 271
        }
      ],
      "outputs": [
        {
          "label": "output",
          "name": "output",
          "type": "LATENT",
          "links": [
            280,
            281
          ]
        },
        {
          "label": "denoised_output",
          "name": "denoised_output",
          "type": "LATENT",
          "links": []
        }
      ],
      "properties": {
        "Node name for S&R": "SamplerCustomAdvanced",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 124,
      "type": "BasicScheduler",
      "pos": [
        -259.4013366699219,
        5308.28515625
      ],
      "size": [
        370,
        130
      ],
      "flags": {
        "disabled": false
      },
      "order": 35,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 296
        },
        {
          "label": "scheduler",
          "name": "scheduler",
          "type": "COMBO",
          "widget": {
            "name": "scheduler"
          },
          "link": null
        },
        {
          "label": "steps",
          "name": "steps",
          "type": "INT",
          "widget": {
            "name": "steps"
          },
          "link": 319
        },
        {
          "label": "denoise",
          "name": "denoise",
          "type": "FLOAT",
          "widget": {
            "name": "denoise"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "SIGMAS",
          "name": "SIGMAS",
          "type": "SIGMAS",
          "links": [
            256
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "BasicScheduler",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "steps": true,
            "denoise": true,
            "scheduler": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "simple",
        15,
        1
      ],
      "widgets_values_named": {
        "scheduler": "simple",
        "steps": 15,
        "denoise": 1
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 153,
      "type": "ModelAttentionBackend",
      "pos": [
        -1814.189208984375,
        4996.85888671875
      ],
      "size": [
        353.2509765625,
        58
      ],
      "flags": {
        "disabled": false
      },
      "order": 31,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 299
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
            301
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ModelAttentionBackend",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "comfy kitchen attention"
      ],
      "widgets_values_named": {
        "attention": "comfy kitchen attention"
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 157,
      "type": "UNETLoader",
      "pos": [
        -2568.754150390625,
        4955.45458984375
      ],
      "size": [
        640,
        90
      ],
      "flags": {
        "disabled": false
      },
      "order": 4,
      "mode": 0,
      "inputs": [
        {
          "label": "unet_name",
          "name": "unet_name",
          "type": "COMBO",
          "widget": {
            "name": "unet_name"
          },
          "link": null
        },
        {
          "label": "weight_dtype",
          "name": "weight_dtype",
          "type": "COMBO",
          "widget": {
            "name": "weight_dtype"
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
            305
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "models": [
          {
            "name": "minimax_h3_ref2va_int8_convrot.safetensors",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/diffusion_models/minimax_h3_ref2va_int8_convrot.safetensors",
            "directory": "diffusion_models"
          }
        ],
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "widget_ue_connectable": {
          "unet_name": true,
          "weight_dtype": true
        }
      },
      "widgets_values": [
        "minimax_h3_ref2va_int8_convrot.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "minimax_h3_ref2va_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 286,
      "type": "LoadImage",
      "pos": [
        -2169.5322399376646,
        6128.859031073324
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 5,
      "mode": 0,
      "inputs": [
        {
          "label": "图6",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            475
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_a2f739f11df80f83bb1e24d964c3d6ba/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_a2f739f11df80f83bb1e24d964c3d6ba/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_a2f739f11df80f83bb1e24d964c3d6ba/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 140,
      "type": "MarkdownNote",
      "pos": [
        -1770.974494667559,
        6006.46938644226
      ],
      "size": [
        300,
        512
      ],
      "flags": {
        "disabled": false
      },
      "order": 6,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "title": "Note: Size Settings Reference",
      "properties": {
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "| megapixels | Aspect | Output (multiple=32) |\n|---|---|---|\n| 0.2 | 16:9 | 608 x 352 |\n| 0.3 | 16:9 | 736 x 416 |\n| 0.4 | 16:9 | 864 x 480 |\n| 0.5 | 16:9 | 960 x 544 |\n| 0.6 | 16:9 | 1056 x 608 |\n| 0.7 | 16:9 | 1152 x 640 |\n| 0.8 | 16:9 | 1216 x 672 |\n| 0.9 | 16:9 | 1280 x 736 |\n| 0.98 | 16:9 | 1344 x 768 |\n| 1.0 | 16:9 | 1376 x 768 |\n| 1.2 | 16:9 | 1504 x 832 |\n| 1.5 | 16:9 | 1664 x 928 |\n| 1.8 | 16:9 | 1824 x 1024 |\n| 2.0 | 16:9 | 1920 x 1088 |\n"
      ],
      "widgets_values_named": {
        "text": "| megapixels | Aspect | Output (multiple=32) |\n|---|---|---|\n| 0.2 | 16:9 | 608 x 352 |\n| 0.3 | 16:9 | 736 x 416 |\n| 0.4 | 16:9 | 864 x 480 |\n| 0.5 | 16:9 | 960 x 544 |\n| 0.6 | 16:9 | 1056 x 608 |\n| 0.7 | 16:9 | 1152 x 640 |\n| 0.8 | 16:9 | 1216 x 672 |\n| 0.9 | 16:9 | 1280 x 736 |\n| 0.98 | 16:9 | 1344 x 768 |\n| 1.0 | 16:9 | 1376 x 768 |\n| 1.2 | 16:9 | 1504 x 832 |\n| 1.5 | 16:9 | 1664 x 928 |\n| 1.8 | 16:9 | 1824 x 1024 |\n| 2.0 | 16:9 | 1920 x 1088 |\n"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 131,
      "type": "ComfyMathExpression",
      "pos": [
        -983.4722182558564,
        5787.712545912947
      ],
      "size": [
        225,
        116
      ],
      "flags": {
        "collapsed": true,
        "disabled": false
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
          "label": "b",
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
            275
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
        "ver": "0.30.0",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "expression": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17"
      ],
      "widgets_values_named": {
        "expression": "max(5, round(a * 24)) + (5 - (max(5, round(a * 24)) % 17)) % 17"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 170,
      "type": "Reroute",
      "pos": [
        -909.333063659604,
        5861.626244505949
      ],
      "size": [
        75,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 26,
      "mode": 0,
      "inputs": [
        {
          "label": "",
          "name": "",
          "type": "*",
          "widget": {
            "name": "value"
          },
          "link": 318
        }
      ],
      "outputs": [
        {
          "label": "",
          "name": "",
          "type": "INT",
          "links": [
            319
          ]
        }
      ],
      "properties": {
        "showOutputText": false,
        "horizontal": false,
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 283,
      "type": "LoadImage",
      "pos": [
        -2527.526155165692,
        6127.5646840915715
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 7,
      "mode": 0,
      "inputs": [
        {
          "label": "图5",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            474
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_d54bf25afac0090d87e91766983f8558/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_d54bf25afac0090d87e91766983f8558/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_d54bf25afac0090d87e91766983f8558/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 282,
      "type": "LoadImage",
      "pos": [
        -2869.6921877764366,
        5680.618445323819
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 8,
      "mode": 0,
      "inputs": [
        {
          "label": "图1",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            470
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_066fe6212ebe6e7d2897ced8b78a842b/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_066fe6212ebe6e7d2897ced8b78a842b/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_066fe6212ebe6e7d2897ced8b78a842b/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 285,
      "type": "LoadImage",
      "pos": [
        -2523.326611753896,
        5696.063983538422
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 9,
      "mode": 0,
      "inputs": [
        {
          "label": "图2",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            471
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_d35aab0b0196ecd97193cce0a0eb397f/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_d35aab0b0196ecd97193cce0a0eb397f/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_d35aab0b0196ecd97193cce0a0eb397f/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 287,
      "type": "LoadImage",
      "pos": [
        -2870.3262563286926,
        6132.83719405701
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 10,
      "mode": 0,
      "inputs": [
        {
          "label": "图4",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            473
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_6fed3565af7528c5bd7157d3a86435b0/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_6fed3565af7528c5bd7157d3a86435b0/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_6fed3565af7528c5bd7157d3a86435b0/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 284,
      "type": "LoadImage",
      "pos": [
        -2156.342945756005,
        5684.837675927093
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 11,
      "mode": 0,
      "inputs": [
        {
          "label": "图3",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            472
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_267d324d817166eb94df04bd9d9ca346/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_267d324d817166eb94df04bd9d9ca346/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_267d324d817166eb94df04bd9d9ca346/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 138,
      "type": "PrimitiveStringMultiline",
      "pos": [
        -1461.466069161076,
        5427.464796222163
      ],
      "size": [
        416.4122924804687,
        511.1053161621094
      ],
      "flags": {
        "disabled": false
      },
      "order": 12,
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
            324
          ]
        }
      ],
      "title": "Input Text (Prompt)",
      "properties": {
        "Node name for S&R": "PrimitiveStringMultiline",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "value": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "subject_definitions:\n<Subject 1> is the industrial paper shredder in <Picture 1>: a matte dark-grey metal housing with chipped paint at the corners, a long narrow feed slot with interlocking steel teeth, and a half-open pull-out waste bin below.\n<Subject 2> is the black pebbled-leather jacket being destroyed, whose leather texture and stand collar come from <Picture 2>.\n<Picture 1> is the first frame of [Shot 1], a vertical 9:16 frame with the shredder filling the lower half and flying debris filling the upper half.\n\nsummary:\n[keyframe completion + reference generation] The target video is a single vertical shot of <Subject 2> being eaten by <Subject 1>, beginning exactly from <Picture 1>. The leather is chewed and torn into strips while black scraps and orange sparks spray upward into the empty upper half of the frame.\n\nretention_analysis:\n<Picture 1> ([Shot 1] first frame): fully_preserved - the shredder's position, the feed slot, the camera height and the vertical framing are kept; only the leather and debris are animated.\n<Subject 1> (appears in [Shot 1]): fully_preserved - same housing color, paint chips, teeth and bin as in <Picture 1>.\n<Subject 2> (appears in [Shot 1]): partially_preserved - the leather grain and collar are kept, but the garment is progressively shredded into strips.\n\ndetailed_description:\nThe target video is a 2D American weird-comedy cartoon: bold dark-brown outlines of even weight, large flat color fills with a single hard-edged shadow layer, a warm earthy palette of khaki, ochre and burnt sienna with toxic green as the only glow color, no gradients, no airbrush, no 3D render, no photoreal texture, no text or lettering anywhere in frame.\n[Shot 1] The vertical frame opens exactly on <Picture 1>: <Subject 1> sits low in the frame with its feed slot facing slightly upward toward the lens, and a crumpled mass of <Subject 2> is already jammed between the teeth. The camera pushes in slowly and slightly downward, tightening on the slot until the teeth fill the lower third. The steel teeth grind and rotate; the leather stretches, whitens at the fold, then tears into long ragged strips that curl back over the housing. Small black scraps and bright orange sparks fly up and out of the top of the frame, drifting and tumbling rather than streaking. The green under-glow that leaks from the slot pulses once, brighter, then stutters. On the last beat the teeth seize mid-turn, the leather stops moving, and everything in the frame goes still.\noverall_soundscape: A continuous mechanical roar with metal grinding and leather tearing, layered with small sharp spark crackles. At the end the roar cuts out abruptly into a low electrical hum and a single metallic creak.\nnon_diegetic_music: None. The shot carries only diegetic machine sound."
      ],
      "widgets_values_named": {
        "value": "subject_definitions:\n<Subject 1> is the industrial paper shredder in <Picture 1>: a matte dark-grey metal housing with chipped paint at the corners, a long narrow feed slot with interlocking steel teeth, and a half-open pull-out waste bin below.\n<Subject 2> is the black pebbled-leather jacket being destroyed, whose leather texture and stand collar come from <Picture 2>.\n<Picture 1> is the first frame of [Shot 1], a vertical 9:16 frame with the shredder filling the lower half and flying debris filling the upper half.\n\nsummary:\n[keyframe completion + reference generation] The target video is a single vertical shot of <Subject 2> being eaten by <Subject 1>, beginning exactly from <Picture 1>. The leather is chewed and torn into strips while black scraps and orange sparks spray upward into the empty upper half of the frame.\n\nretention_analysis:\n<Picture 1> ([Shot 1] first frame): fully_preserved - the shredder's position, the feed slot, the camera height and the vertical framing are kept; only the leather and debris are animated.\n<Subject 1> (appears in [Shot 1]): fully_preserved - same housing color, paint chips, teeth and bin as in <Picture 1>.\n<Subject 2> (appears in [Shot 1]): partially_preserved - the leather grain and collar are kept, but the garment is progressively shredded into strips.\n\ndetailed_description:\nThe target video is a 2D American weird-comedy cartoon: bold dark-brown outlines of even weight, large flat color fills with a single hard-edged shadow layer, a warm earthy palette of khaki, ochre and burnt sienna with toxic green as the only glow color, no gradients, no airbrush, no 3D render, no photoreal texture, no text or lettering anywhere in frame.\n[Shot 1] The vertical frame opens exactly on <Picture 1>: <Subject 1> sits low in the frame with its feed slot facing slightly upward toward the lens, and a crumpled mass of <Subject 2> is already jammed between the teeth. The camera pushes in slowly and slightly downward, tightening on the slot until the teeth fill the lower third. The steel teeth grind and rotate; the leather stretches, whitens at the fold, then tears into long ragged strips that curl back over the housing. Small black scraps and bright orange sparks fly up and out of the top of the frame, drifting and tumbling rather than streaking. The green under-glow that leaks from the slot pulses once, brighter, then stutters. On the last beat the teeth seize mid-turn, the leather stops moving, and everything in the frame goes still.\noverall_soundscape: A continuous mechanical roar with metal grinding and leather tearing, layered with small sharp spark crackles. At the end the roar cuts out abruptly into a low electrical hum and a single metallic creak.\nnon_diegetic_music: None. The shot carries only diegetic machine sound."
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 289,
      "type": "LoadImage",
      "pos": [
        -2188.729914344805,
        6591.673306427511
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 13,
      "mode": 0,
      "inputs": [
        {
          "label": "图9",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": []
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_acbb3cb948d2ad6b1823583c98cb12c5/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_acbb3cb948d2ad6b1823583c98cb12c5/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_acbb3cb948d2ad6b1823583c98cb12c5/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 290,
      "type": "LoadImage",
      "pos": [
        -2546.7238295728343,
        6590.3789594457585
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 14,
      "mode": 0,
      "inputs": [
        {
          "label": "图8",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": []
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_d6203e59d0cf62117cf84a005d2e8ef8/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_d6203e59d0cf62117cf84a005d2e8ef8/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_d6203e59d0cf62117cf84a005d2e8ef8/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 291,
      "type": "LoadImage",
      "pos": [
        -2889.5239307358347,
        6595.651469411197
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 15,
      "mode": 0,
      "inputs": [
        {
          "label": "图7",
          "name": "image",
          "type": "COMBO",
          "widget": {
            "name": "image"
          },
          "link": null
        },
        {
          "label": "upload",
          "name": "upload",
          "type": "IMAGEUPLOAD",
          "widget": {
            "name": "upload"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": []
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "LoadImage",
        "ttNbgOverride": {
          "color": "#432",
          "bgcolor": "#653",
          "groupcolor": "#b58b2a"
        },
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        },
        "guhaiImageValue": "__chenyu_studio_input/asset_378051ed7bbd0f5474e5c99e4e760bc8/CH-01b.jpg"
      },
      "widgets_values": [
        "__chenyu_studio_input/asset_378051ed7bbd0f5474e5c99e4e760bc8/CH-01b.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "__chenyu_studio_input/asset_378051ed7bbd0f5474e5c99e4e760bc8/CH-01b.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 132,
      "type": "PrimitiveFloat",
      "pos": [
        -1771.5483445517011,
        5697.680128253413
      ],
      "size": [
        257.0932922363281,
        68.39314270019531
      ],
      "flags": {
        "disabled": false
      },
      "order": 16,
      "mode": 0,
      "inputs": [
        {
          "label": "时长",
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
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "value": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        5
      ],
      "widgets_values_named": {
        "value": 5
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 163,
      "type": "INTConstant",
      "pos": [
        -1766.5957078329511,
        5872.231397784663
      ],
      "size": [
        265.0000305175781,
        59.71052551269531
      ],
      "flags": {
        "disabled": false
      },
      "order": 17,
      "mode": 0,
      "inputs": [
        {
          "label": "value",
          "name": "value",
          "type": "INT",
          "widget": {
            "name": "value"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "value",
          "name": "value",
          "type": "INT",
          "links": [
            318
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "INTConstant",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        15
      ],
      "widgets_values_named": {
        "value": 15
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 123,
      "type": "KSamplerSelect",
      "pos": [
        -255.4100646972656,
        5181.44189453125
      ],
      "size": [
        370,
        70
      ],
      "flags": {
        "disabled": false
      },
      "order": 18,
      "mode": 0,
      "inputs": [
        {
          "label": "sampler_name",
          "name": "sampler_name",
          "type": "COMBO",
          "widget": {
            "name": "sampler_name"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "SAMPLER",
          "name": "SAMPLER",
          "type": "SAMPLER",
          "links": [
            255
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "KSamplerSelect",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "sampler_name": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "euler"
      ],
      "widgets_values_named": {
        "sampler_name": "euler"
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 115,
      "type": "ResolutionSelector",
      "pos": [
        -1772.0952195517011,
        5422.710401690913
      ],
      "size": [
        270,
        170
      ],
      "flags": {
        "disabled": false
      },
      "order": 19,
      "mode": 0,
      "showAdvanced": false,
      "inputs": [
        {
          "label": "画幅尺寸",
          "name": "aspect_ratio",
          "type": "COMBO",
          "widget": {
            "name": "aspect_ratio"
          },
          "link": null
        },
        {
          "label": "百万像素分辨率",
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
            320
          ]
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "links": [
            322
          ]
        }
      ],
      "title": "Resolution Selector (Size)",
      "properties": {
        "Node name for S&R": "ResolutionSelector",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "multiple": true,
            "megapixels": true,
            "aspect_ratio": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "9:16 (Portrait Widescreen)",
        0.8,
        32
      ],
      "widgets_values_named": {
        "aspect_ratio": "9:16 (Portrait Widescreen)",
        "megapixels": 0.8,
        "multiple": 32
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 151,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -1140.444366069335,
        4921.6108105757885
      ],
      "size": [
        384.1394653320313,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 34,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 477
        },
        {
          "label": "lora_name",
          "name": "lora_name",
          "type": "COMBO",
          "widget": {
            "name": "lora_name"
          },
          "link": null
        },
        {
          "label": "strength_model",
          "name": "strength_model",
          "type": "FLOAT",
          "widget": {
            "name": "strength_model"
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
            296,
            476
          ]
        }
      ],
      "title": "lora only",
      "properties": {
        "Node name for S&R": "LoraLoaderBypassModelOnly",
        "cnr_id": "comfy-core",
        "ver": "0.30.0",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": [
        "minimax_h3_turbo_4步加速_comfyui.safetensors",
        1.0000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_turbo_4步加速_comfyui.safetensors",
        "strength_model": 1.0000000000000002
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 156,
      "type": "VHS_VideoCombine",
      "pos": [
        774.2915242163095,
        4936.433261809069
      ],
      "size": [
        1451.6314697265625,
        310
      ],
      "flags": {
        "disabled": false
      },
      "order": 40,
      "mode": 0,
      "inputs": [
        {
          "label": "images",
          "name": "images",
          "type": "IMAGE",
          "link": 303
        },
        {
          "label": "audio",
          "name": "audio",
          "shape": 7,
          "type": "AUDIO",
          "link": 304
        },
        {
          "label": "meta_batch",
          "name": "meta_batch",
          "shape": 7,
          "type": "VHS_BatchManager",
          "link": null
        },
        {
          "label": "vae",
          "name": "vae",
          "shape": 7,
          "type": "VAE",
          "link": null
        },
        {
          "label": "frame_rate",
          "name": "frame_rate",
          "type": "FLOAT",
          "widget": {
            "name": "frame_rate"
          },
          "link": null
        },
        {
          "label": "loop_count",
          "name": "loop_count",
          "type": "INT",
          "widget": {
            "name": "loop_count"
          },
          "link": null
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
          "type": "COMBO",
          "widget": {
            "name": "format"
          },
          "link": null
        },
        {
          "label": "pingpong",
          "name": "pingpong",
          "type": "BOOLEAN",
          "widget": {
            "name": "pingpong"
          },
          "link": null
        },
        {
          "label": "save_output",
          "name": "save_output",
          "type": "BOOLEAN",
          "widget": {
            "name": "save_output"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "Filenames",
          "name": "Filenames",
          "type": "VHS_FILENAMES",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "VHS_VideoCombine",
        "cnr_id": "comfy-core",
        "ue_properties": {
          "version": "7.8",
          "widget_ue_connectable": {
            "format": true,
            "pingpong": true,
            "frame_rate": true,
            "loop_count": true,
            "save_output": true,
            "filename_prefix": true
          },
          "input_ue_unconnectable": {}
        }
      },
      "widgets_values": {
        "frame_rate": 24,
        "loop_count": 0,
        "filename_prefix": "LQ-",
        "format": "video/h265-mp4",
        "pix_fmt": "yuv420p10le",
        "crf": 22,
        "save_metadata": true,
        "pingpong": false,
        "save_output": true,
        "videopreview": {
          "hidden": false,
          "params": {
            "type": "output",
            "label": "Normal",
            "score": 0,
            "bucket": "rh-comfyui01",
            "format": "video/h265-mp4",
            "cos_url": "https://rh-comfyui01.tos-cn-beijing.volces.com/caf3fe691d6d17b3f403d9179c594e58/output/LQ-_00001_p85-audio_nmppn_1792690218.mp4",
            "filename": "LQ-_00001_p85-audio_nmppn_1792690218.mp4",
            "fullpath": "/data/ComfyUI/personal/caf3fe691d6d17b3f403d9179c594e58/output/LQ-_00001_p85-audio.mp4",
            "metadata": {
              "fps": 24,
              "kind": "video",
              "width": 672,
              "height": 1216,
              "duration": 2.3333333333333335,
              "frame_count": 56
            },
            "workflow": "LQ-_00001_p85.png",
            "objectKey": "caf3fe691d6d17b3f403d9179c594e58/output/LQ-_00001_p85-audio_nmppn_1792690218.mp4",
            "subfolder": "",
            "frame_rate": 24,
            "storageProvider": "tos"
          },
          "paused": false
        }
      },
      "widgets_values_named": {
        "frame_rate": 24,
        "loop_count": 0,
        "filename_prefix": "LQ-",
        "format": "video/h265-mp4",
        "pix_fmt": "yuv420p10le",
        "crf": 22,
        "save_metadata": true,
        "pingpong": false,
        "save_output": true,
        "videopreview": {
          "hidden": false,
          "params": {
            "type": "output",
            "label": "Normal",
            "score": 0,
            "bucket": "rh-comfyui01",
            "format": "video/h265-mp4",
            "cos_url": "https://rh-comfyui01.tos-cn-beijing.volces.com/caf3fe691d6d17b3f403d9179c594e58/output/LQ-_00001_p85-audio_nmppn_1792690218.mp4",
            "filename": "LQ-_00001_p85-audio_nmppn_1792690218.mp4",
            "fullpath": "/data/ComfyUI/personal/caf3fe691d6d17b3f403d9179c594e58/output/LQ-_00001_p85-audio.mp4",
            "metadata": {
              "fps": 24,
              "kind": "video",
              "width": 672,
              "height": 1216,
              "duration": 2.3333333333333335,
              "frame_count": 56
            },
            "workflow": "LQ-_00001_p85.png",
            "objectKey": "caf3fe691d6d17b3f403d9179c594e58/output/LQ-_00001_p85-audio_nmppn_1792690218.mp4",
            "subfolder": "",
            "frame_rate": 24,
            "storageProvider": "tos"
          },
          "paused": false
        }
      },
      "color": "#323",
      "bgcolor": "#535"
    }
  ],
  "links": [
    [
      253,
      129,
      0,
      125,
      0,
      "NOISE"
    ],
    [
      254,
      126,
      0,
      125,
      1,
      "GUIDER"
    ],
    [
      255,
      123,
      0,
      125,
      2,
      "SAMPLER"
    ],
    [
      256,
      124,
      0,
      125,
      3,
      "SIGMAS"
    ],
    [
      270,
      136,
      0,
      126,
      1,
      "CONDITIONING"
    ],
    [
      271,
      136,
      1,
      125,
      4,
      "LATENT"
    ],
    [
      280,
      125,
      0,
      122,
      0,
      "LATENT"
    ],
    [
      281,
      125,
      0,
      121,
      0,
      "LATENT"
    ],
    [
      296,
      151,
      0,
      124,
      0,
      "MODEL"
    ],
    [
      299,
      154,
      0,
      153,
      0,
      "MODEL"
    ],
    [
      301,
      153,
      0,
      155,
      0,
      "MODEL"
    ],
    [
      303,
      122,
      0,
      156,
      0,
      "IMAGE"
    ],
    [
      304,
      121,
      0,
      156,
      1,
      "AUDIO"
    ],
    [
      305,
      157,
      0,
      154,
      0,
      "MODEL"
    ],
    [
      307,
      149,
      0,
      164,
      0,
      "*"
    ],
    [
      309,
      164,
      0,
      165,
      0,
      "*"
    ],
    [
      310,
      165,
      0,
      122,
      1,
      "VAE"
    ],
    [
      311,
      150,
      0,
      166,
      0,
      "*"
    ],
    [
      313,
      166,
      0,
      167,
      0,
      "*"
    ],
    [
      314,
      167,
      0,
      121,
      1,
      "VAE"
    ],
    [
      315,
      148,
      0,
      168,
      0,
      "*"
    ],
    [
      318,
      163,
      0,
      170,
      0,
      "*"
    ],
    [
      319,
      170,
      0,
      124,
      2,
      "INT"
    ],
    [
      320,
      115,
      0,
      171,
      0,
      "*"
    ],
    [
      322,
      115,
      1,
      172,
      0,
      "*"
    ],
    [
      324,
      138,
      0,
      173,
      0,
      "*"
    ],
    [
      476,
      151,
      0,
      126,
      0,
      "MODEL"
    ],
    [
      477,
      155,
      0,
      151,
      0,
      "MODEL"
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
      316,
      168,
      0,
      136,
      0,
      "CLIP"
    ],
    [
      308,
      164,
      0,
      136,
      1,
      "VAE"
    ],
    [
      312,
      166,
      0,
      136,
      2,
      "VAE"
    ],
    [
      470,
      282,
      0,
      136,
      3,
      "IMAGE"
    ],
    [
      471,
      285,
      0,
      136,
      4,
      "IMAGE"
    ],
    [
      472,
      284,
      0,
      136,
      5,
      "IMAGE"
    ],
    [
      325,
      173,
      0,
      136,
      11,
      "STRING"
    ],
    [
      321,
      171,
      0,
      136,
      12,
      "INT"
    ],
    [
      323,
      172,
      0,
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
      473,
      287,
      0,
      136,
      16,
      "IMAGE"
    ],
    [
      474,
      283,
      0,
      136,
      17,
      "IMAGE"
    ],
    [
      475,
      286,
      0,
      136,
      18,
      "IMAGE"
    ]
  ],
  "groups": [
    {
      "id": 1,
      "title": "大模型",
      "bounding": [
        -2610.0556640625,
        4844.92626953125,
        772.9203491210938,
        691.8861694335938
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 2,
      "title": "Sampling",
      "bounding": [
        -276.5504455566406,
        4853.10888671875,
        690,
        670
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 3,
      "title": "Conditioning",
      "bounding": [
        -768.9578247070312,
        4851.31494140625,
        480,
        670
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 4,
      "title": "输出视频",
      "bounding": [
        440,
        4851.111328125,
        1816.8111572265625,
        1592.2889404296875
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 5,
      "title": "加载图像",
      "bounding": [
        -2918.5495643580703,
        5562.886186976292,
        1082.0184656588865,
        1391.5275543927146
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 6,
      "title": "加速",
      "bounding": [
        -1822.8428955078125,
        4850.21435546875,
        1041.525390625,
        426.4667053222656
      ],
      "color": "#8AA",
      "flags": {}
    },
    {
      "id": 11,
      "title": "输入参数",
      "bounding": [
        -1792.0952195517011,
        5305.510206378413,
        767.383544921875,
        651.5628662109375
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 7,
      "title": "比例/尺寸",
      "bounding": [
        -1782.0952195517011,
        5349.110304034663,
        290,
        253.6000061035156
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 8,
      "title": "时长",
      "bounding": [
        -1781.5483445517011,
        5624.080030597163,
        291.3477783203125,
        154.84408569335938
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 9,
      "title": "步数",
      "bounding": [
        -1776.5957078329511,
        5798.631300128413,
        289.5614318847656,
        148.44210815429688
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 10,
      "title": "输入提示词",
      "bounding": [
        -1471.466069161076,
        5353.864698565913,
        436.75439453125,
        589.3456420898438
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 33,
      "title": "1图像6",
      "bounding": [
        -2188.182333043999,
        6052.599434429964,
        326.6199343342046,
        418.23871743446216
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 34,
      "title": "1图像3",
      "bounding": [
        -2194.574895857675,
        5606.454546351289,
        335.6954725771111,
        425.386543514037
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 35,
      "title": "1图像5",
      "bounding": [
        -2552.537646486576,
        6049.875975294505,
        331.3053980129923,
        418.4708260963343
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 36,
      "title": "1图像2",
      "bounding": [
        -2554.920590541356,
        5606.252139186129,
        337.55070409554924,
        424.9770573072492
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 37,
      "title": "1图像4",
      "bounding": [
        -2893.107324525762,
        6045.361369081477,
        313.42462188556624,
        428.41998150963263
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 38,
      "title": "1图像1",
      "bounding": [
        -2897.0565484670988,
        5602.885498315526,
        320.4375264898397,
        429.19930492870935
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 39,
      "title": "1图像9",
      "bounding": [
        -2207.3800074511405,
        6515.413709784151,
        326.6199343342046,
        418.23871743446216
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 40,
      "title": "1图像8",
      "bounding": [
        -2571.735320893718,
        6512.690250648692,
        331.3053980129923,
        418.4708260963343
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 41,
      "title": "1图像7",
      "bounding": [
        -2912.3049989329043,
        6508.175644435664,
        313.42462188556624,
        428.41998150963263
      ],
      "color": "#8A8",
      "flags": {}
    }
  ],
  "config": {},
  "extra": {
    "ds": {
      "scale": 1.183005343328431,
      "offset": [
        2272.8221199293157,
        -4807.464335165537
      ]
    },
    "frontendVersion": "1.57.4",
    "linearData": {
      "inputs": [
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:282:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:285:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:284:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:287:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:283:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:286:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:291:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:290:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:289:image",
          "image"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:115:aspect_ratio",
          "aspect_ratio"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:115:megapixels",
          "megapixels"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:132:value",
          "value"
        ],
        [
          "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e:138:value",
          "value"
        ]
      ],
      "outputs": [
        "156"
      ]
    },
    "ue_links": [],
    "qgn_locked": false,
    "0246.VERSION": [
      0,
      0,
      4
    ],
    "VHS_MetadataImage": true,
    "VHS_latentpreview": false,
    "links_added_by_ue": [],
    "VHS_KeepIntermediate": true,
    "KKvideo_latentpreview": false,
    "VHS_latentpreviewrate": 0,
    "qgn_navigation_groups": [],
    "KKvideo_latentpreviewrate": 0
  },
  "version": 0.4
};
const minimaxParsed = parseComfyJsonWithReport(JSON.stringify(minimaxSourceWorkflow));
const pikaParsed = parseComfyJsonWithReport(JSON.stringify(pikaSourceWorkflow));
const minimaxImageParsed = parseComfyJsonWithReport(JSON.stringify(minimaxImageSourceWorkflow));

const mossParsed = parseComfyJsonWithReport(JSON.stringify(mossSourceWorkflow));

function nodeTypes(workflow: Record<string, unknown>) {
  const types = new Set<string>();
  for (const node of Object.values(workflow)) {
    if (!node || typeof node !== "object" || Array.isArray(node)) continue;
    const type = (node as Record<string, unknown>).class_type;
    if (typeof type === "string" && type.trim()) types.add(type.trim());
  }
  return [...types].sort();
}

const seededAt = 1;
const mossMapping = {
  prompt: ["76", "value"],
  negativePrompt: ["26", "text"],
  width: ["22", "width"],
  height: ["22", "height"],
  seed: ["16", "seed"],
  steps: ["16", "steps"],
  prefix: ["287", "filename_prefix"],
};
const qwenMapping = {
  prompt: ["488", "value"],
  negativePrompt: ["471", "negative_prompt"],
  images: [["489", "image"], ["490", "image"], ["499", "image"], ["500", "image"]],
  width: ["474", "width"],
  height: ["474", "height"],
  seed: ["497", "noise_seed"],
  prefix: ["487", "filename_prefix"],
};

const minimaxMapping = {
  prompt: ["136", "prompt"],
  images: [["282", "image"], ["285", "image"], ["284", "image"], ["287", "image"], ["283", "image"], ["286", "image"]],
  width: ["136", "width"],
  height: ["136", "height"],
  duration: ["132", "value"],
  seed: ["129", "noise_seed"],
  prefix: ["156", "filename_prefix"],
};

const minimaxImageMapping = {
  prompt: ["38", "value"],
  seed: ["63", "seed"],
  prefix: ["57", "filename_prefix"],
  extra: { megapixels: ["32", "megapixels"], aspectRatioLabel: ["32", "aspect_ratio"] },
};

const pikaMapping = {
  prompt: ["138", "value"],
  images: [["282", "image"], ["285", "image"], ["284", "image"], ["287", "image"], ["283", "image"], ["286", "image"], ["291", "image"], ["290", "image"], ["289", "image"]],
  width: ["136", "width"],
  height: ["136", "height"],
  duration: ["132", "value"],
  steps: ["163", "value"],
  seed: ["129", "noise_seed"],
  prefix: ["156", "filename_prefix"],
};

const { rtxVsrApiWorkflow, rtxVsrMapping } = rtxVsrSourceWorkflow;
const { seedvrApiWorkflow, seedvrMapping } = seedvrSourceWorkflow;

const defaultComfyWorkflows: RuntimeComfyWorkflow[] = [
  {
    id: "8f2b4d61-7c3a-4e9b-9a10-5f6d21b8c4e2",
    name: "MiniMax H3 Image 文生图（高质量 16MP）",
    description: "MiniMax H3 Image 高质量文生图工作流，已删除独立 CLIP 提示词优化节点和无效 UI 辅助节点；使用当前镜像可用模型：minimax_h3_image_pruned_int8_convrot、qwen3vl_32b_minimax_h3_nvfp4_awq、minimax_h3_image_vae_fp16、KOOK-Minimax-H3-image-尘星。默认使用 ResolutionSelector 16MP，使用 ComfyUI 核心 SaveImage 输出。",
    category: "默认工作流",
    type: "image",
    format: "ui",
    apiWorkflow: JSON.stringify(minimaxImageParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(minimaxImageSourceWorkflow, null, 2),
    mapping: JSON.stringify(minimaxImageMapping, null, 2),
    requiredNodes: nodeTypes(minimaxImageParsed.workflow),
    requiredModels: [],
    sourceType: "local",
    sourceRef: "用户提供：Minimax+H3+Image+文生图高质量（Kook+尘星）",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "91966584-48b2-4f01-9d9c-d94329ae8001",
    name: "Moss 文生图",
    description: "Moss Image 默认文生图工作流。模型：Moss-dirtyMoss_int8_convrot、qwen3.5_9b_w4a8_gptq、flux2-vae。支持提示词、负面提示词、宽高、Seed 和输出前缀。",
    category: "默认工作流",
    type: "image",
    format: "ui",
    apiWorkflow: JSON.stringify(mossParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(mossSourceWorkflow, null, 2),
    mapping: JSON.stringify(mossMapping, null, 2),
    requiredNodes: nodeTypes(mossParsed.workflow),
    requiredModels: [],
    sourceType: "local",
    sourceRef: "SoloDrama 默认工作流",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "a1f8b493-8656-4f11-bf2b-7f4e9ab43002",
    name: "Qwen Image 2.1 Turbo 图生图（4 图）",
    description: "Qwen Image 2.1 Turbo 默认图像编辑/图生图工作流。模型：qwen_image_2.1_turbo_int8_convrot、qwen3vl_8b_int8_convrot、qwen_image_2.1_vae_bf16。支持提示词、负面提示词、4 张参考图、宽高、Seed 和输出前缀。",
    category: "默认工作流",
    type: "image",
    format: "api",
    apiWorkflow: JSON.stringify(qwenApiWorkflow, null, 2),
    sourceWorkflow: JSON.stringify(qwenApiWorkflow, null, 2),
    mapping: JSON.stringify(qwenMapping, null, 2),
    requiredNodes: nodeTypes(qwenApiWorkflow),
    requiredModels: [],
    sourceType: "local",
    sourceRef: "SoloDrama 默认工作流",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081",
    name: "MiniMax H3 短剧视频（稳定版）",
    description: "MiniMax H3 默认参考图生视频工作流。模型：minimax_h3_ref2va_int8_convrot、qwen3vl_32b_minimax_h3_nvfp4_awq、minimax_h3_video_vae_fp16、minimax_h3_audio_vae_fp32。支持提示词、最多 6 张参考图、宽高、时长、Seed 和输出前缀。",
    category: "默认工作流",
    type: "video",
    format: "ui",
    apiWorkflow: JSON.stringify(minimaxParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(minimaxSourceWorkflow, null, 2),
    mapping: JSON.stringify(minimaxMapping, null, 2),
    requiredNodes: nodeTypes(minimaxParsed.workflow),
    requiredModels: [],
    sourceType: "local",
    sourceRef: "SoloDrama 默认工作流",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "c4d6e9a1-7b2f-4c83-9a51-8e3d5f7b1c42",
    name: "SoloDrama RTX VSR 视频放大 1080p",
    description: "流水线后期补充工作流。流式读取无字幕拼接母版，使用 NVIDIA RTX Video Super Resolution ULTRA 放大到 1080p，保留原音轨并以 HEVC 输出；字幕在放大完成后烧录。",
    category: "默认工作流",
    type: "video",
    format: "api",
    apiWorkflow: JSON.stringify(rtxVsrApiWorkflow, null, 2),
    sourceWorkflow: JSON.stringify(rtxVsrApiWorkflow, null, 2),
    mapping: JSON.stringify(rtxVsrMapping, null, 2),
    requiredNodes: nodeTypes(rtxVsrApiWorkflow),
    requiredModels: [],
    sourceType: "local",
    sourceRef: "SoloDrama RTX VSR 后期工作流",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "3c5f8f42-9d37-4f2c-8b1a-7e6d5c4b3a21",
    name: "SeedVR2 参考图 2K 前置放大",
    description: "所有角色、场景和道具参考图在进入视频生成前，统一使用 SeedVR2 7B Q8 GGUF 与 FP16 VAE 放大到 2K。保留参考图构图和色彩，作为流水线默认前置处理。",
    category: "默认工作流",
    type: "image",
    format: "api",
    apiWorkflow: JSON.stringify(seedvrApiWorkflow, null, 2),
    mapping: JSON.stringify(seedvrMapping, null, 2),
    requiredNodes: nodeTypes(seedvrApiWorkflow),
    requiredModels: ["seedvr2_ema_7b-Q8_0.gguf", "ema_vae_fp16.safetensors"],
    sourceType: "local",
    sourceRef: "用户提供：SeedVR高清放大.json",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "7a2f5d31-9c6e-4b8a-8d24-6f1e3c9b0a57",
    name: "MiniMax H3 短剧视频 Pika 6步加速（种子锁定版）",
    description: "MiniMax H3 + Pika 6步加速参考图生视频工作流。支持提示词、最多 9 张参考图、分辨率、时长、采样步数、固定 Seed 和输出前缀；同一部剧使用同一 Seed。",
    category: "默认工作流",
    type: "video",
    format: "ui",
    apiWorkflow: JSON.stringify(pikaParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(pikaSourceWorkflow, null, 2),
    mapping: JSON.stringify(pikaMapping, null, 2),
    requiredNodes: nodeTypes(pikaParsed.workflow),
    requiredModels: [],
    sourceType: "local",
    sourceRef: "用户提供：【MiniMax H3】短剧工作流（pika6步加速）",
    version: 3,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
];

export default defaultComfyWorkflows;
