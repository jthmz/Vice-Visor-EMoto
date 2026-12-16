'use strict'
// Check the actual kit against Volta. No writes or game access.
const assert = require('node:assert/strict')
const path = require('node:path')
const {inspect} = require('../../../rig-lab/size-bike.cjs')
const stock = require('../pack-volta.cjs')
const {readSource, prepare, destination} = require('./pack.cjs')

const bytes = readSource()
const base = stock.readSource()
const {manifest, result} = prepare(bytes, 'manual-fit')
const {result:parked} = prepare(bytes)
const original = stock.prepare(base, 'manual-fit')
const {g} = inspect(bytes)
assert.match(g.asset.copyright, /tevy .*CC0 1.0/)
assert.equal(g.extras.baseModelSha256, original.manifest.sourceSha256)
assert.equal(g.extras.sourceSha256, inspect(base).g.extras.sourceSha256)
assert.equal(result.name, 'volta-72.vvbike')
assert.equal(result.sha256, '1c3571fb415b574786aeea6277ca80a7958056e6ce3bb72e5ddb75e9fba81f27')
assert.equal(parked.sha256, '14f9088a6d701fcfd20e86292979ace03e4a3b3f6fb1cc745439c9311cba79b9')
assert.equal(parked.bytes.readUInt32LE(172), 0)
assert.equal(result.bytes.readUInt32LE(172), 2)
assert.equal(result.bytes.readUInt32LE(12), 3)
assert.equal(result.bytes.readBigUInt64LE(16), 0x10D323D555AC74DBn)
assert(parked.bytes.subarray(176).equals(result.bytes.subarray(176)))
assert.deepEqual(manifest.steeringAxis, original.manifest.steeringAxis)
assert.deepEqual(Object.keys(manifest.parts), ['frame','steering','front','rear'])
for (const [key, part] of Object.entries(manifest.parts))
  assert.deepEqual(part.pivot, original.manifest.parts[key].pivot)
assert.equal(manifest.triangles, 36504)
assert.equal(manifest.vertices, 49003)

function partsOf(glb) {
  const {g} = inspect(glb)
  const binary = glb.subarray(28 + glb.readUInt32LE(12))
  function read(id) {
    const v = g.bufferViews[g.accessors[id].bufferView]
    return binary.subarray(v.byteOffset, v.byteOffset+v.byteLength)
  }
  const rows = new Map()
  for (const node of g.nodes) {
    const p = g.meshes[node.mesh].primitives[0]
    const key = node.extras.assembly + '/' + node.name
    assert(!rows.has(key), key)
    rows.set(key, {positions:read(p.attributes.POSITION), normals:read(p.attributes.NORMAL),
      triangles:read(p.indices), finish:g.materials[p.material]})
  }
  return rows
}

const previous = partsOf(base)
const parts = partsOf(bytes)
for (const [key, part] of previous) {
  // Retain both wheel groups in their entirety and the original rig contacts.
  if (/^(fw|rw)\/|^steer\/fork |^body\/(Seat cushion|Foot |Chain |Swingarm|Pivot |Number 72)/.test(key))
    assert(parts.has(key), key)
  if (parts.has(key)) assert.deepEqual(parts.get(key), part, key)
}
for (const key of [
  'steer/Front 72 / Indigo', 'steer/Projector halo / Daylight', 'steer/Sun shield / Sunflower',
  'body/High tail / Sunflower', 'body/Lifting rail / Black anodized', 'body/Solstice disc / Ember',
  'body/Rally tank / Sunflower', 'body/Seat binding / Sea glass', 'body/Plate mounts / Black anodized'
]) assert(parts.has(key), key)

// Sample new vertices and face centers against both tread cylinders with
// the smallest frame, 150 mm compression and the runner's steering range.
// These are geometry bounds, not evidence of a particular rider animation.
const {front, rear, steering} = manifest.parts
const [, ay, az] = manifest.steeringAxis
const [, cy, cz] = steering.pivot
const scale = .8
const compression = .150
const gap = {front:Infinity, rear:Infinity, tower:Infinity}
function clearance(key, wheel, x, y, z) {
  const radial = Math.hypot(y-wheel.pivot[1]-compression, z-wheel.pivot[2])
  const half = wheel === front ? .060 : .059
  gap[key] = Math.min(gap[key], Math.max(Math.abs(x)*scale-half, radial*scale-wheel.radius))
}
function check(point, tower) {
  let [x,y,z] = point
  if (tower) {
    // Use the compressed fork height as a lower bound above the crown.
    clearance('tower', front, x, cy+(y-cy)*(1-compression/(cy-front.pivot[1])), z)
    return
  }
  const hinge = .82919365+.07251016*z
  const stretch = 1-compression/.49208368
  y = hinge + (y-hinge)*Math.min(1.10, 1.12*stretch)
  clearance('rear', rear, x, y, z)
  // Inverse rotation of the fixed body into fork space, at either lock.
  const a = y-cy, b = z-cz, dot = ay*a+az*b
  for (let i=-6; i<=6; i++) {
    const c = Math.cos(i/10), s = Math.sin(i/10)
    clearance('front', front, x*c+(ay*b-az*a)*s,
      cy+a*c+az*x*s+ay*dot*(1-c), cz+b*c-ay*x*s+az*dot*(1-c))
  }
}
let peak = 0
for (const [key, {positions,triangles}] of parts) {
  if (previous.has(key)) continue
  const tower = key.startsWith('steer/')
  assert(tower || key.startsWith('body/'), key)
  const read = i => [0,4,8].map(j => positions.readFloatLE(i*12+j))
  for (let i=0; i<positions.length/12; i++) {
    const p = read(i)
    check(p, tower)
    if (tower) peak = Math.max(peak, p[1])
  }
  for (let i=0; i<triangles.length; i+=6) {
    const [a,b,c] = [0,2,4].map(j => read(triangles.readUInt16LE(i+j)))
    check(a.map((v,k) => (v+b[k]+c[k])/3), tower)
  }
}
assert(peak > 1.12 && peak < 1.13)
for (const [name,value] of Object.entries(gap))
  assert(Number.isFinite(value) && value > .010, name + ' estimated gap ' + value)

const changed = Buffer.from(bytes)
changed[changed.length-1] ^= 1
assert.throws(() => prepare(changed), /SHA-256/)
assert.throws(() => prepare(base), /SHA-256/)
assert.throws(() => prepare(bytes, 'aligned'), /Unsupported/)
assert.throws(() => destination(path.join(__dirname, 'new')), /outside/)
assert.throws(() => destination(path.resolve(__dirname, '../../../..')), /preserve/)
console.log('Solstice sources, contacts, both package modes, wheel buffers and sampled clearance passed.')
