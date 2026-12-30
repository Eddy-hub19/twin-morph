/**
 * Глава — это секции, поставленные друг за другом вдоль +X. Секция описывает
 * своё испытание в локальных координатах; compose() сдвигает их, добавляет к
 * id префикс секции и ставит на входе контрольную точку. Переставить или
 * вставить секцию — одна строка в файле главы.
 */
import type { Form, Vec3 } from "../types"
import { Material, type VoxelWorld } from "../voxel"
import type { Chase, EnemyKind, LevelDefinition, Look } from "../level"
import type { Rng } from "../../rng"
import { createRng } from "../../rng"

type P3 = [x: number, y: number, z: number]

export interface Section {
  id: string
  width: number
  goal: string
  /** Контрольная точка на входе. */
  entry: P3
  /** Локальная x, с которой начинаются координаты секции. */
  base?: number
  build(k: Kit): void
}

type Built = Required<Omit<LevelDefinition, "id" | "title" | "form" | "nextForm" | "size" | "generate" | "spawns" | "cocoon">> & {
  spawns: LevelDefinition["spawns"] | null
  cocoon: LevelDefinition["cocoon"] | null
}

/** Кирпичики секции. Все координаты — локальные, клетки задаются включительно. */
export class Kit {
  constructor(
    private readonly out: Built,
    private readonly terrain: ((world: VoxelWorld, rng: Rng) => void)[],
    private readonly prefix: string,
    private readonly dx: number,
    public dy = 0,
  ) {}

  /** Локальное имя получает префикс секции; «секция.имя» — ссылка на чужое. */
  public id(name: string): string {
    return name.includes(".") ? name : `${this.prefix}.${name}`
  }
  /** Дополнительная контрольная точка внутри секции. */
  public checkpoint(name: string, x: number, y: number, z: number, goal: string): void {
    this.out.checkpoints.push({ id: `cp.${this.id(name)}`, position: this.at(x, y, z), radius: 2.5, goal })
  }
  private ids(names: string[]): string[] {
    return names.map((n) => this.id(n))
  }

  /** Центр клетки. */
  public at(x: number, y: number, z: number): Vec3 {
    return { x: this.dx + x + 0.5, y: y + this.dy, z: z + 0.5 }
  }
  private corner([x, y, z]: P3): Vec3 {
    return { x: this.dx + x, y: y + this.dy, z }
  }

  public cells(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Vec3[] {
    const out: Vec3[] = []
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) out.push({ x: this.dx + x, y: y + this.dy, z })
    return out
  }

