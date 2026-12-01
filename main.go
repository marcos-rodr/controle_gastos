package main

import (
	"embed"
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strings"
	"syscall"
	"time"

	"controle_gastos/internal/finance"
	"controle_gastos/internal/storage"
)

//go:embed all:web
var embeddedWeb embed.FS

func main() {
	port := flag.Int("port", 8787, "Porta HTTP local (usa próxima livre se ocupada)")
	lan := flag.Bool("lan", false, "Compartilhar na rede local (bind em 0.0.0.0)")
	dataPathFlag := flag.String("data", "", "Caminho personalizado para o arquivo JSON da carteira")
	noOpen := flag.Bool("no-open", false, "Não abrir o navegador automaticamente")
	flag.Parse()

	dataPath, err := storage.ResolveDataPath(*dataPathFlag)
	if err != nil {
		log.Fatalf("Erro ao resolver caminho de dados: %v", err)
	}

	store, err := storage.NewStore(dataPath)
	if err != nil {
		log.Fatalf("Erro ao iniciar armazenamento local: %v", err)
	}

	host := "127.0.0.1"
	if *lan {
		host = "0.0.0.0"
	}

	listener, actualPort, err := listenAvailable(host, *port)
	if err != nil {
		log.Fatalf("Erro ao abrir porta HTTP: %v", err)
	}

	mux := http.NewServeMux()
	registerAPI(mux, store)

	webFS, err := fs.Sub(embeddedWeb, "web")
	if err != nil {
		log.Fatalf("Erro ao carregar assets embutidos: %v", err)
	}
	fileServer := http.FileServer(http.FS(webFS))
	mux.Handle("/", fileServer)

	srv := &http.Server{
		Handler:           withCORS(mux),
		ReadHeaderTimeout: 10 * time.Second,
	}

	localURL := fmt.Sprintf("http://127.0.0.1:%d", actualPort)
	fmt.Println("====================================================")
	fmt.Println("  Marcos André — Controle Financeiro")
	fmt.Println("====================================================")
	fmt.Printf("  Acesso local:   %s\n", localURL)
	if *lan {
		for _, ip := range localIPv4s() {
			fmt.Printf("  Acesso na rede: http://%s:%d\n", ip, actualPort)
		}
	}
	fmt.Printf("  Arquivo JSON:   %s\n", store.FilePath())
	fmt.Println("  Pressione Ctrl+C para encerrar.")
	fmt.Println("====================================================")

	if !*noOpen {
		go func() {
			time.Sleep(350 * time.Millisecond)
			openBrowser(localURL)
		}()
	}

	go func() {
		sigCh := make(chan os.Signal, 1)
		signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
		<-sigCh
		fmt.Println("\nEncerrando servidor...")
		_ = srv.Close()
	}()

	if err := srv.Serve(listener); err != nil && err != http.ErrServerClosed {
		log.Fatalf("Erro no servidor HTTP: %v", err)
	}
}

func listenAvailable(host string, preferred int) (net.Listener, int, error) {
	for offset := 0; offset < 20; offset++ {
		p := preferred + offset
		ln, err := net.Listen("tcp", fmt.Sprintf("%s:%d", host, p))
		if err == nil {
			return ln, p, nil
		}
	}
	ln, err := net.Listen("tcp", fmt.Sprintf("%s:0", host))
	if err != nil {
		return nil, 0, err
	}
	addr := ln.Addr().(*net.TCPAddr)
	return ln, addr.Port, nil
}

func registerAPI(mux *http.ServeMux, store *storage.Store) {
	mux.HandleFunc("/api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":       true,
			"dataFile": store.FilePath(),
			"os":       runtime.GOOS,
			"arch":     runtime.GOARCH,
		})
	})

	mux.HandleFunc("/api/state", func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet:
			writeJSON(w, http.StatusOK, store.GetState())
		case http.MethodPut, http.MethodPost:
			var next finance.CarteiraState
			if err := json.NewDecoder(r.Body).Decode(&next); err != nil {
				writeError(w, http.StatusBadRequest, "JSON inválido")
				return
			}
			saved, err := store.ReplaceState(next)
			if err != nil {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			writeJSON(w, http.StatusOK, saved)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Método não permitido")
		}
	})

	mux.HandleFunc("/api/reset", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "Método não permitido")
			return
		}
		saved, err := store.ResetDemo()
		if err != nil {
			writeError(w, http.StatusInternalServerError, err.Error())
			return
		}
		writeJSON(w, http.StatusOK, saved)
	})

	mux.HandleFunc("/api/settings", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut && r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "Método não permitido")
			return
		}
		var cfg finance.Configuracoes
		if err := json.NewDecoder(r.Body).Decode(&cfg); err != nil {
			writeError(w, http.StatusBadRequest, "JSON inválido")
			return
		}
		updated, err := store.UpdateSettings(cfg)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		writeJSON(w, http.StatusOK, updated)
	})

	mux.HandleFunc("/api/transactions", func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet:
			writeJSON(w, http.StatusOK, store.GetState().Transacoes)
		case http.MethodPost:
			var reg finance.RegistroTransacao
			if err := json.NewDecoder(r.Body).Decode(&reg); err != nil {
				writeError(w, http.StatusBadRequest, "JSON inválido")
				return
			}
			created, err := store.AddTransaction(reg)
			if err != nil {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			writeJSON(w, http.StatusCreated, created)
		default:
			writeError(w, http.StatusMethodNotAllowed, "Método não permitido")
		}
	})

	mux.HandleFunc("/api/transactions/", func(w http.ResponseWriter, r *http.Request) {
		trimmed := strings.TrimPrefix(r.URL.Path, "/api/transactions/")
		if trimmed == "" {
			writeError(w, http.StatusBadRequest, "ID ausente")
			return
		}

		if strings.HasSuffix(trimmed, "/toggle-pago") && r.Method == http.MethodPost {
			id := strings.TrimSuffix(trimmed, "/toggle-pago")
			updated, err := store.TogglePago(id)
			if err != nil {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			writeJSON(w, http.StatusOK, updated)
			return
		}

		id := trimmed
		switch r.Method {
		case http.MethodPut:
			var reg finance.RegistroTransacao
			if err := json.NewDecoder(r.Body).Decode(&reg); err != nil {
				writeError(w, http.StatusBadRequest, "JSON inválido")
				return
			}
			updated, err := store.UpdateTransaction(id, reg)
			if err != nil {
				writeError(w, http.StatusBadRequest, err.Error())
				return
			}
			writeJSON(w, http.StatusOK, updated)
		case http.MethodDelete:
			if err := store.DeleteTransaction(id); err != nil {
				writeError(w, http.StatusNotFound, err.Error())
				return
			}
			writeJSON(w, http.StatusOK, map[string]bool{"deleted": true})
		default:
			writeError(w, http.StatusMethodNotAllowed, "Método não permitido")
		}
	})
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("cmd", "/c", "start", "", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func localIPv4s() []string {
	var ips []string
	ifaces, err := net.Interfaces()
	if err != nil {
		return ips
	}
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			ipNet, ok := addr.(*net.IPNet)
			if !ok || ipNet.IP == nil {
				continue
			}
			v4 := ipNet.IP.To4()
			if v4 == nil || v4.IsLoopback() {
				continue
			}
			ips = append(ips, v4.String())
		}
	}
	return ips
}
