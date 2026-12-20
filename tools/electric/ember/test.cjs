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
assert.equal(manifest.vertices, 63160)
assert.equal(manifest.triangles, 41782)
assert.deepEqual(manifest.parts.front.pivot, anchors.front)
assert.deepEqual(manifest.parts.rear.pivot, anchors.rear)
for (const [i, p] of manifest.parts.steering.pivot.entries())
  assert(Math.abs(p - .5 * (anchors.steerTop[i] + anchors.steerBottom[i])) < 1e-7)

for (const [pack, flag, digest] of [
  [parked, 0, 'fbce90ffefe2646f72843728707bb1767d599a91e30cba4a85fd600f4992dac2'],
  [trial, 2, '6b62e870ec2e242dccd335c9bfbea3c2d6972f68675bdf9d1d37e3d351eaa4d3'],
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
const lo=[10,10,10],hi=[-10,-10,-10], slacks={bodyFront:99,bodyRear:99,blade:99,fork:99};
const [,ay,az]=manifest.steeringAxis,[,cy,cz]=steering.pivot;
const turns=Array.from({length:13},(_,i)=>[Math.sin((i-6)/10),Math.cos((i-6)/10)]);
function checkTread(key,wheel,x,y,z,dy){
  // Distance from a sampled point to a conservative annulus around the knobbies.
  const r=Math.hypot(z-wheel.pivot[2],y-wheel.pivot[1]-dy);
  slacks[key]=Math.min(slacks[key],Math.max(Math.abs(x)-(wheel===front?.045:.057),
    r-wheel.radius-.003,wheel.radius-.105-r));
}
// The steer and wheel streams, peg geometry, swingarms and shock use the
// previous ride's positions, normals and indices. Split metadata changes
// when the body changes, so hash the actual geometry streams instead.
const datums=createHash('sha256');
const cells=[];
const drive={};
let seat=0,skid=1;
for(const node of g.nodes) {
  const role=node.extras.assembly;
  const p=g.meshes[node.mesh].primitives[0],pos=p.attributes.POSITION;
  if(role!=='body'||/^(Foot peg|Peg perch|Serrations|Swingarm|Shock|Pivot axle|Damper|Single shock)/.test(node.name)){
    for(const idx of [pos,p.attributes.NORMAL,p.indices]){
      const v=g.bufferViews[arr(idx).bufferView];
      datums.update(b.subarray(v.byteOffset,v.byteOffset+v.byteLength));
    }
  }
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
  if(node.name.startsWith('Chain ')){
    // Recover each tube centre from its six edge quads. Test the actual
    // generated endpoints, including the ends hidden by the pivot cover.
    const centre=(base,edge)=>[0,1,2].map(k=>{
      let sum=0;
      for(let j=0;j<6;j++)sum+=points[b.readUInt16LE(bytes(p.indices)+2*(base+6*j+edge))][k];
      return sum/6;
    });
    if(node.name.startsWith('Chain guide')){
      drive.runs=[0,72].map(i=>[centre(i,0),centre(i,5)]);
    }else{
      const arc=(base,count)=>[centre(base,0),...Array.from({length:count},(_,i)=>centre(base+i*36,5))];
      drive.wraps=[arc(23*36,9),arc(0,23)];
    }
  }
  if(node.name.startsWith('Cell floors')){
    // Six triangles per well. Compare cell centres on each face, including
    // staggered neighbours. The 15.9 mm outer rims must clear one another.
    for(let i=0;i<n;i+=18){
      const c=points[b.readUInt16LE(bytes(p.indices)+2*i)];
      assert(Math.abs(Math.abs(c[0])-.109)<1e-6);
      for(const [x,y,z] of cells)
        if(c[0]===x)assert(Math.hypot(c[1]-y,c[2]-z)>.0159*Math.sqrt(3));
      cells.push(c);
    }
  }
  if(node.name.startsWith('Cell bevels')){
    assert.equal(n,77*36);
    assert(Math.abs(arr(pos).max[0]-.116)<1e-6 && Math.abs(arr(pos).min[0]+.116)<1e-6);
  }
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
      // Approximate each upper fork with a 33 mm cylinder on the dust
      // seal axis. Check the shroud in the plane normal to the steering axis.
      if(!travel && /^(Flywing|Chin spoiler|Air tunnel)/.test(node.name)){
        const h=ay*d-az*a;
        for(const [s,c] of turns){
          const gap=Math.hypot(Math.abs(x*c+h*s)-.098,h*c-x*s-.022)-.033;
          slacks.fork=Math.min(slacks.fork,gap);
        }
      }
      for(const [s,c] of turns)
        checkTread('bodyFront',front,x*c+(ay*d-az*a)*s,
          cy+a*c+az*x*s+ay*l*(1-c),cz+d*c-ay*x*s+az*l*(1-c),travel);
    }
  }
}
assert.deepEqual(sourceTri,{fw:5868,rw:6944});
assert.equal(datums.digest('hex'),'900ebd1ee8a471d50fe2f501dc83e48367a50b24b8ce87da5df0309784b81dc7');
assert.equal(cells.length,77);
assert.equal(cells.filter(([x])=>x>0).length,45);
for(const [end,[y,z,r]] of [[.49,-.114,.044],[.340,-.742,.127]].entries()){
  const wrap=drive.wraps[end];
  for(const [x,h,d] of wrap){
    assert(Math.abs(x-.098)<1e-6);
    assert(Math.abs(Math.hypot(h-y,d-z)-r)<1e-6);
  }
  assert((wrap[Math.floor(wrap.length/2)][2]-z)*(end?-1:1)>r*.9);
  for(const tip of [wrap[0],wrap.at(-1)]){
    const gaps=drive.runs.map(run=>Math.hypot(...tip.map((p,i)=>p-run[end][i])));
    assert(Math.min(...gaps)<1e-6 && Math.max(...gaps)>r);
  }
}
assert(Math.abs(seat-.960)<.001 && Math.abs(skid-.339)<.001);
console.log('Body, blade and fork sampled clearances (m)',slacks);
for(const val of Object.values(slacks))assert(val>.004);
for(const side of ['fw','rw']){
  const r=side==='fw'?front.radius:rear.radius;
  console.log(side,'tread error (mm)',Math.max(...Array.from(tyre[side],e=>Math.abs(e-r)))*1000);
  for(const e of tyre[side]) assert(Math.abs(e-r)<.006);
}
console.log('Width, height, length (mm)',hi.map((x,j)=>Math.round((x-lo[j])*1000)));
assert.deepEqual(hi.map((x,j)=>Math.round((x-lo[j])*1000)), [821,1274,2173])
console.log('Ember MX checked both pack modes and four moving assemblies')
