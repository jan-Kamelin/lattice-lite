import type { Turn } from './chat'

export type Model = {
  id: string
  label: string
  size: number
  saved: number
  installed: boolean
  reason: string
}
export type Device = {
  total: number
  free: number
  disk: number
  cores: number
  best: string
  active: string
  busy: string
  error: string
  verifying: boolean
  models: Model[]
}
declare global {
  interface Window {
    LatticeAndroid?: {
      state(): string
      choose(id: string): string
      pause(): void
      remove(id: string): void
      generate(json: string): void
      stop(): void
      exportHome(json: string): void
      theme(night: boolean): void
    }
    latticeReply?: (kind: string, value: string) => void
    latticeBack?: () => boolean
  }
}

export const android = window.LatticeAndroid
export const device = (): Device => JSON.parse(android!.state())

export function nativeChat(turns: Turn[], signal: AbortSignal, append: (s: string) => void) {
  return new Promise<void>((resolve, reject) => {
    let length = 0
    const stop = () => android!.stop()
    signal.addEventListener('abort', stop, { once: true })
    window.latticeReply = (kind, value) => {
      if (kind === 'text') {
        append(value.slice(length))
        length = value.length
      } else {
        signal.removeEventListener('abort', stop)
        delete window.latticeReply
        if (kind === 'error') reject(new Error(value))
        else resolve()
      }
    }
    android!.generate(JSON.stringify(turns))
  })
}
