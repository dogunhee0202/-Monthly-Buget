/**
 * 박도 월별 가계부 · 상태 관리 및 localStorage 저장 모듈
 * - 저장 키: couple_monthly_budget_v1 (기존 단일 HTML 버전과 100% 호환)
 * - 데이터 스키마:
 *   {
 *     version: 1,
 *     settings: { users: { A: { name }, B: { name } } },
 *     data: {
 *       "YYYY": {
 *         "MM": {
 *           A: { income, living, savings, investment },
 *           B: { income, living, savings, investment },
 *           majorExpenses: [{ id, date, user, category, amount, memo }]
 *         }
 *       }
 *     }
 *   }
 */
(function (global) {
  'use strict';

  const app = (global.BudgetApp = global.BudgetApp || {});

  // 핵심 상수
  const STORAGE_KEY = 'couple_monthly_budget_v1';
  const MAX_AMOUNT = 999999999999; // 최대 입력 가능 금액 (999,999,999,999원)
  const MAJOR_CATEGORIES = ['여행', '경조사', '관리비', '의료비', '쇼핑', '기타'];

  app.STORAGE_KEY = STORAGE_KEY;
  app.MAX_AMOUNT = MAX_AMOUNT;
  app.MAJOR_CATEGORIES = MAJOR_CATEGORIES;

  // 기본 현재 연월 및 화면 UI 상태
  const now = new Date();
  app.ui = {
    currentYear: now.getFullYear(),
    currentMonth: now.getMonth() + 1,

    // 탭 및 분석 필터 상태
    activeTab: 'dashboard',
    trendScope: 'total',        // 'total' | 'A' | 'B'
    saveInvestBarMode: 'grouped', // 'grouped' | 'stacked'
    singleMetric: 'income',     // 'income' | 'living' | 'savings' | 'investment' | 'saveInvest'
    singleChartType: 'line',    // 'line' | 'bar'
    annualScope: 'total',       // 'total' | 'A' | 'B'

    // 주요 지출 필터 및 모달 상태
    majorScope: 'total',        // 'total' | 'A' | 'B'
    majorPeriod: 'month',       // 'month' | 'all'
    majorCategory: 'all',       // 'all' | 카테고리명
    majorSearch: '',
    expandedMajorIds: new Set(),
    modalMajorUser: 'A',
    modalMajorCategory: '여행',

    // 내부 타이머 및 모달 콜백
    saveTimer: null,
    modalResolve: null
  };

  // 월 숫자 2자리 문자열 변환 ('1' -> '01')
  function padMonth(m) {
    return String(m).padStart(2, '0');
  }

  // 기본 초기 상태 생성
  function createDefaultState() {
    return {
      version: 1,
      settings: {
        users: {
          A: { name: '사용자 A' },
          B: { name: '사용자 B' }
        }
      },
      data: {}
    };
  }

  // 빈 사용자별 월간 금액 레코드 생성
  function createEmptyUserRecord() {
    return { income: 0, living: 0, savings: 0, investment: 0 };
  }

  // 빈 월별 전체 레코드 생성
  function createEmptyMonthRecord() {
    return {
      A: createEmptyUserRecord(),
      B: createEmptyUserRecord(),
      majorExpenses: []
    };
  }

  // 주요 지출 고유 ID 생성
  function createMajorId() {
    return 'me_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  // 금액 정제 (0 ~ MAX_AMOUNT 정수)
  function sanitizeAmount(val) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.max(0, Math.min(MAX_AMOUNT, Math.floor(val)));
    }
    const digits = String(val ?? '').replace(/[^\d]/g, '');
    if (!digits) return 0;
    const parsed = parseInt(digits, 10);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(0, Math.min(MAX_AMOUNT, parsed));
  }

  // 사용자 레코드 정제
  function sanitizeUserRecord(obj) {
    const src = obj && typeof obj === 'object' ? obj : {};
    return {
      income: sanitizeAmount(src.income),
      living: sanitizeAmount(src.living),
      savings: sanitizeAmount(src.savings),
      investment: sanitizeAmount(src.investment)
    };
  }

  // 주요 지출 단일 항목 정제
  function sanitizeMajorExpense(item, fallbackYear, fallbackMonth) {
    if (!item || typeof item !== 'object') return null;
    const amount = sanitizeAmount(item.amount);
    if (amount <= 0) return null;
    const user = item.user === 'B' ? 'B' : 'A';
    const category = MAJOR_CATEGORIES.includes(item.category) ? item.category : '기타';
    const memo = String(item.memo ?? '').trim().slice(0, 120);
    let date = String(item.date ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      date = `${fallbackYear}-${padMonth(fallbackMonth)}-01`;
    }
    const id = String(item.id ?? '').trim() || createMajorId();
    return { id, date, user, category, amount, memo };
  }

  // 사용자 레코드에 1원 이상 입력값이 있는지 확인
  function hasAnyValue(u) {
    return (u.income || 0) > 0 || (u.living || 0) > 0 || (u.savings || 0) > 0 || (u.investment || 0) > 0;
  }

  // 전체 상태 객체 스키마 검증 및 정제
  function sanitizeState(raw) {
    const clean = createDefaultState();
    if (!raw || typeof raw !== 'object') return clean;

    if (raw.settings && raw.settings.users) {
      const nameA = String(raw.settings.users.A?.name || '').trim();
      const nameB = String(raw.settings.users.B?.name || '').trim();
      if (nameA) clean.settings.users.A.name = nameA.slice(0, 20);
      if (nameB) clean.settings.users.B.name = nameB.slice(0, 20);
    }

    if (raw.data && typeof raw.data === 'object') {
      Object.keys(raw.data).forEach((yKey) => {
        if (!/^\d{4}$/.test(yKey)) return;
        const yearObj = raw.data[yKey];
        if (!yearObj || typeof yearObj !== 'object') return;
        Object.keys(yearObj).forEach((mKey) => {
          const mNum = parseInt(mKey, 10);
          if (!Number.isInteger(mNum) || mNum < 1 || mNum > 12) return;
          const mPad = padMonth(mNum);
          const rec = yearObj[mKey];
          if (!rec || typeof rec !== 'object') return;
          const recA = sanitizeUserRecord(rec.A);
          const recB = sanitizeUserRecord(rec.B);
          const majorList = Array.isArray(rec.majorExpenses)
            ? rec.majorExpenses.map((it) => sanitizeMajorExpense(it, yKey, mNum)).filter(Boolean)
            : [];
          if (hasAnyValue(recA) || hasAnyValue(recB) || majorList.length > 0) {
            if (!clean.data[yKey]) clean.data[yKey] = {};
            clean.data[yKey][mPad] = { A: recA, B: recB, majorExpenses: majorList };
          }
        });
      });
    }
    return clean;
  }

  // localStorage에서 상태 불러오기
  function loadState() {
    try {
      const rawStr = localStorage.getItem(STORAGE_KEY);
      if (!rawStr) return createDefaultState();
      return sanitizeState(JSON.parse(rawStr));
    } catch (err) {
      console.error('데이터 불러오기 오류:', err);
      return createDefaultState();
    }
  }

  // localStorage에 상태 저장 및 클라우드 자동 동기화 예약
  function saveState(showPulse = true, options = {}) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state));
      const isCloudActive = !options.skipCloud && app.cloud && app.cloud.authenticated && typeof app.scheduleCloudSave === 'function';
      if (isCloudActive) {
        app.scheduleCloudSave();
        return;
      }
      if (showPulse) {
        const el = document.getElementById('saveStatus');
        const textEl = document.getElementById('saveStatusText');
        if (el && textEl) {
          el.classList.add('saving');
          textEl.textContent = '저장 중...';
          clearTimeout(app.ui.saveTimer);
          app.ui.saveTimer = setTimeout(() => {
            el.classList.remove('saving');
            textEl.textContent = '자동 저장됨';
          }, 420);
        }
      }
    } catch (err) {
      console.error('localStorage 저장 오류:', err);
      if (typeof app.showToast === 'function') {
        app.showToast('브라우저 저장 공간 오류로 저장에 실패했습니다.', 'error');
      }
    }
  }

  // 특정 연·월에 저장된 데이터가 있는지 확인
  function monthHasData(year, month) {
    const yStr = String(year);
    const mStr = padMonth(month);
    const rec = app.state.data[yStr] && app.state.data[yStr][mStr];
    if (!rec) return false;
    return hasAnyValue(rec.A) || hasAnyValue(rec.B) || (Array.isArray(rec.majorExpenses) && rec.majorExpenses.length > 0);
  }

  // 특정 연·월 레코드 복사본 조회
  function getMonthRecord(year, month) {
    const yStr = String(year);
    const mStr = padMonth(month);
    const rec = app.state.data[yStr] && app.state.data[yStr][mStr];
    if (!rec) return createEmptyMonthRecord();
    return {
      A: { ...rec.A },
      B: { ...rec.B },
      majorExpenses: Array.isArray(rec.majorExpenses) ? rec.majorExpenses.map((it) => ({ ...it })) : []
    };
  }

  // 특정 연·월 레코드 저장 (모든 항목이 비면 해당 월·연도 키 정리)
  function setMonthRecord(year, month, record) {
    const yStr = String(year);
    const mStr = padMonth(month);
    const recA = sanitizeUserRecord(record.A);
    const recB = sanitizeUserRecord(record.B);
    const majorList = Array.isArray(record.majorExpenses)
      ? record.majorExpenses.map((it) => sanitizeMajorExpense(it, yStr, month)).filter(Boolean)
      : [];
    if (!hasAnyValue(recA) && !hasAnyValue(recB) && majorList.length === 0) {
      if (app.state.data[yStr]) {
        delete app.state.data[yStr][mStr];
        if (Object.keys(app.state.data[yStr]).length === 0) {
          delete app.state.data[yStr];
        }
      }
    } else {
      if (!app.state.data[yStr]) app.state.data[yStr] = {};
      app.state.data[yStr][mStr] = { A: recA, B: recB, majorExpenses: majorList };
    }
    saveState(true);
  }

  // 특정 연·월의 주요 지출 합계 및 생활비 대비 요약 계산
  function getMonthMajorSummary(year, month) {
    const rec = getMonthRecord(year, month);
    const list = rec.majorExpenses || [];
    let aTotal = 0;
    let bTotal = 0;
    let aCount = 0;
    let bCount = 0;
    list.forEach((it) => {
      if (it.user === 'B') {
        bTotal += it.amount;
        bCount += 1;
      } else {
        aTotal += it.amount;
        aCount += 1;
      }
    });
    const total = aTotal + bTotal;
    const count = aCount + bCount;
    const aLiving = rec.A.living || 0;
    const bLiving = rec.B.living || 0;
    const totalLiving = aLiving + bLiving;
    return {
      A: { total: aTotal, count: aCount, living: aLiving, other: aLiving - aTotal, over: aTotal > aLiving },
      B: { total: bTotal, count: bCount, living: bLiving, other: bLiving - bTotal, over: bTotal > bLiving },
      total: { total, count, living: totalLiving, other: totalLiving - total, over: total > totalLiving }
    };
  }

  // 전체 기간 주요 지출 목록 조회 (최신 날짜순 정렬)
  function getAllMajorExpenses() {
    const all = [];
    Object.keys(app.state.data).forEach((yKey) => {
      const yearObj = app.state.data[yKey];
      if (!yearObj) return;
      Object.keys(yearObj).forEach((mKey) => {
        const rec = yearObj[mKey];
        if (rec && Array.isArray(rec.majorExpenses)) {
          rec.majorExpenses.forEach((it) => {
            all.push({ ...it, year: parseInt(yKey, 10), month: parseInt(mKey, 10) });
          });
        }
      });
    });
    all.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.id < b.id ? 1 : -1;
    });
    return all;
  }

  // 전체 기간 누적 생활비 합계 조회
  function getTotalLivingAllMonths(scope) {
    let sum = 0;
    Object.keys(app.state.data).forEach((yKey) => {
      const yearObj = app.state.data[yKey];
      if (!yearObj) return;
      Object.keys(yearObj).forEach((mKey) => {
        const rec = yearObj[mKey];
        if (!rec) return;
        if (scope === 'A') sum += rec.A?.living || 0;
        else if (scope === 'B') sum += rec.B?.living || 0;
        else sum += (rec.A?.living || 0) + (rec.B?.living || 0);
      });
    });
    return sum;
  }

  // 주요 지출 추가 또는 수정 (날짜 변경으로 월이 이동한 경우 기존 월에서 제거)
  function saveMajorExpenseEntry(entry, editMeta) {
    const parts = entry.date.split('-');
    const targetYear = parseInt(parts[0], 10);
    const targetMonth = parseInt(parts[1], 10);

    if (editMeta && editMeta.id && editMeta.origYear && editMeta.origMonth) {
      if (editMeta.origYear !== targetYear || editMeta.origMonth !== targetMonth) {
        const oldRec = getMonthRecord(editMeta.origYear, editMeta.origMonth);
        oldRec.majorExpenses = oldRec.majorExpenses.filter((x) => x.id !== editMeta.id);
        setMonthRecord(editMeta.origYear, editMeta.origMonth, oldRec);
      }
    }

    const targetRec = getMonthRecord(targetYear, targetMonth);
    const idx = targetRec.majorExpenses.findIndex((x) => x.id === entry.id);
    if (idx >= 0) {
      targetRec.majorExpenses[idx] = { ...entry };
    } else {
      targetRec.majorExpenses.push({ ...entry });
    }
    setMonthRecord(targetYear, targetMonth, targetRec);
    return { targetYear, targetMonth };
  }

  // 주요 지출 항목 삭제
  function deleteMajorExpenseEntry(year, month, id) {
    const rec = getMonthRecord(year, month);
    const before = rec.majorExpenses.length;
    rec.majorExpenses = rec.majorExpenses.filter((x) => x.id !== id);
    if (rec.majorExpenses.length !== before) {
      app.ui.expandedMajorIds.delete(id);
      setMonthRecord(year, month, rec);
      return true;
    }
    return false;
  }

  // 특정 월 데이터 전체 삭제
  function deleteMonthRecord(year, month) {
    const yStr = String(year);
    const mStr = padMonth(month);
    if (app.state.data[yStr] && app.state.data[yStr][mStr]) {
      delete app.state.data[yStr][mStr];
      if (Object.keys(app.state.data[yStr]).length === 0) {
        delete app.state.data[yStr];
      }
      saveState(true);
      return true;
    }
    return false;
  }

  // 저장된 월 데이터가 1개라도 있는지 확인
  function hasAnySavedData() {
    return Object.keys(app.state.data).some((y) => Object.keys(app.state.data[y]).length > 0);
  }

  // 사용자 표시 이름 조회
  function getUserName(userKey) {
    return app.state.settings.users[userKey]?.name || (userKey === 'A' ? '사용자 A' : '사용자 B');
  }

  // 초기 상태 로드
  app.state = loadState();

  // 네임스페이스에 함수 등록
  Object.assign(app, {
    padMonth,
    createDefaultState,
    createEmptyUserRecord,
    createEmptyMonthRecord,
    createMajorId,
    sanitizeAmount,
    sanitizeUserRecord,
    sanitizeMajorExpense,
    sanitizeState,
    loadState,
    saveState,
    hasAnyValue,
    monthHasData,
    getMonthRecord,
    setMonthRecord,
    getMonthMajorSummary,
    getAllMajorExpenses,
    getTotalLivingAllMonths,
    saveMajorExpenseEntry,
    deleteMajorExpenseEntry,
    deleteMonthRecord,
    hasAnySavedData,
    getUserName
  });
})(window);
