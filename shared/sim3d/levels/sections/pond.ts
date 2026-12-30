/**
 * Испытания «Болота» (лягушки). Берег — твёрдый грунт высотой до y=3, вода
 * занимает y 1–2. Шлюз, остров и исток пришли из версии Codex (5a5afcb).
 */
import { Material } from "../../voxel"
import type { Section, Kit } from "../compose"

const { Air, Soil, Rock, Root, Slick, Water, Plank } = Material

/** Комната с берегом; локальные x 1..w-2 плюс проёмы в торцах. */
const marsh = (k: Kit, x0: number, x1: number, z0 = 4, z1 = 19) => {
  k.air(x0, z0, x1, z1, 1, 12)
  k.fill(x0, 1, z0, x1, 2, z1, Soil)
}
const door = (k: Kit, x: number) => {
  k.fill(x, 1, 10, x, 2, 13, Soil)
  k.air(x, 10, x, 13, 3, 8)
}
const pool = (k: Kit, x0: number, x1: number, z0 = 4, z1 = 19) => k.water(x0, 1, z0, x1, 2, z1)

export const shallows: Section = {
  id: "shallows",
  width: 22,
  goal: "Переплыть первую заводь",
  entry: [3, 3, 11],
  build(k) {
    k.spawns([3, 3, 9], [3, 3, 13])
    marsh(k, 1, 21)
    pool(k, 12, 17)
    k.crystal("bed", 15, 1, 17, true)
    k.decor("reeds", 10, 3, 17)
    k.decor("willow", 6, 3, 6)
    k.hint(5, 3, 11, 3, "Лягушки прыгают высоко и плавают. Вниз — кнопка спуска, вверх — прыжок.")
    k.story("Глава третья · Болото", "Дождь кончился. Вода пахнет домом — но дом где-то дальше, за истоком.", "wonder", 0, 6, [15, 3, 11])
  },
}

export const ledge: Section = {
  id: "ledge",
  width: 21,
  base: 22,
  goal: "Взобраться на уступ: прыжок и язык напарника",
  entry: [23, 3, 11],
  build(k) {
    marsh(k, 22, 42, 6, 17)
    k.fill(28, 3, 6, 36, 6, 17, Slick)
    // Ступень с востока — дорога назад за напарником.
    k.fill(37, 3, 6, 38, 4, 17, Soil)
    k.block("log", [26, 3, 11], [1, 1, 2], 1, { limit: [24, 27], look: "log" })
    k.crystal("top", 32, 7, 7)
    k.hint(24, 3, 11, 4, "Один запрыгивает с бревна и языком (способность) подтягивает напарника.")
  },
}

export const lilies: Section = {
  id: "lilies",
  width: 30,
  goal: "По кувшинкам через чёрную воду",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 29, 6, 17)
    door(k, 29)
    pool(k, 5, 24, 6, 17)
    k.hazard("black", 5, 6, 24, 17, 2.6)
    for (const [name, x] of [["p1", 6], ["p2", 10], ["p4", 18], ["p5", 22]] as const)
      k.crumble(name, k.cells(x, 2, 10, x + 1, 2, 13), 1.3, 3, { material: Plank, look: "lilypad" })
    // Средняя кувшинка всплывает, только пока напарник стоит на корне.
    k.mover("rise", { size: [2, 1, 4], from: [14, 0, 10], to: [14, 2, 10], speed: 3, any: ["near", "far"], look: "lilypad" })
    k.plate("near", 3, 3, 15)
    k.plate("far", 27, 3, 15)
    k.crystal("edge", 27, 3, 7, true)
    k.decor("lilies", 15, 3, 7)
    k.hint(3, 3, 12, 4, "Кувшинки тонут — не задерживайтесь. Средняя всплывает, пока кто-то держит корень на берегу.")
  },
}

export const river: Section = {
  id: "river",
  width: 30,
  goal: "Переправиться через стремнину: остановите течение языком",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 29, 3, 21)
    door(k, 29)
    pool(k, 5, 24, 3, 21)
    k.current("rapids", [5, 1, 3], [24, 4, 21], [0, 0, 4.4], ["sluice", "stop"])
    k.hazard("falls", 5, 20, 24, 21, 3)
    // Рычаг на островке достаётся языком с берега и быстро возвращается.
    k.fill(9, 1, 5, 9, 2, 5, Root)
    k.lever("sluice", 9, 3, 5, 9)
    k.lever("stop", 27, 3, 8)
    k.fill(15, 1, 15, 15, 2, 15, Root)
    k.anchor("stump", 15, 3, 15)
    k.crystal("stump", 15, 3, 15, true)
    k.hint(3, 3, 9, 4, "Поток сильнее лягушки. Языком дёрните рычаг на островке — пока вода стоит, напарник переплывает.")
    k.story("Стремнина", "Вода ревёт и тянет к водопаду.", "danger", 1, 4, [15, 3, 20])
  },
}

