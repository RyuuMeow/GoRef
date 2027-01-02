import { AgentSkills } from './AgentSkills'
import { ShortcutSettings } from './ShortcutSettings'
import { FavoriteSettings } from './ToolSetup'
import { PanelLeft, PanelRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { webBuild } from './platform.ts'
import { Choice } from './Choice.tsx'
import { Toggle } from './SettingsToggle.tsx'
import { colorFormats } from './paint'
import { About } from './Updates.tsx'
import { tr, localized, parseLanguage, languages, systemLanguage } from './i18n.ts'
import { invoke } from '@tauri-apps/api/core'
import { useState, useEffect, type ReactNode } from 'react'
import {
  Keyboard,
  SquareTerminal,
  Info,
  Files,
  Grid2X2,
  Minus,
  Plus,
  Lock,
  Scan,
  Palette,
  MousePointer2,
  Check,
  RotateCcw,
  Sun,
  Moon,
  Monitor,
  Gauge,
  Columns3,
  MoveHorizontal,
  Copy,
  Link2,
} from 'lucide-react'
import { type Settings, type Update, canvasDefault, appDefault, accents, gridStyle } from './preferences.ts'
import { desktop } from './storage.ts'
import { Button } from './Media.tsx'
import { NumberField } from './NumberField.tsx'
import { SunMedium } from 'lucide-react'
import { LightBall } from './LightBall.tsx'
import { studioDefault } from './orbit.ts'
import { ColorPicker, type ColorSession } from './ColorPicker.tsx'
const sections = localized(
  () =>
    [
      [tr('Project & storage'), Files],
      [tr('Canvas and grid'), Grid2X2],
      [tr('3D model'), SunMedium],
      [tr('Appearance'), Palette],
      [tr('Interaction'), MousePointer2],
      [tr('Media & performance'), Gauge],
      [tr('About'), Info],
      [tr('Favorite tools'), PanelLeft],
      [tr('Keyboard shortcuts'), Keyboard],
      [tr('AI & CLI'), SquareTerminal],
    ] as const,
)
// Keep the existing page IDs stable for the web-only settings extensions.
const pageOrder = [0, 1, 2, 3, 4, 5, ...(!webBuild && desktop ? [9] : []), 6, 7, 8]
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="pref">
      <span>{name}</span>
      {children}
    </div>
  )
}
function CliAccess() {
  type Mode = 'off' | 'read' | 'edit'
  const [value, setValue] = useState<Mode>()
  const [failure, setFailure] = useState(false)
  function access(mode?: Mode) {
    setFailure(false)
    void invoke<Mode>('cli_access', { mode })
      .then(setValue)
      .catch(() => {
        setFailure(true)
        setValue(undefined)
      })
  }
  useEffect(() => access(), [])
  return (
    <>
      {value && (
        <Segment<Mode>
          name={tr('Local CLI access')}
          options={[
            ['off', tr('Off')],
            ['read', tr('Read only')],
            ['edit', tr('Edit')],
          ]}
          value={value}
          change={access}
        />
      )}
      {failure && <p>{tr('Could not access CLI settings')}</p>}
      {value && (
        <p>
          {value === 'read' &&
            tr('Agents can inspect projects and export previews. Editing requires your permission.')}
          {value === 'edit' && tr('Agents can open, edit and save projects.')}
          {value === 'off' && tr('GoRef will not accept local commands.')}
        </p>
      )}
      {value && value !== 'off' && (
        <p>
          {tr(
            'Programs under your Windows account can read open projects, capture the current canvas and follow selections and recent changes. Access persists after restart.',
          )}
        </p>
      )}
    </>
  )
}
function Segment<T extends string | number | boolean>({
  name,
  options,
  value,
  change,
}: {
  name: string
  options: [T, string, typeof Files?][]
  value: T
  change: (v: T) => void
}) {
  return (
    <Row name={name}>
      <div role="group" aria-label={name} className="pair">
        {options.map(([key, label, Icon]) => (
          <button
            key={label}
            disabled={key === 'reference' && !desktop}
            aria-pressed={value === key}
            onClick={() => change(key)}
          >
            {Icon && <Icon />}
            {label}
          </button>
        ))}
      </div>
    </Row>
  )
}
function Range({
  name,
  value,
  change,
  lo,
  hi,
  unit = '%',
  step = 1,
}: {
  name: string
  value: number
  change: (n: number) => void
  lo: number
  hi: number
  unit?: string
  step?: number
}) {
  return (
    <Row name={name}>
      <div className="prefRange">
        <input
          aria-label={name}
          type="range"
          style={{ '--progress': ((value - lo) / (hi - lo)) * 100 + '%' } as React.CSSProperties}
          min={lo}
          max={hi}
          step={step}
          value={value}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
        <NumberField
          name={name + tr('Value')}
          value={value}
          lo={lo}
          hi={hi}
          step={step}
          unit={unit.trim()}
          change={change}
        />
      </div>
    </Row>
  )
}
function ModelColor({
  channel,
  value,
  change,
  open,
}: {
  channel: 'key' | 'ambient' | 'background'
  value: string
  change: (color: string) => void
  open: (session?: ColorSession) => void
}) {
  const background = channel === 'background'
  const name = background
    ? tr('Model background')
    : channel === 'key'
      ? tr('Key light color')
      : tr('Ambient light color')
  const transparent = value === 'transparent'
  const choices = background
    ? [
        [tr('Transparent'), 'transparent'],
        [tr('White'), '#ffffff'],
        [tr('Light gray'), '#d6d9de'],
        [tr('Gray'), '#808080'],
        [tr('Dark gray'), '#25282e'],
        [tr('Black'), '#000000'],
      ]
    : [
        [tr('Warm white'), '#fff7ed'],
        [tr('White'), '#ffffff'],
        [tr('Cool white'), '#c5e2ff'],
        [tr('Sunset'), '#ffaf72'],
        [tr('Lavender'), '#d5b4ff'],
      ]
  return (
    <Row name={name}>
      <div className="keySwatches" role="group" aria-label={name}>
        {choices.map(([label, c]) => {
          const title = channel === 'ambient' ? tr('Ambient light ') + label : label
          return (
            <button
              key={c}
              title={title}
              aria-label={title}
              aria-pressed={value === c}
              className={c === 'transparent' ? 'clearSwatch' : undefined}
              style={c === 'transparent' ? undefined : { background: c }}
              onClick={() => change(c)}
            />
          )
        })}
        <button
          className="keyColor"
          title={background ? tr('Custom background') : tr('Custom') + name}
          onClick={(e) =>
            open({
              initial: transparent ? '#808080' : value,
              anchor: e.currentTarget,
              preview: change,
              close(cancel) {
                if (cancel) change(value)
                open()
              },
            })
          }
        >
          <i
            className={transparent ? 'customSwatch' : undefined}
            style={transparent ? undefined : { background: value }}
          />
          {transparent ? tr('Custom') : value.toUpperCase()}
        </button>
      </div>
    </Row>
  )
}
function Lighting({ v, update }: { v: Settings; update: (p: Update) => void }) {
  const [picker, open] = useState<ColorSession>()
  return (
    <>
      <div className="lightControls">
        <div
          className="lightPreview"
          style={v.modelBackground === 'transparent' ? gridStyle(v) : { background: v.modelBackground }}
        >
          <LightBall w={0} h={0} prefs={v} />
        </div>
        <ModelColor
          channel="background"
          value={v.modelBackground}
          open={open}
          change={(modelBackground) => update({ modelBackground })}
        />
        <ModelColor
          channel="key"
          value={v.keyColor}
          open={open}
          change={(keyColor) => update({ keyColor })}
        />
        <Range
          name={tr('Key light intensity')}
          value={v.keyStrength}
          lo={0}
          hi={250}
          change={(keyStrength) => update({ keyStrength })}
        />
        <ModelColor
          channel="ambient"
          value={v.ambientColor}
          open={open}
          change={(ambientColor) => update({ ambientColor })}
        />
        <Range
          name={tr('Ambient light intensity')}
          value={v.ambient}
          lo={0}
          hi={100}
          change={(ambient) => update({ ambient })}
        />
        <Segment
          name={tr('Model shadows')}
          value={v.shadows}
          options={[
            [true, tr('On')],
            [false, tr('Off')],
          ]}
          change={(shadows) => update({ shadows })}
        />
      </div>
      <p>{tr('Alt ＋ right-drag to adjust light direction. Unlit materials ignore lighting.')}</p>
      <h4>{tr('Bake to image')}</h4>
      <Segment
        name={tr('PNG resolution')}
        value={v.bakeWidth}
        options={[
          [1024, '1K'],
          [2048, '2K'],
          [4096, '4K'],
        ]}
        change={(bakeWidth) => update({ bakeWidth })}
      />
      <p>
        {tr('Long edge')} {v.bakeWidth}
        {tr('px. Cropping keeps only the visible area.')}
      </p>
      {picker && <ColorPicker session={picker} />}
    </>
  )
}

