/** Общие кирпичики для описания уровней. */
import type { Vec3 } from "../types"
import { Material, type VoxelWorld } from "../voxel"
import type { LevelDefinition } from "../level"

/** Центр клетки (x,z) на высоте y. */
export const at = (x: number, y: number, z: number): Vec3 => ({ x: x + 0.5, y, z: z + 0.5 })

export const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Vec3[] => {
  const cells: Vec3[] = []
  for (let y = y0; y <= y1; y++)
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells.push({ x, y, z })
  return cells
}

/** Уровни строятся «от камня»: всё, что не вырезано явно, непроходимо. */
export function rooms(world: VoxelWorld) {
  const { x, y, z } = world.size
  world.fill(0, 0, 0, x - 1, y - 1, z - 1, Material.Rock)
  return {
    /** Свободное пространство над полом floor (по умолчанию пол — клетка y=0). */
    air: (x0: number, z0: number, x1: number, z1: number, y0 = 1, y1 = 4) => world.fill(x0, y0, z0, x1, y1, z1, Material.Air),
    fill: (cells: Vec3[], material: number) => cells.forEach((c) => world.set(c.x, c.y, c.z, material)),
  }
}

export const EMPTY = {
  plates: [],
  levers: [],
  carryables: [],
  sockets: [],
  crystals: [],
  gates: [],
  movers: [],
  blocks: [],
  hazards: [],
  crumbles: [],
  enemies: [],
  hints: [],
} satisfies Partial<LevelDefinition>
