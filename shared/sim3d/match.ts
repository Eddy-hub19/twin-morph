import { getController } from "./controllers"
import type { LevelDefinition } from "./level"
import { getLevel } from "./levels"
import { moveAxis, overlapsSolid, SIM_DT } from "./physics"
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
  type Vec3,
} from "./types"
import { Material, type VoxelWorld } from "./voxel"
import { createLevelWorld } from "./world"

const SOIL_DIG_SECONDS = 0.4
const DIG_HIT_EVERY_TICKS = 5
const INTERACT_RADIUS = 1.1
const REVIVE_SECONDS = 1.5
const AUTO_RESPAWN_SECONDS = 10
const COCOON_SECONDS = 2.5
const INVULNERABLE_SECONDS = 2
const ENEMY_PATROL_SPEED = 1.6
const ENEMY_CHASE_SPEED = 2.5
const ENEMY_SIGHT = 4.5
const ENEMY_LEASH = 8
const ENEMY_SHAPE = { halfWidth: 0.4, height: 0.7 }
const NEUTRAL: InputFrame = { seq: 0, mx: 0, my: 0, mz: 0, buttons: 0 }

interface MatchPlayer {
  id: string
  slot: 0 | 1
  connected: boolean
  body: PlayerBody
  ackSeq: number
  previousButtons: number
  digging: boolean
  downedFor: number
  reviveFor: number
  invulnerableFor: number
}

interface MatchEnemy extends EnemySnapshot {
  towardEnd: boolean
  pauseFor: number
}

/** Всё, что переживает перезапуск сервера. */
export interface MatchSave {
  version: 1
  levelId: string
  seed: number
  phase: MatchPhase
  checkpointId: string | null
  latched: string[]
  collectedCrystals: string[]
  cells: CellChange[]
  carryables: CarryableSnapshot[]
}

const flatDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z)
const near = (a: Vec3, b: Vec3, radius: number): boolean => flatDistance(a, b) <= radius && Math.abs(a.y - b.y) <= 1.2

/**
 * Авторитетная симуляция одной пары игроков. Транспорта не знает: сервер
 * кормит её вводом и раз в тик забирает снапшот.
 */
export class Match {
  public readonly level: LevelDefinition
  public readonly world: VoxelWorld
  private tickCount = 0
  private phase: MatchPhase = "playing"
  private players = new Map<string, MatchPlayer>()
  private enemies: MatchEnemy[]
  private carryables: CarryableSnapshot[]
  private pressedPlates = new Set<string>()
  private latched = new Set<string>()
  private openGates = new Set<string>()
  private collected = new Set<string>()
  private checkpointId: string | null = null
  private cocoonFor = 0
  private digDamage = new Map<number, number>()
  private pendingCells = new Map<number, number>()
  private events: GameEvent[] = []
  /** Растёт при событиях, после которых стоит сохранить прогресс. */
  public saveRevision = 0

  constructor(
    levelId: string,
    public readonly seed: number,
  ) {
    this.level = getLevel(levelId)
    this.world = createLevelWorld(this.level, seed)
    this.enemies = this.level.enemies.map((e) => ({ id: e.id, ...e.from, yaw: 0, alert: false, towardEnd: true, pauseFor: 0 }))
    this.carryables = this.level.carryables.map((c) => ({ id: c.id, ...c.position, carrierId: null, socketId: null }))
  }

  public static restore(save: MatchSave): Match {
    const match = new Match(save.levelId, save.seed)
    match.world.apply(save.cells)
    match.phase = save.phase
    match.checkpointId = save.checkpointId
    match.latched = new Set(save.latched)
    match.collected = new Set(save.collectedCrystals)
    match.carryables = save.carryables.map((c) => ({ ...c, carrierId: null }))
    match.updateGates()
    match.events = []
    match.pendingCells.clear()
    return match
  }

  public serialize(): MatchSave {
    return {
      version: 1,
      levelId: this.level.id,
      seed: this.seed,
      phase: this.phase,
      checkpointId: this.checkpointId,
      latched: [...this.latched],
      collectedCrystals: [...this.collected],
      cells: this.diff(),
      carryables: this.carryables.map((c) => ({ ...c, carrierId: null })),
    }
  }

