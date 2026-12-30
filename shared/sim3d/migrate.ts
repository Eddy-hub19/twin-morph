/**
 * Перенос сохранений между версиями формата и раскладками уровней.
 * Клетки и положения хранятся в координатах мира, а мир растёт вместе с
 * главой, поэтому сохранение несёт раскладку своих секций.
 */
import { getLevel } from "./levels"
import type { ComposedLevel } from "./levels/compose"
import type { MatchSave } from "./match"
import type { Vec3 } from "./types"

export const SAVE_VERSION = 4

export interface SaveLayout {
  height: number
  depth: number
  /** [id секции, начало по x, ширина, подъём]. */
  sections: [string, number, number, number][]
}

export class SaveError extends Error {}

const composed = (levelId: string) => getLevel(levelId) as ComposedLevel

export function layoutOf(levelId: string): SaveLayout {
  const level = composed(levelId)
  return { height: level.size.y, depth: level.size.z, sections: level.sections.map((s) => [s.id, s.x, s.width, s.base]) }
}

/** Раскладки, действовавшие при формате 3 (до того, как она стала писаться в файл). */
const chain = (height: number, depth: number, sections: [string, number, number?][]): SaveLayout => {
  let x = 0
  return { height, depth, sections: sections.map(([id, width, base = 0]) => [id, (x += width) - width, width, base]) }
}

const v3Layouts = (): Record<string, SaveLayout> => ({
  roots: layoutOf("roots"),
  anthill: layoutOf("anthill"),
  pond: layoutOf("pond"),
  deep: chain(13, 24, [["reef", 24], ["drift", 26], ["shells", 24], ["pearl", 30], ["abyss", 22]]),
})

/** Контрольные точки формата 2 → нынешние. */
const V2_CHECKPOINTS: Record<string, string> = {
  "cp-mirror": "cp.mirror",
  "cp-boulder": "cp.boulder",
  "cp-ladder": "cp.ladder",
  "cp-ferry": "cp.ferry",
  "cp-gallery": "cp.gallery",
  "cp-seed": "cp.seed",
  "cp-chase": "cp.seed.chase",
  "cp-cocoon": "cp.cocoon",
  "a-stream": "cp.stream",
  "a-branch": "cp.branch",
  "a-bark": "cp.bark",
  "a-gate": "cp.gate",
  "a-lift": "cp.lift",
  "a-brood": "cp.brood",
  "a-guard": "cp.guard",
  "a-cocoon": "cp.lift",
  "f-pool": "cp.shallows",
  "f-ledge": "cp.ledge",
  "f-lock": "cp.lock",
  "f-island": "cp.island",
  "f-source": "cp.spring",
  "f-cocoon": "cp.lilies",
}

/** Всё пройденное до контрольной точки: рычаги, гнёзда, постройки, погони. */
export function progressAt(levelId: string, checkpointId: string | null): Pick<MatchSave, "latched" | "carryables" | "checkpointId"> {
  const level = composed(levelId)
  const checkpoint = level.checkpoints.find((c) => c.id === checkpointId)
  const reached = checkpoint ? level.sections.findIndex((s) => s.id === checkpoint.id.split(".")[1]) : 0
  const passed = new Set(level.sections.slice(0, Math.max(0, reached)).map((s) => s.id))
  const done = (id: string) => passed.has(id.split(".")[0])
  const sockets = level.sockets.filter((s) => done(s.id))
  return {
    checkpointId: checkpoint?.id ?? null,
    latched: [...level.levers, ...level.sockets, ...level.gates.filter((g) => g.latch), ...(level.chases ?? [])]
      .map((o) => o.id)
      .filter(done),
    carryables: level.carryables.map((c) => {
      const socket = sockets.find((s) => s.accepts === c.id)
      return { id: c.id, ...(socket?.position ?? c.position), carrierId: null, helperId: null, socketId: socket?.id ?? null }
    }),
  }
}

/** Клетки построек в пройденных гнёздах. */
export function builtCells(levelId: string, latched: string[]): MatchSave["cells"] {
  const level = getLevel(levelId)
  return level.sockets
    .filter((s) => latched.includes(s.id) && s.builds)
    .flatMap((s) => s.builds!.cells.map((c) => [c.x + level.size.x * (c.z + level.size.z * c.y), s.builds!.material] as MatchSave["cells"][number]))
}

/** Перекладывает клетки, предметы и валуны из старой раскладки в нынешнюю. */
function relocate(save: MatchSave, from: SaveLayout): MatchSave {
  const to = layoutOf(save.levelId)
  if (JSON.stringify(from) === JSON.stringify(to)) return { ...save, layout: to }
  const width = (l: SaveLayout) => l.sections.reduce((sum, s) => sum + s[2], 0)
  const oldWidth = width(from)
  const newWidth = width(to)
  const moved = (p: Vec3): Vec3 | null => {
    const old = from.sections.find((s) => p.x >= s[1] && p.x < s[1] + s[2])
    const next = old && to.sections.find((s) => s[0] === old[0])
    if (!old || !next || p.x - old[1] >= next[2]) return null
    return { x: p.x - old[1] + next[1], y: p.y - old[3] + next[3], z: p.z }
  }
  const cells = save.cells.flatMap(([index, material]) => {
    const p = moved({ x: index % oldWidth, y: Math.floor(index / (oldWidth * from.depth)), z: Math.floor(index / oldWidth) % from.depth })
    if (!p || p.y < 0 || p.y >= to.height || p.z >= to.depth) return []
    return [[p.x + newWidth * (p.z + to.depth * p.y), material] as MatchSave["cells"][number]]
  })
  const keep = <T extends Vec3>(o: T): T[] => {
    const p = moved(o)
    return p ? [{ ...o, ...p }] : []
  }
  return { ...save, layout: to, cells, carryables: save.carryables.flatMap(keep), blocks: save.blocks.flatMap(keep) }
}

type Stored = Omit<MatchSave, "version" | "layout"> & { version: number; layout?: SaveLayout }

/**
 * Приводит сохранение к нынешнему формату. `restored` — прогресс восстановлен
 * с контрольной точки, а не перенесён целиком. Бросает SaveError, если формат
 * неизвестен: такой файл нельзя ни читать, ни перезаписывать.
 */
export function migrateSave<T extends Stored>(input: T): { save: T & MatchSave; from: number; restored: boolean } {
  const version = input?.version
  if (![2, 3, SAVE_VERSION].includes(version)) throw new SaveError(`Сохранение версии ${String(version)} эта игра не понимает`)
  try {
    getLevel(input.levelId)
  } catch {
    throw new SaveError("В сохранении неизвестная глава")
  }
  const current = input as unknown as T & MatchSave
  if (version === 2) {
    const id = input.checkpointId
    const progress = progressAt(input.levelId, id ? (V2_CHECKPOINTS[id] ?? null) : null)
    const save = {
      ...current,
      ...progress,
      version: SAVE_VERSION,
      layout: layoutOf(input.levelId),
      phase: input.phase === "complete" ? "complete" : "playing",
      collectedCrystals: input.collectedCrystals ?? [],
      cells: builtCells(input.levelId, progress.latched),
      blocks: [],
    } as T & MatchSave
    return { save, from: version, restored: true }
  }
  const layout = version === 3 ? v3Layouts()[input.levelId] : current.layout
  if (!layout) throw new SaveError("Неизвестна раскладка сохранения")
  return { save: { ...relocate(current, layout), version: SAVE_VERSION } as T & MatchSave, from: version, restored: false }
}
