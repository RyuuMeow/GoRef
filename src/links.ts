import { validURL, youtube, type Item } from './model.ts'
import { pinTransfer } from './pinterest.ts'
import { probe } from './storage.ts'

// Build the player URL from identifiers, never execute pasted HTML.
export function provider(raw?: string) {
  if (!raw || !validURL(raw)) return
  const u = new URL(raw)
  const h = u.hostname.replace(/^(www|m)\./, '')
  const path = u.pathname
  if (h === 'vimeo.com' || h === 'player.vimeo.com') {
    const m = path.match(
      /^\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d+)(?:\/([\da-f]+))?\/?$/i,
    )
    if (m) {
      const code = m[2] || u.searchParams.get('h') || ''
      return {
        name: 'Vimeo',
        url:
          'https://player.vimeo.com/video/' +
          m[1] +
          '?autoplay=1&dnt=1' +
          (/^[\da-f]+$/i.test(code) ? '&h=' + code : ''),
      }
    }
  }
  if (h === 'bilibili.com' || h === 'player.bilibili.com') {
    const aid = u.searchParams.get('aid')
    const id =
      path.match(/^\/video\/(BV[\da-z]+|av\d+)/i)?.[1] ||
      u.searchParams.get('bvid') ||
      (aid ? 'av' + aid : '')
    const page = Number(u.searchParams.get('p') || u.searchParams.get('page')) || 1
    if (/^(BV[\da-z]+|av\d+)$/i.test(id))
      return {
        name: 'bilibili',
        url:
          'https://player.bilibili.com/player.html?' +
          (id.startsWith('av') ? 'aid=' + id.slice(2) : 'bvid=' + id) +
          '&page=' +
          Math.max(1, Math.floor(page)) +
          '&autoplay=1',
      }
  }
  if (h === 'open.spotify.com') {
    const m = path.match(
      /^\/(?:intl-[a-z]+\/)?(?:embed\/)?(track|episode|show|album|playlist|artist)\/([a-z\d]+)\/?$/i,
    )
    if (m) return { name: 'Spotify', url: 'https://open.spotify.com/embed/' + m[1] + '/' + m[2], audio: true }
  }
  if (h === 'soundcloud.com' && /^\/[\w-]+\/(?:sets\/)?[\w-]+\/?$/.test(path)) {
    return {
      name: 'SoundCloud',
      url:
        'https://w.soundcloud.com/player/?auto_play=true&url=' +
        encodeURIComponent('https://soundcloud.com' + path),
      audio: true,
    }
  }
}
export const embedded = (src?: string) => !!(youtube(src) || provider(src))

// Inspect inert markup only. Skip images used as poster art for a player.
export function embeddedURL(html: string, base?: string) {
  const tpl = document.createElement('template')
  tpl.innerHTML = html.slice(0, 196608)
  const nodes = tpl.content.querySelectorAll(
    'iframe[src],video[src],video source[src],audio[src],audio source[src],meta[property="og:video"],meta[property="og:video:url"],meta[property="og:video:secure_url"],meta[property="og:audio"],meta[name="twitter:player"],a[href]',
  )
  for (const el of nodes) {
    const ref = el.getAttribute('content') || el.getAttribute('src') || el.getAttribute('href')
    if (!ref) continue
    try {
      const url = validURL(new URL(ref, base).href)
      if (url && (embedded(url) || !el.matches('iframe,a,meta[name="twitter:player"]'))) return url
    } catch {}
  }
}
export function transferURL(dt: DataTransfer) {
  const uri = dt
    .getData('text/uri-list')
    .split(/\r?\n/)
    .find((s) => s && !s.startsWith('#'))
  const raw =
    validURL(uri || '') ||
    validURL(dt.getData('text/plain')) ||
    validURL(dt.getData('text/x-moz-url').split(/\r?\n/)[0])
  const plain = dt.getData('text/plain').trim()
  const html = dt.getData('text/html') || (/^<(?:iframe|video|audio)\b/i.test(plain) ? plain : '')
  const pin = pinTransfer(raw, html, plain)
  if (pin) return pin
  const url = raw || (html && embeddedURL(html))
  if (url) return { url, hint: undefined }
}
// When a site allows a cross-origin read, inspect the start of its document
// for a player or media metadata. Never load a whole movie as a text response.
async function pagePlayer(src: string, signal: AbortSignal) {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 1900)
  try {
    const r = await fetch(src, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, stop.signal]),
    })
    if (!r.ok || !r.body || !r.headers.get('content-type')?.includes('text/html')) return
    const reader = r.body.getReader(),
      decoder = new TextDecoder()
    let text = ''
    while (text.length < 196608) {
      const chunk = await reader.read()
      if (chunk.done) break
      text += decoder.decode(chunk.value.subarray(0, 196608 - text.length), { stream: true })
    }
    return embeddedURL(text, r.url || src)
  } catch {
    return
  } finally {
    clearTimeout(timer)
    stop.abort()
  }
}

export async function resolveLink(item: Item, auto: boolean, signal: AbortSignal): Promise<Item> {
  const src = item.src!
  if (!auto && item.kind === 'link') return item
  const player = (url: string): Item => ({
    ...item,
    kind: 'video',
    w: 400,
    h: provider(url)?.audio ? 152 : 225,
    playbackSrc: url === src ? undefined : url,
  })
  if (embedded(src) && item.kind !== 'image') return player(src)
  if (!auto) return probe(item, signal)
  const videoFirst = item.kind === 'video' || item.kind === 'audio'
  const formats: ('video' | 'image')[] = videoFirst ? ['video', 'image'] : ['image', 'video']
  for (const kind of formats) {
    signal.throwIfAborted()
    const result = await probe({ ...item, kind, w: 400, h: 225 }, signal, kind === item.kind ? 6500 : 2000)
    if (result.naturalW || result.kind === 'audio') return result
  }
  signal.throwIfAborted()
  const found = await pagePlayer(src, signal)
  if (found && found !== src) {
    if (embedded(found)) return player(found)
    const direct = await probe({ ...player(found), src: found }, signal, 3000)
    if (direct.naturalW || direct.kind === 'audio') return { ...direct, src, playbackSrc: found }
  }
  return { ...item, kind: 'link', w: 306, h: 82 }
}
