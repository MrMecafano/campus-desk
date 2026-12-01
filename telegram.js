'use strict';

// The browser version of the Android "Campus" bridge, for the Telegram Mini App.
// It talks to HeRo directly and keeps only the session token, in this device's storage.
(() => {
  const api = 'https://api.newuzbekistan.hero.study/v1';
  const website = 'https://newuzbekistan.hero.study';
  const telegram = window.Telegram?.WebApp;
  const tokenKey = 'campus-desk-token';
  const appearanceKey = 'campus-desk-appearance';
  // Same read-only list as HeroApi.java.
  const studentGet = new RegExp('^/(?:users/current|semester/semester-list|gradebook/semesters-list|' +
    'gradebook/gradebook-data\\?semester_id=[0-9]+|gradebook/subject\\?subject_id=[0-9]+&load_id=[0-9]+|' +
    'schedule/list\\?beginTime=[0-9]+&endTime=[0-9]+|schedule/time-slots|transcript/learner|' +
    'homework/list\\?page=[0-9]+&limit=[0-9]+|homework/info\\?homework_working_id=[0-9]+|' +
    'notification/count|notification/list|learner-service/list|learner-request/list-request|landing/my-landing|' +
    'blog/list\\?category_url%5B%5D=news&sort_field=publication&limit=[0-9]+)$');

  function load(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } }
  function save(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      return true;
    } catch { return false; }
  }
  let token = load(tokenKey);
  let scanning = false;
  const fail = (status, message) => Object.assign(new Error(message), {status});

  function reply(id, work) {
    Promise.resolve().then(work).then(
      value => window.nativeReply(id, {ok: true, value: value ?? null, status: 200}),
      error => window.nativeReply(id, {ok: false, status: error.status || 0,
        value: error.status === undefined ? 'Could not reach HeRo. Check your connection and try again.' : error.message}));
  }
  async function call(path, bearer, body) {
    const headers = {Accept: 'application/json'};
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (body || path.startsWith('/q-r/code')) headers['Content-Type'] = 'application/json';
    const response = await fetch(api + path, {
      method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    const text = await response.text();
    if (!response.ok) {
      const status = response.status;
      if (body) {
        if (/captcha|clienttoken|confirmation/i.test(text)) throw fail(status, 'HeRo requires extra verification. Open HeRo sign-in to continue.');
        if (status === 429) throw fail(status, 'Too many sign-in attempts. Try again shortly.');
        throw fail(status, 'HeRo could not sign you in. Check your details or use HeRo sign-in.');
      }
      if (status === 401) throw fail(status, 'Your HeRo session expired. Please sign in again.');
      if (status === 403) throw fail(status, 'HeRo has restricted this page for your account.');
      if (status === 429) throw fail(status, 'HeRo is receiving too many requests. Try again shortly.');
      throw fail(status, `HeRo could not load this page (HTTP ${status}).`);
    }
    try { return JSON.parse(text); } catch {
      // A successful check-in may have an empty or plain-text receipt.
      if (path.startsWith('/q-r/code')) return null;
      throw fail(0, 'HeRo returned an unexpected reply.');
    }
  }
  async function profile(bearer) {
    const source = await call('/users/current', bearer);
    const first = (object, ...keys) => keys.map(key => String(object?.[key] ?? '').trim()).find(Boolean) || '';
    return {
      firstName: first(source.person, 'first_name_en', 'first_name_card', 'first_name_ru'),
      lastName: first(source.person, 'sur_name_en', 'sur_name_card', 'sur_name_ru'),
      role: first(source, 'role'), depart: first(source.department, 'name', 'short_name'),
      studyYear: first(source.learner, 'study_year'),
    };
  }
  function signOut() {
    token = '';
    save(tokenKey, '');
  }
  function attendancePath(value) {
    try {
      const url = new URL(String(value).trim());
      if (url.origin === new URL(api).origin && !url.username && !url.password && !url.hash &&
        /^\/v1\/q-r\/code(?:\/[A-Za-z0-9_-]+)?\/?$/.test(url.pathname)) return url.pathname.slice(3) + url.search;
    } catch {}
    throw fail(422, 'Scan the HeRo attendance QR code shown in class.');
  }
  function scanQr() {
    if (!telegram?.isVersionAtLeast('6.4') || !['android', 'ios'].includes(telegram.platform)) {
      throw fail(0, 'QR scanning works in Telegram on a phone.');
    }
    if (scanning) throw fail(409, 'The attendance scanner is already open.');
    scanning = true;
    return new Promise(resolve => {
      const done = value => {
        if (!scanning) return;
        scanning = false;
        telegram.offEvent('scanQrPopupClosed', closed);
        resolve(value);
      };
      const closed = () => done(null);
      telegram.onEvent('scanQrPopupClosed', closed);
      telegram.showScanQrPopup({text: 'Scan the attendance QR code shown in class'}, value => {
        done(value);
        telegram.closeScanQrPopup();
        return true;
      });
    });
  }

  window.Campus = {
    hasSession: () => Boolean(token),
    getAppearance() {
      let stored = {};
      try { stored = JSON.parse(load(appearanceKey)) || {}; } catch {}
      return JSON.stringify({...stored, systemDark: telegram?.colorScheme
        ? telegram.colorScheme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches});
    },
    setAppearance: (mode, accent) => save(appearanceKey, JSON.stringify({mode, accent})),
    request: (id, path) => reply(id, async () => {
      if (!studentGet.test(path)) throw fail(0, 'This page is unavailable.');
      if (!token) throw fail(401, 'Please sign in.');
      const used = token;
      try {
        return path === '/users/current' ? await profile(used) : await call(path, used);
      } catch (error) {
        if (error.status === 401 && used === token) signOut();
        throw error;
      }
    }),
    signIn: (id, email, password, pasted, keep) => reply(id, async () => {
      let issued = pasted;
      if (!issued) {
        const data = await call('/users/login', '', {email, pass: password, remember: keep});
        if (data?.confirm_phone_token) throw fail(422, 'HeRo requires phone verification. Open HeRo sign-in to complete it.');
        issued = data?.token || '';
      }
      if (!/^[A-Za-z0-9._~+\-/=]{1,4096}$/.test(issued)) throw fail(422, 'Enter a valid HeRo session token.');
      const person = await profile(issued);
      token = issued;
      const remembered = save(tokenKey, keep ? issued : '') && keep;
      return {profile: person, remembered};
    }),
    signOut: id => reply(id, signOut),
    // Checks in the signed-in student only.
    scanAttendance: id => reply(id, async () => {
      if (!token) throw fail(401, 'Sign in to HeRo to check in.');
      const used = token;
      const value = await scanQr();
      if (value === null) return null;
      if (used !== token) throw fail(409, 'The account changed. Open the scanner again.');
      const receipt = await call(attendancePath(value), used);
      return [{name: 'You', accepted: true, subject: receipt?.data?.subject || '', time: receipt?.data?.time || ''}];
    }),
    openOfficial(page) {
      const known = ['login', 'courses', 'news', 'transcript', 'homework'];
      const url = page === 'support' ? 'https://hero.study/support.html'
        : `${website}/${page === 'requests' ? 'student-requests' : known.includes(page) ? page : 'dashboard'}`;
      if (telegram?.initData) telegram.openLink(url);
      else window.open(url, '_blank', 'noopener,noreferrer');
    },
  };

  telegram?.onEvent('themeChanged', () => window.setSystemDark?.(telegram.colorScheme === 'dark'));
  telegram?.ready();
  telegram?.expand();
})();
