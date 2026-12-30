/**
 * КОНТРАКТ Gameplay Engine ↔ Visual Engine (версия 2).
 *
 * Gameplay (game3d/net, shared/sim3d) отдаёт состояние; Visual только читает
 * его и рисует. Визуал НЕ меняет состояние симуляции и не считает коллизии.
 * Изменения этого файла — через docs/AGENT_REQUESTS.md.
 */
import type { LevelDefinition } from "@/shared/sim3d/level"
import type {
  CarryableSnapshot,
  EnemySnapshot,
  GameEvent,
  MatchPhase,
  ObjectState,
  PlayerSnapshot,
  SolidState,
} from "@/shared/sim3d/types"
import type { GridSize } from "@/shared/sim3d/voxel"

export const VISUAL_CONTRACT_VERSION = 2

/** Позиция уже сглажена: локальный игрок — prediction, напарник — interpolation. */
export interface RenderPlayer extends PlayerSnapshot {
  isLocal: boolean
  /** Горизонтальная скорость, ед/с — для выбора idle/crawl. */
  speed: number
}

export interface RenderFrame {
  players: RenderPlayer[]
  enemies: EnemySnapshot[]
  carryables: CarryableSnapshot[]
  /** Платформы, давящие корни и валуны: минимальный угол и размеры. */
  solids: SolidState[]
  objects: ObjectState
  phase: MatchPhase
}

export interface WorldView {
  readonly size: GridSize
  /** Материал клетки (см. Material в shared/sim3d/voxel). */
  get(x: number, y: number, z: number): number
  /** Растёт при любом изменении клеток — дешёвая проверка "пора перестроить". */
  readonly version: number
}

/** Один GameView на один уровень: при смене уровня клиент выдаёт новый. */
export interface GameView {
  readonly level: LevelDefinition
  readonly world: WorldView
  /** Вызывать ровно один раз за кадр рендера (useFrame). */
  frame(): RenderFrame
  /** Разовые события для VFX/звука. Возвращает отписку. */
  onEvent(listener: (event: GameEvent) => void): () => void
}

/** Камеру пишет Visual, читает ввод: WASD поворачивается вместе с камерой. */
export interface CameraRig {
  getYaw(): number
  setYaw(radians: number): void
}

/** Корневой компонент Visual Engine. Монтируется ВНУТРИ <Canvas> из R3F и
 * сам отвечает за камеру, свет и всю сцену. */
export interface VisualSceneProps {
  view: GameView
  camera: CameraRig
}
