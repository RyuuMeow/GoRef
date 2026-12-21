import { useState, useEffect } from 'react'
import { ExternalLink, Trash2 } from 'lucide-react'
import { listDrafts, deleteDraft, restoreDraft } from './drafts'
export function Documents({
  current,
  open,
  removed,
  protectedIds,
}: {
  current?: string
  protectedIds?: Set<string>
  removed?: (id: string) => void
  open: (task: () => ReturnType<typeof restoreDraft>) => void
}) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listDrafts>>>()
  const [error, fail] = useState('')
  useEffect(() => {
    void listDrafts()
      .then(setRows)
      .catch(() => fail('無法讀取本機專案'))
  }, [])
  return (
    <div className="list">
      {rows?.map((row) => {
        const kind = row.fileName ? '專案備份' : '草稿'
        const label =
          row.fileName && row.fileName !== row.name + '.goref'
            ? row.name + ' · ' + row.fileName
            : row.fileName || row.name
        return (
          <div key={row.id} className="file">
            <button aria-pressed={current === row.id} onClick={() => open(() => restoreDraft(row.id))}>
              <span title={label}>
                {label}
                <small>
                  {kind}
                  {row.unsaved && ' · 有未儲存的修改'}
                  {' · '}
                  {new Date(row.updated).toLocaleString('zh-TW')}
                </small>
              </span>
            </button>
            <button
              aria-label={'在新分頁開啟 ' + label}
              onClick={() => window.open(location.pathname + '#board=' + row.id, '_blank', 'noopener')}
            >
              <ExternalLink />
            </button>
            {removed && !protectedIds?.has(row.id) && current !== row.id && (
              <button
                aria-label={'刪除' + kind + ' ' + label}
                onClick={async () => {
                  if (!confirm('永久刪除此裝置上的「' + label + '」' + kind + '？')) return
                  try {
                    await deleteDraft(row.id)
                    removed(row.id)
                    setRows(await listDrafts())
                  } catch {
                    fail('無法刪除' + kind)
                  }
                }}
              >
                <Trash2 />
              </button>
            )}
          </div>
        )
      })}
      <p>
        {error ||
          (rows?.length
            ? '草稿和備份只存在此瀏覽器。原檔不會自動更新。'
            : '編輯後會在這裡自動建立本機草稿。')}
      </p>
    </div>
  )
}
const base = import.meta.env.BASE_URL
const workerURL = new URL(base + 'sw.js', location.href).href
export function Offline() {
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(true)
  const [status, report] = useState('')
  const capable =
    'serviceWorker' in navigator &&
    'caches' in window &&
    import.meta.env.PROD &&
    location.protocol !== 'file:'
  useEffect(() => {
    if (!capable) return
    navigator.serviceWorker
      .getRegistration(base)
      .then((reg) => setActive(reg?.active?.scriptURL === workerURL))
      .catch(() => report('無法讀取離線狀態'))
      .finally(() => setBusy(false))
  }, [])
  async function offline() {
    setBusy(true)
    report('')
    try {
      if (active) {
        const reg = await navigator.serviceWorker.getRegistration(base)
        if (reg?.active?.scriptURL === workerURL) await reg.unregister()
        for (const key of await caches.keys())
          if (key.startsWith('goref-shell-' + base + ':')) await caches.delete(key)
        setActive(false)
      } else {
        const reg = await navigator.serviceWorker.register(workerURL, { scope: base })
        const worker = reg.installing
        if (worker)
          await new Promise<void>((resolve, reject) => {
            function check() {
              if (worker!.state === 'redundant') reject(Error())
              else if (['activated', 'installed'].includes(worker!.state)) resolve()
            }
            worker!.addEventListener('statechange', check)
            check()
          })
        setActive(true)
      }
    } catch {
      report('此環境無法設定離線使用，仍可下載專案。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="editor">
      {capable && (
        <>
          <button disabled={busy} className="primary" onClick={offline}>
            {busy ? '檢查中…' : active ? '關閉離線使用' : '啟用離線使用'}
          </button>
          <p>{status || '下載程式、轉檔元件與範例，約 16 MB。草稿另存於本機。請只在私人裝置啟用。'}</p>
        </>
      )}
    </div>
  )
}
