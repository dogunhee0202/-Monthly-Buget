/**
 * 박도 월별 가계부 · 탭 전환, 입력 핸들러, 이벤트 바인딩 및 앱 초기화 모듈
 */
(function (global) {
  'use strict';

  const app = global.BudgetApp;

  // 현재 활성 탭 기준으로 전체 화면 재렌더링
  function renderAllViews() {
    app.syncUserNamesUI();
    app.renderDashboard();
    if (app.ui.activeTab === 'trends') app.renderTrends();
    if (app.ui.activeTab === 'annual') app.renderAnnual();
    if (app.ui.activeTab === 'settings') app.renderSavedMonthsManager();
  }

  // 금액 입력 시 천 단위 콤마 포맷 및 커서 위치 유지
  function handleMoneyInput(e) {
    const input = e.target;
    const userKey = input.dataset.user;
    const field = input.dataset.field;
    const { currentYear, currentMonth } = app.ui;

    const rawVal = input.value;
    const selStart = input.selectionStart ?? rawVal.length;
    const digitsBeforeCaret = rawVal.slice(0, selStart).replace(/[^\d]/g, '').length;

    let digits = rawVal.replace(/[^\d]/g, '');
    if (digits.length > 12) digits = digits.slice(0, 12);
    const numeric = digits ? parseInt(digits, 10) : 0;
    const formatted = numeric > 0 ? app.formatNumber(numeric) : '';

    input.value = formatted;

    // 입력 전 숫자 개수를 기준으로 커서 위치 복원
    let newCaret = 0;
    let seenDigits = 0;
    while (newCaret < formatted.length && seenDigits < digitsBeforeCaret) {
      if (/\d/.test(formatted[newCaret])) seenDigits++;
      newCaret++;
    }
    try {
      input.setSelectionRange(newCaret, newCaret);
    } catch (_) {}

    // 상태 갱신 및 자동 저장
    const rec = app.getMonthRecord(currentYear, currentMonth);
    rec[userKey][field] = numeric;
    app.setMonthRecord(currentYear, currentMonth, rec);

    // 입력 필드를 건드리지 않고 계산 결과와 월 표시기만 갱신
    app.renderDashboard();
    app.renderMonthStrip();
    const monthOpt = document.querySelector(`#selectMonth option[value="${currentMonth}"]`);
    if (monthOpt) {
      monthOpt.textContent = currentMonth + '월' + (app.monthHasData(currentYear, currentMonth) ? ' •' : '');
    }
  }

  // 탭 전환 처리
  function switchTab(tabName) {
    app.ui.activeTab = tabName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const isAct = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((sec) => {
      sec.classList.toggle('active', sec.id === 'tab-' + tabName);
    });
    app.hideTooltip();
    if (tabName === 'trends') app.renderTrends();
    if (tabName === 'annual') app.renderAnnual();
    if (tabName === 'settings') app.renderSavedMonthsManager();
  }

  // 전체 UI 이벤트 바인딩
  function bindEvents() {
    // 상단 네비게이션 탭
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // 연·월 선택 및 이전/다음/이번 달 이동
    document.getElementById('selectYear').addEventListener('change', (e) => {
      app.ui.currentYear = parseInt(e.target.value, 10);
      app.onPeriodChanged();
    });

    document.getElementById('selectMonth').addEventListener('change', (e) => {
      app.ui.currentMonth = parseInt(e.target.value, 10);
      app.onPeriodChanged();
    });

    document.getElementById('btnPrevMonth').addEventListener('click', () => {
      if (app.ui.currentMonth === 1) {
        app.ui.currentYear -= 1;
        app.ui.currentMonth = 12;
      } else {
        app.ui.currentMonth -= 1;
      }
      app.onPeriodChanged();
    });

    document.getElementById('btnNextMonth').addEventListener('click', () => {
      if (app.ui.currentMonth === 12) {
        app.ui.currentYear += 1;
        app.ui.currentMonth = 1;
      } else {
        app.ui.currentMonth += 1;
      }
      app.onPeriodChanged();
    });

    document.getElementById('btnToday').addEventListener('click', () => {
      const d = new Date();
      app.ui.currentYear = d.getFullYear();
      app.ui.currentMonth = d.getMonth() + 1;
      app.onPeriodChanged();
    });

    // 사용자 A/B 금액 입력 필드
    document.querySelectorAll('.money-input[data-user]').forEach((el) => {
      el.addEventListener('input', handleMoneyInput);
    });

    // 주요 지출 모달 금액 입력 콤마 자동 포맷
    document.getElementById('majorAmountInput').addEventListener('input', (e) => {
      const input = e.target;
      const rawVal = input.value;
      const selStart = input.selectionStart ?? rawVal.length;
      const digitsBeforeCaret = rawVal.slice(0, selStart).replace(/[^\d]/g, '').length;
      let digits = rawVal.replace(/[^\d]/g, '');
      if (digits.length > 12) digits = digits.slice(0, 12);
      const numeric = digits ? parseInt(digits, 10) : 0;
      const formatted = numeric > 0 ? app.formatNumber(numeric) : '';
      input.value = formatted;
      let newCaret = 0;
      let seenDigits = 0;
      while (newCaret < formatted.length && seenDigits < digitsBeforeCaret) {
        if (/\d/.test(formatted[newCaret])) seenDigits++;
        newCaret++;
      }
      try { input.setSelectionRange(newCaret, newCaret); } catch (_) {}
      app.updateMajorModalPreview();
    });

    // 주요 지출 툴바 필터
    document.getElementById('majorScopeFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.majorScope = btn.dataset.scope;
      document.querySelectorAll('#majorScopeFilter .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderMajorExpensesSection();
    });

    document.getElementById('majorPeriodFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.majorPeriod = btn.dataset.period;
      document.querySelectorAll('#majorPeriodFilter .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderMajorExpensesSection();
    });

    document.getElementById('majorCategoryFilter').addEventListener('change', (e) => {
      app.ui.majorCategory = e.target.value;
      app.renderMajorExpensesSection();
    });

    document.getElementById('majorSearchInput').addEventListener('input', (e) => {
      app.ui.majorSearch = e.target.value;
      app.renderMajorExpensesSection();
    });

    // 주요 지출 추가 및 모달 제어
    document.getElementById('btnAddMajorExpense').addEventListener('click', () => app.openMajorExpenseModal(null));
    document.getElementById('majorModalCancelBtn').addEventListener('click', app.closeMajorExpenseModal);
    document.getElementById('majorExpenseModal').addEventListener('click', (e) => {
      if (e.target.id === 'majorExpenseModal') app.closeMajorExpenseModal();
    });

    document.getElementById('majorUserChoices').addEventListener('click', (e) => {
      const btn = e.target.closest('.choice-btn');
      if (!btn) return;
      app.setModalChoices(btn.dataset.val, app.ui.modalMajorCategory);
      app.updateMajorModalPreview();
    });

    document.getElementById('majorCategoryChoices').addEventListener('click', (e) => {
      const btn = e.target.closest('.choice-btn');
      if (!btn) return;
      app.setModalChoices(app.ui.modalMajorUser, btn.dataset.val);
    });

    document.getElementById('majorDateInput').addEventListener('change', app.updateMajorModalPreview);

    const handleSaveMajorForm = () => {
      const dateVal = document.getElementById('majorDateInput').value;
      const amount = app.sanitizeAmount(document.getElementById('majorAmountInput').value);
      const memo = document.getElementById('majorMemoInput').value.trim().slice(0, 120);
      const editId = document.getElementById('majorEditId').value;
      const origYear = parseInt(document.getElementById('majorEditOrigYear').value, 10) || 0;
      const origMonth = parseInt(document.getElementById('majorEditOrigMonth').value, 10) || 0;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
        app.showToast('지출 날짜를 올바르게 선택해 주세요.', 'error');
        return;
      }
      if (amount <= 0) {
        app.showToast('지출 금액을 1원 이상 입력해 주세요.', 'error');
        document.getElementById('majorAmountInput').focus();
        return;
      }

      const entry = {
        id: editId || app.createMajorId(),
        date: dateVal,
        user: app.ui.modalMajorUser,
        category: app.ui.modalMajorCategory,
        amount,
        memo
      };

      const { targetYear, targetMonth } = app.saveMajorExpenseEntry(entry, editId ? { id: editId, origYear, origMonth } : null);
      app.closeMajorExpenseModal();
      app.populatePeriodSelectors();
      renderAllViews();

      const movedNote = (targetYear !== app.ui.currentYear || targetMonth !== app.ui.currentMonth)
        ? ` (${targetYear}년 ${targetMonth}월에 저장됨)`
        : '';
      app.showToast((editId ? '주요 지출이 수정되었습니다.' : '주요 지출이 등록되었습니다.') + movedNote, 'success');
    };

    document.getElementById('majorModalSaveBtn').addEventListener('click', handleSaveMajorForm);
    document.getElementById('majorExpenseForm').addEventListener('submit', (e) => {
      e.preventDefault();
      handleSaveMajorForm();
    });

    // 주요 지출 목록 아코디언 토글·수정·삭제 위임 이벤트
    document.getElementById('majorExpenseListContainer').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-edit-major]');
      if (editBtn) {
        e.stopPropagation();
        const id = editBtn.dataset.editMajor;
        const y = parseInt(editBtn.dataset.majorYear, 10);
        const m = parseInt(editBtn.dataset.majorMonth, 10);
        const rec = app.getMonthRecord(y, m);
        const item = rec.majorExpenses.find((x) => x.id === id);
        if (item) app.openMajorExpenseModal({ ...item, year: y, month: m });
        return;
      }

      const delBtn = e.target.closest('[data-del-major]');
      if (delBtn) {
        e.stopPropagation();
        const id = delBtn.dataset.delMajor;
        const y = parseInt(delBtn.dataset.majorYear, 10);
        const m = parseInt(delBtn.dataset.majorMonth, 10);
        const ok = await app.openConfirmModal(
          '주요 지출 삭제',
          '선택한 주요 지출 내역을 삭제하시겠습니까? 월별 생활비 총액은 변경되지 않습니다.',
          '삭제',
          true
        );
        if (!ok) return;
        app.deleteMajorExpenseEntry(y, m, id);
        app.populatePeriodSelectors();
        renderAllViews();
        app.showToast('주요 지출 내역이 삭제되었습니다.');
        return;
      }

      const row = e.target.closest('[data-toggle-major]');
      if (row) {
        const id = row.dataset.toggleMajor;
        if (app.ui.expandedMajorIds.has(id)) app.ui.expandedMajorIds.delete(id);
        else app.ui.expandedMajorIds.add(id);
        app.renderMajorExpensesSection();
      }
    });

    document.getElementById('majorExpenseListContainer').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const row = e.target.closest('[data-toggle-major]');
        if (row) {
          e.preventDefault();
          const id = row.dataset.toggleMajor;
          if (app.ui.expandedMajorIds.has(id)) app.ui.expandedMajorIds.delete(id);
          else app.ui.expandedMajorIds.add(id);
          app.renderMajorExpensesSection();
        }
      }
    });

    // 미배분 금액 원클릭 빠른 배분 (+ 저축 / + 투자)
    document.querySelectorAll('.btn-quick').forEach((btn) => {
      btn.addEventListener('click', () => {
        const userKey = btn.dataset.quickUser;
        const target = btn.dataset.quickTarget;
        const { currentYear, currentMonth } = app.ui;
        const rec = app.getMonthRecord(currentYear, currentMonth);
        const u = app.calcUserMetrics(rec[userKey]);
        if (u.unallocated <= 0) return;
        rec[userKey][target] += u.unallocated;
        app.setMonthRecord(currentYear, currentMonth, rec);
        app.syncDashboardInputsFromState();
        app.renderDashboard();
        app.renderMonthStrip();
        app.showToast(`${app.getUserName(userKey)} 미배분 금액을 ${target === 'savings' ? '저축' : '투자'}에 배분했습니다.`, 'success');
      });
    });

    // 전월 데이터 불러오기
    document.getElementById('btnCopyPrevMonth').addEventListener('click', async () => {
      const { currentYear, currentMonth } = app.ui;
      const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;
      const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
      if (!app.monthHasData(prevYear, prevMonth)) {
        app.showToast(`${prevYear}년 ${prevMonth}월에 저장된 데이터가 없습니다.`, 'error');
        return;
      }
      if (app.monthHasData(currentYear, currentMonth)) {
        const ok = await app.openConfirmModal(
          '전월 데이터 불러오기',
          `${currentYear}년 ${currentMonth}월에 이미 입력된 데이터가 있습니다. ${prevYear}년 ${prevMonth}월 데이터로 덮어쓰시겠습니까?`,
          '덮어쓰기'
        );
        if (!ok) return;
      }
      const prevRec = app.getMonthRecord(prevYear, prevMonth);
      const curRec = app.getMonthRecord(currentYear, currentMonth);
      app.setMonthRecord(currentYear, currentMonth, {
        A: prevRec.A,
        B: prevRec.B,
        majorExpenses: curRec.majorExpenses
      });
      app.populatePeriodSelectors();
      app.syncDashboardInputsFromState();
      renderAllViews();
      app.showToast(`${prevYear}년 ${prevMonth}월 데이터를 불러왔습니다.`, 'success');
    });

    // 현재 월 데이터 삭제
    document.getElementById('btnDeleteMonth').addEventListener('click', async () => {
      const { currentYear, currentMonth } = app.ui;
      if (!app.monthHasData(currentYear, currentMonth)) return;
      const ok = await app.openConfirmModal(
        '월별 데이터 삭제',
        `${currentYear}년 ${currentMonth}월의 모든 입력 데이터를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`,
        '삭제',
        true
      );
      if (!ok) return;
      app.deleteMonthRecord(currentYear, currentMonth);
      app.populatePeriodSelectors();
      app.syncDashboardInputsFromState();
      renderAllViews();
      app.showToast(`${currentYear}년 ${currentMonth}월 데이터가 삭제되었습니다.`);
    });

    // 월별 추이 탭 필터
    document.getElementById('trendScopeFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.trendScope = btn.dataset.scope;
      document.querySelectorAll('#trendScopeFilter .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderTrends();
    });

    document.getElementById('saveInvestBarMode').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.saveInvestBarMode = btn.dataset.mode;
      document.querySelectorAll('#saveInvestBarMode .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderTrends();
    });

    document.getElementById('singleMetricSelector').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.singleMetric = btn.dataset.metric;
      document.querySelectorAll('#singleMetricSelector .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderTrends();
    });

    document.getElementById('singleChartType').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.singleChartType = btn.dataset.type;
      document.querySelectorAll('#singleChartType .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderTrends();
    });

    // 연간 요약 탭 스코프 필터
    document.getElementById('annualScopeFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      app.ui.annualScope = btn.dataset.scope;
      document.querySelectorAll('#annualScopeFilter .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      app.renderAnnual();
    });

    // 연간 요약·설정 목록·주요 지출의 월 이동 및 월 삭제 버튼 위임 처리
    document.addEventListener('click', async (e) => {
      const jumpBtn = e.target.closest('[data-jump-year]');
      if (jumpBtn) {
        if (jumpBtn.closest('#majorExpenseListContainer')) {
          app.ui.majorPeriod = 'month';
          document.querySelectorAll('#majorPeriodFilter .seg-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.period === 'month');
          });
        }
        app.ui.currentYear = parseInt(jumpBtn.dataset.jumpYear, 10);
        app.ui.currentMonth = parseInt(jumpBtn.dataset.jumpMonth, 10);
        app.onPeriodChanged();
        switchTab('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const delBtn = e.target.closest('[data-del-year]');
      if (delBtn) {
        const y = parseInt(delBtn.dataset.delYear, 10);
        const m = parseInt(delBtn.dataset.delMonth, 10);
        const ok = await app.openConfirmModal(
          '월별 데이터 삭제',
          `${y}년 ${m}월의 저장된 데이터를 삭제하시겠습니까?`,
          '삭제',
          true
        );
        if (!ok) return;
        app.deleteMonthRecord(y, m);
        app.populatePeriodSelectors();
        app.syncDashboardInputsFromState();
        renderAllViews();
        app.showToast(`${y}년 ${m}월 데이터가 삭제되었습니다.`);
      }
    });

    // 설정: 사용자 이름 저장 및 기본값 복원
    document.getElementById('btnSaveNames').addEventListener('click', () => {
      const nameA = document.getElementById('settingNameA').value.trim() || '사용자 A';
      const nameB = document.getElementById('settingNameB').value.trim() || '사용자 B';
      app.state.settings.users.A.name = nameA.slice(0, 20);
      app.state.settings.users.B.name = nameB.slice(0, 20);
      app.saveState(true);
      renderAllViews();
      app.showToast('사용자 이름이 저장되었습니다.', 'success');
    });

    document.getElementById('btnResetNames').addEventListener('click', () => {
      app.state.settings.users.A.name = '사용자 A';
      app.state.settings.users.B.name = '사용자 B';
      app.saveState(true);
      renderAllViews();
      app.showToast('사용자 이름을 기본값으로 복원했습니다.');
    });

    // JSON 내보내기 및 가져오기
    document.getElementById('btnExportJson').addEventListener('click', app.exportJSON);

    const fileInput = document.getElementById('importFileInput');
    document.getElementById('btnImportJson').addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) app.importJSONFile(file);
    });

    // 예시 데이터 불러오기
    const handleSampleClick = async () => {
      const { currentYear } = app.ui;
      if (app.state.data[String(currentYear)] && Object.keys(app.state.data[String(currentYear)]).length > 0) {
        const ok = await app.openConfirmModal(
          '예시 데이터 불러오기',
          `${currentYear}년에 이미 저장된 데이터가 있습니다. 예시 데이터(1월~12월)로 덮어쓰시겠습니까?`,
          '불러오기'
        );
        if (!ok) return;
      }
      app.loadSampleData();
    };
    document.getElementById('btnBannerSample').addEventListener('click', handleSampleClick);
    document.getElementById('btnLoadSample').addEventListener('click', handleSampleClick);

    // 전체 데이터 초기화
    document.getElementById('btnClearAll').addEventListener('click', async () => {
      const ok = await app.openConfirmModal(
        '전체 데이터 초기화',
        '저장된 모든 연도와 월의 가계부 데이터 및 사용자 설정을 초기화하시겠습니까? 먼저 JSON 내보내기로 백업하는 것을 권장합니다.',
        '전체 삭제',
        true
      );
      if (!ok) return;
      app.state = app.createDefaultState();
      app.saveState(true);
      app.populatePeriodSelectors();
      app.syncDashboardInputsFromState();
      renderAllViews();
      app.showToast('모든 데이터가 초기화되었습니다.');
    });

    // 확인 모달 및 ESC 키 닫기 처리
    document.getElementById('modalCancelBtn').addEventListener('click', () => app.closeConfirmModal(false));
    document.getElementById('modalConfirmBtn').addEventListener('click', () => app.closeConfirmModal(true));
    document.getElementById('confirmModal').addEventListener('click', (e) => {
      if (e.target.id === 'confirmModal') app.closeConfirmModal(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('confirmModal').classList.contains('open')) {
          app.closeConfirmModal(false);
        } else if (document.getElementById('majorExpenseModal').classList.contains('open')) {
          app.closeMajorExpenseModal();
        }
      }
    });
    // 2인 전용 로그인 폼 및 클라우드 동기화 제어
    const authForm = document.getElementById('authLoginForm');
    if (authForm) {
      authForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('authEmailInput').value;
        const password = document.getElementById('authPasswordInput').value;
        app.signInWithEmail(email, password);
      });
    }

    const headerLogoutBtn = document.getElementById('btnHeaderLogout');
    if (headerLogoutBtn) {
      headerLogoutBtn.addEventListener('click', app.signOutCloud);
    }

    const cloudLogoutBtn = document.getElementById('btnCloudLogout');
    if (cloudLogoutBtn) {
      cloudLogoutBtn.addEventListener('click', app.signOutCloud);
    }

    const cloudPullBtn = document.getElementById('btnCloudPull');
    if (cloudPullBtn) {
      cloudPullBtn.addEventListener('click', () => app.pullFromCloud({ showSuccessToast: true }));
    }

    const cloudPushBtn = document.getElementById('btnCloudPush');
    if (cloudPushBtn) {
      cloudPushBtn.addEventListener('click', app.forceUploadToCloud);
    }
  }

  // 앱 초기화
  function init() {
    app.populatePeriodSelectors();
    app.syncDashboardInputsFromState();
    bindEvents();
    renderAllViews();
    if (typeof app.initCloudAuth === 'function') {
      app.initCloudAuth();
    }
  }

  Object.assign(app, {
    renderAllViews,
    handleMoneyInput,
    switchTab,
    bindEvents,
    init
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
