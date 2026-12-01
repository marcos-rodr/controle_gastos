import {
  Carteira,
  Receita,
  Despesa,
  CATEGORIAS_RECEITA,
  CATEGORIAS_DESPESA,
  FORMAS_PAGAMENTO,
} from './domain.js';
import {
  formatBRL,
  renderActivitySpline,
  renderBudgetGauge,
  renderMonthlyComparisonChart,
} from './charts.js';

const LOCAL_STORAGE_KEY = 'marcos_andre_financas_v1';

const CARD_PROFILES = [
  { key: 'todos', label: 'Carteira Geral', digits: '3456' },
  { key: 'PIX', label: 'PIX Instantâneo', digits: '8821' },
  { key: 'crédito', label: 'Cartão Crédito', digits: '3456' },
  { key: 'débito', label: 'Cartão Débito', digits: '7714' },
  { key: 'dinheiro', label: 'Dinheiro Físico', digits: '0001' },
  { key: 'boleto', label: 'Boleto Bancário', digits: '4920' },
];

const state = {
  view: 'dashboard',
  serverOnline: false,
  dataFile: '',
  carteira: new Carteira(),
  config: {
    nomeUsuario: '',
    limiteMensal: 3500,
    limiteCard: 10000,
    modoCalculo: 'previsto',
    tema: 'claro',
  },
  searchQuery: '',
  activityPeriod: 'week',
  activeSplineIdx: -1,
  cardCarouselIdx: 0,
  analyticsMonth: new Date().getMonth() + 1,
  analyticsYear: new Date().getFullYear(),
  txFilters: {
    tipo: 'todos',
    categoria: 'todas',
    status: 'todos',
    forma: 'todas',
    mesAno: 'todos',
  },
};

const els = {
  mainContent: document.getElementById('mainContent'),
  pageTitle: document.getElementById('pageTitle'),
  brandNameLabel: document.getElementById('brandNameLabel'),
  serverSyncBadge: document.getElementById('serverSyncBadge'),
  globalSearchInput: document.getElementById('globalSearchInput'),
  pendingCountBadge: document.getElementById('pendingCountBadge'),
  avatarInitials: document.getElementById('avatarInitials'),
  toastContainer: document.getElementById('toastContainer'),

  onboardingModalBackdrop: document.getElementById('onboardingModalBackdrop'),
  onboardingForm: document.getElementById('onboardingForm'),
  onboardingNameInput: document.getElementById('onboardingNameInput'),
  onboardingError: document.getElementById('onboardingError'),

  txModalBackdrop: document.getElementById('txModalBackdrop'),
  txModalTitle: document.getElementById('txModalTitle'),
  txForm: document.getElementById('txForm'),
  txIdInput: document.getElementById('txIdInput'),
  segReceita: document.getElementById('segReceita'),
  segDespesa: document.getElementById('segDespesa'),
  txDescricao: document.getElementById('txDescricao'),
  txValor: document.getElementById('txValor'),
  txData: document.getElementById('txData'),
  txCategoria: document.getElementById('txCategoria'),
  txFormaPagamento: document.getElementById('txFormaPagamento'),
  fieldFormaPagamento: document.getElementById('fieldFormaPagamento'),
  fieldPagoRow: document.getElementById('fieldPagoRow'),
  txPago: document.getElementById('txPago'),
  txFormError: document.getElementById('txFormError'),
  txSubmitBtn: document.getElementById('txSubmitBtn'),

  settingsModalBackdrop: document.getElementById('settingsModalBackdrop'),
  settingsForm: document.getElementById('settingsForm'),
  cfgNome: document.getElementById('cfgNome'),
  cfgLimiteMensal: document.getElementById('cfgLimiteMensal'),
  cfgLimiteCard: document.getElementById('cfgLimiteCard'),
  cfgModoCalculo: document.getElementById('cfgModoCalculo'),
  cfgTema: document.getElementById('cfgTema'),
  iconThemeMoon: document.getElementById('iconThemeMoon'),
  iconThemeSun: document.getElementById('iconThemeSun'),
};

let modalTipo = 'despesa';

async function init() {
  bindStaticEvents();
  await loadStateFromBackendOrLocal();
  render();
  if (!String(state.config.nomeUsuario || '').trim()) {
    openOnboardingModal();
  }
}

function bindStaticEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
    });
  });

  document.getElementById('brandHomeBtn').addEventListener('click', () => {
    switchView('dashboard');
  });

  document.getElementById('sidebarQuickAdd').addEventListener('click', () => {
    openTxModal(null, 'despesa');
  });

  document.getElementById('btnOpenDataView').addEventListener('click', () => {
    switchView('settings');
  });

  document.getElementById('btnPendingBell').addEventListener('click', () => {
    state.txFilters.tipo = 'despesa';
    state.txFilters.status = 'pendentes';
    switchView('transactions');
  });

  document.getElementById('btnProfileSettings').addEventListener('click', () => {
    openSettingsModal();
  });

  document.getElementById('btnToggleTheme').addEventListener('click', async () => {
    const nextTema = state.config.tema === 'escuro' ? 'claro' : 'escuro';
    await saveSettings({ ...state.config, tema: nextTema });
    showToast(nextTema === 'escuro' ? 'Tema escuro ativado.' : 'Tema claro ativado.');
  });

  els.globalSearchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    if (state.view !== 'transactions' && state.searchQuery.trim().length > 1) {
      switchView('transactions');
      return;
    }
    render();
  });

  document.getElementById('txModalClose').addEventListener('click', closeTxModal);
  document.getElementById('txCancelBtn').addEventListener('click', closeTxModal);
  els.txModalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.txModalBackdrop) closeTxModal();
  });

  els.segReceita.addEventListener('click', () => setModalTipo('receita'));
  els.segDespesa.addEventListener('click', () => setModalTipo('despesa'));
  els.txForm.addEventListener('submit', handleTxSubmit);

  document.getElementById('settingsModalClose').addEventListener('click', closeSettingsModal);
  document.getElementById('settingsCancelBtn').addEventListener('click', closeSettingsModal);
  els.settingsModalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.settingsModalBackdrop) closeSettingsModal();
  });
  els.settingsForm.addEventListener('submit', handleSettingsSubmit);
  els.onboardingForm.addEventListener('submit', handleOnboardingSubmit);
}

async function loadStateFromBackendOrLocal() {
  try {
    const [healthRes, stateRes] = await Promise.all([
      fetch('/api/health'),
      fetch('/api/state'),
    ]);
    if (healthRes.ok && stateRes.ok) {
      const health = await healthRes.json();
      const data = await stateRes.json();
      state.serverOnline = true;
      state.dataFile = health.dataFile || '';
      applyLoadedState(data);
      saveMirrorToLocalStorage();
      return;
    }
  } catch {
    // Fallback para localStorage
  }

  state.serverOnline = false;
  const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (cached) {
    try {
      applyLoadedState(JSON.parse(cached));
      return;
    } catch {
      // ignora cache inválido
    }
  }
  applyLoadedState(criarDadosDemoOffline());
}

