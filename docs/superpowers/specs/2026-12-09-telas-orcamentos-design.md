# Telas do módulo Orçamentos — design

Data: 2026-12-09 · Módulo `orcamentos` (grupo 3) · Pasta: `frontend/`

## Intenção

Construir o front do módulo **Orçamentos e OS** já, sem esperar a API, usando o
contrato do [GOW-GARAGE.md](../../../GOW-GARAGE.md) (§3 e "Padrões de API"). Quando a
API ficar pronta, o front passa a usá-la **sem mudar nenhuma linha das telas**: só se
desliga a API falsa.

## Objetivos

1. **Quadro** — orçamentos em colunas por status.
2. **Orçamento** — dados do cliente/veículo, itens, total e ações (incluir/remover
   item, aprovar, recusar, avançar status).
3. **Novo orçamento** — formulário que abre o orçamento e leva à tela dele.
4. **API falsa** no `npm run dev` que imita o contrato, para desenvolver e demonstrar
   sem backend.

## Fora do escopo (não fazer agora)

- Busca de peças/serviços em outros módulos (bônus de integração). O item é **digitado à mão**
  (`refId` vai `null`).
- Filtro por placa, paginação do quadro além da 1ª página, edição dos dados do cliente,
  visão do cliente no celular, regras de permissão por `role`.
- Qualquer mudança na API C#, em `k8s/` ou em `src/Api/Plataforma/`.

## Anti-objetivos (seria falha mesmo "funcionando")

- Código de API falsa indo para o build de produção.
- Telas que chamam algo diferente de `api('api/...')` relativo (quebraria o `/orcamentos/` no cluster).
- Texto digitado pelo usuário inserido em `innerHTML` sem escapar (XSS entre usuários da oficina).
- Dependência nova (framework, roteador, lib de mock).

## Restrições

- Vite 7 + JavaScript puro + `gow-garage-ui#v1.0.1` (já no `package.json`). Nada novo no `npm`.
- Visual só com as classes `gg-*` da lib; CSS próprio mínimo em `src/estilo.css`.
- Todo conteúdo dentro de `<gow-garage-shell modulo="orcamentos">` (o shell cuida do login).
- `vite.config.js` mantém `base: './'` e o proxy `/api` → `localhost:8080`.

## Abordagens consideradas

| | Abordagem | Troca | Decisão |
|---|---|---|---|
| **A** | JS puro, 1 página com rotas `#hash`, API falsa como middleware do servidor do Vite | Telas chamam o `api()` real; falsa fica fora do build. Dados falsos somem ao reiniciar o dev | **Escolhida** pelo usuário |
| B | JS puro, API falsa dentro do front (troca o `api()`) | Mais simples de ler, mas as telas dependem do desvio e o risco de ir para produção é maior | descartada |
| C | React ou Vue | Dependências e build a mais num template JS puro; ganho pequeno para 3 telas | descartada |

Também descartado: 3 arquivos HTML (multi-page do Vite) — exige config extra e recarrega a página.

## Contrato assumido (camelCase, derivado das tabelas)

O GOW-GARAGE.md não mostra os corpos; estes são os nomes que **a API C# também deve usar**.

```jsonc
// Orcamento (lista e detalhe)
{ "id": 7, "clienteNome": "Ana Souza", "clienteTelefone": "11 98888-0000",
  "placa": "ABC1D23", "veiculo": "Gol 1.6 2015", "status": "rascunho",
  "total": 245.90, "criadoEm": "2026-12-09T13:05:00Z", "criadoPor": "grupo3" }

// GET /api/orcamentos/{id} — o mesmo + itens
{ ..., "itens": [ { "id": 1, "tipo": "peca", "refId": null, "descricao": "Filtro de óleo",
                    "quantidade": 1, "valorUnitario": 25.90 } ] }

// GET /api/orcamentos?status=&placa=&pagina=1&tamanho=20
{ "itens": [ Orcamento... ], "pagina": 1, "tamanho": 20, "total": 3 }
```

