/**
 * Núcleo de Programação Orientada a Objetos (POO)
 * Baseado na especificação do documento "Controle de Finanças Pessoais":
 * - Classe Abstrata Transacao (Abstração + Encapsulamento)
 * - Subclasses Receita e Despesa (Herança + Polimorfismo)
 * - Classe Carteira (Gerenciamento polimórfico, filtros e balanço mensal)
 */

export const CATEGORIAS_RECEITA = [
  'Salário',
  'Rendimentos',
  'Vendas',
  'Freelance',
  'Outros',
];

export const CATEGORIAS_DESPESA = [
  'Alimentação',
  'Moradia',
  'Transporte',
  'Lazer',
  'Saúde',
  'Educação',
  'Assinaturas',
  'Outros',
];

export const FORMAS_PAGAMENTO = [
  'PIX',
  'crédito',
  'débito',
  'dinheiro',
  'boleto',
];

export class Transacao {
  #id;
  #descricao;
  #valor;
  #data;
  #categoria;

  constructor({ id, descricao, valor, data, categoria }) {
    if (new.target === Transacao) {
      throw new Error(
        'Transacao é uma classe abstrata e não pode ser instanciada diretamente.'
      );
    }
    this.#id = id || `tx-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
    this.descricao = descricao;
    this.valor = valor;
    this.data = data;
    this.categoria = categoria;
  }

  get id() {
    return this.#id;
  }

  get descricao() {
    return this.#descricao;
  }

  set descricao(val) {
    const clean = String(val ?? '').trim();
    if (!clean) {
      throw new Error('Descrição da transação não pode ser vazia.');
    }
    this.#descricao = clean;
  }

  get valor() {
    return this.#valor;
  }

  set valor(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error('Valor da transação deve ser um número real positivo.');
    }
    this.#valor = Math.round(num * 100) / 100;
  }

  get data() {
    return this.#data;
  }

  set data(val) {
    const str = String(val ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      throw new Error('Data deve estar no formato YYYY-MM-DD.');
    }
    this.#data = str;
  }

  get categoria() {
    return this.#categoria;
  }

  set categoria(val) {
    const clean = String(val ?? '').trim();
    if (!clean) {
      throw new Error('Categoria da transação é obrigatória.');
    }
    this.#categoria = clean;
  }

  get tipo() {
    return 'transacao';
  }

  calcularImpactoSaldo() {
    throw new Error(
      'Método abstrato calcularImpactoSaldo() deve ser implementado pela subclasse.'
    );
  }

  toJSON() {
    return {
      id: this.#id,
      tipo: this.tipo,
      descricao: this.#descricao,
      valor: this.#valor,
      data: this.#data,
      categoria: this.#categoria,
    };
  }
}

export class Receita extends Transacao {
  constructor(params) {
    super(params);
  }

  get tipo() {
    return 'receita';
  }

  calcularImpactoSaldo() {
    return +this.valor;
  }

  toJSON() {
    return {
      ...super.toJSON(),
      pago: true,
    };
  }
}

export class Despesa extends Transacao {
  #pago;
  #formaPagamento;

  constructor({ pago = false, formaPagamento = 'PIX', ...base }) {
    super(base);
    this.#pago = Boolean(pago);
    this.formaPagamento = formaPagamento;
  }

  get tipo() {
    return 'despesa';
  }

  get pago() {
    return this.#pago;
  }

  set pago(val) {
    this.#pago = Boolean(val);
  }

  get formaPagamento() {
    return this.#formaPagamento;
  }

  set formaPagamento(val) {
    const clean = String(val ?? '').trim() || 'PIX';
    this.#formaPagamento = clean;
  }

  marcarComoPago() {
    this.#pago = true;
  }

  alternarPago() {
    this.#pago = !this.#pago;
    return this.#pago;
  }

  calcularImpactoSaldo() {
    return -this.valor;
  }

  toJSON() {
    return {
      ...super.toJSON(),
      pago: this.#pago,
      formaPagamento: this.#formaPagamento,
    };
  }
}

export class Carteira {
  #transacoes = [];

  constructor(registros = []) {
    for (const reg of registros) {
      this.adicionarTransacao(Carteira.criarDeRegistro(reg));
    }
  }

