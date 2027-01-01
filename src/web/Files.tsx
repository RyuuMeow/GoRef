import { tr } from '../i18n.ts'
import { isDocument } from '../documents'
import { Choice } from '../Choice'
import { useState } from 'react'
import { Download, FileImage, PackageOpen, FileUp, FileWarning, FileArchive, Scan } from 'lucide-react'
import { type Item, type Board, type CanvasPrefs, kindOf, fileFormat, bytes, type Asset } from '../model'
import { discard, save } from '../storage'
import { exportOne, exportSeparate, materialize } from '../output'
import { png } from '../bake'

import { media } from './board'

export const unavailable = (list: Item[]) => [
  ...new Map(list.flatMap((a) => (a.asset?.missing ? [[a.asset.id, a.asset] as const] : []))).values(),
]

export function Relink({
  list,
  replace,
}: {
  list: Item[]
  replace: (asset: Asset, replacement: Item) => void
}) {
  const [message, report] = useState('')
  const [loading, busy] = useState(false)
  const missing = unavailable(list)
  async function choose(a: Asset, file: File) {
    if (kindOf(file.name) !== kindOf(a.name) || fileFormat(file.name) !== fileFormat(a.name))
      return report(tr('Choose an asset of the same type'))
    busy(true)
    try {
      const [next] = await media([file])
      if (list.some((i) => i.asset?.id === a.id && i.trim && i.trim.end > (next.duration ?? 0) + 0.01)) {
        await discard([next.asset!])
        throw Error(tr('The audio is shorter than the trimmed range. Choose the original file.'))
      }
      replace(a, next)
      report('')
    } catch (e) {
      report(String(e))
    } finally {
      busy(false)
    }
  }
  return (
    <div className="list">
      <p>
        {missing.length
          ? tr(
              'This browser cannot access the original file paths. Choose the matching files to update all copies from the same source.',
            )
          : tr('All assets are linked. Download the project to save a copy with embedded assets.')}
      </p>
      {missing.map((a) => (
        <label className="locator" key={a.id}>
          <FileUp />
          <span>
            {a.name}
            <small>
              {bytes(a.size)} · {tr('Objects')} {list.filter((i) => i.asset?.id === a.id).length}
            </small>
          </span>
          <input
            type="file"
            disabled={loading}
            aria-label={tr('Choose {name}').replace('{name}', () => a.name)}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void choose(a, f)
            }}
          />
        </label>
      ))}
      {message && <p role="alert">{message}</p>}
    </div>
  )
}

type ExportProps = {
  board: Board
  canvas: CanvasPrefs
  items: Item[]
  chosen: Item[]
  run: (task: (encode: (a: Item) => Promise<Asset>) => Promise<void>) => void
  open: (name: string) => void
  relink: () => void
}
export function Exports({ board, canvas, items, chosen, run, open, relink }: ExportProps) {
  const [edge, set] = useState(2048)
  const [clear, toggle] = useState(false)
  const missing = unavailable(board.items)
  const single = chosen.length === 1 ? chosen[0] : undefined
  function picture(list: Item[]) {
    run(async () => {
      await document.fonts.ready
      const flat = list.map((a) => ({ ...a, parent: undefined }))
      const { boardCanvas } = await import('../preview')
      const image = await boardCanvas({ ...board, canvas, items: flat }, false, edge, clear)
      if (!image) throw Error(tr('There is nothing to export on this canvas'))
      const file = await png(image, board.name)
      const link = document.createElement('a')
      link.download = file.name
      link.href = URL.createObjectURL(file)
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    })
  }
  function share(legacy = false) {
    run(async (encode) => {
      if (board.items.some((a) => !a.asset && a.src && (a.crop || a.trim)))
        throw Error(tr('Import cropped online assets locally before exporting a copy for sharing.'))
      const result = await materialize(board.items, canvas, encode, legacy)
      try {
        await save({ ...board, items: result.items }, 'copy', '', true, () => {})
      } finally {
        await discard(result.generated)
      }
    })
  }
  return (
    <div className="list exports">
      {missing.length > 0 && (
        <button onClick={relink}>
          <FileWarning />
          {tr('Relink missing assets ({count})').replace('{count}', String(missing.length))}
        </button>
      )}
      {single && !single.asset?.missing && !single.src && single.kind !== 'box' && (
        <button
          onClick={() =>
            run(async (encode) => {
              await exportOne(single, canvas, encode)
            })
          }
        >
          <Download />
          {tr('Export selected asset')}
        </button>
      )}
      {!!chosen.length && (
        <>
          <button
            onClick={() =>
              run(async (encode) => {
                await exportSeparate(chosen, canvas, board.name, encode)
              })
            }
          >
            <FileArchive />
            {tr('Export separately…')} ZIP
          </button>
          <button onClick={() => open('exportSelection')}>
            <FileImage />
            {tr('Export as one image…')}
          </button>
        </>
      )}
      <button disabled={!items.length} onClick={() => open('pickRegion')}>
        <Scan />
        {tr('Export area…')}
      </button>
      <button disabled={!items.length} onClick={() => picture(items)}>
        <FileImage />
        {tr('Download canvas as PNG')}
      </button>
      {!!chosen.length && (
        <button onClick={() => picture(chosen)}>
          <FileImage />
          {tr('Download selection as PNG')}
        </button>
      )}
      <div className="row">
        <Choice
          label={tr('PNG long edge')}
          value={String(edge)}
          onChange={(n) => set(+n)}
          options={[1024, 2048, 4096].map((n) => [String(n), n + ' px'])}
        />
        <label>
          <input type="checkbox" checked={clear} onChange={(e) => toggle(e.target.checked)} />{' '}
          {tr('Transparent background')}
        </label>
      </div>
      <p>
        {tr(
          'The PNG includes only the current level. Boxes and unloaded assets show their names. Pause videos on the frame you want to keep.',
        )}
      </p>
      <button onClick={() => share()} disabled={!!missing.length}>
        <PackageOpen />
        {tr('Export .goref for sharing')}
      </button>
      {board.items.some((a) => isDocument(a) || a.kind === 'file') && (
        <button disabled={!!missing.length} onClick={() => share(true)}>
          <PackageOpen />
          {tr('Export for older versions (documents as images)')}
        </button>
      )}
      <p>
        {tr(
          'Shared copies apply crops and audio trims and include all Boxes, links and other original files. Keep this page open while cropped videos and GIFs convert on this device. Regular downloads keep the full originals.',
        )}
      </p>
    </div>
  )
}
