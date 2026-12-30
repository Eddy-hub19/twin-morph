import { activeCurrents, getController, stepBody } from "./controllers"
import type { Chase, LevelDefinition } from "./level"
import { getLevel, LEVELS } from "./levels"
import { moveAxis, overlapsBox, overlapsSolid, SIM_DT, touchesCell, type BodyShape } from "./physics"
import {
  BUTTON_DIG,
  BUTTON_INTERACT,
  type CarryableSnapshot,
  type CellChange,
  type Emote,
  type EnemySnapshot,
  type GameEvent,
  type InputFrame,
  type MatchPhase,
  type MatchSnapshot,
  type ObjectState,
  type PlayerBody,
  type PlayerSnapshot,
  type SolidState,
  type Vec3,
} from "./types"
import { isSolid, Material, type VoxelWorld } from "./voxel"
import { createLevelWorld } from "./world"
import { builtCells, layoutOf, progressAt, SAVE_VERSION, type SaveLayout } from "./migrate"

const DIG_SECONDS: Record<number, number> = { [Material.Soil]: 0.4, [Material.Clay]: 1.6 }
const DIG_HIT_EVERY_TICKS = 5
const INTERACT_RADIUS = 1.1
const REVIVE_SECONDS = 1.5
const AUTO_RESPAWN_SECONDS = 10
const COCOON_SECONDS = 2.5
export const MORPH_SECONDS = 7
const INVULNERABLE_SECONDS = 2
const TONGUE_COOLDOWN = 0.8
/** Дальше этого носильщики выпускают тяжёлый предмет. */
const HEAVY_REACH = 2.2
const BLOCK_SPEED = 1.5
const ENEMY_LEASH = 8
const ENEMY_SHAPE = { halfWidth: 0.4, height: 0.7 }
const ENEMY_KINDS = {
  beetle: { patrol: 1.6, chase: 2.5, sight: 4.5, air: false, tongue: true },
  spider: { patrol: 1.2, chase: 3.4, sight: 3.5, air: false, tongue: true },
  centipede: { patrol: 2.8, chase: 3, sight: 3, air: false, tongue: false },
  dragonfly: { patrol: 2.4, chase: 3, sight: 5, air: true, tongue: true },
  pike: { patrol: 1.8, chase: 3, sight: 5.5, air: true, tongue: false },
  jelly: { patrol: 1, chase: 1, sight: 1.4, air: true, tongue: false },
  gull: { patrol: 3, chase: 3.6, sight: 5, air: true, tongue: false },
} as const
const STUN_SECONDS = 5
/** Окно, за которое второй должен ударить по той же клетке рывком. */
const DOUBLE_DASH_SECONDS = 0.8
/** Досягаемость щелчка клешнёй перед собой. */
const PINCH_REACH = 1.4
const FLOAT_SPEED = 1.2

interface MatchPlayer {
  id: string
  slot: 0 | 1
  connected: boolean
  body: PlayerBody
  ackSeq: number
  previousButtons: number
  /** Куда давит ввод — для толкания валунов. */
  pushX: number
  pushZ: number
  digging: boolean
  downedFor: number
  reviveFor: number
  invulnerableFor: number
  tongueCooldown: number
}

interface MatchEnemy extends EnemySnapshot {
  towardEnd: boolean
  pauseFor: number
  stunFor: number
}

interface MoverState extends SolidState {
  /** 0 = from, 1 = to. */
  t: number
  direction: 1 | -1
  wait: number
}

/** Всё, что переживает перезапуск сервера. */
export interface MatchSave {
  version: 4
  layout: SaveLayout
  levelId: string
  seed: number
  phase: MatchPhase
  checkpointId: string | null
  latched: string[]
  collectedCrystals: string[]
  cells: CellChange[]
  carryables: CarryableSnapshot[]
  blocks: { id: string; x: number; y: number; z: number }[]
}

const flatDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z)
const near = (a: Vec3, b: Vec3, radius: number): boolean => flatDistance(a, b) <= radius && Math.abs(a.y - b.y) <= 1.2
const shapeOf = (player: MatchPlayer): BodyShape => getController(player.body.form).shape
const still = (id: string, x: number, y: number, z: number, size: Vec3): SolidState => ({ id, x, y, z, w: size.x, h: size.y, d: size.z, vx: 0, vy: 0, vz: 0 })

/**
 * Авторитетная симуляция пары игроков на всю кампанию: уровни сменяются внутри
 * одного матча. Транспорта не знает.
 */
export class Match {
  public level!: LevelDefinition
  public world!: VoxelWorld
  public seed!: number
  private tickCount = 0
  private phase: MatchPhase = "playing"
  private players = new Map<string, MatchPlayer>()
  private enemies: MatchEnemy[] = []
  private carryables: CarryableSnapshot[] = []
  private movers: MoverState[] = []
  private blocks: SolidState[] = []
  private pressedPlates = new Set<string>()
  private latched = new Set<string>()
  private timedLevers = new Map<string, number>()
  private openGates = new Set<string>()
  private collected = new Set<string>()
  private crumbling = new Map<string, number>()
  private checkpointId: string | null = null
  private cocoonFor = 0
  private morphFor = 0
  private chase: ObjectState["chase"] = null
  private tideHigh = new Set<string>()
  private tideTicks = 0
  private dashHits = new Map<number, { playerId: string; tick: number }>()
  private digDamage = new Map<number, number>()
  private pendingCells = new Map<number, number>()
  private events: GameEvent[] = []
  /** Растёт при событиях, после которых стоит сохранить прогресс. */
  public saveRevision = 0

  constructor(levelId: string, seed: number) {
    this.load(levelId, seed)
  }

  private load(levelId: string, seed: number): void {
    this.level = getLevel(levelId)
    this.seed = seed
    this.world = createLevelWorld(this.level, seed)
    this.enemies = this.level.enemies.map((e) => ({ id: e.id, ...e.from, yaw: 0, alert: false, stunned: false, towardEnd: true, pauseFor: 0, stunFor: 0 }))
    this.carryables = this.level.carryables.map((c) => ({ id: c.id, ...c.position, carrierId: null, helperId: null, socketId: null }))
    this.movers = this.level.movers.map((m) => ({ ...still(m.id, m.from.x, m.from.y, m.from.z, m.size), t: 0, direction: 1, wait: m.offset ?? 0 }))
    this.blocks = this.level.blocks.map((b) => still(b.id, b.position.x, b.position.y, b.position.z, b.size))
    this.pressedPlates.clear()
    this.latched.clear()
    this.timedLevers.clear()
    this.openGates.clear()
    this.collected.clear()
    this.crumbling.clear()
    this.digDamage.clear()
    this.pendingCells.clear()
    this.checkpointId = null
    this.cocoonFor = 0
    this.morphFor = 0
    this.chase = null
    this.dashHits.clear()
    this.tideHigh.clear()
    this.tideTicks = 0
    this.phase = "playing"
    this.world.boxes = this.solids()
  }

