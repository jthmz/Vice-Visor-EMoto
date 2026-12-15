#!/usr/bin/env node
// Offline suspension baseline for the measured manual rigs. This uses
// the earlier Light peg adjustment and excludes the runner's newer
// platforms, carriers, seat and tail fitting, and handlebar corrections.
// No model, location, checksum or donor export is embedded in this tool.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const limit = 256 + 65535*28 + 144000*2
const clamp = (x,a,b) => Math.max(a, Math.min(b,x))
const profiles = {
  1:{name:'light-bee-x', donor:0x10D323D555AC74DBn, pivots:[[0,0,0],[0,872,312],[0,311,628],[0,311,-628]]},
  2:{name:'ultra-bee', donor:0x502184DCCEADEC47n, pivots:[[0,0,0],[0,949,373],[0,321,690],[0,327,-690]]}
}
function check(condition, message) {
  if(!condition) throw Error(message)
}

// Bound both allocation and actual bytes read, even if a file changes during I/O.
function read(file, cap) {
  check(fs.lstatSync(file).isFile(),'Expected a regular file')
  const fd = fs.openSync(file,'r')
  try {
    const info = fs.fstatSync(fd)
    check(info.isFile() && info.size>0 && info.size<=cap,'Invalid file size')
    const bytes = Buffer.alloc(info.size+1)
    let offset=0
    while(offset<bytes.length) {
      const n=fs.readSync(fd,bytes,offset,bytes.length-offset,offset)
      if(!n) break
      offset+=n
    }
    check(offset===info.size,'File changed during read')
    return bytes.subarray(0,offset)
  } finally { fs.closeSync(fd) }
}

// Validate every descriptor before touching any geometry. Then validate all
// four arrays, including parts outside the frame-only suspension calculation.
function decode(b,sidecar) {
  check(Buffer.isBuffer(b) && b.length>=256 && b.length<=limit,'Invalid pack size')
  const sha=crypto.createHash('sha256').update(b).digest('hex')
  check(Buffer.isBuffer(sidecar) && sidecar.equals(Buffer.from(sha+'\n','ascii')),'Incorrect checksum sidecar')
  const u=i=>b.readUInt32LE(i)
  const real=i=>{
    const value=b.readFloatLE(i)
    check(Number.isFinite(value) && Math.abs(value)<=5,'Float outside the supported range')
    return value
  }
  const xyz=i=>[real(i),real(i+4),real(i+8)]
  const unit=i=>{
    const v=xyz(i)
    check(Math.abs(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]-1)<.001,'Expected a unit vector')
    return v
  }
  check(b.subarray(0,8).equals(Buffer.from('VVBK0001')) && u(8)===b.length,'Wrong header or file length')
  const profile=profiles[u(12)]
  check(profile && b.readBigUInt64LE(16)===profile.donor,'Unknown bike or mismatched model')
  const nv=u(24), ni=u(28)
  check(nv>=12 && nv<=65535 && ni>=12 && ni<=144000 && ni%3===0 &&
    b.length===256+nv*28+ni*2,'Invalid totals or trailing data')
  check(u(172)===2 && b.subarray(32,64).every(v=>v===0) &&
    b.subarray(64,96).some(v=>v!==0),'Only manual-fit packs with a source digest are supported')
  for(let i=0;i<16;i++) check(real(96+4*i)===(i%5===0?1:0),'Manual fit requires an identity matrix')
  check(unit(160)[1]>0,'Steering axis must point upward')
  const parts=[]
  let end=256, vertices=0, indices=0
  for(let j=0;j<4;j++) {
    const i=176+20*j, pivot=xyz(i), count=u(i+12), size=u(i+16)
    check(count>=3 && count<=nv-vertices && size>=3 && size%3===0 && size<=ni-indices,'Invalid part counts')
    if(j===0) check(pivot.every(v=>v===0),'Frame pivot must be zero')
    // Mirror the runner's f32 millimetre rounding, including negative halves.
    const mm=n=>Math.sign(n)*Math.round(Math.fround(Math.abs(n)*1000))
    check(pivot.every((v,k)=>mm(v)===profile.pivots[j][k]),'Unsupported rider fit or wheel pivots')
    parts.push({offset:end,count,size})
    end+=count*28+size*2
    vertices+=count
    indices+=size
  }
  check(end===b.length && vertices===nv && indices===ni,'Mismatched part totals')
  const points=[], frameIndices=[]
  for(const [j,{offset,count,size}] of parts.entries()) {
    let i=offset
    for(let k=0;k<count;k++,i+=28) {
      const [x,y,z]=xyz(i)
      unit(i+12)
      check(b[i+27]===255,'Expected opaque vertex colors')
      if(j===0) points.push({x,y,z,rgb:b.subarray(i+24,i+27).toString('hex')})
    }
    for(let k=0;k<size;k++,i+=2) {
      const id=b.readUInt16LE(i)
      check(id<count,'Index outside its own part')
      if(j===0) frameIndices.push(id)
    }
  }
  return {points, indices:frameIndices, name:profile.name}
}

