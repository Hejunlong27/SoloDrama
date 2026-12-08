$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$projectRoot = $PSScriptRoot
$dataDirectory = Join-Path $projectRoot "data"
$runtimeDirectory = Join-Path $env:LOCALAPPDATA "SoloDramaLauncher"
$logDirectory = Join-Path $runtimeDirectory "logs"
$runtimeFile = Join-Path $runtimeDirectory "runtime.json"
$launcherStamp = Get-Date -Format "yyyyMMdd-HHmmss"
$mutex = [System.Threading.Mutex]::new($false, "Local\SoloDramaLocalLauncher")
$mutexAcquired = $false
$notifyIcon = $null
$appIcon = $null
$serverProcess = $null
$appUrl = $null

New-Item -ItemType Directory -Path $runtimeDirectory, $logDirectory, $dataDirectory -Force | Out-Null

function writeLauncherLog([string]$message) {
  try {
    Add-Content -LiteralPath (Join-Path $logDirectory "launcher.log") -Value "[$(Get-Date -Format "yyyy-MM-dd HH:mm:ss")] $message" -Encoding UTF8
  } catch {}
}

function showError([string]$message) {
  writeLauncherLog "错误：$message"
  [System.Windows.Forms.MessageBox]::Show($message, "SoloDrama 启动失败", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
}

function findBun() {
  $candidates = @(
    (Get-Command bun.exe -ErrorAction SilentlyContinue).Source,
    (Join-Path $env:APPDATA "npm\node_modules\bun\bin\bun.exe"),
    (Join-Path $env:USERPROFILE ".bun\bin\bun.exe")
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate }
  }
  throw "未找到 Bun。请先安装 Bun 1.4.3，并确保 bun 已加入 PATH。"
}

function testProcess([int]$processId) {
  if ($processId -le 0) { return $false }
  return $null -ne (Get-Process -Id $processId -ErrorAction SilentlyContinue)
}

function readRuntime() {
  if (-not (Test-Path -LiteralPath $runtimeFile)) { return $null }
  try { return Get-Content -LiteralPath $runtimeFile -Raw | ConvertFrom-Json } catch { return $null }
}

function testPort([int]$port) {
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $task = $client.ConnectAsync("127.0.0.1", $port)
    if (-not $task.Wait(250)) { return $false }
    return $client.Connected
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function getFreePort() {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
  $listener.Start()
  try { return ([System.Net.IPEndPoint]$listener.LocalEndpoint).Port } finally { $listener.Stop() }
}

function openApp() {
  if ($script:appUrl) { Start-Process $script:appUrl }
}

function openRuntimeFromState() {
  $runtime = readRuntime
  if (-not $runtime -or -not $runtime.port) { return $false }
  if (-not (testProcess ([int]$runtime.pid))) { return $false }
  if (-not (testPort ([int]$runtime.port))) { return $false }
  $url = if ($runtime.url) { [string]$runtime.url } else { "http://127.0.0.1:$($runtime.port)" }
  Start-Process $url
  return $true
}

function testBuildFresh() {
  $serverBuild = Join-Path $projectRoot "build\server\index.js"
  $webBuild = Join-Path $projectRoot "build\web\index.html"
  if (-not (Test-Path -LiteralPath $serverBuild) -or -not (Test-Path -LiteralPath $webBuild)) { return $false }
  $buildTime = [Math]::Min((Get-Item -LiteralPath $serverBuild).LastWriteTimeUtc.Ticks, (Get-Item -LiteralPath $webBuild).LastWriteTimeUtc.Ticks)
  $sourceRoots = @(
    "apps\server\src",
    "apps\web\src",
    "packages\production",
    "packages\providers\src",
    "packages\nodeShared\src",
    "packages\nodes",
    "packages\ext",
    "packages\toolScaffold\src",
    "packages\tools\productionPipeline\src"
  )
  foreach ($relative in $sourceRoots) {
    $root = Join-Path $projectRoot $relative
    if (-not (Test-Path -LiteralPath $root)) { continue }
    $latest = Get-ChildItem -LiteralPath $root -Recurse -File -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -notmatch '\\node_modules\\' } |
      Sort-Object LastWriteTimeUtc -Descending |
      Select-Object -First 1
    if ($latest -and $latest.LastWriteTimeUtc.Ticks -gt $buildTime) { return $false }
  }
  return $true
}

