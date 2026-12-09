# Telas do módulo Orçamentos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quadro por status, tela do orçamento (itens, total, ações) e formulário de novo orçamento no `frontend/`, funcionando contra uma API falsa no `npm run dev:falso`.

**Architecture:** Uma página Vite com o `<gow-garage-shell>`; `src/main.js` roteia por `location.hash` e chama `desenhar(el, params)` de cada tela em `src/telas/`. As telas só falam com o `api()` da lib. A API falsa é um módulo Node puro (`api-falsa/orcamentos.js`) ligado como middleware do servidor do Vite só no modo `falso`.

**Tech Stack:** Vite 7, JavaScript puro (ESM), `gow-garage-ui#v1.0.1`, `node --test` (Node 22).

**Spec:** `docs/superpowers/specs/2026-12-09-telas-orcamentos-design.md` — leia antes de cada tarefa; os desenhos das telas, o contrato e a tabela de transições estão lá.

## Global Constraints

- Nenhuma dependência nova no `package.json` (só scripts).
- Telas chamam apenas `api('api/orcamentos...')` relativo, da `gow-garage-ui`.
- Visual só com classes `gg-*`; CSS próprio só em `frontend/src/estilo.css`.
- Todo texto vindo da API ou do usuário passa por `esc()` antes de `innerHTML`.
- Nada de `api-falsa/` no bundle de produção (`vite build`).
- `vite.config.js` mantém `base: './'` e o proxy `'/api': 'http://localhost:8080'`.
- JSON em camelCase: `clienteNome, clienteTelefone, placa, veiculo, status, total, criadoEm, criadoPor, itens[{id, tipo, refId, descricao, quantidade, valorUnitario}]`.
- Status e rótulos: `rascunho`→Rascunho, `aprovado`→Aprovado, `em_execucao`→Em execução, `pronto`→Pronto, `entregue`→Entregue, `recusado`→Recusado (nesta ordem nas colunas).
- Não alterar `k8s/`, `src/Api/`, `exemplos/`.
- Commits em pt-BR, Conventional Commits **sem escopo** (`feat: ...`), numa branch — nunca na `main`.

## Review Focus

1. **Nome/veículo com `<`, `"`, `&` ou `'`** → aparece literal na tela, nunca vira HTML. Teste `esc` na Tarefa 3.
2. **Placa digitada como `" abc 1d23 "`** → enviada como `ABC1D23`. Teste `normalizarPlaca` na Tarefa 3.
3. **`#/orcamentos/abc` ou id inexistente** → tela "Orçamento não encontrado", não um erro genérico. A API falsa devolve 404 (teste na Tarefa 1); a tela trata `status === 404` (Tarefa 6).
4. **Item com descrição vazia, quantidade 0 ou valor negativo** → 400 com `errors` por campo. Teste na Tarefa 1.
5. **Valores quebrados (25,90 × 3 + 0,10)** → total `77.8` exato, sem lixo de ponto flutuante. Teste na Tarefa 1.

---

### Tarefa 0: Branch

- [ ] **Passo 1:** `git switch -c feat/telas-orcamentos` (na raiz do repo).
- [ ] **Passo 2:** Commitar spec e plano:

```bash
git add docs/superpowers
git commit -m "docs: design e plano das telas de orçamentos"
```

---

### Tarefa 1: API falsa (lógica pura + teste)

**Files:**
- Create: `frontend/api-falsa/orcamentos.js`
- Test: `frontend/api-falsa/orcamentos.test.js`
- Modify: `frontend/package.json` (script `"test": "node --test"`)

**Interfaces:**
- Produces: `export function criarApiFalsa(orcamentos?: Orcamento[]): { tratar(metodo: string, url: string, corpo?: object): { status: number, corpo: object | null } }`
  - `url` = caminho + query, ex.: `/api/orcamentos?status=rascunho&tamanho=20`.
  - Erros: `corpo = { title, status, detail? , errors? }` (ProblemDetails).
  - Sem argumento, usa ~8 orçamentos de exemplo espalhados pelos 6 status (cada `em_execucao`/`pronto`/`entregue`/`aprovado` com itens; pelo menos 1 rascunho vazio). Ids de orçamento e de item: inteiros crescentes.

Rotas e regras (copiadas da spec):

