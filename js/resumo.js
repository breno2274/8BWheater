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

export const Resumo = {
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
