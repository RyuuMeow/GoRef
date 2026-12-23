import { tr } from '../i18n.ts'
import { useState } from 'react'
import type { Item, Pattern } from '../model'
type EditorProps = { a: Item; apply: (a: Item) => void }

export function LineStyle({ value, change }: { value?: Pattern; change: (p: Pattern) => void }) {
  return (
    <div className="row">
      {(['solid', 'dashed', 'dotted'] as const).map((k, i) => (
        <button key={k} aria-pressed={k === (value ?? 'solid')} onClick={() => change(k)}>
          {[tr('Solid'), tr('Dashed'), tr('Dotted')][i]}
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
        {tr('Name')}
        <input
          className="field"
          aria-label={tr('Asset name')}
          maxLength={128}
          value={v.name}
          onChange={(e) => set({ ...v, name: e.target.value })}
        />
      </label>
      <label>
        {tr('Tags')}
        <input
          className="field"
          aria-label={tr('Tags')}
          placeholder={tr('Separate with commas')}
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
            aria-label={tr('Object color')}
            value={v.color ?? '#94efd1'}
            onChange={(e) => set({ ...v, color: e.target.value })}
          />
          {line && (
            <>
              <input
                type="range"
                aria-label={tr('Line width')}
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
        {tr('Apply')}
      </button>
    </div>
  )
}
