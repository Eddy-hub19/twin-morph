import { createRng } from "../../rng"
import type { LevelDefinition } from "../level"
import type { Vec3 } from "../types"
import { Material, type VoxelWorld } from "../voxel"

/**
 * Уровень 1 «Корни» (черви). Идём вдоль +X через пять зон:
 *   A старт (x 1..9) → земляная перемычка (учимся рыть)
 *   B кристальный зал (x 13..24): первый враг, уступ (учимся лазить)
 *   C каменная стена x=30: две плиты в боковых камерах, жать ОДНОВРЕМЕННО
 *   D стена x=37: один держит плиту, второй проходит и дёргает рычаг;
 *     семя кокона нужно донести до гнезда
 *   E камера кокона (x 39..46): метаморфоза вдвоём
 */
const SIZE = { x: 48, y: 9, z: 32 }

const at = (x: number, y: number, z: number): Vec3 => ({ x: x + 0.5, y, z: z + 0.5 })

/** Проём ворот 2×3 клетки в стене на данном x. */
const gateCells = (x: number): Vec3[] => {
  const cells: Vec3[] = []
  for (let y = 1; y <= 3; y++) for (let z = 15; z <= 16; z++) cells.push({ x, y, z })
  return cells
}

function generate(world: VoxelWorld, seed: number): void {
  const rng = createRng(seed)
  const { Air, Soil, Rock, Root, Crystal } = Material
  const carve = (x0: number, z0: number, x1: number, z1: number, height = 4) => world.fill(x0, 1, z0, x1, height, z1, Air)

  world.fill(0, 0, 0, SIZE.x - 1, SIZE.y - 1, SIZE.z - 1, Soil)

  // Случайные каменные включения — меняют маршруты рытья от seed к seed.
  for (let i = 0; i < 110; i++) {
    const x = 2 + Math.floor(rng() * (SIZE.x - 4))
    const y = 1 + Math.floor(rng() * 5)
    const z = 2 + Math.floor(rng() * (SIZE.z - 4))
    // Центральный коридор z 13..18 остаётся проходимым всегда.
    if (z >= 13 && z <= 18) continue
    world.fill(x, y, z, x + (rng() < 0.5 ? 1 : 0), y, z, rng() < 0.18 ? Crystal : Rock)
  }

  carve(2, 12, 9, 19) // A: стартовая пещера
  carve(13, 9, 23, 22, 5) // B: кристальный зал
  carve(26, 13, 28, 18) // C: прихожая перед корневыми воротами
  carve(24, 3, 28, 7, 3) // C: южная камера плиты
  carve(24, 24, 28, 28, 3) // C: северная камера плиты
  carve(31, 11, 35, 20) // D: зал удержания
  carve(38, 12, 46, 19, 5) // E: камера кокона
  carve(32, 4, 34, 7, 3) // D: грот семени
  carve(5, 4, 7, 6, 2) // секрет 1
  carve(18, 27, 20, 29, 2) // секрет 2

  // Уступ в кристальном зале: на него нужно залезть.
  world.fill(20, 1, 9, 23, 2, 12, Soil)

  // Оболочка мира и две каменные перегородки — обойти их рытьём нельзя.
  world.fill(0, 0, 0, SIZE.x - 1, 0, SIZE.z - 1, Rock)
  world.fill(0, SIZE.y - 1, 0, SIZE.x - 1, SIZE.y - 1, SIZE.z - 1, Rock)
  world.fill(0, 0, 0, 0, SIZE.y - 1, SIZE.z - 1, Rock)
  world.fill(SIZE.x - 1, 0, 0, SIZE.x - 1, SIZE.y - 1, SIZE.z - 1, Rock)
  world.fill(0, 0, 0, SIZE.x - 1, SIZE.y - 1, 0, Rock)
  world.fill(0, 0, SIZE.z - 1, SIZE.x - 1, SIZE.y - 1, SIZE.z - 1, Rock)
  for (const x of [30, 37]) {
    world.fill(x, 0, 0, x, SIZE.y - 1, SIZE.z - 1, Rock)
    for (const cell of gateCells(x)) world.set(cell.x, cell.y, cell.z, Root)
  }
}

export const level1: LevelDefinition = {
  id: "roots",
  title: "Корни",
  form: "worm",
  nextForm: "ant",
  size: SIZE,
  generate,
  spawns: [at(3, 1, 14), at(3, 1, 17)],
  checkpoints: [
    { id: "cp-hall", position: at(14, 1, 15), radius: 2 },
    { id: "cp-gate", position: at(27, 1, 15), radius: 2 },
    { id: "cp-cocoon", position: at(39, 1, 15), radius: 2 },
  ],
  plates: [
    { id: "plate-south", position: at(26, 1, 4) },
    { id: "plate-north", position: at(26, 1, 27) },
    { id: "plate-hold", position: at(33, 1, 19) },
  ],
  levers: [{ id: "lever-hold", position: at(39, 1, 18) }],
  carryables: [{ id: "seed", position: at(33, 1, 5) }],
  sockets: [{ id: "socket-cocoon", position: at(40, 1, 13), accepts: "seed" }],
  crystals: [
    { id: "c-hall-1", position: at(16, 1, 20), secret: false },
    { id: "c-ledge", position: at(22, 3, 10), secret: false },
    { id: "c-secret-1", position: at(6, 1, 5), secret: true },
    { id: "c-secret-2", position: at(19, 1, 28), secret: true },
  ],
  gates: [
    { id: "gate-roots", cells: gateCells(30), requires: ["plate-south", "plate-north"], latch: true },
    // Открыта, пока держат плиту ИЛИ после рычага (см. два правила с одним проёмом).
    { id: "gate-hold", cells: gateCells(37), requires: ["plate-hold"], latch: false },
    { id: "gate-lever", cells: gateCells(37), requires: ["lever-hold"], latch: true },
  ],
  enemies: [
    { id: "beetle-hall", from: at(17, 1, 11), to: at(17, 1, 20) },
    { id: "beetle-cocoon", from: at(45, 1, 17), to: at(45, 1, 13), leash: 3.5, calmedBy: "socket-cocoon" },
  ],
  cocoon: { position: at(44, 1, 15), radius: 2.2, requires: ["socket-cocoon"] },
  hints: [
    { position: at(8, 1, 15), radius: 3, text: "Зажмите «рыть», чтобы прогрызть землю. Вдвоём — вдвое быстрее." },
    { position: at(20, 1, 13), radius: 3, text: "Прижмитесь к стене и ползите вверх." },
    { position: at(27, 1, 16), radius: 2.5, text: "Корни слушаются двух плит сразу. Они где-то по бокам." },
    { position: at(33, 1, 16), radius: 3, text: "Один держит плиту — второй ищет способ оставить проход открытым." },
    { position: at(40, 1, 15), radius: 3, text: "Кокону нужно семя — его свет усыпит жука. С семенем рыть нельзя: путь прокладывает напарник. Потом заберитесь в него вдвоём и удерживайте «действие»." },
  ],
}
