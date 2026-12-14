# GlassTodo

> 一款拥有 **Apple Liquid Glass（苹果液态玻璃）** 质感的 Windows 11 桌面任务清单小组件。  
> An **Apple Liquid Glass** styled desktop task & weekly planner widget for Windows 11.

<p align="center">
  <img src="docs/preview.png" alt="GlassTodo Preview" width="320" />
</p>

---

## 核心特性 / Features

- **苹果液态玻璃视觉（Apple Liquid Glass）**
  - 实时读取当前 Windows 壁纸并按窗口屏幕坐标像素级对齐折射模糊，**失焦永不变实心灰**、拖动缩放零卡顿。
  - 24px 苹果连续大圆角与同心内圆角体系、1px 镜面高光描边，默认「浅色清透水晶玻璃」，内置一键切换「深色烟熏玻璃」与实时磨砂浓度滑块。
- **「今日 | 本周」分段切换与自动顺延**
  - **今日视图**：聚焦当天清单；未完成任务次日（含挂机跨零点 `00:00`）自动顺延至今日并带微弱「顺延」角标，保留原始计划日期；支持弹性打勾划掉动画、双击行内编辑、拖拽排序、琥珀色重要星标、可折叠已完成分组，以及删除后 4 秒内一键撤销。
  - **本周视图**：实时统计本周整体完成进度，提供周一至周日 7 天交互日历条 + **本周待办池**，支持将本周目标一键推入「今日」。
- **顺手的桌面形态与收纳体验**
  - **迷你玻璃胶囊条**：点右上角胶囊图标一键折叠成 `216×46` 全圆角进度胶囊（显示进度环与 `今日 X/Y`），单击秒展开，按住可自由拖动。
  - **贴在桌面层 / 悬浮置顶一键切换**：通过 Win32 (`koffi` + `user32.dll`) 绑定桌面宿主（兼容 Windows 11 24H2/25H2），支持抵抗 `Win+D` 最小化、不占任务栏与 `Alt+Tab`。
  - **效率集成**：8 向无边框自由调尺寸、锁定位置防误拖、系统托盘菜单、全局快捷键 `Alt+T` 唤出/收起、开机自动启动与本地原子 JSON 持久化（`%APPDATA%\glass-todo\`）。

---

## 快速下载使用 / Quick Start (Windows x64)

1. 前往 [Releases 页面](https://github.com/1993500614-bot/glass-todo/releases) 下载最新的 `GlassTodo-v1.0.0-windows-x64.zip`。
2. 解压到任意目录（无需管理员权限），双击运行 `GlassTodo.exe`。
3. 常用操作：
   - **全局快捷键**：`Alt + T`（隐藏时唤出聚焦输入框，已聚焦时一键收起成胶囊）
   - **折叠胶囊**：点击右上角胶囊图标（单击胶囊任意处秒展开）
   - **桌面层 / 置顶切换**：点击右上角显示器/图钉图标
   - **外观与偏好**：点击右上角齿轮，切换浅色清透 / 深色烟熏、调节磨砂浓度、锁定位置或开关开机自启

---

## 本地开发与构建 / Development

环境要求：Node.js 20+、`pnpm`、Windows 10/11 (x64)

```bash
# 安装依赖
pnpm install

# 运行单元测试（每日顺延、周联动、排序与原子存储）
pnpm run test

# 类型检查、生成图标并构建前后端
pnpm run build

# 打包 Windows 免安装目录 (release/win-unpacked/GlassTodo.exe)
pnpm run pack
```

---

## 技术栈 / Tech Stack

- **Desktop & Win32**：Electron 35 + `koffi` (`user32.dll` 桌面宿主绑定与层级管理)
- **Frontend**：React 19 + TypeScript + Vite 6 + 原生 CSS 液态玻璃视觉体系
- **Testing**：Vitest（纯逻辑 + 原子持久化与损坏恢复单测）
- **Packaging**：`electron-builder` + 纯 Node 无依赖 PNG/ICO 图标生成脚本

---

## 目录结构 / Project Structure

```text
glass-todo/
├── scripts/
│   ├── build-electron.mjs    # esbuild 打包主进程与 preload
│   └── generate-icons.mjs    # 生成苹果风玻璃图标 (.ico / .png)
├── src/
│   ├── main/
│   │   ├── main.ts           # 窗口、胶囊态、托盘、快捷键与 IPC
│   │   ├── win32Desktop.ts   # koffi Win32 桌面层嵌入与置顶切换
│   │   ├── wallpaper.ts      # Windows 壁纸读取、监听与自定义协议
│   │   └── store.ts          # 原子 JSON 持久化与零点自动顺延
│   ├── preload/
│   │   └── preload.ts        # Context-isolated IPC 桥接
│   ├── shared/
│   │   ├── types.ts          # 共享类型与 IPC 契约
│   │   └── taskLogic.ts      # 每日顺延、周视图联动与排序纯逻辑
│   └── renderer/
│       ├── styles/glass.css  # Apple Liquid Glass 设计系统
│       └── components/       # LiquidGlassShell / MiniPillView / TodayView / WeekView 等
└── tests/                    # Vitest 单元测试
```

---

## License

[MIT](./LICENSE)
