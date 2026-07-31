'use strict';

const crypto = require('crypto');
const https = require('https');

// ============================================================
//  火山引擎凭证 —— 通过 SCF 环境变量注入
// ============================================================
const VOLC_AK = process.env.VOLC_ACCESS_KEY;
const VOLC_SK = process.env.VOLC_SECRET_KEY;

// ============================================================
//  火山引擎视觉智能 API 常量
// ============================================================
const SERVICE = 'visual';
const REGION  = 'cn-north-1';
const HOST    = 'visual.volcengineapi.com';
const API_VER = '2022-08-31';
const REQ_KEY = 'jimeng_t2i_v40';

const IMG_WIDTH  = 720;
const IMG_HEIGHT = 1280;

const POLL_INTERVAL_MS = 1500;
const POLL_MAX_RETRIES  = 60;

// ============================================================
//  CORS 公共头
// ============================================================
const corsHeaders = {
  'Content-Type':                 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ============================================================
//  工具函数
// ============================================================
function sha256Hex(data) {
  return crypto.createHash('sha256').update(data, 'utf8').digest('hex');
}

function hmac256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================================
//  解析 event.body（兼容 isBase64Encoded、string、object）
// ============================================================
function parseBody(event) {
  if (!event.body) return {};
  try {
    if (event.isBase64Encoded) {
      return JSON.parse(Buffer.from(event.body, 'base64').toString('utf8'));
    }
    return typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
  } catch (_) {
    return {};
  }
}

// ============================================================
//  火山引擎签名 V4
// ============================================================
function volcSign(method, query, payload) {
  const now       = new Date();
  const xDate     = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const dateShort = xDate.slice(0, 10).replace(/-/g, '');

  const payloadHash = sha256Hex(payload);

  const canonicalHeaders = `content-type:application/json\nhost:${HOST}\nx-date:${xDate}\n`;
  const signedHeaders    = 'content-type;host;x-date';
  const canonicalReq = [
    method, '/', query, canonicalHeaders, signedHeaders, payloadHash,
  ].join('\n');

  const credentialScope = `${dateShort}/${REGION}/${SERVICE}/request`;
  const stringToSign = [
    'HMAC-SHA256', xDate, credentialScope, sha256Hex(canonicalReq),
  ].join('\n');

  const kDate    = hmac256(VOLC_SK, dateShort);
  const kRegion  = hmac256(kDate,  REGION);
  const kService = hmac256(kRegion, SERVICE);
  const kSigning = hmac256(kService, 'request');
  const signature = hmac256(kSigning, stringToSign).toString('hex');

  const authorization = `HMAC-SHA256 Credential=${VOLC_AK}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { authorization, xDate };
}

// ============================================================
//  HTTPS POST
// ============================================================
function httpsPost(path, payload, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const url  = new URL(`https://${HOST}${path}`);

    const options = {
      hostname: url.hostname,
      port:     443,
      path:     url.pathname + url.search,
      method:   'POST',
      headers:  {
        'Content-Type': 'application/json',
        'Host':         HOST,
        ...extraHeaders,
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 15000,
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch (_) { resolve({ status: res.statusCode, body: data }); }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
    req.write(body);
    req.end();
  });
}

// ============================================================
//  提交图片生成任务
// ============================================================
async function submitTask(prompt) {
  const query   = `Action=CVProcess&Version=${API_VER}`;
  const payload = {
    req_key: REQ_KEY,
    prompt,
    width:   IMG_WIDTH,
    height:  IMG_HEIGHT,
    return_url: true,
  };

  const { authorization, xDate } = volcSign('POST', query, JSON.stringify(payload));
  const { status, body } = await httpsPost(`/?${query}`, payload, {
    'X-Date':        xDate,
    'Authorization': authorization,
  });

  if (status !== 200 || !body || body.ResponseMetadata?.Error) {
    const errMsg = body?.ResponseMetadata?.Error?.Message || `HTTP ${status}`;
    throw new Error(`提交任务失败: ${errMsg}`);
  }

  const taskId = body.Result?.task_id
              || body.data?.task_id
              || body.task_id;

  if (!taskId) {
    throw new Error(`未获取到任务 ID: ${JSON.stringify(body)}`);
  }

  console.log(`[submitTask] task_id = ${taskId}`);
  return taskId;
}

// ============================================================
//  轮询任务结果
// ============================================================
async function pollTask(taskId) {
  const query   = `Action=CVGetResult&Version=${API_VER}`;
  const payload = { req_key: REQ_KEY, task_id: taskId };

  for (let i = 0; i < POLL_MAX_RETRIES; i++) {
    await sleep(POLL_INTERVAL_MS);

    const { authorization, xDate } = volcSign('POST', query, JSON.stringify(payload));
    const { status, body } = await httpsPost(`/?${query}`, payload, {
      'X-Date':        xDate,
      'Authorization': authorization,
    });

    if (status !== 200) {
      throw new Error(`查询任务状态失败: HTTP ${status}`);
    }

    const taskStatus = body.Result?.status
                    || body.data?.status
                    || body.status;

    console.log(`[pollTask] attempt ${i + 1}, status = ${taskStatus}`);

    if (taskStatus === 'SUCCESS' || taskStatus === 'done' || taskStatus === 'succeeded') {
      const imageUrl = body.Result?.image_url
                    || body.Result?.data?.image_url
                    || body.data?.image_url
                    || body.image_url
                    || (Array.isArray(body.Result?.image_urls) ? body.Result.image_urls[0] : null)
                    || (Array.isArray(body.data?.image_urls) ? body.data.image_urls[0] : null);

      if (!imageUrl) throw new Error(`任务成功但未提取到图片 URL`);
      console.log(`[pollTask] SUCCESS, image_url = ${imageUrl}`);
      return imageUrl;
    }

    if (taskStatus === 'FAILED' || taskStatus === 'failed' || taskStatus === 'error') {
      const errMsg = body.Result?.message || body.data?.message || '未知错误';
      throw new Error(`图片生成失败: ${errMsg}`);
    }
  }

  throw new Error('图片生成超时，请稍后重试');
}

// ============================================================
//  构建治愈系插画提示词
// ============================================================
function buildPrompt(userText) {
  return [
    '疗愈风插画，温暖柔和的渐变色调，梦幻光影氛围，',
    `画面表达"${userText}"的意境，`,
    '极简构图，留白美学，柔焦效果，治愈系，',
    '宫崎骏与新海诚风格融合，软光，低饱和度，',
    '竖版构图，高画质，4k',
  ].join('');
}

// ============================================================
//  核心处理逻辑（Event 模式）
// ============================================================
async function handleRequest(bodyObj) {
  const userText = (bodyObj.userText || '').trim();

  if (!userText) {
    return { code: -1, message: '请输入内容' };
  }

  if (userText.length > 500) {
    return { code: -1, message: '内容过长，请控制在 500 字以内' };
  }

  const prompt   = buildPrompt(userText);
  console.log(`[handle] prompt = ${prompt}`);

  const taskId   = await submitTask(prompt);
  const imageUrl = await pollTask(taskId);

  return { code: 0, data: { imageUrl } };
}

// ============================================================
//  SCF Event 入口函数
// ============================================================
exports.main_handler = async (event, context) => {
  // OPTIONS 预检
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers:    corsHeaders,
      body:       '',
    };
  }

  // GET 健康检查
  if (event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      headers:    corsHeaders,
      body:       JSON.stringify({ status: 'ok', service: 'moodlapse-jimeng' }),
    };
  }

  // POST 处理
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers:    corsHeaders,
      body:       JSON.stringify({ code: -1, message: '仅支持 POST 请求' }),
    };
  }

  try {
    const bodyObj = parseBody(event);
    const result  = await handleRequest(bodyObj);

    return {
      statusCode: result.code === 0 ? 200 : 400,
      headers:    corsHeaders,
      body:       JSON.stringify(result),
    };
  } catch (err) {
    console.error('[main] error:', err.message);
    return {
      statusCode: 500,
      headers:    corsHeaders,
      body:       JSON.stringify({
        code: -1,
        message: err.message || '服务异常，请稍后重试',
      }),
    };
  }
};
