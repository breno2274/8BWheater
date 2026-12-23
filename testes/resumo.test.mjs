// Rode com: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Resumo } from '../js/resumo.js';

test('graus arredonda e avisa quando não há leitura', () => {
  assert.equal(Resumo.graus(27.5), '28°');
  assert.equal(Resumo.graus(-2.4), '-2°');
  assert.equal(Resumo.graus(-0.3), '0°');
  assert.equal(Resumo.graus(undefined), '--°');
});

test('milímetros usa vírgula e no máximo uma casa', () => {
  assert.equal(Resumo.milimetros(10.24), '10,2 mm');
  assert.equal(Resumo.milimetros(0), '0 mm');
  assert.equal(Resumo.milimetros(null), '0 mm');
});

test('lugar mostra a sigla no Brasil e o país fora dele', () => {
  assert.equal(Resumo.lugar({ nome: 'São Paulo', estado: 'SP', pais: 'Brasil' }), 'São Paulo (SP)');
  assert.equal(Resumo.lugar({ nome: 'Lisboa', estado: 'Distrito de Lisboa', pais: 'Portugal' }), 'Lisboa, Portugal');
  assert.equal(Resumo.lugar({ nome: 'Singapura', estado: '', pais: 'Singapura' }), 'Singapura');
  assert.equal(Resumo.lugar(null), '');
});

test('condição longa vira duas linhas equilibradas', () => {
  assert.deepEqual(Resumo.linhasDaCondicao('Nublado'), ['nublado']);
  assert.deepEqual(Resumo.linhasDaCondicao('Parcialmente Nublado'), ['parcialmente', 'nublado']);
  assert.deepEqual(Resumo.linhasDaCondicao('Pôr do Sol com Chuva Fraca'), ['pôr do sol com', 'chuva fraca']);
});

test('o resumo do dia só fala do que recebeu', () => {
  const base = { cidade: 'Recife', condicao: 'Chuvoso', temperatura: 27, sensacao: 30 };
  assert.deepEqual(Resumo.doDia({ ...base, hoje: { tempMin: 23, tempMax: 29, chanceDeChuva: 80 } }), [
    'Recife está com 27°,', 'sensação de 30° e chuva.', 'Hoje fica entre 23° e 29°,', 'com 80% de chance de chuva.'
  ]);
  assert.equal(Resumo.doDia({ ...base, hoje: { tempMin: 23, tempMax: 29, chanceDeChuva: 0 } }).at(-1), 'sem previsão de chuva.');
  assert.deepEqual(Resumo.doDia({ ...base, sensacao: 27.2, hoje: null }), ['Recife está com 27°,', 'com chuva.']);
});

test('faixas do índice UV', () => {
  assert.deepEqual([0, 2, 3, 5, 6, 7, 8, 10, 11].map((n) => Resumo.nivelUv(n)),
    ['Baixo', 'Baixo', 'Moderado', 'Moderado', 'Alto', 'Alto', 'Muito alto', 'Muito alto', 'Extremo']);
  assert.equal(Resumo.nivelUv(undefined), '');
});

test('nome do dia não muda com o fuso de quem lê', () => {
  assert.equal(Resumo.nomeDoDia('2026-12-22', 0), 'Hoje');
  assert.equal(Resumo.nomeDoDia('2026-12-23', 1), 'Amanhã');
  assert.equal(Resumo.nomeDoDia('2026-12-24', 2), 'Quinta');
});

test('relógio da cidade usa o fuso dela', () => {
  const meioDiaUtc = new Date('2026-12-22T12:00:00Z');
  assert.equal(Resumo.horaNaCidade(-3 * 3600, meioDiaUtc).getHours(), 9);
  assert.equal(Resumo.horaNaCidade(9 * 3600, meioDiaUtc).getHours(), 21);
});

test('sem chance de chuva informada, o resumo não afirma que o dia é seco', () => {
  const frases = Resumo.doDia({ cidade: 'Recife', condicao: 'Nublado', temperatura: 27, sensacao: null, hoje: { tempMin: 23, tempMax: 29, chanceDeChuva: null } });
  assert.deepEqual(frases, ['Recife está com 27°,', 'com céu nublado.', 'Hoje fica entre 23° e 29°.']);
});
