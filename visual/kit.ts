import * as T from "three";
export type Species = "worm" | "ant" | "frog" | "fish" | "crab";
export type Motion =
  | "idle"
  | "movement"
  | "sprint"
  | "scuttle"
  | "pinch"
  | "dig"
  | "dash"
  | "interaction"
  | "damage"
  | "morph"
  | "climb"
  | "carry"
  | "brace"
  | "fall"
  | "jump"
  | "land"
  | "swim"
  | "tongue"
  | "sleep";
export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  state: Motion;
  pitch?: number;
  target?: T.Vector3;
  extension?: number;
  showSeed?: boolean;
}
export type Rig = {
  root: T.Group;
  update: (p: Pose, t: number, dt: number, glow: number) => void;
};
export const colors = [0xff7999, 0x58cbff];
export const smooth = (from: number, to: number, dt: number, rate = 10) =>
  T.MathUtils.damp(from, to, rate, dt);
export const paint = (color: number, roughness = 0.48) =>
  new T.MeshStandardMaterial({ color, roughness });
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function mesh(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  mat: T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function ball(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  a: number,
  b = a,
  c = a,
) {
  const m = mesh(parent, geo, mat, x, y, z);
  m.scale.set(a, b, c);
  return m;
}
export function line(
  parent: T.Object3D,
  points: number[][],
  radius: number,
  mat: T.Material,
  segments = 12,
) {
  const curve = new T.CatmullRomCurve3(
    points.map(([x, y, z]) => new T.Vector3(x, y, z)),
  );
  return mesh(parent, new T.TubeGeometry(curve, segments, radius, 6), mat);
}
export function eyes(
  head: T.Group,
  geo: T.BufferGeometry,
  x: number,
  y: number,
  z: number,
  size: number,
  angle: number,
) {
  const iris = paint(0x241932, 0.19);
  const light = new T.MeshBasicMaterial({ color: 0xfff9df });
  const eyes = [-1, 1].map((side) => {
    const eye = group(head, side * x, y, z);
    eye.rotation.y = angle * side;
    ball(eye, geo, iris, 0, 0, 0, size * 0.85, size, size * 0.58);
    ball(eye, geo, light, -size * 0.25, size * 0.35, size * 0.49, size * 0.24);
    ball(eye, geo, light, size * 0.3, -size * 0.16, size * 0.52, size * 0.1);
    return eye;
  });
  return (t: number, closed: number) => {
    const blink = Math.max(0, 1 - Math.abs((t % 4.2) - 2) / 0.12);
    for (const eye of eyes) eye.scale.y = 1 - 0.94 * Math.max(blink, closed);
  };
}
// Optional props and swappable materials can be absent from the mesh tree.
const owned = new WeakMap<T.Object3D, Set<{ dispose(): void }>>();
export function own(owner: T.Object3D, ...resources: { dispose(): void }[]) {
  const pool = owned.get(owner) ?? new Set<{ dispose(): void }>();
  for (const resource of resources) pool.add(resource);
  owned.set(owner, pool);
}
export function dispose(root: T.Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((o) => {
    owned.get(o)?.forEach((resource) => resources.add(resource));
    owned.delete(o);
    if (o instanceof T.InstancedMesh) resources.add(o);
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) resources.add(o.geometry);
      for (const mat of [o.material].flat()) {
        resources.add(mat);
        for (const val of Object.values(mat))
          if (val instanceof T.Texture) resources.add(val);
      }
    }
  });
  resources.forEach((r) => r.dispose());
}
export function halo() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "white");
  grad.addColorStop(0.35, "rgba(255,255,255,.45)");
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(canvas);
}
export function shine(
  parent: T.Object3D,
  map: T.Texture,
  color: number,
  x: number,
  y: number,
  z: number,
  size: number,
) {
  const light = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  light.position.set(x, y, z);
  light.scale.setScalar(size);
  parent.add(light);
  return light;
}
