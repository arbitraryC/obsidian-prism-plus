<div align="center">
  <img src="assets/logo.svg" width="56" height="56" alt="Obsidian Prism Plus Logo" />
  <h1>Obsidian Prism Plus</h1>
  <p>
    <strong>Deep Space Obsidian 光学主题 · 12 区域液态玻璃 · Capsule 上下文遥测 · 星芒散落推理滑条 · 中文全量本地化</strong>
  </p>
  <p>
    <code>v2.2.2</code> · <code>GPL-3.0-only</code> · <code>Node.js &gt;= 22.0.0</code> · <strong>Zero-ASAR 零宿主侵入</strong>
  </p>
</div>

---

## 核心特性

- **深空黑曜与界面精修**：深空青蓝黑曜（Deep Space Obsidian）与配对浅色主题，搭配主页/对话背景光场、棱镜边缘高光及 `#opp-refine-css` 界面精修层（左侧栏分组/会话行、顶栏分段胶囊、对话气泡与输入框、设置弹窗统一重塑）。
- **12 区域液态玻璃体系**：内置 5 大场景预设（`crisp` / `crystal` / `islands` / `focus` / `eco`）、4 种侧栏列表样式与 12 区域独立 9 维光学精调面板，外层容器镂空并通过 `::before` 折射载体渲染。
- **顶栏一体化胶囊**：在顶栏集成 `Obsidian+` 控制台入口与 Open-Meteo 天气胶囊，支持自定义城市与「今天 / 明天」预报一键切换。
- **底栏 Capsule 遥测、Git 分支、一键压缩与星芒推理滑条**：通过 Node 内置 `node:sqlite` 只读解析会话数据库，提供上下文占比 / 4 列分项明细 / 缓存命中与报错等待提醒胶囊，以及**当前会话 Git 分支胶囊**（支持游离 HEAD / Worktree 识别与一键复制分支/目录，非 Git 目录自动隐藏）；底栏提供 `⚡ 压缩` 按钮与浮层双动作；全模型支持「星芒散落」推理滑条与 `✦ Orchestrator` 交互开关。
- **右侧栏文件工作台（Better Sidebar Sidecar）**：内建第二个原生 Sidecar（`obsidian-prism-plus/workspace_sidebar`），作为统一文件检视台提供工作区文件树、`git status` 中文路径监控、带行号在线代码编辑与 `#L10-L20` 行号跳转高亮、离线 Markdown / KaTeX / Mermaid / SVG / HTML / CSV 预览、`.ttf/.otf/.woff/.woff2` 字体样本预览，以及修复 Windows UTF-8 编码并支持老版 `.xls` 的 PDF / Office（`.docx`/`.xlsx`/`.xlsm`/`.xls`/`.pptx`）/ 科研图像预览。
- **左右侧边栏增强与 Antigravity v2.43.0 兼容**：左侧栏支持 `已置顶 → 项目文件夹名称 → 非项目对话` 三级自动分组、单外层引导线项目分区目录树及卸载防竞态；右侧辅助面板提供垂直标签条与最大化 `no-drag` 可点修复。
- **宿主本地化与思维链翻译**：面向宿主主界面、Swarm 协作面板与 Electron 原生右键菜单（React Fiber 捕获替换）提供 `zh-CN` 增量汉化，并可选开启思维链/标题/工具摘要翻译引擎。
- **Omni 轻量桥接与行内 Diff**：Ch2 已瘦身为超轻量桥接层（`~29 KB`），负责将聊天 `file://`/路径、`button[title]` 链接、高亮裸路径、React Fiber 不支持文件面板与右键菜单统一路由至右侧「文件工作台」，保留聊天内原位 Mermaid `⤢` 放大预览与对话流中的行内 Diff 卡片。
- **全新精简设置控制台（`Alt+Shift+T`）**：重组为「外观与动效 · 工作区增强 · 液态玻璃 · 翻译与天气 · 伴侣桌宠」五大均衡页签，去除全部内部 `Chxx` 编号与重复条目，低频底栏阈值与破界启动器改为折叠抽屉，三只伴侣桌宠集中统一管理。
- **对话书签与悬浮抽屉（`Alt+B`）**：支持消息、产物卡片、侧栏文档与划词 4 入口收藏，提供 5 色标签备注、抗长历史滚动漂移定位、引用回填及 Markdown / JSON 导出。
- **伴侣挂件与模型分类**：内置贴合输入框的嵌入式哈基米宠物（4 套皮肤）、右下角悬浮猫娘挂件（`Ch26`）、106 款 720p 透明动画 Gemini 娘桌宠（`Ch28`，默认与哈基米/猫娘独立共存），以及原生模型面板 `Gemini | 其他模型` 双标签分类。
- **静默版破界启动器（`splash-launcher/`）**：无音频版原生 x64 WPF 60fps 启动器，默认透传 `--remote-debugging-port=0` 保障 CDP 调试通道挂载。

