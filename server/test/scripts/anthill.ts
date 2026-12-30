import assert from "node:assert/strict"
import { climbOver, type Scripts } from "./common"

export const anthill: Scripts = {
  garden: (s) => s.hopBoth(s.P(19, 13), s.P(19, 14), "через террасы"),

  stream: (s) => {
    const { P } = s
    s.hop("a", P(19, 18), "к первому листу")
    s.use("a")
    assert.ok(s.player("a").carrying)
    s.go("a", P(22, 13), "лист к ручью")
    s.use("a")
    assert.ok(s.latched("s1") && !s.latched("s2"))
    s.goB(P(24, 13), "b на полмоста")
    s.hop("b", P(28, 13), "b перепрыгивает остаток")
    s.goB(P(31, 3), "второй лист")
    s.use("b")
    s.goB(P(27, 13), "лист с того берега")
    s.use("b")
    assert.ok(s.latched("s2"), "мост достроен")
    s.both(P(36, 13), P(36, 14), "по мосту")
  },

  branch: (s) => {
    const { P } = s
    s.both(P(39, 17), P(39, 18), "к ветке")
    s.use("a")
    const lying = s.item("log").x
    for (let i = 0; i < 6; i++) s.step({ goto: P(40, 17) }, {})
    assert.equal(s.item("log").x, lying, "одному не унести")
    s.use("b")
    assert.ok(s.item("log").carrierId && s.item("log").helperId)
    s.both(P(44, 13), P(44, 14), "несём вдвоём")
    s.use("a")
    assert.ok(s.latched("s"))
    s.both(P(54, 13), P(54, 14), "через промоину")
  },

  bark: (s) => {
    const { P } = s
    climbOver(s, "a", "b", P(57, 13), P(59, 13, 4))
    climbOver(s, "b", "a", P(58, 13, 4), P(60, 12, 4))
    s.walk(P(69, 13), P(69, 14), "спуск")
  },

  gate: (s) => {
    const { P } = s
    s.both(P(69, 7), P(69, 8), "за камешком")
    s.run({ steer: P(76, 7) }, { steer: P(76, 8) }, () => s.solid("pebble").x >= s.dx + 74, "камень на плиту")
    assert.ok(s.open("hold"))
    s.both(P(81, 13), P(81, 14), "в муравейник")
    s.goA(P(81, 11), "рычаг")
    s.use("a")
    s.both(P(84, 13), P(84, 14), "дальше")
  },

  lift: (s) => {
    const { P, Q } = s
    s.go("a", P(91, 13), "a к площадке")
    s.steer("a", Q(93.5, 13.5), "a на площадке", 0.3)
    s.goB(P(89, 11), "b у рычага")
    s.use("b")
    s.run({}, {}, () => s.player("a").y >= 3.9, "подъём", 200)
    s.steer("a", P(98, 13, 4), "a наверху")
    s.run({}, {}, () => s.solid("platform").y === -2, "площадка вернулась", 400)
    // Теперь b: рычаг и бегом на уходящую площадку.
    s.use("b")
    s.run({}, { steer: Q(93.5, 13.5), my: 1 }, () => s.player("b").y >= 3.9, "b поднялся", 300)
    s.steer("b", P(98, 14, 4), "b наверху")
  },

  brood: (s) => {
    const { P } = s
    s.both(P(100, 8, 4), P(100, 9, 4), "к кладке")
    s.use("a")
    s.use("b")
    assert.ok(s.item("eggs").helperId)
    s.both(P(100, 13, 4), P(100, 14, 4), "обход стенки")
    s.both(P(105, 13, 4), P(105, 14, 4), "к гнезду")
    s.use("a")
    assert.ok(s.latched("cradle") && s.open("door"))
    s.both(P(109, 13, 4), P(109, 14, 4), "в проход")
  },

  guard: (s) => {
    s.both(s.P(113, 9, 4), s.P(113, 18, 4), "защита яслей")
    assert.ok(s.open("door"))
    s.both(s.P(118, 13, 4), s.P(118, 14, 4), "дальше")
  },

  tunnels: (s) => {
    const { P } = s
    s.both(P(3, 12, 4), P(3, 15, 4), "вход в лабиринт")
    s.goA(P(22, 4, 4), "северный рычаг")
    s.use("a")
    assert.ok(s.open("south-bar"))
    s.sneak("b", P(22, 23, 4), "мимо паука", 3, true)
    s.use("b")
    assert.ok(s.open("hall-bar"))
    s.sneak("b", P(3, 22, 4), "обратно", 3, true)
    s.both(P(20, 12, 4), P(20, 14, 4), "в зал")
    s.both(P(27, 12, 4), P(27, 14, 4), "из лабиринта")
  },

  chasm: (s) => {
    const { P, Q } = s
    s.go("a", P(2, 7, 4), "a к стеблю")
    s.run({ steer: P(4, 7, 7), my: 1 }, {}, () => s.at("a", P(4, 7, 7)) && s.player("a").grounded, "a на стебле")
    s.use("a")
    assert.ok(s.player("a").carrying, "прут взят")
    s.steer("a", Q(5.6, 9.5, 4), "спуск со стебля", 0.3)
    s.go("a", P(7, 13, 4), "прут к берегу")
    s.use("a")
    assert.ok(s.latched("s1"))
    s.goB(P(2, 22, 4), "за лепестком")
    s.use("b")
    s.goB(P(10, 13, 4), "лепесток на мост")
    s.use("b")
    assert.ok(s.latched("s2"))
    s.both(P(2, 13, 4), P(2, 14, 4), "к доске")
    s.use("a")
    s.use("b")
    assert.ok(s.item("plank").helperId)
    s.both(P(13, 13, 4), P(13, 14, 4), "несём доску")
    s.use("a")
    assert.ok(s.latched("s3"))
    s.both(P(29, 12, 4), P(29, 14, 4), "через пропасть")
  },

  granary: (s) => {
    const { P } = s
    s.both(P(4, 7, 4), P(4, 8, 4), "к ячменю")
    s.run({ steer: P(16, 7, 4) }, { steer: P(16, 8, 4) }, () => s.solid("barley").x >= s.dx + 14, "ячмень на плите")
    s.both(P(15, 9, 4), P(16, 9, 4), "к пшенице")
    s.run({ steer: P(15, 20, 4) }, { steer: P(16, 20, 4) }, () => s.solid("wheat").z >= 18, "пшеница на плите")
    assert.ok(s.open("door"))
    s.both(P(19, 13, 4), P(19, 14, 4), "к двери")
    s.both(P(23, 12, 4), P(23, 14, 4), "из кладовой")
  },

  collapse: (s) => {
    const { P } = s
    s.parkour(P(34, 11, 4), P(34, 14, 4), "бегство")
    s.parkour(null, P(38, 16, 4), "b держит с той стороны")
    s.parkour(P(40, 13, 4), null, "a проходит")
    s.wait(2)
    assert.equal(s.snapshot().objects.chase, null)
    s.both(P(43, 12, 4), P(43, 14, 4), "в колодец")
  },

  chimney: (s) => {
    const { P, Q } = s
    climbOver(s, "a", "b", P(5, 13, 4), P(7, 13, 7))
    climbOver(s, "b", "a", P(6, 13, 7), P(8, 12, 7))
    s.run(
      { steer: Q(17.5, 12.5, 10), my: 1 },
      { steer: Q(17.5, 14.5, 10), my: 1 },
      () => s.player("a").x > s.dx + 17 && s.player("b").x > s.dx + 17,
      "выбрались из колодца",
    )
  },

  moult: (s) => {
    s.cocoon(s.P(7, 13, 10), s.P(8, 14, 10))
    assert.equal(s.snapshot().phase, "morph")
  },
}
