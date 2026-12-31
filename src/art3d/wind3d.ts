// The wind in shrubs, hedges and trees, as a part of their shaders. A shrub consists of many copies of a few shapes that don't know of each other,
// so all of it must depend softly on the place in the garden: then leaves, core and berries of a shrub lean as one.

/** The parts of a Three.js material's shader that are changed here. */
interface Shader {
  vertexShader: string;
  uniforms: Record<string, { value: unknown }>;
}

/** Where the wind blows to, along x and z. The clouds follow it. */
export const WIND_WAY = [0.93, 0.36] as const;

const windTime = { value: 0 };
const windForce = { value: 0 };
/** `time` in seconds. `force`: 1 on a usual day, 0 for none. */
export function blow(time: number, force: number): void {
  windTime.value = time;
  windForce.value = force;
}

/**
 * The plant leans slowly in a gust, held at the ground, and rises again. The gusts run over the garden, and between them it is calm: plants that
 * move all the time look like creatures, and ones that swing look like jelly.
 */
export function addWind(shader: Shader): void {
  Object.assign(shader.uniforms, { windTime, windForce });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float windTime, windForce;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      mat4 stand = modelMatrix;
      #ifdef USE_INSTANCING
        stand = modelMatrix * instanceMatrix;
      #endif
      vec3 windAt = (stand * vec4(transformed, 1.0)).xyz;
      float along = dot(windAt.xz, vec2(${WIND_WAY.join(', ')}));
      float gust = smoothstep(0.35, 1.0, 0.5 + 0.3 * sin(windTime * 0.55 - along * 0.22) + 0.2 * sin(windTime * 0.31 - along * 0.13 + windAt.z * 0.1));
      float high = max(windAt.y, 0.0), reach = high * high / (high + 0.5); // slowly at first, as a stem bends
      vec3 blown = vec3(${WIND_WAY[0]}, 0.0, ${WIND_WAY[1]}) * gust * reach * 0.18;
      mvPosition.xyz += mat3(viewMatrix) * blown * windForce;
      gl_Position = projectionMatrix * mvPosition;`,
    );
}
