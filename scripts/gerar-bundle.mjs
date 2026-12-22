#!/usr/bin/env node
/**
 * 8B Wheater — Junta os módulos de js/ em js/bundle.js
 * -----------------------------------------------------
 * O navegador bloqueia módulos ao abrir o index.html direto (file://), então
 * a página carrega um arquivo único. Rode depois de editar qualquer módulo:
 *
 *   node scripts/gerar-bundle.mjs            gera o arquivo
 *   node scripts/gerar-bundle.mjs --conferir falha se ele estiver desatualizado
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const JS = join(dirname(fileURLToPath(import.meta.url)), '..', 'js');
const ORDEM = ['storage', 'weather', 'audio', 'api', 'resumo', 'tinta', 'app'];

const ler = (arquivo) => readFileSync(join(JS, arquivo), 'utf8').replace(/\r\n/g, '\n');
const partes = ORDEM.map((nome) => {
  const corpo = ler(`${nome}.js`).replace(/^import .*;\n/gm, '').replace(/^export (?=const|function|async|class)/gm, '');
  if (/^(import|export) /m.test(corpo)) throw new Error(`js/${nome}.js usa um import/export que este script não sabe juntar`);
  return corpo.trim();
});
const saida = `/* 8B Wheater: GERADO por scripts/gerar-bundle.mjs. Edite os módulos em js/, não este arquivo. */\n(function () {\n'use strict';\n\n${partes.join('\n\n')}\n})();\n`;

if (process.argv.includes('--conferir')) {
  if (ler('bundle.js') !== saida) { console.error('js/bundle.js está desatualizado. Rode: node scripts/gerar-bundle.mjs'); process.exit(1); }
  console.log('js/bundle.js está em dia');
} else {
  writeFileSync(join(JS, 'bundle.js'), saida);
  console.log(`js/bundle.js gerado (${(saida.length / 1024).toFixed(1)} KB)`);
}
