using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;

namespace AntigravitySplash
{
    public class LauncherConfig
    {
        public string TargetExe = @"%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe";
        public string Arguments = "--remote-debugging-port=0";
        public string ProxyUrl = "";
        public string NoProxy = "localhost,127.0.0.1,::1";
        public double TearDurationSeconds = 1.35;
        public bool EnableSkipHint = true;

        private static string ParseString(string json, string key, string fallback)
        {
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
            if (!m.Success) return fallback;
            return Regex.Unescape(m.Groups[1].Value);
        }

        private static bool ParseBool(string json, string key, bool fallback)
        {
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
            bool v;
            return (m.Success && bool.TryParse(m.Groups[1].Value, out v)) ? v : fallback;
        }

        private static double ParseDouble(string json, string key, double fallback)
        {
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)");
            double v;
            return (m.Success && double.TryParse(m.Groups[1].Value, System.Globalization.NumberStyles.Float,
                System.Globalization.CultureInfo.InvariantCulture, out v)) ? v : fallback;
        }

        public static LauncherConfig Load(string exeDir)
        {
            var cfg = new LauncherConfig();
            try
            {
                string path = System.IO.Path.Combine(exeDir, "config.json");
                if (File.Exists(path))
                {
                    string json = File.ReadAllText(path);
                    cfg.TargetExe = ParseString(json, "targetExe", cfg.TargetExe);
                    cfg.Arguments = ParseString(json, "arguments", cfg.Arguments);
                    cfg.ProxyUrl = ParseString(json, "proxyUrl", cfg.ProxyUrl);
                    cfg.NoProxy = ParseString(json, "noProxy", cfg.NoProxy);
                    cfg.TearDurationSeconds = Math.Max(0.4, Math.Min(4.0, ParseDouble(json, "tearDurationSeconds", cfg.TearDurationSeconds)));
                    cfg.EnableSkipHint = ParseBool(json, "enableSkipHint", cfg.EnableSkipHint);
                }
            }
            catch { }
            return cfg;
        }

