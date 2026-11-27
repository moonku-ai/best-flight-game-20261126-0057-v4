// Polar night sky dome: indigo gradient, animated aurora curtains (fbm), stars, moon.
// Pure function of u_time (the sim clock), so a frozen ?t= still is deterministic.
import * as THREE from 'three';

const VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w;
}
`;

const FRAG = `
precision highp float;
varying vec3 vDir;
uniform float u_time;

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
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.1, 1.0);
  // deep indigo zenith to teal horizon
  vec3 col = mix(vec3(0.055, 0.10, 0.22), vec3(0.02, 0.03, 0.09), smoothstep(0.0, 0.7, h));
  col = mix(vec3(0.10, 0.16, 0.28), col, smoothstep(-0.05, 0.25, h));
  // aurora curtains: warped fbm bands across the northern sky
  vec2 ap = vec2(d.x * 2.2 + d.z * 1.4, d.y * 3.0);
  float warp = fbm(ap * 1.5 + vec2(u_time * 0.02, u_time * 0.008));
  float band = fbm(ap + vec2(warp * 2.2, u_time * 0.03));
  float curtain = smoothstep(0.45, 0.75, band) * smoothstep(0.05, 0.35, d.y) * smoothstep(0.95, 0.45, d.y);
  vec3 aurora = mix(vec3(0.10, 0.85, 0.45), vec3(0.15, 0.55, 0.85), smoothstep(0.5, 0.9, band));
  col += aurora * curtain * 0.85;
  float band2 = fbm(ap * 1.7 + vec2(-u_time * 0.015, 4.7));
  float curtain2 = smoothstep(0.55, 0.8, band2) * smoothstep(0.15, 0.4, d.y) * smoothstep(0.8, 0.4, d.y);
  col += vec3(0.35, 0.95, 0.55) * curtain2 * 0.35;
  // stars: hash grid on the direction, only above the horizon
  vec2 sp = d.xz / max(0.08, d.y + 0.15) * 40.0;
  vec2 cell = floor(sp);
  float star = step(0.992, hash(cell));
  float twinkle = 0.6 + 0.4 * sin(u_time * 2.0 + hash(cell + 7.0) * 40.0);
  col += vec3(0.9, 0.95, 1.0) * star * twinkle * smoothstep(0.08, 0.4, d.y) * 0.8;
  // moon disc, low in the east
  vec3 moonDir = normalize(vec3(0.75, 0.42, -0.5));
  float m = smoothstep(0.9993, 0.9997, dot(d, moonDir));
  float glow = pow(max(dot(d, moonDir), 0.0), 220.0) * 0.35;
  col += vec3(0.95, 0.96, 0.9) * m + vec3(0.5, 0.55, 0.65) * glow;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSky() {
  const uniforms = { u_time: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 20), material);
  mesh.frustumCulled = false;
  return {
    mesh,
    setTime(t) { uniforms.u_time.value = t; },
  };
}
