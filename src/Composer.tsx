import { android } from './native'
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, FileText, Mic, Paperclip, Square, X } from 'lucide-react'
import type { Message } from './chat'

type Recognition = {
  onresult: (e: { results: { transcript: string }[][] }) => void
  onerror: () => void
  onend: () => void
  start(): void
  stop(): void
  abort(): void
}
const speech = window as Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}
const Speech = android ? undefined : (speech.SpeechRecognition ?? speech.webkitSpeechRecognition)

export function Composer({
  busy,
  send,
  stop,
  draft,
  change,
  limit,
}: {
  busy: boolean
  send: (message: Message) => void
  stop: () => void
  draft: string
  change: (text: string) => void
  limit: number
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<Message['file']>()
  const [warning, setWarning] = useState('')
  const [voice, setVoice] = useState<Recognition>()
  useEffect(() => {
    const input = area.current!
    input.style.height = '0px'
    input.style.height = input.scrollHeight + 'px'
  }, [draft])
  useEffect(() => () => voice?.abort(), [voice])

  function dictate() {
    if (!Speech) return
    if (voice) return voice.stop()
    if (
      !window.confirm(
        'Your browser may send audio to its speech service for transcription. Start dictation?',
      )
    )
      return
    const recognition = new Speech()
    recognition.onresult = (e) => change((draft + ' ' + e.results[0][0].transcript).trim())
    recognition.onerror = () =>
      setWarning('Dictation failed. Check microphone access or type your message.')
    recognition.onend = () => setVoice(undefined)
    setWarning('')
    try {
      recognition.start()
      setVoice(recognition)
    } catch {
      recognition.onerror()
    }
  }

  async function attach(doc?: File) {
    if (!doc) return
    if (doc.size > limit * 4) return setWarning('File too large. Choose a shorter text file.')
    try {
      const text = await doc.text()
      if (!text.trim() || /[\0\uFFFD]/.test(text))
        return setWarning('Choose a nonempty UTF-8 text file.')
      if (text.length > limit) return setWarning(`Choose a file with fewer than ${limit} characters.`)
      setFile({ name: doc.name, text })
      setWarning('')
      area.current?.focus()
    } catch {
      setWarning('Couldn’t read this file. Try another text file.')
    }
  }
  function submit() {
    if (busy || voice || !draft.trim()) return
    if (draft.length + (file?.text.length ?? 0) + (file?.name.length ?? 0) > limit)
      return setWarning(`Shorten your message and file to ${limit} characters or fewer.`)
    send({ role: 'user', content: draft.trim(), file })
    change('')
    setFile(undefined)
    setWarning('')
  }
  return (
    <>
      <div className="composer">
        {file && (
          <button className="attachment" onClick={() => setFile(undefined)} title="Remove attachment">
            <FileText />
            <span>{file.name}</span>
            <X />
          </button>
        )}
        <textarea
          ref={area}
          id="prompt"
          aria-label="Message"
          placeholder={voice ? 'Listening…' : 'Ask anything'}
          rows={1}
          value={draft}
          readOnly={!!voice}
          onChange={(e) => {
            change(e.target.value)
            setWarning('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="controls">
          <input
            hidden
            type="file"
            ref={fileInput}
            accept=".txt,.md,.csv,.json,.html,.css,.js,.ts,.py"
            onChange={(e) => {
              attach(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button
            className="attach"
            title="Attach a text file"
            onClick={() => fileInput.current?.click()}
          >
            <Paperclip />
            Attach
          </button>
          {Speech && (
            <button
              className={'icon mic' + (voice ? ' active' : '')}
              aria-label="Dictate"
              title="Dictate"
              onClick={dictate}
            >
              <Mic />
            </button>
          )}
          {busy ? (
            <button className="send" aria-label="Stop" onClick={stop}>
              <Square fill="currentColor" size={15} />
            </button>
          ) : (
            <button
              className="send"
              disabled={!draft.trim() || !!voice}
              aria-label="Send"
              onClick={submit}
            >
              <ArrowUp size={22} strokeWidth={2.25} />
            </button>
          )}
        </div>
      </div>
      {warning && (
        <p className="warning" role="alert">
          {warning}
        </p>
      )}
    </>
  )
}
