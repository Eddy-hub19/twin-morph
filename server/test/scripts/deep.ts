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
    s.cocoon3(P(18, 11, 4), P(18, 12, 4))
  },
}
