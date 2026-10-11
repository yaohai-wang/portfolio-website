import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {allowedOrigin} from '../workers/desk-chat/index.js';

test('preview permits only one-label HTTPS deployment URLs for its own Pages project',async()=>{
  const env={PREVIEW_SITE_HOST:'yaohai-portfolio.pages.dev'};
  for(const origin of ['https://dev.yaohai-portfolio.pages.dev','https://8ab34cd.yaohai-portfolio.pages.dev']) {
    assert.equal(allowedOrigin(origin,env),true);
    const response=await worker.fetch(new Request('https://api.example/api/desk-chat',{method:'OPTIONS',headers:{Origin:origin}}),env);
    assert.equal(response.status,204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin);
  }
  for(const origin of ['https://yaohai-portfolio.pages.dev','http://dev.yaohai-portfolio.pages.dev',
    'https://dev.yaohai-portfolio.pages.dev.evil.example','https://evil.example',
    'https://x.y.yaohai-portfolio.pages.dev','https://dev.yaohai-portfolio.pages.dev:8080']) {
    assert.equal(allowedOrigin(origin,env),false);
  }
  assert.equal(allowedOrigin('https://dev.yaohai-portfolio.pages.dev',{}),false);
});

test('Worker blocks unlisted browser origins before invoking AI',async()=>{
  let called=false;
  const response=await worker.fetch(new Request('https://kai.example/api/desk-chat',{
    method:'POST',headers:{Origin:'https://unrelated.example','Content-Type':'application/json'},body:'{}',
  }),{AI:{run(){called=true;}},ALLOWED_ORIGINS:'https://portfolio.example'});
  assert.equal(response.status,403);assert.equal(called,false);
  assert.equal(response.headers.has('Access-Control-Allow-Origin'),false);
});
test('Worker allows exact CORS preflight and preserves no-transform while streaming',async()=>{
  const origin='https://portfolio.example';
  const env={ALLOWED_ORIGINS:origin,AI:{run:async()=>new ReadableStream({start(c){
    c.enqueue(new TextEncoder().encode('data: {"response":"测试响应"}\n\ndata: [DONE]\n\n'));c.close();
  }})},CHAT_RATE_LIMITER:{limit:async()=>({success:true})}};
  const preflight=await worker.fetch(new Request('https://kai.example/api/desk-chat',{method:'OPTIONS',headers:{Origin:origin}}),env);
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin);
  const response=await worker.fetch(new Request('https://kai.example/api/desk-chat',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},
    body:JSON.stringify({messages:[{role:'user',content:'介绍一下Kai'}]}),
  }),env);
  assert.equal(response.status,200);assert.match(response.headers.get('Cache-Control'),/no-transform/);
  assert.match(await response.text(),/测试响应/);
});
test('Cloudflare rate limit prevents model calls and reports retry duration',async()=>{
  let called=false;
  const response=await worker.fetch(new Request('https://kai.example/api/desk-chat',{method:'POST'}),{
    AI:{run(){called=true;}},CHAT_RATE_LIMITER:{limit:async()=>({success:false})},
  });
  assert.equal(response.status,429);assert.equal(response.headers.get('Retry-After'),'60');assert.equal(called,false);
});
