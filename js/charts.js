/**
 * 박도 월별 가계부 · 월별 추이 탭 및 SVG 차트 렌더링 모듈
 */
(function (global) {
  'use strict';

  const app = global.BudgetApp;

  // 차트 플로팅 툴팁 요소 조회
  function getTooltipEl() {
    return document.getElementById('chartTooltip');
  }

  // 툴팁 표시
  function showTooltip(evt, title, items) {
    const tooltipEl = getTooltipEl();
    if (!tooltipEl) return;
    let html = `<div class="tt-title">${app.escapeHtml(title)}</div>`;
    items.forEach((it) => {
      html += `
        <div class="tt-row">
          <span class="tt-label"><span class="tt-dot" style="background:${it.color}"></span>${app.escapeHtml(it.label)}</span>
          <span class="tt-val num">${app.escapeHtml(it.value)}</span>
        </div>
      `;
    });
    tooltipEl.innerHTML = html;
    tooltipEl.classList.add('visible');
    positionTooltip(evt);
  }

  // 툴팁 화면 위치 보정
  function positionTooltip(evt) {
    const tooltipEl = getTooltipEl();
    if (!tooltipEl) return;
    const pad = 14;
    const rect = tooltipEl.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY - rect.height - pad;
    if (x + rect.width > window.innerWidth - 10) {
      x = evt.clientX - rect.width - pad;
    }
    if (y < 10) {
      y = evt.clientY + pad;
    }
    tooltipEl.style.left = Math.max(8, x) + 'px';
    tooltipEl.style.top = Math.max(8, y) + 'px';
  }

  // 툴팁 숨기기
  function hideTooltip() {
    const tooltipEl = getTooltipEl();
    if (tooltipEl) tooltipEl.classList.remove('visible');
  }

  // 보기 좋은 Y축 눈금 간격 계산
  function computeYScale(minVal, maxVal) {
    const lo = Math.min(0, minVal);
    const hi = Math.max(0, maxVal);
    if (lo === 0 && hi === 0) {
      return { min: 0, max: 1000000, ticks: [0, 250000, 500000, 750000, 1000000] };
    }
    const range = hi - lo;
    const roughStep = range / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const residual = roughStep / mag;
    let niceStep;
    if (residual <= 1) niceStep = 1 * mag;
    else if (residual <= 2) niceStep = 2 * mag;
    else if (residual <= 2.5) niceStep = 2.5 * mag;
    else if (residual <= 5) niceStep = 5 * mag;
    else niceStep = 10 * mag;

    const niceMin = Math.floor(lo / niceStep) * niceStep;
    const niceMax = Math.ceil(hi / niceStep) * niceStep;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + niceStep * 0.01; v += niceStep) {
      ticks.push(Math.round(v));
    }
    return { min: niceMin, max: niceMax, ticks };
  }

  // 콤보 차트 렌더링 (병렬/누적 막대 + 꺾은선)
  function renderComboChart(containerId, series, config) {
    const container = document.getElementById(containerId);
    const { currentYear, currentMonth } = app.ui;
    const anyData = series.some((d) => d.hasData);

    if (!anyData) {
      container.innerHTML = `
        <div class="chart-empty">
          <div style="font-weight:700; color:var(--navy-800);">${currentYear}년에 저장된 월별 데이터가 없습니다.</div>
          <div style="font-size:12.5px;">월별 대시보드에서 데이터를 입력하거나 예시 데이터를 불러오면 그래프가 표시됩니다.</div>
        </div>
      `;
      return;
    }

    const W = 580;
    const H = 270;
    const M = { top: 18, right: 16, bottom: 32, left: 56 };
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;

    // 최소·최대값 산출
    let minVal = 0;
    let maxVal = 0;
    series.forEach((d) => {
      const b1 = d[config.bar1Key];
      const b2 = d[config.bar2Key];
      const ln = d[config.lineKey];
      if (config.stacked) {
        maxVal = Math.max(maxVal, b1 + b2, ln);
      } else {
        maxVal = Math.max(maxVal, b1, b2, ln);
      }
      minVal = Math.min(minVal, ln);
    });

    const scale = computeYScale(minVal, maxVal);
    const yOf = (v) => M.top + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH;
    const zeroY = yOf(0);
    const stepX = plotW / 12;

    let svg = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${app.escapeHtml(config.ariaLabel)}">`;

    // 가로 보조선 및 Y축 눈금 라벨
    scale.ticks.forEach((t) => {
      const y = yOf(t);
      const isZero = t === 0;
      svg += `<line x1="${M.left}" y1="${y}" x2="${W - M.right}" y2="${y}" stroke="${isZero ? '#cbd5e1' : '#edf2f7'}" stroke-width="${isZero ? 1.2 : 1}" />`;
      svg += `<text x="${M.left - 8}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="10.5" font-weight="600">${app.formatAxisKRW(t)}</text>`;
    });

    // 막대 그래프 및 X축 라벨
    series.forEach((d, i) => {
      const cx = M.left + stepX * i + stepX / 2;
      const v1 = d[config.bar1Key];
      const v2 = d[config.bar2Key];

      if (config.stacked) {
        const bw = Math.min(20, stepX * 0.5);
        const h1 = Math.abs(zeroY - yOf(v1));
        const h2 = Math.abs(zeroY - yOf(v1 + v2)) - h1;
        if (v1 > 0) {
          svg += `<rect x="${cx - bw / 2}" y="${zeroY - h1}" width="${bw}" height="${h1}" rx="${v2 > 0 ? 0 : 3}" fill="${config.bar1Color}" opacity="${d.hasData ? 0.92 : 0.2}" />`;
        }
        if (v2 > 0) {
          svg += `<rect x="${cx - bw / 2}" y="${zeroY - h1 - h2}" width="${bw}" height="${h2}" rx="3" fill="${config.bar2Color}" opacity="${d.hasData ? 0.92 : 0.2}" />`;
        }
      } else {
        const bw = Math.min(13, stepX * 0.34);
        const gap = 2;
        const h1 = Math.max(0, zeroY - yOf(v1));
        const h2 = Math.max(0, zeroY - yOf(v2));
        if (v1 > 0) {
          svg += `<rect x="${cx - bw - gap / 2}" y="${zeroY - h1}" width="${bw}" height="${h1}" rx="3" fill="${config.bar1Color}" opacity="${d.hasData ? 0.92 : 0.2}" />`;
        }
        if (v2 > 0) {
          svg += `<rect x="${cx + gap / 2}" y="${zeroY - h2}" width="${bw}" height="${h2}" rx="3" fill="${config.bar2Color}" opacity="${d.hasData ? 0.92 : 0.2}" />`;
        }
      }

      const isCur = d.month === currentMonth;
      svg += `<text x="${cx}" y="${H - 10}" text-anchor="middle" fill="${isCur ? '#0f2544' : '#64748b'}" font-size="11" font-weight="${isCur ? '800' : '600'}">${d.label}</text>`;
    });

    // 꺾은선 경로 (데이터가 존재하는 월만 연결)
    const points = series.map((d, i) => ({
      x: M.left + stepX * i + stepX / 2,
      y: yOf(d[config.lineKey]),
      hasData: d.hasData,
      d
    }));

    let pathD = '';
    let started = false;
    points.forEach((p) => {
      if (p.hasData) {
        pathD += (started ? ' L ' : ' M ') + `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        started = true;
      } else {
        started = false;
      }
    });

    if (pathD) {
      svg += `<path d="${pathD}" fill="none" stroke="${config.lineColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />`;
    }

    points.forEach((p) => {
      if (p.hasData) {
        svg += `<circle cx="${p.x}" cy="${p.y}" r="3.8" fill="#ffffff" stroke="${config.lineColor}" stroke-width="2.2" />`;
      }
    });

    // 마우스 오버 감지 영역
    series.forEach((d, i) => {
      const x = M.left + stepX * i;
      svg += `<rect class="chart-hitbox" data-idx="${i}" x="${x}" y="${M.top}" width="${stepX}" height="${plotH}" fill="transparent" style="cursor:pointer;" />`;
    });

    svg += `</svg>`;
    container.innerHTML = svg;

    // 툴팁 이벤트 연결
    container.querySelectorAll('.chart-hitbox').forEach((hb) => {
      const idx = parseInt(hb.dataset.idx, 10);
      const d = series[idx];
      hb.addEventListener('mouseenter', (e) => {
        hb.setAttribute('fill', 'rgba(37, 99, 235, 0.06)');
        showTooltip(e, `${currentYear}년 ${d.label}`, [
          { label: config.bar1Label, color: config.bar1Color, value: app.formatKRW(d[config.bar1Key]) },
          { label: config.bar2Label, color: config.bar2Color, value: app.formatKRW(d[config.bar2Key]) },
          { label: config.lineLabel, color: config.lineColor, value: app.formatKRW(d[config.lineKey]) }
        ]);
      });
      hb.addEventListener('mousemove', positionTooltip);
      hb.addEventListener('mouseleave', () => {
        hb.setAttribute('fill', 'transparent');
        hideTooltip();
      });
    });
  }

  // 항목별 월별 세부 추이 차트 렌더링 (꺾은선 / 막대)
  function renderSingleMetricChart(series) {
    const container = document.getElementById('chartSingleMetric');
    const legendEl = document.getElementById('singleTrendLegend');
    const { currentYear, currentMonth, singleMetric, singleChartType, trendScope } = app.ui;

    const metaMap = {
      income: { label: '월별 총수입', color: '#1b365d', fill: 'rgba(27, 54, 93, 0.10)' },
      living: { label: '월별 총생활비', color: '#64748b', fill: 'rgba(100, 116, 139, 0.12)' },
      savings: { label: '월별 저축 금액', color: '#059669', fill: 'rgba(5, 150, 105, 0.12)' },
      investment: { label: '월별 투자 금액', color: '#2563eb', fill: 'rgba(37, 99, 235, 0.12)' },
      saveInvest: { label: '월별 저축+투자 합계', color: '#0d9488', fill: 'rgba(13, 148, 136, 0.12)' }
    };
    const meta = metaMap[singleMetric];
    const scopeLabel = trendScope === 'total' ? '합산 (A+B)' : app.getUserName(trendScope);

    const activeData = series.filter((d) => d.hasData);
    const avgVal = activeData.length > 0
      ? activeData.reduce((acc, d) => acc + d[singleMetric], 0) / activeData.length
      : 0;
    const maxObj = activeData.reduce((best, d) => (!best || d[singleMetric] > best[singleMetric] ? d : best), null);

    legendEl.innerHTML = `
      <span class="chart-legend-item"><span class="legend-swatch" style="background:${meta.color}"></span>${meta.label} (${app.escapeHtml(scopeLabel)})</span>
      ${activeData.length > 0 ? `<span class="chart-legend-item" style="color:var(--text-muted); font-weight:600;">입력 월 평균: <strong class="num" style="color:var(--navy-900);">${app.formatKRW(avgVal)}</strong></span>` : ''}
      ${maxObj ? `<span class="chart-legend-item" style="color:var(--text-muted); font-weight:600;">최고 월: <strong class="num" style="color:var(--navy-900);">${maxObj.label} (${app.formatKRW(maxObj[singleMetric])})</strong></span>` : ''}
    `;

    if (activeData.length === 0) {
      container.innerHTML = `
        <div class="chart-empty">
          <div style="font-weight:700; color:var(--navy-800);">${currentYear}년에 저장된 데이터가 없습니다.</div>
          <div style="font-size:12.5px;">월별 데이터를 입력하면 선택한 항목의 상세 추이가 표시됩니다.</div>
        </div>
      `;
      return;
    }

    const W = 1120;
    const H = 260;
    const M = { top: 22, right: 24, bottom: 32, left: 62 };
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;

    const maxVal = Math.max(...series.map((d) => d[singleMetric]), 0);
    const scale = computeYScale(0, maxVal);
    const yOf = (v) => M.top + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH;
    const zeroY = yOf(0);
    const stepX = plotW / 12;

    let svg = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${app.escapeHtml(meta.label)} 차트">`;

    // 가로 보조선
    scale.ticks.forEach((t) => {
      const y = yOf(t);
      svg += `<line x1="${M.left}" y1="${y}" x2="${W - M.right}" y2="${y}" stroke="${t === 0 ? '#cbd5e1' : '#edf2f7'}" stroke-width="${t === 0 ? 1.2 : 1}" />`;
      svg += `<text x="${M.left - 10}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="11.5" font-weight="600">${app.formatAxisKRW(t)}</text>`;
    });

    // 입력 월 평균 기준 점선
    if (avgVal > 0) {
      const avgY = yOf(avgVal);
      svg += `<line x1="${M.left}" y1="${avgY}" x2="${W - M.right}" y2="${avgY}" stroke="${meta.color}" stroke-width="1.3" stroke-dasharray="5 5" opacity="0.55" />`;
      svg += `<text x="${W - M.right - 4}" y="${avgY - 6}" text-anchor="end" fill="${meta.color}" font-size="11" font-weight="700">평균 ${app.formatAxisKRW(avgVal)}</text>`;
    }

    if (singleChartType === 'bar') {
      const bw = Math.min(38, stepX * 0.48);
      series.forEach((d, i) => {
        const cx = M.left + stepX * i + stepX / 2;
        const val = d[singleMetric];
        const h = Math.max(0, zeroY - yOf(val));
        if (val > 0) {
          svg += `<rect x="${cx - bw / 2}" y="${zeroY - h}" width="${bw}" height="${h}" rx="5" fill="${meta.color}" opacity="${d.hasData ? 0.9 : 0.2}" />`;
          svg += `<text x="${cx}" y="${zeroY - h - 6}" text-anchor="middle" fill="#475569" font-size="10.5" font-weight="700">${app.formatAxisKRW(val)}</text>`;
        }
      });
    } else {
      // 영역 채우기 + 꺾은선
      const pts = series.map((d, i) => ({
        x: M.left + stepX * i + stepX / 2,
        y: yOf(d[singleMetric]),
        hasData: d.hasData,
        val: d[singleMetric]
      }));

      const segs = [];
      let cur = [];
      pts.forEach((p) => {
        if (p.hasData) {
          cur.push(p);
        } else if (cur.length) {
          segs.push(cur);
          cur = [];
        }
      });
      if (cur.length) segs.push(cur);

      segs.forEach((seg) => {
        if (seg.length >= 2) {
          const lineStr = seg.map((p, idx) => (idx === 0 ? 'M' : 'L') + `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
          const areaStr = `${lineStr} L${seg[seg.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L${seg[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`;
          svg += `<path d="${areaStr}" fill="${meta.fill}" />`;
          svg += `<path d="${lineStr}" fill="none" stroke="${meta.color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />`;
        }
      });

      pts.forEach((p) => {
        if (p.hasData) {
          svg += `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#ffffff" stroke="${meta.color}" stroke-width="2.6" />`;
          svg += `<text x="${p.x}" y="${p.y - 10}" text-anchor="middle" fill="#334155" font-size="10.5" font-weight="700">${app.formatAxisKRW(p.val)}</text>`;
        }
      });
    }

    // X축 라벨 및 마우스 오버 영역
    series.forEach((d, i) => {
      const cx = M.left + stepX * i + stepX / 2;
      const isCur = d.month === currentMonth;
      svg += `<text x="${cx}" y="${H - 10}" text-anchor="middle" fill="${isCur ? '#0f2544' : '#64748b'}" font-size="12" font-weight="${isCur ? '800' : '600'}">${d.label}</text>`;
      svg += `<rect class="chart-hitbox" data-idx="${i}" x="${M.left + stepX * i}" y="${M.top}" width="${stepX}" height="${plotH}" fill="transparent" style="cursor:pointer;" />`;
    });

    svg += `</svg>`;
    container.innerHTML = svg;

    // 툴팁 이벤트 연결
    container.querySelectorAll('.chart-hitbox').forEach((hb) => {
      const idx = parseInt(hb.dataset.idx, 10);
      const d = series[idx];
      hb.addEventListener('mouseenter', (e) => {
        hb.setAttribute('fill', 'rgba(37, 99, 235, 0.05)');
        const rec = app.getMonthRecord(currentYear, d.month);
        const full = app.calcMonthMetrics(rec);
        const rows = [{ label: meta.label, color: meta.color, value: app.formatKRW(d[singleMetric]) }];
        if (trendScope === 'total') {
          rows.push({ label: app.getUserName('A'), color: '#3b82f6', value: app.formatKRW(full.A[singleMetric]) });
          rows.push({ label: app.getUserName('B'), color: '#10b981', value: app.formatKRW(full.B[singleMetric]) });
        }
        showTooltip(e, `${currentYear}년 ${d.label}`, rows);
      });
      hb.addEventListener('mousemove', positionTooltip);
      hb.addEventListener('mouseleave', () => {
        hb.setAttribute('fill', 'transparent');
        hideTooltip();
      });
    });
  }

  // 월별 추이 탭 전체 렌더링
  function renderTrends() {
    const { currentYear, trendScope, saveInvestBarMode } = app.ui;
    const scopeLabel = trendScope === 'total' ? '합산 (A+B)' : app.getUserName(trendScope);
    document.getElementById('trendsHeading').textContent = `${currentYear}년 월별 추이 분석 · ${scopeLabel}`;

    const series = app.getYearMonthlySeries(currentYear, trendScope);

    renderComboChart('chartIncomeLiving', series, {
      ariaLabel: '월별 총수입, 총생활비 및 잔여 금액 추이',
      bar1Key: 'income',
      bar1Label: '총수입',
      bar1Color: '#1b365d',
      bar2Key: 'living',
      bar2Label: '총생활비',
      bar2Color: '#94a3b8',
      lineKey: 'remaining',
      lineLabel: '잔여 금액',
      lineColor: '#059669',
      stacked: false
    });

    renderComboChart('chartSaveInvest', series, {
      ariaLabel: '월별 저축, 투자 및 합계 추이',
      bar1Key: 'savings',
      bar1Label: '저축',
      bar1Color: '#10b981',
      bar2Key: 'investment',
      bar2Label: '투자',
      bar2Color: '#2563eb',
      lineKey: 'saveInvest',
      lineLabel: '저축+투자 합계',
      lineColor: '#0f2544',
      stacked: saveInvestBarMode === 'stacked'
    });

    renderSingleMetricChart(series);
  }

  Object.assign(app, {
    showTooltip,
    positionTooltip,
    hideTooltip,
    computeYScale,
    renderComboChart,
    renderSingleMetricChart,
    renderTrends
  });
})(window);
