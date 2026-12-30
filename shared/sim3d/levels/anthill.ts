/**
 * Уровень 2 «Муравейник»: муравьи лазят, прыгают на клетку, строят и носят
 * тяжёлое вдвоём, но не роют.
 *   1 x1–16   Сад стеблей: лазить и прыгать
 *   2 x17–34  Ручей: построить мост из листьев
 *   3 x35–52  Ветка: нести вдвоём и перекрыть промоину
 *   4 x53–66  Гладкая кора: живая лестница
 *   5 x67–82  Ворота муравейника: двойная плита, сторожа
 *   6 x83–99  Подъём к яслям
 *   7 x100–115 Спасение кладки и защита входа
 *   8 x116–125 Кокон
 */
import type { LevelDefinition } from "../level"
import { Material, type VoxelWorld } from "../voxel"
import { at, box, EMPTY, rooms } from "./kit"

const SIZE = { x: 128, y: 11, z: 28 }

function generate(world: VoxelWorld): void {
  const { air, fill } = rooms(world)
  const { Soil, Slick, Water, Root } = Material

  air(1, 6, 16, 21, 1, 7)
  // Стебли и террасы: на них залезают.
  world.fill(8, 1, 6, 9, 3, 21, Soil)
  world.fill(13, 1, 10, 13, 4, 11, Root)

  air(17, 8, 34, 19, 1, 6)
  world.fill(23, 0, 8, 26, 0, 19, Water)
  air(28, 2, 34, 7)

  air(35, 8, 52, 19, 1, 6)
  world.fill(45, 0, 8, 48, 0, 19, Water)

  air(53, 9, 66, 18, 1, 7)
  world.fill(58, 1, 9, 66, 3, 18, Slick)
  // Восточный край шершавый: ушедший вперёд может вернуться за напарником.
  world.fill(66, 1, 9, 66, 3, 18, Soil)

  air(67, 6, 82, 21, 1, 7)
  world.fill(78, 1, 6, 78, 7, 21, Material.Rock)
  fill(box(78, 1, 13, 78, 3, 14), Root)

  air(79, 9, 94, 18, 1, 8)
  // Подъёмная площадка в шахте и верхний ярус.
  air(95, 7, 125, 20, 4, 9)
  world.fill(95, 1, 7, 125, 3, 20, Slick)
  world.fill(107, 4, 7, 107, 9, 20, Material.Rock)
  fill(box(107, 4, 13, 107, 6, 14), Root)
  world.fill(116, 4, 7, 116, 9, 20, Material.Rock)
  fill(box(116, 4, 13, 116, 6, 14), Root)
  // Кладка за узким проходом. Сторож отступает при включении сигнала.
  world.fill(101, 4, 10, 104, 8, 11, Material.Rock)
  world.fill(101, 4, 16, 104, 8, 17, Material.Rock)
}

const planks = (x0: number, x1: number) => ({ cells: box(x0, 0, 12, x1, 0, 15), material: Material.Plank })

