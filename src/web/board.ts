import { tr } from '../i18n.ts'
import station from '../../tests/media/station.webp'
import coat from '../../tests/media/coat.webp'
import fog from '../../tests/media/fog.webp'
import tower from '../../tests/media/tower.webp'
import structure from '../../tests/media/structure.webp'
import surf from '../../tests/media/surf.mp4'
import { beginStroke } from '../ink'
import { item, rect, pt, kindOf, type Board, type Item, type Rect } from '../model'
import { fromFile, probe, load, discard } from '../storage'

// Only the example is composed for the opening viewport. User documents never reflow.
export async function example(): Promise<Board> {
  const narrow = innerWidth / innerHeight < 0.68
  const portrait = innerWidth / innerHeight < 1.1
  const files = { station, coat, fog, tower, structure, surf }
  const names = [
    tr('Coastal observatory'),
    tr('Orange windbreaker'),
    tr('Sea mist'),
    tr('Signal tower'),
    tr('Light and structure'),
    tr('Waves'),
  ]
  const layout = narrow
    ? ([
        rect(0, 0, 420, 280),
        rect(0, 292, 197, 263),
        rect(209, 292, 211, 141),
        rect(0, 567, 197, 263),
        rect(209, 642, 211, 141),
        rect(209, 489, 211, 141),
        rect(209, 795, 211, 35),
        pt(209, 439),
      ] as const)
    : portrait
      ? ([
          rect(0, 0, 540, 360),
          rect(0, 376, 252, 336),
          rect(268, 376, 272, 181),
          rect(0, 728, 252, 336),
          rect(268, 883, 272, 181),
          rect(268, 637, 272, 181),
          rect(268, 834, 272, 33),
          pt(268, 564),
        ] as const)
      : ([
          rect(0, 0, 480, 320),
          rect(496, 0, 240, 320),
          rect(752, 0, 258, 172),
          rect(752, 260, 258, 344),
          rect(336, 336, 400, 268),
          rect(0, 336, 320, 214),
          rect(0, 566, 320, 38),
          pt(752, 184),
        ] as const)
  const items = await Promise.all(
    Object.entries(files).map(async ([key, url], i) => {
      const response = await fetch(url)
      if (!response.ok) throw Error(tr('Could not load example assets'))
      const blob = await response.blob()
      const video = key === 'surf'
      const file = new File([blob], key + (video ? '.mp4' : '.webp'), {
        type: blob.type,
      })
      const asset = await fromFile(file)
      return item(video ? 'video' : 'image', names[i], layout[i] as Rect, {
        asset,
        naturalW: video ? 750 : 764,
        naturalH: video ? 500 : i === 1 || i === 3 ? 1020 : 508,
        duration: video ? 12 : undefined,
      })
    }),
  )
  const { x, y } = layout[7],
    s = narrow ? 0.8 : 1
  const color = '#9af0d2'
  const arrow = beginStroke(pt(x + 77 * s, y + 32 * s), { color, weight: 2.8 * s, pattern: 'solid' }, 0, 1)
  for (const [a, b] of [
    [70, 34],
    [61, 35],
    [53, 35],
    [44, 34],
    [36, 31],
    [27, 26],
    [19, 19],
    [12, 11],
    [13, 20],
    [15, 29],
    [12, 11],
    [31, 13],
  ])
    arrow.append(pt(x + a * s, y + b * s))
  items.push(
    item('palette', tr('Coastal palette'), layout[6], {
      palette: ['#18383e', '#38616a', '#879fa0', '#bdccc6', '#eae0c7', '#ed5c24'],
    }),
    { ...arrow.draw(), name: tr('Arrow') },
    item('text', 'Warm accent', rect(x + 84 * s, y + 9 * s, 173 * s, 46 * s), {
      script: true,
      color,
      weight: 32 * s,
      text: 'Warm accent',
    }),
  )
  return { name: 'Basic', items }
}

export async function openBoard(file: File) {
  const data = await load(file, false, true)
  if (!data) throw Error(tr('Could not open the project'))
  const { board } = data
  if (
    board.items.some(
      (a) =>
        (a.kind === 'link' && !a.src) ||
        (['image', 'video', 'audio', 'model', 'pdf', 'file'].includes(a.kind) && !a.asset && !a.src) ||
        (a.kind === 'ink' && !a.points?.length) ||
        (a.kind === 'palette' && !a.palette?.length),
    )
  ) {
    await discard(board.items.flatMap((a) => (a.asset ? [a.asset] : [])))
    throw Error(tr('This project contains unsupported objects or settings. Open it in the desktop app.'))
  }
  return board
}

export async function media(files: File[], signal?: AbortSignal, progress?: (i: number) => void) {
  const elements: Item[] = []
  const assets = []
  try {
    for (const file of files) {
      signal?.throwIfAborted()
      const kind = kindOf(file.name)
      if (kind === 'link')
        throw Error(tr('Choose an image, video, audio file, 3D model, PDF or Markdown file'))
      const asset = await fromFile(file)
      assets.push(asset)
      const a = await probe(item(kind, file.name, rect(0, 0, 1, 1), { asset }), signal)
      signal?.throwIfAborted()
      if (kind === 'audio' ? !a.duration : !['model', 'markdown', 'pdf', 'file'].includes(kind) && !a.naturalW)
        throw Error(tr('This browser cannot decode “{name}”').replace('{name}', () => file.name))
      if (kind === 'markdown') await discard([asset])
      elements.push(a)
      progress?.(elements.length)
    }
    return elements
  } catch (err) {
    await discard(assets)
    throw err
  }
}
