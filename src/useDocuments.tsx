import type { Action as Shortcut } from './shortcuts'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Bold,
  Italic,
  Code,
  Heading2,
  List,
  ListChecks,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  ImagePlus,
  FilePenLine,
  Download,
  CornerDownRight,
  Plus,
  PencilLine,
  Trash2,
  FoldVertical,
  UnfoldVertical,
} from 'lucide-react'
import { tr } from './i18n'
import { clamp, type Rect, type Point, type Item } from './model'
import { Button } from './Media'
import {
  type Topic,
  maxNote,
  pageWheel,
  noteWidth,
  validTopics,
  updateMindMap,
  moveBranch,
  canAttach,
  removeBranch,
  toggleFormat,
} from './documents'

type Props = {
  selected?: Item
  frame: Rect
  project: string
  replace: (item: Item) => void
  turnPage: (item: Item, page: number) => void
  extract: (item: Item) => void
  download: (item: Item) => void
  notify: (s: string) => void
  undo: (redo: boolean, id: string) => void
}
function Pages({ a, go, extract }: { a: Item; go: (n: number) => void; extract: () => void }) {
  const page = a.page!,
    pages = a.pages!
  return (
    <>
      <Button title={tr('Previous page')} disabled={page === 1} onClick={() => go(page - 1)}>
        <ChevronLeft />
      </Button>
      <input
        key={a.id + '-' + page}
        aria-label={tr('Page number')}
        className="pageNo"
        inputMode="numeric"
        defaultValue={page}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = String(page)
            e.currentTarget.blur()
          }
        }}
        onBlur={(e) => {
          const n = Number(e.currentTarget.value)
          if (Number.isSafeInteger(n) && n > 0) go(clamp(n, 1, pages))
          e.currentTarget.value = String(page)
        }}
      />
      <span className="pageCount">/ {pages}</span>
      <Button title={tr('Next page')} disabled={page === pages} onClick={() => go(page + 1)}>
        <ChevronRight />
      </Button>
      <Button title={tr('Capture page as image')} onClick={extract}>
        <ImagePlus />
      </Button>
    </>
  )
}
export function useDocuments({
  selected: a,
  frame,
  replace,
  turnPage,
  project,
  extract,
  download,
  notify,
  undo,
}: Props) {
  const [session, setSession] = useState<{ id: string; project: string }>()
  const [draft, type] = useState('')
  const [current, select] = useState(0)
  const [editing, rename] = useState<number>()
  const drag = useRef<{ id: string; i: number; start: Point; moving?: boolean; target?: number }>(undefined)
  const [feedback, show] = useState<{ i: number; target?: number; p: Point }>()
  const ghost = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const active = !!a && session?.id === a.id && session.project === project && !a.locked
  const note = active && a.kind === 'markdown'
  const map = active && a.kind === 'mindmap'
  const turn = useMemo(pageWheel, [project, a?.id])
  function go(page: number) {
    if (a?.kind === 'pdf' && !a.locked && !a.asset?.missing) turnPage(a, page)
  }
  function pdfWheel(e: WheelEvent) {
    if (
      a?.kind !== 'pdf' ||
      a.locked ||
      a.asset?.missing ||
      e.ctrlKey ||
      e.metaKey ||
      (e.target as Element).closest<HTMLElement>('.node.pdf.selected')?.dataset.item !== a.id
    )
      return false
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      const step = turn(e)
      if (step) go(clamp(a.page! + step, 1, a.pages!))
    }
    // Keep the canvas still when already on the first or last page.
    return true
  }
  const nodes = a?.topics ?? []
  const index = nodes[current] ? current : 0
  useEffect(() => {
    if (session && !active) setSession(undefined)
  }, [session, active])
  useEffect(() => {
    if (!map) {
      drag.current = undefined
      show(undefined)
    }
  }, [map, project])
  function start(item: Item) {
    if (item.locked) return
    setSession({ id: item.id, project })
    type(item.text ?? '')
    select(0)
    rename(undefined)
  }
  function finish(cancel = false) {
    if (!active) return
    drag.current = undefined
    show(undefined)
    if (!cancel && note && a.text !== draft) replace({ ...a, text: draft })
    if (!cancel && map && editing !== undefined) {
      const field = document.querySelector<HTMLInputElement>('.topicEditor input')
      if (field) save(editing, field.value)
    }
    setSession(undefined)
  }
  function format(mark: string, block = false) {
    const el = input.current!
    const f = toggleFormat(draft, el.selectionStart, el.selectionEnd, mark, block)
    if (f.text.length > maxNote) return notify(tr('Markdown exceeds 2 MB'))
    type(f.text)
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true })
      el.setSelectionRange(f.start, f.end)
    })
  }
  function write(topics: Topic[], item = a) {
    if (!item || !validTopics(topics)) {
      notify(tr('Mind map limit reached'))
      return false
    }
    replace(updateMindMap(item, topics))
    return true
  }
  function save(i: number, value: string) {
    rename(undefined)
    const label = value.trim()
    if (label && nodes[i] && label !== nodes[i].label)
      write(nodes.map((n, j) => (i === j ? { ...n, label } : n)))
  }
  function insert(sibling = false, i = index, item = a) {
    const list = item?.topics
    if (!list?.[i]) return
    const parent = sibling ? list[i].parent : i
    if (parent < 0) return
    const next = list.map((n, i) => (i === parent ? { ...n, folded: false } : n))
    if (write([...next, { parent, label: tr('New topic') }], item)) {
      select(list.length)
      rename(list.length)
    }
  }
  function remove() {
    if (index === 0) return
    select(nodes[index].parent)
    write(removeBranch(nodes, index))
  }
  function toggle(i: number, item = a) {
    if (!item?.topics) return
    select(i)
    write(
      item.topics.map((node, k) => (k === i ? { ...node, folded: !node.folded } : node)),
      item,
    )
  }
  // The board handles touch recognition first. Both mouse and touch then use
  // the same hit targets, so there is no second drawing over the actual map.
  function topic(item: Item, el: Element, startAt?: Point, twice = false) {
    const i = Number(el.closest('[data-topic]')?.getAttribute('data-topic'))
    if (!item.topics?.[i] || el.closest('input')) return false
    if (!map || a.id !== item.id) start(item)
    select(i)
    if (el.closest('[data-add]')) insert(false, i, item)
    else if (el.closest('[data-fold]')) toggle(i, item)
    else if (twice) rename(i)
    else if (i && startAt) drag.current = { id: item.id, i, start: startAt }
    return true
  }
  function moveTopic(p: Point, clientX: number, clientY: number) {
    const d = drag.current
    if (!d) return
    if (!d.moving && Math.hypot(p.x - d.start.x, p.y - d.start.y) < 5) return
    const hit = document.elementFromPoint(clientX, clientY)?.closest('[data-topic]')
    const target = Number(hit?.getAttribute('data-topic'))
    const valid =
      hit?.closest('[data-item]')?.getAttribute('data-item') === d.id && canAttach(nodes, d.i, target)
        ? target
        : undefined
    if (!d.moving || d.target !== valid) show({ i: d.i, target: valid, p })
    d.moving = true
    d.target = valid
    if (ghost.current) ghost.current.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
  }
  function endTopic(cancel: boolean) {
    const d = drag.current
    if (!d) return false
    drag.current = undefined
    show(undefined)
    if (!cancel && map && d.id === a.id && d.target !== undefined) {
      const result = moveBranch(nodes, d.i, d.target)
      if (result && write(result.topics)) select(result.current)
    }
    return true
  }
  function key(e: KeyboardEvent, action?: Shortcut) {
    if (!active || e.isComposing || e.keyCode === 229) return false
    const ctrl = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase()
    if (k === 'escape') {
      e.preventDefault()
      if (!endTopic(true)) finish(note)
      return true
    }
    if (note) {
      if (ctrl && k === 'enter') {
        e.preventDefault()
        finish()
      }
      if (ctrl && (k === 'b' || k === 'i')) {
        e.preventDefault()
        format(k === 'b' ? '**' : '*')
      }
      return true
    }
    if (map && editing === undefined) {
      if (action === 'undo' || action === 'redo') undo(action === 'redo', a.id)
      else if (k === 'tab') insert()
      else if (k === 'enter') insert(true)
      else if (action === 'rename') rename(index)
      else if (action === 'remove') remove()
      else return true
      e.preventDefault()
    }
    return true
  }
  const style = { left: frame.x, top: frame.y, width: frame.w, height: frame.h }
  let overlay: ReactNode, controls: ReactNode
  if (note) {
    overlay = (
      <textarea
        ref={input}
        className="docEditor mdInput"
        aria-label={tr('Edit Markdown')}
        style={{ ...style, fontSize: clamp((frame.w * 16) / noteWidth(a), 14, 30) }}
        autoFocus
        value={draft}
        maxLength={maxNote}
        spellCheck={false}
        onChange={(e) => type(e.target.value)}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      />
    )
    controls = (
      <>
        <Button title={tr('Heading')} onClick={() => format('## ', true)}>
          <Heading2 />
        </Button>
        <Button title={tr('Bold')} onClick={() => format('**')}>
          <Bold />
        </Button>
        <Button title={tr('Italic')} onClick={() => format('*')}>
          <Italic />
        </Button>
        <Button title={tr('Inline code')} onClick={() => format(String.fromCharCode(96))}>
          <Code />
        </Button>
        <Button title={tr('List')} onClick={() => format('- ', true)}>
          <List />
        </Button>
        <Button title={tr('Task list')} onClick={() => format('- [ ] ', true)}>
          <ListChecks />
        </Button>
        <i />
        <Button title={tr('Cancel')} onClick={() => finish(true)}>
          <X />
        </Button>
        <Button title={tr('Apply')} onClick={() => finish()}>
          <Check />
        </Button>
      </>
    )
  } else if (map) {
    const branch = nodes.some((n) => n.parent === index)
    if (feedback)
      overlay = (
        <div
          ref={ghost}
          aria-hidden="true"
          className="topicDrag"
          style={{ left: 14, top: 14, transform: 'translate(' + feedback.p.x + 'px,' + feedback.p.y + 'px)' }}
        >
          {nodes[feedback.i]?.label}
        </div>
      )
    controls =
      editing !== undefined ? (
        <>
          <Button title={tr('Cancel')} onClick={() => rename(undefined)}>
            <X />
          </Button>
          <Button
            title={tr('Apply')}
            onClick={() => document.querySelector<HTMLInputElement>('.topicEditor input')?.blur()}
          >
            <Check />
          </Button>
        </>
      ) : (
        <>
          <Button title={tr('Add child')} onClick={() => insert()}>
            <CornerDownRight />
          </Button>
          <Button title={tr('Add sibling')} disabled={!index} onClick={() => insert(true)}>
            <Plus />
          </Button>
          <Button title={tr('Rename topic')} onClick={() => rename(index)}>
            <PencilLine />
          </Button>
          <Button
            title={nodes[index]?.folded ? tr('Expand branch') : tr('Collapse branch')}
            disabled={!branch}
            onClick={() => toggle(index)}
          >
            {nodes[index]?.folded ? <UnfoldVertical /> : <FoldVertical />}
          </Button>
          <Button title={tr('Delete branch')} disabled={!index} onClick={remove}>
            <Trash2 />
          </Button>
          <i />
          <Button title={tr('Done')} onClick={() => finish()}>
            <Check />
          </Button>
        </>
      )
  } else if (a && !a.locked) {
    if (a.kind === 'markdown')
      controls = (
        <>
          <Button title={tr('Edit Markdown')} onClick={() => start(a)}>
            <FilePenLine />
          </Button>
          <Button title={tr('Save as Markdown')} onClick={() => download(a)}>
            <Download />
          </Button>
        </>
      )
    if (a.kind === 'pdf' && !a.asset?.missing) controls = <Pages a={a} go={go} extract={() => extract(a)} />
  }
  return {
    start,
    pdfWheel,
    topic,
    moveTopic,
    endTopic,
    topicEditor: map
      ? {
          current: index,
          rename,
          editing,
          save,
          cancel: () => rename(undefined),
          moving: feedback?.i,
          drop: feedback?.target,
        }
      : undefined,
    finish,
    active,
    controls,
    overlay,
    key,
    changed: note && draft !== a.text ? { ...a, text: draft } : undefined,
  }
}
