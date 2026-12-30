import assert from "node:assert/strict"
import { test } from "node:test"
import { LEVELS } from "../../shared/sim3d/levels"
import { anthill } from "../../shared/sim3d/levels/anthill"
import { roots } from "../../shared/sim3d/levels/roots"
import { EMPTY, rooms } from "../../shared/sim3d/levels/kit"
import { Match } from "../../shared/sim3d/match"
import { Material } from "../../shared/sim3d/voxel"
import { createLevelWorld } from "../../shared/sim3d/world"
import { INTERACT } from "./bot"
import { createPair, P } from "./harness"

test("генерация всех уровней детерминирована по seed", () => {
  for (const level of LEVELS) assert.equal(createLevelWorld(level, 7).hash, createLevelWorld(level, 7).hash, level.id)
})

test("вдвоём клетка прогрызается вдвое быстрее", () => {
  const ticksToBreak = (diggers: number) => {
    const game = createPair(5)
    game.run({ goto: P(8, 14) }, { goto: P(8, 14) }, () => game.at("a", P(8, 14)) && game.at("b", P(8, 14)), "к земле")
    let ticks = 0
    while (game.match.world.get(9, 1, 14) === Material.Soil) {
      game.step({ goto: P(9, 14) }, diggers === 2 ? { goto: P(9, 14) } : {})
      assert.ok((ticks += 1) < 100)
    }
    return ticks
  }
  assert.ok(ticksToBreak(2) <= Math.ceil(ticksToBreak(1) / 2) + 1)
})

/** Крошечная арена с жуком: только для проверки боя и спасения. */
LEVELS.push({
  ...EMPTY,
  id: "test-arena",
  title: "test",
  form: "worm",
  nextForm: "ant",
  size: { x: 16, y: 6, z: 8 },
  generate: (world) => rooms(world).air(1, 1, 14, 6),
  spawns: [P(2, 3), P(2, 5)],
  checkpoints: [],
  enemies: [{ id: "bug", from: P(10, 3), to: P(12, 3) }],
  cocoon: { position: P(14, 6), radius: 1, requires: [] },
})

test("жук сбивает идущего, напарник спасает", () => {
  const game = createPair(1, "test-arena")
  game.run({ goto: P(8, 3) }, {}, () => game.player("a").downed, "жук поймал", 600)
  game.run({}, { goto: game.player("a"), buttons: INTERACT }, () => game.player("b").bracing || !game.player("a").downed, "b подошёл", 5)
  game.run({}, { goto: game.player("a") }, () => game.at("b", game.player("a"), 1), "b рядом", 300)
  game.run({}, { buttons: INTERACT }, () => !game.player("a").downed, "спасение", 100)
  assert.ok(game.events.some((e) => e.type === "revived" && e.byPlayerId === "b"))
})

test("замершего червя жук не замечает", () => {
  const game = createPair(1, "test-arena")
  game.run({ goto: P(6, 3) }, {}, () => game.at("a", P(6, 3)), "подойти", 300)
  for (let i = 0; i < 200; i++) game.step({ buttons: INTERACT }, {})
  assert.ok(game.player("a").bracing && !game.player("a").downed)
})

test("сохранение восстанавливает уровень, прорытое и позиции валунов", () => {
  const game = createPair(11)
  game.run({ goto: P(15, 14) }, { goto: P(15, 16) }, () => game.at("a", P(15, 14)), "ко входу в ходы")
  const restored = Match.restore(JSON.parse(JSON.stringify(game.match.serialize())))
  assert.equal(restored.world.hash, game.match.world.hash)
  restored.addPlayer("a", 1)
  const [player] = restored.takeSnapshot().players
  assert.equal(player.slot, 1, "прежнее место")
  assert.ok(Math.abs(player.x - 15.5) < 0.01, "спавн у контрольной точки")

  const anthill = new Match("anthill", 3)
  assert.equal(Match.restore(anthill.serialize()).level.id, "anthill")
})

/** Сдвиг из прежних координат секции в координаты главы. */
const shift = (id: string) => {
  const section = roots.sections.find((s) => s.id === id)!
  return section.x - section.base
}

test("обвал догоняет стоящих и отсыпает тоннель заново", () => {
  const save = new Match("roots", 4).serialize()
  const dx = shift("seed")
  // Открытое состояние перед тоннелем восстанавливаем из сохранения.
  const match = Match.restore({ ...save, checkpointId: "cp.seed.chase", latched: ["seed.nest"] })
  match.addPlayer("a")
  match.addPlayer("b")
  const soilBefore = match.world.get(dx + 132, 1, 15)
  const events: string[] = []
  let seq = 0
  for (let i = 0; i < 900 && !events.includes("chaseReset"); i++) {
    const x = match.takeSnapshot().players[0].x
    const moving = x < dx + 131.4
    const frame = { seq: ++seq, mx: moving ? 1 : 0, my: 0, mz: 0, buttons: moving ? 1 : 0 }
    match.tick(new Map([["a", [frame]], ["b", [frame]]]))
    events.push(...match.takeSnapshot().events.map((e) => e.type))
  }
  assert.ok(events.includes("chaseStarted") && events.includes("chaseReset"), events.join(","))
  assert.equal(match.world.get(dx + 131, 1, 15), soilBefore)
})

test("удерживая «действие», персонаж замирает", () => {
  const game = createPair(2)
  game.run({}, {}, () => game.player("a").grounded, "приземлиться")
  const x = game.player("a").x
  for (let i = 0; i < 20; i++) game.step({ goto: P(8, 14), buttons: INTERACT }, {})
  assert.ok(game.player("a").bracing)
  assert.equal(game.player("a").x, x)
})

test("камень не загнать за плиту, а уроненное в воду возвращается", () => {
  const match = new Match("anthill", 1)
  const save = match.serialize()
  // Лист лежит прямо в ручье — как после падения с ним.
  const home = anthill.carryables.find((c) => c.id === "stream.leaf-1")!
  const stream = anthill.hazards.find((h) => h.id === "stream.water")!
  const sunk = save.carryables.map((c) => (c.id === home.id ? { ...c, x: stream.min.x + 1, y: 0, z: stream.min.z + 1 } : c))
  const restored = Match.restore({ ...save, carryables: sunk })
  restored.tick(new Map())
  const leaf = restored.takeSnapshot().carryables.find((c) => c.id === home.id)!
  assert.deepEqual([leaf.x, leaf.z], [home.position.x, home.position.z])
  const pebble = anthill.blocks.find((b) => b.id === "gate.pebble")!
  assert.equal(pebble.limit?.[1], anthill.plates.find((p) => p.id.startsWith("gate."))!.position.x - 0.5)
})

test("с восточной стороны уступа всегда есть дорога назад", () => {
  const climbable = new Set<number>([Material.Soil])
  assert.ok(climbable.has(createLevelWorld(LEVELS[0], 1).get(shift("ladder") + 72, 2, 15)))
  const bark = anthill.sections.find((s) => s.id === "bark")!
  assert.ok(climbable.has(createLevelWorld(anthill, 1).get(bark.x - bark.base + 66, 2, 13)))
})
