// タイトル画面と OGP 画像に使う「うず高く積んだ唐揚げの山」を作り、dist/title-pile.mjs に書き出す。
// ゲームと同じ physics.mjs で、段ごとに唐揚げを落として落ち着かせ、落ち着いた段は固定してから次の段を積む
// （普通に遊ぶとここまで高くは積めないので、見せるための演出）。
// 時計に頼らず決まった回数だけ物理を進めるので、毎回同じ山になる。実行: npm run title-pile
import RAPIER from '../dist/vendor/rapier.mjs'
import {Physics,PLATE_RADIUS} from '../dist/physics.mjs'
import {writeFileSync} from 'node:fs'

const seedAt=i=>Math.imul(i+17,2654435761)>>>0   // game.mjs と同じ並びの形
// 段ごとの [輪の半径, 個数, 回転のずれ]。半径0は中心に1個。下の段ほど広く、上へ細くする。
const LAYERS=[
 [[0,1,0],[.82,7,0],[1.6,12,.2]],
 [[.5,5,.3],[1.2,9,.1]],
 [[0,1,0],[.86,7,.5]],
 [[.52,5,.1]],
 [[0,1,0],[.62,4,.7]],
 [[.36,3,.2]],
 [[0,1,0]],
 [[.2,2,.9]],
 [[0,1,0]],
 [[.16,2,.3]],
 [[0,1,0]],
]
const sim=new Physics(),run=s=>{for(let t=0;t<s;t+=.1)sim.update(.1)}
let n=0
for(const layer of LAYERS){
 for(const [r,count,off] of layer)for(let i=0;i<count;i++){
  const a=off+i*2*Math.PI/count,x=r*Math.cos(a),z=r*Math.sin(a)
  sim.spawn({x,y:sim.dropHeightAt(x,z)+.42,z},a*1.7+n,seedAt(++n))
  run(.6)
 }
 run(1.6)
 for(const b of sim.bodies)if(!b.lost)b._body?.setBodyType(RAPIER.RigidBodyType.Fixed,true)
}
const r4=v=>Math.round(v*1e4)/1e4
const pile=sim.bodies.filter(b=>!b.lost&&Math.hypot(b.x,b.z)<PLATE_RADIUS+.15)
 .map(b=>({seed:b.seed,x:r4(b.x),y:r4(b.y),z:r4(b.z),q:b.q.map(r4),top:r4(b.top)}))
const top=Math.max(...pile.map(b=>b.top))
writeFileSync('dist/title-pile.mjs',`// tools/make-title-pile.mjs が作るデータ。手で直さず npm run title-pile で作り直す。
// タイトル画面と OGP 画像で回す「うず高く積んだ唐揚げの山」（${pile.length}個、山の高さ ${top.toFixed(2)}）。
export const TITLE_PILE_TOP=${top.toFixed(3)}
export const TITLE_PILE=${JSON.stringify(pile).replace(/\},\{/g,'},\n{')}
`)
console.log(`dist/title-pile.mjs を作りました（${pile.length}個、高さ ${top.toFixed(2)}、皿から落ちた ${sim.bodies.length-pile.length}個）`)
sim.dispose()
