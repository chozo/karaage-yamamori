// 唐揚げ、山盛り！の告知動画の台本。ポップで楽しく、「人生の幸せとは山盛りの唐揚げだ」を見せる。
// 「お皿を回して・角度を変えて確かめてから置く」遊び方が伝わるよう、指の印を出して本物と同じ操作で見せる。
// ゲームの入口は dist/game.mjs の window.__game（touchDown/Move/Up・layout・mapPoint・aim・drop など）。
// 物理は step(dt) の積み重ねだけで進むので、同じ台本なら毎回同じ展開になる。
// 使える操作はスキルの references/scenario-api.md。

export const config = {
  slug: 'karaage-yamamori',
  url: 'https://game.chozo.net/karaage-yamamori/',
  orientation: 'portrait',
  game: { width: 390, height: 760 }, // スマホ縦向き
  serveDir: 'dist',
  gamePath: '/',
  music: { file: 'tools/promo/bgm.wav', volume: 0.03 }, // 効果音（約 -33 LUFS）より約14 dB 小さく
};

// 大皿の上の位置（ゲーム内の座標。皿の半径は2.45）。中心 → 内側の輪 → 外側の輪 → 上の段の順に積む
const ring = (r, n, off = 0) => Array.from({ length: n }, (_, i) => [r * Math.cos(off + (i * 2 * Math.PI) / n), r * Math.sin(off + (i * 2 * Math.PI) / n)]);
const BASE = [[0, 0], ...ring(0.49, 5)];
// 外側の輪は転がり落ちやすいので見せる4個だけにし、残りは内側の上の段に積む
const REST = [...ring(1.03, 9, 0.3).slice(0, 4), ...ring(0.59, 6, 0.5).slice(0, 5), [0.4, -0.22], ...ring(0.25, 3, 0.2), [0.05, 0.02], [-0.06, 0.04]];
const EDGE = [2.36, -0.1]; // 皿の縁ぎりぎり（こぼれる）

