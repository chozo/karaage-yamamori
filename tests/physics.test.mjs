import test from 'node:test'
import assert from 'node:assert/strict'
import {Physics,PLATE_RADIUS,pieceShape} from '../dist/physics.mjs'
import {aimPosition,roundState,newSpills,MISS_LIMIT} from '../dist/rules.mjs'

const dt=1/60
const tick=(p,n)=>{for(let i=0;i<n;i++)p.update(dt)}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

test('seeded visual mesh consists of outward convex planes, with a supporting base',()=>{
 for(let seed=0;seed<60;seed++){
  const a=pieceShape(seed)
  assert.deepEqual(a,pieceShape(seed))
  assert.notDeepEqual(a,pieceShape(seed+1))
  assert.ok(a.faces.length>=18)
  assert.ok(a.faces.some(f=>f.length>=5))
  for(const f of a.faces){
   const [p,b,c]=f.map(i=>a.vertices[i]),n=cross(sub(b,p),sub(c,p))
   assert.ok(dot(n,p)>0)
   assert.ok(a.vertices.every(v=>dot(n,sub(v,p))<1e-6))
  }
 }
})

test('drop integrates gravity, rests on a finite circular plate and latches falling losses',()=>{
 const sim=new Physics()
 const good=sim.spawn({x:0,y:1.8,z:.2},Math.PI/2,57)
 const bad=sim.spawn({x:PLATE_RADIUS+.8,y:1.8,z:0},0,8)
 assert.ok(Math.abs(good.q[1]-Math.SQRT1_2)<1e-6)
 assert.equal(good.settled,false)
 tick(sim,10)
 assert.ok(good.vy<-1.2&&good.y<1.7)
 assert.equal(bad.lost,false)
 tick(sim,170)
 assert.equal(good.lost,false)
 assert.equal(good.settled,true)
 assert.ok(Math.abs(good.bottom)<.012)
 assert.ok(good.top>.55)
 assert.equal(bad.lost,true)
 assert.ok(bad.y<-7)
 assert.equal(bad.settled,false)
 sim.dispose()
 assert.equal(sim.bodies.length,0)
})

test('three placed pieces form an actual raised support bridge',()=>{
 const sim=new Physics()
 for(const [i,[x,z]] of [[-.48,-.2688],[.48,-.2688],[0,.432]].entries()){
  const base=sim.spawn({x,y:.78,z},2.10*i,i)
  tick(sim,150)
  assert.ok(base.settled&&!base.lost)
 }
 const top=sim.spawn({x:0,y:sim.dropHeightAt(0,0)+.65,z:0},.9,4)
 tick(sim,230)
 assert.ok(top.settled&&!top.lost)
 assert.ok(top.bottom>.34)
 assert.ok(top.top>1.12)
 sim.dispose()
})

test('an off-center impact knocks a previously settled support off the plate',()=>{
 const sim=new Physics()
 const base=sim.spawn({x:2.19,y:.74,z:0},.8,6)
 tick(sim,110)
 assert.ok(base.settled&&!base.lost)
 const start={...base,q:[...base.q]}
 const incoming=sim.spawn({x:base.x-.31,y:base.top+1.23,z:base.z+.07},.24,13)
 let sawAwake=false
 for(let i=0;i<140;++i){sim.update(dt);sawAwake||=!base.settled}
 assert.ok(sawAwake)
 assert.ok(distance(start,base)>1)
 assert.equal(base.lost,true)
 assert.equal(incoming.lost,false)
 const seen=new Set()
 assert.deepEqual(newSpills(sim.bodies,seen),[base])
 assert.deepEqual(newSpills(sim.bodies,seen),[])
 const pending={b:incoming,age:0,steady:0}
 let done=false
 for(let i=0;i<480&&!done;i++){sim.update(dt);done=roundState(sim.bodies,pending,dt).done}
 assert.ok(done,'a tipped support must not keep the next placement locked')
 sim.dispose()
})

test('moving the base and alternating orientation beats blind center and rim placement in a full run',()=>{
 const board=[[0,0],[.92,0],[-.94,0],[0,1.06],[0,-1.1],[.73,.74],[-.8,.8],
 [.73,-.75],[-.8,-.7],[.33,.21],[-.33,.21],[.33,-.21],[-.33,-.21]]
 const policies=[
  ()=>[2.36,0,.24],
  ()=>[0,0,.24],
  i=>[...board[(i-1)%board.length],.24+Math.PI*.25*((i-1)%8)]
 ]
 const scores=policies.map(policy=>{
  const sim=new Physics()
  const seen=new Set()
  let placed=0
  for(let i=1;i<=24;i++){
   const [x,z,yaw]=policy(i),seed=Math.imul(i+17,2654435761)>>>0
   const {y}=aimPosition(sim.bodies,{x,z,yaw},seed)
   const b=sim.spawn({x,y,z},yaw,seed),p={b,age:0,steady:0}
   let r={},spills=[]
   for(let j=0;j<480&&!r.done&&!spills.length;j++){
    sim.update(dt);spills=newSpills(sim.bodies,seen);r=roundState(sim.bodies,p,dt)
   }
   assert.ok(r.done||spills.length,'round must resolve in bounded time')
   if(spills.length)break
   placed++
  }
  sim.dispose()
  return placed
 })
 assert.ok(scores[0]<=2,scores)
 assert.ok(scores[1]>=2&&scores[1]<11,scores)
 assert.ok(scores[2]>=12&&scores[2]>scores[1]+4,scores)
})

test('fixed-step result is independent of frame size',()=>{
 function run(frames,h){
  const sim=new Physics()
  sim.spawn({x:-.4,y:1.4,z:.22},.6,83)
  sim.spawn({x:.29,y:1.7,z:-.25},1.5,91)
  for(let i=0;i<frames;i++)sim.update(h)
  const state=sim.bodies.map(({x,y,z,q,lost})=>[x,y,z,...q,lost])
  sim.dispose()
  return state
 }
 assert.deepEqual(run(200,1/50),run(120,1/30))
})

test('simultaneous spills count individually, prior spills never recur, and a new game starts at zero',()=>{
 const seen=new Set()
 const a={id:1,lost:true},b={id:2,lost:true},c={id:3,lost:false}
 assert.deepEqual(newSpills([a,b,c],seen),[a,b])
 assert.equal(seen.size,2)
 assert.deepEqual(newSpills([a,b,c],seen),[])
 c.lost=true
 assert.deepEqual(newSpills([a,b,c],seen),[c])
 assert.equal(seen.size,MISS_LIMIT)
 assert.deepEqual(newSpills([],new Set()),[])
})
