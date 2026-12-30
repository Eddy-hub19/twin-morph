import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { ProgressStore } from "../src/game3d/progress.store"
import { Rooms3DService, type Room3D } from "../src/game3d/rooms3d.service"

test("один игрок: двое персонажей, переключение, «вместе» и продолжение", () => {
  const directory = mkdtempSync(join(tmpdir(), "solo-"))
  process.env.PROGRESS_DIR = directory
  try {
    const rooms = new Rooms3DService(new ProgressStore())
    const { room } = rooms.join("me", "s1", undefined, true)
    const tick = () => (rooms as unknown as { tick(): void }).tick()
    const x = (r: Room3D) => r.match.takeSnapshot().players.sort((a, b) => a.slot - b.slot).map((p) => p.x)
    let seq = 0
    const walk = () => {
      for (let i = 0; i < 20; i++) {
        rooms.pushInput(room.code, "s1", [{ seq: ++seq, mx: 1, my: 0, mz: 0, buttons: 0 }])
        tick()
      }
    }
    assert.equal(room.solo!.ids.length, 2)
    let before = x(room)
    walk()
    let after = x(room)
    assert.ok(after[0] > before[0] + 0.5 && Math.abs(after[1] - before[1]) < 0.05, "идёт только первый")

    rooms.control(room.code, "s1", { active: 1, together: false })
    before = after
    walk()
    after = x(room)
    assert.ok(after[1] > before[1] + 0.5 && Math.abs(after[0] - before[0]) < 0.05, "идёт только второй")

    rooms.control(room.code, "s1", { active: 1, together: true })
    before = after
    walk()
    after = x(room)
    assert.ok(after[0] > before[0] + 0.3 && after[1] > before[1] + 0.3, "идут оба")

    assert.throws(() => rooms.join("other", "s2", room.code), /одиночная/)
    rooms.disconnect(room.code, "s1")
    const again = new Rooms3DService(new ProgressStore()).join("me", "s3", room.code)
    assert.ok(again.room.solo, "сохранение помнит, что игра одиночная")
  } finally {
    delete process.env.PROGRESS_DIR
    rmSync(directory, { recursive: true, force: true })
  }
})
