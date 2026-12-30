"use client"

import { Canvas } from "@react-three/fiber"
import { useEffect, useState, useSyncExternalStore, type PointerEvent } from "react"
import { BUTTON_DIG, BUTTON_INTERACT, EMOTES, type Emote, type Form, type GameEvent } from "@/shared/sim3d/types"
import { GameClient } from "../net/GameClient"
import { VisualScene } from "../visualScene"
import { CinematicCamera } from "./CinematicCamera"
import { DevPanel, devRequested, DevProbe } from "./DevPanel"
import styles from "./Game3D.module.css"

const EMOTE_LABELS: Record<Emote, string> = { wave: "👋", help: "🆘", here: "📍", yes: "👍" }
/** Кому на таче нужна кнопка погружения. */
const SWIMMERS: Form[] = ["frog", "fish"]
/** Способность формы (кнопка F / X). */
const ABILITY: Partial<Record<Form, string>> = { worm: "Рыть", frog: "Язык", fish: "Рывок", crab: "Клешни" }

function createClient(): GameClient {
  const params = new URLSearchParams(window.location.search)
  return new GameClient(
    params.get("room"),
    (roomCode) => {
      const url = new URL(window.location.href)
      url.searchParams.set("room", roomCode)
      window.history.replaceState(null, "", url)
    },
    params.get("solo") === "1",
  )
}

/** По ссылке с комнатой входим сразу, иначе сначала выбор режима. */
export default function Game3D() {
  // Компонент грузится только в браузере (ssr: false), window уже есть.
  const [chosen, setChosen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.has("room") || params.has("solo")
  })
  if (chosen) return <Play />

  const choose = (solo: boolean) => {
    const url = new URL(window.location.href)
    if (solo) url.searchParams.set("solo", "1")
    window.history.replaceState(null, "", url)
    setChosen(true)
  }
  return (
    <div className={styles.root}>
      <div className={styles.menu}>
        <h1>Twin Morph</h1>
        <button onClick={() => choose(true)}>
          <b>Один игрок</b>
          <span>Управляете обоими: Tab — переключить, G — идти вместе</span>
        </button>
        <button onClick={() => choose(false)}>
          <b>Вдвоём по сети</b>
          <span>Создайте комнату и отправьте напарнику ссылку</span>
        </button>
      </div>
    </div>
  )
}

function Play() {
  const [client] = useState(createClient)

  useEffect(() => {
    client.start()
    return () => client.stop()
  }, [client])

  return <Session client={client} />
}

function Joystick({ client }: { client: GameClient }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    let x = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2)
    let y = (e.clientY - rect.top - rect.height / 2) / (rect.height / 2)
    const length = Math.max(1, Math.hypot(x, y))
    x /= length
    y /= length
    setKnob({ x, y })
    client.input.setTouchMove(x, y)
  }
  const release = () => {
    setKnob({ x: 0, y: 0 })
    client.input.setTouchMove(0, 0)
  }
  return (
    <div
      className={styles.stick}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span style={{ transform: `translate(${knob.x * 36}px, ${knob.y * 36}px)` }} />
    </div>
  )
}

