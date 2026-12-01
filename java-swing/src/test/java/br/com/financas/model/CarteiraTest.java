package br.com.financas.model;

import br.com.financas.storage.ConfiguracaoUsuario;
import br.com.financas.storage.RepositorioArquivo;
import br.com.financas.ui.TransacaoDialog;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.IOException;
import java.nio.file.Path;
import java.time.LocalDate;

import static org.junit.Assert.*;

public class CarteiraTest {

    @Rule
    public TemporaryFolder tmp = new TemporaryFolder();

    @Test
    public void deveAplicarPolimorfismoNoBalancoMensal() {
        Carteira carteira = new Carteira();
        carteira.adicionarTransacao(new Receita("Salário", 3000.0, LocalDate.of(2026, 11, 5), "Salário"));
        carteira.adicionarTransacao(new Despesa("Mercado", 450.0, LocalDate.of(2026, 11, 10), "Alimentação", true, "débito"));
        carteira.adicionarTransacao(new Despesa("Energia", 200.0, LocalDate.of(2026, 11, 20), "Moradia", false, "boleto"));

        assertEquals(2350.0, carteira.calcularBalancoMensal(11, 2026, false), 0.001);
        assertEquals(2550.0, carteira.calcularBalancoMensal(11, 2026, true), 0.001);
    }

    @Test
    public void deveMarcarDespesaComoPaga() {
        Despesa d = new Despesa("Internet", 120.0, LocalDate.of(2026, 11, 15), "Moradia", false, "boleto");
        assertFalse(d.isPago());
        d.marcarComoPago();
        assertTrue(d.isPago());
    }

    @Test
    public void deveFiltrarPorCategoriaEOrdenarPorData() {
        Carteira carteira = new Carteira();
        carteira.adicionarTransacao(new Despesa("Almoço", 40.0, LocalDate.of(2026, 11, 15), "Alimentação", true, "PIX"));
        carteira.adicionarTransacao(new Despesa("Uber", 25.0, LocalDate.of(2026, 11, 18), "Transporte", true, "crédito"));

        assertEquals(1, carteira.filtrarPorCategoria("Alimentação").size());
        assertEquals(2, carteira.filtrarPorCategoria("Todas").size());
        assertEquals("Uber", carteira.getTransacoes().get(0).getDescricao());
    }

    @Test
    public void deveSubstituirESalvarCarregarCsv() throws IOException {
        Carteira carteira = new Carteira();
        Transacao original = new Despesa("Café;Padaria", 18.5, LocalDate.of(2026, 12, 1), "Alimentação", false, "PIX");
        carteira.adicionarTransacao(original);

        Transacao editada = new Despesa("Padaria Central", 22.0, LocalDate.of(2026, 12, 1), "Alimentação", true, "débito");
        assertTrue(carteira.substituirTransacao(original, editada));

        Path csv = tmp.newFile("carteira.csv").toPath();
        RepositorioArquivo repo = new RepositorioArquivo(csv);
        repo.salvar(carteira);

        Carteira recarregada = new Carteira();
        assertTrue(repo.carregar(recarregada));
        assertEquals(1, recarregada.getTransacoes().size());
        assertEquals("Padaria Central", recarregada.getTransacoes().get(0).getDescricao());
        assertEquals(-22.0, recarregada.calcularSaldoTotal(true), 0.001);
    }

    @Test
    public void deveAceitarFormatoMonetarioEDataBrasileiros() {
        assertEquals(1500.50, TransacaoDialog.parseValorMonetario("1.500,50"), 0.001);
        assertEquals(42.50, TransacaoDialog.parseValorMonetario("42,5"), 0.001);
        assertEquals(LocalDate.of(2026, 12, 1), TransacaoDialog.parseData("01/12/2026"));
        assertEquals(LocalDate.of(2026, 12, 1), TransacaoDialog.parseData("2026-12-01"));
    }

    @Test(expected = IllegalArgumentException.class)
    public void naoDeveAceitarValorNegativo() {
        new Receita("Inválida", -100.0, LocalDate.now(), "Outros");
    }

    @Test
    public void deveRegistrarECarregarNomeUsuarioUmaUnicaVez() throws IOException {
        Path cfgPath = tmp.getRoot().toPath().resolve("usuario.properties");
        ConfiguracaoUsuario cfg = new ConfiguracaoUsuario(cfgPath);
        assertFalse(cfg.possuiNomeRegistrado());
        assertNull(cfg.carregarNome());

        cfg.salvarNome("  Maria Clara  ");
        assertTrue(cfg.possuiNomeRegistrado());
        assertEquals("Maria Clara", new ConfiguracaoUsuario(cfgPath).carregarNome());

        assertFalse(cfg.isTemaEscuro());
        cfg.salvarTemaEscuro(true);
        assertTrue(new ConfiguracaoUsuario(cfgPath).isTemaEscuro());
    }
}
