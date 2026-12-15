#!/usr/bin/env node
// Synthetic tetrahedron with one reversed face. No donor or bike model is needed.
'use strict'
const assert = require('node:assert/strict')
const {fixture} = require('../../rig-lab/fixture-bike.cjs')
const {prepare,landmarksFile} = require('./prepare-bike.cjs')
const {pack} = require('../../rig-lab/pack-bike.cjs')

function solid(flipCount) {
  return fixture((doc,parts)=>{
    const vertices = [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]]
    for (const [i,p] of vertices.entries()) for (const [j,v] of p.entries()) {
      parts[0].writeFloatLE(v*.12+(j===1?.38:0),12*i+4*j)
      parts[1].writeFloatLE(v/Math.sqrt(3),12*i+4*j)
    }
    const tri = [[0,2,1],[0,1,3],[1,2,3],[0,3,2]]
    if (flipCount===1) {
      // Split seams on this tetrahedron change the normal extrema.
      const c=Math.fround(1/Math.sqrt(3))
      Object.assign(doc.accessors[1],{min:[-c,-c,-c],max:[c,c,c]})
      Object.assign(doc.accessors[2],{min:[0],max:[3]})
    }
    parts[2]=Buffer.alloc(24)
    for (const [i,t] of tri.entries()) {
      if (i<flipCount) t.reverse()
      t.forEach((v,j)=>parts[2].writeUInt16LE(v,6*i+2*j))
    }
    doc.accessors[2].count=12
    doc.bufferViews[2].byteLength=24
    doc.buffers[0].byteLength+=12
    for (const view of doc.bufferViews.slice(3)) view.byteOffset+=12
  })
}

const blender=process.argv[2]
assert(blender,'Usage: node test-blender.cjs BLENDER')
const [bytes,pins]=solid(1)
pins.front[0]=-0
assert.deepEqual(JSON.parse(landmarksFile(pins)),pins)
const copy=Buffer.from(bytes)
const run=(opts=[],pair=[bytes,pins],bike='light-bee-x')=>prepare(blender,...pair,bike,opts)
const repaired=run(['--repair','0'])
assert.equal(repaired.profile.mode,'parked-only')
assert.deepEqual(repaired.audit.repairs[0],{shells:1,inconsistentEdges:3,reversedFaces:1,splitCorners:3})
assert.equal(repaired.audit.vertices,19)
assert.equal(repaired.audit.triangles,10)
const end=20+repaired.bytes.readUInt32LE(12)
const scene=JSON.parse(repaired.bytes.subarray(20,end))
const normals=scene.accessors[1], indices=scene.accessors[2]
const normalStart=end+8+scene.bufferViews[normals.bufferView].byteOffset
const indexStart=end+8+scene.bufferViews[indices.bufferView].byteOffset
assert(normals.max[0]>Math.fround(1/Math.sqrt(3)))
for (let k=0;k<3;k++) {
  const values=Array.from({length:normals.count},(_,i)=>repaired.bytes.readFloatLE(normalStart+12*i+4*k))
  assert.equal(normals.min[k],Math.min(...values))
  assert.equal(normals.max[k],Math.max(...values))
}
const refs=Array.from({length:indices.count},(_,i)=>repaired.bytes.readUInt16LE(indexStart+2*i))
assert.deepEqual(indices.min,[Math.min(...refs)])
assert.deepEqual(indices.max,[Math.max(...refs)])
assert.notEqual(repaired.audit.sourceSha256,pins.sourceSha256)
assert.deepEqual(bytes,copy)
assert.deepEqual(pack(repaired.files,repaired.profile),repaired.result)
const repeated=run(['--repair','0'],[repaired.bytes,repaired.spec])
assert.equal(repeated.audit.repairs[0].inconsistentEdges,0)
assert.equal(repeated.audit.repairs[0].reversedFaces,0)
assert.deepEqual(repeated.result,repaired.result)
const inside=run(['--repair','0','--manual-fit'],solid(4),'ultra-bee')
assert.equal(inside.audit.repairs[0].reversedFaces,4)
assert.equal(inside.audit.repairs[0].splitCorners,0)
assert.equal(inside.profile.mode,'manual-fit')
assert.equal(inside.result.bytes.readUInt32LE(172),2)
assert.equal(inside.result.name,'ultra-bee.vvbike')
const painted=run(['--finish','0','pearl','--finish','2','tread'],solid(0))
const resprayed=run(['--finish','0','pearl','--finish','2','tread'],[painted.bytes,painted.spec])
assert.deepEqual(resprayed.result,painted.result)
const colors=painted.result.bytes
// Original shared material stays white on fork and rear wheel.
let offset=256
for(const [part,hex] of ['f6f6f8ff','ffffffff','111111ff','ffffffff'].entries()) {
  const count=colors.readUInt32LE(188+part*20)
  for (let j=0;j<count;j++,offset+=28) assert.equal(colors.subarray(offset+24,offset+28).toString('hex'),hex)
  offset+=colors.readUInt32LE(192+part*20)*2
}
assert.equal(offset,colors.length)
assert.throws(()=>run(['--repair','0'],fixture()),/closed, manifold/)
assert.throws(()=>run(['--repair','0'],[bytes,{...pins,sourceSha256:'0'.repeat(64)}]),/Source hash/)
assert.throws(()=>run(['--repair','3']),/body/)
assert.throws(()=>run(['--finish','2','unknown']),/finish/)
assert.throws(()=>run(['--finish','-1','frame']),/index/)
assert.throws(()=>run(['--finish','0','pearl','--finish','0','seat']),/Repeated/)
assert.throws(()=>run(['--manual-fit']),/Select at least/)
assert.throws(()=>run(['--aligned']),/Unknown option/)
console.log('Passed winding, split corners, accessor bounds, inward shell, repeat export, palette isolation, pack and invalid-input checks.')
