// The wind in shrubs, hedges and trees, as a part of their shaders. A shrub consists of many copies of a few shapes that don't know of each other,
// so all of it must depend softly on the place in the garden: then leaves, core and berries of a shrub lean as one.

/** The parts of a Three.js material's shader that are changed here. */
interface Shader { vertexShader: string; uniforms: Record<string, { value: unknown }> }

const windTime = { value: 0 }, windForce = { value: 0 };
/** `time` in seconds. `force`: 1 on a usual day, 0 for none. */
export function blow(time: number, force: number): void {
  windTime.value = time;
  windForce.value = force;
}

/**
 * The plant leans with the wind, held at the ground, and swings a little. That happens in gusts that run over the garden, and between them it is
 * nearly calm: plants that move all the time look like creatures. Only within a gust the leaves tremble, hardly to be seen.
 */
export function addWind(shader: Shader): void {
  Object.assign(shader.uniforms, { windTime, windForce });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float windTime, windForce;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      mat4 stand = modelMatrix;
      #ifdef USE_INSTANCING
        stand = modelMatrix * instanceMatrix;
      #endif
      vec3 windAt = (stand * vec4(transformed, 1.0)).xyz;
      float along = dot(windAt.xz, vec2(0.93, 0.36));
      float gust = smoothstep(0.35, 1.0, 0.5 + 0.3 * sin(windTime * 0.55 - along * 0.22) + 0.2 * sin(windTime * 0.31 - along * 0.13 + windAt.z * 0.1));
      float lean = gust * (0.75 + 0.25 * sin(windTime * 2.1 - along * 0.5)) + 0.08 * sin(windTime * 1.1 - along * 0.4);
      float high = max(windAt.y, 0.0), reach = high * high / (high + 0.5); // slowly at first, as a stem bends
      vec3 blown = vec3(0.93, 0.0, 0.36) * lean * reach * 0.09;
      blown.y += gust * 0.004 * sin(windTime * 7.0 + stand[3].x * 9.0 + stand[3].z * 11.0); // each bunch as a whole
      mvPosition.xyz += mat3(viewMatrix) * blown * windForce;
      gl_Position = projectionMatrix * mvPosition;`);
}
