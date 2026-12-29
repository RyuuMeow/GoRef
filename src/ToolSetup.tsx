import { useState } from 'react'
import {
  MousePointer2,
  Hand,
  Pencil,
  Type,
  Eraser,
  Pipette,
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
  Brush,
  Lightbulb,
  Check,
} from 'lucide-react'
import { tr } from './i18n'
import { toolGroups, presets, readPins, type Pin } from './toolbar'
import './toolSetup.css'

export function StickyIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d="M6 4h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V7q0-3 3-3ZM8 10V8h8v2M12 8v8M10.5 16h3" />
    </svg>
  )
}
export const toolIcons = {
  pen: Pencil,
  text: Type,
  sticky: StickyIcon,
  erase: Eraser,
  eyedropper: Pipette,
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
    sticky: tr('Sticky note'),
    erase: tr('Erase strokes  E').split('  ')[0],
    eyedropper: tr('Eyedropper'),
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
export function FavoriteSettings({ value, change }: Props) {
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
    </div>
  )
}
export function ToolSetup({ value, change, close }: { close: () => void } & Props) {
  const [roles, setRoles] = useState<(keyof typeof presets)[]>([])
  const [preview, show] = useState(false)
  const [list, setList] = useState(value)
  const activities = [
    {
      id: 'art',
      Icon: Brush,
      label: tr('Art and design'),
      detail: tr('Sketch, annotate and collect colors'),
    },
    {
      id: 'writing',
      Icon: Lightbulb,
      label: tr('Writing and planning'),
      detail: tr('Take notes and outline ideas'),
    },
  ] as const
  return (
    <div className="toolSetup">
      <h2>
        <small>{preview ? '2 / 2' : '1 / 2'}</small>
        {preview ? tr('Favorite tools') : tr('How will you use GoRef?')}
      </h2>
      {preview ? (
        <FavoriteSettings value={list} change={setList} />
      ) : (
        <>
          <p>{tr('Choose one or more. You can adjust the toolbar in Settings anytime.')}</p>
          <div className="roleChoices">
            {activities.map(({ id, Icon, label, detail }) => (
              <button
                key={id}
                aria-pressed={roles.includes(id)}
                onClick={() => setRoles(roles.includes(id) ? roles.filter((x) => x !== id) : [...roles, id])}
              >
                <Icon />
                <span>
                  <b>{label}</b>
                  <small>{detail}</small>
                </span>
                {roles.includes(id) && <Check />}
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
              setList(roles.length ? readPins(roles.flatMap((id) => presets[id])) : value)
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
