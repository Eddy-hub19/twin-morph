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

/** «Способность формы»: червь роет, лягушка стреляет языком. */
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
  /** Замер и держит напарника («живая лестница»); жуки такого не замечают. */
  bracing: boolean
  swimming: boolean
  /** Секунды, пока тело тянет язык напарника, и куда. */
  pullFor: number
  pullX: number
  pullY: number
  pullZ: number
  /** Рыбий рывок: сколько ещё длится и когда можно снова. */
  dashFor: number
  dashCooldown: number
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
  /** Оглушён языком или рывком: не нападает. */
  stunned: boolean
}

/** Подвижное твёрдое тело: платформа, давящий корень или валун. Скорость нужна
 * клиенту, чтобы предсказывать езду на нём. */
export interface SolidState {
  id: string
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  vx: number
  vy: number
  vz: number
}

export interface CarryableSnapshot {
  id: string
  x: number
  y: number
  z: number
  carrierId: string | null
  /** Второй носильщик тяжёлого предмета. */
  helperId: string | null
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
  | { type: "levelStarted"; levelId: string }
  | { type: "tongue"; playerId: string; x: number; y: number; z: number; hit: boolean }
  | { type: "crumble"; groupId: string }
  | { type: "stunned"; enemyId: string }
  | { type: "dash"; playerId: string }
  | { type: "chaseStarted" }
  | { type: "chaseReset" }
  | { type: "emote"; playerId: string; emote: Emote }

export const EMOTES = ["wave", "help", "here", "yes"] as const
export type Emote = (typeof EMOTES)[number]

/** morph — идёт сцена превращения; complete — пройдены все готовые уровни. */
export type MatchPhase = "playing" | "morph" | "complete"

/** Состояние объектов уровня (всё, кроме игроков, врагов и клеток). */
export interface ObjectState {
  pressedPlates: string[]
  /** Сработавшие навсегда сигналы: рычаги, гнёзда, latch-ворота. */
  latched: string[]
  openGates: string[]
  collectedCrystals: string[]
  checkpointId: string | null
  /** [0..1] прогресс запуска метаморфозы в коконе. */
  cocoonProgress: number
  /** [0..1] ход самой сцены превращения. */
  morphProgress: number
  /** Фронт обвала по X, null — погоня по X не идёт. */
  chaseX: number | null
  /** Активная погоня любого направления: axis "y" — поднимающийся обвал/вода. */
  chase: { id: string; axis: "x" | "y"; front: number } | null
  /** id действующих сейчас течений. */
  flows: string[]
  /** id приливов, у которых сейчас высокая вода. */
  tides: string[]
}

export type CellChange = [index: number, material: number]

export interface MatchSnapshot {
  tick: number
  levelId: string
  seed: number
  phase: MatchPhase
  players: PlayerSnapshot[]
  enemies: EnemySnapshot[]
  carryables: CarryableSnapshot[]
  solids: SolidState[]
  objects: ObjectState
  /** Клетки, изменённые с прошлого снапшота. */
  cells: CellChange[]
  /** Контрольная сумма всей сетки — клиент сверяет и просит resync. */
  worldHash: number
  events: GameEvent[]
}
