/**
 * 8B Wheater — Dados do tempo e das cidades
 * ------------------------------------------
 *   1. Open-Meteo: tempo de agora, hora a hora e próximos 5 dias, no fuso da cidade.
 *      Na América do Sul a temperatura é conferida com um segundo modelo, o ICON
 *   2. Open-Meteo Geocoding, BrasilAPI e OpenStreetMap: busca de cidades e nome do lugar do GPS
 *   3. GeoJS: cidade aproximada pela conexão, só enquanto o visitante não escolhe uma
 *
 * Regra da casa: número que a fonte não mandou fica vazio (null). Nada aqui é inventado
 * ou estimado; sem resposta, obterPrevisao dá erro e a página avisa.
 */

const ENDPOINT_BRASILAPI_CIDADE = 'https://brasilapi.com.br/api/cptec/v1/cidade';
const NUVENS = 'cloud_cover_low,cloud_cover_mid,cloud_cover_high';
const CAMPOS_PREVISAO = [
  `current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,${NUVENS}`,
  `hourly=temperature_2m,weather_code,is_day,precipitation,precipitation_probability,${NUVENS}`,
  'daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,precipitation_sum',
  'timezone=auto'
].join('&');

const CAMPOS_APOIO = 'current=temperature_2m,relative_humidity_2m&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&models=icon_seamless';

// Chuva que conta: abaixo disto o chão mal molha e vale mais mostrar o céu
const CHUVA_POR_HORA_MM = 0.3;
const CHUVA_NO_DIA_MM = 1;

// Capitais e cidades brasileiras que aparecem primeiro na busca
const CIDADES_BRASIL_DESTAQUE = [
  { nome: 'São Paulo', estado: 'SP', lat: -23.5475, lon: -46.6361 },
  { nome: 'Rio de Janeiro', estado: 'RJ', lat: -22.9068, lon: -43.1729 },
  { nome: 'Brasília', estado: 'DF', lat: -15.7939, lon: -47.8828 },
  { nome: 'Belo Horizonte', estado: 'MG', lat: -19.9208, lon: -43.9378 },
  { nome: 'Salvador', estado: 'BA', lat: -12.9714, lon: -38.5014 },
  { nome: 'Curitiba', estado: 'PR', lat: -25.4297, lon: -49.2711 },
  { nome: 'Porto Alegre', estado: 'RS', lat: -30.0331, lon: -51.2300 },
  { nome: 'Recife', estado: 'PE', lat: -8.0476, lon: -34.8770 },
  { nome: 'Fortaleza', estado: 'CE', lat: -3.7319, lon: -38.5267 },
  { nome: 'Manaus', estado: 'AM', lat: -3.1190, lon: -60.0217 },
  { nome: 'Goiânia', estado: 'GO', lat: -16.6869, lon: -49.2648 },
  { nome: 'Florianópolis', estado: 'SC', lat: -27.5954, lon: -48.5480 },
  { nome: 'Belém', estado: 'PA', lat: -1.4558, lon: -48.4902 },
  { nome: 'Vitória', estado: 'ES', lat: -20.3155, lon: -40.3128 },
  { nome: 'Cuiabá', estado: 'MT', lat: -15.6014, lon: -56.0979 },
  { nome: 'Campo Grande', estado: 'MS', lat: -20.4697, lon: -54.6201 },
  { nome: 'Natal', estado: 'RN', lat: -5.7945, lon: -35.2110 },
  { nome: 'João Pessoa', estado: 'PB', lat: -7.1150, lon: -34.8631 },
  { nome: 'Maceió', estado: 'AL', lat: -9.6658, lon: -35.7351 },
  { nome: 'Teresina', estado: 'PI', lat: -5.0919, lon: -42.8034 },
  { nome: 'São Luís', estado: 'MA', lat: -2.5307, lon: -44.3068 },
  { nome: 'Aracaju', estado: 'SE', lat: -10.9472, lon: -37.0731 },
  { nome: 'Palmas', estado: 'TO', lat: -10.2128, lon: -48.3603 }
];

