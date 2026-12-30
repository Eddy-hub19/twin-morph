/**
 * Клиентский рантайм 3D-режима: соединение, prediction + reconciliation своего
 * игрока, interpolation всего остального. Отдаёт Visual Engine только GameView.
 */
import { io, type Socket } from "socket.io-client"
import { activeCurrents, stepBody } from "@/shared/sim3d/controllers"
import type { LevelDefinition } from "@/shared/sim3d/level"
import { CAMPAIGN } from "@/shared/sim3d/campaign"
import { getLevel } from "@/shared/sim3d/levels"
import { SIM_DT, SIM_HZ } from "@/shared/sim3d/physics"
import {
  NAMESPACE_3D,
  PROTOCOL_VERSION,
  type ClientToServer3D,
  type DevCommand,
  type SoloControl,
  type Join3DAck,
  type ServerToClient3D,
} from "@/shared/sim3d/protocol"
import type { Emote, Form, GameEvent, InputFrame, MatchSnapshot, PlayerBody, PlayerSnapshot, SolidState, Vec3 } from "@/shared/sim3d/types"
import type { VoxelWorld } from "@/shared/sim3d/voxel"
import { createLevelWorld } from "@/shared/sim3d/world"
import { getGameServerUrl } from "@/game/network/GameSocket"
import type { GameView, RenderFrame, RenderPlayer } from "../contracts/visual"
import { InputController } from "./input"
import { Soundscape } from "../audio/Soundscape"
import { CINEMATIC_SECONDS } from "../ui/CinematicCamera"

const SESSION_KEY = "twin-morph-3d.sessionId"
/** Показываем чужие объекты с этой задержкой — два снапшота запаса. */
const INTERPOLATION_TICKS = 4
const MAX_PENDING = SIM_HZ * 2
const SNAP_DISTANCE = 1.5

export type Status = "connecting" | "ready" | "reconnecting" | "replaced" | "error"

export interface HudState {
  status: Status
  /** null — игра вдвоём. */
  solo: SoloControl | null
  error: string | null
  roomCode: string | null
  partner: "absent" | "online" | "offline"
  crystals: number
  crystalsTotal: number
  hint: string | null
  downed: boolean
  reviveProgress: number
  cocoonProgress: number
  morphProgress: number
  complete: boolean
  /** «Глава 2 · Муравейник» */
  chapter: string
  goal: string | null
  form: Form
  chasing: boolean
  story: { title: string; text: string; tone: "calm" | "danger" | "wonder" } | null
}

const initialHud: HudState = {
  status: "connecting",
  solo: null,
  error: null,
  roomCode: null,
  partner: "absent",
  crystals: 0,
  crystalsTotal: 0,
  hint: null,
  downed: false,
  reviveProgress: 0,
  cocoonProgress: 0,
  morphProgress: 0,
  complete: false,
  chapter: "",
  goal: null,
  form: "worm",
  chasing: false,
  story: null,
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
  bracing: p.bracing,
  swimming: p.swimming,
  pullFor: p.pullFor,
  pullX: p.pullX,
  pullY: p.pullY,
  pullZ: p.pullZ,
  dashFor: p.dashFor,
  dashCooldown: p.dashCooldown,
  form: p.form,
})

/** Подвижные тела на steps шагов позже снапшота — по их скорости. */
const advance = (solids: SolidState[], steps: number): SolidState[] =>
  solids.map((s) => ({ ...s, x: s.x + s.vx * SIM_DT * steps, y: s.y + s.vy * SIM_DT * steps, z: s.z + s.vz * SIM_DT * steps }))

export class GameClient {
  public readonly input = new InputController()
  public readonly sound = new Soundscape()
  private storySeen = new Set<string>()
  private storyUntil = 0
  private focus: { at: Vec3; since: number } | null = null
  private socket: Socket<ServerToClient3D, ClientToServer3D> | null = null
  private level: LevelDefinition | null = null
  private seed = 0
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
  private frames = 0
  private framesSince = performance.now()
  private gpu = { geometries: 0, textures: 0, calls: 0 }
  private resyncs = 0
  private soloIds: [string, string] | null = null
  private resyncing = false
  private hud: HudState
  private hudListeners = new Set<() => void>()
  private eventListeners = new Set<(event: GameEvent) => void>()
  private view: GameView | null = null
  private viewListeners = new Set<() => void>()

  constructor(
    roomCode: string | null,
    private readonly onRoomCode: (code: string) => void,
    private readonly startSolo = false,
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
    this.socket.on("reload", () => this.resync())
    this.lastStepAt = performance.now()
    this.timer = setInterval(() => this.pump(), (SIM_DT * 1000) / 2)
  }

  public stop(): void {
    this.sound.dispose()
    if (this.timer) clearInterval(this.timer)
    this.detachInput?.()
    this.socket?.removeAllListeners()
    this.socket?.disconnect()
    this.socket = null
  }

  public emote(emote: Emote): void {
    this.socket?.emit("emote", emote)
  }

