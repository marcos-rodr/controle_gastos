package br.com.financas.ui;

import br.com.financas.model.Carteira;
import br.com.financas.model.Despesa;
import br.com.financas.model.Transacao;
import br.com.financas.storage.ConfiguracaoUsuario;
import br.com.financas.storage.RepositorioArquivo;
import com.formdev.flatlaf.FlatClientProperties;
import com.formdev.flatlaf.FlatDarkLaf;
import com.formdev.flatlaf.FlatLaf;
import com.formdev.flatlaf.FlatLightLaf;

import javax.swing.*;
import javax.swing.border.EmptyBorder;
import javax.swing.event.DocumentEvent;
import javax.swing.event.DocumentListener;
import javax.swing.table.DefaultTableCellRenderer;
import java.awt.*;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.io.IOException;
import java.nio.file.Path;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Janela principal do sistema em Java Swing + FlatLaf.
 */
public class MainFrame extends JFrame {

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
    private static final NumberFormat FMT_MOEDA = NumberFormat.getCurrencyInstance(PT_BR);

    private final Carteira carteira = new Carteira();
    private final RepositorioArquivo repositorio = new RepositorioArquivo(Path.of("carteira.csv"));
    private final TransacaoTableModel tableModel = new TransacaoTableModel();
    private final String nomeUsuario;
    private final ConfiguracaoUsuario configUsuario;
    private boolean temaEscuro;

    private JPanel rootPanel;
    private JPanel cardSaldo;
    private JPanel cardReceitas;
    private JPanel cardDespesas;
    private JPanel filtrosBar;
    private JScrollPane scrollTabela;
    private JLabel lblTitulo;
    private JToggleButton btnTema;

    private final JLabel lblSaldoTotal = new JLabel("R$ 0,00");
    private final JLabel lblBalancoMes = new JLabel("Balanço do mês: R$ 0,00");
    private final JLabel lblReceitasMes = new JLabel("R$ 0,00");
    private final JLabel lblDespesasMes = new JLabel("R$ 0,00");
    private final JLabel lblPendentes = new JLabel("0 pendentes");

    private final JCheckBox chkApenasPagas = new JCheckBox("Somente despesas pagas");
    private final JCheckBox chkFiltrarMes = new JCheckBox("Filtrar tabela pelo mês", true);
    private final JCheckBox chkSomentePendentes = new JCheckBox("Somente pendentes");
    private final JTextField txtBusca = new JTextField(14);
    private final JComboBox<String> cbFiltroCategoria = new JComboBox<>();
    private final JComboBox<String> cbMes = new JComboBox<>();
    private final JSpinner spAno = new JSpinner(new SpinnerNumberModel(LocalDate.now().getYear(), 2000, 2100, 1));
    private final JTable tabela = new JTable(tableModel);

    public MainFrame(String nomeUsuario) {
        this(nomeUsuario, new ConfiguracaoUsuario(Path.of("usuario.properties")));
    }

    public MainFrame(String nomeUsuario, ConfiguracaoUsuario configUsuario) {
        super("Olá, " + nomeUsuario);
        this.nomeUsuario = nomeUsuario;
        this.configUsuario = configUsuario;
        this.temaEscuro = configUsuario.isTemaEscuro();

        setDefaultCloseOperation(WindowConstants.EXIT_ON_CLOSE);
        setMinimumSize(new Dimension(960, 640));
        setSize(1020, 680);

        inicializarDados();
        montarInterface();
        aplicarCoresTema();
        atualizarTela();
        setLocationRelativeTo(null);
    }

    private void inicializarDados() {
        try {
            boolean carregado = repositorio.carregar(carteira);
            if (!carregado) {
                carteira.carregarDadosExemplo();
                repositorio.salvar(carteira);
            }
        } catch (IOException ex) {
            carteira.carregarDadosExemplo();
        }
    }

    private void salvarSilencioso() {
        try {
            repositorio.salvar(carteira);
        } catch (IOException ex) {
            JOptionPane.showMessageDialog(this, "Erro ao salvar carteira.csv: " + ex.getMessage());
        }
    }

