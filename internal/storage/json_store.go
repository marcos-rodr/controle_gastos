package storage

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"controle_gastos/internal/finance"
)

// Store gerencia a persistência local em JSON da carteira.
type Store struct {
	mu       sync.RWMutex
	filePath string
	state    finance.CarteiraState
}

// ResolveDataPath escolhe o caminho do arquivo JSON próximo ao executável ou no diretório de configuração do usuário.
func ResolveDataPath(customPath string) (string, error) {
	if customPath != "" {
		return filepath.Abs(customPath)
	}

	exePath, err := os.Executable()
	if err == nil {
		exeDir := filepath.Dir(exePath)
		candidate := filepath.Join(exeDir, "financas_data.json")
		if isDirWritable(exeDir) {
			return candidate, nil
		}
	}

	cwd, err := os.Getwd()
	if err == nil && isDirWritable(cwd) {
		return filepath.Join(cwd, "financas_data.json"), nil
	}

	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	appDir := filepath.Join(cfgDir, "MarcosAndreFinancas")
	if err := os.MkdirAll(appDir, 0o755); err != nil {
		return "", err
	}
	return filepath.Join(appDir, "financas_data.json"), nil
}

func isDirWritable(dir string) bool {
	testFile := filepath.Join(dir, ".atom_write_test")
	f, err := os.Create(testFile)
	if err != nil {
		return false
	}
	_ = f.Close()
	_ = os.Remove(testFile)
	return true
}

// NewStore carrega ou inicializa o arquivo de dados local.
func NewStore(filePath string) (*Store, error) {
	s := &Store{filePath: filePath}
	if err := s.loadOrInit(); err != nil {
		return nil, err
	}
	return s, nil
}

func (s *Store) FilePath() string {
	return s.filePath
}

func (s *Store) loadOrInit() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	data, err := os.ReadFile(s.filePath)
	if errors.Is(err, os.ErrNotExist) {
		s.state = finance.DefaultState(time.Now())
		return s.saveLocked()
	}
	if err != nil {
		return err
	}

	var parsed finance.CarteiraState
	if err := json.Unmarshal(data, &parsed); err != nil {
		return fmt.Errorf("erro ao ler JSON local: %w", err)
	}
	if parsed.Configuracoes.LimiteMensal <= 0 {
		parsed.Configuracoes.LimiteMensal = 3500
	}
	if parsed.Configuracoes.LimiteCard <= 0 {
		parsed.Configuracoes.LimiteCard = 10000
	}
	parsed.Configuracoes.NomeUsuario = strings.TrimSpace(parsed.Configuracoes.NomeUsuario)
	if parsed.Configuracoes.ModoCalculo == "" {
		parsed.Configuracoes.ModoCalculo = "previsto"
	}
	if parsed.Configuracoes.Tema != "escuro" {
		parsed.Configuracoes.Tema = "claro"
	}
	s.state = parsed
	return nil
}

