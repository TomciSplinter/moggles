import * as THREE from 'three';
import { makeSky, makeChecker, canvasTex, blob, ease, seg } from './fx.js';
import { StakeScreen, UI } from './screen.js';
import { Don } from './character.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);

export const TL = {
  type0: 0.9, perKey: 0.16, cursor0: 2.0, cursor1: 2.6, click: 2.68, flash: 2.78,
  emerge0: 2.95, emerge1: 3.7, pull0: 3.55, pull1: 4.6, jump0: 4.55, land: 5.4, seated: 5.75, dive: 1.75,
};

export function buildIntro(A, brand, ticker) {
  const T = A.tex;
  const scene = new THREE.Scene();
  const FOG = 0x9b78c8;
  scene.background = new THREE.Color(FOG);
  scene.add(makeSky(T.sky_void, FOG, { repeat: 2, bright: 1.0 }));
  const floor = makeChecker({ tile: 1.0, fog: FOG, near: 6, far: 55, a: 0.015, b: 0.82 });
  scene.add(floor);
  scene.add(new THREE.HemisphereLight(0xe8d8ff, 0x3a2a55, 1.6));
  const key = new THREE.DirectionalLight(0xfff0e0, 1.7); key.position.set(4, 7, 3); scene.add(key);

  /* desk + chair */
  const woodT = canvasTex(256, 256, (g) => {
    g.fillStyle = '#7b4a26'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${40 + Math.random() * 30},${20 + Math.random() * 15},8,${0.25 + Math.random() * 0.3})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); const y = Math.random() * 256; g.moveTo(0, y); g.bezierCurveTo(80, y + Math.random() * 12 - 6, 170, y + Math.random() * 12 - 6, 256, y); g.stroke(); }
  }, { repeat: true });
  const wood = lam({ map: woodT });
  const desk = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.75), wood); top.position.y = 0.75; desk.add(top);
  for (const [x, z] of [[-0.7, -0.33], [0.7, -0.33], [-0.7, 0.33], [0.7, 0.33]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, 0.06), wood); l.position.set(x, 0.375, z); desk.add(l); }
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.68), wood); drawer.position.set(0.48, 0.6, 0); desk.add(drawer);
  scene.add(desk);
  const chair = new THREE.Group();
  const seatM = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), wood); seatM.position.y = 0.46; chair.add(seatM);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.04), wood); back.position.set(0, 0.74, 0.21); chair.add(back);
  for (const [x, z] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.04), wood); l.position.set(x, 0.23, z); chair.add(l); }
  chair.position.set(-0.05, 0, 0.6); chair.rotation.y = 0; scene.add(chair);
  const sh1 = blob(A.blobTex, 2.2, 1.4); sh1.position.y = 0.01; scene.add(sh1);

  /* CRT */
  const beige = lam({ color: 0xbfb294 });
  const crt = new THREE.Group();
  const bodyG = new THREE.BoxGeometry(0.5, 0.44, 0.46, 1, 1, 1);
  { const p = bodyG.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) { p.setX(i, p.getX(i) * 0.66); p.setY(i, p.getY(i) * 0.7 - 0.02); } bodyG.computeVertexNormals(); }
  const body = new THREE.Mesh(bodyG, beige); crt.add(body);
  const SW = 0.37, SH = 0.2775;
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.44, 0.02), beige); bezel.position.z = 0.235; crt.add(bezel);
  const inset = new THREE.Mesh(new THREE.PlaneGeometry(SW + 0.03, SH + 0.03), lam({ color: 0x1a1a1a })); inset.position.z = 0.2455; crt.add(inset);
  const screenGeo = new THREE.PlaneGeometry(SW, SH, 24, 18);
  { const p = screenGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (SW / 2), y = p.getY(i) / (SH / 2); p.setZ(i, 0.01 * (1 - x * x * 0.6) * (1 - y * y * 0.6)); } }
  const screenUI = new StakeScreen(brand, ticker);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenUI.tex });
  const screen = new THREE.Mesh(screenGeo, screenMat); screen.position.z = 0.246; crt.add(screen);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.01), new THREE.MeshBasicMaterial({ color: 0x55ff77 })); led.material.color.multiplyScalar(2); led.position.set(0.2, -0.195, 0.246); crt.add(led);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.3), beige); stand.position.y = -0.24; crt.add(stand);
  crt.position.set(0, 0.78 + 0.26, -0.12);
  scene.add(crt);
  const keysT = canvasTex(256, 96, (g) => { g.fillStyle = '#cfc3a6'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#efe6d0'; for (let r = 0; r < 4; r++) for (let c = 0; c < 15; c++) g.fillRect(6 + c * 16.5 + (r % 2) * 4, 8 + r * 21, 13, 16); });
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.15), [beige, beige, lam({ map: keysT }), beige, beige, beige]); kb.position.set(-0.02, 0.795, 0.2); kb.rotation.x = 0.05; scene.add(kb);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.09), beige); mouse.position.set(0.32, 0.79, 0.22); scene.add(mouse);
  const glow = new THREE.PointLight(0x5ff5dc, 0.8, 3, 1.5); glow.position.set(0, 1.0, 0.9); scene.add(glow);

  /* floating bills in the void */
  const billG = new THREE.PlaneGeometry(0.34, 0.146);
  const bills = new THREE.InstancedMesh(billG, new THREE.MeshBasicMaterial({ map: T.bill, side: THREE.DoubleSide, fog: true }), 46);
  const BL = [];
  for (let i = 0; i < 46; i++) {
    const a = Math.PI * (1.05 + Math.random() * 0.9), r = 3.2 + Math.random() * 10;
    BL.push({ p: new THREE.Vector3(Math.cos(a) * r, 0.6 + Math.random() * 5.5, Math.sin(a) * r - 1.5), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), s: 0.7 + Math.random() * 1.6 });
  }
  scene.add(bills);

  /* the Don (intro instance) */
  const don = new Don(A.don, { scale: 0.07 });
  scene.add(don.root);
  const donShadow = blob(A.blobTex, 1.3, 1.0); donShadow.visible = false; scene.add(donShadow);
  const portalT = new THREE.WebGLRenderTarget(640, 480, { type: THREE.UnsignedByteType });

  // useful world-space points
  crt.updateMatrixWorld(true);
  const screenCenter = screen.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0.01));
  const screenZ = screenCenter.z;
  const uiToWorld = (u, v) => new THREE.Vector3((u / UI.W - 0.5) * SW, (0.5 - v / UI.H) * SH, 0).applyMatrix4(screen.matrixWorld);
  const inputTop = uiToWorld(UI.input.x + UI.input.w * 0.42, UI.input.y + 4);
  const stakeCenter = uiToWorld(UI.stakeCard.x + UI.stakeCard.w / 2, UI.stakeCard.y + UI.stakeCard.h * 0.42);
  const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), -screenZ);
  const clipUp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(inputTop.y - 0.004));

  const seat = new THREE.Vector3(-0.05, 0.44, 0.63);
  const wide = { pos: new THREE.Vector3(0.95, 1.32, 3.05), look: new THREE.Vector3(-0.08, 0.95, -0.2) };
  const widePortrait = { pos: new THREE.Vector3(0.72, 1.6, 4.1), look: new THREE.Vector3(-0.02, 0.82, -0.15) };

  function closeup(aspect, fovDeg) {
    const f = THREE.MathUtils.degToRad(fovDeg);
    const portrait = aspect < 0.95;
    const target = portrait ? stakeCenter : screenCenter;
    const halfH = portrait ? (UI.stakeCard.h / UI.H) * SH * 0.52 : SH * 0.52;
    const halfW = portrait ? (UI.stakeCard.w / UI.W) * SW * 0.54 : SW * 0.54;
    const dH = halfH / Math.tan(f / 2);
    const dW = halfW / (Math.tan(f / 2) * aspect);
    const d = Math.max(dH, dW);
    return { pos: target.clone().add(new THREE.Vector3(0, 0, d)), look: target.clone() };
  }

  const digitsAt = ['1', '10', '100', '1,000', '10,000', '100,000', '1,000,000'];
  const state = {};
  function reset() {
    Object.assign(state, { lastTyped: -1, clicked: false, flashed: false, popped: false, landed: false, seated: false, portal: false, diveAt: null, done: false, uiKey: '' });
    screenUI.set({ typed: '', caret: true, cursor: null, press: 0, flash: 0, ready: 0, msg: '' });
    screenMat.map = screenUI.tex; screenMat.needsUpdate = true;
    don.setVisible(false); donShadow.visible = false; don.setClip(null);
  }
  reset();
  function enter(it) { if (state.diveAt === null) state.diveAt = it; }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tmp = new THREE.Vector3(), one = new THREE.Vector3();
  function tick(it, dt, t, cam, aspect, ev) {
    BL.forEach((b, i) => {
      b.r.x += b.w.x * dt * 0.6; b.r.y += b.w.y * dt * 0.6; q.setFromEuler(b.r);
      tmp.copy(b.p); tmp.y += Math.sin(t * 0.6 + i) * 0.15; one.setScalar(b.s);
      m4.compose(tmp, q, one); bills.setMatrixAt(i, m4);
    });
    bills.instanceMatrix.needsUpdate = true;

    /* screen */
    const caret = Math.floor(t * 2.4) % 2 === 0;
    let typedN = -1;
    for (let i = 0; i < 7; i++) if (it >= TL.type0 + i * TL.perKey) typedN = i;
    if (typedN !== state.lastTyped) { state.lastTyped = typedN; if (typedN >= 0 && it < TL.cursor0) ev('key'); }
    const typed = typedN >= 0 ? digitsAt[typedN] : '';
    let cursor = null;
    if (it >= TL.cursor0 - 0.3 && it < TL.flash + 0.2) {
      const k = ease.io3(seg(it, TL.cursor0, TL.cursor1));
      const bx = UI.button.x + UI.button.w * 0.55, by = UI.button.y + UI.button.h * 0.55;
      cursor = [THREE.MathUtils.lerp(1420, bx, k), THREE.MathUtils.lerp(1130, by, k) - Math.sin(k * Math.PI) * 80];
    }
    const press = it >= TL.click && it < TL.click + 0.18 ? 1 : 0;
    if (it >= TL.click && !state.clicked) { state.clicked = true; ev('click'); }
    const flash = it >= TL.flash ? Math.max(0, 1 - (it - TL.flash) / 0.5) : 0;
    if (it >= TL.flash && !state.flashed) { state.flashed = true; ev('glitch'); }
    const ready = typed === '1,000,000' ? 0.6 + 0.4 * Math.sin(t * 8) : 0;
    const msg = it >= TL.seated ? (Math.floor(t * 2) % 2 ? 'ENTER \u25B8' : '') : it >= TL.flash ? 'Staked \u2713' : '';
    const key = `${typed}|${caret && typedN < 6}|${cursor ? cursor.map((c) => c | 0).join(',') : ''}|${press}|${flash.toFixed(2)}|${ready.toFixed(1)}|${msg}|${Math.floor(t * 6)}`;
    if (!state.portal && key !== state.uiKey) {
      state.uiKey = key; screenUI.s.phase = t * 0.8;
      screenUI.set({ typed, caret: caret && typedN < 6, cursor, press, flash, ready, msg });
    }
    glow.intensity = 0.8 + flash * 8 + (state.portal ? 0.8 : 0);

    /* the character */
    const S1 = 1.0, s0 = 0.056;
    if (it < TL.emerge0) {
      if (don.root.visible) don.setVisible(false);
    } else if (it < TL.jump0) {
      if (!don.root.visible) { don.setVisible(true); don.mesh.material.clippingPlanes = [clipUp]; don.mesh.material.needsUpdate = true; don.play('idle', { fade: 0 }); }
      if (!state.popped) { state.popped = true; ev('pop'); }
      const k = ease.ob(seg(it, TL.emerge0, TL.emerge1));
      don.root.scale.setScalar(s0);
      don.root.position.set(inputTop.x, inputTop.y - 0.07 + k * 0.058, screenZ + 0.03);
      don.root.rotation.set(0, 0, 0);
    } else {
      if (!don.root.visible) don.setVisible(true);
      if (don.mesh.material.clippingPlanes) don.setClip(null);
      const k = seg(it, TL.jump0, TL.land);
      const a = new THREE.Vector3(inputTop.x, inputTop.y - 0.012, screenZ + 0.03);
      const c = new THREE.Vector3((a.x + seat.x) / 2 + 0.1, 1.85, (a.z + seat.z) / 2 + 0.15);
      const kk = ease.io3(k);
      don.root.position.copy(a).multiplyScalar((1 - kk) ** 2).addScaledVector(c, 2 * (1 - kk) * kk).addScaledVector(seat, kk * kk);
      don.root.scale.setScalar(THREE.MathUtils.lerp(s0, S1, ease.o3(Math.min(1, k * 1.5))));
      don.root.rotation.set(k < 1 ? -0.35 * Math.sin(k * Math.PI) : 0, Math.PI * ease.io3(k), 0);
      const want = k > 0.55 && A.don.clips.sit ? 'sit' : 'idle';
      if (don.curName !== want) don.play(want, { fade: want === 'sit' ? 0.3 : 0 });
      if (k >= 1 && !state.landed) { state.landed = true; ev('land'); }
      if (it >= TL.seated && !state.seated) { state.seated = true; ev('seated'); }
    }
    don.update(dt, t);

    /* camera */
    const C0 = closeup(aspect, cam.fov);
    const W = aspect < 0.95 ? widePortrait : wide;
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    if (it < TL.pull0) {
      pos.copy(C0.pos); look.copy(C0.look); pos.z += seg(it, 0, TL.pull0) * 0.03;
    } else {
      const k = ease.io3(seg(it, TL.pull0, TL.pull1));
      pos.lerpVectors(C0.pos, W.pos, k); look.lerpVectors(C0.look, W.look, k);
      pos.y += Math.sin(k * Math.PI) * 0.3;
      if (state.landed && it < TL.land + 0.35) { const sk = (1 - (it - TL.land) / 0.35) * 0.025; pos.x += (Math.random() - 0.5) * sk; pos.y += (Math.random() - 0.5) * sk; }
      if (k >= 1 && state.diveAt === null) { pos.x += Math.sin(t * 0.5) * 0.05; pos.y += Math.sin(t * 0.7) * 0.03; }
    }
    if (state.diveAt !== null) {
      const dk = seg(it, state.diveAt, state.diveAt + TL.dive);
      if (!state.portal) { state.portal = true; screenMat.map = portalT.texture; screenMat.needsUpdate = true; ev('portal'); }
      const e = ease.i2(dk);
      const p0 = W.pos, p1 = new THREE.Vector3(0.3, 1.78, 1.35), p2 = screenCenter.clone().add(new THREE.Vector3(0, 0, 0.03));
      pos.copy(p0).multiplyScalar((1 - e) ** 2).addScaledVector(p1, 2 * (1 - e) * e).addScaledVector(p2, e * e);
      look.lerpVectors(W.look, screenCenter, Math.min(1, dk * 1.5));
      if (dk >= 1 && !state.done) { state.done = true; ev('done'); }
    }
    return { pos, look, warp: state.diveAt !== null ? seg(it, state.diveAt + TL.dive * 0.55, state.diveAt + TL.dive) * 0.55 : 0 };
  }

  return { scene, tick, reset, enter, state, don, screenUI, portalT, screenCenter, closeup, TL };
}