  public static restore(save: MatchSave): Match {
    const match = new Match(save.levelId, save.seed)
    match.world.apply(save.cells)
    match.phase = save.phase === "complete" ? "complete" : "playing"
    match.checkpointId = save.checkpointId
    match.latched = new Set(save.latched)
    match.collected = new Set(save.collectedCrystals)
    match.carryables = save.carryables.map((c) => ({ ...c, carrierId: null, helperId: null }))
    for (const saved of save.blocks) Object.assign(match.blocks.find((b) => b.id === saved.id) ?? {}, saved)
    match.updateGates()
    match.events = []
    match.pendingCells.clear()
    return match
  }

  public serialize(): MatchSave {
    return {
      version: SAVE_VERSION,
      layout: layoutOf(this.level.id),
      levelId: this.level.id,
      seed: this.seed,
      phase: this.phase,
      checkpointId: this.checkpointId,
      latched: [...this.latched].filter((id) => !this.timedLevers.has(id)),
      collectedCrystals: [...this.collected],
      cells: this.diff(),
      carryables: this.carryables.map((c) => ({ ...c, carrierId: null, helperId: null })),
      blocks: this.blocks.map(({ id, x, y, z }) => ({ id, x, y, z })),
    }
  }

  /** Отличия сетки от сгенерированной по seed — для вошедших позже. */
  public diff(): CellChange[] {
    return this.world.diffFrom(createLevelWorld(this.level, this.seed))
  }

  public hasPlayer(id: string): boolean {
    return this.players.has(id)
  }

  public slotOf(id: string): 0 | 1 {
    return this.players.get(id)?.slot ?? 0
  }

  public addPlayer(id: string, preferred?: 0 | 1): 0 | 1 {
    const existing = this.players.get(id)
    if (existing) return existing.slot
    if (this.players.size >= 2) throw new Error("Match is full")
    const taken = (s: 0 | 1) => [...this.players.values()].some((p) => p.slot === s)
    const slot: 0 | 1 = preferred !== undefined && !taken(preferred) ? preferred : taken(0) ? 1 : 0
    this.players.set(id, {
      id,
      slot,
      connected: true,
      body: this.freshBody(slot),
      ackSeq: 0,
      previousButtons: 0,
      pushX: 0,
      pushZ: 0,
      digging: false,
      downedFor: 0,
      reviveFor: 0,
      invulnerableFor: INVULNERABLE_SECONDS,
      tongueCooldown: 0,
    })
    return slot
  }

  private freshBody(slot: 0 | 1): PlayerBody {
    return {
      ...this.spawnPoint(slot),
      vy: 0,
      yaw: Math.PI / 2,
      grounded: false,
      climbing: false,
      downed: false,
      carrying: false,
      bracing: false,
      swimming: false,
      pullFor: 0,
      pullX: 0,
      pullY: 0,
      pullZ: 0,
      dashFor: 0,
      dashCooldown: 0,
      form: this.phase === "complete" ? this.level.nextForm : this.level.form,
    }
  }

  public removePlayer(id: string): void {
    this.drop(id)
    this.players.delete(id)
  }

  public setConnected(id: string, connected: boolean): void {
    const player = this.players.get(id)
    if (!player) return
    player.connected = connected
    player.previousButtons = 0
    player.pushX = 0
    player.pushZ = 0
    player.digging = false
    player.body.bracing = false
    if (!connected) this.drop(id)
    // Новый клиент начинает нумерацию ввода заново.
    else player.ackSeq = 0
  }

  public emote(id: string, emote: Emote): void {
    if (this.players.has(id)) this.events.push({ type: "emote", playerId: id, emote })
  }

  /**
   * Один тик. inputs — сколько кадров ввода на игрока обработать: обычно один,
   * два при догоне очереди, ни одного — если кадр ещё не пришёл (тогда тело
   * замирает, чтобы не разойтись с prediction клиента).
   */
  public tick(inputs: ReadonlyMap<string, readonly InputFrame[]>): void {
    this.tickCount += 1
    if (this.phase === "morph") {
      this.updateMorph(inputs)
      return
    }
    this.updateTides()
    this.updateMovers()
    this.updateBlocks()
    this.world.boxes = this.solids()
    for (const player of this.players.values()) {
      if (!player.connected) continue
      for (const input of inputs.get(player.id) ?? []) this.stepPlayer(player, input)
    }
    this.crushAndShove()
    this.updateRescue()
    this.updateLevers()
    this.updatePlates()
    this.updateGates()
    this.updatePickups()
    this.updateCarryables()
    this.updateCrumbles()
    this.updateHazards()
    this.updateChase()
    this.updateEnemies()
    this.updateCocoon()
  }

  private solids(): SolidState[] {
    return [...this.movers, ...this.blocks].map(({ id, x, y, z, w, h, d, vx, vy, vz }) => ({ id, x, y, z, w, h, d, vx, vy, vz }))
  }

  private activePlayers(): MatchPlayer[] {
    return [...this.players.values()].filter((p) => p.connected)
  }

  private signal(id: string): boolean {
    return this.pressedPlates.has(id) || this.latched.has(id)
  }

  private updateTides(): void {
    this.tideTicks += 1
    for (const tide of this.level.tides ?? []) {
      const phase = (this.tideTicks * SIM_DT) % (tide.low + tide.high)
      const stopped = tide.stopBy?.some((id) => this.signal(id)) === true
      // После восстановления вода в клетках может не совпадать с фазой.
      const high = !stopped && phase >= tide.low
      if (high === this.tideHigh.has(tide.id) && this.tideTicks > 1) continue
      if (high) this.tideHigh.add(tide.id)
      else this.tideHigh.delete(tide.id)
      for (let y = tide.min.y; y < tide.max.y; y++)
        for (let z = tide.min.z; z < tide.max.z; z++)
          for (let x = tide.min.x; x < tide.max.x; x++) {
            const material = this.world.get(x, y, z)
            if (material === (high ? Material.Air : Material.Water)) this.setCell(this.world.index(x, y, z), high ? Material.Water : Material.Air)
          }
    }
  }

