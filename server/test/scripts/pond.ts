import assert from "node:assert/strict"
import { ABILITY } from "../bot"
import type { Scripts } from "./common"

export const pond: Scripts = {
  shallows: (s) => s.hopBoth(s.P(23, 9, 3), s.P(23, 13, 3), "через заводь"),

  ledge: (s) => {
    const { P } = s
    s.goB(P(24, 11, 3), "b за бревном")
    s.run({}, { steer: P(30, 11, 3) }, () => s.solid("log").x >= s.dx + 27, "бревно к уступу")
    s.run({}, { steer: P(27, 11, 4), my: 1 }, () => s.at("b", P(27, 11, 4)) && s.player("b").grounded, "b на бревне")
    s.run({}, { steer: P(28, 11, 7), my: 1 }, () => s.at("b", P(28, 11, 7), 0.3) && s.player("b").grounded, "b на уступе")
    s.steer("a", P(26, 9, 3), "a под уступом")
    s.press("b", ABILITY)
    s.run({}, {}, () => s.player("a").pullFor === 0, "язык тянет")
    assert.ok(s.player("a").y >= 6.9, `a на уступе, а не ${s.player("a").y}`)
    s.hopBoth(P(44, 11, 3), P(44, 12, 3), "дальше")
  },

  lilies: (s) => {
    const { P, Q } = s
    const pads = [Q(7, 11.5, 3), Q(11, 11.5, 3), Q(15, 11.5, 3), Q(19, 11.5, 3), Q(23, 11.5, 3), Q(26.5, 11.5, 3)]
    for (const [me, other, hold, holdAt] of [["b", "a", P(3, 15, 3), "near"], ["a", "b", P(27, 15, 3), "far"]] as const) {
      const route = me === "b" ? pads : [...pads].reverse().slice(1).concat(Q(2.5, 11.5, 3))
      s.go(other, hold, `${holdAt}: держит корень`)
      s.run({}, {}, () => s.solid("rise").y === 2, "средняя всплыла", 200)
      if (me === "b") s.go(me, P(4, 11, 3), "на старт")
      for (const [i, pad] of route.entries()) s.hop(me, pad, `${me}: кувшинка ${i}`)
      if (me === "b") s.go(me, P(27, 9, 3), "сошёл")
    }
    s.go("a", P(3, 11, 3), "a на берегу")
    // Обратно для a: теперь корень держит b на дальнем берегу.
    s.go("b", P(27, 15, 3), "b держит дальний корень")
    s.run({}, {}, () => s.solid("rise").y === 2, "средняя всплыла", 200)
    for (const [i, pad] of pads.entries()) s.hop("a", pad, `a: кувшинка обратно ${i}`)
    s.both(P(31, 11, 3), P(31, 12, 3), "дальше")
  },

  river: (s) => {
    const { P, Q } = s
    s.goA(P(3, 6, 3), "a целится")
    s.goB(P(4, 11, 3), "b у воды")
    s.aim("a", P(9, 5, 3))
    s.press("a", ABILITY)
    assert.ok(s.latched("sluice"), "язык дёрнул рычаг")
    s.hop("b", Q(26, 10.5, 3), "b переплыл")
    s.goB(P(27, 8, 3), "стоп-рычаг")
    s.use("b")
    assert.ok(s.latched("stop"))
    s.hop("a", Q(26, 9.5, 3), "a переплыл")
    s.both(P(31, 11, 3), P(31, 12, 3), "дальше")
  },

  lock: (s) => {
    const { P } = s
    s.goA(P(47, 8, 3), "рычаг шлюза")
    s.use("a")
    s.hop("b", P(60, 15, 3), "b на плиту")
    s.run({}, {}, () => s.open("door"), "шлюз")
    s.hop("a", P(61, 11, 3), "a к шлюзу")
    s.hopBoth(P(66, 10, 3), P(66, 13, 3), "за шлюз")
  },

  dragonflies: (s) => {
    const { P } = s
    s.both(P(14, 6, 3), P(14, 17, 3), "на луг")
    s.hunt("a", "n", P(22, 6, 3))
    s.hunt("b", "s", P(22, 17, 3))
    assert.ok(s.open("door"))
    s.both(P(29, 11, 3), P(29, 12, 3), "с луга")
  },

  island: (s) => {
    const { P } = s
    s.both(P(67, 16, 3), P(67, 17, 3), "за остров")
    s.sneak("a", P(73, 16, 3), "a мимо сторожа")
    s.use("a")
    assert.ok(s.latched("raft"))
    s.sneak("b", P(73, 17, 3), "b мимо сторожа")
    s.hopBoth(P(82, 16, 3), P(82, 17, 3), "через заводь")
    s.both(P(86, 11, 3), P(86, 12, 3), "дальше")
  },

  waterfall: (s) => {
    const { P } = s
    s.go("a", P(5, 11, 3), "a под корягой")
    s.go("b", P(5, 13, 3), "b рядом")
    s.aim("a", P(8, 11, 9))
    s.press("a", ABILITY)
    s.run({}, {}, () => s.player("a").pullFor === 0 && s.player("a").grounded, "a наверху")
    assert.ok(s.player("a").y >= 7.9, `a на водопаде: ${s.player("a").y}`)
    s.steer("a", P(9, 13, 8), "a у края")
    s.aim("a", P(5, 13, 3))
    s.press("a", ABILITY)
    s.run({}, {}, () => s.player("b").pullFor === 0 && s.player("b").grounded, "b подтянут")
    assert.ok(s.player("b").y >= 7.9, `b на водопаде: ${s.player("b").y}`)
    s.walk(P(17, 11, 3), P(17, 12, 3), "спуск")
    s.both(P(21, 11, 3), P(21, 12, 3), "дальше")
  },

  pike: (s) => {
    const { Q } = s
    s.dive(Q(13.5, 6.5, 1), Q(13.5, 17.5, 1), () => s.open("door"), "обе плиты на дне")
    s.hopBoth(s.P(25, 10, 3), s.P(25, 13, 3), "на берег")
    s.both(s.P(29, 11, 3), s.P(29, 12, 3), "дальше")
  },

  clutch: (s) => {
    const { P } = s
    s.both(P(4, 7, 3), P(4, 8, 3), "к икре")
    s.use("a")
    s.use("b")
    assert.ok(s.item("spawn").helperId)
    s.haul(P(6, 10, 3), P(6, 11, 3), "к воде")
    s.haul(P(21, 11, 3), P(21, 12, 3), "через заводь")
    assert.ok(s.item("spawn").helperId, "икра всё ещё в лапах")
    s.use("a")
    assert.ok(s.latched("nest") && s.open("door"))
    s.both(P(29, 11, 3), P(29, 12, 3), "дальше")
  },

  flood: (s) => {
    const { P } = s
    s.parkour(P(26, 11, 3), P(26, 13, 3), "по корягам")
    s.parkour(P(28, 11, 3), P(28, 13, 3), "к обрыву")
    s.aim("a", P(30, 11, 9))
    s.press("a", ABILITY)
    s.run({}, {}, () => s.player("a").pullFor === 0 && s.player("a").grounded, "a наверху")
    s.steer("a", P(30, 13, 8), "a у края", 0.3)
    s.aim("a", P(28, 13, 3))
    s.press("a", ABILITY)
    s.run({}, {}, () => s.player("b").pullFor === 0 && s.player("b").grounded, "b подтянут")
    s.walk(P(39, 11, 3), P(39, 13, 3), "спаслись")
    s.wait(2)
    assert.equal(s.snapshot().objects.chase, null)
    s.both(P(45, 11, 3), P(45, 12, 3), "дальше")
  },

  spring: (s) => {
    const { P } = s
    s.both(P(81, 9, 3), P(81, 14, 3), "к плитам")
    s.run({}, {}, () => s.open("plates"), "обе плиты")
    s.both(P(83, 11, 3), P(83, 12, 3), "к проходу")
    s.hopBoth(P(86, 11, 3), P(86, 12, 3), "за решётку")
    s.hopBoth(P(90, 9, 3), P(90, 14, 3), "через заводь")
    s.aim("a", P(92, 7, 4))
    s.aim("b", P(92, 16, 4))
    s.volley()
    assert.ok(s.open("heart"), "два замка разом")
    s.cocoon(P(98, 11, 3), P(98, 12, 3))
    assert.equal(s.snapshot().phase, "morph")
  },
}