export default async function scenario(p) {
  let fxOn = true;
  if (process.env.PROMO_LOG) p.on('*', (e) => console.log('\n  ', p.time.toFixed(2), JSON.stringify(e)));
  p.on('settled', (e) => { if (fxOn) p.fx(`${e.placed}個！`, { x: 0.5, y: 0.36, size: 64, dur: 0.6 }); });

  // ---- 指の印（動画の中だけ。ゲームの iframe に重ねる） ----
  const finger = (o) => p.eval((a) => {
    let f = document.getElementById('promoFinger');
    if (!f) {
      f = document.createElement('div');
      f.id = 'promoFinger';
      f.style.cssText = 'position:fixed;z-index:99;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;pointer-events:none;' +
        'border:6px solid #fff;background:rgba(255,98,150,.55);box-shadow:0 0 0 3px #c7346b,0 6px 14px rgba(127,36,83,.5);transition:none';
      document.body.appendChild(f);
    }
    if (a.x != null) { f.style.left = a.x + 'px'; f.style.top = a.y + 'px'; }
    f.style.opacity = a.show ? '1' : '0';
    f.style.transform = a.down ? 'scale(.82)' : 'scale(1)';
  }, o);
  async function swipe(points, sec = 0.6) {
    const n = Math.max(1, Math.round(sec * 30));
    await finger({ x: points[0][0], y: points[0][1], show: true, down: false });
    await p.wait(0.12);
    await finger({ show: true, down: true });
    await p.call('touchDown', ...points[0]);
    for (let i = 1; i <= n; i++) {
      const u = (i / n) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(u)), f = u - k;
      const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      const x = points[k][0] + (points[k + 1][0] - points[k][0]) * e, y = points[k][1] + (points[k + 1][1] - points[k][1]) * e;
      await p.call('touchMove', x, y);
      await finger({ x, y, show: true, down: true });
      await p.wait(1 / 30);
    }
    await p.call('touchUp', ...points.at(-1));
    await finger({ show: true, down: false });
    await p.wait(0.1);
    await finger({ show: false });
  }
  async function tapEl(name) {
    const r = (await p.call('layout'))[name];
    await swipe([[r.x + r.w * 0.55, r.y + r.h * 0.55], [r.x + r.w * 0.56, r.y + r.h * 0.56]], 0.1);
  }
  // ミニ皿をなぞって、大皿の (x, z) を狙う
  async function aimByMap(x, z, sec = 0.5) {
    const s = await p.state();
    const from = await p.call('mapPoint', s.aim.x, s.aim.z), to = await p.call('mapPoint', x, z);
    await swipe([from, to], sec);
  }
  async function settle(max = 12, record = true) {
    await p.until((s) => s.phase === 'aim' || s.phase === 'ended', { max, record });
  }
  // 早送りでの置き方（指なし）と、撮らずに置く置き方
  async function quick(x, z, turns = 0, record = true) {
    for (let i = 0; i < turns; i++) await p.call('turn');
    await p.call('aim', x, z);
    if (record) await p.wait(0.1);
    await p.call('drop');
    if (process.env.PROMO_LOG) console.log('\n   quick', x.toFixed(2), z.toFixed(2), turns, record);
    await settle(12, record);
  }

  // 0〜2.5秒 つかみ: うず高い山盛りが皿ごと回る（タイトル画面の文字は隠す）
  await p.eval(() => { document.querySelector('.titleScreen').style.visibility = 'hidden'; });
  await p.skip(0.5);
  p.zoom(1.55, 0.01, { x: 0.5, y: 0.47 });
  p.zoom(1.2, 2.4, { x: 0.5, y: 0.47 });
  p.speed(2.2, { badge: false });
  p.caption('人生の幸せとは\n山盛りの唐揚げだ', { y: 0.16, size: 50, dur: 2.4 });
  await p.wait(1.6);
  p.cover(); // 表紙は、うず高い山盛りとキャッチコピーのコマ
  await p.wait(0.9);

  // 2.5〜5秒 タイトルと一言
  p.speed(1, { badge: false });
  p.zoom(1, 0.4);
  p.flash({ dur: 0.2, strength: 0.7 });
  p.title({ title: '唐揚げ、\n山盛り！', sub: '箸で1個ずつ\n大皿に積み上げろ！', dur: 2.4 });
  await p.wait(2.6);

  // 5秒〜 遊び方: ミニ皿で狙って、置く
  await p.eval(() => { document.querySelector('.titleScreen').style.visibility = ''; });
  await p.call('start');
  p.caption('ミニ皿をなぞって\n狙いを決めて…', { y: 0.15, dur: 1.6, size: 42 });
  await aimByMap(0.9, 0.6, 0.45);
  await aimByMap(0, 0, 0.45);
  p.caption('「置く」で\nポトッ！', { y: 0.15, dur: 1.3, size: 44 });
  await tapEl('drop');
  p.speed(1.6, { badge: false });
  await settle();
  p.speed(1);

  // 土台（早送りで少し見せ、残りは撮らずに置く）
  p.speed(3, { badge: '×3 早送り' });
  for (const [x, z] of BASE.slice(1, 4)) await quick(x, z);
  p.speed(1);
  fxOn = false;
  for (const [x, z] of BASE.slice(4)) await quick(x, z, 0, false);
  fxOn = true;

  // いちばん伝えたい所: お皿を回して、角度を変えて、すき間を確かめてから置く
  const L = await p.call('layout'), S = L.scene;
  p.caption('スワイプで\nお皿をぐるっと！', { y: 0.15, dur: 1.5, size: 44 });
  await swipe([[S.x + S.w * 0.8, S.y + S.h * 0.62], [S.x + S.w * 0.18, S.y + S.h * 0.6]], 0.8);
  await p.wait(0.25);
  p.caption('角度を変えて\nすき間をチェック', { y: 0.15, dur: 1.6, size: 44 });
  await swipe([[S.x + S.w * 0.55, S.y + S.h * 0.7], [S.x + S.w * 0.57, S.y + S.h * 0.42]], 0.55);
  await p.wait(0.3);
  const gap = REST[0];
  p.caption('ここだ！', { y: 0.15, dur: 1.2, size: 50 });
  await aimByMap(gap[0], gap[1], 0.45);
  await tapEl('drop');
  p.speed(1.6, { badge: false });
  await settle();
  p.speed(1);
  p.fx('ナイス！', { x: 0.5, y: 0.34, size: 72, dur: 0.8, color: '#fff' });
  await p.wait(0.4);

  // さらに積み上げる: 視点を回しながら早送りで見せ、残りは撮らずに積んで山を見せる
  p.speed(4, { badge: '×4 早送り' });
  fxOn = true;
  p.caption('崩さず高く！', { y: 0.15, dur: 1.4 });
  for (let i = 1; i < REST.length; i++) {
    const s = await p.state();
    await p.call('view', s.az + 0.35, Math.max(0.42, Math.min(0.75, s.el + 0.04)));
    await quick(REST[i][0], REST[i][1], i % 4, i < 4);
    if (i === 3) { p.speed(1); fxOn = false; }
  }
  p.flash({ dur: 0.2, strength: 0.6 });
  const pile = await p.state();
  p.fx(`${pile.placed}個！`, { x: 0.5, y: 0.36, size: 80, dur: 1 });
  p.caption('どんどん山盛りに！', { y: 0.15, dur: 1.3 });
  await p.wait(1.3);
  // もう一度、お皿を回して山を眺める
  p.caption('回して眺めて\nまた積む！', { y: 0.15, dur: 1.9, size: 44 });
  await swipe([[S.x + S.w * 0.2, S.y + S.h * 0.58], [S.x + S.w * 0.85, S.y + S.h * 0.6]], 1.1);
  await p.wait(0.5);

  // 惜しい失敗: 縁に置いてこぼれる（残ったら同じ所にもう1個）
  p.speed(1.5, { badge: false });
  p.on('miss', () => { p.shake(10, 0.3); p.fx('あっ！', { x: 0.3, y: 0.42, size: 80, color: '#fff', rot: -8 }); });
  p.caption('欲ばって端に置くと…', { y: 0.15, dur: 1.4 });
  fxOn = false;
  for (let i = 0; i < 3 && (await p.state()).misses < 1; i++) {
    await p.call('aim', EDGE[0], EDGE[1]);
    await p.wait(i ? 0.1 : 0.35);
    await p.call('drop');
    await p.until((s) => s.misses >= 1 || s.phase === 'aim', { max: 6 });
  }
  p.caption('落ちたらミス！', { y: 0.15, dur: 1.3 });
  await settle(6);
  p.off('miss');
  p.speed(1);
  await p.wait(0.7);

  // クライマックス: あと2回こぼして結果。盛り付けた数が出て、紙吹雪と皿が回る
  p.speed(3, { badge: false });
  p.caption('3回落ちたら\nおしまい！', { y: 0.15, dur: 1.5 });
  p.on('end', () => { p.flash({ dur: 0.3, strength: 0.8 }); p.shake(14, 0.4); });
  for (let i = 1; i < 7 && (await p.state()).phase !== 'ended'; i++) {
    await quick(EDGE[0] * Math.cos(i * 2.1), EDGE[0] * Math.sin(i * 2.1));
  }
  p.speed(1, { badge: false });
  p.caption('山盛り達成！', { y: 0.62, size: 60, dur: 2.8 });
  await p.wait(3);

  // エンドカード
  p.endCard({ title: '唐揚げ、\n山盛り！', sub: '人生の幸せとは\n山盛りの唐揚げだ', cta: '今すぐ遊べる！', dur: 3 });
  await p.wait(3);
}
