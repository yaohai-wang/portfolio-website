import { ABOUT_CHAPTERS } from './desk-about-content.js';

// The existing physical KAI WANG board is the only entrance to this module.
// Theme selection, Escape, return focus and camera restoration stay shared.
export function initDeskAbout({ trigger, panels, focusQuad }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'kai-intro';
  dialog.className = 'desk-about-dialog';
  dialog.setAttribute('aria-labelledby', 'kai-about-name');
  dialog.innerHTML = `<div class="ki-scroll"><header class="ki-hero"><p class="ki-eyebrow">ENGINEER BY TRAINING. BUILDER BY CHOICE.</p><h2 class="ki-name" id="kai-about-name">王耀海<span>KAI WANG</span></h2><div class="ki-sub"><span>建筑结构工程 × AI 产品</span><span class="ki-direction">2027 · AI 产品经理 / AI 应用开发</span></div></header>
    <div class="ki-main">
      <aside class="ki-sidebar"><div class="ki-caption">CONTENTS / 目录</div><nav class="ki-nav" aria-label="介绍章节">
        <button type="button" data-chapter="0" aria-pressed="true"><span>01</span>个人背景</button>
        <button type="button" data-chapter="1" aria-pressed="false"><span>02</span>目前在做什么</button>
        <button type="button" data-chapter="2" aria-pressed="false"><span>03</span>做事方式与追求</button>
        <button type="button" data-chapter="3" aria-pressed="false"><span>04</span>基本信息</button>
        <button type="button" data-chapter="4" aria-pressed="false"><span>05</span>经历</button>
        <button type="button" data-chapter="5" aria-pressed="false"><span>06</span>个人关注</button>
        <button type="button" data-chapter="6" aria-pressed="false"><span>07</span>技能</button>
      </nav><div class="ki-mobile-chapter"><label for="ki-chapter-select">CONTENTS / 章节导航</label><select id="ki-chapter-select" aria-label="选择介绍章节"><option value="0">01 · 个人背景</option><option value="1">02 · 目前在做什么</option><option value="2">03 · 做事方式与追求</option><option value="3">04 · 基本信息</option><option value="4">05 · 经历</option><option value="5">06 · 个人关注</option><option value="6">07 · 技能</option></select></div><div class="ki-identity"><strong>东京科学大学 · 硕士</strong>建筑结构工程<br>2027年3月毕业<br><br><strong>ENTJ · TOKYO</strong><a href="https://youkai-ou.com" target="_blank" rel="noopener noreferrer">youkai-ou.com ↗</a></div></aside>
      <section class="ki-read" aria-label="章节正文"><div class="ki-read-meta"><span data-section-en>BACKGROUND</span><span data-section-num>CHAPTER 01 / 07</span></div><h2 data-section-title>个人背景</h2><div class="ki-copy" data-copy></div><div class="ki-pager"><button type="button" data-prev disabled>← 上一章</button><button type="button" data-next>目前在做什么 →</button></div><div class="ki-chapter-footer"><span class="ki-counter" data-status aria-live="polite">01 / 07 · 个人背景</span><span class="ki-counter">KAI / INTRODUCTION</span></div></section>
    </div>
    <footer class="ki-motto"><div><div class="ki-caption">PERSONAL MOTTO</div><b>Engineer by Training. Builder by Choice.</b><p>工程思维是他的起点，创造产品是他现在的选择。</p><p>Still learning. Still building. Still curious.<br>持续学习，持续创造，始终保持好奇。</p></div><div class="ki-stamp" aria-hidden="true">STILL<br>BUILDING.</div></footer></div>`;
  const find = selector => dialog.querySelector(selector);
  const scroll = find('.ki-scroll');
  const removers = [];
  const listen = (target, type, callback) => {
    target.addEventListener(type, callback);
    removers.push(() => target.removeEventListener(type, callback));
  };
  let chapter = 0;
  const make = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  function render({ reveal = false } = {}) {
    const item = ABOUT_CHAPTERS[chapter];
    const number = String(chapter + 1).padStart(2, '0');
    find('[data-section-en]').textContent = item.en;
    find('[data-section-num]').textContent = `CHAPTER ${number} / 07`;
    find('[data-section-title]').textContent = item.title;
    find('[data-status]').textContent = `${number} / 07 · ${item.title}`;
    const copy = find('[data-copy]');
    copy.replaceChildren();
    for (const text of item.paragraphs || []) copy.append(make('p', text));
    if (item.facts) {
      const list = make('dl', null, 'ki-list');
      for (const [label, value] of item.facts) {
        const row = make('div');
        const description = make('dd', value);
        if (label === '个人网站') {
          const link = make('a', value);
          link.href = 'https://youkai-ou.com';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          description.replaceChildren(link);
        }
        row.append(make('dt', label), description);
        list.append(row);
      }
      copy.append(list);
    }
    for (const [title, text] of item.entries || []) {
      const entry = make('div', null, 'ki-entry');
      entry.append(make('h3', title), make('p', text));
      copy.append(entry);
    }
    for (const [title, tags] of item.skills || []) {
      const entry = make('div', null, 'ki-entry');
      const list = make('div', null, 'ki-tags');
      for (const tag of tags) list.append(make('span', tag, 'ki-tag'));
      entry.append(make('h3', title), list);
      copy.append(entry);
    }
    dialog.querySelectorAll('[data-chapter]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.chapter) === chapter));
    });
    find('#ki-chapter-select').value = String(chapter);
    find('[data-prev]').disabled = chapter === 0;
    find('[data-next]').textContent = chapter === 6 ? '回到个人背景 ↗' : `${ABOUT_CHAPTERS[chapter + 1].title} →`;
    if (reveal) {
      const main = find('.ki-main');
      scroll.scrollTop += main.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
    }
  }
  for (const button of dialog.querySelectorAll('[data-chapter]')) {
    listen(button, 'click', () => { chapter = Number(button.dataset.chapter); render({ reveal: true }); });
  }
  listen(find('#ki-chapter-select'), 'change', event => {
    chapter = Number(event.target.value);
    render({ reveal: true });
  });
  listen(find('[data-prev]'), 'click', () => { chapter = Math.max(0, chapter - 1); render({ reveal: true }); });
  listen(find('[data-next]'), 'click', () => { chapter = (chapter + 1) % ABOUT_CHAPTERS.length; render({ reveal: true }); });
  render();

  // Measure the existing toolbar; adding this board does not add navigation items.
  const masthead = document.querySelector('#desk-app .masthead');
  function positionPanel() {
    if (!masthead) return;
    const bottoms = [...masthead.querySelectorAll('button')]
      .filter(button => button.getClientRects().length)
      .map(button => button.getBoundingClientRect().bottom);
    dialog.style.setProperty('--about-panel-top', `${Math.ceil(Math.max(60, ...bottoms) + 16)}px`);
  }
  const observer = new ResizeObserver(positionPanel);
  if (masthead) observer.observe(masthead);
  listen(window, 'resize', positionPanel);
  const panel = panels.bindPanel({
    id: 'about', label: 'INTRODUCE MYSELF · 关于我', dialog, trigger, quad: focusQuad,
    onOpen() { positionPanel(); },
  });
  listen(trigger, 'click', panel.open);
  return {
    open: panel.open, close: panel.close,
    destroy() { observer.disconnect(); removers.forEach(remove => remove()); panel.destroy(); dialog.remove(); },
  };
}
