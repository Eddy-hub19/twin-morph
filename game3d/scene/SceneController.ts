/** Связывает GameView с объектами three.js: камера, актёры, объекты, эффекты. */
import * as T from "three"
import { createCocoon } from "@/visual/creatures/cocoon"
import type { GameEvent, Vec3 } from "@/shared/sim3d/types"
import type { CameraRig, GameView, RenderFrame, RenderPlayer } from "../contracts/visual"
import { createActor, createEnemy, disposeTree, PLAYER_COLORS, type Actor } from "./actors"
import { createEffects } from "./effects"
import { createCarryable, createLevelProps, createRubble, createSolid } from "./props"
import { createTerrain, PALETTES } from "./terrain"

export function createSceneController(view: GameView) {
  const { level } = view
  const palette = PALETTES[level.id] ?? PALETTES.roots
  const root = new T.Group()
  const terrain = createTerrain(view, palette)
  const props = createLevelProps(level)
  const effects = createEffects()
  const rubble = createRubble()
  rubble.visible = false
  const sun = new T.DirectionalLight(0xffdcae, 2.1)
  root.add(terrain.root, props.root, effects.root, rubble, new T.HemisphereLight(palette.sky, palette.ground, 1.5), sun, sun.target)

  const cocoon = createCocoon()
  cocoon.root.position.set(level.cocoon.position.x, level.cocoon.position.y, level.cocoon.position.z)
  cocoon.root.scale.setScalar(1.3)
  root.add(cocoon.root)
  /** Коконы вокруг самих игроков — только во время превращения. */
  const shells = [createCocoon(), createCocoon()]
  shells.forEach((shell) => {
    shell.root.visible = false
    root.add(shell.root)
  })

  const actors = new Map<0 | 1, Actor>()
  const enemies = new Map(level.enemies.map((e) => [e.id, createEnemy()]))
  enemies.forEach((e) => root.add(e.root))
  const carryables = new Map(level.carryables.map((c) => [c.id, createCarryable(c.id)]))
  carryables.forEach((c) => root.add(c))
  const solids = new Map<string, T.Group>()
  const braceRings = [0, 1].map((slot) => {
    const ring = new T.Mesh(new T.TorusGeometry(0.55, 0.05, 6, 24).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: PLAYER_COLORS[slot] }))
    ring.visible = false
    root.add(ring)
    return ring
  })

  let frame: RenderFrame | null = null
  let time = 0
  const focus = new T.Vector3(level.spawns[0].x, level.spawns[0].y, level.spawns[0].z)
  const goal = new T.Vector3()
  let focused = false

  const cellCenter = (index: number): Vec3 => {
    const { x, z } = level.size
    return { x: (index % x) + 0.5, y: Math.floor(index / (x * z)) + 0.5, z: (Math.floor(index / x) % z) + 0.5 }
  }
  const playerById = (id: string) => frame?.players.find((p) => p.id === id)
  const sparkle = (p: Vec3 | undefined, tint: number, amount: number, speed?: number) => {
    if (p) effects.burst(p.x, p.y + 0.3, p.z, tint, amount, speed)
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case "digHit": return sparkle(cellCenter(event.cell), palette.soil, 4)
      case "cellDestroyed": return sparkle(cellCenter(event.cell), palette.soil, 14)
      case "crystal": return sparkle(level.crystals.find((c) => c.id === event.crystalId)?.position, 0x8dfbff, 30, 3)
      case "checkpoint": return sparkle(level.checkpoints.find((c) => c.id === event.checkpointId)?.position, 0xb9a8ff, 36, 3)
      case "downed": return sparkle(playerById(event.playerId), 0xff4d4d, 20)
      case "revived": return sparkle(playerById(event.playerId), 0x9dff9d, 24)
      case "respawned": return sparkle(playerById(event.playerId), 0xffffff, 18)
      case "socketFilled": return sparkle(level.sockets.find((s) => s.id === event.socketId)?.position, 0xd8ff6a, 50, 3)
      case "lever": return sparkle(level.levers.find((l) => l.id === event.leverId)?.position, 0xffc86a, 16)
      case "crumble": return level.crumbles.find((c) => c.id === event.groupId)?.cells.forEach((c) => sparkle(c, palette.soil, 5))
      case "tongue": {
        const player = playerById(event.playerId)
        if (player) effects.showTongue(new T.Vector3(player.x, player.y + 0.4, player.z), new T.Vector3(event.x, event.y + 0.3, event.z))
        return
      }
      case "emote": return sparkle(playerById(event.playerId), 0xfff1a8, 12, 3)
    }
  }
  const unsubscribe = view.onEvent(onEvent)

  function updatePlayers(players: RenderPlayer[], dt: number, morph: number): void {
    for (const slot of [0, 1] as const) {
      const player = players.find((p) => p.slot === slot)
      let actor = actors.get(slot)
      // Вторая половина сцены превращения уже показывает новую форму.
      const form = player && morph > 0.55 ? level.nextForm : player?.form
      if (actor && actor.form !== form) {
        root.remove(actor.root)
        actor.dispose()
        actors.delete(slot)
        actor = undefined
      }
      const shell = shells[slot]
      shell.root.visible = player !== undefined && morph > 0.05 && morph < 0.75
      braceRings[slot].visible = player?.bracing === true
      if (!player || !form) continue
      if (!actor) {
        actor = createActor(form, slot)
        actors.set(slot, actor)
        root.add(actor.root)
      }
      actor.root.position.set(player.x, player.y + (morph > 0 ? Math.sin(morph * Math.PI) * 0.6 : 0), player.z)
      actor.root.rotation.y = player.yaw
      actor.root.visible = !shell.root.visible || morph > 0.55
      actor.update(player, time, dt, morph)
      braceRings[slot].position.set(player.x, player.y + 0.95 + Math.sin(time * 4) * 0.05, player.z)
      if (shell.root.visible) {
        shell.root.position.copy(actor.root.position)
        shell.update(Math.min(1, morph * 1.8), time, dt)
      }
      if (morph > 0 && Math.random() < dt * 30) effects.burst(player.x, player.y + 0.4, player.z, PLAYER_COLORS[slot], 3, 3)
    }
  }

  function update(camera: T.Camera, rig: CameraRig, delta: number): void {
    const dt = Math.min(0.05, delta)
    time += dt
    frame = view.frame()
    const me = frame.players.find((p) => p.isLocal)
    if (!me) return
    const { objects } = frame
    const morph = frame.phase === "morph" ? objects.morphProgress : 0
    const partner = frame.players.find((p) => !p.isLocal)

    goal.set(me.x, me.y, me.z)
    // Рядом с напарником и на превращении камера держит обоих.
    if (partner && (morph > 0 || Math.hypot(partner.x - me.x, partner.z - me.z) < 7))
      goal.lerp(new T.Vector3(partner.x, partner.y, partner.z), morph > 0 ? 0.5 : 0.3)
    if (!focused) focus.copy(goal)
    focused = true
    focus.lerp(goal, 1 - Math.exp(-dt * 7))

    const yaw = rig.getYaw()
    const orbit = yaw + morph * Math.PI * 1.2
    const back = 5.2 - Math.sin(morph * Math.PI) * 2.2
    const height = 8.6 - Math.sin(morph * Math.PI) * 5.5
    camera.position.set(focus.x - Math.sin(orbit) * back, focus.y + height, focus.z - Math.cos(orbit) * back)
    camera.lookAt(focus.x, focus.y + 0.3, focus.z)
    sun.position.set(focus.x + 4, focus.y + 10, focus.z + 3)
    sun.target.position.copy(focus)

    terrain.rebuild(me.x, Math.floor(me.y + 0.01), me.z, Math.sin(yaw), Math.cos(yaw))
    updatePlayers(frame.players, dt, morph)

    for (const enemy of frame.enemies) {
      const actor = enemies.get(enemy.id)
      if (!actor) continue
      actor.root.position.set(enemy.x, enemy.y, enemy.z)
      actor.root.rotation.y = enemy.yaw
      const asleep = level.enemies.some((e) => e.id === enemy.id && e.calmedBy && objects.latched.includes(e.calmedBy))
      actor.model.update({ state: asleep ? "idle" : "move", speed: enemy.alert ? 1 : 0.4 }, time, dt)
    }
    for (const item of frame.carryables) {
      const object = carryables.get(item.id)
      if (!object) continue
      object.position.set(item.x, item.y + 0.2, item.z)
      object.rotation.y = item.helperId ? Math.atan2(partner ? partner.x - me.x : 0, partner ? partner.z - me.z : 1) : 0
    }
    for (const solid of frame.solids) {
      let object = solids.get(solid.id)
      if (!object) {
        object = createSolid(level, solid)
        solids.set(solid.id, object)
        root.add(object)
      }
      object.position.set(solid.x, solid.y, solid.z)
    }

    const get = (id: string) => props.byId.get(id)
    for (const plate of level.plates) {
      const object = get(plate.id)
      if (object) object.position.y = plate.position.y + (objects.pressedPlates.includes(plate.id) ? 0.01 : 0.09)
    }
    for (const lever of level.levers) {
      const arm = get(`${lever.id}:arm`)
      if (arm) arm.rotation.z += ((objects.latched.includes(lever.id) ? -0.85 : 0.85) - arm.rotation.z) * Math.min(1, dt * 10)
    }
    for (const crystal of level.crystals) {
      const object = get(crystal.id)
      if (!object) continue
      object.visible = !objects.collectedCrystals.includes(crystal.id)
      object.rotation.y = time * 2
      object.position.y = crystal.position.y + 0.45 + Math.sin(time * 3) * 0.08
    }
    for (const checkpoint of level.checkpoints) get(checkpoint.id)?.scale.setScalar(objects.checkpointId === checkpoint.id ? 1.15 + Math.sin(time * 4) * 0.08 : 1)

    cocoon.root.visible = morph === 0
    const awake = level.cocoon.requires.every((id) => objects.latched.includes(id))
    cocoon.update(awake ? Math.max(0.15, objects.cocoonProgress) : 0, time, dt)

    rubble.visible = objects.chaseX !== null
    if (objects.chaseX !== null) {
      rubble.position.set(objects.chaseX, 0, 0)
      if (Math.random() < dt * 25) effects.burst(objects.chaseX + 0.4, 1 + Math.random() * 2, 14 + Math.random() * 4, 0xa07060, 4)
      camera.position.x += Math.sin(time * 41) * 0.04
      camera.position.y += Math.sin(time * 57) * 0.05
    }
    effects.update(dt)
  }

  return {
    root,
    background: palette.background,
    fog: palette.fog,
    update,
    dispose() {
      unsubscribe()
      actors.forEach((a) => a.dispose())
      enemies.forEach((e) => e.model.dispose())
      cocoon.dispose()
      shells.forEach((s) => s.dispose())
      root.clear()
      for (const part of [terrain.root, props.root, effects.root, rubble, ...carryables.values(), ...solids.values(), ...braceRings]) disposeTree(part)
    },
  }
}
