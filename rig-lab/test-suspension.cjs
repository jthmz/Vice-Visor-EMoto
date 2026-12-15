'use strict'
// In-memory triangles only. The first six-byte index list makes the next
// part start at an unaligned offset, as permitted by VVBK0001.
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {decode,verify}=require('./check-suspension.cjs')

function fixture(ultra) {
  const b=Buffer.alloc(256+12*28+12*2)
  b.write('VVBK0001')
  b.writeUInt32LE(b.length,8)
  b.writeUInt32LE(ultra?2:1,12)
  b.writeBigUInt64LE(ultra?0x502184DCCEADEC47n:0x10D323D555AC74DBn,16)
  b.writeUInt32LE(12,24)
  b.writeUInt32LE(12,28)
  b[64]=1
  for(let i=0;i<4;i++) b.writeFloatLE(1,96+20*i)
  b.writeFloatLE(1,164)
  b.writeUInt32LE(2,172)
  const pivots=ultra
    ? [[0,0,0],[0,.949,.373],[0,.321,.69],[0,.327,-.69]]
    : [[0,0,0],[0,.872,.312],[0,.311,.6275],[0,.311,-.6275]]
  for(let j=0;j<4;j++) {
    const at=176+j*20,base=256+j*90
    for(let i=0;i<3;i++) {
      b.writeFloatLE(pivots[j][i],at+4*i)
      b.writeFloatLE(i===1 ? .3 : .26,base+i*28+4)
      b.writeFloatLE(i===2?-.18:-.62,base+i*28+8)
      b.writeFloatLE(1,base+i*28+12)
      b[base+i*28+27]=255
      b.writeUInt16LE(i,base+84+i*2)
    }
    b.writeUInt32LE(3,at+12)
    b.writeUInt32LE(3,at+16)
  }
  return b
}
const checksum=b=>Buffer.from(createHash('sha256').update(b).digest('hex')+'\n')
function reject(change, reason) {
  const b=fixture(false)
  change(b)
  assert.throws(()=>decode(b,checksum(b)),reason)
}
for(const ultra of [false,true]) {
  const b=fixture(ultra)
  assert.equal(verify(decode(b,checksum(b))),101)
  assert.throws(()=>decode(b,checksum(b).subarray(0,64)),/checksum/)
  assert.throws(()=>decode(b,checksum(fixture(!ultra))),/checksum/)
  // Distinguish disconnected trim pieces by the whole triangle. One
  // represents the hugger, the other the skid plate under the motor.
  const trim=fixture(ultra)
  for(let i=0;i<3;i++) {
    const pos=256+i*28
    trim.writeFloatLE(i===1 ? .63 : .59,pos+4)
    trim.writeFloatLE(i===2 ? -.29 : -.36,pos+8)
    trim.set([29,31,35],pos+24)
  }
  const hugger=decode(trim,checksum(trim))
  assert.equal(verify(hugger),101)
  assert(hugger.points.every(p=>p.travel===2))
  trim.writeFloatLE(.31,260)
  trim.writeFloatLE(-.48,264)
  assert.throws(()=>verify(decode(trim,checksum(trim))),/tire envelope/)
  trim.writeFloatLE(-.12,264)
  trim.writeFloatLE(.46,288)
  trim.writeFloatLE(.22,292)
  trim.writeFloatLE(.30,316)
  trim.writeFloatLE(.19,320)
  const guard=decode(trim,checksum(trim))
  assert.equal(verify(guard),101)
  assert(guard.points.every(p=>p.travel===3))
}
for(const n of [0,8,255,256+65535*28+144000*2+1]) {
  const b=Buffer.alloc(n)
  assert.throws(()=>decode(b,checksum(b)),/size/)
}
reject(b=>{b[0]=0},/header/)
reject(b=>{b.writeUInt32LE(256,8)},/length/)
reject(b=>{b.writeUInt32LE(3,12)},/bike/)
reject(b=>{b[16]=0},/model/)
reject(b=>{b.writeUInt32LE(65536,24)},/totals/)
reject(b=>{b.writeUInt32LE(13,28)},/totals/)
reject(b=>{b[32]=1},/manual-fit/)
reject(b=>{b[64]=0},/digest/)
reject(b=>{b.writeFloatLE(.1,108)},/identity/)
reject(b=>{b.writeFloatLE(-1,164)},/axis/)
reject(b=>{b.writeUInt32LE(1,172)},/manual-fit/)
reject(b=>{b.writeFloatLE(.02,176)},/pivot/)
reject(b=>{b.writeFloatLE(.001,196)},/fit/)
reject(b=>{b.writeUInt32LE(0xffffffff,188)},/part counts/)
reject(b=>{b.writeUInt32LE(4,192)},/part counts/)
reject(b=>{b.writeFloatLE(NaN,256)},/Float/)
reject(b=>{b.writeFloatLE(Infinity,346)},/Float/)
reject(b=>{b.writeFloatLE(5.1,436)},/Float/)
reject(b=>{b.writeFloatLE(.8,526+12)},/unit vector/)
reject(b=>{b[526+27]=0},/opaque/)
reject(b=>{b.writeUInt16LE(3,b.length-2)},/Index/)
const trailing=Buffer.concat([fixture(false),Buffer.alloc(1)])
trailing.writeUInt32LE(trailing.length,8)
assert.throws(()=>decode(trailing,checksum(trailing)),/trailing/)
const flat=fixture(false)
flat.writeUInt16LE(0,256+84+2)
assert.throws(()=>verify(decode(flat,checksum(flat))),/degenerate/)
console.log('PASS synthetic suspension, unaligned arrays, checksums and malformed input')
