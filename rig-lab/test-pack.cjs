'use strict'
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {fixture}=require('./fixture-bike.cjs')
const {split}=require('./split-bike.cjs')
const {parse,template}=require('./fit-axles.cjs')
const {compare}=require('./check-rider.cjs')
const {pack,save}=require('./pack-bike.cjs')
const sha=b=>createHash('sha256').update(b).digest('hex')
const enc=o=>Buffer.from(JSON.stringify(o,null,2)+'\n')
const cloneJson=o=>JSON.parse(JSON.stringify(o))
const near=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' != '+y)

// Duplicate one primitive as a new mesh with a single triangle. This puts
// the next part at a two-byte offset and exercises local index rebasing.
function inputs(ultra=false,extensions) {
  const {files,manifest:rig}=split(...fixture(g=>{
    g.materials[0]={pbrMetallicRoughness:{baseColorFactor:[.25,.5,1,1]},emissiveFactor:[.25,0,0],extensions}
    const mesh=cloneJson(g.meshes[0]), p=mesh.primitives[0]
    const a=cloneJson(g.accessors[p.indices])
    a.count=3
    a.bufferView=g.bufferViews.push({...g.bufferViews[a.bufferView],byteLength:6})-1
    p.indices=g.accessors.push(a)-1
    g.scenes[0].nodes.push(g.nodes.push({mesh:g.meshes.push(mesh)-1,extras:{assembly:'body'}})-1)
    g.extras.example=ultra?'B':'A'
  }))
  rig.bike=ultra?'ultra-bee':'light-bee-x'
  rig.contacts={
    seat:{part:'frame',local:[0,.9,-.1]},
    handLeft:{part:'steering',local:[.35,.1,0]},handRight:{part:'steering',local:[-.35,.1,0]},
    footLeft:{part:'frame',local:[.1,.3,0]},footRight:{part:'frame',local:[-.1,.3,0]}
  }
  files.set('rig.json',enc(rig))
  const profile={schema:1,bike:rig.bike,model:ultra?'manchez':'sanchez',mode:'parked-only',
    rigSha256:sha(files.get('rig.json')),sourceSha256:rig.sourceSha256}
  return {files,profile,rig}
}

function calibration({files,profile,rig},badSeat=false) {
  const source=parse(files.get('axles.gltf'))
  const nodes=cloneJson(source.g.nodes),contacts={}
  for(const [key,{part,local}] of Object.entries(rig.contacts)){
    const translation=local.map((x,i)=>x+rig.parts[part].pivot[i])
    if(key==='seat'&&badSeat)translation[1]+=.2
    contacts[key]=nodes.push({translation})-1
  }
  const root={translation:[0,.4,.8],children:nodes.map((_,i)=>i)}
  const donor=enc({asset:{version:'2.0'},scenes:[{nodes:[nodes.length]}],nodes:[...nodes,root]})
  const scene=parse(donor)
  const m={source:template(source),donor:{...template(scene),model:profile.model,contacts,groundY:.4}}
  const mapping=enc(m)
  const {result,review}=compare(rig,source,scene,m)
  const fit=enc(result)
  const rider=enc({...review,rigSha256:profile.rigSha256,fitSha256:sha(fit),mappingSha256:sha(mapping)})
  const evidence={fit,rider,mapping,donor}
  const approved={...profile,mode:'aligned',fitSha256:sha(fit),riderSha256:sha(rider),
    mappingSha256:sha(mapping),donorSha256:sha(donor)}
  return [files,approved,evidence]
}