export function SettingsPanel({
  value: v,
  update,
  extra,
}: {
  value: Settings
  update: (u: Update) => void
  extra?: (page: number) => ReactNode
}) {
  const [page, show] = useState(0)
  const [gpu, setGpu] = useState<[boolean, boolean]>()
  const [failure, setFailure] = useState(false)
  function graphics(enable?: boolean) {
    if (!desktop) return
    setFailure(false)
    void invoke<[boolean, boolean]>('gpu_preference', { enable: enable ?? null }).then(setGpu, () =>
      setFailure(true),
    )
  }
  useEffect(() => {
    graphics()
  }, [])
  const reset: Update[] = [
    { gap: canvasDefault.gap, cols: canvasDefault.cols },
    { pitch: canvasDefault.pitch, contrast: canvasDefault.contrast, grid: canvasDefault.grid },
    { ...studioDefault, modelBackground: canvasDefault.modelBackground, bakeWidth: 2048 },
    {
      autoHideTitlebar: appDefault.autoHideTitlebar,
      toolbarSide: appDefault.toolbarSide,
      autoHideToolbar: appDefault.autoHideToolbar,
      showCanvasControls: appDefault.showCanvasControls,
      language: appDefault.language,
      theme: appDefault.theme,
      accent: appDefault.accent,
    },
    {
      tabs: appDefault.tabs,
      hideSingleTab: false,
      restoreTabs: true,
      pauseTabs: true,
      wheel: appDefault.wheel,
      paletteSize: appDefault.paletteSize,
      colorFormats: appDefault.colorFormats,
      stabilization: appDefault.stabilization,
      blank: appDefault.blank,
      copyEdge: appDefault.copyEdge,
      copyTransparent: appDefault.copyTransparent,
      continuousTools: appDefault.continuousTools,
      enterNewline: appDefault.enterNewline,
      scalePlacement: appDefault.scalePlacement,
      quick: appDefault.quick,
      panWhenLocked: appDefault.panWhenLocked,
      boxOpen: appDefault.boxOpen,
      locateOnClick: appDefault.locateOnClick,
      videoClick: appDefault.videoClick,
    },
    {
      loopVideo: false,
      gifHover: false,
      previewWidth: 1024,
      importAxis: appDefault.importAxis,
      importSize: appDefault.importSize,
    },
  ]
  return (
    <section className="settingsPage">
      <nav aria-label={tr('Settings categories')}>
        {pageOrder.map((i) => {
          const [label, Icon] = sections[i]
          return (
            <div key={label}>
              {(i === 0 || i === 3) && <h3>{i === 0 ? tr('Project settings') : tr('App settings')}</h3>}
              <button aria-current={page === i ? 'page' : undefined} onClick={() => show(i)}>
                <Icon />
                {label}
              </button>
            </div>
          )
        })}
      </nav>
      <div className={'preferencesBody' + (page === 4 ? ' interactionPrefs' : '')} key={page}>
        {v.editLocked && page < 3 && (
          <p>
            {tr('Editing is locked. Unlock it at the lower right of the canvas to change project settings.')}
          </p>
        )}
        <div className="projectControls" inert={v.editLocked && page < 3}>
          <div className="prefsTitle">
            <h2>{sections[page][0]}</h2>
            {(page < 6 || page === 8) && (
              <Button
                title={page === 0 ? tr('Reset layout defaults') : tr('Reset this page to defaults')}
                onClick={() => {
                  update(page === 8 ? { shortcuts: {} } : reset[page])
                  if (page === 5) graphics(true)
                }}
              >
                <RotateCcw />
              </Button>
            )}
          </div>
          {page === 0 && (
            <>
              {!webBuild && (
                <Segment
                  name={tr('Asset storage')}
                  options={[
                    ['copy', tr('Copy'), Copy],
                    ['reference', tr('Link to files'), Link2],
                  ]}
                  value={v.mode}
                  change={(mode) => update({ mode })}
                />
              )}
              <p>
                {v.mode === 'copy'
                  ? tr('Assets are stored in the project file.')
                  : tr(
                      'GoRef links local files by path. Moving them may break links. Media without a local path stays in the project.',
                    )}
              </p>
              <h4>{tr('Layout defaults')}</h4>
              <Row name={tr('Columns')}>
                <NumberField
                  name={tr('Default columns')}
                  lo={0}
                  hi={50}
                  auto
                  icon={Columns3}
                  value={v.cols}
                  change={(cols) => update({ cols })}
                />
              </Row>
              <Row name={tr('Asset spacing')}>
                <NumberField
                  name={tr('Default spacing')}
                  lo={0}
                  hi={999}
                  unit="px"
                  icon={MoveHorizontal}
                  value={v.gap}
                  change={(gap) => update({ gap })}
                />
              </Row>
              <p>
                {tr(
                  'Applies to future quick layouts and batch imports, with existing assets staying in place.',
                )}
              </p>
            </>
          )}
          {page === 1 && (
            <>
              <div className="gridPreview" style={gridStyle(v)} aria-label={tr('Grid preview')} />
              <Segment
                name={tr('Background grid')}
                value={v.grid}
                options={[
                  ['none', tr('Hide')],
                  ['dots', tr('Dots')],
                  ['lines', tr('Squares')],
                  ['cross', tr('Crosses')],
                ]}
                change={(grid) => update({ grid })}
              />
              <Range
                name={tr('Grid spacing')}
                value={v.pitch}
                lo={12}
                hi={56}
                unit=" px"
                change={(pitch) => update({ pitch })}
              />
              <Range
                name={tr('Grid opacity')}
                value={v.contrast}
                lo={4}
                hi={55}
                change={(contrast) => update({ contrast })}
              />
              <p>{tr('Spacing is measured at 100% zoom. Lower values make the grid denser.')}</p>
            </>
          )}
          {page === 2 && <Lighting key={v.project} v={v} update={update} />}
        </div>
        {page === 3 && (
          <>
            <Segment
              name={tr('App theme')}
              value={v.theme}
              options={[
                ['light', tr('Light'), Sun],
                ['dark', tr('Dark'), Moon],
                ['system', tr('System'), Monitor],
              ]}
              change={(theme) => update({ theme })}
            />
            <Row name={tr('Accent color')}>
              <div className="accents">
                {(Object.keys(accents) as (keyof typeof accents)[]).map((a) => (
                  <button
                    title={accents[a][2]}
                    aria-label={accents[a][2]}
                    aria-pressed={a === v.accent}
                    key={a}
                    onClick={() => update({ accent: a })}
                    className={a === 'mono' ? 'mono' : undefined}
                    style={{
                      background: a === 'mono' ? 'linear-gradient(90deg, #000 50%, #fff 50%)' : accents[a][0],
                    }}
                  >
                    {a === v.accent && <Check />}
                  </button>
                ))}
              </div>
            </Row>
            <Row name={tr('Language')}>
              <div className="language">
                <Choice
                  label={tr('Language')}
                  options={[
                    [
                      'system',
                      tr('Follow system ({language})').replace('{language}', languages[systemLanguage]),
                    ],
                    ...Object.entries(languages),
                  ]}
                  value={v.language}
                  onChange={(language) => update({ language: parseLanguage(language) })}
                  menuWidth={204}
                />
              </div>
            </Row>
            <Toggle
              name={tr('Auto-hide title bar')}
              on={v.autoHideTitlebar}
              change={(autoHideTitlebar) => update({ autoHideTitlebar })}
            />
            <Segment
              name={tr('Toolbar position')}
              options={[
                ['left', tr('Left'), PanelLeft],
                ['right', tr('Right'), PanelRight],
              ]}
              value={v.toolbarSide}
              change={(toolbarSide) => update({ toolbarSide })}
            />
            <Toggle
              name={tr('Auto-hide toolbar')}
              on={v.autoHideToolbar}
              change={(autoHideToolbar) => update({ autoHideToolbar })}
            />
            <Toggle
              name={tr('Show bottom-right controls')}
              on={v.showCanvasControls}
              change={(showCanvasControls) => update({ showCanvasControls })}
            />
            <h4>{tr('Preview')}</h4>
            <div className="stylePreview" style={gridStyle(v)} data-side={v.toolbarSide}>
              {v.autoHideToolbar ? (
                <div className="previewHandle">
                  {v.toolbarSide === 'left' ? <ChevronRight /> : <ChevronLeft />}
                </div>
              ) : (
                <div className="previewTools">
                  <MousePointer2 />
                  <Grid2X2 />
                  <Palette />
                </div>
              )}
              <div className="previewControls" aria-hidden="true">
                {v.showCanvasControls && (
                  <>
                    <Minus />
                    <Plus />
                    <Scan />
                  </>
                )}
                {v.snapGrid && <Grid2X2 />}
                {v.editLocked && <Lock />}
              </div>
              <div className="sampleSelection">
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>
          </>
        )}
        {!webBuild && desktop && page === 9 && (
          <>
            <CliAccess />
            <AgentSkills />
          </>
        )}
        {page === 8 && <ShortcutSettings value={v.shortcuts} change={(shortcuts) => update({ shortcuts })} />}
        {page === 7 && <FavoriteSettings value={v.toolbar} change={(toolbar) => update({ toolbar })} />}
        {page === 6 && <About auto={v.autoUpdate} change={(autoUpdate) => update({ autoUpdate })} />}
        {page === 5 && (
          <>
            <Segment
              name={tr('Import size')}
              value={v.importAxis}
              options={[
                ['auto', tr('Auto')],
                ['long', tr('Long edge')],
                ['width', tr('Width')],
                ['height', tr('Height')],
              ]}
              change={(importAxis) => update({ importAxis })}
            />
            {v.importAxis !== 'auto' && (
              <>
                <Row name={tr('Canvas size in pixels')}>
                  <NumberField
                    name={tr('Canvas size in pixels')}
                    value={v.importSize}
                    lo={32}
                    hi={8192}
                    unit="px"
                    icon={MoveHorizontal}
                    change={(importSize) => update({ importSize })}
                  />
                </Row>
                <p>{tr('New images, videos, audio and 3D models keep their aspect ratio.')}</p>
              </>
            )}
            {desktop && (
              <>
                {gpu && (
                  <Segment
                    name={tr('GPU hardware acceleration')}
                    value={gpu[0]}
                    options={[
                      [true, tr('Auto')],
                      [false, tr('Off')],
                    ]}
                    change={graphics}
                  />
                )}
                {failure ? (
                  <p role="alert">{tr('Could not read or save display settings.')}</p>
                ) : (
                  <p>
                    {gpu && gpu[0] !== gpu[1]
                      ? tr('Quit and restart GoRef to apply changes.')
                      : tr('Restart GoRef to apply changes.')}
                    {tr('Disabling acceleration may affect 3D previews and video performance.')}{' '}
                  </p>
                )}
              </>
            )}
            <Segment
              name={tr('3D preview quality')}
              value={v.previewWidth}
              options={[
                [768, tr('Low')],
                [1024, tr('Standard')],
                [1600, tr('High')],
              ]}
              change={(previewWidth) => update({ previewWidth })}
            />
            <p>
              {tr('Long edge while interacting')}{' '}
              {v.previewWidth === 768 ? 480 : v.previewWidth === 1024 ? 640 : 1024}
              {tr('px, still snapshot')} {v.previewWidth}
              {tr('px. Applies to previews only.')}{' '}
            </p>
            <h4>{tr('Canvas playback')}</h4>
            <Segment
              name={tr('Automatically loop videos')}
              value={v.loopVideo}
              options={[
                [true, tr('On')],
                [false, tr('Off')],
              ]}
              change={(loopVideo) => update({ loopVideo })}
            />
            <Segment
              name={tr('Play GIFs only on hover')}
              value={v.gifHover}
              options={[
                [true, tr('On')],
                [false, tr('Off')],
              ]}
              change={(gifHover) => update({ gifHover })}
            />
            <p>
              {tr('When hover-only playback is off, GIFs play automatically while visible on the canvas.')}
            </p>
          </>
        )}
        {page === 4 && (
          <>
            <h4>{tr('Startup and tabs')}</h4>
            <Segment
              name={tr('On startup')}
              value={v.blank}
              options={[
                [false, tr('Last opened project')],
                [true, tr('Blank project')],
              ]}
              change={(blank) => update({ blank })}
            />
            <Toggle
              name={tr('Tab mode')}
              on={v.tabs}
              disabled={v.tabsBlocked}
              change={(tabs) => update({ tabs })}
            />
            {v.tabsBlocked && <p>{tr('Close extra tabs and windows to leave tab mode.')}</p>}
            {v.tabs && (
              <>
                <Toggle
                  name={tr('Hide the tab bar for a single tab')}
                  on={v.hideSingleTab}
                  change={(hideSingleTab) => update({ hideSingleTab })}
                />
                <Toggle
                  name={tr('Restore saved tabs on startup')}
                  on={v.restoreTabs}
                  disabled={v.blank}
                  change={(restoreTabs) => update({ restoreTabs })}
                />
                <Toggle
                  name={tr('Pause media in background tabs')}
                  on={v.pauseTabs}
                  change={(pauseTabs) => update({ pauseTabs })}
                />
              </>
            )}
            <h4>{tr('Canvas and tools')}</h4>
            <Toggle
              name={tr('Keep tools active after use')}
              on={v.continuousTools}
              change={(continuousTools) => update({ continuousTools })}
            />
            <Toggle
              name={tr('Size new objects to the current zoom')}
              on={v.scalePlacement}
              change={(scalePlacement) => update({ scalePlacement })}
            />
            <Toggle
              name={tr('Enter inserts a new line')}
              on={v.enterNewline}
              change={(enterNewline) => update({ enterNewline })}
            />
            <Range
              name={tr('Scroll zoom speed')}
              value={v.wheel}
              lo={50}
              hi={200}
              step={5}
              change={(wheel) => update({ wheel })}
            />
            <Range
              name={tr('Colors per image palette')}
              value={v.paletteSize}
              lo={1}
              hi={64}
              unit=""
              change={(paletteSize) => update({ paletteSize })}
            />
            <Row name={tr('Eyedropper values')}>
              <div className="sampleFormats" role="group" aria-label={tr('Eyedropper values')}>
                {colorFormats.map((key) => {
                  const selected = v.colorFormats.includes(key)
                  return (
                    <button
                      key={key}
                      role="checkbox"
                      aria-checked={selected}
                      onClick={() =>
                        update({
                          colorFormats: selected
                            ? v.colorFormats.filter((k) => k !== key)
                            : [...v.colorFormats, key],
                        })
                      }
                    >
                      <span>{selected && <Check />}</span>
                      {key}
                    </button>
                  )
                })}
              </div>
            </Row>
            <Range
              name={tr('Stroke stabilization')}
              value={v.stabilization}
              lo={0}
              hi={100}
              change={(stabilization) => update({ stabilization })}
            />
            <Segment
              name={tr('Show QuickBar after selecting')}
              value={v.quick}
              options={[
                [true, tr('On')],
                [false, tr('Off')],
              ]}
              change={(quick) => update({ quick })}
            />
            <Toggle
              name={tr('Pan with Select when editing is locked')}
              on={v.panWhenLocked}
              change={(panWhenLocked) => update({ panWhenLocked })}
            />
            <h4>{tr('Copy merged image')}</h4>
            <Segment
              name={tr('Long edge')}
              value={v.copyEdge}
              options={[
                [0, tr('Auto')],
                [1024, '1024 px'],
                [1536, '1536 px'],
                [2048, '2048 px'],
              ]}
              change={(copyEdge) => update({ copyEdge })}
            />
            <Toggle
              name={tr('Transparent background')}
              on={v.copyTransparent}
              change={(copyTransparent) => update({ copyTransparent })}
            />
            <h4>{tr('Objects and playback')}</h4>
            <Segment
              name={tr('Double-click a Box')}
              value={v.boxOpen}
              options={[
                ['page', tr('Switch page')],
                ['tab', tr('Separate tab')],
                ['expand', tr('Expand below')],
              ]}
              change={(boxOpen) => update({ boxOpen })}
            />
            <Segment
              name={tr('Click an asset in the library to locate it')}
              value={v.locateOnClick}
              options={[
                [true, tr('On')],
                [false, tr('Off')],
              ]}
              change={(locateOnClick) => update({ locateOnClick })}
            />
            <Segment
              name={tr('Click a selected video')}
              value={v.videoClick}
              options={[
                [true, tr('Play/pause')],
                [false, tr('Select only')],
              ]}
              change={(videoClick) => update({ videoClick })}
            />
            <p>
              {tr(
                'Hover over a video to show playback controls. During playback, press ← or → to skip back or forward 5 seconds.',
              )}
            </p>
          </>
        )}
        {extra?.(page)}
      </div>
    </section>
  )
}
