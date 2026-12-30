"use client"

/**
 * Панель разработчика (?dev=1). Сама по себе прав не даёт: каждую команду
 * сервер проверяет по DEV_TOOLS_KEY. Ключ живёт только в sessionStorage.
 */
import { useFrame, useThree } from "@react-three/fiber"
import { useEffect, useState } from "react"
import { LEVELS } from "@/shared/sim3d/levels"
import type { DevCommand } from "@/shared/sim3d/protocol"
import type { GameClient } from "../net/GameClient"

const KEY = "twin-morph-3d.devKey"

export const devRequested = (): boolean => new URLSearchParams(window.location.search).get("dev") === "1"

/** Внутри Canvas: счётчики кадров и ресурсов GPU. */
export function DevProbe({ client }: { client: GameClient }) {
  const gl = useThree((state) => state.gl)
  useFrame(() => client.countFrame(gl.info))
  return null
}

export function DevPanel({ client }: { client: GameClient }) {
  const [key, setKey] = useState(() => window.sessionStorage.getItem(KEY) ?? "")
  const [allowed, setAllowed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [levelId, setLevelId] = useState(LEVELS[0].id)
  const [checkpointId, setCheckpointId] = useState("")
  const [stats, setStats] = useState("")

  const send = async (command: DevCommand) => {
    const response = await client.dev(key, command)
    setError(response)
    return response === null
  }

  useEffect(() => {
    if (!allowed) return
    const timer = setInterval(() => void client.stats().then(setStats), 1000)
    return () => clearInterval(timer)
  }, [client, allowed])

  const box = { position: "absolute", left: 8, bottom: 40, zIndex: 20, background: "#000c", color: "#cfe", padding: 8, font: "12px monospace", borderRadius: 6, maxWidth: 300 } as const

  if (!allowed)
    return (
      <form
        style={box}
        onSubmit={(e) => {
          e.preventDefault()
          void send({ type: "check" }).then((ok) => {
            if (!ok) return
            window.sessionStorage.setItem(KEY, key)
            setAllowed(true)
          })
        }}
      >
        <input type="password" value={key} placeholder="ключ разработчика" onChange={(e) => setKey(e.target.value)} />
        <button>Войти</button>
        {error && <div>{error}</div>}
      </form>
    )

  const level = LEVELS.find((l) => l.id === levelId)!
  return (
    // Клавиши, нажатые в панели, не должны управлять персонажем.
    <div
      style={box}
      onKeyDown={(e) => e.stopPropagation()}
      // После клика по кнопке клавиши должны снова уходить в игру.
      onClick={(e) => (e.target as HTMLElement).closest("button")?.blur()}
    >
      <select
        value={levelId}
        onChange={(e) => {
          setLevelId(e.target.value)
          setCheckpointId("")
        }}
      >
        {LEVELS.map((l) => (
          <option key={l.id} value={l.id}>
            {l.title}
          </option>
        ))}
      </select>
      <select value={checkpointId} onChange={(e) => setCheckpointId(e.target.value)}>
        <option value="">начало</option>
        {level.checkpoints.map((c) => (
          <option key={c.id} value={c.id}>
            {c.id.slice(3)}
          </option>
        ))}
      </select>
      <div>
        <button onClick={() => void send({ type: "warp", levelId, checkpointId: checkpointId || null })}>Перейти</button>
        <button onClick={() => void send({ type: "restart" })}>Перезапуск секции</button>
        <button onClick={() => void send({ type: "morph" })}>Превращение</button>
      </div>
      {error && <div>{error}</div>}
      <pre style={{ margin: 0 }}>{stats}</pre>
    </div>
  )
}
