import { tr } from '../i18n.ts'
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
      .catch(() => fail(tr('Could not read local projects')))
  }, [])
  return (
    <div className="list">
      {rows?.map((row) => {
        const kind = row.fileName ? tr('Project backup') : tr('Draft')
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
                  {row.unsaved && ' · ' + tr('Unsaved changes')}
                  {' · '}
                  {new Date(row.updated).toLocaleString(document.documentElement.lang || undefined)}
                </small>
              </span>
            </button>
            <button
              aria-label={tr('Open {name} in a new tab').replace('{name}', () => label)}
              onClick={() => window.open(location.pathname + '#board=' + row.id, '_blank', 'noopener')}
            >
              <ExternalLink />
            </button>
            {removed && !protectedIds?.has(row.id) && current !== row.id && (
              <button
                aria-label={tr('Delete {kind} “{name}”')
                  .replace('{kind}', kind)
                  .replace('{name}', () => label)}
                onClick={async () => {
                  if (
                    !confirm(
                      tr('Permanently delete “{name}” ({kind}) from this device?')
                        .replace('{kind}', kind)
                        .replace('{name}', () => label),
                    )
                  )
                    return
                  try {
                    await deleteDraft(row.id)
                    removed(row.id)
                    setRows(await listDrafts())
                  } catch {
                    fail(tr('Could not delete {kind}').replace('{kind}', kind))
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
            ? tr('Drafts and backups stay in this browser. Original files are not updated automatically.')
            : tr('Local drafts appear here automatically after you edit.'))}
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
      .catch(() => report(tr('Could not check offline status')))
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
      report(tr('Offline access is unavailable here. You can still download projects.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="editor">
      {capable && (
        <>
          <button disabled={busy} className="primary" onClick={offline}>
            {busy ? tr('Checking…') : active ? tr('Disable offline access') : tr('Enable offline access')}
          </button>
          <p>
            {status ||
              tr(
                'Downloads the app, converters and examples (about 16 MB). Drafts are stored separately on this device. Enable only on a personal device.',
              )}
          </p>
        </>
      )}
    </div>
  )
}
