# MoodLapse · 运营人的情绪工作台

> 5 分钟清空情绪垃圾，AI 转化为可用的内容灵感。一个人就能造出来的运营提效工具。

---

## 这是什么

MoodLapse 是为运营人打造的情绪管理 + AI 灵感释放工具。写下你此刻的情绪，它会化作粒子消散，并通过 AI 为你生成一张独一无二的视觉内容——治愈自己也产出素材，一举两得。

- **写** — 写下此刻感受，释放工作压力与创意焦虑
- **散** — Canvas 粒子爆破动画，文字在声光中溶解，象征清空重启
- **创** — AI 将情绪文字转化为疗愈插画，可直接用于社交运营素材
- **海** — 匿名共鸣社区，找到同样在深夜加班的同行

## 运营场景

| 痛点 | 解法 |
|------|------|
| 活动上线前焦虑、数据压力大，影响决策质量 | 5 分钟情绪清空仪式，快速恢复判断力 |
| 内容创意枯竭，不知道发什么 | 情绪→AI 插画，情绪本身变成素材灵感 |
| 一个人扛多个项目，心理孤立 | 匿名共鸣海，知道你不是一个人在战斗 |

## 体验

> PWA，打开即用，可添加到手机主屏幕

[https://vasuki-123-d0gwpzr37e2d36806-1461176470.tcloudbaseapp.com/](https://vasuki-123-d0gwpzr37e2d36806-1461176470.tcloudbaseapp.com/)

## 截图

<img src="assets/screenshot-1.png" width="240" /> <img src="assets/screenshot-2.png" width="240" />

## 特性

- 情绪标签自动感知 / 手动选择（平静 / 焦虑 / 愤怒 / 难过 / 开心 / 疲惫）
- Canvas 粒子消散引擎 + 电影级 Web Audio 音效（4 种自然声景）
- 流体沙盒模式（长按凝聚、拖拽涡流、双击消散）
- 3D 情绪星空（180 颗粒子星座，拖拽巡游，滚轮缩放）
- AI 疗愈图生成（情绪文字 → 即梦文生图），可作为运营推广素材
- 分享海报卡片（3 种皮肤 / html2canvas 截图 / Web Share API）
- 星河共鸣海（匿名社区，CloudBase 数据持久化）
- PWA 离线可用，Service Worker 缓存策略

## 技术栈

| 层 | 技术 |
|------|------|
| 前端 | HTML5 / CSS3 / Vanilla JS |
| 样式 | Tailwind CSS + 自定义莫兰迪色系 |
| 动画 | Canvas 2D + Web Audio API |
| 后端 | 腾讯云 CloudBase（云函数 SCF + 云托管 CloudRun） |
| 数据库 | CloudBase NoSQL |
| AI | 火山引擎即梦 API |
| PWA | Service Worker + Web App Manifest |

## 本地运行

直接打开 `index.html`，或用任意静态服务器：

```bash
npx serve .
```

## 部署

项目已部署于腾讯云 CloudBase 静态托管，配套云函数处理 AI 图片生成和共鸣海数据。

```
cloudfunctions/    # 腾讯云 SCF 云函数
cloudrun/          # CloudRun 云托管
```

## 许可

MIT
