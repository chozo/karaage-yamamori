import {pieceShape,PLATE_RADIUS} from './physics.mjs'
const PI=Math.PI
const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), scale=(a,s)=>a.map(x=>x*s)
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>scale(a,1/(Math.hypot(...a)||1))
const mix=(a,b,t)=>add(scale(a,1-t),scale(b,t))
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export function yawq(t){return [0,Math.sin(t/2),0,Math.cos(t/2)]}
export function rotate(q,v){const u=q.slice(0,3),t=scale(cross(u,v),2);return add(v,add(scale(t,q[3]),cross(u,t)))}
// Display-only turntable: positive yaw is counterclockwise viewed from above.
function turntableBody(body,q){
 const [x,y,z]=rotate(q,[body.x,body.y,body.z]),[a,b,c,d]=body.q
 const sin=q[1],cos=q[3]
 return {...body,x,y,z,q:[cos*a+sin*c,cos*b+sin*d,cos*c-sin*a,cos*d-sin*b]}
}
export function viewBasis(az,el,target,dist){
 const off=[Math.sin(az)*Math.cos(el)*dist,Math.sin(el)*dist,Math.cos(az)*Math.cos(el)*dist]
 const right=[Math.cos(az),0,-Math.sin(az)],forward=norm(off),up=cross(forward,right)
 return {eye:add(target,off),right,up,forward}
}
// Anchor the grips just outside the right edge in camera space. The tips
// stay beside the held piece, even while the player orbits or moves the aim.
export function rightChopsticks(c,p,fx,fy){
 const d=Math.max(.8,-dot(sub(p,c.eye),c.forward)*.64)
 const near=norm([c.forward[0],0,c.forward[2]])
 return [-1,1].map(n=>{
  const tip=add(p,add(scale(near,.19),add(scale(c.right,.18+.06*n),scale(c.up,.094*n))))
  const grip=add(c.eye,add(scale(c.forward,-d),add(scale(c.right,1.13*d/fx),scale(c.up,(-.24+.06*n)*d/fy))))
  const v=sub(grip,tip),axis=norm(v),w=Math.sqrt(Math.max(0,(1+axis[1])*.5))
  const q=w>1e-6?[axis[2]/(2*w),0,-axis[0]/(2*w),w]:[1,0,0,0]
  return {tip,q,stretch:Math.hypot(...v)/3.53}
 })
}
const vs='attribute vec3 p,n; uniform mat4 vp; uniform vec4 q; uniform vec3 at; uniform float stretch; varying vec3 pos,local,normal; vec3 qr(vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);} void main(){local=p;pos=qr(p*vec3(1.,stretch,1.))+at;normal=qr(n/vec3(1.,stretch,1.));gl_Position=vp*vec4(pos,1.);}'
const fs=`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 pos,local,normal; uniform vec4 col; uniform vec3 eye; uniform int kind; uniform float seed;
void main(){
 vec3 N=normalize(normal), V=normalize(eye-pos), L=normalize(vec3(-.55,1.,.72));
 float l=dot(N,L), edge=abs(dot(N,V));
 vec3 rgb=col.rgb;
 if(kind==1){
  vec3 p=local+vec3(seed,seed*.7,-seed*.3);
  float lobes=sin(p.x*23.+sin(p.z*18.)+p.y*13.)*sin(p.z*20.-p.y*17.);
  float shade=l+lobes*.105;
  rgb=mix(vec3(.76,.26,.085),vec3(1.,.585,.12),smoothstep(.10,.16,shade));
  rgb=mix(rgb,vec3(1.,.755,.225),smoothstep(.58,.65,shade));
  rgb=mix(rgb,vec3(1.,.89,.49),smoothstep(.88,.97,shade));
  rgb=mix(rgb,vec3(.47,.17,.14),.66*(1.-smoothstep(.04,.23,edge)));
  if(lobes>.91&&edge>.4)rgb=mix(rgb,vec3(1.,.91,.47),.65);
 }else if(kind==2){
  float r=length(local.xz), rim=smoothstep(1.96,2.0,r);
  rgb=mix(vec3(1.,.97,.89),vec3(1.,.33,.52),rim);
  if(r>2.415||local.y<-.035)rgb=vec3(.82,.155,.35);
  if(abs(r-1.93)<.026)rgb=vec3(1.,.67,.73);
  float a=(fract(atan(local.z,local.x)*2.864789+.5)-.5)*.782;
  if(length(vec2(a,r-2.19))<.080&&local.y>-.022)rgb=vec3(1.,.95,.74);
  rgb*=.91+.09*smoothstep(0.,.65,l);
 }else if(kind==3){
  vec2 tile=floor((local.xz+vec2(.015))*1.4);
  float plaid=mod(tile.x,2.)+mod(tile.y,2.);
  rgb=mix(vec3(.67,.90,.87),vec3(.49,.79,.81),plaid*.36);
 }else if(kind==4){gl_FragColor=vec4(col.rgb,col.a*pow(clamp(1.-length(local.xz),0.,1.),1.4));return;}
 else if(kind!=5)rgb*=.72+.28*smoothstep(.03,.56,l);
 gl_FragColor=vec4(clamp(rgb,0.,1.),col.a);
}`

