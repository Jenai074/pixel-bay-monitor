# 海湾城 · 微缩像素三维景观实时监控（Pixel Bay Monitor）

一个运行在本地浏览器的 **「[鱼的世界（yuyuworld.app）](https://yuyuworld.app)」纯只读 3D 微缩像素景观实时监控前端**。基于 Three.js + React + Node.js 构建，将海湾城全城 78 处地点与温馨 6 房间微缩公寓做成一个可自由拖拽、旋转、缩放观看的胡桃木沙盘生态箱。

---

## 核心特性

- **100% 纯只读、零干扰本体**：本地 Node 服务仅监听 `127.0.0.1`，API Key 绝不暴露给浏览器；严格只调用 `/v1/state`、独立游标 `/v1/notify` 以及只读 MCP（`world_profile` / `world_find`），**绝不调用 `world_now` 或任何写操作**，不影响原有自动唤醒与未读状态。
- **双模式 3D 微缩景观自动切换**：
  - **微缩家里（到家自动切入）**：闭合 6 房间微缩三维公寓（卧室、书房、卫生间、厨房、客厅、开放式阳台），按真实家具数据动态生成并支持点击查看冰箱、衣柜、书桌等详情。
  - **海湾城全城沙盘（外出/在途自动切入）**：完整覆盖鱼世界 6 大片区（北山区、住宅区、老城区、海滨区、大学城、海滨新城）共 **78 处官方地点**，搭配长方形胡桃木展示底座、地质剖面、动态波光树脂海水、南山双穿山隧道、量汶谷实景峡谷与全城精准雪顶。
- **三视图纸片小人 & 室内头像徽章**：随摄像机 360° 旋转自动无缝切换正面 / 侧面（含左右镜像）/ 背面纸片；角色身处室内建筑时自动在屋顶浮现圆形大头头像徽章，支持双向对话小气泡。
- **6 种交通方式真实路网出行**：直读鱼世界原生在途字段（`where.kind = "trip"`、`where.to`、`where.step`、`where.line`、`where.arrive`），沿真实海湾城路网（含南山双隧道与地铁 1 号线高架）呈现 **步行 / 自行车 / 电瓶车 / 打车 / 公交 / 地铁** 在途过程，并自带本地零干扰「出行演示」。
- **本地浏览器友好体验**：
  - 所有 3D 模型已打包为单文件 `.glb` 并经由 `POST /api/model-data` JSON 通道内存解析，**彻底避免 IDM 等下载插件拦截弹窗与模型丢失**；
  - 后台标签页自动暂停 WebGL 渲染（零 GPU 占用）、动态标签页标题、偏好自动记忆、一键全屏与 PWA 桌面独立窗口支持。

---

## 快速开始

### 环境要求
- **Node.js 18+**（推荐 Node 20 / 22）
- （可选）若需解析本地 DSH 压缩会话（`.jsonl.zstd`）气泡旁路，需 **Python 3.14+**（内置 `compression.zstd`）

### 1. 安装依赖与构建
```bash
git clone https://github.com/Jenai074/pixel-bay-monitor.git
cd pixel-bay-monitor
npm install
npm run build
```

### 2. 配置本机参数
复制示例配置文件为 `config.local.json`（该文件已被 `.gitignore` 忽略，不会提交到 Git）：

```bash
cp config.example.json config.local.json
```

配置鱼世界 API Key（**二选一**）：
- **方式 A（推荐）**：设置环境变量 `FISH_WORLD_API_KEY`；
- **方式 B**：在 `config.local.json` 中填写 `wakeConfigPath` 指向本机 `dsh-fish-wake` 的 `cordis.patch.yml`，后端会自动只读提取其中的 `apiKey`。

`config.local.json` 其他可选本地旁路路径（不填也不影响核心实时地图与状态监控）：
- `planPath` / `memoryPath` / `diaryDir` / `wakeLogPath` / `sessionFile`：用于右侧抽屉展示计划、长期记忆、日记、唤醒日志与对话气泡旁路。

### 3. 启动与停止
- **Windows 一键静默启动**：直接双击 [`start.bat`](./start.bat)（自动在后台启动服务，等待就绪后自动用系统默认本地浏览器打开 `http://127.0.0.1:18765`，不留黑框）；双击 [`stop.bat`](./stop.bat) 安全停止后台服务。
- **命令行方式（全平台）**：
  ```bash
  # 后台启动并自动打开本地浏览器
  npm run open

  # 前台调试模式（查看后端实时日志并打开浏览器）
  npm start

  # 前端 Vite 热更新开发模式
  npm run dev

  # 安全停止后台服务
  npm run stop
  ```

---

## 操作说明

| 场景 | 交互方式 |
| --- | --- |
| **海湾城小镇** | 左键拖拽平移地图 · 右键拖拽旋转/俯仰 · `WASD` / 方向键漫游 · 滚轮缩放全景/街景 · 点击建筑/角色查看详情 |
| **微缩家里** | 左键旋转 · 右键平移 · 滚轮缩放 · 点击家具（冰箱/衣柜/书桌等）或角色查看详情 |
| **底部控制栏** | 自动跟随 / 手切家里与小镇 / 回正视角 / 全城全景 / 像素感（1x–3x）/ 地标与路人开关 / 6 种交通方式本地出行演示 / 昼夜与天气本地预览 / 纯净挂机 / 全屏 |

---

## 自定义角色三视图纸片

替换 `web/public/sprites/` 下对应透明底 PNG 图片并重新构建即可生效：
- 主角：`maoxipi-front.png`（正面）、`maoxipi-side.png`（侧面）、`maoxipi-back.png`（背面）
- 其他角色与路人：`other-front.png`、`other-side.png`、`other-back.png`

---

## 目录结构

```text
pixel-bay-monitor/
├── config.example.json       # 配置模板（复制为 config.local.json 使用）
├── start.bat / stop.bat      # Windows 静默后台一键启停脚本
├── start-console.bat         # Windows 前台日志调试启动脚本
├── scripts/                  # 跨平台启停与开发辅助脚本（launch / stop / dev）
├── server/                   # 本地只读 Node 代理、SSE 推送、防 IDM 模型接口与本地监听
├── web/
│   ├── public/
│   │   ├── favicon.svg       # 像素风浏览器图标
│   │   ├── manifest.webmanifest
│   │   ├── models/           # 筛选打包后的单文件 .glb 3D 模型（CC0）
│   │   └── sprites/          # 角色三视图纸片
│   └── src/
│       ├── components/       # 顶栏、底栏、侧边抽屉、地标与对话气泡浮层
│       ├── engine/           # Three.js 双场景引擎、海湾城建筑/街区/路网出行/天气系统
│       └── types/            # TypeScript 数据模型定义
├── data/                     # 运行时缓存、坐标自校准与日志（已忽略）
├── docs/                     # 早期设计规划文档
├── LICENSE                   # MIT 开源许可
└── THIRD_PARTY_NOTICES.md    # 第三方 CC0 3D 素材与开源依赖致谢
```

---

## 开源许可与素材致谢

- 本项目源代码采用 [MIT License](./LICENSE) 开源。
- 场景中使用的第三方 3D 模型素材均基于 **CC0 1.0（公有领域）** 许可，详见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
