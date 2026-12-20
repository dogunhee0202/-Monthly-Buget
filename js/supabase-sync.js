/**
 * 박도 월별 가계부 · Supabase 2인 인증 및 실시간 클라우드 동기화 모듈
 * - 허용된 2인(public.couple_members A/B 슬롯)만 로그인 및 데이터 읽기/쓰기 가능
 * - 기존 localStorage(couple_monthly_budget_v1)는 로컬 캐시 및 백업 호환용으로 병행 유지
 */
(function (global) {
  'use strict';

  const app = global.BudgetApp;

  // Supabase 프로젝트 연결 정보 (프론트엔드용 공개 Publishable Key — DB RLS로 보호됨)
  const SUPABASE_URL = 'https://xqdmyywrihghwnfjshau.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_hiMa1FpNVMG27wqQqq9quw_YsQFDd0Y';
  const BUDGET_ROW_ID = 'main';

  // 현재 탭 인스턴스를 구분하기 위한 클라이언트 ID (본인이 보낸 Realtime 이벤트 무시용)
  const CLIENT_ID = 'cli_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);

  let supabaseClient = null;
  let realtimeChannel = null;
  let cloudSaveTimer = null;
  let isCloudSaving = false;
  let pendingCloudSave = false;

  // 클라우드 인증·동기화 상태 객체
  app.cloud = {
    enabled: false,
    authenticated: false,
    user: null,
    memberSlot: null, // 'A' | 'B' | null
    lastSyncedAt: null,
    status: 'idle'    // 'idle' | 'connecting' | 'synced' | 'saving' | 'error'
  };

  // Supabase 클라이언트 초기화
  function getSupabaseClient() {
    if (supabaseClient) return supabaseClient;
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      return null;
    }
    supabaseClient = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    app.cloud.enabled = true;
    return supabaseClient;
  }

  // 헤더 저장 상태 배지 및 설정 탭 클라우드 상태 갱신
  function updateCloudStatusUI(mode, text) {
    app.cloud.status = mode;
    const statusEl = document.getElementById('saveStatus');
    const textEl = document.getElementById('saveStatusText');

    if (statusEl && textEl) {
      statusEl.classList.remove('saving', 'error');
      if (mode === 'saving' || mode === 'connecting') {
        statusEl.classList.add('saving');
      } else if (mode === 'error') {
        statusEl.classList.add('error');
      }
      textEl.textContent = text;
    }

    const accountBadge = document.getElementById('cloudUserBadge');
    const accountEmail = document.getElementById('cloudUserEmail');
    const logoutBtn = document.getElementById('btnHeaderLogout');
    const settingEmail = document.getElementById('cloudSettingEmail');
    const settingStatus = document.getElementById('cloudSettingStatus');

    if (app.cloud.authenticated && app.cloud.user) {
      const slotLabel = app.cloud.memberSlot ? `[${app.cloud.memberSlot}] ` : '';
      const email = app.cloud.user.email || '';
      if (accountBadge) accountBadge.classList.remove('hidden');
      if (accountEmail) accountEmail.textContent = slotLabel + email;
      if (logoutBtn) logoutBtn.classList.remove('hidden');
      if (settingEmail) settingEmail.textContent = `${slotLabel}${email}`;
    } else {
      if (accountBadge) accountBadge.classList.add('hidden');
      if (logoutBtn) logoutBtn.classList.add('hidden');
      if (settingEmail) settingEmail.textContent = '로그인되지 않음';
    }

    if (settingStatus) {
      const timeText = app.cloud.lastSyncedAt
        ? ` (마지막 동기화: ${app.cloud.lastSyncedAt.toLocaleTimeString('ko-KR')})`
        : '';
      settingStatus.textContent = text + timeText;
    }
  }

  // 로그인 게이트 표시 / 숨김 제어
  function setAuthGateVisible(visible, errorMessage = '') {
    const overlay = document.getElementById('authGateOverlay');
    const errEl = document.getElementById('authErrorBox');
    document.body.classList.toggle('auth-locked', visible);
    if (overlay) {
      overlay.classList.toggle('open', visible);
    }
    if (errEl) {
      if (errorMessage) {
        errEl.textContent = errorMessage;
        errEl.classList.remove('hidden');
      } else {
        errEl.textContent = '';
        errEl.classList.add('hidden');
      }
    }
  }

  // 로그인 버튼 로딩 상태 토글
  function setAuthFormBusy(busy) {
    const btn = document.getElementById('authSubmitBtn');
    const emailInput = document.getElementById('authEmailInput');
    const pwInput = document.getElementById('authPasswordInput');
    if (btn) {
      btn.disabled = busy;
      btn.textContent = busy ? '로그인 확인 중...' : '로그인';
    }
    if (emailInput) emailInput.disabled = busy;
    if (pwInput) pwInput.disabled = busy;
  }

  // 허용된 2인 멤버(public.couple_members) 등록 여부 확인
  async function verifyAllowedMember(client, user) {
    if (!user || !user.email) return null;
    const { data, error } = await client
      .from('couple_members')
      .select('slot, email')
      .eq('email', user.email.toLowerCase())
      .maybeSingle();

    if (error) {
      console.error('멤버 권한 조회 오류:', error);
      return null;
    }
    return data; // { slot: 'A' | 'B', email: '...' } 또는 null
  }

  // 클라우드 상태가 비어 있는지 확인
  function isStateDataEmpty(st) {
    if (!st || !st.data || typeof st.data !== 'object') return true;
    return !Object.keys(st.data).some((y) => Object.keys(st.data[y] || {}).length > 0);
  }

  // 클라우드에서 최신 가계부 데이터 불러오기
  async function pullFromCloud(options = {}) {
    const client = getSupabaseClient();
    if (!client || !app.cloud.authenticated) return false;

    const { allowLocalMigrationPrompt = false, showSuccessToast = false } = options;
    updateCloudStatusUI('connecting', '클라우드 불러오는 중...');

    const { data, error } = await client
      .from('couple_budgets')
      .select('payload, updated_at, updated_by_client')
      .eq('id', BUDGET_ROW_ID)
      .maybeSingle();

    if (error) {
      console.error('클라우드 데이터 조회 오류:', error);
      updateCloudStatusUI('error', '동기화 오류');
      app.showToast('클라우드 데이터를 불러오지 못했습니다.', 'error');
      return false;
    }

    const remoteState = app.sanitizeState(data?.payload);
    const localState = app.loadState();

    // 클라우드는 비어 있고 로컬 브라우저에 기존 데이터가 있으면 업로드 여부 확인
    if (allowLocalMigrationPrompt && isStateDataEmpty(remoteState) && !isStateDataEmpty(localState)) {
      app.state = localState;
      app.populatePeriodSelectors();
      app.syncDashboardInputsFromState();
      app.renderAllViews();

      const ok = await app.openConfirmModal(
        '기존 로컬 데이터 클라우드 업로드',
        '현재 브라우저에 저장된 기존 가계부 데이터가 있습니다. 이 데이터를 2인 공용 클라우드로 업로드하여 공유를 시작할까요?',
        '클라우드에 업로드'
      );
      if (ok) {
        await flushCloudSave(true);
        app.showToast('기존 로컬 데이터를 클라우드에 업로드했습니다.', 'success');
        return true;
      }
    }

    app.state = remoteState;
    app.saveState(false, { skipCloud: true });
    app.cloud.lastSyncedAt = new Date();
    updateCloudStatusUI('synced', '클라우드 동기화됨');

    app.populatePeriodSelectors();
    app.syncDashboardInputsFromState();
    app.renderAllViews();

    if (showSuccessToast) {
      app.showToast('클라우드 최신 데이터를 불러왔습니다.', 'success');
    }
    return true;
  }

  // 클라우드 저장 디바운스 예약 (입력마다 과도한 네트워크 호출 방지)
  function scheduleCloudSave() {
    if (!app.cloud.authenticated) return;
    pendingCloudSave = true;
    updateCloudStatusUI('saving', '클라우드 저장 중...');
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(() => {
      flushCloudSave(false);
    }, 450);
  }

  // 예약된 변경사항을 클라우드에 즉시 저장
  async function flushCloudSave(force = false) {
    const client = getSupabaseClient();
    if (!client || !app.cloud.authenticated) return false;
    if (!force && !pendingCloudSave) return true;
    if (isCloudSaving) {
      pendingCloudSave = true;
      return false;
    }

    clearTimeout(cloudSaveTimer);
    isCloudSaving = true;
    pendingCloudSave = false;
    updateCloudStatusUI('saving', '클라우드 저장 중...');

    try {
      const payload = app.sanitizeState(app.state);
      const { error } = await client
        .from('couple_budgets')
        .upsert(
          {
            id: BUDGET_ROW_ID,
            payload,
            updated_by_client: CLIENT_ID
          },
          { onConflict: 'id' }
        );

      if (error) {
        console.error('클라우드 저장 오류:', error);
        updateCloudStatusUI('error', '클라우드 저장 실패');
        app.showToast('클라우드 저장 중 오류가 발생했습니다. 네트워크를 확인해 주세요.', 'error');
        return false;
      }

      app.cloud.lastSyncedAt = new Date();
      updateCloudStatusUI('synced', '클라우드 동기화됨');
      return true;
    } finally {
      isCloudSaving = false;
      // 저장 도중 추가 입력이 발생했다면 한 번 더 동기화
      if (pendingCloudSave) {
        scheduleCloudSave();
      }
    }
  }

  // Realtime 구독 해제
  function unsubscribeRealtime() {
    const client = getSupabaseClient();
    if (client && realtimeChannel) {
      client.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
  }

  // Realtime 구독 시작 (상대방이 수정하면 즉시 화면에 반영)
  function subscribeRealtime() {
    const client = getSupabaseClient();
    if (!client || !app.cloud.authenticated) return;

    unsubscribeRealtime();

    realtimeChannel = client
      .channel('couple-budgets-live')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'couple_budgets',
          filter: `id=eq.${BUDGET_ROW_ID}`
        },
        (change) => {
          const row = change.new;
          if (!row || !row.payload) return;
          // 본인이 방금 보낸 업데이트 에코는 무시
          if (row.updated_by_client === CLIENT_ID) return;

          app.state = app.sanitizeState(row.payload);
          app.saveState(false, { skipCloud: true });
          app.cloud.lastSyncedAt = new Date();
          updateCloudStatusUI('synced', '실시간 반영됨');

          app.populatePeriodSelectors();
          // 사용자가 입력창에 직접 타이핑 중인 경우 포커스된 필드는 방해하지 않음
          const activeEl = document.activeElement;
          const isEditingMoney = activeEl && activeEl.classList && activeEl.classList.contains('money-input');
          if (!isEditingMoney) {
            app.syncDashboardInputsFromState();
          }
          app.renderAllViews();
          app.showToast('상대방이 가계부를 업데이트했습니다.', 'success');
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          updateCloudStatusUI('synced', '클라우드 동기화됨');
        }
      });
  }

  // 인증된 세션 진입 공통 처리
  async function handleAuthenticatedSession(session, options = {}) {
    const client = getSupabaseClient();
    const user = session?.user;
    if (!client || !user) {
      handleSignedOutState();
      return false;
    }

    const member = await verifyAllowedMember(client, user);
    if (!member) {
      await client.auth.signOut();
      handleSignedOutState('접근 권한이 없는 계정입니다. 허용된 2인 이메일로 로그인해 주세요.');
      return false;
    }

    app.cloud.authenticated = true;
    app.cloud.user = user;
    app.cloud.memberSlot = member.slot;

    setAuthGateVisible(false);
    updateCloudStatusUI('connecting', '클라우드 연결 중...');
    await pullFromCloud({ allowLocalMigrationPrompt: Boolean(options.isInitialLoad) });
    subscribeRealtime();
    return true;
  }

  // 로그아웃 상태 정리
  function handleSignedOutState(errorMessage = '') {
    clearTimeout(cloudSaveTimer);
    pendingCloudSave = false;
    unsubscribeRealtime();
    app.cloud.authenticated = false;
    app.cloud.user = null;
    app.cloud.memberSlot = null;
    app.cloud.lastSyncedAt = null;
    updateCloudStatusUI('idle', '로그인 필요');
    setAuthGateVisible(true, errorMessage);
  }

  // 이메일·비밀번호 로그인 실행
  async function signInWithEmail(email, password) {
    const client = getSupabaseClient();
    if (!client) {
      setAuthGateVisible(true, 'Supabase 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
      return false;
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    if (!cleanEmail || !cleanPassword) {
      setAuthGateVisible(true, '이메일과 비밀번호를 모두 입력해 주세요.');
      return false;
    }

    setAuthFormBusy(true);
    setAuthGateVisible(true, '');

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password: cleanPassword
      });

      if (error) {
        const msg = error.message && error.message.toLowerCase().includes('invalid login credentials')
          ? '이메일 또는 비밀번호가 올바르지 않습니다.'
          : (error.message && error.message.toLowerCase().includes('email not confirmed')
            ? '이메일 인증이 완료되지 않은 계정입니다.'
            : `로그인에 실패했습니다: ${error.message}`);
        setAuthGateVisible(true, msg);
        return false;
      }

      const ok = await handleAuthenticatedSession(data.session, { isInitialLoad: true });
      if (ok) {
        const pwInput = document.getElementById('authPasswordInput');
        if (pwInput) pwInput.value = '';
        app.showToast('2인 공동 가계부에 로그인되었습니다.', 'success');
      }
      return ok;
    } finally {
      setAuthFormBusy(false);
    }
  }

  // 로그아웃 실행
  async function signOutCloud() {
    const client = getSupabaseClient();
    if (pendingCloudSave) {
      await flushCloudSave(true);
    }
    if (client) {
      await client.auth.signOut();
    }
    handleSignedOutState();
    app.showToast('로그아웃되었습니다.');
  }

  // 현재 화면 데이터를 클라우드에 강제 업로드
  async function forceUploadToCloud() {
    if (!app.cloud.authenticated) {
      app.showToast('먼저 로그인해 주세요.', 'error');
      return;
    }
    const ok = await app.openConfirmModal(
      '현재 데이터 클라우드 덮어쓰기',
      '현재 화면에 표시된 데이터를 2인 공용 클라우드에 강제로 저장합니다. 계속하시겠습니까?',
      '업로드'
    );
    if (!ok) return;
    const saved = await flushCloudSave(true);
    if (saved) {
      app.showToast('현재 데이터를 클라우드에 저장했습니다.', 'success');
    }
  }

  // 앱 시작 시 세션 확인 및 인증 상태 감시 시작
  async function initCloudAuth() {
    const client = getSupabaseClient();
    if (!client) {
      updateCloudStatusUI('error', '오프라인 모드');
      setAuthGateVisible(true, 'Supabase 연결 스크립트를 불러오지 못했습니다. 인터넷 연결 후 새로고침해 주세요.');
      return;
    }

    updateCloudStatusUI('connecting', '로그인 확인 중...');

    const { data, error } = await client.auth.getSession();
    if (error) {
      console.error('세션 확인 오류:', error);
      handleSignedOutState('세션 확인 중 오류가 발생했습니다. 다시 로그인해 주세요.');
    } else if (data && data.session) {
      await handleAuthenticatedSession(data.session, { isInitialLoad: true });
    } else {
      handleSignedOutState();
    }

    // 토큰 만료·로그아웃 등 인증 이벤트 감지
    client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        handleSignedOutState();
      }
    });

    // 탭을 숨기거나 닫기 전에 대기 중인 저장 플러시
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && pendingCloudSave) {
        flushCloudSave(true);
      }
    });
    window.addEventListener('beforeunload', () => {
      if (pendingCloudSave) {
        flushCloudSave(true);
      }
    });
  }

  Object.assign(app, {
    initCloudAuth,
    pullFromCloud,
    scheduleCloudSave,
    flushCloudSave,
    signInWithEmail,
    signOutCloud,
    forceUploadToCloud,
    updateCloudStatusUI
  });
})(window);
