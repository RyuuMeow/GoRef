import { memo, type RefObject } from 'react'
import { tr } from './i18n.ts'
import { textScale, type Item } from './model.ts'
import { uncrop } from './crop.ts'
import { CropView } from './CropView.tsx'
import { InlineName } from './InlineName.tsx'
import { BoxFace, Content } from './Media.tsx'

export type NodeActions = {
  notify: (message: string) => void
  relink: (id: string) => void
  doubleClick: (a: Item) => void
  finishName: (name?: string) => void
  selectAudio: (a: Item, alternate: boolean) => void
  trim: (id: string, trim: Item['trim']) => void
  recolor: (a: Item, index: number, anchor: HTMLElement) => void
}

type Props = {
  a: Item
  zoom: number
  named: boolean
  selected: boolean
  background: boolean
  editing: boolean
  target: boolean
  contents?: Item[]
  renaming: boolean
  editable: boolean
  selectTool: boolean
  alt: boolean
  live: boolean
  nearby: boolean
  language: string
  actions: RefObject<NodeActions>
}

// Panning moves the parent plane. Static items can reuse their DOM and
// content while the pointer handlers read the current board and selection.
export const CanvasNode = memo(function CanvasNode({
  a,
  zoom,
  named,
  selected,
  background,
  editing,
  target,
  contents,
  renaming,
  editable,
  selectTool,
  alt,
  live,
  nearby,
  actions,
}: Props) {
  const scaled = ['text', 'ink', 'shape', 'box'].includes(a.kind)
  const scale = a.kind === 'box' ? a.w / 200 : textScale(a)
  return (
    <div
      data-item={background ? undefined : a.id}
      aria-label={background ? undefined : a.name}
      aria-hidden={background || undefined}
      onPointerDownCapture={
        a.kind === 'audio'
          ? (e) => {
              if (e.button === 0 && (e.target as HTMLElement).closest('.waveform,input,button'))
                actions.current.selectAudio(a, e.altKey)
            }
          : undefined
      }
      className={
        (background ? 'backgroundMedia ' : 'node ') +
        a.kind +
        (named ? ' named' : '') +
        (selected ? ' selected' : '') +
        (editing ? ' canvasEditing' : '') +
        (target ? ' dest' : '') +
        (a.crop ? ' cropped' : '') +
        (a.flip ? ' flip' : '') +
        (a.locked ? ' locked' : '')
      }
      style={{
        left: a.x * zoom,
        top: a.y * zoom,
        width: scaled ? (a.kind === 'box' ? 200 : a.w / scale) : a.w * zoom,
        height: scaled ? (a.kind === 'box' ? 132 : a.h / scale) : a.h * zoom,
        transform: scaled ? 'scale(' + zoom * scale + ')' : undefined,
        transformOrigin: scaled ? '0 0' : undefined,
      }}
      onDoubleClick={(e) => {
        if (selectTool && !e.altKey && !(e.target as HTMLElement).closest('button,input,.seek,.waveform'))
          actions.current.doubleClick(a)
      }}
    >
      <CropView crop={a.kind === 'video' ? undefined : a.crop}>
        {a.kind === 'box' ? (
          <BoxFace a={a} contents={contents ?? []} target={target}>
            {renaming ? (
              <InlineName
                label={tr('Asset name')}
                name={a.name}
                done={(name) => actions.current.finishName(name)}
              />
            ) : undefined}
          </BoxFace>
        ) : (
          <Content
            zoom={zoom}
            nearby={nearby}
            audioEdit={
              a.kind === 'audio' && selectTool && editable
                ? { alt, change: (trim) => actions.current.trim(a.id, trim) }
                : undefined
            }
            live={live}
            a={a.crop && (a.kind === 'shape' || a.kind === 'ink') ? uncrop(a) : a}
            notify={(s) => actions.current.notify(s)}
            relink={editable ? () => actions.current.relink(a.id) : undefined}
            recolor={selectTool && editable ? (i, el) => actions.current.recolor(a, i, el) : undefined}
          />
        )}
      </CropView>
    </div>
  )
})
