import assert from 'node:assert/strict';
import { Transacao, Receita, Despesa, Carteira } from './domain.js';

// 1. Abstração: Transacao não pode ser instanciada diretamente
assert.throws(
  () =>
    new Transacao({
      descricao: 'Teste',
      valor: 100,
      data: '2026-11-10',
      categoria: 'Outros',
    }),
  /abstrata/
);

// 2. Herança + Polimorfismo + Encapsulamento
const r = new Receita({
  descricao: 'Salário mensal',
  valor: 4500,
  data: '2026-11-05',
  categoria: 'Salário',
});
assert.equal(r.calcularImpactoSaldo(), 4500);

const d1 = new Despesa({
  descricao: 'Supermercado',
  valor: 380.5,
  data: '2026-11-10',
  categoria: 'Alimentação',
  pago: true,
  formaPagamento: 'débito',
});
assert.equal(d1.calcularImpactoSaldo(), -380.5);

const d2 = new Despesa({
  descricao: 'Internet',
  valor: 120,
  data: '2026-11-20',
  categoria: 'Moradia',
  pago: false,
  formaPagamento: 'boleto',
});
assert.equal(d2.pago, false);
d2.marcarComoPago();
assert.equal(d2.pago, true);

// Encapsulamento: valor negativo deve falhar
assert.throws(() => {
  d2.valor = -10;
}, /positivo/);

// 3. Carteira: polimorfismo, balanço mensal e filtros
const carteira = new Carteira([r, d1]);
const d3 = new Despesa({
  descricao: 'Luz',
  valor: 200,
  data: '2026-11-25',
  categoria: 'Moradia',
  pago: false,
  formaPagamento: 'boleto',
});
carteira.adicionarTransacao(d3);

const previsto = carteira.calcularBalancoMensal(11, 2026, false);
assert.equal(previsto.balanco, 3919.5);
assert.equal(previsto.pendentes, 200);

const efetivado = carteira.calcularBalancoMensal(11, 2026, true);
assert.equal(efetivado.balanco, 4119.5);

assert.equal(carteira.filtrarPorCategoria('alimentação').length, 1);
assert.equal(carteira.filtrarDespesasPendentes().length, 1);

console.log('Todos os testes POO de domain.js passaram!');
