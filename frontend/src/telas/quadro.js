import { api } from 'gow-garage-ui'
import { esc, dinheiro, STATUS, ROTULO, mensagemErro } from '../util.js'

const cartao = (o) => `
  <a class="gg-card quadro-card" href="#/orcamentos/${o.id}">
    <strong>#${o.id} ${esc(o.clienteNome)}</strong>
    <div class="gg-texto-suave">${esc(o.placa)}${o.veiculo ? ` · ${esc(o.veiculo)}` : ''}</div>
    <div class="gg-dinheiro">${dinheiro(o.total)}</div>
  </a>`

const coluna = (status, pagina) => `
  <section class="quadro-coluna" aria-label="${ROTULO[status]}">
    <h2 class="quadro-cabecalho">
      <span class="gg-badge gg-badge-${status}">${ROTULO[status]}</span>
      <span class="gg-texto-suave">${pagina.total}</span>
    </h2>
    <div class="gg-pilha">
      ${pagina.itens.length ? pagina.itens.map(cartao).join('') : '<div class="gg-vazio">nenhum</div>'}
      ${pagina.total > pagina.itens.length ? `<p class="gg-texto-suave">e mais ${pagina.total - pagina.itens.length}</p>` : ''}
    </div>
  </section>`

export async function desenhar(el) {
  el.innerHTML = `
    <div class="gg-barra">
      <h1 class="gg-titulo">Orçamentos e OS</h1>
      <span class="gg-espaco"></span>
      <a class="gg-btn gg-btn-primario" href="#/novo">+ Novo orçamento</a>
    </div>
    <div id="quadro" class="gg-carregando">carregando...</div>`
  const quadro = el.querySelector('#quadro')
  try {
    const paginas = await Promise.all(STATUS.map((s) => api(`api/orcamentos?status=${s}&tamanho=20`)))
    quadro.className = 'quadro'
    quadro.innerHTML = STATUS.map((s, i) => coluna(s, paginas[i])).join('')
  } catch (erro) {
    quadro.className = ''
    quadro.innerHTML = `<div class="gg-alerta gg-alerta-erro">Não foi possível carregar os orçamentos: ${mensagemErro(erro)}</div>`
  }
}
