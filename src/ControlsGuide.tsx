import { useState, type ReactNode } from 'react'
import { Box, Hand, Keyboard, Pipette } from 'lucide-react'
import { tr } from './i18n'
import { webBuild } from './platform'
import './controlsGuide.css'

type Motion = 'tap' | 'hold' | 'move' | 'pan' | 'marquee' | 'pinch' | 'twice' | 'crop' | 'rotate' | 'exit'

const starts: Partial<Record<Motion, number>> = { move: 19, pan: 19, marquee: 17, crop: 42, exit: 46 }

function Gesture({
  motion,
  fingers = 1,
  children,
}: {
  motion: Motion
  fingers?: number
  children: ReactNode
}) {
  const x = starts[motion] ?? (motion === 'twice' ? 23 : 32)
  const y = motion === 'marquee' ? 9 : motion === 'rotate' ? 23 : 17
  return (
    <div className="gesture">
      <svg
        viewBox="0 0 64 34"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {motion === 'tap' && <circle cx={x} cy={y} r="11" opacity=".5" />}
        {motion === 'hold' && (
          <>
            <circle cx={x} cy={y} r="11" strokeDasharray="2 3" />
            <path d="M32 6a11 11 0 0 1 11 11" strokeWidth="2.6" />
          </>
        )}
        {motion === 'move' && <rect x="7" y="6" width="24" height="22" rx="3" opacity=".6" />}
        {(motion === 'pan' || motion === 'move') && <path d="M29 17H55m-5 -5 5 5-5 5" />}
        {motion === 'marquee' && (
          <>
            <rect x="17" y="9" width="34" height="19" rx="1" strokeDasharray="3 3" />
            <path d="M25 13l17 9-6 1m6-1-2-6" />
          </>
        )}
        {motion === 'pinch' && <path d="M16 17H5l5 -5m-5 5 5 5M48 17h11l-5 -5m5 5-5 5" />}
        {motion === 'twice' && (
          <text x="45" y="21" stroke="none" fill="currentColor" fontSize="12" fontWeight="600">
            ×2
          </text>
        )}
        {motion === 'crop' && <path d="M8 6h34v22H8zM31 12l-5 5 5 5m-5-5h9M49 17h10l-4-4m4 4-4 4" />}
        {motion === 'rotate' && <path d="M12 17C8 2 56 2 52 17m-5-4 5 4 4-6" />}
        {motion === 'exit' && <rect x="7" y="6" width="25" height="22" rx="3" opacity=".6" />}
        {Array.from({ length: fingers }, (_, i) => (
          <circle
            key={i}
            cx={x + (i - (fingers - 1) / 2) * 13}
            cy={y}
            r="4.7"
            fill="currentColor"
            fillOpacity=".22"
          />
        ))}
      </svg>
      <span>{children}</span>
    </div>
  )
}

function Gestures() {
  return (
    <div className="gestures">
      <Gesture motion="tap">{tr('Tap to select')}</Gesture>
      <Gesture motion="hold">{tr('Hold to open the menu')}</Gesture>
      <Gesture motion="move">{tr('Drag a selected item to move it')}</Gesture>
      <Gesture motion="pan">{tr('Drag empty space or an unselected item to pan')}</Gesture>
      <Gesture motion="marquee">{tr('Double-tap and drag on the second tap to select an area')}</Gesture>
      <Gesture motion="pinch" fingers={2}>
        {tr('Pan with two fingers or pinch to zoom')}
      </Gesture>
      <Gesture motion="twice" fingers={2}>
        {tr('Double-tap with two fingers to undo')}
      </Gesture>
      <Gesture motion="twice" fingers={3}>
        {tr('Double-tap with three fingers to redo')}
      </Gesture>
      <Gesture motion="crop">
        {tr('Hold an item, choose Crop and drag the edges. Tap outside to apply.')}
      </Gesture>
      <h4>
        <Pipette />
        {tr('Eyedropper')}
      </h4>
      <Gesture motion="hold">{tr('Click to pin a color. Hold and drag to preview.')}</Gesture>
      <Gesture motion="move">{tr('Tap a value to select the pin and copy. Drag to move the pin.')}</Gesture>
      <h4>
        <Box />
        {tr('Select a model and tap the cube for 3D mode')}
      </h4>
      <Gesture motion="rotate">{tr('Drag with one finger to rotate the model')}</Gesture>
      <Gesture motion="pinch" fingers={2}>
        {tr('Pan with two fingers or pinch to zoom')}
      </Gesture>
      <Gesture motion="rotate" fingers={3}>
        {tr('Drag with three fingers to rotate the light')}
      </Gesture>
      <Gesture motion="exit">{tr('Tap outside the model to exit')}</Gesture>
    </div>
  )
}

export function ControlsGuide({ children }: { children: ReactNode }) {
  const [touch, setTouch] = useState(() => webBuild && navigator.maxTouchPoints > 0)
  const keys = (
    <>
      <Keyboard />
      {tr('Keyboard & mouse')}
    </>
  )
  const gestures = (
    <>
      <Hand />
      {webBuild ? tr('Touch gestures') : tr('Touch gestures on the web')}
    </>
  )
  return (
    <div className="controlsGuide" data-touch={touch}>
      <div className="guideSwitch">
        <button aria-pressed={!touch} onClick={() => setTouch(false)}>
          {keys}
        </button>
        <button aria-pressed={touch} onClick={() => setTouch(true)}>
          {gestures}
        </button>
      </div>
      <section>
        <h3>{keys}</h3>
        {children}
      </section>
      <section>
        <h3>{gestures}</h3>
        <Gestures />
      </section>
    </div>
  )
}
