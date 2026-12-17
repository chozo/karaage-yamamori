import {Physics,PLATE_RADIUS} from './physics.mjs'
import {aimPosition,padDelta,roundState,newSpills,MISS_LIMIT} from './rules.mjs'
import {createView,clamp} from './view.mjs'
import {TITLE_PILE,TITLE_PILE_TOP} from './title-pile.mjs'
const $=id=>document.getElementById(id),c=$('scene'),m=$('map'),ctx=m.getContext('2d')
const held=new Set(),TAU=2*Math.PI
let view
try{view=createView(c)}catch(e){$('webgl').hidden=false;console.error(e);throw e}
let sim,seed,seq,aim,az,el,placed,state,pending,elapsed,started,pad,orbit,prev,dirty,fallUntil,targetY,dist,spilled
let audio,muted=false,best=0,plateSpin=0,titleSpin=0
// 告知動画の撮影用（window.__game）。manual の間は自分の requestAnimationFrame では進めない。
let manual=false,capture=false,sfxQueue=[],events=[],touch=null
const touchEvent=(x,y)=>({pointerId:91,pointerType:'touch',clientX:x,clientY:y,preventDefault(){}})
const emit=(type,data={})=>events.push({type,...data})
const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)')
try{best=Number(localStorage.getItem('karaage-best'))||0;muted=localStorage.getItem('karaage-mute')==='1'}catch{}
const str=(id,txt)=>{if($(id).textContent!==String(txt))$(id).textContent=txt}
const tip=txt=>str('status',txt)
const mark=()=>{dirty=true;if(!started)visit()}
function visit(){started=true;$('game').classList.add('visited')}
function muteLabel(){$('mute').setAttribute('aria-pressed',String(muted));str('soundIcon',muted?'♪×':'♪')}
// 効果音。どの AudioContext でも、指定した時刻に鳴らせる形にしている（告知動画の書き出しでも同じ音を使う）。
const SFX={drop:[390,497],ok:[659,880,1174],end:[523,659,784,1047],miss:[350,234]}
function renderSfx(ctx,name,_args,when){
 (SFX[name]||SFX.drop).forEach((n,i)=>{
  const a=ctx.createOscillator(),v=ctx.createGain(),k=when+i*.082
  a.type='triangle';a.frequency.setValueAtTime(n,k)
  v.gain.setValueAtTime(.001,k);v.gain.exponentialRampToValueAtTime(.085,k+.01);v.gain.exponentialRampToValueAtTime(.001,k+.15)
  a.connect(v).connect(ctx.destination);a.start(k);a.stop(k+.16)
 })
}
function ping(finish=false,lost=false,miss=false){
 const name=miss?'miss':lost?'end':finish?'ok':'drop'
 if(capture){sfxQueue.push({name,args:[]});return}
 if(muted)return
 try {
  audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{})
  renderSfx(audio,name,[],audio.currentTime)
 }catch{}
}
function reset(){
 if(state==='ended')syncResult(true)
 sim?.dispose?.();sim=new Physics();view.reset();seq=1;seed=seedAt(seq);aim={x:0,z:0,yaw:.24};az=.29;el=.64
 placed=0;spilled=new Set();state='aim';pending=null;elapsed=0;fallUntil=0;started=false;pad=null;orbit=null
 targetY=.31;dist=7.1;plateSpin=0;dirty=true;prev=performance.now()
 $('game').classList.remove('visited','reviewing');$('end').hidden=true;$('finale').hidden=true;$('playControls').hidden=false
 c.setAttribute('aria-label','ドラッグで大皿を回り込む')
 $('turn').disabled=false;$('drop').disabled=false
 str('score',0);str('misses',0);$('missMeter').classList.remove('warn');str('best',best);str('dropText','置く');str('next','01')
 tip('まずは真ん中へ。大皿に1個ずつ積もう。');drawMap()
}
// タイトル画面：うず高く積んだ唐揚げの山（title-pile.mjs）を皿ごと回し、その上にタイトルを重ねる。
const TITLE_SKY=[.984,.847,.902]   // テーブルの奥を淡いピンク（#fbd8e6、OGP 画像と同じ）にする
function showTitle(){
 const moveFocus=$('end').contains?.(document.activeElement)
 reset();state='title';titleSpin=0;az=.55;el=.4
 $('game').classList.add('titling');$('title').hidden=false
 $('drop').disabled=true;$('turn').disabled=true
 str('titleBest',best);c.setAttribute('aria-label','皿ごと回る唐揚げの山盛り')
 if(moveFocus)$('start').focus({preventScroll:true})
}
function startGame(){
 if(state!=='title')return
 $('title').hidden=true;$('game').classList.remove('titling');reset()
}
function titleFrame(dt){
 if(!$('help').open&&!orbit&&!motion?.matches)titleSpin=(titleSpin+dt*.42)%TAU
 const aspect=c.clientWidth/Math.max(1,c.clientHeight),top=TITLE_PILE_TOP
 const distance=(aspect<.89?Math.max(7.1,4.5/aspect):6.9)+top*.75
 view.render({az,el,targetY:top*.42,dist:distance,bodies:TITLE_PILE,plateSpin:titleSpin,sky:TITLE_SKY})
 $('pin').hidden=true
}
function seedAt(i){return Math.imul(i+17,2654435761)>>>0}
function put(){
 if(state!=='aim'||$('help').open)return
 visit();const t=aimPosition(sim.bodies,aim,seed),b=sim.spawn({x:aim.x,y:t.y,z:aim.z},aim.yaw,seed)
 state='drop';pending={b,age:0,steady:0,missesAtStart:spilled.size};$('drop').disabled=true;$('turn').disabled=true
 str('dropText','判定中');tip('崩れずに止まるか、見守ろう。');ping();emit('drop',{x:aim.x,z:aim.z})
}
function updateScore(){
 placed=sim.bodies.filter(b=>b.scored&&!b.lost).length
 str('score',placed)
}
function next(){
 const {b,missesAtStart}=pending
 if(!b.lost)b.scored=true
 state='aim';pending=null;seed=seedAt(++seq)
 str('next',String(seq).padStart(2,'0'));updateScore();$('drop').disabled=false;$('turn').disabled=false
 str('dropText','置く')
 if(missesAtStart===spilled.size){
  tip(placed<4?'土台を広げると安定しやすい。':'すき間や平らな面を探そう。');ping(true);emit('settled',{placed})
 }
}
function syncResult(save=false){
 updateScore();str('result',placed);str('celebrationCount',placed)
 if(save&&placed>best){best=placed;try{localStorage.setItem('karaage-best',String(best))}catch{}}
 str('best',best)
}
function finish(){
 if(state==='ended')return
 state='ended';pending=null;pad=null;fallUntil=elapsed+1;dirty=true
 syncResult();str('reason','ミス3回でゲームオーバー！')
 const moveFocus=$('playControls').contains(document.activeElement)
 $('drop').disabled=true;$('turn').disabled=true;$('playControls').hidden=true
 $('game').classList.add('reviewing');$('end').hidden=false;$('finale').hidden=false
 c.setAttribute('aria-label','最後の唐揚げの山。左右・上下にドラッグして見回す')
 if(moveFocus)$('resultTitle').focus({preventScroll:true})
 ping(false,true);emit('end',{placed})
}
function spin(delta){if(state==='aim'){aim.yaw+=delta;mark()}}
function xy(x,z){const cap=PLATE_RADIUS-.09,h=Math.hypot(x,z),k=h>cap?cap/h:1;aim.x=x*k;aim.z=z*k;mark()}
function mapMove(e){
 const r=m.getBoundingClientRect(),rad=Math.min(r.width,r.height)*.428
 const v=padDelta((e.clientX-r.left-r.width/2)*PLATE_RADIUS/rad,(e.clientY-r.top-r.height/2)*PLATE_RADIUS/rad,az)
 xy(v.x,v.z)
}
m.onpointerdown=e=>{if(pad!==null||state!=='aim')return;pad=e.pointerId;mapMove(e);m.setPointerCapture(e.pointerId)}
m.onpointermove=e=>{if(pad===e.pointerId&&state==='aim')mapMove(e)}
m.onpointerup=m.onpointercancel=m.onlostpointercapture=e=>{if(pad===e.pointerId)pad=null}
c.onpointerdown=e=>{if(orbit)return;orbit={id:e.pointerId,x:e.clientX,y:e.clientY};c.setPointerCapture(e.pointerId)}
c.onpointermove=e=>{
 if(orbit?.id!==e.pointerId)return
 az-=(e.clientX-orbit.x)*.0101;el=clamp(el+(e.clientY-orbit.y)*.008,.24,1.491)
 orbit.x=e.clientX;orbit.y=e.clientY;mark()
}
c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{if(orbit?.id===e.pointerId)orbit=null}
c.oncontextmenu=m.oncontextmenu=e=>e.preventDefault()
$('drop').onclick=put;$('turn').onclick=()=>spin(Math.PI/4);$('again').onclick=reset
$('start').onclick=startGame
$('toTitle').onclick=e=>{e?.preventDefault?.();showTitle()}
$('mute').onclick=()=>{muted=!muted;muteLabel();if(!muted)ping();try{localStorage.setItem('karaage-mute',muted?'1':'0')}catch{}}
$('guide').onclick=$('titleHelp').onclick=()=>{held.clear();$('help').showModal()}
$('close').onclick=()=>{$('help').close();prev=performance.now()}
addEventListener('keydown',e=>{
 if($('help').open||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)put()}
 if(!e.repeat&&e.code==='KeyQ')spin(-Math.PI/4)
 if(!e.repeat&&e.code==='KeyE')spin(Math.PI/4)
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS'].includes(e.code)){e.preventDefault();held.add(e.code)}
})
addEventListener('keyup',e=>held.delete(e.code))
addEventListener('blur',()=>{held.clear();pad=null;orbit=null;prev=performance.now()})
document.addEventListener('visibilitychange',()=>{prev=performance.now()})
addEventListener('resize',()=>{dirty=true})
function guideArrow(placement){
 const e=$('pin'),p=view.project(aim.x,placement.contact+.05,aim.z)
 if(!p||p.some(n=>n<0||n>1)){e.hidden=true;return}
 e.hidden=false;e.style.left=(p[0]*100)+'%';e.style.top=(p[1]*100)+'%'
}
function drawMap(){
 const {width:w,height:h}=m.getBoundingClientRect()
 const scale=Math.min(devicePixelRatio||1,2),px=Math.round(w*scale),py=Math.round(h*scale)
 if(m.width!==px||m.height!==py){m.width=px;m.height=py}
 ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);ctx.translate(w/2,h/2)
 const r=Math.min(w,h)*.428,k=r/PLATE_RADIUS
 function disc(x,y,r,col,stroke='',line=1){ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}}
 const map=(x,z)=>padDelta(x,z,-az)
 disc(0,0,r,'#ff6296','#b8416e',2);disc(0,0,r*.82,'#fff5df','#f5a3bc')
 for(let i=0;i<18;i++){const a=i*TAU/18;disc(Math.cos(a)*r*.91,Math.sin(a)*r*.91,r*.029,'#fff1bb')}
 ctx.lineWidth=.75;ctx.strokeStyle='#6652454d';ctx.setLineDash([3,4]);ctx.beginPath()
 ctx.moveTo(-r*.93,0);ctx.lineTo(r*.93,0);ctx.moveTo(0,-r*.93);ctx.lineTo(0,r*.93);ctx.stroke();ctx.setLineDash([])
 for(const b of sim.bodies){if(b.lost||Math.hypot(b.x,b.z)>PLATE_RADIUS+.44)continue;const v=map(b.x,b.z);disc(v.x*k,v.z*k,.43*k,b.settled?'#a85a27':'#de863b','#5e341a')}
 if(state==='aim'){
  const v=map(aim.x,aim.z);disc(v.x*k,v.z*k,6,'#155e57','#e8ffe7',1.5)
  ctx.strokeStyle='#143d39';ctx.lineWidth=1.5;ctx.beginPath()
  ctx.moveTo(v.x*k-10,v.z*k);ctx.lineTo(v.x*k+10,v.z*k);ctx.moveTo(v.x*k,v.z*k-10);ctx.lineTo(v.x*k,v.z*k+10);ctx.stroke()
 }
}
function loop(now){
 const dt=clamp((now-prev)*.001,0,.05);prev=now
 if(!manual)frame(dt)
 requestAnimationFrame(loop)
}
// 1コマ分進めて描く。普段は loop から、撮影中は __game.step から呼ぶ。
function frame(dt){
 if(state==='title'){titleFrame(dt);return}
 if(!document.hidden&&!$('help').open){
  const h=k=>+held.has(k),vx=h('ArrowRight')-h('ArrowLeft'),vz=h('ArrowDown')-h('ArrowUp')
  if(state==='aim'&&(vx||vz)){const a=padDelta(vx*dt*1.65,vz*dt*1.65,az);xy(aim.x+a.x,aim.z+a.z)}
  const da=h('KeyD')-h('KeyA'),de=h('KeyW')-h('KeyS')
  if(da||de){az+=da*dt*1.87;el=clamp(el+de*dt*1.28,.24,1.491);mark()}
  if(sim.bodies.length&&state!=='ended'){
   sim.update(dt);elapsed+=dt
   const falls=newSpills(sim.bodies,spilled)
   if(falls.length){
    str('misses',Math.min(MISS_LIMIT,spilled.size));updateScore()
    emit('miss',{count:falls.length,misses:spilled.size})
    if(spilled.size>=MISS_LIMIT)finish()
    else{
     $('missMeter').classList.add('warn')
     tip(`唐揚げが落ちた！ あと${MISS_LIMIT-spilled.size}回で終了。`);ping(false,false,true)
    }
   }
   if(state!=='ended'&&roundState(sim.bodies,pending,dt).done)next()
  }else if(state==='ended'&&elapsed<fallUntil){
   sim.update(Math.min(dt,fallUntil-elapsed));elapsed=Math.min(fallUntil,elapsed+dt);syncResult(elapsed>=fallUntil);dirty=true
  }else if(state==='ended'&&!orbit&&!da&&!de&&!motion?.matches){
   plateSpin=(plateSpin+dt*.54)%TAU;dirty=true
  }
 }
 const aspect=c.clientWidth/Math.max(1,c.clientHeight),maxY=sim.bodies.reduce((y,b)=>b.lost?y:Math.max(y,b.y+.35),0)
 const t=state==='aim'?aimPosition(sim.bodies,aim,seed):null
 const ty=Math.max(.25,(Math.max(maxY,t?.y||0)-.35)*.49)
 const distance=(aspect<.89?Math.max(6.95,4.78/aspect):6.57)+Math.max(0,maxY-1.25)*.42
 targetY+=(ty-targetY)*Math.min(dt*5,1);dist+=(distance-dist)*Math.min(dt*5,1)
 if(dirty||(state!=='ended'&&sim.bodies.length)||Math.abs(dist-distance)>.016||Math.abs(ty-targetY)>.016){
  const bodies=state==='ended'&&elapsed>=fallUntil?sim.bodies.filter(b=>!b.lost):sim.bodies
  view.render({az,el,targetY,dist,bodies,plateSpin,hold:t&&{...aim,...t,seed}})
  if(state!=='ended')drawMap()
  if(t)guideArrow(t);else $('pin').hidden=true
  dirty=false
 }
}
muteLabel();showTitle();requestAnimationFrame(loop)

