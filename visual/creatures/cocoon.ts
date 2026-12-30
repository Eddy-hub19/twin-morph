import * as T from "three";

export function createCocoon() {
  const root = new T.Group();
  const silk = new T.Group();
  root.add(silk);
  const casing = new T.MeshStandardMaterial({ color: 0xffe2ab, roughness: 0.54 });
  const thread = new T.MeshStandardMaterial({ color: 0xfffaf0 });
  const oval = new T.SphereGeometry(1, 24, 16);
  const core = new T.Mesh(oval, casing);
  core.scale.set(0.48, 0.68, 0.48);
  core.position.y = 0.68;
  core.castShadow = true;
  silk.add(core);

  const strands = Array.from({ length: 3 }, (_, index) => {
    const points = Array.from({ length: 65 }, (_, i) => {
      const latitude = (i / 64 - 0.5) * 2.7;
      const angle = i / 64 * Math.PI * 8 + index * Math.PI * 2 / 3;
      const radius = 0.49 * Math.cos(latitude);
      return new T.Vector3(
        radius * Math.sin(angle),
        0.68 + 0.68 * Math.sin(latitude),
        radius * Math.cos(angle),
      );
    });
    const curve = new T.CatmullRomCurve3(points);
    const strand = new T.Mesh(new T.TubeGeometry(curve, 96, 0.014, 6), thread);
    silk.add(strand);
    return strand;
  });

  return {
    root,
    update(progress: number, time: number, dt: number) {
      const pulse = Math.sin(time * (3 + progress * 5));
      const glow = progress * (0.82 + pulse * 0.18);
      casing.emissive.setRGB(glow, glow * 0.46, glow * 0.12);
      thread.emissive.setRGB(glow * 0.22, glow * 0.86, glow);
      silk.scale.setScalar(1 + progress * (0.08 + 0.045 * pulse));
      for (const strand of strands) {
        strand.rotation.y += dt * progress * 1.6;
        strand.scale.x = strand.scale.z = 1 + progress * (0.05 + 0.035 * pulse);
      }
    },
    dispose() {
      oval.dispose();
      casing.dispose();
      thread.dispose();
      for (const strand of strands) strand.geometry.dispose();
    },
  };
}
