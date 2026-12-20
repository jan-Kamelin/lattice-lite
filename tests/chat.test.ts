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

import { remember, withMemory } from '../src/memory.ts'
test('memory stays scoped, ignores duplicates and preserves shared notes on transfer', () => {
  const notes = remember('', 'Remember that my bicycle is blue')
  assert.equal(remember(notes, 'Remember: my bicycle is blue'), notes)
  assert.equal(remember(notes, 'Hello'), notes)
  const home = parseHome(JSON.stringify({ ...initialHome, memory: 'I speak Welsh' }))
  const thread = { id: '1', title: 'Trip', memory: notes, messages: [] }
  assert.match(withMemory(home, thread, []).content, /Welsh.*bicycle/)
  assert.doesNotMatch(withMemory(home, { ...thread, memory: '' }, []).content, /bicycle/)
  assert.doesNotMatch(withMemory(undefined, thread, []).content, /Welsh|bicycle/)
})
test('retrieves relevant details from outside recent context', () => {
  const messages: Message[] = [
    { role: 'user', content: 'The green bicycle belongs to Morgan' },
    ...Array<Message>(15).fill({ role: 'user', content: 'Something else' }),
    { role: 'user', content: 'Who owns the green bicycle?' },
  ]
  assert.match(withMemory(initialHome, { id: '1', title: 'Trip', messages }, messages).content, /Morgan/)
})
