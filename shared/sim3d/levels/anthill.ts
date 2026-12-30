/** Глава 2 «Муравейник» (муравьи): строить, носить вдвоём, лазить и спасаться. */
import { compose } from "./compose"
import { bark, branch, brood, garden, guard, lift, nestGate, stream } from "./sections/anthill-classic"
import { chasm, chimney, collapse, granary, moult, tunnels } from "./sections/anthill-new"

export const anthill = compose({ id: "anthill", title: "Муравейник", form: "ant", nextForm: "frog", height: 18, depth: 28 }, [
  garden,
  stream,
  branch,
  bark,
  nestGate,
  lift,
  brood,
  guard,
  tunnels,
  chasm,
  granary,
  collapse,
  chimney,
  moult,
])
