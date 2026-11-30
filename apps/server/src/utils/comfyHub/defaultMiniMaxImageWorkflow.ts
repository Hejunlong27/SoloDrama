const sourceWorkflow: Record<string, unknown> = {
  "last_link_id": 161,
  "extensions": {
    "seed_widgets": {
      "63": 0
    }
  },
  "nodes": [
    {
      "showAdvanced": false,
      "outputs": [
        {
          "name": "width",
          "links": [
            91
          ],
          "label": "width",
          "type": "INT",
          "localized_name": "宽度"
        },
        {
          "name": "height",
          "links": [
            92
          ],
          "label": "height",
          "type": "INT",
          "localized_name": "高度"
        }
      ],
      "widgets_values": [
        "3:4 (Portrait Standard)",
        16,
        32
      ],
      "inputs": [
        {
          "widget": {
            "name": "aspect_ratio"
          },
          "name": "aspect_ratio",
          "label": "aspect_ratio",
          "type": "COMBO",
          "localized_name": "宽高比"
        },
        {
          "widget": {
            "name": "megapixels"
          },
          "name": "megapixels",
          "label": "megapixels",
          "type": "FLOAT",
          "localized_name": "百万像素"
        },
        {
          "widget": {
            "name": "multiple"
          },
          "name": "multiple",
          "label": "multiple",
          "type": "INT",
          "localized_name": "倍数"
        },
        {
          "widget": {
            "name": "preview"
          },
          "shape": 7,
          "name": "preview",
          "label": "preview",
          "type": "RESOLUTION_PREVIEW",
          "localized_name": "预览"
        }
      ],
      "flags": {},
      "type": "ResolutionSelector",
      "mode": 0,
      "size": [
        270,
        150
      ],
      "pos": [
        -2041.2004680494597,
        579.9269312740373
      ],
      "id": 32,
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.45.0",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {
          "preview": true,
          "aspect_ratio": true,
          "megapixels": true,
          "multiple": true
        },
        "Node name for S&R": "ResolutionSelector"
      },
      "order": 1,
      "widgets_values_named": {
        "aspect_ratio": "3:4 (Portrait Standard)",
        "megapixels": 16,
        "multiple": 32
      }
    },
    {
      "showAdvanced": false,
      "outputs": [
        {
          "name": "MODEL",
          "links": [
            130
          ],
          "label": "模型",
          "type": "MODEL",
          "localized_name": "模型"
        }
      ],
      "widgets_values": [
        "minimax_h3_image_pruned_int8_convrot.safetensors",
        "default"
      ],
      "inputs": [
        {
          "widget": {
            "name": "unet_name"
          },
          "name": "unet_name",
          "label": "unet_name",
          "type": "COMBO",
          "localized_name": "UNET名称"
        },
        {
          "widget": {
            "name": "weight_dtype"
          },
          "name": "weight_dtype",
          "label": "weight_dtype",
          "type": "COMBO",
          "localized_name": "剪枝类型"
        }
      ],
      "flags": {},
      "type": "UNETLoader",
      "mode": 0,
      "size": [
        420,
        90
      ],
      "pos": [
        -2019.1296555222593,
        -244.27666429023137
      ],
      "id": 35,
      "properties": {
        "cnr_id": "comfy-core",
        "models": [
          {
            "name": "minimax_h3_fl2va_pruned_int8_convrot.safetensors",
            "directory": "diffusion_models",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors"
          }
        ],
        "ver": "0.43.0",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {
          "weight_dtype": true,
          "unet_name": true
        },
        "Node name for S&R": "UNETLoader"
      },
      "order": 2,
      "widgets_values_named": {
        "weight_dtype": "default",
        "unet_name": "minimax_h3_image_pruned_int8_convrot.safetensors"
      }
    },
    {
      "showAdvanced": false,
      "outputs": [
        {
          "name": "CLIP",
          "links": [
            95
          ],
          "label": "CLIP",
          "type": "CLIP",
          "localized_name": "CLIP"
        }
      ],
      "widgets_values": [
        "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
        "minimax",
        "default"
      ],
      "inputs": [
        {
          "widget": {
            "name": "clip_name"
          },
          "name": "clip_name",
          "label": "clip_name",
          "type": "COMBO",
          "localized_name": "CLIP名称"
        },
        {
          "widget": {
            "name": "type"
          },
          "name": "type",
          "label": "type",
          "type": "COMBO",
          "localized_name": "类型"
        },
        {
          "widget": {
            "name": "device"
          },
          "shape": 7,
          "name": "device",
          "label": "device",
          "type": "COMBO",
          "localized_name": "设备"
        }
      ],
      "flags": {},
      "type": "CLIPLoader",
      "mode": 0,
      "size": [
        420,
        120
      ],
      "pos": [
        -2016.6809351419645,
        -87.52735299546544
      ],
      "id": 36,
      "properties": {
        "cnr_id": "comfy-core",
        "models": [
          {
            "name": "p-h3-image_text_encoder_int8_convrot.safetensors",
            "directory": "text_encoders",
            "url": "https://huggingface.co/PrunaAI/p-h3-image-comfy/resolve/main/text_encoders/p-h3-image_text_encoder_int8_convrot.safetensors"
          }
        ],
        "ver": "0.43.0",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {
          "clip_name": true,
          "type": true,
          "device": true
        },
        "Node name for S&R": "CLIPLoader"
      },
      "order": 3,
      "widgets_values_named": {
        "clip_name": "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
        "type": "minimax",
        "device": "default"
      }
    },
    {
      "outputs": [
        {
          "name": "STRING",
          "links": [
            161
          ],
          "label": "STRING",
          "type": "STRING",
          "localized_name": "字符串"
        }
      ],
      "color": "#322",
      "widgets_values": [
        "Portrait of a 24-year-old East Asian woman with long dark wavy hair, natural makeup and a small mole under her left eye, wearing a cream silk camisole, backlit by a warm practical lamp in a dark room, strong bloom and halation around highlights, soft glowing skin and gentle lens flare, warm amber and cream palette, 85mm lens at f1.2, medium close-up, dreamy glow portrait"
      ],
      "inputs": [
        {
          "widget": {
            "name": "value"
          },
          "name": "value",
          "label": "value",
          "type": "STRING",
          "localized_name": "值"
        }
      ],
      "flags": {},
      "type": "PrimitiveStringMultiline",
      "title": "Text (Prompt)",
      "mode": 0,
      "bgcolor": "#533",
      "size": [
        465.18510606553775,
        243.70374891493032
      ],
      "pos": [
        -2053.785575917909,
        255.2111180889509
      ],
      "id": 38,
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.45.0",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {
          "value": true
        },
        "Node name for S&R": "PrimitiveStringMultiline"
      },
      "order": 4,
      "widgets_values_named": {
        "value": "Portrait of a 24-year-old East Asian woman with long dark wavy hair, natural makeup and a small mole under her left eye, wearing a cream silk camisole, backlit by a warm practical lamp in a dark room, strong bloom and halation around highlights, soft glowing skin and gentle lens flare, warm amber and cream palette, 85mm lens at f1.2, medium close-up, dreamy glow portrait"
      }
    },
    {
      "mode": 0,
      "outputs": [
        {
          "name": "VAE",
          "links": [
            83,
            94
          ],
          "label": "VAE",
          "type": "VAE",
          "localized_name": "VAE"
        }
      ],
      "size": [
        420,
        60
      ],
      "pos": [
        -2008.110371775704,
        90.02384255377699
      ],
      "widgets_values": [
        "minimax_h3_image_vae_fp16.safetensors"
      ],
      "inputs": [
        {
          "widget": {
            "name": "vae_name"
          },
          "name": "vae_name",
          "label": "vae_name",
          "type": "COMBO",
          "localized_name": "vae名称"
        }
      ],
      "flags": {},
      "id": 39,
      "type": "VAELoader",
      "properties": {
        "cnr_id": "comfy-core",
        "models": [
          {
            "name": "p-h3-image_vae_int8_convrot.safetensors",
            "directory": "vae",
            "url": "https://huggingface.co/PrunaAI/p-h3-image-comfy/resolve/main/vae/p-h3-image_vae_int8_convrot.safetensors"
          }
        ],
        "ver": "0.43.0",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {
          "vae_name": true
        },
        "Node name for S&R": "VAELoader"
      },
      "order": 5,
      "widgets_values_named": {
        "vae_name": "minimax_h3_image_vae_fp16.safetensors"
      }
    },
    {
      "mode": 0,
      "outputs": [
        {
          "name": "IMAGE",
          "links": [
            160
          ],
          "label": "图像",
          "type": "IMAGE",
          "localized_name": "图像"
        }
      ],
      "size": [
        210,
        50
      ],
      "pos": [
        -186.08076198027817,
        -234.91263831212663
      ],
      "inputs": [
        {
          "name": "samples",
          "link": 111,
          "label": "Latent",
          "type": "LATENT",
          "localized_name": "Latent"
        },
        {
          "name": "vae",
          "link": 83,
          "label": "VAE",
          "type": "VAE",
          "localized_name": "vae"
        }
      ],
      "flags": {},
      "id": 50,
      "type": "VAEDecode",
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.43.0",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {},
        "Node name for S&R": "VAEDecode"
      },
      "order": 16
    },
    {
      "mode": 0,
      "outputs": [
        {
          "name": "positive",
          "links": [
            109,
            110
          ],
          "label": "positive",
          "type": "CONDITIONING",
          "localized_name": "positive"
        },
        {
          "name": "LATENT",
          "links": [
            112
          ],
          "label": "LATENT",
          "type": "LATENT",
          "localized_name": "Latent"
        }
      ],
      "size": [
        400,
        200
      ],
      "pos": [
        -1022.6661154316906,
        -68.12701659532996
      ],
      "widgets_values": [
        "",
        0,
        0
      ],
      "inputs": [
        {
          "name": "clip",
          "link": 95,
          "label": "clip",
          "type": "CLIP",
          "localized_name": "clip"
        },
        {
          "shape": 7,
          "name": "vae",
          "link": 94,
          "label": "vae",
          "type": "VAE",
          "localized_name": "vae"
        },
        {
          "shape": 7,
          "name": "images.image_0",
          "label": "参考图 1 (Image-1)",
          "type": "IMAGE",
          "localized_name": "参考图 1 (Image-1)"
        },
        {
          "widget": {
            "name": "prompt"
          },
          "name": "prompt",
          "link": 161,
          "label": "prompt",
          "type": "STRING",
          "localized_name": "prompt"
        },
        {
          "widget": {
            "name": "width"
          },
          "name": "width",
          "link": 91,
          "label": "width",
          "type": "INT",
          "localized_name": "width"
        },
        {
          "widget": {
            "name": "height"
          },
          "name": "height",
          "link": 92,
          "label": "height",
          "type": "INT",
          "localized_name": "height"
        }
      ],
      "flags": {},
      "id": 54,
      "type": "MiniMaxH3ImageConditioning",
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.45.1",
        "ue_properties": {
          "send_to_any": 0,
          "string_to_combo": 0,
          "color_restricted": 0,
          "title_regex_invert": false,
          "apply_to_unrepeated": 0,
          "widget_ue_connectable": {},
          "group_regex_invert": false,
          "input_ue_unconnectable": {},
          "repeated_type_rule": 0,
          "version": "8.0.1",
          "group_restricted": 0,
          "input_regex_invert": false
        },
        "widget_ue_connectable": {
          "width": true,
          "prompt": true,
          "height": true
        },
        "Node name for S&R": "MiniMaxH3ImageConditioning"
      },
      "order": 13,
      "widgets_values_named": {
        "width": 0,
        "prompt": "",
        "height": 0
      }
    },
    {
      "mode": 0,
      "outputs": [],
      "size": [
        577.8612482956696,
        696.081950877599
      ],
      "pos": [
        118.3882967074969,
        -216.44484633451958
      ],
      "widgets_values": [
        "KOOKAIGC-MinimaxH3-"
      ],
      "inputs": [
        {
          "name": "images",
          "link": 160,
          "label": "images",
          "type": "IMAGE",
          "localized_name": "images"
        },
        {
          "widget": {
            "name": "filename_prefix"
          },
          "name": "filename_prefix",
          "label": "filename_prefix",
          "type": "STRING",
          "localized_name": "filename_prefix"
        }
      ],
      "flags": {},
      "id": 57,
      "type": "SaveImage",
      "properties": {
        "ver": "ef5f19439568218a46f477febb63f707f49eb7cf",
        "ue_properties": {
          "send_to_any": 0,
          "string_to_combo": 0,
          "color_restricted": 0,
          "title_regex_invert": false,
          "apply_to_unrepeated": 0,
          "widget_ue_connectable": {},
          "group_regex_invert": false,
          "input_ue_unconnectable": {},
          "repeated_type_rule": 0,
          "version": "8.0.1",
          "group_restricted": 0,
          "input_regex_invert": false
        },
        "widget_ue_connectable": {
          "filename_prefix": true
        },
        "Node name for S&R": "SaveImage"
      },
      "order": 17,
      "widgets_values_named": {
        "filename_prefix": "KOOKAIGC-MinimaxH3-"
      }
    },
    {
      "mode": 0,
      "outputs": [
        {
          "name": "CONDITIONING",
          "links": [
            104
          ],
          "label": "条件",
          "type": "CONDITIONING",
          "localized_name": "条件"
        }
      ],
      "size": [
        300,
        50
      ],
      "pos": [
        -1021.0309043336108,
        219.4329892597365
      ],
      "inputs": [
        {
          "name": "conditioning",
          "link": 109,
          "label": "条件",
          "type": "CONDITIONING",
          "localized_name": "条件"
        }
      ],
      "flags": {},
      "id": 62,
      "type": "ConditioningZeroOut",
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.45.2",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {},
        "Node name for S&R": "ConditioningZeroOut"
      },
      "order": 14
    },
    {
      "mode": 0,
      "outputs": [
        {
          "name": "LATENT",
          "links": [
            111
          ],
          "label": "Latent",
          "type": "LATENT",
          "localized_name": "Latent"
        }
      ],
      "size": [
        320,
        510
      ],
      "pos": [
        -555.4851218795702,
        -237.73496908693022
      ],
      "widgets_values": [
        1091555360525110,
        "randomize",
        6,
        1,
        "lcm",
        "sgm_uniform",
        1
      ],
      "inputs": [
        {
          "name": "model",
          "link": 134,
          "label": "模型",
          "type": "MODEL",
          "localized_name": "模型"
        },
        {
          "name": "positive",
          "link": 110,
          "label": "正面条件",
          "type": "CONDITIONING",
          "localized_name": "正面条件"
        },
        {
          "name": "negative",
          "link": 104,
          "label": "负面条件",
          "type": "CONDITIONING",
          "localized_name": "负面条件"
        },
        {
          "name": "latent_image",
          "link": 112,
          "label": "Latent",
          "type": "LATENT",
          "localized_name": "Latent图像"
        },
        {
          "widget": {
            "name": "seed"
          },
          "name": "seed",
          "label": "seed",
          "type": "INT",
          "localized_name": "随机种"
        },
        {
          "widget": {
            "name": "steps"
          },
          "name": "steps",
          "label": "steps",
          "type": "INT",
          "localized_name": "步数"
        },
        {
          "widget": {
            "name": "cfg"
          },
          "name": "cfg",
          "label": "cfg",
          "type": "FLOAT",
          "localized_name": "CFG"
        },
        {
          "widget": {
            "name": "sampler_name"
          },
          "name": "sampler_name",
          "label": "sampler_name",
          "type": "COMBO",
          "localized_name": "采样器"
        },
        {
          "widget": {
            "name": "scheduler"
          },
          "name": "scheduler",
          "label": "scheduler",
          "type": "COMBO",
          "localized_name": "调度器"
        },
        {
          "widget": {
            "name": "denoise"
          },
          "name": "denoise",
          "label": "denoise",
          "type": "FLOAT",
          "localized_name": "降噪"
        }
      ],
      "flags": {},
      "id": 63,
      "type": "KSampler",
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.45.2",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "8.0.1"
        },
        "widget_ue_connectable": {},
        "Node name for S&R": "KSampler"
      },
      "order": 15,
      "widgets_values_named": {
        "scheduler": "sgm_uniform",
        "denoise": 1,
        "seed": 1091555360525110,
        "cfg": 1,
        "sampler_name": "lcm",
        "steps": 6,
        "control_after_generate": "randomize"
      }
    },
    {
      "mode": 0,
      "outputs": [
        {
          "name": "MODEL",
          "links": [
            134
          ],
          "label": "模型",
          "type": "MODEL",
          "localized_name": "模型"
        }
      ],
      "size": [
        442.0612895741413,
        92.22891484881016
      ],
      "pos": [
        -1533.3799635396379,
        -234.7011650213057
      ],
      "widgets_values": [
        "KOOK-Minimax-H3-image-尘星.safetensors",
        1
      ],
      "inputs": [
        {
          "name": "model",
          "link": 130,
          "label": "模型",
          "type": "MODEL",
          "localized_name": "模型"
        },
        {
          "widget": {
            "name": "lora_name"
          },
          "name": "lora_name",
          "label": "lora_name",
          "type": "COMBO",
          "localized_name": "LoRA名称"
        },
        {
          "widget": {
            "name": "strength_model"
          },
          "name": "strength_model",
          "label": "strength_model",
          "type": "FLOAT",
          "localized_name": "模型强度"
        }
      ],
      "flags": {},
      "id": 77,
      "type": "LoraLoaderModelOnly",
      "properties": {
        "cnr_id": "comfy-core",
        "ver": "0.45.2",
        "ue_properties": {
          "send_to_any": 0,
          "string_to_combo": 0,
          "color_restricted": 0,
          "title_regex_invert": false,
          "apply_to_unrepeated": 0,
          "widget_ue_connectable": {},
          "group_regex_invert": false,
          "input_ue_unconnectable": {},
          "repeated_type_rule": 0,
          "version": "8.0.1",
          "group_restricted": 0,
          "input_regex_invert": false
        },
        "widget_ue_connectable": {},
        "Node name for S&R": "LoraLoaderModelOnly"
      },
      "order": 10,
      "widgets_values_named": {
        "lora_name": "KOOK-Minimax-H3-image-尘星.safetensors",
        "strength_model": 1
      }
    },
  ],
  "extra": {
    "links_added_by_ue": [],
    "KKvideo_latentpreview": false,
    "0246.VERSION": [
      0,
      0,
      4
    ],
    "VHS_latentpreview": false,
    "ds": {
      "offset": [
        2307.6864762769546,
        -138.3378816856657
      ],
      "scale": 0.8769226950000015
    },
    "VHS_KeepIntermediate": true,
    "VHS_MetadataImage": true,
    "ue_links": [],
    "KKvideo_latentpreviewrate": 0,
    "pixaromaGroups": [],
    "VHS_latentpreviewrate": 0,
    "frontendVersion": "1.58.5",
    "linearData": {
      "outputs": [],
      "inputs": []
    }
  },
  "groups": [
    {
      "color": "#3f789e",
      "flags": {},
      "id": 1,
      "title": "Models",
      "bounding": [
        -2029.1296555222593,
        -314.27666429023157,
        451.0192837465554,
        474.3005068440084
      ]
    },
    {
      "color": "#3f789e",
      "flags": {},
      "id": 2,
      "title": "Loras",
      "bounding": [
        -1561.5113480934785,
        -311.8355445745996,
        500.0089287231867,
        199.1667185669085
      ]
    },
    {
      "color": "#3f789e",
      "flags": {},
      "id": 3,
      "title": "提示词优化",
      "bounding": [
        -1550.8134505474088,
        -89.31691547396176,
        464.3977898125604,
        575.030748409153
      ]
    },
    {
      "color": "#3f789e",
      "flags": {},
      "id": 4,
      "title": "Sampling",
      "bounding": [
        -1032.666115431691,
        -307.7349690869303,
        1066.585353451413,
        590
      ]
    },
    {
      "color": "#3f789e",
      "flags": {},
      "id": 5,
      "title": "Input",
      "bounding": [
        -2067.1653872833035,
        185.21111808895125,
        488.5649174309324,
        601.4702195127722
      ]
    },
    {
      "color": "#3f789e",
      "flags": {},
      "id": 6,
      "title": "Output",
      "bounding": [
        64.00879424928651,
        -304.61167063893834,
        715.7575757575755,
        823.4343434343431
      ]
    }
  ],
  "links": [
    [
      83,
      39,
      0,
      50,
      1,
      "VAE"
    ],
    [
      91,
      32,
      0,
      54,
      4,
      "INT"
    ],
    [
      92,
      32,
      1,
      54,
      5,
      "INT"
    ],
    [
      94,
      39,
      0,
      54,
      1,
      "VAE"
    ],
    [
      95,
      36,
      0,
      54,
      0,
      "CLIP"
    ],
    [
      104,
      62,
      0,
      63,
      2,
      "CONDITIONING"
    ],
    [
      109,
      54,
      0,
      62,
      0,
      "CONDITIONING"
    ],
    [
      110,
      54,
      0,
      63,
      1,
      "CONDITIONING"
    ],
    [
      111,
      63,
      0,
      50,
      0,
      "LATENT"
    ],
    [
      112,
      54,
      1,
      63,
      3,
      "LATENT"
    ],
    [
      130,
      35,
      0,
      77,
      0,
      "MODEL"
    ],
    [
      134,
      77,
      0,
      63,
      0,
      "MODEL"
    ],
    [
      160,
      50,
      0,
      57,
      0,
      "IMAGE"
    ],
    [
      161,
      38,
      0,
      54,
      4,
      "STRING"
    ]
  ],
  "id": "5c0f3a52-7d8e-4b61-9a44-2e1f6b7c8d90",
  "config": {},
  "version": 0.4,
  "last_node_id": 91,
  "revision": 0
};

export default sourceWorkflow;
