// Rode com: node --test testes/
// As respostas da internet são simuladas: o teste não depende de conexão.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WeatherAPI } from '../js/api.js';

const responder = (corpo, ok = true) => ({ ok, json: async () => corpo });
const horas = Array.from({ length: 48 }, (_, i) => `2026-12-${22 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
const previsao = {
  utc_offset_seconds: -10800,
  current: { time: '2026-12-22T15:15', temperature_2m: 27.6, relative_humidity_2m: 72, apparent_temperature: 31.8, is_day: 1, precipitation: 0, weather_code: 3, pressure_msl: 1013.6, wind_speed_10m: 8.2 },
  hourly: { time: horas, temperature_2m: horas.map((_, i) => i), weather_code: horas.map(() => 3), is_day: horas.map(() => 1) },
  daily: {
    time: ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'], weather_code: [95, 63, 51, 95, 51],
    temperature_2m_max: [33, 33, 35, 36, 37], temperature_2m_min: [22, 22, 22, 23, 22], sunrise: ['2026-12-22T05:17'], sunset: ['2026-12-22T18:52'],
    uv_index_max: [10], precipitation_probability_max: [88, 39, 54, 71, 45], precipitation_sum: [10.2, 1, 1, 1, 1]
  }
};

test('a faixa de horas começa na hora da cidade, não na de Londres', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => responder(previsao));
  const dados = await WeatherAPI.obterPrevisao({ nome: 'São Paulo', estado: 'SP', pais: 'Brasil', lat: -23.5475, lon: -46.6361 });
  assert.equal(dados.horario[0].hora, '15:00');
  assert.equal(dados.origem, 'open-meteo');
  assert.equal(dados.desvioUtc, -10800);
});

test('sem conexão os números vêm marcados como exemplo', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('sem rede'); });
  t.mock.method(console, 'warn', () => {});
  const dados = await WeatherAPI.obterPrevisao({ nome: 'São Paulo', estado: 'SP', pais: 'Brasil', lat: -23.5475, lon: -46.6361 });
  assert.equal(dados.origem, 'exemplo');
});

test('cidade de fora do Brasil não ganha sigla de estado brasileiro', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => responder({ results: [{ id: 1, name: 'Lisboa', admin1: 'Distrito de Lisboa', country: 'Portugal', latitude: 38.7, longitude: -9.1 }] }));
  const [cidade] = await WeatherAPI.buscarCidades('Lisboa');
  assert.equal(cidade.estado, 'Distrito de Lisboa');
  assert.equal(cidade.pais, 'Portugal');
});

test('a BrasilAPI só é consultada quando a busca principal não acha nada', async (t) => {
  const pedidos = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    pedidos.push(url);
    if (url.includes('geocoding')) return responder({});
    return responder([{ id: 9, nome: 'São Miguel do Oeste', estado: 'SC' }]);
  });
  const achadas = await WeatherAPI.buscarCidades('miguel do oeste');
  assert.equal(achadas[0].nome, 'São Miguel do Oeste');
  assert.equal(pedidos.length, 2);
  pedidos.length = 0;
  await WeatherAPI.buscarCidades('Curitiba');
  assert.ok(pedidos.every((u) => !u.includes('brasilapi')));
});
