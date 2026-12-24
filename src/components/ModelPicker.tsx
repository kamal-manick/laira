import { useEffect, useRef, useState } from 'react'
import { AudioLines, Check, ChevronUp, Download, HardDrive, Image, Search } from 'lucide-react'
import { MODELS, type ModelInfo } from '../lib/models'

interface Props {
  activeId: string
  loadingId: string
  cached: Set<string>
  gpuFeatures: Set<string> | null | undefined
  disabled: boolean
  onSelect: (id: string) => void
}

type Filter = 'all' | 'downloaded' | 'vision' | 'audio' | 'light'

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['downloaded', 'Downloaded'],
  ['light', 'Lightweight'],
  ['vision', 'Vision'],
  ['audio', 'Audio'],
]

export default function ModelPicker({ activeId, loadingId, cached, gpuFeatures, disabled, onSelect }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !rootRef.current?.contains(e.target as Node))
        setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const matches = (m: ModelInfo) =>
    m.id.toLowerCase().includes(query.trim().toLowerCase()) &&
    (filter === 'all' ||
      (filter === 'downloaded' && cached.has(m.id)) ||
      (filter === 'vision' && m.vision) ||
      (filter === 'audio' && m.audio) ||
      (filter === 'light' && m.lowResource))

  // Downloaded models first, otherwise web-llm's own order.
  const list = MODELS.filter(matches).sort((a, b) => Number(cached.has(b.id)) - Number(cached.has(a.id)))
  const label = loadingId || activeId

  return (
    <div className="picker" ref={rootRef}>
      <button type="button" className="chip" onClick={() => setOpen(!open)} disabled={disabled} aria-expanded={open}>
        <span>{label ? label.replace(/-MLC.*$/, '') : 'Select a model'}</span>
        <ChevronUp size={14} />
      </button>

      {open && (
        <div className="picker-panel">
          <label className="search">
            <Search size={15} />
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search models" />
          </label>
          <div className="filters">
            {FILTERS.map(([value, text]) => (
              <button type="button" key={value} className={filter === value ? 'on' : ''} onClick={() => setFilter(value)}>
                {text}
              </button>
            ))}
          </div>
          <ul>
            {list.map((m) => {
              const missing = gpuFeatures ? m.requiredFeatures.filter((f) => !gpuFeatures.has(f)) : []
              const isCached = cached.has(m.id)
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    disabled={missing.length > 0}
                    onClick={() => {
                      setOpen(false)
                      if (m.id !== activeId) onSelect(m.id)
                    }}
                  >
                    <span className="model-name">
                      {m.id}
                      <small>
                        {m.vramGB && `~${m.vramGB.toFixed(1)} GB VRAM`}
                        {m.vision && <Image size={12} aria-label="Vision" />}
                        {m.audio && <AudioLines size={12} aria-label="Audio" />}
                        {missing.length > 0 && ` · GPU lacks ${missing.join(', ')}`}
                      </small>
                    </span>
                    {m.id === activeId ? (
                      <span className="badge ready"><Check size={12} /> Loaded</span>
                    ) : isCached ? (
                      <span className="badge ready"><HardDrive size={12} /> Downloaded</span>
                    ) : (
                      <span className="badge"><Download size={12} /> Download</span>
                    )}
                  </button>
                </li>
              )
            })}
            {!list.length && <li className="empty">No models match.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}