  /** Замерший краб принимает падающий камень на панцирь. */
  private jammed(solid: SolidState, x: number, y: number, z: number): boolean {
    const box = { x, y, z, w: solid.w, h: solid.h, d: solid.d }
    return this.activePlayers().some(
      (p) => p.body.form === "crab" && p.body.bracing && overlapsBox(box, p.body.x, p.body.y, p.body.z, shapeOf(p)),
    )
  }

  private updateMovers(): void {
    for (const [i, mover] of this.movers.entries()) {
      const def = this.level.movers[i]
      const held = def.any.some((id) => this.signal(id))
      const length = Math.hypot(def.to.x - def.from.x, def.to.y - def.from.y, def.to.z - def.from.z)
      const step = (def.speed * SIM_DT) / length
      let t = mover.t
      if (def.mode === "signal") t = Math.max(0, Math.min(1, t + (held ? step : -step)))
      else if (held) t = Math.max(0, t - step)
      else if (mover.wait > 0) mover.wait -= SIM_DT
      else {
        t = Math.max(0, Math.min(1, t + step * mover.direction))
        if (t === 0 || t === 1) {
          mover.direction = t === 1 ? -1 : 1
          mover.wait = t === 1 ? 0.5 : 1.6
        }
      }
      const x = def.from.x + (def.to.x - def.from.x) * t
      const y = def.from.y + (def.to.y - def.from.y) * t
      const z = def.from.z + (def.to.z - def.from.z) * t
      if (def.crush && this.jammed(mover, x, y, z)) {
        // Отпущенный камень ещё миг висит: из-под него успевают выбраться.
        mover.wait = 0.8
        Object.assign(mover, { vx: 0, vy: 0, vz: 0 })
        continue
      }
      Object.assign(mover, { t, x, y, z, vx: (x - mover.x) / SIM_DT, vy: (y - mover.y) / SIM_DT, vz: (z - mover.z) / SIM_DT })
    }
  }

  /** Свободен ли объём валуна: клетки, другие тела и игроки. */
  private blockFits(block: SolidState, x: number, y: number, z: number, lifting = false): boolean {
    const e = 1e-4
    for (let cy = Math.floor(y + e); cy <= Math.floor(y + block.h - e); cy++)
      for (let cz = Math.floor(z + e); cz <= Math.floor(z + block.d - e); cz++)
        for (let cx = Math.floor(x + e); cx <= Math.floor(x + block.w - e); cx++) if (isSolid(this.world.get(cx, cy, cz))) return false
    const overlaps = (o: SolidState) =>
      o.id !== block.id && x + block.w > o.x + e && x < o.x + o.w - e && y + block.h > o.y + e && y < o.y + o.h - e && z + block.d > o.z + e && z < o.z + o.d - e
    if ([...this.blocks, ...this.movers].some(overlaps)) return false
    const moved = { x, y, z, w: block.w, h: block.h, d: block.d }
    // Всплывающий плот не останавливают те, кто на нём стоит: он их поднимает.
    const top = block.y + block.h - 0.15
    return !this.activePlayers().some((p) => !(lifting && p.body.y >= top) && overlapsBox(moved, p.body.x, p.body.y, p.body.z, shapeOf(p)))
  }

  private onWater(block: SolidState, offset: number): boolean {
    const y = Math.floor(block.y + offset)
    for (let z = Math.floor(block.z + 1e-4); z <= Math.floor(block.z + block.d - 1e-4); z++)
      for (let x = Math.floor(block.x + 1e-4); x <= Math.floor(block.x + block.w - 1e-4); x++)
        if (this.world.get(x, y, z) === Material.Water) return true
    return false
  }

  private updateBlocks(): void {
    for (const [i, block] of this.blocks.entries()) {
      const def = this.level.blocks[i]
      const before = { x: block.x, y: block.y, z: block.z }
      const fallen = Math.round(Math.max(block.y - 6 * SIM_DT, Math.floor(block.y - 1e-4)) * 1000) / 1000
      const raised = Math.round((block.y + FLOAT_SPEED * SIM_DT) * 1000) / 1000
      if (def.floats && this.onWater(block, 0.05) && this.blockFits(block, block.x, raised, block.z, true)) block.y = raised
      else if (block.y > 0 && !(def.floats && this.onWater(block, -0.05)) && this.blockFits(block, block.x, fallen, block.z)) block.y = fallen
      else {
        const axis = def.axis
        const size = axis === "x" ? block.w : block.d
        const other = axis === "x" ? "z" : "x"
        const otherSize = axis === "x" ? block.d : block.w
        let forward = 0
        let backward = 0
        for (const p of this.activePlayers()) {
          const half = shapeOf(p).halfWidth
          const b = p.body
          if (b.downed || b.y + 0.3 < block.y || b.y > block.y + block.h - 0.1) continue
          if (b[other] + half <= block[other] || b[other] - half >= block[other] + otherSize) continue
          const push = axis === "x" ? p.pushX : p.pushZ
          if (push > 0.5 && Math.abs(b[axis] + half - block[axis]) < 0.12) forward += 1
          if (push < -0.5 && Math.abs(b[axis] - half - (block[axis] + size)) < 0.12) backward += 1
        }
        const direction = forward >= def.pushers ? 1 : backward >= def.pushers ? -1 : 0
        if (direction !== 0) {
          const next = { x: block.x, y: block.y, z: block.z }
          // Округление гасит накопление дроби: валун точно ложится в клетки.
          next[axis] = Math.round((next[axis] + direction * BLOCK_SPEED * SIM_DT) * 1000) / 1000
          const [min, max] = def.limit ?? [-Infinity, Infinity]
          if (next[axis] >= min && next[axis] <= max && this.blockFits(block, next.x, next.y, next.z)) block[axis] = next[axis]
        }
      }
      block.vx = (block.x - before.x) / SIM_DT
      block.vy = (block.y - before.y) / SIM_DT
      block.vz = (block.z - before.z) / SIM_DT
      if (block.y !== before.y && block.y === Math.floor(block.y)) this.saveRevision += 1
    }
  }

