/**
 * Уровень 1 «Корни» (черви): восемь испытаний подряд вдоль +X.
 *   1 x1–14    Пробуждение: рыть, вдвоём быстрее
 *   2 x15–40   Зеркальные ходы: разделение, открываем путь друг другу
 *   3 x41–58   Валун: толкают только вдвоём, он становится мостом
 *   4 x59–74   Живая лестница: гладкий уступ, один замирает — второй лезет
 *   5 x75–92   Паром над смолой: один держит плиту, второй едет
 *   6 x93–108  Галерея обвалов: рушащийся пол и давящие корни
 *   7 x109–126 Семя во тьме: носильщик и копатель, жуки
 *   8 x127–152 Большой обвал: погоня сквозь глину, только вдвоём
 *   9 x153–163 Кокон
 */
import { createRng } from "../../rng"
import type { LevelDefinition } from "../level"
import { Material, type VoxelWorld } from "../voxel"
import { at, box, EMPTY, rooms } from "./kit"

const SIZE = { x: 164, y: 9, z: 32 }
const door = (x: number, z0: number) => box(x, 1, z0, x, 3, z0 + 1)

function generate(world: VoxelWorld, seed: number): void {
  const rng = createRng(seed)
  const { air, fill } = rooms(world)
  const { Air, Soil, Root, Crystal, Slick, Clay } = Material
  const soil = (x0: number, z0: number, x1: number, z1: number, height = 4) => world.fill(x0, 1, z0, x1, height, z1, Soil)

  // 1. Пробуждение
  air(2, 11, 8, 20)
  soil(9, 11, 13, 20)
  air(14, 12, 17, 19)

  // 2. Зеркальные ходы: юг z3–13, север z18–28, между ними камень.
  air(16, 9, 17, 22)
  for (const [z0, z1] of [[3, 13], [18, 28]]) {
    air(18, z0, 38, z1)
    soil(20, z0, 21, z1)
    world.fill(24, 1, z0, 24, 4, z1, Material.Rock)
    world.fill(31, 1, z0, 31, 4, z1, Material.Rock)
  }
  for (const x of [24, 31]) {
    fill(door(x, 8), Root)
    fill(door(x, 22), Root)
  }
  air(38, 3, 40, 28)

  // 3. Валун и смоляной ров x48–50.
  air(41, 10, 58, 21)
  world.fill(48, 0, 10, 50, 0, 21, Air)

  // 4. Живая лестница: уступ из гладкого камня высотой 3.
  air(59, 11, 74, 20, 1, 7)
  world.fill(65, 1, 11, 72, 3, 20, Slick)
  // С восточной стороны — земля: ушедший вперёд всегда может вернуться.
  world.fill(72, 1, 11, 72, 3, 20, Soil)

  // 5. Паром над смолой.
  air(75, 11, 92, 20)
  world.fill(79, 0, 11, 88, 0, 20, Air)

  // 6. Галерея обвалов: узкий коридор, пол z14–17 местами рыхлый.
  air(93, 14, 108, 17)
  air(93, 12, 95, 19)
  air(106, 12, 108, 19)
  world.fill(97, 0, 14, 104, 0, 17, Soil)

  // 7. Семя во тьме.
  air(109, 9, 116, 22)
  soil(117, 9, 120, 22)
  air(121, 10, 126, 21)
  air(111, 3, 114, 6, 1, 3)
  soil(111, 7, 114, 8, 3)
  for (let i = 0; i < 18; i++) {
    const x = 117 + Math.floor(rng() * 4)
    const z = rng() < 0.5 ? 9 + Math.floor(rng() * 4) : 18 + Math.floor(rng() * 5)
    fill(box(x, 1, z, x, 1 + Math.floor(rng() * 3), z), Crystal)
  }

  // 8. Большой обвал: тоннель в один рост, земля вперемешку с глиной.
  air(127, 13, 129, 18, 1, 3)
  soil(130, 14, 149, 17, 2)
  for (const x of [134, 140, 141, 146]) world.fill(x, 1, 14, x, 2, 17, Clay)
  air(150, 12, 153, 19)
  fill(box(130, 1, 14, 130, 2, 17), Root)

  // 9. Кокон.
  air(154, 10, 162, 21, 1, 6)

  // 1. Секретные карманы.
  soil(3, 8, 5, 10, 2)
  air(3, 6, 5, 7, 1, 2)
  soil(70, 21, 71, 22, 1)
  world.fill(70, 4, 21, 71, 5, 23, Air)
}

