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

export function iniciarTinta() {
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
