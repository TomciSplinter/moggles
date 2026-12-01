import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { canvasTex, softDot } from './fx.js';

let DOT = null;

function cleanClip(clip, name) {
  const c = clip.clone();
  c.name = name;
  c.tracks = c.tracks.filter((t) => !t.name.endsWith('.scale'));
  return c;
}

/* Prepare the template once: material swap, orientation, clips. */
export function prepareDon(gltf, anims, texMap) {
  const tpl = gltf.scene;
  let skinned = null;
  tpl.traverse((o) => {
    if (o.isMesh) {
      skinned = o;
      const old = o.material;
      const map = texMap || old.map;
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 2; }
      o.material = new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 });
      o.frustumCulled = false;
    }
  });
  tpl.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tpl);
  const clips = { idle: cleanClip(gltf.animations[0], 'idle') };
  if (anims) for (const a of anims.animations) clips[a.name] = cleanClip(a, a.name);
  // hips position of a clip at time t, in Don space (scale 1, metres)
  const hipT = {};
  for (const [k, c] of Object.entries(clips)) { const tr = c.tracks.find((x) => x.name === 'Hips.position'); if (tr) hipT[k] = tr.createInterpolant(); }
  const hipsAt = (name, t, out = new THREE.Vector3()) => {
    const it = hipT[name]; if (!it) return out.set(0, 0.43, 0);
    const d = clips[name].duration; const v = it.evaluate(Math.min(Math.max(t, 0), d));
    return out.set(v[0] * 0.01, v[1] * 0.01, v[2] * 0.01);
  };
  // bind-pose vertices in template space, for accessory fitting
  const pos = skinned.geometry.attributes.position;
  const verts = [];
  const v = new THREE.Vector3();
  skinned.skeleton.update();
  for (let i = 0; i < pos.count; i += 1) { skinned.getVertexPosition(i, v); skinned.localToWorld(v); verts.push(v.clone()); }
  return { tpl, clips, box, verts, hipsAt, H: box.max.y - box.min.y };
}

function frontZ(verts, x, y, tol = 0.04) {
  let best = -Infinity;
  for (const p of verts) if (Math.abs(p.x - x) < tol && Math.abs(p.y - y) < tol && p.z > best) best = p.z;
  return best === -Infinity ? 0 : best;
}
function halfWidth(verts, y, tol = 0.025, zmin = -0.05) {
  let best = 0;
  for (const p of verts) if (Math.abs(p.y - y) < tol && p.z > zmin && Math.abs(p.x) > best && Math.abs(p.x) < 0.42) best = Math.abs(p.x);
  return best;
}

function hatGeo() {
  const pts = [
    [0.0, 0.0], [0.27, 0.0], [0.29, 0.012], [0.27, 0.02], [0.17, 0.022],
    [0.165, 0.05], [0.158, 0.13], [0.14, 0.16], [0.09, 0.165], [0.04, 0.148], [0.0, 0.152],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 20);
  g.scale(1, 1, 0.86);
  return g;
}

function chainTex() {
  return canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#5a3d05'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.45, '#e0b22a'); gr.addColorStop(1, '#6b4a08');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x + 16, h / 2, 15, 12, 0.35, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#4a3004'; g.beginPath(); g.ellipse(x + 16, h / 2, 6, 4, 0.35, 0, Math.PI * 2); g.fill();
    }
  }, { repeat: true });
}

function placardTex(line1, line2) {
  return canvasTex(512, 300, (g, w, h) => {
    g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#666'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '400 64px Anton, Impact, sans-serif';
    g.fillText(line1, w / 2, 110); g.font = '400 92px Anton, Impact, sans-serif'; g.fillText(line2, w / 2, 230);
  });
}

