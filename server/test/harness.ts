import assert from "node:assert/strict"
import { LEVELS } from "../../shared/sim3d/levels"
import { Match } from "../../shared/sim3d/match"
import type { GameEvent, InputFrame, MatchSnapshot, Vec3 } from "../../shared/sim3d/types"
import { botInput, type Order } from "./bot"

export const P = (x: number, z: number, y = 1): Vec3 => ({ x: x + 0.5, y, z: z + 0.5 })

export function createPair(seed: number, levelId = LEVELS[0].id, start?: { checkpoint: string; latched?: string[] }) {
  let match = new Match(levelId, seed)
  if (start) match = Match.restore({ ...match.serialize(), checkpointId: start.checkpoint, latched: start.latched ?? [] })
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
  const run = (a: Order, b: Order, done: () => boolean, label: string, limit = 2400) => {
    for (let i = 0; i < limit; i++) {
      if (done()) return
      step(a, b)
    }
    const where = snapshot.players.map((p) => `${p.id}(${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}${p.downed ? " downed" : ""}${p.carrying ? " carry" : ""})`)
    const trouble = events.filter((e) => e.type === "downed" || e.type === "respawned").slice(-4)
    assert.fail(`${label}: не достигнуто (seed ${seed}) ${where.join(" ")} ${JSON.stringify(trouble)} solids=${JSON.stringify(snapshot.solids.slice(0, 1).map((s) => [s.x, s.y]))}`)
  }
  const at = (id: string, target: Vec3, radius = 0.4) => {
    const p = player(id)
    return Math.hypot(p.x - target.x, p.z - target.z) <= radius && Math.abs(p.y - target.y) < 1.5
  }
  /** Нажать (фронт кнопки), предварительно отпустив. */
  const press = (id: "a" | "b", buttons: number) => {
    step({}, {})
    step(id === "a" ? { buttons } : {}, id === "b" ? { buttons } : {})
    step({}, {})
  }
  /** «Сервер перезапустился»: матч собирается заново из сохранения. */
  const reload = () => {
    match = Match.restore(match.serialize())
    match.addPlayer("a", 0)
    match.addPlayer("b", 1)
    snapshot = match.takeSnapshot()
  }
  return { get match() { return match }, step, run, at, press, player, events, reload, seed, snapshot: () => snapshot }
}
export type Pair = ReturnType<typeof createPair>
