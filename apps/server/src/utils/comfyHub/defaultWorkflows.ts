import { parseComfyJsonWithReport } from "@solodrama/providers/comfyWorkflow";
import type { RuntimeComfyWorkflow } from "./store";
import pikaSourceWorkflow from "./defaultPikaWorkflow";
import minimaxImageSourceWorkflow from "./defaultMiniMaxImageWorkflow";
import minimaxSourceWorkflow from "./defaultMiniMaxVideoWorkflow";
import minimaxSecondPassSourceWorkflow from "./defaultMiniMaxSecondPassWorkflow";
import minimaxBalancedSourceWorkflow from "./defaultMiniMaxBalancedWorkflow";
import minimaxCombatSourceWorkflow from "./defaultMiniMaxCombatWorkflow";
import rtxVsrSourceWorkflow from "./defaultRtxVsrWorkflow";
import seedvrSourceWorkflow from "./defaultSeedvrWorkflow";
import upscaleWorkflows from "./defaultUpscaleWorkflows";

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
const minimaxParsed = parseComfyJsonWithReport(JSON.stringify(minimaxSourceWorkflow));
const pikaParsed = parseComfyJsonWithReport(JSON.stringify(pikaSourceWorkflow));
const minimaxSecondPassParsed = parseComfyJsonWithReport(JSON.stringify(minimaxSecondPassSourceWorkflow));
const minimaxBalancedParsed = parseComfyJsonWithReport(JSON.stringify(minimaxBalancedSourceWorkflow));
const minimaxCombatParsed = parseComfyJsonWithReport(JSON.stringify(minimaxCombatSourceWorkflow));
const minimaxImageParsed = parseComfyJsonWithReport(JSON.stringify(minimaxImageSourceWorkflow));

const mossParsed = parseComfyJsonWithReport(JSON.stringify(mossSourceWorkflow));

function normalizeMinimaxTaskTypes(workflow: Record<string, unknown>) {
  const taskTypes = new Set(["auto", "T2VA", "I2VA", "FL2VA", "L2VA", "Ref2VA", "Hybrid"]);
  for (const node of Object.values(workflow)) {
    if (!node || typeof node !== "object" || Array.isArray(node)) continue;
    const inputs = (node as Record<string, unknown>).inputs;
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) continue;
    const taskType = (inputs as Record<string, unknown>).task_type;
    if (typeof taskType !== "string") continue;
    const normalized = taskType.trim().split(/\s+/)[0];
    if (taskTypes.has(normalized)) (inputs as Record<string, unknown>).task_type = normalized;
  }
}

for (const parsed of [minimaxParsed, minimaxSecondPassParsed, minimaxBalancedParsed, minimaxCombatParsed]) normalizeMinimaxTaskTypes(parsed.workflow);

function configureMinimaxBalancedReferences(workflow: Record<string, unknown>) {
  const imageIds = ["6", "35", "36", "37", "38", "39", "40", "41", "42"];
  for (const [index, imageId] of imageIds.entries()) {
    if (!workflow[imageId]) {
      workflow[imageId] = {
        class_type: "LoadImage",
        inputs: { image: "" },
        _meta: { title: `参考图 ${index + 1}` },
      };
    }
  }
  for (const conditioningId of ["7", "14"]) {
    const node = workflow[conditioningId];
    if (!node || typeof node !== "object" || Array.isArray(node)) continue;
    const inputs = (node as Record<string, unknown>).inputs;
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) continue;
    for (const [index, imageId] of imageIds.entries()) {
      (inputs as Record<string, unknown>)[`ref_images.ref_image_${index}`] = [imageId, 0];
    }
  }
}

