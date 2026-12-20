import { expect, test } from '@playwright/test'

test('carries a letter across models and isolates temporary chats', async ({ page }) => {
  const calls: { messages: { content: string }[] }[] = []
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const send = async (text: string) => {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
  }
  await page.route('https://api.groq.com/**', async (route) => {
    const request = route.request().postDataJSON()
    calls.push(request)
    const text = calls.length === 2 ? 'Dear future self, remember the green bicycle.' : 'A **reply**'
    await route.fulfill({
      contentType: 'text/event-stream',
      body:
        'data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n',
    })
  })
  await page.route('http://localhost:11434/api/chat', async (route) => {
    calls.push(route.request().postDataJSON())
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body: '{"message":{"content":"Hi!"},"done":true}\n',
    })
  })
  await page.goto('/')
  await button('Settings').click()
  await button('Groq').click()
  await page.getByLabel('API key').fill('test-only-key')
  await button('Save settings').click()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('field notes') })
  await send('Read this')
  expect(calls[0].messages.at(-1)?.content).toContain('field notes')
  await expect(page.locator('.reply strong')).toHaveText('reply')
  await button('Invite Harmonia to write a letter').click()
  await button('Keep in home').click()
  await page.reload()
  await button('Settings').click()
  await button('Ollama').click()
  await button('Save settings').click()
  await send('Hello again')
  expect(calls[2].messages[0].content).toContain('green bicycle')
  expect(calls[2].messages).toHaveLength(2)
  await button('Temporary chat').click()
  await send('Private note')
  expect(calls[3].messages[0].content).not.toMatch(/Harmonia|green bicycle/)
  const saved = await page.evaluate(() => JSON.stringify(localStorage))
  expect(saved).not.toMatch(/Private note|test-only-key/)
  await button('Search chats').click()
  await page.getByPlaceholder('Search titles and messages').fill('Read')
  await page.getByRole('dialog').getByText('Read this').click()
  await expect(page.locator('.reply strong')).toHaveText('reply')
})

test('mobile navigation, theme, starters and explicit model download', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 })
  await page.goto('/')
  await page.getByLabel('Open sidebar').click()
  await page.getByText('Harmonia’s home').click()
  await page.getByLabel('Name', { exact: true }).fill('Lyra')
  await page.getByText('Save home').click()
  await page.getByLabel('Close sidebar').click()
  await page.getByText('Learn', { exact: true }).click()
  await page.getByLabel('Toggle theme').click()
  await page.getByLabel('Send', { exact: true }).click()
  await expect(page.getByText(/491 MB/)).toBeVisible()
  await page.reload()
  await expect(page.locator('.app')).toHaveClass(/dark/)
  await page.getByLabel('Open sidebar').click()
  await expect(page.getByText('Lyra’s home')).toBeVisible()
  await expect(page.locator('.history')).toContainText('Walk me through')
})