func (s *Store) saveLocked() error {
	dir := filepath.Dir(s.filePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(s.state, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := s.filePath + ".tmp"
	if err := os.WriteFile(tmpPath, raw, 0o644); err != nil {
		return err
	}
	return os.Rename(tmpPath, s.filePath)
}

func (s *Store) GetState() finance.CarteiraState {
	s.mu.RLock()
	defer s.mu.RUnlock()

	copyTx := make([]finance.RegistroTransacao, len(s.state.Transacoes))
	copy(copyTx, s.state.Transacoes)
	return finance.CarteiraState{
		Configuracoes: s.state.Configuracoes,
		Transacoes:    copyTx,
	}
}

func (s *Store) AddTransaction(reg finance.RegistroTransacao) (finance.RegistroTransacao, error) {
	t, err := finance.InstanciarTransacao(reg)
	if err != nil {
		return finance.RegistroTransacao{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if reg.ID == "" {
		reg.ID = fmt.Sprintf("tx-%d", time.Now().UnixNano())
	}
	if reg.Tipo == finance.TipoReceita {
		reg.Pago = true
		reg.FormaPagamento = ""
	} else if reg.FormaPagamento == "" {
		reg.FormaPagamento = "PIX"
	}
	reg.Descricao = t.GetDescricao()
	reg.Categoria = t.GetCategoria()

	s.state.Transacoes = append([]finance.RegistroTransacao{reg}, s.state.Transacoes...)
	if err := s.saveLocked(); err != nil {
		return finance.RegistroTransacao{}, err
	}
	return reg, nil
}

func (s *Store) UpdateTransaction(id string, reg finance.RegistroTransacao) (finance.RegistroTransacao, error) {
	reg.ID = id
	t, err := finance.InstanciarTransacao(reg)
	if err != nil {
		return finance.RegistroTransacao{}, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	for i, existing := range s.state.Transacoes {
		if existing.ID == id {
			if reg.Tipo == finance.TipoReceita {
				reg.Pago = true
				reg.FormaPagamento = ""
			} else if reg.FormaPagamento == "" {
				reg.FormaPagamento = "PIX"
			}
			reg.Descricao = t.GetDescricao()
			reg.Categoria = t.GetCategoria()
			s.state.Transacoes[i] = reg
			if err := s.saveLocked(); err != nil {
				return finance.RegistroTransacao{}, err
			}
			return reg, nil
		}
	}
	return finance.RegistroTransacao{}, errors.New("transação não encontrada")
}

func (s *Store) TogglePago(id string) (finance.RegistroTransacao, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	for i, existing := range s.state.Transacoes {
		if existing.ID == id {
			if existing.Tipo != finance.TipoDespesa {
				return finance.RegistroTransacao{}, errors.New("apenas despesas possuem estado de pagamento")
			}
			s.state.Transacoes[i].Pago = !s.state.Transacoes[i].Pago
			if err := s.saveLocked(); err != nil {
				return finance.RegistroTransacao{}, err
			}
			return s.state.Transacoes[i], nil
		}
	}
	return finance.RegistroTransacao{}, errors.New("transação não encontrada")
}

func (s *Store) DeleteTransaction(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for i, existing := range s.state.Transacoes {
		if existing.ID == id {
			s.state.Transacoes = append(s.state.Transacoes[:i], s.state.Transacoes[i+1:]...)
			return s.saveLocked()
		}
	}
	return errors.New("transação não encontrada")
}

func (s *Store) UpdateSettings(cfg finance.Configuracoes) (finance.Configuracoes, error) {
	if cfg.LimiteMensal <= 0 {
		return finance.Configuracoes{}, errors.New("limite mensal deve ser positivo")
	}
	if cfg.LimiteCard <= 0 {
		cfg.LimiteCard = 10000
	}
	cfg.NomeUsuario = strings.TrimSpace(cfg.NomeUsuario)
	if cfg.NomeUsuario == "" {
		return finance.Configuracoes{}, errors.New("nome do usuário é obrigatório")
	}
	if cfg.ModoCalculo != "efetivado" && cfg.ModoCalculo != "previsto" {
		cfg.ModoCalculo = "previsto"
	}
	if cfg.Tema != "escuro" {
		cfg.Tema = "claro"
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	s.state.Configuracoes = cfg
	if err := s.saveLocked(); err != nil {
		return finance.Configuracoes{}, err
	}
	return cfg, nil
}

func (s *Store) ReplaceState(next finance.CarteiraState) (finance.CarteiraState, error) {
	for i, reg := range next.Transacoes {
		if reg.ID == "" {
			reg.ID = fmt.Sprintf("tx-imp-%d-%d", time.Now().UnixNano(), i)
			next.Transacoes[i] = reg
		}
		if _, err := finance.InstanciarTransacao(reg); err != nil {
			return finance.CarteiraState{}, fmt.Errorf("transação inválida (%s): %w", reg.Descricao, err)
		}
	}
	if next.Configuracoes.LimiteMensal <= 0 {
		next.Configuracoes.LimiteMensal = 3500
	}
	if next.Configuracoes.LimiteCard <= 0 {
		next.Configuracoes.LimiteCard = 10000
	}
	next.Configuracoes.NomeUsuario = strings.TrimSpace(next.Configuracoes.NomeUsuario)
	if next.Configuracoes.ModoCalculo != "efetivado" {
		next.Configuracoes.ModoCalculo = "previsto"
	}
	if next.Configuracoes.Tema != "escuro" {
		next.Configuracoes.Tema = "claro"
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	s.state = next
	if err := s.saveLocked(); err != nil {
		return finance.CarteiraState{}, err
	}
	return s.state, nil
}

func (s *Store) ResetDemo() (finance.CarteiraState, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	nomeAtual := s.state.Configuracoes.NomeUsuario
	s.state = finance.DefaultState(time.Now())
	if nomeAtual != "" {
		s.state.Configuracoes.NomeUsuario = nomeAtual
	}
	if err := s.saveLocked(); err != nil {
		return finance.CarteiraState{}, err
	}
	return s.state, nil
}
