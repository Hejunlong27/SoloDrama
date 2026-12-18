# 游戏包适配

## 通用 H5

游戏包包含：

- `index.html` 独立播放器。
- `game.json` 剧情与媒体清单。
- `segments/` 规范化 MP4。
- `project.json` 可继续编辑的母版。

要求：

- 视频为浏览器可播放的 H.264/AAC MP4。
- 所有媒体使用相对路径。
- 移动端支持触控、竖屏/横屏安全区和全屏播放。
- 不依赖外部 CDN 或远程服务即可播放。

## Android/TapTap

TapTap 移动商店直接上传的是 APK，不是普通 H5 文件夹。要交付 TapTap 安装包，需要在 H5 游戏包外增加 Android WebView 外壳：

- 配置包名和版本号。
- 配置横竖屏。
- 加载本地 `index.html` 和 `segments/`。
- 处理 Android 返回键和全屏播放。
- 禁止任意外部跳转。
- 使用正式签名并完成平台要求的资质、备案和隐私材料。

TapTap 小游戏不是普通网页直接上传：它使用 `game.js`、`game.json` 和平台 API，需要单独适配和前置备案。

## 平台选择

- 内部审核：H5 包。
- B 站：H5 同源视频 + B 站人工连线资料。
- TapTap 移动端：Android APK 外壳。
- 后续桌面平台：可复用 H5 播放器，再增加桌面壳。