| Chamada | Corpo | Resposta usada pela tela |
|---|---|---|
| `POST api/orcamentos` | `{clienteNome, clienteTelefone, placa, veiculo}` | `201` + Orcamento (usa só o `id`) |
| `POST api/orcamentos/{id}/itens` | `{tipo, refId: null, descricao, quantidade, valorUnitario}` | qualquer 2xx (tela recarrega) |
| `DELETE api/orcamentos/{id}/itens/{itemId}` | — | `204` |
| `POST api/orcamentos/{id}/aprovar` | — | `{orcamento, aviso}` — `aviso` (ex.: "Lançar no financeiro: ...") aparece na tela |
| `POST api/orcamentos/{id}/status` | `{status}` | qualquer 2xx; `409` se a transição não vale |

**Depois de toda ação a tela faz `GET api/orcamentos/{id}` de novo** — assim ela não
depende do formato de resposta das ações, e o `total` vem sempre do servidor.

**Transições válidas** (a API falsa aplica; a tela só mostra os botões que valem):

| De | Para | Como |
|---|---|---|
| `rascunho` | `aprovado` | `POST .../aprovar` (409 se não houver itens) |
| `rascunho` | `recusado` | `POST .../status {status:"recusado"}` |
| `aprovado` | `em_execucao` | `.../status` |
| `em_execucao` | `pronto` | `.../status` |
| `pronto` | `entregue` | `.../status` |

Itens só podem ser incluídos/removidos em `rascunho` (409 nos demais).

**Erros:** `ProblemDetails`. A `api()` lança `ErroApi` com `message` = `title`, e
`dados.detail` / `dados.errors` (validação 400: `{ "clienteNome": ["obrigatório"] }`).

## As telas

Uma página: `index.html` tem o shell e um `<div id="tela">`. `src/main.js` lê
`location.hash` e desenha a tela (também no evento `hashchange`).

| Rota | Tela |
|---|---|
| `#/` (ou vazio) | Quadro |
| `#/novo` | Novo orçamento |
| `#/orcamentos/{id}` | Orçamento |
| outra | volta para `#/` |

### 1. Quadro (`#/`)

```
Orçamentos e OS                                        [+ Novo orçamento]
┌ Rascunho (3) ┐┌ Aprovado (1) ┐┌ Em execução (2)┐┌ Pronto ┐┌ Entregue ┐┌ Recusado ┐
│ #7 Ana Souza ││ #4 ...       ││                ││        ││          ││          │
│ ABC1D23 · Gol││              ││                ││ vazio  ││          ││          │
│    R$ 245,90 ││              ││                ││        ││          ││          │
└──────────────┘└──────────────┘└────────────────┘└────────┘└──────────┘└──────────┘
```

- 6 chamadas em paralelo, `api/orcamentos?status=<s>&tamanho=20`. Contador da coluna = `total`
  da resposta; se `total > itens.length`, rodapé "e mais N".
- Coluna: título com `gg-badge gg-badge-<status>` + contador; cards `gg-card` que são
  `<a href="#/orcamentos/{id}">` com nº, cliente, placa · veículo e total (`gg-dinheiro`).
- Coluna vazia: `gg-vazio` "nenhum". Carregando: `gg-carregando`. Erro: `gg-alerta gg-alerta-erro`.
- Layout: colunas lado a lado com rolagem horizontal (CSS próprio em `estilo.css`); no celular,
  a mesma rolagem.

### 2. Orçamento (`#/orcamentos/{id}`)

```
← Quadro
Orçamento #7  [rascunho]                       [Recusar] [Aprovar]
Ana Souza · 11 98888-0000 · ABC1D23 · Gol 1.6 2015 · aberto por grupo3 em 09/12/2026
┌ Tipo ┬ Descrição ─────┬ Qtd ┬ Valor unit. ┬ Subtotal ┬───┐
│ Peça │ Filtro de óleo │  1  │    R$ 25,90 │ R$ 25,90 │ ✕ │
└──────┴────────────────┴─────┴─────────────┴──────────┴───┘
                                          Total  R$ 245,90
Incluir item: [Peça|Serviço] [Descrição....] [Qtd 1] [Valor 0,00] [Incluir]
```

