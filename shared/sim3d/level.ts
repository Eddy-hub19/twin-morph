import type { Form, Vec3 } from "./types"
import type { GridSize, VoxelWorld } from "./voxel"

/**
 * Уровень — это ДАННЫЕ: геометрия + объекты + связи между сигналами. Движок
 * один на все уровни. Сигнал — id плиты, рычага или гнезда.
 */
export interface LevelDefinition {
  id: string
  title: string
  form: Form
  nextForm: Form
  size: GridSize
  /** Обязана быть детерминированной по seed. */
  generate(world: VoxelWorld, seed: number): void
  spawns: [Vec3, Vec3]
  checkpoints: { id: string; position: Vec3; radius: number; goal: string }[]
  /** heavy — нужны двое или валун. */
  plates: { id: string; position: Vec3; heavy?: boolean }[]
  /** seconds — рычаг отщёлкивается обратно. */
  levers: { id: string; position: Vec3; seconds?: number }[]
  /** heavy — несут только вдвоём. repels — в этом радиусе жуки не нападают. */
  carryables: { id: string; position: Vec3; heavy?: boolean; repels?: number }[]
  /** builds — клетки, которые появляются, когда гнездо заполнено. */
  sockets: { id: string; position: Vec3; accepts: string; builds?: { cells: Vec3[]; material: number } }[]
  crystals: { id: string; position: Vec3; secret: boolean }[]
  /** requires — нужны ВСЕ сигналы. latch — открывшись, остаётся открытой. */
  gates: { id: string; cells: Vec3[]; requires: string[]; latch: boolean }[]
  /** signal: едет в to, пока активен любой из any, иначе назад. cycle: ходит
   * туда-сюда и замирает в from, пока активен любой из any. */
  movers: {
    id: string
    size: Vec3
    from: Vec3
    to: Vec3
    speed: number
    mode: "signal" | "cycle"
    any: string[]
    crush?: boolean
    offset?: number
  }[]
  /** Валуны: едут вдоль axis, когда толкают не меньше pushers игроков. */
  /** limit — дальше этой координаты по axis не толкается (не загнать в тупик). */
  blocks: { id: string; position: Vec3; size: Vec3; pushers: number; axis: "x" | "z"; limit?: [number, number] }[]
  /** Смертельные объёмы: возврат к контрольной точке. */
  hazards: { id: string; min: Vec3; max: Vec3 }[]
  crumbles: { id: string; cells: Vec3[]; delay: number; restore: number }[]
  /** Фронт обвала: стартует, когда кто-то пересёк trigger по X. */
  chase?: { trigger: number; start: number; end: number; speed: number }
  enemies: { id: string; from: Vec3; to: Vec3; calmedBy?: string; leash?: number }[]
  cocoon: { position: Vec3; radius: number; requires: string[] }
  hints: { position: Vec3; radius: number; text: string }[]
}
