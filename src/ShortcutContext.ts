import { createContext, useContext } from 'react'
import { binding, keyTitle, type Action, type Shortcuts } from './shortcuts'

export const ShortcutContext = createContext<Shortcuts>({})
export function useShortcuts() {
  const prefs = useContext(ShortcutContext)
  return {
    prefs,
    hint: (action: Action) => binding(prefs, action),
    title: (action: Action, label: string) => keyTitle(prefs, action, label),
  }
}
