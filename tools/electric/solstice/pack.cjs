#!/usr/bin/env node
// One optional appearance for the existing ID 3 slot. No installer actions.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {split} = require('../../../rig-lab/split-bike.cjs')
const {pack, save} = require('../../../rig-lab/pack-bike.cjs')

const sha = data => createHash('sha256').update(data).digest('hex')
const sourceSha256 = 'b506918a6dfcf73ac5205ab158f3e2ece824e60fee9076ebe82f191ed7a29153'
const anchors = {
  sourceSha256,
  front: [0, .2974285714285714, .630],
  rear: [0, .2914285714285714, -.630],
  steerTop: [0, .9214285714285714, .2908922862857143],
  steerBottom: [0, .7842135667035627, .3608068232456045],
}

function readSource() {
  const file = path.join(__dirname, 'solstice.glb')
  const entry = fs.lstatSync(file)
  if (!entry.isFile() || entry.size !== 1499948) throw Error('Expected the included Solstice GLB')
  return fs.readFileSync(file)
}

function prepare(data, mode = 'parked-only') {
  if (!['parked-only','manual-fit'].includes(mode)) throw Error('Unsupported Solstice mode')
  if (sha(data) !== sourceSha256) throw Error('Solstice source SHA-256 mismatch')
  const {manifest, files} = split(data, anchors)
  manifest.bike = 'volta-72'
  const rig = Buffer.from(JSON.stringify(manifest, null, 2) + '\n')
  files.set('rig.json', rig)
  const profile = {schema:1, bike:manifest.bike, model:'sanchez', mode, sourceSha256, rigSha256:sha(rig)}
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
    console.log('Volta 72 Solstice / ' + mode + ' / ID 3 / no installation performed')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
module.exports = {prepare, readSource, destination}
