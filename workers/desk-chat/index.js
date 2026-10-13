import {handleChatRequest} from '../../scripts/chat-service.mjs';
import {DATA_PATHS, handleDeskDataRequest} from './desk-data.js';

const PATHS=new Set(['/api/desk-chat','/api/desk-chat/status',...DATA_PATHS]);
export function allowedOrigin(origin,env) {
  if(!origin)return false;
  if(String(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean).includes(origin))return true;
  // Only the isolated preview Worker enables deployment-specific Pages URLs.
  const host=env.PREVIEW_SITE_HOST;
  if(!host)return false;
  try {
    const url=new URL(origin),suffix=`.${host}`;
    return url.origin===origin&&url.protocol==='https:'&&!url.port&&url.hostname.endsWith(suffix)
      &&/^[a-z0-9-]+$/.test(url.hostname.slice(0,-suffix.length));
  }catch{return false;}
}
function reply(body,status,headers={}) {
  return Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});
}
export function createWorker({dataHandler=handleDeskDataRequest}={}) { return {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(!PATHS.has(url.pathname))return reply({error:'not_found'},404);
    const origin=request.headers.get('Origin');
    // Browser requests must originate from an explicitly configured website.
    // A same-origin worker request is also allowed. CORS is not authentication.
    if(origin&&origin!==url.origin&&!allowedOrigin(origin,env))return reply({error:'origin_not_allowed'},403);
    const cors={
      ...(origin?{'Access-Control-Allow-Origin':origin}:{}),
      'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600',
      'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',
    };
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(DATA_PATHS.has(url.pathname)) {
      try {
        const response=await dataHandler(request),headers=new Headers(response.headers);
        for(const [key,value]of Object.entries(cors))if(key!=='Cache-Control'||!headers.has(key))headers.set(key,value);
        headers.set('Access-Control-Expose-Headers','Retry-After, X-Desk-Cache');
        return new Response(response.body,{status:response.status,headers});
      }catch{return reply({error:'data_unavailable'},503,cors);}
    }
    if(request.method==='POST'){
      if(url.pathname!=='/api/desk-chat')return reply({error:'method_not_allowed'},405,cors);
      // Cloudflare's binding survives isolate restarts; counters are per location.
      try {
        if(env.CHAT_RATE_LIMITER){
          const result=await env.CHAT_RATE_LIMITER.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});
          if(!result.success)return reply({error:'rate_limited',message:'聊得有点快，请稍后再试。'},429,{...cors,'Retry-After':'60'});
        }
      }catch{return reply({error:'temporarily_unavailable'},503,cors);}
    }
    try {
      const response=await handleChatRequest(request,{env,clientId:request.headers.get('CF-Connecting-IP')||'unknown',
        allowedOrigins:origin&&allowedOrigin(origin,env)?[origin]:String(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean)});
      const headers=new Headers(response.headers);
      for(const [key,value]of Object.entries(cors))if(key!=='Cache-Control'||!headers.has(key))headers.set(key,value);
      return new Response(response.body,{status:response.status,headers});
    }catch{return reply({error:'chat_unavailable',message:'AI 暂时无法连接，请稍后再试。'},503,cors);}
  },
}; }
export default createWorker();
