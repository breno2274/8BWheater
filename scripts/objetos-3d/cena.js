import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PALETA, SPRITES } from './sprites.js';

const CONTORNO = '#14151c';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.86;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

function novaCena(luz = 1, difusa = 0.6) {
  const cena = new THREE.Scene();
  cena.environment = ambiente;
  cena.environmentIntensity = difusa;
  const chave = new THREE.DirectionalLight('#ffffff', 2.6 * luz);
  chave.position.set(-7, 12, 14);
  chave.castShadow = true;
  chave.shadow.mapSize.set(2048, 2048);
  Object.assign(chave.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 });
  chave.shadow.radius = 5; chave.shadow.bias = -0.0006; chave.shadow.normalBias = 0.03;
  const borda = new THREE.DirectionalLight('#cfe6ff', 1.4);
  borda.position.set(10, 4, -6);
  cena.add(chave, borda);
  return cena;
}

/** Fotografa a cena em fundo preto e em fundo branco; a diferença dá a transparência real. */
function fotografar(cena, camera, w, h) {
  renderer.setSize(w, h, false);
  const ler = (cor) => {
    cena.background = new THREE.Color(cor);
    renderer.render(cena, camera);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(renderer.domElement, 0, 0);
    return x.getImageData(0, 0, w, h);
  };
  const p = ler('#000000'), b = ler('#ffffff');
  const s = new ImageData(w, h);
  for (let i = 0; i < p.data.length; i += 4) {
    const dif = Math.max(b.data[i] - p.data[i], b.data[i + 1] - p.data[i + 1], b.data[i + 2] - p.data[i + 2]);
    const a = Math.max(0, Math.min(1, 1 - dif / 255));
    for (let k = 0; k < 3; k++) s.data[i + k] = a > 0.004 ? Math.min(255, p.data[i + k] / a) : 0;
    s.data[i + 3] = Math.round(a * 255);
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(s, 0, 0);
  return c.toDataURL('image/png');
}

/* ---------- objetos em voxel ---------- */
async function pixelsDoSvg(url) {
  const texto = await (await fetch(url)).text();
  const mapa = new Map();
  for (const [, cor, d] of texto.matchAll(/<path fill="(#[0-9a-f]+)" d="([^"]+)"/g))
    for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)/g)) {
      const [x, y, w, h] = m.slice(1).map(Number);
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) mapa.set(`${x + i},${y + j}`, cor === '#1b1530' ? CONTORNO : cor);
    }
  return mapa;
}
function pixelsDoSprite(linhas) {
  const mapa = new Map();
  linhas.forEach((l, y) => [...l].forEach((c, x) => PALETA[c] && mapa.set(`${x},${y}`, PALETA[c])));
  for (const k of [...mapa.keys()]) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = `${x + dx},${y + dy}`; if (!mapa.has(v)) mapa.set(v, CONTORNO); }
  }
  return mapa;
}

export async function voxel(nome, lado) {
  const mapa = SPRITES[nome] && !nome.startsWith('tempo-') ? pixelsDoSprite(SPRITES[nome]) : await pixelsDoSvg(`/icones/${nome.replace('tempo-', '')}.svg`);
  const pts = [...mapa].map(([k, cor]) => ({ x: +k.split(',')[0], y: +k.split(',')[1], cor }));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const tam = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1;
  const cena = novaCena();
  const grupo = new THREE.Group();
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (const contorno of [true, false]) {
    const lista = pts.filter((p) => (p.cor === CONTORNO) === contorno);
    const prof = contorno ? 2.2 : 3.4;
    const mat = new THREE.MeshPhysicalMaterial({ roughness: contorno ? 0.32 : 0.2, clearcoat: 1, clearcoatRoughness: 0.12 });
    const malha = new THREE.InstancedMesh(new RoundedBoxGeometry(0.985, 0.985, prof, 3, 0.13), mat, lista.length);
    lista.forEach((p, i) => { malha.setMatrixAt(i, m.makeTranslation(p.x - cx, cy - p.y, 0)); malha.setColorAt(i, c.set(p.cor)); });
    malha.castShadow = malha.receiveShadow = true;
    grupo.add(malha);
  }
  grupo.rotation.set(0.2, nome === 'mao' ? 0.42 : -0.5, nome === 'mao' ? 0.12 : 0.02);
  cena.add(grupo);
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  camera.position.set(0, 0, (tam + 2.4) / (2 * Math.tan((12 * Math.PI) / 180)) + 1);
  return fotografar(cena, camera, lado, lado);
}

