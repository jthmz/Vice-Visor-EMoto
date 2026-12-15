// Asset conversion for the bundled Innerscene CC0 sample only.
// Reparent each rotating part around the tyre center. Positions are in metres.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const src = fs.readFileSync('sample.glb')
assert.equal(crypto.createHash('sha256').update(src).digest('hex'),
  'aa161f7992326d23f8bde514007cd56a30aaf0a0dc0aa0285fe692e95a8abf32')
const end = 20 + src.readUInt32LE(12)
const j = JSON.parse(src.subarray(20,end))
const bin = src.subarray(end+8)
const root = j.nodes[30]
assert.equal(bin.length,j.buffers[0].byteLength)
const add = []
function values(nums,type,count,range={}) {
  const bytes=Buffer.alloc(nums.length*4)
  nums.forEach((v,i)=>bytes.writeFloatLE(v,i*4))
  const byteOffset = j.buffers[0].byteLength
  j.buffers[0].byteLength += bytes.length
  add.push(bytes)
  const bufferView=j.bufferViews.push({buffer:0,byteOffset,byteLength:bytes.length})-1
  return j.accessors.push({componentType:5126,bufferView,type,count,...range})-1
}
function axle(name,tyre,children) {
  const mesh=j.meshes[j.nodes[tyre].mesh]
  const bounds=j.accessors[mesh.primitives[0].attributes.POSITION]
  const center=bounds.min.map((v,i)=>(v+bounds.max[i])/2)
  const index=j.nodes.push({name,children,translation:center})-1
  for(const child of children) {
    assert.ok(root.children.includes(child) && !j.nodes[child].translation)
    j.nodes[child].translation = center.map(x=>-x)
  }
  root.children=root.children.filter(i=>!children.includes(i))
  root.children.push(index)
  return index
}
const front=axle('VV_Front_Axle',17,[14,15,16,17])
// The drive sprocket rotates with the rear wheel. The chain and calipers stay fixed.
const rear=axle('VV_Rear_Axle',25,[22,23,24,25,4])
const t=[0,.25,.5,.75,1]
const input=values(t,'SCALAR',5,{min:[0],max:[1]})
const output=values(t.flatMap(s=>[0,0,-Math.sin(s*Math.PI),Math.cos(s*Math.PI)]),'VEC4',5)
j.animations=[{
  name:'VV_AxleCheck',
  samplers:[{input,output,interpolation:'LINEAR'}],
  channels:[front,rear].map(node=>({sampler:0,target:{node,path:'rotation'}}))
}]
j.asset.generator='Vice Visor E-Moto / axle study from Innerscene CC0'
function u32(n){const buf=Buffer.alloc(4);buf.writeUInt32LE(n);return buf}
const txt=Buffer.from(JSON.stringify(j))
const json=Buffer.concat([txt,Buffer.alloc((4-txt.length%4)%4,32)])
const body=Buffer.concat([bin,...add])
const glb=Buffer.concat([src.subarray(0,8),u32(28+json.length+body.length),
  u32(json.length),Buffer.from('JSON'),json,u32(body.length),Buffer.from('BIN\0'),body])
fs.writeFileSync('Axle-study.glb',glb)
console.log('Created Axle-study.glb from the generic model. Two centered wheels and one test animation.')
