#!/usr/bin/env node
// Independent slot 4, distinct from the Ultra Bee on the same donor. No installer actions.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {split} = require('../../../rig-lab/split-bike.cjs')
const {pack, save} = require('../../../rig-lab/pack-bike.cjs')

const sha = data => createHash('sha256').update(data).digest('hex')
const sourceSha256 = 'bd76df871acd10a1c898334980283bf5fa15cb50070a372361e58f04c3b95a2e'
const anchors = {
  sourceSha256,
  front: [0, .347, .745],
  rear: [0, .340, -.742],
  steerTop: [0, 1.075, .349374334],
  steerBottom: [0, .9146188256460938, .4310926239531184],
}

function readSource() {
  const file = path.join(__dirname, 'ember-mx.glb')
  const entry = fs.lstatSync(file)
  if (!entry.isFile() || entry.size !== 1604928) throw Error('Expected the included Ember MX GLB')
  return fs.readFileSync(file)
}

function prepare(data, mode = 'parked-only') {
  if (!['parked-only','manual-fit'].includes(mode)) throw Error('Unsupported Ember MX mode')
  if (sha(data) !== sourceSha256) throw Error('Ember MX source SHA-256 mismatch')
  const {manifest, files} = split(data, anchors)
  manifest.bike = 'ember-mx'
  const rig = Buffer.from(JSON.stringify(manifest, null, 2) + '\n')
  files.set('rig.json', rig)
  const profile = {schema:1, bike:manifest.bike, model:'manchez', mode, sourceSha256, rigSha256:sha(rig)}
  return {manifest, result:pack(files, profile)}
}

function destination(output) {
  // Resolve the parent before testing containment, even for a linked directory.
  const target = path.resolve(output)
  const folder = path.join(fs.realpathSync(path.dirname(target)), path.basename(target))
  const relative = path.relative(fs.realpathSync(path.resolve(__dirname, '../../..')), folder)
  if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..'+path.sep))
    throw Error('Choose a new directory outside the source tree')
  if (fs.existsSync(folder)) throw Error('Choose a new directory to preserve existing files')
  return folder
}

if (require.main === module) {
  try {
    const [out, option] = process.argv.slice(2)
    if (!out || process.argv.length > 4 || (option !== undefined && option !== '--manual-fit'))
      throw Error('Usage: node pack.cjs NEW-DIRECTORY [--manual-fit]')
    const folder = destination(out)
    const mode = option ? 'manual-fit' : 'parked-only'
    const {result} = prepare(readSource(), mode)
    save(folder, [result])
    console.log('Ember MX / ' + mode + ' / ID 4 / no installation performed')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
module.exports = {prepare, readSource, destination}
