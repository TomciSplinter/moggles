import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeSky, canvasTex, blob, softDot, neonTex, signMesh } from './fx.js';
import { Don } from './character.js';
import { segs, CamPath, sstep, range, lerp, easeIO, easeO, easeI, rng, Bills } from './tl.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rep(tex, rx, ry) { const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t; }
function box(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
function plane(w, h, mat, parent) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); parent.add(m); return m; }
function proxy(parent, w, h, d, pos, kind, extra = {}) {
  const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  p.position.copy(pos); p.userData = { kind, ...extra }; parent.add(p); return p;
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpA = (a, b, t) => a + wrapA(b - a) * t;
const bump = (p, a, b, c, d) => sstep(a, b, p) * (1 - sstep(c, d, p));
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q0 = new THREE.Quaternion();

export function buildWorld(A) {
  const T = A.tex;
  for (const k of Object.keys(T)) { T[k].colorSpace = THREE.SRGBColorSpace; T[k].anisotropy = 4; }
  const blobT = A.blobTex;
  const DOT = softDot();
  const PROTO = A.don;
  const hipsAt = (c, t) => PROTO.hipsAt(c, t, new THREE.Vector3());

  function don(parent, opts, pos, ry = 0, scale = 1.0) {
    const d = new Don(PROTO, { scale, ...opts });
    d.root.position.copy(pos); d.root.rotation.y = ry; parent.add(d.root);
    return d;
  }
  function shadow(parent, x, z, w = 1.2, d = 1.0, y = 0.012) { const b = blob(blobT, w, d); b.position.set(x, y, z); parent.add(b); return b; }
  /* chain clip segments so the hips never jump sideways between clips */
  function align(list, base = [0, 0, 0]) {
    let off = base.slice();
    list.forEach((s, i) => {
      if (i > 0 && !s.free) {
        const pv = list[i - 1];
        const a = hipsAt(pv.c, pv.rt !== undefined ? (pv.t0 || 0) : pv.t1), b = hipsAt(s.c, s.rt !== undefined ? (s.t0 || 0) : s.t0);
        off = [pv.off[0] + a.x - b.x, s.oy ?? 0, pv.off[2] + a.z - b.z];
      } else off = [s.ox ?? off[0], s.oy ?? off[1], s.oz ?? off[2]];
      s.off = off.slice();
    });
    return list;
  }
  function textSprite(txt, color = '#fff', font = '400 110px Anton, Impact, sans-serif') {
    const t = canvasTex(128, 128, (g) => { g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70); });
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  }

  function palms(scene, spots, seed = 7) {
    const trunkGeos = [], frondGeos = [];
    const barkT = canvasTex(64, 256, (g) => {
      g.fillStyle = '#8a6a48'; g.fillRect(0, 0, 64, 256);
      for (let y = 0; y < 256; y += 16) { g.fillStyle = '#5f4630'; g.fillRect(0, y, 64, 5); g.fillStyle = '#a88a62'; g.fillRect(0, y + 6, 64, 2); }
    }, { repeat: true });
    barkT.repeat.set(1, 4);
    const frondBase = new THREE.PlaneGeometry(1.7, 4.4, 1, 6); frondBase.translate(0, 2.2, 0);
    { const p = frondBase.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.12 * y * y); } }
    const r = rng(seed);
    for (const [x, z] of spots) {
      const hgt = 8.5 + r() * 3.5, lean = (r() - 0.5) * 0.9;
      const curve = new THREE.QuadraticBezierCurve3(V(x, 0, z), V(x + lean * 0.6, hgt * 0.55, z), V(x + lean, hgt, z + (r() - 0.5) * 0.6));
      trunkGeos.push(new THREE.TubeGeometry(curve, 8, 0.21, 6, false));
      const top = curve.getPoint(1);
      for (let i = 0; i < 9; i++) {
        const f = frondBase.clone(); f.rotateX(-(0.35 + r() * 0.5)); f.rotateY((i / 9) * Math.PI * 2 + r() * 0.4); f.translate(top.x, top.y - 0.1, top.z); frondGeos.push(f);
      }
    }
    scene.add(new THREE.Mesh(mergeGeometries(trunkGeos), lam({ map: barkT })));
    scene.add(new THREE.Mesh(mergeGeometries(frondGeos), lam({ map: T.palm, alphaTest: 0.45, side: THREE.DoubleSide })));
  }

  /* =========================================================
     CH 01 · BEDROOM — asleep, the phone goes off, he wakes up and
     jumps on the bed while the crew cheers from the doorway
     ========================================================= */
  function bedroom() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x15121c);
    const hemi = new THREE.HemisphereLight(0xd6d0ff, 0x3a2c44, 1.0); s.add(hemi);
    const win = new THREE.DirectionalLight(0xffd8ee, 1.7); win.position.set(4, 3.2, -1); s.add(win);
    const hall = new THREE.PointLight(0xffc27a, 7, 7, 1.5); hall.position.set(-0.45, 2.0, -3.0); s.add(hall);
    const wallT = canvasTex(512, 512, (g) => {
      g.fillStyle = '#97a3c2'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
      g.fillStyle = '#7f8bab'; g.fillRect(0, 330, 512, 182);
      g.fillStyle = '#e8e8ef'; g.fillRect(0, 322, 512, 12);
      g.strokeStyle = '#6c7898'; g.lineWidth = 6; for (let x = 16; x < 512; x += 128) g.strokeRect(x, 352, 96, 140);
      g.fillStyle = '#e8e8ef'; g.fillRect(0, 496, 512, 16);
    }, { repeat: true });
    const W = lam({ map: rep(wallT, 2, 1) });
    const X0 = -2.2, X1 = 2.2, Z0 = -2.0, Z1 = 2.6, H = 2.7;
    const fl = plane(X1 - X0, Z1 - Z0, lam({ map: rep(T.wood_floor, 2.5, 2.5) }), s); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, (Z0 + Z1) / 2);
    const ce = plane(X1 - X0, Z1 - Z0, lam({ color: 0xd9d9e2 }), s); ce.rotation.x = Math.PI / 2; ce.position.set(0, H, (Z0 + Z1) / 2);
    const dx0 = -1.0, dx1 = -0.05, dh = 2.1;
    const bw = (a, b, y0, y1) => { const p = plane(b - a, y1 - y0, W, s); p.position.set((a + b) / 2, (y0 + y1) / 2, Z0); return p; };
    bw(X0, dx0, 0, H); bw(dx1, X1, 0, H); bw(dx0, dx1, dh, H);
    const trim = lam({ color: 0xf0f0f4 });
    box(0.08, dh, 0.1, trim, dx0 - 0.04, dh / 2, Z0, s); box(0.08, dh, 0.1, trim, dx1 + 0.04, dh / 2, Z0, s); box(dx1 - dx0 + 0.16, 0.08, 0.1, trim, (dx0 + dx1) / 2, dh + 0.04, Z0, s);
    const hinge = new THREE.Group(); hinge.position.set(dx0, 0, Z0); hinge.rotation.y = -1.35; s.add(hinge);
    box(dx1 - dx0 - 0.02, dh - 0.02, 0.045, lam({ color: 0xd4a46a }), (dx1 - dx0) / 2, dh / 2, 0, hinge);
    const hz0 = Z0, hz1 = Z0 - 2.0;
    const hf = plane(2.4, 2.0, lam({ color: 0x8a6a4a }), s); hf.rotation.x = -Math.PI / 2; hf.position.set(-0.5, 0.002, (hz0 + hz1) / 2);
    const hw = plane(2.4, H, lam({ color: 0xd9b27c }), s); hw.position.set(-0.5, H / 2, hz1);
    const hl = plane(2.0, H, lam({ color: 0xd9b27c }), s); hl.rotation.y = Math.PI / 2; hl.position.set(-1.7, H / 2, (hz0 + hz1) / 2);
    const hr = plane(2.0, H, lam({ color: 0xd9b27c }), s); hr.rotation.y = -Math.PI / 2; hr.position.set(0.7, H / 2, (hz0 + hz1) / 2);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.5), new THREE.MeshBasicMaterial({ color: 0xffe2b0 })); lamp.material.color.multiplyScalar(2); lamp.position.set(-0.5, H - 0.02, -3.0); s.add(lamp);
    const lw = plane(Z1 - Z0, H, W, s); lw.rotation.y = Math.PI / 2; lw.position.set(X0, H / 2, (Z0 + Z1) / 2);
    const wz0 = -1.75, wz1 = -0.45, wy0 = 1.0, wy1 = 2.25;
    const rw = (a, b, y0, y1) => { const p = plane(b - a, y1 - y0, W, s); p.rotation.y = -Math.PI / 2; p.position.set(X1, (y0 + y1) / 2, (a + b) / 2); };
    rw(Z0, wz0, 0, H); rw(wz1, Z1, 0, H); rw(wz0, wz1, 0, wy0); rw(wz0, wz1, wy1, H);
    const skyT = canvasTex(64, 128, (g) => { const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#8fb6ff'); gr.addColorStop(0.7, '#ffc8e6'); gr.addColorStop(1, '#ffe7c4'); g.fillStyle = gr; g.fillRect(0, 0, 64, 128); });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(wz1 - wz0, wy1 - wy0), new THREE.MeshBasicMaterial({ map: skyT }));
    glass.rotation.y = -Math.PI / 2; glass.position.set(X1 + 0.02, (wy0 + wy1) / 2, (wz0 + wz1) / 2); s.add(glass);
    box(0.06, wy1 - wy0, 0.05, trim, X1 - 0.02, (wy0 + wy1) / 2, (wz0 + wz1) / 2, s); box(0.06, 0.05, wz1 - wz0, trim, X1 - 0.02, (wy0 + wy1) / 2, (wz0 + wz1) / 2, s);
    box(0.08, 0.06, wz1 - wz0 + 0.2, trim, X1 - 0.04, wy0 - 0.03, (wz0 + wz1) / 2, s);
    // posters
    for (const [i, x] of [[1, -1.55], [3, 0.45]]) { const pm = plane(0.62, 0.62, lam({ map: T['meme' + i] || T.bill, emissive: 0xffffff, emissiveMap: T['meme' + i] || null, emissiveIntensity: 0.12 }), s); pm.position.set(x, 1.65, Z0 + 0.01); pm.rotation.z = (i - 2) * 0.04; }
    // bed
    const bx0 = 0.5, bx1 = 2.15, bz0 = -1.95, bz1 = 0.35;
    const frame = lam({ color: 0x5a3a24 });
    box(bx1 - bx0, 0.3, bz1 - bz0, frame, (bx0 + bx1) / 2, 0.15, (bz0 + bz1) / 2, s);
    box(bx1 - bx0, 1.05, 0.08, frame, (bx0 + bx1) / 2, 0.52, bz0 - 0.02, s);
    const sheet = lam({ map: rep(T.sheet, 1.4, 1.8), color: 0xffffff });
    const mat = new THREE.Mesh(new THREE.BoxGeometry(bx1 - bx0 + 0.04, 0.26, bz1 - bz0 + 0.04, 6, 2, 8), sheet);
    { const p = mat.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.12) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 7 + p.getZ(i) * 3) * 0.015); mat.geometry.computeVertexNormals(); }
    mat.position.set((bx0 + bx1) / 2, 0.43, (bz0 + bz1) / 2); s.add(mat);
    box(0.7, 0.13, 0.4, lam({ color: 0xf2f0f6 }), 1.33, 0.62, bz0 + 0.27, s);
    // nightstand, phone, alarm clock
    const ns = lam({ color: 0x6a4630 });
    box(0.44, 0.5, 0.4, ns, 0.2, 0.25, -1.7, s); box(0.36, 0.015, 0.01, lam({ color: 0x3a2416 }), 0.2, 0.36, -1.495, s);
    const phone = new THREE.Group(); phone.position.set(0.16, 0.508, -1.62); phone.rotation.y = 0.35; s.add(phone);
    box(0.08, 0.012, 0.155, lam({ color: 0x15151a }), 0, 0, 0, phone);
    const pcv = document.createElement('canvas'); pcv.width = 128; pcv.height = 256; const ptx = new THREE.CanvasTexture(pcv); ptx.colorSpace = THREE.SRGBColorSpace;
    const pscr = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.142), new THREE.MeshBasicMaterial({ map: ptx })); pscr.rotation.x = -Math.PI / 2; pscr.position.y = 0.0065; phone.add(pscr);
    let phoneKey = '';
    function drawPhone(n, lit) {
      const key = n + '|' + lit; if (key === phoneKey) return; phoneKey = key;
      const g = pcv.getContext('2d');
      g.fillStyle = lit ? '#0d1a14' : '#050507'; g.fillRect(0, 0, 128, 256);
      if (lit) {
        g.fillStyle = '#fff'; g.font = '400 34px VT323, monospace'; g.textAlign = 'center'; g.fillText('07:00', 64, 40);
        for (let i = 0; i < Math.min(n, 5); i++) {
          const y = 64 + i * 38; g.fillStyle = 'rgba(69,240,210,0.9)'; g.fillRect(8, y, 112, 32);
          g.fillStyle = '#032a25'; g.font = '400 17px VT323, monospace'; g.textAlign = 'left'; g.fillText(A.ticker || '$MOGGLES', 13, y + 14); g.fillText('+1,000,000%', 13, y + 28);
        }
      }
      ptx.needsUpdate = true;
    }
    drawPhone(0, false);
    const clock = new THREE.Group(); clock.position.set(0.3, 0.54, -1.78); clock.rotation.y = 0.25; s.add(clock);
    box(0.17, 0.08, 0.06, lam({ color: 0x222228 }), 0, 0, 0, clock);
    const ccv = canvasTex(128, 64, (g) => { g.fillStyle = '#100'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#ff2a2a'; g.font = '400 50px VT323, monospace'; g.textAlign = 'center'; g.fillText('7:00', 64, 46); });
    const cface = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.065), new THREE.MeshBasicMaterial({ map: ccv })); cface.position.z = 0.031; clock.add(cface);
    const phoneGlow = new THREE.PointLight(0x45f0d2, 0, 1.6, 1.6); phoneGlow.position.set(0.18, 0.62, -1.6); s.add(phoneGlow);

    // bonesmashing in front of the mirror (the camera is the mirror)
    const SC = 1.15, HP = V(-0.3, 0, 0.25);
    const hero = don(s, { anim: 'idle' }, HP, 0, SC);
    shadow(s, HP.x, HP.z, 1.2, 1.0);
    const HL = [
      { c: 'cheer', p0: 0, p1: 0.72, t0: 0.02, t1: 0.02 },
      { c: 'flex', p0: 0.72, p1: 0.86, t0: 0, t1: 1.0 },
      { c: 'flex', p0: 0.86, p1: 2, rt: 0.8, t0: 0.4 },
    ];
    // the hammer: +z of the group runs from his fist to the head of the hammer
    const L = 0.5;
    const hammer = new THREE.Group(); s.add(hammer);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, L, 8), lam({ color: 0x8a5a2a })); handle.rotation.x = Math.PI / 2; handle.position.z = L / 2; hammer.add(handle);
    const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.055), lam({ color: 0x9aa0aa, emissive: 0x222222 })); hHead.position.z = L; hammer.add(hHead);
    const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); spark.scale.setScalar(0.25); s.add(spark);
    const stars = [];
    for (let i = 0; i < 4; i++) { const sp = textSprite('✦', '#ffe680', '400 100px sans-serif'); sp.scale.setScalar(0.12); s.add(sp); stars.push(sp); }
    // bone density meter floating next to him
    const mcv = document.createElement('canvas'); mcv.width = 256; mcv.height = 96; const mtx = new THREE.CanvasTexture(mcv); mtx.colorSpace = THREE.SRGBColorSpace;
    const meter = new THREE.Sprite(new THREE.SpriteMaterial({ map: mtx, transparent: true, depthWrite: false })); meter.scale.set(0.72, 0.27, 1); meter.position.set(HP.x + 0.1, 1.72, HP.z - 0.1); s.add(meter);
    let mKey = '';
    function drawMeter(k, full) {
      const key = Math.round(k * 100) + '|' + full; if (key === mKey) return; mKey = key;
      const g = mcv.getContext('2d'); g.clearRect(0, 0, 256, 96);
      g.fillStyle = 'rgba(8,8,16,.78)'; g.fillRect(0, 0, 256, 96);
      g.fillStyle = '#fff'; g.font = '400 26px VT323, monospace'; g.fillText(full ? 'MOGGING' : 'BONE DENSITY', 12, 30);
      
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(12, 46, 232, 34);
      g.fillStyle = full ? '#7dff6a' : '#45f0d2'; g.fillRect(16, 50, 224 * k, 26);
      g.textAlign = 'right'; g.font = '400 26px VT323, monospace'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 4; const pc = '+' + Math.round(k * 1000) + '%'; g.strokeText(pc, 236, 72); g.fillText(pc, 236, 72); g.textAlign = 'left';
      mtx.needsUpdate = true;
    }
    // the crew wanders in to watch
    const d2 = don(s, { anim: 'idle' }, V(0.5, 0, -3.1), 0.56);
    const d3 = don(s, { anim: 'idle' }, V(0.55, 0, -3.6), 0.5);
    const FR = [
      { d: d2, from: V(0.5, 0, -3.1), to: V(-0.42, 0, -2.3), ry: 0.4, sh: shadow(s, 0, 0), dl: 0 },
      { d: d3, from: V(0.55, 0, -3.6), to: V(-0.85, 0, -2.85), ry: 0.4, sh: shadow(s, 0, 0), dl: 0.025 },
    ];
    const dRun = PROTO.clips.run.duration;
    const N = 14, P0 = 0.12, P1 = 0.7;
    const bills = new Bills(s, T.bill, 46, { origin: V(HP.x, 1.2, HP.z), up: 4.2, side: 3.4, g: 7, floor: 0.02, seed: 11, stagger: 0.5 });
    const hits = [proxy(s, 0.9, 1.5, 0.8, V(HP.x, 0.75, HP.z), 'hero'), proxy(s, 0.9, 1.6, 0.8, V(-0.42, 0.8, -2.3), 'crew'), proxy(s, 0.9, 1.6, 0.8, V(-0.85, 0.8, -2.85), 'crew')];
    let kick = 0;
    const F = new THREE.Vector3(), Hd = new THREE.Vector3(), tgt = new THREE.Vector3(), pole = new THREE.Vector3(), shp = new THREE.Vector3(), dA = new THREE.Vector3(), dB = new THREE.Vector3();
    const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), AX = new THREE.Vector3(0, 0, 1), AY = new THREE.Vector3(0, 1, 0);
    function update(t, dt, p) {
      kick = Math.max(0, kick - dt);
      // the stock idle swings his hips round; keep to its square-on stretch
      hero.pose(segs(p, t, HL, 0.03));
      hero.root.updateMatrixWorld(true);
      // where his right cheekbone is
      hero.head.getWorldPosition(Hd);
      F.set(Hd.x - 0.2 * SC, Hd.y + 0.02 * SC, Hd.z + 0.26 * SC);
      // tap rhythm: scroll = swings; f = 0 is the hit
      const smashing = p < P1 + 0.02;
      const ph = range(p, P0, P1) * N + (p < P0 ? Math.sin(t * 2) * 0.08 + 0.5 : 0) + (kick > 0 ? t * 6 : 0);
      const f = ph - Math.floor(ph);
      const swing = p < P0 ? 0.55 + Math.sin(t * 2) * 0.1 : Math.pow(Math.sin(Math.PI * f), 0.6);
      // hammer head: at the cheek on the hit, pulled out and back on the wind-up
      dA.set(-0.35, -0.8, 0.5).normalize(); dB.set(-0.7, -0.55, 0.45).normalize();
      const dir = dA.lerp(dB, swing).normalize();
      const reach = L * SC;
      const headPt = _v3.copy(F).addScaledVector(dir, swing * 0.06).add(_v.set(-0.22 * swing, 0.05 * swing, 0.06 * swing));
      tgt.copy(headPt).addScaledVector(dir, reach);
      const armW = 1 - sstep(P1, P1 + 0.04, p);
      if (armW > 0) {
        hero.bones.RightArm.getWorldPosition(shp);
        pole.set(shp.x - 0.35, shp.y - 0.45, shp.z - 0.05);
        hero.ik('Right', tgt, pole, armW);
      }
      // the head takes the hit
      const hit = smashing && p >= P0 ? Math.max(0, 1 - f / 0.18) : 0;
      if (hit > 0) {
        const hb = hero.head; hb.parent.getWorldQuaternion(q1);
        q2.setFromAxisAngle(AY, 0.18 * hit).multiply(_q0.setFromAxisAngle(AX, -0.08 * hit));
        hb.quaternion.premultiply(q1).premultiply(q2).premultiply(q1.invert()); hb.updateMatrixWorld(true);
      }
      hero.update(dt, t);
      // hammer follows the fist
      hero.bones.RightHand.getWorldPosition(_v2);
      hammer.visible = p < P1 + 0.03;
      hammer.position.copy(_v2); hammer.lookAt(headPt); handle.scale.y = Math.max(0.3, _v2.distanceTo(headPt) / L); handle.position.z = L * handle.scale.y / 2; hHead.position.z = L * handle.scale.y;
      hHead.scale.setScalar(SC);
      spark.position.copy(F).addScaledVector(dir, 0.04); spark.material.opacity = hit * 0.9; spark.scale.setScalar(0.12 + hit * 0.25);
      stars.forEach((st, i) => {
        const a = t * 3 + i * Math.PI / 2, on = sstep(0.45, 0.6, p) * (1 - sstep(P1, P1 + 0.04, p));
        st.position.set(Hd.x + Math.cos(a) * 0.32, Hd.y + 0.28 + Math.sin(a * 2) * 0.03, Hd.z + Math.sin(a) * 0.32);
        st.material.opacity = on;
      });
      drawMeter(range(p, P0, P1), p > P1);
      meter.position.y = 1.72 + Math.sin(t * 2) * 0.02;
      FR.forEach((fr, i) => {
        const k = range(p, 0.42 + fr.dl, 0.52 + fr.dl), e = easeO(k);
        const x = lerp(fr.from.x, fr.to.x, e), z = lerp(fr.from.z, fr.to.z, e);
        const dist = Math.hypot(fr.to.x - fr.from.x, fr.to.z - fr.from.z) * e;
        fr.d.root.position.set(x, 0, z); fr.sh.position.set(x, 0.012, z);
        fr.d.root.rotation.y = lerpA(Math.atan2(fr.to.x - fr.from.x, fr.to.z - fr.from.z), fr.ry, sstep(0.5 + fr.dl, 0.56 + fr.dl, p));
        fr.d.root.visible = p > 0.38;
        const rt = (dist / 1.7) * dRun;
        fr.d.pose(segs(p, t + i * 0.4, [{ c: 'idle', p0: 0, p1: 0.42 + fr.dl, rt: 1 }, { c: 'run', p0: 0.42 + fr.dl, p1: 0.52 + fr.dl, t0: rt, t1: rt, loop: true }, { c: 'idle', p0: 0.52 + fr.dl, p1: 0.72, rt: 1 }, { c: 'cheer', p0: 0.72, p1: 2, rt: 1 }], 0.025));
      });
      drawPhone(0, false);
      bills.set((p - 0.73) * 9);
    }
    const cues = [];
    for (let i = 1; i <= N; i++) cues.push([P0 + (P1 - P0) * (i / N), 'tink']);
    cues.push([0.73, 'cash'], [0.74, 'cheer']);
    return {
      id: 'home', name: 'BEDROOM', scene: s, hits, update, hero,
      tap: (h) => { if (h.userData.kind === 'hero') { kick = 0.5; return 'tink'; } return 'pop'; },
      path: new CamPath([
        [0.0, [0.25, 1.45, 2.6], [-0.35, 1.0, 0.0], 50],
        [0.14, [0.1, 1.38, 2.05], [-0.4, 1.05, 0.0], 46],
        [0.42, [0.0, 1.36, 2.0], [-0.4, 1.08, 0.0], 46],
        [0.62, [0.35, 1.38, 2.15], [-0.4, 1.0, -0.2], 50],
        [0.8, [0.6, 1.45, 2.55], [-0.45, 1.0, -0.6], 54],
        [1.0, [0.65, 1.5, 2.75], [-0.45, 1.0, -0.6], 54],
      ]),
      ppath: new CamPath([
        [0.0, [0.1, 1.55, 3.1], [-0.3, 0.95, 0.0], 54],
        [0.14, [-0.1, 1.4, 2.1], [-0.35, 1.05, 0.1], 50],
        [0.42, [-0.25, 1.32, 1.8], [-0.38, 1.08, 0.1], 48],
        [0.62, [0.25, 1.45, 2.6], [-0.38, 1.0, -0.2], 54],
        [0.8, [0.45, 1.6, 3.3], [-0.42, 0.95, -0.6], 58],
        [1.0, [0.5, 1.62, 3.5], [-0.42, 0.95, -0.6], 58],
      ]),
      arrival: { pos: V(0.4, 2.2, 3.2), look: V(-0.35, 1.0, 0.0) },
      captions: [[0.13, 0.3, 'bonesmashing.'], [0.73, 0.82, 'MOGGING.']],
      music: (p) => ({ cut: p < 0.62 ? 900 + 2500 * range(p, 0.1, 0.62) : 3400 + 16600 * range(p, 0.62, 0.74), vol: p < 0.62 ? 0.6 : 1, bass: p > 0.72 ? 6 : 0 }),
      panels: [['p-home', -1, 0.1], ['p-lore', 0.84, 2]],
      cues,
    };
  }

  /* =========================================================
     CH 02 · THE BACKROOMS — he sneaks in, the lights die,
     something with one red eye shows up, he runs
     ========================================================= */
  function backrooms() {
    const s = new THREE.Scene(); const FOG = new THREE.Color(0xb09a4c), DARK = new THREE.Color(0x0d0b06);
    s.background = FOG.clone(); s.fog = new THREE.FogExp2(FOG.clone(), 0.042);
    const hemi = new THREE.HemisphereLight(0xfff4c0, 0x6d5a22, 1.45); s.add(hemi);
    const near = new THREE.PointLight(0xfff0c0, 3.5, 7, 1.5); near.position.set(0.6, 2.6, 0.6); s.add(near);
    const camLight = new THREE.PointLight(0xfff6e0, 0, 9, 1.4); s.add(camLight);
    const H = 3.0;
    const carpet = plane(48, 48, lam({ map: rep(T.carpet, 16, 16), color: 0xd8c08a }), s); carpet.rotation.x = -Math.PI / 2; carpet.position.z = -10;
    const ceilT = canvasTex(128, 128, (g) => { g.fillStyle = '#d8cf9c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#9e9468'; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128); }, { repeat: true });
    const ceil = plane(48, 48, lam({ map: rep(ceilT, 40, 40) }), s); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -10);
    const panelM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.04, 0.58), panelM, 400);
    const m4 = new THREE.Matrix4(); let n = 0; const pz = [];
    const ON = new THREE.Color(0xfff6d0).multiplyScalar(1.7), OFF = new THREE.Color(0x2a2820);
    for (let x = -22.8; x <= 22.8; x += 2.4) for (let z = 3.6; z >= -32; z -= 2.4) { if (n >= 400) break; m4.makeTranslation(x, H - 0.02, z); panels.setMatrixAt(n, m4); panels.setColorAt(n, ON); pz.push(z); n++; }
    panels.count = n; s.add(panels);
    const wallM = lam({ map: rep(T.wall_yellow, 1, 1.25), color: 0xfff0b8 });
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, H, 1.0), wallM, 64); n = 0;
    for (let x = -14.4; x <= 14.4; x += 4.8) for (let z = -5.2; z >= -28; z -= 5.2) { if (Math.abs(x - 2.4) < 1 && z > -7) continue; m4.makeTranslation(x, H / 2, z); pillars.setMatrixAt(n++, m4); }
    pillars.count = n; s.add(pillars);
    const back = plane(48, H, lam({ map: rep(T.wall_yellow, 16, 1.25), color: 0xfff0b8 }), s); back.position.set(0, H / 2, -30);
    const winM = new THREE.MeshBasicMaterial({ color: 0xfff3c4 }); winM.color.multiplyScalar(1.8);
    for (let x = -15; x <= 15; x += 5) { if (Math.abs(x - 5) < 1) continue; const w = plane(1.6, 1.5, winM, s); w.position.set(x, 1.55, -29.97); }
    const door = plane(1.5, 2.3, new THREE.MeshBasicMaterial({ color: 0x1b2230 }), s); door.position.set(5, 1.15, -29.96);
    box(2.4, H, 1.1, wallM, 3.6, H / 2, -1.05, s);
    box(2.42, 0.12, 1.14, lam({ color: 0xc8b070 }), 3.6, 0.06, -1.05, s);
    const back2 = plane(48, H, lam({ map: rep(T.wall_yellow, 16, 1.25), color: 0xfff0b8 }), s); back2.position.set(0, H / 2, 8); back2.rotation.y = Math.PI;

    const hero = don(s, { anim: 'idle' }, V(2.45, 0, -2.3), -0.55, 1.05);
    const heroSh = shadow(s, 2.45, -2.3);
    const ent = don(s, { anim: 'idle', shadow: true }, V(2.4, 0, -25), 0, 1.15);
    const SNK = 1.2, RUN = 1.7; // metres per clip cycle at this scale
    const dSneak = PROTO.clips.sneak.duration, dRun = PROTO.clips.run.duration;
    const hz = (p) => {
      if (p < 0.44) return lerp(-2.3, -11, range(p, 0.12, 0.44));
      if (p < 0.68) return -11;
      return lerp(-11, 5.5, range(p, 0.68, 0.98));
    };
    const hx = (p) => (p < 0.12 ? lerp(2.45, 2.4, range(p, 0.1, 0.12)) : 2.4 + Math.sin(p * 40) * 0.04 * bump(p, 0.12, 0.16, 0.4, 0.44));
    const hits = [proxy(hero.root, 1.0, 1.8, 1.0, V(0, 0.9, 0), 'hero'), proxy(ent.root, 1.0, 1.8, 1.0, V(0, 0.9, 0), 'ent')];
    let lastOff = -1, kick = 0;
    const camA = { pos: V(0.35, 1.5, 1.7), look: V(1.6, 1.3, -4.5) };
    const cp = new THREE.Vector3(), cl = new THREE.Vector3(), tp = new THREE.Vector3(), tl = new THREE.Vector3();
    let fxG = 0, fxN = 0;
    function flickerAt(p, t) {
      const win = bump(p, 0.48, 0.49, 0.53, 0.54) + bump(p, 0.565, 0.57, 0.6, 0.61) + bump(p, 0.625, 0.63, 0.64, 0.645) + bump(p, 0.655, 0.66, 0.67, 0.675);
      if (win <= 0) return 1;
      const on = Math.sin(t * 53) + Math.sin(t * 31.7 + 2) > 0.4 ? 1 : 0.12;
      return 1 - win * (1 - on);
    }
    function update(t, dt, p) {
      kick = Math.max(0, kick - dt);
      const z = hz(p), x = hx(p);
      hero.root.position.set(x, 0, z); heroSh.position.set(x, 0.012, z);
      let ry;
      if (p < 0.1) ry = -0.55; else if (p < 0.16) ry = lerpA(-0.55, Math.PI, sstep(0.1, 0.16, p)); else if (p < 0.62) ry = Math.PI; else ry = lerpA(Math.PI, 0.001, sstep(0.62, 0.69, p));
      hero.root.rotation.y = ry;
      const sneakT = (Math.abs(z + 2.3) / SNK) * dSneak;
      const runT = (Math.max(0, z + 11) / RUN) * dRun;
      hero.pose(segs(p, t, [
        { c: 'idle', p0: 0, p1: 0.12, rt: 1 },
        { c: 'sneak', p0: 0.12, p1: 0.44, t0: sneakT, t1: sneakT, loop: true },
        { c: 'look', p0: 0.44, p1: 0.62, t0: 0, t1: 4.8 },
        { c: 'idle', p0: 0.62, p1: 0.68, rt: 1.6 },
        { c: 'run', p0: 0.68, p1: 1, t0: runT, t1: runT, loop: true },
      ], 0.03));
      hero.update(dt, t);
      // the thing at the end of the hall
      const f = flickerAt(p, t);
      let ez = -25;
      if (p >= 0.6) ez = -21; if (p >= 0.635) ez = -17.5; if (p >= 0.665) ez = -15;
      if (p >= 0.69) ez = Math.min(-15 + (p - 0.69) * 60, z - 5.5);
      ent.root.position.set(2.4 + Math.sin(t * 0.7) * 0.05, 0, ez);
      ent.root.rotation.y = 0;
      ent.root.visible = p > 0.565 && (f > 0.5 || p > 0.69) && p < 0.995;
      ent.pose(segs(p, t, [{ c: 'idle', p0: 0, p1: 0.69, t0: 0.6, t1: 0.6 }, { c: 'run', p0: 0.69, p1: 1, rt: 0.55 }], 0.02));
      // lights die from the far end toward the camera
      const zOff = lerp(-34, 6, range(p, 0.6, 0.96));
      const offKey = Math.round(zOff * 2);
      if (offKey !== lastOff) {
        lastOff = offKey;
        for (let i = 0; i < pz.length; i++) panels.setColorAt(i, pz[i] < zOff ? OFF : ON);
        panels.instanceColor.needsUpdate = true;
      }
      const dark = range(p, 0.6, 0.92);
      panelM.color.setScalar(f);
      hemi.intensity = (1.45 - dark * 1.2) * (0.35 + 0.65 * f);
      near.intensity = 3.5 * (1 - dark) * f;
      s.fog.color.copy(FOG).lerp(DARK, dark * 0.92); s.background.copy(s.fog.color);
      s.fog.density = 0.042 + dark * 0.03;
      // camera: corner → follow → over the shoulder → backing away while he runs at us
      tp.set(x - 1.05, 1.5, z + 3.0); tl.set(x + 0.2, 1.05, z - 4);
      cp.copy(camA.pos).lerp(tp, sstep(0.1, 0.2, p)); cl.copy(camA.look).lerp(tl, sstep(0.1, 0.2, p));
      tp.set(x - 0.75, 1.42, z + 1.9); tl.set(2.5, 1.2, ez);
      const kC = sstep(0.55, 0.64, p) * (1 - sstep(0.66, 0.72, p));
      cp.lerp(tp, kC); cl.lerp(tl, kC);
      tp.set(1.35, 1.42, Math.min(z + 2.7, 3.4)); tl.set(x - 0.2, 1.0, Math.min(z - 2.5, 0.5));
      const kD = sstep(0.66, 0.72, p); cp.lerp(tp, kD); cl.lerp(tl, kD);
      tl.set(2.4, 1.15, ez); cl.lerp(tl, sstep(0.93, 0.99, p));
      camLight.position.copy(cp).add(_v.set(0, 0.1, -0.3)); camLight.intensity = dark * 5;
      fxG = (1 - f) * 0.6 + sstep(0.9, 0.97, p) * 0.5 + (kick > 0 ? 0.5 : 0); fxN = (1 - f) * 1.2 + dark * 0.6;
    }
    return {
      id: 'memes', name: 'THE BACKROOMS', scene: s, hits, update,
      tap: (h) => { if (h.userData.kind === 'ent') { kick = 0.4; return 'static'; } return 'pop'; },
      cam: (p, pos, look) => { pos.copy(cp); look.copy(cl); return 56; },
      fx: () => ({ glitch: fxG, noise: fxN }),
      captions: [[0.46, 0.57, '…hello?'], [0.71, 0.84, 'RUN.']],
      music: (p) => (p < 0.55 ? { cut: 1100, vol: 0.6 } : p < 0.69 ? { cut: 320, vol: 0.25 } : { cut: 20000, vol: 1.05 }),
      panels: [['p-memes', 0.88, 2]],
      cues: [[0.48, 'flicker'], [0.565, 'flicker'], [0.6, 'sting'], [0.63, 'flicker'], [0.66, 'flicker'], [0.69, 'whoosh'], [0.93, 'static']],
    };
  }

  /* =========================================================
     CH 03 · IN THE TRENCHES — lost with the map, the sarge blows the
     whistle, a green candle goes up and they go over the top
     ========================================================= */
  function trench() {
    const s = new THREE.Scene(); const FOG = 0xcfe0f4;
    s.background = new THREE.Color(FOG); s.fog = new THREE.Fog(FOG, 22, 95);
    const sky = makeSky(T.sky_day, FOG, { repeat: 2, bright: 1.0 }); s.add(sky);
    s.add(new THREE.HemisphereLight(0xe6f0ff, 0x6a553a, 1.55));
    const sun = new THREE.DirectionalLight(0xfff2da, 2.6); sun.position.set(10, 32, 12); s.add(sun);
    const W = 1.35, D = 2.05, zA = 8, zB = -40, L = zA - zB;
    const fl = plane(W * 2, L, lam({ map: rep(T.mud, 1.4, L / 2) }), s); fl.rotation.x = -Math.PI / 2; fl.position.z = (zA + zB) / 2;
    const planks = lam({ map: rep(T.planks, L / 2.2, 1) });
    for (const sgn of [-1, 1]) { const w = plane(L, D, planks, s); w.rotation.y = -sgn * Math.PI / 2; w.position.set(sgn * W, D / 2, (zA + zB) / 2); }
    const top = lam({ map: rep(T.mud, 20, 30), color: 0xb7a27a });
    for (const sgn of [-1, 1]) { const p = plane(60, L, top, s); p.rotation.x = -Math.PI / 2; p.position.set(sgn * (W + 30), D, (zA + zB) / 2); }
    const postM = lam({ color: 0x4a3524 });
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, D, 0.12), postM, 80); let n = 0; const m4 = new THREE.Matrix4();
    for (let z = zA; z > zB; z -= 1.8) for (const sgn of [-1, 1]) { if (n >= 80) break; m4.makeTranslation(sgn * (W - 0.06), D / 2, z); posts.setMatrixAt(n++, m4); }
    posts.count = n; s.add(posts);
    const bagM = lam({ map: rep(T.burlap, 1, 1), color: 0xe8dcc0 });
    const bagG = new THREE.SphereGeometry(0.5, 10, 6); bagG.scale(0.62, 0.24, 0.36);
    const bags = new THREE.InstancedMesh(bagG, bagM, 600); n = 0;
    const r = rng(5), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1);
    for (const sgn of [-1, 1]) for (let row = 0; row < 3; row++) for (let z = zA; z > zB; z -= 0.6) {
      if (n >= 600) break;
      e.set((r() - 0.5) * 0.15, Math.PI / 2 + (r() - 0.5) * 0.3, (r() - 0.5) * 0.15); q.setFromEuler(e);
      m4.compose(V(sgn * (W + 0.25 + row * 0.08), D + 0.1 + row * 0.2, z + (row % 2) * 0.3), q, sc); bags.setMatrixAt(n++, m4);
    }
    bags.count = n; s.add(bags);
    const slat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.05, 0.11), lam({ color: 0x8a6a46 }), 200); n = 0;
    for (let z = zA; z > zB && n < 200; z -= 0.26) { m4.makeTranslation(0, 0.06, z); slat.setMatrixAt(n++, m4); }
    slat.count = n; s.add(slat);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), new THREE.MeshPhongMaterial({ color: 0x3a5a8a, shininess: 90, specular: 0xffffff })); puddle.rotation.x = -Math.PI / 2; puddle.scale.set(1, 1.8, 1); puddle.position.set(-0.4, 0.09, -5.6); s.add(puddle);
    const wireM = lam({ color: 0x55504a });
    for (let z = 6; z > -30; z -= 2.6) {
      if (z < 1.5 && z > -9) continue; // the gap they charge through
      box(0.08, 1.4, 0.08, postM, 5.6, D + 0.7, z, s);
      const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(V(5.6 + Math.cos(u * Math.PI * 8) * 0.18, D + 0.55 + Math.sin(u * Math.PI * 8) * 0.18 - Math.sin(u * Math.PI) * 0.15, z - u * 2.6)); }
      s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.012, 4, false), wireM));
    }
    for (const [x, z, ry] of [[-3.1, -6, -0.3], [7.5, -12, 0.4], [9, 3, 0.2]]) {
      const g = new THREE.Group(); g.position.set(x, D + 0.6, z); g.rotation.y = ry; s.add(g);
      box(0.1, 1.6, 0.1, postM, 0, 0, 0, g).rotation.z = 0.8; box(0.1, 1.6, 0.1, postM, 0, 0, 0, g).rotation.z = -0.8;
    }
    // ladders on the enemy-side wall
    const ladM = lam({ color: 0x7a5a3a });
    for (const z of [-1.3, -2.9, -4.3, 0.9, -6.8]) {
      const g = new THREE.Group(); g.position.set(W - 0.16, 0, z); g.rotation.z = 0.16; s.add(g);
      box(0.05, 2.5, 0.05, ladM, 0, 1.25, -0.22, g); box(0.05, 2.5, 0.05, ladM, 0, 1.25, 0.22, g);
      for (let y = 0.3; y < 2.4; y += 0.32) box(0.04, 0.04, 0.44, ladM, 0, y, 0, g);
    }
    const crateM = lam({ map: rep(T.planks, 1, 0.5), color: 0xcaa878 });
    box(0.7, 0.32, 0.4, lam({ color: 0x6a6a52 }), -0.15, 0.2, -8.2, s);
    // the crew: three on crates with maps, the sarge, one more down the line
    const SC = 1.1;
    const crew = [
      { d: don(s, { anim: 'idle', helmet: true, map: T.map }, V(-0.72, 0, -1.25), Math.PI / 2, SC), seat: true, dl: 0.0 },
      { d: don(s, { anim: 'idle', helmet: true, map: T.map }, V(-0.72, 0, -3.6), Math.PI / 2, SC), seat: true, dl: 0.025 },
      { d: don(s, { anim: 'idle', helmet: true, map: T.map }, V(0.72, 0, -2.6), -Math.PI / 2, SC), seat: true, dl: 0.012 },
      { d: don(s, { anim: 'idle', helmet: true }, V(0.35, 0, 1.05), Math.PI + 0.35, 1.15), sarge: true, dl: 0.04 },
      { d: don(s, { anim: 'idle', helmet: true }, V(0.2, 0, -6.8), 0.1, SC), dl: 0.05 },
    ];
    // crates under the seated hips
    for (const c of crew) if (c.seat) {
      const h = hipsAt('sit', 0).multiplyScalar(SC); h.y = 0;
      h.applyAxisAngle(V(0, 1, 0), c.d.root.rotation.y).add(c.d.root.position);
      box(0.46, 0.2, 0.4, crateM, h.x, 0.1, h.z, s);
    }
    const shadows = crew.map((c) => shadow(s, c.d.root.position.x, c.d.root.position.z, 1.1, 0.9, 0.09));
    for (const c of crew) {
      c.x0 = c.d.root.position.x; c.z0 = c.d.root.position.z; c.ry0 = c.d.root.rotation.y;
      c.ladderZ = [-1.3, -2.9, -4.3, 0.9, -6.8][crew.indexOf(c)];
      const dl = c.dl;
      const list = c.seat ? [
        { c: 'sit', p0: 0, p1: 0.38 + dl, rt: 1, t0: dl * 40, free: true },
        { c: 'stand', p0: 0.38 + dl, p1: 0.5 + dl, t0: 1.4, t1: 3.4, ease: easeIO },
        { c: 'idle', p0: 0.5 + dl, p1: 0.56 + dl, rt: 1 },
      ] : c.sarge ? [
        { c: 'idle', p0: 0, p1: 0.12, rt: 1, free: true },
        { c: 'look', p0: 0.12, p1: 0.3, t0: 0, t1: 6.2 },
        { c: 'cheer', p0: 0.3, p1: 0.42, t0: 0, t1: 3.8, loop: true, free: true },
        { c: 'idle', p0: 0.42, p1: 0.56 + dl, rt: 1, free: true },
      ] : [{ c: 'idle', p0: 0, p1: 0.56 + dl, rt: 1, free: true }];
      align(list);
      c.list = list; c.offStand = list[list.length - 1].off;
    }
    const RUN = 1.9 * SC, dRun = PROTO.clips.run.duration, dVault = PROTO.clips.vault.duration;
    // green candle flare
    const flare = new THREE.Group(); s.add(flare);
    const candle = new THREE.Mesh(new THREE.BoxGeometry(1.7, 5.0, 1.7), new THREE.MeshBasicMaterial({ color: 0x3dff7a, fog: false })); candle.material.color.multiplyScalar(1.6); flare.add(candle);
    const wick = new THREE.Mesh(new THREE.BoxGeometry(0.22, 8.4, 0.22), new THREE.MeshBasicMaterial({ color: 0x3dff7a, fog: false })); flare.add(wick);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0x7dff9a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.scale.setScalar(16); flare.add(halo);
    const trail = []; for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xd6ffe0, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.add(sp); trail.push(sp); }
    const glowG = new THREE.PointLight(0x55ff88, 0, 60, 1.2); s.add(glowG);
    const FX = 15, FZ = -15;
    const hits = crew.map((c) => proxy(c.d.root, 0.9, 1.4, 0.9, V(0, 0.7, 0), 'don', { c }));
    let kick = 0;
    function update(t, dt, p) {
      kick = Math.max(0, kick - dt);
      for (let i = 0; i < crew.length; i++) {
        const c = crew[i], d = c.d, dl = c.dl;
        const pRun = 0.56 + dl, pVault = 0.63 + dl, pField = 0.71 + dl;
        // stage 1: what they do in the trench
        let list = c.list;
        // stage 2: run to the ladder, vault up, charge
        const wallX = 0.72;
        const dx = Math.max(0.01, wallX - c.x0), dz = c.ladderZ - c.z0;
        const kRun = range(p, pRun, pVault);
        const kVault = range(p, pVault, pField);
        const kField = range(p, pField, 1.0);
        const runX = lerp(c.x0, wallX, kRun), runZ = lerp(c.z0, c.ladderZ, kRun);
        const dist0 = Math.hypot(dx, dz) * kRun;
        const fieldX = lerp(W + 0.5, 12.5 - i * 0.6, easeO(kField) * 0.85 + kField * 0.15);
        const dist2 = Math.max(0, fieldX - (W + 0.5));
        const tRun = (dist0 / RUN) * dRun, tField = (dist2 / RUN) * dRun;
        list = [
          ...c.list,
          { c: 'run', p0: pRun, p1: pVault, t0: tRun, t1: tRun, loop: true, off: c.offStand },
          { c: 'vault', p0: pVault, p1: pField, t0: 0.05, t1: dVault * 0.98, off: [0, 0, 0] },
          { c: 'run', p0: pField, p1: 2, t0: tField + i * 0.13, t1: tField + i * 0.13, loop: true, off: [0, 0, 0] },
        ];
        d.pose(segs(p, t + i * 0.7, list, 0.02));
        let x = c.x0, y = 0, z = c.z0, ry = c.ry0;
        if (p >= pRun) {
          x = runX; z = runZ; ry = lerpA(c.ry0, Math.atan2(dx, dz), sstep(pRun - 0.02, pRun + 0.02, p));
        }
        if (p >= pVault) {
          const k = kVault;
          x = lerp(wallX, W + 0.5, sstep(0.2, 0.75, k)); z = c.ladderZ; y = D * sstep(0.05, 0.62, k) + Math.sin(Math.PI * range(k, 0.05, 0.62)) * 0.35;
          ry = lerpA(Math.atan2(dx, dz), Math.PI / 2, sstep(0, 0.3, k));
        }
        if (p >= pField) { x = fieldX; z = c.ladderZ + Math.sin(i * 2 + kField * 5) * 0.4 - kField * (i - 2) * 1.2; y = D; ry = Math.PI / 2 + Math.sin(i + kField * 9) * 0.05; }
        d.root.position.set(x, y, z); d.root.rotation.y = ry;
        shadows[i].position.set(x, y + 0.012 + (y > 0 ? 0 : 0.078), z);
        if (d.mapMesh) d.mapMesh.visible = p < 0.44 + dl;
        if (c.sarge && kick > 0 && p < 0.3) d.root.position.y += Math.abs(Math.sin(kick * 12)) * 0.08;
        d.update(dt, t);
      }
      // flare: launches, hangs, drifts
      const kF = range(p, 0.46, 0.56);
      flare.visible = p > 0.455;
      const fy = 2.5 + 21 * easeO(kF) - Math.max(0, p - 0.56) * 6;
      flare.position.set(FX, fy, FZ);
      candle.scale.setScalar(0.5 + 0.5 * easeO(kF)); wick.scale.setScalar(0.5 + 0.5 * easeO(kF));
      halo.material.opacity = 0.5 + 0.4 * Math.sin(t * 13) * 0.3 + 0.3 * kF;
      trail.forEach((sp, i) => { const u = i / trail.length; sp.position.set(FX + Math.sin(u * 7 + t) * 0.3, lerp(2.5, fy, 1 - u * Math.min(1, kF * 1.2)), FZ); sp.scale.setScalar(1.2 + u * 3); sp.material.opacity = flare.visible ? (1 - u) * 0.5 * (1 - sstep(0.6, 0.8, p)) : 0; });
      glowG.position.set(FX, fy, FZ); glowG.intensity = flare.visible ? 40 * sstep(0.46, 0.53, p) : 0;
    }
    return {
      id: 'plan', name: 'IN THE TRENCHES', scene: s, sky, hits, update,
      tap: (h) => { kick = 0.6; return 'whistle'; },
      path: new CamPath([
        [0.0, [-0.75, 1.1, 3.7], [0.5, 0.95, -5.0], 54],
        [0.14, [-0.55, 1.25, 3.2], [0.3, 1.05, -0.6], 50],
        [0.36, [-0.95, 1.3, 2.6], [0.25, 0.95, -2.4], 55],
        [0.45, [-1.0, 1.25, 2.1], [0.6, 1.1, -2.6], 56],
        [0.52, [-1.0, 1.15, 1.6], [6.5, 7.5, -10], 62],
        [0.64, [-1.05, 1.35, 1.0], [1.6, 1.7, -2.4], 58],
        [0.8, [-1.2, 3.8, 3.4], [6.0, 2.0, -3.2], 56],
        [1.0, [-1.4, 5.2, 4.6], [10.5, 2.2, -5.2], 54],
      ]),
      ppath: new CamPath([
        [0.0, [-0.5, 1.3, 4.6], [0.2, 0.7, -4.0], 56],
        [0.14, [-0.4, 1.4, 3.9], [0.2, 0.9, -0.8], 54],
        [0.36, [-0.6, 1.5, 3.5], [0.15, 0.8, -2.4], 56],
        [0.45, [-0.7, 1.45, 3.0], [0.4, 0.95, -2.6], 58],
        [0.52, [-0.8, 1.3, 2.4], [6.5, 7.0, -10], 62],
        [0.64, [-0.9, 1.5, 2.0], [1.4, 1.5, -2.4], 60],
        [0.8, [-1.6, 4.4, 4.4], [5.5, 1.8, -3.2], 58],
        [1.0, [-1.8, 5.8, 5.8], [9.5, 2.0, -5.2], 56],
      ]),
      captions: [[0.31, 0.43, 'OVER THE TOP!']],
      music: (p) => (p < 0.31 ? { cut: 1300, vol: 0.6 } : { cut: Math.min(20000, 1300 + 19000 * (p - 0.31) / 0.2), vol: 1 }),
      panels: [['p-plan', 0.88, 2]],
      cues: [[0.31, 'whistle'], [0.465, 'flare'], [0.6, 'charge'], [0.64, 'whoosh']],
    };
  }

  /* =========================================================
     CH 04 · THE GYM — one rep per scroll, the bar keeps getting
     heavier, then he drops it and flexes on everyone
     ========================================================= */
  function gym() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x0c0a12);
    s.fog = new THREE.Fog(0x0c0a12, 9, 22);
    const hemi = new THREE.HemisphereLight(0xd8d4ff, 0x2a2030, 1.15); s.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0e0, 1.5); key.position.set(2, 5, 4); s.add(key);
    const pinkL = new THREE.PointLight(0xff3d8b, 6, 7, 1.6); pinkL.position.set(-1.6, 2.6, -2.8); s.add(pinkL);
    const tealL = new THREE.PointLight(0x45f0d2, 5, 7, 1.6); tealL.position.set(1.8, 2.6, -2.8); s.add(tealL);
    const X0 = -4.2, X1 = 4.2, Z0 = -3.6, Z1 = 5, H = 3.4;
    const rubT = canvasTex(256, 256, (g) => {
      g.fillStyle = '#1b1b20'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { const c = 40 + Math.random() * 50; g.fillStyle = `rgba(${c},${c},${c + 8},.55)`; g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5); }
      g.strokeStyle = '#0c0c10'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
    }, { repeat: true });
    const fl = plane(X1 - X0, Z1 - Z0, lam({ map: rep(rubT, 8, 8) }), s); fl.rotation.x = -Math.PI / 2; fl.position.z = (Z0 + Z1) / 2;
    const conT = canvasTex(256, 256, (g) => {
      g.fillStyle = '#3a3646'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let y = 0; y < 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    }, { repeat: true });
    const WM = lam({ map: rep(conT, 4, 2) });
    const bw = plane(X1 - X0, H, WM, s); bw.position.set(0, H / 2, Z0);
    const lw = plane(Z1 - Z0, H, WM, s); lw.rotation.y = Math.PI / 2; lw.position.set(X0, H / 2, (Z0 + Z1) / 2);
    const rw = plane(Z1 - Z0, H, WM, s); rw.rotation.y = -Math.PI / 2; rw.position.set(X1, H / 2, (Z0 + Z1) / 2);
    const ce = plane(X1 - X0, Z1 - Z0, lam({ color: 0x141218 }), s); ce.rotation.x = Math.PI / 2; ce.position.set(0, H, (Z0 + Z1) / 2);
    // mirror wall + stripe
    const mirror = plane(6.4, 1.5, new THREE.MeshPhongMaterial({ color: 0x8a90a8, shininess: 120, specular: 0xffffff }), s); mirror.position.set(0, 1.15, Z0 + 0.02);
    box(8.4, 0.12, 0.04, new THREE.MeshBasicMaterial({ color: 0xff3d8b }), 0, 0.32, Z0 + 0.03, s);
    box(8.4, 0.06, 0.04, new THREE.MeshBasicMaterial({ color: 0x45f0d2 }), 0, 0.2, Z0 + 0.03, s);
    const sign = signMesh(neonTex('MOGGLES GYM', { color: '#ff3d8b' }), 3.2, 0.8, 1.7); sign.position.set(0, 2.55, Z0 + 0.04); s.add(sign);
    for (const [x, z] of [[-2.6, -1.2], [0, -1.2], [2.6, -1.2], [-2.6, 1.6], [0, 1.6], [2.6, 1.6]]) {
      const l = box(1.6, 0.05, 0.18, new THREE.MeshBasicMaterial({ color: 0xf4f0ff }), x, H - 0.03, z, s); l.material.color.multiplyScalar(1.05);
    }
    // posters on the side walls
    const posterM = (tx) => lam({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12 });
    if (T.gym_poster1) { const pp = plane(0.95, 1.41, posterM(T.gym_poster1), s); pp.rotation.y = Math.PI / 2; pp.position.set(X0 + 0.02, 1.7, -1.6); }
    if (T.gym_poster2) { const pp = plane(0.95, 1.41, posterM(T.gym_poster2), s); pp.rotation.y = -Math.PI / 2; pp.position.set(X1 - 0.02, 1.7, -1.4); }
    // kit: platform, rack, bench, dumbbell rack
    const steel = lam({ color: 0x2b2b33 }), chrome = lam({ color: 0xc8ccd8, emissive: 0x222228 });
    box(2.8, 0.05, 2.0, lam({ map: rep(T.planks || T.wood_floor, 2, 1), color: 0xd8b48a }), 0, 0.025, -0.55, s);
    const rack = new THREE.Group(); rack.position.set(-2.8, 0, -2.6); s.add(rack);
    for (const [x, z] of [[-0.55, -0.4], [0.55, -0.4], [-0.55, 0.4], [0.55, 0.4]]) box(0.08, 2.4, 0.08, steel, x, 1.2, z, rack);
    for (const y of [2.38, 0.1]) { box(1.2, 0.08, 0.08, steel, 0, y, -0.4, rack); box(1.2, 0.08, 0.08, steel, 0, y, 0.4, rack); }
    const bench = new THREE.Group(); bench.position.set(2.7, 0, -0.4); bench.rotation.y = 0.3; s.add(bench);
    box(0.36, 0.08, 1.3, lam({ color: 0x8a1a3a }), 0, 0.46, 0, bench); box(0.08, 0.42, 0.08, steel, 0, 0.21, -0.5, bench); box(0.08, 0.42, 0.08, steel, 0, 0.21, 0.5, bench);
    const dbRack = new THREE.Group(); dbRack.position.set(1.7, 0, -3.25); s.add(dbRack);
    box(2.4, 0.06, 0.45, steel, 0, 0.5, 0, dbRack); box(2.4, 0.06, 0.45, steel, 0, 0.85, 0, dbRack);
    for (const x of [-1.15, 1.15]) box(0.06, 0.9, 0.45, steel, x, 0.45, 0, dbRack);
    const dbGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.07, 10); dbGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 10; i++) for (const y of [0.6, 0.95]) { const g = new THREE.Group(); g.position.set(-1.05 + i * 0.23, y, 0); dbRack.add(g); const a = new THREE.Mesh(dbGeo, steel); a.position.x = -0.07; const b = a.clone(); b.position.x = 0.07; g.add(a, b); }
    // the barbell: a bar plus plates that get added as the reps go up
    const PL = [0xd8343c, 0x2f62d8, 0xf2c230, 0x3dbb5a, 0xd8343c, 0x2f62d8];
    const bar = new THREE.Group(); s.add(bar);
    const barM = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.0, 10), chrome); barM.rotation.z = Math.PI / 2; bar.add(barM);
    const plates = [];
    for (const side of [-1, 1]) {
      box(0.04, 0.07, 0.07, chrome, side * 0.6, 0, 0, bar);
      for (let i = 0; i < 6; i++) {
        const r0 = 0.24 - i * 0.012;
        const pm = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0, 0.055, 22), lam({ color: PL[i], emissive: PL[i], emissiveIntensity: 0.12 }));
        pm.rotation.z = Math.PI / 2; pm.position.x = side * (0.66 + i * 0.062); bar.add(pm); plates.push({ pm, i });
      }
    }
    const SC = 1.2, HP = V(0, 0.05, -0.55);
    const hero = don(s, { anim: 'idle' }, HP, 0, SC);
    shadow(s, HP.x, HP.z, 1.4, 1.1, 0.055);
    const dHP = PROTO.clips.highpull.duration;
    const NREP = 8, P0 = 0.1, P1 = 0.7;
    // the crew working out around him
    const crew = [
      { d: don(s, { anim: 'idle' }, V(-2.25, 0, -1.3), 0.45), clip: 'curl', rt: 1, db: true },
      { d: don(s, { anim: 'idle' }, V(2.2, 0, -1.9), -0.45), clip: 'squat', rt: 0.9, bar: true },
      { d: don(s, { anim: 'idle' }, V(-1.2, 0, -2.6), 0.15), clip: 'jacks', rt: 1 },
      { d: don(s, { anim: 'idle' }, V(1.05, 0, -2.8), -0.2), clip: 'kettle', rt: 0.9, kb: true },
    ];
    crew.forEach((c) => shadow(s, c.d.root.position.x, c.d.root.position.z, 1.0, 0.8));
    const dbM = new THREE.Group(); const mkDb = () => { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), chrome); h.rotation.z = Math.PI / 2; g.add(h); for (const x of [-0.09, 0.09]) { const w = new THREE.Mesh(dbGeo, steel); w.position.x = x; w.scale.setScalar(0.9); g.add(w); } s.add(g); return g; };
    const dbs = [mkDb(), mkDb()];
    const cBar = new THREE.Group(); { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8), chrome); m.rotation.z = Math.PI / 2; cBar.add(m); for (const x of [-0.55, 0.55]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 18), lam({ color: 0x2b2b33 })); w.rotation.z = Math.PI / 2; w.position.x = x; cBar.add(w); } } s.add(cBar);
    const kb = new THREE.Group(); { const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), steel); ball.position.y = -0.1; kb.add(ball); const hd = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), steel); kb.add(hd); } s.add(kb);
    // counter floating above him
    const ccv = document.createElement('canvas'); ccv.width = 256; ccv.height = 112; const ctx2 = new THREE.CanvasTexture(ccv); ctx2.colorSpace = THREE.SRGBColorSpace;
    const counter = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctx2, transparent: true, depthWrite: false })); counter.scale.set(0.72, 0.32, 1); counter.position.set(HP.x + 0.85, 1.45, HP.z + 0.35); s.add(counter);
    let cKey = '';
    function drawCounter(rep, lbs, pr) {
      const key = rep + '|' + lbs + '|' + pr; if (key === cKey) return; cKey = key;
      const g = ccv.getContext('2d'); g.clearRect(0, 0, 256, 112);
      g.fillStyle = 'rgba(8,8,16,.8)'; g.fillRect(0, 0, 256, 112);
      g.font = '400 30px VT323, monospace'; g.fillStyle = pr ? '#7dff6a' : '#fff'; g.fillText(pr ? 'NEW PR' : 'REP ' + rep + ' / ' + NREP, 12, 34);
      g.font = '400 36px VT323, monospace'; g.fillStyle = pr ? '#7dff6a' : '#ffe680'; g.fillText(lbs.toLocaleString('en-US') + ' LBS', 12, 84);
      ctx2.needsUpdate = true;
    }
    const dust = [];
    for (let i = 0; i < 18; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 })); s.add(sp); dust.push({ sp, a: (i / 18) * Math.PI * 2, r: 0.4 + (i % 3) * 0.25 }); }
    const hits = [proxy(s, 1.0, 1.6, 1.0, V(HP.x, 0.8, HP.z), 'hero'), ...crew.map((c) => proxy(c.d.root, 0.9, 1.5, 0.9, V(0, 0.75, 0), 'crew'))];
    let kick = 0, dropY = 0;
    const L = new THREE.Vector3(), R = new THREE.Vector3(), M = new THREE.Vector3(), Dv = new THREE.Vector3(), XA = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion();
    const barRest = V(HP.x, 0.27, HP.z + 0.32), barDrop = new THREE.Vector3();
    function update(t, dt, p) {
      kick = Math.max(0, kick - dt);
      // reps: one full Sumo high pull per step of scroll
      const ph = range(p, P0, P1) * NREP;
      const rep = Math.min(NREP, Math.floor(ph + 1e-6));
      const f = ph - Math.floor(ph);
      const tPull = p < P0 ? 0.02 : p >= P1 ? dHP * 0.98 : f * dHP * 0.98;
      hero.pose(segs(p, t, [
        { c: 'cheer', p0: 0, p1: P0 - 0.03, t0: 0.02, t1: 0.02 },
        { c: 'highpull', p0: P0 - 0.03, p1: P1 + 0.01, t0: tPull, t1: tPull },
        { c: 'flex', p0: P1 + 0.01, p1: 0.84, t0: 0, t1: 1.0 },
        { c: 'cheer', p0: 0.84, p1: 2, rt: 1 },
      ], 0.02));
      hero.update(dt, t);
      hero.root.updateMatrixWorld(true);
      // bar sits on the floor, then in his hands, then gets dropped
      hero.bones.LeftHand.getWorldPosition(L); hero.bones.RightHand.getWorldPosition(R);
      M.addVectors(L, R).multiplyScalar(0.5); Dv.subVectors(L, R).normalize();
      const grip = sstep(P0 - 0.03, P0, p) * (1 - sstep(P1, P1 + 0.005, p));
      if (p < P1) { bar.position.lerpVectors(barRest, M, grip); q.setFromUnitVectors(XA, Dv); bar.quaternion.identity().slerp(q, grip); barDrop.copy(bar.position); }
      else {
        const k = range(p, P1, P1 + 0.05), y = Math.max(barRest.y, barDrop.y - 4.5 * k * k) + Math.abs(Math.sin(k * 14)) * 0.06 * (1 - k);
        bar.position.set(barRest.x, y, barRest.z); bar.quaternion.identity();
      }
      const nPlates = 1 + Math.min(5, Math.floor((rep / NREP) * 6));
      plates.forEach((pl) => (pl.pm.visible = pl.i < nPlates));
      const lbs = p >= P1 ? 1000000 : Math.round(135 + Math.pow(range(p, P0, P1), 3) * 999865);
      drawCounter(Math.min(NREP, rep + (p >= P0 ? 1 : 0)), lbs, p >= P1);
      counter.position.y = 1.45 + Math.sin(t * 2) * 0.02;
      // chalk / dust burst when the bar hits the floor
      const dk = range(p, P1 + 0.015, P1 + 0.12);
      dust.forEach((d) => { const rr = d.r * (0.3 + dk * 1.6); d.sp.position.set(barRest.x + Math.cos(d.a) * rr, 0.15 + dk * 0.5 * (0.6 + d.r), barRest.z + Math.sin(d.a) * rr * 0.6); d.sp.scale.setScalar(0.25 + dk * 0.6); d.sp.material.opacity = dk > 0 && dk < 1 ? (1 - dk) * 0.55 : 0; });
      // crew
      const hype = sstep(P1 + 0.02, P1 + 0.06, p);
      crew.forEach((c, i) => {
        c.d.pose([{ c: c.clip, t: t * c.rt + i * 0.7, w: 1 - hype, loop: true }, { c: 'cheer', t: t + i * 0.3, w: hype, loop: true }]);
        c.d.root.updateMatrixWorld(true);
        const lh = c.d.bones.LeftHand.getWorldPosition(_v), rh = c.d.bones.RightHand.getWorldPosition(_v2);
        if (c.db) { dbs[0].position.copy(lh); dbs[1].position.copy(rh); dbs[0].quaternion.copy(c.d.bones.LeftHand.getWorldQuaternion(q)); dbs[1].quaternion.copy(c.d.bones.RightHand.getWorldQuaternion(q)); dbs.forEach((g) => (g.visible = hype < 0.5)); }
        if (c.bar) { cBar.position.addVectors(lh, rh).multiplyScalar(0.5); cBar.quaternion.setFromUnitVectors(XA, _v3.subVectors(lh, rh).normalize()); cBar.visible = hype < 0.5; }
        if (c.kb) { kb.position.addVectors(lh, rh).multiplyScalar(0.5); kb.visible = hype < 0.5; }
      });
      pinkL.intensity = 6 + hype * 6 * (Math.sin(t * 8) > 0 ? 1 : 0.3); tealL.intensity = 5 + hype * 6 * (Math.sin(t * 8) > 0 ? 0.3 : 1);
      if (kick > 0) hero.root.position.y = HP.y + Math.abs(Math.sin(kick * 10)) * 0.05; else hero.root.position.y = HP.y;
    }
    const cues = [];
    for (let i = 1; i <= NREP; i++) { const at = P0 + ((P1 - P0) * (i - 0.5)) / NREP; cues.push([at, 'grunt']); cues.push([P0 + ((P1 - P0) * i) / NREP - 0.004, 'clank']); }
    cues.push([P1 + 0.01, 'drop'], [P1 + 0.03, 'cheer']);
    return {
      id: 'gym', name: 'THE GYM', scene: s, hits, update,
      tap: (h) => { kick = 0.6; return h.userData.kind === 'hero' ? 'grunt' : 'pop'; },
      path: new CamPath([
        [0.0, [0.4, 1.45, 3.6], [0.0, 0.95, -1.0], 50],
        [0.12, [1.1, 1.1, 2.6], [0.25, 0.9, -0.6], 46],
        [0.4, [-0.9, 1.2, 2.6], [0.2, 0.95, -0.6], 46],
        [0.62, [0.15, 1.0, 2.55], [0.1, 1.0, -0.6], 48],
        [0.78, [0.6, 1.5, 3.6], [0.0, 1.0, -1.2], 54],
        [1.0, [0.7, 1.6, 4.1], [0.0, 1.0, -1.3], 56],
      ]),
      ppath: new CamPath([
        [0.0, [0.3, 1.6, 4.6], [0.0, 0.95, -1.0], 54],
        [0.12, [0.8, 1.2, 3.3], [0.0, 0.9, -0.6], 52],
        [0.4, [-0.8, 1.3, 3.2], [0.0, 0.95, -0.6], 52],
        [0.62, [0.0, 1.0, 3.0], [0.0, 1.05, -0.6], 54],
        [0.78, [0.5, 1.7, 4.6], [0.0, 1.0, -1.2], 58],
        [1.0, [0.6, 1.75, 5.0], [0.0, 1.0, -1.3], 58],
      ]),
      captions: [[0.12, 0.3, 'light weight.'], [0.72, 0.84, 'PR.']],
      music: (p) => ({ cut: p < P0 ? 2500 : 20000, vol: p < P0 ? 0.7 : 1, bass: p > P0 ? 7 : 2 }),
      panels: [],
      cues,
    };
  }

  /* =========================================================
     CH 05 · THE BLOCK — one Moggles, one lowrider: cruise,
     wave at the people, hit the switch
     ========================================================= */
  function street() {
    const s = new THREE.Scene(); const FOG = 0xc4dcf6;
    s.background = new THREE.Color(FOG); s.fog = new THREE.Fog(FOG, 45, 160);
    const sky = makeSky(T.sky_day, FOG, { repeat: 2, bright: 1.0 }); s.add(sky);
    s.add(new THREE.HemisphereLight(0xe4f0ff, 0xb8a090, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1da, 2.9); sun.position.set(-25, 50, 35); s.add(sun);
    const road = plane(300, 10, lam({ map: rep(T.asphalt, 300 / 7, 10 / 7) }), s); road.rotation.x = -Math.PI / 2;
    const marks = canvasTex(256, 320, (g) => { g.clearRect(0, 0, 256, 320); g.fillStyle = '#f2c230'; g.fillRect(0, 153, 256, 4); g.fillRect(0, 163, 256, 4); g.fillStyle = '#ececec'; g.fillRect(0, 78, 120, 4); g.fillRect(0, 238, 120, 4); });
    marks.wrapS = THREE.RepeatWrapping; marks.repeat.set(300 / 8, 1);
    const mk = plane(300, 10, new THREE.MeshLambertMaterial({ map: marks, transparent: true, depthWrite: false }), s); mk.rotation.x = -Math.PI / 2; mk.position.y = 0.012;
    for (const z of [-7, 7]) {
      const mats = [lam({ color: 0xa4a4ae }), lam({ color: 0xa4a4ae }), lam({ map: rep(T.sidewalk, 300 / 2.4, 4 / 2.4) }), lam({ color: 0x777777 }), lam({ color: 0xbababf }), lam({ color: 0xbababf })];
      box(300, 0.18, 4, mats, 0, 0.09, z, s);
    }
    const under = plane(700, 700, lam({ color: 0x9a8c84 }), s); under.rotation.x = -Math.PI / 2; under.position.y = -0.02;
    const roofMat = lam({ color: 0xb7a3ad }), ledgeMat = lam({ color: 0xf6ece0 });
    function facade(x0, x1, h, tex, tint, z, dir) {
      const w = x1 - x0;
      const f = plane(w, h, lam({ map: tex, color: tint }), s); f.position.set((x0 + x1) / 2, h / 2, z); if (dir < 0) f.rotation.y = Math.PI;
      const depth = 16, zc = z - dir * depth / 2;
      const roof = plane(w, depth, roofMat, s); roof.rotation.x = -Math.PI / 2; roof.position.set((x0 + x1) / 2, h, zc);
      box(w + 0.3, 0.45, 0.5, ledgeMat, (x0 + x1) / 2, h + 0.22, z + dir * 0.05, s);
      const st = lam({ map: rep(T.stucco, depth / 4, h / 4), color: tint });
      for (const [x, ry] of [[x0, -Math.PI / 2], [x1, Math.PI / 2]]) { const p = plane(depth, h, st, s); p.position.set(x, h / 2, zc); p.rotation.y = ry; }
    }
    const N = [[-80, -62, 'facade_pink', 0xd8c8ff, 13.5], [-62, -48, 'facade_pawn', 0xffe2d4, 10.5], [-48, -30, 'facade_pink', 0xbff3ff, 13.5], [-30, -16, 'facade_pawn', 0xffffff, 10.5], [-16, 2, 'facade_pink', 0xffffff, 13.5], [2, 16, 'facade_pink', 0xd2fff0, 10.5], [16, 34, 'facade_pink', 0xffd2ea, 13.5], [34, 48, 'facade_pawn', 0xe0ffe0, 10.5], [48, 66, 'facade_pink', 0xfff0b8, 13.5], [66, 84, 'facade_pink', 0xd8e4ff, 13.5]];
    for (const [a, b, tx, tint, h] of N) facade(a, b, h, T[tx], tint, -9, 1);
    for (const [a, b, tx, tint, h] of N) facade(a + 6, b + 6, h * 0.9, T[tx], tint, 9, -1);
    const spots = []; for (let x = -75; x <= 80; x += 10) spots.push([x + 2, -7.3]); for (let x = -70; x <= 80; x += 12) spots.push([x, 7.3]);
    palms(s, spots, 11);

    // the lowrider (convertible, faces -x)
    const car = new THREE.Group(); const body = new THREE.Group(); car.add(body);
    let carLen = 5.4;
    if (A.car) {
      const m = A.car.scene;
      m.traverse((o) => { if (o.isMesh) { const mp = T.car_tex || o.material.map; o.material = lam({ map: mp, emissive: 0xffffff, emissiveMap: mp, emissiveIntensity: 0.1 }); } });
      m.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(m), sz = b.getSize(V(0, 0, 0)), c = b.getCenter(V(0, 0, 0));
      m.position.sub(V(c.x, b.min.y, c.z));
      const holder = new THREE.Group(); holder.add(m);
      if (sz.z > sz.x) holder.rotation.y = Math.PI / 2;
      holder.scale.setScalar(carLen / Math.max(sz.x, sz.z));
      body.add(holder);
    }
    const carSh = shadow(car, 0, 0, 6.4, 3.0, 0.02);
    // gold wire rims that actually spin
    const rimT = canvasTex(128, 128, (g) => {
      g.fillStyle = '#7a5a10'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
      g.strokeStyle = '#ffe07a'; g.lineWidth = 3; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); g.stroke(); }
      g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke();
      g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(64, 64, 13, 0, 7); g.fill();
    });
    const rimM = new THREE.MeshBasicMaterial({ map: rimT, transparent: true, alphaTest: 0.3 });
    const rims = [];
    for (const [x, z] of [[-1.62, 1.04], [1.7, 1.04], [-1.62, -1.04], [1.7, -1.04]]) {
      const r0 = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), rimM);
      r0.position.set(x, 0.36, z + Math.sign(z) * 0.03); if (z < 0) r0.rotation.y = Math.PI; car.add(r0); rims.push(r0);
    }
    // the driver, big enough to see over the door
    const SD = 1.45;
    const seatPos = V(0.05, 0.36, 0.42);
    const driver = don(body, { anim: 'idle' }, seatPos, -Math.PI / 2, SD);
    const wheel = new THREE.Group(); wheel.position.set(-0.62, 1.17, 0.42); wheel.rotation.set(0, Math.PI / 2, 0); body.add(wheel);
    const wheelInner = new THREE.Group(); wheelInner.rotation.x = -0.55; wheel.add(wheelInner);
    const wRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 20), lam({ color: 0x1a1a1a })); wheelInner.add(wRing);
    const wSpin = new THREE.Group(); wheelInner.add(wSpin);
    box(0.36, 0.03, 0.02, lam({ color: 0xc0c0c8 }), 0, 0, 0, wSpin);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 6), lam({ color: 0x222 })); col.rotation.x = Math.PI / 2; col.position.z = -0.25; wheelInner.add(col);
    const fans = [];
    for (const [x, z, ry] of [[-6.5, -6.4, 0.2], [-11, -6.6, -0.2], [-17.5, -6.4, 0.1], [-23.5, -6.6, -0.1]]) {
      const d = don(s, { anim: 'idle' }, V(x, 0.18, z), ry); shadow(s, x, z, 1.1, 0.9, 0.19); fans.push(d);
    }
    car.position.set(9, 0, -2.3); s.add(car);
    const bills = new Bills(s, T.bill, 40, { origin: V(0, 1.4, -2.3), up: 5, side: 4, g: 8, floor: 0.05, seed: 21, stagger: 0.6 });
    const hits = [proxy(car, 5.6, 2.2, 2.4, V(0, 1.1, 0), 'car')];
    const carX = (p) => lerp(9, -26, easeIO(range(p, 0.12, 0.8)));
    let hopKick = 0, holdClock = 0, lastX = 9;
    // all seated clips share the same hips spot, so no re-alignment between them
    const DL = [
      { c: 'fistpump', p0: 0, p1: 0.3, t0: 0.05, t1: 0.05 },
      { c: 'sitcheer', p0: 0.3, p1: 0.47, t0: 0, t1: 2.7 },
      { c: 'headlean', p0: 0.47, p1: 0.6, t0: 0.05, t1: 0.05 },
      { c: 'fistpump', p0: 0.6, p1: 2, t0: 0.4, rt: 1 },
    ];
    const tgt = new THREE.Vector3(), pole = new THREE.Vector3(), shp = new THREE.Vector3();
    let camP = new THREE.Vector3(), camL = new THREE.Vector3(), camF = 50;
    function update(t, dt, p) {
      hopKick = Math.max(0, hopKick - dt);
      if (p > 0.78) holdClock += dt;
      const x = carX(p);
      const moved = x - lastX; lastX = x;
      car.position.x = x;
      for (const rm of rims) rm.rotation.z += -moved / 0.33 * (rm.rotation.y ? -1 : 1);
      // hydraulics: building up, then bouncing for good
      const amp = sstep(0.52, 0.6, p) * 0.22 + sstep(0.64, 0.74, p) * 0.3 + hopKick * 0.35;
      const ph = p * 140 + holdClock * 7.5 + (hopKick > 0 ? t * 9 : 0);
      body.position.y = 0.02 * Math.sin(t * 2.2) * (1 - sstep(0.5, 0.55, p)) + amp * Math.abs(Math.sin(ph));
      body.rotation.z = Math.sin(ph * 0.5) * 0.09 * (amp / 0.52);
      body.rotation.x = Math.sin(ph * 0.5 + 1.3) * 0.07 * (amp / 0.52);
      carSh.scale.setScalar(1 - body.position.y * 0.4);
      // driver
      const cheerW = bump(p, 0.29, 0.32, 0.45, 0.48);
      driver.pose(segs(p, t, DL, 0.025));
      driver.root.updateMatrixWorld(true);
      wSpin.rotation.z = Math.sin(p * 30) * 0.5 * (1 - sstep(0.55, 0.62, p)) + Math.sin(t * 1.3) * 0.15;
      wSpin.updateMatrixWorld(true);
      for (const [side, sx, w] of [['Left', 1, 1 - sstep(0.58, 0.62, p) * 0.3], ['Right', -1, 1 - cheerW - sstep(0.58, 0.62, p)]]) {
        if (w <= 0.01) continue;
        const a = wSpin.rotation.z + (side === 'Left' ? Math.PI * 0.9 : Math.PI * 0.1);
        tgt.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0.02); wSpin.localToWorld(tgt);
        driver.bones[side + 'Arm'].getWorldPosition(shp);
        pole.copy(shp).add(_v.set(0, -0.4, 0)); _v2.set(0, 0, sx * 0.35).applyQuaternion(body.quaternion); pole.add(_v2);
        driver.ik(side, tgt, pole, Math.min(1, w));
      }
      driver.update(dt, t);
      // the people on the block
      fans.forEach((d, i) => {
        const near = 1 - range(Math.abs(x - d.root.position.x), 2.5, 8);
        d.pose([{ c: 'idle', t: t + i, w: 1 - near, loop: true }, { c: 'cheer', t: t * 1.1 + i * 0.3, w: near, loop: true }]);
        d.root.rotation.y = lerpA(0, Math.atan2(x - d.root.position.x, -2.3 - d.root.position.z), near * 0.8);
      });
      bills.set((p - 0.7) * 8);
      bills.mesh.position.x = x;
      // camera follows the car: front quarter → tracking → low and wide for the hops
      const kB = sstep(0.1, 0.22, p), kC = sstep(0.5, 0.62, p), kD = sstep(0.78, 0.9, p);
      camP.set(x - 4.7, 1.15, 2.5).lerp(_v.set(x + 0.4, 1.55, 3.6), kB).lerp(_v.set(x - 2.9, 0.75, 3.9), kC).lerp(_v.set(x - 4.6, 1.0, 4.5), kD);
      camL.set(x + 0.6, 1.1, -2.3).lerp(_v.set(x - 0.7, 1.15, -2.3), kB).lerp(_v.set(x + 0.1, 1.3, -2.3), kC).lerp(_v.set(x - 1.7, 1.3, -2.3), kD);
      camF = lerp(lerp(48, 46, kB), 54, kC);
    }
    return {
      id: 'ride', name: 'THE BLOCK', scene: s, sky, hits, update,
      tap: () => { hopKick = 1.6; return 'hydraulic'; },
      hop: () => { hopKick = 1.6; },
      cam: (p, pos, look, portrait) => { pos.copy(camP); look.copy(camL); if (portrait) { _v.subVectors(pos, look).normalize(); pos.addScaledVector(_v, 1.7); pos.y += 0.35; } return camF; },
      captions: [[0.53, 0.7, 'Hydraulics on.']],
      music: (p) => ({ cut: 20000, vol: 1, bass: p > 0.52 ? 8 : 4 }),
      panels: [['p-ride', 0.84, 2]],
      cues: [[0.1, 'engine'], [0.31, 'honk'], [0.53, 'hydraulic'], [0.6, 'hydraulic'], [0.67, 'hydraulic'], [0.71, 'cash'], [0.74, 'hydraulic']],
    };
  }

  /* =========================================================
     CH 06 · 3 AM — the chart wakes up, so does he
     ========================================================= */
  function lateNight() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x070a18);
    const hemi = new THREE.HemisphereLight(0x2c3a7a, 0x0a0a14, 0.7); s.add(hemi);
    const moon = new THREE.DirectionalLight(0x5868b8, 0.5); moon.position.set(-3, 4, 2); s.add(moon);
    const green = new THREE.PointLight(0x3dff7a, 2.2, 2.4, 1.6); green.position.set(0.86, 1.04, 0.0); s.add(green);
    const wash = new THREE.PointLight(0x3dff7a, 0, 9, 1.2); wash.position.set(0.6, 2.4, 0.6); s.add(wash);
    const wall = lam({ color: 0x1e2852 });
    const bw = plane(9, 4, wall, s); bw.position.set(0.5, 2, -1.6);
    const lw = plane(7, 4, wall, s); lw.rotation.y = Math.PI / 2; lw.position.set(-1.9, 2, 1.4);
    const curtT = canvasTex(256, 64, (g) => { const gr = g.createLinearGradient(0, 0, 256, 0); for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? '#22306a' : '#141c44'); g.fillStyle = gr; g.fillRect(0, 0, 256, 64); }, { repeat: true });
    const curt = plane(2.4, 3.2, lam({ map: rep(curtT, 2, 1) }), s); curt.position.set(-0.6, 1.6, -1.55);
    for (const [i, x] of [[7, 1.4], [5, 2.2]]) { const pm = plane(0.55, 0.55, lam({ map: T['meme' + i], emissive: 0xffffff, emissiveMap: T['meme' + i], emissiveIntensity: 0.05 }), s); pm.position.set(x, 1.7, -1.58); }
    const floor = plane(9, 9, lam({ color: 0x15182c }), s); floor.rotation.x = -Math.PI / 2; floor.position.set(0.5, 0, 1);
    const deskM = lam({ color: 0x3a2a22 });
    const DX = 1.02;
    box(1.2, 0.05, 1.2, deskM, DX, 0.74, 0, s);
    for (const [x, z] of [[DX - 0.55, -0.55], [DX + 0.55, -0.55], [DX - 0.55, 0.55], [DX + 0.55, 0.55]]) box(0.05, 0.74, 0.05, deskM, x, 0.37, z, s);
    const lap = new THREE.Group(); lap.position.set(DX - 0.2, 0.765, 0.0); lap.rotation.y = -Math.PI / 2; s.add(lap);
    const shell = lam({ color: 0x8c8f99 });
    box(0.38, 0.02, 0.27, shell, 0, 0.01, 0, lap);
    const kbT = canvasTex(128, 96, (g) => { g.fillStyle = '#5c5f68'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#2a2c33'; for (let r = 0; r < 5; r++) for (let c = 0; c < 12; c++) g.fillRect(4 + c * 10.2, 6 + r * 13, 8, 10); });
    const kbm = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.15), lam({ map: kbT })); kbm.rotation.x = -Math.PI / 2; kbm.position.set(0, 0.0205, 0.02); lap.add(kbm);
    const scr = new THREE.Group(); scr.position.set(0, 0.02, -0.135); scr.rotation.x = -0.28; lap.add(scr);
    box(0.38, 0.26, 0.012, shell, 0, 0.13, -0.006, scr);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 340; const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.235), new THREE.MeshBasicMaterial({ map: ct })); sm.material.color.setScalar(1.35); sm.position.set(0, 0.13, 0.001); scr.add(sm);
    const base = []; { let v = 0.62; const rr = rng(9); for (let i = 0; i < 26; i++) { const o = v; v = Math.max(0.12, Math.min(0.8, v + (rr() - 0.56) * 0.1)); base.push([o, v]); } }
    const ticker = A.ticker || '$MOGGLES';
    let chartKey = '';
    function drawChart(p, t) {
      const k = range(p, 0.18, 0.46);
      const extra = Math.floor(k * 18);
      const key = extra + '|' + Math.floor(t * 4) + '|' + (p > 0.46 ? 1 : 0);
      if (key === chartKey) return; chartKey = key;
      const g = cv.getContext('2d');
      g.fillStyle = '#04110a'; g.fillRect(0, 0, 512, 340);
      g.strokeStyle = 'rgba(80,255,140,0.12)'; g.lineWidth = 1; for (let y = 60; y < 340; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
      g.fillStyle = '#7dff9a'; g.font = '400 40px VT323, monospace'; g.fillText(ticker, 16, 40);
      const pct = k <= 0 ? -(7 + (Math.floor(t * 3) % 5)) : Math.round(Math.pow(k, 3.2) * 1000000);
      g.textAlign = 'right'; g.fillStyle = pct < 0 ? '#ff4d6d' : p > 0.46 && Math.floor(t * 4) % 2 ? '#ffffff' : '#3dff7a';
      g.fillText((pct < 0 ? '' : '+') + pct.toLocaleString('en-US') + '%', 496, 40); g.textAlign = 'left';
      const all = base.slice(); let v = base[base.length - 1][1];
      for (let i = 0; i < extra; i++) { const o = v; v = Math.min(3.0, v + 0.05 + i * 0.012); all.push([o, v]); }
      const top = Math.max(1, ...all.map((c) => c[1]));
      const n2 = all.length, w = 480 / n2;
      all.forEach(([o, c], i) => {
        const up = c >= o, x = 16 + i * w, y0 = 330 - (o / top) * 260, y1 = 330 - (c / top) * 260;
        g.fillStyle = up ? '#3dff7a' : '#ff4d6d'; g.fillRect(x + 1, Math.min(y0, y1), Math.max(2, w - 3), Math.max(3, Math.abs(y1 - y0)));
        g.fillRect(x + w / 2 - 1, Math.min(y0, y1) - 6, 2, Math.abs(y1 - y0) + 12);
      });
      ct.needsUpdate = true;
    }
    drawChart(0, 0);
    const mug = new THREE.Group(); mug.position.set(DX - 0.35, 0.765, 0.42); s.add(mug);
    const mugM = lam({ color: 0xf2f2f6 });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.11, 16), mugM); cyl.position.y = 0.055; mug.add(cyl);
    const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 12), mugM); hdl.position.set(0.05, 0.06, 0); mug.add(hdl);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), lam({ color: 0x2a160a })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.1; mug.add(coffee);
    const steam = [];
    for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xbfc8ff, transparent: true, opacity: 0, depthWrite: false })); s.add(sp); steam.push({ sp, t: i / 6 }); }
    // low office chair that rolls away when he stands
    const chairM = lam({ color: 0x23232c });
    const chair = new THREE.Group(); s.add(chair);
    box(0.5, 0.06, 0.5, chairM, 0, 0.26, 0, chair); box(0.06, 0.6, 0.48, chairM, -0.27, 0.58, 0, chair);
    box(0.04, 0.23, 0.04, lam({ color: 0x444 }), 0, 0.12, 0, chair);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const l = box(0.3, 0.03, 0.04, lam({ color: 0x333 }), Math.cos(a) * 0.15, 0.03, Math.sin(a) * 0.15, chair); l.rotation.y = -a; }
    const SH = 1.25, HX = 0.2;
    const hero = don(s, { anim: 'idle' }, V(HX, 0, 0.0), Math.PI / 2, SH);
    const hs = hipsAt('fistpump', 0.05).multiplyScalar(SH);
    const chair0 = V(HX + hs.z - 0.06, 0, 0);
    const HL = align([
      { c: 'fistpump', p0: 0, p1: 0.2, t0: 0.05, t1: 0.05 },
      { c: 'headlean', p0: 0.2, p1: 0.44, t0: 0.35, t1: 2.5, ease: easeIO },
      { c: 'fistpump', p0: 0.44, p1: 0.56, t0: 0.3, t1: 2.3 },
      { c: 'stand', p0: 0.56, p1: 0.68, t0: 1.4, t1: 3.4, ease: easeIO },
      { c: 'dance', p0: 0.68, p1: 0.8, t0: 0, t1: 3.3 },
      { c: 'dance', p0: 0.8, p1: 2, rt: 1, t0: 3.3 },
    ]);
    const shH = shadow(s, 0.25, 0, 1.2, 1.0);
    const rain = new Bills(s, T.bill, 70, { mode: 'rain', origin: V(0.3, 0, 0.3), top: 3.2, floor: 0, area: [3.6, 3.2], speed: 0.55, seed: 7 });
    const hits = [proxy(s, 1.0, 1.6, 1.0, V(0.2, 0.9, 0), 'hero'), proxy(s, 0.45, 0.35, 0.45, V(DX - 0.2, 0.9, 0), 'pump')];
    const tgt = new THREE.Vector3(), pole = new THREE.Vector3(), shp = new THREE.Vector3();
    let kick = 0;
    function update(t, dt, p) {
      kick = Math.max(0, kick - dt);
      hero.pose(segs(p, t, HL, 0.025));
      hero.root.updateMatrixWorld(true);
      const typing = 1 - sstep(0.17, 0.22, p);
      if (typing > 0) {
        for (const [side, sz, ph] of [['Left', -1, 0], ['Right', 1, 1.7]]) {
          const tap = Math.max(0, Math.sin(t * 12 + ph)) * 0.016;
          lap.localToWorld(tgt.set(sz * (0.075 + Math.sin(t * 2 + ph) * 0.015), 0.045 + tap, 0.03));
          hero.bones[side + 'Arm'].getWorldPosition(shp);
          pole.set(shp.x - 0.3, shp.y - 0.4, shp.z + sz * 0.45);
          hero.ik(side, tgt, pole, typing);
        }
      }
      hero.update(dt, t);
      chair.position.set(chair0.x - 0.55 * easeO(range(p, 0.58, 0.7)), 0, 0.25 * easeO(range(p, 0.58, 0.7)));
      chair.rotation.y = 1.4 * easeO(range(p, 0.58, 0.72));
      shH.position.x = HX + 0.05 + hero.inner.position.z * SH;
      drawChart(p, t);
      const pumpK = range(p, 0.18, 0.46);
      const strobe = bump(p, 0.66, 0.7, 2, 3) * (Math.sin(t * 9) > 0 ? 1 : 0.4);
      green.intensity = 2.2 + pumpK * 1.1 + Math.sin(t * 9) * 0.15 + (kick > 0 ? 1.5 : 0);
      wash.intensity = pumpK * 1.6 + strobe * 6;
      hemi.intensity = 0.7 + strobe * 0.4;
      rain.set(t, range(p, 0.66, 0.8) + (kick > 0 ? 0.4 : 0));
      steam.forEach((st, i) => {
        st.t += dt * 0.35; if (st.t > 1) st.t -= 1; const u = st.t;
        st.sp.position.set(DX - 0.35 + Math.sin(u * 6 + i) * 0.02, 0.88 + u * 0.32, 0.42); st.sp.scale.setScalar(0.03 + u * 0.08); st.sp.material.opacity = Math.sin(u * Math.PI) * 0.3;
      });
    }
    return {
      id: 'chart', name: '3 AM', scene: s, hits, update,
      tap: () => { kick = 1.5; return 'cash'; },
      path: new CamPath([
        [0.0, [-0.42, 1.78, 1.05], [DX - 0.16, 0.9, -0.08], 46],
        [0.18, [-0.05, 1.55, 0.78], [DX - 0.18, 0.93, -0.06], 40],
        [0.36, [1.55, 1.34, 1.2], [0.3, 1.08, 0.0], 48],
        [0.55, [1.6, 1.42, 1.65], [0.25, 1.05, -0.05], 52],
        [0.75, [1.95, 1.62, 2.4], [0.2, 1.05, -0.2], 56],
        [1.0, [2.05, 1.68, 2.65], [0.2, 1.05, -0.2], 56],
      ]),
      ppath: new CamPath([
        [0.0, [-0.3, 1.95, 1.5], [DX - 0.2, 0.86, -0.08], 50],
        [0.18, [0.0, 1.75, 1.2], [DX - 0.2, 0.9, -0.06], 46],
        [0.36, [1.5, 1.45, 2.0], [0.35, 1.0, 0.0], 52],
        [0.55, [1.55, 1.55, 2.6], [0.3, 0.98, -0.05], 54],
        [0.75, [1.8, 1.8, 3.4], [0.25, 1.0, -0.2], 58],
        [1.0, [1.9, 1.85, 3.6], [0.25, 1.0, -0.2], 58],
      ]),
      captions: [[0.3, 0.46, '+1,000,000%']],
      music: (p) => (p < 0.2 ? { cut: 800, vol: 0.5 } : { cut: Math.min(20000, 800 + 19000 * ((p - 0.2) / 0.26) ** 2), vol: 1 }),
      panels: [['p-chart', 0.84, 2]],
      cues: [[0.2, 'pump'], [0.28, 'pump'], [0.36, 'pump'], [0.44, 'cash'], [0.58, 'whoosh'], [0.68, 'cash'], [0.72, 'cheer']],
    };
  }

  const stations = [bedroom(), backrooms(), trench(), gym(), street(), lateNight()];
  return { stations };
}
