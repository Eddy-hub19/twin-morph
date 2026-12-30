import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { deep } from "../../shared/sim3d/levels/deep"
import { Match, type MatchSave } from "../../shared/sim3d/match"
import { layoutOf, migrateSave } from "../../shared/sim3d/migrate"
import { ProgressStore } from "../src/game3d/progress.store"

test("раскладка v3 «Глубины»: клетки и предметы переезжают вместе с секциями", () => {
  const level = deep
  const width = 24 + 26 + 24 + 30 + 22
  const abyss = level.sections.find((s) => s.id === "abyss")!
  const oldIndex = 104 + 5 + width * (11 + 24 * 2)
  const old = { ...(new Match("deep", 7).serialize() as Omit<MatchSave, "version" | "layout">), version: 3 as number, layout: undefined as MatchSave["layout"] | undefined, cells: [[oldIndex, 0]] as MatchSave["cells"] }
  const { save, restored } = migrateSave(old)
  assert.equal(restored, false)
  assert.deepEqual(save.cells, [[abyss.x + 5 + level.size.x * (11 + level.size.z * 2), 0]])
  assert.deepEqual(save.layout, layoutOf("deep"))
})

test("v2 восстанавливается с контрольной точки с пройденным прогрессом", () => {
  const old = { version: 2, levelId: "roots", seed: 3, phase: "playing", checkpointId: "cp-ferry", collectedCrystals: ["x"] }
  const { save, restored } = migrateSave(old as unknown as MatchSave)
  assert.ok(restored)
  assert.equal(save.checkpointId, "cp.ferry")
  assert.ok(save.latched.length > 0 && save.latched.every((id) => !id.startsWith("ferry.")))
  const match = Match.restore(save)
  assert.equal(match.level.id, "roots")
})

test("хранилище: копия оригинала, чужие и битые файлы не меняются", () => {
  const directory = mkdtempSync(join(tmpdir(), "saves-"))
  process.env.PROGRESS_DIR = directory
  try {
    const store = new ProgressStore()
    const old = JSON.stringify({ ...new Match("deep", 1).serialize(), version: 3, layout: undefined, roomCode: "AAAAAA", seats: [] })
    writeFileSync(join(directory, "AAAAAA.json"), old)
    assert.equal(store.load("AAAAAA")!.version, 4)
    assert.equal(readFileSync(join(directory, "AAAAAA.v3.bak.json"), "utf8"), old)
    for (const [code, text] of [["BBBBBB", '{"version":99}'], ["CCCCCC", "{oops"]]) {
      writeFileSync(join(directory, `${code}.json`), text)
      assert.throws(() => store.load(code), /Файл сохранён без изменений/)
      assert.equal(readFileSync(join(directory, `${code}.json`), "utf8"), text)
      assert.ok(store.exists(code))
    }
    assert.equal(store.load("DDDDDD"), null)
    assert.equal(readdirSync(directory).length, 4)
  } finally {
    delete process.env.PROGRESS_DIR
    rmSync(directory, { recursive: true, force: true })
  }
})
