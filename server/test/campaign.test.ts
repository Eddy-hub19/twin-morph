/** Боты проходят каждую секцию отдельно и все главы подряд обычным вводом. */
import assert from "node:assert/strict"
import { test } from "node:test"
import type { ComposedLevel } from "../../shared/sim3d/levels/compose"
import { anthill as anthillLevel } from "../../shared/sim3d/levels/anthill"
import { deep as deepLevel } from "../../shared/sim3d/levels/deep"
import { pond as pondLevel } from "../../shared/sim3d/levels/pond"
import { roots as rootsLevel } from "../../shared/sim3d/levels/roots"
import { tide as tideLevel } from "../../shared/sim3d/levels/tide"
import { SIM_HZ } from "../../shared/sim3d/physics"
import { createPair, type Pair } from "./harness"
import { script, type Scripts } from "./scripts/common"
import { anthill } from "./scripts/anthill"
import { deep } from "./scripts/deep"
import { pond } from "./scripts/pond"
import { roots } from "./scripts/roots"
import { tide } from "./scripts/tide"

const CHAPTERS: [ComposedLevel, Scripts][] = [
  [rootsLevel, roots],
  [anthillLevel, anthill],
  [pondLevel, pond],
  [deepLevel, deep],
  [tideLevel, tide],
]

const entry = (scripts: Scripts, id: string) => {
  const found = scripts[id]
  assert.ok(found, `нет сценария секции ${id}`)
  return typeof found === "function" ? { needs: [], run: found } : found
}

for (const [level, scripts] of CHAPTERS)
  for (const section of level.sections)
    test(`${level.id}: секция ${section.id}`, () => {
      const { needs, run } = entry(scripts, section.id)
      const game = createPair(1, level.id, { checkpoint: `cp.${section.id}`, latched: needs })
      run(script(game, level, section.id))
    })

/** Глава целиком; reload — сервер «перезапускается» на каждой границе секций. */
function playChapter(game: Pair, level: ComposedLevel, scripts: Scripts, reload: boolean): number {
  let ticks = 0
  for (const [i, section] of level.sections.entries()) {
    const before = game.snapshot().tick
    entry(scripts, section.id).run(script(game, level, section.id))
    ticks += game.snapshot().tick - before
    const next = level.sections[i + 1]
    if (next) {
      assert.equal(game.snapshot().objects.checkpointId?.startsWith(`cp.${next.id}`), true, `после ${section.id} взята точка ${next.id}`)
      if (reload) game.reload()
    }
  }
  game.run({}, {}, () => game.snapshot().levelId !== level.id || game.snapshot().phase === "complete", "превращение", 600)
  return ticks
}

for (const reload of [false, true])
  test(`вся кампания подряд${reload ? " с перезапуском сервера на каждой точке" : ""}`, () => {
    const game = createPair(reload ? 42 : 7)
    for (const [level, scripts] of CHAPTERS) {
      const ticks = playChapter(game, level, scripts, reload)
      console.log(`# ${level.id}: боту ${Math.round(ticks / SIM_HZ)} с`)
    }
  })
