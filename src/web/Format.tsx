import { useState } from 'react'
import type { Item, Pattern } from '../model'
type EditorProps = { a: Item; apply: (a: Item) => void }

export function LineStyle({ value, change }: { value?: Pattern; change: (p: Pattern) => void }) {
  return (
    <div className="row">
      {(['solid', 'dashed', 'dotted'] as const).map((k, i) => (
        <button key={k} aria-pressed={k === (value ?? 'solid')} onClick={() => change(k)}>
          {['實線', '虛線', '點線'][i]}
        </button>
      ))}
    </div>
  )
}
export function Properties({ a, apply }: EditorProps) {
  const [v, set] = useState(a)
  const line = ['shape', 'ink'].includes(a.kind)
  return (
    <div className="editor">
      <label>
        名稱
        <input
          className="field"
          aria-label="素材名稱"
          maxLength={128}
          value={v.name}
          onChange={(e) => set({ ...v, name: e.target.value })}
        />
      </label>
      <label>
        標籤
        <input
          className="field"
          aria-label="標籤"
          placeholder="以逗號分隔"
          defaultValue={v.tags?.join(', ')}
          onChange={(e) =>
            set({
              ...v,
              tags: [
                ...new Set(
                  e.target.value
                    .split(/[,，]/)
                    .map((t) => t.trim())
                    .filter(Boolean),
                ),
              ],
            })
          }
        />
      </label>
      {(line || a.kind === 'box') && (
        <div className="row">
          <input
            type="color"
            aria-label="物件顏色"
            value={v.color ?? '#94efd1'}
            onChange={(e) => set({ ...v, color: e.target.value })}
          />
          {line && (
            <>
              <input
                type="range"
                aria-label="線寬"
                min={0.25}
                step={0.25}
                max={Math.max(32, a.weight ?? 1)}
                value={v.weight}
                onChange={(e) => set({ ...v, weight: +e.target.value })}
              />
              {Number(v.weight?.toFixed(2))}px
            </>
          )}
        </div>
      )}
      {line && <LineStyle value={v.pattern} change={(pattern) => set({ ...v, pattern })} />}
      <button
        className="primary"
        disabled={!v.name.trim()}
        onClick={() => apply({ ...v, name: v.name.trim() })}
      >
        套用
      </button>
    </div>
  )
}
