'use strict'
// Exercise the actual model, not the synthetic binary fixture. No files written.
const assert=require('node:assert/strict')
const {prepare,readSource}=require('./pack-volta.cjs')
const {inspect}=require('../../rig-lab/size-bike.cjs')
const bytes=readSource()
const {g}=inspect(bytes)
assert.match(g.asset.copyright,/tevy .*CC0 1.0/)
assert.equal(g.extras.sourceSha256,'1d7e3c531acd519281015e17a0408fa7a6f3d7749e7c2367e3016b270c903fbe')
const groups=new Set()
for(const n of g.nodes){
  const key=n.extras.assembly+'/'+n.name
  assert(!groups.has(key),'Duplicate part label within assembly '+key)
  groups.add(key)
}
for(const [name,group] of Object.entries({
  'Cell case / Black anodized':'body','Seat cushion / Seat':'body',
  'Chain run / Black anodized':'body','Coilover / Tangerine':'body',
  'Light bars / Daylight':'steer','Brush guard / Midnight Atlantic':'steer',
  'wheel F fittings / Rotor':'fw','wheel R fittings / Rotor':'rw',
  'Sprocket pocket / Black anodized':'rw','Tail ribbon / Tail':'body'
}))assert(groups.has(group+'/'+name),name)
for(const role of ['fw','rw'])assert(groups.has(role+'/Cross lacing / Satin alloy'))
const {result:parked}=prepare(bytes)
const {manifest,result}=prepare(bytes,'manual-fit')
assert.equal(result.name,'volta-72.vvbike')
assert.equal(result.sha256,'e694a2a3648555ad43d86dc7a96d465cda4b9d665c21cf550ce716ff9a4f6820')
assert.equal(parked.sha256,'7bf29251c79714ad2b2a2f9687d9696931a1f92525fba4dc1394d075b7cfa70e')
assert.equal(parked.bytes.readUInt32LE(172),0)
const b=result.bytes
assert.equal(b.readUInt32LE(172),2)
assert.equal(b.readUInt32LE(12),3)
assert.equal(b.readBigUInt64LE(16),0x10D323D555AC74DBn)
assert.equal(b.subarray(64,96).toString('hex'),manifest.sourceSha256)
assert(parked.bytes.subarray(176).equals(b.subarray(176)))
assert.equal(manifest.triangles,34612)
assert.equal(manifest.vertices,44910)
const mm=p=>p.map(n=>Math.round(n*1000))
const {front,rear,steering}=manifest.parts
assert.deepEqual(mm(front.pivot),[0,297,630])
assert.deepEqual(mm(rear.pivot),[0,291,-630])
assert.deepEqual(mm(steering.pivot),[0,853,326])
assert(Math.abs(Math.acos(manifest.steeringAxis[1])*180/Math.PI-27)<1e-6)
let offset=256
const rgb=new Set()
for(const [role,part] of Object.entries(manifest.parts)){
  // Check actual tire tread, independently of nominal radii. The outer
  // envelope is sampled at 32 clock positions in the local rolling plane.
  const extent=new Float64Array(32)
  for(let j=0;j<part.vertices;j++){
    const i=offset+28*j
    const color=b.subarray(i+24,i+27).toString('hex')
    rgb.add(color)
    if(part.radius && color==='313133'){
      const y=b.readFloatLE(i+4),z=b.readFloatLE(i+8)
      for(let sector=0;sector<32;sector++){
        const angle=sector*Math.PI/16
        extent[sector]=Math.max(extent[sector],y*Math.cos(angle)+z*Math.sin(angle))
      }
    }
  }
  if(part.radius)for(const h of extent)
    assert(Math.abs(h-part.radius)<.006,role+' tread outside 6 mm of nominal contact')
  offset+=28*part.vertices+6*part.triangles
}
assert.equal(offset,b.length)
for(const finish of ['08605e','ff631e','f7ebcf','bfffff','f6342b'])
  assert(rgb.has(finish),'Missing packed finish '+finish)
assert.throws(()=>prepare(bytes,'aligned'),/Unsupported/)
const altered=Buffer.from(bytes)
altered[altered.length-1]^=1
assert.throws(()=>prepare(altered),/SHA-256/)
console.log('Volta 72 source, assemblies, pigments, tread, slot, parked and manual profiles verified.')
