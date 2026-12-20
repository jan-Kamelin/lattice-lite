import { expect, test } from '@playwright/test'

test('Android first launch, one-tap download and persistent local memory', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    let busy = ''
    let chosen = localStorage.getItem('installed') || ''
    const models = ['SMALL', 'MEDIUM', 'LARGE'].map((id, i) => ({
      id,
      label: ['270M', '1B', '4B'][i],
      size: [253115424, 806058272, 2489894016][i],
      saved: 0,
      installed: false,
      reason: i === 2 ? 'Close other apps to free up RAM' : '',
    }))
    Object.assign(window, {
      LatticeAndroid: {
        state: () =>
          JSON.stringify({
            total: 6000000000,
            free: 2500000000,
            cores: 8,
            disk: 42000000000,
            best: 'MEDIUM',
            active: chosen,
            busy,
            models: models.map((m) => (m.id === chosen ? { ...m, installed: true, saved: m.size } : m)),
          }),
        choose: (id: string) => {
          busy = id
          setTimeout(() => {
            localStorage.setItem('installed', id)
            chosen = id
            busy = ''
          }, 600)
          return ''
        },
        generate: (text: string) => {
          sessionStorage.setItem('request', text)
          setTimeout(() => {
            window.latticeReply?.('text', 'A reply')
            window.latticeReply?.('done', '')
          }, 50)
        },
        theme: () => {},
      },
    })
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(page.getByText('Gemma 3 1B')).toBeVisible()
  await expect(page.getByText('Recommended for this phone')).toBeVisible()
  await page.screenshot({ path: 'test-results/setup.png' })
  await page.getByRole('button', { name: /Download ·/ }).click()
  await expect(page.getByText('Getting Gemma ready')).toBeVisible()
  await expect(button('Memory')).toBeVisible()
  async function ask(text: string) {
    await page.getByLabel('Message', { exact: true }).fill(text)
    await button('Send').click()
    await expect(button('Regenerate')).toBeVisible()
  }
  await button('Memory').click()
  await page.getByPlaceholder('Preferences, ongoing projects, names…').fill('Pepper the cat')
  await button('Save memory').click()
  await ask('Remember that the boat is purple')
  await expect(page.getByText('Saved to chat memory')).toBeVisible()
  await page.reload()
  await button('Open sidebar').click()
  await page.getByText('Remember that the boat is purple').click()
  await button('Memory').click()
  await expect(page.getByPlaceholder('Things to remember in this conversation…')).toHaveValue(
    'the boat is purple',
  )
  await page.screenshot({ path: 'test-results/memory.png' })
  await button('Close').click()
  await ask('What color is the boat?')
  const system = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('request')!)[0].content)
  expect(await system()).toMatch(/Pepper.*purple/)
  await button('Temporary chat').click()
  await ask('What do you remember?')
  expect(await system()).not.toMatch(/Pepper|purple|Harmonia/)
})
