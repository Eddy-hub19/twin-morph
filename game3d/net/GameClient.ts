/**
 * Клиентский рантайм 3D-режима: соединение, prediction + reconciliation своего
 * игрока, interpolation всего остального. Отдаёт Visual Engine только GameView.
 */
import { io, type Socket } from "socket.io-client"
import { getController } from "@/shared/sim3d/controllers"
import type { LevelDefinition } from "@/shared/sim3d/level"
import { getLevel } from "@/shared/sim3d/levels"
import { SIM_DT, SIM_HZ } from "@/shared/sim3d/physics"
import {
  NAMESPACE_3D,
  PROTOCOL_VERSION,
  type ClientToServer3D,
  type Join3DAck,
  type ServerToClient3D,
} from "@/shared/sim3d/protocol"
import type { Emote, GameEvent, InputFrame, MatchSnapshot, PlayerBody, PlayerSnapshot, Vec3 } from "@/shared/sim3d/types"
import type { VoxelWorld } from "@/shared/sim3d/voxel"
import { createLevelWorld } from "@/shared/sim3d/world"
import { getGameServerUrl } from "@/game/network/GameSocket"
import type { GameView, RenderFrame, RenderPlayer } from "../contracts/visual"
import { InputController } from "./input"

const SESSION_KEY = "twin-morph-3d.sessionId"
/** Показываем чужие объекты с этой задержкой — два снапшота запаса. */
const INTERPOLATION_TICKS = 4
const MAX_PENDING = SIM_HZ * 2
const SNAP_DISTANCE = 1.5

export type Status = "connecting" | "ready" | "reconnecting" | "replaced" | "error"

export interface HudState {
  status: Status
  error: string | null
  roomCode: string | null
  partner: "absent" | "online" | "offline"
  crystals: number
  crystalsTotal: number
  hint: string | null
  downed: boolean
  reviveProgress: number
  cocoonProgress: number
  complete: boolean
}

