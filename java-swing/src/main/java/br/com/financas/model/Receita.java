package br.com.financas.model;

import java.time.LocalDate;

/**
 * Subclasse que representa uma entrada financeira (salário, vendas, rendimentos).
 * Demonstra Herança (extends Transacao) e Polimorfismo (calcularImpactoSaldo).
 */
public class Receita extends Transacao {

    public Receita(String descricao, double valor, LocalDate data, String categoria) {
        super(descricao, valor, data, categoria);
    }

    @Override
    public double calcularImpactoSaldo() {
        return getValor();
    }

    @Override
    public String getTipo() {
        return "Receita";
    }
}
