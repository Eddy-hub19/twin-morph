/** Десять глав кампании. Уровни подключаются добавлением в levels/index.ts. */
import type { Form } from "./types"

export interface Chapter {
  form: Form
  title: string
  levelId: string | null
  status: "playable" | "prototype" | "planned"
}

export const CAMPAIGN: Chapter[] = [
  { form: "worm", title: "Корни", levelId: "roots", status: "playable" },
  { form: "ant", title: "Муравейник", levelId: "anthill", status: "playable" },
  { form: "frog", title: "Болото", levelId: "pond", status: "playable" },
  { form: "fish", title: "Глубина", levelId: "deep", status: "playable" },
  { form: "crab", title: "Прилив", levelId: "tide", status: "prototype" },
  { form: "spider", title: "Нити", levelId: null, status: "planned" },
  { form: "beetle", title: "Панцирь", levelId: null, status: "planned" },
  { form: "lizard", title: "Скалы", levelId: null, status: "planned" },
  { form: "firefly", title: "Огни", levelId: null, status: "planned" },
  { form: "butterfly", title: "Домой", levelId: null, status: "planned" },
]
