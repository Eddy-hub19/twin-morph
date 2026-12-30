import assert from "node:assert/strict"
import { test } from "node:test"
import { LEVELS } from "../../shared/sim3d/levels"
import { Match } from "../../shared/sim3d/match"
import { BUTTON_DIG, type GameEvent, type InputFrame, type MatchSnapshot, type Vec3 } from "../../shared/sim3d/types"
import { Material } from "../../shared/sim3d/voxel"
import { createLevelWorld } from "../../shared/sim3d/world"
import { botInput, INTERACT, type Order } from "./bot"

const level = LEVELS[0]
const cell = (x: number, z: number): Vec3 => ({ x: x + 0.5, y: 1, z: z + 0.5 })

function createPair(seed: number) {
  const match = new Match(level.id, seed)
  match.addPlayer("a")
  match.addPlayer("b")
  let snapshot: MatchSnapshot = match.takeSnapshot()
  let seq = 0
  const events: GameEvent[] = []
  const step = (a: Order, b: Order) => {
    seq += 1
    match.tick(
      new Map<string, InputFrame[]>([
        ["a", [botInput(match.world, snapshot, "a", a, seq)]],
        ["b", [botInput(match.world, snapshot, "b", b, seq)]],
      ]),
    )
    snapshot = match.takeSnapshot()
    events.push(...snapshot.events)
  }
  const player = (id: string) => snapshot.players.find((p) => p.id === id)!
  const run = (a: Order, b: Order, done: () => boolean, label: string, limit = 3000) => {
    for (let i = 0; i < limit; i++) {
      if (done()) return
      step(a, b)
    }
    const where = snapshot.players.map((p) => `${p.id}(${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}${p.downed ? " downed" : ""}${p.carrying ? " carrying" : ""})`)
    assert.fail(`${label}: не достигнуто (seed ${seed}) ${where.join(" ")} ${JSON.stringify(events.filter((e) => e.type === "downed" || e.type === "respawned"))}`)
  }
  const at = (id: string, target: Vec3, radius = 0.4) => {
    const p = player(id)
    return Math.hypot(p.x - target.x, p.z - target.z) <= radius
  }
  return { match, step, run, at, player, events, snapshot: () => snapshot }
}

test("генерация детерминирована по seed", () => {
  assert.equal(createLevelWorld(level, 7).hash, createLevelWorld(level, 7).hash)
  assert.notEqual(createLevelWorld(level, 7).hash, createLevelWorld(level, 8).hash)
})

for (const seed of [1, 42, 1337, 987654, 20261230]) {
  test(`двое проходят уровень 1 целиком, seed ${seed}`, () => {
    const game = createPair(seed)
    const { run, at, snapshot } = game
    const open = (id: string) => snapshot().objects.openGates.includes(id)
    const latched = (id: string) => snapshot().objects.latched.includes(id)
    const both = (a: Vec3, b: Vec3, label: string) => run({ goto: a }, { goto: b }, () => at("a", a) && at("b", b), label)

    both(cell(14, 14), cell(14, 16), "кристальный зал")
    assert.equal(snapshot().objects.checkpointId, "cp-hall")
    both(cell(27, 14), cell(27, 16), "прихожая ворот")

    run({ goto: cell(26, 4) }, {}, () => at("a", cell(26, 4)), "южная плита")
    assert.equal(open("gate-roots"), false, "одной плиты мало")
    run({}, { goto: cell(26, 27) }, () => open("gate-roots"), "обе плиты")

    both(cell(33, 14), cell(33, 19), "плита удержания")
    assert.equal(open("gate-hold"), true)
    run({ goto: cell(39, 18) }, {}, () => at("a", cell(39, 18)), "первый прошёл")
    run({ buttons: INTERACT }, {}, () => latched("lever-hold"), "рычаг", 5)

    run({ goto: cell(33, 16) }, { goto: cell(33, 5) }, () => at("b", cell(33, 5)), "семя")
    run({}, { buttons: INTERACT }, () => game.player("b").carrying, "взял семя", 5)
    both(cell(39, 15), cell(40, 13), "донёс семя")
    run({}, { buttons: INTERACT }, () => latched("socket-cocoon"), "гнездо", 5)

    run(
      { goto: cell(43, 15), buttons: INTERACT },
      { goto: cell(44, 16), buttons: INTERACT },
      () => snapshot().phase === "complete",
      "метаморфоза",
    )
    assert.deepEqual(snapshot().players.map((p) => p.form), ["ant", "ant"])
    assert.ok(game.events.some((e) => e.type === "metamorphosis"))
  })
}

test("вдвоём клетка прогрызается вдвое быстрее", () => {
  const ticksToBreak = (diggers: number) => {
    const game = createPair(5)
    // Оба стоят у восточной стенки стартовой пещеры, у одной и той же клетки.
    game.run({ goto: cell(9, 14) }, { goto: cell(9, 14) }, () => game.at("a", cell(9, 14)) && game.at("b", cell(9, 14)), "к стене")
    const order: Order = { goto: cell(10, 14) }
    let ticks = 0
    while (game.match.world.get(10, 1, 14) === Material.Soil) {
      game.step(order, diggers === 2 ? order : {})
      assert.ok((ticks += 1) < 100)
    }
    return ticks
  }
  assert.ok(ticksToBreak(2) <= Math.ceil(ticksToBreak(1) / 2) + 1)
})

test("червяк забирается по стене на уступ", () => {
  const game = createPair(3)
  game.run({ goto: cell(19, 10) }, {}, () => game.at("a", cell(19, 10)), "подножие уступа")
  for (let i = 0; i < 60; i++) {
    game.match.tick(new Map([["a", [{ seq: 10_000 + i, mx: 1, my: i < 30 ? 1 : 0, mz: 0, buttons: 0 }]]]))
  }
  const p = game.match.takeSnapshot().players[0]
  assert.ok(p.y >= 2.99 && p.x > 20, `на уступе, а не (${p.x}, ${p.y})`)
})

test("жук сбивает, напарник спасает", () => {
  const game = createPair(9)
  game.run({ goto: cell(16, 15) }, { goto: cell(13, 15) }, () => game.player("a").downed, "жук поймал", 1500)
  game.run({}, { goto: game.player("a"), buttons: INTERACT }, () => !game.player("a").downed, "спасение", 200)
  assert.ok(game.events.some((e) => e.type === "revived" && e.byPlayerId === "b"))
})

test("сохранение восстанавливает прорытое и прогресс", () => {
  const game = createPair(11)
  game.run({ goto: cell(14, 14) }, { goto: cell(14, 16) }, () => game.at("a", cell(14, 14)), "в зал")
  const save = JSON.parse(JSON.stringify(game.match.serialize()))
  const restored = Match.restore(save)
  assert.equal(restored.world.hash, game.match.world.hash)
  restored.addPlayer("a")
  const [player] = restored.takeSnapshot().players
  assert.ok(Math.abs(player.x - 14.5) < 0.01, "спавн у контрольной точки")
})

test("рыть сквозь камень и корни нельзя", () => {
  const game = createPair(2)
  const world = game.match.world
  const before = world.hash
  for (let i = 0; i < 300; i++) game.match.tick(new Map([["a", [{ seq: i + 1, mx: -1, my: 0, mz: 0, buttons: BUTTON_DIG }]]]))
  assert.equal(world.get(0, 1, 14), Material.Rock)
  assert.notEqual(world.hash, before)
})
