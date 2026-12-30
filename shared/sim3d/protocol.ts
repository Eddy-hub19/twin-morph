/** Сетевой протокол 3D-режима (Socket.IO namespace /3d). */
import type { CellChange, Emote, InputFrame, MatchSnapshot } from "./types"

export const NAMESPACE_3D = "/3d"
export const PROTOCOL_VERSION = 5
/** Снапшот каждые N тиков симуляции (30 Гц / 2 = 15 Гц). */
export const SNAPSHOT_EVERY_TICKS = 2
export const MAX_INPUTS_PER_PACKET = 16

export interface Join3DPayload {
  protocol: number
  sessionId: string
  /** Без кода — новая кампания. С кодом — вход к напарнику или продолжение. */
  roomCode?: string
  /** Один человек управляет обоими персонажами. */
  solo?: boolean
}

/** Кем управляет одиночный игрок; together — оба повторяют ввод. */
export interface SoloControl {
  active: 0 | 1
  together: boolean
}

export type Join3DAck =
  | {
      ok: true
      playerId: string
      roomCode: string
      levelId: string
      seed: number
      /** Отличия сетки от сгенерированной по seed. */
      cells: CellChange[]
      snapshot: MatchSnapshot
      /** Есть только в одиночной игре: ids персонажей по слотам. */
      solo?: SoloControl & { ids: [string, string] }
    }
  | { ok: false; error: string }

/** Команды разработчика. Каждая проверяется сервером по ключу. */
export type DevCommand =
  | { type: "check" }
  | { type: "warp"; levelId: string; checkpointId: string | null }
  | { type: "restart" }
  | { type: "morph" }

export interface ClientToServer3D {
  dev: (payload: { key: string; command: DevCommand }, ack: (response: { ok: boolean; error?: string }) => void) => void
  control: (control: SoloControl) => void
  /** Замер задержки. */
  echo: (ack: () => void) => void
  join: (payload: Join3DPayload, ack: (response: Join3DAck) => void) => void
  input: (frames: InputFrame[]) => void
  emote: (emote: Emote) => void
  /** Вернуться к контрольной точке (застрял). */
  respawn: () => void
  resync: (ack: (response: Join3DAck) => void) => void
}

export interface ServerToClient3D {
  /** Мир изменён не симуляцией: запросить полное состояние. */
  reload: () => void
  snapshot: (snapshot: MatchSnapshot) => void
  /** Этим же sessionId вошли из другой вкладки. */
  replaced: () => void
}
