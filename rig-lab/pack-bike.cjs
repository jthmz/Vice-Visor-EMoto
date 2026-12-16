#!/usr/bin/env node
// Build one private, bounded VVBK0001 mesh from split-bike + check-rider output.
// No runtime access, discovery, downloads or writes to an installed profile.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {isDeepStrictEqual}=require('node:util')
const {createHash}=require('node:crypto')
const {inspect}=require('./size-bike.cjs')
const {parse}=require('./fit-axles.cjs')
const {compare}=require('./check-rider.cjs')
const {packedArray}=require('./split-bike.cjs')

const bindings={
  'light-bee-x':{id:1,model:'sanchez',hash:0x10D323D555AC74DBn},
  'ultra-bee':{id:2,model:'manchez',hash:0x502184DCCEADEC47n},
  'volta-72':{id:3,model:'sanchez',hash:0x10D323D555AC74DBn},
  'ember-mx':{id:4,model:'manchez',hash:0x502184DCCEADEC47n}
}
const roles=['frame','steering','front','rear']
const identity=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const sha=b=>createHash('sha256').update(b).digest('hex')
const digest=s=>typeof s==='string' && /^[\da-f]{64}$/.test(s) && /[1-9a-f]/.test(s)
const json=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''))
const vec=(p,n=3)=>Array.isArray(p)&&p.length===n&&p.every(Number.isFinite)
const near=(a,b)=>vec(a)&&vec(b)&&a.every((x,i)=>Math.abs(x-b[i])<1e-6)
const bounded=(n,cap)=>Number.isSafeInteger(n)&&n>0&&n<=cap
const xyz=[0,1,2]
const MAX_GLB=64*1024*1024
function verified(bytes,hash,cap,label) {
  check(Buffer.isBuffer(bytes)&&bounded(bytes.length,cap)&&digest(hash)&&sha(bytes)===hash,
    'Invalid size or SHA-256 for '+label)
  return bytes
}
function validateRig(rig,profile,axles) {
  check(rig.schema===1&&rig.bike===profile.bike&&rig.units==='m'&&rig.up==='+Y'&&
    rig.forward==='+Z'&&rig.right==='-X'&&digest(rig.sourceSha256)&&
    rig.sourceSha256===profile.sourceSha256&&rig.sourceSha256===axles.g.extras?.sourceSha256&&
    bounded(rig.vertices,65535)&&bounded(rig.triangles,48000),'Wrong bike, basis or triangle budget')
  const {frame,steering,front,rear}=rig.parts
  for(const role of roles) {
    const p=rig.parts[role]
    check(p?.file===role+'.glb'&&vec(p.pivot)&&p.pivot.every(x=>Math.abs(x)<5)&&
      bounded(p.vertices,rig.vertices)&&p.vertices>=3&&bounded(p.triangles,rig.triangles),'Check '+role+' descriptor')
  }
  check(frame.pivot.every(x=>x===0)&&front.pivot[2]>rear.pivot[2]+.5&&front.pivot[2]-rear.pivot[2]<=2.5&&
    Math.abs(front.pivot[0]-rear.pivot[0])<.002&&axles.nodes.size===2&&
    near(front.pivot,axles.nodes.get(0)?.world[3])&&near(rear.pivot,axles.nodes.get(1)?.world[3]),
    'Bad frame or hub positions')
  const {steerTop:t,steerBottom:b}=rig
  check(vec(t)&&vec(b)&&t[1]>b[1]+.01,'Missing steering landmarks')
  const d=t.map((x,i)=>x-b[i]), length=Math.hypot(...d)
  check(near(steering.pivot,t.map((x,i)=>(x+b[i])/2))&&
    near(rig.steeringAxis,d.map(x=>x/length)),'Steering axis or pivot changed')
  for(const wheel of [front,rear])
    check(wheel.radius===wheel.pivot[1]&&wheel.radius>.1&&wheel.radius<=1,'Wheel radius must equal hub height')
  for(const key of ['vertices','triangles'])
    check(roles.reduce((n,r)=>n+rig.parts[r][key],0)===rig[key],'Incorrect total '+key)
}
function alignment(binding,profile,rig,axles,evidence) {
  if(profile.mode==='parked-only'||profile.mode==='manual-fit') {
    check(!evidence&&['donorSha256','mappingSha256','fitSha256','riderSha256'].every(k=>!(k in profile)),
      'Uncalibrated checks must have no donor calibration')
    // Manual-fit requests a per-spawn fit screen. It never certifies a ride.
    return {flags:profile.mode==='manual-fit'?2:0,matrix:identity}
  }
  check(profile.mode==='aligned'&&evidence,'Choose an explicit mode or provide an aligned review')
  const donor=parse(verified(evidence.donor,profile.donorSha256,MAX_GLB,'donor export'))
  const mapping=json(verified(evidence.mapping,profile.mappingSha256,8*1024*1024,'mapping'))
  const fit=json(verified(evidence.fit,profile.fitSha256,1024*1024,'fit report'))
  const rider=json(verified(evidence.rider,profile.riderSha256,1024*1024,'rider report'))
  check(donor.sha256!==rig.sourceSha256&&mapping.donor?.model===binding.model&&
    mapping.donor.sha256===donor.sha256&&mapping.source?.sha256===axles.sha256,
    'Donor binding or mapping changed')
  // Regenerate both reports from the measured files. A clean issue list alone
  // cannot establish that the matrix or the selected rider points are correct.
  const {result,review}=compare(rig,axles,donor,mapping)
  Object.assign(review,{rigSha256:profile.rigSha256,fitSha256:profile.fitSha256,
    mappingSha256:profile.mappingSha256})
  const same=(doc,expected)=>isDeepStrictEqual(doc,JSON.parse(JSON.stringify(expected)))
  check(same(fit,result)&&same(rider,review),'Review no longer matches the pinned donor and rig')
  check(!review.issues.length&&!review.warnings.length&&review.status==='Within static tolerances only',
    'Resolve rider, scale and ground warnings before using an aligned bike')
  const matrix=result.sourceWorldToDonorWorld
  check(vec(matrix,16)&&matrix.every(x=>Math.abs(x)<=5)&&matrix[5]>0&&matrix[10]>0,'Invalid donor placement')
  return {flags:1,matrix}
}
// A constant clearcoat affects the reflected highlight, never the base
// pigment. The lab shader supplies its own highlight. Keep the pigment and
// reject any paint that needs extra textures or unknown surface layers.
function supportedLayers(extensions={}) {
  const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
  return object(extensions)&&Object.entries(extensions).every(([name,value])=>{
    if(!object(value))return false
    if(name==='KHR_materials_unlit')return Object.keys(value).length===0
    return name==='KHR_materials_clearcoat'&&Object.entries(value).every(([key,x])=>
      (key==='clearcoatFactor'||key==='clearcoatRoughnessFactor')&&Number.isFinite(x)&&x>=0&&x<=1)
  })
}
function paint(m) {
  const p=m?.pbrMetallicRoughness
  const base=p?.baseColorFactor??[1,1,1,1], glow=m?.emissiveFactor??[0,0,0]
  check(m&&vec(base,4)&&vec(glow)&&base[3]===1&&[...base,...glow].every(v=>v>=0&&v<=1)&&
    (m.alphaMode??'OPAQUE')==='OPAQUE'&&!p?.baseColorTexture&&!p?.metallicRoughnessTexture&&
    !m.emissiveTexture&&!m.normalTexture&&!m.occlusionTexture&&
    supportedLayers(m.extensions),'Use opaque constant materials')
  const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055))
  return Buffer.from([...xyz.map(i=>srgb(Math.min(1,base[i]+glow[i]))),255])
}
function writePart(out,offset,role,bytes,rig,seen) {
  const info=rig.parts[role]
  const {g,nodes}=inspect(verified(bytes,info.sha256,MAX_GLB,info.file))
  const bin=bytes.subarray(28+bytes.readUInt32LE(12))
  check(g.extras?.role===role&&g.extras.sourceSha256===rig.sourceSha256&&near(g.extras.pivot,info.pivot)&&
    g.extras.units==='m'&&g.extras.forward==='+Z'&&g.extras.up==='+Y'&&
    !g.images?.length&&!g.textures?.length&&!g.skins?.length&&!g.animations?.length&&
    nodes.size===g.meshes.length&&nodes.size===g.nodes.length&&nodes.size===g.scenes[0].nodes.length,
    'Expected the original flat '+role+' split')
  let nv=0,ni=0
  const indexStart=offset+info.vertices*28
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
  for(const {index,node:n} of nodes.values()) {
    const key=n.extras?.sourceIndex
    const mesh=g.meshes[n.mesh],p=mesh?.primitives?.[0]
    check(n.mesh===index&&Number.isSafeInteger(key)&&key>=0&&!seen.has(key)&&
      !['translation','matrix','rotation','scale','skin','extensions','children'].some(k=>k in n)&&
      mesh?.primitives?.length===1&&p?.mode===4&&!p.targets&&!p.extensions&&
      Object.keys(p.attributes).sort().join(',')==='NORMAL,POSITION','Unexpected or repeated mesh')
    seen.add(key)
    const pos=packedArray(g,bin,p.attributes.POSITION,false)
    const nor=packedArray(g,bin,p.attributes.NORMAL,false)
    const idx=packedArray(g,bin,p.indices,true)
    const color=paint(g.materials[p.material])
    const added=pos.length/12
    check(pos.length===nor.length&&idx.length%6===0&&nv+added<=info.vertices&&
      ni+idx.length/2<=info.triangles*3,'Geometry outside part budget')
    for(let i=0;i<added;i++) {
      const src=i*12,dst=offset+(nv+i)*28
      let norm=0
      for(const j of xyz) {
        const x=pos.readFloatLE(src+j*4),n=nor.readFloatLE(src+j*4)
        check(Math.abs(x)<5,'Non-finite or extreme local position')
        norm+=n*n
        lo[j]=Math.min(lo[j],x)
        hi[j]=Math.max(hi[j],x)
      }
      check(Math.abs(norm-1)<.0003,'Invalid unit normal')
      pos.copy(out,dst,src,src+12)
      nor.copy(out,dst+12,src,src+12)
      color.copy(out,dst+24)
    }
    for(let i=0;i<idx.length;i+=2) {
      const k=idx.readUInt16LE(i)
      check(k<added,'Index outside its primitive')
      out.writeUInt16LE(nv+k,indexStart+2*ni++)
    }
    nv+=added
  }
  check(nv===info.vertices&&ni===info.triangles*3&&near(lo,info.bounds?.[0])&&near(hi,info.bounds?.[1]),
    'Incorrect '+role+' counts or bounds')
  if(role==='front'||role==='rear') for(const i of [1,2])
    check(Math.abs(lo[i]+info.radius)<.015&&Math.abs(hi[i]-info.radius)<.015,'Bad tire extent')
  return indexStart+ni*2
}
function pack(files,profile,evidence) {
  check(profile?.schema===1&&typeof profile.bike==='string'&&Object.hasOwn(bindings,profile.bike),
    'Expected a declared bike profile')
  const binding=bindings[profile.bike]
  check(profile.model===binding.model,'This bike requires '+binding.model)
  const rig=json(verified(files.get('rig.json'),profile.rigSha256,256*1024,'rig'))
  const axles=parse(verified(files.get('axles.gltf'),rig.axlesSha256,1024*1024,'axles'))
  validateRig(rig,profile,axles)
  const {flags,matrix}=alignment(binding,profile,rig,axles,evidence)
  const bytes=Buffer.alloc(256+28*rig.vertices+6*rig.triangles)
  const floats=(at,xs)=>xs.forEach((v,i)=>bytes.writeFloatLE(v,at+i*4))
  bytes.write('VVBK0001',0,'ascii')
  bytes.writeUInt32LE(bytes.length,8)
  bytes.writeUInt32LE(binding.id,12)
  bytes.writeBigUInt64LE(binding.hash,16)
  bytes.writeUInt32LE(rig.vertices,24)
  bytes.writeUInt32LE(rig.triangles*3,28)
  if(flags===1) Buffer.from(profile.donorSha256,'hex').copy(bytes,32)
  Buffer.from(rig.sourceSha256,'hex').copy(bytes,64)
  floats(96,matrix)
  floats(160,rig.steeringAxis)
  bytes.writeUInt32LE(flags,172)
  const seen=new Set()
  let offset=256
  for(const [i,role] of roles.entries()) {
    const p=rig.parts[role],at=176+20*i
    floats(at,p.pivot)
    bytes.writeUInt32LE(p.vertices,at+12)
    bytes.writeUInt32LE(p.triangles*3,at+16)
    offset=writePart(bytes,offset,role,files.get(p.file),rig,seen)
  }
  check(offset===bytes.length&&seen.size>0&&[...seen].every(k=>k<seen.size),'Incomplete assembly')
  return {name:profile.bike+'.vvbike',bytes,sha256:sha(bytes)}
}
function read(file,cap) {
  const stat=fs.statSync(file)
  check(stat.isFile()&&bounded(stat.size,cap),'Expected a bounded regular input file')
  return fs.readFileSync(file)
}
function loadParts(folder) {
  const names=['rig.json','axles.gltf',...roles.map(r=>r+'.glb')]
  return new Map(names.map(n=>[n,read(path.join(folder,n),
    n==='rig.json'?256*1024:n==='axles.gltf'?1024*1024:MAX_GLB)]))
}
function loadEvidence(folder,donor,mapping) {
  return {fit:read(path.join(folder,'fit.json'),1024*1024),
    rider:read(path.join(folder,'rider.json'),1024*1024),donor:read(donor,MAX_GLB),
    mapping:read(mapping,8*1024*1024)}
}
function save(folder,results) {
  check(results.length>0&&new Set(results.map(x=>x.name)).size===results.length,'Duplicate bike')
  for(const r of results)
    check(Object.keys(bindings).some(b=>b+'.vvbike'===r.name)&&sha(r.bytes)===r.sha256,'Unexpected output')
  fs.mkdirSync(folder)
  for(const {name,bytes,sha256} of results) {
    const target=path.join(folder,name)
    fs.writeFileSync(target,bytes,{flag:'wx'})
    check(sha(fs.readFileSync(target))===sha256,'Output changed on disk')
    fs.writeFileSync(target+'.sha256',sha256+'\n',{flag:'wx',encoding:'ascii'})
    console.log(name,sha256)
  }
}
if(require.main===module) {
  try {
    const [parts,config,out,review,donor,mapping]=process.argv.slice(2)
    check([5,8].includes(process.argv.length),
      'Usage: node pack-bike.cjs PARTS PROFILE.json NEW-FOLDER [REVIEW DONOR.glb MAPPING.json]')
    const profile=json(read(config,65536))
    const result=pack(loadParts(parts),profile,review?loadEvidence(review,donor,mapping):undefined)
    save(out,[result])
  } catch(e) { console.error(e.message); process.exitCode=1 }
}
module.exports={pack,loadParts,loadEvidence,save}
