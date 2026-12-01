package finance

import (
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
)

// TipoTransacao define os tipos concretos derivados da classe abstrata Transacao.
type TipoTransacao string

const (
	TipoReceita TipoTransacao = "receita"
	TipoDespesa TipoTransacao = "despesa"
)

// Transacao representa o contrato da classe abstrata Transacao (Abstração + Polimorfismo).
type Transacao interface {
	GetID() string
	GetTipo() TipoTransacao
	GetDescricao() string
	GetValor() float64
	GetData() string
	GetCategoria() string
	CalcularImpactoSaldo() float64
}

// RegistroTransacao representa a serialização JSON unificada de Receita ou Despesa.
type RegistroTransacao struct {
	ID             string        `json:"id"`
	Tipo           TipoTransacao `json:"tipo"`
	Descricao      string        `json:"descricao"`
	Valor          float64       `json:"valor"`
	Data           string        `json:"data"`
	Categoria      string        `json:"categoria"`
	Pago           bool          `json:"pago,omitempty"`
	FormaPagamento string        `json:"formaPagamento,omitempty"`
}

// Receita herda a estrutura base de Transacao e soma ao saldo.
type Receita struct {
	RegistroTransacao
}

func (r Receita) GetID() string             { return r.ID }
func (r Receita) GetTipo() TipoTransacao    { return TipoReceita }
func (r Receita) GetDescricao() string      { return r.Descricao }
func (r Receita) GetValor() float64         { return r.Valor }
func (r Receita) GetData() string           { return r.Data }
func (r Receita) GetCategoria() string      { return r.Categoria }
func (r Receita) CalcularImpactoSaldo() float64 {
	return r.Valor
}

// Despesa herda de Transacao, adiciona pago e formaPagamento, e subtrai do saldo.
type Despesa struct {
	RegistroTransacao
}

func (d Despesa) GetID() string             { return d.ID }
func (d Despesa) GetTipo() TipoTransacao    { return TipoDespesa }
func (d Despesa) GetDescricao() string      { return d.Descricao }
func (d Despesa) GetValor() float64         { return d.Valor }
func (d Despesa) GetData() string           { return d.Data }
func (d Despesa) GetCategoria() string      { return d.Categoria }
func (d Despesa) CalcularImpactoSaldo() float64 {
	return -d.Valor
}

// MarcarComoPago atualiza o estado de quitação da despesa.
func (d *Despesa) MarcarComoPago() {
	d.Pago = true
}

// Configuracoes armazena preferências locais da carteira.
type Configuracoes struct {
	NomeUsuario  string  `json:"nomeUsuario"`
	LimiteMensal float64 `json:"limiteMensal"`
	LimiteCard   float64 `json:"limiteCard"`
	ModoCalculo  string  `json:"modoCalculo"` // "previsto" ou "efetivado"
	Tema         string  `json:"tema"`        // "claro" ou "escuro"
}

// CarteiraState representa o estado persistido no arquivo JSON local.
type CarteiraState struct {
	Configuracoes Configuracoes       `json:"configuracoes"`
	Transacoes    []RegistroTransacao `json:"transacoes"`
}

// InstanciarTransacao converte um registro validado na subclasse concreta (Receita ou Despesa).
func InstanciarTransacao(reg RegistroTransacao) (Transacao, error) {
	reg.Descricao = strings.TrimSpace(reg.Descricao)
	reg.Categoria = strings.TrimSpace(reg.Categoria)
	reg.Data = strings.TrimSpace(reg.Data)

	if reg.Descricao == "" {
		return nil, errors.New("descrição é obrigatória")
	}
	if math.IsNaN(reg.Valor) || math.IsInf(reg.Valor, 0) || reg.Valor <= 0 {
		return nil, errors.New("valor deve ser numérico positivo")
	}
	if _, err := time.Parse("2006-01-02", reg.Data); err != nil {
		return nil, errors.New("data deve estar no formato YYYY-MM-DD")
	}
	if reg.Categoria == "" {
		return nil, errors.New("categoria é obrigatória")
	}

	switch reg.Tipo {
	case TipoReceita:
		reg.Pago = true
		reg.FormaPagamento = ""
		return Receita{RegistroTransacao: reg}, nil
	case TipoDespesa:
		if strings.TrimSpace(reg.FormaPagamento) == "" {
			reg.FormaPagamento = "PIX"
		}
		return Despesa{RegistroTransacao: reg}, nil
	default:
		return nil, fmt.Errorf("tipo de transação inválido: %q", reg.Tipo)
	}
}

// CalcularBalancoMensal aplica polimorfismo somando CalcularImpactoSaldo() no período (mes, ano).
func CalcularBalancoMensal(transacoes []RegistroTransacao, mes int, ano int, apenasPagas bool) float64 {
	var total float64
	prefixo := fmt.Sprintf("%04d-%02d-", ano, mes)

	for _, reg := range transacoes {
		if !strings.HasPrefix(reg.Data, prefixo) {
			continue
		}
		if apenasPagas && reg.Tipo == TipoDespesa && !reg.Pago {
			continue
		}
		t, err := InstanciarTransacao(reg)
		if err != nil {
			continue
		}
		total += t.CalcularImpactoSaldo()
	}
	return math.Round(total*100) / 100
}

