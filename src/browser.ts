import { Wllama } from '@wllama/wllama'
import wasm from '@wllama/wllama/esm/wasm/wllama.wasm?url'
import type { Turn } from './chat'

const url =
  'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf'
const engine = new Wllama({ default: wasm }, { suppressNativeLog: true })
export async function cached() {
  return engine.isModelLoaded() || (await engine.modelManager.getModels()).some((m) => m.url === url)
}

export async function browserChat(
  messages: Turn[],
  signal: AbortSignal,
  status: (s: string) => void,
  append: (s: string) => void,
) {
  signal.throwIfAborted()
  if (!engine.isModelLoaded()) {
    status('Loading Qwen…')
    try {
      await engine.loadModelFromUrl(url, {
        signal,
        n_ctx: 4096,
        n_gpu_layers: 0,
        connections: 1,
        progressCallback({ loaded, total }) {
          status(
            loaded < total
              ? `Downloading Qwen · ${Math.floor((loaded / total) * 100)}%`
              : 'Starting Qwen…',
          )
        },
      })
    } catch {
      throw new Error(
        'Couldn’t load Qwen. Check your connection, available storage and browser support, or choose another model.',
      )
    }
  }
  signal.throwIfAborted()
  status('Thinking…')
  await engine.createChatCompletion({
    messages,
    stream: true,
    abortSignal: signal,
    max_tokens: 768,
    temperature: 0.6,
    onData(chunk) {
      const text = chunk.choices[0]?.delta?.content
      if (text) append(text)
    },
  })
}
