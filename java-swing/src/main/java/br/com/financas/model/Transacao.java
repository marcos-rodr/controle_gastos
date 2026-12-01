package br.com.financas.model;

import java.time.LocalDate;

/**
 * Classe abstrata que representa uma movimentação financeira genérica.
 * Demonstra os pilares de Abstração e Encapsulamento da POO.
 */
public abstract class Transacao {

    private String descricao;
    private double valor;
    private LocalDate data;
    private String categoria;

    public Transacao(String descricao, double valor, LocalDate data, String categoria) {
        setDescricao(descricao);
        setValor(valor);
        setData(data);
        setCategoria(categoria);
    }

    public String getDescricao() {
        return descricao;
    }

    public void setDescricao(String descricao) {
        if (descricao == null || descricao.trim().isEmpty()) {
            throw new IllegalArgumentException("A descrição da transação é obrigatória.");
        }
        this.descricao = descricao.trim();
    }

    public double getValor() {
        return valor;
    }

    public void setValor(double valor) {
        if (valor <= 0) {
            throw new IllegalArgumentException("O valor da transação deve ser positivo.");
        }
        this.valor = valor;
    }

    public LocalDate getData() {
        return data;
    }

    public void setData(LocalDate data) {
        if (data == null) {
            throw new IllegalArgumentException("A data da transação é obrigatória.");
        }
        this.data = data;
    }

    public String getCategoria() {
        return categoria;
    }

    public void setCategoria(String categoria) {
        if (categoria == null || categoria.trim().isEmpty()) {
            throw new IllegalArgumentException("A categoria é obrigatória.");
        }
        this.categoria = categoria.trim();
    }

    /**
     * Método abstrato que obriga cada subclasse a definir
     * como o valor desta transação altera o saldo da carteira.
     */
    public abstract double calcularImpactoSaldo();

    public abstract String getTipo();
}
