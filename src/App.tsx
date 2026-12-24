import { useCallback, useEffect, useRef, useState } from 'react'
import { PanelLeft } from 'lucide-react'
import Composer from './components/Composer'
import MessageList from './components/MessageList'
import ModelPicker from './components/ModelPicker'
import SettingsPage from './components/SettingsPage'
import Sidebar from './components/Sidebar'
import { useEngine } from './hooks'
import { splitThinking, toRequest } from './lib/chat'
import { speak, stopSpeaking } from './lib/media'
import { DEFAULT_MAX_TOKENS, findModel } from './lib/models'
import { clearChats, listChats, loadSettings, putChat, removeChat, saveSettings } from './lib/storage'
import type { Attachment, Chat, Message, Settings } from './types'
import './App.css'

export default function App() {
  const { engineRef, state, cached, gpuFeatures, load, unload, refreshCache } = useEngine()
  const [settings, setSettings] = useState(loadSettings)
  const [chats, setChats] = useState<Chat[]>([])
  const [activeId, setActiveId] = useState('')
  const [generating, setGenerating] = useState(false)
  const [speakingId, setSpeakingId] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 720)
  const [storageError, setStorageError] = useState('')
  const chatsRef = useRef<Chat[]>([])
  const busyRef = useRef(false)
  const stopRef = useRef(false)

  const modelId = state.phase === 'ready' ? state.id : ''
  const model = findModel(modelId)
  const activeChat = chats.find((c) => c.id === activeId)

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])

  useEffect(() => {
    saveSettings(settings)
    if (settings.theme === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = settings.theme
  }, [settings])

  const storageFailed = (err: unknown) => setStorageError(`Chat history couldn't be saved: ${String(err)}`)

  useEffect(() => {
    listChats().then((saved) => {
      // Keep anything created while the database was opening.
      chatsRef.current = [...chatsRef.current, ...saved.filter((s) => !chatsRef.current.some((c) => c.id === s.id))]
      setChats(chatsRef.current)
    }, storageFailed)
  }, [])

  const selectModel = useCallback(
    (id: string) => {
      update({ lastModel: id })
      void load(id)
    },
    [load, update],
  )

  // Reload the last model on startup, but only if it needs no download.
  const autoLoaded = useRef(false)
  useEffect(() => {
    if (!autoLoaded.current && state.phase === 'idle' && cached.has(settings.lastModel)) {
      autoLoaded.current = true
      void load(settings.lastModel)
    }
  }, [cached, settings.lastModel, state.phase, load])

  const commit = (next: Chat[]) => {
    chatsRef.current = next
    setChats(next)
  }

  const patchChat = (id: string, change: (chat: Chat) => Chat) =>
    commit(chatsRef.current.map((c) => (c.id === id ? change(c) : c)))

  const persist = (id: string) => {
    const chat = chatsRef.current.find((c) => c.id === id)
    if (chat) putChat(chat).catch(storageFailed)
  }

  const toggleSpeech = (m: Message) => {
    stopSpeaking()
    if (speakingId === m.id) return setSpeakingId('')
    const done = () => setSpeakingId((current) => (current === m.id ? '' : current))
    setSpeakingId(speak(splitThinking(m.text).answer, settings.voiceURI, done) ? m.id : '')
  }

  /** Streams a reply to `history` (which ends with a user message) into the given chat. */
  const generate = async (chatId: string, history: Message[]) => {
    const engine = engineRef.current
    if (!engine || !model) return
    busyRef.current = true
    stopRef.current = false
    setGenerating(true)
    stopSpeaking()

    const reply: Message = { id: crypto.randomUUID(), role: 'assistant', text: '', model: model.id }
    const setReply = (patch: Partial<Message>) => {
      Object.assign(reply, patch)
      patchChat(chatId, (c) => ({ ...c, updatedAt: Date.now(), messages: [...history, { ...reply }] }))
    }
    setReply({})
    persist(chatId)

    let turns = history
    try {
      for (;;) {
        try {
          const chunks = await engine.chat.completions.create({
            messages: toRequest(turns, settings.systemPrompt, model),
            stream: true,
            temperature: 0.7,
            max_tokens: settings.maxTokens[model.id] ?? DEFAULT_MAX_TOKENS,
          })
          for await (const chunk of chunks) {
            const choice = chunk.choices[0]
            if (choice?.delta?.content) setReply({ text: reply.text + choice.delta.content })
            if (choice?.finish_reason === 'length') setReply({ note: 'Stopped at the token limit.' })
          }
          break
        } catch (err) {
          // Long chats overflow the context window: drop the oldest turn and retry.
          const nextTurn = turns.findIndex((m, i) => i > 0 && m.role === 'user')
          if (!/context window/i.test(String(err)) || nextTurn < 0 || reply.text || stopRef.current) throw err
          turns = turns.slice(nextTurn)
        }
      }
      if (settings.autoSpeak && !stopRef.current) {
        const done = () => setSpeakingId((current) => (current === reply.id ? '' : current))
        if (speak(splitThinking(reply.text).answer, settings.voiceURI, done)) setSpeakingId(reply.id)
      }
    } catch (err) {
      setReply({ note: `Error: ${String(err)}` })
    } finally {
      persist(chatId)
      busyRef.current = false
      setGenerating(false)
    }
  }

  const send = (text: string, attachments: Attachment[]) => {
    if (busyRef.current) return
    const userMessage: Message = { id: crypto.randomUUID(), role: 'user', text, attachments }
    let chat = chatsRef.current.find((c) => c.id === activeId)
    if (!chat) {
      const title = text.slice(0, 40) || attachments[0]?.name || 'New chat'
      chat = { id: crypto.randomUUID(), title, createdAt: Date.now(), updatedAt: Date.now(), messages: [] }
      commit([chat, ...chatsRef.current])
      setActiveId(chat.id)
    }
    void generate(chat.id, [...chat.messages, userMessage])
  }

  const stop = () => {
    stopRef.current = true
    void engineRef.current?.interruptGenerate()
  }

  const openChat = (id: string) => {
    stopSpeaking()
    setSpeakingId('')
    setActiveId(id)
    setShowSettings(false)
    if (window.innerWidth <= 720) setSidebarOpen(false)
  }

  const deleteChat = (id: string) => {
    if (generating && id === activeId) stop()
    commit(chatsRef.current.filter((c) => c.id !== id))
    removeChat(id).catch(storageFailed)
    if (id === activeId) setActiveId('')
  }

  const picker = (
    <ModelPicker
      activeId={modelId}
      loadingId={state.phase === 'loading' ? state.id : ''}
      cached={cached}
      gpuFeatures={gpuFeatures}
      disabled={generating || gpuFeatures === null}
      onSelect={selectModel}
    />
  )

  return (
    <div className="app">
      {sidebarOpen && (
        <Sidebar
          chats={chats}
          activeId={activeId}
          onNew={() => openChat('')}
          onOpen={openChat}
          onDelete={deleteChat}
          onSettings={() => setShowSettings(true)}
        />
      )}

      <main>
        <button className="icon toggle" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle sidebar">
          <PanelLeft size={18} />
        </button>

        {showSettings ? (
          <SettingsPage
            settings={settings}
            update={update}
            cached={cached}
            activeId={modelId}
            busy={generating || state.phase === 'loading'}
            onBeforeRemove={async (id) => {
              if (id === modelId) await unload()
            }}
            onRemoved={refreshCache}
            onClearChats={() => {
              commit([])
              setActiveId('')
              clearChats().catch(storageFailed)
            }}
            onClose={() => setShowSettings(false)}
          />
        ) : (
          <div className={`chat ${activeChat ? '' : 'blank'}`}>
            {activeChat ? (
              <MessageList
                key={activeChat.id}
                messages={activeChat.messages}
                generating={generating}
                speakingId={speakingId}
                onSpeak={toggleSpeech}
                onRegenerate={
                  model && !generating
                    ? () => void generate(activeChat.id, activeChat.messages.slice(0, -1))
                    : undefined
                }
              />
            ) : (
              <div className="welcome">
                <h2>How can I help?</h2>
                <p>Models run on your own GPU. Your chats stay on this device.</p>
              </div>
            )}

            <div className="dock">
              {gpuFeatures === null && <p className="error">WebGPU is not available in this browser.</p>}
              {storageError && <p className="error">{storageError}</p>}
              {state.phase === 'error' && <p className="error">{state.message}</p>}
              {state.phase === 'loading' && (
                <div className="progress">
                  <progress value={state.progress} max={1} />
                  <span>{state.text}</span>
                  <button className="link" onClick={() => void unload()}>Cancel</button>
                </div>
              )}
              <Composer
                model={model}
                ready={!!model}
                generating={generating}
                picker={picker}
                onSend={send}
                onStop={stop}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
