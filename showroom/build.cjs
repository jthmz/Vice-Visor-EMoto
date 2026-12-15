// No server or bundler. The import map holds exact npm vendor sources with
// two relative module specifiers remapped to local names for file:// use.
const fs = require('node:fs')
require('./axles.cjs')
const read = path => fs.readFileSync(path, 'utf8')
const three = path => read('node_modules/three/' + path)
const encode = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64')
const imports = {
  inspect: encode(read('inspect.mjs')),
  'three-core': encode(three('build/three.core.min.js')),
  three: encode(three('build/three.module.min.js').replaceAll('./three.core.min.js', 'three-core')),
  'geometry-utils': encode(three('examples/jsm/utils/BufferGeometryUtils.js')),
  'gltf-loader': encode(three('examples/jsm/loaders/GLTFLoader.js').replace('../utils/BufferGeometryUtils.js', 'geometry-utils'))
}
const html = read('template.html')
  .replace('@@IMPORTS@@', () => JSON.stringify({imports}))
  .replace('@@MODEL@@', () => fs.readFileSync('Axle-study.glb').toString('base64'))
  .replace('@@CODE@@', () => read('viewer.mjs'))
  .replace('@@LICENSE@@', () => three('LICENSE'))
fs.writeFileSync('index.html', html)
console.log('Offline showroom ready, ' + Buffer.byteLength(html) + ' bytes')
