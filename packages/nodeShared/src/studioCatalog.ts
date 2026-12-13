export type StudioKind = "shortDrama" | "comic";

export type StudioStyleOption = {
  id: string;
  title: string;
  category: string;
  modelKey: string;
};

export type StudioTopicCategory = {
  id: string;
  label: string;
  items: string[];
};

export type StudioSkillOption = {
  name: string;
  displayName: string;
  description: string;
  category: string;
};

export const shortDramaStyleCategories = ["真人", "2D", "3D"] as const;

export const shortDramaStyles: StudioStyleOption[] = [
  {
    "id": "1790247346140_style",
    "title": "古偶柔光滤镜风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346144_style",
    "title": "韩系高颜值偶像剧风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346143_style",
    "title": "国产高颜值现偶风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346145_style",
    "title": "日系高颜值恋爱剧风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346146_style",
    "title": "美式高颜值偶像剧风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346151_style",
    "title": "精品古装偶像剧",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923828_style",
    "title": "国漫二次元风格",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346139_style",
    "title": "半写实精致 CG 渲染",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346171_style",
    "title": "千禧年代国产剧风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1780575862640_style",
    "title": "韩剧都市柔光",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346147_style",
    "title": "国漫3D高清渲染风",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346166_style",
    "title": "90年代日本赛璐璐动画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346170_style",
    "title": "富士xs10胶片风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1780575862639_style",
    "title": "国产都市写实",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346161_style",
    "title": "日本昭和动漫风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346155_style",
    "title": "黑白水墨国画风格",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346141_style",
    "title": "中式志怪电影感",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346142_style",
    "title": "年代乡土生活剧",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346173_style",
    "title": "东方写意武侠江湖电影",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346168_style",
    "title": "美式复古好莱坞风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346150_style",
    "title": "欧美超现实游戏CG渲染风",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346169_style",
    "title": "华丽复古戏剧电影风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346176_style",
    "title": "复古Y2K潮流风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346172_style",
    "title": "复古棚拍武侠电影风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346149_style",
    "title": "复古DV质感风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346152_style",
    "title": "美式成人卡通角色3D渲染",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346153_style",
    "title": "美式游戏概念艺术动画",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346154_style",
    "title": "中国神话描金风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346157_style",
    "title": "复古哥特风暗黑漫画",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346158_style",
    "title": "黑白漫画书风格",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346159_style",
    "title": "暗黑奇幻原画概念美术",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346148_style",
    "title": "3D卡通动画电影风",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346160_style",
    "title": "欧美扁平儿童插画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346162_style",
    "title": "复古蒸汽波插画风格",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346174_style",
    "title": "港夜迷离胶片电影风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346165_style",
    "title": "浓彩日系漫画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346175_style",
    "title": "现实悬疑冷调风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346167_style",
    "title": "复古波普艺术风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923777_style",
    "title": "霓虹赛博电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923772_style",
    "title": "冷色调电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923757_style",
    "title": "复古叙事电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346164_style",
    "title": "冷调暗黑少年漫画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923770_style",
    "title": "好莱坞电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923799_style",
    "title": "粘土动画风格",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346156_style",
    "title": "美式黑暗插画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1780580870934_style",
    "title": "宫斗权谋冷峻风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1780575862642_style",
    "title": "日式青春柔光胶片",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1790247346163_style",
    "title": "复古City Pop风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1780651424491_style",
    "title": "复古科幻原子朋克",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923775_style",
    "title": "荒野电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923778_style",
    "title": "韩国冷淡风电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923782_style",
    "title": "复古战争电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923773_style",
    "title": "荒诞高调白色色调电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1795094314709_style",
    "title": "日系平涂动漫风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923776_style",
    "title": "老式工业影视风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923780_style",
    "title": "复古霓虹末世超现实电影",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923813_style",
    "title": "90 年代中国农村电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923768_style",
    "title": "蓝橙色调影视风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923779_style",
    "title": "橙黄色电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923845_style",
    "title": "动漫三渲二风格",
    "category": "3D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923758_style",
    "title": "紫色氛围感电影风",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1780575862641_style",
    "title": "日式生活自然",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923781_style",
    "title": "恐怖电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923833_style",
    "title": "达利风格",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923831_style",
    "title": "复古科幻精细线稿风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923760_style",
    "title": "美式经济上行风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923766_style",
    "title": "好莱坞黑白电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923832_style",
    "title": "上海美术电影风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923764_style",
    "title": "希腊神话电影风格",
    "category": "真人",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923840_style",
    "title": "复古肌理迷幻插画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923789_style",
    "title": "东方水墨画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923830_style",
    "title": "手冢治虫卡通风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923783_style",
    "title": "像素游戏风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "1779094923797_style",
    "title": "皮影戏插画风",
    "category": "2D",
    "modelKey": "AnyDream_2.0"
  }
];

