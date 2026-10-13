import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable,Writable} from 'node:stream';
import {handleChatRequest} from './chat-service.mjs';
// Optional local secrets stay outside the public dist directory.
try { process.loadEnvFile(fileURLToPath(new URL('../.env.local',import.meta.url))); }
catch(error) { if(error.code!=='ENOENT') throw error; }
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const port=Number(process.env.PORT||4173);
import {getDeskNews,REFRESH_INTERVAL_SECONDS} from './news-service.mjs';
import {getDeskWeather,WEATHER_REFRESH_INTERVAL_SECONDS} from './weather-service.mjs';
const types={'.pdf':'application/pdf','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.glb':'model/gltf-binary','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'};
let lastManualRefresh=0,lastWeatherRefresh=0;
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/desk-chat'||url.pathname==='/api/desk-chat/status'){
      const abort=new AbortController();
      const disconnect=()=>{if(!res.writableEnded)abort.abort();};
      req.once('aborted',disconnect);
      res.once('close',disconnect);
      try {
        const chatUrl=new URL(url.pathname,`http://127.0.0.1:${port}`);
        const request=new Request(chatUrl,{
          method:req.method,headers:req.headers,signal:abort.signal,
          ...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{}),
        });
        const response=await handleChatRequest(request,{clientId:req.socket.remoteAddress||'local',
          allowedOrigins:[`http://127.0.0.1:${port}`,`http://localhost:${port}`]});
        res.writeHead(response.status,Object.fromEntries(response.headers));
        if(response.body&&req.method!=='HEAD') await response.body.pipeTo(Writable.toWeb(res),{signal:abort.signal});
        else res.end();
      } catch(error) {
        if(!abort.signal.aborted&&!res.headersSent){
          res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
          res.end(JSON.stringify({error:'chat_unavailable',message:'AI 暂时无法连接，请稍后再试。'}));
        }else if(!res.destroyed)res.end();
      } finally {
        req.removeListener('aborted',disconnect);res.removeListener('close',disconnect);
      }
      return;
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
    if(url.pathname==='/api/desk-weather'){
      const force=url.searchParams.get('refresh')==='1'&&Date.now()-lastWeatherRefresh>30000;
      if(force)lastWeatherRefresh=Date.now();
      const data=await getDeskWeather({force});
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:JSON.stringify(data));return;
    }
    if(url.pathname==='/api/desk-news'){
      const requested=url.searchParams.get('refresh')==='1';
      const cooldown=requested?Math.max(0,Math.ceil((lastManualRefresh+60000-Date.now())/1000)):0;
      const force=requested&&cooldown===0;
      if(force)lastManualRefresh=Date.now();
      const data=await getDeskNews({force});
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(cooldown?{'Retry-After':String(cooldown)}:{})});
      res.end(req.method==='HEAD'?undefined:JSON.stringify(data));return;
    }
    const pathname=decodeURIComponent(url.pathname);
    let file=resolve(root,'.'+pathname);
    if(!file.startsWith(root.replace(/\/$/,'')+sep)&&file!==root.replace(/\/$/,'')){res.writeHead(403);res.end();return;}
    if((await stat(file)).isDirectory())file=resolve(file,'index.html');
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:data);
  }catch(error){
    const api=req.url?.startsWith('/api/');
    res.writeHead(api?503:404,{'Content-Type':api?'application/json; charset=utf-8':'text/plain; charset=utf-8'});
    res.end(api?JSON.stringify({error:'数据源暂时不可用，请稍后重试。'}):'Not found');
  }
});
server.listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));
// Refresh the local cache even while the scene is closed.
const refreshTimer=setInterval(()=>getDeskNews().catch(error=>console.error('News refresh:',error.message)),REFRESH_INTERVAL_SECONDS*1000);
refreshTimer.unref();
server.on('close',()=>clearInterval(refreshTimer));
getDeskNews().catch(error=>console.error('News startup:',error.message));

const weatherTimer=setInterval(()=>getDeskWeather().catch(error=>console.error('Weather refresh:',error.message)),WEATHER_REFRESH_INTERVAL_SECONDS*1000);
weatherTimer.unref();
server.on('close',()=>clearInterval(weatherTimer));
getDeskWeather().catch(error=>console.error('Weather startup:',error.message));