- Botões por status: `rascunho` → **Recusar** (`gg-btn-perigo`) e **Aprovar** (`gg-btn-primario`);
  `aprovado` → **Iniciar execução**; `em_execucao` → **Marcar pronto**; `pronto` → **Entregar**;
  `entregue`/`recusado` → nenhum.
- Recusar pede `confirm()`. Remover item não pede confirmação.
- Tabela `gg-tabela-rolagem > table.gg-tabela`, números com `gg-num`. Subtotal =
  `quantidade × valorUnitario` (só exibição; o total exibido é o do servidor).
- Coluna ✕ e o formulário "Incluir item" só aparecem em `rascunho`.
- Sem itens: `gg-vazio` "Nenhum item — inclua peças e serviços abaixo."
- Formulário de item: `tipo` (select peca/servico), `descricao` (obrigatório),
  `quantidade` (inteiro ≥ 1, padrão 1), `valorUnitario` (número ≥ 0, passo 0,01).
- 404 → `gg-vazio` "Orçamento não encontrado" + link para o quadro. 409 e outros →
  `gg-alerta gg-alerta-erro` com `message` (+ `detail` se houver), acima da tabela.
- Botões ficam `disabled` durante a chamada (evita clique duplo).

### 3. Novo orçamento (`#/novo`)

```
← Quadro
Novo orçamento
[Nome do cliente*        ] [Telefone            ]
[Placa*                  ] [Veículo (modelo/ano)]
                                 [Cancelar] [Abrir orçamento]
```

- `form.gg-form` com `gg-campo`. Obrigatórios: `clienteNome`, `placa` (atributo `required`).
  Placa é enviada em maiúsculas, sem espaços.
- 400 com `dados.errors`: marca o campo com `gg-invalido` e mostra a mensagem no `<small>`.
- Sucesso: vai para `#/orcamentos/{id}` (o orçamento começa em `rascunho`, vazio).
- Cancelar volta para `#/`.

### Comum às telas

- Dinheiro: `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`; data: `toLocaleDateString('pt-BR')`.
- Rótulos de status: `rascunho`→Rascunho, `aprovado`→Aprovado, `em_execucao`→Em execução,
  `pronto`→Pronto, `entregue`→Entregue, `recusado`→Recusado.
- **Todo texto vindo da API passa por uma função `esc()`** antes de ir para `innerHTML`.

## API falsa (só no `npm run dev:falso`)

- Script novo no `package.json`: `"dev:falso": "vite --mode falso"` (funciona igual no Windows).
- `vite.config.js` vira `defineConfig(({ mode }) => ...)`; quando `mode === 'falso'`, adiciona
  um plugin cujo `configureServer` registra um middleware para `/api/orcamentos...`
  **antes** do proxy. O plugin só existe no servidor de dev: o `vite build` não o carrega.
- Lógica em `frontend/api-falsa/orcamentos.js` (fora de `src/`, para nunca entrar no bundle):
  dados em memória com ~8 orçamentos espalhados pelos 6 status, as 7 rotas do contrato,
  as transições e os erros acima (400, 404, 409), recálculo do `total`, `criadoPor: "dev"`.
- Não valida token, mas o shell ainda exige um token de dev para abrir a tela.
  `vite --mode falso` **não** lê `.env.development.local` (onde o `gerar-token-dev.sh`
  grava `VITE_TOKEN_DEV`); por isso, no modo `falso`, o `vite.config.js` carrega
  `loadEnv('development', ...)` e repassa `VITE_TOKEN_DEV` via `define`, para o
  `token-dev.js` continuar entrando logado sozinho.
