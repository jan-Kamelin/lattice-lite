import { useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  Cpu,
  Download,
  HardDrive,
  LockKeyhole,
  Pause,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { android, device, type Model } from './native'
import { Wave } from './Wave'
import terms from '../android/GemmaTerms.txt?raw'
import './gemma.css'

function size(n: number) {
  return n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.round(n / 1e6) + ' MB'
}

export function Gemma({ finish }: { finish: (label: string) => void }) {
  const [state, update] = useState(device)
  const [choice, choose] = useState(
    state.busy ||
      state.active ||
      state.models.find((m) => m.saved && !m.installed && !m.reason)?.id ||
      state.best ||
      'SMALL',
  )
  const [list, expand] = useState(false)
  const [waiting, wait] = useState(!!state.busy)
  const [error, fail] = useState('')
  const [legal, showLegal] = useState(false)
  const model = state.models.find((m) => m.id === choice)!
  const active = state.models.find((m) => m.id === state.active)
  const progress = Math.floor((model.saved * 100) / model.size)
  const busy = !!state.busy || waiting
  const resume = model.saved > 0 && !model.installed
  useEffect(() => {
    if (!busy) return
    const timer = window.setInterval(() => {
      const next = device()
      update(next)
      if (!next.busy && (next.error || state.busy || next.active === choice)) {
        wait(false)
        if (next.active === choice && !next.error) finish(model.label)
      }
    }, 400)
    return () => clearInterval(timer)
  }, [busy, choice, model.label, finish, state.busy])

  useEffect(() => {
    window.latticeBack = () => {
      if (legal) showLegal(false)
      else if (list) expand(false)
      else if (active && !busy) finish(active.label)
      else return false
      return true
    }
    return () => {
      delete window.latticeBack
    }
  })

  function start() {
    const message = android!.choose(choice)
    fail(message)
    if (message) update(device())
    else if (model.installed) finish(model.label)
    else wait(true)
  }
  function remove(m: Model) {
    if (!confirm('Remove Gemma 3 ' + m.label + ' from this phone? Your chats and memory will stay.'))
      return
    android!.remove(m.id)
    update(device())
    fail('')
  }
  return (
    <section className="gemma">
      <div className="gemma-head">
        <img width="28" src="./mark.svg" alt="" />
        Lattice Lite
        {active && !busy && (
          <button aria-label="Close" className="icon" onClick={() => finish(active.label)}>
            <X />
          </button>
        )}
      </div>
      <div className="setup">
        <Wave />
        <h1>
          {busy
            ? state.verifying
              ? 'Checking your model'
              : 'Getting Gemma ready'
            : active
              ? 'On-device models'
              : 'Meet Gemma'}
        </h1>
        <p>
          {busy
            ? 'Your download can resume if interrupted.'
            : 'Chat and remember together, even offline.'}
        </p>
        <div className="device-card">
          <div className="device-title">
            <span className="chip">
              <Cpu />
            </span>
            <div>
              <strong>Gemma 3 {model.label}</strong>
              <small>
                {model.id === state.active
                  ? 'Active'
                  : model.id === state.best
                    ? 'Recommended for this phone'
                    : model.installed
                      ? 'Installed'
                      : 'Selected model'}
              </small>
            </div>
            {!busy && (
              <button
                className="icon"
                aria-label="Check device again"
                onClick={() => {
                  const next = device()
                  update(next)
                  choose(next.best || choice)
                  fail('')
                }}
              >
                <RefreshCw size={17} />
              </button>
            )}
          </div>
          {busy ? (
            <div role="status">
              <progress value={progress} max="100" />
              <div className="spec">
                <span>
                  {state.verifying
                    ? 'Verifying integrity'
                    : size(model.saved) + ' of ' + size(model.size)}
                </span>
                {progress}%
              </div>
            </div>
          ) : (
            <>
              <div className="spec">
                <Cpu />
                <span>
                  {state.cores} cores · {size(state.total)} RAM
                </span>
                {!model.reason && <Check />}
              </div>
              <div className="spec">
                <HardDrive />
                <span>{size(state.disk)} free storage</span>
                {!model.reason && <Check />}
              </div>
              <button className="more-models" aria-expanded={list} onClick={() => expand(!list)}>
                All models
                <ChevronDown size={16} />
              </button>
              {list &&
                state.models.map((m) => (
                  <div key={m.id} className="variant">
                    <button
                      aria-pressed={choice === m.id}
                      onClick={() => {
                        choose(m.id)
                        fail('')
                      }}
                    >
                      <span>
                        Gemma 3 {m.label}
                        <small>
                          {m.installed ? 'Installed' : size(m.size)} ·{' '}
                          {m.id === 'SMALL'
                            ? 'Compact'
                            : m.id === 'MEDIUM'
                              ? 'Balanced'
                              : 'Higher quality'}
                        </small>
                      </span>
                      {choice === m.id && <Check />}
                    </button>
                    {!!m.saved && (
                      <button
                        className="icon"
                        aria-label={'Remove ' + m.label}
                        onClick={() => remove(m)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
            </>
          )}
        </div>
        {!busy && (model.reason || error || state.error) && (
          <p className="warning" role="alert">
            {model.reason || error || state.error}
          </p>
        )}
        {busy ? (
          <button className="secondary action" disabled={!state.busy} onClick={() => android!.pause()}>
            <Pause />
            Pause
          </button>
        ) : (
          <button className="primary action" disabled={!!model.reason} onClick={start}>
            {model.installed ? (
              <>
                <Check />
                Use Gemma 3 {model.label}
              </>
            ) : (
              <>
                <Download />
                {resume ? 'Resume' : 'Download'} · {size(model.size - model.saved)}
              </>
            )}
          </button>
        )}
        {!busy && !model.installed && (
          <small className="legal">
            By downloading, you accept the{' '}
            <button onClick={() => showLegal(true)}>Gemma Terms of Use</button>, including section 3.2.
            Model by Google, quantized by Unsloth, hosted on Hugging Face.
          </small>
        )}
        <p className="privacy">
          <LockKeyhole size={14} />
          Chats and memory stay on this device
        </p>
      </div>
      {legal && (
        <div className="terms">
          <button className="secondary" onClick={() => showLegal(false)}>
            Done
          </button>
          <article>{terms}</article>
          <a href="https://gemma.ai/resources/prohibited-use/">Gemma Prohibited Use Policy</a>
        </div>
      )}
    </section>
  )
}
