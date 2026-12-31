import page from '../public/falldown/index.html?raw'
import game from '../public/falldown/game.js?raw'
import { fireEvent } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  document.body.className = ''
})

test('Falldown leads back to the games from its title and its menu, but not by accident while driving', () => {
  const from = new DOMParser().parseFromString(page, 'text/html')
  document.head.append(...from.querySelectorAll('style'))
  document.body.innerHTML = from.getElementById('title')!.outerHTML
  const link = document.querySelector<HTMLAnchorElement>('#title .games')!
  expect(link.getAttribute('href')).toBe('../')
  expect(getComputedStyle(link).display).not.toBe('none')
  document.body.classList.add('play')
  expect(getComputedStyle(link).display).toBe('none')
  expect(getComputedStyle(document.querySelector('#title [data-fs]')!).display).toBe('none')
  expect(game).toContain('<a class="games" href="../">All games</a>')
  // The game sets this class when the driving starts.
  expect(game).toContain("document.body.classList.add('play')")
})

test('Falldown fills the screen where the browser can, and shows no button where it cannot', () => {
  const from = new DOMParser().parseFromString(page, 'text/html')
  document.head.append(...from.querySelectorAll('style'))
  document.body.innerHTML = from.getElementById('title')!.outerHTML
  const button = document.querySelector<HTMLButtonElement>('[data-fs]')!
  expect(getComputedStyle(button).display).toBe('none')
  const ask = vi.fn(() => Promise.resolve())
  Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true })
  document.documentElement.requestFullscreen = ask
  const script = [...from.querySelectorAll('script')].find((s) => s.textContent.includes('data-fs'))!
  // The page's own script, as the browser would run it.
  const run = document.createElement('script')
  run.textContent = script.textContent
  document.body.append(run)
  expect(getComputedStyle(button).display).not.toBe('none')
  fireEvent.click(button)
  expect(ask).toHaveBeenCalledOnce()
  expect(game).toContain('<button data-fs="1">')
  document.documentElement.classList.remove('fs')
  Reflect.deleteProperty(document, 'fullscreenEnabled')
})

test('the leaves of Falldown ask for instances only where there are some', () => {
  const sway = game.match(/.{0,40}transformed\.xz\+=vec2\(\.05,\.03\).{0,130}/)![0]
  expect(sway).toContain(String.raw`#ifdef USE_INSTANCING\ntransformed.xz`)
  expect(sway).toContain(String.raw`instanceMatrix[3][0]);\n#endif`)
})