export class Don {
  constructor(proto, opts = {}) {
    this.proto = proto;
    this.root = new THREE.Group();
    this.inner = new THREE.Group(); this.root.add(this.inner);
    this.model = SkeletonUtils.clone(proto.tpl); this.inner.add(this.model);
    const s = opts.scale || 1;
    this.root.scale.setScalar(s);
    this.mesh = null;
    this.model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); this.mesh = o; } });
    if (opts.shadow) {
      this.mesh.material = new THREE.MeshLambertMaterial({ color: 0x050407, emissive: 0x0a0812 });
    }
    this.bones = {};
    this.model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.mixer = new THREE.AnimationMixer(this.model);
    this.scrub = false;
    this.actions = {};
    for (const [k, c] of Object.entries(proto.clips)) this.actions[k] = this.mixer.clipAction(c);
    this.cur = null;
    this.smoke = null;
    this.mixer.addEventListener('finished', (e) => {
      if (this._then) { const n = this._then; this._then = null; this.play(n, { fade: 0.35 }); }
    });
    // accessories are fitted in bind pose with the root at identity
    const keep = this.root.scale.clone();
    this.root.scale.set(1, 1, 1); this.root.updateMatrixWorld(true);
    if (opts.hat) this.addHat();
    if (opts.chain) this.addChain();
    if (opts.cigar) this.addCigar(opts.scene);
    if (opts.placard) this.addPlacard(opts.placard);
    if (opts.helmet) this.addHelmet(opts.helmet === true ? 0x55622e : opts.helmet);
    if (opts.map) this.addMap(opts.map);
    if (opts.shadow) this.addGlowEye(opts.shadow === true ? 0xff2a3a : opts.shadow);
    this.root.scale.copy(keep); this.root.updateMatrixWorld(true);
    this.play(opts.anim || 'idle', { fade: 0, offset: Math.random() * 3 });
  }

  addGlowEye(color) {
    const H = this.proto.H, vs = this.proto.verts;
    const y = 0.86 * H, z = frontZ(vs, 0, y, 0.06);
    DOT = DOT || softDot();
    const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    eye.material.color.multiplyScalar(3);
    eye.scale.setScalar(0.32 * (H / 1.2)); eye.position.set(0, y, z + 0.04);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    core.scale.setScalar(0.09 * (H / 1.2)); core.position.set(0, y, z + 0.05);
    this.root.add(eye, core); eye.updateMatrixWorld(true); core.updateMatrixWorld(true);
    (this.head || this.root).attach(eye); (this.head || this.root).attach(core);
    this.eyes = [eye, core];
  }

  /* Scrubbed pose: list of { c, t, w, loop, off } (or [c, t, w]). Overrides any playing clip. */
  pose(list) {
    const A = this.actions;
    if (!this.scrub) { for (const k in A) { A[k].stop(); A[k]._on = false; } this.scrub = true; }
    for (const k in A) A[k]._w = 0;
    let ox = 0, oy = 0, oz = 0;
    for (const e of list) {
      const c = e.c ?? e[0], t = e.t ?? e[1], w = e.w ?? e[2];
      const a = A[c]; if (!a) continue;
      const d = a.getClip().duration;
      a._w += w;
      a.time = (e.loop ? ((t % d) + d) % d : Math.min(Math.max(t, 0), d - 1e-4));
      if (e.off) { ox += e.off[0] * w; oy += e.off[1] * w; oz += e.off[2] * w; }
    }
    for (const k in A) {
      const a = A[k];
      if (a._w > 0.001) { const tt = a.time; if (!a._on) { a.play(); a._on = true; } a.enabled = true; a.time = tt; a.setEffectiveTimeScale(0); a.setEffectiveWeight(a._w); }
      else if (a._on) { a.stop(); a._on = false; }
    }
    this.cur = null; this.curName = null;
    this.inner.position.set(ox, oy, oz);
    // the mixer skips bones whose blended value did not change, so undo last frame's
    // hand-made tweaks (IK, head nods) before it runs, or they pile up frame after frame
    const B = this._boneList || (this._boneList = Object.values(this.bones));
    if (this._base) for (let i = 0; i < B.length; i++) { B[i].quaternion.copy(this._base[i].q); B[i].position.copy(this._base[i].p); }
    this.mixer.update(0);
    if (!this._base) this._base = B.map(() => ({ q: new THREE.Quaternion(), p: new THREE.Vector3() }));
    for (let i = 0; i < B.length; i++) { this._base[i].q.copy(B[i].quaternion); this._base[i].p.copy(B[i].position); }
  }

  /* Two-bone IK for an arm: side 'Left' | 'Right', target and pole in world space. */
  ik(side, target, pole, w = 1) {
    if (w <= 0.001) return;
    const up = this.bones[side + 'Arm'], lo = this.bones[side + 'ForeArm'], en = this.bones[side + 'Hand'];
    if (!up || !lo || !en) return;
    twoBone(up, lo, en, target, pole, w);
  }

  get head() { return this.bones.Head || this.bones.head; }
  get chest() { return this.bones.Spine02 || this.bones.Spine01 || this.bones.Spine; }

  addHat() {
    const H = this.proto.H, vs = this.proto.verts;
    let top = 0; for (const p of vs) if (Math.abs(p.x) < 0.08 && p.y > top) top = p.y;
    const hat = new THREE.Group();
    const felt = new THREE.MeshLambertMaterial({ color: 0x1a1a20, emissive: 0x050508 });
    const body = new THREE.Mesh(hatGeo(), felt);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.17, 0.035, 20, 1, true), new THREE.MeshLambertMaterial({ color: 0x9b1530, side: THREE.DoubleSide }));
    band.scale.z = 0.86; band.position.y = 0.045;
    hat.add(body, band);
    const k = H / 1.2;
    hat.scale.setScalar(k * 1.05);
    hat.position.set(0.01, top - 0.06 * k, -0.02 * k);
    hat.rotation.set(-0.12, 0, -0.16);
    this.root.add(hat); hat.updateMatrixWorld(true);
    (this.head || this.root).attach(hat);
    this.hat = hat;
  }

  addChain() {
    const H = this.proto.H, vs = this.proto.verts;
    const y0 = 0.79 * H, drop = 0.2 * H;
    const hw = Math.max(0.18, halfWidth(vs, y0 - drop * 0.3)) * 0.84;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI - (i / 24) * Math.PI;
      const x = hw * Math.cos(a);
      const y = y0 - drop * Math.sin(a);
      const z = frontZ(vs, x, y) + 0.016;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tex = chainTex(); tex.repeat.set(14, 1);
    const gold = new THREE.MeshPhongMaterial({ color: 0xffd04a, map: tex, specular: 0xfff1b8, shininess: 70, emissive: 0x3a2600 });
    const chain = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.017 * (H / 1.2), 6, false), gold);
    const med = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.016, 20), new THREE.MeshPhongMaterial({ color: 0xffcf3d, specular: 0xffffff, shininess: 90, emissive: 0x4a3000, map: canvasTex(128, 128, (g) => {
      g.fillStyle = '#e8b923'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#7a5200'; g.font = '400 100px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 64, 70);
    }) }));
    const bottom = pts[12];
    med.position.set(bottom.x, bottom.y - 0.07, frontZ(vs, 0, bottom.y - 0.07) + 0.02);
    med.rotation.x = Math.PI / 2; med.rotation.y = 0;
    const grp = new THREE.Group(); grp.add(chain, med);
    this.root.add(grp); grp.updateMatrixWorld(true);
    (this.chest || this.root).attach(grp);
    this.chain = grp;
  }

  addCigar(scene) {
    const H = this.proto.H, vs = this.proto.verts, k = H / 1.2;
    const y = 0.835 * H, x = 0.13 * H;
    const z = frontZ(vs, x, y, 0.05);
    const cig = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.019 * k, 0.021 * k, 0.17 * k, 8), new THREE.MeshLambertMaterial({ color: 0x5a3216 }));
    body.rotation.x = Math.PI / 2; body.position.z = 0.085 * k;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.023 * k, 0.023 * k, 0.02 * k, 8), new THREE.MeshLambertMaterial({ color: 0xd4a72c }));
    band.rotation.x = Math.PI / 2; band.position.z = 0.04 * k;
    const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.019 * k, 0.019 * k, 0.012 * k, 8), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
    ember.material.color.multiplyScalar(2.2);
    ember.rotation.x = Math.PI / 2; ember.position.z = 0.172 * k;
    cig.add(body, band, ember);
    cig.position.set(x, y, z - 0.01);
    cig.rotation.set(0.32, 0.42, 0);
    this.root.add(cig); cig.updateMatrixWorld(true);
    (this.head || this.root).attach(cig);
    this.ember = ember;
    if (scene) {
      DOT = DOT || softDot();
      const pool = [];
      for (let i = 0; i < 9; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xd9d4e6, transparent: true, opacity: 0, depthWrite: false, fog: false }));
        sp.userData.t = i / 9; scene.add(sp); pool.push(sp);
      }
      this.smoke = pool;
    }
  }

  addHelmet(color) {
    const H = this.proto.H, vs = this.proto.verts, k = H / 1.2;
    let top = 0; for (const p of vs) if (Math.abs(p.x) < 0.08 && p.y > top) top = p.y;
    const pts = [[0, 0], [0.33, 0], [0.345, 0.012], [0.33, 0.024], [0.21, 0.03], [0.2, 0.085], [0.16, 0.135], [0.09, 0.162], [0, 0.17]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 18);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, emissive: 0x0a0c04 }));
    m.scale.setScalar(k * 1.08);
    m.position.set(0.0, top - 0.075 * k, -0.01 * k);
    m.rotation.set(-0.06, 0, 0.08);
    this.root.add(m); m.updateMatrixWorld(true);
    (this.head || this.root).attach(m);
    this.helmet = m;
  }

  addMap(tex) {
    const H = this.proto.H, vs = this.proto.verts, k = H / 1.2;
    const y = 0.52 * H;
    const z = frontZ(vs, 0, y, 0.06) + 0.16 * k;
    const g = new THREE.PlaneGeometry(0.62 * k, 0.46 * k, 4, 1);
    { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.18); }
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15 }));
    m.position.set(0, y, z); m.rotation.set(-0.75, 0, 0);
    this.root.add(m); m.updateMatrixWorld(true);
    (this.chest || this.root).attach(m);
    this.mapMesh = m;
  }

  addPlacard([l1, l2]) {
    const H = this.proto.H, vs = this.proto.verts, k = H / 1.2;
    const y = 0.5 * H;
    const z = frontZ(vs, 0, y, 0.06) + 0.06 * k;
    const grp = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(0.5 * k, 0.29 * k), new THREE.MeshBasicMaterial({ map: placardTex(l1, l2) }));
    board.position.set(0, y, z);
    board.rotation.x = -0.12;
    const lm = new THREE.LineBasicMaterial({ color: 0x111111 });
    for (const sx of [-1, 1]) {
      const g = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(sx * 0.2 * k, y + 0.14 * k, z - 0.005),
        new THREE.Vector3(sx * 0.17 * k, 0.78 * H, frontZ(vs, sx * 0.17 * k, 0.78 * H, 0.06) + 0.005),
      ]);
      grp.add(new THREE.Line(g, lm));
    }
    grp.add(board);
    this.root.add(grp); grp.updateMatrixWorld(true);
    (this.chest || this.root).attach(grp);
  }

  play(name, { fade = 0.3, once = false, then = null, offset = 0, speed = 1 } = {}) {
    const a = this.actions[name];
    if (!a) return;
    if (this.scrub) { this.scrub = false; this._base = null; for (const k in this.actions) { this.actions[k].stop(); this.actions[k]._on = false; } this.cur = null; this.inner.position.set(0, 0, 0); }
    if (this.cur === a && !once) return;
    a.reset();
    a.setEffectiveTimeScale(speed);
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    if (offset) a.time = offset % a.getClip().duration;
    a.enabled = true;
    a.setEffectiveWeight(1);
    if (this.cur && this.cur !== a && fade > 0) a.crossFadeFrom(this.cur, fade, false);
    else if (this.cur && this.cur !== a) this.cur.stop();
    a.play();
    this.cur = a; this.curName = name;
    this._then = once ? (then || 'idle') : null;
  }

  setClip(plane) { this.mesh.material.clippingPlanes = plane ? [plane] : null; this.mesh.material.needsUpdate = true; }

  update(dt, t) {
    if (!this.scrub) this.mixer.update(dt);
    if (this.ember) this.ember.material.color.setRGB(2.2 + Math.sin(t * 3.1) * 0.5, 0.9 + Math.sin(t * 3.1) * 0.25, 0.2);
    if (this.smoke && this.ember && this.root.visible) {
      const tip = this.ember.getWorldPosition(_v);
      const sc = this.root.scale.x;
      for (const sp of this.smoke) {
        sp.userData.t += dt * 0.32;
        if (sp.userData.t > 1) { sp.userData.t -= 1; sp.userData.ox = (Math.random() - 0.5) * 0.06; }
        const u = sp.userData.t;
        sp.position.set(tip.x + (sp.userData.ox || 0) + Math.sin(u * 6 + t) * 0.05 * sc, tip.y + u * 0.6 * sc, tip.z + u * 0.05);
        sp.scale.setScalar((0.05 + u * 0.22) * sc);
        sp.material.opacity = Math.sin(u * Math.PI) * 0.35;
      }
    }
  }
  setVisible(v) { this.root.visible = v; if (this.smoke) for (const s of this.smoke) s.visible = v; }
}
const _v = new THREE.Vector3();

