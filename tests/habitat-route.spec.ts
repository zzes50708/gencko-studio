import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createRoute, deck, denX } from '../utils/habitat-route'

describe('飼養箱中守宮的移動', () => {
  for (const small of [true, false])
    for (const natural of [true, false])
      for (const soil of [true, false]) {
        it(
          [small ? '40' : '60', natural ? '造景缸' : '新手入門', soil ? '椰纖土' : '廚房紙巾'].join(
            ' / '
          ),
          () => {
            const route = createRoute(small, natural, soil && natural)
            const head = new Vector3(),
              previous = new Vector3(),
              torso = new Vector3()
            const pauses = new Map<string, Vector3>()
            let jump = 0,
              restChange = 0,
              leftRight = 0,
              depth = 0
            for (let i = 0; i < 90 * 30; i++) {
              const previousRest = route.state.rest
              route.advance(1 / 30)
              const { s, rest, activity } = route.state
              restChange = Math.max(restChange, Math.abs(previousRest - rest))
              route.sample(s, 0, head)
              route.sample(s - 0.88, 0, torso)
              if (i > 0) jump = Math.max(jump, head.distanceTo(previous))
              previous.copy(head)
              leftRight = Math.max(leftRight, Math.abs(head.x))
              depth = Math.max(depth, Math.abs(head.z))
              if (rest === 1 && !pauses.has(activity)) {
                pauses.set(activity, head.clone())
                if (activity === '躲進躲避屋') expect(torso.z).toBeLessThan(-0.55)
              }
            }
            expect(jump).toBeLessThan(0.05)
            expect(restChange).toBeLessThan(0.2)
            expect(leftRight).toBeLessThan(small ? 1.9 : 2.9)
            expect(depth).toBeLessThan(1.4)
            const cave = pauses.get('躲進躲避屋')!
            const center = natural ? denX(small) : small ? 0.92 : 1.76
            expect(Math.abs(cave.x - center)).toBeLessThan(0.42)
            expect(cave.z).toBeLessThan(-0.5)
            expect(pauses.get('探頭觀察')!.z).toBeGreaterThan(0.3)
            if (natural) expect(pauses.get('攀上沉木')!.y).toBeGreaterThan(deck(small) * 0.96)
            else expect(pauses.has('攀上沉木')).toBe(false)
          }
        )
      }
})
