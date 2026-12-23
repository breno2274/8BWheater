// Rode com: node --test
// As respostas da internet são simuladas: o teste não depende de conexão.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WeatherAPI, codigoDoCeu, juntarTemperaturas } from '../js/api.js';

const responder = (corpo, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => corpo });
const SP = { nome: 'São Paulo', estado: 'SP', pais: 'Brasil', lat: -23.5475, lon: -46.6361 };
const horas = Array.from({ length: 48 }, (_, i) => `2026-12-${22 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
const lista = (valor) => horas.map((_, i) => (typeof valor === 'function' ? valor(i) : valor));

/** Resposta do Open-Meteo às 15:15 de São Paulo; cada teste muda só o que interessa a ele. */
function previsao({ current = {}, hourly = {}, daily = {} } = {}) {
  return {
    utc_offset_seconds: -10800,
    current: {
      time: '2026-12-22T15:15', interval: 900, temperature_2m: 27.6, relative_humidity_2m: 72, apparent_temperature: 31.8, is_day: 1, precipitation: 0,
      weather_code: 3, pressure_msl: 1013.6, wind_speed_10m: 8.2, cloud_cover_low: 90, cloud_cover_mid: 0, cloud_cover_high: 0, ...current
    },
    hourly: {
      time: horas, temperature_2m: lista((i) => i), weather_code: lista(3), is_day: lista((i) => (i % 24 >= 6 && i % 24 < 19 ? 1 : 0)), precipitation: lista(0),
      precipitation_probability: lista(10), cloud_cover_low: lista(90), cloud_cover_mid: lista(0), cloud_cover_high: lista(0), ...hourly
    },
    daily: {
      time: ['2026-12-22', '2026-12-23'], weather_code: [95, 63], temperature_2m_max: [33, 33], temperature_2m_min: [22, 22],
      sunrise: ['2026-12-22T05:17'], sunset: ['2026-12-22T18:52'], uv_index_max: [10], precipitation_probability_max: [88, 39], precipitation_sum: [10.2, 4], ...daily
    }
  };
}
const consultar = async (t, partes) => {
  t.mock.method(globalThis, 'fetch', async () => responder(previsao(partes)));
  return WeatherAPI.obterPrevisao({ ...SP });
};

test('a faixa de horas começa na hora da cidade, não na de Londres', async (t) => {
  const dados = await consultar(t);
  assert.equal(dados.horario[0].hora, '15:00');
  assert.equal(dados.horario[1].hora, '16:00');
  assert.equal(dados.desvioUtc, -10800);
});

test('a primeira hora repete o tempo de agora, sem contradizer o topo', async (t) => {
  const dados = await consultar(t);
  assert.equal(dados.horario[0].temperatura, dados.atual.temperatura);
  assert.equal(dados.horario[0].codigoClima, dados.atual.codigoClima);
  assert.equal(dados.horario[1].temperatura, 16);
});

test('sem resposta dá erro em vez de inventar números', async (t) => {
  let pedidos = 0;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url) => { if (!url.includes('models=')) pedidos++; throw new TypeError('sem rede'); });
  await assert.rejects(WeatherAPI.obterPrevisao({ ...SP }));
  assert.equal(pedidos, 2, 'tenta mais uma vez antes de desistir');
});

test('resposta sem a temperatura atual também é erro', async (t) => {
  await assert.rejects(consultar(t, { current: { temperature_2m: null } }));
});

test('medição que não veio fica vazia, não vira um valor padrão', async (t) => {
  const dados = await consultar(t, { current: { relative_humidity_2m: null, wind_speed_10m: undefined, pressure_msl: null, apparent_temperature: null }, daily: { uv_index_max: [], sunrise: [], sunset: [] } });
  assert.deepEqual([dados.atual.umidade, dados.atual.ventoKmH, dados.atual.pressaoHpa, dados.atual.sensacao, dados.uvIndice, dados.nascerDoSol, dados.porDoSol], [null, null, null, null, null, null, null]);
});

test('chuva de agora é por hora e não se mistura com o total do dia', async (t) => {
  const chovendo = await consultar(t, { current: { precipitation: 0.18, weather_code: 53 } }); // 15 minutos
  assert.equal(chovendo.atual.precipitacaoMm, 0.7);
  assert.equal(chovendo.atual.codigoClima, 53);
  assert.equal(chovendo.diario[0].precipitacaoMm, 10.2);
  t.mock.restoreAll();
  const seco = await consultar(t);
  assert.equal(seco.atual.precipitacaoMm, 0);
});

test('traço de chuva que mal molha o chão conta como o céu que se vê', async (t) => {
  const dados = await consultar(t, { current: { precipitation: 0.02, weather_code: 51, cloud_cover_low: 30 } });
  assert.equal(dados.atual.codigoClima, 2);
});

test('nuvem alta e fina não é céu nublado', () => {
  assert.equal(codigoDoCeu(0, 0, 100), 0);
  assert.equal(codigoDoCeu(10, 0, 100), 2);
  assert.equal(codigoDoCeu(0, 0, 50), 0);
  assert.equal(codigoDoCeu(90, 0, 0), 3);
  assert.equal(codigoDoCeu(0, 80, 0), 3);
  assert.equal(codigoDoCeu(35, 0, 0), 2);
  assert.equal(codigoDoCeu(undefined, 0, 0), null);
});

test('a chance de chuva de hoje só olha as horas que ainda faltam', async (t) => {
  const chances = lista((i) => (i < 12 ? 94 : i < 24 ? 31 : 70));
  const dados = await consultar(t, { hourly: { precipitation_probability: chances }, daily: { precipitation_probability_max: [94, 70] } });
  assert.equal(dados.diario[0].probabilidadeChuva, 31);
  assert.equal(dados.diario[1].probabilidadeChuva, 70);
});

test('dia com menos de 1 mm ou com neblina só de madrugada mostra o céu do dia', async (t) => {
  const garoa = await consultar(t, { daily: { weather_code: [51, 63], precipitation_sum: [0.1, 4] }, hourly: { cloud_cover_low: lista(0) } });
  assert.equal(garoa.diario[0].codigoClima, 0);
  assert.equal(garoa.diario[1].codigoClima, 63);
  t.mock.restoreAll();
  const neblina = await consultar(t, { daily: { weather_code: [45, 45] }, hourly: { cloud_cover_low: lista(0), weather_code: lista((i) => (i === 6 || i >= 24 ? 45 : 0)) } });
  assert.equal(neblina.diario[0].codigoClima, 0);
  assert.equal(neblina.diario[1].codigoClima, 45);
});

test('a máxima e a mínima de hoje sempre incluem a temperatura de agora', async (t) => {
  const dados = await consultar(t, { current: { temperature_2m: 34.2 } });
  assert.equal(dados.diario[0].tempMax, 34);
  assert.equal(dados.diario[0].tempMin, 22);
});

test('duas fontes parecidas viram média; se discordam muito, vale a principal', () => {
  assert.equal(juntarTemperaturas(32, 29.4).toFixed(2), '31.09');
  assert.equal(juntarTemperaturas(30, 29), 29.5);
  assert.equal(juntarTemperaturas(30, 34), 30);
  assert.equal(juntarTemperaturas(30, 25), 30);
  assert.equal(juntarTemperaturas(30, null), 30);
  assert.equal(juntarTemperaturas(null, 29), null);
});

const comApoio = (t, apoio) => {
  const pedidos = [];
  t.mock.method(globalThis, 'fetch', async (url) => { pedidos.push(url); return url.includes('models=') ? apoio() : responder(previsao()); });
  return pedidos;
};

test('a segunda fonte ajusta agora, sensação, umidade, horas e máxima do dia', async (t) => {
  comApoio(t, () => responder(previsao({ current: { temperature_2m: 25.6, relative_humidity_2m: 82 }, hourly: { temperature_2m: lista((i) => i + 2) }, daily: { temperature_2m_max: [31, 31], temperature_2m_min: [20, 20] } })));
  const dados = await WeatherAPI.obterPrevisao({ ...SP });
  assert.equal(dados.atual.umidade, 77);
  assert.deepEqual([dados.atual.temperatura, dados.atual.sensacao, dados.horario[1].temperatura, dados.diario[0].tempMax, dados.diario[0].tempMin], [27, 31, 17, 32, 21]);
});

test('sem a segunda fonte a página segue com a principal', async (t) => {
  comApoio(t, () => { throw new TypeError('sem rede'); });
  assert.equal((await WeatherAPI.obterPrevisao({ ...SP })).atual.temperatura, 28);
});

test('fora da América do Sul só a fonte principal é consultada', async (t) => {
  const pedidos = comApoio(t, () => responder({}));
  await WeatherAPI.obterPrevisao({ nome: 'Lisboa', pais: 'Portugal', lat: 38.7, lon: -9.1 });
  assert.equal(pedidos.length, 1);
});

test('a cidade achada pela conexão usa o mesmo nome de país da busca', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => responder({ city: 'São Paulo', region: 'São Paulo', country: 'Brazil', country_code: 'BR', latitude: '-23.6', longitude: '-46.6' }));
  const cidade = await WeatherAPI.detectarLocalizacaoPorIp();
  assert.deepEqual([cidade.pais, cidade.estado, cidade.fonte], ['Brasil', 'SP', 'ip']);
});

test('GPS sem nome de cidade mantém o lugar certo, nunca São Paulo', async (t) => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('sem rede'); });
  const cidade = await WeatherAPI.obterNomePorCoordenadas(-3.1, -60.02);
  assert.deepEqual([cidade.nome, cidade.lat, cidade.lon], ['Sua localização', -3.1, -60.02]);
});

test('GPS usa a cidade e o país devolvidos pelo mapa', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => responder({ address: { town: 'Lagos', state: 'Lagos', country: 'Nigéria' } }));
  const cidade = await WeatherAPI.obterNomePorCoordenadas(6.45, 3.39);
  assert.deepEqual([cidade.nome, cidade.pais, cidade.lat], ['Lagos', 'Nigéria', 6.45]);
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