function criarDadosDemoOffline() {
  const hoje = new Date();
  const y = hoje.getFullYear();
  const m = String(hoje.getMonth() + 1).padStart(2, '0');
  const daysAgo = (n) => {
    const d = new Date(hoje);
    d.setDate(hoje.getDate() - n);
    return toISODate(d);
  };
  return {
    configuracoes: {
      nomeUsuario: '',
      limiteMensal: 3500,
      limiteCard: 10000,
      modoCalculo: 'previsto',
      tema: 'claro',
    },
    transacoes: [
      { id: 'tx-1', tipo: 'receita', descricao: 'Salário mensal', valor: 5200, data: `${y}-${m}-01`, categoria: 'Salário' },
      { id: 'tx-2', tipo: 'receita', descricao: 'Projeto Freelance', valor: 980, data: daysAgo(1), categoria: 'Rendimentos' },
      { id: 'tx-3', tipo: 'despesa', descricao: 'Aluguel & Condomínio', valor: 1650, data: `${y}-${m}-01`, categoria: 'Moradia', pago: true, formaPagamento: 'PIX' },
      { id: 'tx-4', tipo: 'despesa', descricao: 'Supermercado Central', valor: 485.5, data: daysAgo(2), categoria: 'Alimentação', pago: true, formaPagamento: 'débito' },
      { id: 'tx-5', tipo: 'despesa', descricao: 'Conta de Energia', valor: 210, data: daysAgo(0), categoria: 'Moradia', pago: false, formaPagamento: 'boleto' },
    ],
  };
}

function applyLoadedState(data) {
  if (data.configuracoes) {
    state.config = { ...state.config, ...data.configuracoes };
  }
  const list = Array.isArray(data.transacoes) ? data.transacoes : [];
  state.carteira.substituirTransacoes(list);
}

function saveMirrorToLocalStorage() {
  try {
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        configuracoes: state.config,
        transacoes: state.carteira.transacoes.map((t) => t.toJSON()),
      })
    );
  } catch {
    // ignore quota errors
  }
}

function switchView(nextView) {
  state.view = nextView;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === nextView);
  });
  render();
}

function showToast(msg) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = msg;
  els.toastContainer.appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

function applyTheme() {
  const isDark = state.config.tema === 'escuro';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  if (els.iconThemeMoon && els.iconThemeSun) {
    els.iconThemeMoon.classList.toggle('is-hidden', isDark);
    els.iconThemeSun.classList.toggle('is-hidden', !isDark);
  }
}

