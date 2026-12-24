import type { Asset, Item, Mode } from './model.ts'

export function hasMediaFile(a: Item): a is Item & { asset: Asset } {
  return !!a.asset && ['image', 'video', 'audio', 'model', 'pdf', 'file'].includes(a.kind)
}

// Saving can switch an existing handle between embedded bytes and a disk file.
// Only newly added handles still have their original storage type.
export function isLinked(a: Item, mode: Mode, savedMode: Mode, savedIds: ReadonlySet<string>) {
  return (
    mode === 'reference' &&
    hasMediaFile(a) &&
    (savedIds.has(a.asset.id) ? savedMode === 'reference' : !!a.asset.linked)
  )
}

// Preserve the object's geometry, edits and identity when replacing its source.
export function withSource(a: Item, fresh: Item): Item {
  const { asset, naturalW, naturalH, duration } = fresh
  return {
    ...a,
    ...(a.kind === 'pdf' ? { page: Math.min(a.page!, fresh.pages!), pages: fresh.pages } : {}),
    src: undefined,
    asset,
    naturalW,
    naturalH,
    duration,
    trim: a.trim && duration && duration < a.trim.end ? undefined : a.trim,
  }
}
