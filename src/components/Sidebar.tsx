import { MessageSquarePlus, Settings as SettingsIcon, Trash2 } from 'lucide-react'
import type { Chat } from '../types'

interface Props {
  chats: Chat[]
  activeId: string
  onNew: () => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onSettings: () => void
}

export default function Sidebar({ chats, activeId, onNew, onOpen, onDelete, onSettings }: Props) {
  return (
    <aside className="sidebar">
      <h1>LAIRA</h1>
      <button className="side-btn" onClick={onNew}>
        <MessageSquarePlus size={16} /> New chat
      </button>
      <nav>
        {chats.map((c) => (
          <div key={c.id} className={`chat-item ${c.id === activeId ? 'on' : ''}`}>
            <button onClick={() => onOpen(c.id)}>{c.title}</button>
            <button onClick={() => confirm(`Delete "${c.title}"?`) && onDelete(c.id)} aria-label="Delete chat">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </nav>
      <button className="side-btn" onClick={onSettings}>
        <SettingsIcon size={16} /> Settings
      </button>
    </aside>
  )
}