  /** Отличия сетки от сгенерированной по seed — для вошедших позже. */
  public diff(): CellChange[] {
    return this.world.diffFrom(createLevelWorld(this.level, this.seed))
  }

  public hasPlayer(id: string): boolean {
    return this.players.has(id)
  }

  public addPlayer(id: string): 0 | 1 {
    const existing = this.players.get(id)
    if (existing) return existing.slot
    if (this.players.size >= 2) throw new Error("Match is full")
    const slot: 0 | 1 = [...this.players.values()].some((p) => p.slot === 0) ? 1 : 0
    const spawn = this.spawnPoint(slot)
    this.players.set(id, {
      id,
      slot,
      connected: true,
      body: {
        ...spawn,
        vy: 0,
        yaw: Math.PI / 2,
        grounded: false,
        climbing: false,
        downed: false,
        carrying: false,
        form: this.phase === "complete" ? this.level.nextForm : this.level.form,
      },
      ackSeq: 0,
      previousButtons: 0,
      digging: false,
      downedFor: 0,
      reviveFor: 0,
      invulnerableFor: INVULNERABLE_SECONDS,
    })
    return slot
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
    player.digging = false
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
    for (const player of this.players.values()) {
      if (!player.connected) continue
      for (const input of inputs.get(player.id) ?? []) this.stepPlayer(player, input)
    }
    this.updateRescue()
    this.updatePlates()
    this.updateGates()
    this.updatePickups()
    this.updateCarryables()
    this.updateEnemies()
    this.updateCocoon()
  }

  private stepPlayer(player: MatchPlayer, input: InputFrame): void {
    getController(player.body.form).step(player.body, input, this.world)
    player.ackSeq = input.seq

    const pressed = input.buttons & ~player.previousButtons
    player.previousButtons = input.buttons
    player.digging = false
    if (player.body.downed) return

    if (input.buttons & BUTTON_DIG && !player.body.carrying) this.dig(player, input)
    if (pressed & BUTTON_INTERACT) this.interact(player)
  }

  private dig(player: MatchPlayer, input: InputFrame): void {
    const { body } = player
    const { halfWidth, height } = getController(body.form).shape
    const reach = 0.55
    let { x, y, z } = body
    if (input.my !== 0 && input.mx === 0 && input.mz === 0) {
      y += input.my > 0 ? reach : -reach
    } else {
      x += Math.sin(body.yaw) * reach
      z += Math.cos(body.yaw) * reach
    }

    for (let cy = Math.floor(y + 1e-4); cy <= Math.floor(y + height - 1e-4); cy++)
      for (let cz = Math.floor(z - halfWidth + 1e-4); cz <= Math.floor(z + halfWidth - 1e-4); cz++)
        for (let cx = Math.floor(x - halfWidth + 1e-4); cx <= Math.floor(x + halfWidth - 1e-4); cx++) {
          if (this.world.get(cx, cy, cz) !== Material.Soil) continue
          const index = this.world.index(cx, cy, cz)
          player.digging = true
          // Урон копится на клетке: двое, роющие одну, справляются вдвое быстрее.
          const damage = (this.digDamage.get(index) ?? 0) + SIM_DT
          if (damage + 1e-9 >= SOIL_DIG_SECONDS) {
            this.digDamage.delete(index)
            this.setCell(index, Material.Air)
            this.events.push({ type: "cellDestroyed", cell: index, material: Material.Soil })
          } else {
            this.digDamage.set(index, damage)
            if (this.tickCount % DIG_HIT_EVERY_TICKS === 0) this.events.push({ type: "digHit", playerId: player.id, cell: index })
          }
        }
  }

