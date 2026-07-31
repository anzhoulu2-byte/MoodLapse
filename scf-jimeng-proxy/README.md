# MoodLapse · 即梦 AI 图片生成 云函数代理

## 架构说明

```
App 前端                     腾讯云 SCF                 火山引擎即梦 API
┌──────────┐    POST /      ┌──────────────┐   CVProcess   ┌─────────────┐
│ MoodLapse │ ─────────────>│ Node.js 云函数 │ ────────────>│ doubao-      │
│  客户端   │<───────────── │ 安全代理层    │<──────────── │ seedream-4-0 │
└──────────┘   imageUrl     └──────────────┘  CVGetResult  └─────────────┘
```

## 部署步骤

### 1. 准备火山引擎凭证

在火山引擎控制台获取 AccessKey 和 SecretKey。

### 2. 腾讯云 SCF 部署

- **运行环境**：Node.js 18.15 或更高
- **执行方法**：`index.main_handler`
- **超时时间**：建议设置为 **120 秒**（轮询最多约 90 秒）
- **内存**：128 MB 即可

### 3. 配置环境变量

在 SCF 函数配置中设置：

| 变量名              | 值                   |
|---------------------|----------------------|
| `VOLC_ACCESS_KEY`   | 你的火山引擎 AK       |
| `VOLC_SECRET_KEY`   | 你的火山引擎 SK       |

### 4. 绑定 API 网关触发器

创建 API 网关触发器，获取公网访问 URL。

## 前端调用示例

```javascript
fetch('https://your-scf-url.apigw.tencentcs.com/release/jimeng', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ userText: '我放下了某些执念' })
})
  .then(res => res.json())
  .then(data => {
    // data.code === 0 → data.data.imageUrl
    console.log('生成图片:', data.data.imageUrl);
  });
```

## 请求 / 响应规范

**请求：**
```json
{
  "userText": "用户的情绪文字，最长 500 字"
}
```

**成功响应：**
```json
{
  "code": 0,
  "data": {
    "imageUrl": "https://volcengine-output/xxx.png"
  }
}
```

**失败响应：**
```json
{
  "code": -1,
  "message": "错误描述"
}
```

## 提示词工程

函数内置将用户情绪文本转换为疗愈风 AI 插画提示词的逻辑：
- 温暖柔和渐变色调 + 梦幻光影
- 极简构图 + 留白美学
- 宫崎骏 × 新海诚风格融合
- 720×1280 竖版输出