const smooth = x => { const t=clamp(x,0,1); return t*t*(3-2*t) }
const ramp = (a,b,x) => smooth((x-a)/(b-a))

function joints(points, indices, light) {
  const parent = points.map((_,i)=>i)
  const seams = new Map()
  function find(i) {
    while(parent[i]!==i) {
      parent[i]=parent[parent[i]]
      i=parent[i]
    }
    return i
  }
  function micron(a) { return Math.sign(a)*Math.round(Math.fround(Math.abs(a)*1e6)) }
  for(const [i,p] of points.entries()) {
    const key = p.rgb+'/'+[p.x,p.y,p.z].map(micron).join('/')
    if(!seams.has(key)) seams.set(key,i)
    parent[i]=seams.get(key)
  }
  for(let i=0;i<indices.length;i+=3) {
    const head=find(indices[i])
    parent[find(indices[i+1])]=head
    parent[find(indices[i+2])]=head
  }
  const groups = new Map()
  for(const [i,p] of points.entries()) {
    const id=find(i)
    if(!groups.has(id)) groups.set(id,{lo:Infinity,hi:-Infinity,top:-Infinity})
    const e=groups.get(id)
    e.lo=Math.min(e.lo,p.z)
    e.hi=Math.max(e.hi,p.z)
    e.top=Math.max(e.top,p.y)
  }
  const drive=light?-.122:-.166, rear=light?-.6275:-.690
  for(const [i,p] of points.entries()) {
    const {lo,hi,top}=groups.get(find(i))
    const trim=p.rgb==='1d1f23'
    if(trim && lo>-.550 && hi<-.230 && top<.660) p.travel=2
    else if(trim && lo>-.160 && hi>.195 && top<.580) p.travel=3
    else if(top>.565) p.travel=0
    else if(p.rgb==='c4ac93' && hi<-.08) p.travel=clamp(((lo+hi)*.5-drive)/(rear-drive),0,1)
    else if(hi<rear+.09) p.travel=1
    else p.travel=lo<-.272?-1:0
  }
  for(let i=0;i<indices.length;i+=3) {
    const w=points[indices[i]].travel
    assert(w===points[indices[i+1]].travel && w===points[indices[i+2]].travel)
  }
}

function cross(a,b,c,out) {
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
  out.x=y*w-z*v
  out.y=z*u-x*w
  out.z=x*v-y*u
}
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z

