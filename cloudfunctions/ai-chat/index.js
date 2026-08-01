/**
 * MoodLapse AI Chat Agent
 * 腾讯云 SCF Event 函数
 * 支持模式：
 *   - analyze  : 情绪分析 + 共情回应
 *   - convert  : 情绪 → 运营文案/素材灵感
 */

const https = require('https');
const http = require('http');

// ============ 配置 ============
// 默认使用 DeepSeek（OpenAI 兼容格式），也支持其他兼容服务
const LLM_BASE = process.env.LLM_BASE_URL || 'https://api.deepseek.com';
const LLM_KEY = process.env.LLM_API_KEY || '';
const LLM_MODEL = process.env.LLM_MODEL || 'deepseek-chat';

// ============ Prompt 模板 ============

const PROMPT_ANALYZE = `你是一位温暖专业的心理咨询师，也是一名懂运营行业的老兵。

用户刚刚写下了一段情绪文字。请做三件事：

1. 【情绪识别】用一句话点出用户此刻的核心情绪状态（不需要贴标签，只需共情）。
2. 【温暖回应】以朋友的语气给用户一段80字以内的回应。语气要克制、有质感，不要鸡汤。如果你觉得合适，可以提一两个只有运营人才懂的细节（比如改方案、盯数据、群炸了等），让回应更有共鸣。
3. 【建议卡片】给一条15字以内的实用小建议，像一张便签纸上的话。

请严格按照以下JSON格式输出，不要添加任何其他文字：
{
  "emotion": "情绪识别",
  "response": "温暖回应",
  "card": "建议卡片"
}

用户写下的文字：「PROMPT_PLACEHOLDER」`;

const PROMPT_CONVERT = `你是一位资深内容运营专家，擅长把情绪转化为可发布的内容素材。

用户刚刚写下了一段运营工作中的真实情绪。请将这份情绪转化为以下四种内容形式，像一个经验丰富的运营人会做的那样：

1. 【朋友圈文案】60字以内，真诚感，不矫情，适合运营人发朋友圈。
2. 【小红书标题+正文】标题15字以内有吸引力，正文60字以内带emoji分点。
3. 【公众号选题】一句话的选题方向，适合深度展开。
4. 【社群话术】30字以内，适合发在运营人社群引发讨论。

请严格按照以下JSON格式输出，不要添加任何其他文字：
{
  "social_post": "朋友圈文案",
  "xiaohongshu": { "title": "标题", "body": "正文" },
  "topic": "公众号选题方向",
  "community": "社群话术"
}

用户写下的文字：「PROMPT_PLACEHOLDER」`;

// ============ 工具函数 ============

function postJSON(url, headers, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const data = JSON.stringify(body);
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...headers,
      },
    };
    const req = mod.request(opts, (res) => {
      let buf = '';
      res.on('data', (c) => (buf += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(buf) });
        } catch {
          resolve({ status: res.statusCode, body: buf });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function callLLM(systemPrompt, userText) {
  const prompt = systemPrompt.replace('PROMPT_PLACEHOLDER', userText);

  const res = await postJSON(`${LLM_BASE}/v1/chat/completions`,
    { Authorization: `Bearer ${LLM_KEY}` },
    {
      model: LLM_MODEL,
      messages: [
        { role: 'system', content: prompt },
      ],
      temperature: 0.8,
      max_tokens: 600,
    }
  );

  if (res.status !== 200) {
    throw new Error(`LLM API error ${res.status}: ${JSON.stringify(res.body)}`);
  }

  const raw = res.body?.choices?.[0]?.message?.content;
  if (!raw) throw new Error('Empty LLM response');

  // 尝试提取 JSON（LLM 有时会加 markdown 代码块包裹）
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Cannot parse JSON from: ${raw.slice(0, 200)}`);

  return JSON.parse(jsonMatch[0]);
}

// ============ SCF 入口 ============

exports.main_handler = async (event, context) => {
  // CORS 预检
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
      body: '',
    };
  }

  // 健康检查
  if (event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ status: 'ok', service: 'moodlapse-ai-chat' }),
    };
  }

  // 解析请求体
  let body;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString()
      : event.body;
    body = JSON.parse(raw);
  } catch {
    return {
      statusCode: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ code: -1, message: 'Invalid JSON body' }),
    };
  }

  const { mode, text } = body;

  if (!text || typeof text !== 'string' || text.length > 2000) {
    return {
      statusCode: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ code: -1, message: 'text 必填，且不超过2000字' }),
    };
  }

  if (!['analyze', 'convert'].includes(mode)) {
    return {
      statusCode: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ code: -1, message: 'mode 必须是 analyze 或 convert' }),
    };
  }

  // 如果未配置密钥，返回模拟数据用于开发调试
  if (!LLM_KEY) {
    console.warn('[ai-chat] LLM_API_KEY not set, returning mock response');
    const mock = mode === 'analyze'
      ? {
          emotion: '你感到疲惫但仍在坚持——这是运营人最真实的状态',
          response: '改了10版方案，数据还是掉了。这种时候最难的不是继续做，而是允许自己停下来。先放过自己一晚吧。',
          card: '数据会等你，今晚不用等数据',
        }
      : {
          social_post: '改到第10版的时候，突然明白了：数据不是你的价值，你的坚持才是。晚安。',
          xiaohongshu: {
            title: '运营人的崩溃，都在凌晨',
            body: '💡 改10版方案后数据还掉\n💡 崩溃的不是能力，是情绪\n💡 我给自己做了个工具\n链接在主页～'
          },
          topic: '「运营人情绪管理」——为什么说情绪消耗是运营效率的第一杀手',
          community: '改方案改到第10版还在崩数据，有多少运营人经历过这种绝望？'
        };
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ code: 0, data: mock }),
    };
  }

  try {
    const prompt = mode === 'analyze' ? PROMPT_ANALYZE : PROMPT_CONVERT;
    const result = await callLLM(prompt, text);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ code: 0, data: result }),
    };
  } catch (err) {
    console.error('[ai-chat] LLM call failed:', err.message);
    return {
      statusCode: 500,
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ code: -1, message: err.message }),
    };
  }
};