  static criarDeRegistro(reg) {
    if (reg instanceof Transacao) return reg;
    if (reg.tipo === 'receita') {
      return new Receita(reg);
    }
    if (reg.tipo === 'despesa') {
      return new Despesa(reg);
    }
    throw new Error(`Tipo desconhecido para criação de transação: ${reg.tipo}`);
  }

  get transacoes() {
    return [...this.#transacoes].sort((a, b) => b.data.localeCompare(a.data));
  }

  adicionarTransacao(t) {
    if (!(t instanceof Transacao)) {
      throw new Error(
        'adicionarTransacao exige uma instância válida de Receita ou Despesa.'
      );
    }
    this.#transacoes.push(t);
    return t;
  }

  substituirTransacoes(registros) {
    const novas = registros.map((r) => Carteira.criarDeRegistro(r));
    this.#transacoes = novas;
  }

  buscarPorId(id) {
    return this.#transacoes.find((t) => t.id === id) || null;
  }

  removerTransacao(id) {
    const idx = this.#transacoes.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.#transacoes.splice(idx, 1);
    return true;
  }

  /**
   * Calcula o saldo total consolidado aplicando polimorfismo via calcularImpactoSaldo().
   */
  calcularSaldoTotal(apenasPagas = false) {
    let total = 0;
    for (const t of this.#transacoes) {
      if (apenasPagas && t instanceof Despesa && !t.pago) {
        continue;
      }
      total += t.calcularImpactoSaldo();
    }
    return Math.round(total * 100) / 100;
  }

  /**
   * Calcula o balanço mensal (Equação 1 do PDF):
   * Balanço Mensal = Σ valor(r) - Σ valor(d)
   */
  calcularBalancoMensal(mes, ano, apenasPagas = false) {
    const prefixo = `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-`;
    let balanco = 0;
    let receitas = 0;
    let despesas = 0;
    let pendentes = 0;
    const itens = [];

    for (const t of this.#transacoes) {
      if (!t.data.startsWith(prefixo)) continue;
      if (t instanceof Despesa && !t.pago) {
        pendentes += t.valor;
        if (apenasPagas) continue;
      }
      const impacto = t.calcularImpactoSaldo();
      balanco += impacto;
      if (impacto >= 0) {
        receitas += impacto;
      } else {
        despesas += Math.abs(impacto);
      }
      itens.push(t);
    }

    return {
      balanco: Math.round(balanco * 100) / 100,
      receitas: Math.round(receitas * 100) / 100,
      despesas: Math.round(despesas * 100) / 100,
      pendentes: Math.round(pendentes * 100) / 100,
      itens,
    };
  }

  filtrarPorCategoria(categoria, lista = this.#transacoes) {
    const alvo = String(categoria ?? '').trim().toLowerCase();
    if (!alvo || alvo === 'todas') return [...lista];
    return lista.filter((t) => t.categoria.toLowerCase() === alvo);
  }

  filtrarDespesasPendentes(lista = this.#transacoes) {
    return lista.filter((t) => t instanceof Despesa && !t.pago);
  }

  agruparPorCategoria(mes, ano, tipo = 'despesa', apenasPagas = false) {
    const { itens } = this.calcularBalancoMensal(mes, ano, apenasPagas);
    const mapa = new Map();
    for (const t of itens) {
      if (tipo && t.tipo !== tipo) continue;
      mapa.set(t.categoria, (mapa.get(t.categoria) || 0) + t.valor);
    }
    return Array.from(mapa.entries())
      .map(([categoria, total]) => ({
        categoria,
        total: Math.round(total * 100) / 100,
      }))
      .sort((a, b) => b.total - a.total);
  }

  agruparPorFormaPagamento(mes, ano) {
    const { itens } = this.calcularBalancoMensal(mes, ano, false);
    const mapa = new Map();
    for (const forma of FORMAS_PAGAMENTO) {
      mapa.set(forma, { forma, total: 0, quantidade: 0, pendente: 0 });
    }
    for (const t of itens) {
      if (!(t instanceof Despesa)) continue;
      const key = t.formaPagamento || 'PIX';
      if (!mapa.has(key)) {
        mapa.set(key, { forma: key, total: 0, quantidade: 0, pendente: 0 });
      }
      const entry = mapa.get(key);
      entry.total = Math.round((entry.total + t.valor) * 100) / 100;
      entry.quantidade += 1;
      if (!t.pago) {
        entry.pendente = Math.round((entry.pendente + t.valor) * 100) / 100;
      }
    }
    return Array.from(mapa.values());
  }
}