configureMinimaxBalancedReferences(minimaxBalancedParsed.workflow);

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
const resolutionSizeOptions = ["16MP", "8MP", "4MP", "2MP", "1MP"];
const resolutionRatios = ["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"];
const resolutionRatioValues = {
  "1:1": "1:1 (Square)",
  "2:3": "2:3 (Portrait Photo)",
  "3:2": "3:2 (Photo)",
  "3:4": "3:4 (Portrait Standard)",
  "4:3": "4:3 (Standard)",
  "9:16": "9:16 (Portrait Widescreen)",
  "16:9": "16:9 (Widescreen)",
  "21:9": "21:9 (Ultrawide)",
};
const mossMapping = {
  prompt: ["76", "value"],
  negativePrompt: ["26", "text"],
  size: ["19", "megapixels"],
  ratio: ["19", "aspect_ratio"],
  sizeOptions: resolutionSizeOptions,
  ratios: resolutionRatios,
  ratioValues: resolutionRatioValues,
  seed: ["16", "seed"],
  steps: ["16", "steps"],
  prefix: ["287", "filename_prefix"],
  configRules: [
    { type: "inputNumber", field: "seed", title: "随机种子", value: 42, props: { min: 0, max: 4294967295, step: 1 } },
  ],
};
const qwenMapping = {
  prompt: ["488", "value"],
  negativePrompt: ["471", "negative_prompt"],
  images: [["489", "image"], ["490", "image"], ["499", "image"], ["500", "image"]],
  size: ["13", "megapixels"],
  ratio: ["13", "aspect_ratio"],
  sizeOptions: resolutionSizeOptions,
  ratios: resolutionRatios,
  ratioValues: resolutionRatioValues,
  seed: ["497", "noise_seed"],
  prefix: ["487", "filename_prefix"],
  configRules: [
    { type: "inputNumber", field: "seed", title: "随机种子", value: 42, props: { min: 0, max: 4294967295, step: 1 } },
  ],
};

const minimaxMapping = {
  prompt: ["138", "value"],
  images: [["282", "image"], ["285", "image"], ["284", "image"], ["287", "image"], ["283", "image"], ["286", "image"]],
  audios: [["293", "audio"], ["294", "audio"], ["295", "audio"]],
  width: ["136", "width"],
  height: ["136", "height"],
  duration: ["132", "value"],
  seed: ["129", "noise_seed"],
  prefix: ["156", "filename_prefix"],
  durationOptions: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  resolutionOptions: ["0.8MP", "480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"],
  ratios: ["16:9", "9:16"],
  configRules: [
    { type: "inputNumber", field: "seed", title: "固定 Seed", value: 430302128465101, props: { min: 0, max: 1125899906842624, step: 1 } },
    { type: "inputNumber", field: "steps", title: "采样步数", value: 15, props: { min: 1, max: 100, step: 1 } },
  ],
};

const minimaxBalancedMapping = {
  prompt: ["28", "prompt"],
  images: [["6", "image"], ["35", "image"], ["36", "image"], ["37", "image"], ["38", "image"], ["39", "image"], ["40", "image"], ["41", "image"], ["42", "image"]],
  size: ["29", "megapixels"],
  ratio: ["29", "aspect_ratio"],
  duration: ["27", "value"],
  steps: ["8", "steps"],
  seed: ["11", "noise_seed"],
  prefix: ["21", "filename_prefix"],
  durationOptions: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  resolutionOptions: ["0.4MP", "0.5MP", "0.8MP", "1MP", "1.5MP", "2MP"],
  ratios: ["16:9", "9:16"],
  ratioValues: {
    "16:9": "16:9 (Widescreen)",
    "9:16": "9:16 (Portrait Widescreen)",
  },
  configRules: [
    { type: "inputNumber", field: "seed", title: "固定 Seed", value: 19960422, props: { min: 0, max: 1125899906842624, step: 1 } },
    { type: "inputNumber", field: "steps", title: "两段采样步数", value: 8, props: { min: 1, max: 50, step: 1 } },
  ],
};

