// Exercise the offline import graph and local reader entirely in memory.
const assert = require('node:assert/strict')
const vm = require('node:vm')
const build = require('./build.cjs')

// Two instances of a triangle with one translation track. This synthetic
// parser input exists only during this test and never enters the viewer.
function fixture(extra = {}) {
  const values = [
    0,0,0, 1,0,0, 0,1,0,
    0,1,
    0,0,0, 0,1,0
  ]
  const binary = Buffer.alloc(values.length * 4)
  values.forEach((value,i) => binary.writeFloatLE(value, i*4))
  const text = Buffer.from(JSON.stringify({
    asset:{version:'2.0'}, scene:0, scenes:[{nodes:[0,1]}],
    nodes:[{mesh:0,name:'FrontWheel'}, {mesh:0,name:'RearWheel',translation:[2,0,0]}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    buffers:[{byteLength:binary.length}],
    bufferViews:[
      {buffer:0,byteLength:36}, {buffer:0,byteOffset:36,byteLength:8},
      {buffer:0,byteOffset:44,byteLength:24}
    ],
    accessors:[
      {bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]},
      {bufferView:1,componentType:5126,count:2,type:'SCALAR',min:[0],max:[1]},
      {bufferView:2,componentType:5126,count:2,type:'VEC3'}
    ],
    animations:[{
      name:'Lift',samplers:[{input:1,output:2}],
      channels:[{sampler:0,target:{node:0,path:'translation'}}]
    }],
    ...extra
  }))
  const length = (text.length+3) & ~3
  const data = Buffer.alloc(28+length+binary.length, 0x20)
  data.write('glTF',0)
  data.writeUInt32LE(2,4)
  data.writeUInt32LE(data.length,8)
  data.writeUInt32LE(length,12)
  data.write('JSON',16)
  text.copy(data,20)
  data.writeUInt32LE(binary.length,20+length)
  data.write('BIN\0',24+length)
  binary.copy(data,28+length)
  return data.buffer.slice(data.byteOffset,data.byteOffset+data.length)
}

async function main() {
  if (typeof vm.SourceTextModule !== 'function') {
    throw new Error('Run npm test from the showroom folder.')
  }
  const html = build()
  assert.ok(!html.includes('@@'))
  assert.ok(html.includes('Copyright © 2010-2025 three.js authors'))
  assert.match(html, /type="file" accept="\.glb"/)
  assert.match(html, /connect-src data: blob:/)
  assert.doesNotMatch(html, /<script[^>]+src=|data:model\/gltf|Z2xURgIA/)
  assert.equal(html.match(/<script\b/g).length,2)
  const imports = JSON.parse(html.match(/type="importmap">([^<]+)/)[1]).imports
  const entry = html.match(/type="module">([\s\S]+?)<\/script>/)[1]
  assert.doesNotMatch(entry, /\batob\(|openModel\((?:null|undefined)?\)/)
  for (const match of entry.matchAll(/\$\('(\w+)'\)/g))
    assert.ok(html.includes('id="'+match[1]+'"'), match[1])
  const modules = new Map()
  const context = vm.createContext({
    TextDecoder, TextEncoder, console, setTimeout, clearTimeout,
    ArrayBuffer, DataView, AbortController, AbortSignal, self:{URL},
    fetch() { throw new Error('Unexpected resource request') }
  })
  for (const [name,url] of Object.entries(imports)) {
    assert.ok(url.startsWith('data:text/javascript;base64,'))
    const code = Buffer.from(url.split(',')[1],'base64').toString('utf8')
    modules.set(name,new vm.SourceTextModule(code,{context,identifier:name}))
  }
  const app = new vm.SourceTextModule(entry,{context})
  await app.link(specifier=>modules.get(specifier))
  for (const mod of modules.values()) await mod.evaluate()
  const {header,group,limit} = modules.get('inspect').namespace
  const buffer = fixture()
  assert.equal(header(buffer).meshes.length,1)
  assert.throws(()=>header(new ArrayBuffer(100)), /valid glTF/)
  assert.throws(()=>header({byteLength:limit+1}), /64 MiB/)
  assert.throws(()=>header(fixture({images:[{uri:'texture.png'}]})), /External files/)
  assert.throws(()=>header(fixture({buffers:[{uri:'https://example.org/model.bin'}]})), /External files/)
  assert.throws(()=>header(fixture({extensionsRequired:['KHR_draco_mesh_compression']})), /Draco/)

  const {GLTFLoader} = modules.get('gltf-loader').namespace
  const loaded = await new GLTFLoader().parseAsync(buffer,'')
  const [front,rear] = loaded.scene.children
  assert.equal(group(front.name),'fw')
  assert.equal(group(rear.name),'rw')
  assert.equal(group('Steering_Fork'),'fork')
  assert.equal(group('Frame'),null)
  assert.equal(front.geometry.attributes.position.count,3)
  assert.equal(front.position.distanceTo(rear.position),2)
  const T = modules.get('three').namespace
  const mixer = new T.AnimationMixer(loaded.scene)
  mixer.clipAction(loaded.animations[0]).play()
  mixer.update(.5)
  assert.equal(front.position.y,.5)
  mixer.stopAllAction()
  assert.equal(front.position.y,0)
  console.log('Offline imports linked. Local mesh, animation and external resource guards checked.')
}
main().catch(err=>{console.error(err);process.exitCode=1})