---

## 环境要求

- **Antigravity 桌面端**（启动参数需包含 `--remote-debugging-port=0`）
- **Node.js `>= 22.0.0`**（用于 Sidecar 守护进程、`node:sqlite` 只读解析与单测）
- **Zero-ASAR 安全承诺**：所有界面、样式与交互增强均通过 Sidecar + Chrome DevTools Protocol (CDP) 注入，**不修改**宿主 `app.asar`。

---

## 安装方式

### 方式一：通过 GitHub URL 安装（推荐）
在 Antigravity 插件管理 / **AGY Market** 中直接粘贴本仓库的 GitHub URL 即可安装并启用。

### 方式二：克隆仓库一键部署
```powershell
git clone https://github.com/arbitraryC/obsidian-prism-plus.git
cd obsidian-prism-plus
npm run install:plugin
```
`npm run install:plugin`（即 `node tools/install-plugin.cjs --install`）会自动将插件及 `sidecars/workspace_sidebar/node_modules` 离线前端包部署至 `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus`，非破坏性保留既有用户配置，并在宿主 `config.json` 中启用本插件。

> **可选高级预览依赖（PDF / Office / 科研图像）**：如首次克隆未安装侧边栏前端包或需要 PDF/Office/TIFF 预览，可分别执行：
> ```powershell
> cd sidecars\workspace_sidebar
> npm install --omit=dev
> python -m pip install -r requirements.txt
> ```

> **可选 106 动作 720p Gemini 娘全量动画包（~356 MB，独立于 Git）**：
> ```powershell
> node tools/install-gemini-pet-pack.cjs
> ```
> 默认解压至 `%USERPROFILE%\.gemini\config\plugins\obsidian-prism-plus\assets\gemini-pet\`，后续 `npm run install:plugin` 会保留已下载的动画与偏好（`gemini-pet-prefs.json`）。

---

## 常用快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `Alt + Shift + T` | 打开 / 关闭 `Obsidian+` 五页签控制台设置弹窗 |
| `Alt + B` | 打开 / 收起对话书签悬浮抽屉 |

---

## 开发与维护

```powershell
# 运行全量单元测试（Node 内置 test runner）
npm test

# 检查各注入通道编译体积与预算
node -e "const cdp=require('./cdp.js'); const r=cdp.getChannelBudgetReport(cdp.createFreshInstallConfig(),{noDiskCache:true}); console.log(r.channels.map(c=>c.id+': '+c.bytes+'/'+c.budgetBytes+' ('+c.withinBudget+')').join('\n'));"
```

更多模块架构、14 条注入通道清单、RPC 接口、配置字段及 CDP 排查命令请查阅 [PLUGIN_HANDBOOK.md](PLUGIN_HANDBOOK.md)。

---

## 开源协议与上游致谢

本项目基于 **[GNU General Public License v3.0 only (`GPL-3.0-only`)](LICENSE)** 开源。

本项目整合与改编自以下开源项目（完整署名与模块明细见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)）：
1. **RMvdesi/obsidian-prism** (`GPL-3.0-only`)
2. **yuhaojie217/antigravity-community-kit** (`MIT`)
3. **agy-thought-translator**（本地原版控制台与天气胶囊方案）
4. **azwosile/agy-wallpaper-prism** (`MIT`)
5. **alicedonk81-cmyk/antigravity-splash-launcher** (`MIT`)
6. **Lumidarin/agy-capsule** (`MIT`)
7. **LNPANDY/agy-bookmarks** (`MIT`)
8. **Leo-luxy/agy-better-sidebar** (`MIT`, adapted from `omdsh-dev/DSH-better-sidebar`)
9. **antigravity-hakimi-theme**（一键 `/compact` 交互灵感）
10. **Chenxuan-Xie/antigravity-gemini-pet** (`MIT`)
