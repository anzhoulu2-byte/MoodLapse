# MoodLapse · 情绪留白

> 写下情绪，让它随风而去。在这片匿名海洋中，每一粒微光都是一段心事。

---

## 这是什么

MoodLapse 是一个极简的情绪疗愈工具。写下你此刻的情绪，它会化作粒子消散，留下一颗星辰——所有用户消散后的情绪会匿名汇入一片共鸣海，你不再孤身一人。

- **写** — 输入任何情绪文字，最长 140 字
- **散** — 触发粒子爆破动画，文字在声光中溶解
- **藏** — 消散后生成情绪气泡，可保存为海报卡片，或 AI 生成疗愈插画
- **海** — 所有人的匿名情绪星尘汇成共鸣海，可以给别人送一缕清风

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
- AI 疗愈图生成（情绪文字 → 即梦文生图）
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