- Teste: `frontend/api-falsa/orcamentos.test.js` com `node --test` (sem dependência)
  cobrindo transições válidas/inválidas, recálculo do total e validação do POST.

## Arquivos

| Arquivo | O quê |
|---|---|
| `frontend/index.html` | shell + `<div id="tela">` (troca o exemplo) |
| `frontend/src/main.js` | roteador por hash + `esc`, formatação de dinheiro/data, rótulos de status |
| `frontend/src/telas/quadro.js` · `orcamento.js` · `novo.js` | uma função `desenhar(el, parametros)` por tela |
| `frontend/src/estilo.css` | colunas do quadro (o resto vem da lib) |
| `frontend/vite.config.js` | plugin da API falsa no modo `falso` |
| `frontend/api-falsa/orcamentos.js` (+ `.test.js`) | API falsa e o teste dela |
| `frontend/package.json` | scripts `dev:falso` e `test` |
| `DESENVOLVIMENTO-LOCAL.md` | 3 linhas: como rodar com a API falsa |

## Decisões menores (do Claude — conferir)

- Cards dentro da coluna: mais recente primeiro (`criadoEm` desc) — a API falsa ordena assim.
- `POST .../status {status:"aprovado"}` dá 409: aprovar só pelo `.../aprovar`.
- **Aprovar** aparece mesmo sem itens; o 409 "Orçamento sem itens" explica na tela.
- Valor do item: `<input type="number" step="0.01">` (o navegador em pt-BR aceita vírgula).

## Deixado para quem implementa

- Nomes internos de funções e a divisão exata de helpers entre arquivos.
- Conteúdo dos dados falsos (nomes, placas, veículos realistas de oficina).
- Detalhes finos de CSS das colunas (largura ~260 px é um bom começo).

## Adendo (2026-12-09): busca em Peças e Serviços, placa e telefone

Pedidos do usuário depois da primeira versão: usar as APIs de Peças e de Serviços para preencher o item,
validar o formato da placa e pôr máscara no telefone.

- **API (C#)** — no grupo de leitura de `OrcamentosEndpoints.cs`:
  `GET /api/orcamentos/buscar-peca?busca=` → `GET pecas: api/pecas?busca=&tamanho=10`, itens `{id, codigo, nome, precoVenda, quantidade}`;
  `GET /api/orcamentos/buscar-servico?busca=` → `GET servicos: api/servicos?busca=&tamanho=10` (só ativos), itens `{id, nome, categoria, tempoEstimadoMin, valor}`.
  Via `OutrosModulos` (timeout 3 s, repassa o token). Sempre 200 `{ itens, aviso }`; busca com menos de 2 letras → `itens: []`;
  módulo fora → `itens: []` + `aviso: "Peças fora do ar — digite o item."` (ou "Serviços ...").
- **Tela** — no "Incluir item", digitar 2+ letras na descrição busca (espera de 300 ms) no catálogo do tipo escolhido e lista até 10.
  Clicar preenche descrição, valor (`precoVenda` ou `valor`) e `refId`; o valor continua editável; editar a descrição
  ou trocar o tipo apaga o `refId`. Aviso e "nenhum encontrado" aparecem no formulário; digitar à mão continua valendo.
- **Placa** — padrão antigo `ABC1234` ou Mercosul `ABC1D23`; espaços e hífen são removidos. A tela avisa ao sair do campo e
  não envia; a API valida também (400 `errors.placa`). Na API a placa continua opcional (como já era na main); na tela, obrigatória.
- **Telefone** — máscara enquanto digita: `(11) 98888-0000` (celular: começa com 9) ou `(11) 3333-4444`; colar com `+55` remove o código do país.
- **API falsa** — as duas rotas de busca com catálogos pequenos, e a mesma validação de placa.
- Descartado: chamar `/pecas/api/...` direto do navegador (foge do INTEGRACAO.md e não funciona no `npm run dev`).
- Fora: filtro por veículo (o orçamento guarda o veículo como texto, não `veiculoId`), baixa de estoque ao aprovar.
