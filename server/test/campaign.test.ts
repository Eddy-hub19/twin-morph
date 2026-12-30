/** Боты проходят каждый уровень целиком обычным вводом. */
import assert from "node:assert/strict"
import { test } from "node:test"
import { ABILITY, INTERACT } from "./bot"
import { createPair, P, type Pair } from "./harness"
import type { Vec3 } from "../../shared/sim3d/types"

function helpers(game: Pair) {
  const { run, at, snapshot } = game
  return {
    open: (id: string) => snapshot().objects.openGates.includes(id),
    latched: (id: string) => snapshot().objects.latched.includes(id),
    goA: (p: Vec3, label: string) => run({ goto: p }, {}, () => at("a", p), label),
    goB: (p: Vec3, label: string) => run({}, { goto: p }, () => at("b", p), label),
    both: (a: Vec3, b: Vec3, label: string) => run({ goto: a }, { goto: b }, () => at("a", a) && at("b", b), label),
  }
}

/** Живая лестница: base замирает у стены, climber лезет на неё и уходит дальше. */
function climbOver(game: Pair, base: "a" | "b", climber: "a" | "b", baseSpot: Vec3, top: Vec3) {
  const orders = (b: object, c: object) => (base === "a" ? ([b, c] as const) : ([c, b] as const))
  game.run(...orders({ goto: baseSpot }, {}), () => game.at(base, baseSpot), "опора встала")
  game.run(
    ...orders({ buttons: INTERACT }, { steer: top, my: 1 }),
    () => game.at(climber, top) && game.player(climber).y >= top.y - 0.05,
    "напарник залез",
    400,
  )
}

export function playRoots(game: Pair) {
  const { run, at, press, player, snapshot } = game
  const { open, latched, goA, goB, both } = helpers(game)

  // 1–2. Пробуждение и зеркальные ходы: a — юг, b — север.
  both(P(15, 14), P(15, 16), "вход в ходы")
  both(P(22, 8), P(22, 26), "к первым дверям")
  goB(P(23, 27), "северный рычаг")
  press("b", INTERACT)
  assert.ok(open("g-south-1") && !open("g-north-1"), "рычаг открывает дверь напарнику")
  goA(P(28, 4), "южный рычаг")
  press("a", INTERACT)
  assert.ok(open("g-north-1"))
  goA(P(29, 8), "у южной двери 2")
  goB(P(29, 24), "северная плита")
  run({ goto: P(35, 4) }, {}, () => at("a", P(35, 4)), "за второй дверью")
  press("a", INTERACT)
  assert.ok(open("g-north-2") && open("g-south-2"))

  // 3. Валун вдвоём.
  both(P(39, 15), P(39, 16), "выход из ходов")
  both(P(42, 15), P(42, 16), "за валуном")
  const boulder = () => snapshot().solids.find((s) => s.id === "boulder")!
  for (let i = 0; i < 90; i++) game.step({ steer: P(60, 15) }, {})
  assert.equal(boulder().x, 44, "одному валун не сдвинуть")
  run({ steer: P(60, 15) }, { steer: P(60, 16) }, () => boulder().y === 0, "валун в ров")
  assert.equal(boulder().x, 48)
  both(P(55, 14), P(55, 16), "по валуну через ров")

  // 4. Живая лестница.
  climbOver(game, "a", "b", P(64, 15), P(66, 15, 4))
  climbOver(game, "b", "a", P(65, 15, 4), P(67, 14, 4))
  run({ steer: P(75, 14) }, { steer: P(75, 16) }, () => at("a", P(75, 14)) && at("b", P(75, 16)), "спуск")

  // 5. Паром: a держит западную плиту, b едет; потом наоборот.
  const ferry = () => snapshot().solids.find((s) => s.id === "ferry")!
  goA(P(77, 12), "плита запад")
  goB(P(77, 15), "b ждёт паром")
  // Пока a на плите, паром уходит; возвращаем его, чтобы b встал на борт.
  run({ goto: P(75, 12) }, {}, () => ferry().x === 79, "паром вернулся")
  run({}, { steer: P(80, 15) }, () => at("b", P(80, 15)), "b на пароме")
  run({ goto: P(77, 12) }, {}, () => ferry().x === 86, "паром довёз b")
  run({}, { steer: P(90, 15) }, () => at("b", P(90, 15)), "b на восточном берегу")
  goB(P(91, 16), "b вне плиты")
  run({ goto: P(75, 15) }, {}, () => ferry().x === 79, "паром назад")
  run({ steer: P(80, 15) }, {}, () => at("a", P(80, 15)), "a на пароме")
  run({}, { goto: P(91, 12) }, () => ferry().x === 86, "b везёт a")
  run({ steer: P(90, 15) }, {}, () => at("a", P(90, 15)), "a на востоке")

  // 6. Галерея: b держит плиту, a идёт к дальнему рычагу.
  both(P(93, 16), P(94, 18), "плита галереи")
  run({}, {}, () => snapshot().solids.filter((s) => s.id.startsWith("crusher")).every((s) => s.y === 4), "корни подняты", 300)
  goA(P(107, 18), "через галерею")
  press("a", INTERACT)
  assert.ok(latched("l-gallery"))
  goB(P(107, 15), "b прошёл галерею")

  // 7. Семя: b берёт, a прокладывает путь.
  both(P(112, 8), P(112, 6), "у грота")
  goB(P(112, 4), "семя")
  press("b", INTERACT)
  assert.ok(player("b").carrying)
  goA(P(122, 15), "копатель пробивает тоннель")
  goB(P(122, 15), "носильщик идёт следом")

  // 8. Большой обвал.
  goB(P(128, 13), "гнездо")
  press("b", INTERACT)
  assert.ok(latched("socket-cocoon") && open("g-chase"))
  both(P(129, 15), P(129, 16), "вход в тоннель")
  run({ goto: P(151, 15) }, { goto: P(151, 15) }, () => at("a", P(151, 15), 0.6) && at("b", P(151, 15), 0.6), "спаслись от обвала", 2400)
  assert.equal(snapshot().objects.chaseX, null)

  // 9. Кокон.
  both(P(158, 15), P(159, 16), "в кокон")
  run(
    { buttons: INTERACT },
    { buttons: INTERACT },
    () => snapshot().phase === "morph",
    "кокон",
  )
  run({}, {}, () => snapshot().levelId === "anthill", "превращение", 400)
  assert.deepEqual(snapshot().players.map((p) => p.form), ["ant", "ant"])
}

