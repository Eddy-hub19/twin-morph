import assert from "node:assert/strict"
import test from "node:test"
import { LEVELS } from "../../shared/sim3d/levels"
import { Match } from "../../shared/sim3d/match"
import { DevAccess } from "../src/game3d/dev.access"

test("инструменты разработчика: выключены без ключа, перебор блокируется", () => {
  const access = new DevAccess()
  delete process.env.DEV_TOOLS_KEY
  assert.equal(access.allows("x", "anything-at-all"), false)
  process.env.DEV_TOOLS_KEY = "correct-horse-battery"
  try {
    assert.ok(access.allows("x", "correct-horse-battery"))
    assert.equal(access.allows("x", undefined), false)
    for (let i = 0; i < 5; i++) assert.equal(access.allows("y", `wrong-${i}`, 0), false)
    assert.equal(access.allows("y", "correct-horse-battery", 1), false)
    assert.ok(access.allows("y", "correct-horse-battery", 11 * 60_000))
  } finally {
    delete process.env.DEV_TOOLS_KEY
  }
})

test("переход к любой контрольной точке любой главы даёт стоящих игроков", () => {
  const match = new Match(LEVELS[0].id, 5)
  match.addPlayer("a")
  match.addPlayer("b")
  for (const level of LEVELS)
    for (const checkpoint of level.checkpoints) {
      assert.ok(match.devWarp(level.id, checkpoint.id), checkpoint.id)
      for (let i = 0; i < 20; i++) match.tick(new Map())
      const snapshot = match.takeSnapshot()
      for (const player of snapshot.players) assert.ok(!player.downed && player.form === level.form, `${level.id} ${checkpoint.id}`)
    }
  assert.equal(match.devWarp("roots", "cp.nope"), false)
  match.devMorph()
  assert.equal(match.takeSnapshot().phase, "morph")
})
