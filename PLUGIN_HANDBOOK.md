# Obsidian Prism Plus (`obsidian-prism-plus`) 技术手册与维护指南

> **版本**：`v2.3.0` · **协议**：`GPL-3.0-only` · **运行环境**：`Node.js >= 22.0.0`（Zero-ASAR 零宿主文件侵入）  
> **源码工作区**：`<repo-root>`  
> **实际安装目录**：`%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus`

本文档系统梳理 `obsidian-prism-plus` 的全部功能、模块架构、数据与配置格式、RPC 通信接口、历史踩坑与修复实录，以及日常开发/测试/部署/CDP 排查流程，便于后续维护与二次修改。

---

## 一、项目概述、来源整合与工程红线

### 1.1 上游整合清单

| 来源项目 | 协议 | 整合模块与能力 |
| :--- | :--- | :--- |
| **`RMvdesi/obsidian-prism`** | `GPL-3.0-only` | 深空黑曜（Deep Space Obsidian）与配对浅色主题、核心光学动效（`Ch1`）、遥测与滑块通道基座（`Ch13` 前端已升级替换为 `agy-capsule` 底栏胶囊，`Ch14` 已升级为星芒散落样式与 Orchestrator 开关）、宿主与 Swarm 中文 `zh-CN` 本地化（`Ch4` / `Ch4.5`）、Omni 检视台与行内 Diff 预览（`Ch2` / `Ch6`）、思维链/标题/工具摘要翻译引擎（`Ch5`）、左右侧边栏增强与垂直标签条（`Ch15` / `Ch17` / `Ch18`）、多通道 CDP 编译器与守护进程基座 |
| **`Lumidarin/agy-capsule`** | `MIT` | **底栏 Capsule 遥测胶囊 + SQLite 只读解析链路 + 星芒散落滑条 + Orchestrator 开关**（`src/capsule/`、`vendor/capsule-deck/`、`vendor/effort-slider/spark-effort-renderer.js`）：`.agy-composer-footer > div:first-child` 无边框透明双胶囊（上下文 + 报错/首字等待，**不含底栏额度/用量胶囊**）、`228px`/`240px` 4 列竖条明细浮层、全模型「星芒散落」`28px`/`9px` 推理滑条、以及点击切换的 `✦ 星花轨 + 棱镜图标` Orchestrator 胶囊开关 |
| **`yuhaojie217/antigravity-community-kit`** | `MIT` | 嵌入式哈基米桌面宠物（仅保留窗口内贴合输入窗的版本，4 套皮肤共 25 个 `.webp` 动态/帧动画资源，**不含独立 Electron 3D 透明窗**）与模型家族分类逻辑（收敛为嵌入原生模型面板的 `Gemini \| 其他模型` 双标签胶囊） |
| **本地 `agy-thought-translator`** | — | 顶部菜单栏 `Obsidian+` 启动按钮、`Alt+Shift+T` 统一控制台弹窗框架、以及基于 Open-Meteo 的天气胶囊（已升级支持代理链路、自定义城市与今/明两天切换） |
| **`azwosile/agy-wallpaper-prism` (`v2.4.2`)** | `MIT` | **12 区域对话气泡与宿主控件液态玻璃体系**（`src/glass/glass-12-engine.js`）：外层容器镂空、深空环境光场舞台、5 大场景预设、4 套纯 CSS 侧栏列表样式、`::before` 折射载体、GPU 软膝盖模糊上限（`<=32px`）、默认零模糊内容区与 12 区域独立精调 UI |
| **`alicedonk81-cmyk/antigravity-splash-launcher`** | `MIT` | 原生 x64 C# WPF 60fps 破界启动器（`splash-launcher/`），**已彻底剔除音乐/音频模块**，默认透传 `--remote-debugging-port=0` 以保障 CDP 挂载 |
| **`LNPANDY/agy-bookmarks`** | `MIT` | **Ch27 对话书签与悬浮抽屉**（`src/bookmarks/bookmarks-service.mjs`、`vendor/bookmarks/bookmarks-client.js`、`src/channels/builders-bookmarks.cjs`）：消息/产物卡片/侧栏文档/划词 4 入口收藏、5 色标签与备注、`Alt+B` 抽屉、2.8s 抗长历史滚动漂移锁、引用到输入框与 Markdown/JSON 导出 |
| **`Leo-luxy/agy-better-sidebar`** | `MIT` | **原生右侧辅助面板「文件工作台」Sidecar**（`sidecars/workspace_sidebar/`，适配自 `omdsh-dev/DSH-better-sidebar`）：工作区文件树、Git 状态监控、带行号在线代码编辑、离线 Markdown/KaTeX/SVG/HTML/CSV 预览及可选 Python PDF/Office/科研图预览 |
| **`antigravity-hakimi-theme`** *(仅交互灵感)* | — | 参考其一键 `/compact` 交互体验，在 Ch13 `capsule-deck-client.js` 中独立实现了底栏紧凑 `⚡ 压缩` 按钮、浮层双按钮与防纯文本误发保护 |

### 1.2 绝对红线（修改代码时务必遵守）

1. **严禁修改宿主 `app.asar`**  
   - 宿主包路径：`%USERPROFILE%\AppData\Local\Programs\Antigravity\resources\app.asar`（当前实测 `7,563,348 B`）；本插件**绝不修改**宿主包，也不会写入或创建 `app.asar.bak`（目录下若存在 `app.asar.neko.bak` 属共存表情包插件 `agy-meme` 的既有备份，禁止触碰）。
   - 所有界面、样式、翻译与交互逻辑必须通过 Sidecar + Chrome DevTools Protocol (CDP) 注入完成。
2. **宿主共存与插件启用策略**（位于 `%USERPROFILE%\.gemini\config\config.json`）：
   - 原 `gemini-neko-cockpit` 的悬浮猫娘挂件与气泡体系已以 Zero-ASAR 独立通道（`Ch26 nekoPet`）融合进 `obsidian-prism-plus`，`install-plugin.cjs` 会自动清理宿主配置中遗留的 `gemini-neko-cockpit` 与 `hakimi-pet`；
   - 必须保留 `hagemi-pet-agy` 为 `enabled: true`，保持旧版 `agy-thought-translator` 为 `enabled: false`（由 `obsidian-prism-plus` 接管）；
   - 运行时 DOM / i18n 必须排除兄弟插件与本插件自有节点：`#opp-neko-pet-root`、`#opp-capsule-pop-ctx`、`#opp-capsule-pop-alert`、`#hagemi-pet-host`、`[data-has-browser-hole="true"]`（仍保留旧 `#gemini-neko-*` 排除项以防残留）。
