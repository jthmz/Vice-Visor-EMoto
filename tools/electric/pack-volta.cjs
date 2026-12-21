#!/usr/bin/env node
// Requires a separate, locally supplied Volta input. No installation or game access.
'use strict'
const {createHash}=require('node:crypto')
const fs=require('node:fs')
const path=require('node:path')
const {split}=require('../../rig-lab/split-bike.cjs')
const {pack,save}=require('../../rig-lab/pack-bike.cjs')
const sha=data=>createHash('sha256').update(data).digest('hex')
const sourceSha256='ec0c0ba1559a680bc1d32bc75f75e348780e2c40c4ade1d578abd0ede9fe80fc'
const anchors={
  sourceSha256,
  front:[0,.2974285714285714,.630],
  rear:[0,.2914285714285714,-.630],
  steerTop:[0,.9214285714285714,.2908922862857143],
  steerBottom:[0,.7842135667035627,.3608068232456045],
}

function readSource(){
  const pathName=path.join(__dirname,'volta-72.glb')
  const info=fs.statSync(pathName)
  if(!info.isFile() || info.size!==1373376)throw Error('Expected the included Volta 72 GLB')
  return fs.readFileSync(pathName)
}

function prepare(bytes,mode='parked-only'){
  if(mode!=='parked-only' && mode!=='manual-fit')throw Error('Unsupported Volta 72 preview mode')
  if(sha(bytes)!==sourceSha256)throw Error('Volta 72 source SHA-256 mismatch')
  const {manifest,files}=split(bytes,anchors)
  manifest.bike='volta-72'
  const rig=Buffer.from(JSON.stringify(manifest,null,2)+'\n')
  files.set('rig.json',rig)
  const profile={schema:1,bike:manifest.bike,model:'sanchez',mode,sourceSha256,rigSha256:sha(rig)}
  return {manifest,profile,result:pack(files,profile)}
}

if(require.main===module){
  try {
    const [output,option]=process.argv.slice(2)
    if(!output || process.argv.length>4 || (option!==undefined && option!=='--manual-fit'))
      throw Error('Usage: node pack-volta.cjs NEW-DIRECTORY [--manual-fit]')
    // Resolve the existing parent first so a symlink to the checkout cannot
    // redirect output from a path which only looks external.
    const target=path.resolve(output)
    const folder=path.join(fs.realpathSync(path.dirname(target)),path.basename(target))
    const relative=path.relative(path.resolve(__dirname,'../..'),folder)
    if(!path.isAbsolute(relative) && relative!=='..' && !relative.startsWith('..'+path.sep))
      throw Error('Choose an output directory outside the source tree')
    const {result,profile}=prepare(readSource(),option?'manual-fit':'parked-only')
    save(folder,[result])
    console.log('Volta 72 / '+profile.mode+' / ID 3 / no installation performed')
  } catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={prepare,readSource}
