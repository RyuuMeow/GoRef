import { useEffect, useState } from 'react'
import { FileBox, FileQuestion, FolderSync } from 'lucide-react'
import { tr } from './i18n.ts'
import { type Item, fileFormat } from './model.ts'
import { cachedFilePreview, filePreview } from './filePreview.ts'
import './fileTile.css'

export function FileTile({ a, thumbnail, relink }: { a: Item; thumbnail?: boolean; relink?: () => void }) {
  const missing = !!a.asset?.missing
  const [image, show] = useState(() => cachedFilePreview(a))
  useEffect(() => {
    let live = true
    show(cachedFilePreview(a))
    if (!missing)
      void filePreview(a).then((img) => {
        if (live) show(img)
      })
    return () => {
      live = false
    }
  }, [a.asset?.id, missing])
  const format = fileFormat(a.asset?.name ?? '')?.toUpperCase()
  const label = missing ? tr('Original file missing') : image === null ? tr('No preview available') : ''
  const Icon = missing ? FileQuestion : FileBox
  return (
    <div
      className={'fileTile' + (thumbnail ? ' compact' : '')}
      title={label ? a.name + ' · ' + label : a.name}
    >
      {image && !missing ? (
        <img draggable={false} src={image.src} alt={a.name} />
      ) : (
        <div className="filePlaceholder">
          <Icon aria-hidden />
          {!thumbnail && (
            <>
              <strong>{a.name}</strong>
              <span>{label}</span>
              {missing && relink && (
                <button onClick={relink}>
                  <FolderSync />
                  {tr('Relink')}
                </button>
              )}
            </>
          )}
        </div>
      )}
      <div className="fileBadge" data-format={format}>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 40 Q4 40 6 34 L16 6 Q18 0 24 0 H100 V40 Z" />
        </svg>
        <span>{format}</span>
      </div>
    </div>
  )
}