  private stepPlayer(player: MatchPlayer, input: InputFrame): void {
    const supports = this.activePlayers()
      .filter((p) => p !== player && p.body.bracing)
      .map((p) => p.body)
    const dashing = player.body.dashFor > 0
    stepBody(player.body, input, {
      world: this.world,
      solids: this.world.boxes as SolidState[],
      supports,
      currents: activeCurrents(this.level, this.flows()),
    })
    if (!dashing && player.body.dashFor > 0) this.events.push({ type: "dash", playerId: player.id })
    if (player.body.dashFor > 0) this.dashImpact(player)
    player.ackSeq = input.seq
    player.pushX = input.mx
    player.pushZ = input.mz
    player.tongueCooldown = Math.max(0, player.tongueCooldown - SIM_DT)

    const pressed = input.buttons & ~player.previousButtons
    player.previousButtons = input.buttons
    player.digging = false
    if (player.body.downed) return

    const form = getController(player.body.form)
    if (input.buttons & BUTTON_DIG && form.canDig && !player.body.carrying) this.dig(player, input)
    if (pressed & BUTTON_DIG && form.tongueRange > 0) this.tongue(player, form.tongueRange)
    if (pressed & BUTTON_DIG && form.sideways) this.pinch(player)
    if (pressed & BUTTON_INTERACT) this.interact(player)
  }

  private dig(player: MatchPlayer, input: InputFrame): void {
    const { body } = player
    const { halfWidth, height } = shapeOf(player)
    const reach = 0.55
    let { x, y, z } = body
    if (input.my !== 0 && input.mx === 0 && input.mz === 0) y += input.my > 0 ? reach : -reach
    else {
      x += Math.sin(body.yaw) * reach
      z += Math.cos(body.yaw) * reach
    }

    for (let cy = Math.floor(y + 1e-4); cy <= Math.floor(y + height - 1e-4); cy++)
      for (let cz = Math.floor(z - halfWidth + 1e-4); cz <= Math.floor(z + halfWidth - 1e-4); cz++)
        for (let cx = Math.floor(x - halfWidth + 1e-4); cx <= Math.floor(x + halfWidth - 1e-4); cx++) {
          const material = this.world.get(cx, cy, cz)
          const needed = DIG_SECONDS[material]
          if (needed === undefined) continue
          const index = this.world.index(cx, cy, cz)
          player.digging = true
          // Урон копится на клетке: двое, роющие одну, справляются вдвое быстрее.
          const damage = (this.digDamage.get(index) ?? 0) + SIM_DT
          if (damage + 1e-9 >= needed) {
            this.digDamage.delete(index)
            this.setCell(index, Material.Air)
            this.events.push({ type: "cellDestroyed", cell: index, material })
          } else {
            this.digDamage.set(index, damage)
            if (this.tickCount % DIG_HIT_EVERY_TICKS === 0) this.events.push({ type: "digHit", playerId: player.id, cell: index })
          }
        }
  }

  private flows(): string[] {
    return (this.level.currents ?? [])
      .filter((c) => !c.offBy?.some((id) => this.signal(id)) && (!c.tide || this.tideHigh.has(c.tide)))
      .map((c) => c.id)
  }

  /** Рывок: хрупкое (Clay) ломается одним, плотное (Soil) — только двумя подряд. */
  private dashImpact(player: MatchPlayer): void {
    const { body } = player
    const { halfWidth, height } = shapeOf(player)
    const x = body.x + Math.sin(body.yaw) * 0.45
    const z = body.z + Math.cos(body.yaw) * 0.45
    for (let cy = Math.floor(body.y + 1e-4); cy <= Math.floor(body.y + height - 1e-4); cy++)
      for (let cz = Math.floor(z - halfWidth); cz <= Math.floor(z + halfWidth); cz++)
        for (let cx = Math.floor(x - halfWidth); cx <= Math.floor(x + halfWidth); cx++) {
          const material = this.world.get(cx, cy, cz)
          if (material !== Material.Clay && material !== Material.Soil) continue
          const index = this.world.index(cx, cy, cz)
          if (material === Material.Soil) {
            const first = this.dashHits.get(index)
            if (!first || first.playerId === player.id || this.tickCount - first.tick > DOUBLE_DASH_SECONDS / SIM_DT) {
              this.dashHits.set(index, { playerId: player.id, tick: this.tickCount })
              continue
            }
          }
          this.setCell(index, this.fluidAt(cx, cy, cz))
          this.events.push({ type: "cellDestroyed", cell: index, material })
        }
    for (const enemy of this.enemies) if (near(enemy, body, 1.2)) this.stun(enemy)
  }

