/**
 * 8B Wheater — Controlador da página
 * -----------------------------------
 * Coordena localização, busca, dados do clima, simulador e painéis.
 * O visual líquido fica em tinta.js e os textos em resumo.js.
 */

import { Storage } from './storage.js';
import { WeatherAPI } from './api.js';
import { WeatherInterpreter } from './weather.js';
import { Resumo } from './resumo.js';
import { iniciarTinta } from './tinta.js';

const Estado = {
  cidadeAtual: null,
  dadosClima: null,
  dadosReais: null, // cópia da última leitura enquanto o simulador está ligado
  temporizadorRaio: null,
  modoSimulacao: null,
  pedido: 0,
  atualizadoEm: null,
  textoEscrito: null
};

const $ = (id) => document.getElementById(id);
const DOM = {
  btnGps: $('btnGps'),
  tituloLeitor: $('tituloLeitor'), hudValorTemp: $('hudValorTemp'), hudNomeCondicao: $('hudNomeCondicao'), hudNomeCidade: $('hudNomeCidade'),
  hudSensacaoTermica: $('hudSensacaoTermica'), hudUmidade: $('hudUmidade'), hudVento: $('hudVento'), hudPrecipitacao: $('hudPrecipitacao'),
  btnFavoritar: $('btnFavoritar'), avisoDados: $('avisoDados'), btnAtualizarTempo: $('btnAtualizarTempo'), btnCompartilhar: $('btnCompartilhar'),
  console: $('console'), telaTemp: $('telaTemp'), btnSelect: $('btnSelect'), btnPressStart: $('btnPressStart'),
  cena: $('cena'), cenaLugar: $('cenaLugar'), cenaDescricao: $('cenaDescricao'), listaHoras: $('listaHoras'),
  selectSimulador: $('selectSimulador'), btnCenaDetalhes: $('btnCenaDetalhes'),
  frasesResumo: $('frasesResumo'), gradePrevisao: $('gradePrevisao'), btnTrocarLocal: $('btnTrocarLocal'),
  painelCidade: $('painelCidade'), painelTitulo: $('painelTitulo'), painelTexto: $('painelTexto'), painelListas: $('painelListas'),
  inputBuscaCidade: $('inputBuscaCidade'), btnGpsBusca: $('btnGpsBusca'), estadoBusca: $('estadoBusca'), resultadosBusca: $('resultadosBusca'),
  abas: [...document.querySelectorAll('.abas button')], painelLugares: $('painelLugares'), listaLugares: $('listaLugares'), btnLimparHistorico: $('btnLimparHistorico'),
  modalDetalhes: $('modalDetalhes'), modalDetalhesTitulo: $('modalDetalhesTitulo'), detalhesTexto: $('detalhesTexto'), detalhesNumeros: $('detalhesNumeros'),
  blocoHoras: $('blocoHoras'), containerBarrasHorarias: $('containerBarrasHorarias'),
  avisoSimulacao: $('avisoSimulacao'), textoSimulacao: $('textoSimulacao'), btnTempoReal: $('btnTempoReal'),
  toastNotificacao: $('toastNotificacao'), toastTexto: $('toastTexto')
};

// Capitais sugeridas em um clique
const SUGESTOES = [
  { nome: 'São Paulo', estado: 'SP', lat: -23.5475, lon: -46.6361 },
  { nome: 'Rio de Janeiro', estado: 'RJ', lat: -22.9068, lon: -43.1729 },
  { nome: 'Brasília', estado: 'DF', lat: -15.7939, lon: -47.8828 },
  { nome: 'Salvador', estado: 'BA', lat: -12.9714, lon: -38.5014 },
  { nome: 'Belo Horizonte', estado: 'MG', lat: -19.9208, lon: -43.9378 },
  { nome: 'Curitiba', estado: 'PR', lat: -25.4297, lon: -49.2711 },
  { nome: 'Porto Alegre', estado: 'RS', lat: -30.0331, lon: -51.23 },
  { nome: 'Recife', estado: 'PE', lat: -8.0476, lon: -34.877 }
].map((c) => ({ ...c, pais: 'Brasil' }));

let tinta = null;

/** Cria um elemento com texto seguro: nomes de cidades vêm de fora e nunca viram HTML. */
function criar(tag, props = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...filhos.filter((f) => f !== null && f !== undefined));
  return el;
}

/* ==========================================================================
   INICIALIZAÇÃO
   ========================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
  montarCeus();
  montarCartoes();
  vincularEventos();
  tinta = iniciarTinta();
  iniciarAutoAtualizacao();

  // A cidade adivinhada pela conexão é procurada de novo a cada visita, até a pessoa escolher uma
  const salva = Storage.temLocalizacaoDefinida() ? Storage.obterLocalizacaoUsuario() : null;
  if (salva && salva.fonte !== 'ip') {
    await carregarClima(salva);
    if (salva.fonte === 'gps') acompanharGps();
    return;
  }
  const localDetectado = (await WeatherAPI.detectarLocalizacaoPorIp()) || salva;
  if (localDetectado) {
    Storage.salvarLocalizacaoUsuario(localDetectado);
    await carregarClima(localDetectado);
    // A conexão costuma apontar a cidade vizinha: pede ao navegador o lugar exato, como fazem o Windows e o celular
    depoisDaAbertura(async () => {
      exibirToast('Local aproximado. Permita a localização ou busque sua cidade', 6000);
      await acompanharGps(true);
    });
  } else {
    await carregarClima({ ...SUGESTOES[0] });
    depoisDaAbertura(() => abrirPainelCidade('sugestoes', true));
  }
});

/** Espera a animação de entrada terminar para não cobrir a tela com um painel. */
function depoisDaAbertura(acao) {
  if ($('abertura').hidden) acao();
  else document.addEventListener('abertura:fim', acao, { once: true });
}

