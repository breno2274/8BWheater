// Rode com: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { WeatherInterpreter } from '../js/weather.js';

const as = (hora, minuto = 0) => new Date(2026, 11, 22, hora, minuto);
const sol = { nascerDoSol: '05:17', porDoSol: '18:52' };

test('neve no pôr do sol continua neve, não vira chuva', () => {
  const tempo = WeatherInterpreter.interpretar(73, 1, { ...sol, horaAtual: as(18, 50), precipitacaoMm: 1 });
  assert.equal(tempo.nome, 'Neve no Pôr do Sol');
  assert.equal(tempo.efeitos.neve, true);
});

test('nevoeiro no fim da tarde não vira pôr do sol aberto', () => {
  assert.equal(WeatherInterpreter.interpretar(45, 1, { ...sol, horaAtual: as(18, 50) }).nome, 'Nevoeiro');
});

test('chuva congelante aparece como chuva, nunca como sol', () => {
  for (const codigo of [56, 57, 66]) assert.equal(WeatherInterpreter.interpretar(codigo, 1, { precipitacaoMm: 0.4 }).nome, 'Chuva Fraca');
  assert.equal(WeatherInterpreter.interpretar(67, 1, { precipitacaoMm: 3 }).nome, 'Chuvoso');
});

test('dia e noite seguem a fonte, mesmo onde o sol se põe depois da meia-noite', () => {
  const verao = { nascerDoSol: '02:55', porDoSol: '00:03', horaAtual: as(12) };
  assert.equal(WeatherInterpreter.interpretar(0, 1, verao).cena, 'dia-limpo');
  assert.equal(WeatherInterpreter.interpretar(0, 0, { ...sol, horaAtual: as(23) }).cena, 'noite-limpa');
});