    private void montarInterface() {
        rootPanel = new JPanel(new BorderLayout(16, 16));
        rootPanel.setBorder(new EmptyBorder(20, 24, 18, 24));

        // 1. Cabeçalho superior
        JPanel header = new JPanel(new BorderLayout(12, 8));
        header.setOpaque(false);

        lblTitulo = new JLabel("Olá, " + nomeUsuario);
        lblTitulo.setFont(lblTitulo.getFont().deriveFont(Font.BOLD, 24f));

        JPanel acoesTopo = new JPanel(new FlowLayout(FlowLayout.RIGHT, 10, 4));
        acoesTopo.setOpaque(false);

        chkApenasPagas.setOpaque(false);
        chkApenasPagas.addActionListener(e -> atualizarTela());

        btnTema = new JToggleButton(temaEscuro ? "Tema claro" : "Tema escuro", temaEscuro);
        btnTema.putClientProperty(FlatClientProperties.STYLE, "arc: 12; margin: 7,12,7,12");
        btnTema.addActionListener(e -> alternarTema());

        JButton btnNova = new JButton("+ Nova Transação");
        btnNova.setBackground(new Color(0xDF, 0xE1, 0xFE));
        btnNova.setForeground(new Color(0x11, 0x13, 0x18));
        btnNova.setFont(btnNova.getFont().deriveFont(Font.BOLD, 13f));
        btnNova.putClientProperty(FlatClientProperties.STYLE, "arc: 12; borderWidth: 0; margin: 8,16,8,16");
        btnNova.addActionListener(e -> abrirNovaTransacao());

        acoesTopo.add(chkApenasPagas);
        acoesTopo.add(btnTema);
        acoesTopo.add(btnNova);

        header.add(lblTitulo, BorderLayout.WEST);
        header.add(acoesTopo, BorderLayout.EAST);

        // 2. Cards de resumo
        JPanel cardsGrid = new JPanel(new GridLayout(1, 3, 14, 0));
        cardsGrid.setOpaque(false);
        cardSaldo = criarCardResumo("Saldo Consolidado", lblSaldoTotal, lblBalancoMes);
        cardReceitas = criarCardResumo("Receitas do Mês", lblReceitasMes, new JLabel(""));
        cardDespesas = criarCardResumo("Despesas do Mês", lblDespesasMes, lblPendentes);
        cardsGrid.add(cardSaldo);
        cardsGrid.add(cardReceitas);
        cardsGrid.add(cardDespesas);

        // 3. Barra de filtros
        filtrosBar = new JPanel(new FlowLayout(FlowLayout.LEFT, 10, 6));
        filtrosBar.putClientProperty(FlatClientProperties.STYLE, "arc: 14");
        filtrosBar.setBorder(new EmptyBorder(6, 12, 6, 12));

        for (Month month : Month.values()) {
            String nome = month.getDisplayName(TextStyle.SHORT, PT_BR);
            nome = nome.substring(0, 1).toUpperCase() + nome.substring(1).replace(".", "");
            cbMes.addItem(nome);
        }
        cbMes.setSelectedIndex(LocalDate.now().getMonthValue() - 1);
        cbMes.addActionListener(e -> atualizarTela());

        spAno.setEditor(new JSpinner.NumberEditor(spAno, "#"));
        spAno.addChangeListener(e -> atualizarTela());

        chkFiltrarMes.setOpaque(false);
        chkFiltrarMes.addActionListener(e -> atualizarTabela());

        cbFiltroCategoria.addActionListener(e -> atualizarTabela());

        chkSomentePendentes.setOpaque(false);
        chkSomentePendentes.addActionListener(e -> atualizarTabela());

        txtBusca.putClientProperty(FlatClientProperties.PLACEHOLDER_TEXT, "Buscar descrição...");
        txtBusca.getDocument().addDocumentListener(new DocumentListener() {
            @Override
            public void insertUpdate(DocumentEvent e) { atualizarTabela(); }
            @Override
            public void removeUpdate(DocumentEvent e) { atualizarTabela(); }
            @Override
            public void changedUpdate(DocumentEvent e) { atualizarTabela(); }
        });

        filtrosBar.add(new JLabel("Mês:"));
        filtrosBar.add(cbMes);
        filtrosBar.add(new JLabel("Ano:"));
        filtrosBar.add(spAno);
        filtrosBar.add(chkFiltrarMes);
        filtrosBar.add(new JLabel("Categoria:"));
        filtrosBar.add(cbFiltroCategoria);
        filtrosBar.add(chkSomentePendentes);
        filtrosBar.add(txtBusca);

        JPanel topoCompleto = new JPanel();
        topoCompleto.setLayout(new BoxLayout(topoCompleto, BoxLayout.Y_AXIS));
        topoCompleto.setOpaque(false);
        topoCompleto.add(header);
        topoCompleto.add(Box.createVerticalStrut(14));
        topoCompleto.add(cardsGrid);
        topoCompleto.add(Box.createVerticalStrut(14));
        topoCompleto.add(filtrosBar);

        // 4. Tabela de Transações
        configurarTabela();
        scrollTabela = new JScrollPane(tabela);

        // 5. Rodapé com ações
        JPanel footer = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
        footer.setOpaque(false);

        JButton btnExemplo = new JButton("Restaurar Exemplos");
        btnExemplo.addActionListener(e -> restaurarExemplos());

        JButton btnEditar = new JButton("Editar Selecionada");
        btnEditar.addActionListener(e -> editarSelecionada());

        JButton btnExcluir = new JButton("Excluir Selecionada");
        btnExcluir.addActionListener(e -> excluirSelecionada());

        JButton btnQuitar = new JButton("Marcar / Alternar Pago");
        btnQuitar.setBackground(new Color(0xDC, 0xF9, 0xEF));
        btnQuitar.setForeground(new Color(0x13, 0x79, 0x56));
        btnQuitar.setFont(btnQuitar.getFont().deriveFont(Font.BOLD));
        btnQuitar.addActionListener(e -> alternarPagoSelecionada());

        footer.add(btnExemplo);
        footer.add(btnEditar);
        footer.add(btnExcluir);
        footer.add(btnQuitar);

        rootPanel.add(topoCompleto, BorderLayout.NORTH);
        rootPanel.add(scrollTabela, BorderLayout.CENTER);
        rootPanel.add(footer, BorderLayout.SOUTH);

        setContentPane(rootPanel);
    }

