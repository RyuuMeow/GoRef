export const toolGroups = [
  ['pen', 'text', 'erase'],
  ['rectangle', 'line', 'arrow'],
  ['box', 'import', 'link', 'palette', 'markdown', 'mindmap'],
  ['snap'],
] as const
export type Pin = (typeof toolGroups)[number][number]
export const pins: Pin[] = toolGroups.flat()
export const originalPins: Pin[] = pins.filter((k) => k !== 'mindmap' && k !== 'markdown')
export function readPins(value: unknown) {
  return Array.isArray(value) ? pins.filter((k) => value.includes(k)) : originalPins
}
export const presets: Pin[][] = [
  ['pen', 'text', 'erase', 'rectangle', 'line', 'arrow', 'import', 'palette', 'snap'],
  ['text', 'arrow', 'box', 'import', 'link', 'palette', 'snap'],
  ['pen', 'text', 'erase', 'import', 'link', 'markdown'],
  ['text', 'box', 'link', 'markdown', 'mindmap'],
]
