/**
 * Componentes visuais em SVG puro (sem dependências externas)
 * - Gráfico de curva suave "Atividade" com tooltip mint interativo
 * - Gauge semi-circular duplo "Controle de Orçamento"
 * - Gráfico de barras de Balanço Mensal (Receitas vs Despesas)
 */

export function formatBRL(value) {
  const num = Number(value) || 0;
  return num.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  });
}

function catmullRomSpline(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : points.length - 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function renderActivitySpline(container, series, activeIndex, onSelectIndex) {
  if (!container) return;
  const width = 400;
  const height = 165;
  const padX = 24;
  const padTop = 44;
  const padBottom = 30;
  const usableW = width - padX * 2;
  const usableH = height - padTop - padBottom;

  const safeSeries = series.length
    ? series
    : [{ label: 'Hoje', value: 0 }];

  const values = safeSeries.map((s) => Math.max(0, Number(s.value) || 0));
  const maxVal = Math.max(...values, 100);
  const minVal = Math.min(...values, 0);
  const span = Math.max(maxVal - minVal, 1);

  const pts = safeSeries.map((item, idx) => {
    const ratioX = safeSeries.length === 1 ? 0.5 : idx / (safeSeries.length - 1);
    const x = padX + ratioX * usableW;
    const normY = (Math.max(0, item.value) - minVal) / span;
    const y = padTop + usableH - normY * (usableH * 0.85) - usableH * 0.07;
    return { x, y, ...item, idx };
  });

  const idx =
    activeIndex >= 0 && activeIndex < pts.length
      ? activeIndex
      : pts.reduce((best, p, i, arr) => (p.value >= arr[best].value ? i : best), 0);

  const active = pts[idx];
  const pathD = catmullRomSpline(pts);

  const tooltipLabel = formatBRL(active.value);
  const pillW = Math.max(76, tooltipLabel.length * 7.6 + 20);
  const pillH = 28;
  const pillX = Math.min(Math.max(active.x - pillW / 2, 6), width - pillW - 6);
  const pillY = Math.max(4, active.y - 40);

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const strokeLine = isDark ? '#E8EAF2' : '#181A20';
  const dotFill = isDark ? '#F1F3F8' : '#111318';

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" class="spline-svg" role="img" aria-label="Gráfico de Atividade Financeira">
      <defs>
        <filter id="pillShadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#19c48a" flood-opacity="0.18"/>
        </filter>
      </defs>

      <path d="${pathD}" fill="none" stroke="${strokeLine}" stroke-width="1.85" stroke-linecap="round"/>

      ${pts
        .map(
          (p) => `
        <g class="spline-hit" data-idx="${p.idx}" style="cursor:pointer;">
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="15" fill="transparent"/>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${
            p.idx === idx ? '4.5' : '2.8'
          }" fill="${p.idx === idx ? dotFill : 'transparent'}" class="spline-dot"/>
          <text x="${p.x.toFixed(1)}" y="${height - 6}" text-anchor="middle" class="spline-axis-label ${
            p.idx === idx ? 'is-active' : ''
          }">${escapeXml(p.label)}</text>
        </g>
      `
        )
        .join('')}

      <g filter="url(#pillShadow)">
        <rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH}" rx="8" fill="#BDF4E2"/>
        <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 18).toFixed(1)}" text-anchor="middle" class="spline-pill-text">${escapeXml(tooltipLabel)}</text>
      </g>
    </svg>
  `;

  container.querySelectorAll('.spline-hit').forEach((node) => {
    node.addEventListener('click', () => {
      const i = Number(node.getAttribute('data-idx'));
      if (typeof onSelectIndex === 'function') onSelectIndex(i);
    });
    node.addEventListener('mouseenter', () => {
      const i = Number(node.getAttribute('data-idx'));
      if (typeof onSelectIndex === 'function' && i !== idx) onSelectIndex(i);
    });
  });
}

export function renderBudgetGauge(container, spent, limit) {
  if (!container) return;
  const safeLimit = Math.max(Number(limit) || 1, 1);
  const ratio = Math.min(Math.max(Number(spent) / safeLimit, 0), 1);

  // Arco semicircular de 180° (esquerda) até 0° (direita)
  const cx = 110;
  const cy = 104;
  const r = 74;

  const startAngle = Math.PI;
  const midAngle = Math.PI * 0.42; // ~60% mint, ~40% periwinkle como na referência visual
  const endAngle = 0;

  const arcPath = (a1, a2) => {
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy - r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2);
    const y2 = cy - r * Math.sin(a2);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  // Ângulo da agulha conforme percentual usado (0% -> -80deg, 100% -> +80deg)
  const needleDeg = -80 + ratio * 160;
  const overBudget = spent > safeLimit;

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const trackColor = isDark ? '#2A2F3D' : '#EEF0F7';
  const dividerColor = isDark ? '#12141A' : '#FFFFFF';
  const outerRingColor = isDark ? '#323759' : '#E8EAFF';
  const innerDialColor = isDark ? '#1D202A' : '#FFFFFF';
  const needleColor = isDark ? '#F1F3F8' : '#111318';

  container.innerHTML = `
    <svg viewBox="0 0 220 132" class="gauge-svg" role="img" aria-label="Medidor de Orçamento Mensal">
      <defs>
        <filter id="dialShadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#5B5CE6" flood-opacity="0.16"/>
        </filter>
      </defs>

      <!-- Trilha sutil de fundo -->
      <path d="${arcPath(startAngle, endAngle)}" fill="none" stroke="${trackColor}" stroke-width="22" stroke-linecap="butt"/>

      <!-- Arco esquerdo Mint -->
      <path d="${arcPath(startAngle, midAngle + 0.025)}" fill="none" stroke="${
        overBudget ? '#F97316' : '#34E0A1'
      }" stroke-width="22" stroke-linecap="butt"/>

      <!-- Arco direito Periwinkle -->
      <path d="${arcPath(midAngle - 0.025, endAngle)}" fill="none" stroke="${
        overBudget ? '#EF4444' : '#7B7CF6'
      }" stroke-width="22" stroke-linecap="butt"/>

      <!-- Divisor fino entre segmentos -->
      <line x1="${(cx + (r - 12) * Math.cos(midAngle)).toFixed(2)}"
            y1="${(cy - (r - 12) * Math.sin(midAngle)).toFixed(2)}"
            x2="${(cx + (r + 12) * Math.cos(midAngle)).toFixed(2)}"
            y2="${(cy - (r + 12) * Math.sin(midAngle)).toFixed(2)}"
            stroke="${dividerColor}" stroke-width="2.5"/>

      <!-- Mostrador central elevado -->
      <g filter="url(#dialShadow)">
        <circle cx="${cx}" cy="${cy - 4}" r="32" fill="${outerRingColor}"/>
        <circle cx="${cx}" cy="${cy - 4}" r="24" fill="${innerDialColor}"/>
      </g>

      <!-- Ponteiro giratório -->
      <g transform="translate(${cx}, ${cy - 4}) rotate(${needleDeg.toFixed(1)})">
        <path d="M -4.5 2 L 0 -13 L 4.5 2 A 4.5 4.5 0 1 1 -4.5 2 Z" fill="${needleColor}"/>
        <circle cx="0" cy="0" r="2.2" fill="${innerDialColor}"/>
      </g>
    </svg>
  `;
}

export function renderMonthlyComparisonChart(container, monthsData) {
  if (!container) return;
  const width = 640;
  const height = 220;
  const padL = 52;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const usableW = width - padL - padR;
  const usableH = height - padT - padB;

  const maxVal = Math.max(
    ...monthsData.flatMap((d) => [d.receitas, d.despesas]),
    500
  );

  const groupW = usableW / Math.max(monthsData.length, 1);
  const barW = Math.min(22, groupW * 0.28);

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const y = padT + usableH * (1 - t);
    const val = maxVal * t;
    return { y, label: val >= 1000 ? `${(val / 1000).toFixed(1)}k` : `${Math.round(val)}` };
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" class="bar-chart-svg" role="img" aria-label="Comparativo Mensal de Receitas e Despesas">
      ${gridLines
        .map(
          (g) => `
        <line x1="${padL}" y1="${g.y.toFixed(1)}" x2="${width - padR}" y2="${g.y.toFixed(1)}" stroke="#EEF0F5" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(g.y + 4).toFixed(1)}" text-anchor="end" class="bar-axis-text">${g.label}</text>
      `
        )
        .join('')}

      ${monthsData
        .map((m, i) => {
          const cx = padL + groupW * i + groupW / 2;
          const hRec = (m.receitas / maxVal) * usableH;
          const hDes = (m.despesas / maxVal) * usableH;
          const yRec = padT + usableH - hRec;
          const yDes = padT + usableH - hDes;
          return `
          <g>
            <rect x="${(cx - barW - 3).toFixed(1)}" y="${yRec.toFixed(1)}" width="${barW}" height="${Math.max(hRec, 2).toFixed(1)}" rx="6" fill="#34E0A1">
              <title>${escapeXml(m.label)} — Receitas: ${escapeXml(formatBRL(m.receitas))}</title>
            </rect>
            <rect x="${(cx + 3).toFixed(1)}" y="${yDes.toFixed(1)}" width="${barW}" height="${Math.max(hDes, 2).toFixed(1)}" rx="6" fill="#7B7CF6">
              <title>${escapeXml(m.label)} — Despesas: ${escapeXml(formatBRL(m.despesas))}</title>
            </rect>
            <text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" class="bar-axis-text ${
              m.active ? 'is-active' : ''
            }">${escapeXml(m.label)}</text>
          </g>
        `;
        })
        .join('')}
    </svg>
  `;
}

function escapeXml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
