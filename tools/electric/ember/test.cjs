// Verify both modes in memory against the checked-in geometry. No installer or game access.
'use strict';
const path = require('node:path')
const {prepare, readSource, destination} = require('./pack.cjs')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const mesh = readSource()
const anchors = require('./landmarks.json')
const {manifest, result: parked} = prepare(mesh)
const {result: trial} = prepare(mesh, 'manual-fit')

assert.equal(sha(mesh), anchors.sourceSha256)
assert.equal(manifest.bike, 'ember-mx')
assert.equal(manifest.vertices, 53179)
assert.equal(manifest.triangles, 38340)
assert.deepEqual(manifest.parts.front.pivot, anchors.front)
assert.deepEqual(manifest.parts.rear.pivot, anchors.rear)
for (const [i, p] of manifest.parts.steering.pivot.entries())
  assert(Math.abs(p - .5 * (anchors.steerTop[i] + anchors.steerBottom[i])) < 1e-7)

for (const [pack, flag, digest] of [
  [parked, 0, 'b6f531b8958c6a33f1f4e830affe6c7af61b62a0ba9d35a5a96e498811e51687'],
  [trial, 2, '295b175f9b3da9de277d242ae8fa5639b1a815eefa86ee540a43448c62069a03'],
]) {
  const b = pack.bytes
  assert.equal(pack.name, 'ember-mx.vvbike')
  assert.equal(sha(b), digest)
  assert.equal(pack.sha256, digest)
  assert.equal(b.toString('ascii', 0, 8), 'VVBK0001')
  assert.equal(b.readUInt32LE(8), b.length)
  assert.equal(b.readUInt32LE(12), 4)
  assert.equal(b.readBigUInt64LE(16), 0x502184DCCEADEC47n)
  assert.equal(b.readUInt32LE(24), manifest.vertices)
  assert.equal(b.readUInt32LE(28), manifest.triangles * 3)
  assert(b.subarray(32, 64).equals(Buffer.alloc(32)))
  assert.equal(b.toString('hex', 64, 96), anchors.sourceSha256)
  assert.equal(b.readUInt32LE(172), flag)
}
assert.throws(() => destination(path.join(__dirname, 'tmp')), /outside/)
assert.throws(() => prepare(mesh, 'aligned'), /Unsupported/)
const altered = Buffer.from(mesh)
altered[altered.length - 1] ^= 1
assert.throws(() => prepare(altered), /mismatch/)

console.log('Rigid split OK', manifest.vertices,manifest.triangles);
for(const [name,r] of Object.entries(manifest.parts))
  console.log(name, r.triangles, 'pivots',r.pivot, 'drift',r.maxRestErrorM);
const n=mesh.readUInt32LE(12), g=JSON.parse(mesh.subarray(20,20+n)), b=mesh.subarray(28+n);
const arr=i=>g.accessors[i], bytes=i=>g.bufferViews[arr(i).bufferView].byteOffset;
const read=(i,v)=>[0,4,8].map(a=>b.readFloatLE(bytes(i)+v*12+a));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const {front,rear,steering}=manifest.parts;
assert(Math.abs(front.pivot[2]-rear.pivot[2]-1.487)<1e-6);
assert.equal(Math.round(Math.acos(manifest.steeringAxis[1])*180/Math.PI),27);
assert.match(g.asset.copyright,/tevy \(CC0 1.0\)/);
const tyre={fw:new Float64Array(64),rw:new Float64Array(64)};
const sourceTri={fw:0,rw:0};
const lo=[10,10,10],hi=[-10,-10,-10], slacks={bodyFront:99,bodyRear:99,blade:99};
const [,ay,az]=manifest.steeringAxis,[,cy,cz]=steering.pivot;
const turns=Array.from({length:13},(_,i)=>[Math.sin((i-6)/10),Math.cos((i-6)/10)]);
function checkTread(key,wheel,x,y,z,dy){
  // Distance from a sampled point to a conservative annulus around the knobbies.
  const r=Math.hypot(z-wheel.pivot[2],y-wheel.pivot[1]-dy);
  slacks[key]=Math.min(slacks[key],Math.max(Math.abs(x)-(wheel===front?.045:.057),
    r-wheel.radius-.003,wheel.radius-.105-r));
}
let seat=0,skid=1;
for(const node of g.nodes) {
  const role=node.extras.assembly;
  const p=g.meshes[node.mesh].primitives[0],pos=p.attributes.POSITION;
  if(node.name.startsWith('wheel '))sourceTri[role]+=arr(p.indices).count/3;
  const points=[];
  for(let i=0;i<arr(pos).count;i++){
    const q=read(pos,i); points.push(q);
    const [,y,z]=q;
    for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],q[j]);hi[j]=Math.max(hi[j],q[j])}
    if(node.name.startsWith('Gripper seat') && Math.abs(z)<.02)seat=Math.max(seat,y);
    if(node.name.startsWith('Skid plate'))skid=Math.min(skid,y);
    if(g.materials[p.material].name==='Tread'){
      const side=tyre[role],hub=role==='fw'?front.pivot:rear.pivot;
      for(let j=0;j<side.length;j++) {
        const theta=j*Math.PI*2/side.length;
        side[j]=Math.max(side[j],(y-hub[1])*Math.cos(theta)+(z-hub[2])*Math.sin(theta));
      }
    }
  }
  if(role!=='body' && !(role==='steer' && /^(MX blade|Fender ridge|Number|Front shield)/.test(node.name)))continue;
  const n=arr(p.indices).count;
  for(let i=0;i<n;i+=3){
    const [A,B,C]=[0,1,2].map(j=>points[b.readUInt16LE(bytes(p.indices)+2*(i+j))]);
    points.push(A.map((a,k)=>(a+B[k]+C[k])/3));
  }
  for(const [x,y,z] of points) {
    for(const travel of [0,.075,.15]){
      if(role==='steer'){checkTread('blade',front,x,y,z,travel);continue}
      if(z<-.35) checkTread('bodyRear',rear,x,y,z,travel);
      if(z<.14)continue;
      const a=y-cy,d=z-cz,l=ay*a+az*d;
      for(const [s,c] of turns)
        checkTread('bodyFront',front,x*c+(ay*d-az*a)*s,
          cy+a*c+az*x*s+ay*l*(1-c),cz+d*c-ay*x*s+az*l*(1-c),travel);
    }
  }
}
assert.deepEqual(sourceTri,{fw:5868,rw:6944});
assert(Math.abs(seat-.960)<.001 && Math.abs(skid-.339)<.001);
console.log('Body and blade sampled clearances (m)',slacks);
for(const val of Object.values(slacks))assert(val>.004);
for(const side of ['fw','rw']){
  const r=side==='fw'?front.radius:rear.radius;
  console.log(side,'tread error (mm)',Math.max(...Array.from(tyre[side],e=>Math.abs(e-r)))*1000);
  for(const e of tyre[side]) assert(Math.abs(e-r)<.006);
}
console.log('Width, height, length (mm)',hi.map((x,j)=>Math.round((x-lo[j])*1000)));
assert.deepEqual(hi.map((x,j)=>Math.round((x-lo[j])*1000)), [821,1274,2173])
console.log('Ember MX checked both pack modes and four moving assemblies')
