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
import { captionAt, crossed, clamp } from './tl.js';
import { Sound } from './audio.js';

/* ======== edit me: brand, contract, links ======== */
const CONFIG = {
  name: 'MOGGLES',
  ticker: '$MOGGLES',
  ca: '', // paste the contract address here when it is live
  links: [['X · @mogglesio', 'https://x.com/mogglesio']],
};
const MEMES = [
  'Sunday cruise. Hydraulics on.',
  'Where it all started.',
  'Took a shortcut through the backrooms.',
  'Reading the roadmap. Nobody knows where we are.',
  'Slept through the pump.',
  'Fishing for liquidity.',
  '3 AM. Chart check.',
  'Board meeting.',
];

const Q = new URLSearchParams(location.search);
const SHOT = Q.get('shot');
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const TOUCH = matchMedia('(pointer: coarse)').matches;

$$('[data-brand]').forEach((e) => (e.textContent = CONFIG.name));
$$('[data-ticker]').forEach((e) => (e.textContent = CONFIG.ticker));
$$('[data-ca]').forEach((e) => (e.textContent = CONFIG.ca || 'Coming soon'));
document.title = `${CONFIG.name} · 1,000,000`;
$('.d-photo').src = './a/meme2.jpg';
$('#hint').textContent = TOUCH ? 'SWIPE UP TO PLAY \u25B2' : 'SCROLL TO PLAY \u25BC';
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
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.03, 900);
const portalCam = new THREE.PerspectiveCamera(50, 4 / 3, 0.05, 900);
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(new THREE.Scene(), camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.45, 0.9);
const vhs = new ShaderPass(VHSShader);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(vhs);
const U = vhs.uniforms;

let qScale = 1, baseFov = 40;
function fovFor(vf, aspect) {
  if (aspect >= 1.2) return vf;
  const hf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(vf) / 2) * 1.5);
  const v = 2 * Math.atan(Math.tan(hf / 2) * 0.74 / aspect);
  return Math.min(84, Math.max(vf, THREE.MathUtils.radToDeg(v)));
}
function setFov(f) { const v = fovFor(f, camera.aspect); if (Math.abs(v - camera.fov) > 0.01) { camera.fov = v; camera.updateProjectionMatrix(); } }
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
const A = { tex: {}, ticker: CONFIG.ticker };
const TEX = ['stucco', 'asphalt', 'sidewalk', 'wall_yellow', 'carpet', 'facade_pink', 'facade_pawn', 'bill', 'sky_void', 'sky_day', 'mud', 'planks', 'burlap', 'wood_floor', 'map', 'sheet', 'meme1', 'meme3', 'meme5', 'meme7', 'gym_poster1', 'gym_poster2'];
const MODEL_TEX = ['char_tex', 'car_tex'];
const GLB = [['don', 'char.json'], ['anims', 'anims.json'], ['car', 'car.json']];
const sound = new Sound();
let total = TEX.length + MODEL_TEX.length + 1 + GLB.length + 1, done = 0;
function tickLoad() { done++; const p = Math.round((done / total) * 100); $('#ld-fill').style.width = p + '%'; $('#ld-num').textContent = p + '%'; }
const texLoader = new THREE.TextureLoader();
const gl = new GLTFLoader();
// glTF JSON with an embedded base64 buffer -> GLB bytes in memory -> parse (the host blocks data: fetches)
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
let ready = false;
function fail(msg) {
  console.error(msg);
  $('#ld-num').textContent = 'ERROR';
  const t = $('#ld-tip'); t.textContent = String(msg).slice(0, 180);
  $('#loader').classList.remove('out'); $('#loader').hidden = false;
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

let intro, world, S, N = 5, IDS = [];
Promise.all([...loads, fontsReady]).then(() => { try { setup(); } catch (e) { fail('Setup failed: ' + (e && e.message)); } });
function setup() {
  if (!G.don) throw new Error('character model did not load');
  if (!G.anims) throw new Error('animations did not load');
  A.blobTex = blobTexture();
  A.don = prepareDon(G.don, G.anims, A.tex.char_tex);
  A.car = G.car || null;
  world = buildWorld(A); S = world.stations; N = S.length; IDS = S.map((s) => s.id);
  for (const st of S) st.stop = st.panels && st.panels.length ? Math.min(0.97, st.panels[st.panels.length - 1][1] + 0.03) : 0.85;
  intro = buildIntro(A, CONFIG.name, CONFIG.ticker);
  renderer.compile(intro.scene, camera);
  for (const st of S) { st.update(0, 0, 0); renderer.compile(st.scene, camera); }
  ready = true;
  buildStrip();
  $('#loader').classList.add('out'); setTimeout(() => ($('#loader').hidden = true), 700);
  const h = IDS.indexOf(location.hash.slice(1)); target0 = h > 0 ? h : 0;
  if (SHOT) runShot(SHOT); else startIntro();
}

/* ---------- state ---------- */
let mode = 'loading'; // loading | intro | arrive | world
let it = 0, at = 0, T = 0, last = performance.now();
let cur = 0, target0 = 0;
let P = 0, PT = 0, prevP = 0, autoTo = null, autoSpeed = 0.18, flick = 0, lastInput = -10, lastMove = 0, dirShown = '';
let glitch = 0, flash = 0, noiseBoost = 0, startedAt = 0;

function setHUD(on) { $('#hud').hidden = !on; $('#nav').hidden = !on; $('#osd').hidden = !on; document.body.classList.toggle('inworld', on); }
let panelKey = '';
function showPanels(ids) {
  const key = ids.join(','); if (key === panelKey) return; panelKey = key;
  $$('.panel').forEach((p) => p.classList.toggle('show', ids.includes(p.id)));
}
function setNav(i) { $$('#nav [data-go]').forEach((b) => b.classList.toggle('on', +b.dataset.go === i)); }
function setChannel(i) {
  $('#ch-num').textContent = 'CH ' + String(i + 1).padStart(2, '0'); $('#ch-name').textContent = S[i].name;
  const c = $('.ch'); c.classList.remove('blink'); void c.offsetWidth; c.classList.add('blink');
}
let subKey = null;
function subtitle(html) { if (html === subKey) return; subKey = html; const s = $('#subtitle'); if (html) { s.innerHTML = html; s.classList.add('on'); } else s.classList.remove('on'); }
let toastT = 0; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800); }
function soundUI() { $('#btn-sound').textContent = sound.ctx && !sound.muted ? 'SOUND: ON' : 'SOUND: OFF'; }
function soundOn() { sound.unlock(); sound.setMuted(false); sound.startMusic(0.4); soundUI(); }

