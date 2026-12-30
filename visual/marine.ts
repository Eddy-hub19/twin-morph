import * as T from "three";
import type { RenderFrame } from "@/game3d/contracts/visual";
import type { Chase, Tide } from "@/shared/sim3d/level";
import { ball, eyes, group, line, mesh, paint, smooth } from "./kit";

export function marineEnemy(root: T.Group, id: string, kind: "jelly" | "gull") {
  const geo = new T.SphereGeometry(1, 14, 10);
  const body = group(root, 0, 0.34);
  const skin = paint(kind === "jelly" ? 0xd087ff : 0xfff7df);
  const accent = paint(kind === "jelly" ? 0x7ee5ec : 0x505476);
  const wings: T.Group[] = [];
  const tendrils: T.Group[] = [];
  if (kind === "jelly") {
    ball(body, geo, skin, 0, 0.09, 0, 0.32, 0.24, 0.32);
    ball(body, geo, accent, 0, -0.03, 0, 0.34, 0.08, 0.34);
    for (let i = 0; i < 7; i++) {
      const strand = group(
        body,
        Math.sin(i * 2.4) * 0.19,
        -0.06,
        Math.cos(i * 2.4) * 0.19,
      );
      line(
        strand,
        [
          [0, 0, 0],
          [0.04, -0.1, 0],
          [-0.04, -0.21, 0],
          [0, -0.32, 0],
        ],
        0.019,
        skin,
      );
      tendrils.push(strand);
    }
  } else {
    ball(body, geo, skin, 0, 0, 0, 0.2, 0.16, 0.35);
    ball(body, geo, skin, 0, 0.11, 0.24, 0.16);
    ball(body, geo, paint(0xffa328), 0, 0.07, 0.405, 0.069, 0.042, 0.1);
    ball(body, geo, accent, 0, 0.03, -0.36, 0.13, 0.044, 0.18);
    for (const side of [-1, 1]) {
      const wing = group(body, side * 0.12, 0.07);
      ball(wing, geo, skin, side * 0.26, 0, 0, 0.35, 0.05, 0.16);
      ball(
        wing,
        geo,
        accent,
        side * 0.55,
        0,
        -0.07,
        0.23,
        0.039,
        0.1,
      ).rotation.y = side * 0.45;
      wings.push(wing);
    }
  }
  const blink =
    kind === "jelly"
      ? eyes(body, geo, 0.103, 0.098, 0.3, 0.055, 0.36)
      : eyes(body, geo, 0.089, 0.15, 0.36, 0.043, 0.55);
  return (frame: RenderFrame, t: number, dt: number) => {
    const state = frame.enemies.find((e) => e.id === id);
    root.visible = !!state;
    if (!state) return;
    const dive = state.alert && !state.stunned;
    const dy = state.y - root.position.y;
    root.position.copy(state);
    root.rotation.y = state.yaw;
    root.rotation.z = smooth(root.rotation.z, state.stunned ? 0.55 : 0, dt);
    skin.emissive.set(dive ? 0x65201b : 0);
    blink(t, Number(state.stunned));
    if (kind === "jelly") {
      const pulse = state.stunned ? 0 : Math.sin(t * (dive ? 5 : 2.5));
      body.scale.set(1 + pulse * 0.09, 1 - pulse * 0.12, 1 + pulse * 0.09);
      body.position.y = 0.34 + pulse * 0.05;
      tendrils.forEach((s, i) => (s.rotation.z = 0.25 * Math.sin(t * 3 + i)));
    } else {
      body.rotation.x = smooth(
        body.rotation.x,
        dive ? T.MathUtils.clamp(-dy / Math.max(dt, 0.01), -0.6, 0.85) : 0,
        dt,
      );
      wings.forEach(
        (w, i) =>
          (w.rotation.z =
            (i ? 1 : -1) *
            (state.stunned ? -0.5 : dive ? -0.26 : 0.62 * Math.sin(t * 10))),
      );
    }
  };
}