const light=inputs(),heavy=inputs(true)
const results=[light,heavy].map(({files,profile,rig},i)=>{
  const result=pack(files,profile)
  const {bytes:b}=result
  assert.equal(result.name,i?'ultra-bee.vvbike':'light-bee-x.vvbike')
  assert.equal(sha(b),result.sha256)
  assert.equal(b.toString('ascii',0,8),'VVBK0001')
  assert.equal(b.readUInt32LE(8),b.length)
  assert.equal(b.readUInt32LE(12),i+1)
  assert.equal(b.readBigUInt64LE(16),i?0x502184DCCEADEC47n:0x10D323D555AC74DBn)
  assert.equal(b.readUInt32LE(24),20)
  assert.equal(b.readUInt32LE(28),27)
  assert(b.subarray(32,64).equals(Buffer.alloc(32)))
  assert.equal(b.toString('hex',64,96),rig.sourceSha256)
  for(let k=0;k<16;k++)near(b.readFloatLE(96+4*k),k%5===0?1:0)
  near(b.readFloatLE(164),2/Math.sqrt(5))
  near(b.readFloatLE(168),-1/Math.sqrt(5))
  assert.equal(b.readUInt32LE(172),0)
  let offset=256
  for(const [n,key] of ['frame','steering','front','rear'].entries()){
    const d=176+n*20,v=b.readUInt32LE(d+12),indices=b.readUInt32LE(d+16)
    assert.equal(v,n?4:8)
    assert.equal(indices,n?6:9)
    rig.parts[key].pivot.forEach((x,k)=>near(b.readFloatLE(d+4*k),x))
    if(n>=2)near(b.readFloatLE(d+4),rig.parts[key].radius)
    if(n===1)assert.equal(offset%4,2)
    near(b.readFloatLE(offset),0)
    near(b.readFloatLE(offset+4),rig.parts[key].radius??.2)
    near(b.readFloatLE(offset+12),1)
    assert.deepEqual(Array.from(b.subarray(offset+24,offset+28)),[188,188,255,255])
    offset+=28*v
    const ids=Array.from({length:indices},(_,k)=>b.readUInt16LE(offset+2*k))
    assert.deepEqual(ids,n?[0,1,2,0,2,3]:[0,1,2,0,2,3,4,5,6])
    offset+=2*indices
  }
  assert.equal(offset,b.length)
  const manual=pack(files,{...profile,mode:'manual-fit'})
  assert.equal(manual.bytes.readUInt32LE(172),2)
  assert(manual.bytes.subarray(0,172).equals(b.subarray(0,172)))
  assert(manual.bytes.subarray(176).equals(b.subarray(176)))
  assert.notEqual(manual.sha256,result.sha256)
  const args=calibration({files,profile,rig})
  const checked=pack(...args).bytes
  assert.equal(checked.readUInt32LE(172),1)
  assert.equal(checked.toString('hex',32,64),args[1].donorSha256)
  near(checked.readFloatLE(96+13*4),.4)
  near(checked.readFloatLE(96+14*4),.8)
  return result
})

const {files,profile}=light
// A shared donor never implies a shared renderer binding or an overwritable
// pack name. Volta still needs its own reviewed rig and mode.
const volta=inputs()
volta.rig.bike=volta.profile.bike='volta-72'
volta.files.set('rig.json',enc(volta.rig))
volta.profile.rigSha256=sha(volta.files.get('rig.json'))
const third=pack(volta.files,volta.profile)
assert.equal(third.name,'volta-72.vvbike')
assert.equal(third.bytes.readUInt32LE(12),3)
assert.equal(third.bytes.readBigUInt64LE(16),0x10D323D555AC74DBn)
assert.equal(third.bytes.readUInt32LE(172),0)
assert.throws(()=>pack(files,{...profile,bike:'volta-72'}),/Wrong bike/)
assert.throws(()=>pack(volta.files,{...volta.profile,model:'manchez'}),/sanchez/)

