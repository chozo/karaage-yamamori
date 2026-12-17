import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('results dock is outside the touchable scene; actual game retains its pile for two-axis swipes and explicit retry',async()=>{
 const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8')
 const css=await readFile(new URL('../dist/style.css',import.meta.url),'utf8')
 const scene=html.match(/<section id="stage"[\s\S]*?<\/section>/)[0]
 assert.match(scene,/<canvas id="scene"/)
 assert.match(scene,/<b id="celebrationCount">0<\/b>個を盛り付け達成！/)
 assert.match(css,/#finale\{[^}]*pointer-events:none/)
 assert.match(css,/animation:paper-fall[^;}]*infinite/)
 assert.equal((scene.match(/--paper:/g)||[]).length,48)
 assert.doesNotMatch(scene,/#?end|class="scrim"/)
 assert.match(html,/<section class="counter"[\s\S]*?<section id="end" class="resultDock"/)
 assert.match(css,/#scene\{[^}]*touch-action:none/)
 assert.match(css,/#scene\{[^}]*inset:0/)
 const ids=new Map(),callbacks=new Map(),store=new Map()
 const f=()=>{}
 let frame,now=performance.now(),signature=0,foodTriangles=0
 const ctx={
  beginPath:f,closePath:f,stroke:f,arc:f,setTransform:f,clearRect:f,translate:f,setLineDash:f,
  fillRect(_x,_y,w,h){if(w>100&&h>100){signature=0;foodTriangles=0}},
  createLinearGradient(){return {addColorStop:f}},
  moveTo(x,y){signature=(signature*1.529+x*.71+y*.49)%1e8},
  lineTo(x,y){signature=(signature*1.111+x*.73+y*.42)%1e8},
  fill(){
   const rgb=/^rgb\((\d+),(\d+),(\d+)\)$/.exec(this.fillStyle)
   if(rgb&&+rgb[1]>+rgb[2]*1.30&&+rgb[2]>+rgb[3]*1.32)foodTriangles++
  }
 }
 const mapctx=Object.fromEntries(Object.keys(ctx).map(k=>[k,f]))
 const doc={hidden:false,activeElement:null,getElementById(id){return ids.get(id)},addEventListener:f}
 for(const [id] of [...html.matchAll(/id="([^"]+)"/g)].map(match=>[match[1]])){
  const attrs=new Map(),classes=new Set(),isMap=id==='map'
  let content=''
  const item={id,hidden:id==='end',disabled:false,get textContent(){return content},set textContent(value){content=String(value)},
   style:{},classList:{add:(...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),contains:n=>classes.has(n)},
   focus(){doc.activeElement=item},
   contains(node){return node!==null&&(node.id==='drop'||node.id==='turn')},
   setAttribute:(a,v)=>attrs.set(a,v),getAttribute:a=>attrs.get(a),
   getContext(kind){return kind==='2d'?(isMap?mapctx:ctx):null},
   getBoundingClientRect(){return isMap?{left:0,top:0,width:180,height:135}:{left:0,top:0,width:390,height:560}},
   clientWidth:390,clientHeight:560,captured:null,
   setPointerCapture(id){this.captured=id}
  }
  ids.set(id,item)
 }
 const replace={window:{devicePixelRatio:1,performance},document:doc,devicePixelRatio:1,
  requestAnimationFrame:fn=>{frame=fn},addEventListener:(event,fn)=>callbacks.set(event,fn),
  localStorage:{getItem:key=>key==='karaage-mute'?'1':store.get(key),setItem:(key,value)=>store.set(key,value)}}
 const globals=Object.fromEntries(Object.keys(replace).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]))
 try{
  for(const [key,value] of Object.entries(replace))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})
  await import('../dist/game.mjs')
  const $=id=>ids.get(id),tick=()=>frame(now+=1000/30)
  const until=(predicate,limit=240)=>{for(let i=0;i<limit&&!predicate();i++)tick();assert.ok(predicate(),'the game must respond within eight simulated seconds')}
  assert.equal($('end').hidden,true)
  // 最初はタイトル画面。山盛りが皿ごと回り、置く操作は効かない。
  assert.equal($('title').hidden,false)
  assert.ok($('game').classList.contains('titling'))
  assert.equal($('drop').disabled,true)
  tick();const titleStart=signature
  assert.ok(foodTriangles>20,'the title shows a heaped pile of fried chicken')
  for(let i=0;i<6;i++)tick()
  assert.notEqual(signature,titleStart,'the heaped plate turns on the title screen')
  $('drop').onclick();tick()
  assert.equal($('score').textContent,'0')
  $('start').onclick()
  assert.equal($('title').hidden,true)
  assert.ok(!$('game').classList.contains('titling'))
  assert.equal($('drop').disabled,false)
  $('drop').onclick()
  until(()=>$('score').textContent==='1')
  assert.equal($('misses').textContent,'0')
  const p=(id,x,y)=>({pointerId:id,pointerType:'touch',clientX:x,clientY:y})
  const spill=expected=>{
   for(let i=0;i<8&&$('misses').textContent!==String(expected);i++){
   const edge=p(64,176,67.5)
   $('map').onpointerdown(edge);$('map').onpointerup(edge)
   $('drop').focus()
   $('drop').onclick()
    until(()=>$('end').hidden===false||!$('drop').disabled)
   }
   assert.equal($('misses').textContent,String(expected))
  }
  spill(1)
  assert.equal($('end').hidden,true)
  assert.equal($('finale').hidden,true)
  assert.equal($('drop').disabled,false)
  assert.ok(Number($('score').textContent)>=1,'previous chicken remains after a miss')
  const firstScore=Number($('score').textContent)
  const center=p(65,90,67.5)
  $('map').onpointerdown(center);$('map').onpointerup(center)
  $('drop').onclick()
  until(()=>$('score').textContent===String(firstScore+1))
  assert.equal($('misses').textContent,'1')
  spill(2)
  assert.equal($('end').hidden,true)
  assert.equal($('finale').hidden,true)
  assert.equal($('drop').disabled,false)
  spill(3)
  assert.equal($('end').hidden,false)
  assert.equal($('playControls').hidden,true)
  assert.equal($('drop').disabled,true)
  assert.equal($('turn').disabled,true)
  assert.ok($('game').classList.contains('reviewing'))
  const score=$('score').textContent
  assert.ok(Number(score)>=1)
  assert.equal($('result').textContent,score)
  assert.equal($('celebrationCount').textContent,score)
  assert.equal($('finale').hidden,false)
  assert.equal(doc.activeElement.id,'resultTitle','losing must not move focus to the retry button')
  assert.match($('scene').getAttribute('aria-label'),/最後の唐揚げの山/)
  // Finish the visible off-plate fall, then the review camera manipulates a fixed scene.
  for(let i=0;i<66;i++)tick()
  assert.equal($('best').textContent,score)
  const initialRotation=signature
  for(let i=0;i<12;i++)tick()
  assert.notEqual(signature,initialRotation,'the plate turns by itself after the fall')
  const retained=foodTriangles,old=signature
  assert.ok(retained>0,'the final render still contains real fried-chicken geometry')
  $('scene').onpointerdown(p(17,140,170))
  assert.equal($('scene').captured,17)
  for(let i=0;i<12;i++)tick()
  assert.equal(signature,old,'touch pauses the turntable for inspection')
  $('scene').onpointermove(p(17,234,170));tick()
  const afterX=signature
  assert.notEqual(afterX,old)
  assert.ok(foodTriangles>0)
  $('scene').onpointermove(p(17,234,221));tick()
  assert.notEqual(signature,afterX)
  const afterY=signature
  $('scene').onpointerup(p(17,234,221))
  tick()
  assert.notEqual(signature,afterY,'auto-rotation resumes on the next frame after lifting a finger')
  assert.equal($('score').textContent,score)
  assert.equal($('end').hidden,false)
  callbacks.get('keydown')({code:'Space',target:{tagName:'H2'},preventDefault:f})
  $('drop').onclick()
  tick()
  assert.equal($('score').textContent,score)
  assert.equal($('end').hidden,false)
  $('again').onclick()
  tick()
  assert.equal($('score').textContent,'0')
  assert.equal($('misses').textContent,'0')
  assert.equal($('best').textContent,score)
  assert.equal($('end').hidden,true)
  assert.equal($('finale').hidden,true)
  assert.equal($('playControls').hidden,false)
  assert.equal($('drop').disabled,false)
  // ゲームオーバーの結果から「タイトルへ戻る」で、タイトル画面に戻れる。
  $('drop').onclick()
  until(()=>$('score').textContent==='1')
  for(let i=0;i<3&&$('end').hidden;i++)spill(i+1)
  assert.equal($('end').hidden,false)
  let prevented=false
  $('toTitle').onclick({preventDefault(){prevented=true}})
  assert.ok(prevented,'returning to the title does not reload the page')
  tick()
  assert.equal($('title').hidden,false)
  assert.ok($('game').classList.contains('titling'))
  assert.equal($('end').hidden,true)
  assert.equal($('score').textContent,'0')
  assert.equal($('misses').textContent,'0')
  assert.equal($('titleBest').textContent,$('best').textContent)
  $('start').onclick()
  assert.equal($('title').hidden,true)
  assert.equal($('drop').disabled,false)
 }finally{
  for(const [k,d] of Object.entries(globals))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]
 }
})
