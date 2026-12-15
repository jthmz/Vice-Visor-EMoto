#!/usr/bin/env node
// Export four independent, pivot-local rigid meshes. No native code, driver,
// browser, donor files or game access. Companion pose math lives in ride.rs.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {inspect} = require('./size-bike.cjs')
const check = (ok, msg) => { if (!ok) throw Error(msg) }
const names = {body:'frame', steer:'steering', fw:'front', rw:'rear'}
const xyz = [0,1,2]
const delta = (p,q) => p.map((x,i)=>x-q[i])
const mean = (p,q) => p.map((x,i)=>(x+q[i])/2)
const point = p => Array.isArray(p) && p.length===3 && p.every(x=>Number.isFinite(x) && Math.abs(x)<5)
const read = (file,cap) => {
  const info = fs.statSync(file)
  check(info.isFile() && info.size>0 && info.size<=cap,'Expected a regular local file within the size limit.')
  return fs.readFileSync(file)
}
function binOf(bytes) { return bytes.subarray(28+bytes.readUInt32LE(12)) }
function glb(doc,chunks) {
  const text = Buffer.from(JSON.stringify(doc))
  const json = Buffer.concat([text,Buffer.alloc((-text.length)&3,32)])
  const bin = Buffer.concat(chunks)
  const head = Buffer.alloc(20), chunk = Buffer.alloc(8)
  ;[0x46546c67,2,28+json.length+bin.length,json.length,0x4e4f534a].forEach((n,i)=>head.writeUInt32LE(n,i*4))
  chunk.writeUInt32LE(bin.length,0)
  chunk.writeUInt32LE(0x004e4942,4)
  return Buffer.concat([head,json,chunk,bin])
}
// Input uses the reduced alignment layout only. Deliberately reject other
// accessors instead of losing UVs, skinning or a transform during export.
function array(doc,bin,id,indices) {
  const a=doc.accessors?.[id], v=doc.bufferViews?.[a?.bufferView]
  const size=indices?2:12, off=v?.byteOffset ?? 0
  check(a && v && (a.byteOffset ?? 0)===0 && !a.normalized && !a.sparse &&
    !a.extensions && !v.extensions && !v.byteStride && off%4===0 &&
    a.componentType===(indices?5123:5126) && a.type===(indices?'SCALAR':'VEC3') &&
    Number.isInteger(a.count) && a.count>0 && v.byteLength===a.count*size,
    'Expected dense float3 positions and normals and packed uint16 indices.')
  return bin.subarray(off,off+v.byteLength)
}
function grouped(scene) {
  const {g,nodes}=scene
  check(g.extras?.forward==='+Z' && g.extras?.up==='+Y' && g.extras?.units==='m',
    'Expected +Z forward, +Y up and metres in scene extras.')
  check(!g.textures?.length && !g.images?.length && !g.animations?.length && !g.skins?.length &&
    nodes.size===g.nodes.length && nodes.size===g.meshes.length && nodes.size===g.scenes[0].nodes.length &&
    Array.isArray(g.materials) && !g.extensionsRequired?.length,
    'Export one flat, rigid, texture-free scene with one mesh per root node.')
  const groups={body:[],steer:[],fw:[],rw:[]}
  const seen=new Set()
  let vertices=0, triangles=0
  for (const {node:n,index} of nodes.values()) {
    const role=n.extras?.assembly
    check(typeof role==='string' && Object.hasOwn(groups,role),'Assign every mesh to body, steer, fw or rw.')
    const mesh=g.meshes[n.mesh]
    check(mesh && mesh.primitives?.length===1 && !seen.has(n.mesh) &&
      !['translation','scale','rotation','matrix','skin','extensions'].some(k=>k in n),
      'Bake all transforms and instance copies before splitting.')
    seen.add(n.mesh)
    const p=mesh.primitives[0]
    check((p.mode??4)===4 && !p.targets && !p.extensions && g.materials[p.material] &&
      Object.keys(p.attributes).sort().join(',')==='NORMAL,POSITION','Expected rigid indexed triangles with constant materials.')
    const count=g.accessors[p.indices].count
    check(count%3===0,'Incomplete triangle.')
    triangles+=count/3
    vertices+=g.accessors[p.attributes.POSITION].count
    check(triangles<=48000 && vertices<=65535,'Reduce the alignment model before splitting.')
    groups[role].push({p,name:n.name,index})
  }
  for (const [key,list] of Object.entries(groups)) check(list.length,'Missing '+names[key]+' assembly.')
  return {groups,vertices,triangles}
}
function encode(g,bin,role,list,pivot,source) {
  const doc={asset:{version:'2.0',generator:'Vice Visor E-Moto / Joe Martin'},
    scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}],
    materials:[],extensionsUsed:g.extensionsUsed,
    extras:{units:'m',up:'+Y',forward:'+Z',role,sourceSha256:source,pivot}}
  const chunks=[], mats=new Map()
  const lo=[Infinity,Infinity,Infinity], hi=lo.map(x=>-x)
  let count=0,triangles=0,maxDrift=0
  function append(data,indices,range={}) {
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:doc.buffers[0].byteLength,
      byteLength:data.length,target:indices?34963:34962})-1
    const pad=Buffer.alloc((-data.length)&3)
    chunks.push(data,pad)
    doc.buffers[0].byteLength+=data.length+pad.length
    return doc.accessors.push({bufferView,count:data.length/(indices?2:12),
      componentType:indices?5123:5126,type:indices?'SCALAR':'VEC3',...range})-1
  }
  for(const {p,name,index} of list) {
    const pos=Buffer.from(array(g,bin,p.attributes.POSITION,false))
    const normals=array(g,bin,p.attributes.NORMAL,false), indices=array(g,bin,p.indices,true)
    check(pos.length===normals.length,'Mismatched normals.')
    const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
    for(let j=0;j<pos.length;j+=12) {
      const length=Math.hypot(...xyz.map(i=>normals.readFloatLE(j+i*4)))
      check(Math.abs(length-1)<1e-4,'Invalid vertex normal.')
      for(const i of xyz) {
        const at=j+4*i, original=pos.readFloatLE(at), local=Math.fround(original-pivot[i])
        check(Math.abs(original)<5 && Number.isFinite(local),'Invalid metric vertex.')
        maxDrift=Math.max(maxDrift,Math.abs(local+pivot[i]-original))
        min[i]=Math.min(min[i],local); max[i]=Math.max(max[i],local)
        lo[i]=Math.min(lo[i],local); hi[i]=Math.max(hi[i],local)
        pos.writeFloatLE(local,at)
      }
    }
    for(let j=0;j<indices.length;j+=2)
      check(indices.readUInt16LE(j)<pos.length/12,'Index outside its primitive.')
    if(!mats.has(p.material)) mats.set(p.material,doc.materials.push(g.materials[p.material])-1)
    const primitive={attributes:{POSITION:append(pos,false,{min,max}),NORMAL:append(normals,false)},
      indices:append(indices,true),material:mats.get(p.material),mode:4}
    const mesh=doc.meshes.push({name,primitives:[primitive]})-1
    doc.scenes[0].nodes.push(doc.nodes.push({mesh,name,extras:{sourceIndex:index}})-1)
    count+=pos.length/12; triangles+=indices.length/6
  }
  check(maxDrift<1e-6,'Part drift exceeds one micrometre.')
  // Some importers subtract the horizontal bounds centre and floor per
  // part. In that case, add the rotated/scaled correction to its mount.
  const groundedOffset=[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]
  const bytes=glb(doc,chunks)
  const saved=inspect(bytes)
  check(saved.nodes.size===list.length,'Failed part round trip.')
  return {bytes,info:{file:role+'.glb',sha256:saved.sha256,pivot,groundedOffset,
    bounds:[lo,hi],vertices:count,triangles,maxRestErrorM:maxDrift}}
}
function split(bytes,spec) {
  const scene=inspect(bytes), bin=binOf(bytes)
  check(spec?.sourceSha256===scene.sha256,'Source hash changed. Review the assembly and anchor assignments.')
  const {front,rear,steerTop,steerBottom}=spec
  check([front,rear,steerTop,steerBottom].every(point),'Four measured XYZ landmarks required.')
  check(front[2]>rear[2]+0.5 && Math.abs(front[0]-rear[0])<0.002 &&
    front[1]>0.1 && rear[1]>0.1 && steerTop[1]>steerBottom[1]+0.01,
    'Check hub positions and headstock direction.')
  const axis=delta(steerTop,steerBottom)
  const {groups,vertices,triangles}=grouped(scene)
  const pivots={body:[0,0,0],steer:mean(steerTop,steerBottom),fw:front,rw:rear}
  const manifest={schema:1,engineReady:false,units:'m',forward:'+Z',up:'+Y',right:'-X',
    sourceSha256:scene.sha256,vertices,triangles,steerTop,steerBottom,
    steeringAxis:axis.map(x=>x/Math.hypot(...axis)),parts:{}}
  const files=new Map()
  for (const [k,list] of Object.entries(groups)) {
    const role=names[k]
    const {bytes:asset,info}=encode(scene.g,bin,role,list,pivots[k],scene.sha256)
    if (k==='fw'||k==='rw') {
      // Axle height is the nominal rolling radius on a shared ground plane.
      // Check actual geometry in all four radial directions, including tread.
      const radius=pivots[k][1]
      for(const i of [1,2]) {
        const [min,max]=info.bounds
        check(Math.abs(min[i]+radius)<0.015 && Math.abs(max[i]-radius)<0.015,
          'The '+role+' wheel geometry disagrees with its hub or radius.')
      }
      info.radius=radius
    }
    manifest.parts[role]=info
    files.set(info.file,asset)
  }
  // Supply measured origins to the existing donor fitter. Individual wheel
  // files now have zero origins, so comparing those two files loses stance.
  const datum={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1]}],nodes:[
    {name:'VV_Front_Axle',translation:front},
    {name:'VV_Rear_Axle',translation:rear}
  ],extras:{sourceSha256:scene.sha256}}
  files.set('axles.gltf',Buffer.from(JSON.stringify(datum,null,2)+'\n'))
  manifest.axlesSha256=createHash('sha256').update(files.get('axles.gltf')).digest('hex')
  files.set('rig.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'))
  return {manifest,files}
}
function save(dir,files) {
  // Only accept a fresh destination. Write the manifest last so a partial
  // copy is never mistaken for a complete conversion.
  fs.mkdirSync(dir)
  for(const [name,data] of files) {
    check(['frame.glb','steering.glb','front.glb','rear.glb','axles.gltf','rig.json'].includes(name),'Unexpected part name.')
    fs.writeFileSync(path.join(dir,name),data,{flag:'wx'})
  }
}
if(require.main===module) {
  try {
    const [input,config,output]=process.argv.slice(2)
    check(process.argv.length===5,'Usage: node split-bike.cjs INPUT.glb LANDMARKS.json NEW-DIRECTORY')
    const spec=JSON.parse(read(config,65536).toString('utf8').replace(/^\uFEFF/,''))
    const {files,manifest}=split(read(input,64*1024*1024),spec)
    save(output,files)
    console.log('Wrote four rigid parts, axle datums and rig.json for '+manifest.triangles+' triangles.')
  } catch(error) { console.error(error.message);process.exitCode=1 }
}
module.exports={split,save,packedArray:array}
