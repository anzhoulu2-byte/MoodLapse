'use strict';
const crypto = require('crypto'), https = require('https'), http = require('http');

const AK = process.env.VOLC_ACCESS_KEY, SK = process.env.VOLC_SECRET_KEY;
const SVC = 'cv', REGION = 'cn-north-1', HOST = 'visual.volcengineapi.com';
const API_VER = '2022-08-31', REQ_KEY = 'jimeng_t2i_v40';
const W = 720, H = 1280;
const POLL_MS = 1500, POLL_MAX = 60;

const CORSH = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function sha256(d) { return crypto.createHash('sha256').update(d, 'utf8').digest('hex'); }
function hmac(k, d) { return crypto.createHmac('sha256', k).update(d, 'utf8').digest(); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function pad(n) { return ((n < 10) ? '0' : '') + n; }

// 获取当前 UTC 时间，格式化为火山引擎需要的 YYYYMMDDTHHMMSSZ 和 YYYYMMDD
function getVolcTime() {
  var d = new Date();
  var ds = '' + d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
  var xd = ds + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  return { dateStamp: ds, xDate: xd };
}

function sign(method, query, payload) {
  var dt = getVolcTime();
  var xd = dt.xDate, ds = dt.dateStamp;
  var ph = sha256(payload);
  var ch = 'content-type:application/json\nhost:' + HOST + '\nx-date:' + xd + '\n';
  var sh = 'content-type;host;x-date';
  var cr = [method, '/', query, ch, sh, ph].join('\n');
  var cs = ds + '/' + REGION + '/' + SVC + '/request';
  var ss = ['HMAC-SHA256', xd, cs, sha256(cr)].join('\n');
  var kd = hmac(SK, ds), kr = hmac(kd, REGION);
  var ks = hmac(kr, SVC), ksi = hmac(ks, 'request');
  var sig = hmac(ksi, ss).toString('hex');
  return { auth: 'HMAC-SHA256 Credential=' + AK + '/' + cs + ', SignedHeaders=' + sh + ', Signature=' + sig, xDate: xd };
}

function hpost(path, payload, ext) {
  ext = ext || {};
  return new Promise(function (resolve, reject) {
    var body = JSON.stringify(payload), u = new URL('https://' + HOST + path);
    var h = { 'Content-Type': 'application/json', 'Host': HOST };
    Object.keys(ext).forEach(function (k) { h[k] = ext[k]; });
    h['Content-Length'] = Buffer.byteLength(body);
    var req = https.request({ hostname: u.hostname, port: 443, path: u.pathname + u.search, method: 'POST', headers: h, timeout: 15000 }, function (res) {
      var d = '';
      res.on('data', function (c) { d += c; });
      res.on('end', function () {
        try { resolve({ status: res.statusCode, body: JSON.parse(d) }); }
        catch (_) { resolve({ status: res.statusCode, body: d }); }
      });
    });
    req.on('error', reject);
    req.on('timeout', function () { req.destroy(); reject(new Error('Timeout')); });
    req.write(body); req.end();
  });
}

async function submitTask(prompt) {
  var q = 'Action=CVProcess&Version=' + API_VER;
  var p = { req_key: REQ_KEY, prompt: prompt, width: W, height: H, return_url: true };
  var sig = sign('POST', q, JSON.stringify(p));
  var r = await hpost('/?' + q, p, { 'X-Date': sig.xDate, 'Authorization': sig.auth });
  if (r.status !== 200 || !r.body || (r.body.ResponseMetadata && r.body.ResponseMetadata.Error))
    throw new Error('Submit(' + r.status + '): ' + JSON.stringify(r.body).slice(0, 500));
  var tid = (r.body.Result && r.body.Result.task_id) || (r.body.data && r.body.data.task_id) || r.body.task_id;
  if (!tid) throw new Error('No task ID');
  console.log('task_id=' + tid); return tid;
}

async function pollTask(tid) {
  var q = 'Action=CVGetResult&Version=' + API_VER, p = { req_key: REQ_KEY, task_id: tid };
  for (var i = 0; i < POLL_MAX; i++) {
    await sleep(POLL_MS);
    var sig = sign('POST', q, JSON.stringify(p));
    var r = await hpost('/?' + q, p, { 'X-Date': sig.xDate, 'Authorization': sig.auth });
    if (r.status !== 200) throw new Error('Poll HTTP ' + r.status);
    var st = (r.body.Result && r.body.Result.status) || (r.body.data && r.body.data.status) || r.body.status;
    console.log('poll ' + (i + 1) + ': ' + st);
    if (st === 'SUCCESS' || st === 'done' || st === 'succeeded') {
      var url = (r.body.Result && r.body.Result.image_url) || (r.body.data && r.body.data.image_url) || r.body.image_url;
      if (!url) throw new Error('No image URL');
      return url;
    }
    if (st === 'FAILED' || st === 'failed' || st === 'error') throw new Error('Gen failed');
  }
  throw new Error('Poll timeout');
}

function buildPrompt(txt) {
  return '疗愈风插画，温暖柔和渐变色调，梦幻光影氛围，画面表达"' + txt + '"的意境，极简构图留白美学柔焦效果治愈系，宫崎骏与新海诚风格融合，软光低饱和度，竖版构图高画质4k';
}

var server = http.createServer(async function (req, res) {
  for (var k in CORSH) res.setHeader(k, CORSH[k]);
  if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
  if (req.method === 'GET') { res.writeHead(200); res.end(JSON.stringify({ status: 'ok', service: 'heal-api' })); return; }
  if (req.method !== 'POST') { res.writeHead(405); res.end(JSON.stringify({ code: -1, message: 'POST only' })); return; }
  var raw = '';
  req.on('data', function (c) { raw += c; });
  req.on('end', async function () {
    try {
      var body = JSON.parse(raw || '{}');
      var userText = (body.userText || '').trim();
      if (!userText) { res.writeHead(400); res.end(JSON.stringify({ code: -1, message: 'Please input text' })); return; }
      if (userText.length > 500) { res.writeHead(400); res.end(JSON.stringify({ code: -1, message: 'Text too long (max 500)' })); return; }
      var prompt = buildPrompt(userText);
      console.log('prompt=' + prompt);
      var tid = await submitTask(prompt);
      var url = await pollTask(tid);
      res.writeHead(200); res.end(JSON.stringify({ code: 0, data: { imageUrl: url } }));
    } catch (err) {
      console.error('error=' + err.message);
      res.writeHead(500); res.end(JSON.stringify({ code: -1, message: err.message }));
    }
  });
});

var PORT = process.env.PORT || 9000;
server.listen(PORT, function () { console.log('heal-api on :' + PORT); });
