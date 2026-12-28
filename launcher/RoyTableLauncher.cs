using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Windows.Forms;

namespace RoyTableDirect
{
    static class Program
    {
        private const int DefaultWebPort = 3000;
        private const int DefaultApiPort = 8080;

        [STAThread]
        static int Main()
        {
            try
            {
                string root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
                int webPort = DefaultWebPort;
                int apiPort = DefaultApiPort;

                string envPath = Path.Combine(root, ".env");
                if (File.Exists(envPath))
                {
                    foreach (string rawLine in File.ReadAllLines(envPath))
                    {
                        string line = rawLine.Trim();
                        if (string.IsNullOrEmpty(line) || line.StartsWith("#")) continue;
                        int eq = line.IndexOf('=');
                        if (eq <= 0) continue;
                        string key = line.Substring(0, eq).Trim();
                        string val = line.Substring(eq + 1).Trim();
                        int parsed;
                        if (key == "WEB_PORT" && int.TryParse(val, out parsed) && parsed > 0) webPort = parsed;
                        if (key == "API_PORT" && int.TryParse(val, out parsed) && parsed > 0) apiPort = parsed;
                    }
                }

                string webUrl = "http://localhost:" + webPort;
                string healthUrl = "http://127.0.0.1:" + apiPort + "/api/v1/health";

                // 1. Fast-check if RoyTable is already running (timeout ~800ms)
                if (IsHttpOk(webUrl, 800) && IsHttpOk(healthUrl, 800))
                {
                    OpenDefaultBrowser(webUrl);
                    return 0;
                }

                // 2. Verify first-time setup is complete
                string apiDist = Path.Combine(root, "apps", "api", "dist", "main.js");
                string webOut = Path.Combine(root, "apps", "web", ".output", "server", "index.mjs");
                string startScript = Path.Combine(root, "scripts", "start-direct.ps1");

                if (!File.Exists(envPath) || !File.Exists(apiDist) || !File.Exists(webOut) || !File.Exists(startScript))
                {
                    MessageBox.Show(
                        "RoyTable chưa được cài đặt lần đầu.\n\nVui lòng chạy file Setup-RoyTable-FirstTime.bat trước khi mở RoyTable.exe.",
                        "RoyTable",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information
                    );
                    return 1;
                }

                // 3. Silently invoke scripts/start-direct.ps1 (no console window, no launcher UI)
                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + startScript + "\"",
                    WorkingDirectory = root,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(psi);
                return 0;
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Không thể khởi động RoyTable:\n" + ex.Message,
                    "RoyTable",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return 1;
            }
        }

        private static bool IsHttpOk(string url, int timeoutMs)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "GET";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                req.AllowAutoRedirect = true;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    int code = (int)resp.StatusCode;
                    return code >= 200 && code < 400;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void OpenDefaultBrowser(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = url,
                    UseShellExecute = true
                });
            }
            catch { }
        }
    }
}
