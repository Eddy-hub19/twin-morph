import type { CellChange } from "./types"

export const Material = {
  Air: 0,
  Soil: 1,
  Rock: 2,
  Root: 3,
  Crystal: 4,
  /** Отполированный камень: по нему не залезть. */
  Slick: 5,
  /** Не твёрдая: в ней плавают. */
  Water: 6,
  /** Плотная глина: роется вчетверо дольше — вдвоём заметно быстрее. */
  Clay: 7,
  Plank: 8,
} as const
export type MaterialId = (typeof Material)[keyof typeof Material]

export const isSolid = (material: number): boolean => material !== Material.Air && material !== Material.Water

/** Подвижная преграда: минимальный угол и размеры. */
export interface Box {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
}

export interface GridSize {
  x: number
  y: number
  z: number
}

/** Перемешивание (index, material) для инкрементальной контрольной суммы. */
function mix(index: number, material: number): number {
  let h = Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(material + 1, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

export class VoxelWorld {
  public readonly cells: Uint8Array
  private checksum = 0
  /** Платформы и валуны текущего шага; задаёт тот, кто шагает симуляцию. */
  public boxes: readonly Box[] = []

  constructor(public readonly size: GridSize) {
    this.cells = new Uint8Array(size.x * size.y * size.z)
    for (let i = 0; i < this.cells.length; i++) this.checksum ^= mix(i, 0)
  }

  public get hash(): number {
    return this.checksum >>> 0
  }

  public inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.size.x && y < this.size.y && z < this.size.z
  }

  public index(x: number, y: number, z: number): number {
    return x + this.size.x * (z + this.size.z * y)
  }

  public coords(index: number): [x: number, y: number, z: number] {
    const x = index % this.size.x
    const z = Math.floor(index / this.size.x) % this.size.z
    const y = Math.floor(index / (this.size.x * this.size.z))
    return [x, y, z]
  }

  /** За пределами сетки — камень: выйти из мира нельзя. */
  public get(x: number, y: number, z: number): number {
    return this.inside(x, y, z) ? this.cells[this.index(x, y, z)] : Material.Rock
  }

  public setIndex(index: number, material: number): void {
    const previous = this.cells[index]
    if (previous === material) return
    this.checksum ^= mix(index, previous) ^ mix(index, material)
    this.cells[index] = material
  }

  public set(x: number, y: number, z: number, material: number): void {
    if (this.inside(x, y, z)) this.setIndex(this.index(x, y, z), material)
  }

  public fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, material: number): void {
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, material)
  }

  public apply(changes: readonly CellChange[]): void {
    for (const [index, material] of changes) this.setIndex(index, material)
  }

  /** Отличия от только что сгенерированной сетки — для join и сохранений. */
  public diffFrom(base: VoxelWorld): CellChange[] {
    const changes: CellChange[] = []
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] !== base.cells[i]) changes.push([i, this.cells[i]])
    return changes
  }
}
