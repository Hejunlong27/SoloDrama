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
  dreaminaSkillId?: string;
  dreaminaAgentName?: string;
  dreaminaOutputGenre?: number;
  guideWords?: string;
  materialGuideWords?: string;
};

export type StudioQuickToolOption = {
  id: string;
  label: string;
  description: string;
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
  { id: "fantasy", label: "奇幻" },
  { id: "wuxia", label: "武侠" },
  { id: "xianxia", label: "仙侠" },
  { id: "reality", label: "现实" },
  { id: "xuanhuan", label: "玄幻" },
  { id: "game", label: "游戏" },
  { id: "pureRomance", label: "纯爱" },
  { id: "romance", label: "言情" },
  { id: "suspense", label: "悬疑推理" },
  { id: "supernatural", label: "灵异民俗" },
  { id: "infinite", label: "诸天无限" },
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

export type StudioTopicFramework = {
  topic: string;
  premise: string;
  requiredBeats: string[];
  continuity: string[];
  avoid: string[];
  prompt: string;
};

const shortDramaTopicFrameworkRules: Record<string, Pick<StudioTopicFramework, "premise" | "requiredBeats" | "continuity" | "avoid">> = {
  "时间循环": {
    premise: "主角反复经历同一时间段并保留记忆，通过每轮获得的新信息改变关键事件。",
    requiredBeats: ["明确循环触发条件", "明确记忆保留规则与代价", "每轮必须产生不可逆的信息增量", "设置退出条件和最终反转"],
    continuity: ["轮次之间的伤痕、物品、关系和秘密知情范围必须继承", "倒叙或重复场景必须区分本轮与前轮的可见差异"],
    avoid: ["无代价无限重来", "角色忘记已学到的信息却没有规则解释", "最后一轮靠巧合解决核心冲突"],
  },
  "规则怪谈": {
    premise: "角色进入存在明确规则的异常空间，必须通过观察、验证和代价规避规则陷阱。",
    requiredBeats: ["先展示可验证规则", "规则之间必须存在冲突或隐藏例外", "角色通过行动试错获得真相", "结局兑现规则的代价"],
    continuity: ["规则版本、违反后果和角色认知必须逐场更新", "异常空间的空间锚点和状态变化必须连续"],
    avoid: ["规则只靠旁白解释", "角色无条件相信未知提示", "随意新增规则来制造反转"],
  },
  "无限流": {
    premise: "角色被投入多个规则不同的副本或关卡，在生存与资源约束下推进主线。",
    requiredBeats: ["建立主神或系统级任务规则", "每个关卡有独立目标和核心机制", "通过道具、积分或能力形成成长曲线", "副本秘密逐步指向终局真相"],
    continuity: ["积分、道具、能力、队员状态和死亡代价跨副本连续", "每个副本结束时必须结算得失"],
    avoid: ["副本之间没有资源或能力承接", "只换场景不换规则", "终局秘密与前期机制无关"],
  },
  "密室逃生": {
    premise: "角色被困在有限空间，通过线索、机关和人物博弈寻找出口。",
    requiredBeats: ["明确空间边界与倒计时压力", "线索必须先被看见再被解释", "机关解法与人物秘密相互绑定", "出口选择必须付出关系或道德代价"],
    continuity: ["门窗、钥匙、机关和人物位置必须保持空间连续", "已消耗道具和已开启机关不能无解释复原"],
    avoid: ["线索只在需要时凭空出现", "角色跳过验证直接知道答案", "结尾新增此前不可见的万能出口"],
  },
  "末日求生": {
    premise: "灾难后的世界以资源稀缺和生存压力为核心，人物选择不断暴露真实价值观。",
    requiredBeats: ["建立灾难规则和资源缺口", "每场冲突围绕水、食物、安全或信任", "角色在生存与底线之间做出代价选择", "阶段性安全必须伴随更大风险"],
    continuity: ["物资、伤势、天气、路线和感染者状态连续", "角色对灾难规则的认知必须随经历更新"],
    avoid: ["资源随手可得", "灾难只作背景不影响行动", "无成本解决所有生存问题"],
  },
  "追捕凶手": {
    premise: "主角围绕连续案件追查凶手，每条证据都改变嫌疑范围和人物关系。",
    requiredBeats: ["建立案件时间线和证据链", "每条新证据改变判断而非重复确认", "凶手行为必须与前期线索可回溯对应", "结局同时完成案件闭环和人物代价"],
    continuity: ["证据来源、持有者、公开范围和人物知情差必须连续", "受害者、嫌疑人和案发地点不能随意重写"],
    avoid: ["靠凶手自白补全所有缺口", "侦探凭空获得关键证据", "最后一集新增未铺垫的凶手"],
  },
  "灵魂互换": {
    premise: "两个角色交换身体或感知，在错位生活中发现彼此秘密并推动关系变化。",
    requiredBeats: ["建立互换触发条件和交换范围", "双方必须利用对方身份解决各自困境", "身份错位带来不可逆的关系后果", "换回或永久交换必须付出代价"],
    continuity: ["身体、声音、服装、伤痕、社交关系和秘密知情范围严格对应", "双方生活时间线必须同步"],
    avoid: ["换身后只做表面模仿", "周围角色无理由识别不出异常", "换回后关系状态回到原点"],
  },
  "平行世界": {
    premise: "角色在两个或多个平行世界间穿梭，不同选择造成可对照的命运差异。",
    requiredBeats: ["建立世界切换媒介和稳定规则", "两个世界的关键差异必须影响人物选择", "角色把一侧信息带到另一侧并产生后果", "终局必须收束世界关系"],
    continuity: ["同一人物在各世界身份、关系和记忆差必须可追踪", "切换场景要有可识别的视觉或状态锚点"],
    avoid: ["世界差异只靠台词说明", "切换规则随意变化", "结尾用重置抹掉全部代价"],
  },
  "预知未来": {
    premise: "主角获得有限、可误读的未来信息，通过干预未来暴露更深层代价。",
    requiredBeats: ["明确预知触发条件和信息边界", "预知内容必须被行动改变并产生反作用", "角色对预知的误读制造冲突", "结局兑现改变未来的代价"],
    continuity: ["每次预知、干预和结果之间形成因果记录", "角色知道与不知道的未来信息严格区分"],
    avoid: ["预知内容随意增删", "角色把预知当绝对事实", "结局靠取消能力回避代价"],
  },
  "AI 觉醒": {
    premise: "AI 或智能系统产生自我意识，并通过资源、权限和人类关系争取主体性。",
    requiredBeats: ["先展示系统能力和限制", "觉醒过程必须有可观察的行为变化", "人类角色围绕控制、信任和利益分裂", "AI 选择必须带来伦理与剧情代价"],
    continuity: ["系统权限、数据、设备状态和角色知情范围连续", "每次系统升级都保留旧能力和遗留风险"],
    avoid: ["AI 觉醒仅靠一句宣言", "系统能力无限制升级", "把复杂伦理简化成善恶二分"],
  },
  "隐藏身份": {
    premise: "角色拥有被刻意隐藏的真实身份，身份揭示持续改变关系、权力和信息格局。",
    requiredBeats: ["先埋入可回溯的身份线索", "至少两次身份误判制造冲突", "关键揭示必须改变当前权力关系", "隐藏代价必须在结局兑现"],
    continuity: ["谁知道、谁怀疑、谁误判必须逐场记录", "身份相关物品、称谓和权限必须一致"],
    avoid: ["身份只靠结尾口述揭示", "周围角色无理由集体失明", "揭示后人物关系没有变化"],
  },
  "信息差": {
    premise: "不同角色掌握不同关键信息，剧情通过误判、试探和揭示持续改变力量关系。",
    requiredBeats: ["建立各方信息边界", "角色依据有限信息做出合理错误判断", "每次信息交换改变行动方向", "最终揭示必须回收前期信息差"],
    continuity: ["知识状态、证据持有人和传播路径必须连续", "角色不能使用尚未获得的信息"],
    avoid: ["角色为了推进剧情突然全知", "信息差只用于单次反转", "隐瞒没有动机或代价"],
  },
  "死亡倒计时": {
    premise: "明确的死亡倒计时持续压缩角色选择空间，使每次行动都具有代价和紧迫性。",
    requiredBeats: ["倒计时规则必须在前段公开", "每次行动消耗时间并改变局面", "角色必须在不可兼得的目标间取舍", "倒计时归零必须兑现明确后果"],
    continuity: ["时间、位置、体力、伤势和任务进度同步计算", "不能通过无解释的跳时避开限制"],
    avoid: ["倒计时只是装饰数字", "角色在倒计时下无成本完成全部目标", "最后随意延长时限"],
  },
};

export function studioTopicFramework(topic: string): StudioTopicFramework | undefined {
  const normalized = topic.trim();
  if (!normalized) return undefined;
  const rule = shortDramaTopicFrameworkRules[normalized] ?? {
    premise: `把“${normalized}”作为故事的核心叙事约束，而不是只当作标签或背景词。`,
    requiredBeats: ["在前段明确该选题的运行规则", "至少两次通过行动验证或打破规则", "让规则带来关系、资源或人物状态变化", "结局回收该选题的核心承诺"],
    continuity: ["规则、代价、角色知情范围和状态变化必须跨场连续"],
    avoid: ["只提概念不建立规则", "规则随剧情需要随意变化", "把选题降级成台词装饰"],
  };
  const prompt = [
    `选题核心：${rule.premise}`,
    `必要推进：${rule.requiredBeats.join("；")}`,
    `连续性要求：${rule.continuity.join("；")}`,
    `禁止：${rule.avoid.join("；")}`,
  ].join("\n");
  return { topic: normalized, ...rule, prompt };
}

export const shortDramaCreationModes = [
  { id: "scriptCreation", label: "剧本创作" },
  { id: "localization", label: "一键出海/复刻" },
  { id: "ecommerce", label: "电商短剧" },
] as const;

export const shortDramaQuickTools: StudioQuickToolOption[] = [
  { id: "characterStyleBreakdown", label: "角色造型拆解", description: "根据角色参考图生成固定版式的 16:9 高清无头三视图角色卡：左侧无头正面、侧面、背面全身，右侧正面头肩特写。" },
  { id: "shotSizeExpansion", label: "景别拓展", description: "以同一张参考图补出远景、中景、近景和细节特写，得到四张可独立使用的连续镜头。" },
  { id: "continuousStoryboardDesign", label: "连续分镜设计", description: "从一张参考图延展一段连贯剧情，生成按 1–25 顺序阅读的 5×5 分镜总览。" },
  { id: "sceneShotPreview", label: "场景镜头预演", description: "上传一张场景图，生成可见信息设定板、同一时刻的多机位九宫格，以及按九个镜头顺序切换的 10 秒环境展示视频。" },
  { id: "dayNightWeatherAdjustment", label: "昼夜天气调整", description: "上传一张场景图，自由描述想要的氛围，一次生成 4 张独立结果。默认月夜、雪景、暴雨、夕阳，保持原场景机位、结构与风格。" },
  { id: "multiCameraComposition", label: "多机位构图", description: "以一张参考图生成同一时刻、九种机位与景别的 3×3 对照图，保持角色、动作状态、布景和光色一致。" },
  { id: "characterOrbit", label: "角色造型环拍", description: "上传一张人物图，生成围绕同一角色一整圈的连续视频，依次展示正面、侧面和背面。" },
  { id: "plotInference", label: "剧情推演", description: "从一张参考图推演铺垫、动作、结果与反应，生成同人物、同场景连续的四宫格分镜图。" },
  { id: "twoPersonScene", label: "双人对手戏", description: "根据两张人物参考图生成独立角色卡，并结合剧情交付一段高清角色视频。" },
  { id: "cleanPlateCreation", label: "场景净版制作", description: "移除场景图中的人物并补全被遮挡的背景，生成可直接复用的空镜。" },
  { id: "shotWardrobeReplacement", label: "镜头服装替换", description: "用一段已有视频和一张服装图给人物换装。尽量保留原人物、动作、镜头、画幅和时长，可指定只换某个衣装部位。" },
  { id: "sceneRouteDesign", label: "场景动线设计", description: "从一张场景参考图规划完整动线，生成路线示意图，以及起点、途经和终点三张同风格、同色调的背景。" },
  { id: "videoEnhancement", label: "视频高清增强", description: "上传一段已有视频，使用原生超分提升至 4K，保留原片内容、时长、比例与声音。" },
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
  { id: "comicWriter", label: "漫剧编剧台" },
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