function startIntro() {
  mode = 'intro'; it = 0; intro.reset(); sound.mood(null); U.uFade.value = 1; startedAt = T;
  renderPass.scene = intro.scene; setHUD(false); showPanels([]); subtitle('');
  $('#enter-wrap').hidden = true; $('#btn-skip-intro').hidden = false; $('#hint').hidden = true;
  baseFov = 40; resize();
}
function startArrival() {
  mode = 'arrive'; at = 0; subtitle('');
  $('#enter-wrap').hidden = true; $('#btn-skip-intro').hidden = true;
  cur = target0; P = PT = prevP = cur; autoTo = null; flick = 0;
  renderPass.scene = S[cur].scene; flash = 1; glitch = 0.6; U.uFade.value = 0;
  setChannel(cur); setNav(cur);
  sound.play('glitch');
}
function enterWorld() {
  if (mode !== 'intro' || intro.state.diveAt !== null) return;
  soundOn();
  if (!intro.state.seated) it = Math.max(it, TL.seated + 0.01);
  intro.enter(it);
  $('#enter-wrap').hidden = true; subtitle('');
}
$('#btn-enter').addEventListener('click', enterWorld);
$('#btn-skip-intro').addEventListener('click', () => { if (mode === 'intro' && it < TL.seated) it = TL.seated + 0.01; });
$('#btn-replay').addEventListener('click', () => { if (mode === 'world') { target0 = 0; startIntro(); } });
$('#btn-sound').addEventListener('click', () => { if (!sound.ctx || sound.muted) soundOn(); else { sound.setMuted(true); soundUI(); } });

function ev(name) {
  switch (name) {
    case 'key': sound.play('key'); break;
    case 'click': sound.play('click'); break;
    case 'glitch': sound.play('glitch'); glitch = 1; break;
    case 'pop': sound.play('pop'); glitch = Math.max(glitch, 0.35); break;
    case 'land': sound.play('land'); break;
    case 'seated':
      $('#btn-skip-intro').hidden = true; $('#enter-wrap').hidden = false;
      subtitle(`<b>${CONFIG.name}:</b> Okay. I’m in. Your move.`);
      break;
    case 'portal': sound.play('portal'); glitch = 0.8; break;
    case 'done': startArrival(); break;
  }
}