const ember=inputs(true)
assert.throws(()=>pack(ember.files,{...ember.profile,bike:'ember-mx'}),/Wrong bike/)
ember.rig.bike=ember.profile.bike='ember-mx'
ember.files.set('rig.json',enc(ember.rig))
ember.profile.rigSha256=sha(ember.files.get('rig.json'))
const fourth=pack(ember.files,ember.profile)
assert.equal(fourth.name,'ember-mx.vvbike')
assert.equal(fourth.bytes.readUInt32LE(12),4)
assert.equal(fourth.bytes.readBigUInt64LE(16),0x502184DCCEADEC47n)
assert.throws(()=>pack(ember.files,{...ember.profile,model:'sanchez'}),/manchez/)
assert.throws(()=>pack(ember.files,{...ember.profile,bike:'ultra-bee'}),/Wrong bike/)
results.push(fourth)
results.push(third)
const coated=inputs(false,{KHR_materials_clearcoat:{clearcoatFactor:.35,clearcoatRoughnessFactor:.3}})
assert(pack(coated.files,coated.profile).bytes.subarray(256).equals(results[0].bytes.subarray(256)))
for(const ext of [
  {KHR_materials_clearcoat:{clearcoatFactor:1.01}},
  {KHR_materials_clearcoat:{clearcoatRoughnessFactor:-.1}},
  {KHR_materials_clearcoat:{clearcoatTexture:{index:0}}},
  {KHR_materials_clearcoat:{clearcoatNormalTexture:{index:0}}},
  {KHR_materials_clearcoat:null},
  {KHR_materials_transmission:{transmissionFactor:1}},
  {KHR_materials_unlit:{unexpected:true}},
]){
  const bad=inputs(false,ext)
  assert.throws(()=>pack(bad.files,bad.profile),/opaque constant materials/)
}
assert.throws(()=>pack(files,{...profile,model:'manchez'}),/sanchez/)
assert.throws(()=>pack(files,{...profile,bike:'ultra-bee',model:'manchez'}),/Wrong bike/)
assert.throws(()=>pack(files,{...profile,mode:undefined}),/explicit mode/)
assert.throws(()=>pack(files,{...profile,mode:'aligned'}),/aligned review/)
assert.throws(()=>pack(files,{...profile,mode:'manual-fit',donorSha256:'x'}),/no donor/)
assert.throws(()=>pack(files,{...profile,sourceSha256:'a'.repeat(64)}),/Wrong bike/)
assert.throws(()=>pack(new Map(files).set('rear.glb',files.get('front.glb')),profile),/SHA-256/)
assert.throws(()=>pack(...calibration(light,true)),/Resolve rider/)
const [,approved,evidence]=calibration(light)
assert.throws(()=>pack(files,approved,{...evidence,donor:files.get('axles.gltf')}),/donor export/)
const altered=JSON.parse(evidence.fit)
altered.sourceWorldToDonorWorld[5]=1.5
const fit=enc(altered)
assert.throws(()=>pack(files,{...approved,fitSha256:sha(fit)},{...evidence,fit}),/Review no longer/)
for(const [target,pattern] of [['index',/Index outside/],['normal',/unit normal/],['position',/local position/]]){
  const {files,profile,rig}=inputs()
  const glb=files.get('frame.glb')
  const bin=glb.subarray(28+glb.readUInt32LE(12))
  if(target==='index')bin.writeUInt16LE(65535,96)
  if(target==='normal')bin.writeFloatLE(0,48)
  if(target==='position')bin.writeFloatLE(NaN,0)
  rig.parts.frame.sha256=sha(glb)
  files.set('rig.json',enc(rig))
  profile.rigSha256=sha(files.get('rig.json'))
  assert.throws(()=>pack(files,profile),pattern)
}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'vvbike-'))
const folder=path.join(temp,'e-moto')
try {
  save(folder,results)
  assert.throws(()=>save(folder,results),{code:'EEXIST'})
  for(const {name,sha256} of results){
    const file=path.join(folder,name)
    assert.equal(sha(fs.readFileSync(file)),sha256)
    assert.equal(fs.readFileSync(file+'.sha256','ascii'),sha256+'\n')
  }
} finally {
  for(const {name} of results)for(const suffix of ['','.sha256']){
    const file=path.join(folder,name+suffix)
    if(fs.existsSync(file))fs.unlinkSync(file)
  }
  if(fs.existsSync(folder))fs.rmdirSync(folder)
  fs.rmdirSync(temp)
}
console.log('Four bike bindings, binary assembly, alignment modes, colors, digests and rejection cases passed.')
