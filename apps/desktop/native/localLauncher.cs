using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class LocalLauncher
{
    private static readonly string LogPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SoloDramaLauncher", "launcherWrapper.log");

    [STAThread]
    private static void Main()
    {
        try
        {
            string script = FindScript(AppDomain.CurrentDomain.BaseDirectory);
            Log("script=" + (script ?? "<missing>"));
            if (script == null) throw new FileNotFoundException("未找到 launch.ps1，请将启动器放在 SoloDrama 仓库内。");
            string powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
            Log("powershell=" + powershell + "; exists=" + File.Exists(powershell));
            if (!File.Exists(powershell)) throw new FileNotFoundException("未找到 Windows PowerShell。");
            var start = new ProcessStartInfo
            {
                FileName = powershell,
                Arguments = "-NoLogo -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + script + "\"",
                WorkingDirectory = Path.GetDirectoryName(script),
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden,
            };
            Process process = Process.Start(start);
            Log("started pid=" + (process == null ? "<null>" : process.Id.ToString()));
        }
        catch (Exception error)
        {
            Log("error=" + error);
            MessageBox.Show(error.Message, "SoloDrama 启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static string FindScript(string startDirectory)
    {
        DirectoryInfo current = new DirectoryInfo(startDirectory);
        for (int depth = 0; current != null && depth < 4; depth++, current = current.Parent)
        {
            string candidate = Path.Combine(current.FullName, "launch.ps1");
            if (File.Exists(candidate)) return candidate;
        }
        return null;
    }

    private static void Log(string value)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(LogPath));
            File.AppendAllText(LogPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + value + Environment.NewLine);
        }
        catch { }
    }
}