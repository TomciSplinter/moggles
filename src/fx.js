import * as THREE from 'three';

/* ---------- VHS / PS2 final pass ---------- */
export const VHSShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uGlitch: { value: 0 },
    uAberr: { value: 0.0016 },
    uScan: { value: 0.14 },
    uNoise: { value: 1.0 },
    uFlash: { value: 0 },
    uFade: { value: 1 },
    uSat: { value: 1.12 },
    uVig: { value: 0.42 },
    uWarp: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime,uGlitch,uAberr,uScan,uNoise,uFlash,uFade,uSat,uVig,uWarp;
    uniform vec2 uRes;
    varying vec2 vUv;
    float h11(float p){ p = fract(p*.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    void main(){
      vec2 uv = vUv;
      vec2 cc = uv - 0.5;
      float r2 = dot(cc,cc);
      uv = 0.5 + cc * (1.0 + uWarp * r2 * 2.5) * (1.0 - uWarp * 0.3);
      float t = uTime;
      uv.x += (sin(uv.y*18.0 + t*1.7)*0.0007 + sin(uv.y*90.0 - t*9.0)*0.00035) * uNoise;
      float band = floor(uv.y*30.0);
      float gk = step(1.0 - uGlitch*0.6, h11(band*1.7 + floor(t*24.0)));
      uv.x += gk * (h11(band + floor(t*30.0)) - 0.5) * 0.14 * uGlitch;
      float roll = fract(t*0.06);
      float trk = smoothstep(0.014, 0.0, abs(uv.y - roll)) * 0.5 * uNoise;
      uv.x += trk * 0.006;
      vec2 d = uv - 0.5;
      float ab = uAberr * (1.0 + uGlitch*7.0) * (0.35 + length(d)*1.8);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + vec2(ab, 0.0)).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - vec2(ab, 0.0)).b;
      vec2 px = vec2(1.0/uRes.x, 0.0);
      vec3 sm = (texture2D(tDiffuse, uv - px*2.0).rgb + texture2D(tDiffuse, uv - px*4.5).rgb) * 0.5;
      float l = dot(col, vec3(0.299,0.587,0.114));
      float ls = dot(sm, vec3(0.299,0.587,0.114));
      col = mix(col, vec3(l) + (sm - vec3(ls)), 0.35);
      float L = dot(col, vec3(0.299,0.587,0.114));
      col = mix(vec3(L), col, uSat);
      col = col * vec3(1.04, 1.0, 0.97) + vec3(0.016, 0.01, 0.026);
      float sl = 0.5 + 0.5 * sin(vUv.y * uRes.y * 3.14159);
      col *= 1.0 - uScan * (1.0 - sl);
      col += trk * 0.22;
      col += (h21(vUv*uRes + fract(t*13.7)*91.0) - 0.5) * 0.055 * uNoise;
      float v = smoothstep(0.95, 0.22, length(d*vec2(1.0,1.15)));
      col *= mix(1.0 - uVig, 1.0, v);
      col = mix(col, vec3(1.0), clamp(uFlash,0.0,1.0));
      col *= 1.0 - uFade;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) col = vec3(0.0);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

/* ---------- sky dome (panorama strip on a sphere, mirrored around) ---------- */
export function makeSky(tex, horizon, { repeat = 2, yaw = 0, bright = 1, top = 0.02 } = {}) {
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: tex },
      uHorizon: { value: new THREE.Color(horizon) },
      uRepeat: { value: repeat },
      uYaw: { value: yaw },
      uBright: { value: bright },
      uTop: { value: top },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tSky; uniform vec3 uHorizon; uniform float uRepeat,uYaw,uBright,uTop;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float u = atan(d.x, -d.z) / 6.2831853 + 0.5 + uYaw;
        float uu = u * uRepeat; uu = abs(fract(uu*0.5)*2.0 - 1.0);
        float el = asin(clamp(d.y, -1.0, 1.0));
        float v = clamp(el / 1.05, 0.0, 1.0);
        vec3 c = texture2D(tSky, vec2(uu, 0.015 + v*(0.985-uTop))).rgb * uBright;
        c = mix(uHorizon, c, smoothstep(-0.04, 0.05, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

/* ---------- infinite checkerboard floor ---------- */
export function makeChecker({ tile = 1.2, fog = 0x8e6bb8, near = 8, far = 70, a = 0.02, b = 0.86 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTile: { value: tile }, uFog: { value: new THREE.Color(fog) },
      uNear: { value: near }, uFar: { value: far },
      uA: { value: new THREE.Color().setScalar(a) }, uB: { value: new THREE.Color().setScalar(b) },
    },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform float uTile,uNear,uFar; uniform vec3 uFog,uA,uB; varying vec3 vW;
      void main(){
        vec2 p = vW.xz / uTile;
        vec2 f = fract(p) - 0.5;
        float c = step(0.0, f.x*f.y);
        vec2 w = fwidth(p);
        float aa = clamp(max(w.x, w.y) * 1.2, 0.0, 1.0);
        c = mix(c, 0.5, aa);
        vec3 col = mix(uA, uB, c);
        float dist = length(vW.xz - cameraPosition.xz);
        col = mix(col, uFog, smoothstep(uNear, uFar, dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat);
  m.rotation.x = -Math.PI / 2;
  return m;
}

/* ---------- small canvas helpers ---------- */
export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

export function blobTexture() {
  return canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}

export function blob(tex, w = 1, d = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 2;
  return m;
}

export function softDot() {
  return canvasTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}

/* neon sign text on a transparent canvas */
export function neonTex(text, { color = '#ff3d8b', font = '400 150px Anton, Impact, sans-serif', w = 1024, h = 256, glow = 28, stroke = '#fff' } = {}) {
  return canvasTex(w, h, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
    g.shadowColor = color; g.shadowBlur = glow; g.fillStyle = color;
    for (let i = 0; i < 3; i++) g.fillText(text, w / 2, h / 2 + 6);
    g.shadowBlur = 0; g.lineWidth = 3; g.strokeStyle = stroke; g.strokeText(text, w / 2, h / 2 + 6);
  });
}

export function signMesh(tex, w, h, intensity = 1.6) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  mat.color.setScalar(intensity);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

export const ease = {
  io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  o3: (t) => 1 - Math.pow(1 - t, 3),
  i2: (t) => t * t,
  o2: (t) => 1 - (1 - t) * (1 - t),
  ob: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
