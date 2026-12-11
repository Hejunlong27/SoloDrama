const minimaxBalancedSourceWorkflow = {
  "id": "452afd62-5475-437a-bcca-7168b42282ea",
  "revision": 0,
  "last_node_id": 79,
  "last_link_id": 147,
  "nodes": [
    {
      "id": 30,
      "type": "ComfyMathExpression",
      "pos": [
        -3150,
        -1110
      ],
      "size": [
        360,
        160
      ],
      "flags": {
        "collapsed": false
      },
      "order": 28,
      "mode": 0,
      "inputs": [
        {
          "label": "values.a",
          "name": "values.a",
          "type": "FLOAT,INT,BOOLEAN",
          "link": 43
        },
        {
          "label": "values.b",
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
          "links": null
        },
        {
          "label": "INT",
          "name": "INT",
          "type": "INT",
          "links": [
            46,
            49
          ]
        },
        {
          "label": "BOOL",
          "name": "BOOL",
          "type": "BOOLEAN",
          "links": null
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
      }
    },
    {
      "id": 3,
      "type": "CLIPLoader",
      "pos": [
        -2650,
        -909.7386703491211
      ],
      "size": [
        390,
        212
      ],
      "flags": {},
      "order": 0,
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
            2,
            19
          ]
        }
      ],
      "title": "H3 CLIP",
      "properties": {
        "Node name for S&R": "CLIPLoader",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "clip_name": true,
          "type": true,
          "device": true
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
      }
    },
    {
      "id": 40,
      "type": "LoadImage",
      "pos": [
        -4600,
        -752
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 1,
      "mode": 4,
      "inputs": [
        {
          "label": "image",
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
            66,
            67
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "None"
      },
      "widgets_values": [
        "None",
        "image"
      ],
      "widgets_values_named": {
        "image": "None",
        "upload": "image"
      }
    },
    {
      "id": 41,
      "type": "LoadImage",
      "pos": [
        -4150,
        -752
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 2,
      "mode": 4,
      "inputs": [
        {
          "label": "image",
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
            68,
            69
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "None"
      },
      "widgets_values": [
        "None",
        "image"
      ],
      "widgets_values_named": {
        "image": "None",
        "upload": "image"
      }
    },
    {
      "id": 38,
      "type": "LoadImage",
      "pos": [
        -4150,
        -1126
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 3,
      "mode": 4,
      "inputs": [
        {
          "label": "image",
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
            62,
            63
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "None"
      },
      "widgets_values": [
        "None",
        "image"
      ],
      "widgets_values_named": {
        "image": "None",
        "upload": "image"
      }
    },
    {
      "id": 42,
      "type": "LoadImage",
      "pos": [
        -3700,
        -752
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 4,
      "mode": 4,
      "inputs": [
        {
          "label": "image",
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
            70,
            71
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "None"
      },
      "widgets_values": [
        "None",
        "image"
      ],
      "widgets_values_named": {
        "image": "None",
        "upload": "image"
      }
    },
    {
      "id": 39,
      "type": "LoadImage",
      "pos": [
        -3700,
        -1126
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 5,
      "mode": 4,
      "inputs": [
        {
          "label": "image",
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
            64,
            65
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "None"
      },
      "widgets_values": [
        "None",
        "image"
      ],
      "widgets_values_named": {
        "image": "None",
        "upload": "image"
      }
    },
    {
      "id": 1,
      "type": "VAELoader",
      "pos": [
        -2650,
        -1276.7962341308594
      ],
      "size": [
        440.47122526906605,
        106.70676469908244
      ],
      "flags": {},
      "order": 6,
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
            3,
            20,
            37
          ]
        }
      ],
      "title": "H3 video VAE",
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "vae_name": true
        }
      },
      "widgets_values": [
        "minimax_h3_video_vae_fp16.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "minimax_h3_video_vae_fp16.safetensors"
      }
    },
    {
      "id": 51,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -1350,
        -1358
      ],
      "size": [
        481.9185546875,
        98.0570068359375
      ],
      "flags": {},
      "order": 38,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 97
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
            90
          ]
        }
      ],
      "title": "LightX2V FL2V Turbo · corrected alpha8 · quantized-model bypass",
      "properties": {
        "Node name for S&R": "LoraLoaderBypassModelOnly",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "lora_name": true,
          "strength_model": true
        }
      },
      "widgets_values": [
        "minimax_h3_turbo_v4_step600_ema_DasiwaREF2VAHybridV1_0_curveproj1025_compat_v001.safetensors",
        0.9000000000000001
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_turbo_v4_step600_ema_DasiwaREF2VAHybridV1_0_curveproj1025_compat_v001.safetensors",
        "strength_model": 0.9000000000000001
      }
    },
    {
      "id": 5,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -2000,
        -1500
      ],
      "size": [
        540.167724609375,
        202.10231018066406
      ],
      "flags": {},
      "order": 29,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 88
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
            55
          ]
        }
      ],
      "title": "LightX2V FL2V Turbo · corrected alpha8 · quantized-model bypass",
      "properties": {
        "Node name for S&R": "LoraLoaderBypassModelOnly",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "lora_name": true,
          "strength_model": true
        }
      },
      "widgets_values": [
        "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors",
        1
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors",
        "strength_model": 1
      }
    },
    {
      "id": 33,
      "type": "ModelAttentionBackend",
      "pos": [
        -2000,
        -1151.897689819336
      ],
      "size": [
        270,
        58
      ],
      "flags": {},
      "order": 33,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 51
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
            93
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ModelAttentionBackend",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "comfy kitchen attention"
      ],
      "widgets_values_named": {
        "attention": "comfy kitchen attention"
      }
    },
    {
      "id": 52,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -1350,
        -1500
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 36,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 100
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
            97
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "H3_Combat_V2.safetensors",
        0.7000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "H3_Combat_V2.safetensors",
        "strength_model": 0.7000000000000002
      }
    },
    {
      "id": 53,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -700,
        -1500
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 37,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 101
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
            99
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "H3_Combat_V2.safetensors",
        0.4900000000000001
      ],
      "widgets_values_named": {
        "lora_name": "H3_Combat_V2.safetensors",
        "strength_model": 0.4900000000000001
      }
    },
    {
      "id": 50,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -1350,
        -1199.9429931640625
      ],
      "size": [
        268.58386303239854,
        82
      ],
      "flags": {},
      "order": 40,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 90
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
            86
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "minimax_h3_turbo_4step_10ErosMax_test4_pruned_curveproj1025_exp_v001-T8.safetensors",
        0.5000000000000001
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_turbo_4step_10ErosMax_test4_pruned_curveproj1025_exp_v001-T8.safetensors",
        "strength_model": 0.5000000000000001
      }
    },
    {
      "id": 44,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -700,
        -1095.897689819336
      ],
      "size": [
        308.4515075683594,
        97.07902526855469
      ],
      "flags": {},
      "order": 41,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 92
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
            87
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "minimax_h3_turbo_4step_10ErosMax_test4_pruned_curveproj1025_exp_v001-T8.safetensors",
        0.7000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_turbo_4step_10ErosMax_test4_pruned_curveproj1025_exp_v001-T8.safetensors",
        "strength_model": 0.7000000000000002
      }
    },
    {
      "id": 54,
      "type": "MiniMaxH3ChunkFeedForwardT8Advanced",
      "pos": [
        -2000,
        -631.8976898193359
      ],
      "size": [
        500.5884704589844,
        102
      ],
      "flags": {},
      "order": 35,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 102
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
            100,
            101
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3ChunkFeedForwardT8Advanced",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        2,
        4096
      ],
      "widgets_values_named": {
        "chunks": 2,
        "seq_threshold": 4096
      }
    },
    {
      "id": 34,
      "type": "SolAttnMiniMax",
      "pos": [
        -2000,
        -1033.897689819336
      ],
      "size": [
        270.74609375,
        342
      ],
      "flags": {},
      "order": 34,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 93
        },
        {
          "label": "tau_profile",
          "name": "tau_profile",
          "shape": 7,
          "type": "STRING",
          "link": null
        },
        {
          "label": "tau",
          "name": "tau",
          "type": "FLOAT",
          "widget": {
            "name": "tau"
          },
          "link": null
        },
        {
          "label": "start_percent",
          "name": "start_percent",
          "type": "FLOAT",
          "widget": {
            "name": "start_percent"
          },
          "link": null
        },
        {
          "label": "end_percent",
          "name": "end_percent",
          "type": "FLOAT",
          "widget": {
            "name": "end_percent"
          },
          "link": null
        },
        {
          "label": "min_tokens",
          "name": "min_tokens",
          "type": "INT",
          "widget": {
            "name": "min_tokens"
          },
          "link": null
        },
        {
          "label": "sink_conditioning",
          "name": "sink_conditioning",
          "type": "COMBO",
          "widget": {
            "name": "sink_conditioning"
          },
          "link": null
        },
        {
          "label": "morton",
          "name": "morton",
          "type": "BOOLEAN",
          "widget": {
            "name": "morton"
          },
          "link": null
        },
        {
          "label": "morton_curve",
          "name": "morton_curve",
          "type": "COMBO",
          "widget": {
            "name": "morton_curve"
          },
          "link": null
        },
        {
          "label": "centroid_tail",
          "name": "centroid_tail",
          "type": "BOOLEAN",
          "widget": {
            "name": "centroid_tail"
          },
          "link": null
        },
        {
          "label": "routed_cap_percent",
          "name": "routed_cap_percent",
          "type": "INT",
          "widget": {
            "name": "routed_cap_percent"
          },
          "link": null
        },
        {
          "label": "reuse_qkv_memory",
          "name": "reuse_qkv_memory",
          "type": "BOOLEAN",
          "widget": {
            "name": "reuse_qkv_memory"
          },
          "link": null
        },
        {
          "label": "verbose",
          "name": "verbose",
          "type": "BOOLEAN",
          "widget": {
            "name": "verbose"
          },
          "link": null
        },
        {
          "label": "dense_blocks",
          "name": "dense_blocks",
          "type": "STRING",
          "widget": {
            "name": "dense_blocks"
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
            102
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "SolAttnMiniMax",
        "widget_ue_connectable": {}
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
      }
    },
    {
      "id": 7,
      "type": "MiniMaxH3AudioConditioningT8",
      "pos": [
        -47.67744293550163,
        -1498.3649200917343
      ],
      "size": [
        390,
        856
      ],
      "flags": {},
      "order": 30,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 2
        },
        {
          "label": "video_vae",
          "name": "video_vae",
          "type": "VAE",
          "link": 3
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "type": "VAE",
          "link": 4
        },
        {
          "label": "drive_audio",
          "name": "drive_audio",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "final_audio",
          "name": "final_audio",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "first_frame",
          "name": "first_frame",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        },
        {
          "label": "last_frame",
          "name": "last_frame",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        },
        {
          "label": "ref_images.ref_image_0",
          "name": "ref_images.ref_image_0",
          "shape": 7,
          "type": "IMAGE",
          "link": 41
        },
        {
          "label": "ref_images.ref_image_1",
          "name": "ref_images.ref_image_1",
          "shape": 7,
          "type": "IMAGE",
          "link": 56
        },
        {
          "label": "ref_images.ref_image_2",
          "name": "ref_images.ref_image_2",
          "shape": 7,
          "type": "IMAGE",
          "link": 58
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
          "label": "ref_audios.ref_audio_0",
          "name": "ref_audios.ref_audio_0",
          "shape": 7,
          "type": "AUDIO",
          "link": 142
        },
        {
          "name": "ref_audios.ref_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": 143
        },
        {
          "name": "ref_audios.ref_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": 144
        },
        {
          "label": "semantic_bridge",
          "name": "semantic_bridge",
          "shape": 7,
          "type": "T8_SEMANTIC_BRIDGE",
          "link": null
        },
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "widget": {
            "name": "prompt"
          },
          "link": 47
        },
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 44
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 45
        },
        {
          "label": "length",
          "name": "length",
          "type": "INT",
          "widget": {
            "name": "length"
          },
          "link": 46
        },
        {
          "label": "task_type",
          "name": "task_type",
          "type": "COMBO",
          "widget": {
            "name": "task_type"
          },
          "link": null
        },
        {
          "label": "audio_mode",
          "name": "audio_mode",
          "type": "COMBO",
          "widget": {
            "name": "audio_mode"
          },
          "link": null
        },
        {
          "label": "audio_denoise_strength",
          "name": "audio_denoise_strength",
          "type": "FLOAT",
          "widget": {
            "name": "audio_denoise_strength"
          },
          "link": null
        },
        {
          "label": "add_source_as_reference",
          "name": "add_source_as_reference",
          "type": "BOOLEAN",
          "widget": {
            "name": "add_source_as_reference"
          },
          "link": null
        },
        {
          "label": "prompt_primary_audio_ordinal",
          "name": "prompt_primary_audio_ordinal",
          "type": "INT",
          "widget": {
            "name": "prompt_primary_audio_ordinal"
          },
          "link": null
        },
        {
          "label": "strict_prompt_tags",
          "name": "strict_prompt_tags",
          "type": "BOOLEAN",
          "widget": {
            "name": "strict_prompt_tags"
          },
          "link": null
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
          "label": "reference_video_policy",
          "name": "reference_video_policy",
          "type": "COMBO",
          "widget": {
            "name": "reference_video_policy"
          },
          "link": null
        },
        {
          "label": "allow_above_reference_area",
          "name": "allow_above_reference_area",
          "shape": 7,
          "type": "BOOLEAN",
          "widget": {
            "name": "allow_above_reference_area"
          },
          "link": null
        },
        {
          "label": "ref_images.ref_image_3",
          "name": "ref_images.ref_image_3",
          "shape": 7,
          "type": "IMAGE",
          "link": 60
        },
        {
          "label": "ref_images.ref_image_4",
          "name": "ref_images.ref_image_4",
          "shape": 7,
          "type": "IMAGE",
          "link": 62
        },
        {
          "label": "ref_images.ref_image_5",
          "name": "ref_images.ref_image_5",
          "shape": 7,
          "type": "IMAGE",
          "link": 64
        },
        {
          "label": "ref_images.ref_image_6",
          "name": "ref_images.ref_image_6",
          "shape": 7,
          "type": "IMAGE",
          "link": 66
        },
        {
          "label": "ref_images.ref_image_7",
          "name": "ref_images.ref_image_7",
          "shape": 7,
          "type": "IMAGE",
          "link": 68
        },
        {
          "label": "ref_images.ref_image_8",
          "name": "ref_images.ref_image_8",
          "shape": 7,
          "type": "IMAGE",
          "link": 70
        }
      ],
      "outputs": [
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "links": [
            104
          ]
        },
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "links": [
            7,
            15
          ]
        },
        {
          "label": "mux_audio",
          "name": "mux_audio",
          "type": "AUDIO",
          "links": null
        },
        {
          "label": "conditioned_prompt",
          "name": "conditioned_prompt",
          "type": "STRING",
          "links": null
        },
        {
          "label": "media_map_json",
          "name": "media_map_json",
          "type": "STRING",
          "links": null
        },
        {
          "label": "report",
          "name": "report",
          "type": "STRING",
          "links": null
        }
      ],
      "title": "LOW Conditioning 736x416",
      "properties": {
        "Node name for S&R": "MiniMaxH3AudioConditioningT8",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "reference_video_policy": true,
          "prompt_primary_audio_ordinal": true,
          "width": true,
          "length": true,
          "audio_mode": true,
          "task_type": true,
          "prompt": true,
          "audio_denoise_strength": true,
          "ref_image_size": true,
          "add_source_as_reference": true,
          "strict_prompt_tags": true,
          "height": true
        }
      },
      "widgets_values": [
        "A woman in red Hanfu spins rapidly through the night sky, flowing silk and synchronized wind ambience, cinematic lighting.",
        736,
        416,
        124,
        "Ref2VA — 参考生音视频",
        "native",
        1,
        false,
        0,
        true,
        "match",
        "official_2_to_15s",
        false
      ],
      "widgets_values_named": {
        "prompt": "A woman in red Hanfu spins rapidly through the night sky, flowing silk and synchronized wind ambience, cinematic lighting.",
        "width": 736,
        "height": 416,
        "length": 124,
        "task_type": "Ref2VA — 参考生音视频",
        "audio_mode": "native",
        "audio_denoise_strength": 1,
        "add_source_as_reference": false,
        "prompt_primary_audio_ordinal": 0,
        "strict_prompt_tags": true,
        "ref_image_size": "match",
        "reference_video_policy": "official_2_to_15s",
        "allow_above_reference_area": false
      }
    },
    {
      "id": 16,
      "type": "MiniMaxH3TwoPassDetailMixerT8Advanced",
      "pos": [
        1551.1966666666676,
        -1487.922444444434
      ],
      "size": [
        484.687109375,
        994
      ],
      "flags": {},
      "order": 57,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 139
        },
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "link": 27
        },
        {
          "label": "refine_sigmas",
          "name": "refine_sigmas",
          "type": "SIGMAS",
          "link": 28
        },
        {
          "label": "shift_video",
          "name": "shift_video",
          "type": "FLOAT",
          "widget": {
            "name": "shift_video"
          },
          "link": null
        },
        {
          "label": "shift_audio",
          "name": "shift_audio",
          "type": "FLOAT",
          "widget": {
            "name": "shift_audio"
          },
          "link": null
        },
        {
          "label": "enable_tail",
          "name": "enable_tail",
          "type": "BOOLEAN",
          "widget": {
            "name": "enable_tail"
          },
          "link": null
        },
        {
          "label": "extra_tail_steps",
          "name": "extra_tail_steps",
          "type": "INT",
          "widget": {
            "name": "extra_tail_steps"
          },
          "link": null
        },
        {
          "label": "tail_spacing",
          "name": "tail_spacing",
          "type": "COMBO",
          "widget": {
            "name": "tail_spacing"
          },
          "link": null
        },
        {
          "label": "enable_model_time_bias",
          "name": "enable_model_time_bias",
          "type": "BOOLEAN",
          "widget": {
            "name": "enable_model_time_bias"
          },
          "link": null
        },
        {
          "label": "bias",
          "name": "bias",
          "type": "FLOAT",
          "widget": {
            "name": "bias"
          },
          "link": null
        },
        {
          "label": "bias_start_progress",
          "name": "bias_start_progress",
          "type": "FLOAT",
          "widget": {
            "name": "bias_start_progress"
          },
          "link": null
        },
        {
          "label": "bias_end_progress",
          "name": "bias_end_progress",
          "type": "FLOAT",
          "widget": {
            "name": "bias_end_progress"
          },
          "link": null
        },
        {
          "label": "bias_domain",
          "name": "bias_domain",
          "type": "COMBO",
          "widget": {
            "name": "bias_domain"
          },
          "link": null
        },
        {
          "label": "enable_stg",
          "name": "enable_stg",
          "type": "BOOLEAN",
          "widget": {
            "name": "enable_stg"
          },
          "link": null
        },
        {
          "label": "stg_scale",
          "name": "stg_scale",
          "type": "FLOAT",
          "widget": {
            "name": "stg_scale"
          },
          "link": null
        },
        {
          "label": "stg_double_blocks",
          "name": "stg_double_blocks",
          "type": "STRING",
          "widget": {
            "name": "stg_double_blocks"
          },
          "link": null
        },
        {
          "label": "stg_start_progress",
          "name": "stg_start_progress",
          "type": "FLOAT",
          "widget": {
            "name": "stg_start_progress"
          },
          "link": null
        },
        {
          "label": "stg_end_progress",
          "name": "stg_end_progress",
          "type": "FLOAT",
          "widget": {
            "name": "stg_end_progress"
          },
          "link": null
        },
        {
          "label": "enable_restart",
          "name": "enable_restart",
          "type": "BOOLEAN",
          "widget": {
            "name": "enable_restart"
          },
          "link": null
        },
        {
          "label": "restart_video_sigma",
          "name": "restart_video_sigma",
          "type": "FLOAT",
          "widget": {
            "name": "restart_video_sigma"
          },
          "link": null
        },
        {
          "label": "restart_steps",
          "name": "restart_steps",
          "type": "INT",
          "widget": {
            "name": "restart_steps"
          },
          "link": null
        },
        {
          "label": "restart_seed",
          "name": "restart_seed",
          "type": "INT",
          "widget": {
            "name": "restart_seed"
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
            29
          ]
        },
        {
          "label": "sampler",
          "name": "sampler",
          "type": "SAMPLER",
          "links": [
            33
          ]
        },
        {
          "label": "sigmas",
          "name": "sigmas",
          "type": "SIGMAS",
          "links": [
            34
          ]
        },
        {
          "label": "actual_nfe",
          "name": "actual_nfe",
          "type": "INT",
          "links": null
        },
        {
          "label": "planned_joint_av_forwards",
          "name": "planned_joint_av_forwards",
          "type": "INT",
          "links": null
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "title": "HIGH upstream refine · optional Tail/Bias/STG/Restart off by default",
      "properties": {
        "Node name for S&R": "MiniMaxH3TwoPassDetailMixerT8Advanced",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "stg_double_blocks": true,
          "shift_audio": true,
          "enable_model_time_bias": true,
          "extra_tail_steps": true,
          "shift_video": true,
          "stg_start_progress": true,
          "restart_video_sigma": true,
          "enable_restart": true,
          "bias_domain": true,
          "restart_seed": true,
          "tail_spacing": true,
          "bias_end_progress": true,
          "stg_scale": true,
          "bias": true,
          "enable_stg": true,
          "restart_steps": true,
          "bias_start_progress": true,
          "enable_tail": true,
          "stg_end_progress": true
        }
      },
      "widgets_values": [
        12,
        3,
        false,
        1,
        "video_sigma_linear",
        false,
        -0.025,
        0.7,
        0.95,
        "video_sigma",
        false,
        0.35,
        "25",
        0.25,
        0.85,
        false,
        0.15,
        3,
        348613437004795,
        "randomize"
      ],
      "widgets_values_named": {
        "shift_video": 12,
        "shift_audio": 3,
        "enable_tail": false,
        "extra_tail_steps": 1,
        "tail_spacing": "video_sigma_linear",
        "enable_model_time_bias": false,
        "bias": -0.025,
        "bias_start_progress": 0.7,
        "bias_end_progress": 0.95,
        "bias_domain": "video_sigma",
        "enable_stg": false,
        "stg_scale": 0.35,
        "stg_double_blocks": "25",
        "stg_start_progress": 0.25,
        "stg_end_progress": 0.85,
        "enable_restart": false,
        "restart_video_sigma": 0.15,
        "restart_steps": 3,
        "restart_seed": 348613437004795,
        "control_after_generate": "randomize"
      }
    },
    {
      "id": 17,
      "type": "BasicGuider",
      "pos": [
        1551.1966666666676,
        -423.9224444444341
      ],
      "size": [
        390,
        132
      ],
      "flags": {},
      "order": 58,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 29
        },
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 30
        }
      ],
      "outputs": [
        {
          "label": "GUIDER",
          "name": "GUIDER",
          "type": "GUIDER",
          "links": [
            32
          ]
        }
      ],
      "title": "HIGH guider",
      "properties": {
        "Node name for S&R": "BasicGuider",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 59,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -700,
        -796.8186645507812
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 45,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 110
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
            139
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "minimax_h3_lms_v1.0_r64_r.safetensors",
        0.20000000000000004
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_lms_v1.0_r64_r.safetensors",
        "strength_model": 0.20000000000000004
      }
    },
    {
      "id": 60,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -1350,
        -915.9429931640625
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 44,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 113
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
          "link": 114
        }
      ],
      "outputs": [
        {
          "label": "MODEL",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            138
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "motion_speed_slider_mmh3_v1.1.safetensors",
        0.7000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "motion_speed_slider_mmh3_v1.1.safetensors",
        "strength_model": 0.7000000000000002
      }
    },
    {
      "id": 11,
      "type": "RandomNoise",
      "pos": [
        500,
        -1088
      ],
      "size": [
        390,
        142
      ],
      "flags": {},
      "order": 7,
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
            11,
            50
          ]
        }
      ],
      "title": "LOW noise",
      "properties": {
        "Node name for S&R": "RandomNoise",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "noise_seed": true
        }
      },
      "widgets_values": [
        19960422,
        "fixed"
      ],
      "widgets_values_named": {
        "noise_seed": 19960422,
        "control_after_generate": "fixed"
      }
    },
    {
      "id": 10,
      "type": "BasicGuider",
      "pos": [
        500,
        -780
      ],
      "size": [
        390,
        132
      ],
      "flags": {},
      "order": 49,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 9
        },
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 105
        }
      ],
      "outputs": [
        {
          "label": "GUIDER",
          "name": "GUIDER",
          "type": "GUIDER",
          "links": [
            12
          ]
        }
      ],
      "title": "LOW guider",
      "properties": {
        "Node name for S&R": "BasicGuider",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 64,
      "type": "Float",
      "pos": [
        -3150,
        -542
      ],
      "size": [
        270,
        58
      ],
      "flags": {},
      "order": 8,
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
            115
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "Float",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        0.5000000000000001
      ],
      "widgets_values_named": {
        "value": 0.5000000000000001
      }
    },
    {
      "id": 62,
      "type": "Note",
      "pos": [
        -3150,
        -108
      ],
      "size": [
        210,
        88
      ],
      "flags": {},
      "order": 9,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "动态权重"
      ],
      "widgets_values_named": {
        "text": "动态权重"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 31,
      "type": "MarkdownNote",
      "pos": [
        -3150,
        188
      ],
      "size": [
        300,
        512
      ],
      "flags": {},
      "order": 10,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "title": "Note: Size Settings Reference",
      "properties": {
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "| megapixels | Aspect | Output (multiple=32) |\n|---|---|---|\n| 0.2 | 16:9 | 608 x 352 |\n| 0.3 | 16:9 | 736 x 416 |\n| 0.4 | 16:9 | 864 x 480 |\n| 0.5 | 16:9 | 960 x 544 |\n| 0.6 | 16:9 | 1056 x 608 |\n| 0.7 | 16:9 | 1152 x 640 |\n| 0.8 | 16:9 | 1216 x 672 |\n| 0.9 | 16:9 | 1280 x 736 |\n| 0.98 | 16:9 | 1344 x 768 |\n| 1.0 | 16:9 | 1376 x 768 |\n| 1.2 | 16:9 | 1504 x 832 |\n| 1.5 | 16:9 | 1664 x 928 |\n| 1.8 | 16:9 | 1824 x 1024 |\n| 2.0 | 16:9 | 1920 x 1088 |\n"
      ],
      "widgets_values_named": {
        "text": "| megapixels | Aspect | Output (multiple=32) |\n|---|---|---|\n| 0.2 | 16:9 | 608 x 352 |\n| 0.3 | 16:9 | 736 x 416 |\n| 0.4 | 16:9 | 864 x 480 |\n| 0.5 | 16:9 | 960 x 544 |\n| 0.6 | 16:9 | 1056 x 608 |\n| 0.7 | 16:9 | 1152 x 640 |\n| 0.8 | 16:9 | 1216 x 672 |\n| 0.9 | 16:9 | 1280 x 736 |\n| 0.98 | 16:9 | 1344 x 768 |\n| 1.0 | 16:9 | 1376 x 768 |\n| 1.2 | 16:9 | 1504 x 832 |\n| 1.5 | 16:9 | 1664 x 928 |\n| 1.8 | 16:9 | 1824 x 1024 |\n| 2.0 | 16:9 | 1920 x 1088 |\n"
      },
      "color": "#222",
      "bgcolor": "#000"
    },
    {
      "id": 67,
      "type": "Note",
      "pos": [
        -3150,
        40
      ],
      "size": [
        210,
        88
      ],
      "flags": {},
      "order": 11,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "index 0是文戏，index 1是武戏"
      ],
      "widgets_values_named": {
        "text": "index 0是文戏，index 1是武戏"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 66,
      "type": "Float",
      "pos": [
        -3150,
        -424
      ],
      "size": [
        270,
        58
      ],
      "flags": {},
      "order": 12,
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
            116
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "Float",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        1.0000000000000002
      ],
      "widgets_values_named": {
        "value": 1.0000000000000002
      }
    },
    {
      "id": 2,
      "type": "VAELoader",
      "pos": [
        -2650,
        -1093.738670349121
      ],
      "size": [
        390,
        124
      ],
      "flags": {},
      "order": 13,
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
            4,
            21,
            38
          ]
        }
      ],
      "title": "H3 audio VAE",
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "vae_name": true
        }
      },
      "widgets_values": [
        "minimax_h3_audio_vae_fp32.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "minimax_h3_audio_vae_fp32.safetensors"
      }
    },
    {
      "id": 47,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -700,
        -1358
      ],
      "size": [
        481.9185546875,
        183.25352714188693
      ],
      "flags": {},
      "order": 39,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 99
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
          "link": 117
        }
      ],
      "outputs": [
        {
          "label": "MODEL",
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            92
          ]
        }
      ],
      "title": "LightX2V FL2V Turbo · corrected alpha8 · quantized-model bypass",
      "properties": {
        "Node name for S&R": "LoraLoaderBypassModelOnly",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "lora_name": true,
          "strength_model": true
        }
      },
      "widgets_values": [
        "minimax_h3_turbo_v4_step600_ema_DasiwaREF2VAHybridV1_0_curveproj1025_compat_v001.safetensors",
        0.5000000000000001
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_turbo_v4_step600_ema_DasiwaREF2VAHybridV1_0_curveproj1025_compat_v001.safetensors",
        "strength_model": 0.5000000000000001
      }
    },
    {
      "id": 55,
      "type": "MiniMaxH3SemanticBridgeApplyT8",
      "pos": [
        500,
        -886
      ],
      "size": [
        303.2271484375,
        46
      ],
      "flags": {},
      "order": 32,
      "mode": 0,
      "inputs": [
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 104
        },
        {
          "label": "semantic_bridge",
          "name": "semantic_bridge",
          "type": "T8_SEMANTIC_BRIDGE",
          "link": 103
        }
      ],
      "outputs": [
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "links": [
            105
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3SemanticBridgeApplyT8",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 19,
      "type": "SamplerCustomAdvanced",
      "pos": [
        1551.1966666666676,
        -221.922444444434
      ],
      "size": [
        390,
        210
      ],
      "flags": {},
      "order": 59,
      "mode": 0,
      "inputs": [
        {
          "label": "noise",
          "name": "noise",
          "type": "NOISE",
          "link": 50
        },
        {
          "label": "guider",
          "name": "guider",
          "type": "GUIDER",
          "link": 32
        },
        {
          "label": "sampler",
          "name": "sampler",
          "type": "SAMPLER",
          "link": 33
        },
        {
          "label": "sigmas",
          "name": "sigmas",
          "type": "SIGMAS",
          "link": 34
        },
        {
          "label": "latent_image",
          "name": "latent_image",
          "type": "LATENT",
          "link": 35
        }
      ],
      "outputs": [
        {
          "label": "output",
          "name": "output",
          "type": "LATENT",
          "links": [
            118
          ]
        },
        {
          "label": "denoised_output",
          "name": "denoised_output",
          "type": "LATENT",
          "links": null
        }
      ],
      "title": "PASS 2 · decode output, not denoised_output",
      "properties": {
        "Node name for S&R": "SamplerCustomAdvanced",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 37,
      "type": "LoadImage",
      "pos": [
        -4600,
        -1126
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 14,
      "mode": 4,
      "inputs": [
        {
          "label": "image",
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
            60,
            61
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "None"
      },
      "widgets_values": [
        "None",
        "image"
      ],
      "widgets_values_named": {
        "image": "None",
        "upload": "image"
      }
    },
    {
      "id": 6,
      "type": "LoadImage",
      "pos": [
        -4600,
        -1500
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 15,
      "mode": 0,
      "inputs": [
        {
          "label": "image",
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
            41,
            42
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "jimeng-2026-12-09-4103-[Emotion & Scene] Shocked awe and urgenc....png"
      },
      "widgets_values": [
        "jimeng-2026-12-09-4103-[Emotion & Scene] Shocked awe and urgenc....png",
        "image"
      ],
      "widgets_values_named": {
        "image": "jimeng-2026-12-09-4103-[Emotion & Scene] Shocked awe and urgenc....png",
        "upload": "image"
      }
    },
    {
      "id": 35,
      "type": "LoadImage",
      "pos": [
        -4150,
        -1500
      ],
      "size": [
        390,
        314
      ],
      "flags": {},
      "order": 16,
      "mode": 0,
      "inputs": [
        {
          "label": "image",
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
            56,
            57
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "jimeng-2026-12-06-2850-An original high-mobility aerial assault....png"
      },
      "widgets_values": [
        "jimeng-2026-12-06-2850-An original high-mobility aerial assault....png",
        "image"
      ],
      "widgets_values_named": {
        "image": "jimeng-2026-12-06-2850-An original high-mobility aerial assault....png",
        "upload": "image"
      }
    },
    {
      "id": 29,
      "type": "ResolutionSelector",
      "pos": [
        -3150,
        -890
      ],
      "size": [
        270,
        170
      ],
      "flags": {},
      "order": 17,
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
            44
          ]
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "links": [
            45
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ResolutionSelector",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "16:9 (Widescreen)",
        0.5,
        32
      ],
      "widgets_values_named": {
        "aspect_ratio": "16:9 (Widescreen)",
        "megapixels": 0.5,
        "multiple": 32
      }
    },
    {
      "id": 14,
      "type": "MiniMaxH3AudioConditioningT8",
      "pos": [
        -47.67744293550163,
        -642.3649200917345
      ],
      "size": [
        431.6265625,
        856
      ],
      "flags": {},
      "order": 53,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 19
        },
        {
          "label": "video_vae",
          "name": "video_vae",
          "type": "VAE",
          "link": 20
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "type": "VAE",
          "link": 21
        },
        {
          "label": "drive_audio",
          "name": "drive_audio",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "final_audio",
          "name": "final_audio",
          "shape": 7,
          "type": "AUDIO",
          "link": null
        },
        {
          "label": "first_frame",
          "name": "first_frame",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        },
        {
          "label": "last_frame",
          "name": "last_frame",
          "shape": 7,
          "type": "IMAGE",
          "link": null
        },
        {
          "label": "ref_images.ref_image_0",
          "name": "ref_images.ref_image_0",
          "shape": 7,
          "type": "IMAGE",
          "link": 42
        },
        {
          "label": "ref_images.ref_image_1",
          "name": "ref_images.ref_image_1",
          "shape": 7,
          "type": "IMAGE",
          "link": 57
        },
        {
          "label": "ref_images.ref_image_2",
          "name": "ref_images.ref_image_2",
          "shape": 7,
          "type": "IMAGE",
          "link": 59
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
          "label": "ref_audios.ref_audio_0",
          "name": "ref_audios.ref_audio_0",
          "shape": 7,
          "type": "AUDIO",
          "link": 145
        },
        {
          "name": "ref_audios.ref_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": 146
        },
        {
          "name": "ref_audios.ref_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": 147
        },
        {
          "label": "semantic_bridge",
          "name": "semantic_bridge",
          "shape": 7,
          "type": "T8_SEMANTIC_BRIDGE",
          "link": null
        },
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "widget": {
            "name": "prompt"
          },
          "link": 48
        },
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 17
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 18
        },
        {
          "label": "length",
          "name": "length",
          "type": "INT",
          "widget": {
            "name": "length"
          },
          "link": 49
        },
        {
          "label": "task_type",
          "name": "task_type",
          "type": "COMBO",
          "widget": {
            "name": "task_type"
          },
          "link": null
        },
        {
          "label": "audio_mode",
          "name": "audio_mode",
          "type": "COMBO",
          "widget": {
            "name": "audio_mode"
          },
          "link": null
        },
        {
          "label": "audio_denoise_strength",
          "name": "audio_denoise_strength",
          "type": "FLOAT",
          "widget": {
            "name": "audio_denoise_strength"
          },
          "link": null
        },
        {
          "label": "add_source_as_reference",
          "name": "add_source_as_reference",
          "type": "BOOLEAN",
          "widget": {
            "name": "add_source_as_reference"
          },
          "link": null
        },
        {
          "label": "prompt_primary_audio_ordinal",
          "name": "prompt_primary_audio_ordinal",
          "type": "INT",
          "widget": {
            "name": "prompt_primary_audio_ordinal"
          },
          "link": null
        },
        {
          "label": "strict_prompt_tags",
          "name": "strict_prompt_tags",
          "type": "BOOLEAN",
          "widget": {
            "name": "strict_prompt_tags"
          },
          "link": null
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
          "label": "reference_video_policy",
          "name": "reference_video_policy",
          "type": "COMBO",
          "widget": {
            "name": "reference_video_policy"
          },
          "link": null
        },
        {
          "label": "allow_above_reference_area",
          "name": "allow_above_reference_area",
          "shape": 7,
          "type": "BOOLEAN",
          "widget": {
            "name": "allow_above_reference_area"
          },
          "link": null
        },
        {
          "label": "ref_images.ref_image_3",
          "name": "ref_images.ref_image_3",
          "shape": 7,
          "type": "IMAGE",
          "link": 61
        },
        {
          "label": "ref_images.ref_image_4",
          "name": "ref_images.ref_image_4",
          "shape": 7,
          "type": "IMAGE",
          "link": 63
        },
        {
          "label": "ref_images.ref_image_5",
          "name": "ref_images.ref_image_5",
          "shape": 7,
          "type": "IMAGE",
          "link": 65
        },
        {
          "label": "ref_images.ref_image_6",
          "name": "ref_images.ref_image_6",
          "shape": 7,
          "type": "IMAGE",
          "link": 67
        },
        {
          "label": "ref_images.ref_image_7",
          "name": "ref_images.ref_image_7",
          "shape": 7,
          "type": "IMAGE",
          "link": 69
        },
        {
          "label": "ref_images.ref_image_8",
          "name": "ref_images.ref_image_8",
          "shape": 7,
          "type": "IMAGE",
          "link": 71
        }
      ],
      "outputs": [
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "links": [
            108
          ]
        },
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "links": [
            24
          ]
        },
        {
          "label": "mux_audio",
          "name": "mux_audio",
          "type": "AUDIO",
          "links": null
        },
        {
          "label": "conditioned_prompt",
          "name": "conditioned_prompt",
          "type": "STRING",
          "links": null
        },
        {
          "label": "media_map_json",
          "name": "media_map_json",
          "type": "STRING",
          "links": null
        },
        {
          "label": "report",
          "name": "report",
          "type": "STRING",
          "links": null
        }
      ],
      "title": "HIGH Conditioning · width/height auto-linked from upscaler",
      "properties": {
        "Node name for S&R": "MiniMaxH3AudioConditioningT8",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "reference_video_policy": true,
          "prompt_primary_audio_ordinal": true,
          "width": true,
          "length": true,
          "audio_mode": true,
          "task_type": true,
          "prompt": true,
          "audio_denoise_strength": true,
          "ref_image_size": true,
          "add_source_as_reference": true,
          "strict_prompt_tags": true,
          "height": true
        }
      },
      "widgets_values": [
        "A woman in red Hanfu spins rapidly through the night sky, flowing silk and synchronized wind ambience, cinematic lighting.",
        1344,
        768,
        124,
        "Ref2VA — 参考生音视频",
        "native",
        1,
        false,
        0,
        true,
        "match",
        "official_2_to_15s",
        false
      ],
      "widgets_values_named": {
        "prompt": "A woman in red Hanfu spins rapidly through the night sky, flowing silk and synchronized wind ambience, cinematic lighting.",
        "width": 1344,
        "height": 768,
        "length": 124,
        "task_type": "Ref2VA — 参考生音视频",
        "audio_mode": "native",
        "audio_denoise_strength": 1,
        "add_source_as_reference": false,
        "prompt_primary_audio_ordinal": 0,
        "strict_prompt_tags": true,
        "ref_image_size": "match",
        "reference_video_policy": "official_2_to_15s",
        "allow_above_reference_area": false
      }
    },
    {
      "id": 72,
      "type": "ComfyMathExpression",
      "pos": [
        3087.356835020522,
        -1252.7502469861597
      ],
      "size": [
        400,
        200
      ],
      "flags": {},
      "order": 52,
      "mode": 4,
      "inputs": [
        {
          "label": "values.a",
          "name": "values.a",
          "type": "FLOAT,INT,BOOLEAN",
          "link": 125
        },
        {
          "label": "values.b",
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
          "links": null
        },
        {
          "label": "INT",
          "name": "INT",
          "type": "INT",
          "links": [
            131
          ]
        },
        {
          "label": "BOOL",
          "name": "BOOL",
          "type": "BOOLEAN",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "ComfyMathExpression",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "a*1.5"
      ],
      "widgets_values_named": {
        "expression": "a*1.5"
      }
    },
    {
      "id": 27,
      "type": "PrimitiveFloat",
      "pos": [
        -3150,
        -1240
      ],
      "size": [
        270,
        70
      ],
      "flags": {},
      "order": 18,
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
            43
          ]
        }
      ],
      "title": "Float (duration)",
      "properties": {
        "Node name for S&R": "PrimitiveFloat",
        "cnr_id": "comfy-core",
        "ver": "0.33.0",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        12
      ],
      "widgets_values_named": {
        "value": 12
      }
    },
    {
      "id": 36,
      "type": "LoadImage",
      "pos": [
        -3700,
        -1500
      ],
      "size": [
        390,
        314.0001220703125
      ],
      "flags": {},
      "order": 19,
      "mode": 0,
      "inputs": [
        {
          "label": "image",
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
            58,
            59
          ]
        },
        {
          "label": "MASK",
          "name": "MASK",
          "type": "MASK",
          "links": null
        }
      ],
      "title": "I2VA first frame",
      "properties": {
        "Node name for S&R": "LoadImage",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "image": true
        },
        "guhaiImageValue": "Gemini_Generated_Image_mb4hs5mb4hs5mb4h.jpeg"
      },
      "widgets_values": [
        "Gemini_Generated_Image_mb4hs5mb4hs5mb4h.jpeg",
        "image"
      ],
      "widgets_values_named": {
        "image": "Gemini_Generated_Image_mb4hs5mb4hs5mb4h.jpeg",
        "upload": "image"
      }
    },
    {
      "id": 69,
      "type": "RunningHub Deepcleaner",
      "pos": [
        2665.7773722789348,
        -1405.2337421427285
      ],
      "size": [
        279.5748046875,
        58
      ],
      "flags": {},
      "order": 62,
      "mode": 0,
      "inputs": [
        {
          "label": "bridge_input",
          "name": "bridge_input",
          "type": "*",
          "link": 120
        },
        {
          "label": "model_action",
          "name": "model_action",
          "type": "COMBO",
          "widget": {
            "name": "model_action"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "bridge_output",
          "name": "bridge_output",
          "type": "*",
          "links": [
            121,
            133
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "RunningHub Deepcleaner",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "Purge Model"
      ],
      "widgets_values_named": {
        "model_action": "Purge Model"
      }
    },
    {
      "id": 73,
      "type": "ComfyMathExpression",
      "pos": [
        3087.356835020522,
        -1002.7502469861594
      ],
      "size": [
        400,
        200
      ],
      "flags": {},
      "order": 54,
      "mode": 4,
      "inputs": [
        {
          "label": "values.a",
          "name": "values.a",
          "type": "FLOAT,INT,BOOLEAN",
          "link": 126
        },
        {
          "label": "values.b",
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
          "links": null
        },
        {
          "label": "INT",
          "name": "INT",
          "type": "INT",
          "links": [
            132
          ]
        },
        {
          "label": "BOOL",
          "name": "BOOL",
          "type": "BOOLEAN",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "ComfyMathExpression",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "a*1.5"
      ],
      "widgets_values_named": {
        "expression": "a*1.5"
      }
    },
    {
      "id": 58,
      "type": "MiniMaxH3SemanticBridgeApplyT8",
      "pos": [
        -47.67744293550163,
        213.63507990826557
      ],
      "size": [
        303.2271484375,
        46
      ],
      "flags": {},
      "order": 55,
      "mode": 0,
      "inputs": [
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 108
        },
        {
          "label": "semantic_bridge",
          "name": "semantic_bridge",
          "type": "T8_SEMANTIC_BRIDGE",
          "link": 107
        }
      ],
      "outputs": [
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "links": [
            109
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3SemanticBridgeApplyT8",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 46,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -700,
        -938.8186645507812
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 43,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 87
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
            110
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "Motion_Repair_V2.safetensors",
        0.25000000000000006
      ],
      "widgets_values_named": {
        "lora_name": "Motion_Repair_V2.safetensors",
        "strength_model": 0.25000000000000006
      }
    },
    {
      "id": 13,
      "type": "MiniMaxH3LearnedLatentUpscaleT8Advanced",
      "pos": [
        1020.7180000000012,
        -1488.407999999993
      ],
      "size": [
        390,
        546
      ],
      "flags": {},
      "order": 51,
      "mode": 0,
      "inputs": [
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "link": 16
        },
        {
          "label": "model_name",
          "name": "model_name",
          "type": "COMBO",
          "widget": {
            "name": "model_name"
          },
          "link": null
        },
        {
          "label": "size_mode",
          "name": "size_mode",
          "type": "COMBO",
          "widget": {
            "name": "size_mode"
          },
          "link": null
        },
        {
          "label": "scale_by",
          "name": "scale_by",
          "type": "FLOAT",
          "widget": {
            "name": "scale_by"
          },
          "link": null
        },
        {
          "label": "target_megapixels",
          "name": "target_megapixels",
          "type": "FLOAT",
          "widget": {
            "name": "target_megapixels"
          },
          "link": null
        },
        {
          "label": "target_width",
          "name": "target_width",
          "type": "INT",
          "widget": {
            "name": "target_width"
          },
          "link": null
        },
        {
          "label": "target_height",
          "name": "target_height",
          "type": "INT",
          "widget": {
            "name": "target_height"
          },
          "link": null
        },
        {
          "label": "aspect_policy",
          "name": "aspect_policy",
          "type": "COMBO",
          "widget": {
            "name": "aspect_policy"
          },
          "link": null
        },
        {
          "label": "max_anisotropy",
          "name": "max_anisotropy",
          "type": "FLOAT",
          "widget": {
            "name": "max_anisotropy"
          },
          "link": null
        },
        {
          "label": "precision",
          "name": "precision",
          "type": "COMBO",
          "widget": {
            "name": "precision"
          },
          "link": null
        },
        {
          "label": "release_policy",
          "name": "release_policy",
          "type": "COMBO",
          "widget": {
            "name": "release_policy"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "links": [
            23
          ]
        },
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "links": [
            17,
            125
          ]
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "links": [
            18,
            126
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "title": "Upstream-default learned 3D latent upscale · 2x",
      "properties": {
        "Node name for S&R": "MiniMaxH3LearnedLatentUpscaleT8Advanced",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "max_anisotropy": true,
          "model_name": true,
          "target_height": true,
          "precision": true,
          "size_mode": true,
          "scale_by": true,
          "target_megapixels": true,
          "release_policy": true,
          "aspect_policy": true,
          "target_width": true
        }
      },
      "widgets_values": [
        "h3_upscaler_lms_v0.1.safetensors",
        "scale_by",
        1.5000000000000002,
        1,
        1280,
        704,
        "preserve_source",
        1.05,
        "fp16",
        "offload_after"
      ],
      "widgets_values_named": {
        "model_name": "h3_upscaler_lms_v0.1.safetensors",
        "size_mode": "scale_by",
        "scale_by": 1.5000000000000002,
        "target_megapixels": 1,
        "target_width": 1280,
        "target_height": 704,
        "aspect_policy": "preserve_source",
        "max_anisotropy": 1.05,
        "precision": "fp16",
        "release_policy": "offload_after"
      }
    },
    {
      "id": 65,
      "type": "easy anythingIndexSwitch",
      "pos": [
        -3150,
        -306
      ],
      "size": [
        270,
        138
      ],
      "flags": {},
      "order": 27,
      "mode": 0,
      "inputs": [
        {
          "label": "value0",
          "name": "value0",
          "shape": 7,
          "type": "*",
          "link": 115
        },
        {
          "label": "value1",
          "name": "value1",
          "shape": 7,
          "type": "*",
          "link": 116
        },
        {
          "label": "index",
          "name": "index",
          "type": "INT",
          "widget": {
            "name": "index"
          },
          "link": null
        },
        {
          "label": "value2",
          "name": "value2",
          "type": "*",
          "link": null
        },
        {
          "label": "value3",
          "name": "value3",
          "type": "*",
          "link": null
        },
        {
          "label": "value4",
          "name": "value4",
          "type": "*",
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "value",
          "name": "value",
          "type": "*",
          "links": [
            117
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "easy anythingIndexSwitch",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        1
      ],
      "widgets_values_named": {
        "index": 1
      }
    },
    {
      "id": 61,
      "type": "Float",
      "pos": [
        -3154.802160785154,
        -661.4518160513248
      ],
      "size": [
        270,
        58
      ],
      "flags": {},
      "order": 20,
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
            114
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "Float",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        5.000000000000001
      ],
      "widgets_values_named": {
        "value": 5.000000000000001
      }
    },
    {
      "id": 28,
      "type": "CR Prompt Text",
      "pos": [
        -3150,
        -1500
      ],
      "size": [
        400,
        200
      ],
      "flags": {},
      "order": 21,
      "mode": 0,
      "inputs": [
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "widget": {
            "name": "prompt"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "links": [
            47,
            48
          ]
        },
        {
          "label": "show_help",
          "name": "show_help",
          "type": "STRING",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "CR Prompt Text",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "subject_definitions:\n<Subject 1>: A young East Asian woman with messy windblown short black hair, glowing crimson eyes, wearing an oversized beige windbreaker over a grey shirt, dark pants, and a black vintage film camera slung across her chest. Defined by the first reference image and her appearance in <Picture 1>.\n<Subject 2>: A colossal red, black, and gold-trimmed high-mobility mecha with a horned head, glowing red visor, wing-like dorsal thrusters, and a blazing crimson energy beam saber in its right hand. Defined by the second reference image and its full-body stance in <Picture 1>.\n<Picture 1>: The third composite reference image establishing the coastal seawall foreground, the erupting volcano across the bay at sunset, and the initial confrontation positions between <Subject 1> and <Subject 2>.\n\nsummary:\n[reference generation] A high-intensity anime action sequence continuing directly from the standoff in <Picture 1>. <Subject 1> unleashes superhuman strength, launching off the coastal seawall across the churning surf to evade <Subject 2>'s crimson energy saber, tearing off its heavy red-and-gold armor barehanded, and shattering its torso core in a devastating close-quarters takedown.\n\nretention_analysis:\n<Subject 1> (appears in [Shot 1], [Shot 2], [Shot 3], [Shot 4]): fully_preserved - Maintain her short black windblown hair, glowing red irises, beige windbreaker, dark pants, and vintage camera strap throughout rapid combat maneuvers.\n<Subject 2> (appears in [Shot 1], [Shot 2], [Shot 3], [Shot 4]): fully_preserved - Preserve its red, black, and gold-trimmed armor plating, horned head, dorsal thrusters, and glowing crimson beam saber while showing progressive battle damage.\n<Picture 1> (guides [Shot 1]): partially_preserved - Inherit the sunset lighting, erupting volcano backdrop, seawall starting position, and spatial layout before breaking into dynamic combat motion.\n\ndetailed_description:\nHigh-octane Japanese sci-fi anime action choreography with dynamic impact frames, speed lines, volumetric seawater spray, sparks, and dramatic sunset rim lighting.\n\n[Shot 1] Continuing directly from the standoff in <Picture 1>, medium close-up of <Subject 1> beside the concrete seawall as her glowing crimson eyes flare intensely. She plants her foot and kicks off the seawall with explosive force, shattering the concrete edge beneath her heel and launching herself forward like a projectile over the crashing waves, her beige windbreaker billowing violently in the slipstream.\n\n[Shot 2] At 00:02.500, the camera cuts to a fast tracking wide shot over the churning surf. <Subject 2> roars mechanically and swings its blazing crimson energy saber in a massive horizontal arc, slicing a wall of boiling seawater into the air. <Subject 1> twists mid-air in a tight acrobatic flip just inches above the glowing red blade, landing lightly onto <Subject 2>'s extended right forearm and sprinting rapidly up its massive red-and-gold armored arm toward its shoulder.\n\n[Shot 3] At 00:06.500, the camera cuts to a tight dynamic low-angle medium shot on <Subject 2>'s upper torso. <Subject 1> leaps onto the mecha's right shoulder, grabs the edge of a thick red-and-gold armor plate with both bare hands, and rips it clean off with a shower of electric sparks and snapped hydraulic cables. Dropping down onto the chest hatch, she winds up a devastating right punch, her glowing red eyes locked onto the cockpit.\n\n[Shot 4] At 00:10.000, the camera cuts to a dramatic impact close-up as <Subject 1>'s bare fist slams straight into <Subject 2>'s central chest armor. A shockwave of compressed air and crimson sparks erupts outward, caving in the heavy metal plating and extinguishing the mecha's glowing red visor and beam saber. <Subject 1> backflips gracefully off the collapsing giant, landing back on the coastal seawall in a crouched silhouette as <Subject 2> crashes backward into the ocean in a towering column of seawater against the erupting sunset volcano.\n\noverall_soundscape:\nCracking concrete, supersonic wind rush, roaring ocean surf, deafening electrical hum of the sweeping energy saber, screaming torn metal, snapping hydraulic lines, explosive metallic impact, and a massive ocean splash echoing across the bay.\n\nnon_diegetic_music:\nHigh-tempo, aggressive hybrid orchestral and electronic action score driven by relentless taiko percussion, distorted bass synths, and soaring brass stabs, peaking on the chest-shattering impact before dropping to a resonant low-frequency boom as the mecha falls."
      ],
      "widgets_values_named": {
        "prompt": "subject_definitions:\n<Subject 1>: A young East Asian woman with messy windblown short black hair, glowing crimson eyes, wearing an oversized beige windbreaker over a grey shirt, dark pants, and a black vintage film camera slung across her chest. Defined by the first reference image and her appearance in <Picture 1>.\n<Subject 2>: A colossal red, black, and gold-trimmed high-mobility mecha with a horned head, glowing red visor, wing-like dorsal thrusters, and a blazing crimson energy beam saber in its right hand. Defined by the second reference image and its full-body stance in <Picture 1>.\n<Picture 1>: The third composite reference image establishing the coastal seawall foreground, the erupting volcano across the bay at sunset, and the initial confrontation positions between <Subject 1> and <Subject 2>.\n\nsummary:\n[reference generation] A high-intensity anime action sequence continuing directly from the standoff in <Picture 1>. <Subject 1> unleashes superhuman strength, launching off the coastal seawall across the churning surf to evade <Subject 2>'s crimson energy saber, tearing off its heavy red-and-gold armor barehanded, and shattering its torso core in a devastating close-quarters takedown.\n\nretention_analysis:\n<Subject 1> (appears in [Shot 1], [Shot 2], [Shot 3], [Shot 4]): fully_preserved - Maintain her short black windblown hair, glowing red irises, beige windbreaker, dark pants, and vintage camera strap throughout rapid combat maneuvers.\n<Subject 2> (appears in [Shot 1], [Shot 2], [Shot 3], [Shot 4]): fully_preserved - Preserve its red, black, and gold-trimmed armor plating, horned head, dorsal thrusters, and glowing crimson beam saber while showing progressive battle damage.\n<Picture 1> (guides [Shot 1]): partially_preserved - Inherit the sunset lighting, erupting volcano backdrop, seawall starting position, and spatial layout before breaking into dynamic combat motion.\n\ndetailed_description:\nHigh-octane Japanese sci-fi anime action choreography with dynamic impact frames, speed lines, volumetric seawater spray, sparks, and dramatic sunset rim lighting.\n\n[Shot 1] Continuing directly from the standoff in <Picture 1>, medium close-up of <Subject 1> beside the concrete seawall as her glowing crimson eyes flare intensely. She plants her foot and kicks off the seawall with explosive force, shattering the concrete edge beneath her heel and launching herself forward like a projectile over the crashing waves, her beige windbreaker billowing violently in the slipstream.\n\n[Shot 2] At 00:02.500, the camera cuts to a fast tracking wide shot over the churning surf. <Subject 2> roars mechanically and swings its blazing crimson energy saber in a massive horizontal arc, slicing a wall of boiling seawater into the air. <Subject 1> twists mid-air in a tight acrobatic flip just inches above the glowing red blade, landing lightly onto <Subject 2>'s extended right forearm and sprinting rapidly up its massive red-and-gold armored arm toward its shoulder.\n\n[Shot 3] At 00:06.500, the camera cuts to a tight dynamic low-angle medium shot on <Subject 2>'s upper torso. <Subject 1> leaps onto the mecha's right shoulder, grabs the edge of a thick red-and-gold armor plate with both bare hands, and rips it clean off with a shower of electric sparks and snapped hydraulic cables. Dropping down onto the chest hatch, she winds up a devastating right punch, her glowing red eyes locked onto the cockpit.\n\n[Shot 4] At 00:10.000, the camera cuts to a dramatic impact close-up as <Subject 1>'s bare fist slams straight into <Subject 2>'s central chest armor. A shockwave of compressed air and crimson sparks erupts outward, caving in the heavy metal plating and extinguishing the mecha's glowing red visor and beam saber. <Subject 1> backflips gracefully off the collapsing giant, landing back on the coastal seawall in a crouched silhouette as <Subject 2> crashes backward into the ocean in a towering column of seawater against the erupting sunset volcano.\n\noverall_soundscape:\nCracking concrete, supersonic wind rush, roaring ocean surf, deafening electrical hum of the sweeping energy saber, screaming torn metal, snapping hydraulic lines, explosive metallic impact, and a massive ocean splash echoing across the bay.\n\nnon_diegetic_music:\nHigh-tempo, aggressive hybrid orchestral and electronic action score driven by relentless taiko percussion, distorted bass synths, and soaring brass stabs, peaking on the chest-shattering impact before dropping to a resonant low-frequency boom as the mecha falls."
      }
    },
    {
      "id": 45,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -1350,
        -1057.9429931640625
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 42,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 86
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
            113
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "Motion_Repair_V2.safetensors",
        0.7500000000000001
      ],
      "widgets_values_named": {
        "lora_name": "Motion_Repair_V2.safetensors",
        "strength_model": 0.7500000000000001
      }
    },
    {
      "id": 4,
      "type": "UNETLoader",
      "pos": [
        -2648.3649200917343,
        -1488.554440642141
      ],
      "size": [
        427.31615939214134,
        82
      ],
      "flags": {},
      "order": 22,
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
            88
          ]
        }
      ],
      "title": "H3 FL2VA",
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "weight_dtype": true,
          "unet_name": true
        }
      },
      "widgets_values": [
        "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors",
        "weight_dtype": "default"
      }
    },
    {
      "id": 32,
      "type": "MiniMaxH3MemoryEfficientSageAttentionPatch",
      "pos": [
        -2000,
        -1237.897689819336
      ],
      "size": [
        377.86875,
        26
      ],
      "flags": {},
      "order": 31,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 55
        }
      ],
      "outputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "links": [
            51
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3MemoryEfficientSageAttentionPatch",
        "cnr_id": "comfyui-kjnodes",
        "ver": "b8b887cee3bb697c35002a29cc66bd35514b3ebe",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 20,
      "type": "MiniMaxH3AVDecodeT8",
      "pos": [
        2158.237086420984,
        -1396.3835003493948
      ],
      "size": [
        390,
        158
      ],
      "flags": {},
      "order": 61,
      "mode": 0,
      "inputs": [
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "link": 119
        },
        {
          "label": "video_vae",
          "name": "video_vae",
          "type": "VAE",
          "link": 37
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "type": "VAE",
          "link": 38
        }
      ],
      "outputs": [
        {
          "label": "frames",
          "name": "frames",
          "type": "IMAGE",
          "links": [
            120
          ]
        },
        {
          "label": "generated_audio",
          "name": "generated_audio",
          "type": "AUDIO",
          "links": [
            40,
            134
          ]
        },
        {
          "label": "video_latent",
          "name": "video_latent",
          "type": "LATENT",
          "links": null
        },
        {
          "label": "audio_latent",
          "name": "audio_latent",
          "type": "LATENT",
          "links": null
        }
      ],
      "title": "Decode HIGH AV",
      "properties": {
        "Node name for S&R": "MiniMaxH3AVDecodeT8",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 68,
      "type": "easy cleanGpuUsed",
      "pos": [
        2158.2370864209843,
        -1482.1939797989876
      ],
      "size": [
        157.38925170898438,
        26
      ],
      "flags": {},
      "order": 60,
      "mode": 0,
      "inputs": [
        {
          "label": "anything",
          "name": "anything",
          "type": "*",
          "link": 118
        }
      ],
      "outputs": [
        {
          "label": "output",
          "name": "output",
          "type": "*",
          "links": [
            119
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "easy cleanGpuUsed",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 75,
      "type": "CreateVideo",
      "pos": [
        3087.356835020522,
        -1476.7502469861593
      ],
      "size": [
        270,
        174
      ],
      "flags": {},
      "order": 64,
      "mode": 0,
      "inputs": [
        {
          "label": "images",
          "name": "images",
          "type": "IMAGE",
          "link": 133
        },
        {
          "label": "audio",
          "name": "audio",
          "shape": 7,
          "type": "AUDIO",
          "link": 134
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
        },
        {
          "label": "color_space",
          "name": "color_space",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "color_space"
          },
          "link": null
        },
        {
          "label": "codec",
          "name": "codec",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "codec"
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
            135
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CreateVideo",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        24,
        "auto",
        "sRGB",
        "none",
        "none"
      ],
      "widgets_values_named": {
        "fps": 24,
        "bit_depth": "auto",
        "color_space": "sRGB",
        "chroma_subsampling": "none",
        "codec": "none"
      }
    },
    {
      "id": 71,
      "type": "Astra",
      "pos": [
        3087.356835020522,
        -752.7502469861593
      ],
      "size": [
        270,
        154
      ],
      "flags": {},
      "order": 65,
      "mode": 4,
      "inputs": [
        {
          "label": "视频",
          "name": "视频",
          "type": "VIDEO",
          "link": 135
        },
        {
          "label": "模型",
          "name": "模型",
          "type": "COMBO",
          "widget": {
            "name": "模型"
          },
          "link": null
        },
        {
          "label": "目标宽度",
          "name": "目标宽度",
          "type": "INT",
          "widget": {
            "name": "目标宽度"
          },
          "link": 131
        },
        {
          "label": "目标高度",
          "name": "目标高度",
          "type": "INT",
          "widget": {
            "name": "目标高度"
          },
          "link": 132
        },
        {
          "label": "增强强度",
          "name": "增强强度",
          "type": "FLOAT",
          "widget": {
            "name": "增强强度"
          },
          "link": null
        },
        {
          "label": "输入质量",
          "name": "输入质量",
          "type": "INT",
          "widget": {
            "name": "输入质量"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "视频",
          "name": "视频",
          "type": "VIDEO",
          "links": [
            130
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "Astra",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "Proteus [prob-4]",
        3840,
        2160,
        1,
        14
      ],
      "widgets_values_named": {
        "模型": "Proteus [prob-4]",
        "目标宽度": 3840,
        "目标高度": 2160,
        "增强强度": 1,
        "输入质量": 14
      }
    },
    {
      "id": 74,
      "type": "SaveVideo",
      "pos": [
        3087.356835020522,
        -548.7502469861591
      ],
      "size": [
        210,
        204
      ],
      "flags": {},
      "order": 66,
      "mode": 4,
      "inputs": [
        {
          "label": "video",
          "name": "video",
          "type": "VIDEO",
          "link": 130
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
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "video/ComfyUI",
        "auto",
        "auto",
        "auto"
      ],
      "widgets_values_named": {
        "filename_prefix": "video/ComfyUI",
        "format": "auto",
        "format.codec": "auto",
        "codec": "auto"
      }
    },
    {
      "id": 21,
      "type": "VHS_VideoCombine",
      "pos": [
        2164.091614640361,
        -1145.5226501584525
      ],
      "size": [
        483.41845703125,
        310
      ],
      "flags": {},
      "order": 63,
      "mode": 0,
      "inputs": [
        {
          "label": "images",
          "name": "images",
          "type": "IMAGE",
          "link": 121
        },
        {
          "label": "audio",
          "name": "audio",
          "shape": 7,
          "type": "AUDIO",
          "link": 40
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
      "title": "Save synchronized MP4",
      "properties": {
        "Node name for S&R": "VHS_VideoCombine",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {
          "save_output": true,
          "filename_prefix": true,
          "loop_count": true,
          "format": true,
          "frame_rate": true,
          "pingpong": true
        }
      },
      "widgets_values": {
        "frame_rate": 24,
        "loop_count": 0,
        "filename_prefix": "27",
        "format": "video/h265-mp4",
        "pix_fmt": "yuv420p10le",
        "crf": 22,
        "save_metadata": true,
        "pingpong": false,
        "save_output": true,
        "videopreview": {
          "paused": false,
          "hidden": false,
          "params": {
            "storageProvider": "tos",
            "cos_url": "https://rh-comfyui01.tos-cn-beijing.volces.com/0c5e29f80acd84973c41e3a9c4cab22f/output/MiniMaxH3/learned_latent_twopass_i2va_upstream_parity_v2_exp_00002_p81-audio_azais_1791049250.mp4",
            "workflow": "27_00001.png",
            "format": "video/h265-mp4",
            "subfolder": "",
            "label": "Normal",
            "type": "output",
            "frame_rate": 24,
            "bucket": "rh-comfyui01",
            "score": 0,
            "filename": "27_00001-audio.mp4",
            "fullpath": "/root/ComfyUI/output/27_00001-audio.mp4",
            "objectKey": "0c5e29f80acd84973c41e3a9c4cab22f/output/MiniMaxH3/learned_latent_twopass_i2va_upstream_parity_v2_exp_00002_p81-audio_azais_1791049250.mp4",
            "metadata": {
              "kind": "video",
              "width": 1472,
              "height": 832,
              "duration": 12.25,
              "fps": 24,
              "frame_count": 294
            }
          }
        }
      },
      "widgets_values_named": {
        "frame_rate": 24,
        "loop_count": 0,
        "filename_prefix": "27",
        "format": "video/h265-mp4",
        "pix_fmt": "yuv420p10le",
        "crf": 22,
        "save_metadata": true,
        "pingpong": false,
        "save_output": true,
        "videopreview": {
          "paused": false,
          "hidden": false,
          "params": {
            "storageProvider": "tos",
            "cos_url": "https://rh-comfyui01.tos-cn-beijing.volces.com/0c5e29f80acd84973c41e3a9c4cab22f/output/MiniMaxH3/learned_latent_twopass_i2va_upstream_parity_v2_exp_00002_p81-audio_azais_1791049250.mp4",
            "workflow": "27_00001.png",
            "format": "video/h265-mp4",
            "subfolder": "",
            "label": "Normal",
            "type": "output",
            "frame_rate": 24,
            "bucket": "rh-comfyui01",
            "score": 0,
            "filename": "27_00001-audio.mp4",
            "fullpath": "/root/ComfyUI/output/27_00001-audio.mp4",
            "objectKey": "0c5e29f80acd84973c41e3a9c4cab22f/output/MiniMaxH3/learned_latent_twopass_i2va_upstream_parity_v2_exp_00002_p81-audio_azais_1791049250.mp4",
            "metadata": {
              "kind": "video",
              "width": 1472,
              "height": 832,
              "duration": 12.25,
              "fps": 24,
              "frame_count": 294
            }
          }
        }
      }
    },
    {
      "id": 8,
      "type": "MiniMaxH3DualClockSamplerT8",
      "pos": [
        500,
        -1500
      ],
      "size": [
        390,
        352
      ],
      "flags": {},
      "order": 47,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 137
        },
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "link": 7
        },
        {
          "label": "steps",
          "name": "steps",
          "type": "INT",
          "widget": {
            "name": "steps"
          },
          "link": null
        },
        {
          "label": "shift_video",
          "name": "shift_video",
          "type": "FLOAT",
          "widget": {
            "name": "shift_video"
          },
          "link": null
        },
        {
          "label": "shift_audio",
          "name": "shift_audio",
          "type": "FLOAT",
          "widget": {
            "name": "shift_audio"
          },
          "link": null
        },
        {
          "label": "sampler_name",
          "name": "sampler_name",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "sampler_name"
          },
          "link": null
        },
        {
          "label": "scheduler",
          "name": "scheduler",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "scheduler"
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
            8,
            9
          ]
        },
        {
          "label": "sampler",
          "name": "sampler",
          "type": "SAMPLER",
          "links": [
            13
          ]
        },
        {
          "label": "sigmas",
          "name": "sigmas",
          "type": "SIGMAS",
          "links": null
        }
      ],
      "title": "LOW upstream I2V sampler contract · shift 12/3",
      "properties": {
        "Node name for S&R": "MiniMaxH3DualClockSamplerT8",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "scheduler": true,
          "shift_audio": true,
          "shift_video": true,
          "sampler_name": true,
          "steps": true
        }
      },
      "widgets_values": [
        8,
        12,
        3,
        "dual_clock_euler",
        "native_flow"
      ],
      "widgets_values_named": {
        "steps": 8,
        "shift_video": 12,
        "shift_audio": 3,
        "sampler_name": "dual_clock_euler",
        "scheduler": "native_flow"
      }
    },
    {
      "id": 76,
      "type": "LoraLoaderModelOnly",
      "pos": [
        -1348.3649200917346,
        -756.2090661922457
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 46,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 138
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
            137
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "VBVR_H3_attn_only.safetensors",
        1.0000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "VBVR_H3_attn_only.safetensors",
        "strength_model": 1.0000000000000002
      }
    },
    {
      "id": 56,
      "type": "MiniMaxH3SemanticBridgeConfigT8",
      "pos": [
        -2650,
        -637.7386703491211
      ],
      "size": [
        426.1035461425781,
        222
      ],
      "flags": {},
      "order": 23,
      "mode": 0,
      "inputs": [
        {
          "label": "model_name",
          "name": "model_name",
          "type": "COMBO",
          "widget": {
            "name": "model_name"
          },
          "link": null
        },
        {
          "label": "enabled",
          "name": "enabled",
          "type": "BOOLEAN",
          "widget": {
            "name": "enabled"
          },
          "link": null
        },
        {
          "label": "alpha",
          "name": "alpha",
          "type": "FLOAT",
          "widget": {
            "name": "alpha"
          },
          "link": null
        },
        {
          "label": "magnitude_match",
          "name": "magnitude_match",
          "type": "COMBO",
          "widget": {
            "name": "magnitude_match"
          },
          "link": null
        },
        {
          "label": "token_scope",
          "name": "token_scope",
          "type": "COMBO",
          "widget": {
            "name": "token_scope"
          },
          "link": null
        },
        {
          "label": "device",
          "name": "device",
          "type": "COMBO",
          "widget": {
            "name": "device"
          },
          "link": null
        },
        {
          "label": "chunk_tokens",
          "name": "chunk_tokens",
          "type": "INT",
          "widget": {
            "name": "chunk_tokens"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "semantic_bridge",
          "name": "semantic_bridge",
          "type": "T8_SEMANTIC_BRIDGE",
          "links": [
            103,
            107
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3SemanticBridgeConfigT8",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "t8_compat/MiniMaxH3_SemanticBridge_v1_T8_Compat.safetensors",
        true,
        0.12000000000000002,
        "per_token",
        "all_tokens",
        "auto",
        256
      ],
      "widgets_values_named": {
        "model_name": "t8_compat/MiniMaxH3_SemanticBridge_v1_T8_Compat.safetensors",
        "enabled": true,
        "alpha": 0.12000000000000002,
        "magnitude_match": "per_token",
        "token_scope": "all_tokens",
        "device": "auto",
        "chunk_tokens": 256
      }
    },
    {
      "id": 9,
      "type": "MiniMaxH3LearnedTwoPassParityPlanT8Advanced",
      "pos": [
        500,
        -588
      ],
      "size": [
        390,
        238
      ],
      "flags": {},
      "order": 48,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 8
        },
        {
          "label": "base_steps",
          "name": "base_steps",
          "type": "INT",
          "widget": {
            "name": "base_steps"
          },
          "link": null
        },
        {
          "label": "coarse_steps",
          "name": "coarse_steps",
          "type": "INT",
          "widget": {
            "name": "coarse_steps"
          },
          "link": null
        },
        {
          "label": "refine_steps",
          "name": "refine_steps",
          "type": "INT",
          "widget": {
            "name": "refine_steps"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "coarse_sigmas",
          "name": "coarse_sigmas",
          "type": "SIGMAS",
          "links": [
            14
          ]
        },
        {
          "label": "refine_sigmas",
          "name": "refine_sigmas",
          "type": "SIGMAS",
          "links": [
            28
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "title": "Published LBH schedule · simple8 split4 + refine3",
      "properties": {
        "Node name for S&R": "MiniMaxH3LearnedTwoPassParityPlanT8Advanced",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "base_steps": true,
          "coarse_steps": true,
          "refine_steps": true
        }
      },
      "widgets_values": [
        9,
        4,
        5
      ],
      "widgets_values_named": {
        "base_steps": 9,
        "coarse_steps": 4,
        "refine_steps": 5
      }
    },
    {
      "id": 12,
      "type": "SamplerCustomAdvanced",
      "pos": [
        500,
        -290
      ],
      "size": [
        390,
        210
      ],
      "flags": {},
      "order": 50,
      "mode": 0,
      "inputs": [
        {
          "label": "noise",
          "name": "noise",
          "type": "NOISE",
          "link": 11
        },
        {
          "label": "guider",
          "name": "guider",
          "type": "GUIDER",
          "link": 12
        },
        {
          "label": "sampler",
          "name": "sampler",
          "type": "SAMPLER",
          "link": 13
        },
        {
          "label": "sigmas",
          "name": "sigmas",
          "type": "SIGMAS",
          "link": 14
        },
        {
          "label": "latent_image",
          "name": "latent_image",
          "type": "LATENT",
          "link": 15
        }
      ],
      "outputs": [
        {
          "label": "output",
          "name": "output",
          "type": "LATENT",
          "links": null
        },
        {
          "label": "denoised_output",
          "name": "denoised_output",
          "type": "LATENT",
          "links": [
            16
          ]
        }
      ],
      "title": "PASS 1 - consume denoised_output",
      "properties": {
        "Node name for S&R": "SamplerCustomAdvanced",
        "cnr_id": "comfy-core",
        "widget_ue_connectable": {}
      }
    },
    {
      "id": 15,
      "type": "MiniMaxH3TwoPassLatentReconcileT8Advanced",
      "pos": [
        1020.7180000000012,
        -862.4079999999931
      ],
      "size": [
        390,
        262
      ],
      "flags": {},
      "order": 56,
      "mode": 0,
      "inputs": [
        {
          "label": "learned_latent",
          "name": "learned_latent",
          "type": "LATENT",
          "link": 23
        },
        {
          "label": "highres_template",
          "name": "highres_template",
          "type": "LATENT",
          "link": 24
        },
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "link": 109
        },
        {
          "label": "audio_policy",
          "name": "audio_policy",
          "type": "COMBO",
          "widget": {
            "name": "audio_policy"
          },
          "link": null
        },
        {
          "label": "second_pass_audio_source",
          "name": "second_pass_audio_source",
          "shape": 7,
          "type": "COMBO",
          "widget": {
            "name": "second_pass_audio_source"
          },
          "link": null
        },
        {
          "label": "second_pass_audio_strength",
          "name": "second_pass_audio_strength",
          "shape": 7,
          "type": "FLOAT",
          "widget": {
            "name": "second_pass_audio_strength"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "av_latent",
          "name": "av_latent",
          "type": "LATENT",
          "links": [
            27,
            35
          ]
        },
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "links": [
            30
          ]
        },
        {
          "label": "report_json",
          "name": "report_json",
          "type": "STRING",
          "links": null
        }
      ],
      "title": "Validate and reconcile HIGH contract",
      "properties": {
        "Node name for S&R": "MiniMaxH3TwoPassLatentReconcileT8Advanced",
        "cnr_id": "minimax-h3-audio-T8",
        "widget_ue_connectable": {
          "audio_policy": true
        }
      },
      "widgets_values": [
        "auto",
        "legacy_policy",
        0
      ],
      "widgets_values_named": {
        "audio_policy": "auto",
        "second_pass_audio_source": "legacy_policy",
        "second_pass_audio_strength": 0
      }
    },
    {
      "id": 77,
      "type": "LoadAudio",
      "pos": [
        -640.0792084115552,
        -88.87122068144991
      ],
      "size": [
        270,
        136
      ],
      "flags": {
        "disabled": false
      },
      "order": 24,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            144,
            147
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
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 78,
      "type": "LoadAudio",
      "pos": [
        -641.7351314477843,
        -323.63605819148347
      ],
      "size": [
        270,
        136
      ],
      "flags": {
        "disabled": false
      },
      "order": 25,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            143,
            146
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
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 79,
      "type": "LoadAudio",
      "pos": [
        -643.324673549691,
        -546.3449929277576
      ],
      "size": [
        270,
        136
      ],
      "flags": {
        "disabled": false
      },
      "order": 26,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            142,
            145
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
      },
      "color": "#232",
      "bgcolor": "#353"
    }
  ],
  "links": [
    [
      7,
      7,
      1,
      8,
      1,
      "LATENT"
    ],
    [
      8,
      8,
      0,
      9,
      0,
      "MODEL"
    ],
    [
      9,
      8,
      0,
      10,
      0,
      "MODEL"
    ],
    [
      11,
      11,
      0,
      12,
      0,
      "NOISE"
    ],
    [
      12,
      10,
      0,
      12,
      1,
      "GUIDER"
    ],
    [
      13,
      8,
      1,
      12,
      2,
      "SAMPLER"
    ],
    [
      14,
      9,
      0,
      12,
      3,
      "SIGMAS"
    ],
    [
      15,
      7,
      1,
      12,
      4,
      "LATENT"
    ],
    [
      16,
      12,
      1,
      13,
      0,
      "LATENT"
    ],
    [
      23,
      13,
      0,
      15,
      0,
      "LATENT"
    ],
    [
      24,
      14,
      1,
      15,
      1,
      "LATENT"
    ],
    [
      27,
      15,
      0,
      16,
      1,
      "LATENT"
    ],
    [
      28,
      9,
      1,
      16,
      2,
      "SIGMAS"
    ],
    [
      29,
      16,
      0,
      17,
      0,
      "MODEL"
    ],
    [
      30,
      15,
      1,
      17,
      1,
      "CONDITIONING"
    ],
    [
      32,
      17,
      0,
      19,
      1,
      "GUIDER"
    ],
    [
      33,
      16,
      1,
      19,
      2,
      "SAMPLER"
    ],
    [
      34,
      16,
      2,
      19,
      3,
      "SIGMAS"
    ],
    [
      35,
      15,
      0,
      19,
      4,
      "LATENT"
    ],
    [
      37,
      1,
      0,
      20,
      1,
      "VAE"
    ],
    [
      38,
      2,
      0,
      20,
      2,
      "VAE"
    ],
    [
      50,
      11,
      0,
      19,
      0,
      "NOISE"
    ],
    [
      51,
      32,
      0,
      33,
      0,
      "MODEL"
    ],
    [
      55,
      5,
      0,
      32,
      0,
      "MODEL"
    ],
    [
      86,
      50,
      0,
      45,
      0,
      "MODEL"
    ],
    [
      87,
      44,
      0,
      46,
      0,
      "MODEL"
    ],
    [
      88,
      4,
      0,
      5,
      0,
      "MODEL"
    ],
    [
      90,
      51,
      0,
      50,
      0,
      "MODEL"
    ],
    [
      92,
      47,
      0,
      44,
      0,
      "MODEL"
    ],
    [
      93,
      33,
      0,
      34,
      0,
      "MODEL"
    ],
    [
      97,
      52,
      0,
      51,
      0,
      "MODEL"
    ],
    [
      99,
      53,
      0,
      47,
      0,
      "MODEL"
    ],
    [
      100,
      54,
      0,
      52,
      0,
      "MODEL"
    ],
    [
      101,
      54,
      0,
      53,
      0,
      "MODEL"
    ],
    [
      102,
      34,
      0,
      54,
      0,
      "MODEL"
    ],
    [
      103,
      56,
      0,
      55,
      1,
      "T8_SEMANTIC_BRIDGE"
    ],
    [
      104,
      7,
      0,
      55,
      0,
      "CONDITIONING"
    ],
    [
      105,
      55,
      0,
      10,
      1,
      "CONDITIONING"
    ],
    [
      107,
      56,
      0,
      58,
      1,
      "T8_SEMANTIC_BRIDGE"
    ],
    [
      108,
      14,
      0,
      58,
      0,
      "CONDITIONING"
    ],
    [
      109,
      58,
      0,
      15,
      2,
      "CONDITIONING"
    ],
    [
      110,
      46,
      0,
      59,
      0,
      "MODEL"
    ],
    [
      113,
      45,
      0,
      60,
      0,
      "MODEL"
    ],
    [
      114,
      61,
      0,
      60,
      2,
      "FLOAT"
    ],
    [
      115,
      64,
      0,
      65,
      0,
      "*"
    ],
    [
      116,
      66,
      0,
      65,
      1,
      "*"
    ],
    [
      117,
      65,
      0,
      47,
      2,
      "FLOAT"
    ],
    [
      118,
      19,
      0,
      68,
      0,
      "*"
    ],
    [
      119,
      68,
      0,
      20,
      0,
      "LATENT"
    ],
    [
      120,
      20,
      0,
      69,
      0,
      "*"
    ],
    [
      131,
      72,
      1,
      71,
      2,
      "INT"
    ],
    [
      132,
      73,
      1,
      71,
      3,
      "INT"
    ],
    [
      133,
      69,
      0,
      75,
      0,
      "IMAGE"
    ],
    [
      134,
      20,
      1,
      75,
      1,
      "AUDIO"
    ],
    [
      135,
      75,
      0,
      71,
      0,
      "VIDEO"
    ],
    [
      137,
      76,
      0,
      8,
      0,
      "MODEL"
    ],
    [
      121,
      69,
      0,
      21,
      0,
      "IMAGE"
    ],
    [
      40,
      20,
      1,
      21,
      1,
      "AUDIO"
    ],
    [
      138,
      60,
      0,
      76,
      0,
      "MODEL"
    ],
    [
      139,
      59,
      0,
      16,
      0,
      "MODEL"
    ],
    [
      43,
      27,
      0,
      30,
      0,
      "FLOAT,INT,BOOLEAN"
    ],
    [
      125,
      13,
      1,
      72,
      0,
      "FLOAT,INT,BOOLEAN"
    ],
    [
      126,
      13,
      2,
      73,
      0,
      "FLOAT,INT,BOOLEAN"
    ],
    [
      130,
      71,
      0,
      74,
      0,
      "VIDEO"
    ],
    [
      2,
      3,
      0,
      7,
      0,
      "CLIP"
    ],
    [
      3,
      1,
      0,
      7,
      1,
      "VAE"
    ],
    [
      4,
      2,
      0,
      7,
      2,
      "VAE"
    ],
    [
      41,
      6,
      0,
      7,
      7,
      "IMAGE"
    ],
    [
      56,
      35,
      0,
      7,
      8,
      "IMAGE"
    ],
    [
      58,
      36,
      0,
      7,
      9,
      "IMAGE"
    ],
    [
      142,
      79,
      0,
      7,
      14,
      "AUDIO"
    ],
    [
      143,
      78,
      0,
      7,
      15,
      "AUDIO"
    ],
    [
      144,
      77,
      0,
      7,
      16,
      "AUDIO"
    ],
    [
      47,
      28,
      0,
      7,
      18,
      "STRING"
    ],
    [
      44,
      29,
      0,
      7,
      19,
      "INT"
    ],
    [
      45,
      29,
      1,
      7,
      20,
      "INT"
    ],
    [
      46,
      30,
      1,
      7,
      21,
      "INT"
    ],
    [
      60,
      37,
      0,
      7,
      31,
      "IMAGE"
    ],
    [
      62,
      38,
      0,
      7,
      32,
      "IMAGE"
    ],
    [
      64,
      39,
      0,
      7,
      33,
      "IMAGE"
    ],
    [
      66,
      40,
      0,
      7,
      34,
      "IMAGE"
    ],
    [
      68,
      41,
      0,
      7,
      35,
      "IMAGE"
    ],
    [
      70,
      42,
      0,
      7,
      36,
      "IMAGE"
    ],
    [
      19,
      3,
      0,
      14,
      0,
      "CLIP"
    ],
    [
      20,
      1,
      0,
      14,
      1,
      "VAE"
    ],
    [
      21,
      2,
      0,
      14,
      2,
      "VAE"
    ],
    [
      42,
      6,
      0,
      14,
      7,
      "IMAGE"
    ],
    [
      57,
      35,
      0,
      14,
      8,
      "IMAGE"
    ],
    [
      59,
      36,
      0,
      14,
      9,
      "IMAGE"
    ],
    [
      145,
      79,
      0,
      14,
      14,
      "AUDIO"
    ],
    [
      146,
      78,
      0,
      14,
      15,
      "AUDIO"
    ],
    [
      147,
      77,
      0,
      14,
      16,
      "AUDIO"
    ],
    [
      48,
      28,
      0,
      14,
      18,
      "STRING"
    ],
    [
      17,
      13,
      1,
      14,
      19,
      "INT"
    ],
    [
      18,
      13,
      2,
      14,
      20,
      "INT"
    ],
    [
      49,
      30,
      1,
      14,
      21,
      "INT"
    ],
    [
      61,
      37,
      0,
      14,
      31,
      "IMAGE"
    ],
    [
      63,
      38,
      0,
      14,
      32,
      "IMAGE"
    ],
    [
      65,
      39,
      0,
      14,
      33,
      "IMAGE"
    ],
    [
      67,
      40,
      0,
      14,
      34,
      "IMAGE"
    ],
    [
      69,
      41,
      0,
      14,
      35,
      "IMAGE"
    ],
    [
      71,
      42,
      0,
      14,
      36,
      "IMAGE"
    ]
  ],
  "groups": [
    {
      "id": 1,
      "title": "① 参考图像 · 9 张 I2VA 首帧 (ref_image_0 ~ 8)",
      "bounding": [
        -4644,
        -1586,
        1378,
        1192
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 2,
      "title": "② 文本与参数 · Prompt / 分辨率 / 时长 / LoRA 强度",
      "bounding": [
        -3194,
        -1586,
        488,
        2330
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 3,
      "title": "③ 加载 · UNET / video VAE / audio VAE / CLIP / 语义桥配置",
      "bounding": [
        -2694,
        -1586,
        642.9268188476562,
        1214.261329650879
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 4,
      "title": "④ 模型主干 Patch · SageAttn → 稀疏注意力 → FFN 分块",
      "bounding": [
        -2044,
        -1586,
        628.167724609375,
        1100.102310180664
      ],
      "color": "#a1309b",
      "flags": {}
    },
    {
      "id": 5,
      "title": "⑤ LOW 分支 LoRA 链 → DualClockSampler",
      "bounding": [
        -1394,
        -1586,
        569.9185546875,
        1080.0570068359375
      ],
      "color": "#b06634",
      "flags": {}
    },
    {
      "id": 6,
      "title": "⑥ HIGH 分支 LoRA 链 → 两遍细化 Mixer",
      "bounding": [
        -744,
        -1586,
        628.167724609375,
        1057.1813354492188
      ],
      "color": "#b06634",
      "flags": {}
    },
    {
      "id": 7,
      "title": "⑦ 双路条件构建 · LOW 736x416 / HIGH 自动尺寸 + SemanticBridge Apply",
      "bounding": [
        -91.67744293550162,
        -1584.3649200917343,
        519.6265625,
        1888
      ],
      "color": "#4b9e3f",
      "flags": {}
    },
    {
      "id": 8,
      "title": "⑧ PASS 1 · LOW 采样（全片粗采样）",
      "bounding": [
        456,
        -1586,
        478,
        1550
      ],
      "color": "#4b9e3f",
      "flags": {}
    },
    {
      "id": 9,
      "title": "⑨ 潜空间 2x 放大 → 两遍契约对齐",
      "bounding": [
        976.7180000000012,
        -1574.407999999993,
        478,
        1018
      ],
      "color": "#88a13f",
      "flags": {}
    },
    {
      "id": 10,
      "title": "⑩ PASS 2 · HIGH 细化采样",
      "bounding": [
        1507.1966666666676,
        -1573.9224444444337,
        572.6871093750001,
        1606
      ],
      "color": "#88a13f",
      "flags": {}
    },
    {
      "id": 11,
      "title": "⑪ 解码与成片输出 · AVDecode → MP4",
      "bounding": [
        2114.2370864209843,
        -1568.1939797989876,
        896.4649068468334,
        1032.9563265952988
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 12,
      "title": "⑫ 旁路分支 (Bypass) · Astra 重采样 / SaveVideo",
      "bounding": [
        3043.356835020522,
        -1562.7502469861593,
        488,
        1262
      ],
      "color": "#8a8a8a",
      "flags": {}
    },
    {
      "id": 16,
      "title": "音频",
      "bounding": [
        -673.5764840213093,
        -644.4725074716725,
        367.5338313704764,
        731.3039421485973
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 13,
      "title": "2音频3",
      "bounding": [
        -654.5595179967364,
        -159.74975857678157,
        309.5526576707198,
        223.56283423214245
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 14,
      "title": "2音频2",
      "bounding": [
        -656.5846990438973,
        -380.71951283377916,
        304.60221511099076,
        201.2858427133615
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 15,
      "title": "2音频1",
      "bounding": [
        -659.172430381937,
        -608.6648906976643,
        314.2780801140975,
        215.12457986896698
      ],
      "color": "#8A8",
      "flags": {}
    }
  ],
  "config": {},
  "extra": {
    "links_added_by_ue": [],
    "KKvideo_latentpreview": false,
    "0246.VERSION": [
      0,
      0,
      4
    ],
    "VHS_latentpreview": false,
    "workflow_title": "MiniMax H3 learned latent two-pass I2VA · upstream parity",
    "ds": {
      "scale": 0.13310000000000094,
      "offset": [
        7273.477865442094,
        4547.353812055402
      ]
    },
    "VHS_KeepIntermediate": true,
    "xzgGroups": {},
    "ue_links": [],
    "KKvideo_latentpreviewrate": 0,
    "VHS_MetadataImage": true,
    "pixaromaGroups": [],
    "VHS_latentpreviewrate": 0,
    "frontendVersion": "1.57.4"
  },
  "version": 0.4,
  "seed_widgets": {
    "11": 0
  }
};

export default minimaxBalancedSourceWorkflow;
