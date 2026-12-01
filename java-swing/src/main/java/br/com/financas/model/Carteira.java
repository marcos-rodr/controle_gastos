package br.com.financas.model;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Classe gerenciadora da carteira financeira.
 */
public class Carteira {

    private final List<Transacao> transacoes;

    public Carteira() {
        this.transacoes = new ArrayList<>();
    }

    public void adicionarTransacao(Transacao transacao) {
        if (transacao == null) {
            throw new IllegalArgumentException("Transação não pode ser nula.");
        }
        this.transacoes.add(transacao);
    }

    public boolean substituirTransacao(Transacao antiga, Transacao nova) {
        if (antiga == null || nova == null) {
            return false;
        }
        int idx = this.transacoes.indexOf(antiga);
        if (idx < 0) {
            return false;
        }
        this.transacoes.set(idx, nova);
        return true;
    }

    public boolean removerTransacao(Transacao transacao) {
        return this.transacoes.remove(transacao);
    }

    public List<Transacao> getTransacoes() {
        List<Transacao> ordenadas = new ArrayList<>(transacoes);
        ordenadas.sort(Comparator.comparing(Transacao::getData).reversed());
        return Collections.unmodifiableList(ordenadas);
    }

    public void limpar() {
        this.transacoes.clear();
    }

    public double calcularSaldoTotal(boolean apenasPagas) {
        double saldo = 0.0;
        for (Transacao t : transacoes) {
            if (apenasPagas && t instanceof Despesa d && !d.isPago()) {
                continue;
            }
            saldo += t.calcularImpactoSaldo();
        }
        return saldo;
    }

    public double calcularBalancoMensal(int mes, int ano, boolean apenasPagas) {
        double balanco = 0.0;
        for (Transacao t : transacoes) {
            if (t.getData().getMonthValue() != mes || t.getData().getYear() != ano) {
                continue;
            }
            if (apenasPagas && t instanceof Despesa d && !d.isPago()) {
                continue;
            }
            balanco += t.calcularImpactoSaldo();
        }
        return balanco;
    }

    public double calcularTotalReceitas(int mes, int ano) {
        double soma = 0.0;
        for (Transacao t : transacoes) {
            if (t instanceof Receita
                    && t.getData().getMonthValue() == mes
                    && t.getData().getYear() == ano) {
                soma += t.getValor();
            }
        }
        return soma;
    }

    public double calcularTotalDespesas(int mes, int ano, boolean apenasPagas) {
        double soma = 0.0;
        for (Transacao t : transacoes) {
            if (t instanceof Despesa d
                    && t.getData().getMonthValue() == mes
                    && t.getData().getYear() == ano) {
                if (apenasPagas && !d.isPago()) {
                    continue;
                }
                soma += d.getValor();
            }
        }
        return soma;
    }

    public List<Transacao> filtrarPorCategoria(String categoria) {
        List<Transacao> ordenadas = getTransacoes();
        if (categoria == null || categoria.equalsIgnoreCase("Todas")) {
            return new ArrayList<>(ordenadas);
        }
        List<Transacao> resultado = new ArrayList<>();
        for (Transacao t : ordenadas) {
            if (t.getCategoria().equalsIgnoreCase(categoria.trim())) {
                resultado.add(t);
            }
        }
        return resultado;
    }

    public List<Despesa> filtrarDespesasPendentes() {
        List<Despesa> pendentes = new ArrayList<>();
        for (Transacao t : getTransacoes()) {
            if (t instanceof Despesa d && !d.isPago()) {
                pendentes.add(d);
            }
        }
        return pendentes;
    }

    public void carregarDadosExemplo() {
        LocalDate hoje = LocalDate.now();
        LocalDate mesPassado = hoje.minusMonths(1);

        adicionarTransacao(new Receita("Salário mensal", 5200.00, hoje.withDayOfMonth(1), "Salário"));
        adicionarTransacao(new Receita("Projeto Freelance", 980.00, hoje, "Rendimentos"));
        adicionarTransacao(new Despesa("Aluguel & Condomínio", 1650.00, hoje.withDayOfMonth(1), "Moradia", true, "PIX"));
        adicionarTransacao(new Despesa("Supermercado Central", 485.50, hoje.minusDays(2), "Alimentação", true, "débito"));
        adicionarTransacao(new Despesa("Uber & Transporte", 118.40, hoje.minusDays(1), "Transporte", true, "crédito"));
        adicionarTransacao(new Despesa("Conta de Energia", 210.00, hoje, "Moradia", false, "boleto"));
        adicionarTransacao(new Despesa("Internet Fibra", 129.90, hoje, "Moradia", false, "boleto"));
        adicionarTransacao(new Receita("Salário mês anterior", 5000.00, mesPassado.withDayOfMonth(5), "Salário"));
        adicionarTransacao(new Despesa("Despesas mês anterior", 3150.00, mesPassado.withDayOfMonth(15), "Moradia", true, "PIX"));
    }
}
