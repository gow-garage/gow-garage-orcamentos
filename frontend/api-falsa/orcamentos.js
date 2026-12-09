// API FALSA de orçamentos — só para o "npm run dev:falso" (ligada no vite.config.js).
// Imita o contrato do GOW-GARAGE.md §3. Estado em memória: some ao reiniciar o Vite.
// Fica fora de src/ para nunca entrar no bundle de produção.

const TRANSICOES = {
  rascunho: ['recusado'], // rascunho -> aprovado só pelo /aprovar
  aprovado: ['em_execucao'],
  em_execucao: ['pronto'],
  pronto: ['entregue'],
}

// catálogo do "módulo Peças" falso (mesmo formato da lista de /api/pecas)
const PECAS = [
  { id: 1, codigo: 'FLT-OLEO-0001', nome: 'Filtro de óleo', precoVenda: 25.9, quantidade: 40 },
  { id: 2, codigo: 'FLT-AR-0002', nome: 'Filtro de ar', precoVenda: 39.9, quantidade: 18 },
  { id: 3, codigo: 'FLT-COMB-0003', nome: 'Filtro de combustível', precoVenda: 32.5, quantidade: 2 },
  { id: 4, codigo: 'OLEO-5W30-0004', nome: 'Óleo 5W30 (litro)', precoVenda: 42.5, quantidade: 120 },
  { id: 5, codigo: 'FREIO-PAST-0005', nome: 'Pastilha de freio dianteira', precoVenda: 189.9, quantidade: 6 },
  { id: 6, codigo: 'BAT-60AH-0006', nome: 'Bateria 60Ah', precoVenda: 489, quantidade: 0 },
  { id: 7, codigo: 'CORR-DENT-0007', nome: 'Correia dentada', precoVenda: 230, quantidade: 5 },
]

// catálogo do "módulo Serviços" falso (campos que a nossa API repassa de /api/servicos)
const SERVICOS = [
  { id: 1, nome: 'Troca de óleo', categoria: 'Manutenção', tempoEstimadoMin: 30, valor: 60 },
  { id: 2, nome: 'Troca de pastilhas', categoria: 'Freios', tempoEstimadoMin: 60, valor: 120 },
  { id: 3, nome: 'Troca de correia dentada', categoria: 'Motor', tempoEstimadoMin: 180, valor: 350 },
  { id: 4, nome: 'Alinhamento e balanceamento', categoria: 'Suspensão', tempoEstimadoMin: 50, valor: 150 },
  { id: 5, nome: 'Diagnóstico elétrico', categoria: 'Elétrica', tempoEstimadoMin: 40, valor: 90 },
]

const problema = (status, title, extra = {}) => ({ status, corpo: { title, status, ...extra } })
const naoEncontrado = () => problema(404, 'Não encontrado')
const validacao = (errors) => problema(400, 'Dados inválidos', { errors })
const ok = (corpo, status = 200) => ({ status, corpo: structuredClone(corpo) })

