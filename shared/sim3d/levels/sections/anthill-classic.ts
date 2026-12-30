/**
 * Испытания «Муравейника» из первой версии и три участка Codex (подъёмник,
 * кладка, двойная защита — b6531a8). base — их прежняя абсолютная x.
 */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Air, Soil, Rock, Root, Slick, Water, Plank } = Material
const planks = (k: Kit, x0: number, x1: number) => ({ cells: k.cells(x0, 0, 12, x1, 0, 15), material: Plank })

export const garden: Section = {
  id: "garden",
  width: 17,
  goal: "Через стебли и террасы",
  entry: [3, 1, 13],
  build(k) {
    k.spawns([3, 1, 12], [3, 1, 15])
    k.air(1, 6, 16, 21, 1, 7)
    k.fill(8, 1, 6, 9, 3, 21, Soil)
    k.fill(13, 1, 10, 13, 4, 11, Root)
    k.crystal("stem", 13, 5, 10, true)
    k.decor("garden", 8, 1, 9)
    k.hint(6, 1, 13, 3, "Муравьи лазят по стеблям и прыгают на уступы. Рыть они не умеют.")
    k.story("Глава вторая · Муравейник", "Шесть ног, и мир стал огромным. Где-то в холме плачет оставленная кладка.", "wonder", 0, 6, [12, 3, 13])
  },
}

export const stream: Section = {
  id: "stream",
  width: 18,
  base: 17,
  goal: "Построить мост из двух листьев",
  entry: [19, 1, 13],
  build(k) {
    k.air(17, 8, 34, 19, 1, 6)
    k.fill(23, 0, 8, 26, 0, 19, Water)
    k.air(28, 2, 34, 7)
    k.item("leaf-1", 19, 1, 18, { look: "leaf" })
    k.item("leaf-2", 31, 1, 3, { look: "leaf" })
    k.socket("s1", 22, 1, 13, "leaf-1", planks(k, 23, 24))
    k.socket("s2", 27, 1, 13, "leaf-2", planks(k, 25, 26))
    k.hazard("water", 23, 8, 26, 19)
    k.crystal("pocket", 33, 1, 3)
    k.decor("garden", 24, 1, 8)
    k.hint(20, 1, 13, 4, "Положите лист у берега. Через остаток ручья пустой муравей перепрыгнет за вторым — а с листом не сможет.")
  },
}

export const branch: Section = {
  id: "branch",
  width: 18,
  base: 35,
  goal: "Донести ветку вдвоём до промоины",
  entry: [36, 1, 13],
  build(k) {
    k.air(35, 8, 52, 19, 1, 6)
    k.fill(45, 0, 8, 48, 0, 19, Water)
    k.item("log", 39, 1, 17, { heavy: true, look: "branch" })
    k.socket("s", 44, 1, 13, "log", planks(k, 45, 48))
    k.hazard("gully", 45, 8, 48, 19)
    k.enemy("beetle", [42, 1, 9], [42, 1, 12], { leash: 3 })
    k.decor("garden", 40, 1, 8)
    k.hint(39, 1, 15, 4, "Ветка тяжёлая: возьмитесь за неё оба и не расходитесь.")
  },
}

export const bark: Section = {
  id: "bark",
  width: 14,
  base: 53,
  goal: "Подняться по гладкой коре",
  entry: [54, 1, 13],
  build(k) {
    k.air(53, 9, 66, 18, 1, 7)
    k.fill(58, 1, 9, 66, 3, 18, Slick)
    // Восточный край шершавый: ушедший вперёд может вернуться за напарником.
    k.fill(66, 1, 9, 66, 3, 18, Soil)
    k.crystal("top", 62, 4, 17)
    k.decor("garden", 58, 1, 9)
    k.hint(56, 1, 13, 3, "По гладкой коре не залезть — только по напарнику.")
  },
}

