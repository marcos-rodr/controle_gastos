package br.com.financas.storage;

import br.com.financas.model.Carteira;
import br.com.financas.model.Despesa;
import br.com.financas.model.Receita;
import br.com.financas.model.Transacao;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

/**
 * Persistência local em arquivo CSV.
 */
public class RepositorioArquivo {

    private final Path arquivo;

    public RepositorioArquivo(Path arquivo) {
        this.arquivo = arquivo;
    }

    public Path getArquivo() {
        return arquivo;
    }

    public void salvar(Carteira carteira) throws IOException {
        Path parent = arquivo.toAbsolutePath().getParent();
        if (parent != null && !Files.exists(parent)) {
            Files.createDirectories(parent);
        }
        try (BufferedWriter bw = Files.newBufferedWriter(arquivo, StandardCharsets.UTF_8)) {
            bw.write("tipo;descricao;valor;data;categoria;pago;formaPagamento");
            bw.newLine();
            for (Transacao t : carteira.getTransacoes()) {
                String desc = limparCampo(t.getDescricao());
                String cat = limparCampo(t.getCategoria());
                if (t instanceof Despesa d) {
                    String forma = limparCampo(d.getFormaPagamento());
                    bw.write(String.format("%s;%s;%s;%s;%s;%s;%s",
                            "DESPESA", desc, d.getValor(), d.getData(), cat, d.isPago(), forma));
                } else {
                    bw.write(String.format("%s;%s;%s;%s;%s;%s;%s",
                            "RECEITA", desc, t.getValor(), t.getData(), cat, "true", ""));
                }
                bw.newLine();
            }
        }
    }

    public boolean carregar(Carteira carteira) throws IOException {
        if (!Files.exists(arquivo)) {
            return false;
        }
        carteira.limpar();
        try (BufferedReader br = Files.newBufferedReader(arquivo, StandardCharsets.UTF_8)) {
            br.readLine(); // cabeçalho
            String linha;
            while ((linha = br.readLine()) != null) {
                if (linha.trim().isEmpty()) {
                    continue;
                }
                String[] partes = linha.split(";", -1);
                if (partes.length < 5) {
                    continue;
                }
                try {
                    String tipo = partes[0];
                    String desc = partes[1];
                    double valor = Double.parseDouble(partes[2]);
                    LocalDate data = LocalDate.parse(partes[3]);
                    String cat = partes[4];
                    if ("DESPESA".equalsIgnoreCase(tipo)) {
                        boolean pago = partes.length > 5 && Boolean.parseBoolean(partes[5]);
                        String forma = partes.length > 6 ? partes[6] : "PIX";
                        carteira.adicionarTransacao(new Despesa(desc, valor, data, cat, pago, forma));
                    } else if ("RECEITA".equalsIgnoreCase(tipo)) {
                        carteira.adicionarTransacao(new Receita(desc, valor, data, cat));
                    }
                } catch (RuntimeException ignored) {
                    // Ignora linha malformada para não corromper o restante da carteira
                }
            }
        }
        return true;
    }

    private String limparCampo(String valor) {
        if (valor == null) {
            return "";
        }
        return valor.replace(";", ",").replace("\r", " ").replace("\n", " ").trim();
    }
}
