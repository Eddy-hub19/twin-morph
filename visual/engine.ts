import * as T from "three";
import { decoration } from "./decoration";
import { cave } from "./cave";
import { garden } from "./garden";
import { pond } from "./pond";
import { dispose, group, type Pose } from "./kit";
import { twin } from "./twin";

export type Stage =
  "cave" | "garden" | "nest" | "nursery" | "store" | "pond" | "reef" | "beach";
export interface Frame {
  players: [Pose, Pose];
  focus: 0 | 1 | "pair";
  morph: number;
}
export function createEngine(
  renderer: T.WebGLRenderer,
  quality: number,
  stage: Stage,
) {
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  const inside =
    stage !== "garden" &&
    stage !== "pond" &&
    stage !== "reef" &&
    stage !== "beach";
  scene.background = new T.Color(inside ? 0x321e42 : 0xfff0ca);
  scene.fog = new T.FogExp2(
    inside ? 0x542e61 : 0xc0e9dc,
    inside ? 0.065 : 0.054,
  );
  const camera = new T.PerspectiveCamera(42, 1, 0.03, 44);
  const tunnel = stage === "cave" ? cave(scene, quality) : null;
  const plants =
    stage !== "pond" &&
    stage !== "cave" &&
    stage !== "reef" &&
    stage !== "beach"
      ? garden(scene, stage, quality)
      : null;
  const lake = stage === "pond" ? pond(scene, quality) : null;
  const form =
    stage === "beach"
      ? "crab"
      : stage === "reef"
        ? "fish"
        : stage === "cave"
          ? "worm"
          : stage === "pond"
            ? "frog"
            : "ant";
  if (stage === "beach") {
    const sand = new T.Mesh(
      new T.PlaneGeometry(30, 30),
      new T.MeshStandardMaterial({ color: 0xf5cd8a }),
    );
    sand.rotation.x = -Math.PI / 2;
    scene.add(sand);
    ["palm", "shells", "tidepool", "anchor", "net"].forEach((kind, i) =>
      decoration(group(scene, (i - 2) * 1.65, 0, -2.1), kind),
    );
  }
  if (stage === "reef") {
    scene.background = new T.Color(0x104772);
    scene.fog = new T.FogExp2(0x137382, 0.094);
    const floor = new T.Mesh(
      new T.PlaneGeometry(30, 30),
      new T.MeshStandardMaterial({ color: 0x458b92 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.54;
    scene.add(floor);
    const coral = new T.InstancedMesh(
      new T.DodecahedronGeometry(1),
      new T.MeshStandardMaterial({ color: 0xff9669 }),
      180,
    );
    const dummy = new T.Object3D();
    for (let i = 0; i < coral.count; i++) {
      const h = 0.28 + Math.cos(i * 2) * 0.12;
      dummy.position.set(
        (i % 30) * 0.44 - 6,
        -0.55 + h,
        -2.2 - Math.floor(i / 30) * 0.54,
      );
      dummy.scale.set(0.25, h * (1 + Math.sin(i * 0.53)), 0.2);
      dummy.updateMatrix();
      coral.setMatrixAt(i, dummy.matrix);
    }
    scene.add(coral);
    ["wreck", "vent", "kelp", "coral", "lantern"].forEach((kind, i) =>
      decoration(group(scene, (i - 2) * 1.65, -0.5, -1.6), kind),
    );
  }
  const players = [0, 1].map((i) => twin(i, form, 16 + quality * 4));
  players.forEach((p) => scene.add(p.root));
  scene.add(
    new T.HemisphereLight(0xfff4d8, inside ? 0xb697ff : 0xcee797, 1.85),
  );
  const sun = new T.DirectionalLight(0xffdeb5, 2.45);
  sun.position.set(2, 5, 3);
  sun.shadow.normalBias = 0.012;
  sun.castShadow = quality > 0;
  renderer.shadowMap.enabled = sun.castShadow;
  sun.shadow.mapSize.setScalar(quality > 1 ? 1024 : 512);
  scene.add(sun, sun.target);
  const rim = new T.PointLight(
    stage === "nursery"
      ? 0xfda4d1
      : stage === "store"
        ? 0xffaa4a
        : inside
          ? 0x4bddff
          : 0xffeda4,
    8,
    6,
  );
  scene.add(rim);
  const target = new T.Vector3();
  const offset = new T.Vector3();
  let time = 0,
    pixelRatio = Math.min(window.devicePixelRatio, [1, 1.25, 1.65, 2][quality]);
  let elapsed = 0,
    frames = 0;
  const resize = () => {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    render(frame: Frame, dt: number) {
      time += dt;
      elapsed += dt;
      frames++;
      if (elapsed > 2) {
        if (frames / elapsed < 42 && pixelRatio > 0.8) {
          pixelRatio = Math.max(0.8, pixelRatio - 0.2);
          resize();
        }
        elapsed = frames = 0;
      }
      players.forEach((actor, i) => {
        const p = frame.players[i];
        actor.update(p, time, dt, frame.morph);
        if (p.state === "dig" && tunnel) {
          tunnel.emit(p.x + Math.sin(p.yaw) * 0.25, 0.25, p.z);
          tunnel.excavate(p.x, 3.8);
        }
      });
      tunnel?.update(time, dt);
      plants?.(time);
      lake?.update(time, dt, frame.players);
      const pair = frame.focus === "pair";
      const focus =
        frame.focus === "pair"
          ? players[0].root.position.clone().lerp(players[1].root.position, 0.5)
          : players[frame.focus].root.position.clone();
      const glow = Math.sin(frame.morph * Math.PI);
      focus.y += 0.33 + 0.32 * glow;
      target.lerp(focus, 1 - Math.exp(-dt * 8));
      const distance =
        (pair ? (stage === "pond" ? 4.6 : 3.84) : 2.2) /
        Math.min(camera.aspect * 0.95, 1);
      offset
        .set(0.42 * Math.sin(frame.morph * 6.28), 0.33 + 0.18 * glow, 1)
        .normalize();
      camera.position
        .copy(target)
        .addScaledVector(offset, distance * (1 - 0.13 * glow));
      camera.lookAt(target);
      sun.target.position.copy(target);
      sun.position.copy(target).add(new T.Vector3(2, 5, 3));
      rim.position.copy(target).add(new T.Vector3(-1, 1, -1));
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      lake?.dispose();
      dispose(scene);
      sun.shadow.dispose();
      renderer.renderLists.dispose();
    },
  };
}
