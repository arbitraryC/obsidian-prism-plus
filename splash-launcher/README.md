# ✨ Antigravity Cosmic Rift Splash Launcher（无音乐静音版）

> 为 **Google Antigravity** 桌面端打造的 **60fps 实景破界启动动画启动器**（Windows 10 / 11，零第三方运行库依赖，已移除音频模块）。

---

## 🌟 核心特性 / Features

- **🌌 真·实景破界撕裂（Live Transparent Curtain Tear）**：1080p 60fps 星空视频 + GPU 硬件合成透明叠加层，沿发光分形裂缝实时撕开并透出运行中的 Antigravity 主界面。
- **📐 Per-Monitor V2 DPI 感知 & 自适应任意窗口**：自动读取 `%APPDATA%\Antigravity\window_state.json` 并通过 `DwmGetWindowAttribute` 实时吸附物理窗口边界。
- **⚡ 无视焦点全局 `ESC` 秒跳过**：播放途中随时按 `ESC`、点击右下角 `ESC 跳过` 胶囊或鼠标双击即可直达主界面；裂开 `0.22s` 后自动启用鼠标点击穿透。
- **🔇 纯净静音模式**：已移除全部音频文件与 `SoundPlayer` 模块，视频播放器强制静音（`Volume = 0.0`, `IsMuted = true`）。
- **🛡️ 零黑框、零依赖、保留 CDP 参数**：默认透传 `--remote-debugging-port=0`，保证 `obsidian-prism-plus` 正常连接调试端口。

---

## 🚀 使用方式

- **预览动画（不启动新实例）**：`AntigravitySplashLauncher.exe --preview-only`（或 `--preview`）
- **安装桌面快捷方式**：运行 `install.bat`（支持 `--silent` 静默参数）
- **卸载桌面快捷方式**：运行 `uninstall.bat`（支持 `--silent` 静默参数）
- **从源码重新编译**：运行 `build.bat`

## 📁 目录结构

```text
splash-launcher/
├── AntigravitySplashLauncher.exe   # 原生 64 位无黑框静默启动器
├── config.json                     # 路径、代理、展开速度与提示开关配置
├── install.bat                     # 桌面快捷方式安装脚本
├── uninstall.bat                   # 桌面快捷方式卸载脚本
├── build.bat                       # 源码编译脚本
├── src/
│   └── AntigravitySplashLauncher.cs
└── assets/
    ├── splash_intro.mp4            # 1080p 60fps 星空破界前段视频（静音播放）
    ├── curtain_ul.png              # 左上分形电光星空幕布 (RGBA)
    ├── curtain_lr.png              # 右下分形电光星空幕布 (RGBA)
    ├── rift_flash.png              # 裂口初始高能电光刃 (RGBA)
    └── app.ico                     # 启动器图标
```

## 📄 License

[MIT License](https://github.com/alicedonk81-cmyk/antigravity-splash-launcher/blob/main/LICENSE)
