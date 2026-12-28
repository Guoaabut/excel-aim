# Excel Aim Trainer (FPS Sixshot)

一款伪装成 **Microsoft Excel (Office 365)** 界面的 **FPS 6目标（Sixshot）练枪桌面端**，基于 **Tauri v2 + React + TypeScript + HTML5 Canvas 2D** 构建。

## 核心特性

- **三套办公表格伪装主题一键切换**：支持 **Microsoft Excel (Office 365)**、**WPS 表格** 与 **飞书电子表格** 三种高度还原的顶栏、Ribbon、配色与标签外观，练枪参数全部隐藏在顶部工具栏与选项弹窗中。
- **四张工作表布局**：
  - `散点分布图`：左侧业务数据表 + 右侧高刷 Canvas 2D 散点图，6 个数据点即为 Sixshot 目标。
  - `异常单元格核对`：高密度财务数字网格，6 个带条件格式高亮与红色批注三角的单元格即为目标。
  - `Q4预算汇总`（老板键默认页）：逼真的 20 行经营预算表，支持双击直接编辑并自动重算合计，支持导入本地 CSV 作为替身表格。
  - `数据透视分析`：本地持久化保存训练记录，以 KPI 汇总卡片 + 双轴 SVG 趋势折线图 + 可排序明细表呈现，支持导出 UTF-8 CSV。
- **双瞄准模式 & 原生灵敏度**：
  - 默认 **FPS 锁鼠模式**（Pointer Lock，默认 **原生系统 1:1 灵敏度**，可自由微调倍率，亦内置 Valorant / CS2 / Apex / Overwatch 2 与 `cm/360°` 双向换算）。
  - 支持一键切换 **2D 直点模式**（不锁定光标）。
- **防穿帮机制**：
  - 任意时刻按 `Esc` 立即解锁鼠标并秒切至 `Q4预算汇总`；
  - 支持窗口失焦（`Alt+Tab`）自动静默切回假报表；
  - 默认隐蔽细线准星且完全静音，按需切换自定义 FPS 准星与轻声反馈音。

## 快捷操作

- 点击首个目标：自动开始 60 秒计分（支持切换为无限热身）
- `R`：快速重开当前轮次
- `Esc`：老板键，立即退出锁鼠并切换至假报表

## 本地开发与构建

> 环境要求：Node.js 18+、Rust 工具链（Tauri v2）。Windows PowerShell 若拦截 `npm.ps1` 请使用 `npm.cmd`。

```bash
# 安装依赖
npm install

# 浏览器预览前端
npm run dev

# 启动 Tauri 桌面客户端（开发模式）
npm run tauri dev

# 构建发布版桌面端 (.exe / .msi / NSIS 安装包)
npm run tauri build
```
