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
  const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc((-json.length)&3,32)
  const word=x=>{const b=Buffer.alloc(4); b.writeUInt32LE(x);return b}
  const len=json.length+pad.length,bin=Buffer.concat(data)
  const bytes=Buffer.concat([Buffer.from('glTF'),word(2),word(28+len+bin.length),word(len),Buffer.from('JSON'),
    json,pad,word(bin.length),Buffer.from('BIN\0'),bin])
  return [bytes,{sourceSha256:crypto.createHash('sha256').update(bytes).digest('hex'),
    front:pivots[2],rear:pivots[3],steerBottom:[0,.7,.4],steerTop:[0,.9,.3]}]
}
module.exports={fixture}
