import { tr } from '../i18n.ts'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreURL from '@ffmpeg/core?url'
import { browserFile, remember } from '../storage'
import type { Item } from '../model'
import { gif } from '../Playback'

// Match the native movie export. Use a fresh worker and in-memory filesystem
// for each source. Only explicit demuxers and fixed file names are allowed.
export async function encode(a: Item, signal: AbortSignal, report: (s: string) => void) {
  const file = a.asset && browserFile(a.asset.id)
  if (!file || !a.crop) throw Error(tr('Relink the asset first.'))
  if (file.size > 256 * 1024 * 1024)
    throw Error(tr('The video exceeds 256 MiB. Export it in the desktop app.'))
  const animated = gif(a)
  const name = a.asset!.name
  const demux = animated ? 'gif' : /\.webm$/i.test(name) ? 'matroska' : /\.ogv$/i.test(name) ? 'ogg' : 'mov'
  const ext = animated ? 'gif' : 'mp4'
  const mime = animated ? 'image/gif' : 'video/mp4'
  const { x, y, w, h } = a.crop
  const filter =
    (a.flip ? 'hflip,' : '') +
    (a.grayscale ? 'hue=s=0,' : '') +
    'crop=iw*' +
    w +
    ':ih*' +
    h +
    ':iw*' +
    x +
    ':ih*' +
    y +
    ':exact=1' +
    (animated
      ? ',split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse'
      : ',pad=ceil(iw/2)*2:ceil(ih/2)*2')
  const options = animated
    ? ['-loop', '0']
    : [
        '-map',
        '0:a:0?',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '17',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-movflags',
        '+faststart',
      ]
  const ff = new FFmpeg()
  let wasmURL = ''
  const stop = () => ff.terminate()
  signal.addEventListener('abort', stop, { once: true })
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'assets/ffmpeg-0.12.10.bin', { signal })
    if (!res.ok || !res.body || !('DecompressionStream' in window))
      throw Error(tr('Could not load the converter on this device.'))
    const data = res.body.pipeThrough(new DecompressionStream('gzip'))
    wasmURL = URL.createObjectURL(
      new Blob([await new Response(data).arrayBuffer()], { type: 'application/wasm' }),
    )
    signal.throwIfAborted()
    const timer = setTimeout(stop, 30000)
    try {
      await ff.load({ coreURL: new URL(coreURL, location.href).href, wasmURL })
    } finally {
      clearTimeout(timer)
    }
    ff.on('progress', ({ progress }) => {
      if (Number.isFinite(progress))
        report(tr('Converting') + ' ' + Math.max(0, Math.min(100, Math.round(progress * 100))) + '%')
    })
    const input = await file.arrayBuffer()
    signal.throwIfAborted()
    await ff.writeFile('input', new Uint8Array(input))
    const out = 'out.' + ext
    const code = await ff.exec([
      '-v',
      'error',
      '-protocol_whitelist',
      'file',
      '-f',
      demux,
      '-i',
      'input',
      '-map',
      '0:v:0',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      ...options,
      '-vf',
      filter,
      out,
    ])
    if (code !== 0)
      throw Error(
        tr('Conversion failed. The original was not exported. Check the format and available memory.'),
      )
    const result = await ff.readFile(out)
    if (typeof result === 'string' || !result.length) throw Error(tr('The converter returned an empty file.'))
    signal.throwIfAborted()
    return remember(
      tr('{stem} Crop.{ext}')
        .replace('{ext}', ext)
        .replace('{stem}', () => name.replace(/\.[^.]+$/, '')),
      new Blob([new Uint8Array(result)], { type: mime }),
    )
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
    if (wasmURL) URL.revokeObjectURL(wasmURL)
  }
}