| Rota | Sucesso | Erros |
|---|---|---|
| `GET /api/orcamentos?status=&placa=&pagina=1&tamanho=20` | 200 `{itens, pagina, tamanho, total}`; itens **sem** `itens[]`, ordenados por `criadoEm` desc; `tamanho` máx. 100 | — |
| `GET /api/orcamentos/{id}` | 200 orçamento + `itens[]` | 404 |
| `POST /api/orcamentos` | 201 orçamento (`status:'rascunho'`, `total:0`, `criadoPor:'dev'`, `criadoEm` agora) | 400 se `clienteNome` ou `placa` vazios |
| `POST /api/orcamentos/{id}/itens` | 201 item; recalcula `total` | 404; 409 se não `rascunho`; 400 se `descricao` vazia, `tipo` ∉ {peca,servico}, `quantidade` não inteiro ≥ 1, `valorUnitario` < 0 |
| `DELETE /api/orcamentos/{id}/itens/{itemId}` | 204; recalcula | 404; 409 se não `rascunho` |
| `POST /api/orcamentos/{id}/aprovar` | 200 orçamento | 404; 409 se não `rascunho` ou sem itens (`title: "Orçamento sem itens"`) |
| `POST /api/orcamentos/{id}/status` `{status}` | 200 orçamento | 404; 409 se a transição não está na tabela: `rascunho→recusado`, `aprovado→em_execucao`, `em_execucao→pronto`, `pronto→entregue` |
| qualquer outra | — | 404 |

`id` não numérico → 404. `total = Math.round(Σ quantidade×valorUnitario × 100) / 100`.

- [ ] **Passo 1: Escrever os testes** em `orcamentos.test.js` (`node:test` + `node:assert/strict`), cada um com `criarApiFalsa([])` ou com a semente padrão:
  - `cria orçamento em rascunho` — POST `{clienteNome:'Ana', placa:'ABC1D23'}` → 201, `status==='rascunho'`, `total===0`, `criadoPor==='dev'`.
  - `valida POST de orçamento` — POST `{placa:''}` → 400, `corpo.errors.clienteNome` e `corpo.errors.placa` existem.
  - `soma itens sem erro de arredondamento` — itens 3×25.9 e 1×0.1 → GET detalhe `total === 77.8`, `itens.length === 2`.
  - `valida item` — `{tipo:'peca', descricao:'', quantidade:0, valorUnitario:-1}` → 400 com `errors.descricao`, `errors.quantidade`, `errors.valorUnitario`.
  - `remove item e recalcula` — DELETE → 204, total volta ao valor anterior.
  - `aprovar sem itens dá 409` — `status 409`, `corpo.title === 'Orçamento sem itens'`.
  - `percorre o fluxo inteiro` — aprovar → em_execucao → pronto → entregue, cada um 200.
  - `transição inválida dá 409` — `rascunho` → `{status:'pronto'}` → 409; `{status:'aprovado'}` via `/status` → 409.
  - `item fora de rascunho dá 409` — POST item em orçamento aprovado → 409.
  - `id inexistente ou não numérico dá 404` — `/api/orcamentos/999` e `/api/orcamentos/abc` → 404.
  - `lista filtra por status e conta` — semente padrão; `?status=rascunho` → todos com `status==='rascunho'`, `total === itens.length`, nenhum item tem `itens`.

- [ ] **Passo 2:** `cd frontend && npm test` → FAIL (módulo não existe).
- [ ] **Passo 3:** Implementar `criarApiFalsa` conforme a tabela (parse da url com `new URL(url, 'http://x')`; estado em memória dentro do fechamento; devolver cópias, não referências).
- [ ] **Passo 4:** `npm test` → todos PASS.
- [ ] **Passo 5:** Commit: `git add frontend/api-falsa frontend/package.json && git commit -m "feat: api falsa de orçamentos para desenvolvimento"`

---

### Tarefa 2: Ligar a API falsa no Vite (`npm run dev:falso`)

**Files:**
- Modify: `frontend/vite.config.js`
- Modify: `frontend/package.json` (script `"dev:falso": "vite --mode falso"`)
- Modify: `DESENVOLVIMENTO-LOCAL.md` (seção curta "Front sem API (API falsa)")

**Interfaces:**
- Consumes: `criarApiFalsa().tratar(metodo, url, corpo)` da Tarefa 1.