export function playAnthill(game: Pair) {
  const { run, at, press, player, snapshot } = game
  const { open, latched, goA, goB, both } = helpers(game)
  const hop = (a: Vec3 | null, b: Vec3 | null, label: string) =>
    run(a ? { steer: a, my: 1 } : {}, b ? { steer: b, my: 1 } : {}, () => (!a || at("a", a, 0.5)) && (!b || at("b", b, 0.5)), label, 600)

  // 1. Стебли и террасы.
  hop(P(19, 13), P(19, 14), "через террасы")
  // 2. Мост из листьев: a приносит первый, b прыгает за вторым.
  hop(P(12, 19), null, "к первому листу")
  press("a", INTERACT)
  assert.ok(player("a").carrying)
  hop(P(19, 16), null, "лист через террасы")
  goA(P(22, 13), "лист к ручью")
  press("a", INTERACT)
  assert.ok(latched("s-leaf-1") && !latched("s-leaf-2"))
  goB(P(24, 13), "b на полмоста")
  hop(null, P(28, 13), "b перепрыгивает остаток")
  goB(P(31, 3), "второй лист")
  press("b", INTERACT)
  goB(P(27, 13), "лист с того берега")
  press("b", INTERACT)
  assert.ok(latched("s-leaf-2"), "мост достроен")

  // 3. Тяжёлая ветка вдвоём.
  both(P(39, 17), P(39, 18), "к ветке")
  const branch = () => snapshot().carryables.find((c) => c.id === "branch")!
  press("a", INTERACT)
  const lying = branch().x
  for (let i = 0; i < 6; i++) game.step({ goto: P(40, 17) }, {})
  assert.equal(branch().x, lying, "одному не унести")
  press("b", INTERACT)
  assert.ok(branch().carrierId && branch().helperId)
  both(P(44, 13), P(44, 14), "несём вдвоём")
  press("a", INTERACT)
  assert.ok(latched("s-branch"))

  // 4. Живая лестница по коре.
  both(P(54, 13), P(54, 14), "через промоину")
  climbOver(game, "a", "b", P(57, 13), P(59, 13, 4))
  climbOver(game, "b", "a", P(58, 13, 4), P(60, 12, 4))
  run({ steer: P(69, 13) }, { steer: P(69, 14) }, () => at("a", P(69, 13)) && at("b", P(69, 14)), "спуск")

  // 5. Камешек на тяжёлую плиту — вдвоём.
  both(P(69, 7), P(69, 8), "за камешком")
  const pebble = () => snapshot().solids.find((s) => s.id === "pebble")!
  run({ steer: P(76, 7) }, { steer: P(76, 8) }, () => pebble().x >= 74, "камень на плиту")
  assert.ok(open("g-nest"))
  both(P(81, 13), P(81, 14), "в муравейник")
  goA(P(81, 11), "рычаг")
  press("a", INTERACT)

  // 6. Подъёмник. Первый запускает, оба едут на верхний ярус.
  both(P(89, 11), P(93, 14), "к подъёмнику")
  press("a", INTERACT)
  run({ steer: P(93, 13), my: 1 }, {}, () => at("a", P(93, 13, 4)) && player("a").y >= 3.95, "на подъёмнике")
  run({ steer: P(97, 13, 4) }, { steer: P(97, 14, 4) }, () => at("a", P(97, 13, 4)) && at("b", P(97, 14, 4)), "верхний этаж")

  // 7. Кладка и защита входа.
  both(P(100, 8, 4), P(100, 8, 4), "к кладке")
  press("a", INTERACT)
  press("b", INTERACT)
  assert.ok(snapshot().carryables.find((c) => c.id === "brood")?.helperId)
  both(P(105, 13, 4), P(105, 14, 4), "спасаем кладку")
  press("a", INTERACT)
  assert.ok(open("g-brood"))
  both(P(109, 13, 4), P(109, 14, 4), "к сторожу")
  both(P(113, 9, 4), P(113, 18, 4), "защита яслей")
  assert.ok(open("g-guard"))
  both(P(121, 13, 4), P(122, 14, 4), "в кокон")
  run(
    { buttons: INTERACT },
    { buttons: INTERACT },
    () => snapshot().phase === "morph",
    "кокон муравьёв",
  )
  run({}, {}, () => snapshot().levelId === "pond", "превращение в лягушек", 400)
  assert.deepEqual(snapshot().players.map((p) => p.form), ["frog", "frog"])
}

