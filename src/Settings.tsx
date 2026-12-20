import { useState } from 'react'
import { ArrowUpRight, Check, Cpu, Globe, Laptop } from 'lucide-react'
import { providers, type Connection, type Provider } from './chat'

export function Settings({
  current,
  save,
}: {
  current: Connection
  save: (config: Connection) => void
}) {
  const [provider, setProvider] = useState(current.provider)
  const [models, setModels] = useState<Record<string, string>>({ [provider]: current.model })
  const [keys, setKeys] = useState<Record<string, string>>({ [provider]: current.key })
  const [installed, setInstalled] = useState<string[]>([])
  const [discovery, setDiscovery] = useState('')
  async function discover() {
    setDiscovery('Looking for models…')
    try {
      const response = await fetch('http://localhost:11434/api/tags', {
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      const names: string[] = data.models.map((m: { name: string }) => m.name)
      setInstalled(names)
      setDiscovery(names.length ? '' : 'No models installed yet.')
    } catch {
      setDiscovery('Couldn’t reach Ollama. Check that it’s running and allows this origin.')
    }
  }
  const { keys: keysURL, model: defaultModel } = providers[provider]
  const model = models[provider] ?? defaultModel
  const key = keys[provider] ?? ''
  return (
    <form
      className="settings"
      onSubmit={(event) => {
        event.preventDefault()
        save({ provider, model: model.trim(), key: key.trim() })
      }}
    >
      <div className="choices">
        {(Object.keys(providers) as Provider[]).map((id) => {
          const Icon = id === 'browser' ? Laptop : id === 'ollama' ? Cpu : Globe
          return (
            <button
              type="button"
              key={id}
              aria-pressed={id === provider}
              onClick={() => setProvider(id)}
            >
              <Icon />
              <span>{providers[id].name}</span>
              {provider === id && <Check />}
            </button>
          )
        })}
      </div>
      {provider === 'browser' ? (
        <p>
          Qwen 2.5 (0.5B) runs on this device. The first chat needs a 491 MB model download from Hugging
          Face. Your messages stay in this browser.
        </p>
      ) : (
        <label>
          Model ID
          <input
            required
            spellCheck={false}
            list={provider === 'ollama' ? 'installed' : undefined}
            value={model}
            onChange={(e) => setModels({ ...models, [provider]: e.target.value })}
          />
        </label>
      )}
      {provider === 'ollama' && (
        <>
          <datalist id="installed">
            {installed.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
          <button type="button" className="secondary" onClick={discover}>
            Find installed models
          </button>
          {discovery && <p role="status">{discovery}</p>}
          {installed.length > 0 && (
            <div className="choices">
              {installed.map((id) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={id === model}
                  onClick={() => setModels({ ...models, ollama: id })}
                >
                  {id}
                </button>
              ))}
            </div>
          )}
          <p>
            Start{' '}
            <a href="https://ollama.com" target="_blank" rel="noreferrer">
              Ollama
            </a>{' '}
            on this device and install your model with <code>ollama pull {model}</code>. Allow{' '}
            {location.origin} in OLLAMA_ORIGINS.
          </p>
        </>
      )}
      {keysURL && (
        <>
          <label>
            API key
            <input
              type="password"
              required
              value={key}
              autoComplete="off"
              onChange={(e) => setKeys({ ...keys, [provider]: e.target.value })}
            />
          </label>
          <p>
            <a href={keysURL} target="_blank" rel="noreferrer">
              Get a key <ArrowUpRight size={14} />
            </a>{' '}
            · Kept in memory until reload or provider change. Messages, files and any active home context
            go to {providers[provider].name} when you send a prompt. Provider fees may apply.
          </p>
        </>
      )}
      <button className="primary" disabled={!model.trim() || (!!keysURL && !key.trim())}>
        Save settings
      </button>
    </form>
  )
}
