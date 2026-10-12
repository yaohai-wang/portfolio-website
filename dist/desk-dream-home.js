// Text-only layout approved in work/dream-home-design-preview.html.
export function initDeskDreamHome({ trigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'dream-home-dialog';
  dialog.setAttribute('aria-labelledby', 'dream-home-title');
  dialog.innerHTML = `<div class="dh-body">
<div class="dh-hero-copy"><p class="dh-eyebrow">AI × SPATIAL EXPERIENCE</p>
<div class="dh-title-row"><h2 id="dream-home-title">理想之家</h2><span class="dh-status">独立设计 · Web 产品</span></div>
<p class="dh-tagline">以空间，<br><em>承载理想生活。</em></p>
<p class="dh-intro">理想之家是一项融合 AI 与空间交互的数字生活产品探索。它将生活愿景、日常行动与三维空间建立联系，让抽象的目标与持续的积累，转化为可感知、可参与的居住体验。</p><div class="dh-tags"><span>AI 成长反馈</span><span>三维空间交互</span><span>生活愿景设计</span></div></div>

<div class="dh-journey"><h3 class="dh-section-title"><small>THE EXPERIENCE</small>从生活愿景，到空间中的日常</h3>
<ol class="dh-flow"><li><span class="dh-step">01 / RECORD</span><strong>愿景与行动</strong><p>以自然语言记录日常，将长期愿景连接到具体行动。</p></li><li><span class="dh-step">02 / GROW</span><strong>理解与反馈</strong><p>通过 AI 评估与成长积分，为持续行动建立可感知的反馈。</p></li><li><span class="dh-step">03 / BUILD</span><strong>空间与表达</strong><p>将成长积累转化为家具与空间布置，构建个人生活的数字表达。</p></li></ol>
<p class="dh-role"><b>设计与实践</b><span>独立产品设计 · 三维空间交互 · AI 辅助开发<br> 从产品构想到交互落地，持续结合用户反馈完善体验。</span></p></div>
</div>
<footer class="dh-foot"><div class="dh-foot-note"><strong>让理想生活，逐步成为可见的日常。</strong><span>home.youkai-ou.com · 在新标签页打开</span></div><a class="dh-play" href="https://home.youkai-ou.com" target="_blank" rel="noopener noreferrer" aria-label="进入理想之家（在新标签页打开）">进入理想之家<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M5 5h14v14"/></svg></a></footer>`;
  const panel = panels.bindPanel({
    id: 'dream-home', label: '理想之家AI产品', dialog, trigger, quad: focusQuad,
    onOpen: () => { dialog.querySelector('.dh-body').scrollTop = 0; },
  });
  trigger.addEventListener('click', panel.open);
  return { open: panel.open, close: panel.close, destroy() {
    trigger.removeEventListener('click', panel.open);
    panel.destroy(); dialog.remove();
  } };
}
