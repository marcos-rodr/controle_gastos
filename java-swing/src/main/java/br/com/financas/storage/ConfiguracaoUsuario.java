package br.com.financas.storage;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

/**
 * Armazena o nome do usuário registrado localmente na primeira execução.
 */
public class ConfiguracaoUsuario {

    private static final String CHAVE_NOME = "nome";
    private final Path arquivo;

    public ConfiguracaoUsuario(Path arquivo) {
        this.arquivo = arquivo;
    }

    public String carregarNome() {
        if (!Files.exists(arquivo)) {
            return null;
        }
        Properties props = new Properties();
        try (InputStream in = Files.newInputStream(arquivo)) {
            props.load(in);
            String nome = props.getProperty(CHAVE_NOME);
            if (nome == null || nome.trim().isEmpty()) {
                return null;
            }
            return nome.trim();
        } catch (IOException ex) {
            return null;
        }
    }

    public boolean possuiNomeRegistrado() {
        return carregarNome() != null;
    }

    public void salvarNome(String nome) throws IOException {
        if (nome == null || nome.trim().isEmpty()) {
            throw new IllegalArgumentException("O nome do usuário não pode ser vazio.");
        }
        Path parent = arquivo.toAbsolutePath().getParent();
        if (parent != null && !Files.exists(parent)) {
            Files.createDirectories(parent);
        }
        Properties props = new Properties();
        props.setProperty(CHAVE_NOME, nome.trim());
        try (OutputStream out = Files.newOutputStream(arquivo)) {
            props.store(out, "Configuracao de usuario");
        }
    }
}