const minimaxImageMapping = {
  prompt: ["38", "value"],
  seed: ["63", "seed"],
  prefix: ["57", "filename_prefix"],
  size: ["32", "megapixels"],
  ratio: ["32", "aspect_ratio"],
  sizeOptions: ["16MP", "8MP", "4MP", "2MP", "1MP"],
  ratios: ["1:1", "4:3", "3:4", "16:9", "9:16"],
  ratioValues: {
    "1:1": "1:1 (Square)",
    "4:3": "4:3 (Standard)",
    "3:4": "3:4 (Portrait Standard)",
    "16:9": "16:9 (Widescreen)",
    "9:16": "9:16 (Portrait Widescreen)",
  },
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

const minimaxSecondPassMapping = {
  prompt: ["138", "value"],
  images: [["282", "image"], ["285", "image"], ["284", "image"], ["287", "image"], ["283", "image"], ["286", "image"], ["291", "image"], ["290", "image"], ["289", "image"]],
  audios: [["305", "audio"], ["306", "audio"], ["307", "audio"]],
  width: ["136", "width"],
  height: ["136", "height"],
  duration: ["132", "value"],
  ratio: ["115", "aspect_ratio"],
  steps: ["124", "steps"],
  seed: ["293", "seed"],
  prefix: ["156", "filename_prefix"],
  durationOptions: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  resolutionOptions: ["0.8MP", "480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"],
  ratios: ["16:9", "9:16"],
  ratioValues: {
    "16:9": "16:9 (Widescreen)",
    "9:16": "9:16 (Portrait Widescreen)",
  },
  configRules: [
    { type: "inputNumber", field: "seed", title: "固定 Seed", value: 652861069307469, props: { min: 0, max: 1125899906842624, step: 1 } },
    { type: "inputNumber", field: "steps", title: "采样步数", value: 12, props: { min: 1, max: 100, step: 1 } },
  ],
};

const minimaxCombatMapping = {
  prompt: ["138", "value"],
  images: [["282", "image"], ["285", "image"], ["284", "image"], ["287", "image"], ["283", "image"], ["286", "image"], ["291", "image"], ["290", "image"], ["289", "image"]],
  audios: [["305", "audio"], ["306", "audio"], ["307", "audio"]],
  width: ["136", "width"],
  height: ["136", "height"],
  duration: ["132", "value"],
  ratio: ["115", "aspect_ratio"],
  steps: ["124", "steps"],
  seed: ["293", "seed"],
  prefix: ["156", "filename_prefix"],
  durationOptions: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  resolutionOptions: ["0.8MP", "480P", "608P", "768P", "896P", "1088P", "1280P", "1440P"],
  ratios: ["16:9", "9:16"],
  ratioValues: {
    "16:9": "16:9 (Widescreen)",
    "9:16": "9:16 (Portrait Widescreen)",
  },
  configRules: [
    { type: "inputNumber", field: "seed", title: "固定 Seed", value: 1092067616954390, props: { min: 0, max: 1125899906842624, step: 1 } },
    { type: "inputNumber", field: "steps", title: "采样步数", value: 12, props: { min: 1, max: 100, step: 1 } },
  ],
};

const { rtxVsrApiWorkflow, rtxVsrMapping } = rtxVsrSourceWorkflow;
const { seedvrApiWorkflow, seedvrMapping: seedvrSourceMapping } = seedvrSourceWorkflow;
const seedvrMapping = {
  ...seedvrSourceMapping,
  seed: ["5", "seed"],
  configRules: [
    { type: "inputNumber", field: "seed", title: "随机种子", value: 42, props: { min: 0, max: 4294967295, step: 1 } },
    { type: "inputNumber", field: "resolution", title: "目标短边分辨率", value: 2160, props: { min: 16, max: 16384, step: 2 } },
    { type: "inputNumber", field: "maxResolution", title: "最大边长限制", value: 6000, props: { min: 0, max: 16384, step: 2 } },
    { type: "inputNumber", field: "batchSize", title: "批处理帧数", value: 1, props: { min: 1, max: 16384, step: 4 } },
    { type: "select", field: "colorCorrection", title: "色彩校正", value: "lab", options: ["lab", "wavelet", "wavelet_adaptive", "hsv", "adain", "none"].map(value => ({ label: value, value })) },
    { type: "inputNumber", field: "inputNoiseScale", title: "输入噪声强度", value: 0, props: { min: 0, max: 1, step: 0.001 } },
    { type: "inputNumber", field: "latentNoiseScale", title: "潜空间噪声强度", value: 0, props: { min: 0, max: 1, step: 0.001 } },
    { type: "inputNumber", field: "temporalOverlap", title: "时间重叠帧", value: 0, props: { min: 0, max: 16, step: 1 } },
    { type: "inputNumber", field: "prependFrames", title: "前置帧数", value: 0, props: { min: 0, max: 32, step: 1 } },
  ],
};

const defaultComfyWorkflows: RuntimeComfyWorkflow[] = [
  {
    id: "8f2b4d61-7c3a-4e9b-9a10-5f6d21b8c4e2",
    name: "MiniMax H3 Image 文生图（高质量 16MP）",
    description: "MiniMax H3 Image 高质量文生图工作流，已删除独立 CLIP 提示词优化节点和无效 UI 辅助节点；使用当前镜像可用模型：minimax_h3_image_pruned_int8_convrot、qwen3vl_32b_minimax_h3_nvfp4_awq、minimax_h3_image_vae_fp16、KOOK-Minimax-H3-image-尘星。默认使用 ResolutionSelector 16MP；画布选项按 1/2/4/8/16MP 与 1:1、4:3、3:4、16:9、9:16 联动映射，使用 ComfyUI 核心 SaveImage 输出。",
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
    version: 3,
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
    version: 2,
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
    version: 2,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "48a45365-af1d-46d8-b0fd-98d35fdc3de0",
    name: "MiniMax H3 短剧视频（均衡版）",
    description: "MiniMax H3 双采均衡版视频工作流，使用 Hybrid FL2VA/REF2VA、两段 Dual Clock 采样、Semantic Bridge、动作与运动修复 LoRA，以及 H3 Learned Latent Upscale。支持提示词、最多 9 张参考图、0.4–2MP、16:9/9:16、3–15 秒、Seed 和采样步数。",
    category: "默认工作流",
    type: "video",
    format: "ui",
    apiWorkflow: JSON.stringify(minimaxBalancedParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(minimaxBalancedSourceWorkflow, null, 2),
    mapping: JSON.stringify(minimaxBalancedMapping, null, 2),
    requiredNodes: nodeTypes(minimaxBalancedParsed.workflow),
    requiredModels: [
      "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors",
      "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
      "minimax_h3_video_vae_fp16.safetensors",
      "minimax_h3_audio_vae_fp32.safetensors",
      "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors",
      "minimax_h3_turbo_4step_10ErosMax_test4_pruned_curveproj1025_exp_v001-T8.safetensors",
      "minimax_h3_turbo_v4_step600_ema_DasiwaREF2VAHybridV1_0_curveproj1025_compat_v001.safetensors",
      "H3_Combat_V2.safetensors",
      "Motion_Repair_V2.safetensors",
      "motion_speed_slider_mmh3_v1.1.safetensors",
      "h3_upscaler_lms_v0.1.safetensors",
      "minimax_h3_lms_v1.0_r64_r.safetensors",
      "t8_compat/MiniMaxH3_SemanticBridge_v1_T8_Compat.safetensors",
      "VBVR_H3_attn_only.safetensors",
    ],
    sourceType: "local",
    sourceRef: "用户提供：(Hybird均衡版)MiniMax H3双采生视频",
    version: 2,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081",
    name: "MiniMax H3 短剧视频（稳定版）",
    description: "MiniMax H3 参考图生视频稳定版，含音频参考节点。使用 Hybrid FL2VA/REF2VA、FL2V Turbo LoRA、Qwen3VL CLIP、视频 VAE 和音频 VAE。支持提示词、最多 6 张参考图、最多 3 路音频参考、比例、分辨率、3–15 秒时长、Seed、采样步数和输出前缀。",
    category: "默认工作流",
    type: "video",
    format: "ui",
    apiWorkflow: JSON.stringify(minimaxParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(minimaxSourceWorkflow, null, 2),
    mapping: JSON.stringify(minimaxMapping, null, 2),
    requiredNodes: nodeTypes(minimaxParsed.workflow),
    requiredModels: ["minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors", "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors", "minimax_h3_video_vae_fp16.safetensors", "minimax_h3_audio_vae_fp32.safetensors", "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors"],
    sourceType: "local",
    sourceRef: "用户提供：MiniMax_H3_drama (1)",
    version: 5,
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
    description: "所有角色、场景和道具参考图在进入视频生成前，统一使用 SeedVR2 3B FP8 与 FP16 VAE 放大到 2K。保留参考图构图和色彩，作为流水线默认前置处理。",
    category: "默认工作流",
    type: "image",
    format: "api",
    apiWorkflow: JSON.stringify(seedvrApiWorkflow, null, 2),
    mapping: JSON.stringify(seedvrMapping, null, 2),
    requiredNodes: nodeTypes(seedvrApiWorkflow),
    requiredModels: ["seedvr2_ema_3b_fp8_e4m3fn.safetensors", "ema_vae_fp16.safetensors"],
    sourceType: "local",
    sourceRef: "用户提供：SeedVR高清放大.json",
    version: 4,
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
  {
    id: "f2a8c1d4-7e6b-4a09-9c35-1d8f2b7e6a40",
    name: "MiniMax H3 短剧视频（二采）",
    description: "MiniMax H3 二采短剧视频工作流，支持最多 9 张参考图、最多 3 路音频参考、提示词、比例、分辨率、3–15 秒时长和固定 Seed；通过 SelfLift H3 Sampler 完成二次采样与高分辨率放大，包含动作、战斗和运动修复 LoRA。",
    category: "默认工作流",
    type: "video",
    format: "ui",
    apiWorkflow: JSON.stringify(minimaxSecondPassParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(minimaxSecondPassSourceWorkflow, null, 2),
    mapping: JSON.stringify(minimaxSecondPassMapping, null, 2),
    requiredNodes: nodeTypes(minimaxSecondPassParsed.workflow),
    requiredModels: [
      "minimax_h3_ref2va_int8_convrot.safetensors",
      "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
      "minimax_h3_video_vae_fp16.safetensors",
      "minimax_h3_audio_vae_fp32.safetensors",
      "minimax_h3_turbo_4步加速_comfyui.safetensors",
      "H3_Combat_V2.safetensors",
      "H3_Fight_Flow_V1.safetensors",
      "Motion_Repair_V2.safetensors",
      "motion_speed_slider_mmh3_v1.1.safetensors",
      "h3_upscaler_lms_v0.1.safetensors",
      "taeh3.safetensors",
    ],
    sourceType: "local",
    sourceRef: "用户提供：【MiniMax H3】短剧工作流（二采）",
    version: 2,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  {
    id: "f10b79e7-2b9a-482f-8928-fa98d0a83baa",
    name: "MiniMax H3 短剧视频（二采武戏）",
    description: "MiniMax H3 二采武戏专用工作流，支持最多 9 张参考图、3 路音频参考、提示词、比例、分辨率、3–15 秒时长、Seed 和采样步数；使用 SelfLift H3 二采、H3 Combat、Fight Flow、Motion Repair 与运动速度 LoRA。",
    category: "默认工作流",
    type: "video",
    format: "ui",
    apiWorkflow: JSON.stringify(minimaxCombatParsed.workflow, null, 2),
    sourceWorkflow: JSON.stringify(minimaxCombatSourceWorkflow, null, 2),
    mapping: JSON.stringify(minimaxCombatMapping, null, 2),
    requiredNodes: nodeTypes(minimaxCombatParsed.workflow),
    requiredModels: [
      "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors",
      "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
      "minimax_h3_video_vae_fp16.safetensors",
      "minimax_h3_audio_vae_fp32.safetensors",
      "minimax_h3_turbo_4步加速_comfyui.safetensors",
      "H3_Combat_V2.safetensors",
      "H3_Fight_Flow_V1.safetensors",
      "Motion_Repair_V2.safetensors",
      "motion_speed_slider_mmh3_v1.1.safetensors",
      "h3_upscaler_lms_v0.1.safetensors",
      "taeh3.safetensors",
    ],
    sourceType: "local",
    sourceRef: "用户提供：【MiniMax H3】短剧工作流（二采武戏）",
    version: 1,
    versions: [],
    createdAt: seededAt,
    updatedAt: seededAt,
  },
  ...upscaleWorkflows,
];

export default defaultComfyWorkflows;