function Session({ client }: { client: GameClient }) {
  const hud = useSyncExternalStore(client.subscribeHud, client.getHud)
  const view = useSyncExternalStore(client.subscribeView, client.getView)
  const [emote, setEmote] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [muted, setMuted] = useState(false)
  const [dev] = useState(devRequested)

  useEffect(() => {
    // Звук включается с первого касания или клавиши — иначе браузер не даст.
    window.addEventListener("pointerdown", client.sound.unlock)
    window.addEventListener("keydown", client.sound.unlock)
    return () => {
      window.removeEventListener("pointerdown", client.sound.unlock)
      window.removeEventListener("keydown", client.sound.unlock)
    }
  }, [client])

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
      if (event.code === "Tab" && client.getHud().solo) {
        event.preventDefault()
        if (!event.repeat) client.switchCharacter()
      }
      if (event.code === "KeyG" && !event.repeat) client.toggleTogether()
      const index = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(event.code)
      if (index >= 0) client.emote(EMOTES[index])
      const yaw = client.input.camera.getYaw()
      if (event.code === "KeyQ") client.input.camera.setYaw(yaw + Math.PI / 4)
      if (event.code === "KeyR") client.input.camera.setYaw(yaw - Math.PI / 4)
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
  const button = (mask: number) => hold((on) => client.input.setTouchButton(mask, on))
  const ability = ABILITY[hud.form]

  return (
    <div className={styles.root}>
      {view && (
        <Canvas camera={{ fov: 48 }} dpr={[1, 1.75]}>
          <VisualScene view={view} camera={client.input.camera} />
          <CinematicCamera client={client} />
          {dev && <DevProbe client={client} />}
        </Canvas>
      )}

      <div className={styles.top}>
        {/* Пустой блок держит сетку, пока глава не загружена. */}
        <div className={hud.chapter ? styles.panel : undefined}>
          <div className={styles.chapter}>{hud.chapter}</div>
          {hud.goal && <div>{hud.goal}</div>}
          {hud.status === "ready" && (
            <button className={styles.link} onClick={() => client.requestRespawn()}>
              Застряли? К контрольной точке
            </button>
          )}
        </div>
        <div className={styles.panel}>
          <div>💎 {hud.crystals}/{hud.crystalsTotal}</div>
          <button
            className={styles.link}
            onClick={() => {
              client.sound.unlock()
              client.sound.setMuted(!muted)
              setMuted(!muted)
            }}
          >
            {muted ? "🔇 Звук выключен" : "🔊 Звук"}
          </button>
          {hud.roomCode && <div>Комната <b>{hud.roomCode}</b></div>}
          {hud.solo ? (
            <>
              <div>Сейчас: {hud.solo.active === 0 ? "розовый" : "голубой"}</div>
              <button className={styles.link} onClick={() => client.switchCharacter()}>
                Сменить (Tab)
              </button>
              <br />
              <button className={styles.link} onClick={() => client.toggleTogether()}>
                Вместе (G): {hud.solo.together ? "да" : "нет"}
              </button>
            </>
          ) : (
            <div>Напарник: {hud.partner === "online" ? "в игре" : hud.partner === "offline" ? "переподключается" : "ещё не вошёл"}</div>
          )}
          {!hud.solo && hud.partner !== "online" && hud.roomCode && (
            <button
              className={styles.link}
              onClick={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}
            >
              {copied ? "Ссылка скопирована" : "Скопировать приглашение"}
            </button>
          )}
        </div>
      </div>

      {hud.story && hud.morphProgress === 0 && (
        <div key={hud.story.title} className={`${styles.story} ${styles[hud.story.tone]}`}>
          <strong>{hud.story.title}</strong>
          <span>{hud.story.text}</span>
        </div>
      )}
      {emote && <div className={styles.emote}>{emote}</div>}
      {hud.morphProgress > 0 && <div className={styles.flash} style={{ opacity: Math.max(0, (hud.morphProgress - 0.8) * 5) }} />}

      {dev && <DevPanel client={client} />}

      <div className={styles.center}>
        {hud.status === "connecting" && <div className={styles.panel}>Подключаемся… сервер может просыпаться до минуты</div>}
        {hud.status === "reconnecting" && <div className={styles.panel}>Связь потеряна, переподключаемся…</div>}
        {hud.status === "replaced" && <div className={styles.panel}>Игра открыта в другой вкладке</div>}
        {hud.status === "error" && (
          <div className={styles.panel}>
            {hud.error} · <a href="/3d">Новая игра</a>
          </div>
        )}
        {hud.chasing && <div className={styles.alarm}>{hud.form === "fish" ? "Мурена! Плывите!" : "Обвал! Вперёд!"}</div>}
        {hud.morphProgress > 0 && <div className={styles.alarm}>Метаморфоза</div>}
        {hud.downed && <div className={styles.panel}>Вас сбили! Напарник может помочь, удерживая «действие»</div>}
        {hud.reviveProgress > 0 && <progress value={hud.reviveProgress} />}
        {hud.cocoonProgress > 0 && hud.morphProgress === 0 && <progress value={hud.cocoonProgress} />}
        {hud.complete && <div className={styles.panel}>Все готовые главы пройдены. Следующие превращения — «Нити» и дальше — ещё в разработке.</div>}
      </div>

      {hud.hint && !hud.complete && hud.morphProgress === 0 && <div className={styles.hint}>{hud.hint}</div>}
      <div className={styles.keys}>
        WASD — идти · F — способность · E — действие / замереть · Space/C — вверх/вниз · Q/R — камера · 1–4 — сигналы · {hud.solo ? "Tab — сменить персонажа · G — вместе" : "геймпад поддерживается"}
      </div>

      <div className={styles.touch}>
        <Joystick client={client} />
        <div className={styles.actions}>
          {ability ? <button {...button(BUTTON_DIG)}>{ability}</button> : <span />}
          <button {...button(BUTTON_INTERACT)}>Действие</button>
          <button {...hold((on) => client.input.setTouchUp(on))}>Вверх</button>
          {SWIMMERS.includes(hud.form) && <button {...hold((on) => client.input.setTouchDown(on))}>Вниз</button>}
          <button onClick={() => client.emote("here")}>📍</button>
        </div>
      </div>
    </div>
  )
}
