// Provider settings and request formats adapted from Chaos2Cured/FreeLattice
// app.html (5747c48). See LICENSE-FreeLattice.
export const providers = {
  browser: { name: 'In this browser', model: 'Qwen 2.5', url: '', keys: '' },
  ollama: { name: 'Ollama', model: 'qwen2.5:7b', url: 'http://localhost:11434/api/chat', keys: '' },
  groq: {
    name: 'Groq',
    model: 'llama-3.3-70b-versatile',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keys: 'https://console.groq.com/keys',
  },
  openrouter: {
    name: 'OpenRouter',
    model: 'meta-llama/llama-3.3-70b-instruct',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keys: 'https://openrouter.ai/keys',
  },
}
export type Provider = keyof typeof providers
export type Connection = { provider: Provider; model: string; key: string }
export type Message = {
  role: 'user' | 'assistant'
  content: string
  author?: string
  file?: { name: string; text: string }
}
export type Chat = { id: string; title: string; memory?: string; messages: Message[] }
export type Turn = { role: Message['role'] | 'system'; content: string }

export function context(messages: Message[], budget: number, system: Turn): Turn[] {
  const turns: Turn[] = []
  for (const { role, content, file } of messages.slice().reverse()) {
    const text = file ? `Document (${file.name}):\n${file.text}\n\n${content}` : content
    if (!text) continue
    budget -= text.length + 16
    if (budget < 0) {
      if (!turns.length)
        throw new Error('This message is too long. Shorten it or choose a larger model.')
      break
    }
    turns.unshift({ role, content: text })
  }
  if (turns[0]?.role === 'assistant') turns.shift()
  return [system, ...turns]
}

// Ollama streams newline-delimited JSON. Groq and OpenRouter stream SSE.
export async function* readStream(body: ReadableStream<Uint8Array>, local: boolean) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const lines = pending.split('\n')
      pending = done ? '' : lines.pop()!
      for (const raw of lines) {
        const line = raw.trim()
        if (!line || (!local && !line.startsWith('data:'))) continue
        const data = local ? line : line.slice(5).trim()
        if (data === '[DONE]') return
        const event = JSON.parse(data)
        if (event.error) throw new Error('The model reported an error. Check its name and retry.')
        const text = local ? event.message?.content : event.choices?.[0]?.delta?.content
        if (typeof text === 'string') yield text
        if (event.done) return
      }
      if (done) throw new Error('The connection ended before the reply was complete.')
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

export async function requestChat(
  { provider, model, key }: Connection,
  messages: Turn[],
  signal: AbortSignal,
  append: (s: string) => void,
) {
  const local = provider === 'ollama'
  const { url, name } = providers[provider]
  const body = { model, messages, stream: true }
  const response = await fetch(url, {
    method: 'POST',
    signal,
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', ...(!local && { Authorization: 'Bearer ' + key }) },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error(
      local
        ? 'Can’t reach Ollama. Check that it’s running and allows this site in OLLAMA_ORIGINS.'
        : `Can’t reach ${name}. Check your connection and try again.`,
    )
  })
  if (response.status === 429)
    throw new Error(`${name} is rate limiting requests. Try again in a moment.`)
  if (response.status === 401 || response.status === 403)
    throw new Error(`${name} denied access. Check your settings.`)
  if (!response.ok || !response.body)
    throw new Error(`${name} returned ${response.status}. Check the model name and your settings.`)
  for await (const text of readStream(response.body, local)) append(text)
}
