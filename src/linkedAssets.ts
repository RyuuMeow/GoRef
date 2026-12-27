import type { Asset, Item, Mode } from './model.ts'

export function hasMediaFile(a: Item): a is Item & { asset: Asset } {
  return !!a.asset && ['image', 'video', 'audio', 'model', 'pdf', 'file'].includes(a.kind)
}

// refresh_links returns one key per actual disk link, even when it is missing.
// A save can embed an imported handle without changing its ID in undo history.
export function isLinked(
  a: Item,
  mode: Mode,
  savedIds: ReadonlySet<string>,
  linkStatus: Readonly<Record<string, boolean>>,
) {
  return (
    mode === 'reference' &&
    hasMediaFile(a) &&
    (savedIds.has(a.asset.id) ? Object.hasOwn(linkStatus, a.asset.id) : !!a.asset.linked)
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
