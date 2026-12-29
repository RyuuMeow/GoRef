import { memo, type RefObject } from 'react'
import { tr } from './i18n.ts'
import type { Item } from './model.ts'
import { uncrop } from './crop.ts'
import { CropView } from './CropView.tsx'
import { InlineName } from './InlineName.tsx'
import { MindMap, type MapProps } from './DocumentTile'
import { BoxFace, Content } from './Media.tsx'
import { PinInfo } from './ColorSampler'
import type { ColorFormat, PinLabel } from './paint'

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
  pinLabel?: PinLabel
  pinFormats?: ColorFormat[]
  topicEditor?: Omit<MapProps, 'nodes'>
  zoom: number
  named: boolean
  selected: boolean
  background: boolean
  editing: boolean
  target: boolean
  expanded: boolean
  layer?: number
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
  pinLabel,
  pinFormats,
  topicEditor,
  zoom,
  named,
  selected,
  background,
  editing,
  target,
  expanded,
  layer,
  contents,
  renaming,
  editable,
  selectTool,
  alt,
  live,
  nearby,
  actions,
}: Props) {
  const box = pinLabel ?? a
  const scaled = a.kind === 'ink' || a.kind === 'shape'
  return (
    <div
      data-item={background ? undefined : a.id}
      data-parent={a.parent}
      aria-expanded={a.kind === 'box' ? expanded : undefined}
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
        zIndex: layer,
        left: box.x * zoom,
        top: box.y * zoom,
        // A perfectly horizontal/vertical line has a 0.01-unit extent.
        // Blink rounds that down to zero and drops the entire SVG viewport.
        width: scaled ? Math.max(1, a.w) : box.w * zoom,
        height: scaled ? Math.max(1, a.h) : box.h * zoom,
        transform: scaled ? 'scale(' + zoom + ')' : undefined,
        transformOrigin: scaled ? '0 0' : undefined,
      }}
      onDoubleClick={(e) => {
        if (selectTool && !e.altKey && !(e.target as HTMLElement).closest('button,input,.seek,.waveform'))
          actions.current.doubleClick(a)
      }}
    >
      <CropView crop={a.kind === 'video' ? undefined : a.crop}>
        {pinLabel ? null : a.kind === 'box' ? (
          <BoxFace a={a} expanded={expanded} zoom={zoom} contents={contents ?? []} target={target}>
            {renaming ? (
              <InlineName
                label={tr('Asset name')}
                name={a.name}
                done={(name) => actions.current.finishName(name)}
              />
            ) : undefined}
          </BoxFace>
        ) : a.kind === 'mindmap' ? (
          <MindMap nodes={a.topics!} {...topicEditor} />
        ) : (
          <Content
            zoom={zoom}
            nearby={nearby}
            selected={selected}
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
      {pinLabel && pinFormats && a.palette && (
        <PinInfo a={a} card={pinLabel} zoom={zoom} formats={pinFormats} notify={actions.current.notify} />
      )}
    </div>
  )
})