/* ---------- console transparente ---------- */
const LARG = 5.58, ALT = 8.8;
export const TELA = { x: 0, y: 2.02, w: 3.86, h: 3.1 };
export const BOTOES = { X: [1.42, -0.62], Y: [0.76, -1.28], A: [2.08, -1.28], B: [1.42, -1.94], SELECT: [-0.62, -2.98], START: [0.42, -2.98], SOM: [1.62, -3.12] };

function retangulo(w, h, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
const extrudar = (forma, prof, chanfro = 0.06, seg = 4) => {
  const g = new THREE.ExtrudeGeometry(forma, { depth: prof - chanfro * 2, bevelEnabled: chanfro > 0, bevelSize: chanfro, bevelThickness: chanfro, bevelSegments: seg, curveSegments: 28 });
  g.translate(0, 0, chanfro - prof / 2); return g;
};
function texturaPlaca() {
  const c = document.createElement('canvas'); c.width = 1116; c.height = 1760; const x = c.getContext('2d');
  x.fillStyle = '#0d4a35'; x.fillRect(0, 0, c.width, c.height);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let i = 0; i < 190; i++) {
    let px = Math.round(r() * 56) * 20, py = Math.round(r() * 88) * 20; const d = r() < 0.5;
    x.strokeStyle = r() < 0.75 ? '#1f7d5b' : '#2a9870'; x.lineWidth = r() < 0.8 ? 5 : 9; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 4; k++) { const t = (1 + Math.floor(r() * 7)) * 20, si = r() < 0.5 ? 1 : -1; if ((k + d) % 2) px += t * si; else { py += t * si; } x.lineTo(px, py); } x.stroke();
    x.fillStyle = '#e8b64c'; x.beginPath(); x.arc(px, py, 9, 0, 7); x.fill(); x.fillStyle = '#0c3a2a'; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill();
  }
  x.fillStyle = '#d9f2e4'; x.font = '600 26px monospace'; x.fillText('8B WHEATER', 520, 1640);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function letra(txt, cor = '#ffffff', tam = 150) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = cor; x.font = `800 ${tam}px "Inter Tight", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 256, 134);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export async function console8b(w, h) {
  const cena = novaCena(1.0, 0.42); const g = new THREE.Group(); cena.add(g);
  const plast = (cor, o = {}) => new THREE.MeshPhysicalMaterial({ color: cor, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.15, ...o });
  const claro = plast('#cbcac4'), escuro = plast('#0b0c10', { roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4 }), laranja = plast('#ff6a00', { roughness: 0.28 });
  const metal = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: 0.3 });
  const ouro = new THREE.MeshStandardMaterial({ color: '#e8b64c', metalness: 1, roughness: 0.35 });
  const add = (geo, mat, x = 0, y = 0, z = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const cil = (r, p, seg = 48) => { const c = new THREE.CylinderGeometry(r, r, p, seg); c.rotateX(Math.PI / 2); return c; };
  const caixa = (a, b, c, r = 0.03) => new RoundedBoxGeometry(a, b, c, 3, r);

  // placa verde com componentes
  const placa = add(extrudar(retangulo(LARG - 0.5, ALT - 0.5, 0.5), 0.1, 0), new THREE.MeshPhysicalMaterial({ map: (() => { const t = texturaPlaca(); t.repeat.set(1 / (LARG - 0.5), 1 / (ALT - 0.5)); t.offset.set(0.5, 0.5); return t; })(), roughness: 0.42, clearcoat: 0.5 }), 0, 0, -0.32);
  placa.castShadow = false;
  const chip = (x, y, a, b, pinos = 6) => {
    add(caixa(a, b, 0.14, 0.02), escuro, x, y, -0.2);
    for (let i = 0; i < pinos; i++) { const py = y - b / 2 + (b * (i + 0.5)) / pinos; for (const s of [-1, 1]) add(caixa(0.09, (b / pinos) * 0.45, 0.05, 0.01), metal, x + s * (a / 2 + 0.04), py, -0.25); }
  };
  chip(-0.12, -0.42, 0.44, 0.62); chip(-0.1, -1.36, 0.5, 0.5); chip(-0.12, -2.16, 0.4, 0.5, 5); chip(-2.0, -2.62, 0.56, 0.56); chip(-2.0, -3.5, 0.5, 0.42, 4); chip(2.12, 0.12, 0.62, 0.34, 4); chip(-0.9, -3.72, 0.5, 0.3, 4);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 74; i++) { const x = (r() - 0.5) * 4.6, y = -4 + r() * 4.3; const q = r(); add(caixa(0.13, 0.07, 0.07, 0.01), q < 0.4 ? ouro : q < 0.7 ? claro : escuro, x, y, -0.23, r() < 0.5 ? 0 : Math.PI / 2); }
  add(cil(0.19, 0.3), metal, -1.38, 0.1, -0.14); add(cil(0.13, 0.26), laranja, -0.92, 0.08, -0.16); add(cil(0.13, 0.26), laranja, 0.52, 0.06, -0.16);

  // tela: moldura preta; a imagem é colocada pelo site por cima
  add(extrudar(retangulo(TELA.w + 0.72, TELA.h + 0.74, 0.24), 0.62, 0.07), escuro, TELA.x, TELA.y, 0.12);
  add(new THREE.PlaneGeometry(TELA.w, TELA.h), new THREE.MeshBasicMaterial({ color: '#06070a' }), TELA.x, TELA.y, 0.435).castShadow = false;

  // direcional
  const dx = -1.5, dy = -1.28;
  add(new THREE.TorusGeometry(0.98, 0.05, 16, 80), new THREE.MeshPhysicalMaterial({ color: '#eef6ff', roughness: 0.06, transparent: true, opacity: 0.6, clearcoat: 1, envMapIntensity: 2.4 }), dx, dy, 0.5);
  const cruz = new THREE.Shape(); const t = 0.27, L = 0.78;
  [[-t, -L], [t, -L], [t, -t], [L, -t], [L, t], [t, t], [t, L], [-t, L], [-t, t], [-L, t], [-L, -t], [-t, -t]].forEach(([a, b], i) => (i ? cruz.lineTo(a, b) : cruz.moveTo(a, b))); cruz.closePath();
  add(extrudar(cruz, 0.5, 0.07, 5), claro, dx, dy, 0.5); add(cil(0.14, 0.03), plast('#cfcdc6'), dx, dy, 0.755);

  // botões X Y A B, START e SELECT
  for (const [n, [x, y]] of Object.entries(BOTOES)) {
    if (n === 'SOM') continue;
    if (n.length === 1) {
      add(new THREE.TorusGeometry(0.44, 0.045, 16, 60), new THREE.MeshPhysicalMaterial({ color: '#eef6ff', roughness: 0.06, transparent: true, opacity: 0.6, clearcoat: 1, envMapIntensity: 2.4 }), x, y, 0.5);
      const b = cil(0.36, 0.42, 64); add(b, laranja, x, y, 0.5);
      const cupula = new THREE.SphereGeometry(0.72, 48, 24, 0, Math.PI * 2, 0, Math.asin(0.36 / 0.72)); cupula.rotateX(Math.PI / 2); cupula.translate(0, 0, -0.72 * Math.cos(Math.asin(0.5)));
      add(cupula, laranja, x, y, 0.71);
      const l = add(new THREE.PlaneGeometry(0.92, 0.46), new THREE.MeshBasicMaterial({ map: letra(n, '#ffffff', 200), transparent: true, depthWrite: false }), x, y, 0.83); l.castShadow = false;
    } else {
      add(extrudar(retangulo(0.82, 0.34, 0.165), 0.36, 0.05), claro, x, y, 0.5, 0.42);
      const l = add(new THREE.PlaneGeometry(0.86, 0.43), new THREE.MeshBasicMaterial({ map: letra(n, '#1a1c22', 92), transparent: true, depthWrite: false }), x + 0.0, y, 0.72, 0.42); l.castShadow = false;
    }
  }

  // alto-falante
  const [sx, sy] = BOTOES.SOM; add(cil(0.78, 0.3, 72), plast('#c9ccd1', { roughness: 0.45 }), sx, sy, 0.42);
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const px = (a + (b & 1) * 0.5) * 0.2, py = b * 0.18; if (px * px + py * py < 0.42) add(cil(0.062, 0.02, 20), new THREE.MeshBasicMaterial({ color: '#0b0c10' }), sx + px, sy + py, 0.575).castShadow = false; }

  // parafusos
  for (const [x, y] of [[-2.42, 4.02], [2.42, 4.02], [-2.42, -4.02], [2.42, -4.02], [-2.42, 0.1], [2.42, 0.1]]) { add(cil(0.15, 0.5, 32), metal, x, y, 0.2); add(caixa(0.19, 0.035, 0.02, 0.005), escuro, x, y, 0.455, 0.7); add(caixa(0.19, 0.035, 0.02, 0.005), escuro, x, y, 0.455, 0.7 + Math.PI / 2); }
  // gatilhos laranja
  add(caixa(1.2, 0.2, 1.36, 0.06), laranja, -1.1, ALT / 2 - 0.04, 0); add(caixa(0.2, 0.9, 1.36, 0.06), laranja, -LARG / 2 + 0.04, 1.9, 0); add(caixa(0.2, 0.9, 1.36, 0.06), laranja, LARG / 2 - 0.04, 1.9, 0);

  // casca de acrílico: parede espessa em volta, tampa fina por cima e arestas claras
  const acrilico = (opacidade, o = {}) => new THREE.MeshPhysicalMaterial({ color: '#eef6ff', roughness: 0.07, metalness: 0, transparent: true, opacity: opacidade, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 3.2, depthWrite: false, ...o });
  const casca = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.renderOrder = 5; g.add(o); return o; };
  const anel = (folga, larg, raio) => { const a = retangulo(LARG - folga, ALT - folga, raio); a.holes.push(new THREE.Path(retangulo(LARG - folga - larg * 2, ALT - folga - larg * 2, Math.max(0.1, raio - larg)).getPoints(28))); return a; };
  casca(extrudar(anel(0, 0.26, 0.74), 1.3, 0.13, 10), acrilico(0.34));
  casca(extrudar(anel(0.02, 0.05, 0.73), 1.24, 0.02, 2), acrilico(0.55));
  casca(extrudar(anel(0.42, 0.05, 0.53), 1.16, 0.02, 2), acrilico(0.6));
  casca(extrudar(anel(0.2, 0.035, 0.64), 1.32, 0.015, 2), acrilico(0.42));
  for (const y of [3.3, 2.55, 0.95, 0.2, -0.75, -1.7, -2.65, -3.4]) for (const sgn of [-1, 1]) casca(caixa(0.2, 0.05, 1.05, 0.02), acrilico(0.6), sgn * (LARG / 2 - 0.13), y, 0);
  for (const x of [-1.9, 0.3, 1.2, 2.0]) for (const sgn of [-1, 1]) casca(caixa(0.05, 0.2, 1.05, 0.02), acrilico(0.6), x, sgn * (ALT / 2 - 0.13), 0);
  for (const [x, y] of [[-2.42, 4.02], [2.42, 4.02], [-2.42, -4.02], [2.42, -4.02], [-2.42, 0.1], [2.42, 0.1]]) casca(cil(0.25, 1.1, 40), acrilico(0.4), x, y, 0.02);
  // linha de encaixe entre a tela e os botões
  casca(caixa(LARG - 0.5, 0.05, 0.5, 0.02), acrilico(0.5), 0, 0.02, 0.32);
  // reflexo suave da tampa
  const camera = new THREE.PerspectiveCamera(16, w / h, 1, 200);
  const margem = 1.035; camera.position.set(0, 0, (ALT * margem) / (2 * Math.tan((8 * Math.PI) / 180)) + 0.62);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const proj = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); return [((v.x + 1) / 2) * 100, ((1 - v.y) / 2) * 100]; };
  const [tx, ty] = proj(TELA.x - TELA.w / 2, TELA.y + TELA.h / 2, 0.435), [tx2, ty2] = proj(TELA.x + TELA.w / 2, TELA.y - TELA.h / 2, 0.435);
  const pos = { tela: { left: tx, top: ty, width: tx2 - tx, height: ty2 - ty } };
  for (const [n, [x, y]] of Object.entries(BOTOES)) pos[n] = proj(x, y, 0.6);
  return { png: fotografar(cena, camera, w, h), pos };
}
window.pronto = true;
Object.assign(window, { voxel, console8b });