  private interact(player: MatchPlayer): void {
    const { body } = player
    const carried = this.carryables.find((c) => c.carrierId === player.id)
    if (carried) {
      const socket = this.level.sockets.find((s) => s.accepts === carried.id && near(body, s.position, INTERACT_RADIUS))
      this.drop(player.id)
      if (socket) {
        Object.assign(carried, socket.position, { socketId: socket.id })
        this.latched.add(socket.id)
        this.saveRevision += 1
        this.events.push({ type: "socketFilled", socketId: socket.id })
      }
      return
    }

    const lever = this.level.levers.find((l) => !this.latched.has(l.id) && near(body, l.position, INTERACT_RADIUS))
    if (lever) {
      this.latched.add(lever.id)
      this.saveRevision += 1
      this.events.push({ type: "lever", leverId: lever.id })
      return
    }

    // Напарник рядом лежит — «действие» занято спасением, ничего не хватаем.
    const rescuing = [...this.players.values()].some(
      (other) => other !== player && other.body.downed && near(body, other.body, INTERACT_RADIUS + 0.3),
    )
    if (rescuing) return
    const item = this.carryables.find((c) => !c.carrierId && !c.socketId && near(body, c, INTERACT_RADIUS))
    if (item) {
      item.carrierId = player.id
      body.carrying = true
    }
  }

  private drop(playerId: string): void {
    const player = this.players.get(playerId)
    const item = this.carryables.find((c) => c.carrierId === playerId)
    if (item) item.carrierId = null
    if (player) player.body.carrying = false
  }

