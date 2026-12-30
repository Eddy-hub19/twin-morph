import * as T from "three";
import { own } from "./kit";
import type { GameView, RenderFrame } from "@/game3d/contracts/visual";
import { moray, tideWarning } from "./marine";
import { garden } from "./garden";
import { decoration } from "./decoration";
import { ball, group, mesh, paint, line } from "./kit";
import { Material } from "@/shared/sim3d/voxel";

export function landscape(root: T.Group, view: GameView) {
  const { level, world } = view;
  const geo = new T.SphereGeometry(1, 12, 8);
  const wood = paint(0x784539);
  const moss = paint(0x78b353);
  const mud = paint(0x4f3745);
  own(root, geo, wood, moss, mud);
  const grass = new T.InstancedMesh(
    new T.ConeGeometry(0.1, 1, 5),
    paint(0x78ae36),
    level.form === "crab" || level.form === "worm" || level.form === "fish"
      ? 0
      : 850,
  );
  root.add(grass);
  if (grass.count) {
    const dummy = new T.Object3D();
    for (let i = 0; i < grass.count; i++) {
      const x = 1 + Math.random() * (world.size.x - 2);
      const z =
        (i % 2 ? 1 : -1) * (4.7 + Math.random() * 1.7) + world.size.z / 2;
      const h = 0.4 + Math.random() * 0.9;
      let y = 1;
      while (
        y < world.size.y &&
        world.get(Math.floor(x), y, Math.floor(z)) !== Material.Air
      )
        y++;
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
  for (const { kind, position: p } of level.decor ?? []) {
    const g = area(p.x, p.y, p.z);
    if (
      kind === "garden" ||
      kind === "nest" ||
      kind === "nursery" ||
      kind === "store"
    ) {
      updates.push(garden(g, kind, 1, true));
    } else decoration(g, kind);
  }
  for (const { position: p } of level.anchors ?? []) {
    const g = area(p.x, p.y, p.z);
    line(
      g,
      [
        [0, -1, 0],
        [0.12, -0.46, 0],
        [0, 0, 0],
        [0.14, 0.17, 0.04],
      ],
      0.083,
      wood,
    );
    ball(g, geo, moss, 0, 0, 0, 0.14);
  }
  for (const groupRef of level.crumbles) {
    if (groupRef.look !== "lilypad" && groupRef.look !== "web") continue;
    for (const cell of groupRef.cells) {
      const pad = ball(
        root,
        geo,
        groupRef.look === "lilypad" ? moss : paint(0xd7e0e9),
        cell.x + 0.5,
        cell.y + 1.006,
        cell.z + 0.5,
        0.56,
        0.038,
        0.56,
      );
      updates.push(() => {
        pad.visible = world.get(cell.x, cell.y, cell.z) !== Material.Air;
      });
    }
  }
  const streams = (level.currents ?? []).map((current) => {
    const dots = new T.InstancedMesh(
      geo,
      new T.MeshBasicMaterial({
        color: 0x88eced,
        transparent: true,
        opacity: 0.65,
      }),
      64,
    );
    root.add(dots);
    const dummy = new T.Object3D();
    const { min, max, flow } = current;
    const direction = new T.Vector3().copy(flow).normalize();
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), direction);
    return (frame: RenderFrame, t: number) => {
      dots.visible = frame.objects.flows.includes(current.id);
      if (!dots.visible) return;
      const fraction = (a: number) => a - Math.floor(a);
      for (let i = 0; i < dots.count; i++) {
        dummy.position.set(
          min.x +
            (max.x - min.x) *
              fraction(i * 0.47 + (t * flow.x) / Math.max(0.01, max.x - min.x)),
          min.y +
            (max.y - min.y) *
              fraction(i * 0.17 + (t * flow.y) / Math.max(0.01, max.y - min.y)),
          min.z +
            (max.z - min.z) *
              fraction(i * 0.31 + (t * flow.z) / Math.max(0.01, max.z - min.z)),
        );
        dummy.scale.set(0.02, 0.02, 0.13);
        dummy.updateMatrix();
        dots.setMatrixAt(i, dummy.matrix);
      }
      dots.instanceMatrix.needsUpdate = true;
    };
  });
  for (const hazard of level.hazards) {
    const { min, max } = hazard;
    const isWater = world.get(min.x, 0, min.z) === Material.Water;
    if (isWater) continue;
    const water = paint(0x803b29, 0.18);
    const surface = mesh(
      root,
      new T.PlaneGeometry(max.x - min.x, max.z - min.z),
      water,
      (min.x + max.x) / 2,
      0.36,
      (min.z + max.z) / 2,
    );
    surface.rotation.x = -Math.PI / 2;
    const foam = new T.InstancedMesh(geo, paint(0xdf933a), 42);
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
    if (
      block.look === "lilypad" ||
      block.look === "shell" ||
      block.look === "seed"
    ) {
      const shell = ball(
        g,
        geo,
        block.look === "lilypad"
          ? moss
          : block.look === "seed"
            ? paint(0xd59c46)
            : paint(0xebbb91),
        0,
        0,
        0,
        s.x * 0.5,
        s.y * 0.5,
        s.z * 0.5,
      );
      shell.castShadow = true;
      continue;
    }
    const rock = mesh(
      g,
      new T.DodecahedronGeometry(1, 1),
      block.look === "log" ? wood : mud,
    );
    rock.scale.set(s.x * 0.58, s.y * 0.57, s.z * 0.58);
    rock.castShadow = true;
    ball(g, geo, moss, 0, s.y * 0.46, 0, s.x * 0.38, 0.09, s.z * 0.41);
  }
  for (const mover of level.movers) {
    const { size: s, from: p } = mover;
    const g = group(root, p.x + s.x / 2, p.y + s.y / 2, p.z + s.z / 2);
    solids.set(mover.id, g);
    if (mover.look === "leaf" || mover.look === "lilypad") {
      const leaf = mesh(g, new T.CylinderGeometry(1, 0.91, 1, 24), moss);
      leaf.scale.set(s.x / 2, s.y, s.z / 2);
      leaf.castShadow = true;
      for (let j = -1; j <= 1; j++)
        line(
          g,
          [
            [0, s.y * 0.5, 0],
            [s.x * 0.2 * j, s.y * 0.53, s.z * 0.22],
            [s.x * 0.32 * j, s.y * 0.51, s.z * 0.34],
          ],
          0.024,
          wood,
        );
      continue;
    }
    if (mover.crush || mover.look === "root") {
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
  const tides = (level.tides ?? []).map((t) => tideWarning(root, t));
  const fronts = (level.chases ?? []).map((chase) => {
    const g = group(root);
    const { min, max, axis } = chase;
    if (chase.look === "moray") return moray(g, chase);
    const front = mesh(
      g,
      new T.PlaneGeometry(
        max.z - min.z,
        axis === "x" ? max.y - min.y : max.x - min.x,
      ),
      new T.MeshStandardMaterial({
        color: axis === "x" ? 0x945843 : 0x2790bd,
        transparent: true,
        opacity: 0.75,
        side: T.DoubleSide,
      }),
    );
    front.rotation.y = Math.PI / 2;
    if (axis === "y") front.rotation.z = Math.PI / 2;
    g.position.set(
      (min.x + max.x) / 2,
      (min.y + max.y) / 2,
      (min.z + max.z) / 2,
    );
    return (frame: RenderFrame) => {
      const state = frame.objects.chase;
      g.visible = state?.id === chase.id;
      if (state && g.visible) g.position[axis] = state.front;
    };
  });
  return {
    update(frame: RenderFrame, time: number) {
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
      streams.forEach((fn) => fn(frame, time));
      tides.forEach((fn) => fn(frame, time));
      fronts.forEach((fn) => fn(frame, time));
    },
  };
}