/* A fonte publica uma leitura nova a cada 15 minutos. A página confere a cada 5, e também
   assim que a aba volta a aparecer ou a internet volta. A simulação nunca é sobrescrita. */
const INTERVALO_ATUALIZACAO = 5 * 60000;
function iniciarAutoAtualizacao() {
  const atualizar = (idadeMinima) => {
    if (Estado.modoSimulacao || !Estado.cidadeAtual || document.hidden) return;
    if (Date.now() - (Estado.dadosClima?.lidoEm ?? 0) >= idadeMinima) carregarClima(Estado.cidadeAtual, true);
  };
  setInterval(() => atualizar(INTERVALO_ATUALIZACAO), 60000); // se uma consulta falhar, tenta de novo no minuto seguinte
  document.addEventListener('visibilitychange', () => atualizar(60000));
  window.addEventListener('online', () => atualizar(0));
}

/**
 * Quem usa o GPS vê o tempo de onde está: se mudou de lugar desde a última visita, a cidade muda junto.
 * Com `pedir`, o navegador pode perguntar pela permissão; sem ele, só age se ela já foi dada.
 */
async function acompanharGps(pedir = false) {
  try {
    const permissao = await navigator.permissions.query({ name: 'geolocation' });
    if (permissao.state === 'denied' || (!pedir && permissao.state !== 'granted')) return;
    const antes = Estado.cidadeAtual;
    const { lat, lon } = await WeatherAPI.obterGeolocalizacaoAtual();
    const km = 111 * Math.hypot(lat - antes.lat, (lon - antes.lon) * Math.cos((lat * Math.PI) / 180));
    if (km < 3 && antes.fonte === 'gps') return;
    const cidade = { ...(await WeatherAPI.obterNomePorCoordenadas(lat, lon)), fonte: 'gps' };
    if (Estado.cidadeAtual !== antes) return; // outra cidade foi escolhida enquanto isso
    Storage.salvarLocalizacaoUsuario(cidade);
    if (await carregarClima(cidade)) exibirToast(`Mostrando ${cidade.nome}`);
  } catch (e) {
    console.warn('Não deu para conferir a posição:', e?.message || e);
  }
}

/* ==========================================================================
   CARREGAMENTO DO CLIMA
   ========================================================================== */
async function definirLocalizacaoViaGps() {
  const avisar = (texto) => (DOM.painelCidade.open ? (DOM.estadoBusca.textContent = texto) : exibirToast(texto));
  avisar('Procurando sua localização...');
  try {
    const coords = await WeatherAPI.obterGeolocalizacaoAtual();
    const cidade = { ...(await WeatherAPI.obterNomePorCoordenadas(coords.lat, coords.lon)), fonte: 'gps' };
    Storage.salvarLocalizacaoUsuario(cidade);
    fecharDialogo(DOM.painelCidade);
    if (await carregarClima(cidade)) exibirToast(`Mostrando ${cidade.nome}`);
  } catch (erro) {
    console.warn('Localização indisponível:', erro?.message || erro);
    if (!DOM.painelCidade.open) abrirPainelCidade('sugestoes');
    DOM.estadoBusca.textContent = 'O navegador não informou sua localização. Permita o acesso ou busque a cidade pelo nome.';
  }
}

async function selecionarCidade(cidade, salvarComoPadrao = false) {
  if (salvarComoPadrao) Storage.salvarLocalizacaoUsuario(cidade);
  else Storage.adicionarHistorico(cidade);
  fecharDialogo(DOM.painelCidade);
  window.scrollTo({ top: 0 });
  if (await carregarClima(cidade)) exibirToast(`Mostrando ${cidade.nome}`);
}

