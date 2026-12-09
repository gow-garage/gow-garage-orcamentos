import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esc, dinheiro, normalizarPlaca, mensagemErro, STATUS, ROTULO, PROXIMO } from './util.js'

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
