import { Choice } from '../Choice'
import { useState } from 'react'
import { ExternalLink, Link2, CloudDownload } from 'lucide-react'
import { type Item, type Point, item, kindOf, validURL, youtube, rect } from '../model'
import { provider } from '../links'
import { importPin } from '../pinterest'
import { visit } from '../storage'
import { media } from './board'

export function player(raw?: string) {
  const id = youtube(raw)
  return id
    ? {
        name: 'YouTube',
        url: 'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1',
        audio: false,
      }
    : provider(raw)
}
export function bookmark(raw: string, at: Point, label = '', mode = 'auto') {
  const src = validURL(raw)
  if (!src) throw Error('請輸入 HTTP 或 HTTPS 網址')
  const embed = mode === 'auto' && player(src)
  const kind =
    mode === 'auto' ? (embed ? 'video' : kindOf(src)) : (mode as 'image' | 'video' | 'audio' | 'link')
  const [w, h] =
    kind === 'link' ? [306, 100] : kind === 'audio' || (embed && embed.audio) ? [384, 152] : [400, 225]
  return item(
    kind,
    label.trim() || (embed && embed.name) || new URL(src).hostname,
    rect(at.x - w / 2, at.y - h / 2, w, h),
    { src },
  )
}

export function AddLink({ add }: { add: (url: string, title: string, kind: string) => void }) {
  const [url, set] = useState('')
  const [title, name] = useState('')
  const [kind, choose] = useState('auto')
  const service = player(url)
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault()
        if (validURL(url)) add(url, title, kind)
      }}
    >
      <input
        type="url"
        placeholder="https://"
        aria-label="網址"
        required
        autoFocus
        value={url}
        onChange={(e) => set(e.target.value)}
      />
      <input
        type="text"
        placeholder="標題（選填）"
        aria-label="連結標題"
        maxLength={120}
        value={title}
        onChange={(e) => name(e.target.value)}
      />
      <Choice
        label="連結類型"
        value={kind}
        onChange={choose}
        options={[
          ['auto', '自動辨識' + (service ? ' · ' + service.name : '')],
          ['link', '書籤'],
          ['image', '圖片'],
          ['video', '影片'],
          ['audio', '音訊'],
        ]}
      />
      <p>開啟預覽時才會連線到來源網站。支援 YouTube、Vimeo、bilibili、Spotify 和 SoundCloud。</p>
      {!!url && !validURL(url) && <p role="alert">請輸入完整的 HTTP 或 HTTPS 網址。</p>}
      <button className="primary" disabled={!validURL(url)}>
        <Link2 />
        新增連結
      </button>
    </form>
  )
}

// Only load remote content after a deliberate preview or download action.
// Player URLs are built from the desktop allowlist, never user-supplied markup.
export function Online({ a, importFile }: { a: Item; importFile?: (a: Item) => void }) {
  const url = validURL(a.playbackSrc || a.src || '')
  const embed = a.kind === 'video' && player(url)
  const [error, fail] = useState(false)
  if (!url) return <p>無法開啟此連結</p>
  return (
    <div className="editor online">
      {embed ? (
        <iframe
          title={embed.name}
          src={embed.url}
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allowFullScreen
        />
      ) : error ? (
        <p>瀏覽器無法預覽，請開啟來源連結。</p>
      ) : a.kind === 'image' ? (
        <img src={url} alt={a.name} referrerPolicy="no-referrer" onError={() => fail(true)} />
      ) : a.kind === 'video' ? (
        <video src={url} playsInline controls onError={() => fail(true)} />
      ) : a.kind === 'audio' ? (
        <audio src={url} controls onError={() => fail(true)} />
      ) : null}
      <p>{url}</p>
      {importFile && !embed && (
        <button onClick={() => importFile(a)}>
          <CloudDownload />
          嘗試匯入本機副本
        </button>
      )}
      <button className="primary" onClick={() => visit(a.src)}>
        <ExternalLink />
        開啟來源連結
      </button>
    </div>
  )
}
export async function localCopy(a: Item, signal: AbortSignal) {
  const pin = await importPin(a, undefined, signal)
  if (pin?.asset) return pin
  const response = await fetch(a.playbackSrc || a.src!, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  })
  const mime = response.headers.get('content-type')?.split(';')[0] || ''
  const ext: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/wav': 'wav',
    'audio/mp4': 'm4a',
  }
  if (!response.ok || !ext[mime] || !response.body) throw Error('來源未提供可匯入的媒體檔。')
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for (;;) {
    const part = await reader.read()
    if (part.done) break
    size += part.value.byteLength
    if (size > 256 * 1024 * 1024) {
      await reader.cancel()
      throw Error('線上檔案超過 256 MiB。')
    }
    chunks.push(part.value)
  }
  const [next] = await media([new File(chunks, 'GoRef.' + ext[mime], { type: mime })], signal)
  return next
}