function updateTopChrome() {
  applyTheme();
  const nome = String(state.config.nomeUsuario || '').trim();
  const saudacao = nome ? `Olá, ${nome}` : 'Dashboard';
  const titles = {
    dashboard: saudacao,
    analytics: 'Balanço & Relatórios',
    transactions: 'Transações',
    settings: 'Dados & Ajustes',
  };
  els.pageTitle.textContent = titles[state.view] || saudacao;
  els.brandNameLabel.textContent = nome;
  document.title = nome ? `Olá, ${nome}` : 'Controle Financeiro';

  if (state.serverOnline) {
    els.serverSyncBadge.textContent = 'Sincronizado';
    els.serverSyncBadge.classList.remove('is-offline');
    els.serverSyncBadge.title = state.dataFile || '';
  } else {
    els.serverSyncBadge.textContent = 'Navegador';
    els.serverSyncBadge.classList.add('is-offline');
  }

  const pendentes = state.carteira.filtrarDespesasPendentes();
  if (pendentes.length > 0) {
    els.pendingCountBadge.textContent = String(pendentes.length);
    els.pendingCountBadge.classList.remove('is-hidden');
  } else {
    els.pendingCountBadge.classList.add('is-hidden');
  }

  const parts = (nome || 'U')
    .trim()
    .split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`
      : parts[0].slice(0, 2);
  els.avatarInitials.textContent = initials.toUpperCase();
}

function openOnboardingModal() {
  els.onboardingError.classList.add('is-hidden');
  els.onboardingNameInput.value = '';
  els.onboardingModalBackdrop.classList.remove('is-hidden');
  setTimeout(() => els.onboardingNameInput.focus(), 40);
}

async function handleOnboardingSubmit(e) {
  e.preventDefault();
  const nome = els.onboardingNameInput.value.trim();
  if (!nome) {
    els.onboardingError.textContent = 'Informe seu nome para continuar.';
    els.onboardingError.classList.remove('is-hidden');
    return;
  }
  await saveSettings({ ...state.config, nomeUsuario: nome });
  els.onboardingModalBackdrop.classList.add('is-hidden');
  showToast(`Bem-vindo, ${nome}!`);
}

function render() {
  updateTopChrome();
  if (state.view === 'dashboard') {
    renderDashboard();
  } else if (state.view === 'analytics') {
    renderAnalytics();
  } else if (state.view === 'transactions') {
    renderTransactionsView();
  } else if (state.view === 'settings') {
    renderSettingsView();
  }
}

/* ==================== VIEW 1: DASHBOARD ==================== */
function renderDashboard() {
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  const prevDate = new Date(curYear, now.getMonth() - 1, 1);
  const prevMonth = prevDate.getMonth() + 1;
  const prevYear = prevDate.getFullYear();

  const apenasPagas = state.config.modoCalculo === 'efetivado';
  const saldoTotal = state.carteira.calcularSaldoTotal(apenasPagas);
  const balancoAtual = state.carteira.calcularBalancoMensal(curMonth, curYear, apenasPagas);
  const balancoAnterior = state.carteira.calcularBalancoMensal(prevMonth, prevYear, apenasPagas);

  let deltaPct = 0;
  if (Math.abs(balancoAnterior.balanco) > 0.01) {
    deltaPct = ((balancoAtual.balanco - balancoAnterior.balanco) / Math.abs(balancoAnterior.balanco)) * 100;
  } else if (balancoAtual.balanco !== 0) {
    deltaPct = balancoAtual.balanco > 0 ? 100 : -100;
  }
  const deltaPositive = deltaPct >= 0;

  const pendentes = state.carteira.filtrarDespesasPendentes();
  const topCategorias = state.carteira.agruparPorCategoria(curMonth, curYear, 'despesa', false);
  const ticketCards = buildDashboardTickets(pendentes, topCategorias);

  const gastoMes = balancoAtual.despesas;
  const limiteMes = state.config.limiteMensal || 3500;
  const pctUso = Math.round((gastoMes / Math.max(limiteMes, 1)) * 100);
  const statusOrcamento = pctUso <= 85 ? 'Dentro da meta' : pctUso <= 100 ? 'Atenção' : 'Acima do limite';

  const profile = CARD_PROFILES[state.cardCarouselIdx % CARD_PROFILES.length];
  let cardAmount = saldoTotal;
  let cardUsageAmount = gastoMes;
  if (profile.key !== 'todos') {
    const porForma = state.carteira.agruparPorFormaPagamento(curMonth, curYear);
    const found = porForma.find((f) => f.forma.toLowerCase() === profile.key.toLowerCase());
    cardAmount = found ? found.total : 0;
    cardUsageAmount = cardAmount;
  }
  const limitCard = state.config.limiteCard || 10000;
  const cardProgressPct = Math.min(100, Math.round((Math.abs(cardUsageAmount) / Math.max(limitCard, 1)) * 100));

  const recentes = state.carteira.transacoes.slice(0, 4);

  els.mainContent.innerHTML = `
    <div class="dashboard-layout">
      <div class="dashboard-left">
        <div class="top-split-row">
          <section class="balance-pane">
            <div>
              <div class="pane-kicker-row">
                <span class="pane-kicker">Seu Saldo</span>
                <button class="mode-pill-toggle" id="btnToggleCalcMode">
                  ${apenasPagas ? 'Somente Pagas' : 'Previsto'}
                </button>
              </div>
              <div class="balance-value ${saldoTotal < 0 ? 'is-negative' : ''}">${formatBRL(saldoTotal)}</div>
              <div class="balance-delta ${deltaPositive ? '' : 'is-down'}">
                <span class="delta-dot">
                  <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                    ${deltaPositive ? '<path d="M8 12V4M4.5 7.5 8 4l3.5 3.5"/>' : '<path d="M8 4v8M4.5 8.5 8 12l3.5-3.5"/>'}
                  </svg>
                </span>
                <span>${deltaPositive ? '+' : ''}${deltaPct.toFixed(1).replace('.', ',')}% vs mês anterior</span>
              </div>
            </div>

            <div class="balance-actions">
              <button class="btn-wallet" id="btnDashboardNewTx">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/>
                  <path d="M21 11h-6a2 2 0 0 0 0 4h6v-4z"/>
                </svg>
                Nova Transação
              </button>
              <button class="btn-wallet-secondary" id="btnDashboardGoWallet">Carteira</button>
            </div>
          </section>

          <section class="activity-pane">
            <div class="activity-header">
              <span class="pane-kicker">Atividade</span>
              <select class="period-select" id="activityPeriodSelect" aria-label="Período do gráfico">
                <option value="week" ${state.activityPeriod === 'week' ? 'selected' : ''}>Última semana</option>
                <option value="month" ${state.activityPeriod === 'month' ? 'selected' : ''}>Este mês</option>
                <option value="6m" ${state.activityPeriod === '6m' ? 'selected' : ''}>Últimos 6 meses</option>
              </select>
            </div>
            <div class="spline-wrap" id="dashboardSplineWrap"></div>
          </section>
        </div>

        <div class="lower-left-section">
          <div class="middle-split-row">
            <section>
              <h2 class="section-heading">
                <span>${pendentes.length > 0 ? 'Despesas Pendentes' : 'Maiores Categorias'}</span>
                <button class="section-sublink" id="btnSeeAllPending">Ver todas</button>
              </h2>
              <div class="tickets-stack">
                ${ticketCards}
              </div>
            </section>

            <section class="level-card">
              <h2 class="section-heading">
                <span>Controle Mensal</span>
                <button class="section-sublink" id="btnEditMonthlyLimit">Ajustar meta</button>
              </h2>

              <div class="level-meta-row">
                <div>
                  <div class="meta-label">Situação</div>
                  <div class="meta-strong">${statusOrcamento}</div>
                </div>
                <div style="text-align:right">
                  <div class="meta-label">Gasto no mês</div>
                  <div class="meta-strong">${formatBRL(gastoMes)} <span class="meta-muted">/ ${formatBRL(limiteMes)}</span></div>
                </div>
              </div>

              <div class="gauge-wrap" id="dashboardGaugeWrap"></div>

              <button class="mint-cta-pill ${pctUso > 100 ? 'is-warning' : ''}" id="btnGoAnalytics">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/>
                  <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>
                </svg>
                <span>${
                  pctUso <= 100
                    ? `${pctUso}% do orçamento mensal utilizado`
                    : `Orçamento excedido em ${pctUso - 100}% neste mês`
                }</span>
              </button>
            </section>
          </div>

          <div class="promo-banner">
            <svg class="promo-decor" viewBox="0 0 90 84" aria-hidden="true">
              <path d="M 10 8 A 22 22 0 0 0 54 8" fill="none" stroke="#7B7CF6" stroke-width="14" stroke-linecap="butt"/>
              <polygon points="48,18 53,34 69,24 58,39 74,45 57,49 65,65 49,54 44,71 40,54 24,62 35,47 20,38 38,37 31,20 45,32" fill="#34E0A1"/>
            </svg>
            <div class="promo-text">
              Exporte ou importe sua carteira em JSON a qualquer momento.
            </div>
            <button class="promo-btn" id="btnBannerSettings">Gerenciar Dados</button>
          </div>
        </div>
      </div>

      <aside class="dashboard-right">
        <div>
          <h2 class="section-heading">Meus Meios</h2>
          <div class="cards-carousel">
            <button class="carousel-arrow" id="btnCardPrev" aria-label="Meio anterior">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
                <path d="m15 18-6-6 6-6"/>
              </svg>
            </button>

            <div class="planet-card">
              <div class="card-top-rings">
                <svg viewBox="0 0 40 24" width="34" height="20" aria-hidden="true">
                  <circle cx="15" cy="12" r="8" fill="none" stroke="#111318" stroke-width="1.3"/>
                  <circle cx="25" cy="12" r="8" fill="none" stroke="#111318" stroke-width="1.3"/>
                </svg>
              </div>

              <div class="card-middle">
                <div class="card-amount">${formatBRL(cardAmount)}</div>
                <div class="card-number">•••• •••• •••• ${profile.digits}</div>
              </div>

              <div class="card-bottom">
                <div class="card-brand">
                  <svg viewBox="0 0 36 28" width="28" height="22" aria-hidden="true">
                    <ellipse cx="18" cy="14" rx="15" ry="5.2" transform="rotate(-22 18 14)" fill="none" stroke="#9EA4F8" stroke-width="1.3"/>
                    <ellipse cx="18" cy="14" rx="14" ry="4.5" transform="rotate(14 18 14)" fill="none" stroke="#62E5C6" stroke-width="1.2"/>
                    <circle cx="18" cy="14" r="6.8" fill="#111318"/>
                  </svg>
                  <span class="card-brand-label">${escapeHtml(profile.label)}</span>
                </div>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#111318" stroke-width="1.8" stroke-linecap="round">
                  <path d="M6 15a4 4 0 0 1 0-6"/>
                  <path d="M10 17a7 7 0 0 1 0-10"/>
                  <path d="M14 19a10 10 0 0 1 0-14"/>
                </svg>
              </div>
            </div>

            <button class="carousel-arrow" id="btnCardNext" aria-label="Próximo meio">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
                <path d="m9 18 6-6-6-6"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="limit-block">
          <div class="limit-row">
            <span class="limit-label">${profile.key === 'todos' ? 'Gasto vs Limite' : `Gasto em ${profile.key}`}</span>
            <span class="limit-values"><strong>${formatBRL(cardUsageAmount)}</strong> <span>/ ${formatBRL(limitCard)}</span></span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${cardProgressPct}%"></div>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; flex:1;">
          <h2 class="section-heading" style="margin-bottom:14px;">Atividade Recente</h2>
          <div class="recent-list">
            ${
              recentes.length
                ? recentes.map(renderActivityRow).join('')
                : '<p style="font-size:13px; color:var(--ink-secondary);">Nenhuma movimentação registrada.</p>'
            }
          </div>
          <button class="show-more-btn" id="btnShowMoreTx">
            <span>Ver Mais</span>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="m6 9 6 6 6-6"/>
            </svg>
          </button>
        </div>
      </aside>
    </div>
  `;

  const series = buildActivitySeries(state.activityPeriod);
  const splineWrap = document.getElementById('dashboardSplineWrap');
  const handleSelectSpline = (newIdx) => {
    state.activeSplineIdx = newIdx;
    renderActivitySpline(splineWrap, series, state.activeSplineIdx, handleSelectSpline);
  };
  renderActivitySpline(splineWrap, series, state.activeSplineIdx, handleSelectSpline);
  renderBudgetGauge(document.getElementById('dashboardGaugeWrap'), gastoMes, limiteMes);

  document.getElementById('btnToggleCalcMode').addEventListener('click', async () => {
    const nextMode = state.config.modoCalculo === 'efetivado' ? 'previsto' : 'efetivado';
    await saveSettings({ ...state.config, modoCalculo: nextMode });
    showToast(
      nextMode === 'efetivado'
        ? 'Exibindo somente despesas pagas'
        : 'Exibindo todas as despesas do período'
    );
  });

  document.getElementById('btnDashboardNewTx').addEventListener('click', () => {
    openTxModal(null, 'despesa');
  });

  document.getElementById('btnDashboardGoWallet').addEventListener('click', () => {
    switchView('transactions');
  });

  document.getElementById('activityPeriodSelect').addEventListener('change', (e) => {
    state.activityPeriod = e.target.value;
    state.activeSplineIdx = -1;
    render();
  });

  document.getElementById('btnSeeAllPending').addEventListener('click', () => {
    if (pendentes.length > 0) {
      state.txFilters.tipo = 'despesa';
      state.txFilters.status = 'pendentes';
    }
    switchView('transactions');
  });

  document.getElementById('btnEditMonthlyLimit').addEventListener('click', openSettingsModal);
  document.getElementById('btnGoAnalytics').addEventListener('click', () => switchView('analytics'));
  document.getElementById('btnBannerSettings').addEventListener('click', () => switchView('settings'));

  document.getElementById('btnCardPrev').addEventListener('click', () => {
    state.cardCarouselIdx = (state.cardCarouselIdx - 1 + CARD_PROFILES.length) % CARD_PROFILES.length;
    render();
  });
  document.getElementById('btnCardNext').addEventListener('click', () => {
    state.cardCarouselIdx = (state.cardCarouselIdx + 1) % CARD_PROFILES.length;
    render();
  });

  document.getElementById('btnShowMoreTx').addEventListener('click', () => {
    switchView('transactions');
  });

  document.querySelectorAll('[data-pay-id]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await togglePagoTransaction(btn.dataset.payId);
    });
  });

  document.querySelectorAll('[data-filter-cat]').forEach((card) => {
    card.addEventListener('click', () => {
      state.txFilters.categoria = card.dataset.filterCat;
      switchView('transactions');
    });
  });

  document.querySelectorAll('[data-edit-tx]').forEach((row) => {
    row.addEventListener('click', () => {
      const tx = state.carteira.buscarPorId(row.dataset.editTx);
      if (tx) openTxModal(tx);
    });
  });
}

function buildDashboardTickets(pendentes, topCategorias) {
  if (pendentes.length > 0) {
    return pendentes
      .slice(0, 2)
      .map(
        (d) => `
      <div class="ticket-card" data-edit-tx="${escapeHtml(d.id)}">
        <div class="ticket-main">
          <div class="ticket-top-line">
            <span class="ticket-amount">${formatBRL(d.valor)}</span>
            <span class="ticket-note">${escapeHtml(d.formaPagamento)} • pendente</span>
          </div>
          <div class="ticket-title">${escapeHtml(d.descricao)}</div>
          <div class="ticket-sub">${escapeHtml(d.categoria)} • ${formatDateBR(d.data)}</div>
        </div>
        <div class="ticket-stub">
          <button class="ticket-action-pill" data-pay-id="${escapeHtml(d.id)}">
            Quitar
          </button>
        </div>
      </div>
    `
      )
      .join('');
  }

  if (topCategorias.length > 0) {
    return topCategorias
      .slice(0, 2)
      .map(
        (cat) => `
      <div class="ticket-card" data-filter-cat="${escapeHtml(cat.categoria)}">
        <div class="ticket-main">
          <div class="ticket-top-line">
            <span class="ticket-amount">${formatBRL(cat.total)}</span>
            <span class="ticket-note">gasto no mês</span>
          </div>
          <div class="ticket-title">${escapeHtml(cat.categoria)}</div>
          <div class="ticket-sub">Ver lançamentos</div>
        </div>
        <div class="ticket-stub">
          <button class="ticket-action-pill is-neutral" type="button">Filtrar</button>
        </div>
      </div>
    `
      )
      .join('');
  }

  return `
    <div class="ticket-card">
      <div class="ticket-main">
        <div class="ticket-top-line">
          <span class="ticket-amount">Tudo em dia</span>
        </div>
        <div class="ticket-title">Sem pendências</div>
        <div class="ticket-sub">Nenhuma despesa em aberto</div>
      </div>
      <div class="ticket-stub">
        <span class="ticket-action-pill">100%</span>
      </div>
    </div>
  `;
}

function renderActivityRow(t) {
  const isReceita = t.tipo === 'receita';
  const palette = categoryVisual(t.categoria, isReceita);
  const metaText = isReceita
    ? `${formatDateBR(t.data)} • ${t.categoria}`
    : `${formatDateBR(t.data)} • ${t.formaPagamento}`;

  return `
    <div class="activity-item" data-edit-tx="${escapeHtml(t.id)}">
      <div class="activity-left">
        <div class="activity-icon-circle" style="background:${palette.bg}; color:${palette.fg};">
          ${escapeHtml(palette.letter)}
        </div>
        <div class="activity-info">
          <div class="activity-name">${escapeHtml(t.descricao)}</div>
          <div class="activity-meta">
            ${
              !isReceita
                ? `<span class="status-dot ${t.pago ? 'is-paid' : 'is-pending'}" title="${
                    t.pago ? 'Pago' : 'Pendente'
                  }"></span>`
                : ''
            }
            <span>${escapeHtml(metaText)}</span>
          </div>
        </div>
      </div>
      <div class="activity-amount ${isReceita ? 'is-income' : ''}">
        ${isReceita ? '+' : '-'}${formatBRL(t.valor)}
      </div>
    </div>
  `;
}

function buildActivitySeries(period) {
  const now = new Date();
  const list = state.carteira.transacoes;

  if (period === '6m') {
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const m = d.getMonth() + 1;
      const y = d.getFullYear();
      const b = state.carteira.calcularBalancoMensal(m, y, false);
      const label = d
        .toLocaleDateString('pt-BR', { month: 'short' })
        .replace('.', '');
      out.push({ label: capitalize(label), value: b.despesas });
    }
    return out;
  }

  if (period === 'month') {
    const m = now.getMonth() + 1;
    const y = now.getFullYear();
    const { itens } = state.carteira.calcularBalancoMensal(m, y, false);
    const buckets = [0, 0, 0, 0];
    for (const t of itens) {
      if (t.tipo !== 'despesa') continue;
      const day = Number(t.data.split('-')[2]) || 1;
      const idx = Math.min(3, Math.floor((day - 1) / 8));
      buckets[idx] += t.valor;
    }
    return [
      { label: 'Sem 1', value: buckets[0] },
      { label: 'Sem 2', value: buckets[1] },
      { label: 'Sem 3', value: buckets[2] },
      { label: 'Sem 4', value: buckets[3] },
    ];
  }

  const daysPT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = toISODate(d);
    let totalDia = 0;
    for (const t of list) {
      if (t.data === iso && t.tipo === 'despesa') {
        totalDia += t.valor;
      }
    }
    out.push({ label: daysPT[d.getDay()], value: Math.round(totalDia * 100) / 100 });
  }
  const hasAny = out.some((p) => p.value > 0);
  if (!hasAny) {
    const { itens } = state.carteira.calcularBalancoMensal(now.getMonth() + 1, now.getFullYear(), false);
    const weekMap = [0, 0, 0, 0, 0, 0, 0];
    for (const t of itens) {
      if (t.tipo !== 'despesa') continue;
      const [yy, mm, dd] = t.data.split('-').map(Number);
      const dt = new Date(yy, mm - 1, dd);
      weekMap[dt.getDay()] += t.valor;
    }
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.map((w) => ({
      label: daysPT[w],
      value: Math.round(weekMap[w] * 100) / 100,
    }));
  }
  return out;
}

/* ==================== VIEW 2: ANALYTICS ==================== */
function renderAnalytics() {
  const mes = state.analyticsMonth;
  const ano = state.analyticsYear;
  const apenasPagas = state.config.modoCalculo === 'efetivado';

  const resumo = state.carteira.calcularBalancoMensal(mes, ano, apenasPagas);
  const categorias = state.carteira.agruparPorCategoria(mes, ano, 'despesa', apenasPagas);
  const formas = state.carteira.agruparPorFormaPagamento(mes, ano);

  const months6 = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(ano, mes - 1 - i, 1);
    const m = d.getMonth() + 1;
    const y = d.getFullYear();
    const b = state.carteira.calcularBalancoMensal(m, y, apenasPagas);
    months6.push({
      label: capitalize(d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')),
      receitas: b.receitas,
      despesas: b.despesas,
      active: m === mes && y === ano,
    });
  }

  const maxCat = Math.max(...categorias.map((c) => c.total), 1);

  els.mainContent.innerHTML = `
    <div class="subpage">
      <div class="surface-card toolbar-card">
        <div>
          <h2 style="margin:0; font-size:17px;">Balanço Mensal</h2>
          <p style="margin:4px 0 0; font-size:12.5px; color:var(--ink-secondary);">
            Visão: <strong>${apenasPagas ? 'Somente despesas pagas' : 'Todas as despesas'}</strong>
          </p>
        </div>

        <div class="filters-group">
          <select class="filter-select" id="anaMonthSelect">
            ${Array.from({ length: 12 }, (_, idx) => {
              const m = idx + 1;
              const name = new Date(2026, idx, 1).toLocaleDateString('pt-BR', { month: 'long' });
              return `<option value="${m}" ${m === mes ? 'selected' : ''}>${capitalize(name)}</option>`;
            }).join('')}
          </select>
          <select class="filter-select" id="anaYearSelect">
            ${[ano - 1, ano, ano + 1]
              .map((y) => `<option value="${y}" ${y === ano ? 'selected' : ''}>${y}</option>`)
              .join('')}
          </select>
          <button class="btn-lavender-solid" id="anaToggleMode">
            ${apenasPagas ? 'Ver Previsto' : 'Ver Somente Pagas'}
          </button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="surface-card">
          <div class="kpi-label">Balanço do Mês</div>
          <div class="kpi-val ${resumo.balanco >= 0 ? 'is-mint' : ''}">${formatBRL(resumo.balanco)}</div>
        </div>
        <div class="surface-card">
          <div class="kpi-label">Total de Receitas</div>
          <div class="kpi-val is-mint">${formatBRL(resumo.receitas)}</div>
        </div>
        <div class="surface-card">
          <div class="kpi-label">Total de Despesas</div>
          <div class="kpi-val is-lavender">${formatBRL(resumo.despesas)}</div>
        </div>
        <div class="surface-card">
          <div class="kpi-label">Despesas Pendentes</div>
          <div class="kpi-val is-amber">${formatBRL(resumo.pendentes)}</div>
        </div>
      </div>

      <div class="two-col-grid">
        <div class="surface-card">
          <h3 class="section-heading" style="margin-bottom:12px;">
            <span>Receitas vs Despesas (6 meses)</span>
            <span style="font-size:12px; font-weight:500; color:var(--ink-secondary);">
              <span style="color:var(--mint-strong);">&#9632;</span> Receitas &nbsp;
              <span style="color:var(--lavender);">&#9632;</span> Despesas
            </span>
          </h3>
          <div id="anaBarChartWrap"></div>
        </div>

        <div class="surface-card">
          <h3 class="section-heading" style="margin-bottom:14px;">
            <span>Gastos por Categoria</span>
          </h3>
          <div class="category-bars">
            ${
              categorias.length
                ? categorias
                    .map(
                      (c) => `
                  <div class="cat-bar-item">
                    <div class="cat-bar-head">
                      <span>${escapeHtml(c.categoria)}</span>
                      <span>${formatBRL(c.total)}</span>
                    </div>
                    <div class="cat-track">
                      <div class="cat-fill" style="width:${Math.round((c.total / maxCat) * 100)}%"></div>
                    </div>
                  </div>
                `
                    )
                    .join('')
                : '<p style="font-size:13px; color:var(--ink-secondary);">Nenhuma despesa neste mês.</p>'
            }
          </div>
        </div>
      </div>

      <div class="surface-card">
        <h3 class="section-heading" style="margin-bottom:14px;">Por Forma de Pagamento</h3>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(170px, 1fr));">
          ${formas
            .map(
              (f) => `
            <div style="background:var(--bg-panel); border:1px solid var(--border-hairline); border-radius:14px; padding:14px 16px;">
              <div style="font-size:12px; font-weight:700; text-transform:uppercase; color:var(--ink-secondary);">${escapeHtml(f.forma)}</div>
              <div style="font-size:19px; font-weight:700; margin:6px 0 3px;">${formatBRL(f.total)}</div>
              <div style="font-size:11.5px; color:var(--ink-secondary);">${f.quantidade} lançamento(s)${
                f.pendente > 0 ? ` • ${formatBRL(f.pendente)} pendente` : ''
              }</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  renderMonthlyComparisonChart(document.getElementById('anaBarChartWrap'), months6);

  document.getElementById('anaMonthSelect').addEventListener('change', (e) => {
    state.analyticsMonth = Number(e.target.value);
    render();
  });
  document.getElementById('anaYearSelect').addEventListener('change', (e) => {
    state.analyticsYear = Number(e.target.value);
    render();
  });
  document.getElementById('anaToggleMode').addEventListener('click', async () => {
    const nextMode = apenasPagas ? 'previsto' : 'efetivado';
    await saveSettings({ ...state.config, modoCalculo: nextMode });
  });
}

/* ==================== VIEW 3: TRANSACTIONS ==================== */
function renderTransactionsView() {
  const all = state.carteira.transacoes;
  const allCats = Array.from(new Set(all.map((t) => t.categoria))).sort();
  const allMesAno = Array.from(new Set(all.map((t) => t.data.slice(0, 7)))).sort().reverse();

  let filtered = all;
  if (state.txFilters.categoria !== 'todas') {
    filtered = state.carteira.filtrarPorCategoria(state.txFilters.categoria, filtered);
  }
  if (state.txFilters.tipo !== 'todos') {
    filtered = filtered.filter((t) => t.tipo === state.txFilters.tipo);
  }
  if (state.txFilters.status === 'pendentes') {
    filtered = state.carteira.filtrarDespesasPendentes(filtered);
  } else if (state.txFilters.status === 'pagas') {
    filtered = filtered.filter((t) => t instanceof Despesa && t.pago);
  }
  if (state.txFilters.forma !== 'todas') {
    filtered = filtered.filter(
      (t) => t instanceof Despesa && t.formaPagamento === state.txFilters.forma
    );
  }
  if (state.txFilters.mesAno !== 'todos') {
    filtered = filtered.filter((t) => t.data.startsWith(state.txFilters.mesAno));
  }
  if (state.searchQuery.trim()) {
    const q = state.searchQuery.trim().toLowerCase();
    filtered = filtered.filter(
      (t) =>
        t.descricao.toLowerCase().includes(q) ||
        t.categoria.toLowerCase().includes(q) ||
        (t instanceof Despesa && t.formaPagamento.toLowerCase().includes(q))
    );
  }

  let somaFiltrada = 0;
  for (const t of filtered) {
    somaFiltrada += t.calcularImpactoSaldo();
  }

  els.mainContent.innerHTML = `
    <div class="subpage">
      <div class="surface-card toolbar-card">
        <div class="filters-group">
          <select class="filter-select" id="fltTipo">
            <option value="todos" ${state.txFilters.tipo === 'todos' ? 'selected' : ''}>Todos os Tipos</option>
            <option value="receita" ${state.txFilters.tipo === 'receita' ? 'selected' : ''}>Receitas</option>
            <option value="despesa" ${state.txFilters.tipo === 'despesa' ? 'selected' : ''}>Despesas</option>
          </select>

          <select class="filter-select" id="fltCategoria">
            <option value="todas">Todas as Categorias</option>
            ${allCats
              .map(
                (c) =>
                  `<option value="${escapeHtml(c)}" ${
                    state.txFilters.categoria === c ? 'selected' : ''
                  }>${escapeHtml(c)}</option>`
              )
              .join('')}
          </select>

          <select class="filter-select" id="fltStatus">
            <option value="todos" ${state.txFilters.status === 'todos' ? 'selected' : ''}>Todos os Status</option>
            <option value="pendentes" ${state.txFilters.status === 'pendentes' ? 'selected' : ''}>Pendentes</option>
            <option value="pagas" ${state.txFilters.status === 'pagas' ? 'selected' : ''}>Pagas</option>
          </select>

          <select class="filter-select" id="fltForma">
            <option value="todas">Todas Formas</option>
            ${FORMAS_PAGAMENTO.map(
              (f) =>
                `<option value="${escapeHtml(f)}" ${
                  state.txFilters.forma === f ? 'selected' : ''
                }>${escapeHtml(f)}</option>`
            ).join('')}
          </select>

          <select class="filter-select" id="fltMesAno">
            <option value="todos">Todos os Meses</option>
            ${allMesAno
              .map(
                (ym) =>
                  `<option value="${ym}" ${state.txFilters.mesAno === ym ? 'selected' : ''}>${ym}</option>`
              )
              .join('')}
          </select>

          <button class="btn-ghost" id="btnClearFilters">Limpar</button>
        </div>

        <button class="btn-lavender-solid" id="btnNewTxPage">+ Nova Transação</button>
      </div>

      <div class="surface-card" style="padding:14px 20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <span style="font-size:13px; color:var(--ink-secondary);">
          <strong>${filtered.length}</strong> registro(s)
        </span>
        <span style="font-size:14px; font-weight:700;">
          Saldo filtrado: <span style="color:${somaFiltrada >= 0 ? 'var(--mint-strong)' : 'var(--danger)'}">${formatBRL(somaFiltrada)}</span>
        </span>
      </div>

      <div class="surface-card table-wrap" style="padding:8px 16px;">
        <table class="tx-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Descrição</th>
              <th>Tipo</th>
              <th>Categoria</th>
              <th>Pagamento</th>
              <th>Status</th>
              <th style="text-align:right;">Valor</th>
              <th style="text-align:right;">Ações</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length
                ? filtered
                    .map((t) => {
                      const isRec = t.tipo === 'receita';
                      const impacto = t.calcularImpactoSaldo();
                      return `
                    <tr>
                      <td>${formatDateBR(t.data)}</td>
                      <td><strong>${escapeHtml(t.descricao)}</strong></td>
                      <td><span class="badge ${isRec ? 'badge-receita' : 'badge-despesa'}">${
                        isRec ? 'Receita' : 'Despesa'
                      }</span></td>
                      <td>${escapeHtml(t.categoria)}</td>
                      <td>${isRec ? '—' : escapeHtml(t.formaPagamento)}</td>
                      <td>
                        ${
                          isRec
                            ? '<span style="color:var(--ink-secondary); font-size:12px;">Creditada</span>'
                            : `<button class="badge ${t.pago ? 'badge-paid' : 'badge-pending'}" data-toggle-pago="${escapeHtml(
                                t.id
                              )}">
                                ${t.pago ? 'Pago' : 'Pendente'}
                              </button>`
                        }
                      </td>
                      <td style="text-align:right; font-weight:700; color:${
                        impacto >= 0 ? 'var(--mint-strong)' : 'var(--ink-primary)'
                      };">${impacto >= 0 ? '+' : '-'}${formatBRL(Math.abs(impacto))}</td>
                      <td style="text-align:right;">
                        <div class="row-actions" style="justify-content:flex-end;">
                          <button class="mini-btn" data-edit-id="${escapeHtml(t.id)}">Editar</button>
                          <button class="mini-btn is-danger" data-del-id="${escapeHtml(t.id)}">Excluir</button>
                        </div>
                      </td>
                    </tr>
                  `;
                    })
                    .join('')
                : `<tr><td colspan="8" style="text-align:center; padding:30px; color:var(--ink-secondary);">Nenhuma transação encontrada.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('fltTipo').addEventListener('change', (e) => {
    state.txFilters.tipo = e.target.value;
    render();
  });
  document.getElementById('fltCategoria').addEventListener('change', (e) => {
    state.txFilters.categoria = e.target.value;
    render();
  });
  document.getElementById('fltStatus').addEventListener('change', (e) => {
    state.txFilters.status = e.target.value;
    render();
  });
  document.getElementById('fltForma').addEventListener('change', (e) => {
    state.txFilters.forma = e.target.value;
    render();
  });
  document.getElementById('fltMesAno').addEventListener('change', (e) => {
    state.txFilters.mesAno = e.target.value;
    render();
  });
  document.getElementById('btnClearFilters').addEventListener('click', () => {
    state.txFilters = { tipo: 'todos', categoria: 'todas', status: 'todos', forma: 'todas', mesAno: 'todos' };
    state.searchQuery = '';
    els.globalSearchInput.value = '';
    render();
  });
  document.getElementById('btnNewTxPage').addEventListener('click', () => openTxModal(null, 'despesa'));

  document.querySelectorAll('[data-toggle-pago]').forEach((btn) => {
    btn.addEventListener('click', () => togglePagoTransaction(btn.dataset.togglePago));
  });
  document.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tx = state.carteira.buscarPorId(btn.dataset.editId);
      if (tx) openTxModal(tx);
    });
  });
  document.querySelectorAll('[data-del-id]').forEach((btn) => {
    btn.addEventListener('click', () => deleteTransaction(btn.dataset.delId));
  });
}

/* ==================== VIEW 4: DADOS & AJUSTES ==================== */
function renderSettingsView() {
  const totalTx = state.carteira.transacoes.length;
  const receitasCount = state.carteira.transacoes.filter((t) => t instanceof Receita).length;
  const despesasCount = state.carteira.transacoes.filter((t) => t instanceof Despesa).length;
  const pendentesCount = state.carteira.filtrarDespesasPendentes().length;

  els.mainContent.innerHTML = `
    <div class="subpage">
      <div class="surface-card toolbar-card">
        <div>
          <h2 style="margin:0; font-size:18px;">Backup &amp; Preferências</h2>
          <p style="margin:4px 0 0; font-size:13px; color:var(--ink-secondary);">
            ${
              state.serverOnline && state.dataFile
                ? `Arquivo: <code>${escapeHtml(state.dataFile)}</code>`
                : 'Armazenamento local no navegador'
            }
          </p>
        </div>
        <div class="filters-group">
          <button class="btn-ghost" id="btnOpenSettingsPage">Preferências</button>
          <button class="btn-ghost" id="btnExportJson">Exportar JSON</button>
          <label class="btn-ghost" style="cursor:pointer;">
            Importar JSON
            <input type="file" id="inputImportJson" accept=".json,application/json" style="display:none;" />
          </label>
          <button class="btn-lavender-solid" id="btnResetDemo">Restaurar Exemplo</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="surface-card">
          <div class="kpi-label">Total de Lançamentos</div>
          <div class="kpi-val">${totalTx}</div>
        </div>
        <div class="surface-card">
          <div class="kpi-label">Receitas</div>
          <div class="kpi-val is-mint">${receitasCount}</div>
        </div>
        <div class="surface-card">
          <div class="kpi-label">Despesas</div>
          <div class="kpi-val is-lavender">${despesasCount}</div>
        </div>
        <div class="surface-card">
          <div class="kpi-label">Pendentes</div>
          <div class="kpi-val is-amber">${pendentesCount}</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btnOpenSettingsPage').addEventListener('click', openSettingsModal);

  document.getElementById('btnExportJson').addEventListener('click', () => {
    const payload = {
      configuracoes: state.config,
      transacoes: state.carteira.transacoes.map((t) => t.toJSON()),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'financas_data.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Arquivo financas_data.json exportado!');
  });

  document.getElementById('inputImportJson').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (state.serverOnline) {
        const res = await fetch('/api/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Falha ao importar JSON');
        }
        applyLoadedState(await res.json());
      } else {
        applyLoadedState(parsed);
      }
      saveMirrorToLocalStorage();
      showToast('Dados importados com sucesso!');
      render();
    } catch (err) {
      showToast(`Erro: ${err.message}`);
    }
  });

  document.getElementById('btnResetDemo').addEventListener('click', async () => {
    if (!confirm('Restaurar os lançamentos iniciais?')) return;
    if (state.serverOnline) {
      const res = await fetch('/api/reset', { method: 'POST' });
      if (res.ok) {
        applyLoadedState(await res.json());
        saveMirrorToLocalStorage();
        showToast('Dados restaurados!');
        render();
      }
    } else {
      const demo = criarDadosDemoOffline();
      demo.configuracoes.nomeUsuario = state.config.nomeUsuario;
      applyLoadedState(demo);
      saveMirrorToLocalStorage();
      showToast('Dados restaurados!');
      render();
    }
  });
}

