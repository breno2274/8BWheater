# 8B Wheater — Previsão do Tempo em Pixel Art

Aplicação web de previsão do tempo em JavaScript puro (ES6+), CSS3 e HTML5. A página mistura tinta preta líquida sobre azul com um console portátil transparente, que mostra na tela o tempo da cidade em pixel art. Os dados vêm em tempo real de APIs públicas e os cenários são vetores (SVG), sem bibliotecas externas nem frameworks.

![Console portátil transparente com o tempo em pixel art, sobre fundo azul](img/compartilhar-8b.png)

## Acesso Online

A aplicação está disponível publicamente pelo GitHub Pages:

**https://breno2274.github.io/8BWheater/**

O projeto é 100% estático e responsivo, adaptado tanto para uso em monitores desktop quanto em telas de smartphones.

---

## Galeria de Cenários

Os cenários são ilustrações vetoriais em pixel art desenhadas na proporção 16:9, alternadas dinamicamente conforme o clima e a hora local da cidade consultada:

| Dia Ensolarado | Noite Estrelada | Pôr do Sol / Entardecer |
| :---: | :---: | :---: |
| <img src="img/cenas/dia-limpo.svg" width="260" alt="Dia Limpo" /> | <img src="img/cenas/noite-limpa.svg" width="260" alt="Noite Limpa" /> | <img src="img/cenas/entardecer.svg" width="260" alt="Entardecer" /> |

| Chuva | Tempestade | Neve |
| :---: | :---: | :---: |
| <img src="img/cenas/dia-chuva.svg" width="260" alt="Chuva" /> | <img src="img/cenas/dia-tempestade.svg" width="260" alt="Tempestade" /> | <img src="img/cenas/dia-neve.svg" width="260" alt="Neve" /> |

---

## Como o Projeto Foi Desenvolvido

O sistema foi estruturado de forma modular e independente, priorizando desempenho e compatibilidade nativa da plataforma web:

### 1. Detecção Geográfica e Geolocalização
- **Detecção automática de região**: Na primeira visita, o aplicativo mostra o tempo da cidade aproximada pela conexão (GeoJS) e avisa que o local é aproximado. Em seguida o navegador pergunta se pode usar a localização exata. A detecção se repete a cada visita até a pessoa escolher uma cidade ou usar o GPS.
- **GPS nativo**: O alfinete no topo e o botão "Usar minha localização" consultam a API de geolocalização do navegador (`navigator.geolocation`) e buscam o nome do município no OpenStreetMap (Nominatim). Se o nome não vier, o tempo continua sendo o das coordenadas. Nas visitas seguintes a posição é conferida de novo e a cidade muda junto com a pessoa.
- **Persistência**: A cidade escolhida ou detectada é salva no `localStorage`, evitando que o usuário precise informar sua localização novamente em acessos futuros.

### 2. Tratamento e Normalização Meteorológica
- Os dados vêm da API pública Open-Meteo: tempo de agora, atualizado a cada 15 minutos por modelos de previsão, e previsão horária e diária a partir de coordenadas geográficas.
- **Temperatura e umidade conferidas**: Na América do Sul, a leitura é a média entre o modelo principal e o ICON, do serviço meteorológico alemão. Quando os dois discordam muito, vale o principal.
- **Nada é inventado**: Uma medição que a fonte não mandou aparece como `--`.
- **Céu visto do chão**: O código da fonte chama de nublado até um céu só com nuvem alta e fina. O aplicativo usa as nuvens baixas, médias e altas em separado, com peso de 20% para as altas.
- **Mapeamento de códigos WMO**: Converte os códigos numéricos da Organização Meteorológica Mundial em condições legíveis em português, selecionando o cenário e o ícone correspondentes.
- **Cálculo de ciclo solar**: O sistema compara o relógio da cidade consultada com os horários astronômicos calculados de nascer e pôr do sol. Durante a janela do crepúsculo (25 minutos antes até 20 minutos após o pôr do sol), o cenário muda automaticamente para o entardecer.
- **Precipitação e chuva**: A chuva de agora (em mm por hora) define a condição e o cenário. O volume mostrado é o total do dia, e a chance de chuva de hoje considera só as horas que ainda faltam.
- **Sem conexão**: A última leitura real do lugar, de até 3 horas atrás, aparece com o horário em que foi feita. Sem ela, a página avisa e não mostra números.

