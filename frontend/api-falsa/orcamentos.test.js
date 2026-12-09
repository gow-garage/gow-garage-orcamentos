import { test } from 'node:test'
import assert from 'node:assert/strict'
import { criarApiFalsa } from './orcamentos.js'

const novo = (api, corpo = { clienteNome: 'Ana', placa: 'ABC1D23' }) =>
  api.tratar('POST', '/api/orcamentos', corpo).corpo

const comItem = (api) => {
  const o = novo(api)
  api.tratar('POST', `/api/orcamentos/${o.id}/itens`, {
    tipo: 'peca', refId: null, descricao: 'Filtro', quantidade: 1, valorUnitario: 25.9,
  })
  return o
}

test('cria orçamento em rascunho', () => {
  const r = criarApiFalsa([]).tratar('POST', '/api/orcamentos', { clienteNome: 'Ana', placa: 'ABC1D23' })
  assert.equal(r.status, 201)
  assert.equal(r.corpo.status, 'rascunho')
  assert.equal(r.corpo.total, 0)
  assert.equal(r.corpo.criadoPor, 'dev')
})

test('valida POST de orçamento', () => {
  const r = criarApiFalsa([]).tratar('POST', '/api/orcamentos', { placa: '' })
  assert.equal(r.status, 400)
  assert.ok(r.corpo.errors.clienteNome)
  assert.ok(r.corpo.errors.placa)
})

test('valida formato da placa (antigo ou Mercosul)', () => {
  const api = criarApiFalsa([])
  const r = api.tratar('POST', '/api/orcamentos', { clienteNome: 'Ana', placa: 'AB-12' })
  assert.equal(r.status, 400)
  assert.ok(r.corpo.errors.placa)
  assert.equal(api.tratar('POST', '/api/orcamentos', { clienteNome: 'Ana', placa: 'abc-1234' }).corpo.placa, 'ABC1234')
})

test('soma itens sem erro de arredondamento', () => {
  const api = criarApiFalsa([])
  const o = novo(api)
  api.tratar('POST', `/api/orcamentos/${o.id}/itens`, { tipo: 'peca', descricao: 'Filtro', quantidade: 3, valorUnitario: 25.9 })
  api.tratar('POST', `/api/orcamentos/${o.id}/itens`, { tipo: 'servico', descricao: 'Ajuste', quantidade: 1, valorUnitario: 0.1 })
  const d = api.tratar('GET', `/api/orcamentos/${o.id}`).corpo
  assert.equal(d.total, 77.8)
  assert.equal(d.itens.length, 2)
})

test('valida item', () => {
  const api = criarApiFalsa([])
  const o = novo(api)
  const r = api.tratar('POST', `/api/orcamentos/${o.id}/itens`, { tipo: 'peca', descricao: '', quantidade: 0, valorUnitario: -1 })
  assert.equal(r.status, 400)
  assert.ok(r.corpo.errors.descricao)
  assert.ok(r.corpo.errors.quantidade)
  assert.ok(r.corpo.errors.valorUnitario)
})

test('remove item e recalcula', () => {
  const api = criarApiFalsa([])
  const o = comItem(api)
  const item = api.tratar('POST', `/api/orcamentos/${o.id}/itens`, { tipo: 'servico', descricao: 'Troca', quantidade: 2, valorUnitario: 10 }).corpo
  assert.equal(api.tratar('GET', `/api/orcamentos/${o.id}`).corpo.total, 45.9)
  const r = api.tratar('DELETE', `/api/orcamentos/${o.id}/itens/${item.id}`)
  assert.equal(r.status, 204)
  assert.equal(r.corpo, null)
  assert.equal(api.tratar('GET', `/api/orcamentos/${o.id}`).corpo.total, 25.9)
})

test('aprovar sem itens dá 409', () => {
  const api = criarApiFalsa([])
  const r = api.tratar('POST', `/api/orcamentos/${novo(api).id}/aprovar`)
  assert.equal(r.status, 409)
  assert.equal(r.corpo.title, 'Orçamento sem itens')
})

test('percorre o fluxo inteiro', () => {
  const api = criarApiFalsa([])
  const o = comItem(api)
  const aprovado = api.tratar('POST', `/api/orcamentos/${o.id}/aprovar`)
  assert.equal(aprovado.status, 200)
  // mesmo formato da API real: { orcamento, aviso }
  assert.equal(aprovado.corpo.orcamento.status, 'aprovado')
  assert.equal(aprovado.corpo.aviso, null)
  for (const status of ['em_execucao', 'pronto', 'entregue']) {
    const r = api.tratar('POST', `/api/orcamentos/${o.id}/status`, { status })
    assert.equal(r.status, 200)
    assert.equal(r.corpo.status, status)
  }
})

