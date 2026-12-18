import { Router } from "express";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { realpath } from "@solodrama/file";
import u from "@/utils";
import { error, success } from "@/lib/responseFormat";
import { getRuntimePlatform } from "@/lib/platform";

const router = Router();
const runFile = promisify(execFile);

export default router.post("/", async (req, res) => {
  // ACT: 本机部署的独立 server 在本机浏览器访问时也允许弹出系统目录选择器；
  // 由运行平台、请求地址和同源工作区头共同校验，远程部署不启用。
  const supported = process.platform === "win32" || process.platform === "darwin";
  // ACT: 仅本机部署（桌面宿主、本机开发或 SOLODRAMA_LOCAL_SERVER）且请求来自本机时启用系统选择器。
  const native = supported && getRuntimePlatform().local && u.workspace.isLocalHostRequest(req);
  res.set("Cache-Control", "no-store");
  if (!native) return res.json(success({ native: false, directory: null }));

  if (!u.workspace.isLocalWorkspaceRequest(req)) {
    return res.status(403).json(error("仅允许本机开发页面选择目录", null, 403));
  }

  const windowsScript = `
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$dialog = [System.Windows.Forms.FolderBrowserDialog]::new()
$dialog.Description = "选择工作目录"
$owner = [System.Windows.Forms.Form]::new()
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
try {
  # ACT: 隐形父窗口先显示，系统目录弹窗才能继承置顶状态。
  $owner.Show()
  $owner.TopMost = $true
  $owner.Activate()
  if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Write($dialog.SelectedPath) }
} finally { $dialog.Dispose(); $owner.Dispose() }
`;
  const macScript = `try
  return POSIX path of (choose folder with prompt "选择工作目录")
on error number -128
  return ""
end try`;
  try {
    const { stdout } = process.platform === "win32"
      ? await runFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", windowsScript], { windowsHide: true })
      : await runFile("/usr/bin/osascript", ["-e", macScript]);
    const selected = stdout.replace(/\r?\n$/, "");
    const directory = selected ? await realpath(selected) : null;
    res.json(success({ native: true, directory }));
  } catch {
    res.status(500).json(error("无法打开本机文件夹选择器，请重试", null, 500));
  }
});
