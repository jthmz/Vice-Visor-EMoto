import * as T from 'three'
import { GLTFLoader } from 'gltf-loader'
import { group, header, limit } from 'inspect'

const $ = id => document.getElementById(id)
const put = (id,value) => $(id).textContent = value
const state = (message, error = false) => {
  put('status', message)
  $('status').classList.toggle('error', error)
}
const canvas = $('canvas'), scene = new T.Scene()
let renderer
try {
  renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true})
} catch {
  put('name','3D unavailable')
  put('summary','WebGL 2 required')
  state('Enable hardware acceleration or try a recent desktop browser.', true)
  throw Error('WebGL 2 unavailable')
}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.3
const camera = new T.OrthographicCamera(-1,1,1,-1,.01,50)
const manager = new T.LoadingManager()
manager.setURLModifier(url => {
  if (!/^(?:blob:|data:)/i.test(url)) throw Error('External requests blocked.')
  return url
})
scene.add(new T.HemisphereLight(0xfff9ff,0x9e87cc,1.75))
function light(rgb,x,y,z,strength) {
  const sun = new T.DirectionalLight(rgb,strength)
  sun.position.set(x,y,z)
  scene.add(sun)
}
light(0xffedd6,3,5,3,2.1)
light(0xff4b9b,-3,1,-2,2.4)
light(0x64faff,3,1,-1,1.2)
light(0xffffff,2,3,4,1.55)
const gradient = document.createElement('canvas')
gradient.width = gradient.height = 128
const ctx = gradient.getContext('2d')
const g = ctx.createRadialGradient(64,64,1,64,64,64)
g.addColorStop(0,'#030013ec')
g.addColorStop(.6,'#03001399')
g.addColorStop(1,'#03001300')
ctx.fillStyle=g
ctx.fillRect(0,0,128,128)
const shadow = new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(gradient),transparent:true,depthWrite:false
}))
shadow.rotation.x = -Math.PI/2
scene.add(shadow)

let model, parts=[], yaw=.52, pitch=.17, zoom=1, spin=false, heading=0, extent=new T.Vector3(2,1,1)
let frame=0, previous=0, mixer, rolling=false
const draw = () => { if(!frame) frame=requestAnimationFrame(render) }
function render(time) {
  frame=0
  const w=canvas.clientWidth, h=canvas.clientHeight
  if (!w || !h) return
  if (spin) yaw+=Math.min(64,time-previous)*.00042
  if (rolling && mixer) mixer.update(Math.min(64,time-previous)*.001)
  previous=time
  const span=Math.hypot(extent.x,extent.z)
  const half=Math.max(extent.y*1.35, span*1.19*h/w,
    (extent.y*Math.cos(pitch)+span*Math.abs(Math.sin(pitch)))*1.08)*.5/zoom
  camera.top=half
  camera.bottom=-half
  camera.right=half*w/h
  camera.left=-camera.right
  camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(8)
  camera.lookAt(0,0,0)
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
  if (spin || rolling) draw()
}
new ResizeObserver(()=>{
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  draw()
}).observe($('stage'))
const toggle = (id,on) => $(id).setAttribute('aria-pressed',String(on))
function auto(on) {spin=on;toggle('spin',spin);draw()}
function view(y,p) {yaw=y;pitch=p;zoom=1;auto(false)}
$('orbit').onclick=()=>view(heading+.52,.17)
$('side').onclick=()=>view(heading,0)
$('front').onclick=()=>view(heading+Math.PI/2,0)
$('spin').onclick=()=>auto(!spin)
$('axles').onclick=()=>{
  if(!mixer) return
  rolling=!rolling
  toggle('axles',rolling)
  draw()
}
function scale(factor) {zoom=T.MathUtils.clamp(zoom*factor,.35,6);draw()}
$('out').onclick=()=>scale(.8)
$('in').onclick=()=>scale(1.25)
canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  scale(Math.exp(-Math.sign(e.deltaY)*.12))
},{passive:false})
let cursor
canvas.onpointerdown=e=>{
  auto(false)
  canvas.setPointerCapture(e.pointerId)
  cursor=[e.clientX,e.clientY,e.pointerId]
}
canvas.onpointermove=e=>{
  if (cursor?.[2]!==e.pointerId) return
  yaw-=(e.clientX-cursor[0])*.008
  pitch=T.MathUtils.clamp(pitch+(e.clientY-cursor[1])*.006,-1.4,1.4)
  cursor=[e.clientX,e.clientY,e.pointerId]
  draw()
}
canvas.onlostpointercapture=()=>{cursor=null}

