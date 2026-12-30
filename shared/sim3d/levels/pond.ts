/** Глава 3 «Болото» (лягушки): прыжки, вода, течения, язык и спасение. */
import { compose } from "./compose"
import { clutch, dragonflies, flood, island, ledge, lilies, lock, pike, river, shallows, spring, waterfall } from "./sections/pond"

export const pond = compose({ id: "pond", title: "Болото", form: "frog", nextForm: "fish", height: 14, depth: 24 }, [
  shallows,
  ledge,
  lilies,
  river,
  lock,
  dragonflies,
  island,
  waterfall,
  pike,
  clutch,
  flood,
  spring,
])
