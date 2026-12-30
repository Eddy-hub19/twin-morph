"use client";
import { WebGLRenderer } from "three";
import { useEffect, useRef, useState } from "react";
import { createEngine, type Stage, type Frame } from "@/visual/engine";
import { type Motion, type Pose } from "@/visual/kit";
import { duration } from "@/visual/twin";

const stages = {
  cave: "Корни",
  garden: "Сад",
  nest: "Муравейник · вход",
  nursery: "Муравейник · личинки",
  store: "Муравейник · кладовая",
  pond: "Пруд",
  reef: "Глубина",
  beach: "Берег",
};
const actions: Record<Stage, Motion[]> = {
  cave: [
    "idle",
    "movement",
    "dig",
    "climb",
    "carry",
    "damage",
    "sleep",
    "morph",
  ],
  garden: [
    "idle",
    "movement",
    "sprint",
    "carry",
    "interaction",
    "fall",
    "climb",
    "morph",
  ],
  nest: [
    "idle",
    "movement",
    "sprint",
    "carry",
    "interaction",
    "fall",
    "climb",
    "morph",
  ],
  nursery: ["idle", "movement", "carry", "interaction", "morph"],
  store: ["idle", "movement", "carry", "interaction", "morph"],
  pond: ["idle", "jump", "swim", "tongue", "morph"],
  reef: ["idle", "swim", "dash", "brace", "damage", "morph"],
  beach: [
    "idle",
    "scuttle",
    "movement",
    "pinch",
    "dig",
    "carry",
    "brace",
    "fall",
    "damage",
    "sleep",
  ],
};
const labels: Partial<Record<Motion, string>> = {
  idle: "Покой",
  movement: "Движение",
  scuttle: "Боком",
  pinch: "Щипок",
  dig: "Рытьё",
  climb: "Лазание",
  carry: "Переноска",
  damage: "Удар",
  sleep: "Сон",
  morph: "Метаморфоза",
  dash: "Рывок",
  brace: "Удержание",
  sprint: "Бег",
  interaction: "Взаимодействие",
  fall: "Падение",
  jump: "Прыжок",
  swim: "Плавание",
  tongue: "Язык",
};

export default function Lab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<WebGLRenderer | null>(null);
  const [quality, setQuality] = useState(2);
  const [stage, setStage] = useState<Stage>("cave");
  const [focus, setFocus] = useState<Frame["focus"]>("pair");
  const [motion, setMotion] = useState<Motion>("movement");
  const controls = useRef({ motion, focus });
  useEffect(() => {
    controls.current = { motion, focus };
  }, [motion, focus]);
  useEffect(() => {
    const gl = new WebGLRenderer({ canvas: canvas.current!, antialias: true });
    renderer.current = gl;
    return () => {
      gl.dispose();
      renderer.current = null;
    };
  }, []);
  useEffect(() => {
    const engine = createEngine(renderer.current!, quality, stage);
    let id = 0,
      last = performance.now(),
      phase = 0,
      elapsed = 0,
      previous: Motion = "idle";
    function tick(now: number) {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      const { motion, focus } = controls.current;
      if (previous !== motion) {
        elapsed = 0;
        previous = motion;
      }
      elapsed += dt;
      const speed =
        motion === "sprint" || motion === "dash"
          ? 5
          : ["movement", "scuttle", "carry", "swim", "dig"].includes(motion)
            ? 2
            : 0;
      phase += dt * speed * 0.36;
      const u = (elapsed % 2) / 2;
      const x = stage === "pond" ? 0 : 2.3 * Math.sin(phase);
      const yaw =
        stage === "beach"
          ? motion === "movement" || motion === "dig"
            ? (Math.sign(Math.cos(phase)) * Math.PI) / 2
            : 0
          : speed > 0
            ? Math.sin(phase + 0.4) * 1.04
            : stage === "cave"
              ? 0.72
              : 0;
      let y = stage === "pond" ? 0.08 : 0;
      let state = motion;
      if (motion === "jump") {
        const h = Math.max(0, Math.min(1, (u - 0.12) / 0.52));
        y += 4 * h * (1 - h) * 1.1;
        state =
          h === 0 ? "land" : h === 1 ? (u < 0.76 ? "land" : "idle") : "jump";
      }
      if (motion === "swim")
        y = stage === "reef" ? 0.34 * Math.sin(elapsed * 2) : -0.13;
      if (motion === "climb") y = 0.6 + 0.35 * Math.sin(elapsed * 2);
      if (motion === "fall") y = Math.max(0, 1.3 - u * u * 5);
      const pose: Pose = {
        x: x - 0.85,
        y,
        z: motion === "swim" ? 1.35 : 0,
        state,
        yaw,
        speed,
        pitch: Math.cos(elapsed * 2),
      };
      engine.render(
        {
          players: [
            pose,
            {
              ...pose,
              x: x + 0.85,
              z: pose.z - 0.12,
              yaw: stage === "beach" ? yaw : -yaw,
            },
          ],
          focus,
          morph: motion === "morph" ? Math.min(1, elapsed / duration) : 0,
        },
        dt,
      );
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(id);
      engine.dispose();
    };
  }, [quality, stage]);
  return (
    <main style={{ position: "fixed", inset: 0, background: "#281831" }}>
      <canvas
        ref={canvas}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      <section
        style={{
          position: "absolute",
          bottom: 24,
          left: 16,
          right: 16,
          display: "flex",
          justifyContent: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <select
          aria-label="Локация"
          value={stage}
          onChange={(e) => {
            const next = e.target.value as Stage;
            setStage(next);
            setMotion(
              next === "beach"
                ? "scuttle"
                : next === "pond"
                  ? "idle"
                  : next === "reef"
                    ? "swim"
                    : "movement",
            );
          }}
        >
          {Object.entries(stages).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Анимация"
          value={motion}
          onChange={(e) => setMotion(e.target.value as Motion)}
        >
          {actions[stage].map((value) => (
            <option key={value} value={value}>
              {labels[value]}
            </option>
          ))}
        </select>
        <select
          aria-label="Камера"
          value={focus}
          onChange={(e) =>
            setFocus(
              e.target.value === "pair"
                ? "pair"
                : (Number(e.target.value) as 0 | 1),
            )
          }
        >
          <option value="pair">Оба</option>
          <option value="0">Игрок 1</option>
          <option value="1">Игрок 2</option>
        </select>
        <select
          aria-label="Качество"
          value={quality}
          onChange={(e) => setQuality(Number(e.target.value))}
        >
          {["Low", "Medium", "High", "Ultra"].map((label, i) => (
            <option value={i} key={label}>
              {label}
            </option>
          ))}
        </select>
      </section>
      <style>
        {
          "select{padding:12px;background:#271b37e8;color:#fff5da;border:1px solid #a98b76;border-radius:12px;font-size:16px}"
        }
      </style>
    </main>
  );
}
