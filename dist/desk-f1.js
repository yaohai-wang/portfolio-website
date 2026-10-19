// Use the same centered project sheet as Dream Home, with a real product snapshot.
export function initDeskF1({ trigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'dream-home-dialog f1-dialog';
  dialog.setAttribute('aria-labelledby', 'f1-title');
  dialog.innerHTML = `<div class="dh-body">
<div class="f1-hero">
  <div class="f1-overview">
    <p class="dh-eyebrow">F1 × DATA × AI</p>
    <div class="dh-title-row"><h2 id="f1-title">围场助手</h2><span class="dh-status">围场智析 · F1 Web 产品</span></div>
    <p class="dh-tagline">从热爱出发，<br><em>读懂赛道内外。</em></p>
    <p class="dh-intro">这是我的 F1 围场助手「围场智析」。它将车队、赛历、积分榜、比赛赛果与围场新闻汇集在一起，结合赛车升级信息与 AI 助手，让每一站比赛都有迹可循。</p>
    <div class="dh-tags"><span>赛事数据</span><span>车队与技术</span><span>AI 围场助手</span></div>
  </div>
  <figure class="f1-home-preview">
    <img class="f1-project-image" src="./assets/f1-project/paddock-home.jpg" alt="围场智析首页快照：车队导航、下一站赛程与各车队赛车展示" width="1280" height="2662" decoding="async">
  </figure>
</div>
<div class="dh-journey"><h3 class="dh-section-title"><small>THE EXPERIENCE</small>从一场比赛，到整个围场</h3>
  <ol class="dh-flow">
    <li><span class="dh-step">01 / FOLLOW</span><strong>跟进赛季</strong><p>查看赛历、比赛赛果与车手及车队积分，串起每一站的赛季进程。</p></li>
    <li><span class="dh-step">02 / EXPLORE</span><strong>走进车队</strong><p>从车队主页出发，关注围场新闻与赛车升级，了解赛道背后的变化。</p></li>
    <li><span class="dh-step">03 / ASK</span><strong>带着问题探索</strong><p>通过 AI 助手继续提问，结合页面提供的数据与来源，理解赛事信息。</p></li>
  </ol>
  <p class="dh-role"><b>兴趣与实践</b><span>把对 F1 的热爱，转化为一个可以持续探索的网页产品。</span></p>
</div>
</div>
<footer class="dh-foot"><div class="dh-foot-note"><strong>速度背后的故事，从这里开始。</strong><span>f1.youkai-ou.com · 在新标签页打开</span></div><a class="dh-play" href="https://f1.youkai-ou.com" target="_blank" rel="noopener noreferrer" aria-label="进入围场助手（在新标签页打开）">进入围场助手<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M5 5h14v14"/></svg></a></footer>`;
  const panel = panels.bindPanel({
    id: 'f1', label: '围场助手 · F1 产品', dialog, trigger, quad: focusQuad,
    onOpen: () => { dialog.querySelector('.dh-body').scrollTop = 0; },
  });
  trigger.addEventListener('click', panel.open);
  return { open: panel.open, close: panel.close, destroy() {
    trigger.removeEventListener('click', panel.open);
    panel.destroy(); dialog.remove();
  } };
}
