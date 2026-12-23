/* 8B Wheater: GERADO por scripts/gerar-bundle.mjs. Edite os módulos em js/, não este arquivo. */
(function () {
'use strict';

/**
 * 8B Wheater — Gerenciador de Armazenamento Local (localStorage)
 * 
 * Armazena:
 *   - Localização definida do usuário (obrigatória na 1ª visita)
 *   - Cidades favoritas
 *   - Histórico de buscas recentes
 *   - Última leitura real do tempo, para quando faltar conexão
 */

const STORAGE_KEYS = {
  CIDADE_USUARIO: '8b_wheater_user_city',
  FAVORITOS: '8b_wheater_favorites',
  HISTORICO: '8b_wheater_history',
  LEITURA: '8b_wheater_last_reading'
};

const Storage = {
  /**
   * Verifica se o usuário já definiu sua localização anteriormente
   */
  temLocalizacaoDefinida() {
    try {
      const salva = localStorage.getItem(STORAGE_KEYS.CIDADE_USUARIO);
      if (!salva) return false;
      const parsed = JSON.parse(salva);
      return Boolean(parsed && (parsed.nome || parsed.lat !== undefined));
    } catch {
      return false;
    }
  },

  /**
   * Salva a localização principal do usuário
   */
  salvarLocalizacaoUsuario(cidade) {
    if (!cidade) return;
    try {
      localStorage.setItem(STORAGE_KEYS.CIDADE_USUARIO, JSON.stringify(cidade));
      this.adicionarHistorico(cidade);
    } catch (e) {
      console.warn('Erro ao salvar localização do usuário:', e);
    }
  },

  /**
   * Obtém a localização salva do usuário (ou null se for primeira visita)
   */
  obterLocalizacaoUsuario() {
    try {
      const salva = localStorage.getItem(STORAGE_KEYS.CIDADE_USUARIO);
      if (salva) return JSON.parse(salva);
    } catch (e) {
      console.warn('Erro ao ler localização salva:', e);
    }
    return null;
  },

  /**
   * Favoritos
   */
  obterFavoritos() {
    try {
      const favs = localStorage.getItem(STORAGE_KEYS.FAVORITOS);
      if (favs) return JSON.parse(favs);
    } catch (e) {
      console.warn('Erro ao ler favoritos:', e);
    }
    return [];
  },

  alternarFavorito(cidade) {
    if (!cidade) return { favoritado: false, lista: [] };
    const favs = this.obterFavoritos();
    const indice = favs.findIndex(c =>
      c.nome.toLowerCase() === cidade.nome.toLowerCase() &&
      (c.pais || '').toLowerCase() === (cidade.pais || '').toLowerCase()
    );

    let favoritado = false;
    if (indice >= 0) {
      favs.splice(indice, 1);
      favoritado = false;
    } else {
      favs.unshift(cidade);
      favoritado = true;
    }

    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITOS, JSON.stringify(favs));
    } catch (e) {
      console.warn('Erro ao salvar favoritos:', e);
    }

    return { favoritado, lista: favs };
  },

  isFavorito(cidade) {
    if (!cidade) return false;
    const favs = this.obterFavoritos();
    return favs.some(c =>
      c.nome.toLowerCase() === cidade.nome.toLowerCase() &&
      (c.pais || '').toLowerCase() === (cidade.pais || '').toLowerCase()
    );
  },

  removerFavorito(nome, pais) {
    let favs = this.obterFavoritos();
    favs = favs.filter(c => !(c.nome === nome && c.pais === pais));
    try {
      localStorage.setItem(STORAGE_KEYS.FAVORITOS, JSON.stringify(favs));
    } catch (e) {
      console.warn('Erro ao salvar favoritos:', e);
    }
    return favs;
  },

  /**
   * Histórico de cidades acessadas
   */
  adicionarHistorico(cidade) {
    if (!cidade || !cidade.nome) return;
    try {
      let hist = this.obterHistorico();
      hist = hist.filter(c => !(c.nome.toLowerCase() === cidade.nome.toLowerCase() && (c.pais || '').toLowerCase() === (cidade.pais || '').toLowerCase()));
      hist.unshift(cidade);
      if (hist.length > 8) hist = hist.slice(0, 8);
      localStorage.setItem(STORAGE_KEYS.HISTORICO, JSON.stringify(hist));
    } catch (e) {
      console.warn('Erro ao salvar histórico:', e);
    }
  },

  obterHistorico() {
    try {
      const hist = localStorage.getItem(STORAGE_KEYS.HISTORICO);
      if (hist) return JSON.parse(hist);
    } catch (e) {
      console.warn('Erro ao ler histórico:', e);
    }
    return [];
  },

  limparHistorico() {
    try {
      localStorage.removeItem(STORAGE_KEYS.HISTORICO);
    } catch (e) {
      console.warn('Erro ao limpar histórico:', e);
    }
  },

  /**
   * Última leitura real do tempo. Só volta se for do mesmo lugar e tiver menos de 3 horas.
   */
  salvarLeitura(cidade, dados) {
    try {
      localStorage.setItem(STORAGE_KEYS.LEITURA, JSON.stringify({ lat: cidade.lat, lon: cidade.lon, dados }));
    } catch (e) {
      console.warn('Erro ao salvar a última leitura:', e);
    }
  },

  obterLeitura(cidade) {
    try {
      const salva = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEITURA));
      if (salva && salva.lat === cidade.lat && salva.lon === cidade.lon && Date.now() - salva.dados.lidoEm < 3 * 3600000) return salva.dados;
    } catch (e) {
      console.warn('Erro ao ler a última leitura:', e);
    }
    return null;
  }
};

/**
 * 8B Wheater — Mapeador de Clima, Cenas e Efeitos (Pixel Art)
 * ------------------------------------------------------------
 * Traduz os códigos meteorológicos WMO da Open-Meteo para:
 *   - Nomes em Português
 *   - Cenas SVG específicas de Dia e Noite
 *   - Ícones SVG 16x16 pixel-art
 *   - Camadas de efeitos CSS (Chuva, Neve, Névoa, Raios)
 */

