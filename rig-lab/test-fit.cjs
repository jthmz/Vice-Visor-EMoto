'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {parse,template,fit}=require('./fit-axles.cjs')
const base=process.argv[2] || path.join(__dirname,'..','showroom')
const sample=fs.readFileSync(path.join(base,'sample.glb'))
const study=fs.readFileSync(path.join(base,'Axle-study.glb'))
const original=parse(sample), pivoted=parse(study)
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' does not match '+b)
const close=(a,b)=>{ assert.equal(a.length,b.length); a.forEach((v,i)=>near(v,b[i])) }
const transform=(m,v)=>[0,1,2].map(i=>m[i+12]+v[0]*m[i]+v[1]*m[i+4]+v[2]*m[i+8])
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
const first=fit(original,pivoted)
near(first.sourceWheelbase,1.27)
near(first.donorWheelbase,1.27)
near(first.uniformScale,1)
assert.equal(first.engineReady,false)
close(first.sourceWorldToDonorWorld,identity)
assert.deepEqual(first.wheels.front.parts.map(p=>p.index),[14,15,16,17])
assert.deepEqual(fit(pivoted,original).wheels.rear.parts.map(p=>p.index),[22,23,24,25,4])
for(const w of Object.values(first.wheels)){
  near(w.centerResidual,0)
  near(w.approximateGroundGap,0)
  close(transform(w.rigidHubToDonorWorld,[0,0,0]),w.donorCenter)
}
console.log('CC0 sample and axle study agree to 0.1 micrometre, including the rear sprocket mapping.')

// glTF with a transformed parent, exact joint names and nested matrices.
// This is a deterministic math fixture. It has no real vehicle measurements.
const json=g=>parse(Buffer.from(JSON.stringify(g)))
function reference(){
  return {asset:{version:'2.0'},scenes:[{nodes:[0]}],
    nodes:[
      {translation:[12,3,8],scale:[2,2,2],rotation:[0,Math.SQRT1_2,0,Math.SQRT1_2],children:[1,2]},
      {name:'Steering knuckle',matrix:[...identity.slice(0,12),1.5,0.4,0,1]},
      {name:'Back hub',translation:[0,0.4,0]}
    ]}
}
const donor=json(reference())
const map={source:template(original),donor:{front:{node:'Steering knuckle',mode:'origin'},rear:{node:2,mode:'origin'}}}
const scaled=fit(original,donor,map)
near(scaled.donorWheelbase,3)
near(scaled.uniformScale,3/first.sourceWheelbase)
close(scaled.wheels.front.donorCenter,[12,3.8,5])
close(scaled.wheels.rear.donorCenter,[12,3.8,8])
for(const w of Object.values(scaled.wheels)){
  close(transform(scaled.sourceWorldToDonorWorld,w.sourceCenter),w.donorCenter)
  const r=w.rigidHubToDonorWorld
  close(r.slice(0,3),[0,0,-1])
  close(r.slice(4,7),[0,1,0])
  close(r.slice(8,11),[1,0,0])
  const tire=w.parts.find(x=>x.index===w.sourceNode)
  const acc=original.g.accessors[original.g.meshes[original.g.nodes[w.sourceNode].mesh].primitives[0].attributes.POSITION]
  const center=acc.min.map((v,i)=>(v+acc.max[i])/2)
  close(transform(tire.sourceNodeToScaledHub,center),[0,0,0])
  close(transform(tire.sourceNodeToDonorNode,center),[0,0,0])
  const probe=center.map(x=>x+0.02)
  close(transform(tire.sourceNodeToDonorNode,probe),[1,1,1].map(()=>scaled.uniformScale*0.01))
  close(transform(r,transform(tire.sourceNodeToScaledHub,probe)),transform(w.sourceNodeToDonorWorld,probe))
}
console.log('Rotated, translated and scaled synthetic donor aligns both hubs and off-centre wheel vertices.')

// Missing, ambiguous, stale or structurally incompatible data must fail closed.
assert.throws(()=>fit(original,donor),/ambiguous/)
assert.throws(()=>parse(sample.subarray(0,25)),/header/)
const cyclic=reference()
cyclic.nodes[2].children=[0]
assert.throws(()=>json(cyclic),/cyclic/)
const duplicate=reference()
duplicate.nodes[2].name='Steering knuckle'
assert.throws(()=>fit(original,json(duplicate),map),/ambiguous/)
const flat=reference()
flat.nodes[2].translation=[1.5,0.4,0]
assert.throws(()=>fit(original,json(flat),map),/Degenerate/)
const stale={...map,source:template(pivoted)}
assert.throws(()=>fit(original,donor,stale),/Stale mapping/)
const bounds=JSON.parse(JSON.stringify(map))
bounds.donor.front.mode='bounds'
assert.throws(()=>fit(original,donor,bounds),/rigid wheel mesh/)
const both=JSON.parse(JSON.stringify(map))
both.source.rear.parts.push(14)
assert.throws(()=>fit(original,donor,both),/both wheels/)
const mismatch=template(pivoted)
mismatch.front.tire=25
assert.throws(()=>fit(pivoted,donor,{source:mismatch,donor:map.donor}),/disagree/)
assert.equal(fit(original,original).warnings.some(s=>s.includes('self-check')),true)
console.log('Validation passed. All checks used local sample files or in-memory fixtures.')
