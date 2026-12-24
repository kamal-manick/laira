import { useEffect, useRef } from 'react'
import { AudioLines, RotateCcw, Square, Volume2 } from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { splitThinking } from '../lib/chat'
import type { Message, Stats } from '../types'
import CopyButton from './CopyButton'
import CodeBlock from './CodeBlock'

interface Props {
  messages: Message[]
  generating: boolean
  speakingId: string
  onSpeak: (message: Message) => void
  onRegenerate?: () => void
}

// Defined once: a new object on every render would remount code blocks while streaming.
const MARKDOWN_COMPONENTS: Components = {
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  // Never fetch remote images that a model writes into its reply.
  img: ({ alt }) => <span>[{alt}]</span>,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
}

const formatStats = (s: Stats) =>
  `${s.totalTokens} tokens (${s.promptTokens} in, ${s.replyTokens} out) · ` +
  `${s.tokensPerSecond.toFixed(1)} tok/s · ${s.seconds.toFixed(1)} s`

export default function MessageList({ messages, generating, speakingId, onSpeak, onRegenerate }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const pinned = useRef(true) // follow the stream unless the user scrolls up

  useEffect(() => {
    const box = boxRef.current
    if (box && (pinned.current || messages.at(-2)?.role === 'user')) box.scrollTop = box.scrollHeight
  }, [messages])

  return (
    <div
      className="messages"
      ref={boxRef}
      onScroll={(e) => {
        const el = e.currentTarget
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}
    >
      {messages.map((m, i) => {
        const last = i === messages.length - 1
        const busy = generating && last && m.role === 'assistant'
        const { thinking, answer } = splitThinking(m.text, m.model)
        return (
          <article key={m.id} className={`message ${m.role}`}>
            {m.attachments?.map((a) =>
              a.kind === 'image' ? (
                <img key={a.id} src={a.data} alt={a.name} />
              ) : (
                <audio key={a.id} controls src={`data:audio/wav;base64,${a.data}`} aria-label={a.name}>
                  <AudioLines />
                </audio>
              ),
            )}
            {m.role === 'user' ? (
              m.text && (
                <>
                  <div className="bubble">{m.text}</div>
                  <div className="actions">
                    <CopyButton getText={() => m.text} />
                  </div>
                </>
              )
            ) : (
              <>
                {thinking && (
                  <details className="thinking" open={busy && !answer}>
                    <summary>{busy && !answer ? 'Reasoning…' : 'Reasoning'}</summary>
                    <p>{thinking}</p>
                  </details>
                )}
                <div className="markdown">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
                    {answer}
                  </ReactMarkdown>
                </div>
                {busy && !m.text && <div className="typing">Generating…</div>}
                {m.note && <p className="note">{m.note}</p>}
                {!busy && (
                  <div className="actions">
                    <CopyButton getText={() => answer} />
                    <button onClick={() => onSpeak(m)} title={speakingId === m.id ? 'Stop' : 'Read aloud'}>
                      {speakingId === m.id ? <Square size={14} /> : <Volume2 size={14} />}
                    </button>
                    {last && onRegenerate && (
                      <button onClick={onRegenerate} title="Regenerate">
                        <RotateCcw size={14} />
                      </button>
                    )}
                    <small title="'In' counts only newly processed prompt tokens.">
                      {m.model?.replace(/-MLC.*$/, '')}
                      {m.stats && ` · ${formatStats(m.stats)}`}
                    </small>
                  </div>
                )}
              </>
            )}
          </article>
        )
      })}
    </div>
  )
}