export const comicStudioStyleCategories = [
  "日漫赛璐璐",
  "美漫与复古印刷",
  "绘本与卡通",
  "厚涂与奇幻CG",
  "国风与民俗",
  "韩漫与唯美",
  "梦核与实验风格",
] as const;

export const comicStudioStyles: StudioStyleOption[] = [
  {
    "id": "comic_style_01_01_npr_cel",
    "title": "哑光三渲二风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_02_02_us_action_silhouette",
    "title": "美式剪影插画风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_03_03_retro_crime_comic",
    "title": "复古红绿漫画风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_04_04_eu_picturebook_silhouette",
    "title": "欧美墨绿插画风格",
    "category": "绘本与卡通",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_05_05_jojo_araki",
    "title": "日式雕塑彩漫风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_06_06_eastern_dark_geo",
    "title": "东方暗调插画风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_07_07_junji_ito_bw",
    "title": "密线黑白恐怖风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_08_08_retro_grotesque_comic",
    "title": "复古怪诞连环画风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_09_09_cn_grotesque_gongbi",
    "title": "国风怪诞工笔风格",
    "category": "国风与民俗",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_10_10_yaoguai_ink",
    "title": "国风水墨志怪风格",
    "category": "国风与民俗",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_11_11_vagabond_inoue",
    "title": "钢笔排线水墨风格",
    "category": "国风与民俗",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_12_12_eu_modern_cartoon",
    "title": "黄绿色调欧美卡通风格",
    "category": "绘本与卡通",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_13_13_19days_oldxian",
    "title": "暖橙国漫平涂风格",
    "category": "国风与民俗",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_14_14_frieren_anime",
    "title": "日式奇幻漫画风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_15_15_jjk_anime",
    "title": "日式少年热血漫画风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_16_16_eva_90s_cel",
    "title": "90年代日式硬边风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_17_17_2d_impasto_red_rim",
    "title": "2D亮红描边厚涂风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_18_18_2d_impasto_purple_gold",
    "title": "洋红珠光厚涂风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_19_19_retro_pixel_art",
    "title": "街机像素卡通风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_20_20_aot_2d_cel",
    "title": "日式硬派赛璐璐风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_21_21_kyoani_anime",
    "title": "复古日式京都漫画风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_22_01_dorohedoro_3d_npr",
    "title": "冷灰三渲二风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_23_02_3d_toon_npr_cel_v2",
    "title": "清透三渲二风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_24_03_grim_adventures_flat",
    "title": "粗线粉绿卡通风格",
    "category": "绘本与卡通",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_25_04_real_monsters_ink",
    "title": "锯齿墨线卡通风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_26_05_courage_billy_cel",
    "title": "柔光怪趣剪影风格",
    "category": "绘本与卡通",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_27_06_naruto_storm_npr_v2",
    "title": "热血三渲二风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_28_07_bojack_flat",
    "title": "美式幽默漫画风格",
    "category": "绘本与卡通",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_29_08_dark_fantasy_impasto",
    "title": "暗黑数字厚涂风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_30_09_bojack_screenprint",
    "title": "复古幽默漫画风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_31_10_french_bd_after_midnight",
    "title": "法式几何平涂风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_32_11_handpainted_comic_cover",
    "title": "硬朗手绘彩漫风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_33_12_rough_impasto_cobalt",
    "title": "钴蓝粗笔厚涂风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_34_13_black_block_ink_impasto",
    "title": "暗角重墨厚涂风格",
    "category": "厚涂与奇幻CG",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_35_14_semireal_silk_hair_2d",
    "title": "2D数字绘画风格",
    "category": "韩漫与唯美",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_36_15_silhouette_mist_cover",
    "title": "蓝调平面剪影风格",
    "category": "梦核与实验风格",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_37_16_cardcaptor_watercolor",
    "title": "淡彩少女漫画风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_38_17_soft_tint_cool_lavender",
    "title": "冷色柔染漫画风格",
    "category": "韩漫与唯美",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_39_18_glossy_gradient_comic",
    "title": "油亮黑发漫画风格",
    "category": "韩漫与唯美",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_40_19_indigo_glow_soft_comic",
    "title": "靛蓝泛光漫画风格",
    "category": "韩漫与唯美",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_41_20_cyan_magenta_silky_comic",
    "title": "青蓝玫红漫绘风格",
    "category": "韩漫与唯美",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_42_21_1980s_dreamcore_cel_v2",
    "title": "80年代中式梦核风格",
    "category": "梦核与实验风格",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_43_01_kr_comic_cover",
    "title": "冷色调韩系厚涂风格",
    "category": "韩漫与唯美",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_44_02_2d_flat_cartoon",
    "title": "大头圆线卡通风格",
    "category": "绘本与卡通",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_45_03_ink_flat_halftone",
    "title": "粗网墨线漫画风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_46_04_sulfur_yellow_neg",
    "title": "黄调双色套印风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_47_05_crimson_black_woodcut",
    "title": "红黑双色版画风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_48_06_gta6_poster",
    "title": "热带色系复古风格",
    "category": "美漫与复古印刷",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_49_07_memory_bureau_cel",
    "title": "日式几何化平涂风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  },
  {
    "id": "comic_style_50_08_memory_bureau_cel_v2",
    "title": "暖赭色系赛璐璐风格",
    "category": "日漫赛璐璐",
    "modelKey": "AnyDream_2.0"
  }
];

export const comicStudioGenres = [
  { id: "urban", label: "都市" },
  { id: "military", label: "军事" },
  { id: "scifi", label: "科幻" },
  { id: "history", label: "历史" },
  { id: "fantasy", label: "奇幻玄幻" },
  { id: "wuxia", label: "武侠" },
  { id: "xianxia", label: "仙侠" },
  { id: "reality", label: "现实" },
  { id: "game", label: "游戏" },
  { id: "suspense", label: "悬疑推理" },
  { id: "supernatural", label: "灵异民俗" },
  { id: "infinite", label: "诸天无限" },
  { id: "romance", label: "言情纯爱" },
] as const;

export const comicAudienceOptions = [
  { id: "male", label: "男频" },
  { id: "female", label: "女频" },
  { id: "general", label: "通用" },
] as const;

export const shortDramaTopicCategories: StudioTopicCategory[] = [
  {
    id: "popularTrope",
    label: "热门梗",
    items: ["时间循环", "规则怪谈", "无限流", "密室逃生", "末日求生", "荒野求生", "追捕凶手", "旧案重查", "连环案件", "身份谜局", "失忆", "记忆篡改", "灵魂互换", "平行世界", "预知未来", "AI 觉醒", "NPC 觉醒", "全民游戏", "异能觉醒", "隐藏身份", "错认身份", "信息差", "反套路", "死亡倒计时", "封闭空间", "全员恶人"],
  },
  {
    id: "storyBackground",
    label: "故事背景",
    items: ["悬疑", "刑侦", "犯罪", "灵异", "恐怖", "末世", "科幻", "奇幻", "灾难", "冒险", "都市", "家庭", "校园", "历史", "游戏"],
  },
  {
    id: "characterTag",
    label: "人设标签",
    items: ["普通人", "学生", "办公室职员", "医生", "警察", "侦探", "记者", "律师", "教师", "科学家", "初创公司创始人", "名人", "司机", "幸存者", "腹黑", "癫狂", "清冷疏离", "毒舌", "忠犬", "白切黑", "嘴硬心软", "外冷内热", "亦正亦邪", "反差萌", "社恐", "社交达人", "懵懂可爱", "天才", "古怪", "自信果断", "温柔", "保护欲强"],
  },
  {
    id: "coreRelation",
    label: "核心关系",
    items: ["家人", "夫妻", "恋人", "朋友", "搭档", "师徒", "同事", "上司与下属", "宿敌", "竞争对手", "队友", "陌生人", "邻居"],
  },
  {
    id: "viewingPreference",
    label: "观感偏好",
    items: ["烧脑", "情节反转", "悬疑", "紧张感", "刺激", "惊悚", "恐怖", "诡异", "怪诞", "智斗", "生存", "揭秘", "压迫与恐惧", "疗愈心情", "温情", "催泪", "喜剧"],
  },
  {
    id: "audiencePreference",
    label: "受众偏好",
    items: ["男频", "女频", "面向大众"],
  },
];

export const shortDramaCreationModes = [
  { id: "uploadScript", label: "上传剧本" },
  { id: "scriptCreation", label: "剧本创作" },
  { id: "localization", label: "一键出海/复刻" },
  { id: "ecommerce", label: "电商短剧" },
  { id: "canvas", label: "短剧画布" },
] as const;

export const shortDramaSkillCatalog: StudioSkillOption[] = [
  { name: "drama-video-recreate", displayName: "爆款短剧复刻", description: "上传短剧或粘贴视频链接，保留动作和运镜，替换角色、场景、台词，或为海外观众改编场景与对白。", category: "创作" },
  { name: "script-doctor", displayName: "剧本医生", description: "诊断剧本节奏、钩子、人设、逻辑漏洞并给出可执行修改建议。", category: "创作" },
  { name: "creative-script", displayName: "创意生成剧本", description: "上传参考素材或描述故事想法，分析人物、结构与情节并生成剧本。", category: "创作" },
  { name: "promotion-assets", displayName: "短剧宣发素材生成", description: "生成名场面切片、高燃混剪、悬念预告和花字海报。", category: "宣发" },
  { name: "narration-adaptation", displayName: "旁白型剧本改编", description: "把小说或剧本改编成旁白讲述型解说剧剧本。", category: "改编" },
  { name: "urban-romance-drama", displayName: "都市恋爱短剧创意", description: "扩写或从零生成都市恋爱短剧的前期创意设定。", category: "题材技能" },
  { name: "rules-horror-drama", displayName: "末世规则短剧创意", description: "生成末世生存、规则怪谈、无限流、诡异经营等前期设定。", category: "题材技能" },
  { name: "farming-coastal-drama", displayName: "种田赶海短剧创意", description: "创作和延展种田、赶海、乡村经营、年代重生等题材。", category: "题材技能" },
  { name: "period-family-drama", displayName: "年代家庭短剧创意", description: "扩写年代家庭、乡村女性成长等题材。", category: "题材技能" },
  { name: "fantasy-xianxia-drama", displayName: "玄幻仙侠短剧创意", description: "生成玄幻、仙侠、东方神话志怪等题材设定。", category: "题材技能" },
  { name: "urban-male-drama", displayName: "都市男频短剧创意", description: "生成都市男频成长、逆袭、商战等设定。", category: "题材技能" },
  { name: "costume-romance-drama", displayName: "古装爱情短剧创意", description: "生成古装爱情、宫斗、权谋等题材设定。", category: "题材技能" },
  { name: "novel-adaptation", displayName: "小说改编", description: "把小说文本改编成短剧剧本。", category: "改编" },
  { name: "video-script-breakdown", displayName: "拉片反解剧本", description: "对短剧视频进行结构化拆解，还原故事设定、分集大纲和剧本正文。", category: "分析" },
  { name: "multi-grid-storyboard", displayName: "多宫格分镜", description: "根据一句创意生成多宫格线稿分镜图。", category: "分镜" },
  { name: "partial-video-editor", displayName: "视频局部精修", description: "对画面指定区域做定向重绘、细节增强与风格统一。", category: "后期" },
  { name: "previz-to-render", displayName: "白模渲染", description: "把包含运动、运镜、动线和光照信息的白模视频渲染成正式画面。", category: "后期" },
  { name: "emotion-director", displayName: "情绪导演Skill", description: "把大纲、剧本、分镜或小说转化为可直接用于视频生成的标准提示词。", category: "导演" },
  { name: "timbre-customization", displayName: "角色音色定制", description: "为漫剧、动画、游戏和虚拟角色设计差异化音色。", category: "音频" },
  { name: "short-drama-dubbing", displayName: "短剧配音", description: "生成配音、修正错音、优化表演并补充音效或配乐。", category: "音频" },
];

export const shortDramaEcommerceTemplates = [
  "即梦800蓬羽绒服｜同样重的绒，为什么这件更蓬？",
  "即梦眼镜防雾湿巾｜一进面馆，眼镜怎么又白了？",
  "即梦蛋白酶洗衣液｜袖口上的蛋渍",
  "即梦衣物柔顺剂｜冬天外裤总贴腿",
  "玄幻修仙｜不锈钢保温杯",
  "玄幻修仙｜翻盖保暖手套",
  "玄幻修仙｜短筒加绒雪地靴",
  "玄幻修仙｜一次性暖贴",
  "宫斗权谋｜珊瑚色口红",
  "宫斗权谋｜琥珀色方瓶香水",
  "宫斗权谋｜浅绿酒红彩妆套装",
  "宫斗权谋｜深棕袋装龙井茶",
  "即梦氟化亚锡抗敏牙膏｜喝凉水，牙为什么酸？",
  "即梦甘油凡士林护手霜｜手刚洗完，为什么还发紧？",
  "即梦水杨酸净痘洁面乳｜洗完脸，下巴怎么还有小颗粒？",
  "玄幻修仙｜定型喷雾",
];

export const shortDramaLocalizationLanguages = [
  "中文", "英语", "日语", "韩语", "德语", "法语", "巴西葡萄牙语", "泰语", "印度尼西亚语", "越南语",
  "马来语", "菲律宾语", "意大利语", "俄语", "荷兰语", "波兰语", "土耳其语", "瑞典语", "西班牙西班牙语",
  "墨西哥西班牙语", "阿拉伯语", "葡萄牙葡萄牙语", "芬兰语", "丹麦语", "挪威语", "捷克语", "匈牙利语",
  "希腊语", "罗马尼亚语", "印地语",
];

export const shortDramaLocalizationModes = [
  { id: "redraw", label: "转绘" },
  { id: "translate", label: "翻译" },
] as const;

export const comicStudioCreationModes = [
  { id: "dreamScript", label: "DreamScript" },
  { id: "uploadScript", label: "上传剧本" },
] as const;

export const comicStudioDetailSections = [
  "章节",
  "目标受众",
  "故事类型",
  "核心梗",
  "故事概览",
  "七段式故事大纲",
  "引用剧本改编",
] as const;
