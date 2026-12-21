import { useState } from 'react'
import {
  MousePointer2,
  Hand,
  Pencil,
  Type,
  Eraser,
  Square,
  Slash,
  MoveUpRight,
  FolderPlus,
  ImagePlus,
  Link2,
  Palette,
  FilePenLine,
  Network,
  Magnet,
  RotateCcw,
  Brush,
  Box,
  BookOpen,
  Lightbulb,
  Check,
} from 'lucide-react'
import { tr } from './i18n'
import { toolGroups, originalPins, presets, readPins, type Pin } from './toolbar'
import './toolSetup.css'

export const toolIcons = {
  pen: Pencil,
  text: Type,
  erase: Eraser,
  rectangle: Square,
  line: Slash,
  arrow: MoveUpRight,
  box: FolderPlus,
  import: ImagePlus,
  link: Link2,
  palette: Palette,
  markdown: FilePenLine,
  mindmap: Network,
  snap: Magnet,
}
export function toolNames() {
  return {
    pen: tr('Pen  P').split('  ')[0],
    text: tr('Text'),
    erase: tr('Erase strokes  E').split('  ')[0],
    rectangle: tr('Rectangle  R').split('  ')[0],
    line: tr('Line  L').split('  ')[0],
    arrow: tr('Arrow  A').split('  ')[0],
    box: 'Box',
    import: tr('Import assets…').replace('…', ''),
    link: tr('Link'),
    palette: tr('Palette'),
    markdown: 'Markdown',
    mindmap: tr('Mind map'),
    snap: tr('Snap to objects'),
  }
}
type Props = { value: Pin[]; change: (keys: Pin[]) => void }
export function ToolConfig({ value, change }: Props) {
  const names = toolNames()
  function group(label: string, keys: readonly Pin[]) {
    return (
      <div className="pinGroup">
        <h4>{label}</h4>
        {keys.map((k) => {
          const Icon = toolIcons[k],
            on = value.includes(k)
          return (
            <button
              key={k}
              role="switch"
              aria-label={names[k]}
              aria-checked={on}
              onClick={() => change(readPins(on ? value.filter((v) => v !== k) : [...value, k]))}
            >
              <Icon />
              {names[k]}
              <span className="pinCheck">{on && <Check />}</span>
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <div className="toolConfig">
      <div className="pinPreview panel" aria-hidden>
        <MousePointer2 fill="currentColor" />
        <Hand />
        {toolGroups.map((group, i) => {
          const visible = group.filter((k) => value.includes(k))
          return (
            visible.length > 0 && (
              <div key={i}>
                <hr />
                {visible.map((k) => {
                  const Icon = toolIcons[k]
                  return <Icon key={k} />
                })}
              </div>
            )
          )
        })}
      </div>
      <div>
        <p>{tr('Select and Pan stay visible. Hiding tools keeps shortcuts and snapping unchanged.')}</p>
        <div className="pinColumns">
          <div>
            {group(tr('Draw and annotate'), toolGroups[0])}
            {group(tr('Shapes'), toolGroups[1])}
          </div>
          <div>
            {group(tr('Create and organize'), ['box', 'link', 'palette', 'markdown', 'mindmap'])}
            {group(tr('Controls'), ['import', 'snap'])}
          </div>
        </div>
        <div className="pinActions">
          <button disabled={!value.length} onClick={() => change([])}>
            {tr('Keep only Select and Pan')}
          </button>
          <button onClick={() => change(originalPins)}>
            <RotateCcw />
            {tr('Restore defaults')}
          </button>
        </div>
      </div>
    </div>
  )
}
export function ToolSetup({ value, change, close }: { close: () => void } & Props) {
  const [roles, setRoles] = useState<number[]>([])
  const [preview, show] = useState(false)
  const [list, setList] = useState(value)
  const labels = [
    tr('Art and design'),
    tr('3D and animation'),
    tr('Reading and research'),
    tr('Writing and planning'),
  ]
  const details = [
    tr('Sketch, annotate and collect colors'),
    tr('Compare models and storyboards'),
    tr('Read documents and keep sources'),
    tr('Take notes and outline ideas'),
  ]
  return (
    <div className="toolSetup">
      <h2>
        <small>{preview ? '2 / 2' : '1 / 2'}</small>
        {preview ? tr('Favorite tools') : tr('How will you use GoRef?')}
      </h2>
      {preview ? (
        <ToolConfig value={list} change={setList} />
      ) : (
        <>
          <p>{tr('Choose one or more. You can adjust the toolbar in Settings anytime.')}</p>
          <div className="roleChoices">
            {[Brush, Box, BookOpen, Lightbulb].map((Icon, i) => (
              <button
                key={i}
                aria-pressed={roles.includes(i)}
                onClick={() => setRoles(roles.includes(i) ? roles.filter((x) => x !== i) : [...roles, i])}
              >
                <Icon />
                <span>
                  <b>{labels[i]}</b>
                  <small>{details[i]}</small>
                </span>
                {roles.includes(i) && <Check />}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="pinActions">
        <button onClick={close}>{tr('Skip')}</button>
        <div className="spacer" />
        {preview ? (
          <>
            <button onClick={() => show(false)}>{tr('Back')}</button>
            <button
              className="primary"
              onClick={() => {
                change(list)
                close()
              }}
            >
              {tr('Apply')}
            </button>
          </>
        ) : (
          <button
            className="primary"
            onClick={() => {
              setList(roles.length ? readPins(roles.flatMap((i) => presets[i])) : value)
              show(true)
            }}
          >
            {tr('Preview toolbar')}
          </button>
        )}
      </div>
    </div>
  )
}
export function FavoriteSettings(props: Props) {
  const [guide, show] = useState(false)
  return guide ? (
    <ToolSetup {...props} close={() => show(false)} />
  ) : (
    <>
      <ToolConfig {...props} />
      <button onClick={() => show(true)}>{tr('Choose by activity')}</button>
    </>
  )
}