        public string ResolveTargetPath()
        {
            if (!string.IsNullOrEmpty(TargetExe))
            {
                string expanded = Environment.ExpandEnvironmentVariables(TargetExe.Trim());
                if (File.Exists(expanded)) return expanded;
            }

            string[] candidates = new[]
            {
                Environment.ExpandEnvironmentVariables(@"%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe"),
                Environment.ExpandEnvironmentVariables(@"%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe"),
                Environment.ExpandEnvironmentVariables(@"%ProgramFiles%\Antigravity\Antigravity.exe"),
                Environment.ExpandEnvironmentVariables(@"%ProgramFiles(x86)%\Antigravity\Antigravity.exe")
            };
            foreach (var c in candidates)
            {
                if (File.Exists(c)) return c;
            }
            return null;
        }
    }

    public struct PhysRect
    {
        public int Left, Top, Right, Bottom;
        public bool IsMaximized, IsFullScreen;
        public string Source;

        public int Width { get { return Math.Max(1, Right - Left); } }
        public int Height { get { return Math.Max(1, Bottom - Top); } }

        public bool SameBounds(PhysRect o)
        {
            return Math.Abs(Left - o.Left) <= 2 && Math.Abs(Top - o.Top) <= 2 &&
                   Math.Abs(Right - o.Right) <= 2 && Math.Abs(Bottom - o.Bottom) <= 2;
        }

        public override string ToString()
        {
            return string.Format("({0},{1} {2}x{3} max={4} fs={5} src={6})",
                Left, Top, Width, Height, IsMaximized, IsFullScreen, Source);
        }
    }

    public class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            Win32.EnablePerMonitorDpiAwareness();

            bool selfTest = false;
            bool noLaunch = false;

            for (int i = 0; i < args.Length; i++)
            {
                if (string.Equals(args[i], "--self-test", StringComparison.OrdinalIgnoreCase))
                    selfTest = true;
                else if (string.Equals(args[i], "--no-launch", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(args[i], "--preview", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(args[i], "--preview-only", StringComparison.OrdinalIgnoreCase))
                    noLaunch = true;
            }

            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            var config = LauncherConfig.Load(exeDir);

            bool createdNew;
            using (var mutex = new Mutex(true, "Global\\AntigravitySplashLauncher_OSS_v1", out createdNew))
            {
                if (!createdNew && !selfTest)
                {
                    if (!noLaunch)
                        LauncherHelper.LaunchAntigravity(config);
                    return 0;
                }

                string assetDir = System.IO.Path.Combine(exeDir, "assets");
                string introVideo = System.IO.Path.Combine(assetDir, "splash_intro.mp4");
                string ulPath = System.IO.Path.Combine(assetDir, "curtain_ul.png");
                string lrPath = System.IO.Path.Combine(assetDir, "curtain_lr.png");
                string flashPath = System.IO.Path.Combine(assetDir, "rift_flash.png");

                if (!File.Exists(introVideo) || !File.Exists(ulPath) || !File.Exists(lrPath))
                {
                    if (!noLaunch && !selfTest)
                        LauncherHelper.LaunchAntigravity(config);
                    return selfTest ? 2 : 0;
                }

                var app = new Application();
                app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
                var controller = new SplashController(app, config, introVideo, ulPath, lrPath, flashPath, selfTest, noLaunch);
                controller.Start();
                app.Run();
                return controller.ExitCode;
            }
        }
    }

    internal static class Win32
    {
        [StructLayout(LayoutKind.Sequential)]
        public struct RECT { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential)]
        public struct MONITORINFO
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
        }

        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

        [DllImport("shcore.dll")]
        private static extern int SetProcessDpiAwareness(int awareness);

        [DllImport("user32.dll")]
        public static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsZoomed(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("dwmapi.dll")]
        public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

        [DllImport("dwmapi.dll")]
        public static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

        [DllImport("user32.dll")]
        public static extern uint GetDpiForSystem();

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromRect(ref RECT lprc, uint dwFlags);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

        [DllImport("user32.dll")]
        public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
        public const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
        public const int DWMWCP_DONOTROUND = 1;
        public const int DWMWCP_ROUND = 2;

        public const int GWL_EXSTYLE = -20;
        public const int WS_EX_TRANSPARENT = 0x00000020;
        public const int WS_EX_TOOLWINDOW = 0x00000080;

        public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        public static readonly IntPtr HWND_TOP = new IntPtr(0);

        public const uint SWP_NOMOVE = 0x0002;
        public const uint SWP_NOSIZE = 0x0001;
        public const uint SWP_NOACTIVATE = 0x0010;
        public const uint SWP_SHOWWINDOW = 0x0040;
        public const uint MONITOR_DEFAULTTONEAREST = 2;

        public const int SW_RESTORE = 9;
        public const int SW_SHOWNOACTIVATE = 4;
        public const int SW_SHOW = 5;
        public const int VK_ESCAPE = 0x1B;

        public static void EnablePerMonitorDpiAwareness()
        {
            try
            {
                if (SetProcessDpiAwarenessContext(new IntPtr(-4)))
                    return;
            }
            catch { }
            try { SetProcessDpiAwareness(2); } catch { }
        }

        public static void SetCornerRounding(IntPtr hwnd, bool rounded)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                int pref = rounded ? DWMWCP_ROUND : DWMWCP_DONOTROUND;
                DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref pref, sizeof(int));
            }
            catch { }
        }

        public static void MoveWindowExactPhysical(IntPtr hwnd, PhysRect r, bool topmost)
        {
            if (hwnd == IntPtr.Zero) return;
            SetWindowPos(hwnd, topmost ? HWND_TOPMOST : HWND_TOP,
                r.Left, r.Top, r.Width, r.Height,
                SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }
    }

    internal static class LauncherHelper
    {
        public static IntPtr FindAntigravityMainWindow()
        {
            try
            {
                var procs = Process.GetProcessesByName("Antigravity");
                foreach (var p in procs)
                {
                    try
                    {
                        IntPtr hwnd = p.MainWindowHandle;
                        if (hwnd != IntPtr.Zero && Win32.IsWindowVisible(hwnd))
                            return hwnd;
                    }
                    catch { }
                }
            }
            catch { }
            return IntPtr.Zero;
        }

        public static bool TryGetLiveAntigravityBounds(out PhysRect rect)
        {
            rect = new PhysRect();
            IntPtr hwnd = FindAntigravityMainWindow();
            if (hwnd == IntPtr.Zero || Win32.IsIconic(hwnd)) return false;

            Win32.RECT r;
            int hr = Win32.DwmGetWindowAttribute(hwnd, Win32.DWMWA_EXTENDED_FRAME_BOUNDS, out r, Marshal.SizeOf(typeof(Win32.RECT)));
            if (hr != 0 && !Win32.GetWindowRect(hwnd, out r))
                return false;
            if ((r.Right - r.Left) < 200 || (r.Bottom - r.Top) < 150)
                return false;

            bool isMax = Win32.IsZoomed(hwnd);
            bool isFs = false;
            IntPtr mon = Win32.MonitorFromWindow(hwnd, Win32.MONITOR_DEFAULTTONEAREST);
            var mi = new Win32.MONITORINFO { cbSize = Marshal.SizeOf(typeof(Win32.MONITORINFO)) };
            if (Win32.GetMonitorInfo(mon, ref mi))
            {
                if (r.Left <= mi.rcMonitor.Left + 2 && r.Top <= mi.rcMonitor.Top + 2 &&
                    r.Right >= mi.rcMonitor.Right - 2 && r.Bottom >= mi.rcMonitor.Bottom - 2)
                    isFs = true;

                if (isMax && !isFs)
                {
                    r.Left = Math.Max(r.Left, mi.rcWork.Left);
                    r.Top = Math.Max(r.Top, mi.rcWork.Top);
                    r.Right = Math.Min(r.Right, mi.rcWork.Right);
                    r.Bottom = Math.Min(r.Bottom, mi.rcWork.Bottom);
                }
            }

            rect = new PhysRect
            {
                Left = r.Left, Top = r.Top, Right = r.Right, Bottom = r.Bottom,
                IsMaximized = isMax, IsFullScreen = isFs, Source = "live_hwnd"
            };
            return true;
        }

        private static bool TryParseJsonInt(string json, string key, out int val)
        {
            val = 0;
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(-?\\d+)");
            return m.Success && int.TryParse(m.Groups[1].Value, out val);
        }

        private static bool TryParseJsonBool(string json, string key, out bool val)
        {
            val = false;
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
            return m.Success && bool.TryParse(m.Groups[1].Value, out val);
        }

        public static PhysRect ResolveInitialTargetBounds()
        {
            PhysRect live;
            if (TryGetLiveAntigravityBounds(out live))
                return live;

            try
            {
                string statePath = System.IO.Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                    "Antigravity", "window_state.json");

                if (File.Exists(statePath))
                {
                    string json = File.ReadAllText(statePath);
                    int x, y, w, h;
                    bool isMax = false, isFs = false;
                    TryParseJsonBool(json, "isMaximized", out isMax);
                    TryParseJsonBool(json, "isFullScreen", out isFs);

                    if (TryParseJsonInt(json, "x", out x) && TryParseJsonInt(json, "y", out y) &&
                        TryParseJsonInt(json, "width", out w) && TryParseJsonInt(json, "height", out h) &&
                        w >= 200 && h >= 150)
                    {
                        double scale = 1.0;
                        try { scale = Win32.GetDpiForSystem() / 96.0; } catch { }

                        int px = (int)Math.Round(x * scale);
                        int py = (int)Math.Round(y * scale);
                        int pw = (int)Math.Round(w * scale);
                        int ph = (int)Math.Round(h * scale);

                        var probe = new Win32.RECT { Left = px, Top = py, Right = px + pw, Bottom = py + ph };
                        IntPtr mon = Win32.MonitorFromRect(ref probe, Win32.MONITOR_DEFAULTTONEAREST);
                        var mi = new Win32.MONITORINFO { cbSize = Marshal.SizeOf(typeof(Win32.MONITORINFO)) };

                        if (Win32.GetMonitorInfo(mon, ref mi))
                        {
                            if (isFs)
                                return new PhysRect { Left = mi.rcMonitor.Left, Top = mi.rcMonitor.Top, Right = mi.rcMonitor.Right, Bottom = mi.rcMonitor.Bottom, IsMaximized = true, IsFullScreen = true, Source = "window_state_fs" };
                            if (isMax)
                                return new PhysRect { Left = mi.rcWork.Left, Top = mi.rcWork.Top, Right = mi.rcWork.Right, Bottom = mi.rcWork.Bottom, IsMaximized = true, IsFullScreen = false, Source = "window_state_max" };
                        }

                        return new PhysRect { Left = px, Top = py, Right = px + pw, Bottom = py + ph, IsMaximized = false, IsFullScreen = false, Source = "window_state_win" };
                    }
                }
            }
            catch { }

            double dpiScale = 1.0;
            try { dpiScale = Win32.GetDpiForSystem() / 96.0; } catch { }
            var wa = SystemParameters.WorkArea;
            return new PhysRect
            {
                Left = (int)Math.Round(wa.Left * dpiScale), Top = (int)Math.Round(wa.Top * dpiScale),
                Right = (int)Math.Round(wa.Right * dpiScale), Bottom = (int)Math.Round(wa.Bottom * dpiScale),
                IsMaximized = true, IsFullScreen = false, Source = "fallback_workarea"
            };
        }

        public static void LaunchAntigravity(LauncherConfig cfg)
        {
            try
            {
                string target = cfg.ResolveTargetPath();
                if (string.IsNullOrEmpty(target) || !File.Exists(target))
                    return;

                string ext = System.IO.Path.GetExtension(target).ToLowerInvariant();
                ProcessStartInfo psi;

                if (ext == ".bat" || ext == ".cmd")
                {
                    psi = new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c \"" + target + "\" " + (cfg.Arguments ?? ""),
                        WorkingDirectory = System.IO.Path.GetDirectoryName(target),
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        WindowStyle = ProcessWindowStyle.Hidden
                    };
                }
                else
                {
                    psi = new ProcessStartInfo
                    {
                        FileName = target,
                        Arguments = cfg.Arguments ?? "",
                        WorkingDirectory = System.IO.Path.GetDirectoryName(target),
                        UseShellExecute = false,
                        CreateNoWindow = false
                    };
                }

                // Optional per-process proxy (does not modify system proxy or affect other apps)
                if (!string.IsNullOrWhiteSpace(cfg.ProxyUrl))
                {
                    psi.EnvironmentVariables["HTTP_PROXY"] = cfg.ProxyUrl.Trim();
                    psi.EnvironmentVariables["HTTPS_PROXY"] = cfg.ProxyUrl.Trim();
                    psi.EnvironmentVariables["NO_PROXY"] = string.IsNullOrWhiteSpace(cfg.NoProxy)
                        ? "localhost,127.0.0.1,::1"
                        : cfg.NoProxy.Trim();
                }

                Process.Start(psi);
            }
            catch { }
        }

        public static void PrepareAntigravityBehindTopmost(IntPtr splashHwnd, bool activate)
        {
            try
            {
                IntPtr hwnd = FindAntigravityMainWindow();
                if (hwnd == IntPtr.Zero)
                {
                    var procs = Process.GetProcessesByName("Antigravity");
                    foreach (var p in procs)
                    {
                        if (p.MainWindowHandle != IntPtr.Zero) { hwnd = p.MainWindowHandle; break; }
                    }
                }

                if (hwnd != IntPtr.Zero)
                {
                    if (Win32.IsIconic(hwnd))
                        Win32.ShowWindowAsync(hwnd, Win32.SW_RESTORE);
                    else
                        Win32.ShowWindowAsync(hwnd, activate ? Win32.SW_SHOW : Win32.SW_SHOWNOACTIVATE);

                    Win32.SetWindowPos(hwnd, Win32.HWND_TOP, 0, 0, 0, 0,
                        Win32.SWP_NOMOVE | Win32.SWP_NOSIZE | Win32.SWP_SHOWWINDOW | (activate ? 0u : Win32.SWP_NOACTIVATE));

                    if (activate)
                        Win32.SetForegroundWindow(hwnd);
                }

                if (splashHwnd != IntPtr.Zero)
                {
                    Win32.SetWindowPos(splashHwnd, Win32.HWND_TOPMOST, 0, 0, 0, 0,
                        Win32.SWP_NOMOVE | Win32.SWP_NOSIZE | Win32.SWP_NOACTIVATE);
                }
            }
            catch { }
        }

        public static void MakeWindowClickThrough(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                int ex = Win32.GetWindowLong(hwnd, Win32.GWL_EXSTYLE);
                Win32.SetWindowLong(hwnd, Win32.GWL_EXSTYLE, ex | Win32.WS_EX_TRANSPARENT | Win32.WS_EX_TOOLWINDOW);
            }
            catch { }
        }

        public static BitmapImage LoadFrozenBitmap(string path)
        {
            var bmp = new BitmapImage();
            bmp.BeginInit();
            bmp.UriSource = new Uri(path, UriKind.Absolute);
            bmp.CacheOption = BitmapCacheOption.OnLoad;
            bmp.EndInit();
            bmp.Freeze();
            return bmp;
        }
    }

    internal class SplashController
    {
        private readonly Application _app;
        private readonly LauncherConfig _config;
        private readonly string _introVideo, _ulPath, _lrPath, _flashPath;
        private readonly bool _selfTest, _noLaunch;

        private PhysRect _targetBounds;
        private IntroVideoWindow _introWin;
        private TearOverlayWindow _tearWin;
        private BitmapImage _bmpUL, _bmpLR, _bmpFlash;

        private bool _launched, _tornStarted, _finished;
        private DispatcherTimer _launchTimer, _trackTimer, _prepAppTimer, _escPollTimer, _watchdogTimer;
        private readonly Stopwatch _lifeSw = new Stopwatch();

        public int ExitCode { get; private set; }

        public SplashController(Application app, LauncherConfig config, string introVideo,
            string ulPath, string lrPath, string flashPath, bool selfTest, bool noLaunch)
        {
            _app = app;
            _config = config;
            _introVideo = introVideo;
            _ulPath = ulPath;
            _lrPath = lrPath;
            _flashPath = flashPath;
            _selfTest = selfTest;
            _noLaunch = noLaunch;
            ExitCode = 0;
        }

        public void Start()
        {
            _targetBounds = LauncherHelper.ResolveInitialTargetBounds();

            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    _bmpUL = LauncherHelper.LoadFrozenBitmap(_ulPath);
                    _bmpLR = LauncherHelper.LoadFrozenBitmap(_lrPath);
                    if (File.Exists(_flashPath))
                        _bmpFlash = LauncherHelper.LoadFrozenBitmap(_flashPath);
                }
                catch { }
            });

            _introWin = new IntroVideoWindow(_introVideo, _targetBounds, _config.EnableSkipHint, _selfTest);
            _introWin.VideoStarted += OnIntroVideoStarted;
            _introWin.VideoCompleted += OnIntroVideoCompleted;
            _introWin.VideoFailed += OnIntroVideoFailed;
            _introWin.SkipRequested += OnSkipRequested;
            _introWin.Show();

            if (!_selfTest)
            {
                _lifeSw.Start();
                _trackTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(180) };
                _trackTimer.Tick += (s, e) => SyncToLiveAntigravityWindow();
                _trackTimer.Start();

                _escPollTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(30) };
                _escPollTimer.Tick += (s, e) =>
                {
                    if (_lifeSw.ElapsedMilliseconds < 200) return;
                    if ((Win32.GetAsyncKeyState(Win32.VK_ESCAPE) & 0x8000) != 0)
                    {
                        _escPollTimer.Stop();
                        OnSkipRequested(this, EventArgs.Empty);
                    }
                };
                _escPollTimer.Start();
            }

            _watchdogTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(_selfTest ? 6.0 : 18.0) };
            _watchdogTimer.Tick += (s, e) =>
            {
                _watchdogTimer.Stop();
                if (_selfTest) ExitCode = 5;
                ShutdownAll();
            };
            _watchdogTimer.Start();
        }

        private void SyncToLiveAntigravityWindow()
        {
            PhysRect live;
            if (LauncherHelper.TryGetLiveAntigravityBounds(out live))
            {
                if (!_targetBounds.SameBounds(live) || _targetBounds.IsMaximized != live.IsMaximized)
                {
                    _targetBounds = live;
                    if (_introWin != null) _introWin.ApplyTargetBounds(_targetBounds);
                    if (_tearWin != null) _tearWin.ApplyTargetBounds(_targetBounds);
                }
            }
        }

        private void EnsureLaunched()
        {
            if (_launched || _selfTest || _noLaunch) return;
            _launched = true;
            LauncherHelper.LaunchAntigravity(_config);
        }

        private void OnIntroVideoStarted(object sender, string info)
        {
            if (_selfTest)
            {
                string logPath = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_oss_result.txt");
                try { File.WriteAllText(logPath, "BOUNDS=" + _targetBounds.ToString() + " | INTRO_OK " + info); } catch { }

                var t = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(420) };
                t.Tick += (s, e) => { t.Stop(); BeginLiveCurtainTear(); };
                t.Start();
                return;
            }

            if (!_noLaunch)
            {
                _launchTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(1200) };
                _launchTimer.Tick += (s, e) => { _launchTimer.Stop(); EnsureLaunched(); };
                _launchTimer.Start();

                _prepAppTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(10200) };
                _prepAppTimer.Tick += (s, e) =>
                {
                    _prepAppTimer.Stop();
                    IntPtr h = _introWin != null ? _introWin.Hwnd : IntPtr.Zero;
                    LauncherHelper.PrepareAntigravityBehindTopmost(h, false);
                    SyncToLiveAntigravityWindow();
                };
                _prepAppTimer.Start();
            }
        }

        private void OnIntroVideoCompleted(object sender, EventArgs e) { BeginLiveCurtainTear(); }

        private void OnIntroVideoFailed(object sender, string err)
        {
            if (_selfTest)
            {
                ExitCode = 4;
                string logPath = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_oss_result.txt");
                try { File.WriteAllText(logPath, "INTRO_FAILED | " + err); } catch { }
            }
            EnsureLaunched();
            ShutdownAll();
        }

        private void OnSkipRequested(object sender, EventArgs e)
        {
            EnsureLaunched();
            if (!_selfTest && !_noLaunch)
                LauncherHelper.PrepareAntigravityBehindTopmost(IntPtr.Zero, true);
            ShutdownAll();
        }

        private void BeginLiveCurtainTear()
        {
            if (_tornStarted || _finished) return;
            _tornStarted = true;

            if (_launchTimer != null) _launchTimer.Stop();
            if (_prepAppTimer != null) _prepAppTimer.Stop();
            EnsureLaunched();

            if (_bmpUL == null) _bmpUL = LauncherHelper.LoadFrozenBitmap(_ulPath);
            if (_bmpLR == null) _bmpLR = LauncherHelper.LoadFrozenBitmap(_lrPath);
            if (_bmpFlash == null && File.Exists(_flashPath)) _bmpFlash = LauncherHelper.LoadFrozenBitmap(_flashPath);

            if (!_selfTest)
            {
                if (!_noLaunch)
                {
                    IntPtr h = _introWin != null ? _introWin.Hwnd : IntPtr.Zero;
                    LauncherHelper.PrepareAntigravityBehindTopmost(h, true);
                }
                SyncToLiveAntigravityWindow();
            }

            _tearWin = new TearOverlayWindow(_bmpUL, _bmpLR, _bmpFlash, _targetBounds, _config.TearDurationSeconds, _selfTest);
            _tearWin.FirstFramePresented += (s, ev) =>
            {
                if (_introWin != null)
                {
                    try { _introWin.StopAndClose(); } catch { }
                    _introWin = null;
                }
                if (!_selfTest && !_noLaunch)
                    LauncherHelper.PrepareAntigravityBehindTopmost(_tearWin.Hwnd, true);
            };
            _tearWin.TearCompleted += OnTearCompleted;
            _tearWin.Show();
        }

        private void OnTearCompleted(object sender, int renderedFrames)
        {
            if (_trackTimer != null) _trackTimer.Stop();

            if (_selfTest)
            {
                string logPath = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest_oss_result.txt");
                try { File.AppendAllText(logPath, " | TEAR_OK frames=" + renderedFrames); } catch { }
                ExitCode = 0;
                ShutdownAll();
                return;
            }

            if (_tearWin != null)
            {
                try { _tearWin.Close(); } catch { }
                _tearWin = null;
            }

            if (!_noLaunch)
                LauncherHelper.PrepareAntigravityBehindTopmost(IntPtr.Zero, true);

            ShutdownAll();
        }

        private void ShutdownAll()
        {
            if (_finished) return;
            _finished = true;

            if (_launchTimer != null) _launchTimer.Stop();
            if (_trackTimer != null) _trackTimer.Stop();
            if (_prepAppTimer != null) _prepAppTimer.Stop();
            if (_escPollTimer != null) _escPollTimer.Stop();
            if (_watchdogTimer != null) _watchdogTimer.Stop();

            try { if (_introWin != null) _introWin.StopAndClose(); } catch { }
            try { if (_tearWin != null) _tearWin.Close(); } catch { }

            _app.Shutdown(ExitCode);
        }
    }

    internal class IntroVideoWindow : Window
    {
        private readonly MediaElement _media;
        private readonly string _videoPath;
        private readonly bool _selfTest;
        private PhysRect _bounds;
        public IntPtr Hwnd { get; private set; }

        public event EventHandler<string> VideoStarted;
        public event EventHandler VideoCompleted;
        public event EventHandler<string> VideoFailed;
        public event EventHandler SkipRequested;

        public IntroVideoWindow(string videoPath, PhysRect initialBounds, bool showSkipHint, bool selfTest)
        {
            _videoPath = videoPath;
            _bounds = initialBounds;
            _selfTest = selfTest;

            Title = "Antigravity Splash Intro";
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            Background = Brushes.Black;
            Topmost = true;
            ShowInTaskbar = false;
            WindowState = WindowState.Normal;
            Cursor = selfTest ? Cursors.Arrow : Cursors.None;

            Left = selfTest ? 20 : 0;
            Top = selfTest ? 20 : 0;
            Width = selfTest ? 384 : 800;
            Height = selfTest ? 216 : 600;

            var grid = new Grid { Background = Brushes.Black, ClipToBounds = true };
            _media = new MediaElement
            {
                LoadedBehavior = MediaState.Manual,
                UnloadedBehavior = MediaState.Stop,
                Stretch = Stretch.UniformToFill,
                HorizontalAlignment = HorizontalAlignment.Stretch,
                VerticalAlignment = VerticalAlignment.Stretch,
                Volume = 0.0,
                IsMuted = true,
                ScrubbingEnabled = false
            };

            _media.MediaOpened += (s, e) =>
            {
                string dur = _media.NaturalDuration.HasTimeSpan ? _media.NaturalDuration.TimeSpan.TotalSeconds.ToString("F2") : "?";
                string info = string.Format("{0}x{1} dur={2}s", _media.NaturalVideoWidth, _media.NaturalVideoHeight, dur);
                if (VideoStarted != null) VideoStarted(this, info);
            };
            _media.MediaEnded += (s, e) => { if (VideoCompleted != null) VideoCompleted(this, EventArgs.Empty); };
            _media.MediaFailed += (s, e) =>
            {
                string err = e.ErrorException != null ? e.ErrorException.Message : "unknown";
                if (VideoFailed != null) VideoFailed(this, err);
            };

            grid.Children.Add(_media);

            if (!selfTest && showSkipHint)
            {
                var skipPill = new Border
                {
                    HorizontalAlignment = HorizontalAlignment.Right,
                    VerticalAlignment = VerticalAlignment.Bottom,
                    Margin = new Thickness(0, 0, 24, 20),
                    Padding = new Thickness(12, 5, 12, 5),
                    CornerRadius = new CornerRadius(14),
                    Background = new SolidColorBrush(Color.FromArgb(105, 14, 16, 26)),
                    BorderBrush = new SolidColorBrush(Color.FromArgb(90, 195, 185, 255)),
                    BorderThickness = new Thickness(1),
                    Opacity = 0.72,
                    Cursor = Cursors.Hand,
                    Child = new TextBlock
                    {
                        Text = "ESC 跳过",
                        Foreground = new SolidColorBrush(Color.FromArgb(225, 235, 235, 255)),
                        FontFamily = new FontFamily("Microsoft YaHei UI, Segoe UI"),
                        FontSize = 12,
                        FontWeight = FontWeights.Medium
                    }
                };
                skipPill.MouseLeftButtonDown += (s, e) =>
                {
                    e.Handled = true;
                    if (SkipRequested != null) SkipRequested(this, EventArgs.Empty);
                };
                grid.Children.Add(skipPill);
            }

            Content = grid;

            PreviewKeyDown += (s, e) =>
            {
                if (e.Key == Key.Escape || e.Key == Key.Space || e.Key == Key.Enter)
                {
                    e.Handled = true;
                    if (SkipRequested != null) SkipRequested(this, EventArgs.Empty);
                }
            };
            MouseDoubleClick += (s, e) => { if (SkipRequested != null) SkipRequested(this, EventArgs.Empty); };

            SourceInitialized += (s, e) =>
            {
                Hwnd = new WindowInteropHelper(this).Handle;
                if (!_selfTest) ApplyTargetBounds(_bounds);
            };

            Loaded += (s, e) =>
            {
                if (Hwnd == IntPtr.Zero) Hwnd = new WindowInteropHelper(this).Handle;
                if (!_selfTest)
                {
                    ApplyTargetBounds(_bounds);
                    try { Activate(); Focus(); } catch { }
                }
                _media.Source = new Uri(_videoPath, UriKind.Absolute);
                _media.Play();
            };
        }

        public void ApplyTargetBounds(PhysRect r)
        {
            _bounds = r;
            if (_selfTest || Hwnd == IntPtr.Zero) return;
            Win32.MoveWindowExactPhysical(Hwnd, r, true);
            Win32.SetCornerRounding(Hwnd, !r.IsMaximized && !r.IsFullScreen);
        }

        public void StopAndClose()
        {
            try { _media.Stop(); } catch { }
            try { _media.Close(); } catch { }
            try { Hide(); } catch { }
            try { Close(); } catch { }
        }
    }

    internal class TearOverlayWindow : Window
    {
        private const double LOGICAL_W = 1920.0;
        private const double LOGICAL_H = 1080.0;
        private const double NX = -0.4602;
        private const double NY = -0.8878;
        private const double MAX_SLIDE = 1160.0;

        private readonly bool _selfTest;
        private readonly double _tearDuration;
        private readonly double _totalDuration;
        private PhysRect _bounds;

        private readonly Border _clipHost;
        private readonly Image _imgUL, _imgLR, _imgFlash;
        private readonly TranslateTransform _transUL = new TranslateTransform();
        private readonly RotateTransform _rotUL = new RotateTransform(0, LOGICAL_W * 0.5, LOGICAL_H * 0.5);
        private readonly ScaleTransform _scaleUL = new ScaleTransform(1, 1, LOGICAL_W * 0.5, LOGICAL_H * 0.5);

        private readonly TranslateTransform _transLR = new TranslateTransform();
        private readonly RotateTransform _rotLR = new RotateTransform(0, LOGICAL_W * 0.5, LOGICAL_H * 0.5);
        private readonly ScaleTransform _scaleLR = new ScaleTransform(1, 1, LOGICAL_W * 0.5, LOGICAL_H * 0.5);

        private readonly List<ParticleVisual> _particles = new List<ParticleVisual>();
        private readonly Stopwatch _sw = new Stopwatch();
        private bool _firstPresented, _clickThroughEnabled;
        private int _framesRendered;

        public IntPtr Hwnd { get; private set; }
        public event EventHandler FirstFramePresented;
        public event EventHandler<int> TearCompleted;

        private class ParticleVisual
        {
            public UIElement Element;
            public TranslateTransform Move;
            public RotateTransform Rot;
            public ScaleTransform Scale;
            public double StartX, StartY, Vx, Vy, Rot0, Omega, Delay, Life, MoveScale;
        }

        public TearOverlayWindow(BitmapImage bmpUL, BitmapImage bmpLR, BitmapImage bmpFlash, PhysRect targetBounds, double tearDurationSec, bool selfTest)
        {
            _selfTest = selfTest;
            _bounds = targetBounds;
            _tearDuration = selfTest ? 0.35 : tearDurationSec;
            _totalDuration = selfTest ? 0.42 : (tearDurationSec + 0.13);

            Title = "Antigravity Live Tear";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            ResizeMode = ResizeMode.NoResize;
            Topmost = true;
            ShowInTaskbar = false;
            WindowState = WindowState.Normal;

            Left = selfTest ? 20 : 0; Top = selfTest ? 20 : 0;
            Width = selfTest ? 384 : 800; Height = selfTest ? 216 : 600;

            var canvas = new Canvas { Width = LOGICAL_W, Height = LOGICAL_H, Background = Brushes.Transparent, ClipToBounds = true };

            var grpUL = new TransformGroup();
            grpUL.Children.Add(_scaleUL); grpUL.Children.Add(_rotUL); grpUL.Children.Add(_transUL);
            var grpLR = new TransformGroup();
            grpLR.Children.Add(_scaleLR); grpLR.Children.Add(_rotLR); grpLR.Children.Add(_transLR);

            _imgUL = new Image { Source = bmpUL, Width = LOGICAL_W, Height = LOGICAL_H, Stretch = Stretch.Fill, RenderTransform = grpUL, IsHitTestVisible = false };
            RenderOptions.SetBitmapScalingMode(_imgUL, BitmapScalingMode.HighQuality);

            _imgLR = new Image { Source = bmpLR, Width = LOGICAL_W, Height = LOGICAL_H, Stretch = Stretch.Fill, RenderTransform = grpLR, IsHitTestVisible = false };
            RenderOptions.SetBitmapScalingMode(_imgLR, BitmapScalingMode.HighQuality);

            canvas.Children.Add(_imgUL);
            canvas.Children.Add(_imgLR);

            if (bmpFlash != null)
            {
                _imgFlash = new Image { Source = bmpFlash, Width = LOGICAL_W, Height = LOGICAL_H, Stretch = Stretch.Fill, Opacity = 0.92, IsHitTestVisible = false };
                canvas.Children.Add(_imgFlash);
            }

            BuildCrystalShardsAndDust(canvas);

            var viewbox = new Viewbox { Stretch = Stretch.UniformToFill, HorizontalAlignment = HorizontalAlignment.Stretch, VerticalAlignment = VerticalAlignment.Stretch, Child = canvas };
            _clipHost = new Border { Background = Brushes.Transparent, ClipToBounds = true, Child = viewbox };
            _clipHost.SizeChanged += (s, e) => UpdateRoundedClip();
            Content = _clipHost;

            SourceInitialized += (s, e) =>
            {
                Hwnd = new WindowInteropHelper(this).Handle;
                if (!_selfTest) ApplyTargetBounds(_bounds);
            };

            Loaded += (s, e) =>
            {
                if (Hwnd == IntPtr.Zero) Hwnd = new WindowInteropHelper(this).Handle;
                if (!_selfTest) ApplyTargetBounds(_bounds);
                UpdateRoundedClip();

                var kick = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(32) };
                kick.Tick += (ks, ke) =>
                {
                    kick.Stop();
                    if (!_firstPresented)
                    {
                        _firstPresented = true;
                        if (FirstFramePresented != null) FirstFramePresented(this, EventArgs.Empty);
                    }
                    _sw.Start();
                    CompositionTarget.Rendering += OnRenderFrame;
                };
                kick.Start();
            };

            Closed += (s, e) => { CompositionTarget.Rendering -= OnRenderFrame; };
        }

        private void UpdateRoundedClip()
        {
            double w = _clipHost.ActualWidth, h = _clipHost.ActualHeight;
            if (w <= 0 || h <= 0) return;
            double rad = (!_selfTest && !_bounds.IsMaximized && !_bounds.IsFullScreen) ? 8.0 : 0.0;
            _clipHost.Clip = new RectangleGeometry(new Rect(0, 0, w, h), rad, rad);
        }

        public void ApplyTargetBounds(PhysRect r)
        {
            _bounds = r;
            if (_selfTest || Hwnd == IntPtr.Zero) return;
            Win32.MoveWindowExactPhysical(Hwnd, r, true);
            UpdateRoundedClip();
        }

        private void BuildCrystalShardsAndDust(Canvas canvas)
        {
            var rng = new Random(202612);
            double x1 = 0.0, y1 = 0.920 * LOGICAL_H;
            double dx = LOGICAL_W, dy = -0.920 * LOGICAL_H;
            double L = Math.Sqrt(dx * dx + dy * dy);
            double tx = dx / L, ty = dy / L;

            Color[] shardColors = new[]
            {
                Color.FromRgb(255, 255, 255), Color.FromRgb(185, 232, 255),
                Color.FromRgb(245, 195, 255), Color.FromRgb(215, 165, 255)
            };

            for (int i = 0; i < 68; i++)
            {
                double s = (0.02 + rng.NextDouble() * 0.96) * L;
                double side = rng.NextDouble() > 0.5 ? 1.0 : -1.0;
                double px = x1 + tx * s + NX * (rng.NextDouble() * 20 - 10);
                double py = y1 + ty * s + NY * (rng.NextDouble() * 20 - 10);
                double spN = (250.0 + rng.NextDouble() * 760.0) * side;
                double spT = (rng.NextDouble() * 320.0 - 160.0);

                int nVerts = rng.NextDouble() < 0.6 ? 3 : 4;
                double ra = 8.0 + rng.NextDouble() * 22.0, rb = 3.5 + rng.NextDouble() * 9.5;
                double[] angs = new double[nVerts];
                for (int k = 0; k < nVerts; k++) angs[k] = rng.NextDouble() * Math.PI * 2.0;
                Array.Sort(angs);

                var pts = new PointCollection();
                for (int k = 0; k < nVerts; k++) pts.Add(new Point(Math.Cos(angs[k]) * ra, Math.Sin(angs[k]) * rb));

                Color c = shardColors[rng.Next(shardColors.Length)];
                var poly = new Polygon
                {
                    Points = pts,
                    Fill = new SolidColorBrush(Color.FromArgb(95, c.R, c.G, c.B)),
                    Stroke = new SolidColorBrush(Color.FromArgb(245, c.R, c.G, c.B)),
                    StrokeThickness = 1.4, Opacity = 0.0, IsHitTestVisible = false
                };

                var mv = new TranslateTransform(px, py);
                var rt = new RotateTransform(rng.NextDouble() * 360.0);
                var sc = new ScaleTransform(1.0, 1.0);
                var tg = new TransformGroup();
                tg.Children.Add(sc); tg.Children.Add(rt); tg.Children.Add(mv);
                poly.RenderTransform = tg;
                canvas.Children.Add(poly);

                _particles.Add(new ParticleVisual
                {
                    Element = poly, Move = mv, Rot = rt, Scale = sc,
                    StartX = px, StartY = py, Vx = NX * spN + tx * spT, Vy = NY * spN + ty * spT,
                    Rot0 = rt.Angle, Omega = (rng.NextDouble() * 2.0 - 1.0) * 320.0,
                    Delay = rng.NextDouble() * 0.16, Life = 0.62 + rng.NextDouble() * 0.52, MoveScale = 0.92
                });
            }

            for (int i = 0; i < 48; i++)
            {
                double s = (0.04 + rng.NextDouble() * 0.92) * L;
                double side = rng.NextDouble() > 0.5 ? 1.0 : -1.0;
                double px = x1 + tx * s + NX * (rng.NextDouble() * 32 - 16);
                double py = y1 + ty * s + NY * (rng.NextDouble() * 32 - 16);
                double spN = (180.0 + rng.NextDouble() * 560.0) * side;
                double spT = (rng.NextDouble() * 280.0 - 140.0);
                double sz = 3.0 + rng.NextDouble() * 6.5;
                Color c = shardColors[rng.Next(shardColors.Length)];

                UIElement el;
                if (rng.NextDouble() < 0.45)
                {
                    double a = sz * 2.4, b = sz * 0.42;
                    var pts = new PointCollection
                    {
                        new Point(0, -a), new Point(b, -b), new Point(a, 0), new Point(b, b),
                        new Point(0, a), new Point(-b, b), new Point(-a, 0), new Point(-b, -b)
                    };
                    el = new Polygon { Points = pts, Fill = new SolidColorBrush(c), Opacity = 0.0, IsHitTestVisible = false };
                }
                else
                {
                    el = new Ellipse { Width = sz * 1.4, Height = sz * 1.4, Fill = new SolidColorBrush(c), Opacity = 0.0, IsHitTestVisible = false };
                }

                var mv = new TranslateTransform(px, py);
                var rt = new RotateTransform(0);
                var sc = new ScaleTransform(1.0, 1.0);
                var tg = new TransformGroup();
                tg.Children.Add(sc); tg.Children.Add(rt); tg.Children.Add(mv);
                el.RenderTransform = tg;
                canvas.Children.Add(el);

                _particles.Add(new ParticleVisual
                {
                    Element = el, Move = mv, Rot = rt, Scale = sc,
                    StartX = px, StartY = py, Vx = NX * spN + tx * spT, Vy = NY * spN + ty * spT,
                    Rot0 = 0, Omega = (rng.NextDouble() * 2.0 - 1.0) * 90.0,
                    Delay = rng.NextDouble() * 0.22, Life = 0.68 + rng.NextDouble() * 0.56, MoveScale = 0.88
                });
            }
        }

        private static double Clamp01(double x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
        private static double EaseOutCubic(double x) { x = Clamp01(x); double r = 1.0 - x; return 1.0 - r * r * r; }
        private static double EaseInOutCubic(double x) { x = Clamp01(x); return x < 0.5 ? 4.0 * x * x * x : 1.0 - Math.Pow(-2.0 * x + 2.0, 3.0) / 2.0; }
        private static double Smoothstep(double x) { x = Clamp01(x); return x * x * (3.0 - 2.0 * x); }

        private void OnRenderFrame(object sender, EventArgs e)
        {
            double t = _sw.Elapsed.TotalSeconds;
            _framesRendered++;

            if (!_clickThroughEnabled && t >= 0.22)
            {
                _clickThroughEnabled = true;
                LauncherHelper.MakeWindowClickThrough(Hwnd);
            }

            double p = Clamp01(t / _tearDuration);
            double uSlide = 0.22 * EaseOutCubic(p) + 0.78 * EaseInOutCubic(p);

            double slide = MAX_SLIDE * uSlide;
            double rot = 2.4 * uSlide;
            double sc = 1.0 + 0.065 * uSlide;
            double curtainAlpha = 1.0 - Smoothstep((p - 0.82) / 0.18);

            _transUL.X = NX * slide; _transUL.Y = NY * slide;
            _rotUL.Angle = -rot; _scaleUL.ScaleX = sc; _scaleUL.ScaleY = sc;
            _imgUL.Opacity = curtainAlpha;

            _transLR.X = -NX * slide; _transLR.Y = -NY * slide;
            _rotLR.Angle = +rot; _scaleLR.ScaleX = sc; _scaleLR.ScaleY = sc;
            _imgLR.Opacity = curtainAlpha;

            if (_imgFlash != null)
            {
                double fp = Clamp01(t / (_tearDuration * 0.22));
                _imgFlash.Opacity = Math.Pow(1.0 - fp, 1.8) * 0.92;
            }

            double tScale = _selfTest ? 3.2 : 1.0;
            double tPart = t * tScale;
            for (int i = 0; i < _particles.Count; i++)
            {
                var pv = _particles[i];
                double dt = tPart - pv.Delay;
                if (dt <= 0.0 || dt >= pv.Life) { pv.Element.Opacity = 0.0; continue; }
                double u = dt / pv.Life;
                double move = 1.0 - Math.Pow(1.0 - u, 2.2);
                pv.Move.X = pv.StartX + pv.Vx * move * pv.MoveScale;
                pv.Move.Y = pv.StartY + pv.Vy * move * pv.MoveScale;
                pv.Rot.Angle = pv.Rot0 + pv.Omega * dt;
                double pSc = (1.0 + 0.28 * u) * (1.0 - 0.25 * u * u);
                pv.Scale.ScaleX = pSc; pv.Scale.ScaleY = pSc;
                pv.Element.Opacity = Math.Sin(Math.Min(1.0, u / 0.12) * Math.PI * 0.5) * Math.Pow(1.0 - u, 1.55);
            }

            if (t >= _totalDuration)
            {
                CompositionTarget.Rendering -= OnRenderFrame;
                if (TearCompleted != null) TearCompleted(this, _framesRendered);
            }
        }
    }
}