    private JPanel criarCardResumo(String titulo, JLabel lblValor, JLabel lblDetalhe) {
        JPanel card = new JPanel();
        card.setLayout(new BoxLayout(card, BoxLayout.Y_AXIS));
        card.setBorder(new EmptyBorder(14, 18, 14, 18));
        card.putClientProperty(FlatClientProperties.STYLE, "arc: 16");

        JLabel lblKicker = new JLabel(titulo);
        lblKicker.setFont(lblKicker.getFont().deriveFont(Font.BOLD, 12.5f));

        lblValor.setFont(lblValor.getFont().deriveFont(Font.BOLD, 22f));
        lblDetalhe.setFont(lblDetalhe.getFont().deriveFont(11.5f));

        card.add(lblKicker);
        card.add(Box.createVerticalStrut(6));
        card.add(lblValor);
        card.add(Box.createVerticalStrut(4));
        card.add(lblDetalhe);
        return card;
    }

    private void alternarTema() {
        temaEscuro = btnTema.isSelected();
        if (temaEscuro) {
            FlatDarkLaf.setup();
            btnTema.setText("Tema claro");
        } else {
            FlatLightLaf.setup();
            btnTema.setText("Tema escuro");
        }
        FlatLaf.updateUI();
        aplicarCoresTema();
        atualizarTela();
        try {
            configUsuario.salvarTemaEscuro(temaEscuro);
        } catch (IOException ignored) {
        }
    }

    private void aplicarCoresTema() {
        if (temaEscuro) {
            rootPanel.setBackground(new Color(0x18, 0x1A, 0x20));
            lblTitulo.setForeground(new Color(0xF3, 0xF4, 0xF8));
            cardSaldo.setBackground(new Color(0x23, 0x26, 0x30));
            cardReceitas.setBackground(new Color(0x1D, 0x2E, 0x29));
            cardDespesas.setBackground(new Color(0x25, 0x26, 0x38));
            filtrosBar.setBackground(new Color(0x23, 0x26, 0x30));
            tabela.setGridColor(new Color(0x2F, 0x33, 0x40));
            scrollTabela.setBorder(BorderFactory.createLineBorder(new Color(0x2F, 0x33, 0x40)));
            lblBalancoMes.setForeground(new Color(0x9C, 0xA3, 0xB5));
            lblPendentes.setForeground(new Color(0x9C, 0xA3, 0xB5));
        } else {
            rootPanel.setBackground(Color.WHITE);
            lblTitulo.setForeground(new Color(0x11, 0x13, 0x18));
            cardSaldo.setBackground(new Color(0xF7, 0xF8, 0xFC));
            cardReceitas.setBackground(new Color(0xEC, 0xFD, 0xF6));
            cardDespesas.setBackground(new Color(0xF3, 0xF4, 0xFE));
            filtrosBar.setBackground(new Color(0xF7, 0xF8, 0xFC));
            tabela.setGridColor(new Color(0xF1, 0xF3, 0xF7));
            scrollTabela.setBorder(BorderFactory.createLineBorder(new Color(0xEA, 0xEC, 0xEF)));
            lblBalancoMes.setForeground(new Color(0x70, 0x76, 0x89));
            lblPendentes.setForeground(new Color(0x70, 0x76, 0x89));
        }
        SwingUtilities.updateComponentTreeUI(this);
    }

