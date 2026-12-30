/** Глава 5 «Прилив» (крабы) — начало: четыре испытания. */
import { compose } from "./compose"
import { basin, beach, lagoon, rockfall } from "./sections/tide"

export const tide = compose({ id: "tide", title: "Прилив", form: "crab", nextForm: "spider", height: 11, depth: 24 }, [
  beach,
  basin,
  rockfall,
  lagoon,
])
