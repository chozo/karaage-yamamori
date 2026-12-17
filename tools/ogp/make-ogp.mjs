// OGP 画像（public/ogp.png, 1200×630）を作り、favicon とあわせて dist/ へコピーする。
// 背景は tools/ogp/scene.html が、ゲームと同じ physics.mjs・view.mjs で描く「唐揚げをうず高く積んだ大皿」。
// 普通に遊ぶとここまで高くは積めないので、段ごとに落ち着かせて固定しながら積む OGP 用の演出にしている。
// 物理は時計に頼らず決まった回数だけ進めるので、毎回同じ絵になる。
// 実行: npm run ogp（初回だけ npm install。インストール済みの Google Chrome を使う）
// 試すとき: OGP_SCENE='az=0.55&el=0.36' で視点、OGP_SCALE / OGP_X / OGP_Y でカード上の場面の大きさと位置を変えられる。
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFileSync,copyFileSync} from 'node:fs';
import {extname,join,normalize} from 'node:path';

const root=process.cwd();
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.wasm':'application/wasm'};
const server=createServer((req,res)=>{
  const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^(\.\.(\/|$))+/,'').replace(/^\/+/,'');
  let body;
  try{body=readFileSync(join(root,path))}catch{res.writeHead(404);res.end();return}
  res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream'});res.end(body);
}).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
const base='http://127.0.0.1:'+server.address().port;

const W=1200,H=630;
// カードに貼るときの場面の拡大率と、場面の中心（600, OGP_Y）を置く位置
const SCENE_SCALE=Number(process.env.OGP_SCALE||1.3),SCENE_X=Number(process.env.OGP_X||820),SCENE_Y=Number(process.env.OGP_Y||320);
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
  // 拡大して貼るので、場面は2倍の解像度で撮る（view.mjs は画素比を1.55までに抑える）
  const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:2});
  page.on('pageerror',e=>console.error('pageerror:',e.message));
  await page.goto(base+'/tools/ogp/scene.html?'+(process.env.OGP_SCENE||''));
  const shot=await page.waitForFunction(()=>window.__shot,null,{timeout:120000}).then(h=>h.jsonValue());
  console.log('場面',shot);
  const scene=await page.screenshot();
  if(process.env.OGP_RAW)await page.screenshot({path:process.env.OGP_RAW});

  const icon=readFileSync('public/favicon.svg','base64');
  const card=await browser.newPage({viewport:{width:W,height:H}});
  await card.setContent(CARD(scene.toString('base64'),icon));
  await card.evaluate(()=>document.fonts.ready);
  // 低めの視点なので、テーブルの奥の暗い背景が山の後ろに見える。
  // その暗い画素（テーブルの奥の縁より上だけ）を透明にして、カードの背景の色を見せる。
  const crop=await card.evaluate(async({scale,cx,cy})=>{
    const img=document.querySelector('.scene');await img.decode();
    const w=img.naturalWidth,h=img.naturalHeight,c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d');g.drawImage(img,0,0);const d=g.getImageData(0,0,w,h),p=d.data;
    const dark=(x,y)=>{const k=(y*w+x)*4;return p[k]+p[k+1]+p[k+2]<110};
    let edge=0;for(let y=0;y<h;y++)if(dark(4,y))edge=y;   // 左端の列で暗い画素が終わる位置＝テーブルの奥の縁
    for(let y=0;y<=edge+3;y++)for(let x=0;x<w;x++)if(dark(x,y))p[(y*w+x)*4+3]=0;
    g.putImageData(d,0,0);c.className='scene';img.replaceWith(c);
    const k=1200/w;   // 撮った画素から、場面の CSS 上の大きさ（1200×630）への倍率
    Object.assign(c.style,{width:w*k*scale+'px',top:(315-cy*scale)+'px',left:(cx-600*scale)+'px'});
    return {edge};
  },{scale:SCENE_SCALE,cx:SCENE_X,cy:SCENE_Y});
  console.log('テーブルの奥の縁',crop);
  await card.screenshot({path:'public/ogp.png'});
  await card.setContent(`<body style="margin:0;background:#fff">${[16,32,64].map(s=>`<img width="${s}" style="margin:4px" src="data:image/svg+xml;base64,${icon}">`).join('')}`);
  await card.screenshot({path:'node_modules/icon-check.png',clip:{x:0,y:0,width:140,height:80}});
}finally{await browser.close();server.close()}
for(const f of ['favicon.svg','ogp.png'])copyFileSync(join('public',f),join('dist',f));
console.log('public/ogp.png を作り、favicon.svg とあわせて dist/ にコピーしました');

function CARD(scene,icon){
  return `<style>
body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;color:#7f2453;
 font-family:"Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif;background:linear-gradient(180deg,#fbd8e6,#ffe9ed 45%);--ink:#35274f;--pink:#ff6296;--cream:#fff4dd}
.scene{position:absolute;left:250px;top:0;width:1200px;max-width:none}
.panel{position:absolute;inset:0;background:linear-gradient(100deg,#fff4dd 0 33%,#fff4ddeb 41%,#fff4dd00 56%)}
.logo{position:absolute;left:56px;top:70px;transform:rotate(-4deg);transform-origin:20% 60%}
.tag{width:fit-content;background:var(--pink);color:#fff;font-size:26px;font-weight:900;padding:8px 18px 9px;border-radius:999px;
 letter-spacing:.14em;margin:0 0 16px 6px;box-shadow:0 4px #b8416e}
h1{margin:0;font-weight:900;font-size:92px;line-height:1.04;letter-spacing:-.06em;paint-order:stroke fill;
 -webkit-text-stroke:.1em #fff;text-shadow:0 .06em #ffb8c8}
h1 b{display:block;font-size:1.3em;color:#a82756;margin-left:.1em}
.how{position:absolute;left:62px;top:400px;margin:0;font-size:34px;font-weight:900;line-height:1.5;color:var(--ink)}
.how em{font-style:normal;color:#a82756}
footer{position:absolute;left:62px;bottom:36px;font:800 26px "Helvetica Neue",Arial,sans-serif;color:#614a6f;display:flex;align-items:center;gap:14px}
footer img{width:46px;height:46px;border-radius:10px}
</style>
<img class="scene" src="data:image/png;base64,${scene}"><div class="panel"></div>
<section class="logo"><div class="tag">人生の幸せとは山盛りの唐揚げだ</div><h1>唐揚げ、<b>山盛り！</b></h1></section>
<p class="how">箸で唐揚げを大皿へ。<br><em>3個落ちるまで</em>に何個積める？</p>
<footer><img src="data:image/svg+xml;base64,${icon}">game.chozo.net/karaage-yamamori/</footer>`}
