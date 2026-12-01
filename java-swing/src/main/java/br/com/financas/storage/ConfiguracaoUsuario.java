package br.com.financas.storage;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

/**
 * Armazena o nome do usuário e preferências locais na primeira execução.
 */
public class ConfiguracaoUsuario {

    private static final String CHAVE_NOME = "nome";
    private static final String CHAVE_TEMA_ESCURO = "temaEscuro";
    private final Path arquivo;

    public ConfiguracaoUsuario(Path arquivo) {
        this.arquivo = arquivo;
    }

    private Properties lerProperties() {
        Properties props = new Properties();
        if (!Files.exists(arquivo)) {
            return props;
        }
        try (InputStream in = Files.newInputStream(arquivo)) {
            props.load(in);
        } catch (IOException ignored) {
        }
        return props;
    }

    private void gravarProperties(Properties props) throws IOException {
        Path parent = arquivo.toAbsolutePath().getParent();
        if (parent != null && !Files.exists(parent)) {
            Files.createDirectories(parent);
        }
        try (OutputStream out = Files.newOutputStream(arquivo)) {
            props.store(out, "Configuracao de usuario");
        }
    }

    public String carregarNome() {
        String nome = lerProperties().getProperty(CHAVE_NOME);
        if (nome == null || nome.trim().isEmpty()) {
            return null;
        }
        return nome.trim();
    }

    public boolean possuiNomeRegistrado() {
        return carregarNome() != null;
    }

    public void salvarNome(String nome) throws IOException {
        if (nome == null || nome.trim().isEmpty()) {
            throw new IllegalArgumentException("O nome do usuário não pode ser vazio.");
        }
        Properties props = lerProperties();
        props.setProperty(CHAVE_NOME, nome.trim());
        gravarProperties(props);
    }

    public boolean isTemaEscuro() {
        return Boolean.parseBoolean(lerProperties().getProperty(CHAVE_TEMA_ESCURO, "false"));
    }

    public void salvarTemaEscuro(boolean escuro) throws IOException {
        Properties props = lerProperties();
        props.setProperty(CHAVE_TEMA_ESCURO, Boolean.toString(escuro));
        gravarProperties(props);
    }
}