function semente() {
  const dias = (n) => new Date(Date.UTC(2026, 11, 9 - n, 13)).toISOString()
  const i = (tipo, descricao, quantidade, valorUnitario) => ({ tipo, refId: null, descricao, quantidade, valorUnitario })
  const o = (clienteNome, clienteTelefone, placa, veiculo, status, d, itens) =>
    ({ clienteNome, clienteTelefone, placa, veiculo, status, criadoEm: dias(d), criadoPor: 'dev', itens })
  return [
    o('Ana Souza', '11 98888-0000', 'ABC1D23', 'VW Gol 1.6 2015', 'rascunho', 0, []),
    o('Bruno Lima', '11 97777-1111', 'FGH2J34', 'Fiat Uno 1.0 2012', 'rascunho', 1, [
      i('peca', 'Pastilha de freio dianteira', 1, 189.9), i('servico', 'Troca de pastilhas', 1, 120)]),
    o('Carla Mendes', '11 96666-2222', 'KLM3N45', 'Chevrolet Onix 1.4 2018', 'aprovado', 2, [
      i('peca', 'Filtro de óleo', 1, 25.9), i('peca', 'Óleo 5W30 (litro)', 4, 42.5), i('servico', 'Troca de óleo', 1, 60)]),
    o('Diego Rocha', '11 95555-3333', 'PQR4S56', 'Honda Civic 2.0 2017', 'em_execucao', 3, [
      i('peca', 'Correia dentada', 1, 230), i('servico', 'Troca de correia dentada', 1, 350)]),
    o('Elisa Prado', '11 94444-4444', 'TUV5W67', 'Toyota Corolla 2.0 2020', 'em_execucao', 4, [
      i('servico', 'Alinhamento e balanceamento', 1, 150)]),
    o('Fábio Nunes', '11 93333-5555', 'XYZ6A78', 'Renault Sandero 1.6 2016', 'pronto', 5, [
      i('peca', 'Bateria 60Ah', 1, 489), i('servico', 'Diagnóstico elétrico', 1, 90)]),
    o('Gabriela Reis', '11 92222-6666', 'BCD7E89', 'Hyundai HB20 1.0 2019', 'entregue', 8, [
      i('peca', 'Amortecedor traseiro', 2, 310), i('servico', 'Troca de amortecedores', 1, 280)]),
    o('Henrique Dias', '11 91111-7777', 'EFG8H90', 'Ford Ka 1.0 2014', 'recusado', 10, [
      i('peca', 'Embreagem (kit)', 1, 890), i('servico', 'Troca de embreagem', 1, 450)]),
  ]
}

