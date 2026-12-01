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
export function prepareDon(gltf, extra, texMap) {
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
  for (const [k, g] of Object.entries(extra)) if (g && g.animations[0]) clips[k] = cleanClip(g.animations[0], k);
  // bind-pose vertices in template space, for accessory fitting
  const pos = skinned.geometry.attributes.position;
  const verts = [];
  const v = new THREE.Vector3();
  skinned.skeleton.update();
  for (let i = 0; i < pos.count; i += 1) { skinned.getVertexPosition(i, v); skinned.localToWorld(v); verts.push(v.clone()); }
  return { tpl, clips, box, verts, H: box.max.y - box.min.y };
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
    this.root = SkeletonUtils.clone(proto.tpl);
    const s = opts.scale || 1;
    this.root.scale.setScalar(s);
    this.mesh = null;
    this.root.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); this.mesh = o; } });
    this.bones = {};
    this.root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.mixer = new THREE.AnimationMixer(this.root);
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
    this.root.scale.copy(keep); this.root.updateMatrixWorld(true);
    this.play(opts.anim || 'idle', { fade: 0, offset: Math.random() * 3 });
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
    this.mixer.update(dt);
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
