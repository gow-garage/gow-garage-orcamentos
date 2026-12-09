import { api, ErroApi } from 'gow-garage-ui'
import { normalizarPlaca, mensagemErro } from '../util.js'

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
      ${campo('clienteTelefone', 'Telefone', 'type="tel"')}
      ${campo('placa', 'Placa *', 'required autocomplete="off"')}
      ${campo('veiculo', 'Veículo (modelo/ano)')}
      <div class="gg-acoes">
        <a class="gg-btn gg-btn-secundario" href="#/">Cancelar</a>
        <button class="gg-btn gg-btn-primario" type="submit">Abrir orçamento</button>
      </div>
    </form>`

  const form = el.querySelector('form')
  const alerta = el.querySelector('#novo-alerta')
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault()
    const botao = form.querySelector('button[type="submit"]')
    botao.disabled = true
    alerta.innerHTML = ''
    form.querySelectorAll('.gg-campo').forEach((c) => {
      c.classList.remove('gg-invalido')
      c.querySelector('small').textContent = ''
    })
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
        for (const [nome, msgs] of campos) {
          const c = form.querySelector(`[data-campo="${nome}"]`)
          c.classList.add('gg-invalido')
          c.querySelector('small').textContent = msgs[0]
        }
      } else {
        alerta.innerHTML = `<div class="gg-alerta gg-alerta-erro">${mensagemErro(erro)}</div>`
      }
    } finally {
      botao.disabled = false
    }
  })
}