/* ---------- analytic two-bone IK (world space) ---------- */
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _E = new THREE.Vector3(), _Tr = new THREE.Vector3();
const _dir = new THREE.Vector3(), _pv = new THREE.Vector3(), _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(), _bp = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _o1 = new THREE.Quaternion(), _o2 = new THREE.Quaternion();
function aim(bone, from, to) {
  bone.getWorldPosition(_bp);
  _a1.subVectors(from, _bp).normalize(); _a2.subVectors(to, _bp).normalize();
  _q1.setFromUnitVectors(_a1, _a2);
  bone.parent.getWorldQuaternion(_q2);
  _q3.copy(_q2).multiply(bone.quaternion);
  _q1.multiply(_q3);
  bone.quaternion.copy(_q2.invert().multiply(_q1));
  bone.updateMatrixWorld(true);
}
export function twoBone(up, lo, en, target, pole, w = 1) {
  _o1.copy(up.quaternion); _o2.copy(lo.quaternion);
  up.updateWorldMatrix(true, true);
  up.getWorldPosition(_A); lo.getWorldPosition(_B); en.getWorldPosition(_C);
  const l1 = _A.distanceTo(_B), l2 = _B.distanceTo(_C);
  _dir.subVectors(target, _A);
  let d = _dir.length();
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
  _dir.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _pv.subVectors(pole, _A); _pv.addScaledVector(_dir, -_pv.dot(_dir));
  if (_pv.lengthSq() < 1e-8) _pv.set(0, -1, 0); _pv.normalize();
  _E.copy(_A).addScaledVector(_dir, a).addScaledVector(_pv, h);
  _Tr.copy(_A).addScaledVector(_dir, d);
  aim(up, _B, _E);
  en.getWorldPosition(_C);
  aim(lo, _C, _Tr);
  if (w < 0.999) {
    up.quaternion.slerpQuaternions(_o1, up.quaternion.clone(), w);
    lo.quaternion.slerpQuaternions(_o2, lo.quaternion.clone(), w);
    up.updateMatrixWorld(true);
  }
}
