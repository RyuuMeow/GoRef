import { tr } from '../i18n.ts'
import { useEffect, useRef, useState } from 'react'
import { uid, type Item } from '../model'
import { browserFile, remember } from '../storage'

// A copy stays in memory. Only announce its token until another GoRef tab
// requests a paste. In particular, never write binary content to localStorage.
type Packet = { key: string; when: number; items: Item[] }
type Message =
  | { kind: 'hello' }
  | { kind: 'offer'; key: string; when: number }
  | { kind: 'request'; key: string; recipient: string }
  | { kind: 'reply'; recipient: string; packet: Packet; files: Map<string, Blob> }
export const mime = 'application/x-goref-selection'
export function useTransfer() {
  const current = useRef<Packet>({ items: [], key: '', when: 0 })
  const channel = useRef<BroadcastChannel>(undefined)
  const waiting = useRef<{ id: string; key: string; done: (items: Item[]) => void }>(undefined)
  const [latest, announce] = useState({ key: '', when: 0 })
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return
    const bus = (channel.current = new BroadcastChannel('goref-copy-v1'))
    function offer() {
      const { key, when } = current.current
      if (key) bus.postMessage({ kind: 'offer', key, when })
    }
    bus.onmessage = ({ data: m }: MessageEvent<Message>) => {
      const packet = current.current
      if (m.kind === 'hello') offer()
      if (m.kind === 'offer') announce((old) => (old.when < m.when ? { key: m.key, when: m.when } : old))
      if (m.kind === 'request' && packet.key === m.key && m.key) {
        const files = new Map<string, Blob>()
        for (const a of packet.items)
          if (a.asset && !a.asset.missing) {
            const file = browserFile(a.asset.id)
            if (!file) return
            files.set(a.asset.id, file)
          }
        bus.postMessage({ kind: 'reply', recipient: m.recipient, packet, files })
      }
      if (
        m.kind === 'reply' &&
        waiting.current?.id === m.recipient &&
        waiting.current?.key === m.packet.key
      ) {
        for (const a of m.packet.items)
          if (a.asset && !a.asset.missing && !browserFile(a.asset.id)) {
            const f = m.files.get(a.asset.id)
            if (!f) return
            remember(a.asset.name, f, a.asset.id)
          }
        waiting.current!.done(m.packet.items)
      }
    }
    bus.postMessage({ kind: 'hello' })
    return () => {
      bus.close()
      channel.current = undefined
    }
  }, [])
  function copy(items: Item[]) {
    const key = uid(),
      when = Date.now()
    current.current = { key, items, when }
    announce({ key, when })
    channel.current?.postMessage({ kind: 'offer', key, when })
    return key
  }
  async function paste(key = latest.key) {
    if (key === current.current.key) return current.current.items
    return new Promise<Item[]>((resolve, reject) => {
      const id = uid()
      const timeout = window.setTimeout(() => {
        waiting.current = undefined
        announce({ key: current.current.key, when: current.current.when })
        reject(Error(tr('Copy source unavailable. Keep the original tab open and copy again.')))
      }, 3500)
      waiting.current = {
        key,
        id,
        done: (items) => {
          window.clearTimeout(timeout)
          waiting.current = undefined
          resolve(items)
        },
      }
      channel.current?.postMessage({ kind: 'request', key, recipient: id })
    })
  }
  return { content: current, copy, paste, available: !!latest.key }
}
