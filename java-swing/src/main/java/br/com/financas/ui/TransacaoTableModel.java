package br.com.financas.ui;

import br.com.financas.model.Despesa;
import br.com.financas.model.Transacao;

import javax.swing.table.AbstractTableModel;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * TableModel que adapta uma lista polimórfica de Transacao para a JTable.
 */
public class TransacaoTableModel extends AbstractTableModel {

    private static final String[] COLUNAS = {
            "Data", "Descrição", "Tipo", "Categoria", "Pagamento", "Status", "Impacto no Saldo"
    };

    private static final DateTimeFormatter FMT_DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final NumberFormat FMT_MOEDA = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("pt-BR"));

    private List<Transacao> dados = new ArrayList<>();

    public void setDados(List<Transacao> novaLista) {
        this.dados = new ArrayList<>(novaLista);
        fireTableDataChanged();
    }

    public Transacao getTransacaoAt(int rowIndex) {
        if (rowIndex < 0 || rowIndex >= dados.size()) {
            return null;
        }
        return dados.get(rowIndex);
    }

    @Override
    public int getRowCount() {
        return dados.size();
    }

    @Override
    public int getColumnCount() {
        return COLUNAS.length;
    }

    @Override
    public String getColumnName(int column) {
        return COLUNAS[column];
    }

    @Override
    public Object getValueAt(int rowIndex, int columnIndex) {
        Transacao t = dados.get(rowIndex);
        return switch (columnIndex) {
            case 0 -> t.getData().format(FMT_DATA);
            case 1 -> t.getDescricao();
            case 2 -> t.getTipo();
            case 3 -> t.getCategoria();
            case 4 -> (t instanceof Despesa d) ? d.getFormaPagamento() : "—";
            case 5 -> (t instanceof Despesa d) ? (d.isPago() ? "Pago" : "Pendente") : "Creditada";
            case 6 -> {
                double impacto = t.calcularImpactoSaldo();
                String sinal = impacto >= 0 ? "+" : "-";
                yield sinal + FMT_MOEDA.format(Math.abs(impacto));
            }
            default -> "";
        };
    }
}