const paint = {
  fw:new T.MeshBasicMaterial({color:0x63ffe4}),
  rw:new T.MeshBasicMaterial({color:0xff639e}),
  inactive:new T.MeshStandardMaterial({color:0x34304a,roughness:.72}),
  wire:new T.MeshBasicMaterial({wireframe:true,color:0xacffef}),
}
function surface(style) {
  for(const part of parts) {
    part.obj.material=style==='paint' ? part.original : style==='wire' ? paint.wire :
      paint[part.kind] || paint.inactive
  }
  for (const id of ['paint','wheels','wire']) toggle(id,id===style)
  draw()
}
for (const id of ['paint','wheels','wire']) $(id).onclick=()=>surface(id)

function dispose(root) {
  const disposed=new Set()
  const free=obj=>{
    if (!obj || disposed.has(obj)) return
    obj.dispose?.()
    disposed.add(obj)
  }
  root.traverse(obj=>{
    if (obj.geometry) free(obj.geometry)
    for(const m of [obj.material].flat()) {
      if (!m || disposed.has(m)) continue
      for (const map of Object.values(m)) if (map?.isTexture) {
        map.image?.close?.()
        free(map)
      }
      free(m)
    }
    free(obj.skeleton)
  })
}
// Only the bundled design has these known panel locations. Dropped models
// retain all of their materials and UVs.
let restoreStudy=()=>{}
let measuredSpacing=0
function reference(which){
  const lb=which==='lbx'
  toggle('lbx',lb)
  toggle('ultra',!lb)
  $('specs').href='https://sur-ron.co.uk/'+(lb?'light-bee-x/':'ultra-bee-hp/')
  const m=(lb?49.4:54.3)*.0254
  const diff=Math.round((m-measuredSpacing)*1000)
  put('fitResult', measuredSpacing>0 && Number.isFinite(measuredSpacing)
    ? 'Target '+m.toFixed(3)+' m · '+(diff===0?'Within 1 mm':Math.abs(diff)+' mm '+(diff>0?'longer':'shorter'))+' · Scale to '+(m/measuredSpacing*100).toFixed(1)+'%'
    : 'Identify both wheel groups to estimate a scale.')
}
for(const id of ['lbx','ultra']) $(id).onclick=()=>reference(id)
function customKit(gltf,rows) {
  const pieces=new Map(rows.map(r=>[gltf.parser.associations.get(r.obj)?.meshes,r]))
  const panel=pieces.get(27)
  if (!panel) return ()=>{}
  const geometry=panel.obj.geometry
  const pos=geometry.getAttribute('position'),stockUV=geometry.getAttribute('uv')
  const plateUV=stockUV.clone()
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const front=x>.65
    const u=front ? .5-z/.207 : .5+Math.sign(z)*(x-.299+(y-.657)*.18)/.286
    const v=front ? .5+(y-.996)/.18 : .5+(y-.657-(x-.299)*.18)/.151
    plateUV.setXY(i,u,v)
  }
  const plate=document.createElement('canvas')
  plate.width=768
  plate.height=512
  const pen=plate.getContext('2d'),map=new T.CanvasTexture(plate)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const label=new T.MeshBasicMaterial({map})
  const main=new T.MeshStandardMaterial({metalness:.15,roughness:.45})
  const trim=new T.MeshStandardMaterial({metalness:.17,roughness:.35})
  const choices=[['#243565','#ffca30'],['#182746','#209fff'],['#b5c7d7','#b265ff']]
  const originals=new Map()
  function recolor(i,material) {
    const item=pieces.get(i)
    if(!item)return
    if(!originals.has(item))originals.set(item,item.original)
    item.original=material
  }
  function reset(){
    geometry.setAttribute('uv',stockUV)
    for(const [item,mat] of originals)item.original=mat
  }
  let selected=0
  function pick(index) {
    selected=index
    reset()
    for(let i=0;i<4;i++)toggle('kit'+i,i===index)
    $('number').disabled=index===3
    if (index!==3) {
      const [base,accent]=choices[index]
      main.color.set(base)
      trim.color.set(accent)
      trim.emissive.set(accent).multiplyScalar(.18)
      pen.fillStyle='#101323'
      pen.fillRect(0,0,768,512)
      pen.fillStyle=accent
      pen.fillRect(0,0,768,92)
      pen.fillRect(0,460,768,52)
      pen.fillStyle='#111326'
      pen.textAlign='center'
      pen.font='italic 900 54px Arial'
      pen.fillText('VICE  VISOR',384,70)
      pen.fillStyle='#fff'
      pen.font='italic 900 375px Arial Black, Arial'
      pen.fillText($('number').value||'86',370,408,640)
      map.needsUpdate=true
      geometry.setAttribute('uv',plateUV)
      for(const i of [0,10,26])recolor(i,main)
      for(const i of [1,11,14,21,22])recolor(i,trim)
      recolor(27,label)
    }
    surface('paint')
  }
  $('kits').hidden=false
  for(let i=0;i<4;i++)$('kit'+i).onclick=()=>pick(i)
  $('number').oninput=e=>{
    e.target.value=e.target.value.replace(/\D/g,'').slice(0,3)
    pick(selected)
  }
  pick(0)
  return ()=>{
    reset()
    for(let i=0;i<4;i++)$('kit'+i).onclick=null
    $('number').oninput=null
    $('kits').hidden=true
    for(const m of [main,trim,label,map])m.dispose()
  }
}
function install(gltf,name,sample) {
  const obj=gltf.scene
  obj.updateMatrixWorld(true)
  const bounds=new T.Box3().setFromObject(obj,true)
  const size=bounds.getSize(new T.Vector3())
  const max=Math.max(size.x,size.y,size.z)
  const center=bounds.getCenter(new T.Vector3())
  const rows=[], materials=new Set(), counts={fw:0,rw:0,fork:0}
  let triangles=0, joints=0
  obj.traverse(child=>{
    if (child.isBone) joints++
    if (!child.isMesh) return
    const geom=child.geometry
    triangles+=(geom.index || geom.attributes.position).count*(child.isInstancedMesh?child.count:1)/3
    for (const m of [child.material].flat()) materials.add(m)
    let kind
    for(let p=child;p && !kind;p=p.parent) kind=group(p.name)
    if (kind) counts[kind]++
    rows.push({obj:child, original:child.material, kind})
  })
  if(!rows.length || !Number.isFinite(max) || max<=0 || !Number.isFinite(center.length()))
    throw Error('No usable mesh in the default scene.')
  // Wheel names are hints. These measurements describe the resting mesh,
  // not a rig's axle transforms or any in-game physics.
  const labeled=counts.fw>0 && counts.rw>0
  function axis(kind) {
    const box=new T.Box3()
    for (const item of rows) if(item.kind===kind) {
      const geo=item.obj.geometry
      if (!geo.boundingBox) geo.computeBoundingBox()
      box.union(geo.boundingBox.clone().applyMatrix4(item.obj.matrixWorld))
    }
    return box.getCenter(new T.Vector3())
  }
  const delta=labeled ? axis('fw').sub(axis('rw')) : null
  const span=delta && Math.hypot(delta.x,delta.z)
  heading=span>0 ? Math.atan2(-delta.z,delta.x) : size.x<size.z ? Math.PI/2 : 0
  put('spacing',span>0 ? '~'+span.toFixed(3)+' m' : 'Unidentified')
  measuredSpacing=span
  reference($('ultra').getAttribute('aria-pressed')==='true'?'ultra':'lbx')
  const factor=2/max
  const root=new T.Group()
  root.add(obj)
  root.position.copy(center).multiplyScalar(-factor)
  root.scale.setScalar(factor)
  if (model) {
    restoreStudy()
    for (const item of parts) item.obj.material=item.original
    scene.remove(model)
    dispose(model)
  }
  model=root
  rolling=false
  toggle('axles',false)
  mixer?.stopAllAction()
  const clip=gltf.animations.find(c=>c.name==='VV_AxleCheck')
  mixer=clip ? new T.AnimationMixer(obj) : null
  if (mixer) mixer.clipAction(clip).play()
  $('axles').disabled=!mixer
  parts=rows
  scene.add(model)
  extent.copy(size).multiplyScalar(factor)
  shadow.position.y=-extent.y*.5-.007
  shadow.scale.set(Math.max(extent.x,.4)*1.5,Math.max(extent.z,.4)*1.55,1)
  put('name',name)
  put('tris',Math.round(triangles).toLocaleString('en-US'))
  put('meshes',rows.length)
  put('materials',materials.size)
  put('clips',gltf.animations.length)
  put('scale','X × Y × Z   /   '+size.toArray().map(n=>n.toFixed(3)).join(' × ')+' m')
  put('joints',joints)
  for(const [k,n] of Object.entries(counts)) put(k,n ? n+' mesh'+(n===1?'':'es') : 'Unidentified')
  put('summary',labeled?'Both wheel labels found':'Check wheel labels')
  put('verdict',mixer ?
    'Choose Side and Roll wheels to check both axle pivots. The chain stays fixed in this study.' :
    labeled ? 'Spacing estimates the distance between group centers. Inspect both axles before rigging.' :
    'Look for separate wheel geometry. Names such as Front wheel and Rear wheel help identify parts.')
  surface('paint')
  restoreStudy=sample ? customKit(gltf,rows) : ()=>{}
  view(heading+.52,.17)
}
let serial=0
async function openModel(file) {
  const request=++serial
  let parsed
  try {
    if(file && (!/\.glb$/i.test(file.name) || file.size>limit)) throw Error('Choose a .glb file up to 64 MiB.')
    state('Inspecting local geometry…')
    const data=file ? await file.arrayBuffer() :
      Uint8Array.from(atob($('sample').textContent), c=>c.charCodeAt(0)).buffer
    header(data)
    parsed=await new GLTFLoader(manager).parseAsync(data,'')
    if (serial!==request) return dispose(parsed.scene)
    install(parsed,file ? 'Local   /   '+file.name : 'Study 01   /   Innerscene • Electric dirt bike', !file)
    state('Local view only. No uploads or game changes.')
  } catch (err) {
    if (parsed?.scene && parsed.scene.parent!==model) dispose(parsed.scene)
    if (serial===request) {
      if(!model) {put('name','Load failed');put('summary','No geometry loaded')}
      state('Could not open model. '+String(err.message).slice(0,120),true)
    }
  }
}
$('open').onclick=()=>$('file').click()
$('file').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(file) openModel(file)
}
$('reset').onclick=()=>openModel(null)
window.ondragover=e=>{
  e.preventDefault()
  $('drop').hidden=false
}
window.ondragleave=e=>{if (!e.relatedTarget) $('drop').hidden=true}
window.ondrop=e=>{
  e.preventDefault()
  $('drop').hidden=true
  if(e.dataTransfer.files[0]) openModel(e.dataTransfer.files[0])
}
openModel(null)