/* ==================== MODAIS & MUTAÇÕES ==================== */
function openTxModal(existingTx = null, defaultTipo = 'despesa') {
  els.txFormError.classList.add('is-hidden');
  populateSelect(els.txFormaPagamento, FORMAS_PAGAMENTO);

  if (existingTx) {
    els.txModalTitle.textContent = 'Editar Transação';
    els.txSubmitBtn.textContent = 'Salvar Alterações';
    els.txIdInput.value = existingTx.id;
    setModalTipo(existingTx.tipo);
    els.txDescricao.value = existingTx.descricao;
    els.txValor.value = existingTx.valor;
    els.txData.value = existingTx.data;
    els.txCategoria.value = existingTx.categoria;
    if (existingTx instanceof Despesa) {
      els.txFormaPagamento.value = existingTx.formaPagamento;
      els.txPago.checked = existingTx.pago;
    }
  } else {
    els.txModalTitle.textContent = 'Nova Transação';
    els.txSubmitBtn.textContent = 'Adicionar';
    els.txIdInput.value = '';
    setModalTipo(defaultTipo);
    els.txDescricao.value = '';
    els.txValor.value = '';
    els.txData.value = toISODate(new Date());
    els.txFormaPagamento.value = 'PIX';
    els.txPago.checked = true;
  }

  els.txModalBackdrop.classList.remove('is-hidden');
  setTimeout(() => els.txDescricao.focus(), 40);
}