  /** Одиночная игра: управлять другим персонажем. */
  public switchCharacter(): void {
    const solo = this.hud.solo
    if (!solo || !this.soloIds) return
    const active = solo.active === 0 ? 1 : 0
    this.playerId = this.soloIds[active]
    this.pending = []
    this.smoothing = { x: 0, y: 0, z: 0 }
    const next = this.snapshots[this.snapshots.length - 1]?.players.find((p) => p.id === this.playerId)
    this.predicted = next ? toBody(next) : null
    this.previousPredicted = next ? { x: next.x, y: next.y, z: next.z } : null
    this.control({ ...solo, active })
  }

  /** Одиночная игра: второй повторяет ввод первого. */
  public toggleTogether(): void {
    if (this.hud.solo) this.control({ ...this.hud.solo, together: !this.hud.solo.together })
  }

  private control(solo: SoloControl): void {
    this.setHud({ solo })
    this.socket?.emit("control", solo)
  }

  public requestRespawn(): void {
    this.socket?.emit("respawn")
  }

  private resync(): void {
    if (this.resyncing) return
    this.resyncing = true
    this.resyncs += 1
    this.socket?.emit("resync", (ack) => this.load(ack))
  }

  /** Команда разработчика; возвращает текст ошибки или null. */
  public dev(key: string, command: DevCommand): Promise<string | null> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) return resolve("Нет связи")
      this.socket.timeout(4000).emit("dev", { key, command }, (error, ack) => resolve(error ? "Сервер не ответил" : ack.ok ? null : (ack.error ?? "Отказ")))
    })
  }

  public countFrame(info: { memory: { geometries: number; textures: number }; render: { calls: number } }): void {
    this.frames += 1
    this.gpu = { geometries: info.memory.geometries, textures: info.memory.textures, calls: info.render.calls }
  }

  /** Строки для панели разработчика. */
  public stats(): Promise<string> {
    const now = performance.now()
    const fps = Math.round((this.frames * 1000) / (now - this.framesSince))
    this.frames = 0
    this.framesSince = now
    const lines = (ping: string) =>
      [
        `FPS ${fps} · ping ${ping}`,
        `сеть: ${this.socket?.connected ? "есть" : "нет"} (${this.hud.status}), неподтверждённых ${this.pending.length}, resync ${this.resyncs}`,
        `GPU: геометрий ${this.gpu.geometries}, текстур ${this.gpu.textures}, вызовов ${this.gpu.calls}`,
        this.predicted ? `x ${this.predicted.x.toFixed(1)} y ${this.predicted.y.toFixed(1)} z ${this.predicted.z.toFixed(1)} · seed ${this.seed}` : "",
      ].join("\n")
    return new Promise((resolve) => {
      if (!this.socket?.connected) return resolve(lines("—"))
      this.socket.timeout(2000).emit("echo", (error) => resolve(lines(error ? "—" : `${Math.round(performance.now() - now)} мс`)))
    })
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
    this.resyncing = false
    this.socket?.emit(
      "join",
      { protocol: PROTOCOL_VERSION, sessionId: this.sessionId(), roomCode: this.roomCode ?? undefined, solo: this.startSolo },
      (ack) => this.load(ack),
    )
  }

  private load(ack: Join3DAck): void {
    const resync = this.resyncing
    this.resyncing = false
    if (!ack.ok) {
      this.setHud({ status: "error", error: ack.error })
      return
    }
    this.playerId = ack.playerId
    this.soloIds = ack.solo?.ids ?? null
    this.setHud({ solo: ack.solo ? { active: ack.solo.active, together: ack.solo.together } : null })
    this.roomCode = ack.roomCode
    // resync keeps the socket and the server's last accepted sequence.
    if (!resync) {
      this.seq = 0
      this.pending = []
    }
    this.buildLevel(ack.levelId, ack.seed, ack.cells)
    this.onRoomCode(ack.roomCode)
    this.setHud({ status: "ready", error: null, roomCode: ack.roomCode })
    this.receive(ack.snapshot)
    for (const listener of this.viewListeners) listener()
  }

  private buildLevel(levelId: string, seed: number, cells: Parameters<VoxelWorld["apply"]>[0]): void {
    const level = getLevel(levelId)
    const world = createLevelWorld(level, seed)
    world.apply(cells)
    this.level = level
    this.seed = seed
    this.world = world
    this.worldVersion += 1
    this.snapshots = []
    this.predicted = null
    this.previousPredicted = null
    this.smoothing = { x: 0, y: 0, z: 0 }
    this.view = this.createView(level)
    this.sound.enter(level)
    this.focus = null
    this.storyUntil = 0
    const chapter = CAMPAIGN.findIndex((c) => c.levelId === level.id)
    this.setHud({
      crystalsTotal: level.crystals.length,
      chapter: `Глава ${chapter + 1} из ${CAMPAIGN.length} · ${level.title}${CAMPAIGN[chapter]?.status === "prototype" ? " (прототип)" : ""}`,
    })
  }

  private createView(level: LevelDefinition): GameView {
    // Замыкаемся на своём мире: старый view не должен читать следующий уровень.
    const world = this.world!
    const version = () => this.worldVersion
    return {
      level,
      world: {
        size: level.size,
        get: (x, y, z) => world.get(x, y, z),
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
    const nextLevel = snapshot.levelId !== this.level.id || snapshot.seed !== this.seed
    if (nextLevel) this.buildLevel(snapshot.levelId, snapshot.seed, [])

    if (snapshot.cells.length > 0) {
      this.world.apply(snapshot.cells)
      this.worldVersion += 1
    }
    if (snapshot.worldHash !== this.world.hash) {
      // Кадру нужен хотя бы один снапшот нового уровня, пока ждём полное состояние.
      if (this.snapshots.length === 0) this.snapshots.push(snapshot)
      this.resync()
      return
    }

    const offset = snapshot.tick - (performance.now() / 1000) * SIM_HZ
    const drifted = this.snapshots.length === 0 || Math.abs(offset - this.tickOffset) > SIM_HZ
    this.tickOffset = drifted ? offset : lerp(this.tickOffset, offset, 0.1)
    this.snapshots.push(snapshot)
    if (this.snapshots.length > 30) this.snapshots.shift()

    this.reconcile(snapshot)
    const ears = this.ears(snapshot)
    if (ears) {
      this.sound.update(ears, snapshot, this.playerId)
      for (const event of snapshot.events) this.sound.event(event, ears, snapshot)
      this.tell(snapshot, ears.position)
    }
    for (const event of snapshot.events) for (const listener of this.eventListeners) listener(event)
    this.updateHud(snapshot)
    if (nextLevel) for (const listener of this.viewListeners) listener()
  }

  private ears(snapshot: MatchSnapshot) {
    const position = this.predicted ?? snapshot.players.find((p) => p.id === this.playerId)
    return position ? { position, yaw: this.input.camera.getYaw() } : null
  }

  /** Сюжетная вставка: один раз, когда игрок впервые входит в её объём. */
  private tell(snapshot: MatchSnapshot, at: Vec3): void {
    const now = performance.now()
    if (this.hud.story && now > this.storyUntil) this.setHud({ story: null })
    if (snapshot.phase !== "playing" || now < this.storyUntil) return
    const story = this.level?.story?.find((s) => !this.storySeen.has(s.id) && at.x >= s.min.x && at.x < s.max.x && at.z >= s.min.z && at.z < s.max.z)
    if (!story) return
    this.storySeen.add(story.id)
    this.storyUntil = now + 5500
    this.focus = story.focus ? { at: story.focus, since: now } : null
    this.setHud({ story: { title: story.title, text: story.text, tone: story.tone } })
  }

  /** Для камеры: куда смотреть и идёт ли погоня. */
  public cinematic(): { focus: { at: Vec3; elapsed: number } | null; chasing: boolean } {
    const elapsed = this.focus ? (performance.now() - this.focus.since) / 1000 : 0
    if (elapsed > CINEMATIC_SECONDS) this.focus = null
    return { focus: this.focus && { at: this.focus.at, elapsed }, chasing: this.hud.chasing }
  }

  private reconcile(snapshot: MatchSnapshot): void {
    const me = snapshot.players.find((p) => p.id === this.playerId)
    if (!me || !this.world) return
    const body = toBody(me)
    this.pending = this.pending.filter((frame) => frame.seq > me.ackSeq)
    this.pending.forEach((frame, i) => this.predictStep(body, frame, snapshot, i + 1))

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

  /** Тот же шаг, что на сервере; мир подвижных тел — из последнего снапшота. */
  private predictStep(body: PlayerBody, frame: InputFrame, snapshot: MatchSnapshot, steps: number): void {
    const world = this.world!
    const solids = advance(snapshot.solids, steps)
    world.boxes = solids
    // Во время превращения сервер тела не двигает.
    if (snapshot.phase === "morph") return
    const supports = snapshot.players.filter((p) => p.id !== this.playerId && p.bracing && p.connected)
    stepBody(body, frame, { world, solids, supports, currents: activeCurrents(this.level!, snapshot.objects.flows) })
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
      const latest = this.snapshots[this.snapshots.length - 1]
      if (latest) this.predictStep(this.predicted, frame, latest, this.pending.length)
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

    const carryables = lerpById(older.carryables, newer.carryables, t).map((item) => {
      const carrier = players.find((p) => p.id === item.carrierId)
      const helper = players.find((p) => p.id === item.helperId)
      if (!carrier || !helper) return item
      return {
        ...item,
        x: (carrier.x + helper.x) / 2,
        y: (carrier.y + helper.y) / 2 + 0.65,
        z: (carrier.z + helper.z) / 2,
      }
    })
    // Платформы показываем там же, где их видит prediction (чуть впереди снапшота).
    const solids = advance(latest.solids, Math.min(6, this.pending.length))
    return { players, enemies: lerpById(older.enemies, newer.enemies, t), carryables, solids, objects: latest.objects, phase: latest.phase }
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
      morphProgress: Math.round(snapshot.objects.morphProgress * 20) / 20,
      goal: this.level?.checkpoints.find((c) => c.id === snapshot.objects.checkpointId)?.goal ?? null,
      form: me?.form ?? this.hud.form,
      chasing: snapshot.objects.chase !== null,
    })
  }
}
