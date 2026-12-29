export const toolGroups = [
  ['pen', 'text', 'sticky', 'erase', 'eyedropper'],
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
const common: Pin[] = ['pen', 'text', 'sticky', 'erase', 'box', 'snap']
export const presets = {
  art: [...common, 'eyedropper', 'rectangle', 'line', 'arrow', 'import', 'palette'],
  writing: [...common, 'link', 'markdown', 'mindmap'],
} satisfies Record<string, Pin[]>
