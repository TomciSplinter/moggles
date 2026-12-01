import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeSky, canvasTex, neonTex, signMesh, blob } from './fx.js';
import { Don } from './character.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);

function rep(tex, rx, ry) {
  const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t;
}

export function buildWorld(A, opts) {
  const T = A.tex;
  for (const k of Object.keys(T)) { T[k].colorSpace = THREE.SRGBColorSpace; T[k].anisotropy = 4; }
  const scene = new THREE.Scene();
  const FOG = 0xe9917a;
  scene.fog = new THREE.Fog(FOG, 40, 165);
  scene.background = new THREE.Color(FOG);
  const sky = makeSky(T.sky_sunset, FOG, { repeat: 2, bright: 1.05 });
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xffc9e0, 0x51305e, 1.35));
  const sun = new THREE.DirectionalLight(0xffc48f, 2.1);
  sun.position.set(-40, 38, 46); scene.add(sun);

  const dons = []; const hits = []; const updaters = [];
  const blobT = A.blobTex;

  /* ---------- ground ---------- */
  const road = new THREE.Mesh(new THREE.PlaneGeometry(340, 10), lam({ map: rep(T.asphalt, 340 / 7, 10 / 7) }));
  road.rotation.x = -Math.PI / 2; road.position.set(45, 0, 0); scene.add(road);
  const marks = canvasTex(256, 320, (g) => {
    g.clearRect(0, 0, 256, 320);
    g.fillStyle = '#f2c230'; g.fillRect(0, 153, 256, 4); g.fillRect(0, 163, 256, 4);
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 78, 120, 4); g.fillRect(0, 238, 120, 4);
  });
  marks.wrapS = THREE.RepeatWrapping; marks.repeat.set(340 / 8, 1);
  const mk = new THREE.Mesh(new THREE.PlaneGeometry(340, 10), new THREE.MeshLambertMaterial({ map: marks, transparent: true, depthWrite: false }));
  mk.rotation.x = -Math.PI / 2; mk.position.set(45, 0.012, 0); scene.add(mk);
  for (const z of [-7, 7]) {
    const mats = [lam({ color: 0x9a9aa4 }), lam({ color: 0x9a9aa4 }), lam({ map: rep(T.sidewalk, 340 / 2.4, 4 / 2.4) }), lam({ color: 0x777777 }), lam({ color: 0xb0b0b8 }), lam({ color: 0xb0b0b8 })];
    const sw = new THREE.Mesh(new THREE.BoxGeometry(340, 0.18, 4), mats); sw.position.set(45, 0.09, z); scene.add(sw);
  }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), lam({ color: 0x3b2533 }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.02; scene.add(under);

  /* ---------- buildings ---------- */
  const roofMat = lam({ color: 0x9a8290 });
  const ledgeMat = lam({ color: 0xf1e3d3 });
  function sideWalls(x0, x1, h, depth, z, tint) {
    const st = lam({ map: rep(T.stucco, depth / 4, h / 4), color: tint });
    for (const [x, ry] of [[x0, -Math.PI / 2], [x1, Math.PI / 2]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(depth, h), st); p.position.set(x, h / 2, z - depth / 2); p.rotation.y = ry; scene.add(p);
    }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, depth), roofMat); roof.rotation.x = -Math.PI / 2; roof.position.set((x0 + x1) / 2, h, z - depth / 2); scene.add(roof);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.3, 0.45, 0.5), ledgeMat); ledge.position.set((x0 + x1) / 2, h + 0.22, z + 0.05); scene.add(ledge);
  }
  function facadeBuilding(x0, x1, h, tex, tint = 0xffffff, z = -9, facing = 1, depth = 16) {
    const w = x1 - x0;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lam({ map: tex, color: tint }));
    f.position.set((x0 + x1) / 2, h / 2, z); if (facing < 0) f.rotation.y = Math.PI; scene.add(f);
    if (facing > 0) sideWalls(x0, x1, h, depth, z, tint);
    else {
      const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, depth), roofMat); roof.rotation.x = -Math.PI / 2; roof.position.set((x0 + x1) / 2, h, z + depth / 2); scene.add(roof);
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.45, 0.5), ledgeMat); ledge.position.set((x0 + x1) / 2, h + 0.22, z - 0.05); scene.add(ledge);
    }
  }
  // station building: front wall with an opening + a room behind it
  function stationBuilding({ x0, x1, h, ox0, ox1, oh, tint, depth = 14, upperTex }) {
    const z = -9, th = 0.4, w = x1 - x0;
    const st = (rx, ry) => lam({ map: rep(T.stucco, rx, ry), color: tint });
    const left = new THREE.Mesh(new THREE.BoxGeometry(ox0 - x0, oh, th), st((ox0 - x0) / 4, oh / 4)); left.position.set((x0 + ox0) / 2, oh / 2, z - th / 2); scene.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(x1 - ox1, oh, th), st((x1 - ox1) / 4, oh / 4)); right.position.set((ox1 + x1) / 2, oh / 2, z - th / 2); scene.add(right);
    const upMats = Array(6).fill(st(w / 4, (h - oh) / 4));
    const ut = upperTex.clone(); ut.repeat.set(1, 0.5); ut.offset.set(0, 0.5); ut.needsUpdate = true;
    upMats[4] = lam({ map: ut, color: tint });
    const up = new THREE.Mesh(new THREE.BoxGeometry(w, h - oh, th), upMats); up.position.set((x0 + x1) / 2, oh + (h - oh) / 2, z - th / 2); scene.add(up);
    sideWalls(x0, x1, h, depth + 2, z, tint);
    return { z, th };
  }
  function room({ x0, x1, z0, z1, h, floor, wall, back, ceil, wallRep = 3 }) {
    const g = new THREE.Group();
    const w = x1 - x0, d = z0 - z1;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floor); fl.rotation.x = -Math.PI / 2; fl.position.set((x0 + x1) / 2, 0.005, (z0 + z1) / 2); g.add(fl);
    const bw = new THREE.Mesh(new THREE.PlaneGeometry(w, h), back || wall); bw.position.set((x0 + x1) / 2, h / 2, z1); g.add(bw);
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wall); lw.position.set(x0, h / 2, (z0 + z1) / 2); lw.rotation.y = Math.PI / 2; g.add(lw);
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wall); rw.position.set(x1, h / 2, (z0 + z1) / 2); rw.rotation.y = -Math.PI / 2; g.add(rw);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceil); cl.rotation.x = Math.PI / 2; cl.position.set((x0 + x1) / 2, h, (z0 + z1) / 2); g.add(cl);
    scene.add(g); return g;
  }

  // north side frontage
  facadeBuilding(-62, -40, 16.5, T.facade_pink, 0xd8c8ff);
  facadeBuilding(-40, -22, 13.5, T.facade_pawn, 0xffffff);
  facadeBuilding(-22, -4, 13.5, T.facade_pink, 0xffffff);
  facadeBuilding(-4, 8, 9, T.facade_pawn, 0xffffff);
  facadeBuilding(8, 24, 12, T.facade_pink, 0xbff3ff);
  facadeBuilding(40, 56, 12, T.facade_pink, 0xffe6a8);
  facadeBuilding(74, 88, 10.5, T.facade_pawn, 0xd9ffd9);
  facadeBuilding(106, 124, 13.5, T.facade_pink, 0xffc4dc);
  facadeBuilding(124, 140, 12, T.facade_pawn, 0xffffff);
  facadeBuilding(140, 160, 15, T.facade_pink, 0xc9d8ff);
  // south side (behind camera, seen in flights)
  const south = [[-60, -40, T.facade_pawn, 0xffffff, 11], [-40, -18, T.facade_pink, 0xc8f0ff, 14], [-18, 0, T.facade_pawn, 0xffe0c8, 10], [0, 22, T.facade_pink, 0xffd8ef, 14], [22, 40, T.facade_pawn, 0xe0ffe8, 10], [40, 62, T.facade_pink, 0xfff0b8, 15], [62, 80, T.facade_pawn, 0xd8d8ff, 11], [80, 102, T.facade_pink, 0xffffff, 14], [102, 120, T.facade_pawn, 0xffd0d0, 10], [120, 160, T.facade_pink, 0xd0fff0, 15]];
  for (const [a, b, tx, tint, h] of south) facadeBuilding(a, b, h, tx, tint, 9, -1);

  /* rooftop billboard on the home building */
  {
    const bb = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), new THREE.MeshBasicMaterial({ map: T.meme1 }));
    board.material.color.setScalar(1.1);
    board.position.set(0, 6.2, 0); bb.add(board);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(7.6, 7.6, 0.3), lam({ color: 0x222228 })); frame.position.set(0, 6.2, -0.2); bb.add(frame);
    for (const x of [-2.4, 2.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.8, 0.25), lam({ color: 0x333338 })); p.position.set(x, 1.3, -0.3); bb.add(p); }
    bb.position.set(2, 9.2, -12); scene.add(bb);
  }

  /* ---------- palms ---------- */
  {
    const trunkGeos = [], frondGeos = [];
    const barkT = canvasTex(64, 256, (g) => {
      g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 64, 256);
      for (let y = 0; y < 256; y += 16) { g.fillStyle = '#5a3f26'; g.fillRect(0, y, 64, 5); g.fillStyle = '#9a7650'; g.fillRect(0, y + 6, 64, 2); }
    }, { repeat: true });
    barkT.repeat.set(1, 4);
    const frondBase = new THREE.PlaneGeometry(1.6, 4.2, 1, 6);
    frondBase.translate(0, 2.1, 0);
    { const p = frondBase.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.12 * y * y); } }
    const spots = [];
    for (let x = -60; x <= 160; x += 11) if (![32, 65, 97].some((c) => Math.abs(x - c) < 6)) spots.push([x + 1.5, -7.4]);
    for (let x = -55; x <= 160; x += 13) spots.push([x, 7.4]);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [x, z] of spots) {
      const hgt = 8.5 + rnd() * 3.5, lean = (rnd() - 0.5) * 0.9;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + lean * 0.6, hgt * 0.55, z), new THREE.Vector3(x + lean, hgt, z + (rnd() - 0.5) * 0.6));
      trunkGeos.push(new THREE.TubeGeometry(curve, 8, 0.2, 6, false));
      const top = curve.getPoint(1);
      const n = 9;
      for (let i = 0; i < n; i++) {
        const f = frondBase.clone();
        f.rotateX(-(0.35 + rnd() * 0.5));
        f.rotateY((i / n) * Math.PI * 2 + rnd() * 0.4);
        f.translate(top.x, top.y - 0.1, top.z);
        frondGeos.push(f);
      }
    }
    const trunks = new THREE.Mesh(mergeGeometries(trunkGeos), lam({ map: barkT }));
    const fronds = new THREE.Mesh(mergeGeometries(frondGeos), lam({ map: T.palm, alphaTest: 0.45, side: THREE.DoubleSide }));
    scene.add(trunks, fronds);
  }

  /* street lamps */
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 }); bulbMat.color.multiplyScalar(2.2);
  for (const x of [-30, 16, 48, 80, 114, 140]) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7, 6), lam({ color: 0x2a2a30 })); pole.position.y = 3.5; g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2), lam({ color: 0x2a2a30 })); arm.position.set(0, 6.9, -0.9); g.add(arm);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.8), bulbMat); bulb.position.set(0, 6.8, -1.8); g.add(bulb);
    g.position.set(x, 0, 7.6); scene.add(g);
  }

  /* ---------- the car ---------- */
  let car = null;
  if (A.car) {
    car = new THREE.Group();
    const m = A.car.scene;
    m.traverse((o) => { if (o.isMesh) { const mp = T.car_tex || o.material.map; if (mp) mp.colorSpace = THREE.SRGBColorSpace; o.material = new THREE.MeshLambertMaterial({ map: mp, emissive: 0xffffff, emissiveMap: mp, emissiveIntensity: 0.12 }); } });
    m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    m.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
    const holder = new THREE.Group(); holder.add(m);
    const long = sz.x >= sz.z ? sz.x : sz.z;
    if (sz.z > sz.x) holder.rotation.y = Math.PI / 2;
    holder.rotation.y += (opts.carFlip ? Math.PI : 0);
    holder.scale.setScalar(5.4 / long);
    car.add(holder);
    const sh = blob(blobT, 6.4, 3.2); sh.position.y = 0.02; car.add(sh);
    car.position.set(6.4, 0, -2.6);
    car.userData = { hop: 0, holder };
    scene.add(car);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.6, 2.4), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(car.position.x, 0.8, car.position.z); proxy.userData.kind = 'car'; scene.add(proxy); hits.push(proxy);
  }

  const S = 1.3; // world character scale
  function addDon(o, pos, ry, proxyKind) {
    const d = new Don(A.don, { scale: S, scene, ...o });
    d.root.position.copy(pos); d.root.rotation.y = ry;
    scene.add(d.root);
    const sh = blob(blobT, 1.5, 1.2); sh.position.set(pos.x, (o.shadowY ?? pos.y) + 0.02, pos.z); scene.add(sh);
    if (proxyKind) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.7, 1.0), new THREE.MeshBasicMaterial({ visible: false }));
      p.position.set(pos.x, pos.y + 0.85, pos.z); p.userData.kind = proxyKind; p.userData.don = d; scene.add(p); hits.push(p);
    }
    dons.push(d); return d;
  }

  /* ---------- STATION 0: HOME ---------- */
  const dHome = addDon({ hat: true, chain: true, cigar: true }, new THREE.Vector3(2.3, 0, -0.4), -0.5, 'don');

  /* ---------- STATION 1: PRECINCT / lineup room ---------- */
  stationBuilding({ x0: 24, x1: 40, h: 10, ox0: 27.5, ox1: 36.5, oh: 4.4, tint: 0xa9bde0, upperTex: T.facade_pink });
  {
    const tile = canvasTex(128, 128, (g) => { g.fillStyle = '#e9e9ee'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#18181c'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }, { repeat: true });
    tile.repeat.set(16 / 1.2, 11 / 1.2);
    const wallM = lam({ color: 0x9aa3b4 });
    const chart = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#e8e8ea'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2a2a2e'; g.fillStyle = '#2a2a2e'; g.font = '400 34px Anton, Impact, sans-serif'; g.textBaseline = 'middle';
      for (let i = 0; i <= 15; i++) {
        const y = h - (i / 15) * h; const ft = Math.floor((i + 6) / 2), inch = (i % 2) ? '0' : '6';
        g.lineWidth = i % 2 ? 4 : 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        if (i > 0 && i < 15) { const lab = `${ft}'${inch}"`; g.fillText(lab, 14, y - 16); g.textAlign = 'right'; g.fillText(lab, w - 14, y - 16); g.textAlign = 'left'; }
      }
    });
    room({ x0: 24.4, x1: 39.6, z0: -9.4, z1: -21, h: 4.6, floor: lam({ map: tile, color: 0xb8b8c0 }), wall: wallM, ceil: lam({ color: 0x7d8290 }) });
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.8), lam({ map: chart, color: 0xd8d8dc }));
    ch.position.set(32, 1.4, -20.97); scene.add(ch);
    const num = canvasTex(256, 128, (g) => { g.fillStyle = '#111'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#fff'; g.font = '400 90px Anton, Impact'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 128, 66); });
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), new THREE.MeshBasicMaterial({ map: num })); nm.position.set(32, 3.15, -20.95); scene.add(nm);
    for (const x of [28, 32, 36]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.35), new THREE.MeshBasicMaterial({ color: 0xf4fbff })); p.material.color.multiplyScalar(1.25); p.position.set(x, 4.56, -14.5); scene.add(p); }
    const pl = new THREE.PointLight(0xf2f6ff, 13, 16, 1.6); pl.position.set(32, 3.9, -14.5); scene.add(pl);
    const sign = signMesh(neonTex('POLICE', { color: '#39b6ff' }), 7, 1.75, 1.7); sign.position.set(32, 6.0, -8.75); scene.add(sign);
    const sub = signMesh(neonTex('PRECINCT 1M', { color: '#ffffff', font: '400 120px Anton, Impact, sans-serif', glow: 16 }), 3.4, 0.85, 1.3); sub.position.set(32, 4.85, -8.75); scene.add(sub);
    const red = new THREE.MeshBasicMaterial({ color: 0xff2030 }), blue = new THREE.MeshBasicMaterial({ color: 0x2060ff });
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.2), red); l1.position.set(26.3, 4.2, -8.85);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.2), blue); l2.position.set(37.7, 4.2, -8.85);
    scene.add(l1, l2);
    updaters.push((t) => { const a = Math.floor(t * 4) % 2; red.color.setRGB(a ? 3 : 0.3, 0.05, 0.08); blue.color.setRGB(0.05, 0.15, a ? 0.3 : 3); });
  }
  const dFile = addDon({ placard: ['MOST WANTED', '1,000,000'] }, new THREE.Vector3(32, 0, -18.6), 0, 'don');

  /* ---------- STATION 2: HIDEOUT / backrooms + memes ---------- */
  stationBuilding({ x0: 56, x1: 74, h: 9, ox0: 60, ox1: 70, oh: 3.6, tint: 0xb9f7df, upperTex: T.facade_pink });
  const frames = [];
  {
    const ceilT = canvasTex(128, 128, (g) => { g.fillStyle = '#d9d2a8'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#a49c74'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128); }, { repeat: true });
    ceilT.repeat.set(18 / 1.2, 15 / 1.2);
    const wallM = lam({ map: rep(T.wall_yellow, 6, 1.2), color: 0xfff4c8 });
    room({ x0: 56.4, x1: 73.6, z0: -9.4, z1: -24, h: 3.4, floor: lam({ map: rep(T.carpet, 6, 5) }), wall: wallM, back: lam({ map: rep(T.wall_yellow, 6, 1.2), color: 0xfff4c8 }), ceil: lam({ map: ceilT }) });
    const panelM = new THREE.MeshBasicMaterial({ color: 0xfffbe0 }); panelM.color.multiplyScalar(1.6);
    const flick = [];
    for (let x = 58; x <= 72; x += 3.4) for (let z = -11.5; z >= -22.5; z -= 3.6) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.6), panelM.clone()); p.position.set(x, 3.38, z); scene.add(p); flick.push(p);
    }
    updaters.push((t) => { const f = flick[5]; const on = Math.sin(t * 37) + Math.sin(t * 13.3) > -0.4; f.material.color.setScalar(on ? 1.6 : 0.25); });
    const pl = new THREE.PointLight(0xfff0b0, 20, 16, 1.6); pl.position.set(65, 3.0, -16); scene.add(pl);
    const pillarM = lam({ map: rep(T.wall_yellow, 0.5, 1.2), color: 0xfff4c8 });
    for (const [x, z] of [[59.2, -15.5], [67.4, -18.4]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.4, 1.1), pillarM); p.position.set(x, 1.7, z); scene.add(p); }
    const part = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.4, 4.4), pillarM); part.position.set(72.9, 1.7, -14.2); scene.add(part);
    // framed memes
    const frameM = lam({ color: 0x2a1d12 });
    const spots = [[60.6, 1.75, -23.95, 0], [63.6, 1.75, -23.95, 0], [66.6, 1.75, -23.95, 0], [69.6, 1.75, -23.95, 0],
      [56.45, 1.75, -13.2, Math.PI / 2], [56.45, 1.75, -17.4, Math.PI / 2], [73.55, 1.75, -20.4, -Math.PI / 2], [73.55, 1.75, -11.6, -Math.PI / 2]];
    spots.forEach(([x, y, z, ry], i) => {
      const g = new THREE.Group();
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.86, 0.08), frameM); g.add(fr);
      const im = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.62), new THREE.MeshBasicMaterial({ map: T['meme' + (i + 1)] })); im.position.z = 0.045; g.add(im);
      g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
      fr.userData.kind = 'meme'; fr.userData.idx = i; hits.push(fr);
      im.userData.kind = 'meme'; im.userData.idx = i; hits.push(im);
      frames.push(g);
    });
    const sign = signMesh(neonTex('HIDEOUT', { color: '#ff3d8b' }), 6.4, 1.6, 1.7); sign.position.set(65, 5.0, -8.75); scene.add(sign);
    const vac = signMesh(neonTex('NO VACANCY', { color: '#7dff6a', font: '400 110px Anton, Impact, sans-serif', glow: 18 }), 2.6, 0.65, 1.4); vac.position.set(72.2, 3.95, -8.75); scene.add(vac);
    updaters.push((t) => { vac.visible = (Math.sin(t * 2.2) > -0.7) || (Math.sin(t * 31) > 0); });
  }
  const dHide = addDon({ hat: true }, new THREE.Vector3(68.3, 0, -19.15), -0.45, 'don');

  /* ---------- STATION 3: BANK / vault ---------- */
  stationBuilding({ x0: 88, x1: 106, h: 11, ox0: 91, ox1: 103, oh: 5.2, tint: 0xfff0d2, upperTex: T.facade_pink });
  let counter = null;
  {
    const floorT = canvasTex(128, 128, (g) => { g.fillStyle = '#2b2a30'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#3b3a42'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); }, { repeat: true });
    floorT.repeat.set(10, 8);
    room({ x0: 88.4, x1: 105.6, z0: -9.4, z1: -22, h: 5.6, floor: lam({ map: floorT }), wall: lam({ map: rep(T.vault_wall, 5, 1.6), color: 0xd9cbb0 }), ceil: lam({ color: 0x2a2626 }) });
    for (const x of [90.2, 103.8]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 5.2, 12), lam({ color: 0xf7ecd8 })); c.position.set(x, 2.6, -8.6); scene.add(c); }
    const sign = signMesh(neonTex('BANK OF THE BLOCK', { color: '#ffcc33', font: '400 120px Anton, Impact, sans-serif', w: 1536 }), 10.5, 1.75, 1.6); sign.position.set(97, 6.5, -8.75); scene.add(sign);
    // vault door (open) on the left wall
    const steel = lam({ color: 0xb8bcc8 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.28, 10, 40), steel); ring.rotation.y = Math.PI / 2; ring.position.set(88.5, 2.5, -15.6); scene.add(ring);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40), new THREE.MeshBasicMaterial({ color: 0x0a0806 })); hole.rotation.y = Math.PI / 2; hole.position.set(88.45, 2.5, -15.6); scene.add(hole);
    const faceT = canvasTex(512, 512, (g) => {
      g.fillStyle = '#9ea3b0'; g.fillRect(0, 0, 512, 512);
      for (let r = 240; r > 40; r -= 38) { g.strokeStyle = r % 76 ? '#7d8290' : '#c9ced8'; g.lineWidth = 8; g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2); g.stroke(); }
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.fillStyle = '#5d616c'; g.beginPath(); g.arc(256 + Math.cos(a) * 215, 256 + Math.sin(a) * 215, 12, 0, Math.PI * 2); g.fill(); }
    });
    const door = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.55, 40), [steel, lam({ map: faceT }), lam({ map: faceT })]);
    disc.rotation.x = Math.PI / 2; door.add(disc);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 24), lam({ color: 0xd8b060 })); wheel.position.z = 0.42; door.add(wheel);
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.07), lam({ color: 0xd8b060 })); sp.rotation.z = (i / 3) * Math.PI; sp.position.z = 0.42; door.add(sp); }
    door.position.set(90.0, 2.5, -12.6); door.rotation.y = -0.15; scene.add(door);
    // cash mound
    const cx = 100.2, cz = -16.6, R = 2.05, Hm = 1.05;
    const capM = lam({ color: 0x3e4a34 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), capM); cap.scale.y = Hm / R; cap.position.set(cx, 0, cz); scene.add(cap);
    const edgeT = canvasTex(128, 64, (g) => { g.fillStyle = '#e9eedf'; g.fillRect(0, 0, 128, 64); for (let y = 0; y < 64; y += 4) { g.fillStyle = '#c8cfba'; g.fillRect(0, y, 128, 1); } g.fillStyle = '#c99a2e'; g.fillRect(52, 0, 24, 64); });
    const billM = lam({ map: T.bill }), edgeM = lam({ map: edgeT });
    const stackG = new THREE.BoxGeometry(0.5, 0.14, 0.22);
    const N = 520;
    const stacks = new THREE.InstancedMesh(stackG, [edgeM, edgeM, billM, billM, edgeM, edgeM], N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
    let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2, r = R * Math.sqrt(rnd()) * 0.98;
      const y = Hm * (1 - (r / R) ** 2) - rnd() * 0.06;
      p.set(cx + Math.cos(a) * r, Math.max(0.05, y), cz + Math.sin(a) * r);
      e.set((rnd() - 0.5) * 0.5 * (r / R + 0.2), rnd() * Math.PI, (rnd() - 0.5) * 0.5 * (r / R + 0.2)); q.setFromEuler(e);
      m4.compose(p, q, sc); stacks.setMatrixAt(i, m4);
    }
    scene.add(stacks);
    // scattered floor bills + gold bars
    const goldM = new THREE.MeshPhongMaterial({ color: 0xffc83a, specular: 0xfff3b0, shininess: 80, emissive: 0x4a3200 });
    const bar = new THREE.CylinderGeometry(0.075, 0.105, 0.075, 4); bar.rotateY(Math.PI / 4); bar.scale(1.9, 1, 0.75);
    const bars = new THREE.InstancedMesh(bar, goldM, 60); let bi = 0;
    for (const [bx, bz] of [[93.4, -19.8], [103.4, -19.4], [103.8, -12.6]]) {
      for (let lv = 0; lv < 4; lv++) for (let j = 0; j < 5 - lv; j++) for (let k = 0; k < 3 - Math.min(lv, 2); k++) {
        if (bi >= 60) break;
        p.set(bx + (j - (4 - lv) / 2) * 0.3, 0.04 + lv * 0.078, bz + (k - 1) * 0.18 + lv * 0.0); q.identity(); m4.compose(p, q, sc); bars.setMatrixAt(bi++, m4);
      }
    }
    bars.count = bi; scene.add(bars);
    // counter display
    const ctr = document.createElement('canvas'); ctr.width = 1024; ctr.height = 256;
    const ctrT = new THREE.CanvasTexture(ctr); ctrT.colorSpace = THREE.SRGBColorSpace;
    const drawCtr = (n) => {
      const g = ctr.getContext('2d');
      g.fillStyle = '#2a1c08'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#d8a640'; g.lineWidth = 14; g.strokeRect(7, 7, 1010, 242);
      g.fillStyle = '#100a02'; g.fillRect(40, 40, 944, 176);
      g.fillStyle = '#7dff6a'; g.shadowColor = '#7dff6a'; g.shadowBlur = 20; g.font = '400 150px VT323, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('$' + n.toLocaleString('en-US'), 512, 132); g.shadowBlur = 0; ctrT.needsUpdate = true;
    };
    drawCtr(1000000);
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: ctrT })); cm.position.set(102.6, 4.5, -21.95); scene.add(cm);
    counter = { draw: drawCtr };
    const pl = new THREE.PointLight(0xffd59a, 34, 20, 1.6); pl.position.set(99, 5.0, -14.0); scene.add(pl);
    const pl2 = new THREE.PointLight(0x7dffd8, 14, 10, 1.6); pl2.position.set(91, 2.5, -15.6); scene.add(pl2);
  }
  const dVault = addDon({ hat: true, chain: true, cigar: true, anim: A.don.clips.sit ? 'sit' : 'idle', shadowY: -5 }, new THREE.Vector3(100.2, A.don.clips.sit ? 1.02 : 1.05, -16.3), -0.25, 'don');

  /* ---------- money rain ---------- */
  const rain = (() => {
    const N = 280;
    const g = new THREE.PlaneGeometry(0.34, 0.146);
    const mat = new THREE.MeshLambertMaterial({ map: T.bill, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: T.bill, emissiveIntensity: 0.25 });
    const mesh = new THREE.InstancedMesh(g, mat, N);
    mesh.frustumCulled = false;
    const P = [];
    for (let i = 0; i < N; i++) P.push({ on: false, p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), land: 0 });
    let head = 0;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    function burst(center, n = 90, spread = 4.5) {
      for (let k = 0; k < n; k++) {
        const b = P[head]; head = (head + 1) % N;
        b.on = true; b.land = 0;
        b.p.set(center.x + (Math.random() - 0.5) * spread * 2, center.y + 3.2 + Math.random() * 6, center.z + (Math.random() - 0.5) * spread * 1.4);
        b.v.set((Math.random() - 0.5) * 0.6, -0.9 - Math.random() * 1.1, (Math.random() - 0.5) * 0.6);
        b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        b.w.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6);
      }
    }
    function update(dt, t) {
      for (let i = 0; i < N; i++) {
        const b = P[i];
        if (b.on) {
          if (b.land === 0) {
            b.p.addScaledVector(b.v, dt);
            b.p.x += Math.sin(t * 2.3 + i) * dt * 0.5;
            b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
            const floorY = groundAt(b.p.x, b.p.z);
            if (b.p.y <= floorY) { b.p.y = floorY + 0.01 + (i % 7) * 0.002; b.land = 1; b.r.set(-Math.PI / 2, b.r.y, 0); }
          }
          q.setFromEuler(b.r);
          m4.compose(b.p, q, one);
        } else m4.makeTranslation(0, -100, 0);
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    scene.add(mesh);
    return { burst, update };
  })();
  function groundAt(x, z) {
    if (Math.abs(z) > 5 && Math.abs(z) < 9) return 0.18;
    { const r = Math.hypot(x - 100.2, z + 16.6); if (r < 2.05) return 1.05 * (1 - (r / 2.05) ** 2); }
    return 0;
  }

  /* ---------- stations (camera poses) ---------- */
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const stations = [
    { id: 'home', pos: V(0.2, 0.95, 4.4), look: V(3.4, 2.0, -3.0), ppos: V(1.6, 1.5, 4.6), plook: V(2.3, -0.5, -0.4), door: V(0.8, 2.4, 5.5), fov: 50, don: dHome },
    { id: 'file', pos: V(30.4, 1.5, -13.2), look: V(31.0, 1.25, -18.6), ppos: V(32, 1.6, -12.6), plook: V(32, -0.9, -18.6), door: V(32, 2.4, 2.5), fov: 50, don: dFile },
    { id: 'memes', pos: V(64.6, 1.6, -12.4), look: V(66.4, 1.5, -22), ppos: V(66.0, 1.7, -11.6), plook: V(67.3, -0.4, -20.5), door: V(65, 2.4, 2.5), fov: 56, don: dHide },
    { id: 'vault', pos: V(95.2, 2.2, -9.6), look: V(99.6, 1.75, -16.6), ppos: V(100.0, 2.6, -10.4), plook: V(100.2, -0.6, -16.4), door: V(97, 2.6, 2.5), fov: 52, don: dVault },
  ];
  const arrival = { pos: V(3.2, 27, 9), look: V(2.4, 0, -1.4) };

  function update(t, dt) {
    for (const d of dons) d.update(dt, t);
    for (const u of updaters) u(t, dt);
    rain.update(dt, t);
    if (car) {
      const h = car.userData.holder;
      const ph = car.userData.hop;
      if (ph > 0) {
        car.userData.hop = Math.max(0, ph - dt);
        const k = 1.6 - car.userData.hop; // seconds since hop start
        h.position.y = Math.max(0, Math.sin(k * 9) * 0.55 * Math.exp(-k * 1.6));
        h.rotation.z = Math.sin(k * 9 + 0.6) * 0.06 * Math.exp(-k * 1.6);
      } else { h.position.y = 0.02 * Math.sin(t * 2); h.rotation.z = 0; }
    }
  }
  function hopCar() { if (car) car.userData.hop = 1.6; }

  return { scene, sky, stations, arrival, dons, dHome, dVault, dFile, dHide, hits, frames, rain, update, hopCar, counter, car };
}
