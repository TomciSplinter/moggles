import * as THREE from 'three';
import { makeSky, makeChecker, canvasTex, blob, ease, seg } from './fx.js';
import { StakeScreen, UI } from './screen.js';
import { Don } from './character.js';
import { sstep } from './tl.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);

export const TL = {
  type0: 0.9, perKey: 0.16, cursor0: 2.0, cursor1: 2.6, click: 2.68, flash: 2.78,
  emerge0: 2.95, emerge1: 3.7, pull0: 3.55, pull1: 5.0, jump0: 4.55, land: 5.4, seated: 5.75, dive: 1.75,
};
export const SEATED_SCALE = 1.25;

function woodTex(base = '#b8743a', dark = 'rgba(90,45,15,', w = 256, h = 256) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `${dark}${0.12 + Math.random() * 0.28})`; g.lineWidth = 1 + Math.random() * 3;
      g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + Math.random() * 12 - 6, w * 0.66, y + Math.random() * 12 - 6, w, y); g.stroke();
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,220,170,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  }, { repeat: true });
}

export function buildIntro(A, brand, ticker) {
  const T = A.tex;
  const scene = new THREE.Scene();
  const FOG = 0xc9a2ee;
  scene.background = new THREE.Color(FOG);
  scene.add(makeSky(T.sky_void, FOG, { repeat: 2, bright: 1.05 }));
  const floor = makeChecker({ tile: 0.55, fog: FOG, near: 7, far: 48, a: 0.02, b: 0.9 });
  scene.add(floor);
  scene.add(new THREE.HemisphereLight(0xf2e6ff, 0x4a3666, 1.55));
  const key = new THREE.DirectionalLight(0xfff0e0, 1.8); key.position.set(3, 7, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8a8ff, 0.8); rim.position.set(-4, 3, -5); scene.add(rim);

  /* small honey-wood school desk + slat chair, like the tape */
  const wood = lam({ map: woodTex() });
  const woodD = lam({ map: woodTex('#9c5a2a', 'rgba(70,30,8,') });
  const DW = 1.12, DD = 0.64, DH = 0.74;
  const desk = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(DW, 0.045, DD), wood); top.position.y = DH - 0.022; desk.add(top);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(DW - 0.1, 0.09, DD - 0.1), woodD); apron.position.y = DH - 0.09; desk.add(apron);
  for (const [x, z] of [[-DW / 2 + 0.05, -DD / 2 + 0.05], [DW / 2 - 0.05, -DD / 2 + 0.05], [-DW / 2 + 0.05, DD / 2 - 0.05], [DW / 2 - 0.05, DD / 2 - 0.05]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, DH - 0.05, 0.05), woodD); l.position.set(x, (DH - 0.05) / 2, z); desk.add(l);
  }
  scene.add(desk);
  const sh1 = blob(A.blobTex, 2.0, 1.4); sh1.position.set(0, 0.01, 0.3); scene.add(sh1);

  /* beige PC: desktop case + CRT + keyboard */
  const beige = lam({ color: 0xcdbf9e });
  const beigeD = lam({ color: 0xa99c7c });
  const pc = new THREE.Group();
  const caseM = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.42), beige); caseM.position.y = 0.06; pc.add(caseM);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.005), lam({ color: 0x2a2a2a })); slot.position.set(0.12, 0.07, 0.211); pc.add(slot);
  const slot2 = slot.clone(); slot2.position.y = 0.04; pc.add(slot2);
  const pled = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.01, 0.005), new THREE.MeshBasicMaterial({ color: 0xff5a3a })); pled.position.set(-0.2, 0.06, 0.211); pc.add(pled);
  pc.position.set(0, DH, -0.12);
  scene.add(pc);
  const crt = new THREE.Group();
  const bodyG = new THREE.BoxGeometry(0.46, 0.4, 0.42, 1, 1, 1);
  { const p = bodyG.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) { p.setX(i, p.getX(i) * 0.68); p.setY(i, p.getY(i) * 0.72 - 0.02); } bodyG.computeVertexNormals(); }
  const body = new THREE.Mesh(bodyG, beige); crt.add(body);
  const SW = 0.34, SH = 0.255;
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.02), beige); bezel.position.z = 0.215; crt.add(bezel);
  const inset = new THREE.Mesh(new THREE.PlaneGeometry(SW + 0.03, SH + 0.03), lam({ color: 0x1a1a1a })); inset.position.z = 0.2255; crt.add(inset);
  const screenGeo = new THREE.PlaneGeometry(SW, SH, 24, 18);
  { const p = screenGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (SW / 2), y = p.getY(i) / (SH / 2); p.setZ(i, 0.01 * (1 - x * x * 0.6) * (1 - y * y * 0.6)); } }
  const screenUI = new StakeScreen(brand, ticker);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenUI.tex });
  const screen = new THREE.Mesh(screenGeo, screenMat); screen.position.z = 0.226; crt.add(screen);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.01), new THREE.MeshBasicMaterial({ color: 0x55ff77 })); led.material.color.multiplyScalar(2); led.position.set(0.19, -0.178, 0.226); crt.add(led);
  crt.position.set(0, DH + 0.12 + 0.2, -0.1);
  scene.add(crt);
  const keysT = canvasTex(256, 96, (g) => { g.fillStyle = '#c9bc9b'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#efe6d0'; for (let r = 0; r < 4; r++) for (let c = 0; c < 15; c++) g.fillRect(6 + c * 16.5 + (r % 2) * 4, 8 + r * 21, 13, 16); });
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.024, 0.15), [beige, beige, lam({ map: keysT }), beige, beige, beige]); kb.position.set(0, DH + 0.012, 0.19); kb.rotation.x = 0.05; scene.add(kb);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.09), beige); mouse.position.set(0.33, DH + 0.012, 0.2); scene.add(mouse);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.33, DH + 0.01, 0.15), new THREE.Vector3(0.3, DH + 0.005, 0.0), new THREE.Vector3(0.2, DH + 0.005, -0.2)]), 12, 0.004, 4), beigeD); scene.add(cable);
  const glow = new THREE.PointLight(0x5ff5dc, 0.8, 3, 1.5); glow.position.set(0, 1.15, 0.8); scene.add(glow);

  /* the Don sits on this chair after the jump */
  const S1 = SEATED_SCALE;
  const seat = new THREE.Vector3(-0.02, 0, 0.75);
  const chair = new THREE.Group();
  const SY = 0.255, SWd = 0.5, SDp = 0.46;
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(SWd, 0.045, SDp), wood); cSeat.position.y = SY; chair.add(cSeat);
  for (const [x, z, h] of [[-0.22, -0.2, SY], [0.22, -0.2, SY], [-0.22, 0.2, 0.86], [0.22, 0.2, 0.86]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.045), woodD); l.position.set(x, h / 2, z); chair.add(l);
  }
  for (const y of [0.48, 0.63, 0.78]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.025), wood); sl.position.set(0, y, 0.205); chair.add(sl); }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.03), woodD); rail.position.set(0, 0.12, -0.2); chair.add(rail);
  // backrest sits just behind his back, the seat under his hips
  chair.position.set(seat.x, 0, seat.z + 0.085);
  scene.add(chair);
  const shC = blob(A.blobTex, 0.9, 0.8); shC.position.set(seat.x, 0.012, seat.z + 0.1); scene.add(shC);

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
  const portalT = new THREE.WebGLRenderTarget(640, 480, { type: THREE.UnsignedByteType });

  // useful world-space points
  crt.updateMatrixWorld(true);
  const screenCenter = screen.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0.01));
  const screenZ = screenCenter.z;
  const uiToWorld = (u, v) => new THREE.Vector3((u / UI.W - 0.5) * SW, (0.5 - v / UI.H) * SH, 0).applyMatrix4(screen.matrixWorld);
  const inputTop = uiToWorld(UI.input.x + UI.input.w * 0.42, UI.input.y + 4);
  const stakeCenter = uiToWorld(UI.stakeCard.x + UI.stakeCard.w / 2, UI.stakeCard.y + UI.stakeCard.h * 0.42);
  const clipUp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(inputTop.y - 0.004));

  // wide shot from behind his right shoulder, like Tape 2: him on the left, the PC on the right
  const wide = { pos: new THREE.Vector3(1.42, 1.1, 2.45), look: new THREE.Vector3(-0.22, 0.8, -0.1), fov: 60 };
  const widePortrait = { pos: new THREE.Vector3(1.3, 1.36, 3.05), look: new THREE.Vector3(0.02, 0.76, -0.1), fov: 60 };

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
    don.setVisible(false); don.setClip(null);
  }
  reset();
  function enter(it) { if (state.diveAt === null) state.diveAt = it; }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tmp = new THREE.Vector3(), one = new THREE.Vector3();
  const tgt = new THREE.Vector3(), pole = new THREE.Vector3(), sh = new THREE.Vector3();
  const hq1 = new THREE.Quaternion(), hq2 = new THREE.Quaternion(), UPY = new THREE.Vector3(0, 1, 0);
  const idleDur = A.don.clips.idle.duration;
  const SEAT_CLIP = A.don.clips.fistpump ? 'fistpump' : 'sit';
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
    const msg = it >= TL.seated ? (Math.floor(t * 2) % 2 ? 'ENTER ▸' : '') : it >= TL.flash ? 'Staked ✓' : '';
    const key = `${typed}|${caret && typedN < 6}|${cursor ? cursor.map((c) => c | 0).join(',') : ''}|${press}|${flash.toFixed(2)}|${ready.toFixed(1)}|${msg}|${Math.floor(t * 6)}`;
    if (!state.portal && key !== state.uiKey) {
      state.uiKey = key; screenUI.s.phase = t * 0.8;
      screenUI.set({ typed, caret: caret && typedN < 6, cursor, press, flash, ready, msg });
    }
    glow.intensity = 0.8 + flash * 8 + (state.portal ? 0.8 : 0);

    /* the character */
    const s0 = 0.056;
    let typing = 0;
    if (it < TL.emerge0) {
      if (don.root.visible) don.setVisible(false);
    } else if (it < TL.jump0) {
      if (!don.root.visible) { don.setVisible(true); don.mesh.material.clippingPlanes = [clipUp]; don.mesh.material.needsUpdate = true; }
      if (!state.popped) { state.popped = true; ev('pop'); }
      const k = ease.ob(seg(it, TL.emerge0, TL.emerge1));
      don.root.scale.setScalar(s0);
      don.root.position.set(inputTop.x, inputTop.y - 0.07 + k * 0.058, screenZ + 0.03);
      don.root.rotation.set(0, 0, 0);
      don.pose([{ c: 'idle', t: t % idleDur, w: 1 }]);
    } else {
      if (!don.root.visible) don.setVisible(true);
      if (don.mesh.material.clippingPlanes) don.setClip(null);
      const k = seg(it, TL.jump0, TL.land);
      const a = new THREE.Vector3(inputTop.x, inputTop.y - 0.012, screenZ + 0.03);
      const c = new THREE.Vector3((a.x + seat.x) / 2 - 0.1, 1.95, (a.z + seat.z) / 2 + 0.1);
      const kk = ease.io3(k);
      don.root.position.copy(a).multiplyScalar((1 - kk) ** 2).addScaledVector(c, 2 * (1 - kk) * kk).addScaledVector(seat, kk * kk);
      don.root.scale.setScalar(THREE.MathUtils.lerp(s0, S1, ease.o3(Math.min(1, k * 1.5))));
      don.root.rotation.set(k < 1 ? -0.35 * Math.sin(k * Math.PI) : 0, Math.PI * ease.io3(k), 0);
      const w = sstep(0.45, 0.9, k);
      don.pose([{ c: 'idle', t: t % idleDur, w: 1 - w }, { c: SEAT_CLIP, t: 0.05, w }]);
      typing = state.landed ? sstep(TL.land + 0.15, TL.land + 0.6, it) : 0;
      if (k >= 1 && !state.landed) { state.landed = true; ev('land'); }
      if (it >= TL.seated && !state.seated) { state.seated = true; ev('seated'); }
    }
    if (typing > 0) {
      don.root.updateMatrixWorld(true);
      for (const [side, sx, ph] of [['Left', -1, 0], ['Right', 1, 1.7]]) {
        const tap = Math.max(0, Math.sin(t * 13 + ph)) * 0.018 + Math.max(0, Math.sin(t * 7.3 + ph * 2.1)) * 0.008;
        tgt.set(kb.position.x + sx * (0.085 + Math.sin(t * 2.1 + ph) * 0.02), kb.position.y + 0.035 + tap, kb.position.z + 0.02);
        don.bones[side + 'Arm'].getWorldPosition(sh);
        pole.set(sh.x + sx * 0.45, sh.y - 0.35, sh.z + 0.35);
        don.ik(side, tgt, pole, typing);
      }
      // glance over his right shoulder at the camera, with a slow sway (absolute, world-space yaw)
      const sway = Math.sin(t * 0.7) * 0.06;
      for (const [b, a] of [[don.bones.Spine02, -0.3], [don.bones.neck, -0.25], [don.head, -0.55]]) {
        if (!b) continue;
        b.parent.getWorldQuaternion(hq1);
        hq2.setFromAxisAngle(UPY, (a + sway * 0.5) * typing);
        b.quaternion.premultiply(hq1).premultiply(hq2).premultiply(hq1.invert());
        b.updateMatrixWorld(true);
      }
    }
    don.update(dt, t);

    /* camera */
    const C0 = closeup(aspect, cam.fov);
    const W = aspect < 0.95 ? widePortrait : wide;
    const pos = new THREE.Vector3(), look = new THREE.Vector3();
    let fov = 40;
    if (it < TL.pull0) {
      pos.copy(C0.pos); look.copy(C0.look); pos.z += seg(it, 0, TL.pull0) * 0.03;
    } else {
      const k = ease.io3(seg(it, TL.pull0, TL.pull1));
      // swing out and round behind his right shoulder
      const mid = new THREE.Vector3(1.25, 1.6, 1.4);
      pos.copy(C0.pos).multiplyScalar((1 - k) ** 2).addScaledVector(mid, 2 * (1 - k) * k).addScaledVector(W.pos, k * k);
      look.lerpVectors(C0.look, W.look, k);
      fov = THREE.MathUtils.lerp(40, W.fov, k);
      if (state.landed && it < TL.land + 0.35) { const sk = (1 - (it - TL.land) / 0.35) * 0.025; pos.x += (Math.random() - 0.5) * sk; pos.y += (Math.random() - 0.5) * sk; }
      if (k >= 1 && state.diveAt === null) { pos.x += Math.sin(t * 0.5) * 0.05; pos.y += Math.sin(t * 0.7) * 0.03; }
    }
    if (state.diveAt !== null) {
      const dk = seg(it, state.diveAt, state.diveAt + TL.dive);
      if (!state.portal) { state.portal = true; screenMat.map = portalT.texture; screenMat.needsUpdate = true; ev('portal'); }
      const e = ease.i2(dk);
      const p0 = W.pos, p1 = new THREE.Vector3(0.15, 2.5, 0.4), p2 = screenCenter.clone().add(new THREE.Vector3(0, 0, 0.03));
      pos.copy(p0).multiplyScalar((1 - e) ** 2).addScaledVector(p1, 2 * (1 - e) * e).addScaledVector(p2, e * e);
      look.lerpVectors(W.look, screenCenter, Math.min(1, dk * 1.5));
      fov = THREE.MathUtils.lerp(W.fov, 36, ease.io3(dk));
      // never fly through his head on the way into the screen
      if (don.root.visible && pos.distanceTo(don.head.getWorldPosition(tmp)) < 0.55) don.setVisible(false);
      if (dk >= 1 && !state.done) { state.done = true; ev('done'); }
    }
    return { pos, look, fov, warp: state.diveAt !== null ? seg(it, state.diveAt + TL.dive * 0.55, state.diveAt + TL.dive) * 0.55 : 0 };
  }

  return { scene, tick, reset, enter, state, don, screenUI, portalT, screenCenter, closeup, TL };
}
