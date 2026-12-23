import { useShortcuts } from './ShortcutContext'
import { actionFor } from './shortcuts'
import { tr, resolveLanguage } from './i18n.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { emit, listen } from '@tauri-apps/api/event'
import { LogicalSize } from '@tauri-apps/api/window'
import { PanelsTopLeft, Layers, Pin, Minus, Square, Copy } from 'lucide-react'
import { win } from './storage.ts'
import { detached, type Tabs, type Grip } from './tabs.ts'
import { type Point } from './model.ts'
import { menuTabBounds } from './Menu.tsx'
import { Button, CloseButton } from './Media.tsx'

import { type Settings, type Update, theme } from './preferences.ts'
import { SettingsPanel } from './SettingsPanel.tsx'
const ownsSettings = () => win?.label === (localStorage.getItem('goref-owner') || 'main')
export function useDesktop(
  data: Settings,
  update: (d: Update) => void,
  open: (path: string, recent?: boolean) => void,
  dirty: boolean,
  save: () => void,
) {
  const language = resolveLanguage(data.language)
  useEffect(() => {
    if (win && !detached) void invoke('set_language', { language })
  }, [language])
  const latest = useRef({ data, update, open, save })
  latest.current = { data, update, open, save }
  useEffect(() => {
    if (!win) return
    const size = localStorage.getItem('goref-size')
    if (size && !detached) {
      const [w, h] = size.split('x').map(Number)
      if (w >= 480 && h >= 400)
        void win.setSize(new LogicalSize(Math.min(screen.availWidth, w), Math.min(screen.availHeight, h)))
    }
    if (!detached && localStorage.getItem('goref-max') === 'true') void win.maximize()
    let timeout = 0
    const listeners = [
      win.onResized(() => {
        if (detached) return
        clearTimeout(timeout)
        timeout = window.setTimeout(async () => {
          if (!win || (await win.isMinimized())) return
          const max = await win.isMaximized()
          localStorage.setItem('goref-max', String(max))
          if (!max && innerWidth >= 480 && innerHeight >= 400)
            localStorage.setItem('goref-size', innerWidth + 'x' + innerHeight)
        }, 300)
      }),
      listen<string>('settings-save', ({ payload }) => {
        if (payload === latest.current.data.project) latest.current.save()
      }),
      listen('settings-query', () => {
        if (ownsSettings()) void emit('settings-data', latest.current.data)
      }),
      win.onFocusChanged(({ payload }) => {
        if (payload && win) {
          localStorage.setItem('goref-owner', win.label)
          void emit('settings-data', latest.current.data)
        }
      }),
      listen<Update & { project: string }>('settings-update', ({ payload }) => {
        if (payload.project === latest.current.data.project) latest.current.update(payload)
        else if (ownsSettings()) void emit('settings-data', latest.current.data)
      }),
    ]
    let cancelled = false
    if (!detached) localStorage.setItem('goref-owner', 'main')
    if (!detached && !latest.current.data.tabs)
      void invoke<{ file: string | null; blank: boolean }>('startup_project')
        .then(async ({ file: path, blank }) => {
          if (cancelled) return
          if (path) return latest.current.open(path)
          if (blank || latest.current.data.blank) return
          const [last] = await invoke<string[]>('recent_projects', { clear: false })
          if (last && !cancelled) latest.current.open(last, true)
        })
        .catch(console.error)
    return () => {
      cancelled = true
      clearTimeout(timeout)
      listeners.forEach((l) => void l.then((f) => f()))
    }
  }, [])
  const signature = JSON.stringify(data)
  useEffect(() => {
    if (win && ownsSettings()) void emit('settings-data', data)
  }, [signature])
  useEffect(() => {
    const name = data.name + (dirty ? ' *' : '') + ' — GoRef'
    document.title = name
    void win?.setTitle(name)
  }, [data.name, dirty])
}

