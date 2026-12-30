import assert from "node:assert/strict"
import { ABILITY } from "../bot"
import { climbOver, type Scripts } from "./common"

export const roots: Scripts = {
  awake: (s) => s.both(s.P(15, 14), s.P(15, 16), "вход в ходы"),

  // a — юг, b — север.
  mirror: (s) => {
    const { P } = s
    s.both(P(22, 8), P(22, 26), "к первым дверям")
    s.goB(P(23, 27), "северный рычаг")
    s.use("b")
    assert.ok(s.open("south-1") && !s.open("north-1"), "рычаг открывает дверь напарнику")
    s.goA(P(28, 4), "южный рычаг")
    s.use("a")
    assert.ok(s.open("north-1"))
    s.goA(P(29, 8), "у южной двери 2")
    s.goB(P(29, 24), "северная плита")
    s.goA(P(35, 4), "за второй дверью")
    s.use("a")
    assert.ok(s.open("north-2") && s.open("south-2"))
    s.both(P(41, 15), P(41, 16), "выход из ходов", 0.5)
  },

  boulder: (s) => {
    const { P } = s
    s.both(P(42, 15), P(42, 16), "за валуном")
    const before = s.solid("stone").x
    for (let i = 0; i < 90; i++) s.step({ steer: P(60, 15) }, {})
    assert.equal(s.solid("stone").x, before, "одному валун не сдвинуть")
    s.run({ steer: P(60, 15) }, { steer: P(60, 16) }, () => s.solid("stone").y === 0, "валун в ров")
    s.both(P(55, 14), P(55, 16), "по валуну через ров")
    s.both(P(59, 15), P(59, 16), "в следующий зал")
  },

  grove: (s) => {
    const { P } = s
    s.both(P(3, 14), P(3, 16), "в роще")
    s.goA(P(24, 7), "плита")
    s.goB(P(15, 29), "северный рычаг")
    s.use("b")
    assert.ok(s.latched("north"))
    s.goB(P(12, 24), "из норы")
    s.goA(P(18, 8), "к южному лазу")
    s.goB(P(26, 3), "южный рычаг")
    s.use("b")
    assert.ok(s.latched("south") && s.open("exit"))
    s.both(P(31, 14), P(31, 16), "из рощи")
  },

  ladder: (s) => {
    const { P } = s
    s.both(P(62, 15), P(62, 16), "к уступу")
    climbOver(s, "a", "b", P(64, 15), P(66, 15, 4))
    climbOver(s, "b", "a", P(65, 15, 4), P(67, 14, 4))
    s.walk(P(75, 14), P(75, 16), "спуск")
  },

  // a держит западную плиту, b едет; потом наоборот.
  ferry: (s) => {
    const { P } = s
    const start = s.solid("raft").x
    const east = start + 7
    s.goA(P(77, 12), "плита запад")
    s.goB(P(77, 15), "b ждёт паром")
    s.run({ goto: P(75, 12) }, {}, () => s.solid("raft").x === start, "паром вернулся")
    s.steer("b", P(80, 15), "b на пароме")
    s.run({ goto: P(77, 12) }, {}, () => s.solid("raft").x === east, "паром довёз b")
    s.steer("b", P(90, 15), "b на восточном берегу")
    s.goB(P(91, 16), "b вне плиты")
    s.run({ goto: P(75, 15) }, {}, () => s.solid("raft").x === start, "паром назад")
    s.steer("a", P(80, 15), "a на пароме")
    s.run({}, { goto: P(91, 12) }, () => s.solid("raft").x === east, "b везёт a")
    s.steer("a", P(90, 15), "a на востоке")
    s.both(P(93, 14), P(93, 16), "дальше")
  },

  seesaw: (s) => {
    const { P, Q } = s
    s.go("b", P(5, 12), "b у лифта")
    s.steer("b", Q(9, 12), "b на лифте", 0.2)
    s.goA(P(4, 19), "a на плите")
    s.run({}, {}, () => s.player("b").y >= 4.9, "лифт поднял b", 200)
    s.run({}, { steer: P(16, 12) }, () => s.at("b", P(16, 12), 0.6) && s.player("b").y < 1.1, "b за стеной", 400)
    s.goA(P(6, 12), "a сходит с плиты")
    s.run({}, {}, () => s.solid("lift").y === 0, "лифт внизу", 200)
    s.steer("a", Q(9, 12), "a на лифте", 0.2)
    s.goB(P(16, 19), "b на плите")
    s.run({}, {}, () => s.player("a").y >= 4.9, "лифт поднял a", 200)
    s.run({ steer: P(18, 12) }, {}, () => s.at("a", P(18, 12), 0.6) && s.player("a").y < 1.1, "a за стеной", 400)
    s.both(P(23, 14), P(23, 16), "дальше")
  },

  gallery: (s) => {
    const { P } = s
    s.both(P(93, 16), P(94, 18), "плита галереи")
    s.run({}, {}, () => s.snapshot().solids.filter((o) => o.id.startsWith("gallery.crusher")).every((o) => o.y === 4), "корни подняты", 300)
    s.goA(P(107, 18), "через галерею")
    s.use("a")
    assert.ok(s.latched("stop"))
    s.goB(P(107, 15), "b прошёл галерею")
    s.both(P(109, 14), P(109, 16), "дальше")
  },

  centipede: (s) => {
    const { P } = s
    s.sneak("a", P(24, 9), "a в нишу")
    s.sneak("b", P(25, 9), "b в нишу")
    s.run({ goto: P(23, 3) }, { goto: P(25, 3) }, () => s.at("a", P(23, 3), 0.6) && s.at("b", P(25, 3), 0.6), "прогрызли нору")
    s.use("a")
    assert.ok(s.latched("hush") && s.open("exit"))
    s.both(P(31, 14), P(31, 16), "из хода")
  },

  sluice: (s) => {
    const { P } = s
    s.both(P(13, 5), P(13, 25), "к замкам")
    s.together()
    assert.ok(s.open("exit"), "два замка разом")
    s.both(P(25, 14), P(25, 16), "из шлюза")
  },

  shaft: (s) => {
    const { Q } = s
    const foot = { a: Q(9.66, 15.4), b: Q(9.66, 16.4) }
    s.walk(foot.a, foot.b, "к стене ствола", 0.1)
    s.run(
      { steer: foot.a, my: 1, buttons: ABILITY },
      { steer: foot.b, my: 1, buttons: ABILITY },
      () => s.player("a").y > 6 && s.player("b").y > 6,
      "прогрызли пробки",
    )
    s.run(
      { steer: Q(17.5, 15.4), my: 1 },
      { steer: Q(17.5, 16.4), my: 1 },
      () => s.player("a").x > s.dx + 17 && s.player("b").x > s.dx + 17,
      "выбрались из ствола",
    )
  },

  seed: (s) => {
    const { P } = s
    s.both(P(112, 8), P(112, 6), "у грота")
    s.goB(P(112, 4), "семя")
    s.use("b")
    assert.ok(s.player("b").carrying)
    // Копатель не отходит от света: идут вместе.
    s.both(P(116, 15), P(115, 15), "свет и копатель вместе")
    s.both(P(122, 15), P(121, 15), "копатель пробивает тоннель", 0.6)
    s.goB(P(128, 13), "гнездо")
    s.use("b")
    assert.ok(s.latched("nest") && s.open("tunnel"))
    s.both(P(129, 15), P(129, 16), "вход в тоннель")
    s.run({ goto: P(151, 15) }, { goto: P(151, 15) }, () => s.at("a", P(151, 15), 0.6) && s.at("b", P(151, 15), 0.6), "спаслись от обвала", 2400)
    s.wait(2)
    assert.equal(s.snapshot().objects.chase, null)
    s.both(P(155, 14), P(155, 16), "к стволу")
  },

  cocoon: {
    needs: ["seed.nest"],
    run: (s) => {
      s.cocoon(s.P(158, 15, 7), s.P(159, 16, 7))
      assert.equal(s.snapshot().phase, "morph")
    },
  },
}
