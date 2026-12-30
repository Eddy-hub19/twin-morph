"use client";
import { useEffect, useRef, useState } from "react";
import { createEngine, type Frame } from "@/visual/engine";
import type { Pose } from "@/visual/worm";

export default function Lab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [quality, setQuality] = useState(2);
  const [focus, setFocus] = useState<Frame["focus"]>("pair");
  const [state, setState] = useState<Pose["state"]>("movement");
  const controls = useRef({ focus, state });
  useEffect(() => {
    controls.current = { focus, state };
  }, [focus, state]);
  useEffect(() => {
    const engine = createEngine(canvas.current!, quality);
    let id = 0,
      last = performance.now(),
      time = 0,
      phase = 0;
    function tick(now: number) {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      time += dt;
      const { state, focus } = controls.current;
      const moving = ["movement", "sprint", "dig"].includes(state);
      const speed = state === "sprint" ? 1.6 : state === "dig" ? 0.6 : 1;
      if (moving) phase += dt * speed * 0.45;
      const x = 4 * Math.sin(phase);
      const facing = Math.cos(phase) > 0 ? 1 : -1;
      const pose: Pose = {
        x: x - 1.38,
        y: 0,
        z: 0,
        state,
        facing,
        speed: moving ? speed * Math.abs(Math.cos(phase)) : 0,
      };
      if (state === "dig") engine.excavate(x + facing * 1.8, 4.4);
      engine.render(
        {
          players: [pose, { ...pose, x: x + 1.38, z: -0.28 }],
          focus,
          morph: state === "morph" ? (time % 3) / 3 : 0,
          shake: state === "damage" ? 0.035 : 0,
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
  }, [quality]);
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
          aria-label="Анімація"
          value={state}
          onChange={(e) => setState(e.target.value as Pose["state"])}
        >
          {Object.entries({
            idle: "Спокій",
            movement: "Рух",
            sprint: "Спринт",
            dig: "Риття",
            interaction: "Взаємодія",
            damage: "Пошкодження",
            morph: "Метаморфоза",
          }).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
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
          <option value="pair">Обидва</option>
          <option value="0">Гравець 1</option>
          <option value="1">Гравець 2</option>
        </select>
        <select
          aria-label="Якість"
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
