import * as T from "three";
import { own } from "./kit";
import type { GameView, RenderFrame } from "@/game3d/contracts/visual";
import type { Vec3 } from "@/shared/sim3d/types";
import { marineEnemy } from "./marine";
import { ball, group, halo, line, mesh, paint, shine, smooth } from "./kit";

export function objects(root: T.Group, view: GameView) {
  const { level } = view;
  const map = halo();
  const geo = new T.SphereGeometry(1, 14, 10);
  const gold = paint(0xffa346);
  const wood = paint(0x714150);
  const milk = paint(0xffecbb);
  const teal = paint(0x4af5ee);
  teal.emissive.set(0x169499);
  const violet = paint(0xce75ff);
  own(root, map, geo, gold, wood, milk, teal, violet);
  const ring = new T.TorusGeometry(1, 0.07, 7, 28);
  const list: ((frame: RenderFrame, t: number, dt: number) => void)[] = [];
  const place = (p: Vec3) => group(root, p.x, p.y, p.z);
  const hoop = (g: T.Group, mat: T.Material, r: number, y: number) => {
    const m = mesh(g, ring, mat, 0, y, 0);
    m.rotation.x = Math.PI / 2;
    m.scale.setScalar(r);
    return m;
  };
  for (const p of level.plates) {
    const g = place(p.position);
    const plate = mesh(g, new T.CylinderGeometry(0.57, 0.6, 0.13, 28), wood);
    const rim = hoop(g, gold, 0.55, 0.08);
    if (p.heavy) hoop(g, wood, 0.41, 0.17);
    const light = shine(g, map, 0x58eeff, 0, 0.15, 0, 1.8);
    list.push(({ objects }, t, dt) => {
      const active = objects.pressedPlates.includes(p.id);
      plate.position.y = smooth(plate.position.y, active ? 0.015 : 0.09, dt);
      rim.position.y = plate.position.y + 0.07;
      rim.material = active ? teal : gold;
      light.visible = active;
    });
  }
  for (const lever of level.levers) {
    const g = place(lever.position);
    const arm = group(g, 0, 0.12);
    ball(g, geo, wood, 0, 0.08, 0, 0.25, 0.15, 0.18);
    line(
      arm,
      [
        [0, 0, 0],
        [0, 0.3, 0],
        [0, 0.67, 0],
      ],
      0.056,
      gold,
    );
    const knob = ball(arm, geo, gold, 0, 0.68, 0, 0.144);
    list.push(({ objects }, t, dt) => {
      const active = objects.latched.includes(lever.id);
      arm.rotation.z = smooth(arm.rotation.z, active ? -0.73 : 0.73, dt);
      knob.material = active ? teal : gold;
    });
  }
  for (const s of level.sockets) {
    const g = place(s.position);
    const rim = hoop(g, gold, 0.39, 0.08);
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * Math.PI) / 7;
      ball(
        g,
        geo,
        wood,
        0.34 * Math.sin(a),
        0.08,
        0.34 * Math.cos(a),
        0.09,
        0.14,
        0.08,
      ).rotation.z = -Math.sin(a) * 0.4;
    }
    list.push(({ objects }) => {
      rim.material = objects.latched.includes(s.id) ? teal : gold;
    });
  }
  for (const item of level.carryables) {
    const g = place(item.position);
    if (item.look === "egg" || item.look === "pearl" || item.look === "crumb") {
      ball(
        g,
        geo,
        item.look === "crumb" ? gold : milk,
        0,
        0.16,
        0,
        0.17,
        item.look === "egg" ? 0.24 : 0.17,
        0.17,
      );
    } else if (item.look === "shell" || item.look === "stone") {
      const shell = mesh(
        g,
        new T.DodecahedronGeometry(0.2, 1),
        item.look === "shell" ? milk : wood,
        0,
        0.2,
        0,
      );
      shell.scale.set(1.2, 0.8, 1);
    } else if (item.heavy || item.look === "branch" || item.look === "log") {
      line(
        g,
        [
          [0, 0, -0.85],
          [0.08, 0.09, 0],
          [0, 0, 0.85],
        ],
        0.12,
        wood,
      );
      line(
        g,
        [
          [0.08, 0.09, 0],
          [0.26, 0.13, 0.36],
          [0.41, 0.23, 0.47],
        ],
        0.045,
        wood,
      );
    } else if (
      item.look === "leaf" ||
      item.look === "lilypad" ||
      (!item.look && item.id.startsWith("leaf"))
    ) {
      ball(g, geo, paint(0x68c455), 0, 0.08, 0, 0.39, 0.057, 0.22);
      line(
        g,
        [
          [-0.37, 0.11, 0],
          [0, 0.14, 0],
          [0.36, 0.11, 0],
        ],
        0.013,
        milk,
      );
    } else {
      ball(g, geo, gold, 0, 0.15, 0, 0.13, 0.19, 0.13);
      line(
        g,
        [
          [0, 0.29, 0],
          [0.06, 0.38, 0],
          [0.14, 0.39, 0],
        ],
        0.025,
        wood,
      );
      ball(g, geo, teal, 0.12, 0.4, 0, 0.09, 0.035, 0.052);
    }
    list.push((frame, t) => {
      const { carryables } = frame;
      const state = carryables.find((i) => i.id === item.id);
      g.visible = !!state;
      if (state) {
        g.position.copy(state);
        if (
          item.heavy &&
          !state.helperId &&
          item.look !== "egg" &&
          item.look !== "pearl"
        )
          g.position.y += 0.12;
        if (state.carrierId) {
          const carrier = frame.players.find((p) => p.id === state.carrierId);
          const helper = frame.players.find((p) => p.id === state.helperId);
          if (carrier && !item.heavy)
            g.position.set(carrier.x, carrier.y + 0.65, carrier.z);
          if (carrier && helper)
            g.rotation.y = Math.atan2(
              helper.x - carrier.x,
              helper.z - carrier.z,
            );
        }
      }
      if (!item.heavy) g.rotation.y = t;
    });
  }
  for (const c of level.crystals) {
    const g = place(c.position);
    const gem = mesh(
      g,
      new T.OctahedronGeometry(0.25),
      c.secret ? violet : teal,
      0,
      0.45,
    );
    gem.scale.y = 1.48;
    const glow = shine(
      g,
      map,
      c.secret ? 0xcc86ff : 0x50fff0,
      0,
      0.44,
      0,
      1.74,
    );
    list.push(({ objects }, t) => {
      g.visible = !objects.collectedCrystals.includes(c.id);
      gem.rotation.y = t * 1.6;
      gem.position.y = 0.46 + 0.06 * Math.sin(t * 2);
      glow.material.opacity = 0.45 + 0.14 * Math.sin(t * 3);
    });
  }
  for (const cp of level.checkpoints) {
    const g = place(cp.position);
    const rim = hoop(g, violet, 0.53, 0.03);
    const light = shine(g, map, 0xd39bff, 0, 0.2, 0, 1.7);
    list.push(({ objects }, t) => {
      const active = objects.checkpointId === cp.id;
      rim.material = active ? teal : violet;
      light.material.opacity = active ? 0.69 : 0.24 + 0.1 * Math.sin(t * 2);
    });
  }
  const gates = new Set<string>();
  for (const gate of level.gates) {
    const cell = gate.cells[0];
    if (!cell || gates.has(cell.x + ":" + cell.z)) continue;
    gates.add(cell.x + ":" + cell.z);
    const width = Math.max(...gate.cells.map((c) => c.z)) - cell.z + 1;
    const height = Math.max(...gate.cells.map((c) => c.y)) - cell.y + 1;
    const g = group(root, cell.x + 0.5, cell.y, cell.z + width / 2);
    const posts = width * 3;
    for (let i = 0; i < posts; i++) {
      const z = (i + 0.5) / 3 - width / 2;
      line(
        g,
        [
          [0, 0, z],
          [0.2, 0.62, z + 0.13],
          [-0.16, 1.3, z - 0.14],
          [0.09, height - 0.1, z],
        ],
        0.117,
        wood,
      );
    }
    const light = shine(g, map, 0xffb058, 0, 0.55, 0, 1.8);
    list.push((frame, t, dt) => {
      const closed = view.world.get(cell.x, cell.y, cell.z) !== 0;
      const local = frame.players.find((p) => p.isLocal);
      const visibility =
        local &&
        Math.hypot(local.x - g.position.x, local.z - g.position.z) < 2.9
          ? 0.36
          : 1;
      g.scale.y = smooth(g.scale.y, closed ? visibility : 0, dt, 7);
      g.visible = g.scale.y > 0.02;
      light.material.opacity = 0.37 + 0.12 * Math.sin(t * 3);
    });
  }
  const cocoon = place(level.cocoon.position);
  const shell = ball(cocoon, geo, milk, 0, 0.83, 0, 0.71, 0.83, 0.71);
  const silk = paint(0xffc06e);
  for (let i = 0; i < 8; i++) {
    const wire = hoop(cocoon, silk, 0.72, 0.83);
    wire.rotation.y = i * 0.81;
    wire.rotation.x = 0.55 + i * 0.17;
  }
  const glow = shine(cocoon, map, 0xffd270, 0, 0.93, 0, 3.5);
  list.push(({ objects, phase }, t) => {
    const active = level.cocoon.requires.every((id) =>
      objects.latched.includes(id),
    );
    const pulse = objects.cocoonProgress;
    glow.material.opacity = active ? 0.42 + 0.44 * pulse : 0.1;
    shell.material = active ? gold : milk;
    cocoon.scale.setScalar(
      1 + (0.02 + 0.07 * pulse) * Math.sin(t * (2 + pulse * 8)),
    );
    cocoon.rotation.y = t * (0.3 + pulse * 2);
    cocoon.visible = phase === "playing";
  });
  for (const e of level.enemies) {
    const g = place(e.from);
    if (e.kind === "jelly" || e.kind === "gull") {
      list.push(marineEnemy(g, e.id, e.kind));
      continue;
    }
    const shell = paint(0x583883, 0.28);
    const eyes = paint(0xff6637);
    ball(g, geo, shell, 0, 0.34, -0.06, 0.33, 0.25, 0.36);
    ball(g, geo, wood, 0, 0.28, 0.22, 0.22, 0.16, 0.17);
    const legs: T.Group[] = [];
    if (e.kind === "pike") {
      ball(g, geo, teal, 0, 0.31, -0.16, 0.17, 0.2, 0.49);
      ball(g, geo, gold, 0, 0.35, -0.56, 0.063, 0.21, 0.17);
    }
    if (e.kind === "centipede")
      for (let i = 1; i <= 6; i++) {
        ball(g, geo, shell, 0, 0.28, -i * 0.17, 0.19, 0.16, 0.2);
      }
    for (const s of [-1, 1]) {
      ball(g, geo, eyes, s * 0.108, 0.33, 0.35, 0.051);
      line(
        g,
        [
          [s * 0.06, 0.32, 0.28],
          [s * 0.17, 0.49, 0.31],
          [s * 0.23, 0.55, 0.36],
        ],
        0.018,
        gold,
      );
      if (e.kind === "dragonfly")
        ball(g, geo, milk, s * 0.4, 0.36, -0.08, 0.43, 0.04, 0.17);
      if (e.kind === "pike" || e.kind === "dragonfly") continue;
      for (let i = 0; i < (e.kind === "spider" ? 4 : 3); i++) {
        const leg = group(g, s * 0.175, 0.23, 0.17 - i * 0.16);
        line(
          leg,
          [
            [0, 0, 0],
            [s * 0.158, 0.09, 0],
            [s * 0.224, -0.205, 0],
          ],
          0.033,
          wood,
        );
        legs.push(leg);
      }
    }
    list.push(({ enemies, objects }, t, dt) => {
      const state = enemies.find((o) => o.id === e.id);
      g.visible = !!state;
      if (!state) return;
      g.position.copy(state);
      g.rotation.y = state.yaw;
      const sleep =
        state.stunned || (e.calmedBy && objects.latched.includes(e.calmedBy));
      g.rotation.z = state.stunned ? 0.42 : 0;
      g.scale.y = smooth(g.scale.y, sleep ? 0.55 : 1, dt);
      eyes.emissive.set(state.alert ? 0xff3500 : 0);
      shell.emissive.set(state.alert ? 0x61100e : 0);
      legs.forEach(
        (l, i) =>
          (l.rotation.y = sleep
            ? 0
            : 0.48 * Math.sin(t * (state.alert ? 17 : 8) + i * Math.PI)),
      );
    });
  }
  return (frame: RenderFrame, t: number, dt: number) =>
    list.forEach((fn) => fn(frame, t, dt));
}