const initialHud: HudState = {
  status: "connecting",
  error: null,
  roomCode: null,
  partner: "absent",
  crystals: 0,
  crystalsTotal: 0,
  hint: null,
  downed: false,
  reviveProgress: 0,
  cocoonProgress: 0,
  complete: false,
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

function lerpById<T extends Vec3 & { id: string; yaw?: number }>(older: T[], newer: T[], t: number): T[] {
  return newer.map((next) => {
    const previous = older.find((o) => o.id === next.id)
    // Телепорт (респавн) не интерполируем.
    if (!previous || Math.hypot(next.x - previous.x, next.z - previous.z) > 3) return next
    const out = { ...next, x: lerp(previous.x, next.x, t), y: lerp(previous.y, next.y, t), z: lerp(previous.z, next.z, t) }
    if (next.yaw !== undefined) out.yaw = lerpAngle(previous.yaw ?? next.yaw, next.yaw, t)
    return out
  })
}

const toBody = (p: PlayerSnapshot): PlayerBody => ({
  x: p.x,
  y: p.y,
  z: p.z,
  vy: p.vy,
  yaw: p.yaw,
  grounded: p.grounded,
  climbing: p.climbing,
  downed: p.downed,
  carrying: p.carrying,
  form: p.form,
})

export class GameClient {
  public readonly input = new InputController()
  private socket: Socket<ServerToClient3D, ClientToServer3D> | null = null
  private level: LevelDefinition | null = null
  private world: VoxelWorld | null = null
  private worldVersion = 0
  private playerId = ""
  private roomCode: string | null
  private snapshots: MatchSnapshot[] = []
  /** Оценка "тик сервера минус локальное время в тиках". */
  private tickOffset = 0
  private predicted: PlayerBody | null = null
  private previousPredicted: Vec3 | null = null
  private smoothing: Vec3 = { x: 0, y: 0, z: 0 }
  private pending: InputFrame[] = []
  private seq = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private lastStepAt = 0
  private accumulator = 0
  private lastFrameAt = 0
  private detachInput: (() => void) | null = null
  private resyncing = false
  private hud: HudState
  private hudListeners = new Set<() => void>()
  private eventListeners = new Set<(event: GameEvent) => void>()
  private view: GameView | null = null
  private viewListeners = new Set<() => void>()

  constructor(
    roomCode: string | null,
    private readonly onRoomCode: (code: string) => void,
  ) {
    this.roomCode = roomCode
    this.hud = { ...initialHud, roomCode }
  }

  public readonly subscribeHud = (listener: () => void) => {
    this.hudListeners.add(listener)
    return () => this.hudListeners.delete(listener)
  }
  public readonly getHud = () => this.hud
  public readonly subscribeView = (listener: () => void) => {
    this.viewListeners.add(listener)
    return () => this.viewListeners.delete(listener)
  }
  public readonly getView = () => this.view

  private setHud(patch: Partial<HudState>): void {
    const keys = Object.keys(patch) as (keyof HudState)[]
    if (keys.every((k) => this.hud[k] === patch[k])) return
    this.hud = { ...this.hud, ...patch }
    for (const listener of this.hudListeners) listener()
  }

  public start(): void {
    this.detachInput = this.input.attach()
    this.socket = io(getGameServerUrl() + NAMESPACE_3D, { transports: ["websocket"], reconnectionDelayMax: 4000 })
    this.socket.on("connect", () => this.join())
    this.socket.on("disconnect", () => {
      if (this.hud.status === "ready") this.setHud({ status: "reconnecting" })
    })
    this.socket.on("snapshot", (snapshot) => this.receive(snapshot))
    this.socket.on("replaced", () => this.setHud({ status: "replaced" }))
    this.lastStepAt = performance.now()
    this.timer = setInterval(() => this.pump(), (SIM_DT * 1000) / 2)
  }

  public stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.detachInput?.()
    this.socket?.removeAllListeners()
    this.socket?.disconnect()
    this.socket = null
  }

  public emote(emote: Emote): void {
    this.socket?.emit("emote", emote)
  }

  private sessionId(): string {
    // sessionStorage: переживает перезагрузку, но две вкладки — два игрока.
    let id = window.sessionStorage.getItem(SESSION_KEY)
    if (!id) {
      id = crypto.randomUUID()
      window.sessionStorage.setItem(SESSION_KEY, id)
    }
    return id
  }

  private join(): void {
    this.socket?.emit(
      "join",
      { protocol: PROTOCOL_VERSION, sessionId: this.sessionId(), roomCode: this.roomCode ?? undefined },
      (ack) => this.load(ack),
    )
  }

  private load(ack: Join3DAck): void {
    this.resyncing = false
    if (!ack.ok) {
      this.setHud({ status: "error", error: ack.error })
      return
    }
    const level = getLevel(ack.levelId)
    const world = createLevelWorld(level, ack.seed)
    world.apply(ack.cells)
    this.level = level
    this.world = world
    this.worldVersion += 1
    this.playerId = ack.playerId
    this.roomCode = ack.roomCode
    this.snapshots = []
    this.pending = []
    this.seq = 0
    this.predicted = null
    this.smoothing = { x: 0, y: 0, z: 0 }
    this.view = this.createView(level)
    this.onRoomCode(ack.roomCode)
    this.setHud({ status: "ready", error: null, roomCode: ack.roomCode, crystalsTotal: level.crystals.length })
    this.receive(ack.snapshot)
    for (const listener of this.viewListeners) listener()
  }

  private createView(level: LevelDefinition): GameView {
    const current = () => this.world!
    const version = () => this.worldVersion
    return {
      level,
      world: {
        size: level.size,
        get: (x, y, z) => current().get(x, y, z),
        get version() {
          return version()
        },
      },
      frame: () => this.frame(),
      onEvent: (listener) => {
        this.eventListeners.add(listener)
        return () => this.eventListeners.delete(listener)
      },
    }
  }

  private receive(snapshot: MatchSnapshot): void {
    // Снапшоты до ack пропускаем: ack содержит полное состояние.
    if (!this.world || !this.level || this.hud.status !== "ready") return

    if (snapshot.cells.length > 0) {
      this.world.apply(snapshot.cells)
      this.worldVersion += 1
    }
    if (snapshot.worldHash !== this.world.hash && !this.resyncing) {
      this.resyncing = true
      this.socket?.emit("resync", (ack) => this.load(ack))
      return
    }

    const offset = snapshot.tick - (performance.now() / 1000) * SIM_HZ
    const drifted = this.snapshots.length === 0 || Math.abs(offset - this.tickOffset) > SIM_HZ
    this.tickOffset = drifted ? offset : lerp(this.tickOffset, offset, 0.1)
    this.snapshots.push(snapshot)
    if (this.snapshots.length > 30) this.snapshots.shift()

    this.reconcile(snapshot)
    for (const event of snapshot.events) for (const listener of this.eventListeners) listener(event)
    this.updateHud(snapshot)
  }

  private reconcile(snapshot: MatchSnapshot): void {
    const me = snapshot.players.find((p) => p.id === this.playerId)
    if (!me || !this.world) return
    const body = toBody(me)
    this.pending = this.pending.filter((frame) => frame.seq > me.ackSeq)
    for (const frame of this.pending) getController(body.form).step(body, frame, this.world)

    const before = this.predicted
    if (before && this.previousPredicted) {
      const dx = before.x - body.x
      const dy = before.y - body.y
      const dz = before.z - body.z
      const big = Math.hypot(dx, dy, dz) > SNAP_DISTANCE
      // Ошибку не показываем рывком, а растворяем за несколько кадров.
      this.smoothing = big ? { x: 0, y: 0, z: 0 } : { x: this.smoothing.x + dx, y: this.smoothing.y + dy, z: this.smoothing.z + dz }
      this.previousPredicted = big
        ? { x: body.x, y: body.y, z: body.z }
        : { x: this.previousPredicted.x - dx, y: this.previousPredicted.y - dy, z: this.previousPredicted.z - dz }
    } else {
      this.previousPredicted = { x: body.x, y: body.y, z: body.z }
    }
    this.predicted = body
  }

  /** Фиксированный шаг ввода/prediction, независимый от частоты рендера. */
  private pump(): void {
    const now = performance.now()
    this.accumulator = Math.min(this.accumulator + (now - this.lastStepAt) / 1000, SIM_DT * 5)
    this.lastStepAt = now
    while (this.accumulator >= SIM_DT) {
      this.accumulator -= SIM_DT
      if (!this.predicted || !this.world || !this.socket?.connected || this.hud.status !== "ready") continue
      const frame: InputFrame = { seq: ++this.seq, ...this.input.sample() }
      this.pending.push(frame)
      if (this.pending.length > MAX_PENDING) this.pending.shift()
      // Не volatile: потерянный кадр — это расхождение prediction с сервером.
      this.socket.emit("input", [frame])
      this.previousPredicted = { x: this.predicted.x, y: this.predicted.y, z: this.predicted.z }
      getController(this.predicted.form).step(this.predicted, frame, this.world)
    }
  }

  private frame(): RenderFrame {
    const now = performance.now()
    const delta = Math.min((now - this.lastFrameAt) / 1000, 0.1)
    this.lastFrameAt = now
    const decay = Math.exp(-delta * 12)
    this.smoothing = { x: this.smoothing.x * decay, y: this.smoothing.y * decay, z: this.smoothing.z * decay }

    const latest = this.snapshots[this.snapshots.length - 1]
    const renderTick = (now / 1000) * SIM_HZ + this.tickOffset - INTERPOLATION_TICKS
    let older = latest
    let newer = latest
    for (let i = this.snapshots.length - 1; i > 0; i--) {
      older = this.snapshots[i - 1]
      newer = this.snapshots[i]
      if (older.tick <= renderTick) break
    }
    const t = newer.tick === older.tick ? 1 : Math.max(0, Math.min(1, (renderTick - older.tick) / (newer.tick - older.tick)))

    const interpolated = lerpById(older.players, newer.players, t)
    const players: RenderPlayer[] = latest.players.map((p) => {
      if (p.id === this.playerId && this.predicted && this.previousPredicted) {
        const alpha = Math.min(1, this.accumulator / SIM_DT + (now - this.lastStepAt) / 1000 / SIM_DT)
        return {
          ...p,
          ...this.predicted,
          x: lerp(this.previousPredicted.x, this.predicted.x, alpha) + this.smoothing.x,
          y: lerp(this.previousPredicted.y, this.predicted.y, alpha) + this.smoothing.y,
          z: lerp(this.previousPredicted.z, this.predicted.z, alpha) + this.smoothing.z,
          isLocal: true,
          speed: Math.hypot(this.predicted.x - this.previousPredicted.x, this.predicted.z - this.previousPredicted.z) / SIM_DT,
        }
      }
      const shown = interpolated.find((o) => o.id === p.id) ?? p
      const from = older.players.find((o) => o.id === p.id)
      const to = newer.players.find((o) => o.id === p.id)
      const seconds = (newer.tick - older.tick) / SIM_HZ
      const speed = from && to && seconds > 0 ? Math.hypot(to.x - from.x, to.z - from.z) / seconds : 0
      return { ...shown, connected: p.connected, isLocal: false, speed }
    })

    const me = players.find((p) => p.isLocal)
    const carryables = lerpById(older.carryables, newer.carryables, t).map((item) =>
      me && item.carrierId === me.id ? { ...item, x: me.x, y: me.y + 0.65, z: me.z } : item,
    )
    return { players, enemies: lerpById(older.enemies, newer.enemies, t), carryables, objects: latest.objects, phase: latest.phase }
  }

  private updateHud(snapshot: MatchSnapshot): void {
    const me = snapshot.players.find((p) => p.id === this.playerId)
    const partner = snapshot.players.find((p) => p.id !== this.playerId)
    const hint = me && this.level?.hints.find((h) => Math.hypot(h.position.x - me.x, h.position.z - me.z) <= h.radius)
    this.setHud({
      partner: !partner ? "absent" : partner.connected ? "online" : "offline",
      crystals: snapshot.objects.collectedCrystals.length,
      hint: hint?.text ?? null,
      downed: me?.downed ?? false,
      reviveProgress: Math.round((me?.reviveProgress || partner?.reviveProgress || 0) * 20) / 20,
      cocoonProgress: Math.round(snapshot.objects.cocoonProgress * 20) / 20,
      complete: snapshot.phase === "complete",
    })
  }
}
