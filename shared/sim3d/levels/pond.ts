/**
 * Уровень 3 «Болото» — ПРОТОТИП механик лягушки (прыжок, плавание, язык).
 * Короткий: полноценная переработка впереди (см. docs/LEVELS.md).
 */
import type { LevelDefinition } from "../level"
import { Material, type VoxelWorld } from "../voxel"
import { at, EMPTY, rooms } from "./kit"

const SIZE = { x: 48, y: 12, z: 24 }

function generate(world: VoxelWorld): void {
  const { air } = rooms(world)
  const { Soil, Water, Slick } = Material
  air(1, 6, 46, 17, 1, 10)
  // Берег высотой 2 — прыжок.
  world.fill(1, 1, 6, 46, 2, 17, Soil)
  // Пруд: плаваем и выпрыгиваем.
  world.fill(12, 1, 6, 21, 2, 17, Water)
  // Высокий гладкий уступ: сам не допрыгнешь, напарник вытянет языком.
  world.fill(28, 3, 6, 36, 6, 17, Slick)
  // Ступень с восточной стороны — дорога назад за напарником.
  world.fill(37, 3, 6, 38, 4, 17, Soil)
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
    { id: "f-cocoon", position: at(39, 3, 11), radius: 4, goal: "Заберитесь в кокон вдвоём" },
  ],
  blocks: [{ id: "log-step", position: { x: 26, y: 3, z: 11 }, size: { x: 1, y: 1, z: 2 }, pushers: 1, axis: "x", limit: [24, 27] }],
  crystals: [
    { id: "f-c1", position: at(17, 1, 15), secret: true },
    { id: "f-c2", position: at(32, 7, 7), secret: false },
  ],
  cocoon: { position: at(43, 3, 11), radius: 2.2, requires: [] },
  hints: [
    { position: at(5, 3, 11), radius: 3, text: "Лягушки прыгают высоко и плавают." },
    { position: at(24, 3, 11), radius: 4, text: "Один запрыгивает с бревна, затем языком (способность) подтягивает напарника." },
  ],
}
