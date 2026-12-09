import './token-dev.js' // primeiro: token de dev (só no npm run dev)
import 'gow-garage-ui' // registra o <gow-garage-shell> e injeta o CSS gg-*
import './estilo.css'
import * as quadro from './telas/quadro.js'
import * as novo from './telas/novo.js'
import * as orcamento from './telas/orcamento.js'

// Rotas por #hash: #/ quadro · #/novo · #/orcamentos/{id}
function rotear() {
  const caminho = location.hash.replace(/^#/, '') || '/'
  const el = document.getElementById('tela')
  const m = caminho.match(/^\/orcamentos\/([^/]+)$/)
  if (caminho === '/') return quadro.desenhar(el, {})
  if (caminho === '/novo') return novo.desenhar(el, {})
  if (m) return orcamento.desenhar(el, { id: m[1] })
  location.hash = '#/'
}

addEventListener('hashchange', rotear)
rotear()