  /** Разбитая под водой клетка заполняется водой. */
  private fluidAt(x: number, y: number, z: number): number {
    const wet = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].some(([dx, dy, dz]) => this.world.get(x + dx, y + dy, z + dz) === Material.Water)
    return wet ? Material.Water : Material.Air
  }

  private stun(enemy: MatchEnemy): void {
    if (enemy.stunFor <= 0) this.events.push({ type: "stunned", enemyId: enemy.id })
    enemy.stunFor = STUN_SECONDS
    enemy.stunned = true
    enemy.alert = false
  }

  private lineOfSight(a: Vec3, b: Vec3): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 4)
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      if (isSolid(this.world.get(Math.floor(a.x + (b.x - a.x) * t), Math.floor(a.y + (b.y - a.y) * t + 0.4), Math.floor(a.z + (b.z - a.z) * t)))) return false
    }
    return true
  }

  /**
   * Язык. Цель — то, на что лягушка смотрит: напарник (в том числе сбитый —
   * это спасение), зацеп, рычаг, предмет или насекомое. Если впереди ничего
   * нет, тянемся к напарнику.
   */
  private tongue(player: MatchPlayer, range: number): void {
    if (player.tongueCooldown > 0) return
    player.tongueCooldown = TONGUE_COOLDOWN
    const { body } = player
    const eye = { x: body.x, y: body.y + 0.4, z: body.z }
    const sees = (p: Vec3) =>
      Math.hypot(p.x - body.x, p.y - body.y, p.z - body.z) <= range &&
      // Сверху вниз смотрим из чуть приподнятой точки: край уступа не мешает.
      (this.lineOfSight(body, p) || this.lineOfSight({ ...body, y: body.y + 1.2 }, { ...p, y: p.y + 1.2 }))
    const facing = (p: Vec3) => {
      const dx = p.x - body.x
      const dz = p.z - body.z
      const flat = Math.hypot(dx, dz)
      return flat < 0.3 ? 1 : (dx * Math.sin(body.yaw) + dz * Math.cos(body.yaw)) / flat
    }

    const partner = this.activePlayers().find((p) => p !== player)
    const targets: { position: Vec3; hit: () => void }[] = []
    const pullPartner = partner && {
      position: partner.body,
      hit: () => {
        this.drop(partner.id)
        Object.assign(partner.body, { pullFor: 0.9, pullX: body.x, pullY: body.y + 0.7, pullZ: body.z })
      },
    }
    if (pullPartner) targets.push(pullPartner)
    for (const anchor of this.level.anchors ?? [])
      targets.push({ position: anchor.position, hit: () => Object.assign(body, { pullFor: 0.9, pullX: anchor.position.x, pullY: anchor.position.y, pullZ: anchor.position.z }) })
    for (const lever of this.level.levers)
      if (!this.latched.has(lever.id)) targets.push({ position: lever.position, hit: () => this.pull(lever) })
    for (const item of this.carryables) {
      const def = this.level.carryables.find((c) => c.id === item.id)!
      if (item.socketId || item.carrierId || def.heavy) continue
      targets.push({ position: item, hit: () => Object.assign(item, { x: body.x, y: body.y + 0.2, z: body.z }) })
    }
    for (const [i, enemy] of this.enemies.entries())
      if (ENEMY_KINDS[this.level.enemies[i].kind ?? "beetle"].tongue && !enemy.stunned) targets.push({ position: enemy, hit: () => this.stun(enemy) })

    const ahead = targets
      .filter((t) => facing(t.position) > 0.5 && sees(t.position))
      .map((t) => ({ ...t, score: facing(t.position) * 4 - Math.hypot(t.position.x - eye.x, t.position.y - body.y, t.position.z - eye.z) * 0.3 }))
      .sort((a, b) => b.score - a.score)[0]
    const chosen = ahead ?? (pullPartner && sees(pullPartner.position) ? pullPartner : undefined)
    if (chosen) {
      const { x, y, z } = chosen.position
      this.events.push({ type: "tongue", playerId: player.id, x, y, z, hit: true })
      chosen.hit()
    } else {
      this.events.push({ type: "tongue", playerId: player.id, x: body.x + Math.sin(body.yaw) * 2, y: body.y, z: body.z + Math.cos(body.yaw) * 2, hit: false })
    }
  }

  /** Щелчок клешнёй: рычаг или мелкий враг прямо перед панцирем или рядом. */
  private pinch(player: MatchPlayer): void {
    const { body } = player
    const lever = this.level.levers.find((l) => !this.latched.has(l.id) && near(body, l.position, PINCH_REACH))
    if (lever) this.pull(lever)
    for (const enemy of this.enemies) if (near(enemy, body, PINCH_REACH)) this.stun(enemy)
  }

  private pull(lever: LevelDefinition["levers"][number]): void {
    this.latched.add(lever.id)
    if (lever.seconds) this.timedLevers.set(lever.id, lever.seconds)
    else this.saveRevision += 1
    this.events.push({ type: "lever", leverId: lever.id })
  }

  private interact(player: MatchPlayer): void {
    const { body } = player
    const carried = this.carryables.find((c) => c.carrierId === player.id || c.helperId === player.id)
    if (carried) {
      const def = this.level.carryables.find((c) => c.id === carried.id)!
      const socket = this.level.sockets.find((s) => s.accepts === carried.id && near(body, s.position, INTERACT_RADIUS))
      // Тяжёлое в гнездо кладут только вдвоём.
      if (socket && (!def.heavy || (carried.carrierId && carried.helperId))) {
        this.release(carried)
        Object.assign(carried, socket.position, { socketId: socket.id })
        this.latched.add(socket.id)
        for (const cell of socket.builds?.cells ?? []) this.setCell(this.world.index(cell.x, cell.y, cell.z), socket.builds!.material)
        this.saveRevision += 1
        this.events.push({ type: "socketFilled", socketId: socket.id })
      } else this.drop(player.id)
      return
    }

    const lever = this.level.levers.find((l) => !this.latched.has(l.id) && near(body, l.position, INTERACT_RADIUS))
    if (lever) {
      this.pull(lever)
      return
    }

    const rescuing = [...this.players.values()].some(
      (other) => other !== player && other.body.downed && near(body, other.body, INTERACT_RADIUS + 0.3),
    )
    if (rescuing) return
    for (const item of this.carryables) {
      if (item.socketId || !near(body, item, INTERACT_RADIUS)) continue
      const heavy = this.level.carryables.find((c) => c.id === item.id)!.heavy
      if (!item.carrierId) item.carrierId = player.id
      else if (heavy && !item.helperId) item.helperId = player.id
      else continue
      body.carrying = true
      body.bracing = false
      return
    }
  }

  private release(item: CarryableSnapshot): void {
    for (const id of [item.carrierId, item.helperId]) {
      const holder = id ? this.players.get(id) : undefined
      if (holder) holder.body.carrying = false
    }
    item.carrierId = null
    item.helperId = null
  }

  /** Игрок отпускает предмет; второй носильщик остаётся держать. */
  private drop(playerId: string): void {
    const player = this.players.get(playerId)
    for (const item of this.carryables) {
      if (item.carrierId === playerId) {
        item.carrierId = item.helperId
        item.helperId = null
      } else if (item.helperId === playerId) item.helperId = null
    }
    if (player) player.body.carrying = false
  }

  private updateCarryables(): void {
    for (const item of this.carryables) {
      const carrier = item.carrierId ? this.players.get(item.carrierId) : undefined
      const helper = item.helperId ? this.players.get(item.helperId) : undefined
      if (carrier && helper) {
        if (flatDistance(carrier.body, helper.body) > HEAVY_REACH) this.release(item)
        else {
          item.x = (carrier.body.x + helper.body.x) / 2
          item.y = (carrier.body.y + helper.body.y) / 2 + 0.65
          item.z = (carrier.body.z + helper.body.z) / 2
          continue
        }
      }
      const heavy = this.level.carryables.find((c) => c.id === item.id)!.heavy
      if (carrier && !heavy) {
        item.x = carrier.body.x
        item.y = carrier.body.y + 0.65
        item.z = carrier.body.z
        continue
      }
      // Тяжёлое в одиночку не поднять: лежит, пока не подойдёт второй.
      if (carrier && heavy && !near(carrier.body, item, HEAVY_REACH)) this.release(item)
      // Уроненное в провал или воду тоже возвращается.
      const lost = !item.socketId && this.level.hazards.some((h) => item.x > h.min.x && item.x < h.max.x && item.z > h.min.z && item.z < h.max.z && item.y < h.max.y + 0.5 && item.y > h.min.y - 2)
      if (lost) this.sendHome(item)
      if (!item.socketId) {
        const shape = { halfWidth: 0.2, height: 0.4 }
        if (!overlapsSolid(this.world, item.x, item.y - 0.15, item.z, shape)) moveAxis(this.world, item, "y", -0.15, shape)
      }
    }
  }

  /** Подвижное тело въехало в игрока: давящее сбивает, остальное выталкивает. */
  private crushAndShove(): void {
    for (const player of this.activePlayers()) {
      const shape = shapeOf(player)
      for (const solid of this.world.boxes as SolidState[]) {
        const { body } = player
        if (!overlapsBox(solid, body.x, body.y, body.z, shape)) continue
        const crush = this.level.movers.find((m) => m.id === solid.id)?.crush
        if (crush && !body.downed && player.invulnerableFor <= 0) this.down(player)
        if (crush) continue
        const top = solid.y + solid.h
        if (top - body.y < 0.6) body.y = top
        else if (body.x < solid.x + solid.w / 2) body.x = solid.x - shape.halfWidth
        else body.x = solid.x + solid.w + shape.halfWidth
      }
    }
  }

  private down(player: MatchPlayer): void {
    this.drop(player.id)
    player.body.downed = true
    player.digging = false
    player.downedFor = 0
    this.events.push({ type: "downed", playerId: player.id })
  }

  private updateRescue(): void {
    const all = [...this.players.values()]
    const connected = this.activePlayers()
    if (connected.length > 1 && connected.every((p) => p.body.downed)) {
      for (const player of connected) this.respawn(player)
      return
    }

    for (const player of all) {
      player.invulnerableFor = Math.max(0, player.invulnerableFor - SIM_DT)
      if (!player.body.downed) continue
      player.downedFor += SIM_DT
      const rescuer = connected.find(
        (other) => other !== player && !other.body.downed && other.previousButtons & BUTTON_INTERACT && near(other.body, player.body, INTERACT_RADIUS + 0.3),
      )
      player.reviveFor = rescuer ? player.reviveFor + SIM_DT : 0
      if (rescuer && player.reviveFor >= REVIVE_SECONDS) {
        this.revive(player)
        this.events.push({ type: "revived", playerId: player.id, byPlayerId: rescuer.id })
      } else if (player.downedFor >= AUTO_RESPAWN_SECONDS) this.respawn(player)
    }
  }

  private revive(player: MatchPlayer): void {
    player.body.downed = false
    player.downedFor = 0
    player.reviveFor = 0
    player.invulnerableFor = INVULNERABLE_SECONDS
  }

  private spawnPoint(slot: 0 | 1): Vec3 {
    const checkpoint = this.level.checkpoints.find((c) => c.id === this.checkpointId)
    if (!checkpoint) return { ...this.level.spawns[slot] }
    return { ...checkpoint.position, z: checkpoint.position.z + slot }
  }

  /** Страховка от тупика: игрок сам просит вернуть его к контрольной точке. */
  public requestRespawn(id: string): void {
    const player = this.players.get(id)
    if (player && player.connected && this.phase === "playing") this.respawn(player)
  }

  /** Инструмент разработчика: глава с контрольной точки, всё до неё пройдено. */
  public devWarp(levelId: string, checkpointId: string | null): boolean {
    const level = LEVELS.find((l) => l.id === levelId)
    if (!level || (checkpointId !== null && !level.checkpoints.some((c) => c.id === checkpointId))) return false
    const progress = progressAt(levelId, checkpointId)
    this.load(levelId, this.seed)
    this.checkpointId = progress.checkpointId
    this.latched = new Set(progress.latched)
    this.carryables = progress.carryables
    for (const [index, material] of builtCells(levelId, progress.latched)) this.setCell(index, material)
    this.updateGates()
    for (const player of this.players.values()) {
      player.body = this.freshBody(player.slot)
      player.downedFor = 0
      player.invulnerableFor = INVULNERABLE_SECONDS
    }
    this.world.boxes = this.solids()
    this.pendingCells.clear()
    this.events = [{ type: "levelStarted", levelId }]
    this.saveRevision += 1
    return true
  }

  /** Инструмент разработчика: повторить превращение в конце текущей главы. */
  public devMorph(): void {
    this.phase = "morph"
    this.morphFor = 0
    for (const player of this.players.values()) this.drop(player.id)
    this.events.push({ type: "metamorphosis", from: this.level.form, to: this.level.nextForm })
  }

  public get checkpoint(): string | null {
    return this.checkpointId
  }

  private sendHome(item: CarryableSnapshot): void {
    this.release(item)
    Object.assign(item, this.level.carryables.find((c) => c.id === item.id)!.position)
  }

  private respawn(player: MatchPlayer): void {
    // Упавший с ношей не должен унести её в пропасть: предмет возвращается на место.
    for (const item of this.carryables) if (item.carrierId === player.id && !item.helperId) this.sendHome(item)
    this.drop(player.id)
    Object.assign(player.body, this.spawnPoint(player.slot), { vy: 0, pullFor: 0 })
    this.revive(player)
    this.events.push({ type: "respawned", playerId: player.id })
  }

  private updateLevers(): void {
    for (const [id, left] of this.timedLevers) {
      if (left > SIM_DT) this.timedLevers.set(id, left - SIM_DT)
      else {
        this.timedLevers.delete(id)
        this.latched.delete(id)
      }
    }
  }

  private updatePlates(): void {
    for (const plate of this.level.plates) {
      const p = plate.position
      const bodies = this.activePlayers().filter((o) => flatDistance(o.body, p) <= (plate.heavy ? 1.1 : 0.75) && Math.abs(o.body.y - p.y) < 0.4).length
      const stone = this.blocks.some((b) => p.x > b.x - 0.2 && p.x < b.x + b.w + 0.2 && p.z > b.z - 0.2 && p.z < b.z + b.d + 0.2 && Math.abs(b.y - p.y) < 0.4)
      const pressed = stone || bodies >= (plate.heavy ? 2 : 1)
      if (pressed === this.pressedPlates.has(plate.id)) continue
      if (pressed) this.pressedPlates.add(plate.id)
      else this.pressedPlates.delete(plate.id)
      this.events.push({ type: "plate", plateId: plate.id, pressed })
    }
  }

  private updateGates(): void {
    for (const gate of this.level.gates) {
      if (gate.latch && !this.latched.has(gate.id) && gate.requires.every((id) => this.signal(id))) {
        this.latched.add(gate.id)
        this.saveRevision += 1
      }
    }

    // Несколько правил могут управлять одним проёмом: открыт, если хоть одно.
    const openCells = new Set<number>()
    const wanted = new Set<string>()
    for (const gate of this.level.gates) {
      if (!(gate.latch ? this.latched.has(gate.id) : gate.requires.every((id) => this.signal(id)))) continue
      wanted.add(gate.id)
      for (const c of gate.cells) openCells.add(this.world.index(c.x, c.y, c.z))
    }

    for (const gate of this.level.gates) {
      for (const c of gate.cells) {
        const index = this.world.index(c.x, c.y, c.z)
        if (openCells.has(index)) this.setCell(index, Material.Air)
        // Ворота не закрываются сквозь игрока или врага.
        else if (this.world.cells[index] === Material.Air && !this.occupied(c)) this.setCell(index, Material.Root)
      }
      const open = wanted.has(gate.id)
      if (open === this.openGates.has(gate.id)) continue
      if (open) this.openGates.add(gate.id)
      else this.openGates.delete(gate.id)
      this.events.push({ type: open ? "gateOpened" : "gateClosed", gateId: gate.id })
    }
  }

  private occupied(cell: Vec3): boolean {
    const box = { ...cell, w: 1, h: 1, d: 1 }
    return (
      [...this.players.values()].some((p) => overlapsBox(box, p.body.x, p.body.y, p.body.z, shapeOf(p))) ||
      this.enemies.some((e) => overlapsBox(box, e.x, e.y, e.z, ENEMY_SHAPE))
    )
  }

  private updateCrumbles(): void {
    for (const group of this.level.crumbles) {
      const timer = this.crumbling.get(group.id)
      if (timer === undefined) {
        const stepped = this.activePlayers().some((p) =>
          group.cells.some((c) => Math.abs(p.body.y - (c.y + 1)) < 0.1 && Math.floor(p.body.x) === c.x && Math.floor(p.body.z) === c.z),
        )
        if (stepped) this.crumbling.set(group.id, 0)
        continue
      }
      const next = timer + SIM_DT
      this.crumbling.set(group.id, next)
      if (timer < group.delay && next >= group.delay) {
        for (const c of group.cells) this.setCell(this.world.index(c.x, c.y, c.z), this.fluidAt(c.x, c.y, c.z))
        this.events.push({ type: "crumble", groupId: group.id })
      } else if (next >= group.delay + group.restore && !group.cells.some((c) => this.occupied(c))) {
        for (const c of group.cells) this.setCell(this.world.index(c.x, c.y, c.z), group.material ?? Material.Soil)
        this.crumbling.delete(group.id)
      }
    }
  }

  private updateHazards(): void {
    for (const player of this.activePlayers()) {
      const { x, y, z } = player.body
      if (this.level.hazards.some((h) => x > h.min.x && x < h.max.x && y < h.max.y && y > h.min.y - 2 && z > h.min.z && z < h.max.z)) this.respawn(player)
    }
  }

  private updateChase(): void {
    const team = this.activePlayers()
    if (team.length === 0) return
    const inside = (b: Vec3, c: Chase) => b.x >= c.min.x && b.x < c.max.x && b.y >= c.min.y - 0.5 && b.y < c.max.y && b.z >= c.min.z && b.z < c.max.z
    const chase = this.level.chases?.find((c) => c.id === this.chase?.id)
    if (!chase || !this.chase) {
      const next = this.level.chases?.find((c) => !this.latched.has(c.id) && team.some((p) => inside(p.body, c) && p.body[c.axis] < c.end))
      if (!next) return
      this.chase = { id: next.id, axis: next.axis, front: next.start }
      this.events.push({ type: "chaseStarted" })
      return
    }
    // Оба уже дальше конца — обвал позади навсегда.
    if (team.every((p) => p.body[chase.axis] >= chase.end)) {
      this.chase = null
      this.latched.add(chase.id)
      this.saveRevision += 1
      return
    }
    // Пока напарник не в сети, обвал ждёт.
    if (team.length < 2) return
    const front = Math.min(chase.end - 0.5, this.chase.front + chase.speed * SIM_DT)
    this.chase = { ...this.chase, front }
    if (!team.some((p) => p.body[chase.axis] < front)) return
    this.chase = null
    for (const player of team) this.respawn(player)
    // Проход засыпает заново: попытка начинается с нуля.
    const fresh = createLevelWorld(this.level, this.seed)
    for (let i = 0; i < fresh.cells.length; i++) {
      const [x, y, z] = fresh.coords(i)
      if (x >= chase.min.x && x < chase.max.x && y >= chase.min.y && y < chase.max.y && z >= chase.min.z && z < chase.max.z) this.setCell(i, fresh.cells[i])
    }
    this.events.push({ type: "chaseReset" })
  }

  private updatePickups(): void {
    for (const player of this.activePlayers()) {
      if (player.body.downed) continue
      for (const crystal of this.level.crystals) {
        if (this.collected.has(crystal.id) || !near(player.body, crystal.position, 0.8)) continue
        this.collected.add(crystal.id)
        this.saveRevision += 1
        this.events.push({ type: "crystal", crystalId: crystal.id, playerId: player.id })
      }
      for (const checkpoint of this.level.checkpoints) {
        if (this.checkpointId === checkpoint.id || Math.hypot(player.body.x - checkpoint.position.x, player.body.z - checkpoint.position.z) > checkpoint.radius || Math.abs(player.body.y - checkpoint.position.y) > 3) continue
        // Чекпоинты только вперёд: по порядку в определении уровня.
        const order = (id: string | null) => this.level.checkpoints.findIndex((c) => c.id === id)
        if (order(checkpoint.id) < order(this.checkpointId)) continue
        this.checkpointId = checkpoint.id
        this.saveRevision += 1
        this.events.push({ type: "checkpoint", checkpointId: checkpoint.id })
      }
    }
  }

  /** Рядом светится отпугивающий предмет. */
  private shielded(body: Vec3): boolean {
    return this.carryables.some((item) => {
      const radius = this.level.carryables.find((c) => c.id === item.id)!.repels
      return radius !== undefined && near(body, item, radius)
    })
  }

  private updateEnemies(): void {
    for (const [i, enemy] of this.enemies.entries()) {
      const route = this.level.enemies[i]
      const home = route.from
      const kind = ENEMY_KINDS[route.kind ?? "beetle"]
      if (enemy.stunFor > 0) {
        enemy.stunFor -= SIM_DT
        enemy.stunned = enemy.stunFor > 0
        continue
      }
      if (enemy.pauseFor > 0) {
        enemy.pauseFor -= SIM_DT
        continue
      }
      const calm = route.calmedBy !== undefined && this.latched.has(route.calmedBy)
      const reach = (p: MatchPlayer) =>
        kind.air ? Math.hypot(enemy.x - p.body.x, enemy.y - p.body.y, enemy.z - p.body.z) <= kind.sight : near(enemy, p.body, kind.sight)
      const prey = (calm ? [] : this.activePlayers())
        .filter((p) => !p.body.downed && !p.body.bracing && p.invulnerableFor <= 0 && !this.shielded(p.body))
        .filter((p) => reach(p) && flatDistance(home, p.body) <= (route.leash ?? ENEMY_LEASH))
        .sort((a, b) => flatDistance(enemy, a.body) - flatDistance(enemy, b.body))[0]
      enemy.alert = prey !== undefined
      const target: Vec3 = prey ? prey.body : calm ? home : enemy.towardEnd ? route.to : route.from

      const dx = target.x - enemy.x
      const dz = target.z - enemy.z
      const dy = kind.air ? target.y - enemy.y : 0
      const distance = Math.hypot(dx, dy, dz)
      if (distance > 0.05) {
        const step = Math.min(distance, (prey ? kind.chase : kind.patrol) * SIM_DT)
        enemy.yaw = Math.atan2(dx, dz)
        const hitX = moveAxis(this.world, enemy, "x", (dx / distance) * step, ENEMY_SHAPE)
        const hitZ = moveAxis(this.world, enemy, "z", (dz / distance) * step, ENEMY_SHAPE)
        if (kind.air) moveAxis(this.world, enemy, "y", (dy / distance) * step, ENEMY_SHAPE)
        if (!prey && (hitX || hitZ)) enemy.towardEnd = !enemy.towardEnd
      } else if (!prey) enemy.towardEnd = !enemy.towardEnd
      if (!kind.air && !touchesCell(this.world, enemy.x, enemy.y - 0.2, enemy.z, ENEMY_SHAPE)) moveAxis(this.world, enemy, "y", -0.2, ENEMY_SHAPE)

      if (prey && near(enemy, prey.body, 0.7)) {
        this.down(prey)
        enemy.pauseFor = 2
      }
    }
  }

  private updateCocoon(): void {
    if (this.phase !== "playing") return
    const { cocoon } = this.level
    const team = this.activePlayers()
    const ready =
      team.length === 2 &&
      cocoon.requires.every((id) => this.latched.has(id)) &&
      team.every((p) => !p.body.downed && p.previousButtons & BUTTON_INTERACT && near(p.body, cocoon.position, cocoon.radius))
    this.cocoonFor = ready ? this.cocoonFor + SIM_DT : 0
    if (this.cocoonFor < COCOON_SECONDS) return

    this.phase = "morph"
    this.morphFor = 0
    for (const player of this.players.values()) {
      this.drop(player.id)
      player.body.bracing = false
    }
    this.events.push({ type: "metamorphosis", from: this.level.form, to: this.level.nextForm })
  }

  /** Сцена превращения: ввод подтверждаем, но тела не двигаются. */
  private updateMorph(inputs: ReadonlyMap<string, readonly InputFrame[]>): void {
    for (const player of this.players.values()) {
      const last = inputs.get(player.id)?.at(-1)
      if (last) player.ackSeq = last.seq
    }
    this.morphFor += SIM_DT
    if (this.morphFor < MORPH_SECONDS) return

    const next = LEVELS[LEVELS.findIndex((l) => l.id === this.level.id) + 1]
    this.saveRevision += 1
    if (!next) {
      this.phase = "complete"
      for (const player of this.players.values()) player.body.form = this.level.nextForm
      return
    }
    // Новый seed выводится из прежнего: кампания воспроизводима целиком.
    this.load(next.id, (Math.imul(this.seed, 1664525) + 1013904223) >>> 0)
    for (const player of this.players.values()) {
      player.body = this.freshBody(player.slot)
      player.downedFor = 0
      player.invulnerableFor = INVULNERABLE_SECONDS
    }
    this.events.push({ type: "levelStarted", levelId: next.id })
  }

  private setCell(index: number, material: number): void {
    if (this.world.cells[index] === material) return
    this.world.setIndex(index, material)
    this.pendingCells.set(index, material)
  }

  private objectState(): ObjectState {
    return {
      pressedPlates: [...this.pressedPlates],
      latched: [...this.latched],
      openGates: [...this.openGates],
      collectedCrystals: [...this.collected],
      checkpointId: this.checkpointId,
      cocoonProgress: Math.min(1, this.cocoonFor / COCOON_SECONDS),
      morphProgress: this.phase === "morph" ? Math.min(1, this.morphFor / MORPH_SECONDS) : 0,
      chaseX: this.chase?.axis === "x" ? this.chase.front : null,
      chase: this.chase,
      flows: this.flows(),
      tides: [...this.tideHigh],
    }
  }

  private playerSnapshot(p: MatchPlayer): PlayerSnapshot {
    return {
      ...p.body,
      id: p.id,
      slot: p.slot,
      connected: p.connected,
      ackSeq: p.ackSeq,
      digging: p.digging,
      reviveProgress: Math.min(1, p.reviveFor / REVIVE_SECONDS),
    }
  }

  /** Забирает накопленные изменения клеток и события. */
  public takeSnapshot(): MatchSnapshot {
    const snapshot: MatchSnapshot = {
      tick: this.tickCount,
      levelId: this.level.id,
      seed: this.seed,
      phase: this.phase,
      players: [...this.players.values()].map((p) => this.playerSnapshot(p)),
      enemies: this.enemies.map(({ id, x, y, z, yaw, alert, stunned }) => ({ id, x, y, z, yaw, alert, stunned })),
      carryables: this.carryables.map((c) => ({ ...c })),
      solids: this.solids(),
      objects: this.objectState(),
      cells: [...this.pendingCells],
      worldHash: this.world.hash,
      events: this.events,
    }
    this.pendingCells.clear()
    this.events = []
    return snapshot
  }
}