- [ ] **Passo 1:** `vite.config.js` vira `defineConfig(({ mode }) => ({ ... }))`. Quando `mode === 'falso'`:
  - `plugins: [apiFalsa()]`, onde o plugin, em `configureServer(server)`, chama `server.middlewares.use(fn)` (sem caminho de montagem, para `req.url` vir inteiro). `fn` só age se `req.url.startsWith('/api/orcamentos')`; senão `next()`. Lê o corpo JSON do stream, chama `tratar`, responde com o `status`; `Content-Type` `application/json` (sucesso) ou `application/problem+json` (status ≥ 400); 204 sem corpo.
  - `define: { 'import.meta.env.VITE_TOKEN_DEV': JSON.stringify(loadEnv('development', process.cwd(), 'VITE_').VITE_TOKEN_DEV ?? '') }` — para o `token-dev.js` achar o token do `gerar-token-dev.sh`.
  - `import` de `./api-falsa/orcamentos.js` feito **dentro** do plugin ou no topo do config (o config roda no Node, não entra no bundle).
- [ ] **Passo 2: Verificar** — `npm run dev:falso` e, noutro terminal:
  - `curl -s "http://localhost:5173/api/orcamentos?status=rascunho"` → JSON com `itens`.
  - `curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/api/orcamentos/999` → `404`.
  - `curl -s -X POST -H 'Content-Type: application/json' -d '{"clienteNome":"Ana","placa":"ABC1D23"}' http://localhost:5173/api/orcamentos` → 201 com `id`.
- [ ] **Passo 3:** `npm run build` e `grep -r "criarApiFalsa\|api-falsa" dist/` → nenhuma linha.
- [ ] **Passo 4:** Em `DESENVOLVIMENTO-LOCAL.md`, depois do passo 4: `npm run dev:falso` sobe o front com dados falsos em memória (somem ao reiniciar); precisa do token de dev do passo 2 (o banco e a API não são necessários).
- [ ] **Passo 5:** Commit: `feat: modo dev:falso com api falsa no vite`

---

### Tarefa 3: Utilitários + roteador + página

**Files:**
- Create: `frontend/src/util.js`
- Test: `frontend/src/util.test.js`
- Modify: `frontend/src/main.js` (troca o exemplo pelo roteador)
- Modify: `frontend/index.html` (shell + `<div id="tela"></div>`, remove o conteúdo de exemplo; `<title>Gow Garage — Orçamentos</title>`; shell com `titulo="Orçamentos"`)
- Create: `frontend/src/telas/quadro.js`, `novo.js`, `orcamento.js` — por ora cada um só `export async function desenhar(el, params) { el.innerHTML = '<h1 class="gg-titulo">…</h1>' }`

**Interfaces:**
- Produces (`src/util.js`, sem importar a lib — testável no Node):
  - `esc(texto: unknown): string` — escapa `& < > " '` (`'` → `&#39;`); `null`/`undefined` → `''`.
  - `dinheiro(n: number): string` — `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`.
  - `data(iso: string): string` — `new Date(iso).toLocaleDateString('pt-BR')`.
  - `normalizarPlaca(p: string): string` — maiúsculas, sem espaços.
  - `STATUS: string[]` — os 6 na ordem das Global Constraints.
  - `ROTULO: Record<string,string>` — rótulos das Global Constraints.
  - `PROXIMO: Record<string,{status:string, rotulo:string}>` — `aprovado→{em_execucao,'Iniciar execução'}`, `em_execucao→{pronto,'Marcar pronto'}`, `pronto→{entregue,'Entregar'}`.
  - `mensagemErro(erro: ErroApi|Error): string` — `erro.message` + `' — ' + erro.dados.detail` quando houver; **já escapada**.
- Produces (`src/main.js`): roteamento `#/` → `quadro`, `#/novo` → `novo`, `#/orcamentos/{id}` → `orcamento` com `params = { id }`, outro → `location.hash = '#/'`. Ouve `hashchange` e roda uma vez ao carregar. Mantém `import './token-dev.js'` como primeira linha.
- Produces: cada tela `export async function desenhar(el: HTMLElement, params: {id?: string}): Promise<void>`.