function verify({name,points,indices}) {
  const light=name==='light-bee-x'
  joints(points,indices,light)
  const ref=light?1.220:.854, radius=light ? .3113 : .3273
  const slope=light ? .1025908:.0725577, intercept=light ? .8395207:.9216862
  const hub=light?-.4638449:-.5443214
  const pivot=light?-.160:-.200, rear=light?-.6275:-.690
  const rest=[], work=points.map(()=>({x:0,y:0,z:0})), normal={}
  for(let j=0;j<indices.length;j+=3) {
    const n={}
    cross(points[indices[j]],points[indices[j+1]],points[indices[j+2]],n)
    assert(dot(n,n)>0,'degenerate source triangle')
    rest.push(n)
  }
  let count=0, flipped=0, collapsed=0, smallest=Infinity, maxError=0
  let gap=Infinity, drift=0
  const fittedScale=light ? 1 : .92
  for(let sample=0;sample<=100;sample++) {
    const dr=(light?-.28:-.20)+sample*(light ? .43:.35)/100
    const stretch=1+dr/hub
    const change=clamp(ref/stretch-1,light?-.25:-.38,light ? .81 : .19)
    const mapped=(d,w)=>stretch*(d+change*(d-hub*w))
    maxError=Math.max(maxError,Math.abs(mapped(hub,1)-hub-dr),Math.abs(mapped(-.467,0)+ref*.467))
    for(let i=0;i<points.length;i++) {
      const p=points[i],q=work[i]
      if(p.travel===2) {
        // The hugger stays at the wheel's unscaled radius. Check all fit
        // scales against the original hub-relative vector in addition to
        // testing the triangles at the default scale.
        const inv=(1+change)/ref
        for(const scale of [.80, .92, 1, 1.20]) {
          const z=(p.z-rear)/scale
          const y=inv*(p.y-radius)/scale+(1-inv)*slope*z
          const hubRelativeY=scale*(stretch*y-(stretch-1)*slope*z)
          drift=Math.max(drift,Math.abs(hubRelativeY-(p.y-radius)),Math.abs(z*scale-(p.z-rear)))
          gap=Math.min(gap,Math.hypot(hubRelativeY,z*scale)-radius)
          if(scale===fittedScale) {
            q.x=p.x/scale
            q.z=rear+z
            q.y=radius+dr+hubRelativeY/scale
          }
        }
        continue
      }
      q.x=p.x
      if(light && Math.abs(p.y-.356)<.023 && Math.abs(p.z+.163)<.025 && Math.abs(p.x)>.084) {
        assert.equal(p.travel,0,'footpeg assigned to moving arm')
        q.x+=Math.sign(p.x)*.020*ramp(.084,.164,Math.abs(p.x))
      }
      q.z=p.z+(!light && p.rgb==='27252b' ? .012:0)
      const guard=p.travel===3
      const mount=light ? .470 : .550
      const y=guard ? mount+(p.y-mount)*(light ? .91 : .95) : p.y
      const w=guard ? 0 : p.travel<0 ? (q.z-pivot)/(rear-pivot) : p.travel
      const hinge=slope*q.z+intercept
      q.y=hinge+mapped(y-hinge,w)
      assert(Number.isFinite(q.x+q.y+q.z))
    }
    for(let j=0;j<indices.length;j+=3) {
      cross(work[indices[j]],work[indices[j+1]],work[indices[j+2]],normal)
      const source=rest[j/3], area2=dot(normal,normal)/dot(source,source)
      if(!(area2>1e-4)) collapsed++
      if(!(dot(normal,source)>0)) flipped++
      smallest=Math.min(smallest,area2)
      count++
    }
  }
  console.log(name)
  console.log(points.length,'body vertices,',indices.length/3,'triangles, 101 positions,',count,'triangle poses')
  console.log('Reversed',flipped,'collapsed below 1% area',collapsed,'minimum area ratio',Math.sqrt(smallest).toFixed(4))
  assert.equal(flipped,0)
  assert.equal(collapsed,0)
  assert(maxError<1e-6,'axle or rider moved beyond tolerance')
  if(gap!==Infinity) {
    assert(drift<1e-6,'hugger changed position relative to the rear hub')
    assert(gap>0,'hugger vertex enters the rear tire envelope')
    console.log('Hugger minimum radial vertex clearance', (gap*1000).toFixed(2),'mm across four rider scales')
  }
  return count
}

function main(files) {
  check(files.length>=1 && files.length<=2,'Usage: node check-suspension.cjs BIKE.vvbike [SECOND.vvbike]')
  let total=0
  const seen=new Set()
  for(const file of files) {
    check(path.extname(file).toLowerCase()==='.vvbike','Expected a .vvbike file')
    const pack=decode(read(file,limit),read(file+'.sha256',65))
    check(!seen.has(pack.name),'Duplicate bike')
    seen.add(pack.name)
    total+=verify(pack)
  }
  console.log('PASS',total,'baseline frame triangle poses. Check the current rider fit and tire contact in the game.')
}

if(require.main===module) {
  try { main(process.argv.slice(2)) }
  catch(e) { console.error(e.message); process.exitCode=1 }
}
module.exports={decode,verify}
