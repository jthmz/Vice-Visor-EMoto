export const limit = 64 * 1024 * 1024

export function header(buffer) {
  if (!buffer || buffer.byteLength < 24 || buffer.byteLength > limit)
    throw Error('Choose a GLB up to 64 MiB.')
  const dv = new DataView(buffer)
  const word = i => dv.getUint32(i, true)
  if (word(0) !== 0x46546c67 || word(4) !== 2 || word(8) !== buffer.byteLength ||
      word(16) !== 0x4e4f534a || word(12) > buffer.byteLength - 20)
    throw Error('Choose a valid glTF 2.0 binary file.')
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,word(12))))
  for (const item of [...(json.buffers || []), ...(json.images || [])]) {
    if (item.uri !== undefined && !/^data:(?:image\/(?:png|jpeg|webp|avif)|application\/(?:octet-stream|gltf-buffer));base64,/i.test(item.uri))
      throw Error('External files are blocked. Export with all textures embedded.')
  }
  if (json.extensionsRequired?.some(x => /draco|meshopt|basisu/i.test(x)))
    throw Error('Re-export without Draco, Meshopt or KTX2 compression.')
  return json
}

// A label is a lead for visual inspection. It cannot prove a valid wheel pivot.
export function group(name) {
  const s = name.toLowerCase().replace(/[_\s.-]/g,'')
  if (/wheel|tyre|tire|rim/.test(s)) {
    if (/front|wheel(f|lf|rf)$/.test(s)) return 'fw'
    if (/rear|back|wheel(r|lr|rr)$/.test(s)) return 'rw'
  }
  return /fork|steer|handlebar/.test(s) ? 'fork' : null
}
