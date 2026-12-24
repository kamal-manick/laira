import type { Chat, Settings } from '../types'

// Both stores live inside the browser profile. With Start_Laira.cmd that profile is
// %LOCALAPPDATA%\LAIRA-Profile, so chats stay in the user's local app data.

const SETTINGS_KEY = 'laira.settings'

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  systemPrompt: 'You are a helpful, concise AI assistant.',
  maxTokens: {},
  lastModel: '',
  voiceURI: '',
  autoSpeak: false,
}

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Storage blocked or full: settings then last only for this session.
  }
}

let dbPromise: Promise<IDBDatabase> | undefined

function openDb() {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('laira', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('chats', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('chats', mode)
    const req = op(tx.objectStore('chats'))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export async function listChats(): Promise<Chat[]> {
  const chats = await run<Chat[]>('readonly', (s) => s.getAll())
  return chats.sort((a, b) => b.updatedAt - a.updatedAt)
}

export const putChat = (chat: Chat) => run('readwrite', (s) => s.put(chat))
export const removeChat = (id: string) => run('readwrite', (s) => s.delete(id))
export const clearChats = () => run('readwrite', (s) => s.clear())
