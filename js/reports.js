/**
 * 박도 월별 가계부 · 연간 요약, 저장 목록, 예시 데이터 및 JSON 백업/복원 모듈
 */
(function (global) {
  'use strict';

  const app = global.BudgetApp;

  // 연간 요약 탭 렌더링
  function renderAnnual() {
    const { currentYear, currentMonth, annualScope } = app.ui;
    const scopeLabel = annualScope === 'total' ? '합산 (A+B)' : app.getUserName(annualScope);
    document.getElementById('annualHeading').textContent = `${currentYear}년 연간 재무 요약 · ${scopeLabel}`;
    document.getElementById('annualTableTitle').textContent = `${currentYear}년 월별 상세 내역 (${scopeLabel})`;

    const series = app.getYearMonthlySeries(currentYear, annualScope);
    const activeMonths = series.filter((d) => d.hasData);
    const activeCount = activeMonths.length;

    const sum = activeMonths.reduce(
      (acc, d) => {
        acc.income += d.income;
        acc.living += d.living;
        acc.remaining += d.remaining;
        acc.savings += d.savings;
        acc.investment += d.investment;
        acc.saveInvest += d.saveInvest;
        acc.unallocated += d.unallocated;
        return acc;
      },
      { income: 0, living: 0, remaining: 0, savings: 0, investment: 0, saveInvest: 0, unallocated: 0 }
    );

    const avgDiv = activeCount > 0 ? activeCount : 1;
    const avgIncome = activeCount > 0 ? sum.income / avgDiv : 0;
    const avgLiving = activeCount > 0 ? sum.living / avgDiv : 0;
    const avgSavings = activeCount > 0 ? sum.savings / avgDiv : 0;
    const avgInvestment = activeCount > 0 ? sum.investment / avgDiv : 0;
    const avgSaveInvest = activeCount > 0 ? sum.saveInvest / avgDiv : 0;
    const avgRemaining = activeCount > 0 ? sum.remaining / avgDiv : 0;
    const avgUnallocated = activeCount > 0 ? sum.unallocated / avgDiv : 0;

    const annRate = sum.income > 0 ? (sum.saveInvest / sum.income) * 100 : 0;
    const livingPct = sum.income > 0 ? (sum.living / sum.income) * 100 : 0;
    const savingsPct = sum.income > 0 ? (sum.savings / sum.income) * 100 : 0;
    const investPct = sum.income > 0 ? (sum.investment / sum.income) * 100 : 0;

    document.getElementById('annualSubtitle').textContent = activeCount > 0
      ? `${currentYear}년 중 데이터가 입력된 ${activeCount}개월을 기준으로 집계되었습니다.`
      : `${currentYear}년에 입력된 월별 데이터가 아직 없습니다.`;

    document.getElementById('annMonthCountBadge').textContent = `${activeCount}개월 입력`;
    document.getElementById('annTotalIncome').textContent = app.formatKRW(sum.income);
    document.getElementById('annAvgIncome').textContent = `월평균 ${app.formatKRW(avgIncome)}`;

    document.getElementById('annLivingPct').textContent = app.formatPct(livingPct);
    document.getElementById('annTotalLiving').textContent = app.formatKRW(sum.living);
    document.getElementById('annAvgLiving').textContent = app.formatKRW(avgLiving);

    document.getElementById('annSavingsPct').textContent = app.formatPct(savingsPct);
    document.getElementById('annTotalSavings').textContent = app.formatKRW(sum.savings);
    document.getElementById('annAvgSavings').textContent = `월평균 ${app.formatKRW(avgSavings)}`;

    document.getElementById('annInvestPct').textContent = app.formatPct(investPct);
    document.getElementById('annTotalInvestment').textContent = app.formatKRW(sum.investment);
    document.getElementById('annAvgInvestment').textContent = `월평균 ${app.formatKRW(avgInvestment)}`;

    document.getElementById('annTotalSaveInvest').textContent = app.formatKRW(sum.saveInvest);
    document.getElementById('annAvgLivingNote').textContent = `${activeCount}개월 기준`;
    document.getElementById('annAvgLivingBig').textContent = app.formatKRW(avgLiving);
    document.getElementById('annAvgSINote').textContent = `${activeCount}개월 기준`;
    document.getElementById('annAvgSaveInvestBig').textContent = app.formatKRW(avgSaveInvest);
    document.getElementById('annSaveInvestRate').textContent = app.formatPct(annRate);

    // 1~12월 상세 내역 테이블 본문 렌더링
    const tbody = document.getElementById('annualTableBody');
    tbody.innerHTML = series.map((d) => {
      const isCur = d.month === currentMonth;
      const unallocCls = !d.hasData ? 'text-muted' : (d.unallocated < 0 ? 'text-red' : (d.unallocated > 0 ? 'text-amber' : 'text-green'));
      const dimCls = d.hasData ? '' : 'text-muted';
      return `
        <tr class="${isCur ? 'active-month-row' : ''}">
          <td style="font-weight:700; color:var(--navy-900);">
            ${d.label} ${isCur ? '<span class="kpi-badge blue" style="margin-left:4px;">선택</span>' : ''}
          </td>
          <td class="${dimCls}">${d.hasData ? app.formatKRW(d.income) : '-'}</td>
          <td class="${dimCls}">${d.hasData ? app.formatKRW(d.living) : '-'}</td>
          <td class="${d.hasData && d.remaining < 0 ? 'text-red' : dimCls}">${d.hasData ? app.formatKRW(d.remaining) : '-'}</td>
          <td class="${d.hasData ? 'text-green' : 'text-muted'}">${d.hasData ? app.formatKRW(d.savings) : '-'}</td>
          <td class="${d.hasData ? 'text-blue' : 'text-muted'}">${d.hasData ? app.formatKRW(d.investment) : '-'}</td>
          <td class="${dimCls}" style="font-weight:700;">${d.hasData ? app.formatKRW(d.saveInvest) : '-'}</td>
          <td class="${unallocCls}">${d.hasData ? app.formatKRW(d.unallocated) : '-'}</td>
          <td class="${dimCls}">${d.hasData ? app.formatPct(d.saveInvestRate) : '-'}</td>
          <td style="text-align:center;">
            <button type="button" class="btn btn-sm" data-jump-year="${currentYear}" data-jump-month="${d.month}">${d.hasData ? '수정' : '입력'}</button>
            ${d.hasData ? `<button type="button" class="btn btn-sm btn-danger-ghost" data-del-year="${currentYear}" data-del-month="${d.month}">삭제</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    // 연간 합계 및 월평균 푸터 렌더링
    const tfoot = document.getElementById('annualTableFoot');
    tfoot.innerHTML = `
      <tr>
        <td>연간 합계</td>
        <td>${app.formatKRW(sum.income)}</td>
        <td>${app.formatKRW(sum.living)}</td>
        <td class="${sum.remaining < 0 ? 'text-red' : ''}">${app.formatKRW(sum.remaining)}</td>
        <td class="text-green">${app.formatKRW(sum.savings)}</td>
        <td class="text-blue">${app.formatKRW(sum.investment)}</td>
        <td>${app.formatKRW(sum.saveInvest)}</td>
        <td class="${sum.unallocated < 0 ? 'text-red' : (sum.unallocated > 0 ? 'text-amber' : 'text-green')}">${app.formatKRW(sum.unallocated)}</td>
        <td>${app.formatPct(annRate)}</td>
        <td style="text-align:center;">${activeCount}개월</td>
      </tr>
      <tr class="avg-row">
        <td>월평균 (${activeCount}개월)</td>
        <td>${app.formatKRW(avgIncome)}</td>
        <td>${app.formatKRW(avgLiving)}</td>
        <td>${app.formatKRW(avgRemaining)}</td>
        <td>${app.formatKRW(avgSavings)}</td>
        <td>${app.formatKRW(avgInvestment)}</td>
        <td>${app.formatKRW(avgSaveInvest)}</td>
        <td>${app.formatKRW(avgUnallocated)}</td>
        <td>${app.formatPct(annRate)}</td>
        <td style="text-align:center;">평균</td>
      </tr>
    `;
  }

  // 설정 탭 내 저장된 월별 데이터 목록 렌더링
  function renderSavedMonthsManager() {
    const tbody = document.getElementById('savedMonthsBody');
    const subtitle = document.getElementById('savedCountSubtitle');

    const entries = [];
    Object.keys(app.state.data).sort((a, b) => Number(b) - Number(a)).forEach((y) => {
      Object.keys(app.state.data[y]).sort((a, b) => Number(b) - Number(a)).forEach((m) => {
        const rec = app.state.data[y][m];
        const majorCnt = Array.isArray(rec.majorExpenses) ? rec.majorExpenses.length : 0;
        if (app.hasAnyValue(rec.A) || app.hasAnyValue(rec.B) || majorCnt > 0) {
          entries.push({ year: Number(y), month: Number(m), majorCnt, metrics: app.calcMonthMetrics(rec).total });
        }
      });
    });

    subtitle.textContent = `총 ${entries.length}개월의 데이터가 브라우저(localStorage)에 저장되어 있습니다.`;

    if (entries.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center; padding:32px 16px; color:var(--text-muted);">
            저장된 월별 데이터가 없습니다. 월별 대시보드에서 데이터를 입력해 보세요.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = entries.map((e) => {
      const t = e.metrics;
      const uCls = t.unallocated < 0 ? 'text-red' : (t.unallocated > 0 ? 'text-amber' : 'text-green');
      return `
        <tr>
          <td style="font-weight:700; color:var(--navy-900);">${e.year}년 ${e.month}월${e.majorCnt > 0 ? ` <span class="kpi-badge blue" style="margin-left:4px;">주요 ${e.majorCnt}건</span>` : ''}</td>
          <td>${app.formatKRW(t.income)}</td>
          <td>${app.formatKRW(t.living)}</td>
          <td class="text-blue">${app.formatKRW(t.saveInvest)}</td>
          <td class="${uCls}">${app.formatKRW(t.unallocated)}</td>
          <td style="text-align:center;">
            <button type="button" class="btn btn-sm" data-jump-year="${e.year}" data-jump-month="${e.month}">열기 · 수정</button>
            <button type="button" class="btn btn-sm btn-danger-ghost" data-del-year="${e.year}" data-del-month="${e.month}">삭제</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // 선택 연도 12개월 예시 데이터 불러오기
  function loadSampleData() {
    const { currentYear } = app.ui;
    const y = String(currentYear);
    const sampleMonths = {
      '01': { A: { income: 4200000, living: 1650000, savings: 1200000, investment: 1350000 }, B: { income: 3500000, living: 1400000, savings: 1000000, investment: 1100000 } },
      '02': { A: { income: 4200000, living: 1550000, savings: 1300000, investment: 1350000 }, B: { income: 3500000, living: 1350000, savings: 1050000, investment: 1100000 } },
      '03': { A: { income: 4300000, living: 1700000, savings: 1200000, investment: 1400000 }, B: { income: 3600000, living: 1450000, savings: 1000000, investment: 1150000 } },
      '04': { A: { income: 4300000, living: 1600000, savings: 1300000, investment: 1400000 }, B: { income: 3600000, living: 1500000, savings: 950000, investment: 1150000 } },
      '05': { A: { income: 4500000, living: 1850000, savings: 1250000, investment: 1400000 }, B: { income: 3800000, living: 1600000, savings: 1000000, investment: 1200000 } },
      '06': { A: { income: 4400000, living: 1620000, savings: 1300000, investment: 1480000 }, B: { income: 3700000, living: 1420000, savings: 1080000, investment: 1200000 } },
      '07': { A: { income: 4400000, living: 1780000, savings: 1200000, investment: 1420000 }, B: { income: 3700000, living: 1550000, savings: 950000, investment: 1200000 } },
      '08': { A: { income: 4400000, living: 1900000, savings: 1100000, investment: 1400000 }, B: { income: 3700000, living: 1650000, savings: 900000, investment: 1150000 } },
      '09': { A: { income: 4600000, living: 1750000, savings: 1350000, investment: 1500000 }, B: { income: 3900000, living: 1500000, savings: 1100000, investment: 1300000 } },
      '10': { A: { income: 4500000, living: 1600000, savings: 1400000, investment: 1500000 }, B: { income: 3800000, living: 1380000, savings: 1120000, investment: 1300000 } },
      '11': { A: { income: 4500000, living: 1680000, savings: 1320000, investment: 1500000 }, B: { income: 3800000, living: 1450000, savings: 1050000, investment: 1300000 } },
      '12': { A: { income: 4800000, living: 1800000, savings: 1300000, investment: 1500000 }, B: { income: 4000000, living: 1550000, savings: 1100000, investment: 1350000 } }
    };
    const sampleMajorByMonth = {
      '05': [
        { id: 'me_s_05_1', date: `${y}-05-11`, user: 'A', category: '경조사', amount: 300000, memo: '어린이날·어버이날 가족 모임 및 용돈' }
      ],
      '08': [
        { id: 'me_s_08_1', date: `${y}-08-14`, user: 'A', category: '여행', amount: 650000, memo: '여름 휴가 숙소 및 렌터카' },
        { id: 'me_s_08_2', date: `${y}-08-15`, user: 'B', category: '여행', amount: 420000, memo: '여름 휴가 식비 및 액티비티' }
      ],
      '10': [
        { id: 'me_s_10_1', date: `${y}-10-09`, user: 'B', category: '의료비', amount: 380000, memo: '치과 치료 및 건강검진 추가 항목' }
      ],
      '11': [
        { id: 'me_s_11_1', date: `${y}-11-18`, user: 'A', category: '관리비', amount: 340000, memo: '겨울 난방비 포함 아파트 관리비' },
        { id: 'me_s_11_2', date: `${y}-11-23`, user: 'B', category: '쇼핑', amount: 320000, memo: '겨울 코트 구매' }
      ],
      '12': [
        { id: 'me_s_12_1', date: `${y}-12-06`, user: 'A', category: '여행', amount: 500000, memo: '연말 제주도 2박 3일 항공권·숙박' },
        { id: 'me_s_12_2', date: `${y}-12-10`, user: 'A', category: '관리비', amount: 350000, memo: '12월 아파트 관리비 및 공과금' },
        { id: 'me_s_12_3', date: `${y}-12-12`, user: 'B', category: '경조사', amount: 300000, memo: '대학 동기 결혼식 축의금' }
      ]
    };
    if (!app.state.data[y]) app.state.data[y] = {};
    Object.keys(sampleMonths).forEach((mKey) => {
      app.state.data[y][mKey] = {
        A: { ...sampleMonths[mKey].A },
        B: { ...sampleMonths[mKey].B },
        majorExpenses: (sampleMajorByMonth[mKey] || []).map((it) => ({ ...it }))
      };
    });
    app.saveState(true);
    app.populatePeriodSelectors();
    app.syncDashboardInputsFromState();
    app.renderAllViews();
    app.showToast(`${currentYear}년 예시 데이터(12개월)를 불러왔습니다.`, 'success');
  }

  // JSON 백업 파일 내보내기
  function exportJSON() {
    const payload = {
      ...app.state,
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `월별가계부_백업_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    app.showToast('JSON 백업 파일을 다운로드했습니다.', 'success');
  }

  // JSON 백업 파일 가져오기 및 복원
  function importJSONFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(String(evt.target.result || ''));
        if (!parsed || typeof parsed !== 'object' || (!parsed.data && !parsed.settings)) {
          app.showToast('올바른 가계부 JSON 백업 파일 형식이 아닙니다.', 'error');
          return;
        }
        const nextState = app.sanitizeState(parsed);
        const monthCount = Object.values(nextState.data).reduce((sum, yObj) => sum + Object.keys(yObj).length, 0);
        const majorCount = Object.values(nextState.data).reduce(
          (sum, yObj) => sum + Object.values(yObj).reduce((s2, r) => s2 + (r.majorExpenses ? r.majorExpenses.length : 0), 0),
          0
        );
        const ok = await app.openConfirmModal(
          'JSON 데이터 가져오기',
          `총 ${monthCount}개월의 가계부 데이터와 주요 지출 ${majorCount}건, 사용자 설정을 불러옵니다. 현재 브라우저에 저장된 데이터는 덮어쓰기됩니다. 계속하시겠습니까?`,
          '가져오기'
        );
        if (!ok) return;

        app.state = nextState;
        app.saveState(true);
        app.populatePeriodSelectors();
        app.syncDashboardInputsFromState();
        app.renderAllViews();
        app.showToast(`백업 파일 복원이 완료되었습니다 (${monthCount}개월).`, 'success');
      } catch (err) {
        console.error(err);
        app.showToast('JSON 파일을 읽는 중 오류가 발생했습니다.', 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  Object.assign(app, {
    renderAnnual,
    renderSavedMonthsManager,
    loadSampleData,
    exportJSON,
    importJSONFile
  });
})(window);
