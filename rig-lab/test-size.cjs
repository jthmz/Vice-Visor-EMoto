'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {axleFixture}=require('./fixture-bike.cjs')
const {parse}=require('./fit-axles.cjs')
const {resize,sizingTemplate}=require('./size-bike.cjs')
const plain=axleFixture(), animated=axleFixture({pivots:true})
const binary=b=>b.subarray(20+b.readUInt32LE(12))
for(const [ref,m] of [['light-bee-x',1.25476],['ultra-bee-hp',1.37922]]) {
  for(const input of [plain,animated]) {
    const before=Buffer.from(input)
    const picks=sizingTemplate(input)
    assert.equal(picks.verifiedWheelCenters,false)
    assert.throws(()=>resize(input,ref,picks),/verifiedWheelCenters/)
    const {output,report}=resize(input,ref,{...picks,verifiedWheelCenters:true})
    assert.deepEqual(input,before)
    assert.deepEqual(binary(input),binary(output))
    const source=parse(input).g,scaled=parse(output).g
    assert.deepEqual(scaled.nodes.slice(0,-1),source.nodes)
    assert.deepEqual(scaled.nodes.at(-1).children,source.scenes[0].nodes)
    assert.deepEqual(scaled.nodes.at(-1).scale,Array(3).fill(report.uniformScale))
    assert.deepEqual(scaled.animations,source.animations)
    assert.deepEqual(scaled.meshes,source.meshes)
    assert.deepEqual(scaled.asset,source.asset)
    assert.equal(report.engineReady,false)
    assert.equal(report.originalMeters,1.25)
    assert.ok(Math.abs(report.measuredMeters-m)<1e-8)
  }
  console.log(ref+' validated at '+m+' m with flat and animated synthetic wheels.')
}
assert.throws(()=>resize(plain,'ultra-bee'),/Select exactly/)
assert.throws(()=>resize(plain,'constructor'),/Select exactly/)
assert.throws(()=>resize(plain.subarray(0,38),'light-bee-x'),/header/)
assert.throws(()=>resize(Buffer.from('{}'),'light-bee-x'),/GLB/)

// Ambiguous names need explicit node picks. Relabeling also changes the hash.
const other=axleFixture({named:false})
const ref='light-bee-x'
const map=sizingTemplate(other)
assert.equal(map.source.front.node,null)
assert.equal(map.source.rear.node,null)
assert.throws(()=>resize(other,ref),/template/)
assert.throws(()=>resize(other,ref,map),/verifiedWheelCenters/)
map.verifiedWheelCenters=true
assert.throws(()=>resize(other,ref,map),/ambiguous/)
map.source.front={node:0,mode:'bounds'}
map.source.rear={node:1,mode:'bounds'}
assert.throws(()=>resize(plain,ref,map),/matching/)
const {report}=resize(other,ref,map)
assert.equal(report.sourceKind,'User-supplied geometry')
assert.ok(Math.abs(report.measuredMeters-1.25476)<1e-8)

// Use only fresh disposable files under this test's own directory.
const dir=fs.mkdtempSync(path.join(__dirname,'.test-size-'))
const run=(...args)=>spawnSync(process.execPath,[path.join(__dirname,'size-bike.cjs'),...args],
  {cwd:dir,encoding:'utf8'})
const file=name=>path.join(dir,name)
try {
  fs.writeFileSync(file('in.glb'),other,{flag:'wx'})
  fs.writeFileSync(file('picks.json'),JSON.stringify(map),{flag:'wx'})
  const initial=run('--template','in.glb')
  assert.equal(initial.status,0,initial.stderr)
  assert.equal(JSON.parse(initial.stdout).source.sha256,map.source.sha256)
  assert.notEqual(run(ref,'in.glb','new.glb').status,0)
  assert.equal(fs.existsSync(file('new.glb')),false)
  assert.notEqual(run(ref,'in.glb','in.glb','picks.json').status,0)
  assert.deepEqual(fs.readFileSync(file('in.glb')),other)
  const saved=run(ref,'in.glb','new.glb','picks.json')
  assert.equal(saved.status,0,saved.stderr)
  const bytes=fs.readFileSync(file('new.glb'))
  assert.equal(parse(bytes).sha256,JSON.parse(saved.stdout).outputSha256)
  const retry=run('ultra-bee-hp','in.glb','new.glb','picks.json')
  assert.notEqual(retry.status,0)
  assert.match(retry.stderr,/EEXIST/)
  assert.deepEqual(fs.readFileSync(file('new.glb')),bytes)
  assert.deepEqual(fs.readFileSync(file('in.glb')),other)
} finally {
  for(const name of ['in.glb','picks.json','new.glb']) if(fs.existsSync(file(name))) fs.unlinkSync(file(name))
  fs.rmdirSync(dir)
}
console.log('External mapping, stale hashes, unknown names, truncated data, source protection and exclusive output checks passed.')
