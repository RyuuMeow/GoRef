import { tr } from '../i18n.ts'
import { useState, useRef } from 'react'
import { source } from '../storage'
import type { Item } from '../model'

type Props = { a: Item; apply: (a: Item) => void }
export function AudioEditor({ a, apply }: Props) {
  const duration = a.duration ?? 0
  const [cut, set] = useState(a.trim ?? { start: 0, end: duration })
  const ref = useRef<HTMLAudioElement>(null)
  return (
    <div className="editor">
      <audio
        controls
        src={source(a)}
        ref={ref}
        onPlay={(e) => {
          const el = e.currentTarget
          if (el.currentTime < cut.start || el.currentTime >= cut.end) el.currentTime = cut.start
        }}
        onTimeUpdate={(e) => {
          if (e.currentTarget.currentTime >= cut.end) e.currentTarget.pause()
        }}
      />
      {(['start', 'end'] as const).map((k) => (
        <label key={k}>
          {k === 'start' ? tr('Start') : tr('End')}　{cut[k].toFixed(2)} {tr('s')}
          <input
            type="range"
            min={k === 'start' ? 0 : cut.start + 0.01}
            max={k === 'start' ? cut.end - 0.01 : duration}
            value={cut[k]}
            step={0.01}
            onChange={(e) => {
              const v = +e.target.value
              set({ ...cut, [k]: v })
              if (k === 'start') ref.current!.currentTime = v
            }}
          />
        </label>
      ))}
      <div className="row">
        <button onClick={() => set({ start: 0, end: duration })}>{tr('Restore full clip')}</button>
        <button
          className="primary"
          onClick={() =>
            apply({
              ...a,
              trim: cut.start === 0 && cut.end === duration ? undefined : cut,
            })
          }
        >
          {tr('Apply')}
        </button>
      </div>
    </div>
  )
}