export const anthill: LevelDefinition = {
  ...EMPTY,
  id: "anthill",
  title: "Муравейник",
  form: "ant",
  nextForm: "frog",
  size: SIZE,
  generate,
  spawns: [at(3, 1, 12), at(3, 1, 15)],
  checkpoints: [
    { id: "a-stream", position: at(19, 1, 13), radius: 3, goal: "Построить мост из двух листьев" },
    { id: "a-branch", position: at(36, 1, 13), radius: 3, goal: "Донести ветку вдвоём до промоины" },
    { id: "a-bark", position: at(54, 1, 13), radius: 3, goal: "Подняться по гладкой коре" },
    { id: "a-gate", position: at(69, 1, 13), radius: 3, goal: "Открыть ворота муравейника" },
    { id: "a-lift", position: at(80, 1, 13), radius: 2.5, goal: "Включите подъёмник и поднимитесь к яслям" },
    { id: "a-brood", position: at(97, 4, 13), radius: 2.5, goal: "Перенесите кладку в защищённое гнездо" },
    { id: "a-guard", position: at(110, 4, 13), radius: 2.5, goal: "Удержите обе плиты, чтобы закрыть путь жукам" },
    { id: "a-cocoon", position: at(119, 4, 13), radius: 2.5, goal: "Заберитесь в кокон вдвоём" },
  ],
  carryables: [
    { id: "leaf-1", position: at(12, 1, 19) },
    { id: "leaf-2", position: at(31, 1, 3) },
    { id: "brood", position: at(100, 4, 8), heavy: true },
    { id: "branch", position: at(39, 1, 17), heavy: true },
  ],
  sockets: [
    { id: "s-leaf-1", position: at(22, 1, 13), accepts: "leaf-1", builds: planks(23, 24) },
    { id: "s-leaf-2", position: at(27, 1, 13), accepts: "leaf-2", builds: planks(25, 26) },
    { id: "s-brood", position: at(105, 4, 13), accepts: "brood" },
    { id: "s-branch", position: at(44, 1, 13), accepts: "branch", builds: planks(45, 48) },
  ],
  plates: [
    { id: "p-guard-s", position: at(113, 4, 9) },
    { id: "p-guard-n", position: at(113, 4, 18) },
    { id: "p-heavy", position: at(74, 1, 7), heavy: true },
  ],
  gates: [
    { id: "g-brood", cells: box(107, 4, 13, 107, 6, 14), requires: ["s-brood"], latch: true },
    { id: "g-guard", cells: box(116, 4, 13, 116, 6, 14), requires: ["p-guard-s", "p-guard-n"], latch: true },
    { id: "g-nest", cells: box(78, 1, 13, 78, 3, 14), requires: ["p-heavy"], latch: false },
    { id: "g-nest-open", cells: box(78, 1, 13, 78, 3, 14), requires: ["l-nest"], latch: true },
  ],
  levers: [
    { id: "l-nest", position: at(81, 1, 11) },
    { id: "l-lift", position: at(89, 1, 11), seconds: 6 },
  ],
  movers: [{
    id: "a-lift", size: { x: 3, y: 1, z: 4 }, from: { x: 92, y: 0, z: 12 },
    to: { x: 92, y: 3, z: 12 }, speed: 1.4, mode: "signal", any: ["l-lift"],
  }],
  blocks: [{ id: "pebble", position: { x: 71, y: 1, z: 7 }, size: { x: 1, y: 1, z: 2 }, pushers: 2, axis: "x", limit: [68, 74] }],
  hazards: [
    { id: "stream", min: { x: 23, y: -1, z: 8 }, max: { x: 27, y: 0.6, z: 20 } },
    { id: "gully", min: { x: 45, y: -1, z: 8 }, max: { x: 49, y: 0.6, z: 20 } },
  ],
  crystals: [
    { id: "a-c1", position: at(13, 5, 10), secret: true },
    { id: "a-c2", position: at(33, 1, 3), secret: false },
    { id: "a-c3", position: at(62, 4, 17), secret: false },
    { id: "a-c5", position: at(104, 4, 19), secret: true },
    { id: "a-c4", position: at(90, 1, 10), secret: true },
  ],
  enemies: [
    { id: "a-beetle-brood", from: at(104, 4, 18), to: at(104, 4, 15), leash: 3, calmedBy: "s-brood" },
    { id: "a-beetle-guard", from: at(112, 4, 13), to: at(112, 4, 15), leash: 2, calmedBy: "g-guard" },
    { id: "a-beetle-twig", from: at(42, 1, 9), to: at(42, 1, 12), leash: 3 },
    { id: "a-beetle-gate", from: at(72, 1, 17), to: at(76, 1, 17), leash: 5 },
  ],
  cocoon: { position: at(122, 4, 13), radius: 2.2, requires: ["g-guard", "s-brood"] },
  hints: [
    { position: at(6, 1, 13), radius: 3, text: "Муравьи лазят по стеблям и прыгают на уступы. Рыть они не умеют." },
    { position: at(20, 1, 13), radius: 4, text: "Положите лист у берега. Через остаток ручья пустой муравей перепрыгнет за вторым — а с листом не сможет." },
    { position: at(39, 1, 15), radius: 4, text: "Ветка тяжёлая: возьмитесь за неё оба и не расходитесь." },
    { position: at(56, 1, 13), radius: 3, text: "По гладкой коре не залезть — только по напарнику." },
    { position: at(72, 1, 9), radius: 5, text: "Плита требует веса двоих… или камня, который толкают вдвоём." },
    { position: at(89, 1, 13), radius: 4, text: "Один встаёт на подъёмник. Второй тянет рычаг. Чтобы спустить площадку, дождитесь сброса рычага." },
    { position: at(98, 4, 13), radius: 3, text: "В яслях осталась кладка. Перенесите её вдвоём в гнездо за каменной стенкой." },
    { position: at(111, 4, 13), radius: 4, text: "Разойдитесь по двум плитам. Когда обе нажаты, сторож отступит." },
    { position: at(121, 4, 13), radius: 3, text: "Оба в кокон и удерживайте «действие»." },
  ],
}
