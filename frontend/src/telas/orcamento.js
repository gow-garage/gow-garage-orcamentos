import { api, ErroApi } from 'gow-garage-ui'
import { esc, dinheiro, data, ROTULO, PROXIMO, mensagemErro } from '../util.js'

const TIPO = { peca: 'Peça', servico: 'Serviço' }

function botoes(o) {
  if (o.status === 'rascunho')
    return `<button class="gg-btn gg-btn-perigo" data-acao="recusar">Recusar</button>
            <button class="gg-btn gg-btn-primario" data-acao="aprovar">Aprovar</button>`
  const p = PROXIMO[o.status]
  return p ? `<button class="gg-btn gg-btn-primario" data-acao="avancar">${p.rotulo}</button>` : ''
}

function tabela(o, editavel) {
  if (!o.itens.length) return '<div class="gg-vazio">Nenhum item — inclua peças e serviços abaixo.</div>'
  const linhas = o.itens.map((it) => `
    <tr>
      <td>${TIPO[it.tipo] ?? esc(it.tipo)}</td>
      <td>${esc(it.descricao)}</td>
      <td class="gg-num">${esc(it.quantidade)}</td>
      <td class="gg-num">${dinheiro(it.valorUnitario)}</td>
      <td class="gg-num">${dinheiro(it.quantidade * it.valorUnitario)}</td>
      ${editavel ? `<td><button class="gg-btn gg-btn-perigo gg-btn-pequeno" data-remover="${esc(it.id)}" aria-label="Remover ${esc(it.descricao)}">✕</button></td>` : ''}
    </tr>`).join('')
  return `
    <div class="gg-tabela-rolagem"><table class="gg-tabela">
      <thead><tr><th>Tipo</th><th>Descrição</th><th class="gg-num">Qtd</th><th class="gg-num">Valor unit.</th><th class="gg-num">Subtotal</th>${editavel ? '<th></th>' : ''}</tr></thead>
      <tbody>${linhas}</tbody>
    </table></div>`
}

const formItem = `
  <h2 class="gg-card-titulo">Incluir item</h2>
  <form class="gg-form" id="form-item">
    <div class="gg-campo"><label for="item-tipo">Tipo</label>
      <select id="item-tipo" name="tipo"><option value="peca">Peça</option><option value="servico">Serviço</option></select></div>
    <div class="gg-campo"><label for="item-descricao">Descrição</label>
      <input id="item-descricao" name="descricao" required autocomplete="off" />
      <small>Digite 2 letras para buscar no catálogo de peças ou serviços</small></div>
    <div class="gg-campo"><label for="item-quantidade">Quantidade</label>
      <input id="item-quantidade" name="quantidade" type="number" min="1" step="1" value="1" required /></div>
    <div class="gg-campo"><label for="item-valor">Valor unitário (R$)</label>
      <input id="item-valor" name="valorUnitario" type="number" min="0" step="0.01" required /></div>
    <input type="hidden" name="refId" />
    <div class="gg-largo item-sugestoes" id="item-sugestoes" aria-live="polite"></div>
    <div class="gg-acoes"><button class="gg-btn gg-btn-primario" type="submit">Incluir</button></div>
  </form>`

// Busca no módulo Peças ou Serviços (via nossa API), conforme o tipo do item
const BUSCA = {
  peca: {
    rota: 'buscar-peca',
    rotulo: (p) => `${esc(p.codigo)} — ${esc(p.nome)} · ${dinheiro(p.precoVenda)} · estoque ${esc(p.quantidade)}`,
    valor: (p) => p.precoVenda,
    nada: 'Nenhuma peça encontrada — pode digitar o item.',
  },
  servico: {
    rota: 'buscar-servico',
    rotulo: (s) => `${esc(s.nome)}${s.categoria ? ` · ${esc(s.categoria)}` : ''} · ${esc(s.tempoEstimadoMin)} min · ${dinheiro(s.valor)}`,
    valor: (s) => s.valor,
    nada: 'Nenhum serviço encontrado — pode digitar o item.',
  },
}

// Digitar 2+ letras na descrição busca; escolher preenche descrição, valor e refId.
function buscaNoCatalogo(form) {
  const sug = form.querySelector('#item-sugestoes')
  let achados = []
  let tipoAchados
  let espera
  let pedido = 0
  const limpar = () => { sug.innerHTML = ''; achados = [] }

  const buscar = () => {
    form.refId.value = '' // texto ou tipo mudou: não é mais o item escolhido
    clearTimeout(espera)
    const busca = form.descricao.value.trim()
    const tipo = form.tipo.value
    const b = BUSCA[tipo]
    pedido++ // invalida respostas de buscas anteriores
    if (!b || busca.length < 2) return limpar()
    espera = setTimeout(async () => {
      const meu = ++pedido // só a resposta da última busca desenha
      try {
        const r = await api(`api/orcamentos/${b.rota}?busca=${encodeURIComponent(busca)}`)
        if (meu !== pedido) return
        achados = r.itens
        tipoAchados = tipo
        sug.innerHTML =
          (r.aviso ? `<div class="gg-alerta">${esc(r.aviso)}</div>` : '') +
          achados.map((x, i) => `
            <button type="button" class="gg-btn gg-btn-secundario gg-btn-pequeno" data-indice="${i}">${b.rotulo(x)}</button>`).join('') +
          (!r.aviso && !achados.length ? `<p class="gg-texto-suave">${b.nada}</p>` : '')
      } catch (erro) {
        if (meu === pedido) sug.innerHTML = `<div class="gg-alerta gg-alerta-erro">${mensagemErro(erro)}</div>`
      }
    }, 300)
  }

  form.descricao.addEventListener('input', buscar)
  form.tipo.addEventListener('change', buscar)

  sug.addEventListener('click', (ev) => {
    const x = achados[ev.target.closest('[data-indice]')?.dataset.indice]
    if (!x) return
    form.descricao.value = x.nome
    form.valorUnitario.value = BUSCA[tipoAchados].valor(x)
    form.refId.value = x.id
    limpar()
    form.quantidade.focus()
  })
}

