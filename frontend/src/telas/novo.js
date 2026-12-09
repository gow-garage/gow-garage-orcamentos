import { api, ErroApi } from 'gow-garage-ui'
import { normalizarPlaca, placaValida, mascaraTelefone, mensagemErro } from '../util.js'

const MSG_PLACA = 'Placa inválida — use ABC1234 ou ABC1D23'

const campo = (nome, rotulo, extra = '') => `
  <div class="gg-campo" data-campo="${nome}">
    <label for="novo-${nome}">${rotulo}</label>
    <input id="novo-${nome}" name="${nome}" ${extra} />
    <small></small>
  </div>`

export async function desenhar(el) {
  el.innerHTML = `
    <p><a href="#/">← Quadro</a></p>
    <h1 class="gg-titulo">Novo orçamento</h1>
    <div id="novo-alerta"></div>
    <form class="gg-form">
      ${campo('clienteNome', 'Nome do cliente *', 'required autocomplete="off"')}
      ${campo('clienteTelefone', 'Telefone', 'type="tel" inputmode="numeric" placeholder="(11) 98888-0000" autocomplete="off"')}
      ${campo('placa', 'Placa *', 'required placeholder="ABC1D23" autocomplete="off"')}
      ${campo('veiculo', 'Veículo (modelo/ano)')}
      <div class="gg-acoes">
        <a class="gg-btn gg-btn-secundario" href="#/">Cancelar</a>
        <button class="gg-btn gg-btn-primario" type="submit">Abrir orçamento</button>
      </div>
    </form>`

  const form = el.querySelector('form')
  const alerta = el.querySelector('#novo-alerta')
  const marcar = (nome, msg) => {
    const c = form.querySelector(`[data-campo="${nome}"]`)
    c.classList.toggle('gg-invalido', !!msg)
    c.querySelector('small').textContent = msg || ''
  }

  form.clienteTelefone.addEventListener('input', () => {
    form.clienteTelefone.value = mascaraTelefone(form.clienteTelefone.value)
  })
  // avisa ao sair do campo; some assim que a placa fica válida
  form.placa.addEventListener('blur', () => {
    if (form.placa.value.trim()) marcar('placa', placaValida(form.placa.value) ? '' : MSG_PLACA)
  })
  form.placa.addEventListener('input', () => {
    if (placaValida(form.placa.value)) marcar('placa', '')
  })
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    form.querySelectorAll('.gg-campo').forEach((c) => marcar(c.dataset.campo, ''))
    if (!placaValida(form.placa.value)) {
      marcar('placa', MSG_PLACA)
      return form.placa.focus()
    }
    const botao = form.querySelector('button[type="submit"]')
    botao.disabled = true
    alerta.innerHTML = ''
    const f = new FormData(form)
    try {
      const r = await api('api/orcamentos', {
        method: 'POST',
        body: {
          clienteNome: f.get('clienteNome').trim(),
          clienteTelefone: f.get('clienteTelefone').trim(),
          placa: normalizarPlaca(f.get('placa')),
          veiculo: f.get('veiculo').trim(),
        },
      })
      location.hash = `#/orcamentos/${r.id}`
    } catch (erro) {
      const errors = erro instanceof ErroApi && erro.status === 400 ? erro.dados?.errors : null
      const campos = Object.entries(errors || {}).filter(([nome]) => form.querySelector(`[data-campo="${nome}"]`))
      if (campos.length) {
        for (const [nome, msgs] of campos) marcar(nome, msgs[0])
      } else {
        alerta.innerHTML = `<div class="gg-alerta gg-alerta-erro">${mensagemErro(erro)}</div>`
      }
    } finally {
      botao.disabled = false
    }
  })
}
