import { stat } from "@solodrama/file";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { Router } from "express";
import { z } from "zod";
import u from "@/utils";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import { getRuntimePlatform } from "@/lib/platform";

const router = Router();

// ACT: 后台服务启动 Explorer 时窗口不会自动进入前台；打开后通过已存在的资源管理器窗口把目标窗口切到前台。
// 路径由环境变量传入且脚本保持纯 ASCII，避免 Windows PowerShell 5.1 的脚本编码问题。
const activateExplorerScript = `
$ErrorActionPreference = "SilentlyContinue"
$path = $env:SOLODRAMA_REVEAL_PATH
if (-not $path) { exit }
$folder = $env:SOLODRAMA_REVEAL_FOLDER -eq "1"
$dir = if ($folder) { $path.TrimEnd("\\") } else { [System.IO.Path]::GetDirectoryName($path).TrimEnd("\\") }
$name = if ($folder) { "" } else { [System.IO.Path]::GetFileName($path) }
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SoloDramaRevealWindow {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
$shell = New-Object -ComObject Shell.Application
$window = $null
$fallback = $null
for ($i = 0; $i -lt 25 -and -not $window; $i++) {
  foreach ($w in $shell.Windows()) {
    try {
      $windowPath = $w.Document.Folder.Self.Path
      if (-not $windowPath -or ($windowPath.TrimEnd("\\") -ne $dir)) { continue }
      if ($folder) { $window = $w; break }
      if (-not $fallback) { $fallback = $w }
      $selected = @($w.Document.SelectedItems() | ForEach-Object { $_.Name })
      if ($selected -contains $name) { $window = $w; break }
    } catch {}
  }
  if (-not $window) { Start-Sleep -Milliseconds 120 }
}
if (-not $window) { $window = $fallback }
if ($window) {
  $hwnd = [IntPtr][int64]$window.HWND
  [SoloDramaRevealWindow]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
  [SoloDramaRevealWindow]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
  [SoloDramaRevealWindow]::ShowWindow($hwnd, 9) | Out-Null
  [SoloDramaRevealWindow]::SetForegroundWindow($hwnd) | Out-Null
}
`;

export default router.post("/", validateFields({ directory: z.string().min(1).max(4096), path: z.string().max(4096) }), async (req, res) => {
  const desktop = u.desktop.getDesktopRuntime(req);
  // ACT: 独立 server 在本机浏览器访问时也可打开文件所在位置；远程页面仍保留安全边界。
  const localHost = (process.platform === "win32" || process.platform === "darwin") && getRuntimePlatform().local && u.workspace.isLocalHostRequest(req);
  const native = !!desktop || getRuntimePlatform().nativeDevelopment || localHost;
  if (!native || !u.workspace.isLocalWorkspaceRequest(req)) throw Object.assign(new Error("仅支持桌面客户端或本机开发页面打开文件所在位置"), { status: 403 });
  const relativePath = req.body.path.trim();
  const folderOnly = !relativePath || relativePath === ".";
  const { path } = await u.workspaceFile.resolveWorkspaceFile(req, req.body.directory, folderOnly ? "" : relativePath);
  await stat(path);
  if (desktop) desktop.showItemInFolder(path);
  else {
    const child = process.platform === "win32"
      ? spawn(resolve(process.env.WINDIR ?? "C:\\Windows", "explorer.exe"), folderOnly ? [path] : ["/select,", path], { windowsHide: true, stdio: "ignore" })
      : spawn("/usr/bin/open", folderOnly ? [path] : ["-R", path], { stdio: "ignore" });
    await new Promise<void>((resolve, reject) => { child.once("error", reject); child.once("spawn", resolve); });
    child.unref();
    if (process.platform === "win32") {
      const activator = spawn("powershell.exe", [
        "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden",
        "-EncodedCommand", Buffer.from(activateExplorerScript, "utf16le").toString("base64"),
      ], {
        env: { ...process.env, SOLODRAMA_REVEAL_PATH: path, SOLODRAMA_REVEAL_FOLDER: folderOnly ? "1" : "0" },
        windowsHide: true, stdio: "ignore",
      });
      activator.on("error", () => {});
      activator.unref();
    }
  }
  res.json(success());
});