/** Busca e mostra o clima. Devolve true quando os dados reais chegaram. */
async function carregarClima(cidade, silencioso = false) {
  if (!cidade || (!cidade.nome && cidade.lat === undefined)) return false;

  const pedido = ++Estado.pedido;
  const antes = Estado.cidadeAtual;
  const mesmaCidade = antes && Resumo.lugar(antes) === Resumo.lugar(cidade) && antes.lat === cidade.lat && antes.lon === cidade.lon;
  const anterior = Estado.dadosClima;
  Estado.cidadeAtual = cidade;

  if (!silencioso) {
    document.body.setAttribute('aria-busy', 'true');
    DOM.hudNomeCidade.textContent = Resumo.lugar(cidade);
    if (!mesmaCidade && anterior) {
      DOM.hudValorTemp.textContent = '--°';
      escreverCondicao('carregando', false);
    }
  }

  let dados = null;
  try {
    dados = await WeatherAPI.obterPrevisao(cidade);
  } catch (e) {
    console.warn('Falha ao obter previsão:', e?.message || e);
  }
  if (pedido !== Estado.pedido) return false; // outra cidade foi escolhida enquanto isso
  document.body.removeAttribute('aria-busy');

  // Sem resposta: fica a última leitura real do mesmo lugar, com a hora dela. Nunca números inventados.
  const chegou = Boolean(dados);
  if (chegou) Storage.salvarLeitura(cidade, dados);
  else dados = (mesmaCidade && !Estado.modoSimulacao && anterior) || Storage.obterLeitura(cidade);
  if (!dados) {
    if (!mesmaCidade) limparLeitura();
    mostrarAviso('Não foi possível carregar o tempo. Confira a conexão e toque em Atualizar.');
    return false;
  }

  Estado.dadosClima = dados;
  Estado.dadosReais = null;
  Estado.modoSimulacao = null;
  Estado.atualizadoEm = new Date(dados.lidoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  mostrarAviso(chegou ? '' : `Sem resposta da fonte do tempo. Estes são os dados das ${Estado.atualizadoEm}.`);
  renderizarDadosClima(!silencioso);
  if (!chegou) return false;

  if (silencioso && anterior && (anterior.atual.codigoClima !== dados.atual.codigoClima || anterior.atual.temperatura !== dados.atual.temperatura)) {
    exibirToast(`O tempo mudou: ${Resumo.graus(dados.atual.temperatura)}, ${interpretarAtual().nome.toLowerCase()}`);
  }
  return true;
}

/** Tira da tela os números da cidade anterior quando a nova não carregou. */
function limparLeitura() {
  Estado.dadosClima = null;
  Estado.dadosReais = null;
  Estado.modoSimulacao = null;
  DOM.avisoSimulacao.hidden = true;
  [DOM.hudValorTemp, DOM.telaTemp].forEach((el) => { el.textContent = '--°'; });
  DOM.hudSensacaoTermica.textContent = 'Sensação de --°';
  DOM.hudUmidade.textContent = '--%';
  DOM.hudVento.textContent = '-- km/h';
  DOM.hudPrecipitacao.textContent = '-- mm';
  DOM.tituloLeitor.textContent = `${Resumo.lugar(Estado.cidadeAtual)}: sem dados do tempo`;
  document.title = `${Estado.cidadeAtual.nome} | 8B Wheater`;
  escreverCondicao('sem dados', false);
  DOM.cenaLugar.textContent = Estado.cidadeAtual.nome;
  DOM.cenaDescricao.textContent = 'Sem dados do tempo.';
  DOM.listaHoras.hidden = true;
  DOM.frasesResumo.replaceChildren();
  cartoes.forEach((c) => { c.raiz.hidden = true; });
  tinta?.atualizar();
}

function mostrarAviso(texto) {
  DOM.avisoDados.textContent = texto;
  DOM.avisoDados.hidden = !texto;
}

/* ==========================================================================
   RENDERIZAÇÃO
   ========================================================================== */
function interpretarAtual() {
  const { atual, porDoSol, desvioUtc } = Estado.dadosClima;
  return WeatherInterpreter.interpretar(atual.codigoClima, atual.isDay, {
    porDoSol: Estado.modoSimulacao ? null : porDoSol,
    precipitacaoMm: atual.precipitacaoMm,
    horaAtual: Resumo.horaNaCidade(desvioUtc),
    forcarEntardecer: (Estado.modoSimulacao || '').startsWith('entardecer') || atual.codigoClima === 800
  });
}

function renderizarDadosClima(comRisco = false) {
  if (!Estado.cidadeAtual || !Estado.dadosClima) return;
  const { atual, diario } = Estado.dadosClima;
  const interp = interpretarAtual();
  const lugar = Resumo.lugar(Estado.cidadeAtual);
  const graus = Resumo.graus(atual.temperatura);
  const hoje = diario?.[0] ? { ...diario[0], chanceDeChuva: diario[0].probabilidadeChuva } : null;

  // Topo
  DOM.hudValorTemp.textContent = graus;
  DOM.telaTemp.textContent = graus;
  DOM.hudNomeCidade.textContent = lugar;
  DOM.hudSensacaoTermica.textContent = `Sensação de ${Resumo.graus(atual.sensacao)}${Estado.modoSimulacao ? '' : `, atualizado às ${Estado.atualizadoEm}`}`;
  DOM.tituloLeitor.textContent = `${lugar}: ${graus}, ${interp.nome.toLowerCase()}`;
  DOM.hudUmidade.textContent = Resumo.medida(atual.umidade, '%');
  DOM.hudVento.textContent = Resumo.medida(atual.ventoKmH, ' km/h');
  DOM.hudPrecipitacao.textContent = hoje?.precipitacaoMm > 0 || !hoje?.chanceDeChuva ? Resumo.milimetros(hoje?.precipitacaoMm) : `${hoje.chanceDeChuva}% de chance`;
  document.title = `${graus} em ${Estado.cidadeAtual.nome} | 8B Wheater`;
  escreverCondicao(interp.nome, comRisco);

  const favorito = Storage.isFavorito(Estado.cidadeAtual);
  DOM.btnFavoritar.hidden = false;
  DOM.btnFavoritar.setAttribute('aria-pressed', String(favorito));
  DOM.btnFavoritar.setAttribute('aria-label', favorito ? `Remover ${Estado.cidadeAtual.nome} dos salvos` : `Salvar ${Estado.cidadeAtual.nome}`);

  // Cena
  DOM.cenaLugar.textContent = Estado.modoSimulacao ? 'Simulação' : `Agora em ${Estado.cidadeAtual.nome}`;
  DOM.cenaDescricao.textContent = `${interp.descricao}.`;
  atualizarCenaVisual(interp);
  renderizarHoras();

  // Resumo
  const frases = Resumo.doDia({ cidade: Estado.cidadeAtual.nome, condicao: interp.nome, temperatura: atual.temperatura, sensacao: atual.sensacao, hoje });
  DOM.frasesResumo.replaceChildren(...frases.flatMap((f) => [criar('span', {}, criar('i', { 'data-frase': '' }, f)), ' ']));

  renderizarCartoes(hoje);

  DOM.avisoSimulacao.hidden = !Estado.modoSimulacao;
  DOM.selectSimulador.value = Estado.modoSimulacao || '';
  tinta?.vento(atual.ventoKmH);
  tinta?.atualizar();
}

/** Troca o texto escrito à mão; só anima quando ele muda ou quando uma cidade é carregada. */
function escreverCondicao(nome, comRisco) {
  if (Estado.textoEscrito !== nome) {
    DOM.hudNomeCondicao.replaceChildren(...Resumo.linhasDaCondicao(nome).map((l) => criar('span', { className: 'linha' }, l)));
  } else if (!comRisco) return;
  Estado.textoEscrito = nome;
  tinta?.escrever(comRisco);
}

/* ---------- céu em pixel art: o mesmo no console e na cena ----------
   Cada cenário é um vetor de 200 KB. Ele é desenhado uma vez em um canvas e a placa de
   vídeo cuida do zoom; como <img>, o Firefox redesenhava o vetor inteiro a cada quadro.
   Cada quadradinho da arte ocupa um número inteiro de pixels da tela e fica parado: em
   posição ou tamanho quebrado as bordas mudam de cor a cada quadro e a arte parece tremer. */
const ARTE = { largura: 320, altura: 180 };
const ceus = [];
function montarCeus() {
  document.querySelectorAll('[data-ceu]').forEach((alvo) => {
    const tela = criar('canvas', { width: 1, height: 1 });
    const camadas = { chuvaFraca: 'fx-fraca', chuva: 'fx-media', chuvaForte: 'fx-forte', neve: 'fx-neve' };
    const fx = Object.fromEntries(Object.entries(camadas).map(([k, c]) => [k, criar('div', { className: `fx ${c}` })]));
    const raio = criar('div', { className: 'fx-raio' });
    alvo.append(tela, ...Object.values(fx), raio);
    ceus.push({ alvo, tela, fx, raio, imagem: null, pedido: '' });
  });
  const aoRedimensionar = new ResizeObserver(() => ceus.forEach(desenharCeu));
  ceus.forEach(({ alvo }) => aoRedimensionar.observe(alvo));
  // Pausa chuva e neve do que está fora da tela
  const vigia = new IntersectionObserver((itens) => itens.forEach((i) => i.target.classList.toggle('longe', !i.isIntersecting)));
  [DOM.console, DOM.cena].forEach((el) => vigia.observe(el));
  // A barra de simulação sai da frente enquanto o simulador da cena está à vista
  new IntersectionObserver(([i]) => DOM.avisoSimulacao.classList.toggle('recuado', i.isIntersecting)).observe(DOM.selectSimulador);
}

/** Desenha o cenário no menor múltiplo inteiro da arte que cobre a área, encostado embaixo e no centro. */
function desenharCeu(ceu) {
  if (!ceu.imagem) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(ceu.alvo.clientWidth * dpr), h = Math.round(ceu.alvo.clientHeight * dpr); // em pixels da tela
  const escala = Math.min(16, Math.max(1, Math.ceil(Math.max(w / ARTE.largura, h / ARTE.altura))));
  Object.assign(ceu.tela.style, {
    width: `${(ARTE.largura * escala) / dpr}px`, height: `${(ARTE.altura * escala) / dpr}px`,
    left: `${Math.round((w - ARTE.largura * escala) / 2) / dpr}px`, top: `${(h - ARTE.altura * escala) / dpr}px`
  });
  if (ceu.desenhado === `${ceu.pedido} ${escala}`) return;
  ceu.desenhado = `${ceu.pedido} ${escala}`;
  ceu.tela.width = ARTE.largura * escala;
  ceu.tela.height = ARTE.altura * escala;
  ceu.tela.getContext('2d').drawImage(ceu.imagem, 0, 0, ceu.tela.width, ceu.tela.height);
}

function atualizarCenaVisual(interp) {
  const caminho = `img/cenas/${interp.cena}.svg`;
  const trocar = ceus.filter((c) => c.pedido !== caminho);
  if (trocar.length) {
    const nova = new Image();
    trocar.forEach((c) => { c.pedido = caminho; c.tela.style.opacity = '0.2'; });
    nova.onload = () => trocar.forEach((c) => {
      if (c.pedido !== caminho) return; // outro cenário foi pedido enquanto este carregava
      c.imagem = nova;
      desenharCeu(c);
      c.tela.style.opacity = '1';
    });
    nova.onerror = () => trocar.forEach((c) => { if (c.pedido === caminho) { c.pedido = ''; c.tela.style.opacity = '1'; } });
    nova.src = caminho;
  }
  ceus.forEach(({ fx }) => {
    for (const [nome, camada] of Object.entries(fx)) camada.classList.toggle('ativo', Boolean(interp.efeitos[nome]));
  });
  gerenciarRaios(Boolean(interp.efeitos.tempestade));
}

function gerenciarRaios(ativo) {
  if (ativo && Estado.temporizadorRaio) return;
  clearInterval(Estado.temporizadorRaio);
  Estado.temporizadorRaio = null;
  if (!ativo) return;

  const disparar = () => {
    if (document.hidden) return;
    ceus.forEach(({ raio }) => { raio.classList.remove('flash'); void raio.offsetWidth; raio.classList.add('flash'); });
  };
  disparar();
  Estado.temporizadorRaio = setInterval(disparar, 7000 + Math.random() * 6000);
}

function renderizarHoras() {
  const horas = (Estado.dadosClima.horario || []).slice(0, 16);
  DOM.listaHoras.replaceChildren(...horas.map((h, i) => {
    const tempo = WeatherInterpreter.interpretar(h.codigoClima, h.isDay, { precipitacaoMm: h.precipitacaoMm });
    return criar('li', {},
      criar('span', {}, i ? h.hora : 'Agora'),
      criar('img', { src: `img/icones/${tempo.icone}.svg`, alt: tempo.nome, width: 32, height: 32, loading: 'lazy' }),
      criar('b', {}, Resumo.graus(h.temperatura)));
  }));
  DOM.listaHoras.hidden = !horas.length;
}

/* ---------- doze cartões: cinco dias e sete medições ---------- */
const cartoes = [];
function montarCartoes() {
  for (let i = 0; i < 12; i++) {
    const c = {
      img: criar('img', { alt: '', width: 560, height: 560, fetchPriority: 'low' }),
      titulo: criar('h3', {}), valor: criar('p', { className: 'cartao-valor' }),
      nota: criar('p', { className: 'cartao-nota' }), extra: criar('p', { className: 'cartao-nota' })
    };
    c.raiz = criar('li', { className: 'cartao' }, c.img, criar('div', { className: 'cartao-texto' }, c.titulo, c.valor, c.nota, c.extra));
    if (i < 5) {
      c.botao = criar('button', { type: 'button' });
      c.botao.addEventListener('click', () => abrirModalDetalhes(i));
      c.raiz.append(c.botao);
    }
    cartoes.push(c);
    DOM.gradePrevisao.append(c.raiz);
  }
}

function renderizarCartoes(hoje) {
  const { atual, diario = [], uvIndice, nascerDoSol, porDoSol } = Estado.dadosClima;
  const itens = [];
  for (let i = 0; i < 5; i++) {
    const dia = diario[i];
    if (!dia) { itens.push(null); continue; }
    const tempo = WeatherInterpreter.interpretar(dia.codigoClima, 1, { precipitacaoMm: dia.precipitacaoMm });
    const chance = Resumo.medida(dia.probabilidadeChuva, '%');
    itens.push({
      objeto: `tempo-${tempo.icone}`, titulo: Resumo.nomeDoDia(dia.data, i), grande: Resumo.graus(dia.tempMax),
      valor: [Resumo.graus(dia.tempMax), ' ', criar('small', {}, Resumo.graus(dia.tempMin))],
      nota: tempo.nome, extra: `${chance} de chuva`,
      rotulo: `${Resumo.nomeDoDia(dia.data, i)}: ${tempo.nome}, máxima ${Resumo.graus(dia.tempMax)}, mínima ${Resumo.graus(dia.tempMin)}, ${chance} de chance de chuva. Ver detalhes`
    });
  }
  itens.push(
    { objeto: 'umidade', titulo: 'Umidade', valor: [Resumo.medida(atual.umidade, '%')], grande: Resumo.medida(atual.umidade, '%'), nota: 'No ar, agora' },
    { objeto: 'vento', titulo: 'Vento', valor: [Resumo.medida(atual.ventoKmH, ' km/h')], grande: Resumo.medida(atual.ventoKmH, ''), nota: 'Agora' },
    { objeto: 'chuva', titulo: 'Chuva', valor: [Resumo.milimetros(hoje?.precipitacaoMm)], grande: Resumo.milimetros(hoje?.precipitacaoMm).replace(' mm', ''), nota: 'Total de hoje', extra: hoje ? `${Resumo.medida(hoje.chanceDeChuva, '%')} de chance` : '' },
    { objeto: 'uv', titulo: 'Índice UV', valor: [`${uvIndice ?? '--'}`], grande: `${uvIndice ?? ''}`, nota: [Resumo.nivelUv(uvIndice), 'máximo do dia'].filter(Boolean).join(', ') },
    { objeto: 'pressao', titulo: 'Pressão', valor: [Resumo.medida(atual.pressaoHpa, ' hPa')], grande: Resumo.medida(atual.pressaoHpa, ''), nota: 'Ao nível do mar' },
    { objeto: 'nascer', titulo: 'Nascer do sol', valor: [nascerDoSol || '--:--'], grande: nascerDoSol || '', nota: 'Hora local' },
    { objeto: 'por', titulo: 'Pôr do sol', valor: [porDoSol || '--:--'], grande: porDoSol || '', nota: 'Hora local' }
  );
  itens.forEach((item, i) => {
    const c = cartoes[i];
    c.raiz.hidden = !item;
    if (!item) return;
    const src = `img/objetos/${item.objeto}.webp`;
    if (c.img.getAttribute('src') !== src) c.img.src = src;
    c.raiz.dataset.valor = item.grande;
    c.titulo.textContent = item.titulo;
    c.valor.replaceChildren(...item.valor);
    c.nota.textContent = item.nota;
    c.extra.textContent = item.extra || '';
    c.botao?.setAttribute('aria-label', item.rotulo);
  });
}

/* ==========================================================================
   SIMULADOR DE CLIMA
   ========================================================================== */
const SIMULACOES = {
  'dia-limpo': [0, 1, 28, 0], 'noite-limpa': [0, 0, 18, 0], 'dia-parcial': [2, 1, 23, 0], 'noite-parcial': [2, 0, 17, 0],
  'dia-nublado': [3, 1, 19, 0], 'noite-nublada': [3, 0, 15, 0], 'chuva-fraca': [51, 1, 20, 1.2], 'chuva-dia': [63, 1, 18, 5.2],
  'chuva-noite': [63, 0, 16, 4.8], tempestade: [95, 0, 17, 12], neve: [71, 1, -2, 0], nevoa: [45, 1, 13, 0], entardecer: [800, 1, 22, 0]
};

function voltarAoTempoReal() {
  Estado.modoSimulacao = null;
  DOM.selectSimulador.value = '';
  DOM.avisoSimulacao.hidden = true;
  if (Estado.dadosReais) {
    Estado.dadosClima = Estado.dadosReais;
    Estado.dadosReais = null;
    renderizarDadosClima();
  }
  if (Estado.cidadeAtual) carregarClima(Estado.cidadeAtual).then((ok) => ok && exibirToast('De volta ao tempo real'));
}

function simularClima(tipo) {
  if (!SIMULACOES[tipo] || !Estado.dadosClima) return voltarAoTempoReal();
  const [codigoClima, isDay, temperatura, precipitacaoMm] = SIMULACOES[tipo];
  Estado.pedido++; // descarta uma consulta que ainda esteja a caminho
  Estado.modoSimulacao = tipo;
  Estado.dadosReais ??= structuredClone(Estado.dadosClima);

  const { atual, diario } = Estado.dadosClima;
  Object.assign(atual, { codigoClima, isDay, temperatura, sensacao: temperatura + 1, precipitacaoMm });
  if (diario?.[0]) {
    Object.assign(diario[0], {
      codigoClima: codigoClima === 800 ? 0 : codigoClima, precipitacaoMm, tempMax: temperatura + 2, tempMin: temperatura - 5,
      probabilidadeChuva: tipo === 'tempestade' ? 95 : precipitacaoMm > 0 ? 85 : tipo.includes('nublad') ? 30 : tipo.includes('parcial') ? 15 : 0
    });
  }
  mostrarAviso('');
  renderizarDadosClima(true);
  DOM.textoSimulacao.textContent = `Simulação: ${DOM.selectSimulador.selectedOptions[0].textContent.toLowerCase()}`;
}

/* ==========================================================================
   DETALHES (START)
   ========================================================================== */
function abrirModalDetalhes(posicao = 0) {
  const dados = Estado.dadosClima;
  if (!dados || DOM.modalDetalhes.open) return;

  const lugar = Resumo.lugar(Estado.cidadeAtual);
  const dia = dados.diario?.[posicao];
  let numeros;
  if (posicao === 0) {
    const { atual } = dados;
    DOM.modalDetalhesTitulo.textContent = lugar;
    DOM.detalhesTexto.textContent = `Agora: ${Resumo.graus(atual.temperatura)}, ${interpretarAtual().nome.toLowerCase()}. ${Estado.modoSimulacao ? 'Clima simulado.' : `Atualizado às ${Estado.atualizadoEm}.`}`;
    numeros = [['Sensação', Resumo.graus(atual.sensacao)], ['Umidade', Resumo.medida(atual.umidade, '%')], ['Vento', Resumo.medida(atual.ventoKmH, ' km/h')], ['Chuva hoje', Resumo.milimetros(dia?.precipitacaoMm)],
      ['Pressão', Resumo.medida(atual.pressaoHpa, ' hPa')], ['UV máximo', Resumo.medida(dados.uvIndice, '')], ['Nascer do sol', dados.nascerDoSol || '--:--'], ['Pôr do sol', dados.porDoSol || '--:--']];
  } else {
    const tempo = WeatherInterpreter.interpretar(dia.codigoClima, 1, { precipitacaoMm: dia.precipitacaoMm });
    DOM.modalDetalhesTitulo.textContent = Resumo.nomeDoDia(dia.data, posicao);
    DOM.detalhesTexto.textContent = `${lugar}: ${tempo.nome.toLowerCase()}.`;
    numeros = [['Máxima', Resumo.graus(dia.tempMax)], ['Mínima', Resumo.graus(dia.tempMin)], ['Chance de chuva', Resumo.medida(dia.probabilidadeChuva, '%')]];
    if (Number.isFinite(dia.precipitacaoMm)) numeros.push(['Volume de chuva', Resumo.milimetros(dia.precipitacaoMm)]);
  }
  DOM.detalhesNumeros.replaceChildren(...numeros.map(([n, v]) => criar('div', {}, criar('dt', {}, n), criar('dd', {}, v))));
  DOM.blocoHoras.hidden = posicao !== 0 || !dados.horario?.length;
  if (posicao === 0) renderizarBarrasHorarias(dados.horario || []);
  DOM.modalDetalhes.showModal();
  DOM.modalDetalhes.scrollTop = 0;
}

function renderizarBarrasHorarias(horas) {
  const lista = horas.slice(0, 16);
  if (!lista.length) return;
  const temps = lista.map((h) => h.temperatura);
  const min = Math.min(...temps);
  const faixa = Math.max(1, Math.max(...temps) - min);
  DOM.containerBarrasHorarias.setAttribute('aria-label', `Temperatura por hora: ${lista.map((h) => `${h.hora}, ${h.temperatura} graus`).join('; ')}`);
  DOM.containerBarrasHorarias.replaceChildren(...lista.map((h) => {
    const barra = criar('i', {});
    barra.style.height = `${Math.round(18 + ((h.temperatura - min) / faixa) * 110)}px`;
    return criar('div', { className: 'barra-hora' }, criar('b', {}, Resumo.graus(h.temperatura)), barra, criar('span', {}, h.hora));
  }));
}

/* ==========================================================================
   PAINEL DE CIDADES: BUSCA, SALVOS E HISTÓRICO
   ========================================================================== */
function abrirPainelCidade(lista = 'sugestoes', primeiraVisita = false) {
  DOM.painelTitulo.textContent = primeiraVisita ? 'De onde você quer ver o tempo?' : 'Qual cidade?';
  DOM.painelTexto.hidden = !primeiraVisita;
  DOM.painelCidade.dataset.primeira = primeiraVisita ? '1' : '';
  limparBusca();
  mostrarLista(lista);
  if (!DOM.painelCidade.open) DOM.painelCidade.showModal();
  DOM.painelCidade.scrollTop = 0;
  (lista === 'sugestoes' ? DOM.inputBuscaCidade : DOM.abas.find((a) => a.dataset.lista === lista)).focus();
}

function fecharDialogo(dialogo) {
  if (dialogo.open) dialogo.close();
}

function itemDeLugar(cidade, aoEscolher, aoRemover) {
  const uf = /^[A-Z]{2}$/.test(cidade.estado || '');
  const botao = criar('button', { type: 'button', className: 'lugar' }, criar('span', {}, uf ? Resumo.lugar(cidade) : cidade.nome),
    criar('small', {}, [uf ? '' : cidade.estado, cidade.pais].filter((v) => v && v !== cidade.nome).join(', ')));
  botao.addEventListener('click', aoEscolher);
  const li = criar('li', {}, botao);
  if (aoRemover) {
    const x = criar('button', { type: 'button', className: 'apagar' }, '✕');
    x.setAttribute('aria-label', `Remover ${cidade.nome}`);
    x.addEventListener('click', aoRemover);
    li.append(x);
  }
  return li;
}

function mostrarLista(nome) {
  DOM.abas.forEach((aba) => {
    const ativa = aba.dataset.lista === nome;
    aba.setAttribute('aria-selected', String(ativa));
    aba.tabIndex = ativa ? 0 : -1;
    if (ativa) DOM.painelLugares.setAttribute('aria-labelledby', aba.id);
  });
  const vazio = (texto) => [criar('li', { className: 'vazio' }, texto)];
  let itens;
  if (nome === 'salvos') {
    itens = Storage.obterFavoritos().map((c) => itemDeLugar(c, () => escolherSalva(c), () => {
      Storage.removerFavorito(c.nome, c.pais);
      mostrarLista('salvos');
      DOM.abas.find((a) => a.dataset.lista === 'salvos').focus();
      if (!Estado.modoSimulacao) renderizarDadosClima();
      exibirToast(`${c.nome} saiu dos salvos`);
    }));
    if (!itens.length) itens = vazio('Nenhuma cidade salva. Toque na estrela ao lado do nome da cidade para guardar aqui.');
  } else if (nome === 'historico') {
    itens = Storage.obterHistorico().map((c) => itemDeLugar(c, () => escolherSalva(c)));
    DOM.btnLimparHistorico.hidden = !itens.length;
    if (!itens.length) itens = vazio('As cidades que você consultar aparecem aqui.');
  } else {
    itens = SUGESTOES.map((c) => itemDeLugar(c, () => selecionarCidade({ ...c }, true)));
  }
  if (nome !== 'historico') DOM.btnLimparHistorico.hidden = true;
  DOM.listaLugares.replaceChildren(...itens);
}

async function escolherSalva(cidade) {
  fecharDialogo(DOM.painelCidade);
  window.scrollTo({ top: 0 });
  await carregarClima(cidade);
}

/* ---------- busca com autocompletar ---------- */
let timerBusca = null;
let buscaAtual = 0;
let opcaoAtiva = -1;

function limparBusca() {
  clearTimeout(timerBusca);
  buscaAtual++;
  DOM.inputBuscaCidade.value = '';
  DOM.estadoBusca.textContent = '';
  mostrarResultados([]);
}

function mostrarResultados(itens) {
  opcaoAtiva = -1;
  DOM.resultadosBusca.replaceChildren(...itens);
  DOM.resultadosBusca.hidden = !itens.length;
  DOM.painelListas.hidden = Boolean(DOM.inputBuscaCidade.value.trim().length >= 2);
  DOM.inputBuscaCidade.setAttribute('aria-expanded', String(Boolean(itens.length)));
  DOM.inputBuscaCidade.removeAttribute('aria-activedescendant');
}

function aoDigitar() {
  const termo = DOM.inputBuscaCidade.value.trim();
  clearTimeout(timerBusca);
  const busca = ++buscaAtual;
  if (termo.length < 2) {
    DOM.estadoBusca.textContent = '';
    mostrarResultados([]);
    return;
  }
  DOM.estadoBusca.textContent = 'Buscando...';
  timerBusca = setTimeout(async () => {
    const cidades = await WeatherAPI.buscarCidades(termo);
    if (busca !== buscaAtual) return;
    if (!cidades.length) {
      DOM.estadoBusca.textContent = navigator.onLine
        ? `Nenhuma cidade encontrada com "${termo}". Confira a grafia ou busque a cidade mais próxima.`
        : 'Sem conexão. Conecte-se à internet para buscar outras cidades.';
      mostrarResultados([]);
      return;
    }
    DOM.estadoBusca.textContent = cidades.length === 1 ? '1 cidade encontrada' : `${cidades.length} cidades encontradas`;
    mostrarResultados(cidades.map((c, i) => {
      // na busca comum a cidade vai para o histórico; na primeira visita vira a cidade padrão
      const li = itemDeLugar(c, () => selecionarCidade(c, DOM.painelCidade.dataset.primeira === '1'));
      li.id = `opcao-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      li.firstChild.tabIndex = -1;
      return li;
    }));
  }, 280);
}

function navegarNaBusca(e) {
  const opcoes = [...DOM.resultadosBusca.children];
  if (e.key === 'Enter') {
    e.preventDefault();
    (opcoes[opcaoAtiva] || opcoes[0])?.firstChild.click();
  } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opcoes.length) {
    e.preventDefault();
    opcaoAtiva = (opcaoAtiva + (e.key === 'ArrowDown' ? 1 : -1) + opcoes.length) % opcoes.length;
    opcoes.forEach((o, i) => o.setAttribute('aria-selected', String(i === opcaoAtiva)));
    DOM.inputBuscaCidade.setAttribute('aria-activedescendant', opcoes[opcaoAtiva].id);
    opcoes[opcaoAtiva].scrollIntoView({ block: 'nearest' });
  }
}

/* ==========================================================================
   EVENTOS
   ========================================================================== */
function vincularEventos() {
  DOM.btnGps.addEventListener('click', definirLocalizacaoViaGps);
  DOM.btnGpsBusca.addEventListener('click', definirLocalizacaoViaGps);
  DOM.btnTrocarLocal.addEventListener('click', () => abrirPainelCidade('sugestoes'));

  const LISTAS = { buscar: 'sugestoes', salvos: 'salvos', historico: 'historico' };
  document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => abrirPainelCidade(LISTAS[b.dataset.aba])));
  document.querySelector('[data-inicio]').addEventListener('click', () => window.scrollTo({ top: 0 }));

  // Abas do painel, também com as setas do teclado
  DOM.abas.forEach((aba, i) => {
    aba.addEventListener('click', () => mostrarLista(aba.dataset.lista));
    aba.addEventListener('keydown', (e) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!passo) return;
      e.preventDefault();
      const alvo = DOM.abas[(i + passo + DOM.abas.length) % DOM.abas.length];
      mostrarLista(alvo.dataset.lista);
      alvo.focus();
    });
  });
  DOM.btnLimparHistorico.addEventListener('click', () => {
    Storage.limparHistorico();
    mostrarLista('historico');
    DOM.abas.find((a) => a.dataset.lista === 'historico').focus();
    exibirToast('Histórico limpo');
  });

  DOM.inputBuscaCidade.addEventListener('input', aoDigitar);
  DOM.inputBuscaCidade.addEventListener('keydown', navegarNaBusca);

  DOM.btnFavoritar.addEventListener('click', () => {
    if (!Estado.cidadeAtual) return;
    const { favoritado } = Storage.alternarFavorito(Estado.cidadeAtual);
    exibirToast(favoritado ? `${Estado.cidadeAtual.nome} foi para os salvos` : `${Estado.cidadeAtual.nome} saiu dos salvos`);
    renderizarDadosClima();
  });

  DOM.btnAtualizarTempo.addEventListener('click', async () => {
    if (Estado.cidadeAtual && (await carregarClima(Estado.cidadeAtual))) exibirToast(`Atualizado às ${Estado.atualizadoEm}`);
  });

  DOM.btnCompartilhar.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      exibirToast('Link copiado');
    } catch {
      exibirToast(`Copie o link: ${window.location.href}`);
    }
  });

  // Simulador e detalhes
  DOM.selectSimulador.addEventListener('change', (e) => simularClima(e.target.value));
  DOM.btnTempoReal.addEventListener('click', () => voltarAoTempoReal());
  DOM.btnSelect.addEventListener('click', () => {
    window.scrollTo({ top: DOM.cena.offsetTop + window.innerHeight * 0.75 });
    DOM.selectSimulador.focus({ preventScroll: true });
  });
  DOM.btnPressStart.addEventListener('click', () => abrirModalDetalhes());
  DOM.btnCenaDetalhes.addEventListener('click', () => abrirModalDetalhes());

  // Painéis: botão Fechar e clique fora
  [DOM.painelCidade, DOM.modalDetalhes].forEach((d) => {
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-fechar]')) d.close(); });
  });

  // Enter sem nada em foco abre os detalhes, como o START do console
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.target === document.body || e.target === document.documentElement) && !DOM.painelCidade.open) {
      e.preventDefault();
      abrirModalDetalhes();
    }
  });
}

/* ==========================================================================
   AVISO RÁPIDO
   ========================================================================== */
let timerToast = null;
function exibirToast(mensagem, duracao = 2600) {
  DOM.toastTexto.textContent = mensagem;
  DOM.toastNotificacao.classList.add('visivel');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => DOM.toastNotificacao.classList.remove('visivel'), duracao);
}