    private void configurarTabela() {
        tabela.setRowHeight(34);
        tabela.setSelectionMode(ListSelectionModel.SINGLE_SELECTION);
        tabela.setShowHorizontalLines(true);
        tabela.getTableHeader().setReorderingAllowed(false);

        tabela.addMouseListener(new MouseAdapter() {
            @Override
            public void mouseClicked(MouseEvent e) {
                if (e.getClickCount() == 2 && tabela.getSelectedRow() >= 0) {
                    editarSelecionada();
                }
            }
        });

        tabela.getColumnModel().getColumn(5).setCellRenderer(new DefaultTableCellRenderer() {
            @Override
            public Component getTableCellRendererComponent(JTable table, Object value,
                                                           boolean isSelected, boolean hasFocus, int row, int col) {
                JLabel c = (JLabel) super.getTableCellRendererComponent(table, value, isSelected, hasFocus, row, col);
                c.setFont(c.getFont().deriveFont(Font.BOLD));
                if (!isSelected) {
                    String txt = String.valueOf(value);
                    if ("Pago".equals(txt)) {
                        c.setForeground(temaEscuro ? new Color(0x34, 0xE0, 0xA1) : new Color(0x13, 0x79, 0x56));
                    } else if ("Pendente".equals(txt)) {
                        c.setForeground(new Color(0xF5, 0x9E, 0x0B));
                    } else {
                        c.setForeground(new Color(0x8D, 0x92, 0xA3));
                    }
                }
                return c;
            }
        });

        tabela.getColumnModel().getColumn(6).setCellRenderer(new DefaultTableCellRenderer() {
            @Override
            public Component getTableCellRendererComponent(JTable table, Object value,
                                                           boolean isSelected, boolean hasFocus, int row, int col) {
                JLabel c = (JLabel) super.getTableCellRendererComponent(table, value, isSelected, hasFocus, row, col);
                c.setHorizontalAlignment(SwingConstants.RIGHT);
                c.setFont(c.getFont().deriveFont(Font.BOLD));
                if (!isSelected) {
                    String txt = String.valueOf(value);
                    if (txt.startsWith("+")) {
                        c.setForeground(temaEscuro ? new Color(0x34, 0xE0, 0xA1) : new Color(0x13, 0x79, 0x56));
                    } else {
                        c.setForeground(temaEscuro ? new Color(0xE8, 0xEA, 0xF2) : new Color(0x11, 0x13, 0x18));
                    }
                }
                return c;
            }
        });
    }

    private void atualizarTela() {
        int mes = cbMes.getSelectedIndex() + 1;
        int ano = (Integer) spAno.getValue();
        boolean apenasPagas = chkApenasPagas.isSelected();

        double saldoTotal = carteira.calcularSaldoTotal(apenasPagas);
        double balancoMes = carteira.calcularBalancoMensal(mes, ano, apenasPagas);
        double receitasMes = carteira.calcularTotalReceitas(mes, ano);
        double despesasMes = carteira.calcularTotalDespesas(mes, ano, apenasPagas);
        int qtdPendentes = carteira.filtrarDespesasPendentes().size();

        lblSaldoTotal.setText(FMT_MOEDA.format(saldoTotal));
        Color normalInk = temaEscuro ? new Color(0xF3, 0xF4, 0xF8) : new Color(0x11, 0x13, 0x18);
        Color mintInk = temaEscuro ? new Color(0x34, 0xE0, 0xA1) : new Color(0x13, 0x79, 0x56);

        lblSaldoTotal.setForeground(saldoTotal < 0 ? new Color(0xEF, 0x44, 0x44) : normalInk);
        lblBalancoMes.setText("Balanço do mês: " + FMT_MOEDA.format(balancoMes));
        lblReceitasMes.setText(FMT_MOEDA.format(receitasMes));
        lblReceitasMes.setForeground(mintInk);
        lblDespesasMes.setText(FMT_MOEDA.format(despesasMes));
        lblDespesasMes.setForeground(normalInk);
        lblPendentes.setText(qtdPendentes + " despesa(s) pendente(s)");

        atualizarComboCategorias();
        atualizarTabela();
    }