export const roots: LevelDefinition = {
  ...EMPTY,
  id: "roots",
  title: "Корни",
  form: "worm",
  nextForm: "ant",
  size: SIZE,
  generate,
  spawns: [at(3, 1, 14), at(3, 1, 17)],
  checkpoints: [
    { id: "cp-mirror", position: at(15, 1, 15), radius: 3, goal: "Разделитесь: каждый открывает путь другому" },
    { id: "cp-boulder", position: at(39, 1, 15), radius: 4, goal: "Перебраться через смоляной ров" },
    { id: "cp-ladder", position: at(53, 1, 15), radius: 3, goal: "Подняться на гладкий уступ" },
    { id: "cp-ferry", position: at(75, 1, 15), radius: 2.5, goal: "Переправить обоих через смолу" },
    { id: "cp-gallery", position: at(93, 1, 15), radius: 2.5, goal: "Пройти галерею обвалов" },
    { id: "cp-seed", position: at(108, 1, 15), radius: 2.5, goal: "Найти семя и донести до гнезда у корневых ворот" },
    { id: "cp-chase", position: at(127, 1, 15), radius: 2, goal: "Посадить семя и бежать от обвала — ройте вместе!" },
    { id: "cp-cocoon", position: at(151, 1, 15), radius: 3, goal: "Заберитесь в кокон вдвоём" },
  ],
  plates: [
    { id: "p-mirror", position: at(29, 1, 24) },
    { id: "p-ferry-west", position: at(77, 1, 12) },
    { id: "p-ferry-east", position: at(91, 1, 12) },
    { id: "p-gallery", position: at(94, 1, 18) },
    { id: "p-chase-a", position: at(152, 1, 13) },
  ],
  levers: [
    // Зеркальные ходы: каждый рычаг открывает дверь на ЧУЖОЙ стороне.
    { id: "l-north-1", position: at(23, 1, 27) },
    { id: "l-south-1", position: at(28, 1, 4) },
    { id: "l-south-2", position: at(35, 1, 4) },
    { id: "l-gallery", position: at(107, 1, 18) },
  ],
  gates: [
    { id: "g-south-1", cells: door(24, 8), requires: ["l-north-1"], latch: true },
    { id: "g-north-1", cells: door(24, 22), requires: ["l-south-1"], latch: true },
    { id: "g-south-2", cells: door(31, 8), requires: ["p-mirror"], latch: false },
    { id: "g-south-2-open", cells: door(31, 8), requires: ["l-south-2"], latch: true },
    { id: "g-north-2", cells: door(31, 22), requires: ["l-south-2"], latch: true },
    // Тоннель большого обвала открывает семя.
    { id: "g-chase", cells: box(130, 1, 14, 130, 2, 17), requires: ["socket-cocoon"], latch: true },
  ],
  blocks: [{ id: "boulder", position: { x: 44, y: 1, z: 15 }, size: { x: 3, y: 1, z: 2 }, pushers: 2, axis: "x" }],
  movers: [
    { id: "ferry", size: { x: 3, y: 1, z: 4 }, from: { x: 79, y: 0, z: 14 }, to: { x: 86, y: 0, z: 14 }, speed: 2, mode: "signal", any: ["p-ferry-west", "p-ferry-east"] },
    ...[99, 102, 105].map((x, i) => ({
      id: `crusher-${i}`,
      size: { x: 1, y: 3, z: 4 },
      from: { x, y: 4, z: 14 },
      to: { x, y: 1, z: 14 },
      speed: 3.5,
      mode: "cycle" as const,
      any: ["p-gallery", "l-gallery"],
      crush: true,
      offset: i * 0.9,
    })),
  ],
  crumbles: [
    { id: "crumble-a", cells: box(98, 0, 14, 98, 0, 17), delay: 0.7, restore: 4 },
    { id: "crumble-b", cells: box(101, 0, 14, 101, 0, 17), delay: 0.7, restore: 4 },
    { id: "crumble-c", cells: box(103, 0, 14, 104, 0, 17), delay: 0.9, restore: 4 },
  ],
  hazards: [
    { id: "sap-boulder", min: { x: 48, y: -1, z: 10 }, max: { x: 51, y: 0.6, z: 22 } },
    { id: "sap-ferry", min: { x: 79, y: -1, z: 11 }, max: { x: 89, y: 0.6, z: 21 } },
    { id: "pit-gallery", min: { x: 97, y: -1, z: 14 }, max: { x: 105, y: 0.6, z: 18 } },
  ],
  chases: [{ id: "cave-in", axis: "x", min: { x: 131, y: 1, z: 14 }, max: { x: 150, y: 3, z: 18 }, start: 127, end: 150, speed: 0.75 }],
  carryables: [{ id: "seed", position: at(112, 1, 4), repels: 3.5 }],
  sockets: [{ id: "socket-cocoon", position: at(128, 1, 13), accepts: "seed" }],
  crystals: [
    { id: "c-start", position: at(4, 1, 6), secret: true },
    { id: "c-mirror", position: at(36, 1, 27), secret: false },
    { id: "c-ledge", position: at(69, 4, 12), secret: false },
    { id: "c-ledge-secret", position: at(70, 4, 22), secret: true },
    { id: "c-hall", position: at(115, 1, 21), secret: false },
    { id: "c-final", position: at(161, 1, 11), secret: true },
  ],
  enemies: [
    { id: "beetle-mirror", from: at(35, 1, 20), to: at(35, 1, 27), leash: 4 },
    { id: "beetle-seed", from: at(123, 1, 11), to: at(123, 1, 20), leash: 6 },
    { id: "beetle-grotto", from: at(110, 1, 10), to: at(115, 1, 10), leash: 4 },
  ],
  cocoon: { position: at(159, 1, 15), radius: 2.2, requires: ["socket-cocoon"] },
  hints: [
    { position: at(7, 1, 15), radius: 3, text: "Ройте землю способностью. Вдвоём — вдвое быстрее." },
    { position: at(16, 1, 15), radius: 3, text: "Ходы расходятся. Рычаг на вашей стороне открывает дверь напарнику." },
    { position: at(29, 1, 24), radius: 1.5, text: "Стойте на плите, пока напарник не пройдёт и не найдёт рычаг для вас." },
    { position: at(43, 1, 15), radius: 4, text: "Валун слишком тяжёл для одного. Толкайте его вдвоём на восток." },
    { position: at(63, 1, 15), radius: 3, text: "Камень гладкий. Один удерживает «действие» у стены — второй лезет по нему вверх. Потом наоборот." },
    { position: at(77, 1, 15), radius: 3, text: "Паром идёт на восток, пока кто-то стоит на плите — с любого берега." },
    { position: at(95, 1, 16), radius: 3, text: "Плита у входа поднимает корни. Дальний рычаг остановит их насовсем." },
    { position: at(112, 1, 12), radius: 4, text: "Свет семени отпугивает жуков. Носильщик не может рыть — зато защищает копателя. Держитесь рядом!" },
    { position: at(128, 1, 15), radius: 3, text: "Глину в одиночку не прогрызть вовремя. Ройте одну клетку вместе!" },
    { position: at(155, 1, 15), radius: 4, text: "Оба в кокон и удерживайте «действие»." },
  ],
}