function closeTxModal() {
  els.txModalBackdrop.classList.add('is-hidden');
}

function setModalTipo(tipo) {
  modalTipo = tipo === 'receita' ? 'receita' : 'despesa';
  els.segReceita.classList.toggle('is-active', modalTipo === 'receita');
  els.segDespesa.classList.toggle('is-active', modalTipo === 'despesa');

  const isDespesa = modalTipo === 'despesa';
  els.fieldFormaPagamento.classList.toggle('is-hidden', !isDespesa);
  els.fieldPagoRow.classList.toggle('is-hidden', !isDespesa);

  const cats = isDespesa ? CATEGORIAS_DESPESA : CATEGORIAS_RECEITA;
  const currentVal = els.txCategoria.value;
  populateSelect(els.txCategoria, cats);
  if (cats.includes(currentVal)) {
    els.txCategoria.value = currentVal;
  }
}

async function handleTxSubmit(e) {
  e.preventDefault();
  els.txFormError.classList.add('is-hidden');

  try {
    const id = els.txIdInput.value.trim();
    const base = {
      id: id || undefined,
      descricao: els.txDescricao.value,
      valor: Number(els.txValor.value),
      data: els.txData.value,
      categoria: els.txCategoria.value,
    };

    const instancia =
      modalTipo === 'receita'
        ? new Receita(base)
        : new Despesa({
            ...base,
            pago: els.txPago.checked,
            formaPagamento: els.txFormaPagamento.value,
          });

    const payload = instancia.toJSON();

    if (state.serverOnline) {
      const url = id ? `/api/transactions/${encodeURIComponent(id)}` : '/api/transactions';
      const method = id ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Erro ao salvar transação');

      const refreshed = await fetch('/api/state');
      if (refreshed.ok) {
        applyLoadedState(await refreshed.json());
      }
    } else {
      if (id) {
        state.carteira.removerTransacao(id);
      }
      state.carteira.adicionarTransacao(instancia);
    }

    saveMirrorToLocalStorage();
    closeTxModal();
    showToast(id ? 'Transação atualizada!' : 'Transação adicionada!');
    render();
  } catch (err) {
    els.txFormError.textContent = err.message;
    els.txFormError.classList.remove('is-hidden');
  }
}

