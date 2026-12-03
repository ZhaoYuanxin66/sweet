<div align="center">
  <img src="public/icons/icon-512.png" alt="Sweet App Icon" width="128" style="border-radius: 28px;" />
  <h1>Sweet · 异地恋专属小屋</h1>
  <p><strong>跨越山海的双人私密手账与日常记录 PWA 桌面应用</strong></p>
  <p>
    <strong>简体中文</strong> · <a href="README_EN.md">English</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Version-v1.1.1-E07A5F?style=flat-square" alt="Version" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Hono-Dual--Mode-E36002?style=flat-square" alt="Hono" />
    <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare" />
    <img src="https://img.shields.io/badge/PWA-iOS%20%26%20Android-81B29A?style=flat-square" alt="PWA" />
  </p>
</div>

---

**Sweet** 是一款专为异地恋情侣打造的温暖奶油手账风渐进式桌面应用（PWA）。无需交纳苹果开发者年费，也无需受限于个人小程序审核，在 **iPhone（Safari 添加至主屏幕）**、**安卓手机** 与 **桌面浏览器** 之间均可全屏运行、实时同步，兼具「异地日常陪伴」与「重逢自由拼贴手账」两大核心体验。

## 实机运行预览

> 以下截图均采用脱敏演示数据在手机竖屏视口下实机截取。

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/01-home.png" alt="小屋首页" width="100%" /><br />
      <sub><strong>① 小屋首页</strong><br />倒计时 · GPS 双城天气距离 · 戳一戳</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/02-daily.png" alt="日常碎碎念" width="100%" /><br />
      <sub><strong>② 日常碎碎念</strong><br />多图压缩 · 跨端语音纸条 · 双向评论</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/03-reunion-view.png" alt="重逢手账翻阅" width="100%" /><br />
      <sub><strong>③ 重逢手账（翻阅态）</strong><br />3:4 锁比例画册 · 左右丝滑翻页</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/04-reunion-edit.png" alt="重逢手账布置" width="100%" /><br />
      <sub><strong>④ 重逢手账（布置态）</strong><br />自由拖拽缩放旋转 · 拍立得/胶带/底纹</sub>
    </td>
  </tr>
</table>

## 核心功能亮点

### 1. 小屋首页 · 跨城陪伴感
- **时光纪念与重逢联动**：实时展示「在一起第 N 天」；设定下次见面日时倒数剩余天数，未设或过期时自动联动最近一次见面日期显示「距离上次见面 X 天」。
- **双城 GPS 实时天气与距离**：打开即自动获取双方定位、解析中文城市名并拉取实时天气与直线公里数；当两人相距小于 `1 km` 时，自动点亮「✨ 终于在同一片天空下 · 奔现重逢中 ✨」彩蛋。
- **此刻状态 & 想你戳一戳**：支持一键切换或自定义状态气泡，以及轻巧的「戳一戳」互动与 Web Push 系统弹窗提醒。

### 2. 日常碎碎念 · 随手记录烟火气
- **双层压缩传图**：支持一次上传多张手机照片（兼容 iPhone HEIC 格式），前端自动生成轻巧秒开预览图与高清珍藏大图，点击灯箱即可保存原图。
- **跨端语音小纸条**：自动探测 `audio/mp4` 并提供 16kHz 单声道 WAV 兜底，确保安卓与 iPhone 双向录音、双向无障碍播放。
- **双向回应**：支持快捷贴表情与时间轴评论回复。

### 3. 重逢见面 · 自由剪贴手账画布
- **二级结构**：一级为历次见面主题纪念册目录，二级为横向 `scroll-snap` 左右翻阅的多页画册。
- **跨机型零跑版**：画布严格锁定 `3:4` 比例，所有图层位置、宽度、旋转角与字号均采用画布百分比归一化存储，在安卓、iPhone 与电脑大屏上排版分毫不差。
- **防误触双模式与精致工具箱**：默认「翻阅模式」防手滑误碰；点击「布置本页」即可自由添加照片（拍立得白边/圆角/邮票边/无边框）、文字（可选无底框或便签/荧光/胶囊底框、自由改字色字号）、和纸胶带与手账贴纸，切换 5 种手账纸底纹，并支持一键拍立得自动排布。

### 4. 双人心愿单 · 极简治愈清单
- **奶油手账心愿纸**：随时写下想一起完成的小事，自动标注记录者；顶部进度条实时统计实现比例，点击勾选触发温柔打勾划线与小爱心庆祝动效，并自动记录实现日期。

### 5. 私密安全与双栖零维护架构
- **恋爱暗号门锁**：服务端以 SHA-256 校验访问暗号，首次进门点选头像记住本机身份；支持 IndexedDB 本地优先秒开缓存与一键打包下载 `.zip` 全量备份（含数据库 JSON 与全部照片语音）。
- **双栖可移植后端**：基于 Hono + 统一存储适配层，本地与轻量云主机直接运行于 **Node.js 24 内置 `node:sqlite`**（零 C++ 编译依赖），云端可零改动部署至 **Cloudflare Workers + D1 + R2**（免费额度托管）。

## 快速开始

环境要求：Node.js `>= 22.5`（推荐 `24+`）。

```bash
# 1. 安装依赖
npm install

# 2. 构建前端生产包
npm run build

# 3. 启动本地服务（默认监听 http://localhost:5200）
npm run start
```

Windows 用户也可直接双击根目录的 `启动Sweet小屋.bat` 自动启动并打开浏览器。首次启动默认恋爱暗号为 `520`，可在右上角「小屋设置」中随时修改。

## 项目文档

- [docs/01-需求与产品策划案.md](docs/01-需求与产品策划案.md)：全周期功能规格、交互规则、二期路线图与数据库全表字典
- [docs/02-版本更新日志.md](docs/02-版本更新日志.md)：语义化版本演进台账与涉及核心文件清单
- [docs/03-使用与上线手册.md](docs/03-使用与上线手册.md)：本地试玩、iPhone/安卓桌面安装、Cloudflare 免费上线及云主机迁移指南

## 隐私与开源声明

本仓库仅包含应用源代码、脱敏示例截图与文档。所有本地照片、语音、SQLite 数据库（`data/`）及私有部署配置（`wrangler.local.toml`、`.env*`）均已通过 `.gitignore` 严格排除。
