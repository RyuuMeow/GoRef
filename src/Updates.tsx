import { webBuild } from './platform.ts'
import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emitTo } from '@tauri-apps/api/event'
import { Github, RefreshCw, ArrowUpRight, Download } from 'lucide-react'
import pkg from '../package.json'
import license from '../LICENSE?raw'
import { desktop, visit, win } from './storage.ts'
import { tr } from './i18n.ts'
import { Toggle } from './SettingsToggle.tsx'
import { CloseButton } from './Media.tsx'

const repo = 'https://github.com/' + pkg.goref.repository
const skipped = 'goref-skip'
const lastCheck = 'goref-last-check'
type Offer = { version: string; installed: boolean }

async function check(manual: boolean) {
  const result = await invoke<string>('check_update', { skip: manual ? null : localStorage.getItem(skipped) })
  localStorage.setItem(lastCheck, String(Date.now()))
  return result
}

export function useAutoUpdate(enabled: boolean) {
  useEffect(() => {
    if (!desktop || !enabled) return
    const age = Date.now() - Number(localStorage.getItem(lastCheck))
    if (age >= 0 && age < 86400000) return
    const timer = window.setTimeout(() => {
      void check(false).catch(() => {})
    }, 3500)
    return () => clearTimeout(timer)
  }, [enabled])
}

export function About({ auto, change }: { auto: boolean; change: (s: boolean) => void }) {
  const [legal, setLegal] = useState('')
  const [installed, setInstalled] = useState<boolean>()
  const [startup, setStartup] = useState<boolean>()
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState('')
  const [loginError, setLoginError] = useState(false)
  function login(enable: boolean | null) {
    setStartup(undefined)
    setLoginError(false)
    void invoke<boolean>('launch_on_login', { enable }).then(setStartup, () => {
      setLoginError(true)
      setStartup(!enable && enable !== null)
    })
  }
  useEffect(() => {
    if (!desktop) return
    void invoke<boolean>('installed_build').then(setInstalled)
    login(null)
  }, [])
  async function manual() {
    setChecking(true)
    setStatus('')
    try {
      const result = await check(true)
      if (result === 'current') setStatus(tr("You're up to date"))
    } catch (e) {
      setStatus(
        e === 'other-windows'
          ? tr('Close the other GoRef windows before updating.')
          : e === 'unpublished'
            ? tr('No public releases yet')
            : e === 'unavailable'
              ? tr('No compatible update file is available for this version.')
              : tr('Could not check for updates. Check your internet connection.'),
      )
    } finally {
      setChecking(false)
    }
  }
  return (
    <>
      <div className="aboutProduct">
        <img draggable={false} width={42} height={42} src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
        <div>
          <strong>GoRef</strong>
          <span>
            {tr('Version')} {pkg.version}
            {installed !== undefined && <small>{installed ? tr('Installed') : tr('Portable')}</small>}
          </span>
        </div>
        <button className="githubLink" title={tr('Visit GitHub')} onClick={() => visit(repo)}>
          <Github /> GitHub <ArrowUpRight />
        </button>
      </div>
      {!webBuild && (
        <>
          <div className="checkRow">
            <button className="primary" disabled={!desktop || checking} onClick={() => void manual()}>
              <RefreshCw className={checking ? 'spin' : ''} />
              {checking ? tr('Checking for updates…') : tr('Check for updates')}
            </button>
            <span role="status">{status}</span>
          </div>
          <Toggle name={tr('Automatically check for updates')} on={auto} change={change} />
          <Toggle
            name={tr('Launch at startup')}
            disabled={startup === undefined}
            on={!!startup}
            change={login}
          />
          {loginError && <p role="alert">{tr('Could not change startup settings')}</p>}
        </>
      )}
      <div className="aboutLegal">
        <button aria-expanded={legal === license} onClick={() => setLegal(legal === license ? '' : license)}>
          {pkg.license}
        </button>
        <button onClick={() => visit(repo + '/tree/v' + pkg.version)}>
          {tr('Source code')} <ArrowUpRight />
        </button>
        <button
          aria-expanded={!!legal && legal !== license}
          onClick={async () =>
            setLegal(legal && legal !== license ? '' : await (await fetch(import.meta.env.BASE_URL + 'NOTICE.txt')).text())
          }
        >
          {tr('Third-party licenses')}
        </button>
        {webBuild && (
          <a href={import.meta.env.BASE_URL + 'FFMPEG.txt'} target="_blank" rel="noreferrer">
            FFmpeg <ArrowUpRight />
          </a>
        )}
      </div>
      {legal && (
        <pre tabIndex={0} className="legalCopy">
          {legal}
        </pre>
      )}
    </>
  )
}

export function UpdatePrompt() {
  const [offer, set] = useState<Offer>()
  const [pending, disable] = useState(false)
  const close = () => void win?.close()
  useEffect(() => {
    void invoke<Offer>('pending_update').then((value) => (value ? set(value) : close()), close)
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  async function install() {
    if (!offer || pending) return
    disable(true)
    try {
      await emitTo('main', 'apply-update', { version: offer.version })
      close()
    } catch {
      disable(false)
    }
  }
  return (
    <main className="preferences" onContextMenu={(e) => e.preventDefault()}>
      <header className="prefsHeader">
        <img width="17" draggable={false} src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
        <div data-tauri-drag-region>GoRef</div>
        <div className="window">
          <CloseButton title={tr('Close dialog')} onClick={close} />
        </div>
      </header>
      {offer && (
        <section className="updatePrompt" role="dialog" aria-labelledby="update-title">
          <div className="updateDetails">
            <img width={38} draggable={false} src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
            <div>
              <strong id="update-title">{tr('Update available')}</strong>
              <span>
                {pkg.version} → {offer.version}　{offer.installed ? tr('Installed') : tr('Portable')}
              </span>
            </div>
          </div>
          <p>{tr('GoRef will restart when the download finishes.')}</p>
          <button className="viewRelease" onClick={() => visit(repo + '/releases/tag/v' + offer.version)}>
            {tr('View release notes')}
            <ArrowUpRight />
          </button>
          <footer>
            <button
              onClick={() => {
                localStorage.setItem(skipped, offer.version)
                close()
              }}
            >
              {tr('Skip this version')}
            </button>
            <button autoFocus onClick={close}>
              {tr('Later')}
            </button>
            <button className="primary" disabled={pending} onClick={() => void install()}>
              <Download />
              {tr('Update now')}
            </button>
          </footer>
        </section>
      )}
    </main>
  )
}
