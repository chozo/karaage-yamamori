import {pieceShape,PLATE_RADIUS} from './physics.mjs'
const sizes=new Map()
export const MISS_LIMIT=3
export function newSpills(bodies,seen){
 const spills=bodies.filter(b=>b.lost&&!seen.has(b.id))
 for(const b of spills)seen.add(b.id)
 return spills
}
export function padDelta(x,z,az){const c=Math.cos(az),s=Math.sin(az);return {x:c*x+s*z,z:-s*x+c*z}}
export function aimPosition(bodies,a,seed){
 let t=sizes.get(seed)
 if(t===undefined){const v=pieceShape(seed).vertices;t=Math.min(...v.map(p=>p[1]));sizes.set(seed,t)}
 let contact=0
 for(const b of bodies)if(!b.lost&&Math.hypot(b.x-a.x,b.z-a.z)<.91)contact=Math.max(contact,b.top)
 return {y:contact-t+.33,contact}
}
export function roundState(bodies,pending,dt){
 if(!pending)return {}
 bodies=bodies.filter(b=>!b.lost)
 pending.age+=dt
 const all=bodies.every(b=>b.settled)
 pending.steady=all?pending.steady+dt:0
 if(pending.age>.53&&pending.steady>.09)return {done:true}
 // Small solver rocking on a plate/piece seam isn't a new fall. Allow
 // a next drop if all bodies spend time supported and moving very slowly.
 // The live world and loss detection keep running between drops.
 const gentle=bodies.every(b=>{
  const radius=Math.hypot(b.x,b.z)
  return b.settled||(b.bottom>-.045&&radius<PLATE_RADIUS+.045&&Math.abs(b.vy)<.14&&
    Math.hypot(b.vx,b.vz)<(radius>PLATE_RADIUS-.22?.105:.24))
 })
 pending.gentle=gentle?(pending.gentle??0)+dt:0
 if(pending.age>3.4&&pending.gentle>.20)return {done:true}
 // Some angular pieces rock in-place in the solver after contact. Once a
 // longer observation has elapsed, release the input lock on slow supported
 // poses. A piece that subsequently leaves the plate still trips loss first.
 if(pending.age>6.25&&bodies.every(b=>b.settled||(b.y>.14&&b.bottom>-.085&&
   Math.hypot(b.x,b.z)<PLATE_RADIUS+.14&&Math.abs(b.vy)<.20&&Math.hypot(b.vx,b.vz)<.31)))return {done:true}
 return {}
}
