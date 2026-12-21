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
shadow.visible=false
scene.add(shadow)

let model, parts=[], yaw=.52, pitch=.17, zoom=1, spin=false, heading=0, extent=new T.Vector3(2,1,1)
let frame=0, previous=0, mixer, animations=[], playing=false
const draw = () => { if(!frame) frame=requestAnimationFrame(render) }
function render(time) {
  frame=0
  const w=canvas.clientWidth, h=canvas.clientHeight
  if (!w || !h) return
  if (spin) yaw+=Math.min(64,time-previous)*.00042
  if (playing && mixer) mixer.update(Math.min(64,time-previous)*.001)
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
  if (spin || playing) draw()
}
function resize() {
  if (canvas.hidden) return
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  draw()
}
new ResizeObserver(resize).observe($('stage'))
const toggle = (id,on) => $(id).setAttribute('aria-pressed',String(on))
function auto(on) {spin=on;toggle('spin',spin);draw()}
function view(y,p) {yaw=y;pitch=p;zoom=1;auto(false)}
$('orbit').onclick=()=>view(heading+.52,.17)
$('side').onclick=()=>view(heading,0)
$('front').onclick=()=>view(heading+Math.PI/2,0)
$('spin').onclick=()=>auto(!spin)
function play(on) {
  playing=on
  toggle('play',on)
  put('play',on?'Pause':'Play')
  draw()
}
function rest() {
  play(false)
  mixer?.stopAllAction()
}
$('play').onclick=()=>{
  if (!mixer) return
  if (!playing) mixer.clipAction(animations[$('clip').selectedIndex]).play()
  play(!playing)
}
$('clip').onchange=rest
$('rewind').onclick=rest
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
let measuredSpacing=0
function compare() {
  const input=$('target')
  const target=input.valueAsNumber
  if (!(measuredSpacing>0 && Number.isFinite(measuredSpacing)))
    return put('fitResult','Load a model with front and rear wheel labels.')
  if (!input.value || !input.validity.valid)
    return put('fitResult','Enter a target from 1 to 10,000 mm.')
  const actual=measuredSpacing*1000
  const diff=Math.round(target-actual)
  const change=diff===0?'Within 1 mm':Math.abs(diff)+' mm '+(diff>0?'longer':'shorter')
  put('fitResult','Target is '+change+' · Scale to '+(target/actual*100).toFixed(1)+'%')
}
$('target').oninput=compare

function unload() {
  rest()
  auto(false)
  mixer=null
  animations=[]
  $('clip').replaceChildren()
  $('playback').hidden=true
  if (model) {
    for (const item of parts) item.obj.material=item.original
    scene.remove(model)
    dispose(model)
  }
  model=null
  parts=[]
  cursor=null
}

function showViewer(loaded) {
  canvas.hidden=!loaded
  shadow.visible=loaded
  $('welcome').hidden=loaded
  for (const id of ['clear','views','surface']) $(id).disabled=!loaded
  if (loaded) resize()
}
function install(gltf,name) {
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
  compare()
  const factor=2/max
  const root=new T.Group()
  root.add(obj)
  root.position.copy(center).multiplyScalar(-factor)
  root.scale.setScalar(factor)
  unload()
  model=root
  animations=gltf.animations.filter(clip=>clip.tracks.length)
  if (animations.length) {
    mixer=new T.AnimationMixer(obj)
    animations.forEach((clip,i)=>$('clip').add(new Option(clip.name || 'Clip '+(i+1),String(i))))
    $('playback').hidden=false
  }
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
  put('verdict',labeled ?
    'Spacing estimates the distance between group centers. Inspect both axles before rigging.' :
    'Names such as Front wheel and Rear wheel help identify separate wheel geometry.')
  showViewer(true)
  surface('paint')
  view(heading+.52,.17)
}
let serial=0
async function openModel(file) {
  const request=++serial
  let parsed
  try {
    if(!file || !/\.glb$/i.test(file.name) || file.size>limit) throw Error('Choose a .glb file up to 64 MiB.')
    state('Inspecting local geometry…')
    const data=await file.arrayBuffer()
    if (serial!==request) return
    header(data)
    parsed=await new GLTFLoader(manager).parseAsync(data,'')
    if (serial!==request) return dispose(parsed.scene)
    install(parsed,'Local   /   '+file.name)
    state('Local view only. No uploads or game changes.')
  } catch (err) {
    if (parsed?.scene && (!model || parsed.scene.parent!==model)) dispose(parsed.scene)
    if (serial===request) {
      if(!model) {put('name','Load failed');put('summary','No geometry loaded')}
      state('Could not open model. '+String(err.message).slice(0,120),true)
    }
  }
}
for (const id of ['open','choose']) {
  $(id).disabled=false
  $(id).onclick=()=>$('file').click()
}
$('file').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(file) openModel(file)
}
$('clear').onclick=()=>{
  ++serial
  unload()
  showViewer(false)
  for (const id of ['tris','meshes','materials','clips','joints','fw','rw','fork','spacing']) put(id,'—')
  measuredSpacing=0
  compare()
  surface('paint')
  put('scale','Bounds in meters')
  put('summary','Open a model to inspect it')
  put('verdict','')
  put('name','Local file viewer')
  state('Model cleared. Choose another local file.')
}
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