const WeatherInterpreter = {
  /**
   * Converte código WMO e contexto temporal/atmosférico em informações completas de clima
   * @param {number} codigoWmo Código WMO ou condição equivalente
   * @param {number|boolean} isDay 1 para dia, 0 para noite
   * @param {object} contexto { porDoSol: 'HH:MM', precipitacaoMm: number, horaAtual: Date, forcarEntardecer: boolean }
   */
  interpretar(codigoWmo, isDay = 1, contexto = {}) {
    // 1. Tratamento de Horários e Detecção de Crepúsculo / Pôr do Sol
    const agora = contexto.horaAtual || new Date();
    const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

    const horaParaMinutos = (horaStr) => {
      if (!horaStr || typeof horaStr !== 'string') return null;
      const partes = horaStr.split(':');
      if (partes.length < 2) return null;
      const h = parseInt(partes[0], 10);
      const m = parseInt(partes[1], 10);
      return (isNaN(h) || isNaN(m)) ? null : h * 60 + m;
    };

    const minutosPorDoSol = horaParaMinutos(contexto.porDoSol);

    // Janela do Pôr do Sol: começa 25 minutos antes do ocaso e se estende por até 20 minutos após (crepúsculo vespertino)
    // Com nevoeiro não se vê o pôr do sol
    const ehNevoeiro = [45, 48].includes(codigoWmo);
    const ehJanelaPorDoSol = Boolean(
      contexto.forcarEntardecer ||
      codigoWmo === 800 ||
      (minutosPorDoSol !== null && !ehNevoeiro &&
       minutosAgora >= (minutosPorDoSol - 25) &&
       minutosAgora <= (minutosPorDoSol + 20))
    );

    // A fonte já diz se é dia no lugar consultado
    const dia = Boolean(isDay);

    // 2. Avaliação de Chuva (Leve vs Normal/Forte)
    // Valores de 0.0 a 0.2 mm representam traços imperceptíveis no solo (onde o céu fica apenas Nublado).
    // Chuva ativa exige precipitação mensurável (> 0.2 mm) ou códigos fortes (63, 65, 67, 80+)
    const precipitacaoMm = typeof contexto.precipitacaoMm === 'number' ? contexto.precipitacaoMm : 0;
    const temNeve = [71, 73, 75, 77, 85, 86].includes(codigoWmo);
    const temChuvaAtiva = !temNeve && ((precipitacaoMm > 0.2) || ([63, 65, 67, 80, 81, 82].includes(codigoWmo) && precipitacaoMm > 0.1));
    const ehChuvaLeve = temChuvaAtiva && (precipitacaoMm <= 2.0 || [51, 53, 55, 56, 57, 61, 66].includes(codigoWmo));
    const ehChuvaNormalOuForte = temChuvaAtiva && (precipitacaoMm > 2.0 || [63, 65, 67, 80, 81, 82].includes(codigoWmo));
    const temChuva = ehChuvaLeve || ehChuvaNormalOuForte;
    const temTempestade = [95, 96, 99].includes(codigoWmo);

    // 3. Caso especial prioritário: Pôr do Sol / Entardecer com Adaptação Dinâmica de Efeitos
    if (ehJanelaPorDoSol) {
      if (temTempestade) {
        return {
          nome: 'Tempestade no Pôr do Sol',
          descricao: 'Crepúsculo dramático cortado por relâmpagos e trovões',
          cena: 'entardecer',
          icone: 'tempestade',
          efeitos: { chuva: true, chuvaFraca: false, chuvaForte: true, neve: false, nevoa: false, tempestade: true }
        };
      }

      if (temChuva) {
        if (ehChuvaLeve) {
          return {
            nome: 'Pôr do Sol com Chuva Fraca',
            descricao: 'Chuvisco e gotas suaves refletindo o crepúsculo dourado',
            cena: 'entardecer',
            icone: 'sol-chuva',
            efeitos: { chuva: false, chuvaFraca: true, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
          };
        } else {
          return {
            nome: 'Pôr do Sol com Chuva',
            descricao: 'Pancadas de chuva contínua durante o horizonte poente',
            cena: 'entardecer',
            icone: 'chuva',
            efeitos: { chuva: true, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
          };
        }
      }

      if (temNeve) {
        return {
          nome: 'Neve no Pôr do Sol',
          descricao: 'Flocos brancos sob as cores quentes do entardecer',
          cena: 'entardecer',
          icone: 'neve',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: true, nevoa: false, tempestade: false }
        };
      }

      if (codigoWmo === 3 || (!temChuvaAtiva && [51, 53, 55, 56, 57, 61, 66].includes(codigoWmo))) {
        return {
          nome: 'Entardecer Encoberto',
          descricao: 'Manto de nuvens densas coloridas pelo sol poente',
          cena: 'entardecer',
          icone: 'nublado',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };
      }

      return {
        nome: 'Pôr do Sol',
        descricao: 'Entardecer dourado e crepúsculo no horizonte',
        cena: 'entardecer',
        icone: 'sol',
        efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
      };
    }

    // 4. Mapeamento padrão WMO (fora da janela de pôr do sol)
    switch (codigoWmo) {
      // Pôr do Sol forçado via código 800
      case 800:
        return {
          nome: 'Pôr do Sol',
          descricao: 'Entardecer dourado e crepúsculo no horizonte',
          cena: 'entardecer',
          icone: 'sol',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };

      // Céu Limpo
      case 0:
        return {
          nome: dia ? 'Ensolarado' : 'Céu Limpo',
          descricao: dia ? 'Dia de sol brilhante' : 'Noite estrelada e límpida',
          cena: dia ? 'dia-limpo' : 'noite-limpa',
          icone: dia ? 'sol' : 'lua',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };

      // Principalmente claro / Parcialmente nublado
      case 1:
      case 2:
        return {
          nome: 'Parcialmente Nublado',
          descricao: dia ? 'Sol entre nuvens pixeladas' : 'Lua entre nuvens na noite',
          cena: dia ? 'dia-parcial' : 'noite-parcial',
          icone: dia ? 'sol-nuvem' : 'lua-nuvem',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };

      // Encoberto / Nublado
      case 3:
        return {
          nome: 'Nublado',
          descricao: 'Manto de nuvens densas',
          cena: dia ? 'dia-nublado' : 'noite-nublada',
          icone: 'nublado',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };

      // Nevoeiro e Névoa
      case 45:
      case 48:
        return {
          nome: 'Nevoeiro',
          descricao: 'Visibilidade baixa com névoa densa',
          cena: dia ? 'dia-nevoa' : 'noite-nevoa',
          icone: 'nevoa',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };

      // Chuvisco e Chuva Leve / Chuva Fraca
      case 51:
      case 53:
      case 55:
      case 56:
      case 57:
      case 61:
      case 66:
        if (!temChuvaAtiva) {
          return {
            nome: 'Nublado',
            descricao: 'Céu encoberto com alta umidade',
            cena: dia ? 'dia-nublado' : 'noite-nublada',
            icone: 'nublado',
            efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
          };
        }
        return {
          nome: 'Chuva Fraca',
          descricao: 'Gotas suaves e chuvisco refrescante',
          cena: dia ? 'dia-chuva' : 'noite-chuva',
          icone: dia ? 'sol-chuva' : 'lua-chuva',
          efeitos: { chuva: false, chuvaFraca: true, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };

      // Chuva Moderada a Forte
      case 63:
      case 65:
      case 67:
      case 80:
      case 81:
      case 82:
        if (!temChuvaAtiva) {
          return {
            nome: 'Nublado',
            descricao: 'Céu encoberto e denso',
            cena: dia ? 'dia-nublado' : 'noite-nublada',
            icone: 'nublado',
            efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
          };
        }
        return {
          nome: ehChuvaNormalOuForte ? 'Chuvoso' : 'Chuva Fraca',
          descricao: 'Pancadas de chuva contínua',
          cena: dia ? 'dia-chuva' : 'noite-chuva',
          icone: 'chuva',
          efeitos: { chuva: ehChuvaNormalOuForte, chuvaFraca: !ehChuvaNormalOuForte, chuvaForte: ehChuvaNormalOuForte, neve: false, nevoa: false, tempestade: false }
        };

      // Neve
      case 71:
      case 73:
      case 75:
      case 77:
      case 85:
      case 86:
        return {
          nome: 'Neve',
          descricao: 'Flocos brancos caindo sobre os telhados',
          cena: dia ? 'dia-neve' : 'noite-neve',
          icone: 'neve',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: true, nevoa: false, tempestade: false }
        };

      // Tempestade e Trovoadas
      case 95:
      case 96:
      case 99:
        return {
          nome: 'Tempestade',
          descricao: 'Relâmpagos e trovões estrondosos',
          cena: dia ? 'dia-tempestade' : 'noite-tempestade',
          icone: 'tempestade',
          efeitos: { chuva: true, chuvaFraca: false, chuvaForte: true, neve: false, nevoa: false, tempestade: true }
        };

      default:
        if (temChuva) {
          return {
            nome: ehChuvaLeve ? 'Chuva Fraca' : 'Chuvoso',
            descricao: ehChuvaLeve ? 'Gotas suaves de chuva' : 'Pancadas de chuva',
            cena: dia ? 'dia-chuva' : 'noite-chuva',
            icone: 'chuva',
            efeitos: { chuva: !ehChuvaLeve, chuvaFraca: ehChuvaLeve, chuvaForte: !ehChuvaLeve, neve: false, nevoa: false, tempestade: false }
          };
        }
        return {
          nome: dia ? 'Ensolarado' : 'Noite Limpa',
          descricao: 'Tempo estável',
          cena: dia ? 'dia-limpo' : 'noite-limpa',
          icone: dia ? 'sol' : 'lua',
          efeitos: { chuva: false, chuvaFraca: false, chuvaForte: false, neve: false, nevoa: false, tempestade: false }
        };
    }
  },

  /**
   * Formata temperatura em graus Celsius
   */
  formatarTemp(celsius) {
    if (celsius === null || celsius === undefined) return '--';
    return `${Math.round(celsius)}°C`;
  },

  /**
   * Converte data ISO (YYYY-MM-DD) para dia da semana abreviado em PT-BR
   */
  obterDiaSemana(dataIso) {
    if (!dataIso) return '';
    const partes = dataIso.split('-');
    const data = new Date(partes[0], partes[1] - 1, partes[2]);
    const dias = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
    return dias[data.getDay()] || '';
  }
};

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

const WeatherAPI = {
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
function codigoDoCeu(baixa, media, alta) {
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

function juntarTemperaturas(principal, apoio) {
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

/**
 * 8B Wheater — Textos do clima
 * ----------------------------
 * Funções puras que transformam os números da previsão em texto.
 * Não tocam na página; os testes ficam em testes/resumo.test.mjs.
 */

const FRASES = {
  'Ensolarado': 'sol',
  'Céu Limpo': 'céu limpo',
  'Noite Limpa': 'céu limpo',
  'Parcialmente Nublado': 'algumas nuvens',
  'Nublado': 'céu nublado',
  'Nevoeiro': 'nevoeiro',
  'Chuva Fraca': 'chuva fraca',
  'Chuvoso': 'chuva',
  'Neve': 'neve',
  'Tempestade': 'tempestade',
  'Pôr do Sol': 'céu de pôr do sol',
  'Entardecer Encoberto': 'entardecer encoberto',
  'Pôr do Sol com Chuva Fraca': 'chuva fraca no pôr do sol',
  'Pôr do Sol com Chuva': 'chuva no pôr do sol',
  'Neve no Pôr do Sol': 'neve no pôr do sol',
  'Tempestade no Pôr do Sol': 'tempestade no pôr do sol'
};

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const Resumo = {
  graus(valor) {
    return Number.isFinite(valor) ? `${Math.round(valor)}°` : '--°';
  },

  /** Número com unidade; "--" quando a fonte não mandou a medição. */
  medida(valor, unidade) {
    return `${Number.isFinite(valor) ? valor : '--'}${unidade}`;
  },

  milimetros(valor) {
    return `${(Number(valor) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mm`;
  },

  /** Nome do lugar: "São Paulo (SP)", "Lisboa, Portugal" */
  lugar(cidade) {
    if (!cidade) return '';
    const uf = /^[A-Z]{2}$/.test(cidade.estado || '');
    if (uf) return `${cidade.nome} (${cidade.estado})`;
    return cidade.pais && cidade.pais !== cidade.nome ? `${cidade.nome}, ${cidade.pais}` : cidade.nome;
  },

  /** Divide a condição em uma ou duas linhas parecidas para a escrita à mão. */
  linhasDaCondicao(nome) {
    const texto = (nome || '').toLowerCase();
    if (texto.length <= 12) return [texto];
    const palavras = texto.split(' ');
    let melhor = [texto];
    let menor = Infinity;
    for (let i = 1; i < palavras.length; i++) {
      const par = [palavras.slice(0, i).join(' '), palavras.slice(i).join(' ')];
      const largura = Math.max(par[0].length, par[1].length);
      if (largura < menor) { menor = largura; melhor = par; }
    }
    return melhor;
  },

  /** O dia em até quatro frases curtas, só com os dados recebidos. */
  doDia({ cidade, condicao, temperatura, sensacao, hoje }) {
    const ceu = FRASES[condicao] || (condicao || '').toLowerCase();
    const linhas = [
      `${cidade} está com ${this.graus(temperatura)},`,
      !Number.isFinite(sensacao) || Math.round(sensacao) === Math.round(temperatura) ? `com ${ceu}.` : `sensação de ${this.graus(sensacao)} e ${ceu}.`
    ];
    if (hoje) {
      const temChance = Number.isFinite(hoje.chanceDeChuva);
      linhas.push(`Hoje fica entre ${this.graus(hoje.tempMin)} e ${this.graus(hoje.tempMax)}${temChance ? ',' : '.'}`);
      if (temChance) linhas.push(hoje.chanceDeChuva > 0 ? `com ${hoje.chanceDeChuva}% de chance de chuva.` : 'sem previsão de chuva.');
    }
    return linhas;
  },

  /** Faixas do índice UV da Organização Mundial da Saúde. */
  nivelUv(indice) {
    if (!Number.isFinite(indice)) return '';
    if (indice <= 2) return 'Baixo';
    if (indice <= 5) return 'Moderado';
    if (indice <= 7) return 'Alto';
    if (indice <= 10) return 'Muito alto';
    return 'Extremo';
  },

  /** "Hoje", "Amanhã" ou o dia da semana de uma data AAAA-MM-DD. */
  nomeDoDia(dataIso, posicao) {
    if (posicao === 0) return 'Hoje';
    if (posicao === 1) return 'Amanhã';
    const [a, m, d] = (dataIso || '').split('-').map(Number);
    return a ? DIAS[new Date(a, m - 1, d).getDay()] : '';
  },

  /** Relógio da cidade consultada, para comparar com o nascer e o pôr do sol de lá. */
  horaNaCidade(desvioUtcSegundos, instante = new Date()) {
    if (!Number.isFinite(desvioUtcSegundos)) return instante;
    return new Date(instante.getTime() + desvioUtcSegundos * 1000 + instante.getTimezoneOffset() * 60000);
  }
};

/**
 * 8B Wheater — Tinta líquida (WebGL) e animações ligadas à rolagem
 * -----------------------------------------------------------------
 * Adaptado de "Molten Ink Template", de Kedhareswer Naidu (licença MIT,
 * texto em LICENCAS.md): React virou JavaScript puro, o amarelo virou azul e
 * cada efeito passou a servir a uma informação do clima.
 *
 *   - Abertura: um ponto se abre na nuvem da logo, pinga, vira chuva e a chuva inunda a tela.
 *   - Topo: tinta preta segue o ponteiro; sobre as letras ela vira cromo.
 *   - Cena: o painel cresce até ocupar a tela conforme a rolagem.
 *   - Resumo: a borda azul se curva e as frases sobem uma a uma.
 *   - Previsão: uma mancha líquida revela a cor e o valor de cada cartão.
 *   - Rodapé: a mancha escorre e se espalha atrás de "Outra cidade".
 */

/* Linha do tempo da abertura, em segundos */
const TEMPO = {
  saidaAbertura: [2.7, 3.1],
  topo: 2.75,
  escrita: [3.1, 3.95],
  risco: [3.05, 4.25],
  console: [3.25, 3.85]
};
const FIM_ABERTURA = TEMPO.saidaAbertura[1];
const MAX_GOTAS = 64;

const limitar01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const trecho = (t, [a, b]) => limitar01((t - a) / (b - a));
const suaveFim = (x) => 1 - Math.pow(1 - x, 3);
const suaveAmbos = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** Ponto do risco de tinta da entrada: x em larguras do topo, y em alturas da marca. */
function pontoDoRisco(u) {
  const P = [[0.3, 0.08], [0.55, 0.42], [0.86, 0.58], [0.76, 0.96], [0.46, 0.69], [0.2, 0.58], [0.03, 0.85]];
  const s = limitar01(u) * (P.length - 1);
  const i = Math.min(P.length - 2, Math.floor(s));
  const f = s - i;
  const [p0, p1, p2, p3] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
  const curva = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
  return [curva(p0[0], p1[0], p2[0], p3[0]), curva(p0[1], p1[1], p2[1], p3[1])];
}

/** Quanto da gota ainda existe depois de `idade` segundos: fica inteira e então seca. */
function vidaDaTinta(idade, espera) {
  if (idade < espera) return 1;
  const k = (idade - espera) / 0.3;
  return k >= 1 ? 0 : 1 - k * k;
}

/* ---------- shaders ---------- */
const VERTICE = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const FRAG_TINTA = `
precision highp float;
uniform vec2 uRes;uniform float uEsc;uniform vec3 uPts[${MAX_GOTAS}];uniform int uN;uniform float uTempo;
uniform vec3 uCor;uniform int uModo;uniform sampler2D uTex;uniform float uTemTex;
float campo(vec2 q){float f=0.;for(int i=0;i<${MAX_GOTAS};i++){if(i>=uN)break;vec3 b=uPts[i];vec2 d=q-b.xy;
  float k=clamp(1.-dot(d,d)/(4.*b.z*b.z+.001),0.,1.);f+=2.37*k*k*k;}return f;}
void main(){
  vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uEsc;
  float f=campo(q);
  float w=fwidth(f)*1.2+.02;
  float a=smoothstep(1.-w,1.+w,f);
  if(a<=0.){gl_FragColor=vec4(0.);return;}
  vec4 tex=uTemTex>.5?texture2D(uTex,gl_FragCoord.xy/uRes):vec4(0.);
  vec3 cor;
  if(uModo==1){
    // revela os cartões, com uma sombra na borda de baixo
    float fs=campo(q+vec2(26.,-30.));
    cor=mix(tex.rgb,vec3(.05),(1.-smoothstep(1.,1.6,fs))*.92);
  }else{
    // tinta lisa; onde cruza o texto, vira cromo furta-cor
    vec3 furta=.55+.45*cos(6.2832*(f*.22+q.x*.0016-q.y*.001+uTempo*.12+vec3(0.,.33,.67)));
    float borda=1.-smoothstep(1.,2.4,f);
    cor=mix(uCor,mix(vec3(.97,.97,.95),furta,.18+.82*borda),tex.r);
  }
  gl_FragColor=vec4(cor*a,a);
}`;

// Abertura: um ponto se divide nas seis bolas da nuvem da logo e solta os três pingos
// (mesmo desenho do <svg> em .nome, no index.html, na escala L); depois um campo de
// pontos cresce do centro, derrete em listras de chuva a 45 graus e inunda a tela de azul.
const FRAG_ABERTURA = `
precision highp float;
uniform vec2 uRes;uniform float uEsc;uniform float uT;uniform vec3 uAzul;
float juntar(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float l1(float x){return clamp(x,0.,1.);}
float tr(float t,float a,float b){return l1((t-a)/(b-a));}
float sf(float x){return 1.-pow(1.-x,3.);}
const float L=3.6;
float pingo(vec2 q,float x,float cai){return length(q-vec2(x,.7+8.*cai)*L)-2.*L*cai;}
float logo(vec2 q,float t){
  float nasce=sf(tr(t,0.,.25));float abre=sf(tr(t,.25,.75));
  float r=mix(9.*nasce,3.4*L,abre);float k=40.*abre*(1.-abre)+.01;vec2 s=vec2(L)*abre;
  float d=length(q-vec2(-4.,-7.3)*s)-r;
  d=juntar(d,length(q-vec2(4.,-7.3)*s)-r,k);
  d=juntar(d,length(q-vec2(-12.,.7)*s)-r,k);
  d=juntar(d,length(q-vec2(-4.,.7)*s)-r,k);
  d=juntar(d,length(q-vec2(4.,.7)*s)-r,k);
  d=juntar(d,length(q-vec2(12.,.7)*s)-r,k);
  d=min(d,pingo(q,-8.,sf(tr(t,.6,.88))));
  d=min(d,pingo(q,0.,sf(tr(t,.68,.96))));
  d=min(d,pingo(q,8.,sf(tr(t,.76,1.04))));
  return d;}
float chuva(vec2 q,float t,float maxD){
  float g=34.;mat2 R=mat2(.7071,-.7071,.7071,.7071);vec2 p=R*q;vec2 cel=floor(p/g);float d=1e5;
  float frente=sf(tr(t,1.2,2.25))*maxD*1.15;float inunda=tr(t,1.95,2.45);
  for(int j=-1;j<=1;j++){float dr=1e5;
    for(int i=-1;i<=1;i++){
      vec2 c=(cel+vec2(float(i),float(j))+.5)*g;float D=length(c*R);
      float on=l1((frente-D)/(maxD*.12));
      float miolo=l1(1.-D/(maxD*.6))*l1((t-1.4)/.55);
      float r=g*(.13*on+.27*miolo*on)+g*1.2*inunda*inunda;
      if(on<=0.)continue;
      dr=juntar(dr,length(p-c)-r,g*.55*miolo+g*.9*inunda+.01);
    }
    d=juntar(d,dr,g*.9*inunda+.01);
  }
  return d;}
void main(){
  vec2 q=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uEsc-uRes/uEsc*.5;
  float maxD=length(uRes/uEsc)*.5;
  vec3 noite=mix(vec3(.012,.03,.09),vec3(.04,.11,.3),l1(.5-q.y/(uRes.y/uEsc)+.2));
  vec3 cor=noite;
  float mA=(1.-smoothstep(-.8,.8,logo(q,uT)))*(1.-tr(uT,1.4,1.7));
  cor=mix(cor,mix(vec3(1.),uAzul,tr(uT,1.1,1.35)),mA);
  float tc=uT-.35; // a chuva espera a logo ficar inteira por um instante
  float fa=1.-smoothstep(-.8,.8,chuva(q,tc,maxD));
  float fr=1.-smoothstep(-.8,.8,chuva(q+vec2(1.6,0.),tc,maxD));
  float fb=1.-smoothstep(-.8,.8,chuva(q-vec2(1.6,0.),tc,maxD));
  vec3 gota=mix(vec3(1.),uAzul,tr(tc,1.8,2.3));
  gl_FragColor=vec4(mix(cor.r,gota.r,fr),mix(cor.g,gota.g,fa),mix(cor.b,gota.b,fb),1.);
}`;

/* ---------- WebGL ---------- */
function criarGl(canvas, frag) {
  // sem WebGL (ou se o contexto se perder) a camada some e a página continua completa
  const desligar = () => { canvas.style.display = 'none'; return null; };
  if (!canvas) return null;
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl || gl.isContextLost()) return desligar();
  gl.getExtension('OES_standard_derivatives');
  const compilar = (tipo, fonte) => {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fonte);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = compilar(gl.VERTEX_SHADER, VERTICE);
  const fs = compilar(gl.FRAGMENT_SHADER, '#extension GL_OES_standard_derivatives : enable\n' + frag);
  if (!vs || !fs) return desligar();
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return desligar();
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const local = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(local);
  gl.vertexAttribPointer(local, 2, gl.FLOAT, false, 0, 0);
  const cache = {};
  const g = { gl, canvas, tex: null, escala: 1, limpo: true, vivo: true, u: (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(prog, n))) };
  canvas.addEventListener('webglcontextlost', () => { g.vivo = false; desligar(); });
  return g;
}

function enviarTextura(g, origem) {
  const { gl } = g;
  if (!g.tex) g.tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, g.tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, origem);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
}

const pontos = new Float32Array(MAX_GOTAS * 3);
function desenharGotas(g, gotas, modo, cor, tempo) {
  if (!g || !g.vivo) return;
  const { gl, canvas, escala } = g;
  const n = Math.min(MAX_GOTAS, gotas.length);
  if (!n && g.limpo) return;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.disable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  g.limpo = !n;
  if (!n) return;

  // só recalcula os pixels em volta das gotas: o resto do canvas fica vazio
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  pontos.fill(0);
  for (let i = 0; i < n; i++) {
    const b = gotas[i];
    pontos[i * 3] = b.x; pontos[i * 3 + 1] = b.y; pontos[i * 3 + 2] = b.r;
    x0 = Math.min(x0, b.x - b.r * 2); x1 = Math.max(x1, b.x + b.r * 2);
    y0 = Math.min(y0, b.y - b.r * 2); y1 = Math.max(y1, b.y + b.r * 2);
  }
  const L = canvas.width, A = canvas.height;
  const cx = Math.max(0, Math.floor(x0 * escala)), cw = Math.min(L, Math.ceil(x1 * escala)) - cx;
  const topo = Math.max(0, Math.floor(y0 * escala)), ch = Math.min(A, Math.ceil(y1 * escala)) - topo;
  if (cw <= 0 || ch <= 0) return;
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(cx, A - topo - ch, cw, ch);

  gl.uniform2f(g.u('uRes'), L, A);
  gl.uniform1f(g.u('uEsc'), escala);
  gl.uniform3fv(g.u('uPts'), pontos);
  gl.uniform1i(g.u('uN'), n);
  gl.uniform1f(g.u('uTempo'), tempo % 1000);
  gl.uniform3f(g.u('uCor'), cor[0], cor[1], cor[2]);
  gl.uniform1i(g.u('uModo'), modo);
  gl.uniform1f(g.u('uTemTex'), g.tex ? 1 : 0);
  if (g.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.tex); gl.uniform1i(g.u('uTex'), 0); }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Pinta o texto de um elemento, em branco, na mesma posição em que ele está na tela. */
function pintarTexto(ctx, el, origem, escala) {
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  ctx.save();
  ctx.scale(escala, escala);
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${parseFloat(cs.letterSpacing) || 0}px`;
  const m = ctx.measureText('Hg');
  const sobe = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8;
  const desce = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.2;
  const texto = cs.textTransform === 'uppercase' ? el.textContent.toUpperCase() : el.textContent;
  ctx.fillText(texto, r.left - origem.left + parseFloat(cs.paddingLeft), r.top - origem.top + (r.height - sobe - desce) / 2 + sobe);
  ctx.restore();
}

const hexParaRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

function iniciarTinta() {
  const $ = (id) => document.getElementById(id);
  const el = {
    topo: $('inicio'), tintaTopo: $('tintaTopo'), abertura: $('abertura'), console: $('console'), numero: $('hudValorTemp'), escrita: $('hudNomeCondicao'), marca: $('marca'),
    cena: $('cena'), cartaoCena: $('cartaoCena'), fundoCena: $('viewportClima').querySelector('canvas'), resumo: $('resumo'), borda: $('bordaResumo'),
    previsao: $('previsao'), rodape: $('rodape'), assinatura: $('assinaturaTexto')
  };
  const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const estilo = getComputedStyle(document.documentElement);
  const AZUL = estilo.getPropertyValue('--azul').trim();
  const AZUL_GL = hexParaRgb(AZUL);
  const PRETO_GL = hexParaRgb(estilo.getPropertyValue('--preto').trim());
  const agora = () => performance.now() / 1000;

  /* ---------- relógio da abertura: começa com imagem e fontes prontas (4 s no máximo) ---------- */
  let t0 = -1;
  const relogio = () => (parado ? 99 : t0 < 0 ? 0 : agora() - t0);
  const imagem = el.console.querySelector('.console-corpo');
  const imagemPronta = imagem.complete ? Promise.resolve() : new Promise((r) => { imagem.onload = imagem.onerror = r; });
  Promise.race([Promise.all([imagemPronta, document.fonts?.ready]), new Promise((r) => setTimeout(r, 4000))]).then(() => { t0 = agora(); arrumar(); });

  const glAbertura = parado ? null : criarGl($('tintaAbertura'), FRAG_ABERTURA);
  if (!glAbertura) el.abertura.hidden = true;
  const glTopo = criarGl($('tintaTopo'), FRAG_TINTA);
  const glPrevisao = criarGl($('tintaPrevisao'), FRAG_TINTA);
  const glRodape = criarGl($('tintaRodape'), FRAG_TINTA);

  /* ---------- medidas, máscaras e cartões ---------- */
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const dimensionar = (g, caixa) => {
    const r = caixa.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (g) {
      // teto de 5 milhões de pixels por camada, para não pesar em telas grandes
      g.escala = Math.min(dpr, Math.sqrt(5e6 / (w * h)), 4096 / Math.max(w, h));
      const L = Math.round(w * g.escala), A = Math.round(h * g.escala);
      if (g.canvas.width !== L || g.canvas.height !== A) { g.canvas.width = L; g.canvas.height = A; g.limpo = true; }
    }
    return { w, h };
  };
  const mascara = (g, caixa, elementos) => {
    if (!g) return;
    const c = document.createElement('canvas');
    c.width = g.canvas.width; c.height = g.canvas.height;
    const x = c.getContext('2d');
    const o = caixa.getBoundingClientRect();
    elementos.forEach((e) => pintarTexto(x, e, o, g.escala));
    enviarTextura(g, c);
  };
  const CORES = ['#ff4b3a', '#9ff27a', '#ff6a1a', '#c9a7ff', '#ffffff', '#ffc2a1', '#ff8fd0', '#3fe0c5', '#ffb000', '#ffffff', '#ff4b3a', '#9ff27a'];
  const pintarCartoes = () => {
    if (!glPrevisao) return;
    const c = document.createElement('canvas');
    c.width = glPrevisao.canvas.width; c.height = glPrevisao.canvas.height;
    const x = c.getContext('2d');
    const o = el.previsao.getBoundingClientRect();
    x.scale(glPrevisao.escala, glPrevisao.escala);
    x.fillStyle = AZUL;
    x.fillRect(0, 0, o.width, o.height);
    el.previsao.querySelectorAll('.cartao').forEach((cartao, i) => {
      const r = cartao.getBoundingClientRect();
      const esq = r.left - o.left, topo = r.top - o.top;
      x.fillStyle = CORES[i % CORES.length];
      x.fillRect(esq, topo, r.width + 1, r.height + 1);
      x.save();
      x.beginPath(); x.rect(esq, topo, r.width, r.height); x.clip();
      x.fillStyle = CORES[(i + 4) % CORES.length] === CORES[i % CORES.length] ? '#0d0d0d' : CORES[(i + 4) % CORES.length];
      x.font = `800 ${Math.round(r.width * 0.34)}px "Inter Tight", system-ui, sans-serif`;
      x.textBaseline = 'middle';
      if ('letterSpacing' in x) x.letterSpacing = `${-r.width * 0.018}px`;
      x.fillText(cartao.dataset.valor || '', esq - r.width * 0.03, topo + r.height * 0.42);
      x.restore();
    });
    enviarTextura(glPrevisao, c);
  };

  let caixaTopo = { w: 1, h: 1 }, caixaNum = { top: 1, h: 1, dir: 1, w: 1 }, caixaMarca = { top: 1, h: 1 }, caixaPrev = { w: 1, h: 1 }, caixaRod = { w: 1, h: 1 };
  const linhasEscritas = () => [...el.escrita.querySelectorAll('.linha')];
  function arrumar() {
    ajustarMarca();
    caixaTopo = dimensionar(glTopo, el.tintaTopo); // passa do topo e cobre o vão azul até o painel do cenário
    const topo = el.topo.getBoundingClientRect().top;
    const rn = el.numero.getBoundingClientRect(), rm = el.marca.getBoundingClientRect();
    caixaNum = { top: rn.top - topo, h: Math.max(1, rn.height), dir: rn.right, w: rn.width };
    caixaMarca = { top: rm.top - topo, h: Math.max(1, rm.height) };
    if (glAbertura) dimensionar(glAbertura, el.abertura);
    caixaPrev = dimensionar(glPrevisao, el.previsao);
    caixaRod = dimensionar(glRodape, el.rodape);
    mascara(glTopo, el.topo, [el.numero, ...linhasEscritas()]);
    mascara(glRodape, el.rodape, [el.assinatura]);
    pintarCartoes();
  }

  /** Escolhe o maior tamanho em que a condição escrita à mão cabe ao lado (ou abaixo) do número. */
  function ajustarMarca() {
    const linhas = linhasEscritas();
    if (!linhas.length) return;
    const m = el.marca;
    m.style.removeProperty('--escrita');
    const base = parseFloat(getComputedStyle(el.escrita).fontSize);
    const empilhada = getComputedStyle(m).flexDirection === 'column';
    const livre = m.parentElement.clientWidth - (empilhada ? 0 : el.numero.getBoundingClientRect().width + base * 0.12);
    const maior = Math.max(...linhas.map((l) => l.scrollWidth - parseFloat(getComputedStyle(l).paddingLeft) * 1.2));
    const teto = linhas.length > 1 ? base * (empilhada ? 0.74 : 0.6) : base;
    m.style.setProperty('--escrita', `${Math.min(teto, (base * livre) / maior).toFixed(1)}px`);
  }

  arrumar();
  let pedido = 0;
  const agendarArrumacao = () => { cancelAnimationFrame(pedido); pedido = requestAnimationFrame(arrumar); };
  new ResizeObserver(agendarArrumacao).observe(document.body);

  /* ---------- ponteiro e rastros ---------- */
  let px = -1e4, py = -1e4, ultX = -1e4, ultY = -1e4;
  window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { passive: true });
  const rastroTopo = [], rastroRod = [];
  const soltar = (rastro, x, y, r, espera, nasceu = agora()) => { rastro.push({ x, y, r, nasceu, espera }); if (rastro.length > 50) rastro.shift(); };
  const seguir = (rastro, caixa, r, raio, passo, espera) => {
    const lx = px - r.left, ly = py - r.top;
    if (!(lx > 0 && ly > 0 && lx < caixa.w && ly < caixa.h)) return;
    const d = Math.hypot(px - ultX, py - ultY);
    if (d <= 14) return;
    const novo = ultX < -1e3;
    const passos = novo ? 1 : Math.min(6, Math.ceil(d / passo));
    for (let s = 1; s <= passos; s++) {
      const f = 1 - s / passos;
      soltar(rastro, novo ? lx : lx - (px - ultX) * f, novo ? ly : ly - (py - ultY) * f, raio(Math.min(1, d / 60)), espera);
    }
    ultX = px; ultY = py;
  };
  // Uma gota alcança no máximo 2 raios (ver campo() no shader). Perto do fim do canvas ela
  // afina até caber, para a tinta nunca aparecer cortada em linha reta.
  const afinar = (raio, distancia) => Math.min(raio, Math.max(0, distancia * 0.5));
  const colher = (rastro, tn, queda, vagas, saida) => {
    for (let i = rastro.length - 1; i >= 0; i--) {
      const b = rastro[i], k = vidaDaTinta(tn - b.nasceu, b.espera);
      if (k <= 0) { rastro.splice(i, 1); continue; }
      if (rastro.length - i <= vagas) saida.push({ x: b.x, y: b.y + (1 - k) * queda, r: b.r * Math.sqrt(k) });
    }
  };

  /* ---------- estado das animações do clima ---------- */
  let inicioEscrita = null, inicioRisco = null, riscoU = 1, sopro = 1;
  const corrente = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }));
  let correnteIniciada = false, passeio = 0, anterior = agora();
  const visivel = (r) => r.bottom > -50 && r.top < window.innerHeight + 50;
  const frases = () => el.resumo.querySelectorAll('[data-frase]');

  function quadro() {
    requestAnimationFrame(quadro);
    const t = relogio(), tn = agora(), vh = window.innerHeight;
    // quadros de 60 Hz desde a última volta: a tinta anda igual em telas de 60 e de 144 Hz
    const passos60 = Math.min(3, (tn - anterior) * 60);
    anterior = tn;

    // abertura
    if (glAbertura && !el.abertura.hidden) {
      if (t < FIM_ABERTURA + 0.05 && glAbertura.vivo) {
        const { gl, canvas } = glAbertura;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(glAbertura.u('uRes'), canvas.width, canvas.height);
        gl.uniform1f(glAbertura.u('uEsc'), glAbertura.escala);
        gl.uniform1f(glAbertura.u('uT'), t);
        gl.uniform3f(glAbertura.u('uAzul'), ...AZUL_GL);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        el.abertura.style.opacity = String(1 - suaveFim(trecho(t, TEMPO.saidaAbertura)));
      } else {
        el.abertura.hidden = true;
        document.dispatchEvent(new CustomEvent('abertura:fim'));
      }
    }

    const rTopo = el.topo.getBoundingClientRect();
    if (visivel({ top: rTopo.top, bottom: rTopo.top + Math.max(rTopo.height, caixaTopo.h) })) {
      // a condição se escreve, linha por linha
      const p = parado ? 1 : inicioEscrita === null ? 0 : suaveAmbos(limitar01((tn - inicioEscrita) / 0.85));
      const linhas = linhasEscritas();
      linhas.forEach((l, i) => l.style.setProperty('--w', `${(limitar01(p * linhas.length - i) * 106).toFixed(1)}%`));

      // o console sobe e fica parado: flutuando, a tela em pixel art cairia em posições quebradas e tremeria
      const k = parado ? 1 : suaveFim(trecho(t, TEMPO.console));
      el.console.style.opacity = k.toFixed(3);
      el.console.style.transform = k < 1 ? `translateY(${((1 - k) * 40).toFixed(1)}px)` : 'none';

      const gotas = [];
      const un = caixaNum.h / 180;
      if (!parado && t >= TEMPO.topo) {
        // a gota pendurada no símbolo de grau balança mais quando venta mais
        const surge = suaveFim(trecho(t, [TEMPO.topo, TEMPO.topo + 0.5]));
        for (let j = 0; j < 14; j++) {
          const u = j / 13;
          gotas.push({
            x: caixaNum.dir - caixaNum.w * 0.07 + 270 * un * u + Math.sin(tn * 1.7 - u * 4) * 6 * (1 - u) * sopro + Math.sin(tn * 1.1 - u * 2) * 10 * u * (sopro - 0.6),
            y: caixaNum.top + caixaNum.h * (0.1 - 0.46 * u + 0.13 * u * u) + Math.sin(tn * 2.1 - u * 3) * 3 * u * sopro,
            r: Math.max(14, 42 * (1 - u)) * un * surge
          });
        }
        // risco de tinta a cada cidade nova
        if (inicioRisco !== null && riscoU < 1 && tn >= inicioRisco) {
          const u = suaveAmbos(limitar01((tn - inicioRisco) / 1.2)), passo = 38 * un;
          while (riscoU < u) {
            const q = pontoDoRisco(riscoU), hx = q[0] * caixaTopo.w, hy = caixaMarca.top + q[1] * caixaMarca.h, ult = rastroTopo[rastroTopo.length - 1];
            if (!ult || Math.hypot(ult.x - hx, ult.y - hy) >= passo) soltar(rastroTopo, hx, hy, 31 * un * (0.88 + 0.2 * Math.sin(riscoU * 9)), 1.2, inicioRisco + riscoU * 1.6);
            riscoU += 0.004;
          }
        }
        if (t > TEMPO.topo + 0.4) seguir(rastroTopo, caixaTopo, rTopo, (v) => (20 + 12 * v) * un, 22, 0.35);
      }
      colher(rastroTopo, tn, 18 * un, MAX_GOTAS - gotas.length, gotas);
      gotas.forEach((g) => { g.r = afinar(g.r, caixaTopo.h - g.y); });
      desenharGotas(glTopo, gotas, 0, PRETO_GL, tn);
    }

    // cena: o painel cresce até a tela cheia
    const rCena = el.cena.getBoundingClientRect();
    if (visivel(rCena)) {
      const k = parado ? 1 : suaveAmbos(limitar01(-rCena.top / (vh * 0.7)));
      const ix = (1 - k) * 12, iy = (1 - k) * 34;
      // cantos de cima arredondados, que ficam retos quando o cenário ocupa a tela toda
      const canto = `${((1 - k) * 28).toFixed(1)}px`;
      el.cartaoCena.style.clipPath = `inset(${iy.toFixed(2)}% ${ix.toFixed(2)}% 0% ${ix.toFixed(2)}% round ${canto} ${canto} 0 0)`;
      el.cartaoCena.style.setProperty('--recuo', `${ix.toFixed(2)}%`);
      // só a ilustração recebe o zoom: a chuva por cima ficaria cara de redesenhar a cada escala
      // e termina sem zoom, com cada quadradinho da arte em pixels inteiros
      el.fundoCena.style.transform = k < 1 ? `scale(${(1 + (1 - k) * 0.12).toFixed(4)})` : 'none';
    }

    // resumo: a borda azul se curva e as frases sobem
    const rRes = el.resumo.getBoundingClientRect();
    if (visivel(rRes)) {
      const b = (1 - limitar01((vh - rRes.top) / (vh * 0.9))) * 100;
      el.borda.setAttribute('d', `M0,${b.toFixed(1)} C25,${(b * 0.15).toFixed(1)} 75,${(b * 0.15).toFixed(1)} 100,${b.toFixed(1)} L100,101 L0,101 Z`);
      frases().forEach((f, i) => {
        const p = parado ? 1 : suaveFim(limitar01((vh * 0.92 - f.parentElement.getBoundingClientRect().top) / (vh * 0.25) - i * 0.05));
        f.style.transform = `translateY(${((1 - p) * 105).toFixed(1)}%)`;
      });
    }

    // previsão: a mancha segue o ponteiro ou passeia sozinha
    const rPrev = el.previsao.getBoundingClientRect();
    if (visivel(rPrev)) {
      const dentro = px > rPrev.left && px < rPrev.right && py > rPrev.top && py < rPrev.bottom;
      if (!parado) passeio += 0.004 * passos60;
      const tw = parado ? 0 : tn;
      const ax = dentro ? px - rPrev.left : caixaPrev.w * (0.5 + 0.36 * Math.sin(passeio * 2.1));
      const base = Math.min(caixaPrev.w, 1400) * 0.155;
      const meio = limitar01((vh * 0.5 - rPrev.top) / Math.max(1, caixaPrev.h)) * caixaPrev.h + Math.sin(passeio * 3.3) * caixaPrev.h * 0.08;
      const ay = dentro ? py - rPrev.top : Math.max(base * 1.9, meio);
      if (!correnteIniciada) { corrente.forEach((c) => { c.x = ax; c.y = ay; }); correnteIniciada = true; }
      corrente.forEach((c, i) => {
        const guia = i ? corrente[i - 1] : { x: ax, y: ay }, k = parado ? 1 : 1 - Math.pow(i ? 0.8 : 0.94, passos60);
        c.x += (guia.x - c.x) * k; c.y += (guia.y - c.y) * k;
      });
      const gotas = corrente.map((c, i) => ({ x: c.x, y: c.y, r: base * (1 - i * 0.08) * (1 + 0.12 * Math.sin(tw * 2.3 + i * 1.7)) }));
      for (let j = 0; j < 2; j++) {
        const a = tw * (0.9 + j * 0.5) + j * 2.4;
        gotas.push({ x: corrente[0].x + Math.cos(a) * base * 0.75, y: corrente[0].y + Math.sin(a) * base * 0.6, r: base * (0.42 - j * 0.08) });
      }
      // no alto da seção a mancha encolhe e desliza para dentro, em vez de ser cortada pela borda
      gotas.forEach((g) => {
        g.r *= 0.45 + 0.55 * suaveFim(limitar01(g.y / (base * 1.9)));
        g.y = Math.max(g.y, g.r * 1.7);
      });
      desenharGotas(glPrevisao, gotas, 1, [0, 0, 0], tn);
    }

    // rodapé: a mancha escorre da previsão, vira poça e se espalha
    const rRod = el.rodape.getBoundingClientRect();
    if (visivel(rRod)) {
      const tw = parado ? 0 : tn;
      if (!parado) seguir(rastroRod, caixaRod, rRod, (v) => 26 + v * 16, 24, 0.6);
      const gotas = [];
      const chega = parado ? 1 : limitar01((vh - rRod.top) / Math.max(1, Math.min(caixaRod.h, vh * 0.6)));
      const sx = Math.min(caixaRod.w * 0.8, Math.max(caixaRod.w * 0.2, correnteIniciada ? corrente[0].x : caixaRod.w * 0.5));
      const poca = caixaRod.h * 0.3, p1 = limitar01(chega / 0.45), p2 = suaveFim(limitar01((chega - 0.3) / 0.7));
      if (p1 > 0 && p2 < 0.85) {
        const raio = 14 + 12 * (1 - p2 / 0.85);
        for (let y = -20; y < p1 * poca && gotas.length < 24; y += raio * 1.2) gotas.push({ x: sx + Math.sin(y * 0.02 + tw * 2) * 4, y, r: raio });
      }
      if (p2 > 0) {
        const abre = 30 + p2 * caixaRod.w * 0.5, n = Math.min(40, Math.max(2, Math.ceil((2 * abre) / 34)));
        for (let j = 0; j <= n; j++) {
          const u = j / n, bx = sx - abre + u * 2 * abre + Math.sin(tw * 0.3) * 40;
          gotas.push({ x: bx, y: poca + Math.sin(bx * 0.008 + tw * 0.8) * 12 + (u - 0.5) * 30, r: (26 + 18 * Math.sin(Math.PI * u)) * (0.7 + 0.3 * p2) });
        }
      }
      colher(rastroRod, tn, 22, MAX_GOTAS - gotas.length, gotas);
      desenharGotas(glRodape, gotas, 0, AZUL_GL, tn);
    }
  }
  requestAnimationFrame(quadro);

  return {
    /** Refaz medidas e texturas depois de mudar textos ou cartões. */
    atualizar: agendarArrumacao,
    /** Reescreve a condição; com `risco`, passa também o traço de tinta. */
    escrever(risco) {
      const emAbertura = t0 < 0 || relogio() < TEMPO.escrita[0];
      const inicio = emAbertura ? (t0 < 0 ? agora() : t0) + TEMPO.escrita[0] : agora();
      inicioEscrita = inicio;
      if (risco || emAbertura) { inicioRisco = inicio - (emAbertura ? 0.05 : 0); riscoU = 0; }
      agendarArrumacao();
    },
    /** Vento em km/h: muda o balanço da gota do topo. */
    vento(kmh) { sopro = Math.min(2.6, 0.6 + (Number(kmh) || 0) / 18); }
  };
}

/**
 * 8B Wheater — Controlador da página
 * -----------------------------------
 * Coordena localização, busca, dados do clima, simulador e painéis.
 * O visual líquido fica em tinta.js e os textos em resumo.js.
 */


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
})();