### 3. Ciclo de Atualização em Tempo Real
- A leitura é renovada a cada 5 minutos, e também quando a aba volta a aparecer ou a internet volta. O horário da última leitura fica ao lado da sensação térmica.
- A consulta para enquanto a aba está escondida ou o simulador está ligado.
- Caso ocorra alteração na temperatura ou nas condições atmosféricas, o cenário, as horas e os cartões são atualizados automaticamente na tela, acompanhados de uma notificação visual (toast).

### 4. Tinta Líquida (WebGL)
- `js/tinta.js` desenha a tinta com sombreadores próprios: bolhas que se juntam (*metaballs*) formam as gotas, e um segundo sombreador faz a abertura, em que um ponto se abre na nuvem da logo, vira chuva e inunda a tela.
- A tinta responde ao tempo e ao uso: a gota do topo balança mais quando venta mais, um traço passa pela temperatura a cada cidade nova e o rastro segue o ponteiro.
- Só a área em volta das gotas é recalculada, cada camada tem um limite de pixels e os cenários são desenhados uma única vez em canvas, para manter 60 quadros por segundo também em placas de vídeo integradas.
- Sem WebGL a página continua completa, apenas sem a tinta. Com "reduzir movimento" ligado no sistema, a abertura e as animações não rodam.

---

## Linguagens e Tecnologias

O projeto foi construído sem dependências de pacotes npm em produção e sem frameworks, utilizando exclusivamente padrões web:

- **HTML5**: Estrutura semântica com suporte a metadados Open Graph e atributos de acessibilidade (WAI-ARIA).
- **CSS3**:
  - Cores centralizadas em variáveis: azul `#2b9dff`, preto `#0d0d0d` e azul-forte `#0a2bd8`.
  - Efeitos climáticos em camadas animadas via CSS puro com `@keyframes` (chuva fraca, média e forte, neve e relâmpagos).
  - Layout fluido de 320 px a telas grandes, com ajustes para retrato, celular deitado e janelas baixas.
- **JavaScript (ES6+)**:
  - Código estruturado em módulos (`api.js`, `weather.js`, `resumo.js`, `storage.js`, `tinta.js`, `app.js`).
  - Versão empacotada (`bundle.js`, gerada por `scripts/gerar-bundle.mjs`) para suportar tanto servidores web HTTP quanto a execução local via protocolo de arquivo (`file:///`).
  - Chamadas assíncronas com `fetch` e `async/await`.
- **WebGL**: Tinta líquida e abertura, sem bibliotecas.
- **SVG (Scalable Vector Graphics)**: Cenários e ícones construídos em vetores com renderização pixelada (`image-rendering: pixelated`), garantindo nitidez em resoluções Full HD, 4K e telas Retina.

---

## Design e Responsividade

O visual é adaptado do "Molten Ink Template" (MIT), com o amarelo original trocado por azul e cada parte ligada a um dado do app:

| Parte da página | O que mostra |
| :--- | :--- |
| **Topo** | Temperatura em destaque, condição escrita à mão, cidade e medidas do momento. |
| **Console** | O cenário atual na tela. Os botões funcionam: X volta ao início, Y busca, B abre os salvos, A abre o histórico, START mostra os detalhes e SELECT leva ao simulador. |
| **Cena** | O cenário cresce até ocupar a tela, com as próximas 16 horas e o simulador de clima. |
| **O dia em poucas palavras** | Um resumo escrito com os números da previsão. |
| **Previsão** | Cinco dias e sete medições (umidade, vento, chuva, índice UV, pressão, nascer e pôr do sol) como objetos em cubos. |
| **Outra cidade** | Abre a busca, as sugestões, as cidades salvas e o histórico. |

**Acessibilidade**: tudo funciona pelo teclado, com foco visível, atalho para pular até a previsão e rótulos para leitores de tela. Os textos têm contraste mínimo de 4,5:1 e os relâmpagos ficam abaixo de três clarões por segundo.

---

## Fontes de Dados e APIs

Todas as informações são consumidas de serviços públicos abertos, sem chaves privadas expostas no código cliente:

