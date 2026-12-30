import * as T from "three";
import { worm, type Pose } from "./worm";
import { cave } from "./cave";

export interface Frame {
  players: [Pose, Pose];
  focus: 0 | 1 | "pair";
  morph: number;
  distance?: number;
  shake?: number;
}

export function createEngine(canvas: HTMLCanvasElement, quality = 2) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: quality > 0 });
  const scene = new T.Scene();
  scene.background = new T.Color(0x301c3e);
  scene.fog = new T.FogExp2(0x482553, 0.065);
  const camera = new T.PerspectiveCamera(42, 1, 0.04, 45);
  const world = cave(scene, quality);
  const players = [
    worm(0xff9262, 16 + quality * 4),
    worm(0x42c9ce, 16 + quality * 4),
  ];
  players.forEach((p) => scene.add(p.root));
  scene.add(new T.HemisphereLight(0xffeac7, 0x9574dc, 1.65));
  const sun = new T.DirectionalLight(0xffce99, 2.4);
  sun.position.set(2, 5, 3);
  sun.castShadow = quality > 0;
  renderer.shadowMap.enabled = sun.castShadow;
  sun.shadow.mapSize.setScalar(quality > 1 ? 1024 : 512);
  scene.add(sun, sun.target);
  const rim = new T.PointLight(0x48dbff, 12, 6);
  scene.add(rim);
  const target = new T.Vector3();
  const offset = new T.Vector3();
  const ray = new T.Raycaster();
  let time = 0,
    distance = 7.6,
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
    excavate: world.excavate,
    render(frame: Frame, delta: number) {
      const dt = Math.min(0.08, delta);
      time += dt;
      elapsed += delta;
      frames++;
      if (elapsed > 2) {
        if (frames / elapsed < 42 && pixelRatio > 0.8) {
          pixelRatio = Math.max(0.8, pixelRatio - 0.2);
          resize();
        }
        elapsed = frames = 0;
      }
      players.forEach((actor, i) => {
        const pose = frame.players[i];
        actor.update(pose, time, dt, frame.morph);
        if (pose.state === "dig" || frame.morph > 0)
          world.emit(pose.x + pose.facing * 0.46, pose.y + 0.32, pose.z);
      });
      world.update(time, dt);
      const focus =
        frame.focus === "pair"
          ? players[0].root.position.clone().lerp(players[1].root.position, 0.5)
          : players[frame.focus].root.position.clone();
      focus.y += 0.53;
      if (frame.focus === "pair") focus.x -= frame.players[0].facing * Math.min(0.8, camera.aspect * 0.85);
      target.lerp(focus, 1 - Math.exp(-dt * 6));
      const glow = Math.sin(frame.morph * Math.PI);
      const desired = frame.distance ?? (frame.focus === "pair" ? 7.6 : 4.8);
      distance +=
        (desired / Math.min(camera.aspect * 0.96, 1) - distance) *
        (1 - Math.exp(-dt * 4));
      offset.set(0.29 * glow, 0.22 + 0.13 * glow, 1).normalize();
      ray.set(target, offset);
      const obstacle = ray
        .intersectObjects([world.tunnel], false)
        .find((hit) => hit.object instanceof T.Mesh);
      const safe = obstacle
        ? Math.max(0.1, obstacle.distance - 0.14)
        : Infinity;
      camera.position
        .copy(target)
        .addScaledVector(offset, Math.min(safe, distance - glow));
      camera.position.y += Math.sin(time * 53) * (frame.shake ?? 0);
      camera.lookAt(target);
      sun.target.position.copy(target);
      sun.position.copy(target).add(new T.Vector3(2, 5, 3));
      rim.position.copy(target).add(new T.Vector3(-1, 1, -1));
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      const resources = new Set<{ dispose(): void }>();
      scene.traverse((item) => {
        if (item instanceof T.InstancedMesh) resources.add(item);
        if (
          item instanceof T.Mesh ||
          item instanceof T.Points ||
          item instanceof T.Sprite
        ) {
          resources.add(item.geometry);
          resources.add(item.material);
          if (item.material.map) resources.add(item.material.map);
        }
      });
      resources.forEach((resource) => resource.dispose());
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}