test('transição inválida dá 409', () => {
  const api = criarApiFalsa([])
  const o = comItem(api)
  assert.equal(api.tratar('POST', `/api/orcamentos/${o.id}/status`, { status: 'pronto' }).status, 409)
  assert.equal(api.tratar('POST', `/api/orcamentos/${o.id}/status`, { status: 'aprovado' }).status, 409)
  assert.equal(api.tratar('POST', `/api/orcamentos/${o.id}/status`, { status: 'recusado' }).status, 200)
})

test('item fora de rascunho dá 409', () => {
  const api = criarApiFalsa([])
  const o = comItem(api)
  api.tratar('POST', `/api/orcamentos/${o.id}/aprovar`)
  const r = api.tratar('POST', `/api/orcamentos/${o.id}/itens`, { tipo: 'peca', descricao: 'X', quantidade: 1, valorUnitario: 1 })
  assert.equal(r.status, 409)
  const item = api.tratar('GET', `/api/orcamentos/${o.id}`).corpo.itens[0]
  assert.equal(api.tratar('DELETE', `/api/orcamentos/${o.id}/itens/${item.id}`).status, 409)
})

test('id inexistente ou não numérico dá 404', () => {
  const api = criarApiFalsa([])
  assert.equal(api.tratar('GET', '/api/orcamentos/999').status, 404)
  assert.equal(api.tratar('GET', '/api/orcamentos/abc').status, 404)
  assert.equal(api.tratar('POST', '/api/orcamentos/999/aprovar').status, 404)
})

test('lista filtra por status e conta', () => {
  const api = criarApiFalsa()
  const r = api.tratar('GET', '/api/orcamentos?status=rascunho&tamanho=20')
  assert.equal(r.status, 200)
  assert.ok(r.corpo.itens.length > 0)
  assert.ok(r.corpo.itens.every((o) => o.status === 'rascunho' && o.itens === undefined))
  assert.equal(r.corpo.total, r.corpo.itens.length)
  const todos = api.tratar('GET', '/api/orcamentos?tamanho=100').corpo
  assert.equal(new Set(todos.itens.map((o) => o.status)).size, 6)
})

test('buscar-peca acha por nome ou código, no formato do módulo Peças', () => {
  const api = criarApiFalsa([])
  const r = api.tratar('GET', '/api/orcamentos/buscar-peca?busca=filtro')
  assert.equal(r.status, 200)
  assert.equal(r.corpo.aviso, null)
  assert.ok(r.corpo.itens.length > 0)
  for (const p of r.corpo.itens) {
    assert.match(`${p.nome} ${p.codigo}`, /filtro/i)
    assert.deepEqual(Object.keys(p).sort(), ['codigo', 'id', 'nome', 'precoVenda', 'quantidade'])
  }
  assert.ok(api.tratar('GET', '/api/orcamentos/buscar-peca?busca=FLT').corpo.itens.length > 0)
})

test('buscar-servico acha por nome ou categoria, no formato do módulo Serviços', () => {
  const api = criarApiFalsa([])
  const r = api.tratar('GET', '/api/orcamentos/buscar-servico?busca=troca')
  assert.equal(r.status, 200)
  assert.equal(r.corpo.aviso, null)
  assert.ok(r.corpo.itens.length > 0)
  for (const s of r.corpo.itens) {
    assert.match(`${s.nome} ${s.categoria}`, /troca/i)
    assert.deepEqual(Object.keys(s).sort(), ['categoria', 'id', 'nome', 'tempoEstimadoMin', 'valor'])
  }
  assert.ok(api.tratar('GET', '/api/orcamentos/buscar-servico?busca=freios').corpo.itens.length > 0)
})

test('buscas com menos de 2 letras devolvem lista vazia', () => {
  for (const rota of ['buscar-peca', 'buscar-servico']) {
    const r = criarApiFalsa([]).tratar('GET', `/api/orcamentos/${rota}?busca=f`)
    assert.equal(r.status, 200)
    assert.deepEqual(r.corpo.itens, [])
  }
})

test('devolve cópias, não o estado interno', () => {
  const api = criarApiFalsa([])
  const o = novo(api)
  o.status = 'entregue'
  assert.equal(api.tratar('GET', `/api/orcamentos/${o.id}`).corpo.status, 'rascunho')
})
