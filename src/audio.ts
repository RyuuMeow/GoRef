import { useSyncExternalStore } from 'react'

// Audio belongs to the application. Updating a slider only needs to refresh
// mounted players, never the entire board or the document history.
type AudioPrefs = { volume: number; muted: boolean }
const key = 'goref-audio'
function read(): AudioPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '{}')
    const volume = Number.isInteger(v.volume) && v.volume > 0 && v.volume <= 100 ? v.volume : 100
    return { volume, muted: v.muted === true }
  } catch {
    return { volume: 100, muted: false }
  }
}
let prefs = read()
const listeners = new Set<() => void>()
function broadcast(next: AudioPrefs) {
  prefs = next
  listeners.forEach((fn) => fn())
}
function refresh(e: StorageEvent) {
  if (e.key === key) broadcast(read())
}
function subscribe(fn: () => void) {
  if (!listeners.size) window.addEventListener('storage', refresh)
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
    if (!listeners.size) window.removeEventListener('storage', refresh)
  }
}
function change(next: AudioPrefs) {
  broadcast(next)
  localStorage.setItem(key, JSON.stringify(next))
}
export function useAudio() {
  const state = useSyncExternalStore(subscribe, () => prefs)
  return {
    ...state,
    setVolume: (v: number) => change({ volume: v || prefs.volume, muted: !v }),
    toggleMute: () => change({ ...prefs, muted: !prefs.muted }),
  }
}