export function criarApiFalsa(orcamentos = semente()) {
  let proxOrc = 1
  let proxItem = 1
  const banco = orcamentos.map((o) => {
    const novo = { ...o, id: proxOrc++, itens: (o.itens || []).map((it) => ({ ...it, id: proxItem++ })) }
    novo.total = somar(novo.itens)
    return novo
  })

  const achar = (id) => (/^\d+$/.test(id) ? banco.find((o) => o.id === Number(id)) : undefined)
  const resumo = ({ itens, ...o }) => o

  function listar(q) {
    const status = q.get('status')
    const placa = (q.get('placa') || '').toUpperCase()
    const pagina = Math.max(1, Number(q.get('pagina')) || 1)
    const tamanho = Math.min(100, Math.max(1, Number(q.get('tamanho')) || 20))
    const filtrados = banco
      .filter((o) => (!status || o.status === status) && (!placa || o.placa.includes(placa)))
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    const itens = filtrados.slice((pagina - 1) * tamanho, pagina * tamanho).map(resumo)
    return ok({ itens, pagina, tamanho, total: filtrados.length })
  }

  function criar(c = {}) {
    const errors = {}
    if (!String(c.clienteNome ?? '').trim()) errors.clienteNome = ['obrigatório']
    const placa = String(c.placa ?? '').replace(/[\s-]+/g, '').toUpperCase()
    if (!placa) errors.placa = ['obrigatório']
    else if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa)) errors.placa = ['formato inválido (ABC1234 ou ABC1D23)']
    if (Object.keys(errors).length) return validacao(errors)
    const o = {
      id: proxOrc++, clienteNome: c.clienteNome.trim(), clienteTelefone: c.clienteTelefone ?? '',
      placa, veiculo: c.veiculo ?? '', status: 'rascunho', total: 0,
      criadoEm: new Date().toISOString(), criadoPor: 'dev', itens: [],
    }
    banco.push(o)
    return ok(resumo(o), 201)
  }

  function incluirItem(o, c = {}) {
    if (o.status !== 'rascunho') return problema(409, 'Orçamento não está em rascunho', { detail: `Status atual: ${o.status}.` })
    const errors = {}
    if (!['peca', 'servico'].includes(c.tipo)) errors.tipo = ['use peca ou servico']
    if (!String(c.descricao ?? '').trim()) errors.descricao = ['obrigatório']
    if (!Number.isInteger(c.quantidade) || c.quantidade < 1) errors.quantidade = ['inteiro maior ou igual a 1']
    if (typeof c.valorUnitario !== 'number' || !(c.valorUnitario >= 0)) errors.valorUnitario = ['maior ou igual a 0']
    if (Object.keys(errors).length) return validacao(errors)
    const item = { id: proxItem++, tipo: c.tipo, refId: c.refId ?? null, descricao: c.descricao.trim(), quantidade: c.quantidade, valorUnitario: c.valorUnitario }
    o.itens.push(item)
    o.total = somar(o.itens)
    return ok(item, 201)
  }

  function removerItem(o, itemId) {
    if (o.status !== 'rascunho') return problema(409, 'Orçamento não está em rascunho', { detail: `Status atual: ${o.status}.` })
    const i = o.itens.findIndex((it) => String(it.id) === itemId)
    if (i < 0) return naoEncontrado()
    o.itens.splice(i, 1)
    o.total = somar(o.itens)
    return { status: 204, corpo: null }
  }

  function aprovar(o) {
    if (o.status !== 'rascunho') return problema(409, 'Transição inválida', { detail: `${o.status} → aprovado não vale.` })
    if (!o.itens.length) return problema(409, 'Orçamento sem itens', { detail: 'Inclua ao menos um item antes de aprovar.' })
    o.status = 'aprovado'
    // a API real devolve o aviso quando não consegue lançar no Financeiro
    return ok({ orcamento: resumo(o), aviso: null })
  }

  function mudarStatus(o, c = {}) {
    if (!(TRANSICOES[o.status] || []).includes(c.status))
      return problema(409, 'Transição inválida', { detail: `${o.status} → ${c.status} não vale.` })
    o.status = c.status
    return ok(resumo(o))
  }

  // imita /buscar-peca e /buscar-servico: menos de 2 letras → lista vazia; até 10 resultados
  function buscar(catalogo, campos, q) {
    const busca = (q.get('busca') || '').trim().toLowerCase()
    const itens = busca.length < 2 ? [] :
      catalogo.filter((x) => campos.map((c) => x[c]).join(' ').toLowerCase().includes(busca)).slice(0, 10)
    return ok({ itens, aviso: null })
  }

  function tratar(metodo, url, corpo) {
    const u = new URL(url, 'http://x')
    const p = u.pathname.replace(/\/+$/, '').split('/').slice(1) // ['api','orcamentos',id,acao,itemId]
    if (p[0] !== 'api' || p[1] !== 'orcamentos') return naoEncontrado()
    if (metodo === 'GET' && p.length === 3 && p[2] === 'buscar-peca') return buscar(PECAS, ['nome', 'codigo'], u.searchParams)
    if (metodo === 'GET' && p.length === 3 && p[2] === 'buscar-servico') return buscar(SERVICOS, ['nome', 'categoria'], u.searchParams)
    const rota = `${metodo} ${p.slice(3).join('/')}`
    if (p.length === 2) {
      if (metodo === 'GET') return listar(u.searchParams)
      if (metodo === 'POST') return criar(corpo)
      return naoEncontrado()
    }
    const o = achar(p[2])
    if (!o) return naoEncontrado()
    if (rota === 'GET ') return ok(o)
    if (rota === 'POST itens') return incluirItem(o, corpo)
    if (metodo === 'DELETE' && p[3] === 'itens' && p.length === 5) return removerItem(o, p[4])
    if (rota === 'POST aprovar') return aprovar(o)
    if (rota === 'POST status') return mudarStatus(o, corpo)
    return naoEncontrado()
  }

  return { tratar }
}

// dinheiro em centavos para não acumular erro de ponto flutuante
function somar(itens) {
  return Math.round(itens.reduce((s, it) => s + it.quantidade * it.valorUnitario * 100, 0)) / 100
}
