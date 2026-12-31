import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { App } from './App'

beforeEach(() => {
  window.location.hash = ''
  localStorage.clear()
})

test('every game is listed with a link, a description and a picture of its own', () => {
  render(<App />)
  const links = screen.getAllByRole('link')
  expect(links.map((a) => a.getAttribute('aria-label'))).toEqual(['Play Lanternhold', 'Play Wrong Way, Penguin', 'Play Falldown'])
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['#/lanternhold', '#/wrong-way-penguin', '/falldown/index.html'])
  for (const a of links) {
    for (const id of a.getAttribute('aria-describedby')!.split(' ')) expect(document.getElementById(id)?.textContent).toBeTruthy()
  }
  const pictures = links.map((a) => a.querySelector('img')?.getAttribute('src'))
  expect(pictures.every(Boolean)).toBe(true)
  expect(new Set(pictures).size).toBe(3)
})

const names = () => screen.getAllByRole('link').map((a) => a.getAttribute('aria-label'))

test('the game opened last comes first', () => {
  const { unmount } = render(<App />)
  fireEvent.click(screen.getByRole('link', { name: 'Play Falldown' }))
  unmount()
  render(<App />)
  expect(names()).toEqual(['Play Falldown', 'Play Lanternhold', 'Play Wrong Way, Penguin'])
})

test('a game with something saved says Continue', () => {
  localStorage.setItem('wrong-way-penguin.walk', '{}')
  localStorage.setItem('falldown.v2', JSON.stringify({ ch: 0, got: [true], trail: null }))
  render(<App />)
  expect(names()).toEqual(['Play Lanternhold', 'Continue Wrong Way, Penguin', 'Continue Falldown'])
})

test('a Falldown just begun, or a broken save, is not something to continue', () => {
  localStorage.setItem('falldown.v2', JSON.stringify({ ch: 0, got: [], trail: { found: 0 } }))
  const { unmount } = render(<App />)
  expect(names()).toContain('Play Falldown')
  unmount()
  localStorage.setItem('falldown.v2', 'rubbish')
  render(<App />)
  expect(names()).toContain('Play Falldown')
})
