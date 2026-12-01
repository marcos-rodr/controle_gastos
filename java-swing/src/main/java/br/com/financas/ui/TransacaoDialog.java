package br.com.financas.ui;

import br.com.financas.model.Despesa;
import br.com.financas.model.Receita;
import br.com.financas.model.Transacao;

import javax.swing.*;
import javax.swing.border.EmptyBorder;
import java.awt.*;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * Diálogo modal para criar ou editar uma Receita ou Despesa.
 */
public class TransacaoDialog extends JDialog {

    private static final String[] CATEGORIAS_RECEITA = {"Salário", "Rendimentos", "Vendas", "Freelance", "Outros"};
    private static final String[] CATEGORIAS_DESPESA = {"Alimentação", "Moradia", "Transporte", "Lazer", "Saúde", "Educação", "Outros"};
    private static final String[] FORMAS_PAGAMENTO = {"PIX", "crédito", "débito", "dinheiro", "boleto"};
    private static final DateTimeFormatter FMT_BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final JRadioButton rbReceita = new JRadioButton("Receita (+)");
    private final JRadioButton rbDespesa = new JRadioButton("Despesa (-)", true);
    private final JTextField txtDescricao = new JTextField();
    private final JTextField txtValor = new JTextField();
    private final JTextField txtData = new JTextField(LocalDate.now().format(FMT_BR));
    private final JComboBox<String> cbCategoria = new JComboBox<>(CATEGORIAS_DESPESA);
    private final JComboBox<String> cbFormaPagamento = new JComboBox<>(FORMAS_PAGAMENTO);
    private final JCheckBox chkPago = new JCheckBox("Despesa já paga", true);

    private Transacao transacaoResultado;

    public TransacaoDialog(Frame owner) {
        this(owner, null);
    }

    public TransacaoDialog(Frame owner, Transacao existente) {
        super(owner, existente == null ? "Nova Transação" : "Editar Transação", true);
        montarLayout(existente != null);
        if (existente != null) {
            preencherCampos(existente);
        }
        pack();
        setMinimumSize(new Dimension(430, 380));
        setLocationRelativeTo(owner);
    }

    private void montarLayout(boolean modoEdicao) {
        JPanel root = new JPanel(new BorderLayout(12, 12));
        root.setBorder(new EmptyBorder(18, 20, 18, 20));
        root.setBackground(Color.WHITE);

        ButtonGroup grupo = new ButtonGroup();
        grupo.add(rbReceita);
        grupo.add(rbDespesa);
        JPanel tipoPanel = new JPanel(new FlowLayout(FlowLayout.LEFT, 12, 0));
        tipoPanel.setOpaque(false);
        tipoPanel.add(rbReceita);
        tipoPanel.add(rbDespesa);

        rbReceita.addActionListener(e -> atualizarCamposPorTipo());
        rbDespesa.addActionListener(e -> atualizarCamposPorTipo());

        JPanel form = new JPanel(new GridBagLayout());
        form.setOpaque(false);
        GridBagConstraints gbc = new GridBagConstraints();
        gbc.insets = new Insets(6, 4, 6, 4);
        gbc.fill = GridBagConstraints.HORIZONTAL;
        gbc.weightx = 1.0;

        adicionarLinha(form, gbc, 0, "Tipo:", tipoPanel);
        adicionarLinha(form, gbc, 1, "Descrição:", txtDescricao);
        adicionarLinha(form, gbc, 2, "Valor (R$):", txtValor);
        adicionarLinha(form, gbc, 3, "Data (dd/mm/aaaa):", txtData);
        adicionarLinha(form, gbc, 4, "Categoria:", cbCategoria);
        adicionarLinha(form, gbc, 5, "Forma de Pagamento:", cbFormaPagamento);

        gbc.gridx = 1;
        gbc.gridy = 6;
        chkPago.setOpaque(false);
        form.add(chkPago, gbc);

        JPanel botoes = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
        botoes.setOpaque(false);
        JButton btnCancelar = new JButton("Cancelar");
        JButton btnSalvar = new JButton(modoEdicao ? "Salvar Alterações" : "Adicionar");
        btnSalvar.setBackground(new Color(0xDF, 0xE1, 0xFE));
        btnSalvar.setForeground(new Color(0x11, 0x13, 0x18));
        btnSalvar.setFont(btnSalvar.getFont().deriveFont(Font.BOLD));

        btnCancelar.addActionListener(e -> dispose());
        btnSalvar.addActionListener(e -> confirmar());

        botoes.add(btnCancelar);
        botoes.add(btnSalvar);

        root.add(form, BorderLayout.CENTER);
        root.add(botoes, BorderLayout.SOUTH);
        setContentPane(root);
        getRootPane().setDefaultButton(btnSalvar);
    }

