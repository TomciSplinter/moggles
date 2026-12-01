import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VHSShader, blobTexture, ease, seg } from './fx.js';
import { prepareDon } from './character.js';
import { buildIntro, TL } from './intro.js';
import { buildWorld } from './world.js';
import { Sound } from './audio.js';

/* ======== edit me: brand, contract, links ======== */
const CONFIG = {
  name: 'THE DON',
  ticker: '$DON',
  ca: '', // paste the contract address here when it is live
  links: [['X', '#'], ['Telegram', '#'], ['Chart', '#']],
  carFlip: false,
};
const MEMES = [
  'Cruising the boulevard, 6 PM sharp.',
  'Where it all started.',
  'Took a shortcut through the backrooms.',
  'Counting is cardio.',
  'When the bag hits before the alarm.',
  'Fishing for liquidity.',
  'Booked. Bonded. Unbothered.',
  'Office hours.',
];
const TIPS = ['TIP: Type 1,000,000. Trust the process.', 'TIP: Tap the Don to make it rain.', 'TIP: The hydraulics go hard. Tap the car.', 'TIP: Snitches get stitches. Holders get memes.', 'TIP: Scroll, swipe or use the arrow keys.'];

const Q = new URLSearchParams(location.search);
const SHOT = Q.get('shot');
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

/* ---------- brand text ---------- */
$$('[data-brand]').forEach((e) => (e.textContent = CONFIG.name));
$$('[data-ticker]').forEach((e) => (e.textContent = CONFIG.ticker));
$$('[data-ca]').forEach((e) => (e.textContent = CONFIG.ca || 'Coming soon'));
document.title = `${CONFIG.name} · 1,000,000`;
$('.d-photo').src = './a/meme7.jpg';
{
  const L = $('#links');
  for (const [label, href] of CONFIG.links) {
    const a = document.createElement('a'); a.textContent = label; a.href = href; a.target = '_blank'; a.rel = 'noopener';
    if (href === '#') a.addEventListener('click', (e) => { e.preventDefault(); toast(`${label} link drops soon`); });
    L.appendChild(a);
  }
}

/* ---------- renderer ---------- */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setClearColor(0x000000, 1);
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.03, 900);
const portalCam = new THREE.PerspectiveCamera(50, 4 / 3, 0.1, 900);

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(new THREE.Scene(), camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.45, 0.9);
const vhs = new ShaderPass(VHSShader);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(vhs);
const U = vhs.uniforms;

let qScale = 1; let baseFov = 48;
function fovFor(vf, aspect) {
  if (aspect >= 1.2) return vf;
  const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vf) / 2) * 1.5);
  const v = 2 * Math.atan(Math.tan(hf / 2) * 0.74 / aspect);
  return Math.min(84, Math.max(vf, THREE.MathUtils.radToDeg(v)));
}
function resize() {
  const w = innerWidth, h = innerHeight;
  const lines = w < 760 ? 820 : 720;
  const pr = Math.min(devicePixelRatio || 1, Math.max(0.45, lines / h)) * qScale;
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.fov = fovFor(baseFov, camera.aspect); camera.updateProjectionMatrix();
  U.uRes.value.set(Math.round(w * pr), Math.round(h * pr));
}
addEventListener('resize', resize); resize();

