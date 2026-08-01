# AI Chat Agent - 部署说明

## 功能

- `mode=analyze`: 情绪分析 + 共情回应
- `mode=convert`: 情绪 → 运营文案/素材转化

## 部署步骤

### 1. 在 CloudBase 控制台创建云函数

- 函数名: `ai-chat`
- 运行时: Node.js 18+
- 触发方式: HTTP 触发器（API 网关）

### 2. 设置环境变量

| 变量 | 必填 | 说明 |
|------|------|------|
| `LLM_API_KEY` | 是 | DeepSeek / 通义千问等 OpenAI 兼容格式的 API Key |
| `LLM_BASE_URL` | 否 | 默认 `https://api.deepseek.com`，可换成其他兼容服务 |
| `LLM_MODEL` | 否 | 默认 `deepseek-chat` |

### 3. 上传代码

将 `index.js` 和 `scf_bootstrap` 打包上传。

### 4. 获取函数 URL

部署后获取 HTTP 触发 URL，替换 `index.html` 中的 `AI_CHAT_API` 常量：

```js
const AI_CHAT_API = 'https://<your-domain>/ai-chat';
```

### 5. 未配置 API Key

如果未配置 `LLM_API_KEY`，函数会返回预设的模拟数据用于前端联调，不会报错。
