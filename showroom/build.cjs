// A file:// viewer needs the modules themselves in the import map.
// Model data is read only in the browser after the user picks a local file.
const fs = require('node:fs')
const path = require('node:path')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')
const three = name => read('node_modules/three/' + name)
const encode = text => 'data:text/javascript;base64,' + Buffer.from(text).toString('base64')

function build() {
  const imports = {
    inspect: encode(read('inspect.mjs')),
    'three-core': encode(three('build/three.core.min.js')),
    three: encode(three('build/three.module.min.js').replaceAll('./three.core.min.js', 'three-core')),
    'geometry-utils': encode(three('examples/jsm/utils/BufferGeometryUtils.js')),
    'gltf-loader': encode(three('examples/jsm/loaders/GLTFLoader.js').replace('../utils/BufferGeometryUtils.js', 'geometry-utils'))
  }
  return read('template.html')
    .replace('@@IMPORTS@@', () => JSON.stringify({imports}))
    .replace('@@CODE@@', () => read('viewer.mjs'))
    .replace('@@LICENSE@@', () => three('LICENSE'))
}

module.exports = build
if (require.main === module) {
  const html = build()
  fs.writeFileSync(path.join(__dirname, 'index.html'), html)
  console.log('Offline showroom ready, ' + Buffer.byteLength(html) + ' bytes')
}