async function togglePagoTransaction(id) {
  const tx = state.carteira.buscarPorId(id);
  if (!tx || !(tx instanceof Despesa)) return;

  if (state.serverOnline) {
    const res = await fetch(`/api/transactions/${encodeURIComponent(id)}/toggle-pago`, {
      method: 'POST',
    });
    if (res.ok) {
      const updated = await res.json();
      tx.pago = updated.pago;
    }
  } else {
    tx.alternarPago();
  }
  saveMirrorToLocalStorage();
  showToast(tx.pago ? `"${tx.descricao}" marcada como paga.` : `"${tx.descricao}" marcada como pendente.`);
  render();
}

async function deleteTransaction(id) {
  if (!confirm('Remover esta transação?')) return;
  if (state.serverOnline) {
    await fetch(`/api/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  state.carteira.removerTransacao(id);
  saveMirrorToLocalStorage();
  showToast('Transação removida.');
  render();
}

function openSettingsModal() {
  els.cfgNome.value = state.config.nomeUsuario;
  els.cfgLimiteMensal.value = state.config.limiteMensal;
  els.cfgLimiteCard.value = state.config.limiteCard;
  els.cfgModoCalculo.value = state.config.modoCalculo;
  els.cfgTema.value = state.config.tema === 'escuro' ? 'escuro' : 'claro';
  els.settingsModalBackdrop.classList.remove('is-hidden');
}

function closeSettingsModal() {
  els.settingsModalBackdrop.classList.add('is-hidden');
}

async function handleSettingsSubmit(e) {
  e.preventDefault();
  const nome = els.cfgNome.value.trim();
  if (!nome) return;
  await saveSettings({
    nomeUsuario: nome,
    limiteMensal: Number(els.cfgLimiteMensal.value) || 3500,
    limiteCard: Number(els.cfgLimiteCard.value) || 10000,
    modoCalculo: els.cfgModoCalculo.value,
    tema: els.cfgTema.value === 'escuro' ? 'escuro' : 'claro',
  });
  closeSettingsModal();
  showToast('Preferências atualizadas!');
}

async function saveSettings(nextCfg) {
  if (state.serverOnline) {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextCfg),
    });
    if (res.ok) {
      state.config = await res.json();
    }
  } else {
    state.config = nextCfg;
  }
  saveMirrorToLocalStorage();
  render();
}

/* ==================== HELPERS ==================== */
function populateSelect(selectEl, items) {
  selectEl.innerHTML = items
    .map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`)
    .join('');
}

function toISODate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateBR(iso) {
  if (!iso || !iso.includes('-')) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function categoryVisual(categoria, isReceita) {
  if (isReceita) {
    return { bg: '#DCF9EF', fg: '#137956', letter: '+' };
  }
  const map = {
    Alimentação: { bg: '#FFF0E1', fg: '#D97706', letter: 'A' },
    Moradia: { bg: '#E3E5FF', fg: '#5B5CE6', letter: 'M' },
    Transporte: { bg: '#DCF9EF', fg: '#137956', letter: 'T' },
    Lazer: { bg: '#FCE7F3', fg: '#BE185D', letter: 'L' },
    Saúde: { bg: '#E0F2FE', fg: '#0369A1', letter: 'S' },
    Assinaturas: { bg: '#EDE9FE', fg: '#6D28D9', letter: 'S' },
  };
  return map[categoria] || { bg: '#F1F3F8', fg: '#111318', letter: categoria.charAt(0).toUpperCase() || 'D' };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

init();
