// Frozen sea: dark ice with fbm cracks, pale floes and a cold moon glitter.
import * as THREE from 'three';

const VERT = `
varying vec3 vPos;
varying vec3 vWorld;
void main() {
  vPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = `
precision highp float;
varying vec3 vPos;
varying vec3 vWorld;
uniform float u_time;
uniform vec3 u_cam;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec2 p = vWorld.xz * 0.004;
  float n = fbm(p);
  // ice plates: pale where the noise is high, deep blue-green where low
  vec3 deep = vec3(0.03, 0.09, 0.16);
  vec3 pale = vec3(0.55, 0.68, 0.78);
  vec3 col = mix(deep, pale, smoothstep(0.35, 0.75, n));
  // crack ridges: sharp lines where the ridged noise is near zero
  float ridge = abs(fbm(p * 2.7 + 3.1) - 0.5) * 2.0;
  float crack = smoothstep(0.06, 0.0, ridge);
  col = mix(col, vec3(0.85, 0.92, 0.97), crack * 0.55);
  // slow drift shimmer
  float shimmer = fbm(p * 3.0 + vec2(u_time * 0.01, 0.0));
  col += vec3(0.03, 0.05, 0.07) * shimmer;
  // moon glitter: sparkle toward the camera
  vec3 toCam = normalize(u_cam - vWorld);
  float glitter = pow(max(0.0, 1.0 - abs(toCam.y)), 3.0) * fbm(vWorld.xz * 0.35);
  col += vec3(0.35, 0.45, 0.55) * glitter * 0.25;
  // fade to the fog colour at the horizon so the sea meets the sky
  float dist = length(u_cam - vWorld);
  col = mix(col, vec3(0.05, 0.09, 0.18), smoothstep(2500.0, 5500.0, dist));
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSea() {
  const uniforms = { u_time: { value: 0 }, u_cam: { value: new THREE.Vector3() } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000, 1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  return {
    mesh,
    setTime(t, camPos) {
      uniforms.u_time.value = t;
      uniforms.u_cam.value.copy(camPos);
    },
  };
}