function WindowControls({
  max,
  minimize = false,
  title,
  close,
}: {
  max?: boolean
  minimize?: boolean
  title: string
  close: () => void
}) {
  return (
    <div className="window">
      {minimize && (
        <Button title={tr('Minimize')} onClick={() => void win?.minimize()}>
          <Minus />
        </Button>
      )}
      {max !== undefined && (
        <Button
          cls="maximizeButton"
          title={max ? tr('Restore window') : tr('Maximize window')}
          onClick={() => void win?.toggleMaximize()}
        >
          {max ? <Copy /> : <Square />}
        </Button>
      )}
      <CloseButton title={title} onClick={close} />
    </div>
  )
}
export function Preferences() {
  const [data, set] = useState<Settings>()
  const [max, maximize] = useState(false)
  useEffect(() => {
    if (!win) return
    const current = win
    const sync = () =>
      void current.isMaximized().then((b) => {
        maximize(b)
        if (!b && innerWidth >= 498 && innerHeight >= 328)
          localStorage.setItem('goref-settings-size', innerWidth + 'x' + innerHeight)
      })
    const [w, h] = (localStorage.getItem('goref-settings-size') || '').split('x').map(Number)
    if (w >= 498 && h >= 328)
      void current.setSize(new LogicalSize(Math.min(w, screen.availWidth), Math.min(h, screen.availHeight)))
    const resize = current.onResized(sync)
    let owner = ''
    let shortcuts: Settings['shortcuts'] = {}
    const dispose = listen<Settings>('settings-data', (e) => {
      owner = e.payload.project
      shortcuts = e.payload.shortcuts
      theme(e.payload)
      set(e.payload)
    })
    void dispose.then(() => emit('settings-query'))
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void current.close()
      if ((e.ctrlKey || e.metaKey) && actionFor(shortcuts, e) === 'save') {
        e.preventDefault()
        void emit('settings-save', owner)
      }
      if (e.key === 'F5' || (e.ctrlKey && e.key === 'r')) e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => {
      void dispose.then((f) => f())
      void resize.then((f) => f())
      window.removeEventListener('keydown', key)
    }
  }, [])
  return (
    <main className="preferences" onContextMenu={(e) => e.preventDefault()}>
      <header className="prefsHeader">
        <img width="17" draggable={false} src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
        <div data-tauri-drag-region>{tr('GoRef settings')}</div>
        <WindowControls max={max} minimize title={tr('Close settings')} close={() => void win?.close()} />
      </header>
      {data && (
        <SettingsPanel
          value={data}
          update={(u) => {
            const v = { ...data, ...u }
            theme(v)
            set(v)
            void emit('settings-update', { project: data.project, ...u })
          }}
        />
      )}
    </main>
  )
}
export function SaveChanges() {
  const [name, setName] = useState('')
  const sent = useRef(false)
  function answer(choice: 'cancel' | 'save' | 'discard') {
    if (sent.current) return
    sent.current = true
    void invoke('answer_changes', { answer: choice }).catch(() => {
      sent.current = false
      void win?.close()
    })
  }
  useEffect(() => {
    void invoke<string>('prompt_name').then(setName)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        answer('cancel')
      }
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        answer('save')
      }
      if (e.key === 'F5' || (e.ctrlKey && e.key === 'r')) e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <main onContextMenu={(e) => e.preventDefault()}>
      <header className="prefsHeader">
        <img width="17" draggable={false} src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
        <div data-tauri-drag-region>GoRef</div>
        <WindowControls title={tr('Close dialog')} close={() => answer('cancel')} />
      </header>
      <section
        className="saveChanges"
        role="alertdialog"
        aria-labelledby="question"
        aria-describedby="filename"
        onContextMenu={(e) => e.preventDefault()}
      >
        <strong id="question">{tr('Save changes?')}</strong>
        <span id="filename" title={name}>
          {name}
        </span>
        <div>
          <button autoFocus className="primary" onClick={() => answer('save')}>
            {tr('Save')}{' '}
          </button>
          <button onClick={() => answer('discard')}>{tr("Don't save")}</button>
          <button onClick={() => answer('cancel')}>{tr('Cancel')}</button>
        </div>
      </section>
    </main>
  )
}

export { useMenu, type Command } from './Menu.tsx'

