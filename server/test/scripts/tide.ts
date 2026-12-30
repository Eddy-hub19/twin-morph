import assert from "node:assert/strict"
import { INTERACT } from "../bot"
import type { Scripts } from "./common"

export const tide: Scripts = {
  beach: (s) => {
    const { P } = s
    s.both(P(11, 10), P(11, 13), "сквозь песок")
    s.both(P(17, 10), P(17, 13), "сквозь ракушечник")
    s.sneak("a", P(20, 6), "a к рычагу")
    s.use("a")
    assert.ok(s.latched("shell") && s.open("door"))
    s.hopBoth(P(23, 11, 3), P(23, 12, 3), "на ступени")
    s.walk(P(27, 11, 3), P(27, 12, 3), "дальше")
  },

  basin: (s) => {
    const { P } = s
    s.run({}, {}, () => s.snapshot().objects.tides.length === 0, "отлив", 600)
    s.walk(P(15, 10, 1), P(15, 13, 1), "спуск в чашу")
    s.hop("a", P(18, 10, 2), "a на плот")
    s.hop("b", P(18, 13, 2), "b на плот")
    s.run({}, {}, () => s.player("a").y >= 4.9 && s.player("b").y >= 4.9, "вода подняла", 600)
    s.hopBoth(P(22, 10, 5), P(22, 13, 5), "на уступ")
    s.walk(P(31, 11, 1), P(31, 12, 1), "дальше")
  },

  rockfall: (s) => {
    const { P, Q } = s
    s.both(P(5, 11), P(5, 12), "перед камнями")
    for (const x of [8, 14, 20]) {
      const stone = () => s.solid(`stone-${x}`)
      const under = Q(x + 1, 11.5)
      // a заходит, пока камень высоко, и подставляет панцирь.
      s.run({}, {}, () => stone().y > 3.9, `камень ${x} наверху`, 600)
      s.steer("a", under, `a под камнем ${x}`, 0.2)
      s.run({ buttons: INTERACT }, {}, () => stone().y < 1.8, `панцирь держит ${x}`, 600)
      s.run({ buttons: INTERACT }, { steer: P(x + 3, 11) }, () => s.at("b", P(x + 3, 11)), `b под камнем ${x}`, 300)
      assert.ok(!s.player("a").downed && !s.player("b").downed)
      // Первый выходит следом за вторым.
      s.steer("a", P(x + 3, 12), `a вышел ${x}`)
    }
    s.go("b", P(25, 12), "b к тормозу")
    s.use("b")
    assert.ok(s.latched("brake"))
    s.both(P(31, 11), P(31, 12), "дальше")
  },

  lagoon: (s) => {
    const { P, Q } = s
    s.both(P(17, 12), P(19, 12), "к сетям")
    s.both(P(17, 17), P(19, 17), "прорезали")
    s.use("a")
    s.use("b")
    assert.ok(s.item("anchor").helperId)
    s.both(P(17, 11), P(19, 11), "из сетей")
    s.walk(Q(17, 9), Q(19, 9), "в обход")
    s.walk(Q(11.9, 6.5), Q(13.1, 6.5), "к расселине", 0.25)
    s.use("a")
    assert.ok(s.latched("cleft"), JSON.stringify([s.item("anchor"), s.snapshot().players.map((o) => [o.x, o.y, o.z, o.carrying])]))
    s.cocoon(P(25, 11), P(25, 12))
    assert.equal(s.snapshot().phase, "morph")
  },
}
