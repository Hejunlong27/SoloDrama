// ACT: 一个进程一个宿主，由启动入口声明；子进程默认是独立服务，不继承宿主权限。
let runtimeHost: "server" | "desktop" | "mobile" = "server";

export function setRuntimeHost(host: typeof runtimeHost) {
  runtimeHost = host;
}

// 宿主在启动过程中设置，每次调用读取，不在导入时缓存或初始化配置。
export function getRuntimePlatform() {
  const os = (process.platform as string) === "openharmony" || (process.platform === "linux" && process.env.SOLODRAMA_PLATFORM === "ohos") ? "ohos" : process.platform;
  const development = process.env.NODE_ENV === "dev";
  const desktop = runtimeHost === "desktop";
  const mobile = runtimeHost === "mobile";
  const desktopSystem = process.platform === "win32" || process.platform === "darwin";
  const nativeDevelopment = desktopSystem && development;
  // ACT: 本地启动器使用生产构建，NODE_ENV 会在打包时折叠，必须用运行时标志声明本机宿主。
  const localServer = desktopSystem && process.env.SOLODRAMA_LOCAL_SERVER === "1";
  // local 表示本机任意工作目录能力，不代替请求授权。
  const local = desktop || nativeDevelopment || localServer;

  return {
    os, development, desktop, mobile, local,
    nativeDevelopment, localServer,
    // ACT: 云端独立服务默认不向 Agent 暴露浏览器；显式设置 SOLODRAMA_HEADLESS_BROWSER=1 时启用已有本机 Chrome 做版权资料真实工作台截图。
    browserSupported: desktop || development || localServer || process.env.SOLODRAMA_HEADLESS_BROWSER === "1",
    // 独立 Linux 服务仍保留服务器工作区边界；桌面宿主和本机启动器始终限制 Host。
    requiresLocalHost: desktop || nativeDevelopment || localServer,
  };
}
