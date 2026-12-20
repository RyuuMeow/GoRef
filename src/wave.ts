import { tr } from './i18n.ts'
import { invoke } from '@tauri-apps/api/core'
import { type Asset, type Item } from './model.ts'
import { desktop, fromFile, source } from './storage.ts'

async function decode(a: Item) {
  // Desktop streams common codecs. Limit the in-memory fallback for other sources.
  if ((a.duration || 0) > 1200 || (a.asset?.size || 0) > 128 * 1024 ** 2)
    throw Error(tr('Audio is too large to decode in memory'))
  const response = await fetch(source(a)!)
  if (!response.ok) throw Error(tr('Could not load audio'))
  return new OfflineAudioContext(1, 1, 48000).decodeAudioData(await response.arrayBuffer())
}
async function measure(a: Item, duration: number) {
  if (desktop && a.asset) {
    try {
      return await invoke<number[]>('waveform', { id: a.asset.id, duration })
    } catch {
      /* try WebView codecs */
    }
  }
  const track = await decode(a),
    peaks = new Array<number>(1024).fill(0)
  for (let ch = 0; ch < track.numberOfChannels; ch++) {
    const samples = track.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) {
      const bin = Math.floor((i * peaks.length) / samples.length)
      peaks[bin] = Math.max(peaks[bin], Math.abs(samples[i]))
    }
  }
  return peaks
}
const waves = new Map<string, Promise<number[]>>()
let queue = Promise.resolve()
export function waveform(a: Item, duration: number) {
  const key = source(a)! + '|' + duration
  let result = waves.get(key)
  if (!result) {
    result = queue.then(() => measure(a, duration))
    queue = result.then(
      () => {},
      () => {
        waves.delete(key)
      },
    )
    if (waves.size >= 96) waves.delete(waves.keys().next().value!)
    waves.set(key, result)
  }
  return result
}
export async function shortAudio(a: Item) {
  const { start, end } = a.trim!
  if (desktop && a.asset) {
    try {
      return await invoke<Asset>('trim_audio', { id: a.asset.id, start, end })
    } catch {
      /* try WebView codecs */
    }
  }
  const track = await decode(a)
  const rate = track.sampleRate,
    channels = track.numberOfChannels
  const first = Math.round(start * rate),
    last = Math.min(track.length, Math.round(end * rate))
  const size = (last - first) * channels * 2
  if (size <= 0) throw Error(tr('Invalid audio range'))
  const wav = new DataView(new ArrayBuffer(44 + size))
  const tag = (at: number, v: string) => Array.from(v, (c, i) => wav.setUint8(at + i, c.charCodeAt(0)))
  const u32 = (at: number, v: number) => wav.setUint32(at, v, true)
  const u16 = (at: number, v: number) => wav.setUint16(at, v, true)
  tag(0, 'RIFF')
  u32(4, size + 36)
  tag(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, channels)
  u32(24, rate)
  u32(28, rate * channels * 2)
  u16(32, channels * 2)
  u16(34, 16)
  tag(36, 'data')
  u32(40, size)
  for (let ch = 0; ch < channels; ch++) {
    const src = track.getChannelData(ch)
    for (let i = first; i < last; i++)
      wav.setInt16(
        44 + ((i - first) * channels + ch) * 2,
        Math.max(-32768, Math.min(32767, Math.round(src[i] * 32768))),
        true,
      )
  }
  return fromFile(new File([wav], a.name.replace(/\.[^.]+$/, '') + tr(' Clip.wav'), { type: 'audio/wav' }))
}