// FiltrarPorCategoria retorna as transações pertencentes à categoria solicitada.
func FiltrarPorCategoria(transacoes []RegistroTransacao, categoria string) []RegistroTransacao {
	cat := strings.ToLower(strings.TrimSpace(categoria))
	var out []RegistroTransacao
	for _, reg := range transacoes {
		if strings.ToLower(strings.TrimSpace(reg.Categoria)) == cat {
			out = append(out, reg)
		}
	}
	return out
}

// DefaultState gera dados iniciais coerentes para primeira execução.
func DefaultState(now time.Time) CarteiraState {
	y, m, _ := now.Date()
	ym := fmt.Sprintf("%04d-%02d", y, int(m))
	prevMonth := now.AddDate(0, -1, 0)
	py, pm, _ := prevMonth.Date()
	pym := fmt.Sprintf("%04d-%02d", py, int(pm))

	daysAgo := func(n int) string {
		return now.AddDate(0, 0, -n).Format("2006-01-02")
	}

	return CarteiraState{
		Configuracoes: Configuracoes{
			NomeUsuario:  "",
			LimiteMensal: 3500.00,
			LimiteCard:   10000.00,
			ModoCalculo:  "previsto",
			Tema:         "claro",
		},
		Transacoes: []RegistroTransacao{
			{
				ID:        "tx-1001",
				Tipo:      TipoReceita,
				Descricao: "Salário mensal",
				Valor:     5200.00,
				Data:      fmt.Sprintf("%s-01", ym),
				Categoria: "Salário",
			},
			{
				ID:        "tx-1002",
				Tipo:      TipoReceita,
				Descricao: "Projeto Freelance UI",
				Valor:     980.00,
				Data:      daysAgo(1),
				Categoria: "Rendimentos",
			},
			{
				ID:             "tx-1003",
				Tipo:           TipoDespesa,
				Descricao:      "Aluguel & Condomínio",
				Valor:          1650.00,
				Data:           fmt.Sprintf("%s-01", ym),
				Categoria:      "Moradia",
				Pago:           true,
				FormaPagamento: "PIX",
			},
			{
				ID:             "tx-1004",
				Tipo:           TipoDespesa,
				Descricao:      "Supermercado Central",
				Valor:          485.50,
				Data:           daysAgo(2),
				Categoria:      "Alimentação",
				Pago:           true,
				FormaPagamento: "débito",
			},
			{
				ID:             "tx-1005",
				Tipo:           TipoDespesa,
				Descricao:      "Uber & Transporte",
				Valor:          118.40,
				Data:           daysAgo(3),
				Categoria:      "Transporte",
				Pago:           true,
				FormaPagamento: "crédito",
			},
			{
				ID:             "tx-1006",
				Tipo:           TipoDespesa,
				Descricao:      "Streaming & Música",
				Valor:          54.90,
				Data:           daysAgo(4),
				Categoria:      "Lazer",
				Pago:           true,
				FormaPagamento: "crédito",
			},
			{
				ID:             "tx-1007",
				Tipo:           TipoDespesa,
				Descricao:      "Conta de Energia Elétrica",
				Valor:          210.00,
				Data:           daysAgo(0),
				Categoria:      "Moradia",
				Pago:           false,
				FormaPagamento: "boleto",
			},
			{
				ID:             "tx-1008",
				Tipo:           TipoDespesa,
				Descricao:      "Internet Fibra",
				Valor:          129.90,
				Data:           daysAgo(0),
				Categoria:      "Moradia",
				Pago:           false,
				FormaPagamento: "boleto",
			},
			{
				ID:             "tx-1009",
				Tipo:           TipoDespesa,
				Descricao:      "Jantar & Cinema",
				Valor:          185.00,
				Data:           daysAgo(5),
				Categoria:      "Lazer",
				Pago:           true,
				FormaPagamento: "crédito",
			},
			{
				ID:             "tx-1010",
				Tipo:           TipoDespesa,
				Descricao:      "Farmácia Saúde",
				Valor:          96.30,
				Data:           daysAgo(6),
				Categoria:      "Saúde",
				Pago:           true,
				FormaPagamento: "dinheiro",
			},
			{
				ID:        "tx-0901",
				Tipo:      TipoReceita,
				Descricao: "Salário mês anterior",
				Valor:     5000.00,
				Data:      fmt.Sprintf("%s-05", pym),
				Categoria: "Salário",
			},
			{
				ID:             "tx-0902",
				Tipo:           TipoDespesa,
				Descricao:      "Despesas gerais mês anterior",
				Valor:          3150.00,
				Data:           fmt.Sprintf("%s-15", pym),
				Categoria:      "Moradia",
				Pago:           true,
				FormaPagamento: "PIX",
			},
		},
	}
}
