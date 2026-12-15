#!/usr/bin/env node
// Optional authoring step. Reads one self-contained GLB and writes a NEW
// model only. Never connects to a game or copies assets into an installation.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {parse,template,fit}=require('./fit-axles.cjs')
const references=new Map([
  ['light-bee-x',{inches:49.4,url:'https://sur-ron.co.uk/light-bee-x/'}],
  ['ultra-bee-hp',{inches:54.3,url:'https://sur-ron.co.uk/ultra-bee-hp/'}]
])
// Only the exact CC0 models have independently inspected wheel picks.
const studies=new Set([
  'aa161f7992326d23f8bde514007cd56a30aaf0a0dc0aa0285fe692e95a8abf32',
  '728c9b69ab888fd8d29b06f65438511491bb66cb154c092cf231d731c7e4f986'
])
const maxBytes=64*1024*1024
function check(ok,msg) { if(!ok) throw Error(msg) }
function read(file,cap) {
  const stat=fs.statSync(file)
  check(stat.isFile() && stat.size>0 && stat.size<=cap,'Choose a regular file within the size limit.')
  return fs.readFileSync(file)
}
function inspect(bytes) {
  check(bytes.length<=maxBytes && bytes.toString('latin1',0,4)==='glTF','Choose a GLB up to 64 MiB.')
  const scene=parse(bytes)
  const g=scene.g
  check(g.scenes.length===1,'Export only one scene with the bike and no additional objects.')
  const binStart=20+bytes.readUInt32LE(12)
  check(g.buffers?.length===1 && g.buffers[0].uri===undefined &&
    binStart+8<=bytes.length && bytes.readUInt32LE(binStart+4)===0x004e4942 &&
    binStart+8+bytes.readUInt32LE(binStart)===bytes.length,
    'A single embedded binary chunk is required.')
  const len=g.buffers[0].byteLength
  const padding=bytes.length-binStart-8-len
  check(Number.isSafeInteger(len) && len>0 && padding>=0 && padding<4,'Invalid embedded buffer size.')
  check(!(g.images || []).some(i=>i.uri!==undefined),'Pack textures into the GLB binary buffer first.')
  check([...scene.nodes.values()].some(n=>g.meshes?.[n.node.mesh]?.primitives?.length),
    'The default scene has no bike geometry.')
  for (const v of g.bufferViews || []) {
    const offset=v.byteOffset ?? 0
    check(v.buffer===0 && Number.isSafeInteger(offset) && offset>=0 &&
      Number.isSafeInteger(v.byteLength) && v.byteLength>0 && offset+v.byteLength<=len,
      'Invalid buffer view.')
  }
  return scene
}
function sizingTemplate(bytes) {
  const scene=inspect(bytes)
  return {
    source:template(scene),
    verifiedWheelCenters:false,
    note:'Inspect both picks. Select actual tire meshes with bounds or hub pivots with origin. Then set verifiedWheelCenters to true.'
  }
}
// An explicit two-point reference, with no guessed vehicle mesh or donor
// dimensions. Reuse exactly the same rest-pose alignment checks as the fit CLI.
function referencePair(meters) {
  const donor=parse(Buffer.from(JSON.stringify({
    asset:{version:'2.0'},scenes:[{nodes:[0,1]}],
    nodes:[{name:'Rear datum'},{name:'Front datum',translation:[meters,0,0]}]
  })))
  const selection={front:{node:1,mode:'origin'},rear:{node:0,mode:'origin'}}
  return (scene,source)=>fit(scene,donor,{source,donor:selection})
}
function resize(bytes,label,mapping) {
  const ref=references.get(label)
  check(ref,'Select exactly light-bee-x or ultra-bee-hp. The filename never chooses a wheelbase.')
  const scene=inspect(bytes)
  const study=studies.has(scene.sha256)
  if(mapping!==undefined || !study){
    check(mapping?.verifiedWheelCenters===true && mapping.source?.sha256===scene.sha256,
      'External model requires a matching --template JSON with verifiedWheelCenters set to true.')
  }
  const source=mapping===undefined ? template(scene) : mapping.source
  const target=Math.round(ref.inches*25400)/1e6
  const align=referencePair(target)
  const report=align(scene,source)
  const factor=report.uniformScale
  check(Number.isFinite(factor) && factor>=0.0001 && factor<=10000,'Extreme scale. Inspect model units and wheel centres.')
  // Append a parent to the root list without renumbering nodes or altering
  // existing meshes, skin indices, local transforms or animation tracks.
  const g=scene.g
  const wrapper=g.nodes.push({
    name:'E-Moto wheelbase study',
    scale:[factor,factor,factor],children:g.scenes[0].nodes,
    extras:{wheelbaseReference:label,referenceMeters:target,referenceUrl:ref.url,
      sourceSha256:scene.sha256,geometryIdentityVerified:false,engineReady:false}
  })-1
  g.scenes[0].nodes=[wrapper]
  const json=Buffer.from(JSON.stringify(g))
  const pad=Buffer.alloc((4-json.length%4)%4,0x20)
  const header=Buffer.from(bytes.subarray(0,20))
  const binary=bytes.subarray(20+header.readUInt32LE(12))
  const total=header.length+json.length+pad.length+binary.length
  check(total<=maxBytes,'Scaled file exceeds the showroom size limit.')
  header.writeUInt32LE(total,8)
  header.writeUInt32LE(json.length+pad.length,12)
  const output=Buffer.concat([header,json,pad,binary])
  const reloaded=inspect(output)
  const checked=align(reloaded,{...source,sha256:reloaded.sha256})
  check(Math.abs(checked.sourceWheelbase-target)<1e-7,'Scaled GLB failed the wheelbase check.')
  return {output,report:{
    status:'Wheelbase study only',engineReady:false,
    sourceKind:study ? 'CC0 Innerscene sample' : 'User-supplied geometry',
    sourceSha256:scene.sha256,outputSha256:reloaded.sha256,
    reference:label,referenceUrl:ref.url,nominalInches:ref.inches,
    originalMeters:report.sourceWheelbase,nominalMeters:target,measuredMeters:Number(checked.sourceWheelbase.toFixed(9)),
    uniformScale:factor,
    frontNode:report.wheels.front.sourceNode,rearNode:report.wheels.rear.sourceNode,
    warnings:[...report.notes,...report.warnings,'Changing scale does not create a branded model, rider rig, physics or game asset.']
  }}
}
function main(args) {
  if(args.length===2 && args[0]==='--template') {
    console.log(JSON.stringify(sizingTemplate(read(args[1],maxBytes)),null,2))
    return
  }
  check(args.length===3 || args.length===4,
    'Usage: node size-bike.cjs --template INPUT.glb  |  node size-bike.cjs light-bee-x|ultra-bee-hp INPUT.glb NEW.glb [mapping.json]')
  const [label,input,dest,mapfile]=args
  check(path.extname(dest).toLowerCase()==='.glb' && path.resolve(input).toLowerCase()!==path.resolve(dest).toLowerCase() &&
    !path.resolve(dest).slice(path.parse(path.resolve(dest)).root.length).includes(':'),
    'Choose a separate new .glb output path.')
  const mapping=mapfile===undefined ? undefined : JSON.parse(read(mapfile,8*1024*1024).toString('utf8').replace(/^\uFEFF/,''))
  const {output,report}=resize(read(input,maxBytes),label,mapping)
  // Exclusive open avoids a check-then-overwrite race and protects hard links.
  fs.writeFileSync(dest,output,{flag:'wx'})
  console.log(JSON.stringify(report,null,2))
}
if(require.main===module) {
  try { main(process.argv.slice(2)) }
  catch(e) { console.error(e.message);process.exitCode=1 }
}
module.exports={inspect,resize,sizingTemplate}
