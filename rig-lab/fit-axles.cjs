#!/usr/bin/env node
// Offline rest-pose alignment. Standard library only. No external buffers, images,
// plugins or game files are loaded. POSITION bounds are estimates, not geometry proof.
'use strict'
const fs = require('node:fs')
const crypto = require('node:crypto')
const check = (ok, message) => { if (!ok) throw Error(message) }
const axes = ['front', 'rear']
const vec = (a,n=3) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
const add = (a,b) => a.map((x,i) => x+b[i])
const sub = (a,b) => a.map((x,i) => x-b[i])
const mul = (a,s) => a.map(x => x*s)
const dot = (a,b) => a.reduce((v,x,i) => v+x*b[i],0)
const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x]
const size = v => Math.hypot(...v)
function unit(v) {
  const n = size(v)
  check(n > 1e-8 && Number.isFinite(n), 'Degenerate wheelbase or vertical axle pair. Check the mapping and Y-up orientation.')
  return mul(v,1/n)
}
const zero = [0,0,0]
const identity = [[1,0,0],[0,1,0],[0,0,1]]
// Matrices have three basis columns and a translation, as in glTF.
const rotate = (m,v) => add(add(mul(m[0],v[0]),mul(m[1],v[1])),mul(m[2],v[2]))
const point = (m,v) => add(rotate(m,v),m[3])
const compose = (a,b) => [...b.slice(0,3).map(v => rotate(a,v)),point(a,b[3])]
const flat = m => m.flatMap((v,i) => [...v,Number(i===3)])
function inverse([x,y,z,p]) {
  const det=dot(x,cross(y,z))
  check(Number.isFinite(det) && Math.abs(det)>size(x)*size(y)*size(z)*1e-9,'Singular donor transform')
  const rows=[cross(y,z),cross(z,x),cross(x,y)].map(row=>mul(row,1/det))
  const basis=identity.map(axis=>rows.map(v=>dot(v,axis)))
  return [...basis,mul(rotate(basis,p),-1)]
}
function local(node) {
  const {matrix:m,translation:t=zero,rotation:q=[0,0,0,1],scale:s=[1,1,1]} = node
  if (m !== undefined) {
    check(vec(m,16) && m[3]===0 && m[7]===0 && m[11]===0 && m[15]===1 &&
      !('translation' in node || 'rotation' in node || 'scale' in node), 'Invalid glTF affine matrix')
    return [0,4,8,12].map(i=>m.slice(i,i+3))
  }
  check(vec(t) && vec(q,4) && vec(s) && Math.abs(size(q)-1)<1e-4, 'Invalid glTF node transform')
  const [x,y,z,w] = mul(q,1/size(q))
  const basis = [
    [1-2*y*y-2*z*z,2*x*y+2*w*z,2*x*z-2*w*y],
    [2*x*y-2*w*z,1-2*x*x-2*z*z,2*y*z+2*w*x],
    [2*x*z+2*w*y,2*y*z-2*w*x,1-2*x*x-2*y*y]
  ]
  return [...basis.map((v,i)=>mul(v,s[i])),t]
}

