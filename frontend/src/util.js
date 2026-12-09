// Utilitários das telas (sem importar a lib, para rodar no node --test).

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Todo texto vindo da API ou do usuário passa por aqui antes de ir para innerHTML. */
export const esc = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const dinheiro = (n) => REAIS.format(n)
export const data = (iso) => new Date(iso).toLocaleDateString('pt-BR')
export const normalizarPlaca = (p) => String(p ?? '').replace(/\s+/g, '').toUpperCase()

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