export function playPond(game: Pair) {
  const { run, at, press, player, snapshot } = game
  const swim = (a: Vec3, b: Vec3, label: string) =>
    run({ steer: a, my: 1 }, { steer: b, my: 1 }, () => at("a", a, 0.5) && at("b", b, 0.5), label, 600)

  swim(P(24, 9, 3), P(24, 13, 3), "через пруд")
  run({}, { steer: P(24, 11, 3) }, () => at("b", P(24, 11, 3)), "b за бревном")
  const log = () => snapshot().solids.find((s) => s.id === "log-step")!
  run({}, { steer: P(30, 11, 3) }, () => log().x >= 27, "бревно к уступу")
  run({}, { steer: P(27, 11, 4), my: 1 }, () => at("b", P(27, 11, 4)) && player("b").grounded, "b на бревне")
  run({}, { steer: P(28, 11, 7), my: 1 }, () => at("b", P(28, 11, 7), 0.3) && player("b").grounded, "b на уступе")
  run({ steer: P(26, 9, 3) }, {}, () => at("a", P(26, 9, 3)), "a под уступом")
  press("b", ABILITY)
  run({}, {}, () => player("a").pullFor === 0, "язык тянет")
  assert.ok(player("a").y >= 6.9, `a на уступе, а не ${player("a").y}`)
  const { both, goA, open } = helpers(game)
  run({ steer: P(43, 11, 3) }, { steer: P(43, 12, 3) },
    () => at("a", P(43, 11, 3), 0.6) && at("b", P(43, 12, 3), 0.6), "к шлюзу")
  goA(P(47, 8, 3), "рычаг шлюза")
  press("a", INTERACT)
  both(P(48, 11, 3), P(48, 15, 3), "на берегу")
  swim(P(60, 11, 3), P(60, 15, 3), "вторая заводь")
  run({}, {}, () => open("g-lock"), "открытие шлюза")
  assert.ok(open("g-lock"))
  both(P(66, 10, 3), P(66, 13, 3), "за шлюз")
  both(P(67, 16, 3), P(67, 17, 3), "за остров")
  both(P(73, 16, 3), P(73, 17, 3), "обход сторожа")
  press("a", INTERACT)
  assert.ok(snapshot().objects.latched.includes("l-raft"))
  swim(P(81, 16, 3), P(81, 17, 3), "через заводь")
  run({ steer: P(81, 9, 3) }, { steer: P(81, 14, 3) }, () => at("a", P(81, 9, 3)) && at("b", P(81, 14, 3)), "к плитам истока")
  run({}, {}, () => open("g-source"), "обе плиты")
  both(P(90, 11, 3), P(91, 12, 3), "к кокону")
  run({ buttons: INTERACT }, { buttons: INTERACT }, () => snapshot().phase === "morph", "кокон лягушек", 300)
  run({}, {}, () => snapshot().phase === "complete", "финал готовых глав", 400)
}

for (const seed of [1, 42, 20261230]) {
  test(`черви проходят «Корни», seed ${seed}`, () => playRoots(createPair(seed)))
}

test("вся готовая кампания подряд: черви → муравьи → лягушки", () => {
  const game = createPair(7)
  playRoots(game)
  playAnthill(game)
  playPond(game)
})
