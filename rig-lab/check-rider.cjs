#!/usr/bin/env node
// A perfect hub match can still put the rider above the seat.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {fit,parse} = require('./fit-axles.cjs')
const finite = p => Array.isArray(p) && p.length===3 && p.every(Number.isFinite)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const check = (ok,message) => { if (!ok) throw Error(message) }
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''))
const encode = value => Buffer.from(JSON.stringify(value,null,2)+'\n')
const sub = (a,b) => a.map((x,i)=>x-b[i])
const norm = a => Math.hypot(...a)
const keys = ['seat','handLeft','handRight','footLeft','footRight']
function read(file,cap) {
  const stat=fs.statSync(file)
  check(stat.isFile() && stat.size>0 && stat.size<=cap,'Unexpected file size for '+file)
  return fs.readFileSync(file)
}
function project(m,point) {
  const v=[0,1,2].map(i=>m[i]*point[0]+m[i+4]*point[1]+m[i+8]*point[2]+m[i+12])
  check(finite(v),'Invalid pivot projection')
  return v
}
function compare(rig,source,donor,mapping) {
  check(rig.schema===1 && rig.forward==='+Z' && rig.up==='+Y' &&
    rig.right==='-X' && rig.units==='m','Expected a split-bike rig in metres')
  check(source.sha256===rig.axlesSha256 && source.sha256===mapping.source?.sha256 &&
    source.g.extras?.sourceSha256===rig.sourceSha256 &&
    donor.sha256===mapping.donor?.sha256 && donor.sha256!==source.sha256,
    'Mismatched axle, map or donor file')
  const result=fit(source,donor,mapping)
  const ids=mapping.donor.contacts
  check(ids && new Set(keys.map(k=>ids[k])).size===keys.length,
    'Identify five different seat, grip and peg marker nodes')
  const floor=mapping.donor.groundY
  check(Number.isFinite(floor),'Measure groundY in donor scene coordinates')
  const m=result.sourceWorldToDonorWorld
  const gaps={}, contacts={}, warnings=[...result.warnings], issues=[]
  for (const side of ['front','rear']) {
    const src=rig.parts[side], wheel=result.wheels[side]
    check(finite(src.pivot) && norm(sub(src.pivot,wheel.sourceCenter))<.0001 &&
      Number.isFinite(src.radius) && src.radius>0,'Check '+side+' hub mapping and radius')
    const clearance=wheel.donorCenter[1]-floor-src.radius*result.uniformScale
    check(Number.isFinite(clearance),'Unbounded tire gap')
    gaps[side]=clearance*1000
    if (Math.abs(clearance)>.015) issues.push(side+' tire misses the road plane by over 15 mm')
  }
  const f=result.wheels.front.donorCenter, r=result.wheels.rear.donorCenter
  check(f[2]>r[2] && Math.abs(f[0]-r[0])<.05 && f[1]>floor && r[1]>floor,
    'Use an upright donor facing +Z, with both hubs above the ground')
  for (const name of keys) {
    const ref=rig.contacts?.[name]
    const parent=name.startsWith('hand')?'steering':'frame'
    check(ref?.part===parent && finite(ref.local) && finite(rig.parts[parent].pivot),
      'Missing or invalid pivot-local contact for '+name)
    // Explicit node origins in scene coordinates, including all parents.
    const target=donor.nodes.get(ids[name])?.world[3]
    check(finite(target),'Missing donor marker for '+name)
    const projected=project(m,ref.local.map((v,i)=>v+rig.parts[parent].pivot[i]))
    const deltaMm=sub(target,projected).map(v=>1000*v)
    check(finite(deltaMm),'Non-finite displacement at '+name)
    const distanceMm=norm(deltaMm)
    contacts[name]={target,projected,deltaMm,distanceMm}
    if (distanceMm>30) issues.push(name+' is more than 30 mm from the donor marker')
  }
  for (const pair of ['hand','foot']) {
    const l=contacts[pair+'Left'], h=contacts[pair+'Right']
    check(l.target[0]>h.target[0] && l.projected[0]>h.projected[0],
      'Reversed or coincident '+pair+' markers. Rider right is -X.')
  }
  if (result.uniformScale<.9 || result.uniformScale>1.1) issues.push('Scale change exceeds 10%')
  const review={schema:1,engineReady:false,status:issues.length || warnings.length ?
    'Review alignment':'Within static tolerances only',groundGapMm:gaps,contacts,
    uniformScale:result.uniformScale,issues,warnings,donorSha256:donor.sha256}
  return {result,review}
}
function main(args) {
  check(args.length===4,'Usage: node check-rider.cjs PARTS DONOR.gltf MAPPING.json NEW-FOLDER')
  const [parts,file,map,output]=args
  const rigBytes=read(path.join(parts,'rig.json'),256*1024)
  const source=parse(read(path.join(parts,'axles.gltf'),1024*1024))
  const donor=parse(read(file,64*1024*1024))
  const mapping=read(map,8*1024*1024)
  const {result,review}=compare(json(rigBytes),source,donor,json(mapping))
  const fitBytes=encode(result)
  Object.assign(review,{rigSha256:sha(rigBytes),fitSha256:sha(fitBytes),mappingSha256:sha(mapping)})
  fs.mkdirSync(output)
  fs.writeFileSync(path.join(output,'fit.json'),fitBytes,{flag:'wx'})
  fs.writeFileSync(path.join(output,'rider.json'),encode(review),{flag:'wx'})
  console.log(review.status)
  for (const [key,v] of Object.entries(review.contacts)) console.log(key,v.distanceMm.toFixed(1),'mm')
  for (const [key,v] of Object.entries(review.groundGapMm)) console.log(key+' road gap',v.toFixed(1),'mm')
  for (const reason of [...review.issues,...review.warnings]) console.warn(reason)
  if (review.issues.length || review.warnings.length) process.exitCode=2
}
if (require.main===module) {
  try { main(process.argv.slice(2)) } catch (err) { console.error(err.message); process.exitCode=1 }
}
module.exports={compare}