/* ---------- loading ---------- */
const A = { tex: {} };
const TEX = ['stucco', 'asphalt', 'sidewalk', 'wall_yellow', 'carpet', 'vault_wall', 'facade_pink', 'facade_pawn', 'bill', 'sky_sunset', 'sky_void', 'meme1', 'meme2', 'meme3', 'meme4', 'meme5', 'meme6', 'meme7', 'meme8'];
const GLB = [['don', 'char.json', true], ['dance', 'anim_dance.json'], ['sit', 'anim_sit.json'], ['wave', 'anim_wave.json'], ['car', 'car.json']];
const MODEL_TEX = ['char_tex', 'car_tex'];
const sound = new Sound();
let total = TEX.length + MODEL_TEX.length + 1 + GLB.length + 1, done = 0;
const fill = $('#ld-fill'), num = $('#ld-num');
function tickLoad() { done++; const p = Math.round((done / total) * 100); fill.style.width = p + '%'; num.textContent = p + '%'; }
const texLoader = new THREE.TextureLoader();
const gl = new GLTFLoader();
// glTF JSON with an embedded base64 buffer -> GLB bytes in memory -> parse (no data: fetches, which the host blocks)
async function loadModel(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  const j = await r.json();
  let bin = new Uint8Array(0);
  const b0 = j.buffers && j.buffers[0];
  if (b0 && b0.uri && b0.uri.startsWith('data:')) {
    const raw = atob(b0.uri.slice(b0.uri.indexOf(',') + 1));
    bin = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
    delete b0.uri;
  }
  const js = new TextEncoder().encode(JSON.stringify(j));
  const jl = (js.length + 3) & ~3, bl = (bin.length + 3) & ~3;
  const totalLen = 20 + jl + (bin.length ? 8 + bl : 0);
  const buf = new ArrayBuffer(totalLen), dv = new DataView(buf), u8 = new Uint8Array(buf);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, totalLen, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true); u8.set(js, 20);
  for (let i = 20 + js.length; i < 20 + jl; i++) u8[i] = 0x20;
  if (bin.length) { const o = 20 + jl; dv.setUint32(o, bl, true); dv.setUint32(o + 4, 0x004e4942, true); u8.set(bin, o + 8); }
  return new Promise((res, rej) => gl.parse(buf, './a/', res, rej));
}
function fail(msg) {
  console.error(msg);
  $('#ld-label').textContent = 'SOMETHING BROKE';
  $('#ld-num').textContent = '';
  const t = $('#ld-tip'); t.textContent = String(msg).slice(0, 160); t.style.color = '#ff6a8a';
  clearInterval(tipTimer);
}
addEventListener('error', (e) => { if (!ready) fail(e.message || 'Script error'); });
addEventListener('unhandledrejection', (e) => { if (!ready) fail((e.reason && e.reason.message) || 'Load error'); });
const loads = [];
for (const k of TEX) loads.push(new Promise((res) => texLoader.load(`./a/${k}.jpg`, (t) => { A.tex[k] = t; tickLoad(); res(); }, undefined, () => { tickLoad(); res(); })));
loads.push(new Promise((res) => texLoader.load('./a/palm.png', (t) => { A.tex.palm = t; tickLoad(); res(); }, undefined, () => { tickLoad(); res(); })));
for (const k of MODEL_TEX) loads.push(new Promise((res) => texLoader.load(`./a/${k}.jpg`, (t) => { t.flipY = false; A.tex[k] = t; tickLoad(); res(); }, undefined, () => { tickLoad(); res(); })));
const G = {};
for (const [k, f] of GLB) loads.push(loadModel(`./a/${f}`).then((g) => { G[k] = g; }).catch((e) => console.warn('model', f, e)).finally(tickLoad));
loads.push(sound.preload('./a/music.mp3', tickLoad));
const fontsReady = Promise.race([
  Promise.all(['800 40px Inter', '600 40px Inter', '500 40px Inter', '400 40px Anton', '400 40px VT323', '400 20px "Special Elite"'].map((f) => document.fonts.load(f))).catch(() => {}),
  new Promise((r) => setTimeout(r, 3500)),
]);
let tipI = 0; var tipTimer; tipTimer = setInterval(() => { tipI = (tipI + 1) % TIPS.length; $('#ld-tip').textContent = TIPS[tipI]; }, 2600);

let intro, world, ready = false;
Promise.all([...loads, fontsReady]).then(() => {
  try { setup(); } catch (e) { fail('Setup failed: ' + (e && e.message)); }
});
function setup() {
  if (!G.don) throw new Error('character model did not load');
  A.blobTex = blobTexture();
  A.don = prepareDon(G.don, { dance: G.dance, sit: G.sit, wave: G.wave }, A.tex.char_tex);
  A.car = G.car || null;
  world = buildWorld(A, { carFlip: CONFIG.carFlip });
  intro = buildIntro(A, CONFIG.name);
  renderer.compile(intro.scene, camera);
  renderer.compile(world.scene, camera);
  ready = true;
  $('#ld-label').textContent = 'READY';
  $('#btn-enter').disabled = false; $('#btn-skip').disabled = false;
  $('#btn-enter').focus({ preventScroll: true });
  buildStrip();
  if (SHOT) runShot(SHOT);
}

