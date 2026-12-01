package finance

import (
	"testing"
	"time"
)

func TestInstanciarTransacaoValidacao(t *testing.T) {
	if _, err := InstanciarTransacao(RegistroTransacao{
		Tipo:      TipoReceita,
		Descricao: "",
		Valor:     100,
		Data:      "2026-11-10",
		Categoria: "Salário",
	}); err == nil {
		t.Fatal("esperava erro para descrição vazia")
	}

	if _, err := InstanciarTransacao(RegistroTransacao{
		Tipo:      TipoDespesa,
		Descricao: "Almoço",
		Valor:     -50,
		Data:      "2026-11-10",
		Categoria: "Alimentação",
	}); err == nil {
		t.Fatal("esperava erro para valor negativo")
	}
}

func TestCalcularBalancoMensalPolimorfismo(t *testing.T) {
	txs := []RegistroTransacao{
		{ID: "1", Tipo: TipoReceita, Descricao: "Salário", Valor: 3000, Data: "2026-11-05", Categoria: "Salário"},
		{ID: "2", Tipo: TipoDespesa, Descricao: "Mercado", Valor: 450, Data: "2026-11-12", Categoria: "Alimentação", Pago: true, FormaPagamento: "débito"},
		{ID: "3", Tipo: TipoDespesa, Descricao: "Energia", Valor: 200, Data: "2026-11-20", Categoria: "Moradia", Pago: false, FormaPagamento: "boleto"},
		{ID: "4", Tipo: TipoDespesa, Descricao: "Outro mês", Valor: 999, Data: "2026-10-15", Categoria: "Lazer", Pago: true, FormaPagamento: "PIX"},
	}

	previsto := CalcularBalancoMensal(txs, 11, 2026, false)
	if previsto != 2350 {
		t.Fatalf("balanço previsto esperado = 2350, obtido = %v", previsto)
	}

	efetivado := CalcularBalancoMensal(txs, 11, 2026, true)
	if efetivado != 2550 {
		t.Fatalf("balanço efetivado esperado = 2550, obtido = %v", efetivado)
	}
}

func TestFiltrarPorCategoria(t *testing.T) {
	txs := DefaultState(time.Date(2026, 11, 30, 10, 0, 0, 0, time.UTC)).Transacoes
	moradia := FiltrarPorCategoria(txs, "moradia")
	if len(moradia) == 0 {
		t.Fatal("esperava encontrar transações na categoria Moradia")
	}
	for _, item := range moradia {
		if item.Categoria != "Moradia" {
			t.Fatalf("categoria inesperada: %s", item.Categoria)
		}
	}
}