/* ---------- the tape: scroll scrubs the action, the end of a scene cuts to the next channel ---------- */
const clampPT = (v) => clamp(v, 0, N - 0.0005);
function switchTo(i) {
  cur = i;
  renderPass.scene = S[i].scene;
  glitch = 1; noiseBoost = 1;
  setChannel(i); setNav(i);
  sound.play('static'); sound.duck(0.2, 1.0);
  try { history.replaceState(null, '', '#' + IDS[i]); } catch (e) { /* sandboxed */ }
}
function playTo(v, speed = 0.18) { autoTo = clampPT(v); autoSpeed = speed; flick = 0; lastInput = T; }
function jumpTo(i, atStop = false) {
  if (mode !== 'world') return;
  i = clamp(i, 0, N - 1);
  if (i === cur && !atStop) { playTo(cur + S[cur].stop); return; }
  P = PT = prevP = i + (atStop ? S[i].stop : 0);
  if (i !== cur) switchTo(i);
  if (!atStop) playTo(i + S[i].stop);
}
function nextStop() {
  const p = P - cur;
  if (p < S[cur].stop - 0.015) playTo(cur + S[cur].stop);
  else if (cur < N - 1) jumpTo(cur + 1);
}
function prevStop() {
  const p = P - cur;
  if (p > 0.06) playTo(cur, 0.6);
  else if (cur > 0) jumpTo(cur - 1, true);
}
$$('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); jumpTo(+b.dataset.go); }));
$('#nv-prev').addEventListener('click', prevStop);
$('#nv-next').addEventListener('click', nextStop);
$('#btn-play').addEventListener('click', nextStop);
addEventListener('hashchange', () => { const h = IDS.indexOf(location.hash.slice(1)); if (h >= 0 && h !== cur) jumpTo(h); });

/* ---------- input ---------- */
function scrub(d) { if (mode !== 'world') return; PT = clampPT(PT + d); autoTo = null; lastInput = T; }
addEventListener('wheel', (e) => {
  if (!$('#lightbox').hidden) return;
  if (e.target.closest && e.target.closest('.strip')) return;
  const dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1);
  if (mode === 'intro') { if (intro.state.seated && dy > 20) enterWorld(); return; }
  scrub(dy / 1700);
}, { passive: true });
addEventListener('keydown', (e) => {
  if (!$('#lightbox').hidden) {
    if (e.key === 'Escape') closeLB(); else if (e.key === 'ArrowRight') openLB(lbI + 1); else if (e.key === 'ArrowLeft') openLB(lbI - 1);
    return;
  }
  if (mode === 'intro') { if (['Enter', ' ', 'ArrowDown'].includes(e.key) && intro.state.seated) { e.preventDefault(); enterWorld(); } return; }
  if (mode !== 'world') return;
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); nextStop(); }
  else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); prevStop(); }
  else if (/^[1-9]$/.test(e.key) && +e.key <= N) jumpTo(+e.key - 1);
});
const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2();
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x0: e.clientX, y0: e.clientY, y: e.clientY, t0: performance.now(), t: performance.now(), v: 0, moved: 0 };
  flick = 0;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (drag && (e.pointerType !== 'mouse' || e.buttons)) {
    const now = performance.now(), dy = e.clientY - drag.y, dtm = Math.max(1, now - drag.t);
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0));
    if (mode === 'world') scrub(-dy / (innerHeight * 1.35));
    else if (mode === 'intro' && intro.state.seated && drag.y0 - e.clientY > 60) { enterWorld(); drag = null; return; }
    drag.v = drag.v * 0.6 + (dy / dtm) * 0.4; drag.y = e.clientY; drag.t = now;
    return;
  }
  if (mode !== 'world') return;
  ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  canvas.style.cursor = ray.intersectObjects(S[cur].hits, false).length ? 'pointer' : 'default';
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  if (mode !== 'world') return;
  if (d.moved < 10 && performance.now() - d.t0 < 600) { tap(e.clientX, e.clientY); return; }
  if (performance.now() - d.t < 90) flick = clamp(-d.v * 1000 / (innerHeight * 1.35), -1.2, 1.2) * 0.7;
});
canvas.addEventListener('pointercancel', () => { drag = null; });
function tap(x, y) {
  ptr.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObjects(S[cur].hits, false)[0];
  if (!h) return;
  playTap(S[cur].tap(h.object));
}
function playTap(sfx) { if (!sfx) return; sound.play(sfx); if (sfx === 'hydraulic') setTimeout(() => sound.play('honk'), 150); }
$('#btn-switch').addEventListener('click', () => { const st = S && S.find((s) => s.id === 'ride'); if (mode === 'world' && st && st.hop) { st.hop(); playTap('hydraulic'); } });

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
  $('#lb-img').src = `./a/meme${lbI + 1}.jpg`; $('#lb-img').alt = MEMES[lbI]; $('#lb-cap').textContent = `Tape ${lbI + 1}: ${MEMES[lbI]}`;
  $('#lightbox').hidden = false;
}
function closeLB() { $('#lightbox').hidden = true; }
$('#lb-close').addEventListener('click', closeLB);
$('#lb-prev').addEventListener('click', () => openLB(lbI - 1));
$('#lb-next').addEventListener('click', () => openLB(lbI + 1));
$('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLB(); });
$('#btn-copy')?.addEventListener('click', async () => {
  if (!CONFIG.ca) { toast('CA drops soon'); return; }
  try { await navigator.clipboard.writeText(CONFIG.ca); toast('CA copied'); } catch (e) { toast('Copy blocked, select it by hand'); }
});

/* ---------- loop ---------- */
let ftAcc = 0, ftN = 0, shotFreeze = false;
const cpos = new THREE.Vector3(), clook = new THREE.Vector3(), tmpL = new THREE.Vector3();
function stationPose(st, p, pos, look) {
  const portrait = camera.aspect < 0.95;
  if (typeof st.cam === 'function') return st.cam(p, pos, look, portrait);
  return (portrait && st.ppath ? st.ppath : st.path).at(p, pos, look);
}
function osd(step) {
  let d = '';
  if (step > 0.00035) d = step > 0.012 ? '▶▶ FF' : '▶ PLAY';
  else if (step < -0.00035) d = '◀◀ REW';
  else if (T - lastMove > 0.35) d = '❚❚ PAUSE';
  else d = dirShown;
  if (Math.abs(step) > 0.00035) lastMove = T;
  if (d !== dirShown) { dirShown = d; $('#osd-play').textContent = d; $('#osd').classList.toggle('paused', d.includes('PAUSE')); }
}
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (shotFreeze) dt = 0;
  T += dt;
  if (!ready) { composer.render(dt); return; }
  glitch = Math.max(0, glitch - dt * 2.2); flash = Math.max(0, flash - dt * 1.8); noiseBoost = Math.max(0, noiseBoost - dt * 3);
  let fxNoise = 0;

  if (mode === 'intro') {
    it += dt;
    U.uFade.value = 1 - seg(it, 0.0, 0.7);
    const pose = intro.tick(it, dt, T, { fov: fovFor(40, camera.aspect) }, camera.aspect, ev);
    camera.position.copy(pose.pos); camera.lookAt(pose.look); setFov(pose.fov);
    if (mode === 'intro') U.uWarp.value = pose.warp;
    if (intro.state.portal) {
      const st = S[target0], ap = st.arrival || { pos: new THREE.Vector3(), look: new THREE.Vector3() };
      if (!st.arrival) { stationPose(st, 0, ap.pos, ap.look); ap.pos.y += 1; }
      portalCam.position.copy(ap.pos); portalCam.lookAt(ap.look);
      if (st.sky) st.sky.position.copy(portalCam.position);
      st.update(T, dt, 0);
      renderer.setRenderTarget(intro.portalT); renderer.render(st.scene, portalCam); renderer.setRenderTarget(null);
    }
    intro.scene.children[0].position.copy(camera.position);
  } else if (mode === 'arrive') {
    at += dt;
    U.uWarp.value = Math.max(0, 0.55 - at * 0.9);
    const st = S[cur];
    const f1 = stationPose(st, 0, cpos, clook);
    const ap = st.arrival || { pos: cpos.clone().add(new THREE.Vector3(0, 1.4, 1.6)), look: clook.clone() };
    const k = ease.io3(seg(at, 0.1, 2.6));
    const mid = ap.pos.clone().lerp(cpos, 0.6).add(new THREE.Vector3(0, 0.6, 0.8));
    camera.position.copy(new THREE.QuadraticBezierCurve3(ap.pos, mid, cpos).getPoint(k));
    camera.lookAt(tmpL.lerpVectors(ap.look, clook, ease.io3(seg(at, 0.05, 2.4))));
    setFov(THREE.MathUtils.lerp(50, f1, k));
    if (at > 0.5 && $('#hud').hidden) setHUD(true);
    st.update(T, dt, 0);
    if (at >= 2.7) { mode = 'world'; lastInput = T - 1.5; }
  } else if (mode === 'world') {
    U.uWarp.value = 0;
    if (autoTo !== null) {
      const d = autoTo - PT, s = Math.sign(d) * Math.min(Math.abs(d), autoSpeed * dt);
      PT = clampPT(PT + s); if (Math.abs(autoTo - PT) < 1e-5) autoTo = null;
    }
    if (Math.abs(flick) > 0.002) { PT = clampPT(PT + flick * dt); flick *= Math.exp(-dt * 3.5); }
    const before = P;
    let step = (PT - P) * (1 - Math.exp(-dt * 7));
    const vmax = 0.9 * dt;
    step = clamp(step, -vmax, vmax);
    P += step;
    if (Math.abs(PT - P) < 1e-5) P = PT;
    osd(P - before);
    const idx = clamp(Math.floor(P + 1e-7), 0, N - 1);
    if (idx !== cur) { switchTo(idx); prevP = P; }
    const st = S[cur], p = clamp(P - cur, 0, 1);
    if (P > prevP) for (const [a, sfx] of st.cues || []) if (crossed(prevP - cur, p, a)) playCue(sfx);
    prevP = P;
    st.update(T, dt, p);
    const f = stationPose(st, p, cpos, clook);
    cpos.x += Math.sin(T * 0.45) * 0.025; cpos.y += Math.sin(T * 0.63) * 0.018;
    camera.position.copy(cpos); camera.lookAt(clook); setFov(f);
    if (st.music) sound.mood(st.music(p)); else sound.mood(null);
    if (st.fx) { const fx = st.fx(p); glitch = Math.max(glitch, fx.glitch || 0); fxNoise = fx.noise || 0; }
    // panels, captions, hint, progress
    const ids = []; for (const [id, a, b] of st.panels || []) if (p >= a && p < b) ids.push(id);
    showPanels(ids);
    subtitle(captionAt(st.captions || [], p));
    const idle = T - lastInput > 2.2 && p < st.stop - 0.05 && autoTo === null;
    $('#hint').hidden = !idle;
    $('#nav-fill').style.transform = `scaleX(${(P / (N - 0.0005)).toFixed(4)})`;
  }
  if (S && mode !== 'intro') { const st = S[cur]; if (st.sky) st.sky.position.copy(camera.position); }

  U.uTime.value = T; U.uGlitch.value = glitch; U.uFlash.value = flash; U.uNoise.value = 1 + noiseBoost * 2.5 + fxNoise;
  if (mode === 'world' || mode === 'arrive') {
    const sec = Math.floor(P * 41);
    if (sec !== frame.s) { frame.s = sec; $('#osd-tc').textContent = `SP ${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; }
  }
  composer.render(dt);
  if (!SHOT && mode !== 'loading') { ftAcc += dt; ftN++; if (ftN >= 90) { const avg = ftAcc / ftN; ftAcc = 0; ftN = 0; if (avg > 0.04 && qScale > 0.55) { qScale *= 0.85; resize(); } } }
}
function playCue(sfx) {
  sound.play(sfx);
  if (sfx === 'flicker' || sfx === 'sting') glitch = Math.max(glitch, 0.5);
  if (sfx === 'cash' || sfx === 'flare') flash = Math.max(flash, 0.25);
}
renderer.setAnimationLoop(frame);

/* ---------- debug shots (only with ?shot=) ---------- */
function runShot(s) {
  const [kind, v] = s.split(':');
  startedAt = T;
  if (kind === 'intro') {
    startIntro(); U.uFade.value = 0;
    const target = parseFloat(v), enterAt = parseFloat(Q.get('enter') || 'NaN');
    const step = () => {
      if (!isNaN(enterAt) && it >= enterAt && intro.state.diveAt === null) intro.enter(it);
      if (it < target - 0.034 && mode === 'intro') requestAnimationFrame(step); else { shotFreeze = true; window.__shotReady = true; }
    };
    step();
  } else if (kind === 'st') {
    target0 = +v; cur = target0;
    const p0 = parseFloat(Q.get('p') || '0');
    P = PT = prevP = cur + p0;
    mode = 'world'; renderPass.scene = S[cur].scene; setHUD(true); setNav(cur); setChannel(cur);
    U.uFade.value = 0; lastInput = T;
    if (Q.get('play')) playTo(cur + parseFloat(Q.get('play')), 0.5);
    setTimeout(() => { if (Q.get('tap')) { const h = S[cur].hits[+Q.get('tap')]; if (h) playTap(S[cur].tap(h)); } }, 300);
    setTimeout(() => { if (Q.get('freeze')) shotFreeze = true; window.__shotReady = true; }, +(Q.get('wait') || 1500));
  }
}
window.__dbg = { get S() { return S; }, get intro() { return intro; }, camera, jumpTo, A, get P() { return P; }, set P(v) { P = PT = prevP = v; } };