/* ---------- state ---------- */
let mode = 'loading'; // loading | intro | arrive | world
let it = 0, at = 0, T = 0, last = performance.now();
let cur = 0, target0 = 0, flight = null;
let money = 0, moneyShown = 0, glitch = 0, flash = 0, shake = 0;
let enteredAt = 0;
const ids = ['home', 'file', 'memes', 'vault'];

function setHUD(on) { $('#hud').hidden = !on; $('#nav').hidden = !on; $('#btn-sound').hidden = !on; }
function showPanel(i) { $$('.panel').forEach((p) => p.classList.toggle('show', +p.dataset.st === i)); }
function hidePanels() { $$('.panel').forEach((p) => p.classList.remove('show')); }
function setNav(i) { $$('#nav [data-go]').forEach((b) => b.classList.toggle('on', +b.dataset.go === i)); }
function setStars(n) { $$('#stars i').forEach((s, i) => s.classList.toggle('on', i < n)); }
function subtitle(html) { const s = $('#subtitle'); if (html) { s.innerHTML = html; s.classList.add('on'); } else s.classList.remove('on'); }
let toastT = 0; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800); }

function begin(skip) {
  if (!ready || mode !== 'loading') return;
  sound.unlock(); sound.startMusic(0.4);
  clearInterval(tipTimer);
  $('#loader').classList.add('out'); setTimeout(() => ($('#loader').hidden = true), 900);
  enteredAt = T;
  const h = ids.indexOf(location.hash.slice(1));
  target0 = h > 0 ? h : 0;
  if (skip) { startArrival(); } else startIntro();
}
function startIntro() {
  mode = 'intro'; it = 0; intro.reset(); U.uFade.value = 1;
  renderPass.scene = intro.scene; setHUD(false); hidePanels();
  $('#btn-skip-intro').hidden = false; baseFov = 40; resize();
}
function startArrival() {
  mode = 'arrive'; at = 0; subtitle('');
  $('#btn-skip-intro').hidden = true;
  renderPass.scene = world.scene; flash = 1; glitch = 0.6; U.uFade.value = 0; U.uWarp.value = 0;
  baseFov = 50; resize();
  sound.play('glitch');
}
$('#btn-enter').addEventListener('click', () => begin(false));
$('#btn-skip').addEventListener('click', () => begin(true));
$('#btn-skip-intro').addEventListener('click', () => { if (mode === 'intro') startArrival(); });
$('#btn-replay').addEventListener('click', () => { if (mode === 'world' && !flight) { target0 = 0; startIntro(); } });

function ev(name) {
  switch (name) {
    case 'key': sound.play('key'); break;
    case 'click': sound.play('click'); break;
    case 'glitch': sound.play('glitch'); glitch = 1; break;
    case 'pop': sound.play('pop'); glitch = Math.max(glitch, 0.35); break;
    case 'land': sound.play('land'); shake = 0.4; break;
    case 'subtitle': subtitle('<b>DON:</b> You typed a million? Say less.'); break;
    case 'portal': sound.play('portal'); glitch = 0.8; subtitle('<b>DON:</b> Follow me. The block’s this way.'); break;
    case 'whoosh': sound.play('whoosh'); break;
  }
}

