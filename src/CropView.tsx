import type { ReactNode } from 'react'
import { cropStyle } from './crop.ts'
import type { Rect } from './model.ts'

export function CropView({ crop, children }: { crop?: Rect; children: ReactNode }) {
  if (!crop) return children
  return (
    <div className="cropWindow">
      <div className="cropSource" style={cropStyle(crop)}>
        {children}
      </div>
    </div>
  )
}
export function cropCursor(edge: string) {
  return (
    (edge.length === 1
      ? 'ns'.includes(edge)
        ? 'ns'
        : 'ew'
      : edge === 'nw' || edge === 'se'
        ? 'nwse'
        : 'nesw') + '-resize'
  )
}
export function CropEdges({ r, id }: { r: Rect; id: string }) {
  return (
    <div className="cropEdges" data-crop-item={id} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
      {['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map((edge) => (
        <span key={edge} data-edge={edge} style={{ cursor: cropCursor(edge) }} />
      ))}
    </div>
  )
}
