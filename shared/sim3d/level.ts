import type { Form, Vec3 } from "./types"
import type { GridSize, VoxelWorld } from "./voxel"

/**
 * Уровень — это ДАННЫЕ: геометрия + список объектов + условия ворот. Движок
 * один на все уровни; новый уровень не добавляет кода в match.ts, пока ему
 * хватает существующих видов объектов.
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
  checkpoints: { id: string; position: Vec3; radius: number }[]
  plates: { id: string; position: Vec3 }[]
  levers: { id: string; position: Vec3 }[]
  carryables: { id: string; position: Vec3 }[]
  sockets: { id: string; position: Vec3; accepts: string }[]
  crystals: { id: string; position: Vec3; secret: boolean }[]
  /** requires — id плит/рычагов/гнёзд, нужны ВСЕ одновременно.
   * latch — открывшись однажды, остаётся открытой. */
  gates: { id: string; cells: Vec3[]; requires: string[]; latch: boolean }[]
  /** calmedBy — сигнал, после которого враг уходит домой и больше не нападает. */
  enemies: { id: string; from: Vec3; to: Vec3; calmedBy?: string; leash?: number }[]
  cocoon: { position: Vec3; radius: number; requires: string[] }
  hints: { position: Vec3; radius: number; text: string }[]
}