export const lock: Section = {
  id: "lock",
  width: 21,
  base: 43,
  goal: "Откройте шлюз с двух берегов",
  entry: [44, 3, 11],
  build(k) {
    marsh(k, 43, 63, 6, 17)
    door(k, 43)
    pool(k, 49, 58, 6, 17)
    k.fill(63, 3, 6, 63, 10, 17, Rock)
    k.fill(63, 3, 10, 63, 6, 13, Air)
    k.lever("near", 47, 3, 8)
    k.plate("far", 60, 3, 15)
    k.gate("door", k.cells(63, 3, 10, 63, 6, 13), ["near", "far"])
    k.crystal("bed", 55, 1, 14, true)
    k.decor("reeds", 46, 3, 16)
    k.hint(45, 3, 11, 4, "Рычаг на ближнем берегу и плита на дальнем открывают шлюз.")
  },
}

export const dragonflies: Section = {
  id: "dragonflies",
  width: 28,
  goal: "Стрекозы: оглушите языком, пока напарник тянет рычаг",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 27, 4, 19)
    for (const [x, z] of [[8, 8], [8, 15], [17, 11]]) k.fill(x, 3, z, x + 1, 5, z + 1, Root)
    k.lever("north", 22, 3, 6)
    k.lever("south", 22, 3, 17)
    k.enemy("n", [19, 3, 6], [25, 3, 6], { kind: "dragonfly", leash: 5, calmedBy: "door" })
    k.enemy("s", [25, 3, 17], [19, 3, 17], { kind: "dragonfly", leash: 5, calmedBy: "door" })
    k.gate("door", k.cells(27, 3, 10, 27, 8, 13), ["north", "south"])
    door(k, 27)
    k.crystal("stalk", 17, 6, 11, true)
    k.decor("reeds", 13, 3, 5)
    k.hint(4, 3, 11, 5, "Язык оглушает стрекозу на несколько секунд. Прикрывайте друг друга.")
    k.story("Стрекозиный луг", "Воздух звенит. Здесь лягушек не любят.", "danger", 1, 5, [18, 4, 11])
  },
}

export const island: Section = {
  id: "island",
  width: 21,
  base: 64,
  goal: "Обойдите сторожа и запустите переправу",
  entry: [65, 3, 11],
  build(k) {
    marsh(k, 64, 84, 6, 17)
    door(k, 64)
    k.fill(68, 3, 9, 72, 6, 14, Slick)
    pool(k, 74, 79, 6, 17)
    k.lever("raft", 73, 3, 16)
    k.mover("deck", { size: [3, 1, 3], from: [74, 2, 10], to: [77, 2, 10], speed: 1.6, any: ["raft"], look: "log" })
    k.enemy("guard", [70, 3, 7], [73, 3, 7], { leash: 4, calmedBy: "raft" })
    k.crystal("crown", 71, 7, 11)
    k.hint(66, 3, 11, 3, "Сторож охраняет северный проход. Замрите или обойдите остров с юга.")
  },
}

export const waterfall: Section = {
  id: "waterfall",
  width: 20,
  goal: "Вверх по водопаду: язык на корягу, потом за напарником",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 19, 6, 17)
    door(k, 19)
    k.fill(8, 3, 6, 13, 7, 17, Slick)
    // Дорога назад: ступени с восточной стороны.
    k.fill(14, 3, 6, 14, 5, 17, Soil)
    k.anchor("snag", 8, 9, 11)
    k.crystal("spray", 11, 8, 16, true)
    k.decor("willow", 12, 8, 7)
    k.hint(5, 3, 11, 3, "Посмотрите на корягу наверху и выстрелите языком — подтянетесь. Напарника поднимите так же.")
    k.story("Водопад", "Исток — там, наверху.", "wonder", 1, 4, [8, 9, 11])
  },
}

