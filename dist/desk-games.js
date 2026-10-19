import { mountDeskProduct } from './desk-product.js';

export function initDeskGames({ trigger, panels, focusQuad }) {
  return mountDeskProduct({ id: 'games', label: '我在玩的游戏', trigger, panels, focusQuad,
    markup: `<div class="desk-product-body">
      <p class="product-eyebrow">PLAYER / KAI</p>
      <h2 id="games-title" class="product-title">我在玩的游戏</h2>
      <div class="games-list">
        <section class="games-card"><span class="games-format" aria-hidden="true">4 vs 4</span><h3>《喷射战士》<small>Splatoon</small></h3><p>任天堂的 4v4 涂地对战游戏。用墨水把地盘涂成自己队伍的颜色，也可以「喷」倒对手，节奏快、很考验配合。</p></section>
        <section class="games-card"><span class="games-format" aria-hidden="true">5 vs 5</span><h3>《英雄联盟》<small>League of Legends</small></h3><p>5v5 的 MOBA 竞技游戏。靠英雄搭配、对线运营和团战时机决出胜负，每一局都不一样。</p></section>
      </div>
      <p class="games-ending">玩竞技类游戏时，好胜心总会被调动起来——既然上场了，就想认真打好每一局，不太甘心输。</p>
    </div>`,
  });
}
