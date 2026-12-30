import assert from "node:assert/strict"
import type { Scripts } from "./common"

export const deep: Scripts = {
  reef: (s) => {
    const { P } = s
    s.swim(P(7, 11, 10), P(7, 12, 10), "к верху стены")
    s.swim(P(13, 11, 10), P(13, 12, 10), "над стеной")
    s.swim(P(13, 11, 3), P(13, 12, 3), "ко дну")
    s.swim(P(19, 11, 3), P(19, 12, 3), "под стеной")
    s.swim(P(25, 11, 4), P(25, 12, 4), "дальше")
  },

  drift: (s) => {
    const { P } = s
    s.swim(P(5, 4, 4), P(5, 12, 4), "перед течением")
    s.swimOne("a", P(12, 5, 4), "a над скалой")
    s.cling("a", P(12, 8, 4), "a за скалу", () => {
      s.swimOne("b", P(8, 10, 4), "b к быстрине", { buttons: 2 })
      s.swimOne("b", P(22, 10, 4), "b в тени", { buttons: 2 })
    })
    s.use("b")
    assert.ok(s.latched("still"))
    s.swim(P(27, 11, 4), P(27, 12, 4), "дальше")
  },

  shells: (s) => {
    const { P } = s
    s.swim(P(5, 11, 4), P(5, 12, 4), "к ракушечнику")
    s.ram([P(10, 11, 4)], () => s.at("a", P(10, 11, 4), 0.6), "a пробил")
    s.swimOne("b", P(10, 11, 4), "b следом")
    s.swim(P(14, 11, 4), P(14, 11, 4), "к плите")
    s.ram([P(19, 11, 4), P(19, 11, 4)], () => s.at("a", P(19, 11, 4), 0.6) && s.at("b", P(19, 11, 4), 0.6), "вдвоём пробили")
    s.swim(P(25, 11, 4), P(25, 12, 4), "дальше")
  },

  pearl: (s) => {
    const { P } = s
    s.swim(P(11, 16, 2), P(11, 15, 2), "к жемчужине")
    s.use("a")
    s.use("b")
    assert.ok(s.item("pearl").helperId)
    s.swim(P(17, 12, 7), P(17, 11, 7), "вверх с жемчужиной")
    s.swim(P(23, 11, 6), P(23, 12, 6), "к раковине")
    s.use("a")
    assert.ok(s.latched("shell") && s.open("door"))
    s.swim(P(27, 11, 7), P(27, 12, 7), "к выходу")
    s.swim(P(31, 11, 4), P(31, 12, 4), "дальше")
  },

  abyss: (s) => {
    const { P } = s
    s.swim(P(9, 5, 1), P(9, 18, 1), "на плиты")
    s.run({}, {}, () => s.open("door"), "бездна открылась")
    s.swim(P(12, 11, 4), P(12, 12, 4), "к проходу")
    s.swim(P(23, 11, 4), P(23, 12, 4), "дальше")
  },

  kelp: (s) => {
    const { P } = s
    s.swim(P(8, 4, 9), P(8, 6, 9), "над кронами")
    s.swimOne("a", P(8, 5, 10), "a к верхнему огню")
    s.use("a")
    assert.ok(s.latched("crown"))
    s.swim(P(16, 16, 10), P(16, 17, 10), "к гроту")
    s.swim(P(17, 16, 1), P(17, 17, 1), "ко входу грота")
    s.ram([undefined as never, P(20, 17, 1)], () => s.at("b", P(20, 17, 1), 0.6), "b пробил пробку")
    s.use("b")
    assert.ok(s.latched("grotto"))
    s.swimOne("b", P(17, 17, 1), "b из грота")
    s.swim(P(16, 13, 10), P(16, 12, 10), "вверх")
    s.swim(P(24, 4, 10), P(25, 6, 10), "к тени")
    s.swimOne("a", P(24, 4, 3), "a к третьему огню")
    s.use("a")
    assert.ok(s.latched("shade") && s.open("door"))
    s.swimOne("a", P(24, 6, 5), "a вверх")
    s.swim(P(26, 11, 5), P(26, 12, 5), "к выходу")
    s.swim(P(29, 11, 5), P(29, 12, 5), "дальше")
  },

  wreck: (s) => {
    const { P, Q } = s
    s.swimOne("a", P(5, 11, 9), "a над палубой")
    s.swimOne("a", Q(11, 12, 9), "a над люком")
    s.swimOne("a", Q(11, 12, 3), "a в трюм")
    s.swimOne("a", P(12, 14, 1), "a к рычагу")
    s.use("a")
    assert.ok(s.open("side"))
    s.swimOne("b", P(6, 11, 2), "b у боковой двери")
    s.swimOne("b", P(13, 11, 2), "b в трюме")
    s.swim(P(19, 11, 2), P(19, 12, 2), "к якорю")
    s.use("a")
    s.use("b")
    assert.ok(s.item("anchor").helperId)
    s.swim(P(10, 11, 2), P(10, 12, 2), "к двери")
    s.swim(P(5, 11, 2), P(5, 12, 2), "из корпуса")
    s.swim(P(6, 11, 9), P(6, 12, 9), "над кораблём")
    s.swim(P(25, 11, 9), P(25, 12, 9), "за кормой")
    s.swim(P(25, 11, 1), P(25, 12, 1), "к лебёдке")
    assert.ok(s.item("anchor").helperId, "якорь донесли")
    s.use("a")
    assert.ok(s.latched("winch") && s.open("door"), JSON.stringify([s.item("anchor"), s.snapshot().players.map((o) => [o.x, o.y, o.z])]))
    s.swim(P(27, 11, 5), P(27, 12, 5), "к выходу")
    s.swim(P(31, 11, 4), P(31, 12, 4), "дальше")
  },

  vents: (s) => {
    const { P } = s
    s.swimOne("a", P(4, 6, 1), "a на плиту")
    s.swimOne("b", P(17, 10, 3), "b переплыл")
    s.swimOne("b", P(17, 6, 1), "b на дальней плите")
    s.swimOne("a", P(18, 10, 3), "a переплыл")
    // a держит струю телом, b плывёт над ним.
    s.cling("a", P(22, 11, 1), "a замер в струе", () => {
      s.swimOne("b", P(20, 11, 3), "b перед гейзером", { buttons: 2 })
      s.swimOne("b", P(27, 11, 3), "b над напарником", { buttons: 2 })
    })
    s.use("b")
    assert.ok(s.latched("cap"))
    s.swim(P(31, 11, 4), P(31, 12, 4), "дальше")
  },

  moray: (s) => {
    const { P } = s
    s.swim(P(7, 11, 3), P(7, 11, 3), "к первой стене")
    s.ram([P(13, 11, 3)], () => s.at("a", P(13, 11, 3), 0.6), "a пробил ракушечник")
    s.swimOne("b", P(13, 11, 3), "b следом")
    s.swim(P(15, 11, 1), P(15, 11, 1), "к нижней щели")
    s.swim(P(20, 11, 1), P(20, 11, 1), "под скалой")
    s.swim(P(22, 11, 7), P(22, 11, 7), "вверх")
    s.swim(P(27, 11, 7), P(27, 11, 7), "над скалой")
    s.swim(P(29, 11, 3), P(29, 11, 3), "к пробке")
    s.ram([P(34, 11, 3), P(34, 11, 3)], () => s.at("a", P(34, 11, 3), 0.7) && s.at("b", P(34, 11, 3), 0.7), "двойной рывок")
    s.ram([P(42, 11, 3), P(42, 11, 3)], () => s.at("a", P(42, 11, 3), 0.7) && s.at("b", P(42, 11, 3), 0.7), "последняя стена")
    s.wait(2)
    assert.ok(s.latched("hunt"), "мурена отстала")
    s.swim(P(47, 11, 4), P(47, 12, 4), "дальше")
  },

  cove: (s) => {
    s.swim(s.P(5, 11, 4), s.P(5, 12, 4), "к отмели")
    s.cocoon3(s.P(11, 11, 2), s.P(11, 12, 2))
    assert.equal(s.snapshot().phase, "morph")
  },
}
