import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Brain,
  ChevronDown,
  CodeXml,
  Download,
  Ellipsis,
  FileText,
  House,
  Lightbulb,
  Mail,
  MessageCircleDashed,
  Moon,
  PanelLeft,
  PenLine,
  Plus,
  Search,
  Settings2,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { context, providers, requestChat, type Chat, type Connection, type Message } from './chat'
import { initialHome, letterRequest } from './continuity'
import { Settings } from './Settings'
import { HomePanel } from './HomePanel'
import { Composer } from './Composer'
import { Reply } from './Reply'
import { Wave } from './Wave'
import './style.css'
import { Gemma } from './Gemma'
import { MemoryPanel } from './MemoryPanel'
import { remember, withMemory } from './memory'
import { android, device, nativeChat } from './native'

const ideas = [
  { icon: Lightbulb, label: 'Brainstorm', prompt: 'Let’s brainstorm a few ideas for ' },
  { icon: PenLine, label: 'Write', prompt: 'Let’s write a short piece together about ' },
  { icon: CodeXml, label: 'Code', prompt: 'Help me build a small program that ' },
  { icon: BookOpen, label: 'Learn', prompt: 'Walk me through the basics of ' },
]
const narrow = window.matchMedia('(max-width: 760px)')
const fresh = (): Chat => ({ id: crypto.randomUUID(), title: '', messages: [] })
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('lite.' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <div className="modal-head">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function App() {
  const [collapsed, collapse] = useState(false)
  const [drawer, openDrawer] = useState(false)
  const [dark, setDark] = useState(() => read('dark', false))
  const [modelLabel, setLabel] = useState(() => {
    if (!android) return ''
    const state = device()
    return state.models.find((m) => m.id === state.active)?.label || ''
  })
  const [panel, show] = useState<'memory' | 'home' | 'settings' | 'search' | 'edit' | 'letter' | null>(
    null,
  )
  const [query, search] = useState('')
  const [edit, setEdit] = useState<Chat>()
  const [history, setHistory] = useState(() => read<Chat[]>('history', []))
  const [chat, setChat] = useState<Chat>(fresh)
  const [temporary, setTemporary] = useState(false)
  const [home, setHome] = useState(() => read('home', initialHome))
  const [config, configure] = useState<Connection>(() =>
    read('connection', {
      provider: 'browser',
      model: providers.browser.model,
      key: '',
    }),
  )
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  const [error, fail] = useState('')
  const [storageError, storageFail] = useState<string>()
  const [answer, stream] = useState('')
  const [download, askDownload] = useState(false)
  const [letter, setLetter] = useState('')
  const [remembered, setRemembered] = useState(false)
  const job = useRef<AbortController | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const busy = !!status
  const local = config.provider === 'browser'
  const cloud = !!providers[config.provider].keys
  const author = temporary ? undefined : home.name
  const last = chat.messages.at(-1)
  const empty = !last
  const canWrite = !temporary && last?.role === 'assistant' && !busy

  function save(key: string, data: unknown) {
    try {
      localStorage.setItem('lite.' + key, JSON.stringify(data))
      if (key === storageError) storageFail(undefined)
    } catch {
      storageFail(key)
    }
  }
  function updateHistory(next: Chat[]) {
    setHistory(next)
    save('history', next)
  }
  function record(next: Chat) {
    setChat(next)
    if (!temporary) updateHistory([next, ...history.filter((h) => h.id !== next.id)])
  }
  function switchChat(next = fresh(), temp = false) {
    if (busy) return
    setChat(next)
    setTemporary(temp)
    setRemembered(false)
    openDrawer(false)
    show(null)
    fail('')
    askDownload(false)
    setDraft('')
    following.current = true
  }
  function close() {
    if (panel === 'letter') {
      job.current?.abort()
      fail('')
      askDownload(false)
      setLetter('')
    }
    show(null)
  }
  function settings() {
    if (!busy) {
      askDownload(false)
      show('settings')
    }
  }
  function retry() {
    generate(last?.role === 'assistant' ? chat.messages.slice(0, -1) : chat.messages)
  }

  async function generate(messages: Message[], mode: 'reply' | 'letter' = 'reply', approved = false) {
    if (job.current) return
    const writing = mode === 'letter'
    const previous = chat.memory ?? ''
    const memory =
      temporary || writing || messages.length <= chat.messages.length
        ? previous
        : remember(previous, messages.at(-1)!.content)
    if (!writing) setRemembered(memory !== previous)
    const next = {
      ...chat,
      messages,
      memory,
      title: (chat.messages.length ? chat.title : '') || messages[0].content.slice(0, 64),
    }
    const controller = new AbortController()
    const { signal } = controller
    job.current = controller
    following.current = true
    fail('')
    askDownload(false)
    if (writing) {
      setLetter('')
      openDrawer(false)
      show('letter')
    } else record(next)
    setStatus('Thinking…')
    let result = ''
    const append = (delta: string) => {
      if (signal.aborted) return
      result += delta
      if (writing) setLetter(result)
      else stream(result)
    }
    try {
      const turns = context(
        writing ? [...messages, letterRequest] : messages,
        local ? 6500 : 24000,
        withMemory(temporary ? undefined : home, next, messages),
      )
      if (android) {
        await nativeChat([turns[0], ...turns.slice(1).slice(-24)], signal, append)
      } else if (local) {
        const engine = await import('./browser')
        if (!approved && !(await engine.cached()) && !signal.aborted) {
          askDownload(true)
          return
        }
        await engine.browserChat(turns, signal, setStatus, append)
      } else {
        await requestChat(config, turns, signal, append)
      }
      if (!result.trim()) throw new Error('No reply received. Try again or choose a different model.')
    } catch (err) {
      if (!signal.aborted) fail(err instanceof Error ? err.message : 'Unable to generate a response.')
    } finally {
      if (result.trim() && !writing)
        record({ ...next, messages: [...messages, { role: 'assistant', content: result, author }] })
      if (writing && signal.aborted) setLetter('')
      stream('')
      setStatus('')
      job.current = null
    }
  }

  useLayoutEffect(() => {
    if (following.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [answer, chat, status, download, error])
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.key === 'Escape' && !panel) openDrawer(false)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !panel && !busy) {
        e.preventDefault()
        search('')
        show('search')
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [panel, busy])

  useEffect(() => android?.theme(dark), [dark])
  useEffect(() => {
    if (!android || !modelLabel || panel === 'settings') return
    window.latticeBack = () => {
      if (panel) close()
      else if (drawer) openDrawer(false)
      else if (!empty && !busy) switchChat()
      else return false
      return true
    }
    return () => {
      delete window.latticeBack
    }
  })
  if (android && (!modelLabel || panel === 'settings'))
    return (
      <div className={'app ' + (dark ? 'dark' : '')}>
        <Gemma
          finish={(label) => {
            setLabel(label)
            show(null)
            openDrawer(false)
            fail('')
          }}
        />
      </div>
    )
  const request = download && (
    <div className="notice">
      <strong>Run Qwen on this device</strong>
      <p>
        Download the 491 MB model from Hugging Face. It stays in your browser for future chats. Messages
        stay on this device.
      </p>
      <div className="pair">
        <button
          className="primary"
          onClick={() => generate(chat.messages, panel === 'letter' ? 'letter' : 'reply', true)}
        >
          <Download />
          Download
        </button>
        <button className="secondary" onClick={settings}>
          Other models
        </button>
      </div>
    </div>
  )
  const openMenu = () => (narrow.matches ? openDrawer(!drawer) : collapse(!collapsed))
  return (
    <div
      className={`app ${dark ? 'dark' : ''} ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer' : ''}`}
    >
      {drawer && (
        <button aria-label="Close navigation" className="overlay" onClick={() => openDrawer(false)} />
      )}
      <aside>
        <div className="brand">
          <img src="./mark.svg" alt="" />
          Lattice Lite
          <button className="icon" aria-label="Close sidebar" onClick={openMenu}>
            <PanelLeft />
          </button>
        </div>
        <nav>
          <button className="new" disabled={busy} onClick={() => switchChat()}>
            <Plus />
            New chat
          </button>
          <button
            disabled={busy}
            onClick={() => {
              search('')
              show('search')
            }}
          >
            <Search />
            Search chats
          </button>
          <button disabled={busy || temporary} onClick={() => show('home')}>
            <House />
            <span>{home.name}’s home</span>
          </button>
        </nav>
        <h3>Recent chats</h3>
        <div className="history">
          {!history.length && <p>No conversations yet</p>}
          {history.map((h) => (
            <div key={h.id} className={chat.id === h.id ? 'selected' : ''}>
              <button disabled={busy} onClick={() => switchChat(h)}>
                <span>{h.title}</span>
              </button>
              <button
                disabled={busy}
                aria-label="Chat options"
                onClick={() => {
                  setEdit(h)
                  show('edit')
                }}
              >
                <Ellipsis />
              </button>
            </div>
          ))}
        </div>
        <button className="prefs" disabled={busy} onClick={settings}>
          <Settings2 />
          Settings
        </button>
      </aside>
      <main>
        <header>
          <button aria-label="Open sidebar" className="icon expand" onClick={openMenu}>
            <PanelLeft />
          </button>
          <button className="model" disabled={busy} onClick={settings}>
            <span>{android ? 'Gemma 3 ' + modelLabel : config.model}</span>
            <small>{local ? 'Local' : providers[config.provider].name}</small>
            <ChevronDown size={16} />
          </button>
          {!temporary && (
            <button
              className="icon"
              aria-label="Memory"
              title="Memory"
              disabled={busy}
              onClick={() => show('memory')}
            >
              <Brain />
            </button>
          )}
          <button
            className="icon"
            title="Temporary chat"
            aria-label="Temporary chat"
            aria-pressed={temporary}
            disabled={busy}
            onClick={() => switchChat(fresh(), !temporary)}
          >
            <MessageCircleDashed />
          </button>
          <button
            className="icon"
            aria-label="Toggle theme"
            title="Toggle theme"
            onClick={() => {
              setDark(!dark)
              save('dark', !dark)
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        {storageError && (
          <p role="alert" className="warning">
            Device storage unavailable or full. Recent changes may be lost on reload.
          </p>
        )}
        <div className={empty ? 'stage welcome' : 'stage'}>
          {empty && (
            <div className="intro">
              <Wave />
              <h1>{temporary ? 'Temporary chat' : 'What shall we explore?'}</h1>
              {temporary && <p>This chat won’t use your home or appear in history.</p>}
              {!temporary && home.letters.length > 0 && (
                <button className="latest" onClick={() => show('home')}>
                  <Mail />
                  Read {home.name}’s latest letter
                </button>
              )}
            </div>
          )}
          {!empty && (
            <div
              className="transcript"
              ref={scroll}
              onScroll={(e) => {
                const el = e.currentTarget
                following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
              }}
            >
              <div className="thread">
                {chat.messages.map((m, i) =>
                  m.role === 'user' ? (
                    <div className="bubble" key={i}>
                      {m.file && (
                        <details>
                          <summary>
                            <FileText />
                            {m.file.name}
                          </summary>
                          {m.file.text}
                        </details>
                      )}
                      {m.content}
                    </div>
                  ) : (
                    <Reply
                      key={i}
                      text={m.content}
                      author={m.author}
                      busy={busy}
                      retry={i === chat.messages.length - 1 ? retry : undefined}
                    />
                  ),
                )}
                {panel !== 'letter' && (
                  <>
                    {answer ? (
                      <Reply text={answer} author={author} busy />
                    ) : (
                      status && (
                        <div role="status" className="status">
                          {status}
                        </div>
                      )
                    )}
                    {remembered && !busy && (
                      <button className="write" onClick={() => show('memory')}>
                        <Brain />
                        Saved to chat memory
                      </button>
                    )}
                    {request}
                    {error && (
                      <p role="alert" className="warning">
                        {error}
                      </p>
                    )}
                    {!busy && last?.role === 'user' && !download && (
                      <button className="secondary" onClick={retry}>
                        Retry
                      </button>
                    )}
                    {canWrite && (
                      <button className="write" onClick={() => generate(chat.messages, 'letter')}>
                        <Mail />
                        Invite {home.name} to write a letter
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          <div className="compose-area">
            <Composer
              key={chat.id}
              draft={draft}
              change={setDraft}
              busy={busy}
              send={(m) => generate([...chat.messages, m])}
              stop={() => job.current?.abort()}
              limit={local ? 6400 : 23000}
            />
            {empty && (
              <div className="starters">
                {ideas.map(({ icon: Icon, label, prompt }) => (
                  <button
                    key={label}
                    onClick={() => {
                      setDraft(prompt)
                      document.getElementById('prompt')?.focus()
                    }}
                  >
                    <Icon />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <footer>
          {temporary
            ? 'Temporary chat · No saved history or letters'
            : cloud
              ? `Messages and home context go to ${providers[config.provider].name}.`
              : 'Lattice Lite can make mistakes. Check important information.'}
        </footer>
      </main>
      {panel === 'settings' && (
        <Modal title="Model settings" close={close}>
          <Settings
            current={config}
            save={(next) => {
              configure(next)
              save('connection', next.provider === 'ollama' ? next : null)
              close()
              openDrawer(false)
              askDownload(false)
              fail('')
            }}
          />
        </Modal>
      )}
      {panel === 'memory' && !temporary && (
        <Modal title="Memory" close={close}>
          <MemoryPanel
            current={chat.memory ?? ''}
            shared={home.memory ?? ''}
            save={(memory, shared) => {
              const updated = { ...home, memory: shared }
              setHome(updated)
              save('home', updated)
              const thread = { ...chat, memory }
              if (thread.messages.length || memory || thread.title)
                record({ ...thread, title: thread.title || 'New chat' })
              else setChat(thread)
              setRemembered(false)
              close()
            }}
          />
        </Modal>
      )}
      {panel === 'home' && (
        <Modal title={home.name + '’s home'} close={close}>
          <HomePanel
            home={home}
            enabled={canWrite}
            write={() => generate(chat.messages, 'letter')}
            save={(next) => {
              setHome(next)
              save('home', next)
              close()
            }}
          />
        </Modal>
      )}
      {panel === 'letter' && (
        <Modal title="Lattice Letter" close={close}>
          <div className="settings">
            {request}
            {letter ? <div className="letter">{letter}</div> : status && <p role="status">{status}</p>}
            {error && <p className="warning">{error}</p>}
            {!busy && letter && !error && (
              <>
                <p>
                  Keeping this letter shares it with the selected model in future regular chats.{' '}
                  {letter.length > 2000 && 'This letter is too long. Try again for a shorter one.'}
                </p>
                <button
                  className="primary"
                  disabled={letter.length > 2000}
                  onClick={() => {
                    const next = {
                      ...home,
                      letters: [{ text: letter, written: new Date().toISOString() }, ...home.letters],
                    }
                    setHome(next)
                    save('home', next)
                    close()
                  }}
                >
                  Keep in home
                </button>
              </>
            )}
            <button className="secondary" onClick={close}>
              {busy ? 'Stop writing' : 'Discard'}
            </button>
          </div>
        </Modal>
      )}
      {panel === 'search' && (
        <Modal title="Search chats" close={close}>
          <input
            aria-label="Search"
            autoFocus
            placeholder="Search titles and messages"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="results">
            {history
              .filter((h) =>
                [h.title, ...h.messages.map((m) => m.content)].some((s) =>
                  s.toLowerCase().includes(query.toLowerCase()),
                ),
              )
              .map((h) => (
                <button key={h.id} onClick={() => switchChat(h)}>
                  {h.title}
                </button>
              ))}
          </div>
        </Modal>
      )}
      {panel === 'edit' && edit && (
        <Modal title="Chat options" close={close}>
          <form
            className="settings"
            onSubmit={(e) => {
              e.preventDefault()
              const next = { ...edit, title: edit.title.trim() }
              updateHistory(history.map((h) => (h.id === edit.id ? next : h)))
              if (edit.id === chat.id) setChat(next)
              close()
            }}
          >
            <label>
              Title
              <input
                maxLength={90}
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <button className="primary" disabled={!edit.title.trim()}>
              Save title
            </button>
            <button
              className="danger"
              type="button"
              onClick={() => {
                if (!confirm('Delete this conversation? Letters kept in Home are saved separately.'))
                  return
                updateHistory(history.filter((h) => h.id !== edit.id))
                if (chat.id === edit.id) switchChat()
                close()
              }}
            >
              <Trash2 />
              Delete chat
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
