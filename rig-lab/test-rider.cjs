'use strict'
const assert=require('node:assert/strict')
const {compare}=require('./check-rider.cjs')
const {parse,template}=require('./fit-axles.cjs')
const sha='a'.repeat(64)
const front=[0,.3,.65], rear=[0,.3,-.65]
const hubs=[{name:'VV_Front_Axle',translation:front},{name:'VV_Rear_Axle',translation:rear}]
const scene=nodes=>parse(Buffer.from(JSON.stringify({asset:{version:'2.0'},
  scenes:[{nodes:[0]}],nodes,extras:{sourceSha256:sha}})))
const source=scene([{children:[1,2]},...hubs])
const points=[[0,.88,-.1],[.31,1,.27],[-.31,1,.27],[.13,.4,0],[-.13,.4,0]]
const contactIds={seat:3,handLeft:4,handRight:5,footLeft:6,footRight:7}
const rig={schema:1,units:'m',up:'+Y',right:'-X',forward:'+Z',sourceSha256:sha,
  axlesSha256:source.sha256,parts:{frame:{pivot:[0,0,0]},steering:{pivot:[0,.8,.3]},
    front:{pivot:front,radius:.3},rear:{pivot:rear,radius:.3}},contacts:{}}
for(const [key,id] of Object.entries(contactIds)) {
  const part=key.startsWith('hand')?'steering':'frame'
  rig.contacts[key]={part,local:points[id-3].map((x,i)=>x-rig.parts[part].pivot[i])}
}
// A local-space error would put the rider two metres below the seat.
const donor=scene([{translation:[0,2,3],children:[1,2,3,4,5,6,7]},...hubs,
  ...points.map(translation=>({translation}))])
const mapping={source:template(source),donor:{...template(donor),contacts:contactIds,groundY:2}}
const evaluate=(r=rig,d=mapping.donor)=>compare(r,source,donor,{...mapping,donor:d}).review
const perfect=evaluate()
assert.equal(perfect.engineReady,false)
assert.deepEqual(perfect.warnings,[])
assert.equal(perfect.status,'Within static tolerances only')
assert.deepEqual(perfect.issues,[])
assert(Object.values(perfect.contacts).every(c=>c.distanceMm<.001))
assert.equal(evaluate(rig,{...mapping.donor,groundY:2.04}).issues.length,2)
const stretched=JSON.parse(JSON.stringify(rig))
stretched.contacts.handLeft.local[2]+=.085
assert.match(evaluate(stretched).issues[0],/handLeft/)
assert.throws(()=>evaluate(rig,{...mapping.donor,sha256:'x'}),/Mismatched/)
assert.throws(()=>evaluate(rig,{...mapping.donor,contacts:{...contactIds,seat:5}}),/different/)
assert.throws(()=>evaluate(rig,{...mapping.donor,contacts:{...contactIds,handLeft:5,handRight:4}}),/Reversed/)
assert.throws(()=>evaluate({...rig,contacts:{}}),/seat/)
assert.throws(()=>evaluate(rig,{...mapping.donor,groundY:null}),/groundY/)
console.log('Static rider fit fixtures passed.')
