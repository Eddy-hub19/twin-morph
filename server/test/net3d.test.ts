/** Два настоящих Socket.IO-клиента против настоящего сервера. */
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
// socket.io-client стоит в корневом package.json (его использует Next).
import { io } from "../../node_modules/socket.io-client"
import { stepBody } from "../../shared/sim3d/controllers"
import { getLevel } from "../../shared/sim3d/levels"
import { SIM_DT } from "../../shared/sim3d/physics"
import { PROTOCOL_VERSION, type Join3DAck } from "../../shared/sim3d/protocol"
import type { InputFrame, MatchSnapshot, PlayerBody } from "../../shared/sim3d/types"
import { createLevelWorld } from "../../shared/sim3d/world"


const PORT = 4100 + (process.pid % 800)
const directory = mkdtempSync(join(tmpdir(), "twin3d-"))
let server: ReturnType<typeof spawn>

async function startServer(): Promise<void> {
  server = spawn("node", ["dist/server/src/main.js"], {
    env: { ...process.env, PORT: String(PORT), PROGRESS_DIR: directory, DEV_TOOLS_KEY: "net-test-dev-key" },
    stdio: "ignore",
  })
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false)) return
    await sleep(100)
  }
  throw new Error("сервер не поднялся")
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const stopServer = () =>
  new Promise<void>((resolve) => {
    server.once("exit", () => resolve())
    server.kill("SIGTERM")
  })

before(startServer)
after(async () => {
  await stopServer()
  rmSync(directory, { recursive: true, force: true })
})

async function client(sessionId: string, roomCode?: string) {
  const socket = io(`http://127.0.0.1:${PORT}/3d`, { transports: ["websocket"], forceNew: true })
  const snapshots: MatchSnapshot[] = []
  socket.on("snapshot", (s: MatchSnapshot) => snapshots.push(s))
  await new Promise<void>((resolve) => socket.on("connect", () => resolve()))
  const ack: Join3DAck = await socket.emitWithAck("join", { protocol: PROTOCOL_VERSION, sessionId, roomCode })
  return { socket, ack, snapshots, latest: () => snapshots[snapshots.length - 1] }
}

/** Шлёт кадры в реальном темпе и возвращает их. */
async function drive(socket: ReturnType<typeof io>, from: number, count: number, patch: Partial<InputFrame>) {
  const frames: InputFrame[] = []
  for (let i = 0; i < count; i++) {
    const frame = { seq: from + i, mx: 0, my: 0, mz: 0, buttons: 0, ...patch }
    frames.push(frame)
    socket.emit("input", [frame])
    await sleep(SIM_DT * 1000)
  }
  return frames
}

test("вход, синхронизация мира, prediction, реконнект и рестарт сервера", async () => {
  const a = await client("session-a")
  assert.ok(a.ack.ok)
  const b = await client("session-b", a.ack.roomCode)
  assert.ok(b.ack.ok)
  assert.equal(b.ack.seed, a.ack.seed)

  const third = await client("session-c", a.ack.roomCode)
  assert.equal(third.ack.ok, false, "третьего не пускаем")
  third.socket.disconnect()

  // Мир клиента: генерация по seed + клетки из снапшотов.
  const world = createLevelWorld(getLevel(b.ack.levelId), b.ack.seed)
  world.apply(b.ack.cells)
  const hashBefore = world.hash
  const start = b.ack.snapshot.players.find((p) => p.id === (b.ack.ok ? b.ack.playerId : ""))!

  // A роет на восток, пока не прогрызёт перемычку стартовой пещеры.
  const playerId = a.ack.playerId
  const frames = await drive(a.socket, 1, 150, { mx: 1, buttons: 1 })
  // Wait for the input acknowledgement, not a fixed number of scheduler ticks.
  for (let i = 0; i < 100 && !b.latest()?.players.some((p) => p.id === playerId && p.ackSeq === frames.length); i++) {
    await sleep(50)
  }
  for (const snapshot of b.snapshots) world.apply(snapshot.cells)
  assert.notEqual(world.hash, hashBefore, "B увидел прорытое")
  assert.equal(world.hash, b.latest().worldHash, "миры совпадают")

  // Prediction: переигровка тех же кадров на клиенте даёт позицию сервера.
  const me = b.latest().players.find((p) => p.id !== start.id)!
  assert.equal(me.ackSeq, frames.length)
  const initial = a.ack.snapshot.players.find((p) => p.id === me.id)!
  const predicted: PlayerBody = { ...initial }
  const replay = createLevelWorld(getLevel(a.ack.levelId), a.ack.seed)
  for (const frame of frames) stepBody(predicted, frame, { world: replay, solids: [], supports: [] })
  assert.ok(me.x > initial.x + 3, "A продвинулся")

  // Реконнект тем же sessionId: то же место, тот же мир.
  a.socket.disconnect()
  await sleep(300)
  assert.equal(b.latest().players.find((p) => p.id === me.id)!.connected, false)
  const again = await client("session-a", a.ack.roomCode)
  assert.ok(again.ack.ok)
  assert.equal(again.ack.playerId, me.id)
  const restored = createLevelWorld(getLevel(again.ack.levelId), again.ack.seed)
  restored.apply(again.ack.cells)
  assert.equal(restored.hash, world.hash)

  // Полный рестарт сервера: прогресс берётся с диска по коду комнаты.
  again.socket.disconnect()
  b.socket.disconnect()
  await stopServer()
  await startServer()
  const later = await client("session-a", a.ack.roomCode)
  assert.ok(later.ack.ok, JSON.stringify(later.ack))
  assert.equal(later.ack.seed, a.ack.seed)
  const loaded = createLevelWorld(getLevel(later.ack.levelId), later.ack.seed)
  loaded.apply(later.ack.cells)
  // Сохранение делается на контрольных точках и при выходе всех игроков.
  assert.equal(loaded.hash, world.hash)
  later.socket.disconnect()
})

test("инструменты разработчика по сети: без ключа отказ, с ключом переход и reload обоим", async () => {
  const a = await client("dev-a")
  assert.ok(a.ack.ok)
  const b = await client("dev-b", a.ack.roomCode)
  let reloads = 0
  b.socket.on("reload", () => reloads++)
  const command = { type: "warp", levelId: "tide", checkpointId: "cp.basin" }
  const refused = await a.socket.emitWithAck("dev", { key: "guess", command })
  assert.equal(refused.ok, false)
  await sleep(200)
  assert.equal(a.latest().levelId, "roots")
  assert.ok((await a.socket.emitWithAck("dev", { key: "net-test-dev-key", command })).ok)
  await sleep(300)
  assert.equal(reloads, 1)
  const resync = await b.socket.emitWithAck("resync")
  assert.ok(resync.ok)
  assert.equal(resync.levelId, "tide")
  const spot = getLevel("tide").checkpoints.find((c) => c.id === "cp.basin")!.position
  for (const player of resync.snapshot.players) assert.ok(Math.abs(player.x - spot.x) < 1.5, `игрок у контрольной точки: ${player.x}`)
  a.socket.disconnect()
  b.socket.disconnect()
})
