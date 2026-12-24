import { useEffect, useState } from 'react'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { deleteModelAllInfoInCache } from '@mlc-ai/web-llm'
import { DEFAULT_MAX_TOKENS, findModel } from '../lib/models'
import { localVoices } from '../lib/media'
import { DEFAULT_SETTINGS } from '../lib/storage'
import type { Settings, Theme } from '../types'

interface Props {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  cached: Set<string>
  activeId: string
  busy: boolean
  onBeforeRemove: (id: string) => Promise<void>
  onRemoved: () => Promise<void>
  onClearChats: () => void
  onClose: () => void
}

export default function SettingsPage(props: Props) {
  const { settings, update, cached, activeId, busy } = props
  const [voices, setVoices] = useState(localVoices)
  const [usage, setUsage] = useState('')
  const [removing, setRemoving] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const refresh = () => setVoices(localVoices())
    speechSynthesis.addEventListener('voiceschanged', refresh)
    return () => speechSynthesis.removeEventListener('voiceschanged', refresh)
  }, [])

  useEffect(() => {
    void navigator.storage?.estimate().then((e) => setUsage(`${((e.usage ?? 0) / 1024 ** 3).toFixed(2)} GB used`))
  }, [cached])

  const remove = async (id: string) => {
    if (!confirm(`Remove ${id} from this device?`)) return
    setRemoving(id)
    setError('')
    try {
      await props.onBeforeRemove(id)
      await deleteModelAllInfoInCache(id)
      await props.onRemoved()
    } catch (err) {
      setError(`Couldn't remove ${id}: ${String(err)}`)
    } finally {
      setRemoving('')
    }
  }

  const setMaxTokens = (id: string, value: number, limit: number) =>
    update({ maxTokens: { ...settings.maxTokens, [id]: Math.min(Math.max(Math.round(value), 16), limit) } })

  return (
    <div className="settings">
      <div className="settings-inner">
        <header>
          <button className="icon" onClick={props.onClose} aria-label="Back to chat">
            <ArrowLeft size={18} />
          </button>
          <h2>Settings</h2>
        </header>

        <section>
          <h3>Appearance</h3>
          <div className="filters">
            {(['system', 'light', 'dark'] as Theme[]).map((t) => (
              <button key={t} className={settings.theme === t ? 'on' : ''} onClick={() => update({ theme: t })}>
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h3>System message</h3>
          <textarea rows={5} value={settings.systemPrompt} onChange={(e) => update({ systemPrompt: e.target.value })} />
          <button className="link" onClick={() => update({ systemPrompt: DEFAULT_SETTINGS.systemPrompt })}>
            Reset to default
          </button>
        </section>

        <section>
          <h3>Voice output</h3>
          {voices.length ? (
            <>
              <select value={settings.voiceURI} onChange={(e) => update({ voiceURI: e.target.value })}>
                <option value="">Default voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>
                ))}
              </select>
              <label className="check">
                <input type="checkbox" checked={settings.autoSpeak} onChange={(e) => update({ autoSpeak: e.target.checked })} />
                Read replies aloud automatically
              </label>
            </>
          ) : (
            <p className="note">No offline voices are installed in this browser.</p>
          )}
        </section>

        <section>
          <h3>Downloaded models</h3>
          <p className="note">{usage}</p>
          {!cached.size && <p className="note">No models downloaded yet.</p>}
          {[...cached].sort().map((id) => {
            const limit = findModel(id)?.contextSize ?? 4096
            return (
              <div className="model-row" key={id}>
                <span>{id}{id === activeId && <span className="badge ready">Loaded</span>}</span>
                <label>
                  Max tokens
                  <input
                    type="number"
                    min={16}
                    max={limit}
                    step={64}
                    key={settings.maxTokens[id]}
                    defaultValue={settings.maxTokens[id] ?? DEFAULT_MAX_TOKENS}
                    onBlur={(e) => setMaxTokens(id, Number(e.target.value) || DEFAULT_MAX_TOKENS, limit)}
                  />
                </label>
                <button className="icon" onClick={() => void remove(id)} disabled={busy || removing !== ''} title="Remove model">
                  <Trash2 size={16} />
                </button>
              </div>
            )
          })}
          {error && <p className="error">{error}</p>}
        </section>

        <section>
          <h3>Chat history</h3>
          <button className="danger" disabled={busy} onClick={() => confirm('Delete all chats?') && props.onClearChats()}>
            Delete all chats
          </button>
        </section>
      </div>
    </div>
  )
}
