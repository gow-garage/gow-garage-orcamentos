import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esc, dinheiro, normalizarPlaca, placaValida, mascaraTelefone, mensagemErro, STATUS, ROTULO, PROXIMO } from './util.js'

test('esc escapa HTML', () => {
  assert.equal(esc('<b>"Zé" & \'Cia\'</b>'), '&lt;b&gt;&quot;Zé&quot; &amp; &#39;Cia&#39;&lt;/b&gt;')
  assert.equal(esc(null), '')
  assert.equal(esc(undefined), '')
  assert.equal(esc(7), '7')
})

test('dinheiro em reais', () => {
  assert.equal(dinheiro(245.9).replace(/\s/g, ' '), 'R$ 245,90')
})

test('normalizarPlaca', () => {
  assert.equal(normalizarPlaca(' abc 1d23 '), 'ABC1D23')
  assert.equal(normalizarPlaca('abc-1234'), 'ABC1234')
})

test('placaValida aceita o padrão antigo e o Mercosul', () => {
  for (const p of ['ABC1234', 'ABC1D23', 'abc-1234', ' abc 1d23 ']) assert.equal(placaValida(p), true, p)
  for (const p of ['', 'AB1234', 'ABCD123', 'ABC12345', '1BC1234', 'ABC1DD3', 'ABC-12D4']) assert.equal(placaValida(p), false, p)
})

test('mascaraTelefone formata celular e fixo enquanto digita', () => {
  assert.equal(mascaraTelefone(''), '')
  assert.equal(mascaraTelefone('1'), '(1')
  assert.equal(mascaraTelefone('119'), '(11) 9')
  assert.equal(mascaraTelefone('1198888'), '(11) 98888')
  assert.equal(mascaraTelefone('1133334444'), '(11) 3333-4444')
  assert.equal(mascaraTelefone('11988880000'), '(11) 98888-0000')
  assert.equal(mascaraTelefone('(11) 98888-00001234'), '(11) 98888-0000')
  assert.equal(mascaraTelefone('tel 11 98888 0000'), '(11) 98888-0000')
  assert.equal(mascaraTelefone('+55 (11) 9.8888-0000'), '(11) 98888-0000') // colado com código do país
  assert.equal(mascaraTelefone('+55 11 3333-4444'), '(11) 3333-4444')
  assert.equal(mascaraTelefone('(55) 98888-00001'), '(55) 98888-0000') // DDD 55 + dígito a mais: mantém o DDD
})

test('mensagemErro junta detail e escapa', () => {
  assert.equal(mensagemErro({ message: 'Orçamento sem itens', dados: { detail: '<x>' } }), 'Orçamento sem itens — &lt;x&gt;')
  assert.equal(mensagemErro(new Error('Falhou <b>')), 'Falhou &lt;b&gt;')
})

test('status, rótulos e próximos passos', () => {
  assert.deepEqual(STATUS, ['rascunho', 'aprovado', 'em_execucao', 'pronto', 'entregue', 'recusado'])
  assert.ok(STATUS.every((s) => ROTULO[s]))
  assert.equal(ROTULO.em_execucao, 'Em execução')
  assert.deepEqual(PROXIMO.aprovado, { status: 'em_execucao', rotulo: 'Iniciar execução' })
  assert.deepEqual(PROXIMO.em_execucao, { status: 'pronto', rotulo: 'Marcar pronto' })
  assert.deepEqual(PROXIMO.pronto, { status: 'entregue', rotulo: 'Entregar' })
})