  private updateRescue(): void {
    const all = [...this.players.values()]
    const connected = all.filter((p) => p.connected)
    if (connected.length > 1 && connected.every((p) => p.body.downed)) {
      for (const player of connected) this.respawn(player)
      return
    }

    for (const player of all) {
      player.invulnerableFor = Math.max(0, player.invulnerableFor - SIM_DT)
      if (!player.body.downed) continue
      player.downedFor += SIM_DT
      const rescuer = connected.find(
        (other) =>
          other !== player &&
          !other.body.downed &&
          other.previousButtons & BUTTON_INTERACT &&
          near(other.body, player.body, INTERACT_RADIUS + 0.3),
      )
      player.reviveFor = rescuer ? player.reviveFor + SIM_DT : 0
      if (rescuer && player.reviveFor >= REVIVE_SECONDS) {
        this.revive(player)
        this.events.push({ type: "revived", playerId: player.id, byPlayerId: rescuer.id })
      } else if (player.downedFor >= AUTO_RESPAWN_SECONDS) {
        this.respawn(player)
      }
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

  private respawn(player: MatchPlayer): void {
    this.drop(player.id)
    Object.assign(player.body, this.spawnPoint(player.slot), { vy: 0 })
    this.revive(player)
    this.events.push({ type: "respawned", playerId: player.id })
  }

  private activePlayers(): MatchPlayer[] {
    return [...this.players.values()].filter((p) => p.connected)
  }

  private updatePlates(): void {
    for (const plate of this.level.plates) {
      const pressed = this.activePlayers().some(
        (p) => flatDistance(p.body, plate.position) <= 0.75 && Math.abs(p.body.y - plate.position.y) < 0.4,
      )
      if (pressed === this.pressedPlates.has(plate.id)) continue
      if (pressed) this.pressedPlates.add(plate.id)
      else this.pressedPlates.delete(plate.id)
      this.events.push({ type: "plate", plateId: plate.id, pressed })
    }
  }

  private updateGates(): void {
    const active = (id: string) => this.pressedPlates.has(id) || this.latched.has(id)
    for (const gate of this.level.gates) {
      if (gate.latch && !this.latched.has(gate.id) && gate.requires.every(active)) {
        this.latched.add(gate.id)
        this.saveRevision += 1
      }
    }

    // Несколько правил могут управлять одним проёмом: открыт, если хоть одно.
    const openCells = new Set<number>()
    const wanted = new Set<string>()
    for (const gate of this.level.gates) {
      if (!(gate.latch ? this.latched.has(gate.id) : gate.requires.every(active))) continue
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
    const overlaps = (p: Vec3, halfWidth: number, height: number) =>
      p.x + halfWidth > cell.x && p.x - halfWidth < cell.x + 1 &&
      p.y + height > cell.y && p.y < cell.y + 1 &&
      p.z + halfWidth > cell.z && p.z - halfWidth < cell.z + 1
    return (
      [...this.players.values()].some((p) => {
        const { halfWidth, height } = getController(p.body.form).shape
        return overlaps(p.body, halfWidth, height)
      }) || this.enemies.some((e) => overlaps(e, ENEMY_SHAPE.halfWidth, ENEMY_SHAPE.height))
    )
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
        if (this.checkpointId === checkpoint.id || !near(player.body, checkpoint.position, checkpoint.radius)) continue
        // Чекпоинты только вперёд: по порядку в определении уровня.
        const order = (id: string | null) => this.level.checkpoints.findIndex((c) => c.id === id)
        if (order(checkpoint.id) < order(this.checkpointId)) continue
        this.checkpointId = checkpoint.id
        this.saveRevision += 1
        this.events.push({ type: "checkpoint", checkpointId: checkpoint.id })
      }
    }
  }

  private updateCarryables(): void {
    for (const item of this.carryables) {
      const carrier = item.carrierId ? this.players.get(item.carrierId) : undefined
      if (carrier) {
        item.x = carrier.body.x
        item.y = carrier.body.y + 0.65
        item.z = carrier.body.z
      } else if (!item.socketId) {
        const shape = { halfWidth: 0.2, height: 0.4 }
        if (!overlapsSolid(this.world, item.x, item.y - 0.15, item.z, shape)) moveAxis(this.world, item, "y", -0.15, shape)
      }
    }
  }

  private updateEnemies(): void {
    for (const [i, enemy] of this.enemies.entries()) {
      const route = this.level.enemies[i]
      const home = route.from
      if (enemy.pauseFor > 0) {
        enemy.pauseFor -= SIM_DT
        continue
      }
      const calm = route.calmedBy !== undefined && this.latched.has(route.calmedBy)
      const prey = (calm ? [] : this.activePlayers())
        .filter((p) => !p.body.downed && p.invulnerableFor <= 0)
        .filter((p) => near(enemy, p.body, ENEMY_SIGHT) && flatDistance(home, p.body) <= (route.leash ?? ENEMY_LEASH))
        .sort((a, b) => flatDistance(enemy, a.body) - flatDistance(enemy, b.body))[0]
      enemy.alert = prey !== undefined
      const target: Vec3 = prey ? prey.body : calm ? home : enemy.towardEnd ? route.to : route.from

      const dx = target.x - enemy.x
      const dz = target.z - enemy.z
      const distance = Math.hypot(dx, dz)
      if (distance > 0.05) {
        const step = Math.min(distance, (prey ? ENEMY_CHASE_SPEED : ENEMY_PATROL_SPEED) * SIM_DT)
        enemy.yaw = Math.atan2(dx, dz)
        const hitX = moveAxis(this.world, enemy, "x", (dx / distance) * step, ENEMY_SHAPE)
        const hitZ = moveAxis(this.world, enemy, "z", (dz / distance) * step, ENEMY_SHAPE)
        if (!prey && (hitX || hitZ)) enemy.towardEnd = !enemy.towardEnd
      } else if (!prey) {
        enemy.towardEnd = !enemy.towardEnd
      }
      moveAxis(this.world, enemy, "y", -0.2, ENEMY_SHAPE)

      if (prey && near(enemy, prey.body, 0.7)) {
        this.drop(prey.id)
        prey.body.downed = true
        prey.digging = false
        prey.downedFor = 0
        enemy.pauseFor = 2
        this.events.push({ type: "downed", playerId: prey.id })
      }
    }
  }

  private updateCocoon(): void {
    if (this.phase === "complete") return
    const { cocoon } = this.level
    const team = this.activePlayers()
    const ready =
      team.length === 2 &&
      cocoon.requires.every((id) => this.latched.has(id)) &&
      team.every((p) => !p.body.downed && p.previousButtons & BUTTON_INTERACT && near(p.body, cocoon.position, cocoon.radius))
    this.cocoonFor = ready ? this.cocoonFor + SIM_DT : 0
    if (this.cocoonFor < COCOON_SECONDS) return

    this.phase = "complete"
    this.saveRevision += 1
    for (const player of this.players.values()) {
      this.drop(player.id)
      player.body.form = this.level.nextForm
    }
    this.events.push({ type: "metamorphosis", from: this.level.form, to: this.level.nextForm })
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
      phase: this.phase,
      players: [...this.players.values()].map((p) => this.playerSnapshot(p)),
      enemies: this.enemies.map(({ id, x, y, z, yaw, alert }) => ({ id, x, y, z, yaw, alert })),
      carryables: this.carryables.map((c) => ({ ...c })),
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

export { NEUTRAL as NEUTRAL_INPUT }