// Reveal before the pointer reaches the resize border. Leave a small buffer
// below the 28px bar so crossing its bottom edge doesn't start a flicker.
const revealEdge = 20
const keepEdge = 32
function useTitleReveal(enabled: boolean, hasTabs: boolean) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!enabled) {
      setShown(false)
      return
    }
    let timer = 0
    let altOnly = false
    let visible = false
    const hide = () => {
      clearTimeout(timer)
      timer = 0
      visible = false
      setShown(false)
    }
    const schedule = (delay = 200) => {
      if (visible && !timer) timer = window.setTimeout(hide, delay)
    }
    const reveal = () => {
      clearTimeout(timer)
      timer = 0
      if (!visible) setShown(true)
      visible = true
    }
    const move = (e: PointerEvent) => {
      if (e.buttons) return
      if (e.clientY <= (visible ? keepEdge + (hasTabs ? 28 : 0) : revealEdge)) reveal()
      else schedule()
    }
    const leave = (e: PointerEvent) => {
      if (!e.buttons) schedule()
    }
    const modified = () => {
      altOnly = false
    }
    const key = (e: KeyboardEvent) => {
      if (!e.repeat) altOnly = e.key === 'Alt' && !e.ctrlKey && !e.shiftKey
      if (e.key === 'Escape') hide()
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && altOnly) {
        reveal()
        schedule(2000)
      }
      modified()
    }
    const blur = () => {
      modified()
      hide()
    }
    document.documentElement.addEventListener('pointerenter', move)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', move, true)
    window.addEventListener('pointerdown', modified, true)
    document.addEventListener('pointerleave', leave)
    window.addEventListener('wheel', modified, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', blur)
    return () => {
      clearTimeout(timer)
      document.documentElement.removeEventListener('pointerenter', move)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', move, true)
      window.removeEventListener('pointerdown', modified, true)
      document.removeEventListener('pointerleave', leave)
      window.removeEventListener('wheel', modified, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', blur)
    }
  }, [enabled, hasTabs])
  return shown
}
export function Titlebar({
  tabs,
  tabBar,
  autoHide,
  keepVisible,
  title,
  dirty,
  fileMenu,
  activeMenu,
  toggleLibrary,
  drawer,
  close,
  focus,
  children,
}: {
  tabs: Tabs
  tabBar?: ReactNode
  autoHide: boolean
  keepVisible: boolean
  title: string
  dirty: boolean
  activeMenu: number
  fileMenu: (i: number, p: Point, keyboard: boolean) => void
  toggleLibrary: () => void
  drawer: boolean
  close: () => void
  focus: () => void
  children?: ReactNode
}) {
  const shortcuts = useShortcuts()
  const revealed = useTitleReveal(autoHide, !!tabBar)
  const concealed = autoHide && !tabs.dragging && !keepVisible && !revealed && activeMenu < 0
  const [hot, hover] = useState(-1)
  const [pinned, pin] = useState(false),
    [max, maximize] = useState(false)
  const drag = useRef<(Point & { grip: Grip }) | null>(null)
  useEffect(() => {
    if (!win) return
    const update = () => void win?.isMaximized().then(maximize)
    update()
    const stop = win.onResized(update)
    return () => void stop.then((fn) => fn())
  }, [])
  return (
    <header
      inert={tabs.busy}
      data-tabs={tabBar ? 'true' : undefined}
      className={autoHide ? 'floatingTitle' : undefined}
      aria-hidden={concealed || undefined}
    >
      <div className="appMenu">
        <img width="17" draggable={false} src={import.meta.env.BASE_URL + 'logo.svg'} alt="GoRef" />
        {[tr('File'), tr('Insert'), tr('Edit'), tr('Select'), tr('Arrange'), tr('View')].map((k, i) => (
          <button
            key={k}
            className={'menuTrigger' + (activeMenu < 0 && hot === i ? ' hot' : '')}
            onPointerMove={() => {
              if (activeMenu < 0) hover(i)
            }}
            onPointerLeave={() => hover(-1)}
            onPointerDown={(e) => {
              if (e.button === 0) e.preventDefault()
            }}
            aria-haspopup="menu"
            aria-expanded={activeMenu === i}
            onPointerEnter={(e) => {
              if (!win && e.pointerType === 'mouse' && activeMenu >= 0 && activeMenu !== i) {
                const r = menuTabBounds(e.currentTarget)
                fileMenu(i, { x: r.left, y: r.bottom }, false)
              }
            }}
            id={'menu' + i}
            onClick={(e) => {
              const r = menuTabBounds(e.currentTarget)
              hover(-1)
              fileMenu(i, { x: r.left, y: r.bottom }, e.detail === 0)
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <div
        className="dragZone"
        onMouseEnter={(e) => {
          const label = e.currentTarget.nextElementSibling?.querySelector('span')
          e.currentTarget.title = label && label.scrollWidth > label.clientWidth ? title : ''
        }}
        onDoubleClick={focus}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          drag.current = { x: e.screenX, y: e.screenY, grip: [e.clientX / innerWidth, e.clientY / 28] }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const p = drag.current
          if (p && e.buttons === 1 && Math.hypot(p.x - e.screenX, p.y - e.screenY) > 3) {
            drag.current = null
            e.currentTarget.releasePointerCapture(e.pointerId)
            if (detached) tabs.startWindowDrag(p.grip)
            else void win?.startDragging()
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onPointerUp={() => {
          drag.current = null
        }}
      />
      {!tabBar && (
        <div className="caption">
          <span>{title}</span>
          {dirty && <b>*</b>}
        </div>
      )}
      {tabBar}
      {children}
      {detached && (
        <Button title={tr('Merge into main window') + '  Ctrl+Shift+M'} onClick={() => tabs.merge()}>
          <PanelsTopLeft />
        </Button>
      )}
      <Button
        title={shortcuts.title('library', tr('Asset library  Ctrl L'))}
        cls="libButton"
        active={drawer}
        onClick={toggleLibrary}
      >
        <Layers />
      </Button>
      {win && (
        <>
          <Button
            title={tr('Always on top')}
            active={pinned}
            onClick={() => void win?.setAlwaysOnTop(!pinned).then(() => pin(!pinned))}
          >
            <Pin className="pin" fill={pinned ? 'currentColor' : 'none'} />
          </Button>
          <WindowControls max={max} minimize title={tr('Close window')} close={close} />
        </>
      )}
    </header>
  )
}
