import { useState } from 'react'
import { memoryLimit } from './memory'

export function MemoryPanel({
  current,
  shared,
  save,
}: {
  current: string
  shared: string
  save: (current: string, shared: string) => void
}) {
  const [notes, setNotes] = useState(current)
  const [common, setCommon] = useState(shared)
  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault()
        save(notes.trim(), common.trim())
      }}
    >
      <p>
        Each regular chat uses its recent messages and can recall relevant older ones. Temporary chats
        skip saved memory.
      </p>
      <label>
        This chat
        <textarea
          rows={4}
          maxLength={memoryLimit}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Things to remember in this conversation…"
        />
      </label>
      <p>Start a message with “Remember that…” to add a note here. Edit or clear notes any time.</p>
      <label>
        Across chats
        <textarea
          rows={4}
          maxLength={memoryLimit}
          value={common}
          onChange={(e) => setCommon(e.target.value)}
          placeholder="Preferences, ongoing projects, names…"
        />
      </label>
      <p>
        These notes are part of Home. Your selected model receives them in every regular conversation.
      </p>
      <button className="primary">Save memory</button>
    </form>
  )
}