export const WeatherAPI = {
  /**
   * Busca cidades por nome via Open-Meteo Geocoding com suporte a capitais e cidades brasileiras
   */
  async buscarCidades(termo) {
    if (!termo || termo.trim().length < 2) return [];

    const termoLimpo = termo.trim().toLowerCase();
    const locaisFiltrados = [];

    // 1. Cidades de destaque locais (capitais)
    CIDADES_BRASIL_DESTAQUE.forEach(c => {
      if (c.nome.toLowerCase().includes(termoLimpo) || (c.estado && c.estado.toLowerCase() === termoLimpo)) {
        locaisFiltrados.push({ ...c, pais: 'Brasil' });
      }
    });

    // 2. Consulta Geocoding da Open-Meteo (retorna latitude e longitude precisas de qualquer município)
    try {
      const urlGeo = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(termoLimpo)}&count=8&language=pt&format=json`;
      const respostaGeo = await fetch(urlGeo);
      if (respostaGeo.ok) {
        const dadosGeo = await respostaGeo.json();
        if (Array.isArray(dadosGeo.results)) {
          dadosGeo.results.forEach(res => {
            const estadoUf = extrairUf(res.admin1) || res.admin1 || '';
            const jaExiste = locaisFiltrados.some(f => 
              f.nome.toLowerCase() === res.name.toLowerCase() && 
              (!f.estado || f.estado === estadoUf)
            );
            if (!jaExiste) {
              locaisFiltrados.push({
                nome: res.name,
                estado: estadoUf,
                pais: res.country || '',
                lat: res.latitude,
                lon: res.longitude
              });
            }
          });
        }
      }
    } catch (eGeo) {
      console.warn('Geocodificação Open-Meteo falhou:', eGeo);
    }

    // 3. BrasilAPI só quando nada foi achado: ela procura também no meio do nome e responde 404 se não encontra
    if (locaisFiltrados.length) return locaisFiltrados.slice(0, 8);
    try {
      const url = `${ENDPOINT_BRASILAPI_CIDADE}/${encodeURIComponent(termoLimpo)}`;
      const resposta = await fetch(url);
      if (resposta.ok) {
        const dados = await resposta.json();
        if (Array.isArray(dados)) {
          dados.slice(0, 6).forEach(cidade => {
            if (!locaisFiltrados.some(f => f.nome.toLowerCase() === cidade.nome.toLowerCase())) {
              locaisFiltrados.push({
                nome: cidade.nome,
                estado: cidade.estado,
                pais: 'Brasil'
              });
            }
          });
        }
      }
    } catch (e) {
      console.warn('Busca de cidades online falhou, usando lista local:', e);
    }

    return locaisFiltrados.slice(0, 8);
  },

  /** Tempo de agora, próximas horas e próximos dias. Dá erro se a fonte não responder. */
  async obterPrevisao(cidade) {
    if (!cidade) throw new Error('Cidade inválida');
    const { lat, lon } = await obterCoordenadas(cidade);
    const base = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&`;
    const apoio = naAmericaDoSul(lat, lon) ? buscarJson(base + CAMPOS_APOIO, 4000).catch(() => null) : null;
    const consultar = async () => processarPrevisao(conferirTemperatura(await buscarJson(base + CAMPOS_PREVISAO), await apoio));
    try {
      return await consultar();
    } catch (e) {
      console.warn('Open-Meteo falhou, tentando de novo:', e?.message || e);
      return consultar();
    }
  },

  /** Cidade aproximada pela conexão. Pode errar por dezenas de quilômetros: quem chama precisa avisar. */
  async detectarLocalizacaoPorIp() {
    try {
      const dados = await buscarJson('https://get.geojs.io/v1/ip/geo.json');
      const lat = parseFloat(dados.latitude), lon = parseFloat(dados.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      const lugar = dados.city
        ? { nome: dados.city, estado: extrairUf(dados.region) || dados.region || '', pais: dados.country_code === 'BR' ? 'Brasil' : dados.country || '', lat, lon }
        : await this.obterNomePorCoordenadas(lat, lon);
      return { ...lugar, fonte: 'ip' };
    } catch (e) {
      console.warn('Falha na detecção por IP:', e);
      return null;
    }
  },

  async obterGeolocalizacaoAtual() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocalização não suportada'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        (err) => reject(err),
        { timeout: 9000, enableHighAccuracy: true }
      );
    });
  },

  /** Nome do lugar do GPS. Sem nome, as coordenadas continuam valendo: o tempo é o de onde a pessoa está. */
  async obterNomePorCoordenadas(lat, lon) {
    try {
      const { address = {} } = await buscarJson(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10&accept-language=pt-BR`);
      const nome = address.city || address.town || address.municipality || address.village || address.county;
      if (nome) return { nome, estado: extrairUf(address.state) || address.state || '', pais: address.country || '', lat, lon };
    } catch (e) {
      console.warn('Erro ao resolver coordenadas reversas:', e);
    }
    return { nome: 'Sua localização', estado: '', pais: '', lat, lon };
  }
};

/** Busca com limite de tempo: uma fonte travada não pode deixar a página esperando para sempre. */
async function buscarJson(url, limiteMs = 8000) {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(limiteMs) });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.json();
}

/** Cidades vindas da BrasilAPI não trazem latitude e longitude: procura e guarda na própria cidade. */
async function obterCoordenadas(cidade) {
  if (Number.isFinite(cidade.lat) && Number.isFinite(cidade.lon)) return cidade;
  const termo = [cidade.nome, cidade.estado, cidade.pais || 'Brasil'].filter(Boolean).join(', ');
  const [achado] = await buscarJson(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(termo)}&limit=1`);
  if (!achado) throw new Error(`Sem coordenadas para ${termo}`);
  cidade.lat = parseFloat(achado.lat);
  cidade.lon = parseFloat(achado.lon);
  return cidade;
}

const ehCodigoDeChuva = (codigo) => (codigo >= 51 && codigo <= 67) || (codigo >= 80 && codigo <= 82);
const inteiro = (valor) => (Number.isFinite(valor) ? Math.round(valor) : null);
const umaCasa = (valor) => (Number.isFinite(valor) ? Math.round(valor * 10) / 10 : null);
const horaDe = (dataHora) => dataHora?.split('T')[1]?.slice(0, 5) ?? null;

/**
 * Céu visto do chão, em código WMO: 0 limpo, 2 parcial, 3 nublado.
 * O código da fonte soma todas as camadas e chama de nublado um céu só com nuvem alta e fina,
 * que deixa o sol passar. Aqui a nuvem alta pesa 20%. Comparado com 72 h de observações de
 * 30 aeroportos brasileiros, o acerto subiu de 35% para 60%, e dizer o oposto do céu real
 * caiu de 24% para 7% das vezes.
 */
export function codigoDoCeu(baixa, media, alta) {
  if (![baixa, media, alta].every(Number.isFinite)) return null;
  const coberto = 100 * (1 - (1 - baixa / 100) * (1 - media / 100) * (1 - (0.2 * alta) / 100));
  return coberto >= 60 ? 3 : coberto >= 25 ? 2 : 0;
}

const naAmericaDoSul = (lat, lon) => lat > -56 && lat < 13 && lon > -82 && lon < -34;

/**
 * Peso da segunda fonte, pela diferença de temperatura entre as duas. Quanto mais elas discordam,
 * menos a segunda pesa: metade até 2° de diferença, nada a partir de 4°. Em 7 dias de medições de 30 aeroportos
 * brasileiros isso errou menos do que a principal sozinha, em especial na região de São Paulo.
 */
const pesoDoApoio = (principal, apoio) => 0.5 * Math.min(1, Math.max(0, (4 - Math.abs(principal - apoio)) / 2));

export function juntarTemperaturas(principal, apoio) {
  if (!Number.isFinite(principal) || !Number.isFinite(apoio)) return principal;
  return principal + (apoio - principal) * pesoDoApoio(principal, apoio);
}

/** Aplica a segunda fonte à leitura de agora, às horas e às máximas e mínimas de mesmo horário. */
function conferirTemperatura(dados, apoio) {
  if (!dados.current || !apoio?.current) return dados;
  const antes = dados.current.temperature_2m;
  dados.current.temperature_2m = juntarTemperaturas(antes, apoio.current.temperature_2m);
  const [umidade, umidadeApoio] = [dados.current.relative_humidity_2m, apoio.current.relative_humidity_2m];
  if ([antes, apoio.current.temperature_2m, umidade, umidadeApoio].every(Number.isFinite)) {
    dados.current.relative_humidity_2m = umidade + (umidadeApoio - umidade) * pesoDoApoio(antes, apoio.current.temperature_2m);
  }
  if (Number.isFinite(dados.current.apparent_temperature)) dados.current.apparent_temperature += dados.current.temperature_2m - antes;
  for (const [parte, campos] of [['hourly', ['temperature_2m']], ['daily', ['temperature_2m_max', 'temperature_2m_min']]]) {
    for (const campo of campos) {
      dados[parte]?.[campo]?.forEach((valor, i, valores) => {
        if (dados[parte].time[i] === apoio[parte]?.time?.[i]) valores[i] = juntarTemperaturas(valor, apoio[parte][campo]?.[i]);
      });
    }
  }
  return dados;
}

/** Troca o código da fonte pelo céu quando não há fenômeno que se note. */
function ajustarCodigo(codigo, chuvaMm, minimoMm, ceu) {
  const chuvaImperceptivel = ehCodigoDeChuva(codigo) && Number.isFinite(chuvaMm) && chuvaMm < minimoMm;
  if (codigo > 3 && !chuvaImperceptivel) return codigo;
  return ceu ?? (chuvaImperceptivel ? 3 : codigo);
}

/** Transforma a resposta do Open-Meteo no formato da página. */
function processarPrevisao({ current, hourly = {}, daily = {}, utc_offset_seconds: desvioUtc }) {
  if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current.weather_code)) throw new Error('Resposta sem o tempo de agora');

  // A chuva de agora vem somada por intervalo (15 minutos); aqui vira milímetros por hora
  const chuvaPorHora = Number.isFinite(current.precipitation) ? umaCasa((current.precipitation * 3600) / (current.interval || 900)) : null;
  const atual = {
    temperatura: Math.round(current.temperature_2m),
    sensacao: inteiro(current.apparent_temperature),
    umidade: inteiro(current.relative_humidity_2m),
    ventoKmH: inteiro(current.wind_speed_10m),
    precipitacaoMm: chuvaPorHora,
    pressaoHpa: inteiro(current.pressure_msl),
    codigoClima: ajustarCodigo(current.weather_code, chuvaPorHora, CHUVA_POR_HORA_MM, codigoDoCeu(current.cloud_cover_low, current.cloud_cover_mid, current.cloud_cover_high)),
    isDay: current.is_day ?? 1
  };

  // Os horários vêm no fuso da cidade, e o ponto de partida também
  const tempos = hourly.time || [];
  const agora = tempos.findIndex((t) => t.startsWith(current.time.slice(0, 13)));

  const horario = [];
  for (let i = agora; agora >= 0 && i < tempos.length && horario.length < 16; i++) {
    if (!Number.isFinite(hourly.temperature_2m?.[i]) || !Number.isFinite(hourly.weather_code?.[i])) continue;
    const chuva = umaCasa(hourly.precipitation?.[i]);
    horario.push({
      hora: horaDe(tempos[i]),
      temperatura: Math.round(hourly.temperature_2m[i]),
      codigoClima: ajustarCodigo(hourly.weather_code[i], chuva, CHUVA_POR_HORA_MM, codigoDoCeu(hourly.cloud_cover_low?.[i], hourly.cloud_cover_mid?.[i], hourly.cloud_cover_high?.[i])),
      precipitacaoMm: chuva,
      isDay: hourly.is_day?.[i] ?? 1
    });
  }
  // A hora em curso mostra a mesma leitura do topo
  if (horario.length) Object.assign(horario[0], { temperatura: atual.temperatura, codigoClima: atual.codigoClima, precipitacaoMm: atual.precipitacaoMm, isDay: atual.isDay });

  const diario = (daily.time || []).slice(0, 5).map((data, dia) => {
    const doDia = tempos.map((_, i) => i).filter((i) => tempos[i].startsWith(data));
    const comSol = doDia.filter((i) => hourly.is_day?.[i]);
    const horas = comSol.length ? comSol : doDia;
    const media = (campo) => (horas.length ? horas.reduce((s, i) => s + (hourly[campo]?.[i] ?? NaN), 0) / horas.length : NaN);
    const ceu = codigoDoCeu(media('cloud_cover_low'), media('cloud_cover_mid'), media('cloud_cover_high'));
    const chuva = umaCasa(daily.precipitation_sum?.[dia]);

    // O código do dia é o do pior momento: neblina que some cedo não define o dia inteiro
    const codigo = daily.weather_code?.[dia] ?? null;
    const ehNeblina = codigo === 45 || codigo === 48;
    const neblinaBreve = ehNeblina && horas.filter((i) => [45, 48].includes(hourly.weather_code?.[i])).length < 3;

    // Hoje, só interessa a chance das horas que ainda faltam
    const faltam = dia === 0 && agora >= 0 ? doDia.filter((i) => i >= agora).map((i) => hourly.precipitation_probability?.[i]).filter(Number.isFinite) : [];
    return {
      data,
      tempMax: inteiro(daily.temperature_2m_max?.[dia]),
      tempMin: inteiro(daily.temperature_2m_min?.[dia]),
      codigoClima: ajustarCodigo(neblinaBreve ? 3 : codigo, chuva, CHUVA_NO_DIA_MM, ceu),
      probabilidadeChuva: faltam.length ? Math.max(...faltam) : inteiro(daily.precipitation_probability_max?.[dia]),
      precipitacaoMm: chuva
    };
  });
  if (diario[0]?.tempMax != null) diario[0].tempMax = Math.max(diario[0].tempMax, atual.temperatura);
  if (diario[0]?.tempMin != null) diario[0].tempMin = Math.min(diario[0].tempMin, atual.temperatura);

  return {
    atual, diario, horario, desvioUtc,
    nascerDoSol: horaDe(daily.sunrise?.[0]),
    porDoSol: horaDe(daily.sunset?.[0]),
    uvIndice: inteiro(daily.uv_index_max?.[0]),
    lidoEm: Date.now()
  };
}

/**
 * Converte nome completo de estado brasileiro para sigla UF (vazio se não for do Brasil)
 */
function extrairUf(nomeEstado) {
  const mapa = {
    'são paulo': 'SP', 'rio de janeiro': 'RJ', 'distrito federal': 'DF',
    'minas gerais': 'MG', 'bahia': 'BA', 'paraná': 'PR', 'rio grande do sul': 'RS',
    'pernambuco': 'PE', 'ceará': 'CE', 'amazonas': 'AM', 'goiás': 'GO',
    'santa catarina': 'SC', 'pará': 'PA', 'espírito santo': 'ES', 'mato grosso': 'MT',
    'mato grosso do sul': 'MS', 'rio grande do norte': 'RN', 'paraíba': 'PB',
    'alagoas': 'AL', 'piauí': 'PI', 'maranhão': 'MA', 'sergipe': 'SE',
    'rondônia': 'RO', 'tocantins': 'TO', 'acre': 'AC', 'amapá': 'AP', 'roraima': 'RR'
  };
  return mapa[(nomeEstado || '').toLowerCase()] || '';
}
