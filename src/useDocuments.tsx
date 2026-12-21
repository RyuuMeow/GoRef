import { useEffect, useRef, useState, type ReactNode } from 'react'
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
  Network,
  CornerDownRight,
  Plus,
  PencilLine,
  Trash2,
  FoldVertical,
  UnfoldVertical,
} from 'lucide-react'
import { tr } from './i18n'
import { clamp, type Rect, type Item } from './model'
import { Button } from './Media'
import { MindMap } from './DocumentTile'
import { type Topic, maxNote, validTopics, removeBranch, toggleFormat } from './documents'

type Props = {
  selected?: Item
  frame: Rect
  project: string
  replace: (item: Item) => void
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
  const input = useRef<HTMLTextAreaElement>(null)
  const active = !!a && session?.id === a.id && session.project === project && !a.locked
  const note = active && a.kind === 'markdown'
  const map = active && a.kind === 'mindmap'
  const nodes = a?.topics ?? []
  const index = nodes[current] ? current : 0
  useEffect(() => {
    if (session && !active) setSession(undefined)
  }, [session, active])
  function start(item: Item) {
    if (item.locked) return
    setSession({ id: item.id, project })
    type(item.text ?? '')
    select(0)
    rename(undefined)
  }
  function finish(cancel = false) {
    if (!active) return
    if (!cancel && note && a.text !== draft) replace({ ...a, text: draft })
    if (!cancel && map && editing !== undefined) {
      const field = document.querySelector<HTMLInputElement>('.docEditor input')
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
  function write(topics: Topic[]) {
    if (!a || !validTopics(topics)) {
      notify(tr('Mind map limit reached'))
      return false
    }
    replace({ ...a, topics })
    return true
  }
  function save(i: number, value: string) {
    rename(undefined)
    const label = value.trim()
    if (label && nodes[i] && label !== nodes[i].label)
      write(nodes.map((n, j) => (i === j ? { ...n, label } : n)))
  }
  function insert(sibling = false) {
    const parent = sibling ? nodes[index].parent : index
    if (parent < 0) return
    const next = nodes.map((n, i) => (i === parent ? { ...n, folded: false } : n))
    if (write([...next, { parent, label: tr('New topic') }])) {
      select(nodes.length)
      rename(nodes.length)
    }
  }
  function remove() {
    if (index === 0) return
    select(nodes[index].parent)
    write(removeBranch(nodes, index))
  }
  function toggle(i: number) {
    select(i)
    write(nodes.map((node, k) => (k === i ? { ...node, folded: !node.folded } : node)))
  }
  function key(e: KeyboardEvent) {
    if (!active || e.isComposing || e.keyCode === 229) return false
    const ctrl = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase()
    if (ctrl && k === 's') return false
    if (k === 'escape') {
      e.preventDefault()
      finish(note)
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
      if (ctrl && ['z', 'y'].includes(k)) undo(k === 'y' || e.shiftKey, a.id)
      else if (k === 'tab') insert()
      else if (k === 'enter') insert(true)
      else if (k === 'f2') rename(index)
      else if (k === 'delete' || k === 'backspace') remove()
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
        style={{ ...style, fontSize: clamp(frame.w / 28, 14, 30) }}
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
    overlay = (
      <div
        className="docEditor"
        style={style}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <MindMap
          nodes={nodes}
          current={index}
          select={select}
          rename={rename}
          editing={editing}
          toggle={toggle}
          save={save}
          cancel={() => rename(undefined)}
        />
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
            onClick={() => document.querySelector<HTMLInputElement>('.docEditor input')?.blur()}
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
    if (a.kind === 'mindmap')
      controls = (
        <Button title={tr('Edit mind map')} onClick={() => start(a)}>
          <Network />
        </Button>
      )
    if (a.kind === 'pdf' && !a.asset?.missing)
      controls = (
        <Pages
          a={a}
          go={(page) => {
            if (page !== a.page) replace({ ...a, page })
          }}
          extract={() => extract(a)}
        />
      )
  }
  return {
    start,
    finish,
    active,
    controls,
    overlay,
    key,
    changed: note && draft !== a.text ? { ...a, text: draft } : undefined,
  }
}
