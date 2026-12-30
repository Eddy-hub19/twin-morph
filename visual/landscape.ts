import * as T from "three";
import type { GameView, RenderFrame } from "@/game3d/contracts/visual";
import { garden } from "./garden";
import { pond } from "./pond";
import { ball, group, mesh, paint, type Pose } from "./kit";
import { Material } from "@/shared/sim3d/voxel";

export function landscape(root: T.Group, view: GameView) {
  const { level, world } = view;
  const geo = new T.SphereGeometry(1, 12, 8);
  const wood = paint(0x784539);
  const moss = paint(0x78b353);
  const mud = paint(0x4f3745);
  const grass = new T.InstancedMesh(
    new T.ConeGeometry(0.1, 1, 5),
    paint(0x78ae36),
    level.form === "worm" ? 0 : 850,
  );
  root.add(grass);
  if (grass.count) {
    const dummy = new T.Object3D();
    for (let i = 0; i < grass.count; i++) {
      const x = 1 + Math.random() * (world.size.x - 2);
      const z =
        (i % 2 ? 1 : -1) * (4.7 + Math.random() * 1.7) + world.size.z / 2;
      const h = 0.4 + Math.random() * 0.9;
      const y = level.form === "frog" ? 3 : 1;
      const cell = world.get(Math.floor(x), y, Math.floor(z));
      if (
        cell !== Material.Air ||
        world.get(Math.floor(x), y - 1, Math.floor(z)) === Material.Water
      ) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        grass.setMatrixAt(i, dummy.matrix);
        continue;
      }
      dummy.position.set(x, y + h * 0.42, z);
      dummy.scale.set(0.4, h, 0.6);
      dummy.rotation.z = 0.33 * Math.sin(i);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      grass.setColorAt(
        i,
        new T.Color().setHSL(
          0.2 + Math.random() * 0.1,
          0.58,
          0.38 + Math.random() * 0.19,
        ),
      );
    }
  }
  const updates: ((time: number) => void)[] = [];
  const areas: T.Group[] = [];
  const area = (x: number, y: number, z: number) => {
    const g = group(root, x, y, z);
    areas.push(g);
    return g;
  };
  const pools = level.form === "frog" ? [
    { center: 17, width: 10 }, { center: 54, width: 10 }, { center: 77, width: 6 },
  ].map(({center, width}) => {
    const pool = area(center, 2.94, 12);
    return { pool, lake: pond(pool, 1, width) };
  }) : [];

  if (level.form === "ant") {
    for (const [x, z, stage] of [
      [8, 9, "garden"],
      [24, 8, "garden"],
      [40, 8, "garden"],
      [58, 9, "garden"],
      [73, 6, "nest"],
      [85, 9, "nursery"],
      [88, 18, "store"],
      [100, 7, "nursery"],
      [112, 20, "nest"],
      [121, 7, "store"],
    ] as const) {
      const g = area(x, x >= 95 ? 4 : 1, z);
      if (stage === "garden") g.position.z += 2.4;
      if (z >= 18) g.rotation.y = Math.PI;
      updates.push(garden(g, stage, 1, true));
    }
  }
  for (const hazard of level.hazards) {
    const { min, max } = hazard;
    const isWater = world.get(min.x, 0, min.z) === Material.Water;
    const water = paint(isWater ? 0x2c9baa : 0x803b29, 0.18);
    const surface = mesh(
      root,
      new T.PlaneGeometry(max.x - min.x, max.z - min.z),
      water,
      (min.x + max.x) / 2,
      0.36,
      (min.z + max.z) / 2,
    );
    surface.rotation.x = -Math.PI / 2;
    const foam = new T.InstancedMesh(
      geo,
      paint(isWater ? 0x83e4df : 0xdf933a),
      42,
    );
    root.add(foam);
    const dummy = new T.Object3D();
    updates.push((t) => {
      for (let i = 0; i < foam.count; i++) {
        const u = (i * 0.61 + t * 0.19) % 1;
        dummy.position.set(
          min.x + (max.x - min.x) * ((i * 0.37) % 1),
          0.36 + 0.04 * Math.sin(i + t * 3),
          min.z + (max.z - min.z) * u,
        );
        dummy.scale.set(0.08, 0.024, 0.27 * Math.sin(u * Math.PI));
        dummy.updateMatrix();
        foam.setMatrixAt(i, dummy.matrix);
      }
      foam.instanceMatrix.needsUpdate = true;
    });
  }
  const solids = new Map<string, T.Group>();
  for (const block of level.blocks) {
    const { size: s, position: p } = block;
    const g = group(root, p.x + s.x / 2, p.y + s.y / 2, p.z + s.z / 2);
    solids.set(block.id, g);
    const rock = mesh(
      g,
      new T.DodecahedronGeometry(1, 1),
      block.id === "log-step" ? wood : mud,
    );
    rock.scale.set(s.x * 0.58, s.y * 0.57, s.z * 0.58);
    rock.castShadow = true;
    ball(g, geo, moss, 0, s.y * 0.46, 0, s.x * 0.38, 0.09, s.z * 0.41);
  }
  for (const mover of level.movers) {
    const { size: s, from: p } = mover;
    const g = group(root, p.x + s.x / 2, p.y + s.y / 2, p.z + s.z / 2);
    solids.set(mover.id, g);
    if (mover.crush) {
      for (let j = 0; j < 6; j++) {
        const stem = mesh(
          g,
          new T.CylinderGeometry(0.3, 0.19, s.y, 9),
          wood,
          0,
          0,
          ((j - 2.5) * s.z) / 6,
        );
        stem.rotation.z = 0.09 * Math.sin(j);
        ball(
          g,
          geo,
          mud,
          0,
          -s.y / 2 + 0.14,
          stem.position.z,
          0.35,
          0.17,
          0.39,
        );
      }
      continue;
    }
    for (let j = 0; j < 6; j++) {
      const log = mesh(
        g,
        new T.CylinderGeometry(0.25, 0.25, s.z, 10),
        wood,
        ((j - 2.5) * s.x) / 6,
      );
      log.rotation.x = Math.PI / 2;
      log.scale.set(s.x / 3, 1, s.y * 2);
    }
  }
  const collapse = level.chase ? group(root) : null;
  if (collapse)
    for (let i = 0; i < 36; i++)
      ball(
        collapse,
        geo,
        mud,
        Math.sin(i * 1.7) * 0.29,
        0.7 + Math.cos(i) * 0.43,
        11 + i * 0.28,
        0.63,
        0.77,
        0.76,
      );
  return {
    update(frame: RenderFrame, time: number, dt: number) {
      for (const solid of frame.solids) {
        const g = solids.get(solid.id);
        if (g)
          g.position.set(
            solid.x + solid.w / 2,
            solid.y + solid.h / 2,
            solid.z + solid.d / 2,
          );
      }
      const local = frame.players.find((p) => p.isLocal);
      if (!local) return;
      for (const area of areas)
        area.visible = Math.abs(local.x - area.position.x) < 16;

      updates.forEach((fn) => fn(time));
      for (const { pool, lake } of pools) {
        if (!pool.visible) continue;
        const poses = frame.players.map((p) => ({
          ...p,
          state: p.swimming ? "swim" : "idle",
          x: p.x - pool.position.x,
          z: p.z - 12,
        })) as Pose[];
        if (poses.length === 1) poses.push({ ...poses[0], state: "idle" });
        lake.update(time, dt, poses);
      }
      if (collapse) {
        collapse.visible = frame.objects.chaseX !== null;
        collapse.position.x = frame.objects.chaseX ?? 0;
      }
    },
    dispose() {
      for (const {lake} of pools) lake.dispose();
    },
  };
}