function waitForExistingRuntime() {
  $deadline = [DateTime]::UtcNow.AddSeconds(30)
  while ([DateTime]::UtcNow -lt $deadline) {
    if (openRuntimeFromState) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}

function invokeBunCommand([string[]]$arguments, [string]$label) {
  $stdout = Join-Path $logDirectory "$label-$launcherStamp.out.log"
  $stderr = Join-Path $logDirectory "$label-$launcherStamp.err.log"
  if ($notifyIcon) { $notifyIcon.Text = "SoloDrama 正在准备运行环境" }
  writeLauncherLog "开始 $label"
  # ACT: Bun 会把正常构建进度写入 stderr；用子进程重定向，避免 Windows PowerShell 将其误判为终止错误。
  $process = Start-Process -FilePath $script:bunPath -ArgumentList $arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru -Wait
  if (-not $process) { throw "$label 无法启动 Bun 进程" }
  $exitCode = $process.ExitCode
  writeLauncherLog "$label 退出码=$exitCode"
  if ($exitCode -ne 0) {
    throw "$label 失败。日志：$stdout`n$stderr"
  }
  writeLauncherLog "完成 $label"
}
function startServer([int]$port) {
  $stdout = Join-Path $logDirectory "server-$launcherStamp.out.log"
  $stderr = Join-Path $logDirectory "server-$launcherStamp.err.log"
  $serverEntry = Join-Path $projectRoot "build\server\index.js"
  $previousPort = $env:SOLODRAMA_SERVER_PORT
  $previousDataDirectory = $env:SOLODRAMA_DATA_DIR
  $previousHost = $env:SOLODRAMA_SERVER_HOST
  $previousLocalServer = $env:SOLODRAMA_LOCAL_SERVER
  $previousNodeEnvironment = $env:NODE_ENV
  try {
    $env:SOLODRAMA_SERVER_PORT = [string]$port
    $env:SOLODRAMA_DATA_DIR = $dataDirectory
    # ACT: 生产构建无法在运行时切换 NODE_ENV；显式声明本机宿主，并只监听回环地址。
    $env:SOLODRAMA_SERVER_HOST = "127.0.0.1"
    $env:SOLODRAMA_LOCAL_SERVER = "1"
    $env:NODE_ENV = "production"
    $script:serverProcess = Start-Process -FilePath $script:bunPath -ArgumentList @("`"$serverEntry`"") -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
  } finally {
    if ($null -eq $previousPort) { Remove-Item Env:SOLODRAMA_SERVER_PORT -ErrorAction SilentlyContinue } else { $env:SOLODRAMA_SERVER_PORT = $previousPort }
    if ($null -eq $previousDataDirectory) { Remove-Item Env:SOLODRAMA_DATA_DIR -ErrorAction SilentlyContinue } else { $env:SOLODRAMA_DATA_DIR = $previousDataDirectory }
    if ($null -eq $previousHost) { Remove-Item Env:SOLODRAMA_SERVER_HOST -ErrorAction SilentlyContinue } else { $env:SOLODRAMA_SERVER_HOST = $previousHost }
    if ($null -eq $previousLocalServer) { Remove-Item Env:SOLODRAMA_LOCAL_SERVER -ErrorAction SilentlyContinue } else { $env:SOLODRAMA_LOCAL_SERVER = $previousLocalServer }
    if ($null -eq $previousNodeEnvironment) { Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue } else { $env:NODE_ENV = $previousNodeEnvironment }
  }
  writeLauncherLog "服务进程 PID=$($script:serverProcess.Id)，端口=$port"
}

function waitForServer([int]$port) {
  $deadline = [DateTime]::UtcNow.AddSeconds(120)
  while ([DateTime]::UtcNow -lt $deadline) {
    if ($script:serverProcess.HasExited) { throw "本地服务已退出。请查看日志目录：$logDirectory" }
    if (testPort $port) { return }
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 250
  }
  throw "本地服务启动超时。请查看日志目录：$logDirectory"
}

function initializeTray() {
  $iconPath = Join-Path $projectRoot "packages\assets\logo.ico"
  if (Test-Path -LiteralPath $iconPath) {
    $script:appIcon = [System.Drawing.Icon]::new($iconPath)
    $script:notifyIcon = [System.Windows.Forms.NotifyIcon]::new()
    $script:notifyIcon.Icon = $script:appIcon
  } else {
    $script:appIcon = [System.Drawing.SystemIcons]::Application
    $script:notifyIcon = [System.Windows.Forms.NotifyIcon]::new()
    $script:notifyIcon.Icon = $script:appIcon
  }
  $script:notifyIcon.Text = "SoloDrama 正在启动"
  $script:notifyIcon.Visible = $true

  $menu = [System.Windows.Forms.ContextMenuStrip]::new()
  $openItem = [System.Windows.Forms.ToolStripMenuItem]::new("打开 SoloDrama")
  $openItem.Add_Click({ openApp })
  $logItem = [System.Windows.Forms.ToolStripMenuItem]::new("打开日志目录")
  $logItem.Add_Click({ Start-Process $script:logDirectory })
  $dataItem = [System.Windows.Forms.ToolStripMenuItem]::new("打开数据目录")
  $dataItem.Add_Click({ Start-Process $script:dataDirectory })
  $exitItem = [System.Windows.Forms.ToolStripMenuItem]::new("退出并停止服务")
  $exitItem.Add_Click({
    if ($script:notifyIcon) { $script:notifyIcon.Visible = $false }
    [System.Windows.Forms.Application]::Exit()
  })
  [void]$menu.Items.Add($openItem)
  [void]$menu.Items.Add($logItem)
  [void]$menu.Items.Add($dataItem)
  [void]$menu.Items.Add([System.Windows.Forms.ToolStripSeparator]::new())
  [void]$menu.Items.Add($exitItem)
  $script:notifyIcon.ContextMenuStrip = $menu
  $script:notifyIcon.Add_MouseDoubleClick({ openApp })
}

try {
  try { $mutexAcquired = $mutex.WaitOne(0) }
  catch [System.Threading.AbandonedMutexException] { $mutexAcquired = $true }

  if (-not $mutexAcquired) {
    if (-not (waitForExistingRuntime)) {
      showError "SoloDrama 启动器已在运行，但本地服务尚未就绪。请稍后再试。"
    }
    exit 0
  }

  # 上一次启动器异常退出但服务仍存活时，直接复用，避免重复启动本地后端。
  if (openRuntimeFromState) { exit 0 }

  $script:bunPath = findBun
  initializeTray
  writeLauncherLog "启动器开始：$projectRoot"

  if (-not (Test-Path -LiteralPath (Join-Path $projectRoot "node_modules"))) {
    $notifyIcon.ShowBalloonTip(5000, "SoloDrama", "首次启动，正在安装依赖。", [System.Windows.Forms.ToolTipIcon]::Info)
    invokeBunCommand @("install", "--frozen-lockfile") "install"
  }

  $requiredBuilds = @(
    "build\server\index.js",
    "build\web\index.html",
    "build\tools",
    "build\nodes",
    "build\ext",
    "build\providers",
    "build\skills"
  )
  $missingBuild = $requiredBuilds | Where-Object { -not (Test-Path -LiteralPath (Join-Path $projectRoot $_)) }
  if ($missingBuild -or -not (testBuildFresh)) {
    # ACT: 已有构建产物时直接启动；源码改动后需由开发者显式重新构建，避免每次双击都触发完整构建。
    $notifyIcon.ShowBalloonTip(5000, "SoloDrama", "首次启动，正在准备本地运行产物。", [System.Windows.Forms.ToolTipIcon]::Info)
    invokeBunCommand @("run", "build:server") "buildServer"
  }

  $port = if (testPort 3000) { getFreePort } else { 3000 }
  startServer $port
  waitForServer $port
  $buildVersion = (Get-Item -LiteralPath (Join-Path $projectRoot "build\web\index.html")).LastWriteTimeUtc.Ticks
  $script:appUrl = "http://127.0.0.1:$port/?v=$buildVersion"

  @{
    pid = $script:serverProcess.Id
    launcherPid = $PID
    port = $port
    url = $script:appUrl
    startedAt = (Get-Date).ToUniversalTime().ToString("o")
  } | ConvertTo-Json -Compress | Set-Content -LiteralPath $runtimeFile -Encoding UTF8

  $notifyIcon.Text = "SoloDrama 正在运行，双击打开"
  openApp
  $notifyIcon.ShowBalloonTip(4000, "SoloDrama", "本地服务已就绪。", [System.Windows.Forms.ToolTipIcon]::Info)
  writeLauncherLog "服务就绪：$($script:appUrl)"
  [System.Windows.Forms.Application]::Run()
} catch {
  showError $_.Exception.Message
  exit 1
} finally {
  if ($script:notifyIcon) {
    $script:notifyIcon.Visible = $false
    $script:notifyIcon.Dispose()
  }
  if ($script:serverProcess -and -not $script:serverProcess.HasExited) {
    Stop-Process -Id $script:serverProcess.Id -Force -ErrorAction SilentlyContinue
    [void]$script:serverProcess.WaitForExit(5000)
  }
  $runtime = readRuntime
  if ($script:serverProcess -and $runtime -and [int]$runtime.pid -eq $script:serverProcess.Id) {
    Remove-Item -LiteralPath $runtimeFile -Force -ErrorAction SilentlyContinue
  }
  if ($mutexAcquired) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
  if ($script:appIcon -and $script:appIcon -ne [System.Drawing.SystemIcons]::Application) { $script:appIcon.Dispose() }
}
