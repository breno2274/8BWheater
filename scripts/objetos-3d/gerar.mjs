#!/usr/bin/env node
/**
 * 8B Wheater — Fotógrafo dos objetos 3D (img/objetos/*.webp)
 * -----------------------------------------------------------
 * Transforma os ícones em pixel de img/icones e os desenhos de sprites.js em
 * objetos de plástico, monta o console transparente e fotografa tudo com
 * fundo transparente. Só é preciso rodar de novo se um desenho mudar.
 *
 * Uso (na raiz do projeto):
 *   npm install --no-save three puppeteer-core sharp
 *   node scripts/objetos-3d/gerar.mjs [nome...]
 *
 * CHROME aponta para outro navegador; MODULOS, para outra pasta com node_modules.
 */
import http from 'node:http';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..');
const MODULOS = process.env.MODULOS || RAIZ;
const exigir = createRequire(join(MODULOS, 'node_modules', 'x.js'));
const puppeteer = (await import(pathToFileURL(join(MODULOS, 'node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')))).default;
const sharp = exigir('sharp');
const SAIDA = join(RAIZ, 'img', 'objetos');
mkdirSync(SAIDA, { recursive: true });

const PASTAS = { '/three/': join(MODULOS, 'node_modules', 'three'), '/icones/': join(RAIZ, 'img', 'icones'), '/fontes/': join(RAIZ, 'fontes'), '/': AQUI };
const TIPOS = { '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const PAGINA = `<!doctype html><style>@font-face{font-family:"Inter Tight";src:url(/fontes/inter-tight.woff2);font-weight:100 900}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">await document.fonts.load('800 40px "Inter Tight"').catch(()=>{}); await import('/cena.js')</script>`;
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x').pathname;
  if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGINA);
  const base = Object.keys(PASTAS).find((p) => url.startsWith(p));
  try {
    const corpo = await readFile(join(PASTAS[base], normalize(url.slice(base.length))));
    res.writeHead(200, { 'content-type': TIPOS[extname(url)] || 'application/octet-stream' }).end(corpo);
  } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => servidor.once('listening', r));

const TEMPOS = ['sol', 'lua', 'sol-nuvem', 'lua-nuvem', 'nublado', 'chuva', 'sol-chuva', 'lua-chuva', 'tempestade', 'neve', 'nevoa'].map((n) => `tempo-${n}`);
const TODOS = ['console', ...TEMPOS, 'umidade', 'vento', 'chuva', 'uv', 'pressao', 'nascer', 'por', 'mao'];
const pedidos = process.argv.length > 2 ? process.argv.slice(2) : TODOS;

const navegador = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--ignore-gpu-blocklist'] });
try {
  const pagina = await navegador.newPage();
  pagina.on('pageerror', (e) => console.error('erro na página:', e.message));
  pagina.on('console', (m) => m.type() === 'error' && console.error(m.text()));
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/`);
  await pagina.waitForFunction('window.pronto', { timeout: 20000 });
  for (const nome of pedidos) {
    const grande = nome === 'console';
    const r = grande ? await pagina.evaluate(() => window.console8b(1674, 2640)) : { png: await pagina.evaluate((n) => window.voxel(n, 1280), nome) };
    const buf = Buffer.from(r.png.split(',')[1], 'base64');
    const info = await sharp(buf).resize(grande ? { width: 837 } : { width: 560 }).webp({ quality: grande ? 86 : 82, alphaQuality: 90, effort: 6 }).toFile(join(SAIDA, `${nome}.webp`));
    console.log('  ✓', `${nome}.webp`.padEnd(24), (info.size / 1024).toFixed(1).padStart(6), 'KB');
    if (r.pos) console.log(JSON.stringify(r.pos, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
  }
} finally { await navegador.close(); servidor.close(); }
