"use client";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useState, useRef } from "react";
import { VisualScene } from "@/visual/VisualScene";
import { LEVELS } from "@/shared/sim3d/levels";
import { createLevelWorld } from "@/shared/sim3d/world";
import type { GameView, RenderPlayer } from "@/game3d/contracts/visual";
import type { LevelDefinition } from "@/shared/sim3d/level";

function preview(level: LevelDefinition, index: number): GameView {
  const map = createLevelWorld(level, 43);
  const center = level.checkpoints[index - 1]?.position;
  const players = level.spawns.map((pos, i): RenderPlayer => ({
    ...(center ?? pos),
    z: center ? center.z + i * 1.3 : pos.z,
    id: String(i),
    slot: i === 0 ? 0 : 1,
    isLocal: i === 0,
    form: level.form,
    connected: true,
    grounded: true,
    climbing: false,
    downed: false,
    carrying: false,
    bracing: false,
    swimming: level.form === "fish",
    digging: false,
    speed: 0,
    vy: 0,
    yaw: Math.PI / 2,
    ackSeq: 0,
    reviveProgress: 0,
    pullFor: 0,
    pullX: 0,
    pullY: 0,
    pullZ: 0,
    dashFor: 0,
    dashCooldown: 0,
  }));
  return {
    level,
    world: { size: map.size, get: map.get.bind(map), version: 0 },
    onEvent: () => () => {},
    frame: () => ({
      players,
      solids: [
        ...level.blocks.map((b) => ({ ...b, from: b.position })),
        ...level.movers,
      ].map((b) => ({
        id: b.id,
        ...b.from,
        w: b.size.x,
        h: b.size.y,
        d: b.size.z,
        vx: 0,
        vy: 0,
        vz: 0,
      })),
      phase: "playing",
      carryables: level.carryables.map((i) => ({
        id: i.id,
        ...i.position,
        carrierId: null,
        helperId: null,
        socketId: null,
      })),
      enemies: level.enemies.map((i) => ({
        id: i.id,
        ...i.from,
        yaw: 0,
        alert: false,
        stunned: false,
      })),
      objects: {
        pressedPlates: [],
        latched: [],
        openGates: [],
        collectedCrystals: [],
        checkpointId: null,
        cocoonProgress: 0,
        morphProgress: 0,
        chaseX: null,
        chase: null,
        tides: [],
        flows: (level.currents ?? []).map((c) => c.id),
      },
    }),
  };
}
export default function Campaign() {
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState(0);
  const level = LEVELS[index];
  const view = useMemo(() => preview(level, stage), [level, stage]);
  const yaw = useRef(Math.PI / 2);
  const camera = useMemo(() => {
    return {
      getYaw: () => yaw.current,
      setYaw: (value: number) => {
        yaw.current = value;
      },
    };
  }, []);
  useEffect(() => {
    const rotate = (event: KeyboardEvent) => {
      if (event.code === "KeyQ") camera.setYaw(camera.getYaw() + Math.PI / 4);
      if (event.code === "KeyR") camera.setYaw(camera.getYaw() - Math.PI / 4);
    };
    window.addEventListener("keydown", rotate);
    return () => window.removeEventListener("keydown", rotate);
  }, [camera]);
  return (
    <main style={{ position: "fixed", inset: 0 }}>
      <Canvas camera={{ fov: 50 }} dpr={[1, 1.5]}>
        <VisualScene view={view} camera={camera} />
      </Canvas>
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
          aria-label="Уровень"
          value={index}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setStage(0);
          }}
        >
          {LEVELS.map((l, i) => (
            <option key={l.id} value={i}>
              {l.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Зона"
          value={stage}
          onChange={(e) => setStage(Number(e.target.value))}
        >
          <option value="0">Старт</option>
          {level.checkpoints.map((cp, i) => (
            <option key={cp.id} value={i + 1}>
              {cp.goal}
            </option>
          ))}
        </select>
      </section>
      <style>
        {
          "select{max-width:90vw;padding:12px;background:#271b37e8;color:#fff5da;border:1px solid #a98b76;border-radius:12px;font-size:16px}"
        }
      </style>
    </main>
  );
}