- [ ] **Passo 1: Testes** em `util.test.js`:
  - `esc('<b>"Zé" & \'Cia\'</b>') === '&lt;b&gt;&quot;Zé&quot; &amp; &#39;Cia&#39;&lt;/b&gt;'`; `esc(null) === ''`; `esc(7) === '7'`.
  - `dinheiro(245.9).replace(/\s/g, ' ') === 'R$ 245,90'`.
  - `normalizarPlaca(' abc 1d23 ') === 'ABC1D23'`.
  - `mensagemErro({message:'Orçamento sem itens', dados:{detail:'<x>'}}) === 'Orçamento sem itens — &lt;x&gt;'`; sem `dados` → só a mensagem.
  - `STATUS.length === 6` e todo `STATUS` tem `ROTULO`.
- [ ] **Passo 2:** `npm test` → FAIL nos testes de util.
- [ ] **Passo 3:** Implementar `util.js`, `main.js`, `index.html` e as 3 telas-esqueleto.
- [ ] **Passo 4:** `npm test` → PASS. `npm run dev:falso`: `#/`, `#/novo`, `#/orcamentos/1` mostram os títulos; `#/xyz` volta para `#/`.
- [ ] **Passo 5:** Commit: `feat: roteador e utilitários das telas de orçamentos`

---

### Tarefa 4: Quadro (`#/`)

**Files:**
- Modify: `frontend/src/telas/quadro.js`
- Modify: `frontend/src/estilo.css`

**Interfaces:**
- Consumes: `api` (lib); `esc, dinheiro, STATUS, ROTULO, mensagemErro` (util).

- [ ] **Passo 1:** `desenhar` mostra `gg-carregando`, depois `gg-barra` com `h1.gg-titulo` "Orçamentos e OS", `gg-espaco` e `<a class="gg-btn gg-btn-primario" href="#/novo">+ Novo orçamento</a>`.
- [ ] **Passo 2:** `Promise.all` de `STATUS.map(s => api(\`api/orcamentos?status=${s}&tamanho=20\`))`. Uma coluna por status: cabeçalho `span.gg-badge.gg-badge-${s}` com `ROTULO[s]` + contador `total`; cards `<a class="gg-card quadro-card" href="#/orcamentos/${id}">` com `#id`, `clienteNome`, `placa · veiculo`, `span.gg-dinheiro` do `total`; vazio → `div.gg-vazio` "nenhum"; `total > itens.length` → `p.gg-texto-suave` "e mais N". Qualquer erro → `div.gg-alerta.gg-alerta-erro` com `mensagemErro`.
- [ ] **Passo 3:** CSS: `.quadro { display:grid; grid-auto-flow:column; grid-auto-columns:260px; gap:16px; overflow-x:auto; }`, `.quadro-coluna` com fundo leve e `.gg-pilha` para os cards, `.quadro-card { display:block; text-decoration:none; color:inherit }`.
- [ ] **Passo 4: Verificar** em `npm run dev:falso`: 6 colunas na ordem, contadores batem com a semente, clique no card abre `#/orcamentos/{id}`; largura 375 px rola na horizontal. Parar o `dev:falso` e rodar `npm run dev` sem API → aparece o alerta de erro (não tela branca).
- [ ] **Passo 5:** Commit: `feat: quadro de orçamentos por status`

---

### Tarefa 5: Novo orçamento (`#/novo`)

**Files:**
- Modify: `frontend/src/telas/novo.js`

**Interfaces:**
- Consumes: `api`; `esc, normalizarPlaca, mensagemErro`.

- [ ] **Passo 1:** Link "← Quadro" (`href="#/"`), `h1.gg-titulo` "Novo orçamento", `form.gg-form` com 4 `div.gg-campo` (label + input + `small` vazio): `clienteNome` "Nome do cliente" `required`, `clienteTelefone` "Telefone" `type="tel"`, `placa` "Placa" `required`, `veiculo` "Veículo (modelo/ano)"; `div.gg-acoes` com `<a class="gg-btn gg-btn-secundario" href="#/">Cancelar</a>` e `button.gg-btn.gg-btn-primario` "Abrir orçamento". Labels com `for`/`id`.
- [ ] **Passo 2:** `submit`: `preventDefault`, botão `disabled`, limpa `gg-invalido`, `api('api/orcamentos', {method:'POST', body:{clienteNome, clienteTelefone, placa: normalizarPlaca(placa), veiculo}})` → `location.hash = \`#/orcamentos/${r.id}\``. Em `ErroApi` 400 com `dados.errors`: para cada campo, `gg-invalido` no `gg-campo` e a 1ª mensagem no `small` (via `textContent`). Outros erros: alerta `gg-alerta-erro` acima do form. Sempre reabilita o botão no `finally`.
- [ ] **Passo 3: Verificar** em `dev:falso`: abrir com nome `<b>Zé</b>` e placa ` abc 1d23 ` → cai em `#/orcamentos/{novo id}`; no quadro aparece em Rascunho com o nome literal e placa `ABC1D23`. Remover o `required` pelo DevTools e enviar vazio → campos marcados com a mensagem do 400.
- [ ] **Passo 4:** Commit: `feat: formulário de novo orçamento`

