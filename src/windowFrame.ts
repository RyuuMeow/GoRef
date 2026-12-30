import { invoke } from '@tauri-apps/api/core'

// The native sampler reads only the calling GoRef client window. Coordinates
// in the WebView are CSS pixels, while the frame contains physical pixels.
export async function windowPixels() {
  const data = await invoke<ArrayBuffer>('sample_window')
  const [w, h] = new Uint32Array(data, 0, 2)
  const bgra = new Uint8Array(data, 8)
  if (!w || !h || bgra.length !== w * h * 4) throw Error('Invalid window frame')
  return { w, h, bgra }
}