/* ---------- navigation ---------- */
const P = (s) => (camera.aspect < 0.95 ? { pos: s.ppos, look: s.plook } : { pos: s.pos, look: s.look });
function camLookNow() { return camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(8).add(camera.position); }
function go(i, instant = false) {
  if (mode !== 'world' || flight) return;
  i = Math.max(0, Math.min(3, i));
  if (i === cur) return;
  const S = world.stations, a = S[cur], b = S[i], to = P(b);
  hidePanels(); setNav(i);
  if (instant) { cur = i; camera.position.copy(to.pos); camera.lookAt(to.look); arrive(); return; }
  const mid = a.door.clone().add(b.door).multiplyScalar(0.5).add(new THREE.Vector3(0, 2.2, 3.5));
  const curve = new THREE.CatmullRomCurve3([camera.position.clone(), a.door.clone(), mid, b.door.clone(), to.pos.clone()], false, 'centripetal');
  flight = { t: 0, dur: 2.0 + 0.35 * Math.abs(i - cur), curve, fromLook: camLookNow(), toLook: to.look.clone(), fov0: baseFov, fov1: b.fov, to: i };
  cur = i; sound.play('nav'); sound.duck(0.25, 1.6);
  try { history.replaceState(null, '', '#' + ids[i]); } catch (e) { /* sandboxed */ }
  $('#hint').hidden = true;
}
function arrive() {
  showPanel(cur); setStars(cur + 2); baseFov = world.stations[cur].fov; resize();
  if (cur === 1) { flash = 0.85; sound.play('flash'); }
  if (cur === 3) world.counter.draw(1000000);
  sound.play('star');
}
$$('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); go(+b.dataset.go); }));
$('#nv-prev').addEventListener('click', () => go(cur - 1));
$('#nv-next').addEventListener('click', () => go(cur + 1));
addEventListener('hashchange', () => { const h = ids.indexOf(location.hash.slice(1)); if (h >= 0) go(h); });

/* ---------- input ---------- */
let wheelAcc = 0, wheelT = 0;
addEventListener('wheel', (e) => {
  if (mode !== 'world' || !$('#lightbox').hidden) return;
  if (e.target.closest && e.target.closest('.strip')) return;
  const now = performance.now(); if (now - wheelT > 400) wheelAcc = 0; wheelT = now;
  wheelAcc += e.deltaY;
  if (Math.abs(wheelAcc) > 70 && !flight) { go(cur + Math.sign(wheelAcc)); wheelAcc = 0; }
}, { passive: true });
addEventListener('keydown', (e) => {
  if (mode === 'loading' && (e.key === 'Enter') && ready) { begin(false); return; }
  if (!$('#lightbox').hidden) {
    if (e.key === 'Escape') closeLB(); else if (e.key === 'ArrowRight') openLB(lbI + 1); else if (e.key === 'ArrowLeft') openLB(lbI - 1);
    return;
  }
  if (mode === 'intro' && e.key === 'Escape') { startArrival(); return; }
  if (mode !== 'world') return;
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(cur + 1); }
  else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
  else if (/^[1-4]$/.test(e.key)) go(+e.key - 1);
});
const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2();
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = performance.now() - down.t; down = null;
  if (mode !== 'world') return;
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) { go(cur + (dy < 0 ? 1 : -1)); return; }
  if (Math.abs(dx) > 70) { go(cur + (dx < 0 ? 1 : -1)); return; }
  if (Math.hypot(dx, dy) < 12 && dt < 600) tap(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'world' || flight) return;
  ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  canvas.style.cursor = ray.intersectObjects(world.hits, false).length ? 'pointer' : 'default';
});
function tap(x, y) {
  if (flight) return;
  ptr.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObjects(world.hits, false)[0];
  if (!h) return;
  const k = h.object.userData.kind;
  if (k === 'don') makeItRain(h.object.userData.don);
  else if (k === 'car') { world.hopCar(); sound.play('hydraulic'); }
  else if (k === 'meme') openLB(h.object.userData.idx);
}
function makeItRain(d) {
  d = d || world.dHome;
  if (d.actions.dance && d.curName !== 'dance' && d.curName !== 'sit') d.play('dance', { once: true, then: 'idle', fade: 0.25 });
  const c = d.root.position.clone();
  world.rain.burst(c, 100, 4.5);
  sound.play('cash'); setTimeout(() => sound.play('cash'), 260);
  money += 50000 + Math.floor(Math.random() * 200000);
  $('#stars').classList.remove('flash'); void $('#stars').offsetWidth; $('#stars').classList.add('flash');
}
$('#btn-rain').addEventListener('click', () => makeItRain(world.dHome));

