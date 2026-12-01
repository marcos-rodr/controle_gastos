package br.com.financas;

import br.com.financas.storage.ConfiguracaoUsuario;
import br.com.financas.ui.MainFrame;
import com.formdev.flatlaf.FlatClientProperties;
import com.formdev.flatlaf.FlatDarkLaf;
import com.formdev.flatlaf.FlatLightLaf;

import javax.swing.*;
import javax.swing.border.EmptyBorder;
import java.awt.*;
import java.io.IOException;
import java.nio.file.Path;

/**
 * Ponto de entrada da versão Java Swing + FlatLaf.
 */
public class App {

    public static void main(String[] args) {
        ConfiguracaoUsuario config = new ConfiguracaoUsuario(Path.of("usuario.properties"));
        boolean temaEscuro = config.isTemaEscuro();
        if (temaEscuro) {
            FlatDarkLaf.setup();
        } else {
            FlatLightLaf.setup();
        }
        UIManager.put("Button.arc", 10);
        UIManager.put("Component.arc", 10);
        UIManager.put("TextComponent.arc", 10);

        SwingUtilities.invokeLater(() -> {
            String nomeUsuario = config.carregarNome();
            if (nomeUsuario == null) {
                nomeUsuario = solicitarNomeUsuario(config);
                if (nomeUsuario == null) {
                    return;
                }
            }

            MainFrame frame = new MainFrame(nomeUsuario, config);
            frame.setVisible(true);
        });
    }

    private static String solicitarNomeUsuario(ConfiguracaoUsuario config) {
        JDialog dialog = new JDialog((Frame) null, "Bem-vindo", true);
        dialog.setDefaultCloseOperation(WindowConstants.DISPOSE_ON_CLOSE);
        dialog.setResizable(false);

        JPanel root = new JPanel(new BorderLayout(12, 12));
        root.setBorder(new EmptyBorder(22, 24, 20, 24));

        JLabel lblTitulo = new JLabel("Qual é o seu nome?");
        lblTitulo.setFont(lblTitulo.getFont().deriveFont(Font.BOLD, 17f));

        JTextField txtNome = new JTextField(22);
        txtNome.putClientProperty(FlatClientProperties.PLACEHOLDER_TEXT, "Digite seu nome...");

        JPanel centro = new JPanel(new BorderLayout(8, 10));
        centro.setOpaque(false);
        centro.add(lblTitulo, BorderLayout.NORTH);
        centro.add(txtNome, BorderLayout.CENTER);

        JButton btnContinuar = new JButton("Continuar");
        btnContinuar.setBackground(new Color(0xDF, 0xE1, 0xFE));
        btnContinuar.setForeground(new Color(0x11, 0x13, 0x18));
        btnContinuar.setFont(btnContinuar.getFont().deriveFont(Font.BOLD));

        final String[] resultado = {null};
        btnContinuar.addActionListener(e -> {
            String digitado = txtNome.getText() == null ? "" : txtNome.getText().trim();
            if (digitado.isEmpty()) {
                JOptionPane.showMessageDialog(dialog, "Informe seu nome para continuar.", "Aviso", JOptionPane.WARNING_MESSAGE);
                txtNome.requestFocusInWindow();
                return;
            }
            try {
                config.salvarNome(digitado);
                resultado[0] = digitado;
                dialog.dispose();
            } catch (IOException ex) {
                JOptionPane.showMessageDialog(dialog, "Erro ao salvar usuário: " + ex.getMessage(), "Erro", JOptionPane.ERROR_MESSAGE);
            }
        });

        JPanel rodape = new JPanel(new FlowLayout(FlowLayout.RIGHT, 0, 0));
        rodape.setOpaque(false);
        rodape.add(btnContinuar);

        root.add(centro, BorderLayout.CENTER);
        root.add(rodape, BorderLayout.SOUTH);

        dialog.setContentPane(root);
        dialog.getRootPane().setDefaultButton(btnContinuar);
        dialog.pack();
        dialog.setLocationRelativeTo(null);
        dialog.setVisible(true);
        return resultado[0];
    }
}