function read(path,cap) {
  const info = fs.statSync(path)
  check(info.isFile() && info.size > 0 && info.size <= cap, 'Expected a local regular file within size limit')
  return fs.readFileSync(path)
}
function parse(bytes) {
  let text = bytes
  if (bytes.toString('latin1',0,4)==='glTF') {
    check(bytes.length>=20 && bytes.readUInt32LE(4)===2 && bytes.readUInt32LE(8)===bytes.length &&
      bytes.readUInt32LE(16)===0x4e4f534a,'Invalid GLB 2.0 header')
    const end = 20 + bytes.readUInt32LE(12)
    check(end<=bytes.length && end%4===0,'Invalid GLB JSON length')
    text=bytes.subarray(20,end)
    for (let i=end;i<bytes.length;) {
      check(i+8<=bytes.length,'Short GLB chunk')
      i += 8+bytes.readUInt32LE(i)
      check(i<=bytes.length && i%4===0,'Invalid GLB chunk length')
    }
  }
  const g=JSON.parse(text.toString('utf8').replace(/^\uFEFF/,''))
  check(g.asset?.version==='2.0' && Array.isArray(g.nodes) && g.nodes.length<=50000,'Expected glTF 2.0 nodes')
  const roots=g.scenes?.[g.scene ?? 0]?.nodes
  check(Array.isArray(roots) && roots.length,'Missing default scene roots')
  const nodes=new Map()
  function visit(i,parent,depth) {
    check(Number.isInteger(i) && g.nodes[i] && depth<=128 && !nodes.has(i),'Invalid, repeated or cyclic scene node')
    const node=g.nodes[i]
    const world=compose(parent,local(node))
    check(flat(world).every(x=>Number.isFinite(x) && Math.abs(x)<1e10),'Non-finite or extreme scene transform')
    const name=node.name ?? g.meshes?.[node.mesh]?.name ?? ''
    check(typeof name==='string','Invalid node name')
    nodes.set(i,{index:i,name,world,node})
    for(const c of node.children || []) visit(c,world,depth+1)
  }
  for(const root of roots) visit(root,[...identity,zero],0)
  return {g,nodes,sha256:crypto.createHash('sha256').update(bytes).digest('hex')}
}
function suggested(scene,side) {
  const byName=[...scene.nodes.values()].map(n=>[n,n.name.toLowerCase().replace(/[^a-z0-9]/g,'')])
  const match = side==='front' ? /front|wheel(lf|rf|f)$/ : /rear|back|wheel(lr|rr|r)$/
  const hits=byName.filter(([,s])=>match.test(s) && /wheel|tyre|tire|axle/.test(s))
  for(const [pattern,mode] of [[/^vv(front|rear)axle$/,'origin'],[/(tyre|tire)rubber$/,'bounds'],[/wheel|tyre|tire/,'bounds']]) {
    const choices=hits.filter(([n,s])=>pattern.test(s) && (mode==='origin' || n.node.mesh!==undefined))
    if(choices.length===1) {
      const hit=choices[0][0]
      const selection={node:hit.index,mode}
      if(mode==='origin' && hit.node.children?.length) {
        selection.parts=hit.node.children
        const rubber=hits.filter(([n,s])=>selection.parts.includes(n.index) && /tyrerubber$/.test(s))
        if(rubber.length===1) selection.tire=rubber[0][0].index
      } else if(/wheel with knobby tyre and disc - Tyre rubber$/.test(hit.name)) {
        // The included CC0 sample has four co-located materials per wheel.
        const prefix=hit.name.split(' - ')[0]+' - '
        selection.parts=hits.filter(([n])=>n.name.startsWith(prefix)).map(([n])=>n.index)
      }
      return selection
    }
  }
  return {node:null,mode:'origin'}
}
function template(scene) {
  const {sha256,nodes}=scene
  return {sha256,front:suggested(scene,'front'),rear:suggested(scene,'rear'),
    candidates:[...nodes.values()].map(({index,name,node})=>({index,name,mesh:node.mesh}))}
}
function find(scene,id) {
  if(Number.isInteger(id) && scene.nodes.has(id)) return scene.nodes.get(id)
  if(typeof id==='string' && id.length) {
    const matches=[...scene.nodes.values()].filter(x=>x.name===id)
    if(matches.length===1) return matches[0]
  }
  throw Error('Missing or ambiguous wheel node. Use --template and select a unique scene node index.')
}
// Bounds centres are measured in mesh space before transformation. Pick the
// rubber alone, not a wheel group that includes a disc, axle or fork.
function hub(scene,selection) {
  const {index,name,node,world}=find(scene,selection?.node)
  check(['origin','bounds'].includes(selection.mode),'Choose origin or bounds as wheel mode')
  const det=dot(cross(world[0],world[1]),world[2])
  check(Number.isFinite(det) && det!==0,'Singular wheel transform')
  let center=zero
  let radiusY
  if(selection.mode==='bounds') {
    const primitives=scene.g.meshes?.[node.mesh]?.primitives
    check(primitives?.length && node.skin===undefined && !node.extensions?.EXT_mesh_gpu_instancing,
      'Bounds require a rigid wheel mesh. For a verified joint use origin.')
    let lo=[Infinity,Infinity,Infinity], hi=mul(lo,-1)
    for (const primitive of primitives) {
      const p=scene.g.accessors?.[primitive.attributes?.POSITION]
      check(!primitive.targets?.length && p?.type==='VEC3' && p.componentType===5126 && p.count>0 &&
        vec(p.min) && vec(p.max) && p.min.every((v,i)=>v<=p.max[i]),'Need float POSITION bounds without morph targets')
      lo=lo.map((v,i)=>Math.min(v,p.min[i]))
      hi=hi.map((v,i)=>Math.max(v,p.max[i]))
    }
    check(sub(hi,lo).filter(x=>x>0).length>=2,'Degenerate tire bounds')
    center=mul(add(lo,hi),0.5)
    radiusY=dot(sub(hi,lo),world.slice(0,3).map(v=>Math.abs(v[1])))/2
  }
  const worldCenter=point(world,center)
  check(vec(worldCenter),'Invalid wheel centre')
  if(selection.tire!==undefined) {
    const tire=hub(scene,{node:selection.tire,mode:'bounds'})
    check(size(sub(tire.worldCenter,worldCenter))<=Math.max(0.002,tire.radiusY*0.1),
      'Hub and tire centres disagree. Check the wheel selection.')
    radiusY=tire.radiusY
  }
  return {index,name,mode:selection.mode,worldCenter,world,radiusY,mirrored:det<0}
}
function measure(scene,map) {
  check(map && map.front && map.rear,'Expected front and rear wheel mappings')
  check(!map.sha256 || scene.sha256===map.sha256,'Stale mapping. Regenerate --template for this file.')
  const [front,rear]=axes.map(a=>hub(scene,map[a]))
  check(front.index!==rear.index,'Select two different wheels')
  const delta=sub(front.worldCenter,rear.worldCenter)
  const forward=unit(delta), side=unit(cross(forward,[0,1,0]))
  check(Math.abs(forward[1])<0.35,'Unexpected axle slope. Use an upright glTF with +Y up.')
  const basis=[forward,cross(side,forward),side]
  return {front,rear,basis,wheelbase:size(delta)}
}
function fit(source,donor,map={source:template(source),donor:template(donor)}) {
  const a=measure(source,map.source),b=measure(donor,map.donor)
  const scale=b.wheelbase/a.wheelbase
  const rotation=identity.map(axis=>rotate(b.basis,a.basis.map(v=>dot(axis,v))))
  const scaled=rotation.map(v=>mul(v,scale))
  const offset=sub(b.rear.worldCenter,rotate(scaled,a.rear.worldCenter))
  const frame=[...scaled,offset]
  const notes=['Static +Y-up scene estimate. POSITION bounds are declared metadata, not a vertex or collision check.',
    'Roll is resolved from +Y. Confirm axle axes, wheel radius, tire contact, steering, rider, LODs and materials manually.']
  const warnings=[]
  if(source.sha256===donor.sha256) warnings.push('Same file twice. This is a self-check only.')
  if([source,donor].some(scene=>scene.g.animations?.length)) warnings.push('Animations ignored. Only the initial scene pose was compared.')
  if(scale<0.75 || scale>1.25) warnings.push('Large scale change. Verify units and selected wheel nodes.')
  const wheels={}
  const claimed=new Set()
  for (const axis of axes) {
    const s=a[axis], d=b[axis]
    const error=size(sub(point(frame,s.worldCenter),d.worldCenter))
    check(Number.isFinite(error) && error<1e-6*Math.max(1,b.wheelbase),'Unstable axle fit')
    // Bake the source node and scale into a hub-relative mesh, then place
    // with a rotation + translation only. Spin around the hub in between.
    const bake=[...identity.map(v=>mul(v,scale)),mul(s.worldCenter,-scale)]
    const localBake=compose(bake,s.world)
    const toDonorNode=compose(inverse(d.world),frame)
    const ids=map.source[axis].parts ?? []
    check(Array.isArray(ids) && ids.length<=1024,'Expected an array of at most 1024 rigid pieces per wheel')
    const parts=ids.map(id=>{
      const part=find(source,id)
      check(!claimed.has(part.index),'A rotating part cannot belong to both wheels or be repeated')
      claimed.add(part.index)
      check(part.node.skin===undefined && part.node.mesh!==undefined &&
        source.g.meshes?.[part.node.mesh]?.primitives?.length &&
        !part.node.extensions?.EXT_mesh_gpu_instancing &&
        !source.g.meshes[part.node.mesh].primitives.some(p=>p.targets?.length),
        'Choose only rigid, non-instanced meshes for rotating parts')
      return {index:part.index,name:part.name,sourceNodeToScaledHub:flat(compose(bake,part.world)),
        sourceNodeToDonorNode:flat(compose(toDonorNode,part.world))}
    })
    if(s.mirrored || d.mirrored) warnings.push(axis+': mirrored node. Verify winding and axle direction.')
    const tireGap=s.radiusY>0 && d.radiusY>0 ? d.radiusY-scale*s.radiusY : undefined
    if(Math.abs(tireGap)>0.01) warnings.push(axis+': estimated tire gap exceeds 1 cm. Check wheel radius and suspension.')
    wheels[axis]={sourceNode:s.index,sourceName:s.name,sourceMode:s.mode,sourceCenter:s.worldCenter,
      donorNode:d.index,donorName:d.name,donorMode:d.mode,donorCenter:d.worldCenter,
      sourceNodeToScaledHub:flat(localBake),rigidHubToDonorWorld:flat([...rotation,d.worldCenter]),
      sourceNodeToDonorWorld:flat(compose(frame,s.world)),sourceNodeToDonorNode:flat(compose(toDonorNode,s.world)),centerResidual:error,
      sourceVerticalHalfExtent:s.radiusY,donorVerticalHalfExtent:d.radiusY,approximateGroundGap:tireGap,parts}
  }
  return {status:'Alignment estimate only',engineReady:false,units:'glTF scene metres if authored to scale',
    matrixConvention:'column-major, column vectors',sourceSha256:source.sha256,donorSha256:donor.sha256,
    sourceWheelbase:a.wheelbase,donorWheelbase:b.wheelbase,uniformScale:scale,
    sourceWorldToDonorWorld:flat(frame),wheels,notes,warnings}
}
function main(args) {
  const wantMap=args[0]==='--template'
  if(wantMap) args.shift()
  check(args.length===2 || (!wantMap && args.length===3),
    'Usage: node fit-axles.cjs [--template] SOURCE.glb DONOR.gltf [mapping.json]')
  const [source,donor]=args.slice(0,2).map(path=>parse(read(path,64*1024*1024)))
  const map=args[2] ? JSON.parse(read(args[2],8*1024*1024).toString('utf8').replace(/^\uFEFF/,'')) : undefined
  const report=wantMap ? {source:template(source),donor:template(donor)} : fit(source,donor,map)
  console.log(JSON.stringify(report,(k,v)=>{
    check(typeof v!=='number'||Number.isFinite(v),'Non-finite result')
    return v
  },2))
}
if(require.main===module) {
  try { main(process.argv.slice(2)) }
  catch(e) { console.error(e.message); process.exitCode=1 }
}
module.exports={parse,template,fit}