  public fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, material: number): void {
    const [dx, dy] = [this.dx, this.dy]
    this.terrain.push((w) => w.fill(dx + x0, y0 + dy, z0, dx + x1, y1 + dy, z1, material))
  }
  public air(x0: number, z0: number, x1: number, z1: number, y0 = 1, y1 = 4): void {
    this.fill(x0, y0, z0, x1, y1, z1, Material.Air)
  }
  public water(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    this.fill(x0, y0, z0, x1, y1, z1, Material.Water)
  }
  /** Россыпь столбиков: геометрия зависит от seed, но не от клиента. */
  public scatter(count: number, x0: number, z0: number, x1: number, z1: number, material: number, height: number, y0 = 1): void {
    const [dx, dy] = [this.dx, this.dy]
    this.terrain.push((w, rng) => {
      for (let i = 0; i < count; i++) {
        const x = dx + x0 + Math.floor(rng() * (x1 - x0 + 1))
        const z = z0 + Math.floor(rng() * (z1 - z0 + 1))
        w.fill(x, y0 + dy, z, x, y0 + dy + Math.floor(rng() * height), z, material)
      }
    })
  }

  public spawns(a: P3, b: P3): void {
    this.out.spawns = [this.at(...a), this.at(...b)]
  }
  public plate(name: string, x: number, y: number, z: number, heavy = false): void {
    this.out.plates.push({ id: this.id(name), position: this.at(x, y, z), heavy })
  }
  public lever(name: string, x: number, y: number, z: number, seconds?: number): void {
    this.out.levers.push({ id: this.id(name), position: this.at(x, y, z), seconds })
  }
  public gate(name: string, cells: Vec3[], requires: string[], latch = true): void {
    this.out.gates.push({ id: this.id(name), cells, requires: this.ids(requires), latch })
  }
  public item(name: string, x: number, y: number, z: number, extra: { heavy?: boolean; repels?: number; look?: Look } = {}): void {
    this.out.carryables.push({ id: this.id(name), position: this.at(x, y, z), ...extra })
  }
  public socket(name: string, x: number, y: number, z: number, accepts: string, builds?: { cells: Vec3[]; material: number }): void {
    this.out.sockets.push({ id: this.id(name), position: this.at(x, y, z), accepts: this.id(accepts), builds })
  }
  public mover(
    name: string,
    def: { size: P3; from: P3; to: P3; speed: number; any: string[]; mode?: "signal" | "cycle"; crush?: boolean; offset?: number; look?: Look },
  ): void {
    const { size, from, to, any, mode = "signal", ...rest } = def
    this.out.movers.push({
      ...rest,
      id: this.id(name),
      size: { x: size[0], y: size[1], z: size[2] },
      from: this.corner(from),
      to: this.corner(to),
      any: this.ids(any),
      mode,
    })
  }
  public block(name: string, position: P3, size: P3, pushers: number, extra: { axis?: "x" | "z"; limit?: [number, number]; floats?: boolean; look?: Look } = {}): void {
    const { axis = "x", limit, ...rest } = extra
    this.out.blocks.push({
      ...rest,
      id: this.id(name),
      position: this.corner(position),
      size: { x: size[0], y: size[1], z: size[2] },
      pushers,
      axis,
      limit: limit && (axis === "x" ? [limit[0] + this.dx, limit[1] + this.dx] : limit),
    })
  }
  /** Смертельный объём над клетками x0..x1, z0..z1 высотой до y. */
  public hazard(name: string, x0: number, z0: number, x1: number, z1: number, y = 0.6, bottom = -1): void {
    this.out.hazards.push({
      id: this.id(name),
      min: { x: this.dx + x0, y: bottom + this.dy, z: z0 },
      max: { x: this.dx + x1 + 1, y: y + this.dy, z: z1 + 1 },
    })
  }
  public crumble(name: string, cells: Vec3[], delay: number, restore: number, extra: { material?: number; look?: Look } = {}): void {
    this.out.crumbles.push({ id: this.id(name), cells, delay, restore, ...extra })
  }
  public enemy(name: string, from: P3, to: P3, extra: { leash?: number; kind?: EnemyKind; calmedBy?: string } = {}): void {
    const { calmedBy, ...rest } = extra
    this.out.enemies.push({ ...rest, id: this.id(name), from: this.at(...from), to: this.at(...to), calmedBy: calmedBy && this.id(calmedBy) })
  }
  public crystal(name: string, x: number, y: number, z: number, secret = false): void {
    this.out.crystals.push({ id: this.id(name), position: this.at(x, y, z), secret })
  }
  public hint(x: number, y: number, z: number, radius: number, text: string): void {
    this.out.hints.push({ position: this.at(x, y, z), radius, text })
  }
  public story(title: string, text: string, tone: "calm" | "danger" | "wonder", x0: number, x1: number, focus?: P3): void {
    this.out.story.push({
      id: this.id(`story-${this.out.story.length}`),
      min: { x: this.dx + x0, y: 0, z: 0 },
      max: { x: this.dx + x1 + 1, y: 99, z: 99 },
      title,
      text,
      tone,
      focus: focus && this.at(...focus),
    })
  }
  public current(name: string, from: P3, to: P3, flow: P3, offBy?: string[], tide?: string): void {
    const min = this.corner(from)
    const max = this.corner(to)
    this.out.currents.push({
      id: this.id(name),
      min,
      max: { x: max.x + 1, y: max.y + 1, z: max.z + 1 },
      flow: { x: flow[0], y: flow[1], z: flow[2] },
      offBy: offBy && this.ids(offBy),
      tide: tide && this.id(tide),
    })
  }
  /** Прилив заливает клетки from..to включительно. */
  public tide(name: string, from: P3, to: P3, low: number, high: number, stopBy?: string[]): void {
    const min = this.corner(from)
    const max = this.corner(to)
    this.out.tides.push({ id: this.id(name), min, max: { x: max.x + 1, y: max.y + 1, z: max.z + 1 }, low, high, stopBy: stopBy && this.ids(stopBy) })
  }
  public anchor(name: string, x: number, y: number, z: number): void {
    this.out.anchors.push({ id: this.id(name), position: this.at(x, y, z) })
  }
  public decor(kind: string, x: number, y: number, z: number): void {
    this.out.decor.push({ kind, position: this.at(x, y, z) })
  }
  public chase(name: string, axis: Chase["axis"], from: P3, to: P3, start: number, end: number, speed: number, look?: Chase["look"]): void {
    const min = this.corner(from)
    const max = this.corner(to)
    const shift = axis === "x" ? this.dx : this.dy
    this.out.chases.push({
      id: this.id(name),
      axis,
      min,
      max: { x: max.x + 1, y: max.y + 1, z: max.z + 1 },
      start: start + shift,
      end: end + shift,
      speed,
      look,
    })
  }
  public cocoon(x: number, y: number, z: number, requires: string[] = []): void {
    this.out.cocoon = { position: this.at(x, y, z), radius: 2.2, requires: this.ids(requires) }
  }
}

export interface ChapterMeta {
  id: string
  title: string
  form: Form
  nextForm: Form
  height: number
  depth: number
}

export interface ComposedLevel extends LevelDefinition {
  /** Где начинается каждая секция — для тестов и инструментов. */
  sections: { id: string; x: number; width: number; base: number }[]
}

export function compose(meta: ChapterMeta, sections: Section[]): ComposedLevel {
  const out: Built = {
    spawns: null,
    cocoon: null,
    checkpoints: [],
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
    currents: [],
    tides: [],
    anchors: [],
    decor: [],
    story: [],
    chases: [],
  }
  const terrain: ((world: VoxelWorld, rng: Rng) => void)[] = []
  const placed: ComposedLevel["sections"] = []
  let offset = 0
  for (const section of sections) {
    const base = section.base ?? 0
    const kit = new Kit(out, terrain, section.id, offset - base)
    out.checkpoints.push({ id: `cp.${section.id}`, position: kit.at(...section.entry), radius: 2.5, goal: section.goal })
    section.build(kit)
    placed.push({ id: section.id, x: offset, width: section.width, base })
    offset += section.width
  }
  const { spawns, cocoon } = out
  if (!spawns || !cocoon) throw new Error(`Глава ${meta.id}: нет старта или кокона`)
  const { height, depth, ...head } = meta
  return {
    ...out,
    ...head,
    spawns,
    cocoon,
    size: { x: offset, y: height, z: depth },
    sections: placed,
    generate(world, seed) {
      const rng = createRng(seed)
      world.fill(0, 0, 0, world.size.x - 1, world.size.y - 1, world.size.z - 1, Material.Rock)
      for (const op of terrain) op(world, rng)
    },
  }
}