export const nestGate: Section = {
  id: "gate",
  width: 16,
  base: 67,
  goal: "Открыть ворота муравейника",
  entry: [69, 1, 13],
  build(k) {
    k.air(67, 6, 82, 21, 1, 7)
    k.fill(78, 1, 6, 78, 7, 21, Rock)
    k.fill(78, 1, 13, 78, 3, 14, Air)
    const doorway = k.cells(78, 1, 13, 78, 3, 14)
    k.plate("heavy", 74, 1, 7, true)
    k.lever("latch", 81, 1, 11)
    k.gate("hold", doorway, ["heavy"], false)
    k.gate("open", doorway, ["latch"])
    k.block("pebble", [71, 1, 7], [1, 1, 2], 2, { limit: [68, 74], look: "stone" })
    k.enemy("beetle", [72, 1, 17], [76, 1, 17], { leash: 5 })
    k.decor("nest", 73, 1, 6)
    k.hint(72, 1, 9, 5, "Плита требует веса двоих… или камня, который толкают вдвоём.")
  },
}

export const lift: Section = {
  id: "lift",
  width: 12,
  base: 83,
  goal: "Включите подъёмник и поднимитесь к яслям",
  entry: [83, 1, 13],
  build(k) {
    k.air(83, 9, 94, 18, 1, 8)
    k.fill(95, 1, 7, 96, 3, 20, Slick)
    k.lever("call", 89, 1, 11, 6)
    k.mover("platform", { size: [3, 3, 4], from: [92, -2, 12], to: [92, 1, 12], speed: 1.1, any: ["call"], look: "leaf" })
    k.crystal("shaft", 90, 1, 10, true)
    k.hint(89, 1, 13, 4, "Один встаёт на подъёмник. Второй тянет рычаг. Чтобы спустить площадку, дождитесь сброса рычага.")
  },
}

export const brood: Section = {
  id: "brood",
  width: 13,
  base: 95,
  goal: "Перенесите кладку в защищённое гнездо",
  entry: [97, 4, 13],
  build(k) {
    k.fill(95, 1, 7, 107, 3, 20, Slick)
    k.air(95, 7, 106, 20, 4, 9)
    k.fill(107, 4, 13, 107, 6, 14, Air)
    k.fill(101, 4, 10, 104, 8, 11, Rock)
    k.fill(101, 4, 16, 104, 8, 17, Rock)
    k.item("eggs", 100, 4, 8, { heavy: true, look: "egg" })
    k.socket("cradle", 105, 4, 13, "eggs")
    k.gate("door", k.cells(107, 4, 13, 107, 6, 14), ["cradle"])
    k.enemy("beetle", [104, 4, 18], [104, 4, 15], { leash: 3, calmedBy: "cradle" })
    k.crystal("corner", 104, 4, 19, true)
    k.decor("nursery", 100, 4, 9)
    k.hint(98, 4, 13, 3, "В яслях осталась кладка. Перенесите её вдвоём в гнездо за каменной стенкой.")
    k.story("Ясли", "Кладка брошена у стены. Унести её можно только вдвоём.", "calm", 97, 100, [100, 4, 8])
  },
}

export const guard: Section = {
  id: "guard",
  width: 9,
  base: 108,
  goal: "Удержите обе плиты, чтобы закрыть путь жукам",
  entry: [109, 4, 13],
  build(k) {
    k.fill(108, 1, 7, 116, 3, 20, Slick)
    k.air(108, 7, 115, 20, 4, 9)
    k.fill(116, 4, 13, 116, 6, 14, Air)
    k.plate("south", 113, 4, 9)
    k.plate("north", 113, 4, 18)
    k.gate("door", k.cells(116, 4, 13, 116, 6, 14), ["south", "north"])
    k.enemy("beetle", [112, 4, 13], [112, 4, 15], { leash: 2, calmedBy: "door" })
    k.hint(111, 4, 13, 4, "Разойдитесь по двум плитам. Когда обе нажаты, сторож отступит.")
  },
}
