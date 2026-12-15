#!/usr/bin/env node
// Private, local authoring only. Blender receives geometry arrays, never the source scene.
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {isDeepStrictEqual} = require('node:util')
const {inspect} = require('../../rig-lab/size-bike.cjs')
const {split, packedArray, save:saveParts} = require('../../rig-lab/split-bike.cjs')
const {pack, save:savePack} = require('../../rig-lab/pack-bike.cjs')

const bindings = {'light-bee-x':'sanchez', 'ultra-bee':'manchez'}
// These are the packed sRGB identifiers consumed by the runtime, before lighting.
// Work per primitive, including when two primitives share one original material.
const palette = {
  tread:'111111', rim:'262731', wire:'afb4ba', rotor:'afb4ba',
  alloy:'afb4ba', chrome:'dadde2', steel:'666774', brass:'c4ac93',
  frame:'444551', seat:'27252b', rubber:'17181b', caliper:'50545c',
  enamel:'262731', pearl:'f6f6f8', yellow:'ffe81b', trim:'1d1f23',
  gold:'d99947', display:'0b1418', smoke:'515667', led:'ffffff',
  ruby:'ff3030', amber:'fd800b', sleeve:'ff7a1a'
}
const check = (ok,msg) => { if (!ok) throw Error(msg) }
const sha = b => createHash('sha256').update(b).digest('hex')
const json = o => Buffer.from(JSON.stringify(o,null,2)+'\n')
// JSON.stringify turns -0 into 0. Preserve the sign on the landmark axes
// used by split(), or a second conversion can change zero-valued vertices.
function landmarksFile(spec) {
  const lines = ['  "sourceSha256": '+JSON.stringify(spec.sourceSha256)]
  for (const name of ['front','rear','steerTop','steerBottom']) {
    const xyz = spec[name].map(n=>Object.is(n,-0)?'-0':String(n))
    lines.push('  "'+name+'": ['+xyz.join(', ')+']')
  }
  return Buffer.from('{\n'+lines.join(',\n')+'\n}\n')
}
function read(file,cap) {
  const stat = fs.statSync(file)
  check(stat.isFile() && stat.size>0 && stat.size<=cap,'Invalid input size for '+path.basename(file))
  return fs.readFileSync(file)
}
function material(name) {
  const linear = [...Buffer.from(palette[name],'hex')].map(byte=>{
    const x = byte/255
    return x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4
  })
  return {name:'E-Moto '+name,pbrMetallicRoughness:{baseColorFactor:[...linear,1]}}
}
function selected(g,args) {
  const repairs = new Set(), finishes = new Map()
  let manual = false
  for (let i=0;i<args.length;i++) {
    const flag = args[i]
    if (flag==='--manual-fit') { manual=true; continue }
    check(flag==='--repair' || flag==='--finish','Unknown option '+flag)
    const key = args[++i]
    check(/^(0|[1-9]\d*)$/.test(key) && g.nodes[key],'Expected a valid zero-based node index')
    const index = Number(key)
    if (flag==='--repair') {
      check(g.nodes[index].extras.assembly==='body','Only rigid body solids can be repaired')
      repairs.add(index)
    } else {
      const finish = args[++i]
      check(Object.hasOwn(palette,finish),'Choose a finish from '+Object.keys(palette).join(', '))
      check(!finishes.has(index),'Repeated finish for node '+index)
      finishes.set(index,finish)
    }
  }
  check(repairs.size || finishes.size,'Select at least one --repair or --finish node')
  return {repairs,finishes,manual}
}
function bmesh(blender,request) {
  if (!Object.keys(request).length) return {}
  const exe = path.resolve(blender)
  check(fs.statSync(exe).isFile(),'Pass the path to a trusted Blender executable')
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),'emoto-frame-'))
  const source = path.join(temp,'selected.json'), result = path.join(temp,'result.json')
  try {
    fs.writeFileSync(source, JSON.stringify(request), {flag:'wx'})
    const run = spawnSync(exe,['--background','--factory-startup','--disable-autoexec','--threads','1',
      '--python-exit-code','1','--python',path.join(__dirname,'repair.py'),'--',source,result],
      {shell:false,windowsHide:true,timeout:120000,encoding:'utf8'})
    if (run.error) throw run.error
    check(run.status===0,'Blender stopped. '+[run.stdout,run.stderr].join('\n').slice(-1200))
    return JSON.parse(read(result,16*1024*1024).toString('utf8'))
  } finally {
    for (const file of [source,result]) fs.rmSync(file,{force:true})
    fs.rmdirSync(temp)
  }
}
function decode(bytes,indices) {
  const step = indices ? 2 : 4
  return Array.from({length:bytes.length/(3*step)},(_,i)=>[0,1,2].map(k=>{
    const at = step*(i*3+k)
    return indices ? bytes.readUInt16LE(at) : bytes.readFloatLE(at)
  }))
}
// Duplicate a position only at a split normal. Check that each original face
// kept the same corners in the same order, apart from a winding reversal.
function corrections(g,bin,options,blender) {
  const primitive = i => g.meshes[g.nodes[i].mesh].primitives[0]
  const request = {}, buffers = new Map(), report = {}
  for (const index of options.repairs) {
    const {attributes:a,indices} = primitive(index)
    request[index] = {positions:decode(packedArray(g,bin,a.POSITION,false),false),
      normals:decode(packedArray(g,bin,a.NORMAL,false),false),
      triangles:decode(packedArray(g,bin,indices,true),true)}
  }
  const result = bmesh(blender,request)
  const refs = new Map()
  for (const m of g.meshes) for (const p of m.primitives) {
    for (const id of [p.attributes.POSITION,p.attributes.NORMAL,p.indices]) {
      const key=g.accessors[id].bufferView
      refs.set(key,(refs.get(key)||0)+1)
    }
  }
  function replace(id,bytes,count) {
    const a = g.accessors[id], key = a.bufferView
    check(refs.get(key)===1,'Separate shared buffers before repairing this mesh')
    buffers.set(key,bytes)
    a.count=count
    // Preserve optional accessor bounds using the actual stored values.
    // Split corners change the referenced indices and the normal extrema.
    if (a.min || a.max) {
      const scalar=a.type==='SCALAR', width=scalar?1:3
      const lo=Array(width).fill(Infinity), hi=Array(width).fill(-Infinity)
      for (let i=0;i<count*width;i++) {
        const k=i%width, v=scalar ? bytes.readUInt16LE(i*2) : bytes.readFloatLE(i*4)
        lo[k]=Math.min(lo[k],v)
        hi[k]=Math.max(hi[k],v)
      }
      if (a.min) a.min=lo
      if (a.max) a.max=hi
    }
  }
  for (const index of options.repairs) {
    const {positions,triangles} = request[index]
    const r=result[index], count=positions.length
    const order=Array.from({length:count},(_,j)=>j).concat(r.duplicates)
    check(order.length<=65535 && order.length===r.normals.length &&
      triangles.length===r.triangles.length && order.every(i=>Number.isInteger(i)&&i>=0&&i<count),
      'Invalid corner count or position reference')
    const {attributes:a,indices} = primitive(index)
    const old = packedArray(g,bin,a.POSITION,false)
    const pos=Buffer.alloc(12*order.length), nor=Buffer.alloc(pos.length)
    const idx=Buffer.alloc(6*triangles.length)
    for (const [i,source] of order.entries()) {
      old.copy(pos,12*i,12*source,12*source+12)
      check(r.normals[i].length===3 && Math.abs(Math.hypot(...r.normals[i])-1)<1e-4,
        'Expected unit normals')
      for (let k=0;k<3;k++) nor.writeFloatLE(r.normals[i][k],12*i+k*4)
    }
    let reversed=0
    for (const [i,t] of r.triangles.entries()) {
      const [x,y,z] = triangles[i]
      const [a,b,c] = t.map(j=>order[j])
      check(t.length===3 && a===x && ((b===y&&c===z)||(b===z&&c===y)),'Triangle geometry changed')
      if (b===z) reversed++
      for (let k=0;k<3;k++) idx.writeUInt16LE(t[k],6*i+2*k)
    }
    check(r.reversedFaces===reversed,'Face audit mismatch')
    report[index]={shells:r.shells,inconsistentEdges:r.inconsistentEdges,
      reversedFaces:reversed,splitCorners:r.duplicates.length}
    if (!reversed) continue
    replace(a.POSITION,pos,order.length)
    replace(a.NORMAL,nor,order.length)
    replace(indices,idx,triangles.length*3)
  }
  for (const [index,name] of options.finishes) {
    const desired=material(name)
    const found=g.materials.findIndex(m=>isDeepStrictEqual(m,desired))
    primitive(index).material=found<0?g.materials.push(desired)-1:found
  }
  return {buffers,report}
}
function encode(g,bin,changed) {
  const pieces=[]
  let size=0
  for (const [i,view] of g.bufferViews.entries()) {
    const offset=view.byteOffset??0
    const bytes=changed.get(i)??bin.subarray(offset,offset+view.byteLength)
    const pad=Buffer.alloc((-bytes.length)&3)
    check(size+bytes.length+pad.length<=64*1024*1024,'Reduced file exceeds the GLB limit')
    view.byteOffset=size
    view.byteLength=bytes.length
    pieces.push(bytes,pad)
    size+=bytes.length+pad.length
  }
  g.buffers[0].byteLength=size
  const body=Buffer.from(JSON.stringify(g)), pad=Buffer.alloc((-body.length)&3,32)
  const words=(...ns)=>{
    const bytes=Buffer.alloc(ns.length*4)
    ns.forEach((n,i)=>bytes.writeUInt32LE(n,4*i))
    return bytes
  }
  const n=body.length+pad.length
  return Buffer.concat([words(0x46546c67,2,28+n+size,n,0x4e4f534a),body,pad,words(size,0x004e4942),...pieces])
}
function prepare(blender,source,landmarks,bike,args) {
  check(Object.hasOwn(bindings,bike),'Choose light-bee-x or ultra-bee')
  const original=split(source,landmarks)
  const {g}=inspect(source)
  const options=selected(g,args)
  const bin=source.subarray(28+source.readUInt32LE(12))
  const {buffers,report}=corrections(g,bin,options,blender)
  const bytes=buffers.size||options.finishes.size ? encode(g,bin,buffers) : source
  const sourceSha256=sha(bytes)
  const {front,rear,steerTop,steerBottom}=landmarks
  const spec={sourceSha256,front,rear,steerTop,steerBottom}
  const {files,manifest}=split(bytes,spec)
  for (const [part,info] of Object.entries(manifest.parts)) {
    const prev=original.manifest.parts[part]
    check(isDeepStrictEqual(info.pivot,prev.pivot) && isDeepStrictEqual(info.bounds,prev.bounds) &&
      info.triangles===prev.triangles,'Unexpected fit change in '+part)
  }
  manifest.bike=bike
  files.set('rig.json',json(manifest))
  const profile={schema:1,bike,model:bindings[bike],mode:options.manual?'manual-fit':'parked-only',
    sourceSha256,rigSha256:sha(files.get('rig.json'))}
  const result=pack(files,profile)
  const audit={inputSha256:landmarks.sourceSha256,sourceSha256,packSha256:result.sha256,
    bike,mode:profile.mode,repairs:report,finishes:Object.fromEntries(options.finishes),
    vertices:manifest.vertices,triangles:manifest.triangles}
  return {bytes,spec,files,profile,result,audit}
}
function main(args) {
  if (args[0]==='--list' && args.length===2) {
    const {g,sha256}=inspect(read(args[1],64*1024*1024))
    console.log('SHA-256',sha256)
    for (const [i,node] of g.nodes.entries()) console.log(i,node.extras?.assembly,JSON.stringify(node.name||''))
    return
  }
  check(args.length>=7,'Usage: node prepare-bike.cjs BLENDER INPUT.glb LANDMARKS.json BIKE NEW-DIRECTORY [--repair INDEX] [--finish INDEX NAME] [--manual-fit]')
  const [blender,input,pins,bike,out,...flags]=args
  check(!fs.existsSync(out),'Choose a new output folder')
  const source=read(input,64*1024*1024)
  const landmarks=JSON.parse(read(pins,65536).toString('utf8').replace(/^\uFEFF/,''))
  const {bytes,spec,files,profile,result,audit}=prepare(blender,source,landmarks,bike,flags)
  fs.mkdirSync(out)
  const write=(name,data)=>fs.writeFileSync(path.join(out,name),data,{flag:'wx'})
  write('bike.glb',bytes)
  write('landmarks.json',landmarksFile(spec))
  write('profile.json',json(profile))
  saveParts(path.join(out,'parts'),files)
  savePack(path.join(out,'pack'),[result])
  write('audit.json',json(audit))
  console.log(audit)
}
if (require.main===module) {
  try { main(process.argv.slice(2)) }
  catch (e) { console.error(e.message); process.exitCode=1 }
}
module.exports={prepare,main,landmarksFile}
