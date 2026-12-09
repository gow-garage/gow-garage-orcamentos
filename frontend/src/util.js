// Utilitários das telas (sem importar a lib, para rodar no node --test).

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Todo texto vindo da API ou do usuário passa por aqui antes de ir para innerHTML. */
export const esc = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const dinheiro = (n) => REAIS.format(n)
export const data = (iso) => new Date(iso).toLocaleDateString('pt-BR')
export const normalizarPlaca = (p) => String(p ?? '').replace(/[\s-]+/g, '').toUpperCase()
/** Padrão antigo (ABC1234) ou Mercosul (ABC1D23). */
export const placaValida = (p) => /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(normalizarPlaca(p))

/** (11) 98888-0000 ou (11) 3333-4444, formatando enquanto digita. */
export function mascaraTelefone(texto) {
  const bruto = String(texto ?? '')
  let d = bruto.replace(/\D/g, '')
  // colado com código do país (+55 11 ..., 5511...); "(55) ..." já mascarado é DDD 55, não país
  if (d.length > 11 && /^\s*\+?55/.test(bruto)) d = d.slice(2)
  d = d.slice(0, 11)
  if (!d) return ''
  if (d.length <= 2) return `(${d}`
  const corte = d[2] === '9' ? 7 : 6 // celular começa com 9 e tem 9 dígitos depois do DDD; fixo, 8
  return d.length <= corte ? `(${d.slice(0, 2)}) ${d.slice(2)}` : `(${d.slice(0, 2)}) ${d.slice(2, corte)}-${d.slice(corte)}`
}

export const STATUS = ['rascunho', 'aprovado', 'em_execucao', 'pronto', 'entregue', 'recusado']
export const ROTULO = {
  rascunho: 'Rascunho',
  aprovado: 'Aprovado',
  em_execucao: 'Em execução',
  pronto: 'Pronto',
  entregue: 'Entregue',
  recusado: 'Recusado',
}
export const PROXIMO = {
  aprovado: { status: 'em_execucao', rotulo: 'Iniciar execução' },
  em_execucao: { status: 'pronto', rotulo: 'Marcar pronto' },
  pronto: { status: 'entregue', rotulo: 'Entregar' },
}

/** Mensagem de um ErroApi (title + detail do ProblemDetails), já escapada. */
export const mensagemErro = (erro) => {
  const detail = erro?.dados?.detail
  return esc(detail ? `${erro.message} — ${detail}` : erro?.message)
}
