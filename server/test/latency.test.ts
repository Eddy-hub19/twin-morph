/** Плохая сеть: настоящий сервер за TCP-прокси с задержкой, разбросом и обрывом. */
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { connect, createServer, type Socket as TcpSocket } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { io } from "../../node_modules/socket.io-client"
import { stepBody } from "../../shared/sim3d/controllers"
import { getLevel } from "../../shared/sim3d/levels"
import { SIM_DT } from "../../shared/sim3d/physics"
import { PROTOCOL_VERSION, type Join3DAck } from "../../shared/sim3d/protocol"
import type { InputFrame, MatchSnapshot, PlayerBody } from "../../shared/sim3d/types"
import { createLevelWorld } from "../../shared/sim3d/world"

const PORT = 4900 + (process.pid % 400)
const PROXY = PORT + 500
const DELAY_MS = 150
const JITTER_MS = 60
const directory = mkdtempSync(join(tmpdir(), "twin3d-lag-"))
let server: ReturnType<typeof spawn>
const links = new Set<TcpSocket>()

/** Пересылает байты с задержкой, сохраняя порядок (как TCP). */
function lag(from: TcpSocket, to: TcpSocket): void {
  let last = 0
  from.on("data", (chunk) => {
    const now = Date.now()
    last = Math.max(last, now + DELAY_MS + Math.random() * JITTER_MS)
    setTimeout(() => !to.destroyed && to.write(chunk), last - now)
  })
  from.on("close", () => setTimeout(() => to.destroy(), DELAY_MS))
  from.on("error", () => to.destroy())
}

const proxy = createServer((client) => {
  const upstream = connect(PORT, "127.0.0.1")
  links.add(client)
  lag(client, upstream)
  lag(upstream, client)
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

before(async () => {
  server = spawn("node", ["dist/server/src/main.js"], { env: { ...process.env, PORT: String(PORT), PROGRESS_DIR: directory }, stdio: "ignore" })
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false)) break
    await sleep(100)
  }
  await new Promise<void>((resolve) => proxy.listen(PROXY, resolve))
})

after(async () => {
  for (const link of links) link.destroy()
  proxy.close()
  await new Promise<void>((resolve) => {
    server.once("exit", () => resolve())
    server.kill("SIGTERM")
  })
  rmSync(directory, { recursive: true, force: true })
})

async function client(sessionId: string, roomCode?: string) {
  const socket = io(`http://127.0.0.1:${PROXY}/3d`, { transports: ["websocket"], forceNew: true, reconnection: false })
  const snapshots: MatchSnapshot[] = []
  const listeners: ((s: MatchSnapshot) => void)[] = []
  socket.on("snapshot", (s: MatchSnapshot) => {
    snapshots.push(s)
    for (const listener of listeners) listener(s)
  })
  await new Promise<void>((resolve) => socket.on("connect", () => resolve()))
  const ack: Join3DAck = await socket.emitWithAck("join", { protocol: PROTOCOL_VERSION, sessionId, roomCode })
  assert.ok(ack.ok, JSON.stringify(ack))
  return { socket, ack, snapshots, listeners, latest: () => snapshots[snapshots.length - 1] }
}

test("задержка 300 мс туда-обратно: ввод не теряется, prediction сходится, обрыв переживается", async () => {
  const a = await client("lag-a")
  const b = await client("lag-b", a.ack.roomCode)
  const world = createLevelWorld(getLevel(a.ack.levelId), a.ack.seed)
  const id = a.ack.playerId

  // Клиентская сторона как в GameClient: переигрываем неподтверждённое поверх сервера.
  const pending: InputFrame[] = []
  let predicted: PlayerBody = { ...a.ack.snapshot.players.find((p) => p.id === id)! }
  let worst = 0
  a.listeners.push((snapshot) => {
    world.apply(snapshot.cells)
    const me = snapshot.players.find((p) => p.id === id)!
    while (pending.length && pending[0].seq <= me.ackSeq) pending.shift()
    const body: PlayerBody = { ...me }
    for (const frame of pending) stepBody(body, frame, { world, solids: [], supports: [] })
    worst = Math.max(worst, Math.hypot(body.x - predicted.x, body.z - predicted.z))
    predicted = body
  })

  for (let seq = 1; seq <= 180; seq++) {
    // Идём по стартовой пещере кругами: без рытья, чтобы мерить именно сеть.
    const angle = seq / 25
    const frame = { seq, mx: Math.cos(angle), my: 0, mz: Math.sin(angle), buttons: 0 }
    pending.push(frame)
    stepBody(predicted, frame, { world, solids: [], supports: [] })
    a.socket.emit("input", [frame])
    await sleep(SIM_DT * 1000)
  }
  await sleep(1200)

  const me = a.latest().players.find((p) => p.id === id)!
  const seen = b.latest().players.find((p) => p.id === id)!
  assert.equal(me.ackSeq, 180, "все кадры приняты")
  assert.ok(Math.hypot(me.x - seen.x, me.z - seen.z) < 0.01, "напарник видит то же")
  assert.ok(Math.hypot(me.x - predicted.x, me.z - predicted.z) < 0.01, "prediction сошёлся")
  console.log(`# наибольшая поправка prediction при лаге: ${worst.toFixed(3)} клетки`)
  assert.ok(worst < 0.5, `рывки ${worst}`)

  // Обрыв сети у обоих и возвращение.
  for (const link of links) link.destroy()
  links.clear()
  await sleep(800)
  const a2 = await client("lag-a", a.ack.roomCode)
  const b2 = await client("lag-b", a.ack.roomCode)
  assert.equal(a2.ack.playerId, id, "тот же персонаж")
  const back = a2.ack.snapshot.players.find((p) => p.id === id)!
  assert.ok(Math.hypot(back.x - me.x, back.z - me.z) < 0.5, "на том же месте")
  a2.socket.disconnect()
  b2.socket.disconnect()
})
