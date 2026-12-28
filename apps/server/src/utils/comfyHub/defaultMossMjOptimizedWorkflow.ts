const mossMjOptimizedSourceWorkflow: Record<string, unknown> = {
  "id": "7d014a6f-7489-4474-9f38-4693f56dc0b4",
  "revision": 1,
  "last_node_id": 466,
  "last_link_id": 705,
  "nodes": [
    {
      "id": 16,
      "type": "KSampler",
      "pos": [
        2085.057054320047,
        576.2034916275326
      ],
      "size": [
        292,
        695
      ],
      "flags": {},
      "order": 20,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 591
        },
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "link": 672
        },
        {
          "label": "negative",
          "name": "negative",
          "type": "CONDITIONING",
          "link": 673
        },
        {
          "label": "latent_image",
          "name": "latent_image",
          "type": "LATENT",
          "link": 678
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
          "label": "steps",
          "name": "steps",
          "type": "INT",
          "widget": {
            "name": "steps"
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
          "label": "sampler_name",
          "name": "sampler_name",
          "type": "COMBO",
          "widget": {
            "name": "sampler_name"
          },
          "link": null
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
          "label": "LATENT",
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
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "scheduler": true,
          "denoise": true,
          "seed": true,
          "cfg": true,
          "sampler_name": true,
          "steps": true
        }
      },
      "widgets_values": [
        616111572564915,
        "randomize",
        35,
        2.5,
        "euler",
        "simple",
        1
      ],
      "widgets_values_named": {
        "seed": 616111572564915,
        "control_after_generate": "randomize",
        "steps": 35,
        "cfg": 2.5,
        "sampler_name": "euler",
        "scheduler": "simple",
        "denoise": 1
      }
    },
    {
      "id": 19,
      "type": "ResolutionSelector",
      "pos": [
        836.2885048835356,
        277.81382571015786
      ],
      "size": [
        435,
        170
      ],
      "flags": {},
      "order": 0,
      "mode": 0,
      "showAdvanced": true,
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
            668
          ]
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "links": [
            669
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ResolutionSelector",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "preview": true,
          "aspect_ratio": true,
          "megapixels": true,
          "multiple": true
        }
      },
      "widgets_values": [
        "16:9 (Widescreen)",
        2,
        8
      ],
      "widgets_values_named": {
        "aspect_ratio": "16:9 (Widescreen)",
        "megapixels": 2,
        "multiple": 8
      },
      "color": "#233",
      "bgcolor": "#355"
    },
    {
      "id": 22,
      "type": "EmptyLatentImage",
      "pos": [
        1414.4254111804753,
        890.1997542057284
      ],
      "size": [
        278,
        106
      ],
      "flags": {
        "collapsed": false
      },
      "order": 9,
      "mode": 0,
      "inputs": [
        {
          "label": "width",
          "name": "width",
          "type": "INT",
          "widget": {
            "name": "width"
          },
          "link": 668
        },
        {
          "label": "height",
          "name": "height",
          "type": "INT",
          "widget": {
            "name": "height"
          },
          "link": 669
        },
        {
          "label": "batch_size",
          "name": "batch_size",
          "type": "INT",
          "widget": {
            "name": "batch_size"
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
            678
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "EmptyLatentImage",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "batch_size": true,
          "width": true,
          "height": true
        }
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
        2419.737016871095,
        584.2544722045574
      ],
      "size": [
        179.9,
        55
      ],
      "flags": {
        "collapsed": false
      },
      "order": 21,
      "mode": 0,
      "inputs": [
        {
          "label": "samples",
          "name": "samples",
          "type": "LATENT",
          "link": 27
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 671
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            702
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {}
      },
      "color": "#332922",
      "bgcolor": "#593930"
    },
    {
      "id": 25,
      "type": "CLIPTextEncode",
      "pos": [
        1807.778195174893,
        511.08231071041433
      ],
      "size": [
        218.9,
        88
      ],
      "flags": {
        "collapsed": false
      },
      "order": 11,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 30
        },
        {
          "label": "text",
          "name": "text",
          "type": "STRING",
          "widget": {
            "name": "text"
          },
          "link": 670
        }
      ],
      "outputs": [
        {
          "label": "CONDITIONING",
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            672
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPTextEncode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "text": true
        }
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
        1815.3672335678393,
        665.0110799960589
      ],
      "size": [
        218.9,
        88
      ],
      "flags": {
        "collapsed": false
      },
      "order": 10,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 31
        },
        {
          "label": "text",
          "name": "text",
          "type": "STRING",
          "widget": {
            "name": "text"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "CONDITIONING",
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            673
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPTextEncode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "text": true
        }
      },
      "widgets_values": [
        "2D anime, cel shading, cartoon face, oversized anime eyes, thick outlines, flat shading, exaggerated facial proportions, mature woman, sharp jawline, prominent cheekbones, heavy makeup, doll-like plastic skin, waxy skin, rigid hair clumps, artificial hair strands, excessive sharpness, harsh contrast, oversaturated colors, flat lighting, cluttered background, multiple characters, text, watermark"
      ],
      "widgets_values_named": {
        "text": "2D anime, cel shading, cartoon face, oversized anime eyes, thick outlines, flat shading, exaggerated facial proportions, mature woman, sharp jawline, prominent cheekbones, heavy makeup, doll-like plastic skin, waxy skin, rigid hair clumps, artificial hair strands, excessive sharpness, harsh contrast, oversaturated colors, flat lighting, cluttered background, multiple characters, text, watermark"
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 27,
      "type": "VAELoader",
      "pos": [
        1400,
        755
      ],
      "size": [
        386.31575698223514,
        58
      ],
      "flags": {},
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
            671
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "vae_name": true
        }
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
        1400,
        440
      ],
      "size": [
        370,
        95
      ],
      "flags": {},
      "order": 2,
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
            588
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "weight_dtype": true,
          "unet_name": true
        }
      },
      "widgets_values": [
        "moss_image_sft_int8_convrot.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "moss_image_sft_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 29,
      "type": "CLIPLoader",
      "pos": [
        1400,
        585
      ],
      "size": [
        382.4257030394924,
        108.2875842536705
      ],
      "flags": {},
      "order": 3,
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
            30,
            31
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPLoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "clip_name": true,
          "type": true,
          "device": true
        }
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
        160.55445986920353,
        263.4546663615355
      ],
      "size": [
        650.614300357455,
        784.8392635396372
      ],
      "flags": {},
      "order": 4,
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
            670,
            705
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "PrimitiveStringMultiline",
        "cnr_id": "comfy-core",
        "hasSecondTab": false,
        "ver": "0.16.3",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.7"
        },
        "widget_ue_connectable": {
          "value": true
        },
        "secondTabText": "Send Back",
        "enableTabs": false,
        "secondTabOffset": 80,
        "tabWidth": 65,
        "secondTabWidth": 65,
        "tabXOffset": 10
      },
      "widgets_values": [
        "这是一张采用3:4竖向构图的半写实柔焦胶片风人像，机位贴近木地板大幅仰拍，拍摄距离极近，采用28mm广角镜头将向前伸展的手臂与后仰的躯体拉出极富戏剧性的纵深透视，融合细腻胶片颗粒与半写实插画笔触。画面想传递一种平安夜深夜烛火与松香围绕下，慵懒、带点掌控感的迷离邀约——主角是一位二十五岁的东亚年轻女性，肤色在烛光与树灯暖光下呈现细腻暖白并透着微弱光泽，她微微仰着脸，眼睑半敛，目光带着慵懒与掌控一切的深邃感看向镜头，下唇轻启，神情既柔和又带着致命的吸引力。\n\n她的深棕黑长发剪成带有自然碎层的松散双低马尾，发尾散落在肩头与地板上，带着松散随意的微乱睡感。头顶发丝自然分缝，额前是参差不齐的轻薄碎刘海，几根细发落在额角与颧骨旁，两侧碎发顺着下颌垂落，侧后方圣诞树彩灯穿透发丝，在发丝边缘勾勒出五彩斑斓与浅金交织的柔和轮廓光。\n\n她穿着一件浅香槟色宽松真丝衬衫，衣扣随意解开前两颗，布面泛着细腻微光与自然垂坠褶皱，外面随意搭着一件松垮的浅杏色针织披肩，下身穿着白色棉质短裤与浅白色中筒棉袜，手腕上戴着一条细金链与红色编织细绳。\n\n她跪坐在铺着浅色厚地毯的房间内，双膝微开，身体向后仰倾，一只手向后撑地稳住重心，另一只前臂向前伸出、指尖虚虚指向镜头前方并微微勾起，借由向后倾斜的躯体、微仰的下颌与向前探出的手指把“拉近距离的隐秘邀请”具象化；画面近景前景是28mm广角镜头极近处被放大并微弱虚化的前伸指尖、白袜边缘与散落的圣诞松枝卡片，人物面部与后倾的上身居于中景视觉中心，上方留出圣诞树顶与暖光天花板层次。\n\n远景是平安夜点缀着星星灯光的小型圣诞树、桌上点燃的复古蜡烛与窗外幽蓝的夜色，远处的烛光在浅景深下化作柔和的暖金、琥珀色与微红光晕。侧后方暖调彩灯与烛光打在她的发梢、真丝光泽与指尖边缘，室内漫射光均匀托起面部阴影。\n\n画面以香槟色、柔白、圣诞暖金与暗部暖褐为主调，反差柔和通透，叠加明显的柔雾扩散、细密胶片颗粒与偏暖调复古胶片滤镜，人物半敛的眼睫、前伸指尖与真丝质感清晰温润，整体带着梦幻、亲密而充满掌控感的平安夜浪漫张力。\n\n请保持单人画面、二十五岁东亚女性后仰指尖伸向镜头的神态、低扎双马尾碎层发、浅香槟真丝衬衫配白袜与28mm低机位广角跪坐后仰构图，不要出现多余人物、过度磨皮或肢体透视畸变。"
      ],
      "widgets_values_named": {
        "value": "这是一张采用3:4竖向构图的半写实柔焦胶片风人像，机位贴近木地板大幅仰拍，拍摄距离极近，采用28mm广角镜头将向前伸展的手臂与后仰的躯体拉出极富戏剧性的纵深透视，融合细腻胶片颗粒与半写实插画笔触。画面想传递一种平安夜深夜烛火与松香围绕下，慵懒、带点掌控感的迷离邀约——主角是一位二十五岁的东亚年轻女性，肤色在烛光与树灯暖光下呈现细腻暖白并透着微弱光泽，她微微仰着脸，眼睑半敛，目光带着慵懒与掌控一切的深邃感看向镜头，下唇轻启，神情既柔和又带着致命的吸引力。\n\n她的深棕黑长发剪成带有自然碎层的松散双低马尾，发尾散落在肩头与地板上，带着松散随意的微乱睡感。头顶发丝自然分缝，额前是参差不齐的轻薄碎刘海，几根细发落在额角与颧骨旁，两侧碎发顺着下颌垂落，侧后方圣诞树彩灯穿透发丝，在发丝边缘勾勒出五彩斑斓与浅金交织的柔和轮廓光。\n\n她穿着一件浅香槟色宽松真丝衬衫，衣扣随意解开前两颗，布面泛着细腻微光与自然垂坠褶皱，外面随意搭着一件松垮的浅杏色针织披肩，下身穿着白色棉质短裤与浅白色中筒棉袜，手腕上戴着一条细金链与红色编织细绳。\n\n她跪坐在铺着浅色厚地毯的房间内，双膝微开，身体向后仰倾，一只手向后撑地稳住重心，另一只前臂向前伸出、指尖虚虚指向镜头前方并微微勾起，借由向后倾斜的躯体、微仰的下颌与向前探出的手指把“拉近距离的隐秘邀请”具象化；画面近景前景是28mm广角镜头极近处被放大并微弱虚化的前伸指尖、白袜边缘与散落的圣诞松枝卡片，人物面部与后倾的上身居于中景视觉中心，上方留出圣诞树顶与暖光天花板层次。\n\n远景是平安夜点缀着星星灯光的小型圣诞树、桌上点燃的复古蜡烛与窗外幽蓝的夜色，远处的烛光在浅景深下化作柔和的暖金、琥珀色与微红光晕。侧后方暖调彩灯与烛光打在她的发梢、真丝光泽与指尖边缘，室内漫射光均匀托起面部阴影。\n\n画面以香槟色、柔白、圣诞暖金与暗部暖褐为主调，反差柔和通透，叠加明显的柔雾扩散、细密胶片颗粒与偏暖调复古胶片滤镜，人物半敛的眼睫、前伸指尖与真丝质感清晰温润，整体带着梦幻、亲密而充满掌控感的平安夜浪漫张力。\n\n请保持单人画面、二十五岁东亚女性后仰指尖伸向镜头的神态、低扎双马尾碎层发、浅香槟真丝衬衫配白袜与28mm低机位广角跪坐后仰构图，不要出现多余人物、过度磨皮或肢体透视畸变。"
      },
      "color": "#232",
      "bgcolor": "#353"
    },
    {
      "id": 394,
      "type": "LoraLoaderModelOnly",
      "pos": [
        2266.0809320023873,
        297.2911725984983
      ],
      "size": [
        288.806890360298,
        82
      ],
      "flags": {},
      "order": 15,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 650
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
            582
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {
          "lora_name": true,
          "strength_model": true
        }
      },
      "widgets_values": [
        "feverdream-epoch-07.safetensors",
        0.5
      ],
      "widgets_values_named": {
        "lora_name": "feverdream-epoch-07.safetensors",
        "strength_model": 0.5
      },
      "color": "#264338"
    },
    {
      "id": 395,
      "type": "LoraLoaderModelOnly",
      "pos": [
        2256.4134489237376,
        436.13070752688753
      ],
      "size": [
        283.5528257347478,
        82
      ],
      "flags": {},
      "order": 18,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 582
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
            591
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {
          "lora_name": true,
          "strength_model": true
        }
      },
      "widgets_values": [
        "TJFilmMossV3.safetensors",
        0.7000000000000002
      ],
      "widgets_values_named": {
        "lora_name": "TJFilmMossV3.safetensors",
        "strength_model": 0.7000000000000002
      },
      "color": "#264338"
    },
    {
      "id": 396,
      "type": "MOSSMergePreset",
      "pos": [
        1810,
        300
      ],
      "size": [
        440,
        156
      ],
      "flags": {
        "collapsed": false
      },
      "order": 12,
      "mode": 0,
      "inputs": [
        {
          "label": "base_model",
          "name": "base_model",
          "type": "MODEL",
          "link": 587
        },
        {
          "label": "sft_model",
          "name": "sft_model",
          "type": "MODEL",
          "link": 588
        },
        {
          "label": "preset",
          "name": "preset",
          "type": "COMBO",
          "widget": {
            "name": "preset"
          },
          "link": null
        },
        {
          "label": "strength",
          "name": "strength",
          "type": "FLOAT",
          "widget": {
            "name": "strength"
          },
          "link": null
        },
        {
          "label": "merge_info",
          "name": "merge_info",
          "type": "STRING",
          "widget": {
            "name": "merge_info"
          },
          "link": null
        },
        {
          "label": "m_video_embedder",
          "name": "m_video_embedder",
          "type": "FLOAT",
          "widget": {
            "name": "m_video_embedder"
          },
          "link": null
        },
        {
          "label": "m_text_proj",
          "name": "m_text_proj",
          "type": "FLOAT",
          "widget": {
            "name": "m_text_proj"
          },
          "link": null
        },
        {
          "label": "m_text_block0",
          "name": "m_text_block0",
          "type": "FLOAT",
          "widget": {
            "name": "m_text_block0"
          },
          "link": null
        },
        {
          "label": "m_text_block1",
          "name": "m_text_block1",
          "type": "FLOAT",
          "widget": {
            "name": "m_text_block1"
          },
          "link": null
        },
        {
          "label": "m_time",
          "name": "m_time",
          "type": "FLOAT",
          "widget": {
            "name": "m_time"
          },
          "link": null
        },
        {
          "label": "m_shared",
          "name": "m_shared",
          "type": "FLOAT",
          "widget": {
            "name": "m_shared"
          },
          "link": null
        },
        {
          "label": "m_L00",
          "name": "m_L00",
          "type": "FLOAT",
          "widget": {
            "name": "m_L00"
          },
          "link": null
        },
        {
          "label": "m_L01",
          "name": "m_L01",
          "type": "FLOAT",
          "widget": {
            "name": "m_L01"
          },
          "link": null
        },
        {
          "label": "m_L02",
          "name": "m_L02",
          "type": "FLOAT",
          "widget": {
            "name": "m_L02"
          },
          "link": null
        },
        {
          "label": "m_L03",
          "name": "m_L03",
          "type": "FLOAT",
          "widget": {
            "name": "m_L03"
          },
          "link": null
        },
        {
          "label": "m_L04",
          "name": "m_L04",
          "type": "FLOAT",
          "widget": {
            "name": "m_L04"
          },
          "link": null
        },
        {
          "label": "m_L05",
          "name": "m_L05",
          "type": "FLOAT",
          "widget": {
            "name": "m_L05"
          },
          "link": null
        },
        {
          "label": "m_L06",
          "name": "m_L06",
          "type": "FLOAT",
          "widget": {
            "name": "m_L06"
          },
          "link": null
        },
        {
          "label": "m_L07",
          "name": "m_L07",
          "type": "FLOAT",
          "widget": {
            "name": "m_L07"
          },
          "link": null
        },
        {
          "label": "m_L08",
          "name": "m_L08",
          "type": "FLOAT",
          "widget": {
            "name": "m_L08"
          },
          "link": null
        },
        {
          "label": "m_L09",
          "name": "m_L09",
          "type": "FLOAT",
          "widget": {
            "name": "m_L09"
          },
          "link": null
        },
        {
          "label": "m_L10",
          "name": "m_L10",
          "type": "FLOAT",
          "widget": {
            "name": "m_L10"
          },
          "link": null
        },
        {
          "label": "m_L11",
          "name": "m_L11",
          "type": "FLOAT",
          "widget": {
            "name": "m_L11"
          },
          "link": null
        },
        {
          "label": "m_L12",
          "name": "m_L12",
          "type": "FLOAT",
          "widget": {
            "name": "m_L12"
          },
          "link": null
        },
        {
          "label": "m_L13",
          "name": "m_L13",
          "type": "FLOAT",
          "widget": {
            "name": "m_L13"
          },
          "link": null
        },
        {
          "label": "m_L14",
          "name": "m_L14",
          "type": "FLOAT",
          "widget": {
            "name": "m_L14"
          },
          "link": null
        },
        {
          "label": "m_L15",
          "name": "m_L15",
          "type": "FLOAT",
          "widget": {
            "name": "m_L15"
          },
          "link": null
        },
        {
          "label": "m_L16",
          "name": "m_L16",
          "type": "FLOAT",
          "widget": {
            "name": "m_L16"
          },
          "link": null
        },
        {
          "label": "m_L17",
          "name": "m_L17",
          "type": "FLOAT",
          "widget": {
            "name": "m_L17"
          },
          "link": null
        },
        {
          "label": "m_L18",
          "name": "m_L18",
          "type": "FLOAT",
          "widget": {
            "name": "m_L18"
          },
          "link": null
        },
        {
          "label": "m_L19",
          "name": "m_L19",
          "type": "FLOAT",
          "widget": {
            "name": "m_L19"
          },
          "link": null
        },
        {
          "label": "m_L20",
          "name": "m_L20",
          "type": "FLOAT",
          "widget": {
            "name": "m_L20"
          },
          "link": null
        },
        {
          "label": "m_L21",
          "name": "m_L21",
          "type": "FLOAT",
          "widget": {
            "name": "m_L21"
          },
          "link": null
        },
        {
          "label": "m_L22",
          "name": "m_L22",
          "type": "FLOAT",
          "widget": {
            "name": "m_L22"
          },
          "link": null
        },
        {
          "label": "m_L23",
          "name": "m_L23",
          "type": "FLOAT",
          "widget": {
            "name": "m_L23"
          },
          "link": null
        },
        {
          "label": "m_L24",
          "name": "m_L24",
          "type": "FLOAT",
          "widget": {
            "name": "m_L24"
          },
          "link": null
        },
        {
          "label": "m_L25",
          "name": "m_L25",
          "type": "FLOAT",
          "widget": {
            "name": "m_L25"
          },
          "link": null
        },
        {
          "label": "m_L26",
          "name": "m_L26",
          "type": "FLOAT",
          "widget": {
            "name": "m_L26"
          },
          "link": null
        },
        {
          "label": "m_L27",
          "name": "m_L27",
          "type": "FLOAT",
          "widget": {
            "name": "m_L27"
          },
          "link": null
        },
        {
          "label": "m_L28",
          "name": "m_L28",
          "type": "FLOAT",
          "widget": {
            "name": "m_L28"
          },
          "link": null
        },
        {
          "label": "m_L29",
          "name": "m_L29",
          "type": "FLOAT",
          "widget": {
            "name": "m_L29"
          },
          "link": null
        },
        {
          "label": "m_L30",
          "name": "m_L30",
          "type": "FLOAT",
          "widget": {
            "name": "m_L30"
          },
          "link": null
        },
        {
          "label": "m_L31",
          "name": "m_L31",
          "type": "FLOAT",
          "widget": {
            "name": "m_L31"
          },
          "link": null
        },
        {
          "label": "m_L32",
          "name": "m_L32",
          "type": "FLOAT",
          "widget": {
            "name": "m_L32"
          },
          "link": null
        },
        {
          "label": "m_L33",
          "name": "m_L33",
          "type": "FLOAT",
          "widget": {
            "name": "m_L33"
          },
          "link": null
        },
        {
          "label": "m_L34",
          "name": "m_L34",
          "type": "FLOAT",
          "widget": {
            "name": "m_L34"
          },
          "link": null
        },
        {
          "label": "m_L35",
          "name": "m_L35",
          "type": "FLOAT",
          "widget": {
            "name": "m_L35"
          },
          "link": null
        },
        {
          "label": "m_L36",
          "name": "m_L36",
          "type": "FLOAT",
          "widget": {
            "name": "m_L36"
          },
          "link": null
        },
        {
          "label": "m_L37",
          "name": "m_L37",
          "type": "FLOAT",
          "widget": {
            "name": "m_L37"
          },
          "link": null
        },
        {
          "label": "m_L38",
          "name": "m_L38",
          "type": "FLOAT",
          "widget": {
            "name": "m_L38"
          },
          "link": null
        },
        {
          "label": "m_L39",
          "name": "m_L39",
          "type": "FLOAT",
          "widget": {
            "name": "m_L39"
          },
          "link": null
        },
        {
          "label": "m_L40",
          "name": "m_L40",
          "type": "FLOAT",
          "widget": {
            "name": "m_L40"
          },
          "link": null
        },
        {
          "label": "m_L41",
          "name": "m_L41",
          "type": "FLOAT",
          "widget": {
            "name": "m_L41"
          },
          "link": null
        },
        {
          "label": "m_final_norm",
          "name": "m_final_norm",
          "type": "FLOAT",
          "widget": {
            "name": "m_final_norm"
          },
          "link": null
        },
        {
          "label": "m_final_linear",
          "name": "m_final_linear",
          "type": "FLOAT",
          "widget": {
            "name": "m_final_linear"
          },
          "link": null
        },
        {
          "label": "m_head",
          "name": "m_head",
          "type": "FLOAT",
          "widget": {
            "name": "m_head"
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
            650
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "MOSSMergePreset",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "Balanced",
        1,
        "Balanced | strength 1.00\nvideo_embedder=0.20  text_proj=0.20  text_blocks=0.16/0.16\ntime_embedding=0.24  shared_modulation=0.20\nlayers: L00=0.15 L01=0.15 L02=0.15 L03=0.15 L04=0.15 L05=0.15 L06=0.15 L07=0.15 L08=0.20 L09=0.20 L10=0.20 L11=0.20 L12=0.20 L13=0.20 L14=0.30 L15=0.30 L16=0.30 L17=0.30 L18=0.30 L19=0.30 L20=0.30 L21=0.30 L22=0.45 L23=0.45 L24=0.45 L25=0.45 L26=0.45 L27=0.45 L28=0.45 L29=0.45 L30=0.60 L31=0.60 L32=0.60 L33=0.60 L34=0.60 L35=0.60 L36=0.72 L37=0.72 L38=0.72 L39=0.72 L40=0.72 L41=0.72\nfinal_norm=0.20  final_linear=0.35  video_head=0.20",
        0.2,
        0.2,
        0.16,
        0.16,
        0.24,
        0.2,
        0.15,
        0.15,
        0.15,
        0.15,
        0.15,
        0.15,
        0.15,
        0.15,
        0.2,
        0.2,
        0.2,
        0.2,
        0.2,
        0.2,
        0.3,
        0.3,
        0.3,
        0.3,
        0.3,
        0.3,
        0.3,
        0.3,
        0.45,
        0.45,
        0.45,
        0.45,
        0.45,
        0.45,
        0.45,
        0.45,
        0.6,
        0.6,
        0.6,
        0.6,
        0.6,
        0.6,
        0.72,
        0.72,
        0.72,
        0.72,
        0.72,
        0.72,
        0.2,
        0.35,
        0.2
      ],
      "widgets_values_named": {
        "preset": "Balanced",
        "strength": 1,
        "merge_info": "Balanced | strength 1.00\nvideo_embedder=0.20  text_proj=0.20  text_blocks=0.16/0.16\ntime_embedding=0.24  shared_modulation=0.20\nlayers: L00=0.15 L01=0.15 L02=0.15 L03=0.15 L04=0.15 L05=0.15 L06=0.15 L07=0.15 L08=0.20 L09=0.20 L10=0.20 L11=0.20 L12=0.20 L13=0.20 L14=0.30 L15=0.30 L16=0.30 L17=0.30 L18=0.30 L19=0.30 L20=0.30 L21=0.30 L22=0.45 L23=0.45 L24=0.45 L25=0.45 L26=0.45 L27=0.45 L28=0.45 L29=0.45 L30=0.60 L31=0.60 L32=0.60 L33=0.60 L34=0.60 L35=0.60 L36=0.72 L37=0.72 L38=0.72 L39=0.72 L40=0.72 L41=0.72\nfinal_norm=0.20  final_linear=0.35  video_head=0.20",
        "m_video_embedder": 0.2,
        "m_text_proj": 0.2,
        "m_text_block0": 0.16,
        "m_text_block1": 0.16,
        "m_time": 0.24,
        "m_shared": 0.2,
        "m_L00": 0.15,
        "m_L01": 0.15,
        "m_L02": 0.15,
        "m_L03": 0.15,
        "m_L04": 0.15,
        "m_L05": 0.15,
        "m_L06": 0.15,
        "m_L07": 0.15,
        "m_L08": 0.2,
        "m_L09": 0.2,
        "m_L10": 0.2,
        "m_L11": 0.2,
        "m_L12": 0.2,
        "m_L13": 0.2,
        "m_L14": 0.3,
        "m_L15": 0.3,
        "m_L16": 0.3,
        "m_L17": 0.3,
        "m_L18": 0.3,
        "m_L19": 0.3,
        "m_L20": 0.3,
        "m_L21": 0.3,
        "m_L22": 0.45,
        "m_L23": 0.45,
        "m_L24": 0.45,
        "m_L25": 0.45,
        "m_L26": 0.45,
        "m_L27": 0.45,
        "m_L28": 0.45,
        "m_L29": 0.45,
        "m_L30": 0.6,
        "m_L31": 0.6,
        "m_L32": 0.6,
        "m_L33": 0.6,
        "m_L34": 0.6,
        "m_L35": 0.6,
        "m_L36": 0.72,
        "m_L37": 0.72,
        "m_L38": 0.72,
        "m_L39": 0.72,
        "m_L40": 0.72,
        "m_L41": 0.72,
        "m_final_norm": 0.2,
        "m_final_linear": 0.35,
        "m_head": 0.2
      }
    },
    {
      "id": 397,
      "type": "UNETLoader",
      "pos": [
        1400,
        295
      ],
      "size": [
        370,
        95
      ],
      "flags": {},
      "order": 5,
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
            587
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "weight_dtype": true,
          "unet_name": true
        }
      },
      "widgets_values": [
        "moss_image_base_int8_convrot.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "moss_image_base_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 445,
      "type": "VAELoader",
      "pos": [
        2520.099084198829,
        1107.4517291138436
      ],
      "size": [
        365,
        72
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
            686,
            703
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAELoader",
        "cnr_id": "comfy-core",
        "ver": "0.9.2",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {
          "vae_name": true
        }
      },
      "widgets_values": [
        "qwen_image_vae.safetensors"
      ],
      "widgets_values_named": {
        "vae_name": "qwen_image_vae.safetensors"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 447,
      "type": "ImageScaleBy",
      "pos": [
        2695.3985437392034,
        588.9532652577685
      ],
      "size": [
        270,
        82
      ],
      "flags": {},
      "order": 22,
      "mode": 0,
      "inputs": [
        {
          "label": "image",
          "name": "image",
          "type": "IMAGE",
          "link": 702
        },
        {
          "label": "upscale_method",
          "name": "upscale_method",
          "type": "COMBO",
          "widget": {
            "name": "upscale_method"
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
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            685
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ImageScaleBy",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "bicubic",
        1.5
      ],
      "widgets_values_named": {
        "upscale_method": "bicubic",
        "scale_by": 1.5
      }
    },
    {
      "id": 448,
      "type": "ConditioningZeroOut",
      "pos": [
        3585.803619270866,
        1086.5293823646327
      ],
      "size": [
        204.134765625,
        33
      ],
      "flags": {
        "collapsed": true
      },
      "order": 16,
      "mode": 0,
      "inputs": [
        {
          "label": "conditioning",
          "name": "conditioning",
          "type": "CONDITIONING",
          "link": 682
        }
      ],
      "outputs": [
        {
          "label": "CONDITIONING",
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            690
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "ConditioningZeroOut",
        "cnr_id": "comfy-core",
        "ver": "0.9.2",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {}
      },
      "color": "#322",
      "bgcolor": "#533"
    },
    {
      "id": 449,
      "type": "CLIPTextEncode",
      "pos": [
        3148.805340918714,
        995.9951583898312
      ],
      "size": [
        218.9,
        88
      ],
      "flags": {
        "collapsed": false
      },
      "order": 13,
      "mode": 0,
      "inputs": [
        {
          "label": "clip",
          "name": "clip",
          "type": "CLIP",
          "link": 704
        },
        {
          "label": "text",
          "name": "text",
          "type": "STRING",
          "widget": {
            "name": "text"
          },
          "link": 705
        }
      ],
      "outputs": [
        {
          "label": "CONDITIONING",
          "name": "CONDITIONING",
          "type": "CONDITIONING",
          "links": [
            682,
            689
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPTextEncode",
        "cnr_id": "comfy-core",
        "ver": "0.41.0",
        "widget_ue_connectable": {
          "text": true
        }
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
      "id": 450,
      "type": "VAEEncode",
      "pos": [
        3169.505797057851,
        1178.9249611622533
      ],
      "size": [
        160,
        50
      ],
      "flags": {
        "collapsed": false
      },
      "order": 23,
      "mode": 0,
      "inputs": [
        {
          "label": "pixels",
          "name": "pixels",
          "type": "IMAGE",
          "link": 685
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 686
        }
      ],
      "outputs": [
        {
          "label": "LATENT",
          "name": "LATENT",
          "type": "LATENT",
          "links": [
            691
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEEncode",
        "cnr_id": "comfy-core",
        "ver": "0.42.0",
        "widget_ue_connectable": {}
      },
      "color": "#332922",
      "bgcolor": "#593930"
    },
    {
      "id": 451,
      "type": "CLIPLoader",
      "pos": [
        2515.935308493946,
        931.4690505450973
      ],
      "size": [
        360,
        115
      ],
      "flags": {},
      "order": 7,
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
            704
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "CLIPLoader",
        "cnr_id": "comfy-core",
        "ver": "0.9.2",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {
          "clip_name": true,
          "type": true,
          "device": true
        }
      },
      "widgets_values": [
        "qwen3vl_4b_fp8_scaled.safetensors",
        "krea2",
        "default"
      ],
      "widgets_values_named": {
        "clip_name": "qwen3vl_4b_fp8_scaled.safetensors",
        "type": "krea2",
        "device": "default"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 457,
      "type": "KSamplerAdvanced",
      "pos": [
        3457.8523831220896,
        952.3639953724827
      ],
      "size": [
        290,
        680
      ],
      "flags": {},
      "order": 24,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 688
        },
        {
          "label": "positive",
          "name": "positive",
          "type": "CONDITIONING",
          "link": 689
        },
        {
          "label": "negative",
          "name": "negative",
          "type": "CONDITIONING",
          "link": 690
        },
        {
          "label": "latent_image",
          "name": "latent_image",
          "type": "LATENT",
          "link": 691
        },
        {
          "label": "add_noise",
          "name": "add_noise",
          "type": "COMBO",
          "widget": {
            "name": "add_noise"
          },
          "link": null
        },
        {
          "label": "noise_seed",
          "name": "noise_seed",
          "type": "INT",
          "widget": {
            "name": "noise_seed"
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
          "label": "cfg",
          "name": "cfg",
          "type": "FLOAT",
          "widget": {
            "name": "cfg"
          },
          "link": null
        },
        {
          "label": "sampler_name",
          "name": "sampler_name",
          "type": "COMBO",
          "widget": {
            "name": "sampler_name"
          },
          "link": null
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
          "label": "start_at_step",
          "name": "start_at_step",
          "type": "INT",
          "widget": {
            "name": "start_at_step"
          },
          "link": null
        },
        {
          "label": "end_at_step",
          "name": "end_at_step",
          "type": "INT",
          "widget": {
            "name": "end_at_step"
          },
          "link": null
        },
        {
          "label": "return_with_leftover_noise",
          "name": "return_with_leftover_noise",
          "type": "COMBO",
          "widget": {
            "name": "return_with_leftover_noise"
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
            699
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "KSamplerAdvanced",
        "cnr_id": "comfy-core",
        "ver": "0.12.3",
        "ue_properties": {
          "widget_ue_connectable": {
            "noise_seed": true
          },
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {
          "scheduler": true,
          "start_at_step": true,
          "cfg": true,
          "return_with_leftover_noise": true,
          "sampler_name": true,
          "end_at_step": true,
          "noise_seed": true,
          "add_noise": true,
          "steps": true
        }
      },
      "widgets_values": [
        "enable",
        931125188629401,
        "randomize",
        8,
        1,
        "er_sde",
        "beta",
        5,
        99,
        "disable"
      ],
      "widgets_values_named": {
        "add_noise": "enable",
        "noise_seed": 931125188629401,
        "control_after_generate": "randomize",
        "steps": 8,
        "cfg": 1,
        "sampler_name": "er_sde",
        "scheduler": "beta",
        "start_at_step": 5,
        "end_at_step": 99,
        "return_with_leftover_noise": "disable"
      }
    },
    {
      "id": 458,
      "type": "UNETLoader",
      "pos": [
        2508.3875424460725,
        746.8966131590884
      ],
      "size": [
        360,
        95
      ],
      "flags": {},
      "order": 8,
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
            695
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "UNETLoader",
        "cnr_id": "comfy-core",
        "ver": "0.9.2",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {
          "weight_dtype": true,
          "unet_name": true
        }
      },
      "widgets_values": [
        "krea2_turbo_int8_convrot.safetensors",
        "default"
      ],
      "widgets_values_named": {
        "unet_name": "krea2_turbo_int8_convrot.safetensors",
        "weight_dtype": "default"
      },
      "color": "#323",
      "bgcolor": "#535"
    },
    {
      "id": 461,
      "type": "LoraLoaderModelOnly",
      "pos": [
        2918.6676655188367,
        748.0241915319767
      ],
      "size": [
        295,
        110
      ],
      "flags": {},
      "order": 14,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 695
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
            696
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "电影胶片-TJFilmStyleKrea2_V2.safetensors",
        0.9000000000000001
      ],
      "widgets_values_named": {
        "lora_name": "电影胶片-TJFilmStyleKrea2_V2.safetensors",
        "strength_model": 0.9000000000000001
      }
    },
    {
      "id": 462,
      "type": "LoraLoaderModelOnly",
      "pos": [
        3246.86182327638,
        748.6784254770421
      ],
      "size": [
        295,
        110
      ],
      "flags": {},
      "order": 17,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 696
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
            697
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "krea2-Cc-MJ-影视柔光.safetensors",
        0.5500000000000002
      ],
      "widgets_values_named": {
        "lora_name": "krea2-Cc-MJ-影视柔光.safetensors",
        "strength_model": 0.5500000000000002
      }
    },
    {
      "id": 463,
      "type": "LoraLoaderModelOnly",
      "pos": [
        3579.7896647381294,
        746.4287067755013
      ],
      "size": [
        295,
        110
      ],
      "flags": {},
      "order": 19,
      "mode": 0,
      "inputs": [
        {
          "label": "model",
          "name": "model",
          "type": "MODEL",
          "link": 697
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
            688
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "LoraLoaderModelOnly",
        "widget_ue_connectable": {}
      },
      "widgets_values": [
        "krea2-Cc-MJ-风格滤镜.safetensors",
        0.8
      ],
      "widgets_values_named": {
        "lora_name": "krea2-Cc-MJ-风格滤镜.safetensors",
        "strength_model": 0.8
      }
    },
    {
      "id": 465,
      "type": "VAEDecode",
      "pos": [
        3801.4066497416798,
        954.927303167149
      ],
      "size": [
        150,
        55
      ],
      "flags": {
        "collapsed": false
      },
      "order": 25,
      "mode": 0,
      "inputs": [
        {
          "label": "samples",
          "name": "samples",
          "type": "LATENT",
          "link": 699
        },
        {
          "label": "vae",
          "name": "vae",
          "type": "VAE",
          "link": 703
        }
      ],
      "outputs": [
        {
          "label": "IMAGE",
          "name": "IMAGE",
          "type": "IMAGE",
          "links": [
            701
          ]
        }
      ],
      "properties": {
        "Node name for S&R": "VAEDecode",
        "cnr_id": "comfy-core",
        "ver": "0.12.3",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.5.2"
        },
        "widget_ue_connectable": {}
      },
      "color": "#332922",
      "bgcolor": "#593930"
    },
    {
      "id": 466,
      "type": "SaveImage",
      "pos": [
        2922.679660397683,
        301.7598157626871
      ],
      "size": [
        607.4042384943778,
        834.8642832400133
      ],
      "flags": {},
      "order": 26,
      "mode": 0,
      "inputs": [
        {
          "label": "images",
          "name": "images",
          "type": "IMAGE",
          "link": 701
        },
        {
          "label": "filename_prefix",
          "name": "filename_prefix",
          "type": "STRING",
          "widget": {
            "name": "filename_prefix"
          },
          "link": null
        }
      ],
      "outputs": [
        {
          "label": "image_urls",
          "name": "images",
          "type": "IMAGE",
          "links": []
        },
        {
          "label": "images",
          "name": "images",
          "type": "IMAGE",
          "links": []
        }
      ],
      "properties": {
        "Node name for S&R": "SaveImage",
        "cnr_id": "comfy-core",
        "ver": "0.14.1",
        "ue_properties": {
          "widget_ue_connectable": {},
          "input_ue_unconnectable": {},
          "version": "7.6.2"
        },
        "widget_ue_connectable": {
          "filename_prefix": true
        }
      },
      "widgets_values": [
        "27-mj-"
      ],
      "widgets_values_named": {
        "filename_prefix": "27-mj-"
      }
    }
  ],
  "links": [
    [
      27,
      16,
      0,
      23,
      0,
      "LATENT"
    ],
    [
      582,
      394,
      0,
      395,
      0,
      "MODEL"
    ],
    [
      587,
      397,
      0,
      396,
      0,
      "MODEL"
    ],
    [
      588,
      28,
      0,
      396,
      1,
      "MODEL"
    ],
    [
      591,
      395,
      0,
      16,
      0,
      "MODEL"
    ],
    [
      650,
      396,
      0,
      394,
      0,
      "MODEL"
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
      668,
      19,
      0,
      22,
      0,
      "INT"
    ],
    [
      669,
      19,
      1,
      22,
      1,
      "INT"
    ],
    [
      670,
      76,
      0,
      25,
      1,
      "STRING"
    ],
    [
      671,
      27,
      0,
      23,
      1,
      "VAE"
    ],
    [
      672,
      25,
      0,
      16,
      1,
      "CONDITIONING"
    ],
    [
      673,
      26,
      0,
      16,
      2,
      "CONDITIONING"
    ],
    [
      678,
      22,
      0,
      16,
      3,
      "LATENT"
    ],
    [
      682,
      449,
      0,
      448,
      0,
      "CONDITIONING"
    ],
    [
      685,
      447,
      0,
      450,
      0,
      "IMAGE"
    ],
    [
      686,
      445,
      0,
      450,
      1,
      "VAE"
    ],
    [
      688,
      463,
      0,
      457,
      0,
      "MODEL"
    ],
    [
      689,
      449,
      0,
      457,
      1,
      "CONDITIONING"
    ],
    [
      690,
      448,
      0,
      457,
      2,
      "CONDITIONING"
    ],
    [
      691,
      450,
      0,
      457,
      3,
      "LATENT"
    ],
    [
      695,
      458,
      0,
      461,
      0,
      "MODEL"
    ],
    [
      696,
      461,
      0,
      462,
      0,
      "MODEL"
    ],
    [
      697,
      462,
      0,
      463,
      0,
      "MODEL"
    ],
    [
      699,
      457,
      0,
      465,
      0,
      "LATENT"
    ],
    [
      701,
      465,
      0,
      466,
      0,
      "IMAGE"
    ],
    [
      702,
      23,
      0,
      447,
      0,
      "IMAGE"
    ],
    [
      703,
      445,
      0,
      465,
      1,
      "VAE"
    ],
    [
      704,
      451,
      0,
      449,
      0,
      "CLIP"
    ],
    [
      705,
      76,
      0,
      449,
      1,
      "STRING"
    ]
  ],
  "groups": [
    {
      "id": 200,
      "title": "00｜日常生图控制台（文生图直接使用）",
      "bounding": [
        120.67669178638288,
        164.56727303084008,
        1187.4799111568211,
        915.2867919560521
      ],
      "color": "#32798d",
      "flags": {}
    },
    {
      "id": 201,
      "title": "MODE｜MOSS单采",
      "bounding": [
        1360,
        155,
        2644.0883489152184,
        1448.9906318672115
      ],
      "color": "#315f87",
      "flags": {}
    }
  ],
  "config": {},
  "extra": {
    "links_added_by_ue": [],
    "VHS_KeepIntermediate": true,
    "KKvideo_latentpreview": false,
    "ue_links": [],
    "KKvideo_latentpreviewrate": 0,
    "VHS_MetadataImage": true,
    "pixaromaGroups": [],
    "0246.VERSION": [
      0,
      0,
      4
    ],
    "VHS_latentpreviewrate": 0,
    "frontendVersion": "1.59.15",
    "VHS_latentpreview": false,
    "ds": {
      "scale": 0.3073560549142864,
      "offset": [
        -146.67374738202068,
        852.0049767195602
      ]
    }
  },
  "version": 0.4
};
export default mossMjOptimizedSourceWorkflow;