export function moray(root: T.Group, chase: Chase) {
  const { min, max, axis } = chase;
  const head = group(root);
  const geo = new T.SphereGeometry(1, 20, 12);
  const skin = paint(0x458c76);
  const belly = paint(0xffd68e);
  const mouth = paint(0x4c193b);
  const teeth = paint(0xfff9de);
  const jaw = group(head, 0, -0.22, -1.18);
  ball(head, geo, skin, 0, 0.16, -0.85, 0.83, 0.68, 0.85);
  ball(head, geo, mouth, 0, -0.17, -0.6, 0.68, 0.36, 0.58);
  ball(jaw, geo, belly, 0, -0.25, 0.57, 0.63, 0.22, 0.61);
  for (const side of [-1, 1]) {
    ball(head, geo, belly, side * 0.46, 0.59, -0.38, 0.19);
    ball(head, geo, mouth, side * 0.18, 0.33, -0.044, 0.065, 0.042, 0.037);
    for (let i = 0; i < 4; i++) {
      const tooth = mesh(
        head,
        new T.ConeGeometry(0.062, 0.24, 6),
        teeth,
        side * (0.08 + i * 0.14),
        -0.13,
        -0.12 - i * 0.07,
      );
      tooth.rotation.x = Math.PI;
    }
  }
  const blink = eyes(head, geo, 0.46, 0.59, -0.208, 0.15, 0.45);
  const tail = Array.from({ length: 14 }, (_, i) => {
    const width = 0.87 - i * 0.045;
    const segment = group(head, 0, 0, -1.42 - i * 0.58);
    ball(segment, geo, skin, 0, 0, 0, width, width, 0.79);
    ball(segment, geo, belly, 0, width * 0.8, 0, width * 0.32, 0.16, 0.28);
    return segment;
  });
  root.position.set(
    (min.x + max.x) / 2,
    (min.y + max.y) / 2,
    (min.z + max.z) / 2,
  );
  const direction = Math.sign(chase.end - chase.start);
  if (axis === "x") root.rotation.y = (direction * Math.PI) / 2;
  else root.rotation.x = (-direction * Math.PI) / 2;
  return (frame: RenderFrame, t: number) => {
    const state = frame.objects.chase;
    root.visible = state?.id === chase.id;
    if (!state || !root.visible) return;
    root.position[axis] = state.front;
    blink(t, 0);
    jaw.rotation.x = 0.13 + 0.14 * Math.sin(t * 6);
    tail.forEach(
      (segment, i) =>
        (segment.position.x = Math.sin(t * 4 - i * 0.54) * (0.08 + i * 0.046)),
    );
  };
}

export function tideWarning(root: T.Group, tide: Tide) {
  const { min, max, low } = tide;
  const width = max.x - min.x,
    depth = max.z - min.z;
  const count = Math.ceil(6 * (width + depth));
  const foam = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshBasicMaterial({ color: 0xe0ffff }),
    count,
  );
  root.add(foam);
  const dummy = new T.Object3D();
  let lastHigh = 0;
  return (frame: RenderFrame, t: number) => {
    const high = frame.objects.tides.includes(tide.id);
    if (high) lastHigh = t;
    const left = low - (t - lastHigh);
    const stopped = tide.stopBy?.some(
      (id) =>
        frame.objects.latched.includes(id) ||
        frame.objects.pressedPlates.includes(id),
    );
    foam.visible = !stopped && !high && left <= 1.5;
    if (!foam.visible) return;
    for (let i = 0; i < count; i++) {
      const d = (i / count) * (width + depth) * 2;
      const x =
        d < width
          ? d
          : d < width + depth
            ? width
            : Math.max(0, 2 * width + depth - d);
      const z =
        d < width
          ? 0
          : d < width + depth
            ? d - width
            : Math.min(depth, 2 * (width + depth) - d);
      const wave = Math.sin(t * 8 + i * 1.7);
      dummy.position.set(min.x + x, min.y + 0.065 + wave * 0.04, min.z + z);
      dummy.scale.setScalar(0.13 + wave * 0.06);
      dummy.updateMatrix();
      foam.setMatrixAt(i, dummy.matrix);
    }
    foam.instanceMatrix.needsUpdate = true;
    foam.frustumCulled = false;
  };
}
