import * as T from "three";

export type Pose = {
  x: number;
  y: number;
  z: number;
  speed: number;
  facing: 1 | -1;
  state:
    "idle" | "movement" | "sprint" | "dig" | "interaction" | "damage" | "morph";
};

export function worm(color: number, detail: number) {
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  const skin = new T.MeshStandardMaterial({ color, roughness: 0.48 });
  const belly = new T.MeshStandardMaterial({ color: 0xffe2ab });
  const dark = new T.MeshStandardMaterial({ color: 0x281731, roughness: 0.25 });
  const white = new T.MeshBasicMaterial({ color: 0xfffaf0 });
  const blush = new T.MeshStandardMaterial({ color: 0xff745f });
  const ball = new T.SphereGeometry(1, detail, detail / 2);
  const piece = (
    parent: T.Group,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
  ) => {
    const m = new T.Mesh(ball, mat);
    m.scale.set(a, b, c);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const links = Array.from({ length: 9 }, (_, i) => {
    const joint = new T.Group();
    body.add(joint);
    const r = 0.21 + 0.09 * Math.sin((i + 1) * 0.31);
    piece(joint, skin, 0, 0, 0, 0.235, r, r);
    piece(joint, belly, 0, -r * 0.52, 0, 0.213, r * 0.51, r * 0.89);
    return joint;
  });
  const head = new T.Group();
  body.add(head);
  const face = piece(head, skin, 0, 0, 0, 0.444, 0.43, 0.416);
  const vertices = face.geometry.clone();
  face.geometry = vertices;
  const points = vertices.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const width = 1 - 0.13 * points.getY(i);
    points.setXYZ(
      i,
      points.getX(i) * width,
      points.getY(i),
      points.getZ(i) * width,
    );
  }
  vertices.computeVertexNormals();
  const eyes: T.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = new T.Group();
    head.add(eye);
    eye.position.set(0.19 * side, 0.065, 0.358);
    eye.rotation.y = 0.45 * side;
    piece(eye, dark, 0, 0, 0, 0.093, 0.123, 0.054);
    piece(eye, white, -0.026, 0.046, 0.047, 0.027, 0.03, 0.013);
    piece(eye, white, 0.031, -0.023, 0.051, 0.012, 0.012, 0.008);
    eyes.push(eye);
    piece(
      head,
      blush,
      0.276 * side,
      -0.096,
      0.294,
      0.076,
      0.037,
      0.032,
    ).rotation.y = 0.65 * side;
    for (let i = 0; i < 3; i++)
      piece(
        head,
        belly,
        side * (0.23 + i * 0.042),
        -0.09,
        0.324 - i * 0.033,
        0.011,
        0.011,
        0.01,
      );
  }
  const smile = new T.CatmullRomCurve3([
    new T.Vector3(-0.071, -0.077, 0.412),
    new T.Vector3(0, -0.116, 0.41),
    new T.Vector3(0.071, -0.077, 0.412),
  ]);
  const mouth = new T.Mesh(new T.TubeGeometry(smile, 12, 0.012, 6), dark);
  head.add(mouth);
  const sprout = new T.Group();
  head.add(sprout);
  sprout.position.y = 0.4;
  for (const side of [-1, 1]) {
    const leaf = piece(
      sprout,
      belly,
      side * 0.058,
      0.056,
      0,
      0.046,
      0.097,
      0.033,
    );
    leaf.rotation.z = -side * 0.73;
  }
  let phase = 0,
    stride = 0,
    dig = 0,
    hit = 0,
    joy = 0,
    turn = 0;
  return {
    root,
    update(p: Pose, time: number, dt: number, morph: number) {
      const blend = 1 - Math.exp(-dt * 9);
      stride += (Math.min(1, Math.abs(p.speed)) - stride) * blend;
      dig += (Number(p.state === "dig") - dig) * blend;
      joy += (Number(p.state === "interaction") - joy) * blend;
      hit += (Number(p.state === "damage") - hit) * blend;
      turn += (p.facing - turn) * blend;
      phase += dt * (1.8 + stride * 7 + dig * 6);
      root.position.set(p.x, p.y, p.z);
      body.rotation.y = ((1 - turn) * Math.PI) / 2;
      const breath = Math.sin(time * 2.6) * 0.025;
      const glow = Math.sin(morph * Math.PI);
      skin.emissive.setRGB(glow * 0.8 + hit, glow * 0.55, glow * 0.15);
      body.scale.set(
        1 + glow * 0.17,
        1 + breath + glow * 0.24,
        1 + glow * 0.12,
      );
      const wave = stride * 0.11 + dig * 0.06;
      links.forEach((joint, i) => {
        const pulse = phase - i * 0.75;
        joint.position.set(
          -0.32 - i * 0.255 + wave * Math.sin(pulse),
          0.27 + wave * (1 + Math.cos(pulse)),
          0.09 * stride * Math.sin(pulse),
        );
        joint.rotation.z = 0.26 * stride * Math.sin(pulse);
        joint.scale.y = 1 - 0.12 * stride * Math.cos(pulse);
      });
      head.position.set(
        0.06 + wave * Math.sin(phase),
        0.52 +
          breath +
          0.065 * stride * Math.cos(phase) -
          dig * 0.13 +
          joy * 0.12,
        0,
      );
      head.rotation.y = (0.72 + 0.13 * Math.sin(phase) - dig * 0.55) * turn - body.rotation.y;
      head.rotation.z = joy * 0.18 + hit * 0.32;
      head.rotation.x = dig * 0.42 - joy * 0.14;
      sprout.rotation.z = 0.23 * Math.sin(phase) + stride * 0.22;
      const blink = Math.max(0, 1 - Math.abs((time % 4) - 2) / 0.12);
      for (const eye of eyes)
        eye.scale.y = 1 - 0.94 * Math.max(blink, hit, joy * 0.8);
      mouth.scale.y = 1 + joy * 0.5;
    },
  };
}
