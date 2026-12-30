/**
 * Уровень 3 «Болото»: от пруда до истока.
 * За уступом — две заводи, шлюз, обход сторожа и затопленная галерея.
 */
import type { LevelDefinition } from "../level"
import { Material, type VoxelWorld } from "../voxel"
import { at, box, EMPTY, rooms } from "./kit"

const SIZE = { x: 96, y: 12, z: 24 }

function generate(world: VoxelWorld): void {
  const { air, fill } = rooms(world)
  const { Soil, Water, Slick } = Material
  air(1, 6, 94, 17, 1, 10)
  // Берег высотой 2 — прыжок.
  world.fill(1, 1, 6, 94, 2, 17, Soil)
  // Пруд: плаваем и выпрыгиваем.
  world.fill(12, 1, 6, 21, 2, 17, Water)
  // Высокий гладкий уступ: сам не допрыгнешь, напарник вытянет языком.
  world.fill(28, 3, 6, 36, 6, 17, Slick)
  // Ступень с восточной стороны — дорога назад за напарником.
  world.fill(37, 3, 6, 38, 4, 17, Soil)

  // Вторая заводь: рычаг с ближнего берега и плита на дальнем открывают шлюз.
  world.fill(49, 1, 6, 58, 2, 17, Water)
  world.fill(63, 3, 6, 63, 10, 17, Material.Rock)
  fill(box(63, 3, 10, 63, 6, 13), Material.Root)
  // Островок у сторожа. Оба обходных пути ведут к подвижному настилу.
  world.fill(68, 3, 9, 72, 6, 14, Slick)
  world.fill(74, 1, 6, 79, 2, 17, Water)
  world.fill(84, 3, 6, 84, 10, 17, Material.Rock)
  fill(box(84, 3, 10, 84, 6, 13), Material.Root)
}

export const pond: LevelDefinition = {
  ...EMPTY,
  id: "pond",
  title: "Болото",
  form: "frog",
  nextForm: "fish",
  size: SIZE,
  generate,
  spawns: [at(3, 3, 9), at(3, 3, 13)],
  checkpoints: [
    { id: "f-pool", position: at(9, 3, 11), radius: 3, goal: "Переплыть пруд" },
    { id: "f-ledge", position: at(24, 3, 11), radius: 3, goal: "Взобраться на уступ: прыжок и язык напарника" },
    { id: "f-lock", position: at(43, 3, 11), radius: 3, goal: "Откройте шлюз с двух берегов" },
    { id: "f-island", position: at(66, 3, 11), radius: 2, goal: "Обойдите сторожа и запустите переправу" },
    { id: "f-source", position: at(86, 3, 11), radius: 2, goal: "Заберитесь в кокон вдвоём" },
  ],
  blocks: [{ id: "log-step", position: { x: 26, y: 3, z: 11 }, size: { x: 1, y: 1, z: 2 }, pushers: 1, axis: "x", limit: [24, 27] }],
  plates: [
    { id: "p-lock", position: at(60, 3, 15) },
    { id: "p-source-s", position: at(81, 3, 9) },
    { id: "p-source-n", position: at(81, 3, 14) },
  ],
  levers: [
    { id: "l-lock", position: at(47, 3, 8) },
    { id: "l-raft", position: at(73, 3, 16) },
  ],
  gates: [
    { id: "g-lock", cells: box(63, 3, 10, 63, 6, 13), requires: ["l-lock", "p-lock"], latch: true },
    { id: "g-source", cells: box(84, 3, 10, 84, 6, 13), requires: ["l-raft", "p-source-s", "p-source-n"], latch: true },
  ],
  movers: [{
    id: "f-raft", size: { x: 3, y: 1, z: 3 }, from: { x: 74, y: 2, z: 10 },
    to: { x: 77, y: 2, z: 10 }, speed: 1.6, mode: "signal", any: ["l-raft"],
  }],
  enemies: [
    { id: "f-guard", from: at(70, 3, 8), to: at(73, 3, 8), leash: 4, calmedBy: "l-raft" },
  ],
  crystals: [
    { id: "f-c3", position: at(55, 1, 14), secret: true },
    { id: "f-c4", position: at(71, 7, 11), secret: false },
    { id: "f-c1", position: at(17, 1, 15), secret: true },
    { id: "f-c2", position: at(32, 7, 7), secret: false },
  ],
  cocoon: { position: at(91, 3, 11), radius: 2.2, requires: ["g-source","g-lock"] },
  hints: [
    { position: at(5, 3, 11), radius: 3, text: "Лягушки прыгают высоко и плавают." },
    { position: at(45, 3, 11), radius: 4, text: "Рычаг на ближнем берегу и плита на дальнем открывают шлюз." },
    { position: at(66, 3, 11), radius: 3, text: "Сторож охраняет северный проход. Пройдите мимо него, замерев, или обойдите остров с другой стороны." },
    { position: at(73, 3, 14), radius: 5, text: "Запустите плот рычагом у воды. За заводью нажмите обе плиты." },
    { position: at(90, 3, 11), radius: 3, text: "Оба в кокон. Удерживайте «действие», чтобы нырнуть к истоку." },
    { position: at(24, 3, 11), radius: 4, text: "Один запрыгивает с бревна, затем языком (способность) подтягивает напарника." },
  ],
}
