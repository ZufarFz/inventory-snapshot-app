using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace InventoryReportOnlineInstaller
{
    public class InstallerForm : Form
    {
        private const string LatestApiUrl =
            "https://api.github.com/repos/ZufarFz/inventory-snapshot-app/releases/latest";
        private const string LatestYmlUrl =
            "https://github.com/ZufarFz/inventory-snapshot-app/releases/latest/download/latest.yml";
        private const string ReleaseDownloadBase =
            "https://github.com/ZufarFz/inventory-snapshot-app/releases/latest/download/";

        private Label statusLabel;
        private Label detailLabel;
        private ProgressBar progressBar;
        private Button cancelButton;
        private WebClient webClient;
        private bool cancelled = false;
        private string tempExePath;
        private string lastError = "";

        public InstallerForm()
        {
            Text = "Inventory Report - Online Installer";
            Width = 440;
            Height = 195;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.White;

            statusLabel = new Label
            {
                Text = "Memeriksa versi terbaru Inventory Report...",
                Left = 20,
                Top = 20,
                Width = 385,
                Height = 22,
                Font = new Font("Segoe UI", 10, FontStyle.Bold),
            };

            detailLabel = new Label
            {
                Text = "Menghubungi GitHub Releases...",
                Left = 20,
                Top = 48,
                Width = 385,
                Height = 20,
                Font = new Font("Segoe UI", 8.5f),
                ForeColor = Color.DimGray,
            };

            progressBar = new ProgressBar
            {
                Left = 20,
                Top = 78,
                Width = 385,
                Height = 22,
                Style = ProgressBarStyle.Marquee,
            };

            cancelButton = new Button
            {
                Text = "Batal",
                Left = 320,
                Top = 114,
                Width = 85,
                Height = 28,
            };
            cancelButton.Click += (s, e) =>
            {
                cancelled = true;
                if (webClient != null && webClient.IsBusy)
                {
                    webClient.CancelAsync();
                }
                Close();
            };

            Controls.Add(statusLabel);
            Controls.Add(detailLabel);
            Controls.Add(progressBar);
            Controls.Add(cancelButton);

            Shown += (s, e) => StartInstallFlow();
        }

        private void StartInstallFlow()
        {
            ServicePointManager.SecurityProtocol =
                SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;

            var apiClient = new WebClient();
            apiClient.Headers.Add("User-Agent", "Inventory-Report-Online-Installer");
            apiClient.Headers.Add("Accept", "application/vnd.github+json");
            webClient = apiClient;

            apiClient.DownloadStringCompleted += (s, e) =>
            {
                if (cancelled) return;
                if (e.Error == null && !string.IsNullOrEmpty(e.Result))
                {
                    string json = e.Result;
                    var urlMatch = Regex.Match(
                        json,
                        "\"browser_download_url\"\\s*:\\s*\"([^\"]+\\.exe)\"",
                        RegexOptions.IgnoreCase
                    );
                    if (urlMatch.Success)
                    {
                        var tagMatch = Regex.Match(json, "\"tag_name\"\\s*:\\s*\"([^\"]+)\"");
                        string version = tagMatch.Success ? tagMatch.Groups[1].Value : "terbaru";
                        string directUrl = urlMatch.Groups[1].Value;
                        StartDownloadUrls(version, new string[] { directUrl });
                        return;
                    }
                }

                // Fallback to latest.yml if API rate-limited or failed
                FetchViaLatestYml();
            };

            apiClient.DownloadStringAsync(new Uri(LatestApiUrl));
        }

        private void FetchViaLatestYml()
        {
            var ymlClient = new WebClient();
            ymlClient.Headers.Add("User-Agent", "Inventory-Report-Online-Installer");
            webClient = ymlClient;

            ymlClient.DownloadStringCompleted += (s, e) =>
            {
                if (cancelled) return;
                if (e.Error != null)
                {
                    ShowError("Gagal memeriksa versi terbaru:\n" + e.Error.Message);
                    return;
                }

                string yml = e.Result ?? "";
                string version = ExtractYamlField(yml, "version") ?? "terbaru";
                string rawPath = ExtractYamlField(yml, "path");

                if (string.IsNullOrEmpty(rawPath))
                {
                    ShowError("Format latest.yml tidak valid (field 'path' tidak ditemukan).");
                    return;
                }

                string[] urls = new string[]
                {
                    ReleaseDownloadBase + rawPath,
                    ReleaseDownloadBase + rawPath.Replace('-', '.'),
                    ReleaseDownloadBase + rawPath.Replace(' ', '.'),
                    ReleaseDownloadBase + rawPath.Replace(' ', '-'),
                };

                StartDownloadUrls("v" + version, urls);
            };

            ymlClient.DownloadStringAsync(new Uri(LatestYmlUrl));
        }

        private void StartDownloadUrls(string versionLabel, string[] urls)
        {
            statusLabel.Text = "Mengunduh Inventory Report " + versionLabel + "...";
            progressBar.Style = ProgressBarStyle.Continuous;
            progressBar.Value = 0;

            string safeVer = Regex.Replace(versionLabel, @"[^a-zA-Z0-9._-]", "");
            tempExePath = Path.Combine(
                Path.GetTempPath(),
                "InventoryReportSetup-" + safeVer + ".exe"
            );

            DownloadWithFallback(urls, 0);
        }

        private void DownloadWithFallback(string[] urls, int index)
        {
            if (cancelled) return;
            if (index >= urls.Length)
            {
                ShowError("File installer tidak ditemukan di GitHub Releases.\n" + lastError);
                return;
            }

            string url = urls[index];
            detailLabel.Text = "Mengunduh dari GitHub Releases...";

            var dlClient = new WebClient();
            dlClient.Headers.Add("User-Agent", "Inventory-Report-Online-Installer");
            webClient = dlClient;

            dlClient.DownloadProgressChanged += (s, ev) =>
            {
                if (cancelled) return;
                progressBar.Value = Math.Min(100, Math.Max(0, ev.ProgressPercentage));
                double mbDone = ev.BytesReceived / 1048576.0;
                double mbTotal = ev.TotalBytesToReceive / 1048576.0;
                if (ev.TotalBytesToReceive > 0)
                {
                    detailLabel.Text = string.Format(
                        "{0:0.0} MB / {1:0.0} MB ({2}%)",
                        mbDone,
                        mbTotal,
                        ev.ProgressPercentage
                    );
                }
            };

            dlClient.DownloadFileCompleted += (s, ev) =>
            {
                if (cancelled || ev.Cancelled) return;
                if (ev.Error != null)
                {
                    lastError = ev.Error.Message;
                    DownloadWithFallback(urls, index + 1);
                    return;
                }

                statusLabel.Text = "Menjalankan installer...";
                detailLabel.Text = "Mohon tunggu, jendela instalasi akan segera muncul.";
                progressBar.Value = 100;

                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = tempExePath,
                        UseShellExecute = true,
                    });
                    Close();
                }
                catch (Exception ex)
                {
                    ShowError("Gagal menjalankan installer:\n" + ex.Message);
                }
            };

            dlClient.DownloadFileAsync(new Uri(url), tempExePath);
        }

        private static string ExtractYamlField(string yml, string field)
        {
            var match = Regex.Match(yml, @"^" + field + @":\s*(.+)$", RegexOptions.Multiline);
            if (!match.Success) return null;
            return match.Groups[1].Value.Trim().Trim('\'', '"');
        }

        private void ShowError(string msg)
        {
            MessageBox.Show(this, msg, "Inventory Report - Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }

        [STAThread]
        public static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerForm());
        }
    }
}
