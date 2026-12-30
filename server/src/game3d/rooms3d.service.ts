import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common"
import { randomInt, randomUUID } from "node:crypto"
import { randomSeed } from "../../../shared/rng"
import { LEVELS } from "../../../shared/sim3d/levels"
import { Match } from "../../../shared/sim3d/match"
import { SIM_HZ } from "../../../shared/sim3d/physics"
import { MAX_INPUTS_PER_PACKET, SNAPSHOT_EVERY_TICKS, type DevCommand, type SoloControl } from "../../../shared/sim3d/protocol"
import { BUTTON_INTERACT, EMOTES, type Emote, type InputFrame, type MatchSnapshot } from "../../../shared/sim3d/types"
import { ProgressStore, type CampaignSave } from "./progress.store"

/** Комната без подключённых игроков выгружается из памяти (прогресс — на диске). */
const IDLE_ROOM_MS = 10 * 60_000
/** Очередь ввода длиннее — отбрасываем старое: не даём копить задержку. */
const MAX_QUEUE = 12
/** Сколько тиков без ввода тело замирает, прежде чем получить нейтральный шаг. */
const STARVE_TICKS = 8
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

interface Seat {
  playerId: string
  sessionId: string
  socketId: string | null
  queue: InputFrame[]
  lastSeq: number
  starved: number
  /** Запас на догон: растёт по 1 за тик, чтобы ускорить симуляцию вводом было нельзя. */
  budget: number
}

/** Одиночная игра: одно место, два персонажа. */
export interface Solo extends SoloControl {
  ids: [string, string]
  /** Что продолжает держать оставленный персонаж («замереть», кокон). */
  held: [number, number]
  buttons: number
}

export interface Room3D {
  solo: Solo | null
  /** Комната сохранена как одиночная, но игрок ещё не вернулся. */
  savedSolo: boolean
  code: string
  match: Match
  seats: Seat[]
  idleSince: number | null
  /** Места из сохранения: чей персонаж какой. */
  reserved: CampaignSave["seats"]
  savedRevision: number
  ticks: number
}

export type SnapshotListener = (roomCode: string, snapshot: MatchSnapshot) => void

const clampAxis = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0

@Injectable()
export class Rooms3DService implements OnModuleInit, OnModuleDestroy {
  private rooms = new Map<string, Room3D>()
  private timer: ReturnType<typeof setInterval> | null = null
  private listener: SnapshotListener = () => {}
  private nextTickAt = 0

  constructor(private readonly store: ProgressStore) {}

  public onModuleInit(): void {
    // setInterval дрейфует — догоняем по часам, чтобы сервер шёл ровно SIM_HZ.
    const step = 1000 / SIM_HZ
    this.nextTickAt = Date.now() + step
    this.timer = setInterval(() => {
      const now = Date.now()
      if (now - this.nextTickAt > 250) this.nextTickAt = now
      while (now >= this.nextTickAt) {
        this.nextTickAt += step
        this.tick()
      }
    }, step / 2)
  }

