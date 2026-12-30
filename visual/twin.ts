import * as T from "three";
import { ant } from "./ant";
import { wormRig } from "./worm";
import { fish } from "./fish";
import { crab } from "./crab";
import { frog } from "./frog";
import {
  ball,
  colors,
  group,
  halo,
  mesh,
  paint,
  shine,
  smooth,
  type Pose,
  type Species,
} from "./kit";

export const duration = 8;
export function twin(slot: number, form: Species, detail: number) {
  const root = new T.Group();
  const pivot = group(root);
  const models = { worm: wormRig, ant, frog, fish, crab };
  const palettes = {
    worm: colors,
    ant: colors,
    frog: [0x72c856, 0x35baa2],
    fish: [0xfa7147, 0x43c9e4],
    crab: [0xfa6649, 0x38b6bc],
  };
  const model = models[form](palettes[form][slot], detail);
  const future = {
    worm: "ant",
    ant: "frog",
    frog: "fish",
    fish: "crab",
    crab: null,
  } as const;
  const nextForm = future[form];
  const next = nextForm
    ? models[nextForm](palettes[nextForm][slot], detail)
    : null;
  pivot.add(model.root);
  if (next) pivot.add(next.root);
  const map = halo();
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.6, 1.6),
    new T.MeshBasicMaterial({
      color: 0x2d0d32,
      map,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);
  shadow.material.blending = T.NormalBlending;
  shadow.material.opacity = 0.6;
  const flare = shine(root, map, 0xffbd57, 0, 0.33, 0, 2.4);
  const spark = new T.BufferGeometry();
  const dots = new T.BufferAttribute(new Float32Array(72 * 3), 3);
  spark.setAttribute("position", dots);
  const sparks = new T.Points(
    spark,
    new T.PointsMaterial({
      map,
      color: 0xfff2ad,
      size: 0.104,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  );
  sparks.frustumCulled = false;
  root.add(sparks);
  const aquatic = form === "frog" || form === "fish";
  const rings = aquatic
    ? [0, 1, 2].map((i) => {
        const band = mesh(
          root,
          new T.TorusGeometry(1, 0.015, 5, 36),
          new T.MeshBasicMaterial({
            color: i === 1 ? palettes[form][slot] : 0xb1ffff,
            transparent: true,
            depthWrite: false,
            blending: T.AdditiveBlending,
          }),
        );
        band.rotation.x = Math.PI / 2;
        return band;
      })
    : [];
  const brace = mesh(
    root,
    new T.TorusGeometry(0.44, 0.019, 6, 32),
    new T.MeshBasicMaterial({ color: colors[slot] }),
    0,
    0.03,
  );
  brace.rotation.x = Math.PI / 2;
  const seed = group(root, 0, 0.65, 0);
  ball(
    seed,
    new T.SphereGeometry(1, 12, 8),
    paint(0xffb534),
    0,
    0.11,
    0,
    0.097,
    0.15,
    0.097,
  );
  const materials = new Set<T.Material>();
  pivot.traverse((m) => {
    if (m instanceof T.Mesh) materials.add(m.material);
  });
  let yaw = 0,
    init = false,
    sleep = 0;
  return {
    root,
    update(p: Pose, time: number, dt: number, progress = 0, charge = 0) {
      if (!init) {
        yaw = p.yaw;
        init = true;
      }
      yaw +=
        Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)) *
        (1 - Math.exp(-dt * 13));
      root.position.set(p.x, p.y, p.z);
      pivot.rotation.y = yaw;
      const glow = Math.sin(progress * Math.PI);
      const emerge = T.MathUtils.smoothstep(
        progress,
        aquatic ? 0.37 : 0.44,
        0.69,
      );
      const turn = T.MathUtils.smoothstep(progress, 0.12, 0.89);
      for (const [i, band] of rings.entries()) {
        const u = (progress * 2.1 + i / 3) % 1;
        band.visible = glow > 0.01;
        band.position.y = pivot.position.y + 0.08 + u * 0.61;
        band.rotation.z = time * 1.2 + i;
        band.rotation.x = Math.PI / 2 + 0.34 * Math.sin(time * 2 + i);
        band.scale.setScalar(0.19 + 0.42 * Math.sin(u * Math.PI));
        band.material.opacity = glow * Math.sin(u * Math.PI);
      }
      const shrink = next ? T.MathUtils.smoothstep(progress, 0.29, 0.54) : 0;
      pivot.position.y = glow * 0.54;
      pivot.rotation.y += turn * Math.PI * 2;
      model.root.visible = shrink < 1;
      model.root.scale.set(1 - shrink, 1 + glow * 0.28 - shrink, 1 - shrink);
      const pose =
        progress > 0
          ? { ...p, state: "morph" as const, pitch: 0, speed: 0 }
          : p;
      if (model.root.visible)
        model.update(pose, time, dt, glow + charge * 0.35);
      if (next) {
        next.root.visible = emerge > 0;
        next.root.scale.set(emerge, emerge * (1 + glow * 0.3), emerge);
        if (aquatic) next.root.scale.z *= 1 + glow * 0.36;
        if (next.root.visible) next.update(pose, time, dt, glow);
      }
      brace.visible = p.state === "brace";
      seed.visible = p.state === "carry" && p.showSeed !== false;
      shadow.visible =
        form !== "fish" &&
        p.state !== "climb" &&
        p.state !== "swim" &&
        p.state !== "dash";
      sleep = smooth(sleep, Number(p.state === "sleep"), dt);
      for (const mat of materials) {
        const transparent = sleep > 0.01;
        if (mat.transparent !== transparent) {
          mat.transparent = transparent;
          mat.needsUpdate = true;
        }
        mat.opacity = 1 - 0.58 * sleep;
      }
      flare.material.color.set(aquatic ? 0x83fbff : 0xffbd57);
      flare.material.opacity = glow * 0.74 + charge * 0.36;
      flare.position.y = 0.33 + pivot.position.y;
      sparks.visible = glow > 0.01;
      if (sparks.visible) {
        for (let i = 0; i < dots.count; i++) {
          const a = i * 2.4 + time * 2 + (aquatic ? i * 0.24 : 0);
          const u = (time * 0.52 + i * 0.137) % 1;
          const radius = 0.16 + glow * (0.4 + 0.3 * Math.sin(u * Math.PI));
          dots.setXYZ(i, radius * Math.cos(a), u * 1.6, radius * Math.sin(a));
        }
        dots.needsUpdate = true;
        sparks.material.opacity = glow;
      }
    },
  };
}
