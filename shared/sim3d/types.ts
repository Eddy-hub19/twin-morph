/**
 * Типы симуляции Twin Morph 3D. Код в shared/sim3d — чистый TypeScript без
 * зависимостей: он исполняется и на сервере (авторитетно), и на клиенте
 * (prediction). Никаких Date.now()/Math.random() внутри шага симуляции.
 *
 * Координаты: правая система, Y вверх. 1 единица = 1 воксель. Позиция
 * персонажа — центр основания (ступни) его AABB.
 */

export interface Vec3 {
  x: number
  y: number
  z: number
}

export type Form =
  | "worm"
  | "ant"
  | "frog"
  | "fish"
  | "crab"
  | "spider"
  | "beetle"
  | "lizard"
  | "firefly"
  | "butterfly"

export const BUTTON_DIG = 1
export const BUTTON_INTERACT = 2

/** Ввод за один шаг симуляции (SIM_DT). mx/mz — уже в мировых осях (клиент
 * сам поворачивает ввод по камере), my — вверх/вниз. */
export interface InputFrame {
  seq: number
  mx: number
  my: number
  mz: number
  buttons: number
}

/** Всё, что нужно, чтобы переиграть движение: клиент получает это целиком. */
export interface PlayerBody {
  x: number
  y: number
  z: number
  vy: number
  /** Радианы вокруг Y; 0 = смотрит в +Z, atan2(x, z). */
  yaw: number
  grounded: boolean
  climbing: boolean
  downed: boolean
  carrying: boolean
  form: Form
}

export interface PlayerSnapshot extends PlayerBody {
  id: string
  slot: 0 | 1
  connected: boolean
  ackSeq: number
  digging: boolean
  /** [0..1] прогресс спасения этого игрока напарником. */
  reviveProgress: number
}

export interface EnemySnapshot {
  id: string
  x: number
  y: number
  z: number
  yaw: number
  alert: boolean
}

export interface CarryableSnapshot {
  id: string
  x: number
  y: number
  z: number
  carrierId: string | null
  socketId: string | null
}

export type GameEvent =
  | { type: "digHit"; playerId: string; cell: number }
  | { type: "cellDestroyed"; cell: number; material: number }
  | { type: "gateOpened"; gateId: string }
  | { type: "gateClosed"; gateId: string }
  | { type: "plate"; plateId: string; pressed: boolean }
  | { type: "lever"; leverId: string }
  | { type: "socketFilled"; socketId: string }
  | { type: "crystal"; crystalId: string; playerId: string }
  | { type: "checkpoint"; checkpointId: string }
  | { type: "downed"; playerId: string }
  | { type: "revived"; playerId: string; byPlayerId: string | null }
  | { type: "respawned"; playerId: string }
  | { type: "metamorphosis"; from: Form; to: Form }
  | { type: "emote"; playerId: string; emote: Emote }

export const EMOTES = ["wave", "help", "here", "yes"] as const
export type Emote = (typeof EMOTES)[number]

export type MatchPhase = "playing" | "complete"

/** Состояние объектов уровня (всё, кроме игроков, врагов и клеток). */
export interface ObjectState {
  pressedPlates: string[]
  /** Сработавшие навсегда сигналы: рычаги, гнёзда, latch-ворота. */
  latched: string[]
  openGates: string[]
  collectedCrystals: string[]
  checkpointId: string | null
  /** [0..1] прогресс метаморфозы в коконе. */
  cocoonProgress: number
}

export type CellChange = [index: number, material: number]

export interface MatchSnapshot {
  tick: number
  phase: MatchPhase
  players: PlayerSnapshot[]
  enemies: EnemySnapshot[]
  carryables: CarryableSnapshot[]
  objects: ObjectState
  /** Клетки, изменённые с прошлого снапшота. */
  cells: CellChange[]
  /** Контрольная сумма всей сетки — клиент сверяет и просит resync. */
  worldHash: number
  events: GameEvent[]
}