    private void atualizarComboCategorias() {
        Object atual = cbFiltroCategoria.getSelectedItem();
        Set<String> categorias = new LinkedHashSet<>();
        categorias.add("Todas");
        for (Transacao t : carteira.getTransacoes()) {
            categorias.add(t.getCategoria());
        }
        cbFiltroCategoria.setModel(new DefaultComboBoxModel<>(categorias.toArray(new String[0])));
        if (atual != null && categorias.contains(atual.toString())) {
            cbFiltroCategoria.setSelectedItem(atual);
        }
    }

    private void atualizarTabela() {
        String cat = (String) cbFiltroCategoria.getSelectedItem();
        int mes = cbMes.getSelectedIndex() + 1;
        int ano = (Integer) spAno.getValue();
        String termo = txtBusca.getText() == null ? "" : txtBusca.getText().trim().toLowerCase();

        List<Transacao> base = carteira.filtrarPorCategoria(cat);
        List<Transacao> filtrada = new ArrayList<>();

        for (Transacao t : base) {
            if (chkFiltrarMes.isSelected()) {
                if (t.getData().getMonthValue() != mes || t.getData().getYear() != ano) {
                    continue;
                }
            }
            if (chkSomentePendentes.isSelected()) {
                if (!(t instanceof Despesa d) || d.isPago()) {
                    continue;
                }
            }
            if (!termo.isEmpty()) {
                boolean bateDesc = t.getDescricao().toLowerCase().contains(termo);
                boolean bateCat = t.getCategoria().toLowerCase().contains(termo);
                boolean bateForma = (t instanceof Despesa d) && d.getFormaPagamento().toLowerCase().contains(termo);
                if (!bateDesc && !bateCat && !bateForma) {
                    continue;
                }
            }
            filtrada.add(t);
        }
        tableModel.setDados(filtrada);
    }

    private void abrirNovaTransacao() {
        TransacaoDialog dialog = new TransacaoDialog(this);
        dialog.setVisible(true);
        Transacao nova = dialog.getTransacaoCriada();
        if (nova != null) {
            carteira.adicionarTransacao(nova);
            salvarSilencioso();
            atualizarTela();
        }
    }

    private void editarSelecionada() {
        int row = tabela.getSelectedRow();
        Transacao existente = tableModel.getTransacaoAt(row);
        if (existente == null) {
            JOptionPane.showMessageDialog(this, "Selecione uma transação para editar.");
            return;
        }
        TransacaoDialog dialog = new TransacaoDialog(this, existente);
        dialog.setVisible(true);
        Transacao editada = dialog.getTransacaoCriada();
        if (editada != null) {
            carteira.substituirTransacao(existente, editada);
            salvarSilencioso();
            atualizarTela();
        }
    }

    private void alternarPagoSelecionada() {
        int row = tabela.getSelectedRow();
        Transacao t = tableModel.getTransacaoAt(row);
        if (t == null) {
            JOptionPane.showMessageDialog(this, "Selecione uma despesa na tabela.");
            return;
        }
        if (!(t instanceof Despesa d)) {
            JOptionPane.showMessageDialog(this, "Apenas despesas possuem status de pagamento.");
            return;
        }
        d.alternarPago();
        salvarSilencioso();
        atualizarTela();
    }

    private void excluirSelecionada() {
        int row = tabela.getSelectedRow();
        Transacao t = tableModel.getTransacaoAt(row);
        if (t == null) {
            JOptionPane.showMessageDialog(this, "Selecione uma transação para excluir.");
            return;
        }
        carteira.removerTransacao(t);
        salvarSilencioso();
        atualizarTela();
    }

    private void restaurarExemplos() {
        int resp = JOptionPane.showConfirmDialog(
                this,
                "Substituir a lista atual pelos lançamentos de exemplo?",
                "Confirmar",
                JOptionPane.YES_NO_OPTION
        );
        if (resp == JOptionPane.YES_OPTION) {
            carteira.limpar();
            carteira.carregarDadosExemplo();
            salvarSilencioso();
            atualizarTela();
        }
    }
}
