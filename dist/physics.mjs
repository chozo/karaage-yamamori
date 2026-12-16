// Fixed-step, dynamic convex rigid bodies. No DOM, clocks, or runtime network.
import RAPIER from './vendor/rapier.mjs'

// Compat distribution embeds the WASM, so there is no CDN/fetch or MIME dependency.
await RAPIER.init()

export const PLATE_RADIUS=2.45
export const PLATE_Y=0
export const STEP=1/120
const PLATE_DEPTH=.21, FALL_LOSS_Y=-.75, REMOVE_Y=-7
const TAU=Math.PI*2, EPS=1e-7
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
const unit=(a)=>scale(a,1/Math.hypot(...a))
const shapeCache=new Map()
function seeded(seed){
 let s=(Number(seed)>>>0)^0x39f6944f
 return ()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296}
}
// There are only 17 points, so enumerating supporting planes is cheap.
// Merge coplanar triangles into one outward-wound face, especially the flat
// base: it gives the solver a wide contact patch instead of adjacent seams.
function hull(vertices){
 const faceMap=new Map()
 for(let i=0;i<vertices.length-2;i++)for(let j=i+1;j<vertices.length-1;j++)for(let k=j+1;k<vertices.length;k++){
  const a=vertices[i]
  let n=cross(sub(vertices[j],a),sub(vertices[k],a))
  if(dot(n,n)<EPS*EPS)continue
  n=unit(n)
  let pos=false,neg=false,ids=[]
  for(let m=0;m<vertices.length;m++){
   const d=dot(n,sub(vertices[m],a))
   if(d>EPS)pos=true
   else if(d<-EPS)neg=true
   else ids.push(m)
   if(pos&&neg)break
  }
  if(pos===neg)continue
  if(pos)n=scale(n,-1)
  const key=ids.join(',')
  if(faceMap.has(key))continue
  const center=[0,0,0]
  for(const m of ids)for(let d=0;d<3;d++)center[d]+=vertices[m][d]/ids.length
  const u=unit(sub(vertices[ids[0]],center)), v=cross(n,u)
  ids.sort((a,b)=>{
   const r=sub(vertices[a],center),s=sub(vertices[b],center)
   return Math.atan2(dot(r,v),dot(r,u))-Math.atan2(dot(s,v),dot(s,u))
  })
  faceMap.set(key,ids)
 }
 return [...faceMap.values()]
}

/** Shared convex collider and visual hull in local XYZ, with Y upwards. */
export function pieceShape(seed=0){
 const key=Number(seed)>>>0
 if(shapeCache.has(key))return shapeCache.get(key)
 const r=seeded(key)
 const rx=.45+.105*r(), ry=.303+.044*r(), rz=.352+.073*r()
 const skew=(r()-.5)*.11, skewZ=(r()-.5)*.085
 const twist=(r()-.5)*.32, slantX=(r()-.5)*.20,slantZ=(r()-.5)*.19
 const ridgeDir=TAU*r(),ridgeX=Math.cos(ridgeDir),ridgeZ=Math.sin(ridgeDir)
 const crownTilt=.62+.34*r()
 const vertices=[]
 for(const [num,zoff,ratio,shift] of [[5,-1,.72,.24],[7,0,1,0],[5,1,.55,.50]]){
  for(let i=0;i<num;i++){
   const a=((i+shift)/num)*TAU+twist+(r()-.5)*.09
   const rr=ratio*(.925+.145*r())
   const x=Math.cos(a)*rx*rr+skew*zoff, z=Math.sin(a)*rz*rr+skewZ*zoff
   const y=zoff>0?ry*.93+crownTilt*(ridgeX*x+ridgeZ*z)+(r()-.5)*.072:
    zoff===0?(r()-.5)*.19:-ry+slantX*x+slantZ*z
   vertices.push([x,y,z])
  }
 }
 const faces=hull(vertices)
 const shape=Object.freeze({vertices:Object.freeze(vertices.map(Object.freeze)),faces:Object.freeze(faces.map(Object.freeze))})
 if(shapeCache.size>=120)shapeCache.delete(shapeCache.keys().next().value)
 shapeCache.set(key,shape)
 return shape
}

