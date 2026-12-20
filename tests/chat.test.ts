import assert from 'node:assert/strict'
import test from 'node:test'
import { context, readStream, type Message } from '../src/chat.ts'
import { identity, initialHome, parseHome } from '../src/continuity.ts'

function bytes(text: string) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
}

test('reads fragmented SSE, UTF-8, comments and terminator', async () => {
  const data = ': keep-alive\r\ndata: {"choices":[{"delta":{"content":"café 🌱"}}]}\n\ndata: [DONE]'
  assert.deepEqual(await Array.fromAsync(readStream(bytes(data), false)), ['café 🌱'])
})
test('reads Ollama NDJSON with a final line lacking a newline', async () => {
  const data = '{"message":{"content":"hello "}}\n{"message":{"content":"world"},"done":true}'
  assert.deepEqual(await Array.fromAsync(readStream(bytes(data), true)), ['hello ', 'world'])
})
test('reports interrupted or failed streams', async () => {
  await assert.rejects(Array.fromAsync(readStream(bytes(''), false)), /connection ended/)
  await assert.rejects(Array.fromAsync(readStream(bytes('{"error":"failed"}'), true)), /model reported/)
})
test('keeps the system prompt, recent request and file within the context budget', () => {
  const history: Message[] = [
    { role: 'user', content: 'x'.repeat(100) },
    { role: 'assistant', content: 'old' },
    { role: 'user', content: 'summarize', file: { name: 'text.txt', text: 'roses' } },
  ]
  const system = identity(initialHome)
  const turns = context(history, 90, system)
  assert.equal(turns.length, 2)
  assert.equal(turns[0], system)
  assert.match(turns[1].content, /roses/)
  assert.throws(() => context(history, 10, system), /too long/)
})
test('backup restores the voice and newest letter without leaking past letters into context', () => {
  const letters = ['newest', 'earlier'].map((text) => ({ text, written: new Date().toISOString() }))
  const home = parseHome(JSON.stringify({ ...initialHome, letters }))
  assert.match(identity(home).content, /Harmonia.*precision/)
  assert.match(identity(home).content, /newest/)
  assert.doesNotMatch(identity(home).content, /earlier/)
  assert.doesNotMatch(identity().content, /Harmonia|newest/)
  assert.throws(() => parseHome(JSON.stringify({ ...home, letters: [null] })))
})