/* ---------- memes ---------- */
function buildStrip() {
  const s = $('#strip');
  s.innerHTML = MEMES.map((c, i) => `<button data-i="${i}" style="--r:${((i * 37) % 7) - 3}deg" aria-label="Open meme ${i + 1}"><img src="./a/meme${i + 1}.jpg" alt="" loading="lazy" width="168" height="168"><span></span></button>`).join('');
  [...s.querySelectorAll('button')].forEach((b, i) => { b.querySelector('span').textContent = MEMES[i]; b.addEventListener('click', () => openLB(i)); });
}
$('#strip-prev').addEventListener('click', () => $('#strip').scrollBy({ left: -360, behavior: 'smooth' }));
$('#strip-next').addEventListener('click', () => $('#strip').scrollBy({ left: 360, behavior: 'smooth' }));
let lbI = 0;
function openLB(i) {
  lbI = (i + MEMES.length) % MEMES.length;
  $('#lb-img').src = `./a/meme${lbI + 1}.jpg`; $('#lb-img').alt = MEMES[lbI]; $('#lb-cap').textContent = `Exhibit ${String.fromCharCode(65 + lbI)}: ${MEMES[lbI]}`;
  $('#lightbox').hidden = false;
}
function closeLB() { $('#lightbox').hidden = true; }
$('#lb-close').addEventListener('click', closeLB);
$('#lb-prev').addEventListener('click', () => openLB(lbI - 1));
$('#lb-next').addEventListener('click', () => openLB(lbI + 1));
$('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLB(); });
$('#btn-copy').addEventListener('click', async () => {
  if (!CONFIG.ca) { toast('CA drops soon'); return; }
  try { await navigator.clipboard.writeText(CONFIG.ca); toast('CA copied'); } catch (e) { toast('Copy blocked, select it by hand'); }
});
$('#btn-sound').addEventListener('click', () => { sound.setMuted(!sound.muted); $('#btn-sound').textContent = sound.muted ? 'SOUND: OFF' : 'SOUND: ON'; });

/* ---------- loop ---------- */
let ftAcc = 0, ftN = 0;
const tmpV = new THREE.Vector3();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (SHOT && shotFreeze) dt = 0;
  T += dt;
  if (!ready) { composer.render(dt); return; }
  glitch = Math.max(0, glitch - dt * 2.2); flash = Math.max(0, flash - dt * 1.8); shake = Math.max(0, shake - dt);

  if (mode === 'loading') {
    // idle attract: render the CRT close-up behind the loader
    const pose = intro.tick(0.2, dt, T, camera, camera.aspect, () => {});
    camera.position.copy(pose.pos); camera.lookAt(pose.look);
    renderPass.scene = intro.scene;
  } else if (mode === 'intro') {
    it += dt;
    U.uFade.value = 1 - seg(it, 0.0, 0.7);
    const pose = intro.tick(it, dt, T, camera, camera.aspect, ev);
    camera.position.copy(pose.pos); camera.lookAt(pose.look);
    if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake * 0.04; camera.position.y += (Math.random() - 0.5) * shake * 0.04; }
    U.uWarp.value = seg(it, TL.dive0 + 0.7, TL.dive1) * 0.55;
    if (it > TL.portal - 0.05) {
      portalCam.position.copy(world.arrival.pos); portalCam.lookAt(world.arrival.look);
      world.sky.position.copy(portalCam.position);
      world.update(T, dt);
      renderer.setRenderTarget(intro.portalT); renderer.render(world.scene, portalCam); renderer.setRenderTarget(null);
    }
    if (it > TL.hop1 + 0.1) subtitle('');
    if (it >= TL.dive1 - 0.08) startArrival();
  } else if (mode === 'arrive') {
    at += dt;
    const S = world.stations[target0], to = P(S);
    const k = ease.io3(seg(at, 0.15, 2.9));
    const a = world.arrival;
    const mid = a.pos.clone().lerp(to.pos, 0.6).add(new THREE.Vector3(0, 1.5, 5));
    const c = new THREE.QuadraticBezierCurve3(a.pos, mid, to.pos);
    camera.position.copy(c.getPoint(k));
    camera.lookAt(tmpV.lerpVectors(a.look, to.look, ease.io3(seg(at, 0.1, 2.6))));
    baseFov = THREE.MathUtils.lerp(50, S.fov, k); camera.fov = fovFor(baseFov, camera.aspect); camera.updateProjectionMatrix();
    if (at > 0.6 && $('#hud').hidden) { setHUD(true); $('#hint').hidden = false; }
    money = 1000000;
    world.update(T, dt);
    if (at >= 3.0) { mode = 'world'; cur = target0; setNav(cur); arrive(); }
  } else if (mode === 'world') {
    if (flight) {
      flight.t += dt;
      const k = ease.io3(Math.min(1, flight.t / flight.dur));
      camera.position.copy(flight.curve.getPoint(k));
      const ahead = flight.curve.getPoint(Math.min(1, k + 0.07)); ahead.y -= 0.4;
      const w1 = THREE.MathUtils.smoothstep(k, 0, 0.22), w2 = THREE.MathUtils.smoothstep(k, 0.62, 1);
      tmpV.lerpVectors(flight.fromLook, ahead, w1).lerp(flight.toLook, w2);
      camera.lookAt(tmpV);
      baseFov = THREE.MathUtils.lerp(flight.fov0, flight.fov1, k); camera.fov = fovFor(baseFov, camera.aspect); camera.updateProjectionMatrix();
      if (flight.t >= flight.dur) { flight = null; arrive(); }
    } else {
      const to = P(world.stations[cur]);
      camera.position.copy(to.pos);
      camera.position.x += Math.sin(T * 0.45) * 0.07; camera.position.y += Math.sin(T * 0.63) * 0.045;
      camera.lookAt(to.look);
    }
    world.update(T, dt);
  }
  if (world && renderPass.scene === world.scene) world.sky.position.copy(camera.position);
  if (intro && renderPass.scene === intro.scene) intro.scene.children[0].position.copy(camera.position);

  // money counter
  moneyShown += (money - moneyShown) * Math.min(1, dt * 3.2);
  if (Math.abs(money - moneyShown) < 1) moneyShown = money;
  const mStr = '$' + String(Math.round(moneyShown)).padStart(9, '0');
  if (mStr !== frame.m) { frame.m = mStr; $('#money').textContent = mStr; }
  // VHS
  U.uTime.value = T; U.uGlitch.value = glitch; U.uFlash.value = flash;
  if (enteredAt && Math.floor(T) !== frame.s) { frame.s = Math.floor(T); const s = Math.floor(T - enteredAt); $('#osd-tc').textContent = `SP ${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
  composer.render(dt);
  // adaptive resolution
  if (!SHOT && mode !== 'loading') { ftAcc += dt; ftN++; if (ftN >= 90) { const avg = ftAcc / ftN; ftAcc = 0; ftN = 0; if (avg > 0.04 && qScale > 0.55) { qScale *= 0.85; resize(); } } }
}
renderer.setAnimationLoop(frame);

/* ---------- debug shots (only with ?shot=) ---------- */
let shotFreeze = false;
function runShot(s) {
  const [kind, v, v2] = s.split(':');
  if (kind === 'loader') { setTimeout(() => { window.__shotReady = true; }, 800); return; }
  $('#loader').hidden = true; enteredAt = T;
  if (kind === 'arrive') { startArrival(); const tt = parseFloat(v); const step = () => { if (at < tt) requestAnimationFrame(step); else { shotFreeze = true; window.__shotReady = true; } }; step(); return; }
  if (kind === 'fly') { const [f, t2] = v.split('>').map(Number); target0 = f; mode = 'world'; renderPass.scene = world.scene; setHUD(true); cur = f; setNav(cur); money = 1000000; U.uFade.value = 0; camera.position.copy(P(world.stations[cur]).pos); arrive(); setTimeout(() => { go(t2); const tt = parseFloat(v2); const step = () => { if (flight && flight.t < tt) requestAnimationFrame(step); else { shotFreeze = true; window.__shotReady = true; } }; step(); }, 600); return; }
  if (kind === 'intro') { startIntro(); U.uFade.value = 0; let n = 0; const target = parseFloat(v); const step = () => { if (it < target - 0.034) { requestAnimationFrame(step); } else { shotFreeze = true; window.__shotReady = true; } }; step(); }
  else if (kind === 'st') {
    target0 = +v; mode = 'world'; renderPass.scene = world.scene; setHUD(true); cur = target0; setNav(cur); money = 1000000; moneyShown = money; U.uFade.value = 0;
    camera.position.copy(P(world.stations[cur]).pos); arrive();
    setTimeout(() => { if (Q.get('rain')) makeItRain(world.stations[cur].don); }, 300);
    setTimeout(() => { window.__shotReady = true; }, +(Q.get('wait') || 1500));
  }
}
window.__dbg = { get world() { return world; }, get intro() { return intro; }, camera, go: (i) => go(i), A };