  public onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
    for (const room of this.rooms.values()) this.persist(room)
  }

  public onSnapshot(listener: SnapshotListener): void {
    this.listener = listener
  }

  public get(code: string): Room3D | undefined {
    return this.rooms.get(code)
  }

  public join(sessionId: string, socketId: string, requestedCode?: string, solo = false): { room: Room3D; seat: Seat; replacedSocketId: string | null } {
    const room = requestedCode ? this.open(requestedCode.trim().toUpperCase()) : this.create()
    // Комнату вдвоём можно продолжить одному, только если в ней никого нет.
    const alone = room.solo !== null || room.savedSolo || (solo && room.seats.every((s) => s.socketId === null || s.sessionId === sessionId))
    if (alone) return this.joinSolo(room, sessionId, socketId)
    if (solo) throw new Error("В комнате уже играют вдвоём")
    let seat = room.seats.find((s) => s.sessionId === sessionId)
    if (!seat) {
      if (room.seats.length >= 2) {
        // Место освобождается, только если его хозяин сейчас не в сети
        // (например, потерял sessionId вместе с данными браузера).
        const stale = room.seats.find((s) => s.socketId === null)
        if (!stale) throw new Error("В этой комнате уже двое игроков")
        room.match.removePlayer(stale.playerId)
        room.seats = room.seats.filter((s) => s !== stale)
      }
      seat = { playerId: randomUUID(), sessionId, socketId: null, queue: [], lastSeq: 0, starved: 0, budget: 0 }
      // Вернувшийся после перезапуска получает прежний слот.
      const slot = room.reserved.find((r) => r.sessionId === sessionId)?.slot
      room.match.addPlayer(seat.playerId, slot)
      room.seats.push(seat)
    }
    const replacedSocketId = seat.socketId !== socketId ? seat.socketId : null
    Object.assign(seat, { socketId, queue: [], lastSeq: 0, starved: 0, budget: 0 })
    room.match.setConnected(seat.playerId, false)
    room.match.setConnected(seat.playerId, true)
    room.idleSince = null
    return { room, seat, replacedSocketId }
  }

  private joinSolo(room: Room3D, sessionId: string, socketId: string): { room: Room3D; seat: Seat; replacedSocketId: string | null } {
    let seat = room.solo ? room.seats.find((s) => s.sessionId === sessionId) : undefined
    if (!seat) {
      if (room.solo && room.seats.some((s) => s.socketId !== null)) throw new Error("Это одиночная игра, она уже открыта в другом окне")
      for (const old of room.seats) room.match.removePlayer(old.playerId)
      if (room.solo) room.match.removePlayer(room.solo.ids[1])
      const ids: [string, string] = [randomUUID(), randomUUID()]
      ids.forEach((id, slot) => room.match.addPlayer(id, slot as 0 | 1))
      seat = { playerId: ids[0], sessionId, socketId: null, queue: [], lastSeq: 0, starved: 0, budget: 0 }
      room.seats = [seat]
      room.reserved = []
      room.solo = { ids, active: 0, together: false, held: [0, 0], buttons: 0 }
    }
    const replacedSocketId = seat.socketId !== socketId ? seat.socketId : null
    Object.assign(seat, { socketId, queue: [], lastSeq: 0, starved: 0, budget: 0 })
    for (const id of room.solo!.ids) {
      room.match.setConnected(id, false)
      room.match.setConnected(id, true)
    }
    room.idleSince = null
    this.persist(room)
    return { room, seat, replacedSocketId }
  }

  /** Переключение персонажа или режима «вместе». */
  public control(code: string, socketId: string, control: Partial<SoloControl> | undefined): void {
    const room = this.rooms.get(code)
    const seat = room?.seats.find((s) => s.socketId === socketId)
    const solo = room?.solo
    if (!room || !seat || !solo || (control?.active !== 0 && control?.active !== 1)) return
    if (control.active !== solo.active) {
      solo.held[solo.active] = solo.buttons & BUTTON_INTERACT
      solo.held[control.active] = 0
      solo.active = control.active
    }
    solo.together = control.together === true
    seat.queue = []
  }

  public disconnect(code: string, socketId: string): void {
    const room = this.rooms.get(code)
    const seat = room?.seats.find((s) => s.socketId === socketId)
    if (!room || !seat) return
    seat.socketId = null
    seat.queue = []
    for (const id of room.solo?.ids ?? [seat.playerId]) room.match.setConnected(id, false)
    if (room.seats.every((s) => s.socketId === null)) {
      room.idleSince = Date.now()
      this.persist(room)
    }
  }

  public pushInput(code: string, socketId: string, frames: unknown): void {
    const seat = this.rooms.get(code)?.seats.find((s) => s.socketId === socketId)
    if (!seat || !Array.isArray(frames)) return
    for (const frame of frames.slice(0, MAX_INPUTS_PER_PACKET) as Partial<InputFrame>[]) {
      const seq = frame?.seq
      if (typeof seq !== "number" || !Number.isSafeInteger(seq) || seq <= seat.lastSeq) continue
      seat.lastSeq = seq
      seat.queue.push({
        seq,
        mx: clampAxis(frame.mx),
        my: clampAxis(frame.my),
        mz: clampAxis(frame.mz),
        buttons: typeof frame.buttons === "number" ? frame.buttons & 3 : 0,
      })
    }
    if (seat.queue.length > MAX_QUEUE) seat.queue.splice(0, seat.queue.length - MAX_QUEUE)
  }

  public emote(code: string, socketId: string, emote: unknown): void {
    const room = this.rooms.get(code)
    const seat = room?.seats.find((s) => s.socketId === socketId)
    if (room && seat && EMOTES.includes(emote as Emote)) room.match.emote(room.solo ? room.solo.ids[room.solo.active] : seat.playerId, emote as Emote)
  }

  public respawn(code: string, socketId: string): void {
    const room = this.rooms.get(code)
    const seat = room?.seats.find((s) => s.socketId === socketId)
    if (room && seat) for (const id of room.solo?.ids ?? [seat.playerId]) room.match.requestRespawn(id)
  }

  /** Команда разработчика. Перед первой правкой комнаты копия сохранения остаётся рядом. */
  public dev(code: string, command: DevCommand): boolean {
    const room = this.rooms.get(code)
    if (!room) return false
    if (command.type === "check") return true
    this.persist(room)
    this.store.backup(code, "dev")
    if (command.type === "morph") room.match.devMorph()
    else if (command.type === "restart") return room.match.devWarp(room.match.level.id, room.match.checkpoint)
    else if (command.type === "warp") return room.match.devWarp(String(command.levelId), command.checkpointId === null ? null : String(command.checkpointId))
    else return false
    return true
  }

  /** Ввод одиночки: активному как есть, второму — тот же или «стою и держу». */
  private split(solo: Solo, seat: Seat | undefined, inputs: Map<string, InputFrame[]>): void {
    const frames = seat && (inputs.get(seat.playerId) as InputFrame[] | undefined)
    if (!seat || !frames) return
    inputs.delete(seat.playerId)
    solo.buttons = frames[frames.length - 1].buttons
    const other = solo.active === 0 ? 1 : 0
    inputs.set(solo.ids[solo.active], frames)
    inputs.set(
      solo.ids[other],
      solo.together ? frames : frames.map(() => ({ seq: 0, mx: 0, my: 0, mz: 0, buttons: solo.held[other] })),
    )
  }

  private create(): Room3D {
    let code: string
    do code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("")
    while (this.rooms.has(code) || this.store.exists(code))
    return this.register(code, new Match(LEVELS[0].id, randomSeed()))
  }

  private open(code: string): Room3D {
    const live = this.rooms.get(code)
    if (live) return live
    const save = /^[A-Z0-9]{6}$/.test(code) ? this.store.load(code) : null
    if (!save) throw new Error("Комната не найдена")
    return this.register(code, Match.restore(save), save.seats, save.solo === true)
  }

  private register(code: string, match: Match, reserved: CampaignSave["seats"] = [], savedSolo = false): Room3D {
    const room: Room3D = { solo: null, savedSolo, code, match, seats: [], idleSince: null, reserved, savedRevision: match.saveRevision, ticks: 0 }
    this.rooms.set(code, room)
    this.persist(room)
    return room
  }

  private persist(room: Room3D): void {
    room.savedRevision = room.match.saveRevision
    const live = room.seats.map((s) => ({ sessionId: s.sessionId, slot: room.match.slotOf(s.playerId) }))
    // Ещё не вернувшиеся сохраняют за собой место.
    const absent = room.reserved.filter((r) => !live.some((s) => s.sessionId === r.sessionId || s.slot === r.slot))
    this.store.save({ ...room.match.serialize(), roomCode: room.code, seats: [...live, ...absent], solo: room.solo !== null || room.savedSolo, savedAt: Date.now() })
  }

  private tick(): void {
    for (const room of this.rooms.values()) {
      if (room.idleSince !== null) {
        if (Date.now() - room.idleSince > IDLE_ROOM_MS) this.rooms.delete(room.code)
        continue
      }

      const inputs = new Map<string, InputFrame[]>()
      for (const seat of room.seats) {
        if (seat.socketId === null) continue
        seat.budget = Math.min(seat.budget + 1, MAX_QUEUE)
        const take = Math.min(seat.queue.length > 3 ? 2 : 1, seat.queue.length, seat.budget)
        if (take > 0) {
          inputs.set(seat.playerId, seat.queue.splice(0, take))
          seat.budget -= take
          seat.starved = 0
        } else if (++seat.starved > STARVE_TICKS) {
          // seq не растёт: это шаг сервера, а не кадр клиента.
          inputs.set(seat.playerId, [{ seq: seat.lastSeq, mx: 0, my: 0, mz: 0, buttons: 0 }])
        }
      }
      if (room.solo) this.split(room.solo, room.seats[0], inputs)
      room.match.tick(inputs)

      room.ticks += 1
      if (room.ticks % SNAPSHOT_EVERY_TICKS === 0) this.listener(room.code, room.match.takeSnapshot())
      if (room.match.saveRevision !== room.savedRevision) this.persist(room)
    }
  }
}
