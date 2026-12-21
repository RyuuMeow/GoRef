import { tr } from './i18n.ts'
import { useEffect, useRef, useState } from 'react'
import type { PreviewPrefs } from './orbit.ts'
import { importPin } from './pinterest.ts'
import { resolveLink } from './links.ts'
import { choose, discard, fromFile, importAssets } from './storage.ts'
import { type Asset, type Item, type Point, kindOf } from './model.ts'

type Request = {
  data?: File[] | string[]
  link?: Item
  auto?: boolean
  pinPreview?: string
  editURL?: string
  at: Point
  relink?: string
  bake?: { id: string; render: (signal: AbortSignal) => Promise<File> }
}
type Progress = { done: number; total: number }

// Keep ownership of the new file handles until the whole batch is accepted.
// Cancellation releases only this batch, never assets referenced by undo/redo.
export function useImports(
  accept: (items: Item[], request: Request) => boolean,
  blocked: () => boolean,
  error: (e: unknown) => void,
  preview: PreviewPrefs,
) {
  const active = useRef<AbortController | null>(null)
  const current = useRef({ accept, blocked })
  current.current = { accept, blocked }
  const [progress, display] = useState<Progress>()
  function cancel() {
    active.current?.abort()
    active.current = null
    display(undefined)
  }
  useEffect(() => () => active.current?.abort(), [])
  async function run(request: Request) {
    if (active.current) return error(tr('Importing assets. Wait or cancel the current import.'))
    const job = new AbortController()
    const { signal } = job
    active.current = job
    const { link, relink } = request
    const assets: Asset[] = []
    let accepted = false,
      visible = false,
      latest = { done: 0, total: 0 }
    const timer = window.setTimeout(() => {
      visible = true
      if (!signal.aborted) display(latest)
    }, 450)
    function report(done: number, total: number) {
      latest = { done, total }
      if (visible && !signal.aborted) display(latest)
    }
    try {
      let items: Item[]
      if (link) {
        const pin =
          request.auto || link.kind === 'image'
            ? await importPin(link, request.pinPreview, signal)
            : undefined
        if (pin?.asset) assets.push(pin.asset)
        items = [pin ?? (await resolveLink(link, !!request.auto, signal))]
      } else {
        const data = request.bake ? [await request.bake.render(signal)] : request.data
        signal.throwIfAborted()
        if (!data) assets.push(...(await choose(undefined, !!relink)))
        else if (typeof data[0] === 'string') {
          assets.push(...(await choose(data as string[], !!relink)))
        } else {
          const files = (data as File[]).filter((f) => kindOf(f.name) !== 'link')
          for (const f of files) {
            signal.throwIfAborted()
            assets.push(await fromFile(f))
          }
        }
        signal.throwIfAborted()
        if (!assets.length) {
          if (data) error(tr('No supported images, videos, audio files, or 3D models found'))
          return
        }
        items = await importAssets(assets, signal, report, preview)
      }
      // Finish against the current board even if the user edited it during a slow read.
      while (current.current.blocked() && !signal.aborted) {
        await new Promise((r) => setTimeout(r, 60))
      }
      if (!signal.aborted) accepted = current.current.accept(items, request)
    } catch (e) {
      if (!signal.aborted) error(e)
    } finally {
      clearTimeout(timer)
      if (active.current === job) {
        active.current = null
        display(undefined)
      }
      // Markdown becomes editable text. Only binary media need a backing asset.
      const unused = accepted ? assets.filter((a) => kindOf(a.name) === 'markdown') : assets
      if (unused.length) await discard(unused).catch(error)
    }
  }
  return { run, progress, cancel, active }
}