export async function desenhar(el, { id }) {
  // resposta que chega depois de o usuário trocar de tela não pode desenhar por cima da nova
  const rota = location.hash
  const saiu = () => location.hash !== rota
  el.innerHTML = '<div class="gg-carregando">carregando...</div>'
  let o
  try {
    o = await api(`api/orcamentos/${encodeURIComponent(id)}`)
    if (saiu()) return
  } catch (erro) {
    if (saiu()) return
    el.innerHTML = erro instanceof ErroApi && erro.status === 404
      ? '<div class="gg-vazio">Orçamento não encontrado. <a href="#/">Voltar ao quadro</a></div>'
      : `<p><a href="#/">← Quadro</a></p><div class="gg-alerta gg-alerta-erro">${mensagemErro(erro)}</div>`
    return
  }

  const editavel = o.status === 'rascunho'
  const base = `api/orcamentos/${o.id}`
  el.innerHTML = `
    <p><a href="#/">← Quadro</a></p>
    <div class="gg-barra">
      <h1 class="gg-titulo">Orçamento #${o.id}</h1>
      <span class="gg-badge gg-badge-${esc(o.status)}">${ROTULO[o.status] ?? esc(o.status)}</span>
      <span class="gg-espaco"></span>
      ${botoes(o)}
    </div>
    <p class="gg-texto-suave">${[o.clienteNome, o.clienteTelefone, o.placa, o.veiculo].filter(Boolean).map(esc).join(' · ')}
      · aberto por ${esc(o.criadoPor)} em ${data(o.criadoEm)}</p>
    <div id="orc-alerta"></div>
    <div class="gg-pilha">
      ${tabela(o, editavel)}
      <div class="gg-barra"><span class="gg-espaco"></span><strong>Total</strong>
        <span class="gg-dinheiro">${dinheiro(o.total)}</span></div>
      ${editavel ? `<div class="gg-card">${formItem}</div>` : ''}
    </div>`

  // toda ação: trava os botões, chama a API e redesenha com um GET novo (o total vem do servidor)
  async function agir(chamada) {
    el.querySelectorAll('button').forEach((b) => (b.disabled = true))
    try {
      const r = await chamada()
      if (saiu()) return
      await desenhar(el, { id })
      // ex.: aprovar com o Financeiro fora → "Lançar no financeiro: ..." (a ação valeu, mas falta algo à mão)
      if (r?.aviso && !saiu())
        el.querySelector('#orc-alerta')?.insertAdjacentHTML('beforeend', `<div class="gg-alerta">${esc(r.aviso)}</div>`)
    } catch (erro) {
      if (saiu()) return
      el.querySelector('#orc-alerta').innerHTML = `<div class="gg-alerta gg-alerta-erro">${mensagemErro(erro)}</div>`
      el.querySelectorAll('button').forEach((b) => (b.disabled = false))
    }
  }

  el.querySelector('[data-acao="aprovar"]')?.addEventListener('click', () =>
    agir(() => api(`${base}/aprovar`, { method: 'POST' })))
  el.querySelector('[data-acao="recusar"]')?.addEventListener('click', () => {
    if (confirm(`Recusar o orçamento #${o.id}?`))
      agir(() => api(`${base}/status`, { method: 'POST', body: { status: 'recusado' } }))
  })
  el.querySelector('[data-acao="avancar"]')?.addEventListener('click', () =>
    agir(() => api(`${base}/status`, { method: 'POST', body: { status: PROXIMO[o.status].status } })))
  el.querySelectorAll('[data-remover]').forEach((b) =>
    b.addEventListener('click', () => agir(() => api(`${base}/itens/${b.dataset.remover}`, { method: 'DELETE' }))))
  const formEl = el.querySelector('#form-item')
  if (formEl) buscaNoCatalogo(formEl)
  formEl?.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const f = new FormData(ev.target)
    agir(() => api(`${base}/itens`, {
      method: 'POST',
      body: {
        tipo: f.get('tipo'),
        refId: f.get('refId') ? Number(f.get('refId')) : null,
        descricao: f.get('descricao').trim(),
        quantidade: Number(f.get('quantidade')),
        valorUnitario: Number(f.get('valorUnitario')),
      },
    }))
  })
}
