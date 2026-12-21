import { isDocument } from '../documents'
import { Choice } from '../Choice'
import { useState } from 'react'
import { Download, FileImage, PackageOpen, FileUp, FileWarning } from 'lucide-react'
import { type Item, type Board, type CanvasPrefs, kindOf, bytes, type Asset } from '../model'
import { discard, save } from '../storage'
import { exportOne, materialize } from '../output'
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
    if (kindOf(file.name) !== kindOf(a.name)) return report('請選擇相同類型的素材。')
    busy(true)
    try {
      const [next] = await media([file])
      if (list.some((i) => i.asset?.id === a.id && i.trim && i.trim.end > (next.duration ?? 0) + 0.01)) {
        await discard([next.asset!])
        throw Error('音訊短於原剪輯範圍，請選擇原檔。')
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
          ? '瀏覽器無法存取原電腦的路徑。請選擇對應檔案，同一來源的所有副本都會更新。'
          : '素材已補齊。下載專案即可保存內嵌素材的副本。'}
      </p>
      {missing.map((a) => (
        <label className="locator" key={a.id}>
          <FileUp />
          <span>
            {a.name}
            <small>
              {bytes(a.size)} · {list.filter((i) => i.asset?.id === a.id).length} 個物件
            </small>
          </span>
          <input
            type="file"
            disabled={loading}
            aria-label={'選擇 ' + a.name}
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
  relink: () => void
}
export function Exports({ board, canvas, items, chosen, run, relink }: ExportProps) {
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
      if (!image) throw Error('畫布沒有可匯出的內容')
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
        throw Error('請先將有裁切的線上素材匯入本機，才能匯出分享副本。')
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
          重新連結遺失素材（{missing.length}）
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
          匯出單一素材
        </button>
      )}
      <button disabled={!items.length} onClick={() => picture(items)}>
        <FileImage />
        下載目前畫布 PNG
      </button>
      {!!chosen.length && (
        <button onClick={() => picture(chosen)}>
          <FileImage />
          下載選取範圍 PNG
        </button>
      )}
      <div className="row">
        <Choice
          label="PNG 長邊"
          value={String(edge)}
          onChange={(n) => set(+n)}
          options={[1024, 2048, 4096].map((n) => [String(n), n + ' px'])}
        />
        <label>
          <input type="checkbox" checked={clear} onChange={(e) => toggle(e.target.checked)} /> 透明背景
        </label>
      </div>
      <p>PNG 只包含目前這一層的畫面。Box 和未載入的素材會顯示名稱。影片請先停在要保留的畫面。</p>
      <button onClick={() => share()} disabled={!!missing.length}>
        <PackageOpen />
        匯出分享副本 .goref
      </button>
      {board.items.some(isDocument) && (
        <button disabled={!!missing.length} onClick={() => share(true)}>
          <PackageOpen />
          匯出舊版相容副本（文件轉為圖片）
        </button>
      )}
      <p>
        分享副本會套用裁切與音訊剪輯，包含所有 Box、連結及其他未裁切的原檔。裁切影片與 GIF
        會在這台裝置轉檔，請保持頁面開啟。一般下載會保留完整原檔。
      </p>
    </div>
  )
}