function compile(gl,vs,fs){
 function shader(type,code){const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const it=gl.createProgram();gl.attachShader(it,shader(gl.VERTEX_SHADER,vs));gl.attachShader(it,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(it)
 if(!gl.getProgramParameter(it,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(it))
 return it
}
function emit(v,a,b,c,ns){const n=norm(cross(sub(b,a),sub(c,a)));for(let i=0;i<3;i++)v.push(...[a,b,c][i],...(ns?.[i]||n))}
const circle=(r,y,t)=>[r*Math.sin(t),y,r*Math.cos(t)]
function lathe(profile,n=112){
 const v=[]
 for(let j=0;j<profile.length-1;j++){
  const [r,y]=profile[j],[r1,y1]=profile[j+1],dy=y1-y,dr=r1-r
  for(let i=0;i<n;i++){
   const t=i*2*PI/n,t1=(i+1)*2*PI/n
   const a=circle(r,y,t),b=circle(r,y,t1),c=circle(r1,y1,t1),d=circle(r1,y1,t)
   const u=norm(circle(-dy,dr,t)),w=norm(circle(-dy,dr,t1))
   emit(v,a,b,c,[u,w,w]);emit(v,a,c,d,[u,w,u])
  }
 }
 return v
}
const quad=(r,y)=>[-r,y,-r,0,1,0,-r,y,r,0,1,0,r,y,r,0,1,0,-r,y,-r,0,1,0,r,y,r,0,1,0,r,y,-r,0,1,0]
function hull(seed,n=5,relief=1){
 const desc=pieceShape(seed),base=desc.vertices,mesh=[]
 const rnd=(p,k)=>{const a=Math.sin(p[0]*371.197+p[1]*593.19+p[2]*727.31+seed*.051+k)*41962.88;return a-Math.floor(a)}
 const make=p=>add(p,scale(norm(p),(rnd(p,1)-.5)*.017*relief))
 function triangle(a,b,c){
  const u=make(a),v=make(b),w=make(c),raw=norm(cross(sub(v,u),sub(w,u)))
  emit(mesh,u,v,w,[a,b,c].map(p=>norm(mix(norm(p),raw,.19))))
 }
 for(const face of desc.faces)for(let k=2;k<face.length;k++){
  let [a,b,c]=[face[0],face[k-1],face[k]].map(i=>base[i])
  if(dot(cross(sub(b,a),sub(c,a)),a)<0)[b,c]=[c,b]
  // Bow the visual surface gently between the original hull vertices.
  // The game still uses the unmodified Rapier hull for every contact.
  const point=(i,j)=>{
   const u=i/n,v=j/n, w=1-u-v
   const p=add(scale(a,w),add(scale(b,u),scale(c,v)))
   const curve=w*Math.hypot(...a)+u*Math.hypot(...b)+v*Math.hypot(...c)-Math.hypot(...p)
   return add(p,scale(norm(p),Math.min(.021,curve*.63)))
  }
  for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){
   triangle(point(i,j),point(i+1,j),point(i,j+1))
   if(i+j<n-1)triangle(point(i+1,j),point(i+1,j+1),point(i,j+1))
  }
 }
 return mesh
}
function createGLView(canvas,gl){
 const prog=compile(gl,vs,fs);gl.useProgram(prog);gl.enable(gl.DEPTH_TEST)
 gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);const SKY=[.11,.058,.037];gl.clearColor(...SKY,1)
 const aPos=gl.getAttribLocation(prog,'p'),aNorm=gl.getAttribLocation(prog,'n')
 gl.enableVertexAttribArray(aPos);gl.enableVertexAttribArray(aNorm)
 const u=Object.fromEntries(['vp','q','at','col','eye','kind','seed','stretch'].map(n=>[n,gl.getUniformLocation(prog,n)]))
 const buffer=vertices=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);return [b,vertices.length/6]}
 const plate=buffer(lathe([[0,-.011],[1.91,-.009],[2.04,-.007],[2.22,-.003],[2.41,0],[2.45,-.016],[2.445,-.063],[2.37,-.101],[2.13,-.219],[1.89,-.27],[1.80,-.27],[1.79,-.34],[1.52,-.34],[1.49,-.242],[0,-.237]]))
 const floor=buffer(quad(15,-.345)),shadow=buffer(quad(1,0))
 const aim=buffer(lathe([[.221,0],[.23,.012],[.25,.012],[.262,0],[.25,-.012],[.23,-.012],[.221,0]],52))
 const brown=[.58,.82,.8,1],white=[1,.97,.89,1],gold=[1,.88,.52,.92],green=[.33,1,.87,.86]
 const chop=buffer(lathe([[0,0],[.023,0],[.032,.11],[.041,1.93],[.057,2.9],[.062,3.45],[.057,3.52],[0,3.53]],12))
 const identity=[0,0,0,1],meshes=new Map()
 const get=seed=>{if(!meshes.has(seed))meshes.set(seed,buffer(hull(seed)));return meshes.get(seed)}
 function draw(m,at,q,c,k,seed=0,stretch=1){
  gl.bindBuffer(gl.ARRAY_BUFFER,m[0]);gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(aNorm,3,gl.FLOAT,false,24,12)
  gl.uniform3fv(u.at,at);gl.uniform4fv(u.q,q);gl.uniform4fv(u.col,c);gl.uniform1i(u.kind,k);gl.uniform1f(u.seed,(seed%59)*.183);gl.uniform1f(u.stretch,stretch)
  gl.drawArrays(gl.TRIANGLES,0,m[1])
 }
 let basis,vp
 // sky: テーブルの奥に見える背景の色 [r,g,b]（0〜1、そのまま画面の色になる）。省略するとゲーム中の暗い色。タイトル画面だけ明るくする。
 function render({az,el,targetY,dist,bodies,hold,plateSpin=0,sky=SKY}){
  const dishYaw=plateSpin?yawq(plateSpin):identity
  if(plateSpin)bodies=bodies.map(b=>turntableBody(b,dishYaw))
  gl.clearColor(sky[0],sky[1],sky[2],1)
  const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.55)
  const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr))
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
  const c=viewBasis(az,el,[0,targetY,0],dist);basis=c
  const a=c.right,b=c.up,d=c.forward,e=c.eye,aspect=w/h,f=1/Math.tan(aspect<.88?.53:.475),fx=f/aspect,fy=f
  const depth=-1.017,off=-.301
  vp=[a[0]*fx,b[0]*fy,depth*d[0],-d[0],a[1]*fx,b[1]*fy,depth*d[1],-d[1],a[2]*fx,b[2]*fy,depth*d[2],-d[2],-dot(a,e)*fx,-dot(b,e)*fy,-depth*dot(d,e)+off,dot(d,e)]
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(u.vp,false,vp);gl.uniform3fv(u.eye,e)
  draw(floor,[0,0,0],identity,brown,3);draw(plate,[0,0,0],dishYaw,white,2)
  gl.enable(gl.BLEND);gl.depthMask(false)
  for(const item of bodies){
   if(item.lost||item.y>2.65||item.x**2+item.z**2>PLATE_RADIUS**2)continue
   draw(shadow,[item.x+.13,.011,item.z-.11],identity,[.38,.096,.17,.27/(.8+item.y)],4)
  }
  gl.depthMask(true);gl.disable(gl.BLEND)
  for(const item of bodies)if(item.y>-8)draw(get(item.seed),[item.x,item.y,item.z],item.q,white,1,item.seed)
  if(hold){
   const item=hold,p=[item.x,item.y,item.z],q=yawq(item.yaw)
   draw(get(item.seed),p,q,white,1,item.seed)
   for(const {tip,q:pose,stretch} of rightChopsticks(c,p,fx,fy))draw(chop,tip,pose,[.44,.206,.29,1],0,stretch)
   gl.enable(gl.BLEND);gl.depthMask(false)
   draw(aim,[item.x,.026,item.z],identity,green,5);draw(aim,[item.x,item.contact+.035,item.z],identity,gold,5)
   gl.depthMask(true);gl.disable(gl.BLEND)
  }
 }
 function project(x,y,z){
  if(!vp)return null
  const k=x*vp[3]+y*vp[7]+z*vp[11]+vp[15]
  return [(1+(x*vp[0]+y*vp[4]+z*vp[8]+vp[12])/k)*.5,(1-(x*vp[1]+y*vp[5]+z*vp[9]+vp[13])/k)*.5]
 }
 function reset(){for(const [b] of meshes.values())gl.deleteBuffer(b);meshes.clear()}
 return {render,project,reset,get basis(){return basis}}
}
export {clamp}

