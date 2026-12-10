const minimaxSecondPassSourceWorkflow: Record<string, unknown> = {
  "id": "8bb5632a-0b78-4557-b79a-98d57bf38b7e",
  "revision": 0,
  "last_node_id": 310,
  "last_link_id": 521,
  "nodes": [
    {
      "id": 121,
      "type": "VAEDecodeAudio",
      "pos": [
        -2029.6701896753552,
        6632.712576612932
      ],
      "size": [
        230,
        60
      ],
      "flags": {
        "collapsed": false,
        "disabled": false
      },
      "order": 42,
      "mode": 0,
      "inputs": [
        {
          "label": "samples",
          "name": "samples",
          "type": "LATENT",
          "link": 501
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 515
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
        -2029.6701896753552,
        6512.712576612932
      ],
      "size": [
        230,
        60
      ],
      "flags": {
        "collapsed": false,
        "disabled": false
      },
      "order": 41,
      "mode": 0,
      "inputs": [
        {
          "label": "samples",
          "name": "samples",
          "type": "LATENT",
          "link": 491
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 514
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
        -3511.2476052648603,
        4837.822506101437
      ],
      "size": [
        377.2330078125,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 25,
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
      "id": 150,
      "type": "VAELoader",
      "pos": [
        -4274.9745504961165,
        5337.890629595975
      ],
      "size": [
        650,
        70
      ],
      "flags": {
        "disabled": false
      },
      "order": 0,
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
            509,
            515,
            521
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
      "id": 148,
      "type": "CLIPLoader",
      "pos": [
        -4264.9745504961165,
        5027.890141314725
      ],
      "size": [
        640,
        120
      ],
      "flags": {
        "disabled": false
      },
      "order": 1,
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
            513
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
      "id": 136,
      "type": "MiniMaxH3ReferenceToVideo",
      "pos": [
        -1973.8979362681346,
        4877.151640704585
      ],
      "size": [
        410,
        564
      ],
      "flags": {
        "disabled": false
      },
      "order": 28,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 513
        },
        {
          "label": "vae",
          "name": "vae",
          "shape": 7,
          "type": "VAE",
          "link": 511
        },
        {
          "label": "audio_vae",
          "name": "audio_vae",
          "shape": 7,
          "type": "VAE",
          "link": 509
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
          "link": 502
        },
        {
          "label": "ref_audios.ref_audio_1",
          "name": "ref_audios.ref_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": 503
        },
        {
          "label": "ref_audios.ref_audio_2",
          "name": "ref_audios.ref_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": 504
        },
        {
          "label": "prompt",
          "name": "prompt",
          "type": "STRING",
          "widget": {
            "name": "prompt"
          },
          "link": 505
        },
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 507
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 506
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
          "link": 479
        },
        {
          "name": "ref_images.ref_image_7",
          "shape": 7,
          "type": "IMAGE",
          "link": 480
        },
        {
          "name": "ref_images.ref_image_8",
          "shape": 7,
          "type": "IMAGE",
          "link": 481
        }
      ],
      "outputs": [
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "links": [
            484,
            485
          ]
        },
        {
          "label": "LATENT",
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            488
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
        -4264.9745504961165,
        5217.890141314725
      ],
      "size": [
        640,
        70
      ],
      "flags": {
        "disabled": false
      },
      "order": 2,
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
            487,
            511,
            514,
            520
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
        -3110.3911097347855,
        4827.817817225944
      ],
      "size": [
        250.2197723388672,
        342
      ],
      "flags": {
        "collapsed": false,
        "disabled": false
      },
      "order": 29,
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
      "id": 124,
      "type": "BasicScheduler",
      "pos": [
        -1487.8956445526808,
        5109.769271831205
      ],
      "size": [
        210,
        115.0249112568199
      ],
      "flags": {
        "disabled": false
      },
      "order": 39,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 519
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
          "link": null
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
            490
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
        12,
        1
      ],
      "widgets_values_named": {
        "scheduler": "simple",
        "steps": 12,
        "denoise": 1
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 153,
      "type": "ModelAttentionBackend",
      "pos": [
        -3512.593918741423,
        4909.312252195187
      ],
      "size": [
        353.2509765625,
        58
      ],
      "flags": {
        "disabled": false
      },
      "order": 27,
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
        -4272.9953024492415,
        4870.826176470975
      ],
      "size": [
        640,
        90
      ],
      "flags": {
        "disabled": false
      },
      "order": 3,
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
            "name": "minimax_h3_ref2va_pruned_int8_convrot.safetensors",
            "url": "https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors",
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
        -3637.397478782671,
        6837.986770714148
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 4,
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
        -2846.5826386609483,
        6817.333492444632
      ],
      "size": [
        258.81850595625406,
        395.04455691576095
      ],
      "flags": {
        "disabled": false
      },
      "order": 5,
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
        -2388.357522625536,
        6534.909896864853
      ],
      "size": [
        225,
        116
      ],
      "flags": {
        "collapsed": true,
        "disabled": false
      },
      "order": 26,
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
      "id": 283,
      "type": "LoadImage",
      "pos": [
        -3995.3913940106977,
        6836.692423732396
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 6,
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
        -4337.557426621447,
        6389.746184964643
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
        "guhaiImageValue": "jimeng-2026-11-27-7188-切换宫殿正面的拍摄视角。.png"
      },
      "widgets_values": [
        "jimeng-2026-11-27-7188-切换宫殿正面的拍摄视角。.png",
        "image"
      ],
      "widgets_values_named": {
        "image": "jimeng-2026-11-27-7188-切换宫殿正面的拍摄视角。.png",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 285,
      "type": "LoadImage",
      "pos": [
        -3991.1918505989015,
        6405.191723179246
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
        "guhaiImageValue": "KOOKAIGC-MinimaxH3-_00001_zniph_1796045629.jpg"
      },
      "widgets_values": [
        "KOOKAIGC-MinimaxH3-_00001_zniph_1796045629.jpg",
        "image"
      ],
      "widgets_values_named": {
        "image": "KOOKAIGC-MinimaxH3-_00001_zniph_1796045629.jpg",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 287,
      "type": "LoadImage",
      "pos": [
        -4338.191495173703,
        6841.964933697834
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
        -3624.2081846010115,
        6393.965415567917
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
        "guhaiImageValue": "jimeng-2026-10-31-6206-Cinematic full-body portrait photograph ....png"
      },
      "widgets_values": [
        "jimeng-2026-10-31-6206-Cinematic full-body portrait photograph ....png",
        "image"
      ],
      "widgets_values_named": {
        "image": "jimeng-2026-10-31-6206-Cinematic full-body portrait photograph ....png",
        "upload": "image"
      },
      "color": "#432",
      "bgcolor": "#653"
    },
    {
      "id": 138,
      "type": "PrimitiveStringMultiline",
      "pos": [
        -2537.153131361977,
        6404.223698270631
      ],
      "size": [
        416.4122924804687,
        511.1053161621094
      ],
      "flags": {
        "disabled": false
      },
      "order": 11,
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
            505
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
        "subject_definitions:\n<Picture 1>: The first reference image establishing the grand traditional Chinese palace terrace above a golden sea of clouds at sunset, featuring carved white marble balustrades, stone stairs, and sweeping eaves.\n<Subject 1>: A cold, sharp-featured silver-white-haired swordsman wearing an intricate silver-white brocade high-collar robe with lace trim, wielding a double-edged Jian sword with an ornate hilt, defined by the second reference image.\n<Subject 2>: A poised black-haired East Asian woman wearing flowing pale lavender-grey silk hanfu with silver embroidery, a dark burgundy sash, silver hairpins, and dangling earrings, defined by the third reference image.\n\nsummary:\n[reference generation] A cinematic wuxia duel on the sunset cloud-sea terrace of <Picture 1>. <Subject 1> launches a rapid sword thrust across the marble courtyard, while <Subject 2> evades with flowing silk sleeves and counters in a graceful yet lethal close-quarters clash along the cliffside balustrade.\n\nretention_analysis:\n<Picture 1> (guides [Shot 1], [Shot 2], [Shot 3]): partially_preserved - Retain the grand palace architecture, white marble terrace, carved balustrades, and golden sunset cloud sea backdrop.\n<Subject 1> (appears in [Shot 1], [Shot 2], [Shot 3]): fully_preserved - Maintain the silver-white windblown hair, piercing gaze, silver-embroidered white robe, and ornate sword design.\n<Subject 2> (appears in [Shot 1], [Shot 3]): fully_preserved - Preserve her long black hair, silver hair ornament, earrings, flowing lavender-grey hanfu, and dark burgundy waist sash.\n\ndetailed_description:\nCinematic Eastern wuxia film style, golden hour backlighting, natural cloth physics, and dynamic camera choreography.\n\n[Shot 1] Wide establishing tracking shot on the white marble terrace of <Picture 1> overlooking the golden sea of clouds. <Subject 1> stands near the palace steps on the left, while <Subject 2> stands beside the carved marble balustrade on the right. <Subject 1> suddenly dashes forward in a blur of white silk, lunging low with a straight sword thrust aimed at <Subject 2>.\n\n[Shot 2] At 00:03.500, fast medium close-up tracking <Subject 1>'s intense eyes and silver hair whipping in the wind as the gleaming blade slashes diagonally across the frame, sending golden dust motes and drifting cloud mist swirling in its wake.\n\n[Shot 3] At 00:06.500, dynamic low-angle arc shot near the cliffside balustrade. <Subject 2> pivots backward, whipping her long lavender-grey silk sleeve to deflect <Subject 1>'s blade with a sharp snap of fabric. She spins gracefully onto the marble railing, kicking off mid-air as <Subject 1> swings upward; her billowing sleeve wraps around the sword hilt, locking both fighters in a dramatic silhouette against the blazing sunset and parting clouds.\n\noverall_soundscape:\nHigh-altitude wind sweeping across the palace terrace, crisp footsteps on marble stone, the sharp metallic ring of a drawn sword slicing the air, explosive snaps of heavy silk sleeves, and muffled echoes through the cloud sea.\n\nnon_diegetic_music:\nDramatic traditional Chinese wuxia score featuring tense guzheng plucks and deep taiko percussion accelerating into soaring erhu and orchestral strings at the mid-air clash."
      ],
      "widgets_values_named": {
        "value": "subject_definitions:\n<Picture 1>: The first reference image establishing the grand traditional Chinese palace terrace above a golden sea of clouds at sunset, featuring carved white marble balustrades, stone stairs, and sweeping eaves.\n<Subject 1>: A cold, sharp-featured silver-white-haired swordsman wearing an intricate silver-white brocade high-collar robe with lace trim, wielding a double-edged Jian sword with an ornate hilt, defined by the second reference image.\n<Subject 2>: A poised black-haired East Asian woman wearing flowing pale lavender-grey silk hanfu with silver embroidery, a dark burgundy sash, silver hairpins, and dangling earrings, defined by the third reference image.\n\nsummary:\n[reference generation] A cinematic wuxia duel on the sunset cloud-sea terrace of <Picture 1>. <Subject 1> launches a rapid sword thrust across the marble courtyard, while <Subject 2> evades with flowing silk sleeves and counters in a graceful yet lethal close-quarters clash along the cliffside balustrade.\n\nretention_analysis:\n<Picture 1> (guides [Shot 1], [Shot 2], [Shot 3]): partially_preserved - Retain the grand palace architecture, white marble terrace, carved balustrades, and golden sunset cloud sea backdrop.\n<Subject 1> (appears in [Shot 1], [Shot 2], [Shot 3]): fully_preserved - Maintain the silver-white windblown hair, piercing gaze, silver-embroidered white robe, and ornate sword design.\n<Subject 2> (appears in [Shot 1], [Shot 3]): fully_preserved - Preserve her long black hair, silver hair ornament, earrings, flowing lavender-grey hanfu, and dark burgundy waist sash.\n\ndetailed_description:\nCinematic Eastern wuxia film style, golden hour backlighting, natural cloth physics, and dynamic camera choreography.\n\n[Shot 1] Wide establishing tracking shot on the white marble terrace of <Picture 1> overlooking the golden sea of clouds. <Subject 1> stands near the palace steps on the left, while <Subject 2> stands beside the carved marble balustrade on the right. <Subject 1> suddenly dashes forward in a blur of white silk, lunging low with a straight sword thrust aimed at <Subject 2>.\n\n[Shot 2] At 00:03.500, fast medium close-up tracking <Subject 1>'s intense eyes and silver hair whipping in the wind as the gleaming blade slashes diagonally across the frame, sending golden dust motes and drifting cloud mist swirling in its wake.\n\n[Shot 3] At 00:06.500, dynamic low-angle arc shot near the cliffside balustrade. <Subject 2> pivots backward, whipping her long lavender-grey silk sleeve to deflect <Subject 1>'s blade with a sharp snap of fabric. She spins gracefully onto the marble railing, kicking off mid-air as <Subject 1> swings upward; her billowing sleeve wraps around the sword hilt, locking both fighters in a dramatic silhouette against the blazing sunset and parting clouds.\n\noverall_soundscape:\nHigh-altitude wind sweeping across the palace terrace, crisp footsteps on marble stone, the sharp metallic ring of a drawn sword slicing the air, explosive snaps of heavy silk sleeves, and muffled echoes through the cloud sea.\n\nnon_diegetic_music:\nDramatic traditional Chinese wuxia score featuring tense guzheng plucks and deep taiko percussion accelerating into soaring erhu and orchestral strings at the mid-air clash."
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 289,
      "type": "LoadImage",
      "pos": [
        -3656.5951531898113,
        7300.801046068335
      ],
      "size": [
        270,
        314
      ],
      "flags": {
        "disabled": false
      },
      "order": 12,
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
          "links": [
            481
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
        -4004.9589386202497,
        7296.296655820718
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
          "links": [
            480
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
        -4357.389169580846,
        7304.779209052021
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
          "links": [
            479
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
        -2833.9682206925268,
        6678.349879924066
      ],
      "size": [
        257.0932922363281,
        68.39314270019531
      ],
      "flags": {
        "disabled": false
      },
      "order": 15,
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
        12
      ],
      "widgets_values_named": {
        "value": 12
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 123,
      "type": "KSamplerSelect",
      "pos": [
        -1492.889425825933,
        4979.930992363823
      ],
      "size": [
        218.75160369387754,
        58.0199290054552
      ],
      "flags": {
        "disabled": false
      },
      "order": 16,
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
            489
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
        -2842.0026400641177,
        6407.872679984522
      ],
      "size": [
        270,
        170
      ],
      "flags": {
        "disabled": false
      },
      "order": 17,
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
            507
          ]
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "links": [
            506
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
        "16:9 (Widescreen)",
        1,
        32
      ],
      "widgets_values_named": {
        "aspect_ratio": "16:9 (Widescreen)",
        "megapixels": 1,
        "multiple": 32
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 151,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -3515.876382808575,
        5044.176098908769
      ],
      "size": [
        384.1394653320313,
        82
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
            499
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
        -2050.089469149373,
        6385.698189133833
      ],
      "size": [
        1451.6314697265625,
        1123.0501226380813
      ],
      "flags": {
        "disabled": false
      },
      "order": 43,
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
        "crf": 19,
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
            "filename": "LQ-_00345-audio.mp4",
            "fullpath": "/root/ComfyUI/output/LQ-_00345-audio.mp4",
            "metadata": {
              "kind": "video",
              "width": 1376,
              "height": 768,
              "duration": 12.25,
              "fps": 24,
              "frame_count": 294
            },
            "workflow": "LQ-_00345.png",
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
        "crf": 19,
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
            "filename": "LQ-_00345-audio.mp4",
            "fullpath": "/root/ComfyUI/output/LQ-_00345-audio.mp4",
            "metadata": {
              "kind": "video",
              "width": 1376,
              "height": 768,
              "duration": 12.25,
              "fps": 24,
              "frame_count": 294
            },
            "workflow": "LQ-_00345.png",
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
    },
    {
      "id": 293,
      "type": "SelfLiftH3Sampler",
      "pos": [
        -1232.724963207285,
        4970.779387982535
      ],
      "size": [
        379.6607421875,
        438
      ],
      "flags": {
        "disabled": false
      },
      "order": 40,
      "mode": 0,
      "inputs": [
        {
          "name": "model",
          "type": "MODEL",
          "link": 518
        },
        {
          "name": "positive",
          "type": "CONDITIONING",
          "link": 484
        },
        {
          "name": "negative",
          "type": "CONDITIONING",
          "link": 486
        },
        {
          "name": "vae",
          "type": "VAE",
          "link": 487
        },
        {
          "name": "latent_image",
          "type": "LATENT",
          "link": 488
        },
        {
          "name": "sampler",
          "type": "SAMPLER",
          "link": 489
        },
        {
          "name": "sigmas",
          "type": "SIGMAS",
          "link": 490
        },
        {
          "name": "model_hires",
          "shape": 7,
          "type": "MODEL",
          "link": null
        }
      ],
      "outputs": [
        {
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            491,
            501
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "SelfLiftH3Sampler"
      },
      "widgets_values": [
        652861069307469,
        "randomize",
        1,
        6,
        0.5,
        0,
        0.5,
        1,
        "h3_upscaler_lms_v0.1.safetensors",
        false,
        true
      ],
      "widgets_values_named": {
        "seed": 652861069307469,
        "control_after_generate": "randomize",
        "cfg": 1,
        "transition_step": 6,
        "lowres_scale": 0.5,
        "rho": 0,
        "w_min": 0.5,
        "w_max": 1,
        "upscaler_model": "h3_upscaler_lms_v0.1.safetensors",
        "highres_tiling": false,
        "upscaler_unload": true
      }
    },
    {
      "id": 294,
      "type": "ConditioningZeroOut",
      "pos": [
        -1473.146960459497,
        5282.989511447246
      ],
      "size": [
        140,
        26
      ],
      "flags": {
        "disabled": false
      },
      "order": 30,
      "mode": 0,
      "inputs": [
        {
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 485
        }
      ],
      "outputs": [
        {
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            486
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ConditioningZeroOut"
      }
    },
    {
      "id": 296,
      "type": "MiniMaxH3SigmaShift",
      "pos": [
        -1485.0226121234207,
        4843.171839328311
      ],
      "size": [
        210,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 36,
      "mode": 0,
      "inputs": [
        {
          "name": "model",
          "type": "MODEL",
          "link": 500
        }
      ],
      "outputs": [
        {
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            494
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxH3SigmaShift"
      },
      "widgets_values": [
        12,
        3
      ],
      "widgets_values_named": {
        "shift_video": 12,
        "shift_audio": 3
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 297,
      "type": "MiniMaxChunkFeedForward",
      "pos": [
        -1246.1487934927634,
        4841.674330453996
      ],
      "size": [
        256.38046875,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 37,
      "mode": 0,
      "inputs": [
        {
          "name": "model",
          "type": "MODEL",
          "link": 494
        }
      ],
      "outputs": [
        {
          "name": "model",
          "type": "MODEL",
          "links": [
            517
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MiniMaxChunkFeedForward"
      },
      "widgets_values": [
        2,
        4096
      ],
      "widgets_values_named": {
        "chunks": 2,
        "seq_threshold": 4096
      },
      "color": "#2a363b",
      "bgcolor": "#3f5159"
    },
    {
      "id": 298,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -2449.0725410865375,
        4839.0150989474705
      ],
      "size": [
        384.1394653320313,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 32,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 499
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
            496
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
        "H3_Combat_V2.safetensors",
        0.65
      ],
      "widgets_values_named": {
        "lora_name": "H3_Combat_V2.safetensors",
        "strength_model": 0.65
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 299,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -2453.156656198314,
        4979.236384451798
      ],
      "size": [
        384.1394653320313,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 33,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 496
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
            497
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
        "H3_Fight_Flow_V1.safetensors",
        0.35
      ],
      "widgets_values_named": {
        "lora_name": "H3_Fight_Flow_V1.safetensors",
        "strength_model": 0.35
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 300,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -2451.7952844943884,
        5122.180413363975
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
          "link": 497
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
            498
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
        "Motion_Repair_V2.safetensors",
        0.35
      ],
      "widgets_values_named": {
        "lora_name": "Motion_Repair_V2.safetensors",
        "strength_model": 0.35
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 301,
      "type": "LoraLoaderBypassModelOnly",
      "pos": [
        -2447.7111693826114,
        5270.569929091854
      ],
      "size": [
        384.1394653320313,
        82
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
          "link": 498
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
            500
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
        "motion_speed_slider_mmh3_v1.1.safetensors",
        3
      ],
      "widgets_values_named": {
        "lora_name": "motion_speed_slider_mmh3_v1.1.safetensors",
        "strength_model": 3
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 303,
      "type": "忽略多组孤海",
      "pos": [
        -3957.896023909639,
        5855.299990768283
      ],
      "size": [
        350,
        81.29197744053636
      ],
      "flags": {},
      "order": 18,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "Node name for S&R": "忽略多组孤海",
        "guhai_ig_filter": "武戏",
        "guhai_ig_mode": "default",
        "guhai_ig_active": null,
        "guhai_ig_active_set": [
          "大模型",
          "Sampling",
          "Conditioning",
          "输出视频",
          "加速",
          "输入参数",
          "比例/尺寸",
          "时长",
          "输入提示词",
          "1图像3",
          "1图像2",
          "1图像1",
          "武戏LORA",
          "3预览"
        ],
        "guhai_ig_name_color": "#a89961",
        "guhai_ig_disable": false,
        "guhai_ig_sort_order": "position",
        "guhai_ig_color_filter": "none",
        "guhai_ig_ui_scale": 1
      },
      "widgets_values": [
        ""
      ],
      "widgets_values_named": {
        "guhai_ig": ""
      },
      "color": "#4E464A",
      "bgcolor": "#4E464A"
    },
    {
      "id": 304,
      "type": "忽略多组孤海",
      "pos": [
        -4355.940884156379,
        5759.180991735679
      ],
      "size": [
        350,
        456
      ],
      "flags": {},
      "order": 19,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "Node name for S&R": "忽略多组孤海",
        "guhai_ig_filter": "1图像",
        "guhai_ig_mode": "default",
        "guhai_ig_active": null,
        "guhai_ig_active_set": [
          "大模型",
          "Sampling",
          "Conditioning",
          "输出视频",
          "加速",
          "输入参数",
          "比例/尺寸",
          "时长",
          "输入提示词",
          "1图像3",
          "1图像2",
          "1图像1",
          "武戏LORA",
          "3预览",
          "1图像4",
          "1图像5",
          "音频",
          "2音频2",
          "2音频1",
          "2音频3",
          "1图像6",
          "1图像7",
          "1图像8",
          "1图像9",
          "加载图像"
        ],
        "guhai_ig_name_color": "#a89961",
        "guhai_ig_disable": false,
        "guhai_ig_sort_order": "position",
        "guhai_ig_color_filter": "none",
        "guhai_ig_ui_scale": 1
      },
      "widgets_values": [
        ""
      ],
      "widgets_values_named": {
        "guhai_ig": ""
      },
      "color": "#4E464A",
      "bgcolor": "#4E464A"
    },
    {
      "id": 305,
      "type": "LoadAudio",
      "pos": [
        -3230.7512710317137,
        6378.257504170828
      ],
      "size": [
        270,
        136
      ],
      "flags": {
        "disabled": false
      },
      "order": 20,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            502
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
      "id": 306,
      "type": "LoadAudio",
      "pos": [
        -3229.161728929807,
        6600.966438907102
      ],
      "size": [
        270,
        136
      ],
      "flags": {
        "disabled": false
      },
      "order": 21,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            503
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
      "id": 307,
      "type": "LoadAudio",
      "pos": [
        -3227.505805893577,
        6835.731276417136
      ],
      "size": [
        270,
        136
      ],
      "flags": {
        "disabled": false
      },
      "order": 22,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            504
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
      "id": 308,
      "type": "忽略多组孤海",
      "pos": [
        -3951.3057772090137,
        6006.509717695738
      ],
      "size": [
        350,
        199.04716974567327
      ],
      "flags": {},
      "order": 23,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "Node name for S&R": "忽略多组孤海",
        "guhai_ig_filter": "2音频",
        "guhai_ig_mode": "default",
        "guhai_ig_active": null,
        "guhai_ig_active_set": [
          "大模型",
          "Sampling",
          "Conditioning",
          "输出视频",
          "加速",
          "输入参数",
          "比例/尺寸",
          "时长",
          "输入提示词",
          "1图像3",
          "1图像2",
          "1图像1",
          "武戏LORA",
          "3预览",
          "2音频1",
          "2音频2",
          "2音频3",
          "1图像4",
          "音频"
        ],
        "guhai_ig_name_color": "#a89961",
        "guhai_ig_disable": false,
        "guhai_ig_sort_order": "position",
        "guhai_ig_color_filter": "none",
        "guhai_ig_ui_scale": 1
      },
      "widgets_values": [
        ""
      ],
      "widgets_values_named": {
        "guhai_ig": ""
      },
      "color": "#4E464A",
      "bgcolor": "#4E464A"
    },
    {
      "id": 309,
      "type": "ModelPreviewOverrideKJ",
      "pos": [
        -3509.266555625765,
        5249.38959694326
      ],
      "size": [
        1012.9288275920348,
        995.41998512382
      ],
      "flags": {
        "disabled": false
      },
      "order": 38,
      "mode": 0,
      "inputs": [
        {
          "name": "model",
          "type": "MODEL",
          "link": 517
        },
        {
          "name": "vae",
          "shape": 7,
          "type": "VAE",
          "link": 520
        },
        {
          "name": "audio_vae",
          "shape": 7,
          "type": "VAE",
          "link": 521
        }
      ],
      "outputs": [
        {
          "name": "MODEL",
          "type": "MODEL",
          "links": [
            518,
            519
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ModelPreviewOverrideKJ"
      },
      "widgets_values": [
        1024,
        80,
        true,
        24,
        8,
        "taeh3.safetensors",
        ""
      ],
      "widgets_values_named": {
        "max_resolution": 1024,
        "jpeg_quality": 80,
        "suppress_default_preview": true,
        "preview_frames": 24,
        "preview_fps": 8,
        "tiny_vae": "taeh3.safetensors",
        "preview": ""
      }
    },
    {
      "id": 310,
      "type": "忽略多组孤海",
      "pos": [
        -3954.6094022711272,
        5722.655948130429
      ],
      "size": [
        350,
        64
      ],
      "flags": {
        "disabled": false
      },
      "order": 24,
      "mode": 0,
      "inputs": [],
      "outputs": [],
      "properties": {
        "Node name for S&R": "忽略多组孤海",
        "guhai_ig_filter": "预览",
        "guhai_ig_mode": "default",
        "guhai_ig_active": null,
        "guhai_ig_active_set": [
          "大模型",
          "Sampling",
          "Conditioning",
          "输出视频",
          "加速",
          "输入参数",
          "比例/尺寸",
          "时长",
          "输入提示词",
          "1图像3",
          "1图像2",
          "1图像1",
          "武戏LORA",
          "3预览"
        ],
        "guhai_ig_name_color": "#a89961",
        "guhai_ig_disable": false,
        "guhai_ig_sort_order": "position",
        "guhai_ig_color_filter": "none",
        "guhai_ig_ui_scale": 1
      },
      "widgets_values": [
        ""
      ],
      "widgets_values_named": {
        "guhai_ig": ""
      },
      "color": "#4E464A",
      "bgcolor": "#4E464A"
    }
  ],
  "links": [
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
      477,
      155,
      0,
      151,
      0,
      "MODEL"
    ],
    [
      484,
      136,
      0,
      293,
      1,
      "CONDITIONING"
    ],
    [
      485,
      136,
      0,
      294,
      0,
      "CONDITIONING"
    ],
    [
      486,
      294,
      0,
      293,
      2,
      "CONDITIONING"
    ],
    [
      487,
      149,
      0,
      293,
      3,
      "VAE"
    ],
    [
      488,
      136,
      1,
      293,
      4,
      "LATENT"
    ],
    [
      489,
      123,
      0,
      293,
      5,
      "SAMPLER"
    ],
    [
      490,
      124,
      0,
      293,
      6,
      "SIGMAS"
    ],
    [
      491,
      293,
      0,
      122,
      0,
      "LATENT"
    ],
    [
      494,
      296,
      0,
      297,
      0,
      "MODEL"
    ],
    [
      496,
      298,
      0,
      299,
      0,
      "MODEL"
    ],
    [
      497,
      299,
      0,
      300,
      0,
      "MODEL"
    ],
    [
      498,
      300,
      0,
      301,
      0,
      "MODEL"
    ],
    [
      499,
      151,
      0,
      298,
      0,
      "MODEL"
    ],
    [
      500,
      301,
      0,
      296,
      0,
      "MODEL"
    ],
    [
      501,
      293,
      0,
      121,
      0,
      "LATENT"
    ],
    [
      514,
      149,
      0,
      122,
      1,
      "VAE"
    ],
    [
      515,
      150,
      0,
      121,
      1,
      "VAE"
    ],
    [
      517,
      297,
      0,
      309,
      0,
      "MODEL"
    ],
    [
      518,
      309,
      0,
      293,
      0,
      "MODEL"
    ],
    [
      519,
      309,
      0,
      124,
      0,
      "MODEL"
    ],
    [
      520,
      149,
      0,
      309,
      1,
      "VAE"
    ],
    [
      521,
      150,
      0,
      309,
      2,
      "VAE"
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
      513,
      148,
      0,
      136,
      0,
      "CLIP"
    ],
    [
      511,
      149,
      0,
      136,
      1,
      "VAE"
    ],
    [
      509,
      150,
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
      502,
      305,
      0,
      136,
      10,
      "AUDIO"
    ],
    [
      503,
      306,
      0,
      136,
      11,
      "AUDIO"
    ],
    [
      504,
      307,
      0,
      136,
      12,
      "AUDIO"
    ],
    [
      505,
      138,
      0,
      136,
      13,
      "STRING"
    ],
    [
      507,
      115,
      0,
      136,
      14,
      "INT"
    ],
    [
      506,
      115,
      1,
      136,
      15,
      "INT"
    ],
    [
      275,
      131,
      1,
      136,
      16,
      "INT"
    ],
    [
      473,
      287,
      0,
      136,
      18,
      "IMAGE"
    ],
    [
      474,
      283,
      0,
      136,
      19,
      "IMAGE"
    ],
    [
      475,
      286,
      0,
      136,
      20,
      "IMAGE"
    ],
    [
      479,
      291,
      0,
      136,
      21,
      "IMAGE"
    ],
    [
      480,
      290,
      0,
      136,
      22,
      "IMAGE"
    ],
    [
      481,
      289,
      0,
      136,
      23,
      "IMAGE"
    ]
  ],
  "groups": [
    {
      "id": 1,
      "title": "大模型",
      "bounding": [
        -4314.2968161211165,
        4760.297856158475,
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
        -1508.0397711880357,
        4771.398694496762,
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
        -2015.0382560923533,
        4775.441191485835,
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
        -2069.670189675356,
        6292.712576612932,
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
        -4386.414803203082,
        6272.013926617116,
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
        -3521.2476052648603,
        4762.667720945187,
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
        -2862.002640064118,
        6290.672484672022,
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
        -2852.0026400641177,
        6334.272582328272,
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
        -2851.4557650641177,
        6609.242308890772,
        291.3477783203125,
        154.84408569335938
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 10,
      "title": "输入提示词",
      "bounding": [
        -2541.3734896734927,
        6339.026976859522,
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
        -3656.047571889005,
        6761.727174070788,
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
        -3662.4401347026815,
        6315.582285992113,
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
        -4020.4028853315813,
        6759.003714935329,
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
        -4022.785829386363,
        6315.379878826953,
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
        -4360.972563370772,
        6754.489108722301,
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
        -4364.92178731211,
        6312.01323795635,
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
        -3675.245246296147,
        7224.541449424975,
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
        -4039.6005597387248,
        7221.817990289516,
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
        -4380.170237777916,
        7217.303384076488,
        313.42462188556624,
        428.41998150963263
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 42,
      "title": "武戏LORA",
      "bounding": [
        -2463.156656198314,
        4769.0150989474705,
        409.584952147734,
        593.5548301443841
      ],
      "color": "#3f789e",
      "flags": {}
    },
    {
      "id": 43,
      "title": "音频",
      "bounding": [
        -3261.0030815033315,
        6280.129989626913,
        367.5338313704764,
        731.3039421485973
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 44,
      "title": "2音频2",
      "bounding": [
        -3244.011296525919,
        6543.8829842648065,
        304.60221511099076,
        201.2858427133615
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 45,
      "title": "2音频1",
      "bounding": [
        -3246.5990278639592,
        6315.937606400921,
        314.2780801140975,
        215.12457986896698
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 47,
      "title": "2音频3",
      "bounding": [
        -3241.9861154787586,
        6764.852738521804,
        309.5526576707198,
        223.56283423214245
      ],
      "color": "#8A8",
      "flags": {}
    },
    {
      "id": 48,
      "title": "3预览",
      "bounding": [
        -3523.0816395738307,
        5196.849498933709,
        1042.6983494389078,
        1068.355857049899
      ],
      "color": "#3f789e",
      "flags": {}
    }
  ],
  "config": {},
  "extra": {
    "ds": {
      "scale": 0.607068795839308,
      "offset": [
        3609.6136963453114,
        -4708.716318142996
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

export default minimaxSecondPassSourceWorkflow;
