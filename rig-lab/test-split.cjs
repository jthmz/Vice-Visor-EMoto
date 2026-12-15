'use strict'
const assert=require('node:assert/strict')
const {fixture}=require('./fixture-bike.cjs')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {inspect}=require('./size-bike.cjs')
const {fit,parse}=require('./fit-axles.cjs')
const {split,save}=require('./split-bike.cjs')

const [bytes,spec]=fixture()
const before=Buffer.from(bytes)
const {manifest,files}=split(bytes,spec)
assert(bytes.equals(before))
assert.equal(manifest.engineReady,false)
assert.equal(manifest.vertices,16)
assert.equal(manifest.triangles,8)
assert.equal(files.size,6)
assert.equal(manifest.parts.front.radius,.3)
assert.equal(manifest.parts.rear.radius,.35)
const near=(a,b)=>assert(Math.abs(a-b)<1e-6)
const datums=parse(files.get('axles.gltf'))
const donor=JSON.parse(files.get('axles.gltf'))
for(const n of donor.nodes) n.translation=n.translation.map(x=>x*1.2)
const calibration=fit(datums,parse(Buffer.from(JSON.stringify(donor))))
assert.equal(manifest.axlesSha256,calibration.sourceSha256)
assert.notEqual(manifest.sourceSha256,manifest.axlesSha256)
near(calibration.uniformScale,1.2)
near(calibration.sourceWheelbase, Math.hypot(.05,1.3))
near(calibration.sourceWorldToDonorWorld[10],1.2)
near(manifest.steeringAxis[1],2/Math.sqrt(5))
near(manifest.steeringAxis[2],-1/Math.sqrt(5))
const payload=b=>b.subarray(28+b.readUInt32LE(12))
for(const info of Object.values(manifest.parts)) {
  const output=files.get(info.file)
  const {g,sha256}=inspect(output)
  assert.equal(sha256,info.sha256)
  assert.equal(g.nodes.length,1)
  const src=g.nodes[0].extras.sourceIndex
  const old=payload(bytes).subarray(src*108)
  const part=payload(output)
  for(let k=0;k<12;k++) near(part.readFloatLE(k*4)+info.pivot[k%3],old.readFloatLE(k*4))
  assert(part.subarray(48,108).equals(old.subarray(48,108)))
  if(src>=2) near(info.groundedOffset[1],-info.radius)
}
assert.throws(()=>split(bytes,{...spec,sourceSha256:'bad'}),/Source hash/)
assert.throws(()=>split(bytes,{...spec,front:[0,.2,.65]}),/wheel geometry/)
assert.throws(()=>split(...fixture(g=>g.nodes[2].translation=[1,2,3])),/Bake/)
assert.throws(()=>split(...fixture(g=>g.nodes[3].extras.assembly='body')),/Missing rear/)
assert.throws(()=>split(...fixture(g=>g.nodes[1].extras.assembly='constructor')),/Assign/)
assert.throws(()=>split(...fixture(g=>g.nodes[3].mesh=1)),/Bake/)
assert.throws(()=>split(...fixture(g=>g.buffers[0].uri='external.bin')),/embedded/)
assert.throws(()=>split(...fixture((g,data)=>data[2].writeUInt16LE(99,0))),/Index/)
assert.throws(()=>split(...fixture((g,data)=>data[0].writeFloatLE(NaN,0))),/metric/)
if(process.argv[2]==='--fixture') {
  // Let the Rust tests consume the actual converter and fitter schemas, with
  // all four GLB byte arrays in memory. No private model or filesystem needed.
  const payload=name=>Array.from(files.get(name))
  process.stdout.write(JSON.stringify({
    rig:payload('rig.json'),fit:Array.from(Buffer.from(JSON.stringify(calibration))),
    meshes:['frame','steering','front','rear'].map(role=>payload(role+'.glb'))
  }))
} else {
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'emoto-split-')), dir=path.join(tmp,'new')
  try {
    save(dir,files)
    assert.throws(()=>save(dir,files),{code:'EEXIST'})
    for(const [file,data] of files) assert(fs.readFileSync(path.join(dir,file)).equals(data))
  } finally {
    for(const file of files.keys()) {
      const dest=path.join(dir,file)
      if(fs.existsSync(dest)) fs.unlinkSync(dest)
    }
    if(fs.existsSync(dir)) fs.rmdirSync(dir)
    fs.rmdirSync(tmp)
  }
  console.log('Four-part isolation, round trip, pivot offsets, malformed inputs and overwrite protection passed.')
}