// Software fallback: the same true 3D world and quaternion poses, projected
// and lit into Canvas 2D when WebGL contexts are disabled or unavailable.
const SOFT_PLATE_PROFILE=[[0,-.011],[1.91,-.009],[2.05,-.007],[2.23,-.003],[2.25,-.003],[2.28,-.002],[2.34,-.001],[2.41,0],[2.45,-.016],[2.445,-.063],[2.37,-.101],[2.13,-.219],[1.89,-.27],[1.80,-.27],[1.79,-.34],[1.52,-.34],[1.49,-.242],[0,-.237]]
function tripack(flat){
 const out=[]
 for(let j=0;j<flat.length;j+=18){
  const v=[flat.slice(j,j+3),flat.slice(j+6,j+9),flat.slice(j+12,j+15)]
  if(Math.hypot(...cross(sub(v[1],v[0]),sub(v[2],v[0])))<1e-8)continue
  const n=norm(add(add(flat.slice(j+3,j+6),flat.slice(j+9,j+12)),flat.slice(j+15,j+18)))
  const middle=scale(add(add(v[0],v[1]),v[2]),1/3)
  out.push([v,n,middle])
 }
 return out
}
function createSoftwareView(canvas){
 const ctx=canvas.getContext('2d',{alpha:false})
 if(!ctx)throw Error('Neither WebGL nor Canvas 2D is available.')
 const shapes=new Map(),plate=tripack(lathe(SOFT_PLATE_PROFILE,44))
 const chop=tripack(lathe([[0,0],[.025,0],[.034,.12],[.049,2.56],[.063,3.41],[.059,3.53],[0,3.53]],8))
 const white=[255,247,228],pink=[255,85,132],wood=[115,49,74]
 const light=norm([-.55,1,.72]),identity=[0,0,0,1]
 let basis,depth,fx,fy,w,h,projectPx
 function shade(n,pt,base,kind,seed,facing){
  const l=dot(n,light)
  let energy=1
  if(kind===1){
   const p=(seed%59)*.183
   const lobes=Math.sin((pt[0]+p)*23+Math.sin((pt[2]-.3*p)*18)+(pt[1]+.7*p)*13)*Math.sin((pt[2]-.3*p)*20-(pt[1]+.7*p)*17)
   const shade=l+lobes*.105
   base=mix([194,67,22],[255,149,31],clamp((shade-.10)/.07,0,1))
   base=mix(base,[255,193,58],clamp((shade-.56)/.075,0,1))
   base=mix(base,[255,227,125],clamp((shade-.86)/.13,0,1))
   base=mix(base,[113,38,32],.68*clamp((.24-facing)/.21,0,1))
  }else if(kind===2){
   const radius=Math.hypot(pt[0],pt[2])
   if(pt[1]<-.035||radius>2.412)base=[218,43,99]
   else if(radius>=1.968)base=pink
   else if(radius>1.90)base=[255,177,190]
   energy=l>.24?1:.93
  }else energy=l>.19?1.09:.81
  return 'rgb('+base.map(c=>Math.round(clamp(c*energy,0,255))).join(',')+')'
 }
 function emitMesh(dst,mesh,at,q,base,kind,seed=0,stretch=1){
  const adjust=stretch===1?v=>v:v=>[v[0],v[1]*stretch,v[2]]
  for(const [tri,n,pt] of mesh){
   const t=q===identity?n:rotate(q,stretch===1?n:norm([n[0],n[1]/stretch,n[2]])),m=add(q===identity?pt:rotate(q,adjust(pt)),at)
   const facing=dot(t,norm(sub(basis.eye,m)));if(facing<=0)continue
   const a=tri.map(v=>projectPx(add(q===identity?v:rotate(q,adjust(v)),at)))
   if(a.some(p=>p[2]<.10))continue
   const crumb=kind===1?Math.sin(pt[0]*412.55+pt[1]*261.36+pt[2]*562.24+(seed%93)*7.55):0
   dst.push([a,(a[0][2]+a[1][2]+a[2][2])/3,shade(t,pt,base,kind,seed,facing),crumb])
  }
 }
 function poly(a,fill,stroke=null){
  ctx.beginPath();ctx.moveTo(a[0][0],a[0][1])
  for(let i=1;i<a.length;i++)ctx.lineTo(a[i][0],a[i][1])
  ctx.closePath()
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}
 }
 function circleAt(x,y,z,r,fill,stroke){
  const p=[]
  for(let i=0;i<28;i++){const t=i/28*PI*2;p.push(projectPx([x+r*Math.cos(t),y,z+r*Math.sin(t)]))}
  if(p.every(q=>q[2]>.1))poly(p,fill,stroke)
 }
 function floor(){
  const g=ctx.createLinearGradient(0,0,w,h)
  g.addColorStop(0,'#c4eee4');g.addColorStop(.65,'#8bd1d0');g.addColorStop(1,'#7db9ca')
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  for(let x=-10;x<10;x++)for(let z=-9;z<9;z++){
   const size=.88, o=-.35
   const points=[[x*size,o,z*size],[(x+1)*size,o,z*size],[(x+1)*size,o,(z+1)*size],[x*size,o,(z+1)*size]].map(projectPx)
   if(points.every(p=>p[2]>.18)&&!((x+z)%2))poly(points,'#fffdf629')
  }
  for(let i=5;i>0;i--)circleAt(.17,-.341,-.16,2.45+i*.075,'rgba(44,83,106,.08)',null)

 }
 function drawList(dst){
  dst.sort((a,b)=>b[1]-a[1])
  ctx.lineWidth=.52;ctx.lineJoin='round'
  for(const [a,,col,crumb] of dst){
   poly(a,col,col)
   // Sparse, graphic dashes hint at crispy coating without photo texture.
   if(Math.abs(crumb)>.94){
    const x=a[0][0]*.34+a[1][0]*.38+a[2][0]*.28,y=a[0][1]*.34+a[1][1]*.38+a[2][1]*.28
    const size=Math.min(Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]),Math.hypot(a[0][0]-a[2][0],a[0][1]-a[2][1]))
    const r=Math.min(2.3,size*.23)
    if(r>.67)poly([[x-r,y],[x,y-r*.55],[x+r,y-r*.45],[x+r*.6,y+r*.55]],crumb>0?'#fff0a5a8':'#ab461b76')
   }
  }
 }
 function render({az,el,targetY,dist,bodies,hold,plateSpin=0}){
  const dishYaw=plateSpin?yawq(plateSpin):identity
  if(plateSpin)bodies=bodies.map(b=>turntableBody(b,dishYaw))
  const rect=canvas.getBoundingClientRect(),pixel=Math.min(window.devicePixelRatio||1,1.22)
  w=Math.max(1,Math.round(rect.width*pixel));h=Math.max(1,Math.round(rect.height*pixel))
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  basis=viewBasis(az,el,[0,targetY,0],dist);depth=basis.forward
  const aspect=w/h,f=1/Math.tan(aspect<.88?.53:.475)
  fx=f/aspect;fy=f
  projectPx=v=>{
   const rel=sub(v,basis.eye),d=-dot(rel,depth),den=Math.max(.06,d)
   return [(1+dot(rel,basis.right)*fx/den)*w/2,(1-dot(rel,basis.up)*fy/den)*h/2,d]
  }
  floor()
  const dish=[]
  emitMesh(dish,plate,[0,0,0],dishYaw,white,2)
  drawList(dish)
  // Embossed custard-yellow dots around the strawberry-pink rim.
  for(let i=0;i<18;i++){
   const a=i/18*PI*2-plateSpin
   circleAt(Math.cos(a)*2.19,.004,Math.sin(a)*2.19,.080,'#fff2bb',null)
  }
  for(const b of bodies)if(!b.lost&&b.y<2&&Math.hypot(b.x,b.z)<PLATE_RADIUS-.37){
   circleAt(b.x+.07,.012,b.z-.07,.32,'rgba(72,41,22,.21)',null)
  }
  const pieces=[],get=seed=>{if(!shapes.has(seed))shapes.set(seed,tripack(hull(seed,3,1)));return shapes.get(seed)}
  for(const b of bodies)if(b.y>-6.5)emitMesh(pieces,get(b.seed),[b.x,b.y,b.z],b.q,white,1,b.seed)
  if(hold){
   const b=hold,p=[b.x,b.y,b.z],q=yawq(b.yaw)
   emitMesh(pieces,get(b.seed),p,q,white,1,b.seed)
   for(const {tip,q:pose,stretch} of rightChopsticks(basis,p,fx,fy))emitMesh(pieces,chop,tip,pose,wood,0,0,stretch)
  }
  drawList(pieces)
  if(hold){
   ctx.lineWidth=2.0
   circleAt(hold.x,.023,hold.z,.244,null,'#45dfbe')
   if(hold.contact>.10)circleAt(hold.x,hold.contact+.035,hold.z,.244,null,'#fff0a3')
  }
 }
 function project(x,y,z){if(!projectPx)return null;const p=projectPx([x,y,z]);return [p[0]/w,p[1]/h]}
 return {render,project,reset(){shapes.clear()},get basis(){return basis}}
}
export function createView(canvas){
 let gl
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true})}catch{}
 return gl?createGLView(canvas,gl):createSoftwareView(canvas)
}
