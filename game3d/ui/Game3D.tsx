"use client"

import { Canvas } from "@react-three/fiber"
import { useEffect, useState, useSyncExternalStore, type PointerEvent } from "react"
import { BUTTON_DIG, BUTTON_INTERACT, EMOTES, type Emote, type GameEvent } from "@/shared/sim3d/types"
import { GameClient } from "../net/GameClient"
import { VisualScene } from "../visualScene"
import styles from "./Game3D.module.css"

const EMOTE_LABELS: Record<Emote, string> = { wave: "👋", help: "🆘", here: "📍", yes: "👍" }

function createClient(): GameClient {
  const code = new URLSearchParams(window.location.search).get("room")
  return new GameClient(code, (roomCode) => {
    const url = new URL(window.location.href)
    url.searchParams.set("room", roomCode)
    window.history.replaceState(null, "", url)
  })
}

export default function Game3D() {
  // Компонент грузится только в браузере (ssr: false), window уже есть.
  const [client] = useState(createClient)

  useEffect(() => {
    client.start()
    return () => client.stop()
  }, [client])

  return <Session client={client} />
}

function Session({ client }: { client: GameClient }) {
  const hud = useSyncExternalStore(client.subscribeHud, client.getHud)
  const view = useSyncExternalStore(client.subscribeView, client.getView)
  const [emote, setEmote] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!view) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = view.onEvent((event: GameEvent) => {
      if (event.type !== "emote") return
      setEmote(EMOTE_LABELS[event.emote])
      clearTimeout(timer)
      timer = setTimeout(() => setEmote(null), 2000)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [view])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const index = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(event.code)
      if (index >= 0) client.emote(EMOTES[index])
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [client])

  /** Удержание тач-кнопки. */
  const hold = (apply: (on: boolean) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      apply(true)
    },
    onPointerUp: () => apply(false),
    onPointerCancel: () => apply(false),
  })
  const move = (x: number, y: number) => hold((on) => client.input.setTouchMove(on ? x : 0, on ? y : 0))
  const button = (mask: number) => hold((on) => client.input.setTouchButton(mask, on))

  return (
    <div className={styles.root}>
      {view && (
        <Canvas camera={{ fov: 50 }} dpr={[1, 2]}>
          <VisualScene view={view} camera={client.input.camera} />
        </Canvas>
      )}

      <div className={styles.top}>
        <div className={styles.panel}>
          {hud.roomCode && <div>Комната <b>{hud.roomCode}</b></div>}
          <div>
            Напарник: {hud.partner === "online" ? "в игре" : hud.partner === "offline" ? "переподключается" : "ещё не вошёл"}
          </div>
          {hud.partner !== "online" && hud.roomCode && (
            <button
              className={styles.link}
              onClick={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}
            >
              {copied ? "Ссылка скопирована" : "Скопировать приглашение"}
            </button>
          )}
        </div>
        <div className={styles.panel}>
          💎 {hud.crystals}/{hud.crystalsTotal}
        </div>
      </div>

      {emote && <div className={styles.emote}>{emote}</div>}

      <div className={styles.center}>
        {hud.status === "connecting" && <div className={styles.panel}>Подключаемся… сервер может просыпаться до минуты</div>}
        {hud.status === "reconnecting" && <div className={styles.panel}>Связь потеряна, переподключаемся…</div>}
        {hud.status === "replaced" && <div className={styles.panel}>Игра открыта в другой вкладке</div>}
        {hud.status === "error" && (
          <div className={styles.panel}>
            {hud.error} · <a href="/3d">Новая игра</a>
          </div>
        )}
        {hud.downed && <div className={styles.panel}>Вас сбили! Напарник может помочь, удерживая «действие»</div>}
        {hud.reviveProgress > 0 && <progress value={hud.reviveProgress} />}
        {hud.cocoonProgress > 0 && <progress value={hud.cocoonProgress} />}
        {hud.complete && <div className={styles.panel}>Метаморфоза! Уровень пройден. Муравьи — следующий уровень.</div>}
      </div>

      {hud.hint && !hud.complete && <div className={styles.hint}>{hud.hint}</div>}
      <div className={styles.keys}>WASD — ползти · F — рыть · E — действие · Space/C — вверх/вниз · Q/R — камера · 1–4 — сигналы</div>

      <div className={styles.touch}>
        <div className={styles.pad}>
          <span />
          <button {...move(0, -1)}>▲</button>
          <span />
          <button {...move(-1, 0)}>◀</button>
          <button {...move(0, 1)}>▼</button>
          <button {...move(1, 0)}>▶</button>
        </div>
        <div className={styles.actions}>
          <button {...button(BUTTON_DIG)}>Рыть</button>
          <button {...button(BUTTON_INTERACT)}>Действие</button>
          <button {...hold((on) => client.input.setTouchUp(on))}>Вверх</button>
          <button onClick={() => client.emote("here")}>📍</button>
        </div>
      </div>
    </div>
  )
}