    private void preencherCampos(Transacao t) {
        if (t instanceof Receita) {
            rbReceita.setSelected(true);
        } else {
            rbDespesa.setSelected(true);
        }
        atualizarCamposPorTipo();

        txtDescricao.setText(t.getDescricao());
        txtValor.setText(String.format(java.util.Locale.US, "%.2f", t.getValor()).replace(".", ","));
        txtData.setText(t.getData().format(FMT_BR));
        cbCategoria.setSelectedItem(t.getCategoria());

        if (t instanceof Despesa d) {
            cbFormaPagamento.setSelectedItem(d.getFormaPagamento());
            chkPago.setSelected(d.isPago());
        }
    }

    private void adicionarLinha(JPanel form, GridBagConstraints gbc, int row, String label, Component comp) {
        gbc.gridx = 0;
        gbc.gridy = row;
        gbc.weightx = 0.0;
        JLabel lbl = new JLabel(label);
        lbl.setForeground(new Color(0x55, 0x5B, 0x6E));
        form.add(lbl, gbc);

        gbc.gridx = 1;
        gbc.weightx = 1.0;
        form.add(comp, gbc);
    }

    private void atualizarCamposPorTipo() {
        boolean isDespesa = rbDespesa.isSelected();
        cbFormaPagamento.setEnabled(isDespesa);
        chkPago.setEnabled(isDespesa);
        Object selecionada = cbCategoria.getSelectedItem();
        String[] opcoes = isDespesa ? CATEGORIAS_DESPESA : CATEGORIAS_RECEITA;
        cbCategoria.setModel(new DefaultComboBoxModel<>(opcoes));
        if (selecionada != null) {
            cbCategoria.setSelectedItem(selecionada);
        }
    }

    private void confirmar() {
        try {
            String desc = txtDescricao.getText();
            double valor = parseValorMonetario(txtValor.getText());
            LocalDate data = parseData(txtData.getText());
            String categoria = (String) cbCategoria.getSelectedItem();

            if (rbReceita.isSelected()) {
                transacaoResultado = new Receita(desc, valor, data, categoria);
            } else {
                String forma = (String) cbFormaPagamento.getSelectedItem();
                transacaoResultado = new Despesa(desc, valor, data, categoria, chkPago.isSelected(), forma);
            }
            dispose();
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(
                    this,
                    "Verifique os dados informados:\n" + ex.getMessage(),
                    "Dados inválidos",
                    JOptionPane.WARNING_MESSAGE
            );
        }
    }

    public static double parseValorMonetario(String texto) {
        String limpo = texto == null ? "" : texto.trim().replace("R$", "").replace(" ", "");
        if (limpo.contains(",") && limpo.contains(".")) {
            limpo = limpo.replace(".", "").replace(",", ".");
        } else if (limpo.contains(",")) {
            limpo = limpo.replace(",", ".");
        }
        return Double.parseDouble(limpo);
    }

    public static LocalDate parseData(String texto) {
        String limpo = texto == null ? "" : texto.trim();
        try {
            return LocalDate.parse(limpo, FMT_BR);
        } catch (DateTimeParseException ignored) {
            return LocalDate.parse(limpo);
        }
    }

    public Transacao getTransacaoCriada() {
        return transacaoResultado;
    }
}
