"use client";
import * as T from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { RenderPlayer, VisualSceneProps } from "@/game3d/contracts/visual";
import type { GameEvent } from "@/shared/sim3d/types";
import { dispose, halo, mesh, shine, smooth, type Motion } from "./kit";
import { visibility } from "./occlusion";
import { terrain } from "./terrain";
import { objects } from "./objects";
import { twin } from "./twin";
import { landscape } from "./landscape";

function motion(p: RenderPlayer): Motion {
  if (!p.connected) return "sleep";
  if (p.downed) return "damage";
  if (p.climbing) return "climb";
  if (p.carrying) return "carry";
  if (p.bracing) return "brace";
  if (p.dashFor > 0) return "dash";
  if (p.swimming) return "swim";
  if (p.form === "frog" && !p.grounded && p.vy > 0) return "jump";
  if (p.digging) return "dig";
  if (!p.grounded && p.vy < -0.5) return "fall";
  return p.speed > 3.8 ? "sprint" : p.speed > 0.1 ? "movement" : "idle";
}
function createScene(root: T.Group, { view, camera }: VisualSceneProps) {
  const form = view.level.form;
  const outdoor = form !== "worm";
  const environment = new T.Group();
  root.add(environment);
  const ground = terrain(
    environment,
    view.world,
    outdoor,
    [...view.level.levers, ...view.level.plates, ...view.level.sockets].map(
      (o) => o.position,
    ),
  );
  const scenery = landscape(environment, view);
  const landing = [0, 0];
  const airborne = [false, false];
  const tongues = [0, 0];
  const interactions = [0, 0];
  const aims = [new T.Vector3(), new T.Vector3()];
  const pullTarget: (string | null)[] = [null, null];
  const updateObjects = objects(environment, view);
  const reveal = visibility(environment);
  const actors = [0, 1].map((i) =>
    twin(
      i,
      form === "crab" || form === "fish" || form === "frog" || form === "ant"
        ? form
        : "worm",
      16,
    ),
  );
  actors.forEach((a) => root.add(a.root));
  const map = halo();
  const sun = new T.DirectionalLight(0xffd6a4, 2.15);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(512);
  sun.shadow.normalBias = 0.009;
  sun.shadow.bias = -0.0003;
  const rim = new T.PointLight(outdoor ? 0xfff9a9 : 0x63deff, 6, 4.8);
  root.add(
    sun,
    sun.target,
    rim,
    new T.HemisphereLight(form === "fish" ? 0x95ebff : 0xffeddf, 0xa591f2, 1.8),
  );
  const marker = mesh(
    root,
    new T.ConeGeometry(0.029, 0.069, 3),
    new T.MeshBasicMaterial({ color: 0xfff5b6, depthTest: false, fog: false }),
  );
  marker.renderOrder = 5;
  const target = new T.Vector3();
  const projected = new T.Vector3();
  const direction = new T.Vector3();
  const events: GameEvent[] = [];
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshPhongMaterial({
      color: 0x9deaff,
      shininess: 92,
      specular: 0xffffff,
    }),
    32,
  );
  const fragments = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ color: 0xb98154 }),
    48,
  );
  const dummy = new T.Object3D();
  root.add(drops, fragments);
  const effects = Array.from({ length: 12 }, () => ({
    glow: shine(root, map, 0xffdb84, 0, 0, 0, 1.4),
    age: 1,
    dig: false,
  }));
  const dust = new T.BufferGeometry();
  const points = new Float32Array(450);
  for (let i = 0; i < points.length; i += 3)
    points.set(
      [Math.random() * 10 - 5, Math.random() * 3, Math.random() * 10 - 5],
      i,
    );
  dust.setAttribute("position", new T.BufferAttribute(points, 3));
  const motes = new T.Points(
    dust,
    new T.PointsMaterial({
      map,
      color: form === "fish" ? 0xb1efff : 0xffe49f,
      size: 0.06,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  );
  root.add(motes);
  let time = 0,
    idx = 0,
    yaw = camera.getYaw(),
    first = true;
  const unsubscribe = view.onEvent((e) => events.push(e));
  return {
    unsubscribe() {
      unsubscribe();
      sun.shadow.dispose();
    },
    update(cam: T.Camera, delta: number) {
      const dt = Math.min(delta, 0.1);
      time += dt;
      const frame = view.frame();
      const me = frame.players.find((p) => p.isLocal);
      if (!me) return;
      const other = frame.players.find((p) => !p.isLocal);
      for (const event of events) {
        if (event.type === "metamorphosis") continue;
        const fx = effects[idx++ % effects.length];
        if ("cell" in event) {
          const { x, z } = view.world.size;
          const n = event.cell;
          fx.glow.position.set(
            (n % x) + 0.5,
            Math.floor(n / (x * z)) + 0.5,
            (Math.floor(n / x) % z) + 0.5,
          );
        } else if ("playerId" in event) {
          const player = frame.players.find((p) => p.id === event.playerId);
          if (!player) continue;
          if (event.type === "crystal" || event.type === "revived")
            interactions[player.slot] = 0.4;
          if (event.type === "tongue") {
            tongues[player.slot] = 0.45;
            const target = frame.players.find(
              (p) => p.id !== player.id && p.pullFor > 0 && event.hit,
            );
            pullTarget[player.slot] = target?.id ?? null;
            aims[player.slot].set(event.x, event.y + 0.26, event.z);
          }
          fx.glow.position.copy(player);
          fx.glow.position.y += 0.57;
        } else {
          const { plates, levers, sockets, checkpoints, gates } = view.level;
          const obj =
            "plateId" in event
              ? plates.find((p) => p.id === event.plateId)
              : "leverId" in event
                ? levers.find((p) => p.id === event.leverId)
                : "socketId" in event
                  ? sockets.find((p) => p.id === event.socketId)
                  : "checkpointId" in event
                    ? checkpoints.find((p) => p.id === event.checkpointId)
                    : undefined;
          const gate =
            "gateId" in event
              ? gates.find((p) => p.id === event.gateId)
              : undefined;
          const pos = obj?.position ?? gate?.cells[0];
          if (!pos) continue;
          fx.glow.position.copy(pos);
          fx.glow.position.y += 0.38;
        }
        fx.age = 0;
        fx.dig = "cell" in event;
        fx.glow.material.color.set(
          event.type === "downed"
            ? 0xff6956
            : event.type === "digHit"
              ? 0xffa05b
              : 0x81ffdf,
        );
      }
      events.length = 0;
      const progress =
        frame.phase === "morph"
          ? frame.objects.morphProgress
          : frame.phase === "complete"
            ? 1
            : 0;
      const glow = Math.sin(progress * Math.PI);
      reveal(frame.players, glow * 0.54);
      if (first) {
        target.copy(me);
        first = false;
      }
      const desired = projected.copy(me);
      const aspect = cam instanceof T.PerspectiveCamera ? cam.aspect : 1;
      if (other && Math.hypot(other.x - me.x, other.z - me.z) < 5)
        desired.lerp(
          other,
          0.28 * Math.min(1, aspect) * (1 - glow) + 0.5 * glow,
        );
      else if (other && glow > 0) desired.lerp(other, 0.5 * glow);
      desired.y += 0.26 + glow * 0.44;
      target.lerp(desired, 1 - Math.exp(-dt * 9));
      yaw = smooth(yaw, camera.getYaw(), dt, 9);
      const bearing = yaw + Math.sin(progress * Math.PI) * Math.PI * 0.63;
      const distance =
        (outdoor ? 6.4 : 5.35) * (1 + Math.max(0, 0.85 - aspect) * 0.65) -
        (form === "frog" || form === "fish" ? 2.65 : 1.7) * glow;
      cam.position.set(
        target.x - Math.sin(bearing) * distance * 0.65,
        target.y + distance * ((outdoor ? 0.77 : 0.78) - glow * 0.47),
        target.z - Math.cos(bearing) * distance * 0.65,
      );
      cam.lookAt(target);
      cam.updateMatrixWorld();
      sun.position.copy(target).add(new T.Vector3(3, 7, 1));
      sun.target.position.copy(target);
      rim.position.copy(target).add(new T.Vector3(-1, 1, 1));
      motes.position.copy(target);
      motes.position.y += 0.16 * Math.sin(time * 0.6);
      ground(
        Math.min(view.world.size.y - 1, Math.max(0, Math.floor(me.y + 0.01))),
        me.x,
        me.z,
      );
      updateObjects(frame, time, dt);
      scenery.update(frame, time);
      actors.forEach((a) => (a.root.visible = false));
      for (const p of frame.players) {
        const actor = actors[p.slot];
        actor.root.visible = true;
        const slot = p.slot;
        if (p.grounded && airborne[slot]) landing[slot] = 0.18;
        airborne[slot] = !p.grounded && !p.swimming;
        landing[slot] = Math.max(0, landing[slot] - dt);
        tongues[slot] = Math.max(0, tongues[slot] - dt);
        const pulled = frame.players.find(
          (player) => player.id === pullTarget[slot],
        );
        if (pulled && tongues[slot] > 0)
          aims[slot].set(pulled.x, pulled.y + 0.26, pulled.z);
        interactions[slot] = Math.max(0, interactions[slot] - dt);
        const state =
          form === "fish" &&
          interactions[slot] > 0 &&
          !p.carrying &&
          !p.bracing &&
          !p.downed &&
          p.dashFor <= 0
            ? "interaction"
            : tongues[slot] > 0
              ? "tongue"
              : landing[slot] > 0 && form === "frog"
                ? "land"
                : motion(p);
        actor.update(
          {
            ...p,
            state,
            pitch: p.form === "fish" ? p.vy : Math.sign(p.vy),
            target: aims[slot],
            extension: Math.sin((tongues[slot] / 0.45) * Math.PI),
            showSeed: false,
          },
          time,
          dt,
          progress,
          frame.objects.cocoonProgress + p.reviveProgress,
        );
      }
      for (const fx of effects) {
        fx.age += dt;
        fx.glow.visible = fx.age < 0.58;
        fx.glow.material.opacity = Math.max(0, 0.77 - fx.age * 1.33);
        fx.glow.scale.setScalar(0.68 + fx.age * 2.8);
      }
      for (let i = 0; i < drops.count; i++) {
        const x = Math.floor(me.x) + (i % 8) - 4;
        const z = Math.floor(me.z) + Math.floor(i / 8) * 2 - 3;
        const y = Math.floor(me.y);
        const u = (time * 0.72 + i * 0.63) % 1;
        const active =
          !outdoor &&
          view.world.get(x, y, z) === 0 &&
          view.world.get(x, y - 1, z) !== 0;
        dummy.position.set(x + 0.26, y + 1.48 * (1 - u * u), z + 0.68);
        dummy.scale
          .set(0.017, 0.024 + u * 0.027, 0.017)
          .multiplyScalar(active ? 1 : 0);
        dummy.updateMatrix();
        drops.setMatrixAt(i, dummy.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
      drops.frustumCulled = false;
      fragments.frustumCulled = false;
      for (let i = 0; i < fragments.count; i++) {
        const fx = effects[Math.floor(i / 4)];
        const u = fx.age;
        dummy.position.copy(fx.glow.position);
        dummy.position.x += u * Math.sin(i * 2.4);
        dummy.position.z += u * Math.cos(i * 2.4);
        dummy.position.y += u * (1.7 - u * 5);
        dummy.scale.setScalar(fx.dig ? Math.max(0, 0.055 - u * 0.12) : 0);
        dummy.updateMatrix();
        fragments.setMatrixAt(i, dummy.matrix);
      }
      fragments.instanceMatrix.needsUpdate = true;
      marker.visible = false;
      if (other) {
        projected.copy(other).project(cam);
        if (
          Math.abs(projected.x) > 0.94 ||
          Math.abs(projected.y) > 0.92 ||
          projected.z > 1
        ) {
          const factor =
            0.84 / Math.max(Math.abs(projected.x), Math.abs(projected.y), 0.01);
          const sign = projected.z > 1 ? -1 : 1;
          direction.set(
            projected.x * factor * sign,
            projected.y * factor * sign,
            0.96,
          );
          marker.scale.setScalar(1.85);
          marker.position.copy(direction).unproject(cam);
          marker.quaternion.copy(cam.quaternion);
          marker.rotateZ(Math.atan2(-direction.x, direction.y));
          marker.visible = true;
        }
      }
    },
  };
}
export function VisualScene(props: VisualSceneProps) {
  const state = useRef<ReturnType<typeof createScene> | null>(null);
  const { gl, scene } = useThree();
  const { view, camera } = props;
  useEffect(() => {
    const root = new T.Group();
    scene.add(root);
    Object.assign(scene, {
      background: new T.Color(view.level.form === "worm" ? 0x301a42 : 0xc5e4d8),
      fog: new T.FogExp2(
        view.level.form === "worm" ? 0x482855 : 0xc5e4d8,
        view.level.form === "worm" ? 0.104 : 0.061,
      ),
    });
    if (view.level.form === "fish")
      Object.assign(scene, {
        background: new T.Color(0x0b395c),
        fog: new T.FogExp2(0x0d5272, 0.095),
      });
    const previous = { enabled: gl.shadowMap.enabled, type: gl.shadowMap.type };
    Object.assign(gl.shadowMap, { enabled: true, type: T.PCFShadowMap });
    const runtime = createScene(root, { view, camera });
    state.current = runtime;
    let start: number | undefined;
    const touch = (event: TouchEvent) => {
      start = event.touches[0]?.clientX;
    };
    const move = (event: TouchEvent) => {
      if (start === undefined) return;
      const x = event.touches[0].clientX;
      camera.setYaw(camera.getYaw() + (x - start) * 0.009);
      start = x;
    };
    gl.domElement.addEventListener("touchstart", touch);
    gl.domElement.addEventListener("touchmove", move);
    return () => {
      gl.domElement.removeEventListener("touchstart", touch);
      gl.domElement.removeEventListener("touchmove", move);
      runtime.unsubscribe();
      Object.assign(gl.shadowMap, previous);
      state.current = null;
      scene.remove(root);
      Object.assign(scene, { fog: null, background: null });
      dispose(root);
    };
  }, [view, camera, scene, gl]);
  useFrame(({ camera }, delta) => state.current?.update(camera, delta));
  return null;
}
