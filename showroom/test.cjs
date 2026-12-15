// Validate the exact offline import graph and model without a browser / GPU.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const crypto = require('node:crypto')
const { Blob } = require('node:buffer')

async function main() {
  if (typeof vm.SourceTextModule !== 'function') {
    throw new Error('Run node --experimental-vm-modules showroom/test.cjs from the project root.')
  }
  const html = fs.readFileSync(path.join(__dirname, 'index.html'),'utf8')
  assert.ok(!html.includes('@@'))
  assert.ok(html.includes('Copyright © 2010-2025 three.js authors'))
  const raw = html.match(/id="sample">([^<]+)/)[1]
  const bytes = Buffer.from(raw,'base64')
  assert.ok(bytes.equals(fs.readFileSync(path.join(__dirname, 'Axle-study.glb'))))
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'sample.glb'))).digest('hex'),
    'aa161f7992326d23f8bde514007cd56a30aaf0a0dc0aa0285fe692e95a8abf32')
  const buffer = bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  const imports = JSON.parse(html.match(/type="importmap">([^<]+)/)[1]).imports
  const entry = html.match(/type="module">([\s\S]+?)<\/script>/)[1]
  for (const match of entry.matchAll(/\$\('(\w+)'\)/g))
    assert.ok(html.includes('id="'+match[1]+'"'), match[1])
  const modules = new Map()
  const objects = new Map()
  let next=0, images=0
  const context = vm.createContext({
    TextDecoder, TextEncoder, console, setTimeout, clearTimeout,
    ArrayBuffer, DataView, Blob, AbortController, AbortSignal,
    self:{ URL:{
      createObjectURL(blob) {const url='blob:sample/'+(++next);objects.set(url,blob);return url},
      revokeObjectURL(url) {objects.delete(url)}
    }},
    async fetch(url) {
      assert.ok(objects.has(url))
      return {blob:async()=>objects.get(url)}
    },
    async createImageBitmap(blob) {
      assert.equal(blob.type,'image/png')
      assert.equal(Buffer.from(await blob.arrayBuffer()).readUInt32BE(0),0x89504e47)
      images++
      return {width:1,height:1}
    }
  })
  for (const [name,url] of Object.entries(imports)) {
    assert.ok(url.startsWith('data:text/javascript;base64,'))
    const code=Buffer.from(url.split(',')[1],'base64').toString('utf8')
    modules.set(name,new vm.SourceTextModule(code,{context,identifier:name}))
  }
  const app = new vm.SourceTextModule(entry,{context})
  await app.link(specifier=>modules.get(specifier))
  for (const mod of modules.values()) await mod.evaluate()
  const {header,group} = modules.get('inspect').namespace
  const manifest = header(buffer)
  assert.equal(manifest.meshes.length,30)
  assert.throws(()=>header(new ArrayBuffer(100)))
  const remote = buffer.slice(0)
  const json = Buffer.from('{"images":[{"uri":"https://example.org/image.png"}]}')
  new DataView(remote).setUint32(12,json.length,true)
  new Uint8Array(remote,20,json.length).set(json)
  assert.throws(()=>header(remote),/External files/)
  const {GLTFLoader} = modules.get('gltf-loader').namespace
  const loaded = await new GLTFLoader().parseAsync(buffer,'')
  const counts={fw:0,rw:0,fork:0}
  let tris=0
  loaded.scene.traverse(obj=>{
    if (!obj.isMesh) return
    tris+=(obj.geometry.index||obj.geometry.attributes.position).count/3
    const label=group(obj.name)
    if(label) counts[label]++
  })
  assert.equal(tris,49000)
  assert.deepEqual(counts,{fw:4,rw:4,fork:5})
  assert.equal(images,11)
  const T = modules.get('three').namespace
  const size = new T.Box3().setFromObject(loaded.scene,true).getSize(new T.Vector3())
  assert.ok(Math.abs(size.x-1.932)<.002)
  assert.equal(loaded.animations[0].name,'VV_AxleCheck')
  const mixer=new T.AnimationMixer(loaded.scene)
  mixer.clipAction(loaded.animations[0]).play()
  const axles=['VV_Front_Axle','VV_Rear_Axle'].map(n=>loaded.scene.getObjectByName(n))
  const centers=axles.map(p=>p.getWorldPosition(new T.Vector3()))
  assert.ok(Math.abs(centers[0].distanceTo(centers[1])-1.27)<.001)
  mixer.update(.25)
  axles.forEach((p,i)=>{
    assert.ok(Math.abs(p.rotation.z+Math.PI/2)<.0001)
    assert.ok(p.getWorldPosition(new T.Vector3()).distanceTo(centers[i])<.000001)
    const tire=p.children.find(c=>c.name.includes('Tyre_rubber'))
    const center=new T.Box3().setFromObject(tire,true).getCenter(new T.Vector3())
    assert.ok(center.distanceTo(centers[i])<.001)
  })
  console.log('Offline imports linked. Sample GLB parsed, 49,000 triangles, 11 PNG headers, 4 + 4 wheel meshes, external URLs blocked.')
}
main().catch(err=>{console.error(err);process.exitCode=1})
