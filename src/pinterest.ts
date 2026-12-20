import { invoke } from '@tauri-apps/api/core'
import { validURL, type Asset, type Item } from './model.ts'
import { desktop, discard, fromFile, probe } from './storage.ts'

function pinAddress(raw = '') {
  const url = validURL(raw)
  if (!url) return
  const u = new URL(url)
  if (u.port) return
  const { hostname, pathname } = u
  if (hostname === 'pin.it' && /^\/[\w-]+\/?$/.test(pathname)) return 'https://pin.it' + pathname
  if (hostname === 'i.pinimg.com' && /\.(jpe?g|webp|png|gif|avif)$/i.test(pathname))
    return 'https://i.pinimg.com' + pathname + u.search
  if (!/^(?:[\w-]+\.)*pinterest\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/.test(hostname)) return
  const id = pathname.match(/^\/pin\/(?:[^/]+--)?(\d+)\/?$/)?.[1]
  if (id) return 'https://www.pinterest.com/pin/' + id + '/'
}
const isImage = (url?: string) => !!url?.startsWith('https://i.pinimg.com/')

// A browser drag can provide the Pin as an anchor and its thumbnail as the URI.
export function pinTransfer(raw: string | undefined, html: string, text: string) {
  const src = pinAddress(raw)
  if (raw && !src) return
  let page = isImage(src) ? undefined : src
  let hint = isImage(src) ? src : undefined
  if (html && (!raw || src)) {
    const template = document.createElement('template')
    template.innerHTML = html.slice(0, 196608)
    for (const attr of ['data-pin-url', 'href', 'data-pin-media', 'src']) {
      const node = template.content.querySelector(
        (attr === 'href' ? 'a' : attr === 'src' ? 'img' : '') + '[' + attr + ']',
      )
      const address = pinAddress(node?.getAttribute(attr) || '')
      if (isImage(address)) hint ??= address
      else page ??= address
    }
  }
  if (!page && !hint && text.length < 256) page = pinAddress(text.match(/https?:\/\/pin\.it\/[\w-]+/i)?.[0])
  if (page) return { url: page, hint }
  if (hint) return { url: hint }
}

function pageImage(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  for (const key of ['og:image', 'og:image:secure_url', 'twitter:image:src', 'twitter:image']) {
    const node = template.content.querySelector('meta[property="' + key + '"],meta[name="' + key + '"]')
    const src = pinAddress(node?.getAttribute('content') || '')
    if (isImage(src)) return src
  }
}

async function readPin(url: string, signal: AbortSignal): Promise<string | Asset | null> {
  signal.throwIfAborted()
  try {
    if (desktop) return await invoke<Asset | string | null>('pinterest_read', { url })
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    if (!response.ok) return null
    const limit = (isImage(url) ? 32 : 4) * 1024 * 1024
    if (Number(response.headers.get('content-length')) > limit) return null
    const blob = await response.blob()
    if (!blob.size || blob.size > limit) return null
    if (!isImage(url)) return blob.type.startsWith('text/html') ? await blob.text() : null
    const ext = blob.type.match(/^image\/(jpeg|webp|png|gif|avif)$/)?.[1]
    return ext ? await fromFile(new File([blob], 'Pinterest.' + ext, { type: blob.type })) : null
  } catch {
    signal.throwIfAborted()
    return null
  }
}

export async function importPin(
  item: Item,
  preview: string | undefined,
  signal: AbortSignal,
): Promise<Item | undefined> {
  const pinUrl = pinAddress(item.src)
  if (!pinUrl) return
  const tried = new Set<string>()
  async function download(url?: string) {
    if (!url || !isImage(url)) return
    for (const candidate of [url.replace(/\.com\/\d+x\d*(?:_RS)?\//, '.com/originals/'), url]) {
      if (tried.has(candidate)) continue
      tried.add(candidate)
      const asset = await readPin(candidate, signal)
      if (!asset || typeof asset === 'string') continue
      let accepted = false
      try {
        const id = pinUrl!.match(/\/pin\/(\d+)/)?.[1]
        const name =
          item.name === new URL(item.src!).hostname ? (id ? 'Pinterest ' + id : asset.name) : item.name
        const image = await probe({ ...item, kind: 'image', name, asset, src: undefined, pinUrl }, signal)
        if (image.naturalW && !signal.aborted) {
          accepted = true
          return image
        }
      } finally {
        if (!accepted) await discard([asset])
      }
    }
  }
  const direct = await download(isImage(pinUrl) ? pinUrl : pinAddress(preview))
  if (direct) return direct
  if (!isImage(pinUrl)) {
    const html = await readPin(pinUrl, signal)
    if (typeof html === 'string') {
      const image = await download(pageImage(html))
      if (image) return image
    }
  }
  return { ...item, kind: 'link', w: 306, h: 82 }
}