export class Physics {
 constructor(){
  const world=this.world=new RAPIER.World({x:0,y:-11.8,z:0})
  world.timestep=STEP
  world.numSolverIterations=8
  world.maxCcdSubsteps=2
  const plate=RAPIER.ColliderDesc.cylinder(PLATE_DEPTH/2,PLATE_RADIUS)
   .setTranslation(0,PLATE_Y-PLATE_DEPTH/2,0).setFriction(.88).setRestitution(.015)
  world.createCollider(plate)
  this.bodies=[]
  this.t=0
  this._acc=0
  this._nextId=0
 }

 spawn({x,y,z},yaw=0,seed=0){
  if(![x,y,z,yaw,seed].every(Number.isFinite))throw new RangeError('Drop coordinates, angle and seed must be finite.')
  const {vertices}=pieceShape(seed)
  const solid=RAPIER.ColliderDesc.convexHull(new Float32Array(vertices.flat()))
  if(!solid)throw new RangeError('Invalid generated convex hull.')
  const rigid=this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,y,z)
   .setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)}).setLinearDamping(.11)
   .setAngularDamping(.39).setCcdEnabled(true))
  this.world.createCollider(solid.setFriction(.47).setRestitution(.023).setDensity(3.5),rigid)
  const radius=Math.max(...vertices.map(v=>Math.hypot(...v)))
  const body={id:++this._nextId,seed,x,y,z,q:[0,0,0,1],vx:0,vy:0,vz:0,
   top:y,bottom:y,settled:false,lost:false,_quiet:0,_body:rigid,_vertices:vertices,_radius:radius}
  this.bodies.push(body)
  this._sync(body)
  return body
 }

 /** Highest surface under, or close to, the drop coordinate. */
 dropHeightAt(x,z,radius=.50){
  let y=PLATE_Y
  for(const b of this.bodies){
   if(b.lost||!b._body)continue
   if((b.x-x)**2+(b.z-z)**2<=(b._radius+radius)**2)y=Math.max(y,b.top)
  }
  return y
 }
 
 /** Free the current world before replacing it on retry. */
 dispose(){
  if(!this.world)return
  this.world.free()
  this.world=null
  this.bodies.length=0
 }

 _sync(body){
  const b=body._body
  if(!b)return
  const p=b.translation(),v=b.linvel(),q=b.rotation()
  body.x=p.x;body.y=p.y;body.z=p.z;body.vx=v.x;body.vy=v.y;body.vz=v.z
  body.q[0]=q.x;body.q[1]=q.y;body.q[2]=q.z;body.q[3]=q.w
  // Project local points on the quaternion's world-Y row. These extrema,
  // not radius or center, measure which part of each irregular piece is highest.
  const a=2*(q.x*q.y+q.w*q.z), c=1-2*(q.x*q.x+q.z*q.z), e=2*(q.y*q.z-q.w*q.x)
  let hi=-Infinity,lo=Infinity
  for(const v of body._vertices){
   const h=a*v[0]+c*v[1]+e*v[2]
   hi=Math.max(hi,h);lo=Math.min(lo,h)
  }
  body.top=p.y+hi;body.bottom=p.y+lo
 }

 update(seconds){
  if(!this.world||!Number.isFinite(seconds)||seconds<=0)return
  const elapsed=Math.min(seconds,.25)
  this._acc+=elapsed
  let integrated=0
  while(this._acc+1e-9>=STEP){
   this._acc-=STEP; integrated+=STEP; this.t+=STEP
   this.world.step()
  }
  if(!integrated)return
  for(const body of this.bodies){
   const b=body._body
   if(!b)continue
   this._sync(body)
   if(!body.lost&&body.y<FALL_LOSS_Y){body.lost=true;body.settled=false}
   if(body.lost){
    if(body.y<REMOVE_Y){this.world.removeRigidBody(b);body._body=null}
    continue
   }
   const w=b.angvel()
   const quiet=body.vx**2+body.vy**2+body.vz**2<.0121&&w.x*w.x+w.y*w.y+w.z*w.z<.058&&body.y>0
   body._quiet=quiet?body._quiet+integrated:0
   body.settled=body._quiet>=.24||b.isSleeping()
  }
 }
}
