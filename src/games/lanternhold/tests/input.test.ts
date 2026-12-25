import { expect, it } from 'vitest'
import { Input } from '../input'

it('Cmd on a Mac leaves no key held, although the browser never reports its release', () => {
  const input = new Input()
  input.keyDown('KeyW')
  input.keyDown('KeyJ')
  expect(Math.hypot(input.move().x, input.move().y)).toBeCloseTo(1)
  input.keyUp('MetaLeft')
  expect(Math.hypot(input.move().x, input.move().y)).toBe(0)
  input.used(false)
  expect(input.melee(true)).toBe(false)
  input.keyDown('KeyW')
  expect(Math.hypot(input.move().x, input.move().y)).toBeCloseTo(1)
})