export const pike: Section = {
  id: "pike",
  width: 28,
  goal: "Щучье озеро: нажмите обе плиты на дне",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 27, 4, 19)
    pool(k, 5, 22)
    k.plate("north", 13, 1, 6)
    k.plate("south", 13, 1, 17)
    k.fill(12, 1, 11, 14, 2, 12, Root)
    k.enemy("hunter", [8, 1, 11], [20, 1, 11], { kind: "pike", leash: 7, calmedBy: "door" })
    k.gate("door", k.cells(27, 3, 10, 27, 8, 13), ["north", "south"])
    door(k, 27)
    k.crystal("deep", 20, 1, 18, true)
    k.decor("lilies", 9, 3, 5)
    k.hint(3, 3, 11, 4, "Щуку языком не пронять. Замерший на дне ей неинтересен.")
    k.story("Щучье озеро", "Тень под водой больше вас обоих.", "danger", 1, 4, [13, 2, 11])
  },
}

export const clutch: Section = {
  id: "clutch",
  width: 28,
  goal: "Перенесите икру вдвоём в тихую заводь",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 27, 6, 17)
    door(k, 27)
    pool(k, 8, 17, 6, 17)
    k.item("spawn", 4, 3, 7, { heavy: true, look: "egg" })
    k.socket("nest", 21, 3, 11, "spawn")
    k.gate("door", k.cells(27, 3, 10, 27, 8, 13), ["nest"])
    k.crystal("under", 12, 1, 7, true)
    k.decor("nursery", 23, 3, 15)
    k.hint(4, 3, 9, 4, "Икру поднимут только двое. Плывите рядом — разойдётесь, уроните.")
    k.story("Чужие дети", "Икра сохнет на солнце. До воды ей не добраться.", "calm", 1, 4, [4, 3, 7])
  },
}

export const flood: Section = {
  id: "flood",
  width: 44,
  goal: "Паводок! Уходите по корягам и тяните друг друга",
  entry: [1, 3, 11],
  build(k) {
    door(k, 0)
    marsh(k, 1, 42, 7, 16)
    for (const x of [8, 17]) k.fill(x, 3, 7, x + 1, 4, 16, Root)
    // Провалы, затянутые тиной.
    for (const x of [12, 24]) {
      k.fill(x, -1, 7, x + 2, 2, 16, Air)
      k.hazard(`gap-${x}`, x, 7, x + 2, 16, 1.5)
    }
    k.fill(30, 3, 7, 33, 7, 16, Slick)
    k.anchor("snag", 30, 9, 11)
    k.chase("wave", "x", [5, 1, 7], [38, 12, 16], 1, 37, 0.65)
    door(k, 43)
    k.crystal("high", 31, 8, 15, true)
    k.story("Паводок", "Вода из всех проток сразу. Вперёд — и не бросайте друг друга!", "danger", 4, 8)
  },
}

export const spring: Section = {
  id: "spring",
  width: 28,
  base: 75,
  goal: "Исток: плиты и два замка через воду — разом",
  entry: [76, 3, 11],
  build(k) {
    marsh(k, 75, 101, 6, 17)
    door(k, 75)
    pool(k, 85, 88, 6, 17)
    k.plate("south", 81, 3, 9)
    k.plate("north", 81, 3, 14)
    k.fill(84, 3, 6, 84, 10, 17, Rock)
    k.fill(84, 3, 10, 84, 6, 13, Air)
    k.gate("plates", k.cells(84, 3, 10, 84, 6, 13), ["south", "north"])
    // Замки за водой достаются только языком и отщёлкиваются.
    for (const [name, z] of [["left", 7], ["right", 16]] as const) {
      k.fill(92, 3, z, 92, 3, z, Root)
      k.lever(name, 92, 4, z, 3)
    }
    k.fill(95, 3, 6, 95, 10, 17, Rock)
    k.fill(95, 3, 10, 95, 6, 13, Air)
    k.gate("heart", k.cells(95, 3, 10, 95, 6, 13), ["left", "right"])
    k.cocoon(98, 3, 11, ["heart"])
    k.crystal("source", 100, 3, 7, true)
    k.decor("willow", 97, 3, 15)
    k.hint(77, 3, 11, 3, "Разойдитесь по двум плитам.")
    k.hint(89, 3, 11, 4, "Два замка за водой. Цельтесь языком каждый в свой — и стреляйте одновременно.")
    k.story("Исток", "Здесь вода рождается заново. Пора и вам.", "wonder", 85, 89, [98, 4, 11])
  },
}
