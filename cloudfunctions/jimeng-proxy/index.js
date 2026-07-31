'use strict';

const crypto = require('crypto');
const https = require('https');

const VOLC_AK = process.env.VOLC_ACCESS_KEY;
const VOLC_SK = process.env.VOLC_SECRET_KEY;
const SERVICE = 'visual';
const REGION  = 'cn-north-1';
const HOST    = 'visual.volcengineapi.com';
const API_VER = '2022-08-31';
const REQ_KEY = 'jimeng_t2i_v40';
const IMG_WIDTH = 720, IMG_HEIGHT = 1280;
const POLL_MS = 1500, POLL_MAX = 60;

const corsH = {
  'Content-Type':'application/json;charset=utf-8',
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'Content-Type',
  'Access-Control-Allow-Methods':'POST,OPTIONS'
};

function sha256Hex(d){return crypto.createHash('sha256').update(d,'utf8').digest('hex');}
function hmac256(k,d){return crypto.createHmac('sha256',k).update(d,'utf8').digest();}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

function parseBody(e){
  if(!e.body)return{};
  try{
    if(e.isBase64Encoded)return JSON.parse(Buffer.from(e.body,'base64').toString('utf8'));
    return typeof e.body==='string'?JSON.parse(e.body):e.body;
  }catch(_){return{};}
}

function volcSign(method,query,payload){
  const n=new Date(),xd=n.toISOString().replace(/\.\d{3}Z$/,'Z');
  const ds=xd.slice(0,10).replace(/-/g,'');
  const ph=sha256Hex(payload);
  const ch=`content-type:application/json\nhost:${HOST}\nx-date:${xd}\n`;
  const sh='content-type;host;x-date';
  const cr=[method,'/',query,ch,sh,ph].join('\n');
  const cs=`${ds}/${REGION}/${SERVICE}/request`;
  const sts=['HMAC-SHA256',xd,cs,sha256Hex(cr)].join('\n');
  const kd=hmac256(VOLC_SK,ds),kr=hmac256(kd,REGION);
  const ks=hmac256(kr,SERVICE),ksi=hmac256(ks,'request');
  const sig=hmac256(ksi,sts).toString('hex');
  return{authorization:`HMAC-SHA256 Credential=${VOLC_AK}/${cs}, SignedHeaders=${sh}, Signature=${sig}`,xDate:xd};
}

function httpsPost(path,payload,ext={}){
  return new Promise((resolve,reject)=>{
    const body=JSON.stringify(payload),url=new URL(`https://${HOST}${path}`);
    const req=https.request({hostname:url.hostname,port:443,path:url.pathname+url.search,method:'POST',
      headers:{'Content-Type':'application/json',Host:HOST,...ext,'Content-Length':Buffer.byteLength(body)},timeout:15000},res=>{
      let d='';res.on('data',c=>d+=c);res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(d)})}catch(_){resolve({status:res.statusCode,body:d})}});
    });
    req.on('error',reject);req.on('timeout',()=>{req.destroy();reject(new Error('Timeout'))});
    req.write(body);req.end();
  });
}

async function submitTask(prompt){
  const q=`Action=CVProcess&Version=${API_VER}`;
  const p={req_key:REQ_KEY,prompt,width:IMG_WIDTH,height:IMG_HEIGHT,return_url:true};
  const{auth,xd}=volcSign('POST',q,JSON.stringify(p));
  const{status,body}=await httpsPost(`/?${q}`,p,{'X-Date':xd,Authorization:auth});
  if(status!==200||!body||body.ResponseMetadata?.Error)throw new Error('提交任务失败: '+(body?.ResponseMetadata?.Error?.Message||`HTTP ${status}`));
  const tid=body.Result?.task_id||body.data?.task_id||body.task_id;
  if(!tid)throw new Error('未获取到任务ID');
  console.log('[task]',tid);return tid;
}

async function pollTask(taskId){
  const q=`Action=CVGetResult&Version=${API_VER}`;
  for(let i=0;i<POLL_MAX;i++){
    await sleep(POLL_MS);
    const{auth,xd}=volcSign('POST',q,JSON.stringify({req_key:REQ_KEY,task_id:taskId}));
    const{status,body}=await httpsPost(`/?${q}`,{req_key:REQ_KEY,task_id:taskId},{'X-Date':xd,Authorization:auth});
    if(status!==200)throw new Error('查询状态失败: HTTP '+status);
    const st=body.Result?.status||body.data?.status||body.status;
    console.log('[poll]',i+1,st);
    if(st==='SUCCESS'||st==='done'||st==='succeeded'){
      const url=body.Result?.image_url||body.Result?.data?.image_url||body.data?.image_url||body.image_url||(Array.isArray(body.Result?.image_urls)?body.Result.image_urls[0]:null)||(Array.isArray(body.data?.image_urls)?body.data.image_urls[0]:null);
      if(!url)throw new Error('成功但无图片URL');
      return url;
    }
    if(st==='FAILED'||st==='failed'||st==='error')throw new Error('生成失败: '+(body.Result?.message||body.data?.message||'未知'));
  }
  throw new Error('生成超时');
}

function buildPrompt(t){return `疗愈风插画，温暖柔和渐变色调，梦幻光影氛围，画面表达"${t}"的意境，极简构图留白美学柔焦效果治愈系，宫崎骏与新海诚风格融合，软光低饱和度，竖版构图高画质4k`;}

exports.main_handler = async (event) => {
  if(event.httpMethod==='OPTIONS')return{statusCode:200,headers:corsH,body:''};
  if(event.httpMethod==='GET')return{statusCode:200,headers:corsH,body:JSON.stringify({status:'ok'})};
  if(event.httpMethod!=='POST')return{statusCode:405,headers:corsH,body:JSON.stringify({code:-1,message:'仅支持POST'})};
  try{
    const b=parseBody(event),t=(b.userText||'').trim();
    if(!t)return{statusCode:400,headers:corsH,body:JSON.stringify({code:-1,message:'请输入内容'})};
    if(t.length>500)return{statusCode:400,headers:corsH,body:JSON.stringify({code:-1,message:'内容过长'})};
    const prompt=buildPrompt(t);console.log('[prompt]',prompt);
    const tid=await submitTask(prompt);const url=await pollTask(tid);
    return{statusCode:200,headers:corsH,body:JSON.stringify({code:0,data:{imageUrl:url}})};
  }catch(err){
    console.error('[err]',err.message);
    return{statusCode:500,headers:corsH,body:JSON.stringify({code:-1,message:err.message})};
  }
};