---

### Tarefa 6: Tela do orçamento (`#/orcamentos/{id}`)

**Files:**
- Modify: `frontend/src/telas/orcamento.js`

**Interfaces:**
- Consumes: `api`; `esc, dinheiro, data, ROTULO, PROXIMO, mensagemErro`.

- [ ] **Passo 1: Carregar e desenhar.** `GET api/orcamentos/${id}`. 404 → `div.gg-vazio` "Orçamento não encontrado" + link "Voltar ao quadro". Senão, conforme o desenho da spec:
  - link "← Quadro"; `gg-barra` com `h1.gg-titulo` "Orçamento #id", badge do status, `gg-espaco`, botões de ação;
  - linha `gg-texto-suave`: cliente · telefone · placa · veículo · "aberto por {criadoPor} em {data}";
  - `div` de alerta (vazio);
  - tabela `gg-tabela-rolagem > table.gg-tabela`: Tipo (Peça/Serviço), Descrição, Qtd, Valor unit., Subtotal (`gg-num` nos números), e coluna ✕ (`button.gg-btn.gg-btn-perigo.gg-btn-pequeno`, `aria-label="Remover {descricao}"`) só em `rascunho`; sem itens → `gg-vazio` "Nenhum item — inclua peças e serviços abaixo.";
  - "Total" + `span.gg-dinheiro` com `total` do servidor;
  - em `rascunho`, `form.gg-form` "Incluir item": `tipo` select (peca/servico), `descricao` required, `quantidade` `type=number min=1 step=1 value=1` required, `valorUnitario` `type=number min=0 step=0.01` required, botão "Incluir".
- [ ] **Passo 2: Ações.** Uma função `agir(promessa)` local: desabilita todos os botões da tela, aguarda, e então **redesenha com novo GET**; em erro, mostra `mensagemErro` no alerta e reabilita. Botões por status:
  - `rascunho`: **Recusar** (`gg-btn-perigo`, `confirm('Recusar o orçamento #id?')`) → `POST .../status {status:'recusado'}`; **Aprovar** (`gg-btn-primario`) → `POST .../aprovar`.
  - `aprovado`/`em_execucao`/`pronto`: um botão `gg-btn-primario` com `PROXIMO[status].rotulo` → `POST .../status {status: PROXIMO[status].status}`.
  - `entregue`/`recusado`: nenhum.
  - ✕ → `DELETE .../itens/{itemId}`; "Incluir" → `POST .../itens {tipo, refId:null, descricao, quantidade: Number, valorUnitario: Number}`.
- [ ] **Passo 3: Verificar** em `dev:falso`:
  - rascunho vazio: Aprovar → alerta "Orçamento sem itens";
  - incluir 3 × 25,90 e 1 × 0,10 → total R$ 77,80; remover um → total atualiza;
  - Aprovar → Iniciar execução → Marcar pronto → Entregar; badge muda a cada passo; em `entregue` sem botões e sem form; no quadro o card mudou de coluna;
  - `#/orcamentos/abc` e `#/orcamentos/999` → "Orçamento não encontrado";
  - clique duplo rápido em Aprovar → só uma chamada (aba Network).
- [ ] **Passo 4:** Commit: `feat: tela do orçamento com itens, total e ações`

---

### Tarefa 7: Conferência final

- [ ] **Passo 1:** `cd frontend && npm test` → tudo PASS.
- [ ] **Passo 2:** `npm run build` → sem erro; `grep -r "criarApiFalsa\|api-falsa" dist/` → vazio.
- [ ] **Passo 3:** Percorrer o fluxo completo da spec em `dev:falso` uma vez (novo → itens → aprovar → entregar) em 1280 px e 375 px.
- [ ] **Passo 4:** Se algo mudou, commit `fix: ...`; senão nada a commitar.
