'use strict'
const crypto=require('node:crypto')
// Synthetic hubs, no motorcycle or donor assets. Each wheel has two triangles
// in its local YZ plane. Identical colours and normals make any index or
// primitive order change easy to isolate from a transform error.
function fixture(change=()=>{}) {
  const pivots=[[0,0,0],[0,.8,.35],[0,.3,.65],[0,.35,-.65]]
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1,2,3]}],
    extras:{units:'m',up:'+Y',forward:'+Z'},buffers:[{byteLength:0}],nodes:[],bufferViews:[],
    accessors:[],meshes:[],materials:[{name:'test'}]}
  const data=[]
  function write(values,index) {
    const length=index?2:4
    const chunk=Buffer.alloc(values.length*length)
    for(const [k,x] of values.entries()) {
      if(index) chunk.writeUInt16LE(x,k*2)
      else chunk.writeFloatLE(x,k*4)
    }
    data.push(chunk)
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:doc.buffers[0].byteLength,byteLength:chunk.length})-1
    doc.buffers[0].byteLength+=chunk.length
    return doc.accessors.push({bufferView,type:index?'SCALAR':'VEC3',count:values.length/(index?1:3),componentType:index?5123:5126})-1
  }
  for(const [i,assembly] of ['body','steer','fw','rw'].entries()) {
    const [x,y,z]=pivots[i], r=i>=2?y:.2
    const attrs={POSITION:write([x,y+r,z, x,y,z+r, x,y-r,z, x,y,z-r]),
      NORMAL:write([1,0,0,1,0,0,1,0,0,1,0,0])}
    const p={attributes:attrs,indices:write([0,1,2,0,2,3],true),mode:4,material:0}
    doc.nodes.push({mesh:i,extras:{assembly},name:assembly})
    doc.meshes.push({primitives:[p]})
  }
  change(doc,data)
  const bytes=glb(doc,data)
  return [bytes,{sourceSha256:crypto.createHash('sha256').update(bytes).digest('hex'),
    front:pivots[2],rear:pivots[3],steerBottom:[0,.7,.4],steerTop:[0,.9,.3]}]
}
function glb(doc,data) {
  const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc((-json.length)&3,32)
  const word=x=>{const b=Buffer.alloc(4); b.writeUInt32LE(x);return b}
  const len=json.length+pad.length,bin=Buffer.concat(data)
  return Buffer.concat([Buffer.from('glTF'),word(2),word(28+len+bin.length),word(len),Buffer.from('JSON'),
    json,pad,word(bin.length),Buffer.from('BIN\0'),bin])
}

// A diamond in the XY plane, reused for two tires and a smaller rear disc.
// The flat and animated hierarchies have the same rest pose, 1.25 m apart.
function axleFixture({pivots=false,named=true}={}) {
  const values=[0,0,0, .25,.25,0, -.25,.25,0, 0,.5,0]
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1,2]}],
    nodes:[
      {name:named?'Front tyre rubber':'A',mesh:0,translation:[.625,0,0]},
      {name:named?'Rear tyre rubber':'B',mesh:0,translation:[-.625,0,0]},
      {name:'Disc',mesh:0,translation:[-.625,.1875,.03125],scale:[.25,.25,.25]}
    ],
    meshes:[{primitives:[{attributes:{POSITION:0},mode:5}]}],
    bufferViews:[{buffer:0,byteLength:48}],
    accessors:[{bufferView:0,type:'VEC3',componentType:5126,count:4,min:[-.25,0,0],max:[.25,.5,0]}]
  }
  if(pivots) {
    doc.nodes[0].translation=doc.nodes[1].translation=[0,-.25,0]
    doc.nodes[2].translation=[0,-.0625,.03125]
    doc.nodes.push({name:'VV Front Axle',translation:[.625,.25,0],children:[0]},
      {name:'VV Rear Axle',translation:[-.625,.25,0],children:[1,2]})
    doc.scenes[0].nodes=[3,4]
    // A valid two-key rotation track makes preservation of animation data observable.
    values.push(0,1, 0,0,0,1, 0,0,1,0)
    doc.bufferViews.push({buffer:0,byteOffset:48,byteLength:8},{buffer:0,byteOffset:56,byteLength:32})
    doc.accessors.push({bufferView:1,type:'SCALAR',componentType:5126,count:2,min:[0],max:[1]},
      {bufferView:2,type:'VEC4',componentType:5126,count:2})
    doc.animations=[{samplers:[{input:1,output:2}],channels:[{sampler:0,target:{node:3,path:'rotation'}}]}]
  }
  const binary=Buffer.alloc(values.length*4)
  values.forEach((v,i)=>binary.writeFloatLE(v,i*4))
  doc.buffers=[{byteLength:binary.length}]
  return glb(doc,[binary])
}
module.exports={fixture,axleFixture}
