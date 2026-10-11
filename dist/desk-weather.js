const WEATHER_INTERVAL=30*60*1000;
const TOKYO='Asia/Tokyo';
const fmt=(date,options)=>new Intl.DateTimeFormat('zh-CN',{timeZone:TOKYO,...options}).format(date);
const value=(n,suffix='')=>Number.isFinite(n)?`${Math.round(n)}${suffix}`:'—';
const safeTime=t=>t&&Number.isFinite(Date.parse(t))?fmt(new Date(t),{hour:'2-digit',minute:'2-digit',hour12:false}):'—';
function weatherIcon(code,isDay=true){
  const sun='<circle cx="24" cy="24" r="8"/><path d="M24 3v5m0 32v5M3 24h5m32 0h5M9 9l4 4m22 22 4 4M9 39l4-4m22-22 4-4"/>';
  const cloud='<path d="M12 33a9 9 0 0 1-1-18 12 12 0 0 1 22-1 9.5 9.5 0 0 1 3 19Z"/>';
  let shape=code===null||code===undefined?'<path d="M18 16c0-8 14-8 14 0 0 5-8 5-8 10m0 7v1"/>':code<2?(isDay?sun:'<path d="M33 6A19 19 0 1 0 42 34 19 19 0 0 1 33 6Z"/>'):cloud;
  if(code>=51&&code<=99)shape+='<path d="m15 39-2 5m13-5-2 5m13-5-2 5"/>';
  if((code>=71&&code<=77)||code===85||code===86)shape=cloud+'<path d="M15 38v8m-4-4h8m14-4v8m-4-4h8"/>';
  if(code===45||code===48)shape='<path d="M7 16h34M3 24h34M10 32h31M5 40h29"/>';
  if(code>=95)shape=cloud+'<path d="m26 30-6 9h8l-6 8"/>';
  return `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
}
// Only a configured service origin is accepted, never an arbitrary request URL.
function serviceOrigin(base) {
  if (!base) return '';
  const url = new URL(base);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('The desk service API base must be an HTTPS origin or local preview origin');
  }
  return url.origin;
}
export function initDeskWeather({mount,panels,focusQuad,apiBase=''}){
  if(!mount||!panels)throw new Error('Weather requires a mount and panel controller');
  const apiOrigin=serviceOrigin(apiBase);
  const trigger=document.createElement('button');
  trigger.className='dw-clock';trigger.type='button';trigger.setAttribute('aria-label','时间与天气');
  mount.replaceChildren(trigger);
  const dialog=document.createElement('dialog');dialog.className='dw-dialog';dialog.setAttribute('aria-labelledby','dw-title');
  dialog.innerHTML=`<header class="dw-heading"><div><p class="dw-kicker">A MOMENT IN TOKYO · 東京</p><h2 id="dw-title">东京，此刻</h2></div><button class="dw-close" aria-label="关闭时间天气" type="button">×</button></header><section class="dw-detail-clock"><div><p class="dw-full-date"></p><time class="dw-large-time">--:--<span>:--</span></time><p class="dw-timezone">日本标准时间 · UTC+9</p></div><div class="dw-hero-weather"><span class="dw-large-icon">${weatherIcon(null)}</span><strong class="dw-hero-temperature">—</strong><span class="dw-hero-condition">正在获取东京天气</span></div></section><p class="dw-status" role="status"></p><div class="dw-metrics"></div><section class="dw-forecast"><div class="dw-section-heading"><h3>接下来 24 小时</h3><span>气温 / 降雨概率</span></div><div class="dw-hours"></div></section><section class="dw-days-section"><h3>近日天气</h3><div class="dw-days"></div></section><footer class="dw-foot"><div><p class="dw-updated"></p><p>模型估算 · 阅读时每 30 分钟更新 · <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · 中文整理</p></div><button class="dw-refresh" type="button">更新天气 ↻</button></footer>`;
  document.querySelector('#desk-app').append(dialog);
  let data=null,refreshing=false,lastFetched=0,lastTokyoDate='';
  let opened=false,destroyed=false,controller=null,requestId=0,clockTimer=null,weatherTimer=null;
  const visible=()=>opened&&!destroyed&&!document.hidden;
  const current=id=>visible()&&id===requestId;
  const q=s=>dialog.querySelector(s);
  const tick=()=>{
    if(!visible())return;
    const now=new Date();
    const tokyoDate=fmt(now,{year:'numeric',month:'2-digit',day:'2-digit'});
    if(lastTokyoDate&&lastTokyoDate!==tokyoDate)void refresh();
    lastTokyoDate=tokyoDate;
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:TOKYO,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(now);
    const p=type=>parts.find(part=>part.type===type)?.value||'00';
    q('.dw-large-time').innerHTML=`${p('hour')}:${p('minute')}<span>:${p('second')}</span>`;
    q('.dw-full-date').textContent=fmt(now,{year:'numeric',month:'long',day:'numeric',weekday:'long'});
  };
  function render(){
    const c=data?.current,today=data?.today;
    q('.dw-large-icon').innerHTML=weatherIcon(c?.weatherCode,c?.isDay);
    q('.dw-hero-temperature').textContent=value(c?.temperature,'°C');
    q('.dw-hero-condition').textContent=c?.description||'暂未获取天气';
    q('.dw-status').textContent=data?.status==='live'?'':c?'天气暂未更新，以下为上次取得的数据。':'暂时无法获取东京天气，请稍后重试。';
    q('.dw-updated').textContent=c?`天气模型 ${safeTime(c.time)} JST · 获取于 ${safeTime(data.updatedAt||data.generatedAt)} JST`:'尚无可用天气数据';
    const metrics=[['今日高 / 低',`${value(today?.temperatureMax,'°')} / ${value(today?.temperatureMin,'°')}`],['体感',value(c?.apparentTemperature,'°C')],['降雨概率',value(today?.precipitationProbabilityMax,'%')],['湿度',value(c?.humidity,'%')],['风速',value(c?.windSpeed,' km/h')],['日出 / 日落',`${safeTime(today?.sunrise)} / ${safeTime(today?.sunset)}`]];
    q('.dw-metrics').replaceChildren(...metrics.map(([label,text])=>{const node=document.createElement('div'),dt=document.createElement('span'),dd=document.createElement('strong');dt.textContent=label;dd.textContent=text;node.append(dt,dd);return node;}));
    const hours=(data?.hourly||[]).filter(h=>Date.parse(h.time)>=Date.now()-3600000).slice(0,24);
    q('.dw-hours').replaceChildren(...hours.map(h=>{const node=document.createElement('div');node.className='dw-hour';node.innerHTML=`<time></time>${weatherIcon(h.weatherCode,(()=>{const d=data.daily?.find(d=>h.time.startsWith(d.date));return d?.sunrise&&d?.sunset?Date.parse(h.time)>=Date.parse(d.sunrise)&&Date.parse(h.time)<Date.parse(d.sunset):true;})())}<strong></strong><span></span>`;node.querySelector('time').textContent=safeTime(h.time);node.querySelector('strong').textContent=value(h.temperature,'°');node.querySelector('span').textContent=value(h.precipitationProbability,'%');return node;}));
    if(!hours.length)q('.dw-hours').textContent='暂无逐小时预报';
    q('.dw-days').replaceChildren(...(data?.daily||[]).slice(0,3).map(day=>{const node=document.createElement('div');node.className='dw-day';node.innerHTML=`<time></time>${weatherIcon(day.weatherCode)}<span></span><strong></strong>`;node.querySelector('time').textContent=day.date===fmt(new Date(),{year:'numeric',month:'2-digit',day:'2-digit'}).replaceAll('/','-')?'今天':day.date?.slice(5).replace('-','/');node.querySelector('span').textContent=day.description;node.querySelector('strong').textContent=`${value(day.temperatureMax,'°')} / ${value(day.temperatureMin,'°')}`;return node;}));
  }
  async function fetchJSON(url,id,timeoutMs){
    if(!current(id))throw new Error('Weather panel is not visible');
    const requestController=new AbortController();controller=requestController;
    const timeout=setTimeout(()=>requestController.abort(),timeoutMs);
    try{
      const response=await fetch(url,{cache:'no-store',signal:requestController.signal,headers:{Accept:'application/json'}});
      if(!response.ok)throw new Error('Weather unavailable');
      return await response.json();
    }finally{clearTimeout(timeout);if(controller===requestController)controller=null;}
  }
  async function refresh({force=false}={}){
    if(refreshing||!visible())return;
    refreshing=true;const id=++requestId;q('.dw-refresh').disabled=true;q('.dw-refresh').textContent='正在更新…';
    try{
      const next=await fetchJSON(`${apiOrigin}/api/desk-weather${force?'?refresh=1':''}`,id,12000);
      if(!current(id))return;
      data=next;lastFetched=Date.now();
    }catch{
      if(!current(id))return;
      if(!data)try{
        const saved=await fetchJSON('./data/desk-weather.json',id,5000);
        if(!current(id))return;
        data=saved;
      }catch{if(!current(id))return;}
      if(data)data={...data,status:'stale'};
    }finally{
      if(id===requestId){
        refreshing=false;
        if(visible()){render();q('.dw-refresh').disabled=false;q('.dw-refresh').textContent='更新天气 ↻';}
      }
    }
  }
  function stop(){
    clearInterval(clockTimer);clearInterval(weatherTimer);clockTimer=null;weatherTimer=null;
    requestId++;controller?.abort();controller=null;refreshing=false;
  }
  function resume(){
    if(!visible())return;
    q('.dw-refresh').disabled=false;q('.dw-refresh').textContent='更新天气 ↻';render();tick();
    if(!clockTimer)clockTimer=setInterval(tick,1000);
    if(!weatherTimer)weatherTimer=setInterval(()=>void refresh(),WEATHER_INTERVAL);
    if(!data||data.status!=='live'||Date.now()-lastFetched>=WEATHER_INTERVAL)void refresh();
  }
  const panel=panels.bindPanel({id:'weather',label:'时间与天气',dialog,trigger,quad:focusQuad,
    onOpen(){opened=true;resume();},
    onClose(){opened=false;stop();},
  });
  trigger.addEventListener('click',panel.open);
  q('.dw-close').addEventListener('click',panel.close);
  q('.dw-refresh').addEventListener('click',()=>void refresh({force:true}));
  const onVisibility=()=>{if(document.hidden)stop();else if(opened)resume();};
  document.addEventListener('visibilitychange',onVisibility);
  return {open:panel.open,close:panel.close,refresh,destroy(){
    panel.destroy();destroyed=true;stop();document.removeEventListener('visibilitychange',onVisibility);dialog.remove();trigger.remove();
  }};
}