3. **不擅自篡改用户桌面**  
   - 破界启动器仅随插件目录部署在 `splash-launcher\`，只有当用户主动点击设置窗中的「安装桌面快捷方式」或手动运行 `install.bat` 时才创建快捷方式。

---

## 二、目录结构与核心文件地图

```text
obsidian-prism-plus/
├── package.json                      # 插件元数据、Node >=22、npm scripts
├── plugin.json                       # Antigravity 插件清单（name/version/logo）
├── LICENSE / THIRD_PARTY_NOTICES.md  # GPL-3.0 协议与第三方开源署名
├── PLUGIN_HANDBOOK.md                # 本技术手册
├── cdp.js                            # CDP 注入编译器与通道注册门面
├── inject.js / remove.js             # CLI 手动注入与清理入口
├── style.css                         # Ch1 深空黑曜 / 浅色基础光学与控件样式表
├── smooth-caret.js                   # Ch1 平滑光标动画
├── crystal-prism-core.js             # 棱镜核心光学渲染器
├── motion-engine.js                  # 通用弹簧动效引擎
├── ripple-core.js / home-ripple-host.js / conv-aura.js  # 主页与对话页背景光晕及波形场
├── prism-rim-canvas.js               # 边缘棱镜折射高光 Canvas
├── pulse-vial-bridge.js              # Ch13 上下文试管与微状态桥梁
├── animated-icons.js / model-glyph-crystal.js           # 模型图标与矢量动效
├── host-workbench-enhancer.js        # Ch15 工作台与左侧栏增强脚本
├── i18n-core.js / i18n-locales.js    # 运行时基础 i18n
├── sidecars/
│   ├── daemon/
│   │   ├── sidecar.json              # Antigravity 守护 Sidecar 声明（always restart）
│   │   ├── main.mjs                  # Sidecar 主入口（compile-cache + PrismDaemon）
│   │   ├── proxy-fetch.mjs           # 代理探测与 fetch 传输封装（天气 / LLM / 更新）
│   │   └── proxy-fetch-transport.mjs # 底层 HTTP/HTTPS 代理隧道
│   └── workspace_sidebar/            # 第二原生 Sidecar：Better Sidebar 文件工作台（AUX_PANE）
│       ├── sidecar.json              # 注册 obsidian-prism-plus/workspace_sidebar 右侧栏视图
│       ├── main.mjs / core.mjs       # 文件树、Git 状态、读写沙箱与预览接口
│       ├── app.js / index.html / styles.css # 离线前端工作台 UI
│       ├── pdf_preview.py / office_preview.py / image_preview.py # 可选 Python 高级预览
│       ├── package.json / requirements.txt # 前端 3 件套与可选 Python 依赖清单
│       └── core.test.mjs             # Better Sidebar 独立单元测试
├── src/
│   ├── capsule/
│   │   ├── capsule-metrics.mjs       # 上下文分项/缓存/速度/错误与首字等待纯函数计算
│   │   ├── capsule-db.mjs            # 只读打开 conversations/<id>.db（node:sqlite + WAL 指纹）并解析 protobuf
│   │   └── capsule-service.mjs       # Capsule 快照服务端（支持缓存与 get-capsule-snapshot RPC）
│   ├── channels/
│   │   ├── registry.cjs              # 11 通道静态元信息、配置键与字节预算（唯一真相源）
│   │   ├── builders-core.cjs         # Ch1 / Ch4 / Ch4.5 / 光学子通道构建器
│   │   ├── builders-prism-plus.cjs   # Ch25 统一控制台、12区玻璃、天气、模型栏、哈基米打包构建器
│   │   └── builders-*.cjs            # Ch2 / Ch5 / Ch6 / Ch13 / Ch14 / Ch15 / Ch17 / Ch18 构建器
│   ├── config/
│   │   ├── schema.cjs                # 全部配置字段 Schema、默认值、校验器与别名归一
│   │   └── store.cjs                 # 插件 config.json 原子读写
│   ├── daemon/
│   │   ├── index.mjs / daemon-loop.mjs / pid-lock.mjs     # 守护进程生命周期与单实例 PID 锁
│   │   ├── session-heal.mjs / session-heal-channels.mjs   # 窗口探针与 FSM 自动自愈
│   │   ├── rpc-dispatcher.mjs        # PRISM_PLUS_BINDING 与各通道反向 RPC 路由
│   │   └── update-storage-subsystem.mjs                   # 磁盘 core-esm 漂移检测与无缝重启
│   ├── glass/
│   │   └── glass-12-engine.js        # 12 区域液态玻璃计算引擎与运行时控制器
│   ├── plus/
│   │   ├── prism-plus-client.js      # Ch25 前端总控（顶栏、五页签设置弹窗、右键汉化、模型栏、哈基米、界面精修层）
│   │   ├── neko-pet-client.js        # Ch26 右下角悬浮猫娘挂件与三类气泡（Zero-ASAR 独立通道）
│   │   ├── neko-settings-ui.js       # Alt+Shift+T 第 5 独立子页「猫娘挂件」设置面板模块
│   │   ├── neko-service.mjs          # 猫娘皮肤/音效/偏好持久化与独立额度/跨项目待确认扫描服务
│   │   ├── weather-service.mjs       # Open-Meteo 天气查询与地理编码服务
│   │   └── hakimi-assets.mjs         # 哈基米 .webp 资源安全读取与缓存
│   └── runtime/
│       └── orch-crystal-panel.js     # Ch14 模型面板 .dk-orch-btn 交互开关与星花轨画布控制器
├── vendor/                           # 上游子模块独立目录（共 10 个目录）
│   ├── capsule-deck/                 # Ch13 agy-capsule 底栏上下文与报错/等待双胶囊（capsule-deck-client.js）
│   ├── host-i18n/                    # Ch4 / Ch4.5 zh-CN 与 tr 词典及 DOM 本地化引擎
│   ├── thought-translator/           # Ch5 思维链翻译客户端与设置面板 UI
│   ├── omni-viewer/                  # Ch2 Omni 轻量主窗口桥接层（转跳 Better Sidebar + 原位 Mermaid 放大）
│   ├── inline-diff/                  # Ch6 行内 Diff 预览
│   ├── pulse-dashboard/              # Ch13 兼容遥测面板辅助模块
│   ├── effort-slider/                # Ch14 星芒散落渲染器（spark-effort-renderer.js）、upstream-client.js 与 i18n
│   ├── workbench/                    # Ch15 滚动条裁切等辅助逻辑
│   ├── project-partitions/           # Ch17 三级自动分组与自定义分区（partitions-host/ui/client.js）
│   └── side-panel-vtabs/             # Ch18 右侧栏垂直标签条、分隔条与主题 CSS
├── assets/
│   ├── logo.svg                      # 插件 Logo
│   ├── hakimi/{dynamic,kanagawa,claude,everforest}/*.webp # 哈基米 4 套皮肤（共 25 张图）
│   └── neko/{frames,skins/heterochromia,sounds}/*         # 悬浮猫娘 2 套 5 帧皮肤 + 8 个交互音效
├── splash-launcher/                  # 无音乐版 C# WPF 破界启动器
│   ├── AntigravitySplashLauncher.exe # 编译好的 x64 可执行文件（238,080 B）
│   ├── config.json / build.bat / install.bat / uninstall.bat / README.md
│   ├── assets/                       # app.ico、curtain_ul/lr.png、rift_flash.png、splash_intro.mp4（无 wav）
│   └── src/AntigravitySplashLauncher.cs
├── tools/
│   └── install-plugin.cjs            # 部署脚本（拷贝目录、合并配置、清理冲突旧插件）
└── test/                             # Node 内置 test runner 测试套件（共 6 文件，40 个用例）
```

---

## 三、运行架构与通道清单

### 3.1 总体运行链路

1. **Sidecar 启动**：Antigravity 启动时根据 `sidecars/daemon/sidecar.json` 拉起 `sidecars/daemon/main.mjs`。
2. **CDP 发现与连接**：`browser-discovery.mjs` 扫描宿主调试端口（写入 `daemon.log` 的 `activePort`），建立 WebSocket CDP 会话并维护 `entry.session`。
3. **编译与注入**：`cdp.js` + `src/compiler/` 根据 `config.json` 打包压缩各启用通道为表达式（并带 `codeHash` 与字节预算校验），通过 `session-heal.mjs` 注入主窗口与 Swarm OOPiF 子帧，周期性执行健康探针与 FSM 自愈。
4. **反向 RPC**：前端通过 Chrome DevTools Binding（如 `window.__agPrismPlusCall`）发送 JSON 请求，经 `src/daemon/rpc-dispatcher.mjs` 校验主帧可信上下文后调用本地 Node 服务（天气、哈基米图片、思维链翻译、额度快照、启动器预览/快捷方式），再回传结果。

### 3.2 全部通道清单（Ch1 + 13 条注册通道）

> 通道元信息以 [registry.cjs](src/channels/registry.cjs) 为唯一真相源；已彻底瘦身移除 62 个上游废弃通道与死代码文件（Wallpaper/WGC、Mascot Bond、Prism Dock、DLC、Prompt Enhancer/Suggester、旧 Pulse UI 等，累计释放 ~1.19 MB）。

| 编号 | 通道 ID | 挂载全局对象 | 反向绑定常量 | 当前体积 / 默认预算 | 核心职责 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Ch1** | *(base)* | `__agPrism` | — | — | 深空黑曜基础主题、背景光场（`conv-aura.js` / `home-ripple-host.js`）、棱镜边缘高光与输入框重塑 |
| **Ch2** | `omni` | `__agPrismOmni` | `OMNI_BINDING` | `29,161 / 81,920 B` (`80 KB`) | 轻量主窗口桥接：聊天 `file://`/`button[title]`/裸路径点击、React Fiber 不支持预览面板与右键菜单路由至 Better Sidebar「文件工作台」、原位 Mermaid `⤢` 放大（已删除重复 `workbench-page.mjs` / `workbench-i18n-tr.mjs`） |
| **Ch4** | `hostI18n` | `__agPrismHostI18n` | — | `314,885 / 573,440 B` (`560 KB`) | 宿主主界面（含左右侧边栏与弹窗）`zh-CN` 增量/动态 DOM 汉化 |
| **Ch4.5** | `swarmI18n` | `__agPrismSwarmI18n` | — | `34,803 / 49,152 B` (`48 KB`) | Swarm 协作面板独立 iframe（`oopif-swarm`）中文汉化 |
| **Ch6** | `inlineDiff` | `__agPrismInlineDiff` | `INLINE_DIFF_BINDING` | `51,641 / 57,344 B` (`56 KB`，已精简最小 `bootCfg` 与压缩包装层) | 对话流中文件变更的行内 Diff 预览卡片 |
| **Ch13** | `telemetry` | `__agPrismTelemetry` / `__agPrismCapsuleDeck` | — | `~44 KB / 147,456 B` (`144 KB`) | 输入框底部 Capsule 遥测条（`#opp-capsule-strip`：Git 分支胶囊 + 上下文占比/四列明细/缓存状态 + 请求报错/首字等待提醒 + 一键 `/compact`） |
| **Ch14** | `effortSlider` | `__agPrismEffortSlider` / `AntigravityCodexEffortSlider` | — | `150,079 / 172,032 B` (`168 KB`) | 模型面板内全模型「星芒散落」推理滑条与「✦ 星花轨 + 棱镜图标」`Orchestrator` 开关（`.dk-orch-btn`） |
| **Ch15** | `workbenchEnhancer` | `__agPrismHostEnhancer` | — | `57,054 / 131,072 B` (`128 KB`) | 工作台与左侧栏增强（紧凑密度、顶部多余导航折叠收纳、滚动平滑与滚动条优化） |
| **Ch17** | `projectPartitions` | `__agPrismProjectPartitions` | `PARTITIONS_BINDING` | `70,887 / 106,496 B` (`104 KB`) | 左侧栏 3 级自动分组（`已置顶 → 项目文件夹名称 → 非项目对话`）与自定义「分区 → 项目 → 会话」目录树 |
| **Ch18** | `sidePanelVtabs` | `__agPrismSidePanelVtabs` | — | `92,510 / 131,072 B` (`128 KB`) | 右侧辅助面板垂直标签条、可拖拽分隔 Sash 与动效 |
| **Ch25** | `prismPlus` | `__agPrismPlus` | `PRISM_PLUS_BINDING` | `~210 KB / 270,336 B` (`264 KB`) | **整合总控通道**：12 区域液态玻璃、`Obsidian+` 控制台与精简五页签设置弹窗（「外观与动效 / 工作区增强 / 液态玻璃 / 顶部天气 / 伴侣桌宠」，零 `Chxx` 面向用户文案、含折叠抽屉与三宠总览）、天气胶囊、双标签模型选择器、嵌入式哈基米、原生右键菜单 React Fiber 汉化、界面精修层（`#opp-refine-css`） |
| **Ch26** | `nekoPet` | `__agPrismNekoPet` | *(复用 `PRISM_PLUS_BINDING`)* | `55,418 / 131,072 B` (`128 KB`) | **悬浮猫娘挂件与气泡通道**：右下角贴边 5 帧猫娘（双内置皮肤 + 自定义帧/音效 + 拖拽吸附）、左键三段气泡（额度/上下文 → 语录 → 关闭）、轮次结束 10 秒增量播报、DOM+RPC 双通道 4 秒审查/权限确认提醒、右键直达设置弹窗「猫娘挂件」子页 |
| **Ch27** | `bookmarks` | `__agPrismBookmarks` | *(复用 `PRISM_PLUS_BINDING`)* | `66,237 / 98,304 B` (`96 KB`) | **对话书签与悬浮抽屉通道**（`Alt+B`）：消息/产物卡片/侧栏文档/划词 4 入口收藏、5 色标签备注、2.8s 抗长历史滚动漂移锁、一键引用到输入框与 Markdown/JSON 导出 |
| **Ch28** | `geminiPet` | `__agyGeminiPet` | *(守护进程动态回环 HTTP `127.0.0.1:0`)* | `<= 245,760 B` (`240 KB`) | **Gemini 娘 720p 桌宠通道**：适配自 `Chenxuan-Xie/antigravity-gemini-pet`（MIT），106 款 720p 24fps VP9-Alpha 透明动画、6 态 AI 工作联动、节日装扮与动态回环 Range 素材服务；默认开启并与哈基米/悬浮猫娘独立共存 |

---

## 四、功能模块详解

### 4.1 深空黑曜（Deep Space Obsidian）与核心光学
- 默认锁死为深空青蓝（Blue-Cyan-Teal）黑曜色盘，**已彻底移除**旧版 `neon`（霓虹极光）紫红/品红残留。
- `home-ripple-host.js` 与 `conv-aura.js` 在**新建对话页**、**已有对话页**和**设置页**统一渲染可见光场，并在切回主页或唤醒时强制重绘，消除切换对话时的黑屏/紫底割裂感。

### 4.2 12 区域液态玻璃体系（`src/glass/glass-12-engine.js`）
- **工作原理**：
  1. 在 `document.body` 挂载惰性深空环境光舞台 `#opp-glass-stage`（`position: fixed; inset: 0; z-index: 0; pointer-events: none`）；
  2. 将外层不透明骨架（`body`、`#root`、`.agy-shell`、`.agy-inset-shell`、`.agy-sheet` 等，带 `SIBLING_EXCLUDE` 与 `NOT_HOLE` 守卫）镂空为透明；
  3. 关键布局容器（左右侧栏、主工作区）严格采用 `::before` 伪元素（`isolation: isolate; z-index: -1`）承载 `backdrop-filter`，绝不在宿主容器本身直接设置 `backdrop-filter`（防止破坏内部 `position: fixed` 弹窗或 Radix 菜单定位）；
  4. `softKneeBlur` 对大于 `28px` 的模糊做 GPU 软膝盖压缩（上限 `32px` 并辅以饱和度补偿）兼顾观感与帧率。
- **12 个可控区域**：
  - **工作台框架（6 区）**：`sidebar`（左侧边栏）、`rightPane`（右侧边栏）、`topbar`（顶栏）、`wco`（窗口控制区）、`workspace`（主对话画布）、`composer`（输入框）。
  - **对话与内容（4 区，默认无毛玻璃 `0px`）**：`userBubble`（用户气泡）、`assistantBubble`（AI 回复与任务卡）、`codeBlock`（代码块与表格）、`card`（功能卡片）；当开启 `assistantBubble` 模糊时自动置 `--prism-code-backdrop: none !important` 避免嵌套双重模糊。
  - **控件与浮层（2 区）**：`controls`（按钮与交互控件，默认零模糊）、`popover`（浮窗与菜单，强制最低不透明度 `0.50` 保障可读性）。
- **5 大场景预设 & 4 套侧栏列表样式**：
  - 预设：`crisp`（清透无雾 `blur=0`）、`crystal`（通透流光）、`islands`（浮岛画境，默认，`8px` 间距 + `12px` 圆角）、`focus`（沉静柔焦）、`eco`（极简省电）；
  - 单区 **5 种材质风格**：`none`（无毛玻璃）、`frosted`（毛玻璃）、`crystal`（水晶玻璃）、`tinted`（半透着色）、`solid`（纯色）；
  - 侧栏列表样式：`capsule`（胶囊）、`underline`（下划线）、`accordion`（手风琴）、`tree`（树状）。

### 4.3 `Obsidian+` 控制台、天气胶囊与 `Alt+Shift+T` 四页签设置窗
- 顶栏锚定容器 `#opp-topbar-group` 优先插入 `[data-testid="pane-titlebar-toolbar"]` 最左侧（若宿主结构变化则依次回退至 `[data-testid="sidebar-search-button"]` 父容器与旧版 `[data-testid="title-menu-bar"]`），以合并的一体式分段胶囊样式承载 `#opp-launcher-btn`（`Obsidian+`）与 `#opp-weather-btn`（天气胶囊），并强制 `-webkit-app-region: no-drag !important` 以确保可点击。
- 天气服务（`src/plus/weather-service.mjs`）：通过 `createProxyFetch()` 走本地代理（无代理则直连），请求 Open-Meteo 地理编码与预报 API，支持任意自定义城市（默认 `西安`）及点击切换 `今天` / `明天` 温度、天气现象与缓存降级。
- 按 `Alt+Shift+T` 或点击顶部 `Obsidian+` 打开控制台（`#opp-settings-backdrop`，`z-index: 2147483600`），包含 5 个标签页：
  1. **外观与光学**：语言/宿主汉化模式、色盘与深浅主题、光晕与波形场、棱镜边框动效等；
  2. **核心组件**：Ch13 底栏 Capsule 上下文与提醒胶囊（开关/缓存变色/过载/等待阈值）、Ch14 星芒散落滑条 & ✦ 星花轨棱镜 Orchestrator、Ch15 侧栏美化和导航折叠、Ch17 左侧自动分组与自定义分区目录、Ch18 右侧栏垂直标签、Ch2/Ch6 Omni 与行内 Diff、哈基米皮肤切换、**破界启动器（无音乐版）** 控制区，以及「前往液态玻璃精调 →」快捷跳转；
  3. **顶部天气**：城市天气实时预览、今天/明天切换与快捷城市按钮（已移除思维链翻译模块）；
  4. **液态玻璃**：位于「顶部天气」右侧，包含总控开关、5 大场景预设、浮岛/紧贴布局、4 种侧栏列表样式、全局参数与 12 区域独立 9 维光学精调面板；
  5. **猫娘挂件**（独立模块 `src/plus/neko-settings-ui.js`）：总控开关、双皮肤可视化选择、尺寸/气泡缩放/透明度与重置定位、三类气泡开关与一键预览、音效包/音量/自定义音频上传试听、自定义语录管理、以及 5 帧形象自定义上传与单帧/全部重置（右键点击猫娘可直达此页）。

### 4.4 嵌入式哈基米宠物与原生双标签模型选择器
- **哈基米桌面宠物**（`#opp-hakimi-stage`）：
  - 4 套皮肤：`dynamic`（4 态动态 `.webp`：`idle`/`think`/`type`/`done`）、`kanagawa` / `claude` / `everforest`（各 7 态静态 `.webp`），长宽比 `560 / 460`，`imgH = winH < 660 ? 76 : 90`，插入深度 `overhang = Math.round(imgH * 0.20 - 1)`（即常规 `17px`）；
  - 锚定策略：优先读取可见 `.surface-composer` 内部真正的输入框卡片 `.surface-composer-card`（排除悬浮迷你胶囊 `.agy-floating-composer-pill`），确保在已有对话与新建对话页（`.agy-home` 顶部含 `此电脑 | 插件 | 本地检出` 工具栏）均严丝合缝贴在输入框上边框；
  - 避让逻辑：自动避开 `.agy-scroll-bottom` 回到底部按钮、`#hagemi-pet-host` 兄弟挂件以及窄屏下重叠的 `[data-testid="input-box-bottom-toolbar"] button`；
  - 悬停气泡云：调用 `get-hakimi-metrics` 展示当前激活模型的 **5 小时配额（绝不混入 Weekly）** 与今日 Token 消耗。
- **分类模型选择器与原生 Orchestrator 行隐藏**：
  - 在原生 `[data-testid="model-selector-panel"]` 内注入 `Gemini | 其他模型` 双标签滑动胶囊（**无「全部」标签**），打开时根据当前选中模型所属家族自动切到对应分页；
  - 精确过滤 `data-testid="model-selector-effort-group-row"` 及其回退菜单行，保留底部 Ch14 推理滑块与 Orchestrator 胶囊开关不受影响；
  - 通过 [style.css](style.css#L503) `:has([data-testid="orchestrator-effort-bar"]:not([data-row-hidden="true"])) [data-testid="model-selector-orchestrator"]{display:none!important}` 隐藏模型列表中的冗余宿主 `Orchestrator ...` 行，仅保留 DOM 节点供 React Fiber 切换与激活模型名称读取（若关闭思考滑块模块则自动恢复原生行）。
- **原生右键菜单汉化**：
  - 由于 Antigravity 侧边栏右键菜单调用 Electron 原生菜单而非渲染 DOM，在 `prism-plus-client.js` 中采用 `capture` 阶段 `contextmenu` 拦截，沿 `__reactFiber$` 遍历并原地替换 `memoizedProps.items` 及其嵌套 `submenu` 为中文。

### 4.5 底栏 Capsule 遥测胶囊与 SQLite 只读解析（`Ch13` + `src/capsule/`）
- **后端只读链路**：[capsule-db.mjs](src/capsule/capsule-db.mjs) 通过 Node 内置 `node:sqlite` 以只读模式读取 `%USERPROFILE%\.gemini\antigravity\conversations\<id>.db`（结合 WAL 文件指纹缓存避免重复解码），经 [capsule-metrics.mjs](src/capsule/capsule-metrics.mjs) 与 [capsule-service.mjs](src/capsule/capsule-service.mjs) 输出当前上下文用量、4 段分项、缓存命中率/新鲜度、生成速度（`tok/s` / TTFT / 总耗时）、请求异常分类（`429`/超时/断连/鉴权/额度耗尽）与首字等待分段统计。
- **前端胶囊与 4 列明细浮层**（[capsule-deck-client.js](vendor/capsule-deck/capsule-deck-client.js)）：
  - 替换并清理旧版上下文试管（`#ag-prism-pulse-bar` / `#ag-pulse-status-bar`），将 `#opp-capsule-strip` 挂载在 `.agy-composer-footer > div:first-child` 内部（模型选择器右侧、发送/语音按钮左侧）；
  - 仅包含**「上下文」**与**「报错/首字等待提醒」**两枚无边框透明 ghost 胶囊（**故意不包含底栏额度/用量胶囊**，5h 额度继续由哈基米悬停气泡承担）；
  - 圆柱 SVG 仅按缓存新鲜度变色（`fresh`/`warn`/`cold`），百分比按上下文负载阈值变色，速度点支持流式呼吸动画（空闲 `15s` 后柔和褪色）；
  - 悬停或点击弹出 `228px`（上下文）/ `240px`（告警）浮层，已通过 **Body Portal**（`#opp-capsule-pop-ctx` / `#opp-capsule-pop-alert`，`position: fixed; z-index: 2147483500`）挂载至 `document.body` 逃逸输入框层叠上下文，严格高于 `#hagemi-pet-host`（`2147483000`）与 `#opp-neko-pet-root`（`2147479000`），彻底避免被桌面宠物遮挡；包含缓存状态头、已用占比、`4px` 四色分段条及 **`首轮` / `读取` / `思考` / `写入` 4 列竖条明细网格**，底部展示 `TTFT–总耗时`、速度、全对话平均及可选轮次统计。
  - **一键压缩 `/compact`**：在 `#opp-capsule-strip` 内新增紧凑 `⚡ 压缩` 幽灵胶囊（左键自动触发 `auto`，右键 / `Shift+左键` 仅填入 `/compact ` 前缀 `guide`），并在上下文浮层底部提供 `⚡ 立即压缩` 与 `✏️ 带重点填入` 双按钮；触发前先关闭浮层避让原生 `/` 斜杠菜单，优先点击菜单内层交互子元素（兼容 `aria-selected` Enter 兜底），识别 Lexical `contextScopeItemMention` / `beautifulMention` 节点芯片后等待 `[data-testid="send-button"]` 解锁并自动发送，实现免二次确认一键压缩（仍保留草稿与运行中防误发保护）。

### 4.6 星芒散落推理滑条与 Orchestrator 开关（`Ch14`）
- **星芒散落滑条**（[spark-effort-renderer.js](vendor/effort-slider/spark-effort-renderer.js)、[upstream-client.js](vendor/effort-slider/upstream-client.js)）：
  - 全模型统一采用 `28px` 高度、`9px` 圆角星芒散落轨道，配合 `24×30px`、`7px` 圆角带竖线缺口的白色滑块（`.ces-knob-notch`）；`.ces-claude-canvas` 启用同步首帧绘制，按 `resolvePalette(baseName)` 自动跟随当前激活模型色系（Gemini / Claude / Codex）。
- **交互式 Orchestrator 胶囊开关**（[orch-crystal-panel.js](src/runtime/orch-crystal-panel.js)）：
  - 在 `.ces-ag-section` 内将 `[data-testid="orchestrator-effort-bar"]` 渲染为置于 `.ces-ag-effort-row` 上方的 `28px`/`9px` 圆角 `.dk-orch-slot > button.dk-orch-btn[data-style="theme3d"][data-shape="claude"][role="switch"]`，包含 `✦ 星花轨` canvas 与 `ico-prism` 棱镜图标；
  - 无论 Orchestrator 当前开启还是关闭始终显示在模型面板底部区域，点击通过 `AntigravityCodexEffortSlider.toggleOrchestrator()` 经 React Fiber 直接切换状态（支持 `0↔1` 平滑星花展开/收起过渡），且不污染下方滑条的 `.ces-claude-canvas`。

### 4.7 左侧栏三级自动分组（`Ch17`）
- 由 [partitions-host.js](vendor/project-partitions/partitions-host.js) 与 [partitions-ui.js](vendor/project-partitions/partitions-ui.js) 配合 `sidebarFolderGroups: true` 实现；
- 按 **`已置顶 → 项目文件夹名称 → 非项目对话`** 严格三级分区展示（不重复分组、自动过滤已归档与子智能体会话），并与 Ch15 左侧栏样式美化及 Ch4 中文汉化无缝协同。

### 4.8 静默破界启动器（`splash-launcher/`，无音乐版）
- **源码与二进制**：[AntigravitySplashLauncher.cs](splash-launcher/src/AntigravitySplashLauncher.cs) 使用系统内置 `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe` 编译为 [AntigravitySplashLauncher.exe](splash-launcher/AntigravitySplashLauncher.exe)。
- **静音改造**：移除 `using System.Media;`、`SoundPlayer`、`_soundPlayer`、`_audioStarted` 及 `splash_audio.wav`；`MediaElement` 保持静音（`Volume = 0.0`），并新增 `--preview-only` 支持从设置弹窗直接预览破界撕裂动画而不重复拉起 `Antigravity.exe`。
- **CDP 保障**：[config.json](splash-launcher/config.json) 默认保留 `"arguments": "--remote-debugging-port=0"`，并通过 [install.bat](splash-launcher/install.bat) 以无 BOM UTF-8 方式写入快捷方式参数。

### 4.9 界面精修层（`opp-refine-css`，Ch25）
- **作用范围**：由 [prism-plus-client.js](src/plus/prism-plus-client.js) 在 `ensureStyle()` 挂载独立样式表 `#opp-refine-css`（并在 `destroy()` 与通道卸载表达式中同步清理），覆盖左侧栏（毛玻璃吸顶分组头、选中渐变行、新建会话主按钮、键帽与图标按钮）、顶栏（合并分段胶囊、面包屑层级与底部分隔线）、对话区（用户气泡、Hook/思考/工具步骤行、文件引用胶囊、输入框与回到底部按钮）及 `Obsidian+` 设置弹窗（顶部棱镜光谱线、分段标签轨道、统一焦点环，以及约束标题栏 SVG 为 `18×18px` 单行显示）。
- **顶栏与窗口控制对齐**：
  - 天气胶囊「今天 / 明天」日期标签（`#opp-weather-btn .opp-w-day`）采用 `inline-flex` + `height: 16px` + `padding: 0 6px 3px`，补偿 Windows 下中文字体基线偏低；
  - `[data-testid="custom-window-controls"]` 移除独立玻璃浮盒背景/边框/模糊并按 `--prism-workspace-pad` 贴合顶栏（兼容 `islands` / `flush`），三键统一 `8px` 圆角并与 `toggle-aux-sidebar` 及顶栏图标保持同一水平中心线；
  - 浮岛模式下当 `[data-testid="aux-pane-split"] > :last-child` 处于 `visibility: hidden` 关闭态时，收起冗余 `8px` 分隔缝与 `2px` 边框，防止工作区右边框穿过关闭按钮 `×`。
- **优先级策略**：通过三重 `:not(#id)` 前缀（`html:not(#_oppR1):not(#_oppR2):not(#_oppR3)`）提升特异度，稳定覆盖 `style.css` 与 12 区域玻璃引擎的 `!important` 规则，不依赖 `<style>` 标签插入顺序。
- **边界约束与主题适配**：不修改 `.surface-composer-card` 的尺寸/内边距（确保哈基米贴边锚定）、不改会话行高度与分组头 `position`（保持虚拟滚动与吸顶行为）、不覆盖选中行 `::after` 左侧光条与运行中动效；末尾配套 `html:not(#_oppR1)...[data-ag-cs-theme="light"]` 浅色主题规则。

### 4.11 Ch28 Gemini 娘 720p 桌宠（`vendor/gemini-pet/` + `src/plus/gemini-pet-service.mjs`）
- **守护进程托管回环服务**：由 `GeminiPetService` 封装上游 `createPetServer()`，监听 `127.0.0.1:0` 动态回环端口（支持 HTTP 206 Range 断点续传与符号链接防护），偏好持久化至 `<rootDir>/gemini-pet-prefs.json`（已加入 `tools/install-plugin.cjs` 的 `PRESERVED_TOP_NAMES` 与 `.gitignore`）。
- **前端最小适配**：仅改写 `vendor/gemini-pet/pet-widget.js` 的 `LOOPBACK_API` 优先从 `window.__agyPetAssetBase` 解析动态端口；`glass-12-engine.js` 的 `SIBLING_EXCLUDE` 与 `host-i18n-runtime.js` 的 `PRISM_OWNED_IDS` 均已排除 `#agy-gemini-pet-root` / `#agy-gemini-pet-menu` / `#agy-gemini-pet-fx` / `#agy-gemini-pet-particles`。
- **106 动画全量包**：轻量的 `idle.png` 与 7 个 `.wav` 音效随仓托管在 `assets/gemini-pet/`；全量 106 个 `.webm`（~356 MB）通过 `node tools/install-gemini-pet-pack.cjs` 按白名单解压至运行目录并被 `.gitignore` 忽略。
- **共存与开关**：配置项 `geminiPetEnabled`（默认 `true`），可在 `Obsidian+` 设置弹窗桌宠分组独立开关，不改动 `hakimiPetMode` 与 `nekoPetEnabled`。

### 4.10 Better Sidebar 文件工作台 Sidecar（`sidecars/workspace_sidebar/`）
- **运行形态**：作为本插件的第二个原生 Antigravity Sidecar（id 为 `obsidian-prism-plus/workspace_sidebar`，入口为 `SIDECAR_UI_ENTRYPOINT_AUX_PANE`）独立运行在右侧辅助面板「文件工作台」标签页，不占用 CDP 通道字节预算，也不与主窗口 DOM 或 `Ch18` 冲突。
- **统一检视能力（方案 B 已并入 Omni 优势）**：
  - 工作区文件树、`git status` 中文路径监控、带行号在线代码编辑及外部跳转行号范围高亮（`#L10-L20` 定位条与选中滚动）；
  - 离线 Markdown（含 SVG、**Mermaid** 图表代码块及 Lightbox 缩放）、独立 `.mmd/.mermaid` 预览、HTML 沙箱、CSV/TSV 表格、字体样本预览（`.ttf/.otf/.woff/.woff2`）；
  - 可选 Python 依赖支持 PDF、Office（`.docx`/`.xlsx`/`.xlsm`/`.xls`/`.pptx`）与科研图像预览；已统一强制 `PYTHONUTF8=1` 与 UTF-8 `stdout/stderr` 防止 Windows `cp936/gbk` 崩溃与乱码，并修复 `/api/file` 吞掉 Office JSON 错误的问题。
- **主窗口联动队列**：通过原子队列文件 `%USERPROFILE%\.gemini\antigravity\sidecar_data\obsidian-prism-plus\workspace_sidebar\open-queue.json` 与 Ch2 `OmniServer`（`openInWorkspaceSidebar`）通信，不依赖 `sidecar_sdk` 内部会话 token，并自动 `registerRoot()` 支持跳转工作区外文件。
- **离线依赖与部署**：前端离线渲染依赖 `marked`、`dompurify`、`katex`、`mermaid` 位于 `sidecars/workspace_sidebar/node_modules/`（不入 Git，由 `tools/install-plugin.cjs` 的 `syncSidecarNodeModules()` 在安装时自动同步）；PDF / Office / 科研图像预览依赖 `requirements.txt` 中的可选 Python 包（`PyMuPDF`、`python-docx`、`openpyxl`、`xlrd`、`python-pptx`、`Pillow`、`numpy`、`tifffile`），解释器可通过 `BETTER_SIDEBAR_PYTHON` 覆盖。
- **独立单测**：`node --test sidecars/workspace_sidebar/core.test.mjs`（Windows 非管理员/无开发者模式环境下自动跳过 symlink 与 POSIX mode 断言，保留全部路径与原子写入校验）。

---

## 五、配置项、数据文件与 RPC 接口参考

### 5.1 核心路径与持久化文件

| 文件路径 | 作用 | 注意事项 |
| :--- | :--- | :--- |
| `%USERPROFILE%\.gemini\config\config.json` | 宿主插件总开关 | 保持 `obsidian-prism-plus` / `gemini-neko-cockpit` / `hagemi-pet-agy` 启用，`agy-thought-translator` 禁用 |
| `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\config.json` | 插件主配置 | `--install` 会非破坏性保留既有配置，并清理过期旧键 |
| `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\obsidian-prism-plus-thought.json` | 思维链翻译 LLM 配置与开关 | 独立存储，避免与旧版翻译插件配置互相污染 |
| `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\splash-launcher\config.json` | 启动器目标路径与 `--remote-debugging-port=0` | `install-plugin.cjs` 更新时不会覆盖用户自定义版本 |
| `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\daemon.log` | 守护进程运行日志 | 内含最新 `activePort=<CDP端口>`、注入结果与异常告警 |
| `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\.daemon.pid` | 单实例守护进程锁文件（带前导点） | 记录当前存活 daemon 的 PID、随机 token 与启动时间戳 |
| `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\.bundle-cache\` | 通道编译器磁盘缓存 | 更新前端/样式或排查注入未生效时应一并清除后重启守护进程 |
| `%USERPROFILE%\.gemini\antigravity\conversations\<id>.db` | 宿主会话 SQLite 数据库 | `capsule-db.mjs` 仅以只读方式解析其中的上下文、缓存、速度与等待/报错数据 |

### 5.2 关键 `config.json` 字段（`src/config/schema.cjs`）

- **本地化**：`hostLocalization`（默认 `'on'`，可选 `'auto' | 'on' | 'off'`）、`language`（`'zh-CN'`）（已移除 `thoughtTranslate` / `thoughtTrigger` / `thoughtView`）
- **液态玻璃与侧栏**：`sidebarLiquidGlass`（默认 `true`）、`glass12Config`（JSON 字符串，最大 `8192` 字节，禁止含 `\0\r\n`，默认 `''` 表示继承 `sidebarLiquidGlass`）、`sidebarRestyle`（`true`）、`sidebarCompact`（`false`）、`sidebarNavFold`（`'off'`）、`sidebarFolderGroups`（默认 `true`，控制左侧 `已置顶 → 项目文件夹名称 → 非项目对话` 自动分组）、`projectPartitions`（`'off'` / `'on'`）、`sidePanelVerticalTabs`（`'off'` / `'on'`）
- **加值交互模块**：`hakimiPetMode`（`'dynamic' | 'kanagawa' | 'claude' | 'everforest' | 'off'`）、`modelCategoryTabs`（`true`）、`showWeather`（`true`）、`weatherCity`（默认 `'西安'`）、`weatherDay`（`'today' | 'tomorrow'`）、`inlineDiffEnabled`（`true`）、`omniModule`（`'on'`）、`capsuleDeckEnabled`（默认 `true`）与 `capsuleShowCacheHit` / `capsuleShowSpeed` / `capsuleSpeedAnim` / `capsuleShowBreakdown` / `capsuleShowTurnMetrics` / `capsuleCacheWarnMin` / `capsuleCacheColdMin` / `capsuleContextWarnPct` / `capsuleContextCriticalPct` / `capsuleQueueWarnSec`、`telemetryModule` / `effortSliderModule`

### 5.3 `PRISM_PLUS_BINDING`（`__agPrismPlusCall`）反向 RPC 动作列表

定义于 [rpc-dispatcher.mjs](src/daemon/rpc-dispatcher.mjs)（`handlePrismPlusBinding`）：

| `action` | 参数 / 说明 | 返回内容 |
| :--- | :--- | :--- |
| `get-weather` | `{ city, day, force }` | Open-Meteo 今/明预报与温度，代理失败自动回退 |
| `get-hakimi-asset` | `{ outfit, pose }` | 校验白名单皮肤与姿势后返回 `.webp` Data URI |
| `get-hakimi-outfit` | `{ outfit }` | 批量返回整套皮肤的所有姿势资源（避免逐帧往返 IPC） |
| `get-hakimi-metrics` | `{ conversationId? }` | 返回当前激活模型名称、`groups`（5h 配额百分比）、`todayTokens` |
| `get-capsule-snapshot` | `{ conversationId, prefs? }` | 只读解析本地 `conversations/<id>.db`（`node:sqlite` + WAL 指纹缓存），返回上下文分项 token、缓存活跃时间、请求速度与报错/首字等待队列状态 |
| `neko-get-boot` / `neko-save-prefs` / `neko-get-state` / `neko-upload-frame` / `neko-reset-frames` / `neko-upload-audio` | Ch26 悬浮猫娘挂件与第 5 设置子页专用动作（上传动作允许最大 4MB 载荷，校验图片/音频格式 <= 2.5MB） | 偏好、双皮肤 5 帧与音效 DataURI、实时上下文/5h+周额度/跨项目 `waitingProjects` 聚合态 |
| `bookmarks-rpc` | `{ subAction: 'list' \| 'upsert' \| 'delete' \| 'clear-conv' \| 'export' \| 'get-stats', ... }` | 转发至 `BookmarksService.handleRpc()`，持久化于 `obsidian-prism-plus-bookmarks.json`，支持 5 色标签筛选、去重/上限校验与 MD/JSON 导出 |
| `get-splash-launcher-status` | `{}` | 检查 `splash-launcher/AntigravitySplashLauncher.exe` 等文件就绪状态 |
| `run-splash-launcher-action` | `{ mode: 'preview' \| 'open-folder' \| 'install-shortcut' \| 'uninstall-shortcut' }` | 严格白名单校验：仅允许安全预览、打开目录或运行自带 `.bat`，其余拒绝返回 `invalid_splash_action` |

---

## 六、历史问题与踩坑排查实录（维护必读）

| # | 问题现象 | 根因分析 | 已落地的解决方案 | 关键文件 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 守护进程每 `2.6s` 循环触发热自愈 | `package.json` 版本 `1.0.0` 与内部硬编码或编译缓存版本 `1.0.9-beta.4` 不一致 | 全局统一版本标识为 `1.0.0` 并清理旧包遗留 | `package.json`、`plugin.json`、`cdp.js` |
| 2 | 顶部 `Obsidian+` 按钮与天气胶囊点击无反应 | 宿主 `[data-testid="title-menu-bar"]` 设有 `-webkit-app-region: drag`，未加例外声明的节点会被桌面拖拽区吞掉点击事件 | 为 `#opp-launcher-btn`、`#opp-weather-btn` 强制注入 `-webkit-app-region: no-drag !important` | `src/plus/prism-plus-client.js` |
| 3 | 天气胶囊显示 `TLS connection disconnected` | Antigravity Sidecar 运行时未走系统代理直连 Open-Meteo 导致 TLS 握手被断开 | `WeatherService` 默认接入 `sidecars/daemon/proxy-fetch.mjs` 的 `createProxyFetch()`，并保留自定义/离线缓存回退 | `src/plus/weather-service.mjs` |
| 4 | 侧栏右键菜单依然显示英文 `Rename / Pin / Copy` | Antigravity 右键菜单使用 Electron 原生系统菜单而非网页 DOM，DOM 汉化无法触达 | 在 `contextmenu` 捕获阶段拦截事件，遍历 `__reactFiber$` 链并原地替换 `memoizedProps.items` 与子菜单项为中文 | `src/plus/prism-plus-client.js` |
| 5 | 模型选择器切换「Gemini / 其他模型」时交叉串行或滑块异常 | Antigravity `v2.38.0` 把模型列表项包进 `data-testid="model-selector-effort-group-row"` | 同时兼容 `effort-group-row` 与 `menuitem`/`option` 行过滤；打开面板自动定位到当前激活模型所在分类并保留 `orchestrator` 与 Ch14 滑块 | `src/plus/prism-plus-client.js` |
| 6 | 已有对话页面背景偏紫红、黑曜光场仅新对话有效 | 残留 `neon` 主题分支及 `conv-aura.js` / `home-ripple-host.js` 在非主页休眠未随页面切换重绘 | **彻底删除 `neon` 主题**；统一深空青蓝（Blue-Cyan-Teal）色盘；修复光场可见性探测并触发 `refreshTheme()` | `style.css`、`conv-aura.js`、`home-ripple-host.js`、`prism-rim-canvas.js` |
| 7 | 开启 Ch17 分区后部分项目缺失「新建会话 +」按钮 | `[data-title="Idle"]` 等不同分组头结构在宿主更新后选择器未命中 | 补充多分支分组头回退匹配并保持原有折叠/拖拽能力 | `vendor/project-partitions/` |
| 8 | 左右侧边栏中文翻译突然消失（`hostI18n` 让权） | `hostLocalization: 'auto'` 下 `detectLayer2ChromeZh` 扫描到本插件 `#opp-*` / Ch18 注入文字以及 `gemini-neko-cockpit` 的中文卡片，误判宿主已被外部汉化而自我让权（`yielded: true`） | 将 `#opp-*`、`data-ag-vtabs-owned`、`gemini-neko-*`、`hagemi-pet-host` 加入排除清单并跳过扫描（注意：**严禁**把 `data-ag-vtabs-host/strip/body` 加入排除，否则会误屏蔽右侧栏宿主标签），默认档位改为 `'on'` | `vendor/host-i18n/host-i18n-runtime.js`、`src/config/schema.cjs` |
| 9 | 早期版左右侧栏「液态玻璃」看起来仍然是黑块、甚至与 Ch18 冲突 | 外层 `.agy-shell`（`rgb(14,14,17)`）和 `.agy-inset-shell`（`rgb(11,11,14)`）仍为实心黑底，`backdrop-filter` 无背景可透；同时 `:where()` 选择器优先级为 0 输给 `style.css`，且 `vtabs-strip` 发生嵌套双模糊 | 完整引入 `agy-wallpaper-prism` 12 区域玻璃体系：挂载 `#opp-glass-stage` + 高优先级（`html[data-opp-glass12="1"]:not(#_opp)`）镂空外壳 + `::before` 载体 + 解除 `[data-ag-vtabs-strip="1"]` 嵌套模糊 + 补充 `:has([data-has-browser-hole="true"])` 避让浏览器孔洞 | `src/glass/glass-12-engine.js`、`style.css` |
| 10 | 12 区域 `eco` 模式下单区调磨砂失效、浅深主题切换延迟、快速拖动滑块回弹 | `solidChrome` 分支把 `alpha=1` 压死了单区 `frosted` 覆盖；`detectThemeLight` 错把过时 `themeOverride` 排在 DOM `data-ag-cs-theme` 之前；180ms 防抖保存前遇到 `sync()` 会覆盖未落盘状态 | 允许显式 `frosted`/`crystal` 穿透 `glassSurfaces=false`；优先读取实时 DOM 主题属性；`sync()` 避让未 flush 防抖队列，并用 `patch-batch` 避免双重配置写入 | `src/glass/glass-12-engine.js`、`src/plus/prism-plus-client.js` |
| 11 | `install.bat` 导致 JSON 解析报错 / detached `spawn` 崩溃风险 | PowerShell 5.1 `Set-Content -Encoding UTF8` 默认写入 BOM 破坏严格 `JSON.parse`；RPC 中分离启动的子进程未挂 `.on('error')` | 改用 `UTF8Encoding($false)` 写无 BOM JSON 并通过环境变量 `SL_ROOT`/`SL_PROXY` 传参；为 `spawn` 挂载 `.on('error', () => {})` | `splash-launcher/install.bat`、`src/daemon/rpc-dispatcher.mjs` |
| 12 | 新建对话页（`.agy-home`）哈基米悬空在输入框上方 | `.surface-composer` 在 `.agy-home` 下同时包裹了顶部约 `40px` 的 `[data-testid="input-box-bottom-toolbar"]` 胶囊行和 `.surface-composer-card`，导致 `composerRect.top` 偏高 `40px` | `detectComposerBox()` 优先锚定 `.surface-composer` 内部的 `.surface-composer-card`（排除浮窗胶囊），窄屏下再向右微移避开工具栏按钮 | `src/plus/prism-plus-client.js` |
| 13 | 仅修改 `src/plus/*.js` 或 `src/glass/*.js` 后部署，运行中的守护进程未立刻热加载 | 守护进程的自重启检测 `computeCoreEsmSignature` 主要监听核心 `.mjs` 运行时漂移，纯前端脚本改动不会自动杀进程重编译内存缓存 | 修改前端后需执行一次守护进程替换启动（由新进程通过 `pidLock.claimOwnership()` 优雅接管并重编译全部通道）或重启 Antigravity | `src/daemon/update-storage-subsystem.mjs`、`src/daemon/pid-lock.mjs` |
| 14 | 右上角窗口控制区及右侧栏切换按钮出现实心黑块（`rgb(11, 11, 14)`） | 新版宿主将 `--shell-canvas: var(--sidebar) !important` 覆盖后，`[data-testid="window-controls-reserve"]` 与 `div:has(> [data-testid="toggle-aux-sidebar"])` 带有 `.bg-[var(--shell-canvas)]` 且顶层圆角容器 `[data-testid="custom-window-controls"]` 未镂空 | 12 区域玻璃引擎在 `glass-12-engine.js` 中重置 `--shell-canvas: transparent !important` 并将两者加入 `hollowTargets` | `src/glass/glass-12-engine.js` |
| 15 | 宿主升级移除 `[data-testid="title-menu-bar"]` 后顶部 `Obsidian+` 与天气胶囊不可见 | 新版 Antigravity 移除 `title-menu-bar` 并改用 `[data-testid="pane-titlebar-toolbar"]` 承载右侧操作按钮 | `anchorTitleButtons()` 将 `#opp-topbar-group` 挂载至 `[data-testid="pane-titlebar-toolbar"]` 左侧首子节点，并保留搜索栏与旧标题栏回退 | `src/plus/prism-plus-client.js` |
| 16 | 模型面板思考滑块显示为 `21×21px` 圆形且 `.ces-claude-canvas` 不可见 | `orch-crystal-panel.js` 对可调 Orchestrator 模型行打上了 `data-ag-orch-p="1"`，触发 `style.css` 旧规则将 `.ces-claude-canvas` 与 `.ces-knob-notch` 设为 `display: none !important` 并把 `.ces-knob` 强行改为圆球 | 移除 `useSP` 与 `data-ag-orch-p` 碰撞逻辑，将 `.dk-orch-btn` 独立放在 `.ces-ag-effort-row` 上方，滑块恢复 `28px`/`9px` 轨道与 `24×30px` 带缺口方圆滑块并启用首帧同步绘制 | `vendor/effort-slider/upstream-client.js`、`src/runtime/orch-crystal-panel.js`、`style.css` |
| 17 | 底栏胶囊出现在发送按钮最右侧，且带有边框、半透底色与 2×2 浮层网格 | `capsule-deck-client.js` 初期直接 `appendChild` 到 `.agy-composer-footer` 并沿用了卡片边框样式，且 `style.css` 强制 `margin-left:auto!important` | 改为挂载至 `.agy-composer-footer > div:first-child`（位于发送按钮左侧），全量采用 `agy-capsule` 无边框透明 ghost 胶囊与 `228px` 四列竖条明细网格 | `vendor/capsule-deck/capsule-deck-client.js`、`style.css` |
| 18 | 模型列表上方出现冗余 `Orchestrator Gemini 4 Neon High` 菜单行 | 面板顶部已有独立的 `✦ Orchestrator` 胶囊开关，原列表项在面板中部重复占行 | 通过 `style.css` `:has([data-testid="orchestrator-effort-bar"]:not([data-row-hidden="true"]))` 隐藏 `[data-testid="model-selector-orchestrator"]`，保留 DOM 供 React 状态与图标读取 | `style.css` |
| 19 | 部署后修改未生效，且实机依然运行旧前端代码 | `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\.bundle-cache\` 仍缓存旧表达式，或旧进程（`.daemon.pid`）未重启 | 仅停止 `.daemon.pid` 中的本插件进程（绝不误杀宿主或其它插件），删除 `.bundle-cache\` 目录，再后台重启 `sidecars/daemon/main.mjs` 触发干净重编注入 | `src/daemon/`、`sidecars/daemon/main.mjs` |
| 20 | 单测断言失败或 CDP 模拟 `.click()` 无法打开模型选择器 | `mountCapsuleDeck(cfg, opts)` 为双参签名且需 `location.pathname` 提取会话 UUID；模拟 DOM 的 `:not(...)` 前缀匹配需先于 `.class` 分支；Radix Trigger 在真实页面仅响应完整指针按下/抬起序列 | 单测按 `(cfg, { document, window })` 传参并补齐 `location.pathname`；CDP 自动化使用 `Input.dispatchMouseEvent`（`mousePressed` + `mouseReleased`）展开/收起面板 | `test/capsule-and-effort.test.mjs` |
| 21 | 精修样式被玻璃引擎 / `style.css` 覆盖 | `glass-12-engine.js` 与 `style.css` 存在高特异度 `!important` 规则且 `<style>` 插入顺序可能滞后 | 用 `html:not(#_oppR1):not(#_oppR2):not(#_oppR3)` 前缀提升 `#opp-refine-css` 特异度压过冲突规则，不靠插入顺序 | `src/plus/prism-plus-client.js` |
| 22 | 天气胶囊「今天 / 明天」标签文字在胶囊内偏下、与两侧文本不齐平 | Windows DirectWrite 下 `Inter` 与微软雅黑在 `10px / line-height: 1` 混排基线偏低 | `#opp-weather-btn .opp-w-day` 改用 `inline-flex; align-items: center; justify-content: center; height: 16px; padding: 0 6px 3px` | `src/plus/prism-plus-client.js` |
| 23 | 浮岛模式下右侧侧边栏按钮（`toggle-aux-sidebar`）与窗口最小化 / 还原 / 关闭不对齐，且右上角有突出暗盒、右边框穿过 `×` | `custom-window-controls` 在 `top: 0; right: 0` 叠加独立浮盒、`auxOuter` 与 `hdr` 存在 `1–1.5px` 垂直偏移、关闭态辅栏（`visibility: hidden`）仍保留 `8px` 分隔缝与 `2px` 边框 | 在 `#opp-refine-css` 中透明化窗口控制区并按 `--prism-workspace-pad` 对齐、`toggle-aux-sidebar` 容器微调 `padding-top: 6px`、隐藏态收起辅栏分隔缝与边框 | `src/plus/prism-plus-client.js` |

---

## 七、日常开发、测试、部署与 CDP 调试命令

> 注意：Windows PowerShell 5.1 环境下请使用 `;` 分隔命令，不要使用 `&&`；若从 GitHub 拉取文件受网络环境限制，请为 `curl.exe` 指定当前本地代理（例如 `-x http://127.0.0.1:7897`）。

### 7.1 常用命令速查

```powershell
# 1. 进入插件源码目录
Set-Location '<repo-root>'

# 2. 语法检查关键前端与后端文件
node --check src/glass/glass-12-engine.js; node --check src/plus/prism-plus-client.js; node --check src/daemon/rpc-dispatcher.mjs; node --check src/runtime/orch-crystal-panel.js; node --check vendor/effort-slider/upstream-client.js; node --check vendor/capsule-deck/capsule-deck-client.js

# 3. 运行全量单元测试（当前 6 个文件，40/40 通过）
npm test

# 4. 检查通道编译字节预算（重点关注 inlineDiff、omni、prismPlus 剩余空间！）
node -e "const cdp=require('./cdp.js'); const r=cdp.getChannelBudgetReport(cdp.createFreshInstallConfig(),{noDiskCache:true}); console.log(r.channels.map(c=>`${c.id}: ${c.bytes}/${c.budgetBytes} (${c.withinBudget})`).join('\n'));"

# 5. 若修改了 splash-launcher C# 源码，重新无音乐编译（需要 .NET Framework 4 x64）
cmd.exe /c splash-launcher\build.bat
.\splash-launcher\AntigravitySplashLauncher.exe --self-test

# 6. 同步部署到 %USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus
node tools/install-plugin.cjs --install

# 7. 清缓存并仅重启本插件守护进程，使最新前端与样式立即重注入
$p='%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus'; if(Test-Path "$p\.daemon.pid"){ $id=(Get-Content "$p\.daemon.pid" -Raw|ConvertFrom-Json).pid; if($id){ Stop-Process -Id $id -Force -ErrorAction SilentlyContinue } }; Remove-Item "$p\.bundle-cache" -Recurse -Force -ErrorAction SilentlyContinue; Start-Process -WindowStyle Hidden -WorkingDirectory $p node -ArgumentList 'sidecars/daemon/main.mjs'
```

### 7.2 实时 CDP 快速体检片段

读取 `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\daemon.log` 中最新的 `activePort=<端口>` 后，可用下述脚本检查核心运行态（例如替换 `<PORT>`）：

```powershell
node -e "
const http = require('http');
http.get('http://127.0.0.1:<PORT>/json', (res) => {
  let b = ''; res.on('data', d => b += d);
  res.on('end', () => {
    const main = JSON.parse(b).find(p => p.type === 'page' && String(p.title || '').includes('Antigravity'));
    const ws = new WebSocket(main.webSocketDebuggerUrl);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: '({ prismPlusHash: window.__agPrismPlus?.__prismCodeHash, glass12: window.__agPrismGlass12?.getState?.()?.preset, hostI18n: window.__agPrismHostI18n?.getStatus?.(), capsule: window.__agPrismTelemetry?.getStatus?.(), hasSpark: Boolean(window.__agPrismSparkEffort?.paintSparkSlider), shellBg: getComputedStyle(document.querySelector(\".agy-shell\")).backgroundColor })' } }));
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) { console.log(JSON.stringify(m.result?.result?.value, null, 2)); ws.close(); process.exit(0); } };
  });
});
"
```

### 7.3 后续扩展开发特别提醒

1. **通道体积预算预警**：当前 `inlineDiff`（`56,217 / 57,344 B`）与 `omni`（`77,777 / 81,920 B`）余量较紧，`prismPlus`（`Ch25`）当前为 `221,427 / 245,760 B`。大幅扩展功能前请先运行预算检查，必要时在 [registry.cjs](src/channels/registry.cjs) 调整对应通道上限。
2. **单元测试虚拟 DOM 限制**：[prism-plus-client-ui.test.mjs](test/prism-plus-client-ui.test.mjs) 中的 `MiniElement.matches()` 仅支持单选择器（`#id`、`.class`、`[attr="val"]`、`tag`）；[capsule-and-effort.test.mjs](test/capsule-and-effort.test.mjs) 的 `createMiniDom()` 仅支持轻量复合选择器。编写 DOM 查询时优先分步查询或使用 `.closest()`/`.querySelector()`，以兼顾真实浏览器与单测可靠性。

### 7.4 近期版本变更摘要

- **`v2.3.0`**：全面完成四路巡检与全量修复（112 项根仓测试 + 13 项工作台安全测试全绿）：
  - **移除思维链翻译并清理残留**：彻底删除 Ch5 思维链翻译模块、`__agPrismThoughtBridge` 与死 CSS/同步代码，修复守护进程 `disposeAll()` 崩溃并补齐 `CORE_ESM_SCAN_SUBDIRS` 与 Ch26/27/28 关停契约；
  - **一键 `/compact` 免二次确认**：兼容 Lexical 序列化节点与 `role="option"` 子节点点击、`[data-testid="send-button"]` 轮询解锁，保留草稿/运行态/防纯文本直发守卫；
  - **安全与工作台加固**：统一工作台与 Omni 敏感清单复用 `sensitive-path-rules.json`（拦截 `-plus-` 前缀及凭据文件），封堵 Better Sidebar `?root=` 静默越界注册（返回 `403`），修复 `sendOmniRpc` 与兜底 RPC `id` 覆盖、Windows 反斜杠路径、`#L` 横幅及 `pymupdf` 导入警告；
  - **宿主汉化精度与稳定性**：40 条非日期未锚定正则补齐边界并限制二段重扫防路径/命令误翻，修复 `Message from` 括号拼接、`Created`/`Updated` 与新增工作动词及反向还原，根治 `_scObs` 48 上限泄漏与自唤醒；
  - **视觉、交互与多桌宠精修**：消除右侧栏展开顶栏玻璃劈穿与过渡黑带/徽章裁切、统一全局 `z-index` 阶梯（设置弹窗开窗压暗含外部 Hagemi 在内的全部桌宠）、修复 Orchestrator 开关双向回弹与默认分区创建入口、补全书签中文操作栏与快捷键防冲突、升级推理滑条滚轮/键盘/中文等级显示、修复底部模型选择器裁切与亮色主题对比度。
- **`v2.2.2`**：升级文件链接跳转为**自动展开右侧辅助栏并直达「文件工作台」**（无标签时自动从插件/新建菜单打开）；并优化全链路速度：点击即刻并行展开 + 共享 `id` 通过定向 `postMessage` 直传当前会话 iframe 调用新增的 `POST /api/resolve-open`（绕开 `~440~920ms` 串行 RPC 阻塞），禁止隐藏后台 iframe 抢消费 `open-queue.json`，冷启动改为非阻塞并发刷新目录树。
- **`v2.2.1`**：修复 `host-i18n` 在 `Message from <name> (<code>)` 拆分节点下的语序错位；补齐 `Editing` / `Reading` / `Writing` 等 14 条进行时步骤动词模板与 `tool-step-verbs.js` 多语言映射；为 `[data-testid="artifact-row"]` 增加用户内容边界保护，避免产物标题被误翻；本地化 `project-partitions` 侧栏相对时间单位（`分钟` / `小时` / `天`，保留旧字符串参数兼容）。
