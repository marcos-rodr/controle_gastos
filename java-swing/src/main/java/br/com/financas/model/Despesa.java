package br.com.financas.model;

import java.time.LocalDate;

/**
 * Subclasse que representa uma saída financeira.
 * Adiciona os atributos próprios 'pago' e 'formaPagamento' além da herança de Transacao.
 */
public class Despesa extends Transacao {

    private boolean pago;
    private String formaPagamento;

    public Despesa(String descricao, double valor, LocalDate data, String categoria,
                   boolean pago, String formaPagamento) {
        super(descricao, valor, data, categoria);
        this.pago = pago;
        setFormaPagamento(formaPagamento);
    }

    public boolean isPago() {
        return pago;
    }

    public void setPago(boolean pago) {
        this.pago = pago;
    }

    public String getFormaPagamento() {
        return formaPagamento;
    }

    public void setFormaPagamento(String formaPagamento) {
        if (formaPagamento == null || formaPagamento.trim().isEmpty()) {
            this.formaPagamento = "PIX";
        } else {
            this.formaPagamento = formaPagamento.trim();
        }
    }

    /**
     * Método auxiliar de controle de quitação.
     */
    public void marcarComoPago() {
        this.pago = true;
    }

    public void alternarPago() {
        this.pago = !this.pago;
    }

    @Override
    public double calcularImpactoSaldo() {
        return -getValor();
    }

    @Override
    public String getTipo() {
        return "Despesa";
    }
}
