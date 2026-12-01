import * as THREE from 'three';

// Staking UI drawn on the CRT. Canvas is 1600x1200 (4:3).
export const UI = {
  W: 1600, H: 1200,
  input: { x: 940, y: 395, w: 390, h: 120 },
  button: { x: 940, y: 930, w: 560, h: 140 },
  stakeCard: { x: 900, y: 300, w: 640, h: 840 },
};

const C = { bg: '#061315', card: '#0a1f21', line: '#17393a', teal: '#45f0d2', text: '#eafffb', mute: '#86aeab', dim: '#3c5f5c' };

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export class StakeScreen {
  constructor(brand, ticker = '$TICKER') {
    this.brand = brand; this.ticker = ticker;
    this.nice = brand.charAt(0) + brand.slice(1).toLowerCase();
    this.c = document.createElement('canvas'); this.c.width = UI.W; this.c.height = UI.H;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.tex.generateMipmaps = true;
    this.s = { typed: '', caret: true, cursor: null, press: 0, flash: 0, ready: 0, phase: 0, msg: '' };
    this.draw();
  }
  set(patch) { Object.assign(this.s, patch); this.draw(); }

  draw() {
    const g = this.g, s = this.s, W = UI.W, H = UI.H;
    g.save();
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(W / 2, 120, 50, W / 2, 200, 900);
    rg.addColorStop(0, 'rgba(69,240,210,0.13)'); rg.addColorStop(1, 'rgba(69,240,210,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);

    // header
    g.strokeStyle = C.line; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 110); g.lineTo(W, 110); g.stroke();
    g.fillStyle = C.teal; g.beginPath(); g.arc(78, 55, 28, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#062'; g.beginPath(); g.arc(78, 55, 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(78, 55, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(80, 56, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.text; g.font = '800 36px Inter, sans-serif'; g.textBaseline = 'middle';
    g.fillText(this.brand, 122, 57);
    const nav = ['Stake', 'Vault', 'Memes']; let nx = 520;
    g.font = '600 30px Inter, sans-serif';
    nav.forEach((n, i) => {
      const w = g.measureText(n).width + 44;
      if (i === 0) { g.fillStyle = '#0f2b2b'; rr(g, nx, 28, w, 56, 14); g.fill(); }
      g.fillStyle = i === 0 ? C.text : C.mute; g.fillText(n, nx + 22, 57); nx += w + 14;
    });
    g.fillStyle = C.teal; rr(g, 1250, 28, 300, 56, 16); g.fill();
    g.fillStyle = '#04241f'; g.font = '800 26px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('1,000,000 CLUB', 1400, 57); g.textAlign = 'left';

    // title
    g.textAlign = 'center'; g.fillStyle = C.text; g.font = '800 66px Inter, sans-serif';
    g.fillText(`Stake HYPE. Wake up ${this.nice}.`, W / 2, 190);
    g.fillStyle = C.mute; g.font = '500 31px Inter, sans-serif';
    g.fillText('Type the magic number and see what happens.', W / 2, 248);
    g.textAlign = 'left';

    // left card: stats + chart
    g.fillStyle = C.card; rr(g, 60, 300, 800, 840, 28); g.fill(); g.strokeStyle = C.line; g.lineWidth = 3; g.stroke();
    g.fillStyle = C.teal; g.beginPath(); g.arc(118, 372, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(118, 372, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.text; g.font = '800 46px Inter, sans-serif'; g.fillText(this.ticker, 160, 374);
    const stats = [['Price', 'TBA'], ['TVL', '1,000,000'], ['APY', '∞'], ['Vibes', '100%']];
    stats.forEach(([k, v], i) => {
      const x = [100, 250, 500, 650][i];
      g.fillStyle = C.mute; g.font = '500 26px Inter, sans-serif'; g.fillText(k, x, 460);
      g.fillStyle = C.text; g.font = '800 40px Inter, sans-serif'; g.fillText(v, x, 508);
    });
    ['APY', 'TVL', 'Price'].forEach((t, i) => {
      const x = 100 + i * 130;
      if (i === 0) { g.fillStyle = '#123333'; rr(g, x - 16, 562, 104, 54, 14); g.fill(); }
      g.fillStyle = i === 0 ? C.text : C.mute; g.font = '600 28px Inter, sans-serif'; g.fillText(t, x, 590);
    });
    // chart
    const cx0 = 100, cx1 = 820, cy0 = 660, cy1 = 1090;
    g.strokeStyle = '#143333'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const y = cy0 + (cy1 - cy0) * (i / 4); g.beginPath(); g.moveTo(cx0, y); g.lineTo(cx1, y); g.stroke(); }
    const ph = s.phase;
    const area = [], line = [];
    for (let i = 0; i <= 60; i++) {
      const x = cx0 + (cx1 - cx0) * (i / 60);
      const base = 0.62 - 0.12 * (i / 60) + Math.sin(i * 0.3 + ph * 0.4) * 0.015;
      const spike = Math.pow(Math.max(0, Math.sin(i * 0.47 + ph)), 18) * 0.42 + Math.pow(Math.max(0, Math.sin(i * 0.21 - ph * 0.7)), 26) * 0.3;
      area.push([x, cy0 + (cy1 - cy0) * base]);
      line.push([x, cy0 + (cy1 - cy0) * (base + 0.08 - spike)]);
    }
    const grd = g.createLinearGradient(0, cy0, 0, cy1);
    grd.addColorStop(0, 'rgba(69,240,210,0.5)'); grd.addColorStop(1, 'rgba(69,240,210,0.02)');
    g.fillStyle = grd; g.beginPath(); g.moveTo(cx0, cy1); area.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(cx1, cy1); g.closePath(); g.fill();
    g.strokeStyle = C.teal; g.lineWidth = 4; g.beginPath(); area.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();

    // right card: stake form
    const sc = UI.stakeCard;
    g.fillStyle = C.card; rr(g, sc.x, sc.y, sc.w, sc.h, 28); g.fill(); g.strokeStyle = C.line; g.lineWidth = 3; g.stroke();
    g.fillStyle = C.mute; g.font = '600 32px Inter, sans-serif'; g.fillText('Amount', 940, 362);
    const ib = UI.input;
    g.fillStyle = '#031011'; rr(g, ib.x, ib.y, ib.w, ib.h, 18); g.fill();
    g.save(); g.shadowColor = C.teal; g.shadowBlur = 18 + 30 * s.ready;
    g.strokeStyle = C.teal; g.lineWidth = 4; rr(g, ib.x, ib.y, ib.w, ib.h, 18); g.stroke(); g.restore();
    const txt = s.typed || '0';
    g.font = `800 ${txt.length > 8 ? 64 : 74}px Inter, sans-serif`;
    g.fillStyle = s.typed ? C.text : C.dim; g.fillText(txt, ib.x + 26, ib.y + ib.h / 2 + 4);
    if (s.caret) { const tw = s.typed ? g.measureText(txt).width : 0; g.fillStyle = C.teal; g.fillRect(ib.x + 30 + tw, ib.y + 26, 5, ib.h - 52); }
    // token pill
    g.fillStyle = '#0d2a2a'; rr(g, 1345, 395, 155, 120, 18); g.fill(); g.strokeStyle = '#1f4a49'; g.lineWidth = 3; g.stroke();
    g.fillStyle = C.teal; g.beginPath(); g.arc(1385, 455, 20, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.text; g.font = '800 30px Inter, sans-serif'; g.fillText('HYPE', 1414, 457);
    g.fillStyle = '#6f9b98'; g.font = '500 28px Inter, sans-serif';
    g.fillText(s.typed ? '≈ priceless' : '≈ $0.00', 966, 560);
    g.fillStyle = C.mute; g.font = '600 32px Inter, sans-serif'; g.fillText('Method', 940, 628);
    g.fillStyle = '#0e2d2c'; rr(g, 940, 650, 560, 120, 18); g.fill(); g.strokeStyle = C.teal; g.lineWidth = 3; g.stroke();
    g.fillStyle = C.text; g.font = '700 32px Inter, sans-serif'; g.fillText('Stake with', 968, 696);
    g.fillStyle = C.mute; g.font = '500 26px Inter, sans-serif'; g.fillText('you receive', 968, 740);
    g.fillStyle = C.teal; g.font = '800 34px Inter, sans-serif'; g.textAlign = 'right'; g.fillText(s.typed.length >= 9 ? `1× ${this.brand}` : '0', 1474, 712); g.textAlign = 'left';
    g.fillStyle = '#0b2121'; rr(g, 940, 790, 560, 110, 18); g.fill(); g.strokeStyle = '#1b3d3c'; g.lineWidth = 3; g.stroke();
    g.fillStyle = C.mute; g.font = '700 30px Inter, sans-serif'; g.fillText('Swap', 968, 836);
    g.font = '500 24px Inter, sans-serif'; g.fillText('0.25% max slippage', 968, 874);
    // button
    const b = UI.button, off = s.press * 6;
    g.save();
    g.shadowColor = C.teal; g.shadowBlur = 10 + 50 * s.ready;
    g.fillStyle = s.press > 0.5 ? '#2bc9ad' : C.teal; rr(g, b.x, b.y + off, b.w, b.h, 24); g.fill();
    g.restore();
    g.fillStyle = '#03261f'; g.font = '800 56px Inter, sans-serif'; g.textAlign = 'center';
    g.fillText(s.msg || 'Stake', b.x + b.w / 2, b.y + b.h / 2 + 4 + off); g.textAlign = 'left';

    // mouse cursor
    if (s.cursor) {
      const [x, y] = s.cursor;
      g.save(); g.translate(x, y); g.scale(2.4, 2.4);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 22); g.lineTo(6, 17); g.lineTo(10, 26); g.lineTo(14, 24); g.lineTo(10, 15); g.lineTo(17, 15); g.closePath();
      g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#000'; g.stroke(); g.restore();
    }
    // CRT scanlines
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
    if (s.flash > 0) { g.fillStyle = `rgba(230,255,250,${s.flash})`; g.fillRect(0, 0, W, H); }
    g.restore();
    this.tex.needsUpdate = true;
  }
}
