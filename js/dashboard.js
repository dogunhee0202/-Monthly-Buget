/**
 * 박도 월별 가계부 · 월별 대시보드, 사용자 입력 카드 및 주요 지출 렌더링 모듈
 */
(function (global) {
  'use strict';

  const app = global.BudgetApp;

  // 상단 연·월 드롭다운 및 빠른 선택 월 스트립 채우기
  function populatePeriodSelectors() {
    const yearSel = document.getElementById('selectYear');
    const monthSel = document.getElementById('selectMonth');
    const { currentYear, currentMonth } = app.ui;

    const savedYears = Object.keys(app.state.data).map((y) => parseInt(y, 10)).filter(Number.isInteger);
    const minYear = Math.min(2022, currentYear - 3, ...savedYears);
    const maxYear = Math.max(2032, currentYear + 3, ...savedYears);

    yearSel.innerHTML = '';
    for (let y = minYear; y <= maxYear; y++) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = y + '년';
      if (y === currentYear) opt.selected = true;
      yearSel.appendChild(opt);
    }

    monthSel.innerHTML = '';
    for (let m = 1; m <= 12; m++) {
      const opt = document.createElement('option');
      opt.value = String(m);
      const has = app.monthHasData(currentYear, m);
      opt.textContent = m + '월' + (has ? ' •' : '');
      if (m === currentMonth) opt.selected = true;
      monthSel.appendChild(opt);
    }

    renderMonthStrip();
  }

  // 1~12월 빠른 선택 스트립 렌더링
  function renderMonthStrip() {
    const strip = document.getElementById('monthStrip');
    const { currentYear, currentMonth } = app.ui;
    strip.innerHTML = '';
    for (let m = 1; m <= 12; m++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'month-pill' + (m === currentMonth ? ' active' : '') + (app.monthHasData(currentYear, m) ? ' has-data' : '');
      btn.textContent = m + '월';
      btn.dataset.month = String(m);
      btn.addEventListener('click', () => {
        app.ui.currentMonth = m;
        onPeriodChanged();
      });
      strip.appendChild(btn);
    }
  }

  // 선택 기간 변경 시 UI 전체 갱신
  function onPeriodChanged() {
    populatePeriodSelectors();
    syncDashboardInputsFromState();
    app.renderAllViews();
  }

  // 상태에서 대시보드 입력 필드 값 동기화
  function syncDashboardInputsFromState() {
    const rec = app.getMonthRecord(app.ui.currentYear, app.ui.currentMonth);
    const map = [
      ['inputAIncome', rec.A.income],
      ['inputALiving', rec.A.living],
      ['inputASavings', rec.A.savings],
      ['inputAInvestment', rec.A.investment],
      ['inputBIncome', rec.B.income],
      ['inputBLiving', rec.B.living],
      ['inputBSavings', rec.B.savings],
      ['inputBInvestment', rec.B.investment]
    ];
    map.forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) {
        el.value = val > 0 ? app.formatNumber(val) : '';
      }
    });
  }

  // 사용자 A/B 이름을 전체 화면 라벨에 동기화
  function syncUserNamesUI() {
    const nameA = app.getUserName('A');
    const nameB = app.getUserName('B');
    document.getElementById('displayNameA').textContent = nameA;
    document.getElementById('displayNameB').textContent = nameB;
    document.getElementById('avatarA').textContent = nameA.trim().charAt(0).toUpperCase() || 'A';
    document.getElementById('avatarB').textContent = nameB.trim().charAt(0).toUpperCase() || 'B';
    document.getElementById('compHeadA').textContent = nameA;
    document.getElementById('compHeadB').textContent = nameB;
    document.getElementById('trendFilterLabelA').textContent = nameA;
    document.getElementById('trendFilterLabelB').textContent = nameB;
    document.getElementById('annualFilterLabelA').textContent = nameA;
    document.getElementById('annualFilterLabelB').textContent = nameB;
    document.getElementById('majorFilterLabelA').textContent = nameA;
    document.getElementById('majorFilterLabelB').textContent = nameB;
    document.getElementById('majorModalUserA').textContent = nameA;
    document.getElementById('majorModalUserB').textContent = nameB;
    document.getElementById('settingNameA').value = nameA;
    document.getElementById('settingNameB').value = nameB;
  }

  // 자금 배분 비율 막대 너비 계산 및 적용
  function setAllocationBar(ids, metrics) {
    const { income, living, savings, investment, unallocated } = metrics;
    const base = Math.max(income, living + savings + investment, 1);

    const hasData = income > 0 || living > 0 || savings > 0 || investment > 0;
    if (!hasData) {
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.width = '0%';
      });
      return { livingPct: 0, savingsPct: 0, investPct: 0, unallocPct: 0 };
    }

    const livingPct = (living / base) * 100;
    const savingsPct = (savings / base) * 100;
    const investPct = (investment / base) * 100;
    const unallocPct = unallocated > 0 ? (unallocated / base) * 100 : 0;

    // 초과 배분 시 기본 구간을 비례 축소하고 빨간 초과 구간을 표시
    if (unallocated < 0) {
      const totalUsed = living + savings + investment;
      const overAmt = Math.abs(unallocated);
      const normLiving = totalUsed > 0 ? (living / totalUsed) * 85 : 0;
      const normSavings = totalUsed > 0 ? (savings / totalUsed) * 85 : 0;
      const normInvest = totalUsed > 0 ? (investment / totalUsed) * 85 : 0;
      document.getElementById(ids[0]).style.width = normLiving.toFixed(2) + '%';
      document.getElementById(ids[1]).style.width = normSavings.toFixed(2) + '%';
      document.getElementById(ids[2]).style.width = normInvest.toFixed(2) + '%';
      document.getElementById(ids[3]).style.width = '0%';
      document.getElementById(ids[4]).style.width = Math.max(8, Math.min(25, (overAmt / Math.max(income, 1)) * 100)).toFixed(2) + '%';
    } else {
      document.getElementById(ids[0]).style.width = livingPct.toFixed(2) + '%';
      document.getElementById(ids[1]).style.width = savingsPct.toFixed(2) + '%';
      document.getElementById(ids[2]).style.width = investPct.toFixed(2) + '%';
      document.getElementById(ids[3]).style.width = unallocPct.toFixed(2) + '%';
      document.getElementById(ids[4]).style.width = '0%';
    }

    return {
      livingPct: income > 0 ? (living / income) * 100 : 0,
      savingsPct: income > 0 ? (savings / income) * 100 : 0,
      investPct: income > 0 ? (investment / income) * 100 : 0,
      unallocPct: income > 0 ? (unallocated / income) * 100 : 0
    };
  }

  // 대시보드 탭 전체 계산 및 렌더링
  function renderDashboard() {
    const { currentYear, currentMonth } = app.ui;
    const rec = app.getMonthRecord(currentYear, currentMonth);
    const m = app.calcMonthMetrics(rec);
    const nameA = app.getUserName('A');
    const nameB = app.getUserName('B');

    document.getElementById('dashHeading').textContent = `${currentYear}년 ${currentMonth}월 재무 현황`;

    // 저장 데이터가 전혀 없을 때만 초기 안내 배너 표시
    const banner = document.getElementById('welcomeBanner');
    if (!app.hasAnySavedData()) {
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    // 상단 5개 KPI 카드 갱신
    document.getElementById('kpiTotalIncome').textContent = app.formatKRW(m.total.income);
    document.getElementById('kpiIncomeSub').textContent = `총 잔여 금액 ${app.formatKRW(m.total.remaining)}`;

    document.getElementById('kpiTotalLiving').textContent = app.formatKRW(m.total.living);
    document.getElementById('kpiLivingRatio').textContent = app.formatPct(m.total.livingRatio);

    document.getElementById('kpiTotalSavings').textContent = app.formatKRW(m.total.savings);
    document.getElementById('kpiSavingsRatio').textContent = app.formatPct(m.total.savingsRatio);
    document.getElementById('kpiSavingsSub').textContent = `저축+투자 합계 ${app.formatKRW(m.total.saveInvest)}`;

    document.getElementById('kpiTotalInvestment').textContent = app.formatKRW(m.total.investment);
    document.getElementById('kpiInvestRatio').textContent = app.formatPct(m.total.investRatio);
    document.getElementById('kpiSaveInvestRate').textContent = `저축·투자율 ${app.formatPct(m.total.saveInvestRate)}`;

    // 5번째 카드: 미배분 금액 상태 분기
    const unallocCard = document.getElementById('kpiUnallocatedCard');
    const unallocBadge = document.getElementById('kpiUnallocatedBadge');
    const unallocSub = document.getElementById('kpiUnallocatedSub');
    document.getElementById('kpiTotalUnallocated').textContent = app.formatKRW(m.total.unallocated);

    const anyOver = m.A.unallocated < 0 || m.B.unallocated < 0;
    const hasAny = app.hasAnyValue(rec.A) || app.hasAnyValue(rec.B);

    unallocCard.classList.remove('accent-amber', 'accent-red', 'accent-green');
    unallocBadge.classList.remove('amber', 'red', 'green');

    if (m.total.unallocated < 0) {
      unallocCard.classList.add('accent-red');
      unallocBadge.classList.add('red');
      unallocBadge.textContent = '초과 경고';
      unallocSub.textContent = `잔여 금액보다 ${app.formatKRW(Math.abs(m.total.unallocated))} 초과 배분`;
    } else if (anyOver) {
      unallocCard.classList.add('accent-red');
      unallocBadge.classList.add('red');
      unallocBadge.textContent = '초과 주의';
      const who = m.A.unallocated < 0 ? nameA : nameB;
      unallocSub.textContent = `${who} 항목에 초과 배분이 있습니다`;
    } else if (m.total.unallocated > 0) {
      unallocCard.classList.add('accent-amber');
      unallocBadge.classList.add('amber');
      unallocBadge.textContent = '미배분';
      unallocSub.textContent = '아직 배분하지 않은 잔여 금액';
    } else if (hasAny) {
      unallocCard.classList.add('accent-green');
      unallocBadge.classList.add('green');
      unallocBadge.textContent = '배분 완료';
      unallocSub.textContent = '모든 잔여 금액이 배분되었습니다';
    } else {
      unallocCard.classList.add('accent-amber');
      unallocBadge.textContent = '대기';
      unallocSub.textContent = '잔여 금액 - 저축 - 투자';
    }

    // 합산 자금 배분 현황 막대 갱신
    document.getElementById('flowTotalRemaining').textContent = app.formatKRW(m.total.remaining);
    document.getElementById('flowTotalSaveInvest').textContent = app.formatKRW(m.total.saveInvest);
    document.getElementById('flowSaveInvestRate').textContent = app.formatPct(m.total.saveInvestRate);

    const pcts = setAllocationBar(
      ['barSegLiving', 'barSegSavings', 'barSegInvestment', 'barSegUnallocated', 'barSegOver'],
      m.total
    );
    document.getElementById('legLivingPct').textContent = app.formatPct(pcts.livingPct);
    document.getElementById('legSavingsPct').textContent = app.formatPct(pcts.savingsPct);
    document.getElementById('legInvestPct').textContent = app.formatPct(pcts.investPct);
    document.getElementById('legUnallocPct').textContent = app.formatPct(pcts.unallocPct);

    // 사용자 A/B 개별 카드 지표 갱신
    const majorSummary = app.getMonthMajorSummary(currentYear, currentMonth);
    renderUserCardMetrics('A', m.A, app.hasAnyValue(rec.A), majorSummary.A);
    renderUserCardMetrics('B', m.B, app.hasAnyValue(rec.B), majorSummary.B);

    // 주요 지출 내역 섹션 갱신
    renderMajorExpensesSection();

    // 사용자별 월별 재무 현황 비교 테이블 렌더링
    const tbody = document.getElementById('comparisonTableBody');
    const rows = [
      { label: '월급 (수입)', a: m.A.income, b: m.B.income, t: m.total.income, ratio: m.total.income > 0 ? 100 : 0, cls: '' },
      { label: '생활비', a: m.A.living, b: m.B.living, t: m.total.living, ratio: m.total.livingRatio, cls: '' }
    ];
    if (majorSummary.total.count > 0) {
      rows.push(
        { label: '└ 주요 지출 (생활비 포함)', a: majorSummary.A.total, b: majorSummary.B.total, t: majorSummary.total.total, ratio: m.total.income > 0 ? (majorSummary.total.total / m.total.income) * 100 : 0, cls: 'sub-major' },
        { label: '└ 그 외 생활비', a: majorSummary.A.other, b: majorSummary.B.other, t: majorSummary.total.other, ratio: m.total.income > 0 ? (majorSummary.total.other / m.total.income) * 100 : 0, cls: 'sub-other' }
      );
    }
    rows.push(
      { label: '잔여 금액 (월급 - 생활비)', a: m.A.remaining, b: m.B.remaining, t: m.total.remaining, ratio: m.total.income > 0 ? (m.total.remaining / m.total.income) * 100 : 0, cls: 'strong' },
      { label: '저축 금액', a: m.A.savings, b: m.B.savings, t: m.total.savings, ratio: m.total.savingsRatio, cls: 'text-green' },
      { label: '투자 금액', a: m.A.investment, b: m.B.investment, t: m.total.investment, ratio: m.total.investRatio, cls: 'text-blue' },
      { label: '저축 + 투자 합계', a: m.A.saveInvest, b: m.B.saveInvest, t: m.total.saveInvest, ratio: m.total.saveInvestRate, cls: 'strong' },
      { label: '미배분 금액', a: m.A.unallocated, b: m.B.unallocated, t: m.total.unallocated, ratio: m.total.income > 0 ? (m.total.unallocated / m.total.income) * 100 : 0, cls: 'unalloc' }
    );

    tbody.innerHTML = rows.map((r) => {
      const cellClass = (val) => {
        if (r.cls === 'unalloc') {
          if (val < 0) return 'text-red';
          if (val > 0) return 'text-amber';
          return 'text-green';
        }
        if (r.cls === 'sub-other' && val < 0) return 'text-red';
        if (r.cls === 'sub-major') return 'text-blue';
        if (r.cls === 'text-green') return 'text-green';
        if (r.cls === 'text-blue') return 'text-blue';
        return '';
      };
      const isSub = r.cls === 'sub-major' || r.cls === 'sub-other';
      const rowStyle = r.cls === 'strong'
        ? 'style="background:#f8fafd; font-weight:700;"'
        : (isSub ? 'style="background:#fbfcfe;"' : '');
      return `
        <tr ${rowStyle}>
          <td class="${isSub ? 'sub-row-label' : ''}">${app.escapeHtml(r.label)}</td>
          <td class="${cellClass(r.a)}">${app.formatKRW(r.a)}</td>
          <td class="${cellClass(r.b)}">${app.formatKRW(r.b)}</td>
          <td class="${cellClass(r.t)}" style="font-weight:${isSub ? '700' : '800'};">${app.formatKRW(r.t)}</td>
          <td>${app.formatPct(r.ratio)}</td>
        </tr>
      `;
    }).join('');

    // 현재 월 데이터 삭제 버튼 활성화 여부 반영
    const delBtn = document.getElementById('btnDeleteMonth');
    delBtn.disabled = !app.monthHasData(currentYear, currentMonth);
    delBtn.style.opacity = delBtn.disabled ? '0.5' : '1';
    delBtn.style.cursor = delBtn.disabled ? 'not-allowed' : 'pointer';
  }

  // 개별 사용자 카드(A 또는 B) 내부 계산 결과 렌더링
  function renderUserCardMetrics(key, u, hasVal, majorInfo) {
    document.getElementById(`ratePill${key}`).textContent = `저축·투자율 ${app.formatPct(u.saveInvestRate)}`;
    document.getElementById(`val${key}Remaining`).textContent = app.formatKRW(u.remaining);
    const strip = document.getElementById(`remainingStrip${key}`);
    strip.classList.toggle('negative', u.remaining < 0);

    // 생활비 내 주요 지출 요약 스트립 (주요 지출이 있을 때만 표시)
    const bdStrip = document.getElementById(`livingBreakdown${key}`);
    const bdText = document.getElementById(`livingBreakdownText${key}`);
    if (bdStrip && bdText && majorInfo) {
      if (majorInfo.count > 0) {
        bdStrip.classList.remove('hidden');
        bdStrip.classList.toggle('over', majorInfo.over);
        if (majorInfo.over) {
          bdText.innerHTML = `<span>⚠ <strong>주요 지출(${app.formatKRW(majorInfo.total)}, ${majorInfo.count}건)</strong>이 생활비 총액(${app.formatKRW(u.living)})을 <strong class="num">${app.formatKRW(majorInfo.total - u.living)}</strong> 초과했습니다.</span>`;
        } else {
          bdText.innerHTML = `
            <span>총생활비 <strong class="num">${app.formatKRW(u.living)}</strong></span>
            <span>·</span>
            <span>주요 지출 <strong class="num text-blue">${app.formatKRW(majorInfo.total)}</strong> (${majorInfo.count}건)</span>
            <span>·</span>
            <span>그 외 생활비 <strong class="num">${app.formatKRW(majorInfo.other)}</strong></span>
          `;
        }
      } else {
        bdStrip.classList.add('hidden');
      }
    }

    document.getElementById(`caption${key}SaveInvest`).textContent = `합계 ${app.formatKRW(u.saveInvest)}`;
    document.getElementById(`val${key}SaveInvest`).textContent = app.formatKRW(u.saveInvest);
    document.getElementById(`val${key}Unallocated`).textContent = app.formatKRW(u.unallocated);

    const box = document.getElementById(`summaryBox${key}`);
    const msg = document.getElementById(`msg${key}Status`);
    const quick = document.getElementById(`quickAlloc${key}`);

    box.classList.remove('status-unallocated', 'status-over', 'status-balanced', 'status-empty');
    quick.style.display = 'none';

    if (!hasVal) {
      box.classList.add('status-empty');
      msg.textContent = '금액을 입력하면 배분 상태가 표시됩니다.';
    } else if (u.unallocated < 0) {
      box.classList.add('status-over');
      msg.textContent = `⚠ 잔여 금액보다 ${app.formatKRW(Math.abs(u.unallocated))} 초과 배분되었습니다.`;
    } else if (u.unallocated > 0) {
      box.classList.add('status-unallocated');
      msg.textContent = `아직 배분하지 않은 금액이 ${app.formatKRW(u.unallocated)} 있습니다.`;
      quick.style.display = 'flex';
    } else {
      box.classList.add('status-balanced');
      msg.textContent = '✓ 잔여 금액이 모두 배분되었습니다.';
    }

    setAllocationBar(
      [`bar${key}Living`, `bar${key}Savings`, `bar${key}Investment`, `bar${key}Unallocated`, `bar${key}Over`],
      u
    );
  }

  // 대시보드 주요 지출 내역 섹션 렌더링
  function renderMajorExpensesSection() {
    const { currentYear, currentMonth, majorScope, majorPeriod, majorCategory, majorSearch, expandedMajorIds } = app.ui;
    const nameA = app.getUserName('A');
    const nameB = app.getUserName('B');
    const periodLabel = majorPeriod === 'month' ? `${currentYear}년 ${currentMonth}월` : '전체 기간';
    document.getElementById('majorPeriodMonthBtn').textContent = `${currentYear}년 ${currentMonth}월`;
    document.getElementById('majorPeriodBadge').textContent = periodLabel;

    // 조회 기간 및 사용자 범위별 항목 수집
    let baseItems;
    let livingTotal = 0;
    let monthSummary = null;

    if (majorPeriod === 'month') {
      const rec = app.getMonthRecord(currentYear, currentMonth);
      baseItems = (rec.majorExpenses || []).map((it) => ({ ...it, year: currentYear, month: currentMonth }));
      baseItems.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.id < b.id ? 1 : -1)));
      monthSummary = app.getMonthMajorSummary(currentYear, currentMonth);
      livingTotal = majorScope === 'A' ? monthSummary.A.living : (majorScope === 'B' ? monthSummary.B.living : monthSummary.total.living);
    } else {
      baseItems = app.getAllMajorExpenses();
      livingTotal = app.getTotalLivingAllMonths(majorScope);
    }

    const scopedItems = majorScope === 'total' ? baseItems : baseItems.filter((it) => it.user === majorScope);
    const scopeTotalAmount = scopedItems.reduce((sum, it) => sum + it.amount, 0);

    // 카테고리 및 검색어 필터 적용
    const q = majorSearch.trim().toLowerCase();
    const isFiltered = majorCategory !== 'all' || q.length > 0;
    const filteredItems = scopedItems.filter((it) => {
      if (majorCategory !== 'all' && it.category !== majorCategory) return false;
      if (q) {
        const haystack = `${it.category} ${it.memo || ''} ${app.getUserName(it.user)} ${it.date}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const displayedTotal = filteredItems.reduce((sum, it) => sum + it.amount, 0);
    const ratioVal = livingTotal > 0 ? (displayedTotal / livingTotal) * 100 : (displayedTotal > 0 ? 100 : 0);
    const otherLiving = livingTotal - scopeTotalAmount;
    const scopeOver = scopeTotalAmount > livingTotal;

    // 상단 4개 통계 타일 갱신
    document.getElementById('majorStatCount').textContent = `${filteredItems.length}건`;
    document.getElementById('majorStatCountSub').textContent = isFiltered
      ? `전체 ${scopedItems.length}건 중 검색 결과`
      : (majorScope === 'total' ? `${nameA} · ${nameB} 합산` : `${app.getUserName(majorScope)} 기준`);

    document.getElementById('majorStatTotal').textContent = app.formatKRW(displayedTotal);
    document.getElementById('majorStatLivingRef').textContent = `총생활비 ${app.formatKRW(livingTotal)} 기준`;

    const ratioEl = document.getElementById('majorStatRatio');
    const ratioFill = document.getElementById('majorRatioFill');
    const ratioBox = document.getElementById('majorStatRatioBox');
    if (livingTotal === 0 && displayedTotal > 0) {
      ratioEl.textContent = '초과 (생활비 0원)';
      ratioFill.style.width = '100%';
      ratioFill.classList.add('over');
      ratioBox.classList.add('warn');
    } else {
      ratioEl.textContent = app.formatPct(ratioVal);
      ratioFill.style.width = Math.min(100, Math.max(0, ratioVal)).toFixed(1) + '%';
      ratioFill.classList.toggle('over', ratioVal > 100);
      ratioBox.classList.toggle('warn', ratioVal > 100);
    }

    const otherBox = document.getElementById('majorStatOtherBox');
    document.getElementById('majorStatOther').textContent = app.formatKRW(otherLiving);
    document.getElementById('majorStatOtherSub').textContent = isFiltered
      ? `전체 주요 지출 ${app.formatKRW(scopeTotalAmount)} 차감`
      : '총생활비 - 주요 지출';
    otherBox.classList.toggle('warn', otherLiving < 0);

    // 생활비 초과 경고 배너 표시 여부 계산
    const warnBanner = document.getElementById('majorWarningBanner');
    const warnText = document.getElementById('majorWarningText');
    let warningMsg = '';

    if (majorPeriod === 'month' && monthSummary) {
      if (majorScope === 'total') {
        if (monthSummary.total.over) {
          warningMsg = `이번 달 주요 지출 합계(${app.formatKRW(monthSummary.total.total)})가 월별 총생활비(${app.formatKRW(monthSummary.total.living)})를 ${app.formatKRW(monthSummary.total.total - monthSummary.total.living)} 초과했습니다.`;
        } else if (monthSummary.A.over || monthSummary.B.over) {
          const msgs = [];
          if (monthSummary.A.over) msgs.push(`${nameA}(${app.formatKRW(monthSummary.A.total - monthSummary.A.living)} 초과)`);
          if (monthSummary.B.over) msgs.push(`${nameB}(${app.formatKRW(monthSummary.B.total - monthSummary.B.living)} 초과)`);
          warningMsg = `개별 생활비 초과 주의: ${msgs.join(', ')}의 주요 지출 합계가 본인의 월별 생활비 총액을 초과했습니다.`;
        }
      } else {
        const uSum = monthSummary[majorScope];
        if (uSum.over) {
          warningMsg = `${app.getUserName(majorScope)}의 주요 지출 합계(${app.formatKRW(uSum.total)})가 월별 생활비 총액(${app.formatKRW(uSum.living)})을 ${app.formatKRW(uSum.total - uSum.living)} 초과했습니다.`;
        }
      }
    } else if (scopeOver) {
      warningMsg = `조회 기간의 주요 지출 합계(${app.formatKRW(scopeTotalAmount)})가 누적 생활비 총액(${app.formatKRW(livingTotal)})을 초과했습니다.`;
    }

    if (warningMsg) {
      warnBanner.classList.remove('hidden');
      warnText.textContent = warningMsg;
    } else {
      warnBanner.classList.add('hidden');
    }

    // 접기/펼치기 목록 렌더링
    const listContainer = document.getElementById('majorExpenseListContainer');
    if (filteredItems.length === 0) {
      if (isFiltered) {
        listContainer.innerHTML = `
          <div class="major-empty">
            <strong>검색 조건에 맞는 주요 지출이 없습니다.</strong>
            카테고리 필터나 검색어를 변경해 보세요.
          </div>
        `;
      } else {
        listContainer.innerHTML = `
          <div class="major-empty">
            <strong>${periodLabel}에 등록된 주요 지출이 없습니다.</strong>
            여행, 경조사, 관리비 등 큰 지출이 있다면 우측 상단의 '+ 주요 지출 추가' 버튼으로 기록해 보세요.
          </div>
        `;
      }
      return;
    }

    listContainer.innerHTML = `
      <div class="major-list">
        ${filteredItems.map((it) => {
          const isExp = expandedMajorIds.has(it.id);
          const uName = app.getUserName(it.user);
          const dateDisp = majorPeriod === 'all' ? it.date.replace(/-/g, '.') : it.date.slice(5).replace('-', '.');
          const recOfItem = app.getMonthRecord(it.year, it.month);
          const userLiving = recOfItem[it.user]?.living || 0;
          const itemShare = userLiving > 0 ? app.formatPct((it.amount / userLiving) * 100) : '-';
          const memoText = it.memo ? app.escapeHtml(it.memo) : '(메모 없음)';
          const fullDateLabel = `${it.date.slice(0, 4)}년 ${parseInt(it.date.slice(5, 7), 10)}월 ${parseInt(it.date.slice(8, 10), 10)}일`;

          return `
            <div class="major-item ${isExp ? 'expanded' : ''}" data-major-id="${app.escapeHtml(it.id)}">
              <div class="major-row" data-toggle-major="${app.escapeHtml(it.id)}" role="button" tabindex="0" aria-expanded="${isExp ? 'true' : 'false'}">
                <span class="major-date num">${app.escapeHtml(dateDisp)}</span>
                <span class="cat-badge cat-${app.escapeHtml(it.category)}">${app.escapeHtml(it.category)}</span>
                <span class="user-chip"><span class="user-chip-dot ${it.user === 'A' ? 'dot-a' : 'dot-b'}"></span>${app.escapeHtml(uName)}</span>
                <span class="major-memo-preview ${it.memo ? '' : 'empty'}">${memoText}</span>
                <span class="major-amount num">${app.formatKRW(it.amount)}</span>
                <span class="major-chevron" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </span>
              </div>
              <div class="major-detail">
                <div class="major-detail-grid">
                  <div class="major-detail-info">
                    <div class="major-detail-memo">${memoText}</div>
                    <div class="major-detail-meta">
                      <span>날짜: <strong>${fullDateLabel}</strong></span>
                      <span>사용자: <strong>${app.escapeHtml(uName)}</strong></span>
                      <span>카테고리: <strong>${app.escapeHtml(it.category)}</strong></span>
                      <span>해당 월 본인 생활비 비중: <strong class="num">${itemShare}</strong></span>
                    </div>
                  </div>
                  <div class="major-detail-actions">
                    ${majorPeriod === 'all' ? `<button type="button" class="btn btn-sm" data-jump-year="${it.year}" data-jump-month="${it.month}">해당 월 보기</button>` : ''}
                    <button type="button" class="btn btn-sm" data-edit-major="${app.escapeHtml(it.id)}" data-major-year="${it.year}" data-major-month="${it.month}">수정</button>
                    <button type="button" class="btn btn-sm btn-danger-ghost" data-del-major="${app.escapeHtml(it.id)}" data-major-year="${it.year}" data-major-month="${it.month}">삭제</button>
                  </div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // 현재 선택된 월에 맞는 기본 날짜 문자열 생성
  function getDefaultDateForCurrentPeriod() {
    const d = new Date();
    const { currentYear, currentMonth } = app.ui;
    const isTodayMonth = d.getFullYear() === currentYear && (d.getMonth() + 1) === currentMonth;
    const day = isTodayMonth ? String(d.getDate()).padStart(2, '0') : '01';
    return `${currentYear}-${app.padMonth(currentMonth)}-${day}`;
  }

  // 주요 지출 모달 내 사용자·카테고리 선택 버튼 상태 반영
  function setModalChoices(userKey, category) {
    app.ui.modalMajorUser = userKey === 'B' ? 'B' : 'A';
    app.ui.modalMajorCategory = app.MAJOR_CATEGORIES.includes(category) ? category : '여행';
    document.querySelectorAll('#majorUserChoices .choice-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === app.ui.modalMajorUser);
    });
    document.querySelectorAll('#majorCategoryChoices .choice-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.val === app.ui.modalMajorCategory);
    });
  }

  // 주요 지출 모달 내 저장 후 생활비 비중·초과 여부 실시간 미리보기 갱신
  function updateMajorModalPreview() {
    const previewEl = document.getElementById('majorModalPreview');
    const dateVal = document.getElementById('majorDateInput').value;
    const amount = app.sanitizeAmount(document.getElementById('majorAmountInput').value);
    const editId = document.getElementById('majorEditId').value;
    const origY = parseInt(document.getElementById('majorEditOrigYear').value, 10);
    const origM = parseInt(document.getElementById('majorEditOrigMonth').value, 10);
    const modalUser = app.ui.modalMajorUser;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      previewEl.classList.remove('over');
      previewEl.textContent = '지출 날짜를 선택하면 해당 월 생활비 대비 비율이 미리 표시됩니다.';
      return;
    }
    const tY = parseInt(dateVal.slice(0, 4), 10);
    const tM = parseInt(dateVal.slice(5, 7), 10);
    const rec = app.getMonthRecord(tY, tM);
    const living = rec[modalUser]?.living || 0;
    const existingMajor = (rec.majorExpenses || [])
      .filter((x) => x.user === modalUser && !(editId && x.id === editId && origY === tY && origM === tM))
      .reduce((s, x) => s + x.amount, 0);
    const projectedTotal = existingMajor + amount;
    const projectedOther = living - projectedTotal;
    const isOver = projectedTotal > living;
    const uName = app.getUserName(modalUser);

    previewEl.classList.toggle('over', isOver);
    if (isOver) {
      previewEl.innerHTML = `
        <div><strong>${tY}년 ${tM}월 · ${app.escapeHtml(uName)}</strong> (생활비 총액 <strong class="num">${app.formatKRW(living)}</strong>)</div>
        <div>⚠ 저장 시 주요 지출 합계가 <strong class="num">${app.formatKRW(projectedTotal)}</strong>이 되어 생활비 총액을 <strong class="num">${app.formatKRW(projectedTotal - living)}</strong> 초과합니다.</div>
      `;
    } else {
      previewEl.innerHTML = `
        <div><strong>${tY}년 ${tM}월 · ${app.escapeHtml(uName)}</strong> (생활비 총액 <strong class="num">${app.formatKRW(living)}</strong>)</div>
        <div>저장 후 주요 지출 <strong class="num">${app.formatKRW(projectedTotal)}</strong> · 그 외 생활비 <strong class="num">${app.formatKRW(projectedOther)}</strong></div>
      `;
    }
  }

  // 주요 지출 추가·수정 모달 열기
  function openMajorExpenseModal(editItem = null) {
    const backdrop = document.getElementById('majorExpenseModal');
    const titleEl = document.getElementById('majorModalTitle');
    const saveBtn = document.getElementById('majorModalSaveBtn');

    if (editItem) {
      titleEl.textContent = '주요 지출 수정';
      saveBtn.textContent = '수정 완료';
      document.getElementById('majorEditId').value = editItem.id;
      document.getElementById('majorEditOrigYear').value = String(editItem.year);
      document.getElementById('majorEditOrigMonth').value = String(editItem.month);
      document.getElementById('majorDateInput').value = editItem.date;
      document.getElementById('majorAmountInput').value = app.formatNumber(editItem.amount);
      document.getElementById('majorMemoInput').value = editItem.memo || '';
      setModalChoices(editItem.user, editItem.category);
    } else {
      titleEl.textContent = '주요 지출 추가';
      saveBtn.textContent = '저장';
      document.getElementById('majorEditId').value = '';
      document.getElementById('majorEditOrigYear').value = '';
      document.getElementById('majorEditOrigMonth').value = '';
      document.getElementById('majorDateInput').value = getDefaultDateForCurrentPeriod();
      document.getElementById('majorAmountInput').value = '';
      document.getElementById('majorMemoInput').value = '';
      setModalChoices(app.ui.majorScope === 'B' ? 'B' : 'A', '여행');
    }

    updateMajorModalPreview();
    backdrop.classList.add('open');
    setTimeout(() => document.getElementById('majorAmountInput').focus(), 40);
  }

  // 주요 지출 모달 닫기
  function closeMajorExpenseModal() {
    document.getElementById('majorExpenseModal').classList.remove('open');
  }

  Object.assign(app, {
    populatePeriodSelectors,
    renderMonthStrip,
    onPeriodChanged,
    syncDashboardInputsFromState,
    syncUserNamesUI,
    setAllocationBar,
    renderDashboard,
    renderUserCardMetrics,
    renderMajorExpensesSection,
    getDefaultDateForCurrentPeriod,
    setModalChoices,
    updateMajorModalPreview,
    openMajorExpenseModal,
    closeMajorExpenseModal
  });
})(window);
