/**
 * 박도 월별 가계부 · 계산 로직, 포맷터, 토스트 및 확인 모달 유틸리티
 */
(function (global) {
  'use strict';

  const app = global.BudgetApp;

  // 단일 사용자 월별 지표 계산
  function calcUserMetrics(u) {
    const income = u.income || 0;
    const living = u.living || 0;
    const savings = u.savings || 0;
    const investment = u.investment || 0;
    const remaining = income - living;
    const saveInvest = savings + investment;
    const unallocated = income - living - savings - investment;
    const saveInvestRate = income > 0 ? (saveInvest / income) * 100 : 0;
    return { income, living, savings, investment, remaining, saveInvest, unallocated, saveInvestRate };
  }

  // 월별 A/B 및 합산 지표 계산
  function calcMonthMetrics(rec) {
    const A = calcUserMetrics(rec.A);
    const B = calcUserMetrics(rec.B);
    const totalIncome = A.income + B.income;
    const totalLiving = A.living + B.living;
    const totalRemaining = totalIncome - totalLiving;
    const totalSavings = A.savings + B.savings;
    const totalInvestment = A.investment + B.investment;
    const totalSaveInvest = totalSavings + totalInvestment;
    const totalUnallocated = totalRemaining - totalSaveInvest;
    const saveInvestRate = totalIncome > 0 ? (totalSaveInvest / totalIncome) * 100 : 0;
    const livingRatio = totalIncome > 0 ? (totalLiving / totalIncome) * 100 : 0;
    const savingsRatio = totalIncome > 0 ? (totalSavings / totalIncome) * 100 : 0;
    const investRatio = totalIncome > 0 ? (totalInvestment / totalIncome) * 100 : 0;

    return {
      A,
      B,
      total: {
        income: totalIncome,
        living: totalLiving,
        remaining: totalRemaining,
        savings: totalSavings,
        investment: totalInvestment,
        saveInvest: totalSaveInvest,
        unallocated: totalUnallocated,
        saveInvestRate,
        livingRatio,
        savingsRatio,
        investRatio
      }
    };
  }

  // 스코프('total' | 'A' | 'B')에 해당하는 지표 선택
  function getScopedMetrics(monthMetrics, scope) {
    if (scope === 'A') return monthMetrics.A;
    if (scope === 'B') return monthMetrics.B;
    return monthMetrics.total;
  }

  // 선택 연도의 1~12월 시계열 데이터 생성
  function getYearMonthlySeries(year, scope) {
    const list = [];
    for (let m = 1; m <= 12; m++) {
      const has = app.monthHasData(year, m);
      const rec = app.getMonthRecord(year, m);
      const metrics = calcMonthMetrics(rec);
      const s = getScopedMetrics(metrics, scope);
      list.push({
        month: m,
        label: m + '월',
        hasData: has,
        ...s
      });
    }
    return list;
  }

  // 숫자 천 단위 콤마 포맷
  function formatNumber(n) {
    const num = Math.round(Number(n) || 0);
    return num.toLocaleString('ko-KR');
  }

  // 원화 포맷
  function formatKRW(n) {
    return formatNumber(n) + '원';
  }

  // 부호 포함 원화 포맷
  function formatSignedKRW(n) {
    const num = Math.round(Number(n) || 0);
    if (num > 0) return '+' + formatNumber(num) + '원';
    return formatNumber(num) + '원';
  }

  // 퍼센트 포맷 (소수점 1자리)
  function formatPct(n) {
    if (!Number.isFinite(n)) return '0.0%';
    return n.toFixed(1) + '%';
  }

  // 차트 Y축 축약 원화 포맷 (만/억 단위)
  function formatAxisKRW(val) {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs === 0) return '0';
    if (abs >= 100000000) {
      const eok = abs / 100000000;
      return sign + (Number.isInteger(eok) ? eok : eok.toFixed(1)) + '억';
    }
    if (abs >= 10000) {
      const man = abs / 10000;
      return sign + (man >= 100 || Number.isInteger(man) ? Math.round(man).toLocaleString('ko-KR') : man.toFixed(1)) + '만';
    }
    return sign + Math.round(abs).toLocaleString('ko-KR');
  }

  // HTML 이스케이프 (XSS 방지)
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 하단 토스트 알림 표시
  function showToast(message, type = 'default') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast' + (type !== 'default' ? ' ' + type : '');
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s';
      setTimeout(() => toast.remove(), 220);
    }, 2600);
  }

  // 커스텀 확인 모달 열기
  function openConfirmModal(title, body, confirmLabel = '확인', isDanger = false) {
    const backdrop = document.getElementById('confirmModal');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').textContent = body;
    const confirmBtn = document.getElementById('modalConfirmBtn');
    confirmBtn.textContent = confirmLabel;
    confirmBtn.className = isDanger ? 'btn btn-danger-ghost' : 'btn btn-primary';
    if (isDanger) {
      confirmBtn.style.background = '#dc2626';
      confirmBtn.style.color = '#ffffff';
      confirmBtn.style.borderColor = '#dc2626';
    } else {
      confirmBtn.style.background = '';
      confirmBtn.style.color = '';
      confirmBtn.style.borderColor = '';
    }
    backdrop.classList.add('open');
    return new Promise((resolve) => {
      app.ui.modalResolve = resolve;
    });
  }

  // 커스텀 확인 모달 닫기
  function closeConfirmModal(result) {
    const backdrop = document.getElementById('confirmModal');
    backdrop.classList.remove('open');
    if (app.ui.modalResolve) {
      const fn = app.ui.modalResolve;
      app.ui.modalResolve = null;
      fn(result);
    }
  }

  Object.assign(app, {
    calcUserMetrics,
    calcMonthMetrics,
    getScopedMetrics,
    getYearMonthlySeries,
    formatNumber,
    formatKRW,
    formatSignedKRW,
    formatPct,
    formatAxisKRW,
    escapeHtml,
    showToast,
    openConfirmModal,
    closeConfirmModal
  });
})(window);