// 告知動画の撮影用の入口。遊び方・見た目は変えず、ボタンや操作と同じ関数を呼ぶ。
window.__game={
 manual(on){manual=!!on;prev=performance.now()},
 step(dt){frame(dt)},
 state(){
  const alive=sim.bodies.filter(b=>!b.lost)
  return {phase:state,placed,misses:spilled.size,pending:!!pending,bodies:alive.length,
   maxY:alive.reduce((y,b)=>Math.max(y,b.top),0),aim:{...aim},az,el}
 },
 start:startGame,again:reset,toTitle:showTitle,
 aim(x,z){if(state==='aim')xy(x,z)},   // 大皿の上の位置（ゲーム内の座標。皿の半径は2.45）
 turn:()=>spin(Math.PI/4),drop:put,
 view(a,e){az=a;el=clamp(e,.24,1.491);mark()},
 // 指の操作。座標はゲーム画面の CSS ピクセル。本物の指と同じハンドラ（ミニ皿・3D画面・ボタン）を通す
 touchDown(x,y){touch=document.elementFromPoint(x,y)?.closest('#map,#scene,button,a')||null;const e=touchEvent(x,y);try{if(touch===m)m.onpointerdown(e);else if(touch===c)c.onpointerdown(e)}catch{}},
 touchMove(x,y){const e=touchEvent(x,y);try{if(touch===m)m.onpointermove(e);else if(touch===c)c.onpointermove(e)}catch{}},
 touchUp(x,y){const e=touchEvent(x,y),t=touch;touch=null;try{if(t===m)m.onpointerup(e);else if(t===c)c.onpointerup(e);else if(t&&!t.disabled&&!t.hidden)t.click()}catch{}},
 // 画面上の位置（撮影の台本が指を動かす先を決める）。mapPoint は大皿の位置 (x, z) がミニ皿のどこに出るか
 layout(){const r=el=>{const b=$(el).getBoundingClientRect();return {x:b.left,y:b.top,w:b.width,h:b.height}};return {scene:r('scene'),map:r('map'),drop:r('drop'),turn:r('turn')}},
 mapPoint(x,z){const b=m.getBoundingClientRect(),rad=Math.min(b.width,b.height)*.428,v=padDelta(x,z,-az);return [b.left+b.width/2+v.x*rad/PLATE_RADIUS,b.top+b.height/2+v.z*rad/PLATE_RADIUS]},
 drainEvents(){const e=events;events=[];return e},
 audio:{capture(on){capture=!!on},drain(){const q=sfxQueue;sfxQueue=[];return q},render:renderSfx},
}