| Serviço | Endpoint | Dados Fornecidos |
| :--- | :--- | :--- |
| **Open-Meteo Forecast** | `api.open-meteo.com/v1/forecast` | Temperatura, sensação térmica, umidade, vento, pressão, código WMO, índice UV, horários de sol e previsão diária/horária. |
| **Open-Meteo Geocoding** | `geocoding-api.open-meteo.com/v1/search` | Pesquisa de cidades e municípios mundiais com latitude e longitude. |
| **GeoJS** | `get.geojs.io/v1/ip/geo.json` | Identificação inicial da localidade do usuário com base no IP de acesso. |
| **OpenStreetMap Nominatim** | `nominatim.openstreetmap.org/reverse` | Geocodificação reversa para transformar coordenadas de GPS em nome de cidade e estado. |
| **BrasilAPI / CPTEC** | `brasilapi.com.br/api/cptec/v1/cidade` | Segunda tentativa na busca de municípios brasileiros pelo nome. |

---

## Estrutura de Arquivos

```text
8BWheater/
├── index.html            # Estrutura principal da página
├── README.md             # Documentação técnica do projeto
├── LICENCAS.md           # Licenças do visual, das fontes e dos dados
├── css/
│   └── style.css         # Folha de estilos, animações e regras responsivas
├── fontes/               # Inter Tight, Caveat e Press Start 2P (OFL)
├── js/
│   ├── api.js            # Integração com APIs externas de dados e geolocalização
│   ├── weather.js        # Mapeamento de códigos de tempo, chuvas e ciclo solar
│   ├── resumo.js         # Textos do clima (funções puras, com testes)
│   ├── tinta.js          # Tinta líquida em WebGL e animações ligadas à rolagem
│   ├── storage.js        # Persistência de preferências no localStorage
│   ├── app.js            # Inicialização, eventos da interface e auto-atualização
│   └── bundle.js         # Código unificado, gerado: não edite à mão
├── img/
│   ├── cenas/            # Cenários de clima em formato SVG (16:9)
│   ├── icones/           # Ícones das condições de tempo em pixel art
│   ├── objetos/          # Console e objetos em cubos da previsão (WebP)
│   ├── fx/               # Efeitos gráficos atmosféricos
│   ├── icone-8b-azul.*   # Ícone da aba do navegador
│   └── compartilhar-8b.png # Imagem mostrada ao compartilhar o link
├── testes/               # Testes automáticos dos textos e dos dados
└── scripts/
    ├── gerar-bundle.mjs  # Junta os módulos em js/bundle.js
    ├── gerar-arte.mjs    # Gera os cenários e ícones vetoriais
    └── objetos-3d/       # Modela e fotografa o console e os objetos (three.js)
```

---

## Como Executar Localmente

Como a aplicação é totalmente estática, você pode executá-la de duas formas:

### 1. Abertura direta no navegador
Basta abrir o arquivo `index.html` com um duplo clique ou pelo seu navegador de preferência. O arquivo `js/bundle.js` elimina bloqueios de CORS ao executar via protocolo `file:///`.

### 2. Com servidor local de desenvolvimento
Se desejar executar através de um servidor HTTP local:

```bash
# Com Node.js
npx serve .

# Ou com Python 3
python -m http.server 8080
```

Após iniciar o servidor, acesse no navegador:
`http://localhost:8080`

---

## Como Alterar o Projeto

A página carrega somente o `js/bundle.js`. Depois de mudar qualquer arquivo de `js/`, gere o pacote de novo e rode os testes (Node.js 22 ou mais novo, sem instalar nada):

```bash
node scripts/gerar-bundle.mjs
node --test
```

`node scripts/gerar-bundle.mjs --conferir` avisa se o pacote ficou desatualizado.

As imagens de `img/objetos/` só precisam ser refeitas se a arte mudar. Nesse caso, as ferramentas são instaladas sem entrar no projeto:

```bash
npm install --no-save three puppeteer-core sharp
node scripts/objetos-3d/gerar.mjs
```

---

## Autor

Desenvolvido por **Breno Santana**:
- GitHub: https://github.com/breno2274
- LinkedIn: https://www.linkedin.com/in/breno-dos-santos-santana-2723a4213/
