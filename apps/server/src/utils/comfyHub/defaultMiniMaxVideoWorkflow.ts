const minimaxSourceWorkflow = {
  "id": "e3f2b845-8f2c-4b5a-9caf-eac1029d3e7e",
  "revision": 0,
  "last_node_id": 295,
  "last_link_id": 480,
  "nodes": [
    {
      "id": 121,
      "type": "VAEDecodeAudio",
      "pos": [
        483.37530174526984,
        5071.850666458798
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
        481.1251005817566,
        4956.351068785824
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
      "order": 26,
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
        430302128465101,
        "randomize"
      ],
      "widgets_values_named": {
        "noise_seed": 430302128465101,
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
      "order": 39,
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
      "order": 25,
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
      "order": 33,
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
      "order": 32,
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
      "order": 23,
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
      "order": 31,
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
      "order": 30,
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
      "order": 24,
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
        524
      ],
      "flags": {
        "disabled": false
      },
      "order": 35,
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
          "link": 478
        },
        {
          "label": "ref_audios.ref_audio_1",
          "name": "ref_audios.ref_audio_1",
          "shape": 7,
          "type": "AUDIO",
          "link": 479
        },
        {
          "label": "ref_audios.ref_audio_2",
          "name": "ref_audios.ref_audio_2",
          "shape": 7,
          "type": "AUDIO",
          "link": 480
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
      "order": 36,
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
      "order": 40,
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
      "order": 38,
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
      "order": 34,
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
        "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors",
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
        -1794.036131332057,
        6006.46938644226
      ],
      "size": [
        270.0498225136391,
        401.72889198203484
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
      "order": 28,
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
      "order": 29,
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
        12
      ],
      "widgets_values_named": {
        "value": 12
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 163,
      "type": "INTConstant",
      "pos": [
        -1766.5957078329513,
        5875.94422970446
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
        "16:9 (Widescreen)",
        0.8,
        32
      ],
      "widgets_values_named": {
        "aspect_ratio": "16:9 (Widescreen)",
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
        327.097990937553,
        82
      ],
      "flags": {
        "disabled": false
      },
      "order": 37,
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
      "title": "H3 FL2V Turbo 4-step v1.2 LoRA",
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
        "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors",
        1.0000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors",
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
        948.7115096813595,
        310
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
            "filename": "LQ-_00356-audio.mp4",
            "fullpath": "/root/ComfyUI/output/LQ-_00356-audio.mp4",
            "metadata": {
              "kind": "video",
              "width": 1376,
              "height": 768,
              "duration": 12.25,
              "fps": 24,
              "frame_count": 294
            },
            "workflow": "LQ-_00356.png",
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
            "filename": "LQ-_00356-audio.mp4",
            "fullpath": "/root/ComfyUI/output/LQ-_00356-audio.mp4",
            "metadata": {
              "kind": "video",
              "width": 1376,
              "height": 768,
              "duration": 12.25,
              "fps": 24,
              "frame_count": 294
            },
            "workflow": "LQ-_00356.png",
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
      "type": "LoadAudio",
      "pos": [
        -1369.8533720089656,
        6035.46423364818
      ],
      "size": [
        270,
        136
      ],
      "flags": {},
      "order": 20,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            478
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
      "id": 294,
      "type": "LoadAudio",
      "pos": [
        -1047.6647627192092,
        6035.946795768408
      ],
      "size": [
        270,
        136
      ],
      "flags": {},
      "order": 21,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            479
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
      "id": 295,
      "type": "LoadAudio",
      "pos": [
        -727.1978636151453,
        6035.9467957684055
      ],
      "size": [
        270,
        136
      ],
      "flags": {},
      "order": 22,
      "mode": 0,
      "inputs": [],
      "outputs": [
        {
          "name": "AUDIO",
          "type": "AUDIO",
          "links": [
            480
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
      478,
      293,
      0,
      136,
      10,
      "AUDIO"
    ],
    [
      479,
      294,
      0,
      136,
      11,
      "AUDIO"
    ],
    [
      480,
      295,
      0,
      136,
      12,
      "AUDIO"
    ],
    [
      325,
      173,
      0,
      136,
      13,
      "STRING"
    ],
    [
      321,
      171,
      0,
      136,
      14,
      "INT"
    ],
    [
      323,
      172,
      0,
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
      "scale": 0.6677756754232237,
      "offset": [
        2236.257296310132,
        -4643.615377708651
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
  "version": 0.4,
  "seed_widgets": {
    "129": 0
  }
};

export default minimaxSourceWorkflow;
