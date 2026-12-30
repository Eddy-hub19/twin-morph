import * as T from "three";
import type { RenderPlayer } from "@/game3d/contracts/visual";

// Only scene-owned scenery uses this shader. The camera uniform is supplied by
// Three at draw time, after CinematicCamera has applied its final transform.
export function visibility(scenery: T.Group) {
  const centers = [new T.Vector4(), new T.Vector4()];
  const materials = new Set<T.Material>();
  scenery.traverse((node) => {
    if (node instanceof T.Mesh) materials.add(node.material);
  });
  for (const mat of materials) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.twinCenters = { value: centers };
      shader.vertexShader =
        "varying vec3 twinPosition;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
        vec4 worldPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          worldPoint = instanceMatrix * worldPoint;
        #endif
        twinPosition = (modelMatrix * worldPoint).xyz;`,
        );
      shader.fragmentShader =
        `varying vec3 twinPosition;
        uniform vec4 twinCenters[2];
        float cover(vec4 actor) {
          vec3 ray = actor.xyz - cameraPosition;
          vec3 offset = twinPosition - cameraPosition;
          float t = dot(offset, ray) / max(dot(ray,ray), 0.001);
          float radius = actor.w * (0.58 + 0.42 * t);
          float distanceToRay = length(offset - ray * t);
          return (1.0 - smoothstep(radius * 0.72, radius, distanceToRay))
            * step(0.0, t) * step(t, 0.993) * step(actor.y - 0.26, twinPosition.y);
        }
        ` +
        shader.fragmentShader.replace(
          "#include <clipping_planes_fragment>",
          `
        #include <clipping_planes_fragment>
        float hidden = max(cover(twinCenters[0]), cover(twinCenters[1]));
        // Screen-door edge keeps depth writes and original material blending.
        if (hidden > fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711,0.005837))))) discard;
        `,
        );
    };
  }
  return (players: RenderPlayer[], lift: number) => {
    centers[0].w = centers[1].w = 0;
    for (const p of players)
      centers[p.slot].set(p.x, p.y + 0.3 + lift, p.z, 0.78 + lift * 0.35);
  };
}
