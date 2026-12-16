import test from 'node:test'
import assert from 'node:assert/strict'
import {Physics,pieceShape,PLATE_RADIUS} from '../dist/physics.mjs'
import {aimPosition,padDelta,roundState} from '../dist/rules.mjs'
import {viewBasis,yawq,rotate,createView,rightChopsticks} from '../dist/view.mjs'
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
test('target pad stays aligned to view as the camera orbits',()=>{
 for(let i=0;i<8;i++){
  const t=i*Math.PI/4
  const {x,z}=padDelta(1.8,-.9,t),r=padDelta(x,z,-t)
  close(r.x,1.8);close(r.z,-.9)
  const basis=viewBasis(t,1.42,[0,1,0],7)
  close(Math.hypot(...basis.forward),1)
  close(basis.right[0]*x+basis.right[2]*z,1.8)
 }
 close(rotate(yawq(Math.PI/2),[0,0,1])[0],1)
})
test('hover uses highest nearby collision surface and actual shape size',()=>{
 const sim=new Physics(),shape=pieceShape(43),aim={x:0,z:0,yaw:0}
 const floor=aimPosition(sim.bodies,aim,43)
 close(floor.y+Math.min(...shape.vertices.map(p=>p[1])),.33)
 const b=sim.spawn({x:0,y:floor.y,z:0},.43,43)
 for(let i=0;i<180;++i)sim.update(1/60)
 const the=aimPosition(sim.bodies,aim,106)
 assert.ok(b.settled);close(the.contact,b.top)
 close(aimPosition(sim.bodies,{x:1.2,z:0},106).contact,0)
 sim.dispose?.()
})
test('placement waits for actual physics and ignores fallen pieces',()=>{
 const sim=new Physics(),a={x:0,z:0,yaw:0},t=aimPosition(sim.bodies,a,109)
 const b=sim.spawn({x:0,y:t.y,z:0},0,109)
 let pending={b,age:0,steady:0},v
 for(let i=0;i<30;++i){sim.update(1/60);v=roundState(sim.bodies,pending,1/60);assert.ok(!v.done)}
 for(let i=0;i<150&&!v.done;i++){sim.update(1/60);v=roundState(sim.bodies,pending,1/60)}
 assert.ok(v.done)
 const edge=sim.spawn({x:PLATE_RADIUS-.06,y:1.1,z:0},0,382)
 edge.lost=true
 v=roundState(sim.bodies,pending,.1);assert.ok(v.done)
 sim.dispose?.()
})
test('software view projects the shared 3D geometry when the WebGL context is unavailable',()=>{
 let paints=0
 const noop=()=>{}
 const ctx={beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop,fill(){paints++},stroke:noop,fillRect:noop,
  createLinearGradient(){return {addColorStop:noop}}}
 const canvas={getContext(mode){return mode==='2d'?ctx:null},getBoundingClientRect(){return {width:384,height:540}}}
 const original=globalThis.window
 globalThis.window={devicePixelRatio:1}
 const sim=new Physics()
 try{
  const view=createView(canvas)
  sim.spawn({x:0,y:1,z:0},.24,109)
  view.render({az:.3,el:.64,targetY:.3,dist:7.3,bodies:sim.bodies,
   hold:{x:.25,y:1.75,z:.5,yaw:.4,seed:49,contact:.65}})
  assert.ok(paints>150)
  const a=view.project(1.2,.9,0)
  view.render({az:.3+Math.PI,el:.64,targetY:.3,dist:7.3,bodies:sim.bodies})
  const b=view.project(1.2,.9,0)
  assert.ok(a[0]>.5&&b[0]<.5)
 }finally{sim.dispose();globalThis.window=original}
})
test('a near-rim piece that only rocks slightly still returns control to the player',()=>{
 const sim=new Physics(),a={x:-.77384073,z:1.72702358,yaw:.24768185},seed=Math.imul(18,2654435761)>>>0
 const {y}=aimPosition(sim.bodies,a,seed),b=sim.spawn({...a,y},a.yaw,seed)
 const p={b,age:0,steady:0};let v={}
 for(let i=0;i<480&&!v.done&&!v.lost;i++){sim.update(1/60);v=roundState(sim.bodies,p,1/60)}
 assert.equal(v.done,true)
 assert.equal(b.lost,false)
 sim.dispose()
})


test('both chopsticks extend past the right edge, including while orbiting in portrait',()=>{
 const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0)
 for(const aspect of [.57,.82,1.76])for(const el of [.24,.64,1.49]){
  const fy=1/Math.tan(aspect<.88?.53:.475),fx=fy/aspect
  for(const az of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
   const basis=viewBasis(az,el,[0,.3,0],8)
   for(const p of [[0,.8,0],[-2.15,1.8,0],[2.15,.8,0]]){
    const ends=rightChopsticks(basis,p,fx,fy)
    assert.equal(ends.length,2)
    for(const {tip,q,stretch} of ends){
     const axis=rotate(q,[0,3.53*stretch,0])
     const v=axis.map((x,i)=>x+tip[i]-basis.eye[i])
     close(dot(v,basis.right)*fx/-dot(v,basis.forward),1.13)
     assert.ok(Math.hypot(...tip.map((x,i)=>x-p[i]))<.34)
     assert.ok(-dot(v,basis.forward)>.1)
    }
   }
  }
 }
})
