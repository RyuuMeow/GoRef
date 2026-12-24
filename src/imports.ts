import { invoke } from '@tauri-apps/api/core'
import { tr } from './i18n.ts'
import { useEffect, useRef, useState } from 'react'
import type { PreviewPrefs } from './orbit.ts'
import { importPin } from './pinterest.ts'
import { resolveLink } from './links.ts'
import { choose, discard, fromFile, importAssets, probe } from './storage.ts'
import { type Asset, type Item, type Point, kindOf, item, rect } from './model.ts'

type Request = {
  data?: File[] | string[]
  link?: Item
  auto?: boolean
  pinPreview?: string
  editURL?: string
  at: Point
  relink?: string
  reload?: string[]
  bake?: { id: string; render: (signal: AbortSignal) => Promise<File> }
}
type Progress = { done: number; total: number }

// Keep ownership of the new file handles until the whole batch is accepted.
// Cancellation releases only this batch, never assets referenced by undo/redo.
export function useImports(
  accept: (items: Item[], request: Request) => boolean,
  acceptReload: (sources: ReadonlyMap<string, Item>, total: number) => Set<string>,
  blocked: () => boolean,
  error: (e: unknown) => void,
  preview: PreviewPrefs,
) {
  const active = useRef<AbortController | null>(null)
  const current = useRef({ accept, acceptReload, blocked })
  current.current = { accept, acceptReload, blocked }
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
    const { link, relink, reload } = request
    let retained: Set<string> | undefined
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
      let items: Item[] = []
      const replacements = new Map<string, Item>()
      if (reload) {
        let done = 0
        report(0, reload.length)
        for (let i = 0; i < reload.length; i += 4) {
          signal.throwIfAborted()
          await Promise.all(
            reload.slice(i, i + 4).map(async (id) => {
              try {
                const asset = await invoke<Asset>('reload_media', { id })
                assets.push(asset)
                const entry = item(kindOf(asset.name), asset.name, rect(0, 0, 360, 220), { asset })
                replacements.set(id, await probe(entry, signal, undefined, preview, true))
              } catch {
                // One missing or unreadable file must not replace the old tile or stop the batch.
              } finally {
                report(++done, reload.length)
              }
            }),
          )
        }
      } else if (link) {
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
      if (signal.aborted) return
      if (reload) retained = current.current.acceptReload(replacements, reload.length)
      else accepted = current.current.accept(items, request)
    } catch (e) {
      if (!signal.aborted) error(e)
    } finally {
      clearTimeout(timer)
      if (active.current === job) {
        active.current = null
        display(undefined)
      }
      // Markdown becomes editable text. Only binary media need a backing asset.
      const unused = assets.filter((a) =>
        retained ? !retained.has(a.id) : !accepted || kindOf(a.name) === 'markdown',
      )
      if (unused.length) await discard(unused).catch(error)
    }
  }
  return { run, progress, cancel, active }
}
