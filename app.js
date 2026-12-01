'use strict';

const $ = selector => document.querySelector(selector);
const content = $('#content');
const shell = $('#shell');
const loginScreen = $('#login-screen');
const bridge = window.Campus;
// The Telegram version has no saved accounts and no Classroom.
const hasAccounts = Boolean(bridge?.listAccounts);
const hasClassroom = !bridge || Boolean(bridge.classroomGet);
const themePreference = window.matchMedia('(prefers-color-scheme: dark)');
const appearance = {mode: 'system', accent: 'blue'};
const themeModes = {system: 'System', light: 'Light', dark: 'Dark'};
const accentColors = {blue: 'Blue', violet: 'Violet', green: 'Green'};
const appearanceKey = 'campus-desk-appearance';
const campusOffsetSeconds = 5 * 3600;
const campusDateFormat = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
});
let systemDark = themePreference.matches;
const pending = new Map();
const cache = new Map();
const reads = new Map();
const state = {
  route: 'today', classroomView: 'due', dashboardView: 'overview', stack: [], demo: false, profile: null, semester: null, subject: null,
  day: campusToday(), month: null, filter: 'graded', homeworkPage: 1, homeworkId: null, attendance: null, news: null,
};
let renderedToday;
let nextRequest = 0;
let renderRevision = 0;
let sessionRevision = 0;
let toastTimer;
let loginAccountsOpen = false;
let accountBusy = false;

const icons = {
  campus: '<path d="m3 9 9-5 9 5-9 5-9-5Zm3 2v5l6 4 6-4v-5M21 9v5"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Z"/><path d="M9 21v-6h6v6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2"/>',
  scan: '<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M3 12h18"/><path d="M8 8h8v8H8z"/>',
  grade: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h4"/>',
  menu: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0v5l-2 3v1h16v-1l-2-3V8Zm-8 12a2 2 0 0 0 4 0"/>',
  arrow: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
  back: '<path d="M19 12H6m5 5-5-5 5-5"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  refresh: '<path d="M20 7v4h-4m-12 6v-4h4m-3-3a7 7 0 0 1 12-4l3 5M4 13l3 5a7 7 0 0 0 12-4"/>',
  book: '<path d="M12 6v15m0-15c-2-2-5-3-9-2v15c4-1 7 0 9 2 2-2 5-3 9-2V4c-4-1-7 0-9 2Z"/>',
  file: '<path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v6h5M8 13h8m-8 4h6"/>',
  news: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8m-8 4h3m3 0h2m-8 3h3m3 0h2"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
  person: '<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M10 9a2 2 0 1 1 3 2c-1 .5-1 1-1 2m0 3h.01"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1a1.5 1.5 0 0 0 1-2.6 1.5 1.5 0 0 1 1-2.6h2A4 4 0 0 0 21 12a9 9 0 0 0-9-9Z"/><path d="M7.5 11h.01m3-4h.01m4 0h.01m3 4h.01"/>',
  logout: '<path d="M11 4H5v16h6m-2-8h11m-4-4 4 4-4 4"/>',
  eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2"/>',
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ''}</svg>`;
}
document.querySelectorAll('[data-icon]').forEach(item => { item.innerHTML = icon(item.dataset.icon); });

function applyAppearance() {
  const dark = appearance.mode === 'dark' || (appearance.mode === 'system' && systemDark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.accent = appearance.accent;
}
function setAppearance(property, value) {
  const choices = property === 'mode' ? themeModes : accentColors;
  if (!Object.prototype.hasOwnProperty.call(choices, value)) return;
  appearance[property] = value;
  applyAppearance();
  if (bridge?.setAppearance) {
    bridge.setAppearance(appearance.mode, appearance.accent);
  } else {
    try { localStorage.setItem(appearanceKey, JSON.stringify(appearance)); } catch {}
  }
}
window.setSystemDark = dark => {
  systemDark = dark;
  applyAppearance();
};
function initializeAppearance() {
  try {
    const stored = JSON.parse(bridge?.getAppearance ? bridge.getAppearance() : localStorage.getItem(appearanceKey));
    if (Object.prototype.hasOwnProperty.call(themeModes, stored?.mode)) appearance.mode = stored.mode;
    if (Object.prototype.hasOwnProperty.call(accentColors, stored?.accent)) appearance.accent = stored.accent;
    if (typeof stored?.systemDark === 'boolean') systemDark = stored.systemDark;
  } catch {}
  if (!bridge) themePreference.addEventListener('change', event => window.setSystemDark(event.matches));
  applyAppearance();
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}
function plain(value) {
  if (!['number', 'string'].includes(typeof value)) return '';
  return String(value).replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => ({
      amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ',
    })[name]).trim();
}
function first(...values) {
  return values.map(plain).find(value => value && value !== 'null') || '';
}
function rows(value) {
  return Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
}
function numericId(value) {
  return /^\d+$/.test(String(value)) ? String(value) : '';
}
function finite(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function score(value) {
  return finite(value?.mark ?? value);
}
function campusToday() {
  return campusDate(new Date());
}
function campusDate(date) {
  const parts = campusDateFormat.formatToParts(date);
  const find = type => parts.find(part => part.type === type).value;
  return `${find('year')}-${find('month')}-${find('day')}`;
}
function utcDate(key) { return new Date(`${key}T00:00:00Z`); }
function dayKey(date) { return date.toISOString().slice(0, 10); }
function plusDays(key, number) { return dayKey(new Date(utcDate(key).getTime() + number * 86400000)); }
function dayLabel(key, options = {weekday: 'long', month: 'long', day: 'numeric'}) {
  return utcDate(key).toLocaleDateString('en-US', {timeZone: 'UTC', ...options});
}
function dateFrom(value) {
  if (!value || value === '0') return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return String(value).slice(0, 10);
  const localizedDate = String(value).match(/^(\d{2})\.(\d{2})\.(\d{4}|\d{2})(?!\d)/);
  if (localizedDate) {
    const [, day, month, year] = localizedDate;
    const fullYear = year.length === 2 ? '20' + year : year;
    return [fullYear, month, day].join('-');
  }
  const timestamp = finite(value);
  if (!timestamp) return '';
  const date = new Date(timestamp > 1e12 ? timestamp : timestamp * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return campusDate(date);
}
function zonedDateTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
  const date = new Date(value.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}
function displayTime(value) {
  const raw = String(value ?? '');
  const zoned = zonedDateTime(raw);
  const clock = raw.match(/(?:^|[T ])(\d{1,2}:\d{2})/);
  if (clock && !zoned) return clock[1].padStart(5, '0');
  const seconds = finite(value);
  if (!zoned && !seconds) return '';
  const date = zoned || new Date(seconds > 1e12 ? seconds : seconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-GB', {timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit'});
}

function native(method, ...args) {
  if (!bridge) return Promise.reject(new Error('Live HeRo sign-in is available in the Android app.'));
  const id = String(++nextRequest);
  return new Promise((resolve, reject) => {
    const timeout = method === 'scanAttendance' || method === 'classroomConnect' || method.endsWith('Account') ? null : setTimeout(() => {
      pending.delete(id);
      reject(new Error(`${method.startsWith('classroom') ? 'Google' : 'HeRo'} is taking too long. Try again.`));
    }, 38000);
    pending.set(id, {resolve, reject, timeout});
    try {
      bridge[method](id, ...args);
    } catch (error) {
      clearTimeout(timeout);
      pending.delete(id);
      reject(error);
    }
  });
}
window.nativeReply = (id, response) => {
  const handler = pending.get(id);
  if (!handler) return;
  clearTimeout(handler.timeout);
  pending.delete(id);
  if (response.ok) handler.resolve(response.value);
  else handler.reject(Object.assign(new Error(response.value), {status: response.status}));
};
async function get(path) {
  if (state.demo) return Demo.get(path);
  const entry = cache.get(path);
  const academic = path.startsWith('/schedule/') || path.startsWith('/gradebook/') || path === '/semester/semester-list';
  const age = entry ? Date.now() - entry.time : Infinity;
  if (age < (academic ? 5 * 60000 : 90000)) return entry.data;
  if (academic && age < 30 * 60000) {
    if (!reads.has(path)) {
      const route = state.route;
      const revision = sessionRevision;
      readPath(path).then(() => {
        if (revision === sessionRevision && route === state.route) render();
      }).catch(() => {});
    }
    return entry.data;
  }
  return readPath(path);
}
function readPath(path) {
  if (reads.has(path)) return reads.get(path);
  const revision = sessionRevision;
  const request = native('request', path).then(data => {
    if (reads.get(path) === request) {
      cache.delete(path);
      cache.set(path, {time: Date.now(), data});
      if (cache.size > 100) cache.delete(cache.keys().next().value);
    }
    return data;
  }).catch(error => {
    if (error.status === 401 && revision === sessionRevision && state.profile) {
      showLogin('Your HeRo session expired. Please sign in again.');
    }
    throw error;
  }).finally(() => {
    if (reads.get(path) === request) reads.delete(path);
  });
  reads.set(path, request);
  return request;
}
function clearReads() {
  reads.clear();
  cache.clear();
  classroomCache = null;
}
function toast(message) {
  const item = $('#toast');
  item.textContent = message;
  item.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { item.hidden = true; }, 3000);
}
function openOfficial(page) {
  if (bridge) {
    bridge.openOfficial(page);
    return;
  }
  const pages = {
    login: 'https://newuzbekistan.hero.study/login',
    support: 'https://hero.study/support.html',
    dashboard: 'https://newuzbekistan.hero.study/dashboard',
    requests: 'https://newuzbekistan.hero.study/student-requests',
    courses: 'https://newuzbekistan.hero.study/courses',
    news: 'https://newuzbekistan.hero.study/news',
    transcript: 'https://newuzbekistan.hero.study/transcript',
    homework: 'https://newuzbekistan.hero.study/homework',
  };
  window.open(pages[page] || pages.dashboard, '_blank', 'noopener,noreferrer');
}
function initials() {
  const profile = state.profile || {};
  return `${profile.firstName?.[0] || ''}${profile.lastName?.[0] || ''}`.toUpperCase() || 'CD';
}
function showApp(profile, demo = false) {
  sessionRevision++;
  loginAccountsOpen = false;
  clearReads();
  state.demo = demo;
  state.profile = profile;
  state.route = 'today';
  state.dashboardView = 'overview';
  state.stack = [];
  state.semester = null;
  state.subject = null;
  state.homeworkPage = 1;
  state.attendance = null;
  state.attendanceDemo = {accounts: ['Test student 1'], selected: new Set([0]), results: [], error: ''};
  state.day = campusToday();
  state.month = null;
  shell.hidden = false;
  loginScreen.hidden = true;
  loginScreen.innerHTML = '';
  $('#demo-label').hidden = !demo;
  $('#account-avatar').textContent = initials();
  $('.bell').classList.remove('has-unread');
  $('.bell').setAttribute('aria-label', 'Notifications');
  render(true);
}
function showLogin(message = '', tokenMode = false) {
  renderRevision++;
  sessionRevision++;
  loginAccountsOpen = false;
  clearReads();
  state.profile = null;
  state.demo = false;
  shell.hidden = true;
  loginScreen.hidden = false;
  loginScreen.innerHTML = `
    <div class="brand"><span class="brand-mark">${icon('campus')}</span>Campus Desk</div>
    <div class="hero"><span class="eyebrow">New Uzbekistan University</span><h1>Your student desk</h1></div>
    <section class="panel panel-pad">
      <h2>${tokenMode ? 'Use a session token' : 'Sign in to HeRo'}</h2>
      <p class="meta">${tokenMode ? 'Paste a token issued for your HeRo account.' : 'Use your HeRo Study email and password.'}</p>
      ${message ? `<p class="message-error" role="alert">${esc(message)}</p>` : ''}
      <form id="login-form">
        ${tokenMode ?
          '<label class="field" for="token"><span class="select-label">Session token</span><input id="token" type="password" autocapitalize="off" spellcheck="false" required></label>' :
          '<label class="field" for="email"><span class="select-label">Email</span><input id="email" type="email" autocomplete="username" required></label><label class="field" for="password"><span class="select-label">Password</span><input id="password" type="password" autocomplete="current-password" required></label>'}
        <label class="checkbox"><input id="remember" type="checkbox"> Keep me signed in on this device</label>
        <button class="primary" type="submit">Sign in</button>
      </form>
      <div class="login-actions">
        <button class="link-button" data-login-mode="${tokenMode ? 'password' : 'token'}">${tokenMode ? 'Use email and password' : 'Use a session token'}</button>
        <button class="link-button" data-official="login">Open HeRo sign-in ${icon('arrow')}</button>
      </div>
    </section>
    ${hasAccounts ? `<button class="link-button" data-login-accounts>Saved accounts ${icon('arrow')}</button>` : ''}
    <button class="link-button" data-demo>Explore with sample data ${icon('arrow')}</button>
    <details class="panel breakdown"><summary>Appearance</summary>
      <div class="panel-pad">${appearanceOptions('login')}</div></details>`;
  $('#login-form').onsubmit = async event => {
    event.preventDefault();
    if (accountBusy) return;
    const form = event.currentTarget;
    const button = form.querySelector('.primary');
    const secret = form.querySelector(tokenMode ? '#token' : '#password');
    const email = tokenMode ? '' : $('#email').value.trim();
    const value = tokenMode ? secret.value.trim() : secret.value;
    const keep = $('#remember').checked;
    const revision = sessionRevision;
    button.disabled = true;
    button.textContent = 'Signing in…';
    secret.value = '';
    try {
      const result = await native('signIn', email, tokenMode ? '' : value, tokenMode ? value : '', keep);
      // This form may be hidden while Android finishes the sign-in.
      if (revision !== sessionRevision) {
        if (state.demo) await native('signOut');
        return;
      }
      showApp(result.profile);
      if (keep && !result.remembered) toast('Signed in for this session.');
    } catch (error) {
      if (revision === sessionRevision) {
        showLogin(error.message, tokenMode);
        if (!tokenMode) $('#email').value = email;
      }
    }
  };
}
function go(route, push = false) {
  if (route === state.route) return;
  if (push) state.stack.push(state.route);
  else state.stack = [];
  state.route = route;
  render(true);
}
window.handleBack = () => {
  if (loginAccountsOpen) {
    showLogin();
    return true;
  }
  if (state.stack.length) {
    state.route = state.stack.pop();
    render(true);
    return true;
  }
  if (state.profile && state.route !== 'today') {
    go('today');
    return true;
  }
  return false;
};
const details = {classroom: 'grades', subject: 'grades', assignment: 'more', notifications: 'today'};
async function render(resetScroll = false) {
  const revision = ++renderRevision;
  const route = state.route;
  $('#account-avatar').textContent = initials();
  document.querySelectorAll('.tabbar [data-go]').forEach(button => {
    if (button.dataset.go === (details[route] || (pages[route] && !['today', 'schedule', 'grades', 'scan', 'more'].includes(route) ? 'more' : route))) {
      button.setAttribute('aria-current', 'page');
    } else {
      button.removeAttribute('aria-current');
    }
  });
  if (resetScroll) window.scrollTo(0, 0);
  const page = pages[route] || pages.today;
  const update = html => {
    if (revision === renderRevision && !shell.hidden) content.innerHTML = html;
  };
  try {
    await page(update, route);
  } catch (error) {
    update(`${header(titles[route] || 'Campus Desk', '', {back: state.stack.length > 0})}
      ${empty('Couldn’t load this page', error.message, '<button class="link-button" data-retry>Try again</button>')}`);
  }
}
const titles = {
  today: 'Today', schedule: 'Schedule', grades: 'Gradebook', more: 'More', scan: 'Scan',
  classroom: 'Google Classroom', subject: 'Subject grades', courses: 'Online courses', assignments: 'Homework', assignment: 'Assignment',
  transcript: 'Transcript', requests: 'Application forms', news: 'News', notifications: 'Notifications',
  help: 'Help', adviser: 'My adviser', appearance: 'Appearance', attendanceDemo: 'Attendance test', accounts: 'Saved accounts',
};
function header(title, description = '', options = {}) {
  return `${options.back ? `<button class="link-button back" data-back>${icon('back')} Back</button>` : ''}
    <div class="page-head"><div><h1>${esc(title)}</h1>${description ? `<p>${esc(description)}</p>` : ''}</div>
    ${options.refresh ? `<button class="icon-button" data-retry aria-label="Refresh">${icon('refresh')}</button>` : ''}</div>`;
}
function empty(title, description = '', action = '') {
  return `<div class="panel quiet"><strong>${esc(title)}</strong>${description ? `<p>${esc(description)}</p>` : ''}${action}</div>`;
}
function loading(text) {
  return `<div class="panel quiet loading" role="status">${esc(text)}</div>`;
}
function panel(body, padded = false) {
  return `<div class="panel ${padded ? 'panel-pad' : 'list'}">${body}</div>`;
}
function section(title, body, action = '') {
  return `<section class="section"><div class="section-head"><h2>${esc(title)}</h2>${action}</div>${body}</section>`;
}
function pill(value, neutral = false) {
  return `<span class="pill${neutral ? ' muted' : ''}">${esc(value)}</span>`;
}
function listRow(title, description = '', name = '', trailing = '', attributes = '') {
  const view = `${name ? `<span class="row-leading">${icon(name)}</span>` : ''}
    <span class="row-text"><strong>${esc(title)}</strong>${description ? `<small>${esc(description)}</small>` : ''}</span>
    ${trailing || (attributes ? `<span class="row-trailing">${icon('right')}</span>` : '')}`;
  return attributes ? `<button class="row" ${attributes}>${view}</button>` : `<div class="row">${view}</div>`;
}
function metric(label, value) {
  return `<div class="stat"><strong>${esc(value ?? '—')}</strong><small>${esc(label)}</small></div>`;
}
function field(label, value) {
  return `<div class="detail-row"><span>${esc(label)}</span><strong>${esc(value ?? '—')}</strong></div>`;
}
function link(label, route, push = false) {
  return `<button class="link-button" data-go="${route}" ${push ? 'data-push' : ''}>${esc(label)} ${icon('arrow')}</button>`;
}
function official(label, page) {
  return `<button class="secondary" data-official="${page}">${esc(label)}</button>`;
}
function schedulePath(start, end = start) {
  const begin = utcDate(start).getTime() / 1000 - campusOffsetSeconds;
  const finish = utcDate(plusDays(end, 1)).getTime() / 1000 - campusOffsetSeconds - 1;
  return `/schedule/list?beginTime=${begin}&endTime=${finish}`;
}
async function timetable(start, end) {
  let path = schedulePath(start, end);
  if (!end) {
    const first = calendarStart(start.slice(0, 7) + '-01');
    const monthPath = schedulePath(first, plusDays(first, 41));
    const month = cache.get(monthPath);
    if (reads.has(monthPath) || (month && Date.now() - month.time < 30 * 60000)) path = monthPath;
  }
  const response = await get(path);
  return timetableEvents(response);
}
function timetableEvents(response) {
  const data = response?.data ?? response;
  if (!data || typeof data !== 'object') throw new Error('HeRo returned an unexpected timetable.');
  const eventsByDay = new Map();
  for (const [key, block] of Object.entries(data)) {
    const value = block?.day ?? (/^\d{4}-\d{2}-\d{2}$/.test(key) ? key : '');
    const zoned = zonedDateTime(String(value));
    const day = zoned ? campusDate(zoned) : dateFrom(value);
    const events = rows(Array.isArray(block) ? block : block?.events)
      .filter(event => event && typeof event === 'object');
    if (!day) throw new Error('HeRo returned an unexpected timetable.');
    if (!events.length) continue;
    if (eventsByDay.has(day)) eventsByDay.get(day).push(...events);
    else eventsByDay.set(day, events);
  }
  return eventsByDay;
}
function eventList(data, fallback) {
  if (!data.length) return empty('No classes scheduled', fallback);
  const events = [...data].sort((a, b) => displayTime(a.begin_time).localeCompare(displayTime(b.begin_time)));
  return panel(events.map(item => {
    const name = first(item.subject?.name, item.lesson?.name, item.name, item.title) || 'Scheduled event';
    const type = first(item.subjectType?.name, item.event_type_name);
    const room = first(item.auditorium?.aud_num, item.auditorium?.name);
    const caption = [type, room ? `Room ${room}` : ''].filter(Boolean).join(' · ');
    const start = displayTime(item.begin_time);
    const end = displayTime(item.end_time);
    return `<div class="event">
      <span class="event-time">${esc(start || '—')}${end ? `<small>${esc(end)}</small>` : ''}</span>
      <span class="event-accent ${/seminar|practice/i.test(type) ? 'alt' : ''}"></span>
      <span class="row-text"><strong>${esc(name)}</strong>${caption ? `<small>${esc(caption)}</small>` : ''}</span>
    </div>`;
  }).join(''));
}
const activityLogKey = 'campusDeskActivity';
let activityLog = [];
try {
  const stored = JSON.parse(localStorage.getItem(activityLogKey));
  if (Array.isArray(stored)) activityLog = stored.slice(0, 200);
} catch {}

function addActivity(action, account, success, detail = '') {
  activityLog.unshift({time: Date.now(), action, account, success, detail});
  activityLog = activityLog.slice(0, 200);
  try { localStorage.setItem(activityLogKey, JSON.stringify(activityLog)); } catch {}
  if (state.route === 'logs') render();
}

function logs(update) {
  const entries = state.demo ? [] : activityLog;
  update(header('Logs', '', {back: true}) + (entries.length ? panel(entries.map(entry =>
    listRow([entry.action, entry.account].filter(Boolean).join(' · '),
      [new Date(entry.time).toLocaleString(), entry.detail].filter(Boolean).join(' · '),
      '', pill(entry.success ? 'Success' : 'Failure', !entry.success))).join('')) : empty('No activity yet')));
}

const quickLinks = [
  ['logs', 'file', 'Logs'], ['transcript', 'file', 'Transcript'],
  ['news', 'news', 'News'], ['requests', 'grade', 'Application forms'],
];
function quickAccess() {
  return `<div class="quick-grid">${quickLinks.map(([route, symbol, title]) =>
    `<button class="quick" data-go="${route}" data-push><span class="quick-icon">${icon(symbol)}</span>${esc(title)}</button>`
  ).join('')}</div>`;
}
async function today(update) {
  const day = campusToday();
  renderedToday = day;
  const session = sessionRevision;
  const profile = state.profile;
  const subtitle = [profile.depart, profile.studyYear ? `Year ${profile.studyYear}` : ''].filter(Boolean).join(' · ');
  const view = state.dashboardView;
  const tabs = [['overview', 'Overview', 'home'], ['courses', 'Courses', 'book'], ['notices', 'Notices', 'bell']];
  const banner = `<header class="student-banner">
    <div><p>Student dashboard</p><h1>Hello, ${esc(profile.firstName || 'student')}</h1>
    ${subtitle ? `<span>${esc(subtitle)}</span>` : ''}</div>
    <time datetime="${day}" aria-label="${esc(dayLabel(day))}"><span>${esc(dayLabel(day, {month: 'short'}))}</span>
    <strong>${Number(day.slice(-2))}</strong></time></header>`;
  const navigation = `<nav class="dashboard-nav" aria-label="Dashboard views">${tabs.map(([key, label, symbol]) =>
    `<button data-dashboard="${key}" aria-pressed="${key === view}">${icon(symbol)} ${label}</button>`).join('')}</nav>`;
  const show = body => update(`<div class="student-dashboard">${banner}${navigation}${body}</div>`);
  if (view === 'notices' || view === 'courses') {
    const notices = view === 'notices';
    const draw = body => show(section(notices ? 'Notice board' : 'My online courses', body));
    draw(loading(`Loading ${view}…`));
    try {
      draw(notices ? noticeList(await get('/notification/list')) : courseList(await get('/landing/my-landing')));
    } catch (error) {
      draw(empty(`Couldn’t load ${view}`, error.message, '<button class="link-button" data-retry>Try again</button>'));
    }
    return;
  }
  const scheduleLink = `<button class="link-button" data-today data-go="schedule">See schedule ${icon('arrow')}</button>`;
  const connected = hasClassroom && classroomConnected();
  let agenda = loading('Loading classes…');
  let tasks = connected ? loading('Loading Classroom…') : classroomPrompt();
  const showOverview = () => {
    if (state.dashboardView !== 'overview') return;
    show(`<div class="two-columns"><div>${section('Today’s classes', agenda, scheduleLink)}
      ${hasClassroom ? section('Classroom deadlines', tasks, link('All tasks', 'classroom', true)) : ''}</div>
      ${section('Quick access', quickAccess())}</div>`);
  };
  showOverview();
  if (connected) {
    classroomData().then(data => {
      const {upcoming, missing} = Classroom.deadlines(data.tasks);
      const note = missing.length ? `<p class="meta">${missing.length} missing. Open All tasks to see them.</p>` : '';
      tasks = (upcoming.length ? taskList(upcoming.slice(0, 5)) : empty('No upcoming deadlines')) + note + failedNote(data);
    }).catch(error => { tasks = classroomError(error); }).finally(() => {
      if (session === sessionRevision) showOverview();
    });
  }
  const classes = timetable(day);
  get('/notification/count').then(value => {
    if (session !== sessionRevision || state.route !== 'today') return;
    const count = finite(value?.all_notification) || 0;
    $('.bell').classList.toggle('has-unread', count > 0);
    $('.bell').setAttribute('aria-label', count > 0 ? `Notifications, ${count} unread` : 'Notifications');
  }).catch(() => {});
  try {
    const events = await classes;
    agenda = eventList(events.get(day) || [], 'Choose another date in Schedule.');
  } catch (error) {
    agenda = empty('Couldn’t load classes', error.message, '<button class="link-button" data-retry>Try again</button>');
  }
  showOverview();
}

let classroomCache = null;
function classroomConnected() {
  return state.demo || Boolean(bridge?.classroomAccount());
}
function classroomData() {
  if (!classroomCache || Date.now() - classroomCache.time > 5 * 60000) {
    const request = Classroom.load(state.demo ? async path => Demo.classroom(path) : path => native('classroomGet', path));
    classroomCache = {time: Date.now(), request};
    request.catch(() => {
      if (classroomCache?.request === request) classroomCache = null;
    });
  }
  return classroomCache.request;
}
function classroomPrompt(message = 'See your Classroom deadlines and grades here. Use your university Google account.') {
  return empty('Connect Google Classroom', message, '<button class="primary" data-classroom-connect>Connect</button>');
}
function classroomError(error) {
  if (error.status === 401) return classroomPrompt(error.message);
  return empty('Couldn’t load Classroom', error.message,
    `<button class="link-button" data-retry>Try again</button>
    <button class="link-button" data-classroom-disconnect>Disconnect</button>`);
}
function failedNote(data) {
  return data.failed ? `<p class="meta" role="status">${data.failed} ${data.failed === 1 ? 'course' : 'courses'} couldn’t be loaded.</p>` : '';
}
function dueLabel(date) {
  return `Due ${date.toLocaleString('en-GB', {timeZone: 'Asia/Tashkent', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}`;
}
function taskList(tasks, missing = false) {
  return panel(tasks.map(task => {
    const mark = task.grade !== null ? pill(task.max ? `${task.grade}/${task.max}` : task.grade)
      : missing ? pill('Missing', true) : '';
    return listRow(task.title, [task.course, task.due ? dueLabel(task.due) : ''].filter(Boolean).join(' · '), 'book', mark,
      task.link ? `data-classroom-link="${esc(task.link)}"` : '');
  }).join(''));
}
async function classroom(update) {
  const back = {back: state.stack.length > 0};
  if (!classroomConnected()) {
    update(header('Google Classroom', '', back) + classroomPrompt());
    return;
  }
  const heading = header('Google Classroom', state.demo ? 'Sample data' : bridge.classroomAccount(), {...back, refresh: true});
  update(heading + loading('Loading Classroom…'));
  let data;
  try {
    data = await classroomData();
  } catch (error) {
    update(heading + classroomError(error));
    return;
  }
  const view = state.classroomView;
  const filters = `<div class="filters" aria-label="Classroom view">${[['due', 'Deadlines'], ['grades', 'Grades']]
    .map(([value, label]) => `<button class="filter" data-classroom-view="${value}" aria-pressed="${view === value}">${label}</button>`).join('')}</div>`;
  let body;
  if (view === 'grades') {
    const graded = Classroom.graded(data.tasks);
    body = graded.length ? taskList(graded) : empty('No returned grades yet', 'Grades appear after your teacher returns the work.');
  } else {
    const {upcoming, missing, undated} = Classroom.deadlines(data.tasks);
    body = section('Upcoming', upcoming.length ? taskList(upcoming) : empty('No upcoming deadlines')) +
      (missing.length ? section('Missing', taskList(missing, true)) : '') +
      (undated.length ? section('No due date', taskList(undated)) : '');
  }
  const disconnect = state.demo ? '' : '<button class="link-button" data-classroom-disconnect>Disconnect Google Classroom</button>';
  update(heading + filters + failedNote(data) + body + disconnect);
}

function calendarStart(month) {
  return plusDays(month, -(utcDate(month).getUTCDay() + 6) % 7);
}
function calendarMarkup(month, events) {
  const firstDay = calendarStart(month);
  const day = state.day;
  const today = campusToday();
  const cells = Array.from({length: 42}, (_, index) => {
    const key = plusDays(firstDay, index);
    const names = ['day', key.slice(0, 7) === month.slice(0, 7) ? '' : 'outside',
      key === today ? 'today' : '', events?.has(key) ? 'has-events' : ''].filter(Boolean).join(' ');
    const label = `${dayLabel(key)}${events?.has(key) ? ', has classes' : ''}`;
    return `<button class="${names}" data-day="${key}" aria-pressed="${day === key}" aria-label="${esc(label)}">
      ${Number(key.slice(-2))}<span class="day-dot" aria-hidden="true"></span></button>`;
  }).join('');
  return `<div class="panel calendar"><div class="cal-head">
    <button class="icon-button" data-month="-1" aria-label="Previous month">${icon('left')}</button>
    <h2>${esc(dayLabel(month, {month: 'long', year: 'numeric'}))}</h2>
    <button class="icon-button" data-month="1" aria-label="Next month">${icon('right')}</button>
    </div><div class="cal-grid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(name =>
    `<span class="weekday">${name}</span>`).join('')}${cells}</div></div>`;
}
async function schedule(update) {
  const month = state.month || `${state.day.slice(0, 7)}-01`;
  const selected = state.day;
  const start = calendarStart(month);
  const heading = header('Schedule', dayLabel(selected), {refresh: true});
  const compose = (list, agenda) => `${heading}<div class="two-columns"><div>${calendarMarkup(month, list)}
    <button class="link-button" data-today>Jump to today</button></div>
    ${section(dayLabel(selected), agenda)}</div>`;
  const dayCache = cache.get(schedulePath(selected));
  const preview = dayCache && Date.now() - dayCache.time < 30 * 60000
    ? eventList(timetableEvents(dayCache.data).get(selected) || [], 'Pick another date to view your classes.')
    : loading('Loading the timetable…');
  update(compose(null, preview));
  try {
    const events = await timetable(start, plusDays(start, 41));
    update(compose(events, eventList(events.get(selected) || [], 'Pick another date to view your classes.')));
  } catch (error) {
    update(compose(null, empty('Couldn’t load the timetable', error.message,
      '<button class="link-button" data-retry>Try again</button>')));
  }
}

function gradeOptions(gradeSemesters, allSemesters) {
  const names = new Map(rows(allSemesters).map(item => [String(item.id), item.name]));
  const ordered = rows(gradeSemesters).filter(item => Number(item.status) !== 4 && numericId(item.semester_id))
    .sort((a, b) => dateFrom(b.study_start).localeCompare(dateFrom(a.study_start)) || Number(b.semester_id) - Number(a.semester_id));
  return [...new Map(ordered.map(item => [String(item.semester_id),
    {id: String(item.semester_id), name: first(item.semester_name, names.get(String(item.semester_id))) || `Semester ${item.semester_id}`}])).values()];
}
function gradeRows(data) {
  const subjects = data?.resultSubjects;
  if (!subjects || typeof subjects !== 'object') return [];
  return Object.entries(subjects).map(([id, row]) => ({
    ...row, id: String(row?.admit?.subject_id || row?.subject?.id || id),
    name: first(row?.subject?.name, row?.admit?.name, row?.subject_name) || 'Subject',
  })).filter(item => numericId(item.id));
}
async function getGradebook() {
  const revision = sessionRevision;
  const semesters = await get('/gradebook/semesters-list');
  if (revision !== sessionRevision) return {options: [], subjects: []};
  let options = gradeOptions(semesters, []);
  if (!options.length) return {options, subjects: []};
  if (!options.some(item => item.id === state.semester)) state.semester = options[0].id;
  const active = state.semester;
  const needsNames = rows(semesters).some(item => Number(item.status) !== 4 && numericId(item.semester_id) && !first(item.semester_name));
  const [data, names] = await Promise.all([
    get(`/gradebook/gradebook-data?semester_id=${active}`),
    needsNames ? get('/semester/semester-list').catch(() => []) : [],
  ]);
  if (needsNames) options = gradeOptions(semesters, names);
  return {options, subjects: gradeRows(data), active};
}
async function grades(update) {
  const heading = header('Gradebook', '', {refresh: true});
  update(`${heading}${loading('Loading gradebook…')}`);
  const {options, subjects, active} = await getGradebook();
  if (!options.length) {
    update(`${heading}${empty('No gradebook semesters available')}${classroomLink()}`);
    return;
  }
  const picker = `<label class="semester-toolbar"><span>Semester</span><select id="semester">
    ${options.map(item => `<option value="${item.id}" ${item.id === active ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}
    </select></label>`;
  const body = subjects.length ? panel(subjects.map(item => {
    const count = rows(item.events).map(row => score(row.mark)).filter(mark => mark !== null).length;
    const final = score(item.final_grade);
    const caption = count ? `${count} recorded ${count === 1 ? 'mark' : 'marks'}` : 'No marks recorded';
    const grade = final !== null ? `<span class="final-mark"><small>Final</small><strong>${esc(final)}</strong></span>` : '';
    return listRow(item.name, caption, 'book', grade, `data-subject="${item.id}"`);
  }).join('')) : empty('No subjects for this semester');
  update(`${heading}${picker}${section('Subjects', body)}${classroomLink()}`);
}
function classroomLink() {
  if (!hasClassroom) return '';
  return section('Google Classroom', panel(listRow('Classroom grades', 'Scores returned by your teachers', 'grade', '',
    'data-go="classroom" data-push data-classroom-open="grades"')));
}
function attendance(event) {
  const status = Number(event.status);
  if (status === 1) return 'Present';
  if (status === 2) return 'Late';
  if (status === 3) return 'Absent';
  if (status === 4) return 'Excused absence';
  const label = first(event.attendance_status, event.attendance_name);
  return label || 'Not recorded';
}
function eventTitle(item) {
  const number = finite(item.lesson_number ?? item.lesson_num);
  return first(item.lesson_name, item.lesson_type_name ? `${item.lesson_type_name}${number === null ? '' : ` ${number}`}` : '') ||
    (number === null ? 'Class' : `Class ${number}`);
}
function subjectEvents(item) {
  const graded = state.filter === 'graded';
  const events = rows(item.events).filter(event =>
    event && (graded ? score(event.mark) !== null : [3, 4].includes(Number(event.status)))
  );
  if (!events.length) return empty(graded ? 'No graded lessons' : 'No absences recorded');
  const groups = new Map();
  for (const event of events) {
    const day = dateFrom(event.time || event.schedule?.date);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(event);
  }
  return panel([...groups.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([date, lessons]) =>
    `<div class="event-date">${date ? esc(dayLabel(date)) : 'Date not set'}</div>
    ${lessons.sort((a, b) => (finite(a.lesson_number ?? a.lesson_num) || 0) - (finite(b.lesson_number ?? b.lesson_num) || 0))
      .map(event => {
        const caption = [first(event.stream_name), attendance(event)].filter(Boolean).join(' · ');
        const mark = score(event.mark);
        return listRow(eventTitle(event), caption, '', pill(mark ?? '—', mark === null));
      }).join('')}`
  ).join(''));
}
function midtermScore(value) {
  if (!value || typeof value !== 'object' || 'mark' in value) return score(value);
  const marks = rows(value).map(record => score(record?.mark)).filter(mark => mark !== null);
  return marks.length ? marks.join(' / ') : null;
}
async function subject(update) {
  const id = state.subject;
  update(`${header('Subject grades', '', {back: true})}${loading('Loading subject…')}`);
  const {subjects} = await getGradebook();
  const item = subjects.find(entry => entry.id === id);
  if (!item) {
    update(`${header('Subject grades', '', {back: true})}${empty('Subject unavailable')}`);
    return;
  }
  const heading = header(item.name, '', {back: true, refresh: true});
  const absence = item.admit;
  const statList = `<div class="summary-grid subject-marks">${metric('Admission rating', score(item.rd))}
    ${metric('Midterm', midtermScore(item.rk))}${metric('Final exam', score(item.examSubject))}
    ${metric('Final grade', score(item.final_grade))}</div>`;
  const filters = `<div class="filters" aria-label="Filter lessons">${[['graded', 'Graded'], ['absent', 'Absences']]
    .map(([value, label]) => `<button class="filter" data-filter="${value}" aria-pressed="${state.filter === value}">${label}</button>`).join('')}</div>`;
  const excused = finite(absence?.absence_count_all) !== null && finite(absence?.absence_count_no_reason) !== null
    ? Number(absence.absence_count_all) - Number(absence.absence_count_no_reason) : null;
  const absentPercent = finite(absence?.allPercent);
  const summary = absence ? `<details class="panel breakdown"><summary>Attendance summary</summary><div class="panel-pad">${
    field('Total absences', finite(absence.absence_count_all)) + field('Excused absences', excused) +
    field('Unexcused absences', finite(absence.absence_count_no_reason)) +
    field('Absence rate', absentPercent === null ? null : `${absentPercent}%`) +
    field('Additional absences allowed', finite(absence.avaibale_count_all))}</div></details>` : '';
  update(heading + section('Marks', statList) + section('Lesson records', filters + subjectEvents(item)) + summary);
}
async function simple(update, route, path, makeBody, description = '') {
  const heading = header(titles[route], description, {back: state.stack.length > 0, refresh: true});
  update(`${heading}${loading(`Loading ${titles[route].toLowerCase()}…`)}`);
  const data = await get(path);
  update(heading + makeBody(data));
}
function more(update) {
  const profile = state.profile;
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Student account';
  const detail = [profile.depart, profile.studyYear ? `Year ${profile.studyYear}` : ''].filter(Boolean).join(' · ');
  const account = `<header class="student-banner profile-banner"><div><p>Student account</p>
    <h1>${esc(name)}</h1><span>${esc(detail || 'New Uzbekistan University')}</span></div>
    <span class="avatar">${esc(initials())}</span></header>`;
  const menu = [
    ...(hasClassroom ? [['classroom', 'book', 'Google Classroom']] : []),
    ['transcript', 'file', 'Transcript'],
    ['requests', 'grade', 'Application forms'],
  ];
  const actions = panel(menu.map(([route, symbol, title]) => listRow(title, '', symbol, '', `data-go="${route}" data-push`)).join(''));
  const preferences = panel(listRow('Appearance', `${themeModes[appearance.mode]} · ${accentColors[appearance.accent]}`,
    'palette', '', 'data-go="appearance" data-push'));
  const demoTest = state.demo && (!bridge || hasAccounts) ? section('Sample data', panel(listRow('Attendance test', 'Test one scan with synthetic accounts',
    'scan', '', 'data-go="attendanceDemo" data-push'))) : '';
  update(account + section('Student services', actions) + section('Preferences', preferences) + demoTest + section('Account',
    panel((hasAccounts && !state.demo ? listRow('Saved accounts', '', 'person', '', 'data-go="accounts" data-push') : '') +
      listRow(state.demo ? 'Sign in to HeRo' : 'Sign out', '', 'logout', '', 'data-signout'))));
}

async function accounts(update) {
  const heading = header('Saved accounts', '', {back: true});
  update(heading + loading('Loading saved accounts…'));
  let saved;
  try {
    saved = await native('listAccounts');
  } catch (error) {
    update(heading + empty('Couldn’t load saved accounts', error.message,
      '<button class="link-button" data-reload-accounts>Try again</button>'));
    return;
  }
  const disabled = accountBusy ? ' disabled' : '';
  const rows = saved.map(account => {
    const id = esc(account.id);
    const title = esc(account.name || account.email);
    const expiry = account.expiresAt ? new Date(account.expiresAt) : null;
    const tokenStatus = expiry
      ? `${expiry.getTime() <= Date.now() ? 'Token expired' : 'Token expires'} ${expiry.toLocaleString()}`
      : 'Token expiry unavailable';
    return `<div class="panel panel-pad account-entry">
      <h3>${title}${account.active ? ' · Active' : ''}</h3>
      ${account.name ? `<p class="meta">${esc(account.email)}</p>` : ''}
      <p class="meta">${esc(tokenStatus)}</p>
      <div class="account-actions">
        ${account.active ? '' : `<button class="primary" data-use-account="${id}"${disabled}>Use account</button>`}
        <button class="secondary" data-refresh-account="${id}"${disabled}>Refresh token</button>
        <button class="link-button" data-remove-account="${id}"${disabled}>Remove</button>
      </div>
    </div>`;
  }).join('');
  const refreshAll = saved.length ? `<button class="primary" data-refresh-all${disabled}>Update all tokens</button>` : '';
  update(heading + `<div class="stack">${refreshAll}${rows || empty('No saved accounts')}</div>` +
    section('Add an account', panel(`
      <p class="meta">Campus Desk uses your saved HeRo credentials to renew tokens daily in the background.</p>
      <form id="save-account-form">
        <label class="field"><span class="select-label">Email</span><input name="email" type="email" autocomplete="username" required></label>
        <label class="field"><span class="select-label">Password</span><input name="password" type="password" autocomplete="current-password" required></label>
        <button class="primary" type="submit"${disabled}>Save account</button>
      </form>`, true)));
}

function showLoginAccounts() {
  loginAccountsOpen = true;
  const revision = ++renderRevision;
  accounts(html => {
    if (loginAccountsOpen && revision === renderRevision) loginScreen.innerHTML = html;
  });
}

function reloadAccounts() {
  if (loginAccountsOpen) showLoginAccounts();
  else if (state.profile && state.route === 'accounts') render();
}

async function changeAccount(method, button, label, message, ...values) {
  if (accountBusy) return;
  accountBusy = true;
  const controls = (loginAccountsOpen ? loginScreen : content).querySelectorAll(
    '#save-account-form button, [data-use-account], [data-refresh-all], [data-refresh-account], [data-remove-account]');
  controls.forEach(control => { control.disabled = true; });
  button.textContent = label;
  try {
    let result;
    if (method === 'refreshAll') {
      const saved = await native('listAccounts');
      let successes = 0;
      for (const account of saved) {
        try {
          await native('refreshAccount', account.id);
          addActivity('Token refresh', account.name || account.email, true);
          successes++;
        } catch (error) {
          addActivity('Token refresh', account.name || account.email, false, error.message);
        }
      }
      message = `${successes} refreshed · ${saved.length - successes} failed`;
    } else {
      result = await native(method, ...values);
    }
    if (method === 'useAccount') showApp(result);
    if (method === 'removeAccount' && result) showLogin();
    if (message) toast(message);
  } catch (error) {
    toast(error.message);
  } finally {
    accountBusy = false;
    reloadAccounts();
  }
}

document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id !== 'save-account-form') return;
  event.preventDefault();
  if (accountBusy) return;
  const password = form.elements.password.value;
  form.elements.password.value = '';
  changeAccount('saveAccount', event.submitter || form.querySelector('button'), 'Saving…', 'Account saved.',
    form.elements.email.value.trim(), password);
});

function appearanceOptions(scope) {
  const themeRows = Object.entries(themeModes).map(([value, label]) => {
    const description = value === 'system' ? '<small>Follows your device settings</small>' : '';
    return `<label class="row appearance-choice"><input type="radio" name="${scope}-mode" data-appearance="mode"
      value="${value}" ${appearance.mode === value ? 'checked' : ''}>
      <span class="row-text"><strong>${label}</strong>${description}</span></label>`;
  }).join('');
  const colorRows = Object.entries(accentColors).map(([value, label]) =>
    `<label class="row appearance-choice"><input type="radio" name="${scope}-accent" data-appearance="accent"
      value="${value}" ${appearance.accent === value ? 'checked' : ''}>
      <span class="swatch" data-swatch="${value}" aria-hidden="true"></span>
      <span class="row-text"><strong>${label}</strong></span></label>`
  ).join('');
  return `<div class="appearance-options"><section><h2 id="${scope}-theme">Theme</h2>
    <div class="panel list" role="radiogroup" aria-labelledby="${scope}-theme">${themeRows}</div></section>
    <section><h2 id="${scope}-accent">Accent color</h2>
    <div class="panel list" role="radiogroup" aria-labelledby="${scope}-accent">${colorRows}</div></section></div>`;
}
function appearancePage(update) {
  update(header('Appearance', '', {back: true}) + appearanceOptions('settings'));
}
function courseList(data) {
  const list = rows(data);
  return (list.length ? panel(list.map(item => listRow(
    first(item.name, item.title, item.landing?.name) || 'Course',
    first(item.short_description, item.category?.name), 'play'
  )).join('')) : empty('No online courses enrolled', 'Use Gradebook to see your university subjects.')) +
    section('Course catalog', official('Browse courses in HeRo', 'courses'));
}
function courses(update) {
  return simple(update, 'courses', '/landing/my-landing', courseList);
}
function assignments(update) {
  const page = state.homeworkPage;
  return simple(update, 'assignments', `/homework/list?page=${page}&limit=10`, data => {
    const list = rows(data?.data);
    const total = finite(data?.count_pages) || 1;
    const body = list.length ? panel(list.map(item => {
      const due = dateFrom(item.date_off);
      const id = numericId(item.homework_working_id);
      const metadata = [first(item.subject?.name, item.subject), due ? `Due ${dayLabel(due, {month: 'short', day: 'numeric'})}` : ''];
      const status = first(item.status_name);
      return listRow(first(item.theme_name) || 'Assignment', metadata.filter(Boolean).join(' · '), 'book',
        status ? pill(status) : '', id ? `data-assignment="${id}"` : '');
    }).join('')) : empty('No homework found');
    if (total <= 1) return body;
    return `${body}<div class="pager"><button class="secondary" data-homework-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Previous</button>
      <span class="meta">Page ${page} of ${total}</span><button class="secondary" data-homework-page="${page + 1}" ${page >= total ? 'disabled' : ''}>Next</button></div>`;
  });
}
async function assignment(update) {
  const heading = header('Assignment', '', {back: true});
  const id = state.homeworkId;
  if (!numericId(id)) { update(heading + empty('Assignment unavailable')); return; }
  update(heading + loading('Loading assignment…'));
  const data = await get(`/homework/info?homework_working_id=${id}`);
  const record = data?.homework_learner || data?.homework || data || {};
  const title = first(record.theme_name, data?.homework?.theme_name, record.name, state.homeworkTitle) || 'Assignment';
  const description = first(record.theme_description, data?.homework?.theme_description, record.description);
  update(header(title, '', {back: true}) +
    (description ? panel(`<p class="detail-copy">${esc(description)}</p>`, true) : empty('No description available')) +
    section('Assignment actions', official('Open homework in HeRo', 'homework')));
}
function transcript(update) {
  return simple(update, 'transcript', '/transcript/learner', data => {
    const record = data?.transcript;
    if (!record) return empty('Transcript unavailable');
    return `<div class="summary-grid">${metric('GPA', first(record.gpa) || null)}
      ${metric('ECTS earned', first(record.ects) || null)}${metric('Total ECTS', first(record.ects_all) || null)}</div>
      ${section('Academic record', panel(listRow('Gradebook', 'View results by semester', 'grade', '', 'data-go="grades" data-push')))}
      ${section('Official transcript', official('View complete transcript in HeRo', 'transcript'))}`;
  }, 'Your academic record at a glance.');
}
async function requests(update) {
  const heading = header('Application forms', 'Requests and available student services.', {back: state.stack.length > 0, refresh: true});
  update(heading + loading('Loading student services…'));
  const [history, catalog] = await Promise.allSettled([get('/learner-request/list-request'), get('/learner-service/list')]);
  const own = history.status === 'fulfilled' ? rows(history.value?.result) : [];
  const catalogItems = catalog.status === 'fulfilled' ? rows(catalog.value) : [];
  const historyPane = history.status === 'rejected' ? empty('Couldn’t load requests', history.reason.message) :
    own.length ? panel(own.map(item => listRow(first(item.name, item.learnerService?.name, item.title, item.type_name) || 'Request',
      first(item.status_name, item.status?.name), 'file')).join('')) : empty('No requests submitted');
  const servicePane = catalog.status === 'rejected' ? empty('Couldn’t load services', catalog.reason.message) :
    catalogItems.length ? panel(catalogItems.map(item => listRow(first(item.name) || 'Service', first(item.description).slice(0, 240), 'grade')).join('')) :
      empty('No services available');
  update(heading + official('Manage applications in HeRo', 'requests') + section('Your requests', historyPane) +
    section('Available services', servicePane));
}
function news(update) {
  return simple(update, 'news', '/blog/list?category_url%5B%5D=news&sort_field=publication&limit=10', data => {
    const list = rows(data?.result);
    const body = list.length ? panel(list.map(item => {
      const date = dateFrom(item.publication);
      const translated = rows(item.translations).find(entry => entry.language === 'en' || entry.lang === 'en');
      return listRow(first(item.name, translated?.name, item.meta_title) || 'University news',
        [date ? dayLabel(date, {month: 'short', day: 'numeric'}) : '', first(item.small, translated?.small, item.meta_description)].filter(Boolean).join(' · '), 'news');
    }).join('')) : empty('No recent news');
    return body + section('More university news', official('Open news in HeRo', 'news'));
  });
}
function noticeList(data) {
  const list = rows(data?.result ?? data);
  return list.length ? panel(list.map(item => {
    const title = first(item.title, item.name, item.notification?.title, item.subject) || 'HeRo notification';
    const message = first(item.message, item.description, item.text, item.notification?.message);
    return listRow(title, message, 'bell');
  }).join('')) : empty('You’re all caught up');
}
function notifications(update) {
  return simple(update, 'notifications', '/notification/list', noticeList);
}
function help(update) {
  update(header('Help', '', {back: true}) +
    section('HeRo account', panel('<p class="detail-copy">Use your university HeRo account. If HeRo asks for additional verification, complete it on the official sign-in page.</p>', true)) +
    section('Support', `<div class="stack">${official('Open HeRo sign-in', 'login')}${official('Contact HeRo support', 'support')}</div>`));
}
function adviser(update) {
  update(header('My adviser', '', {back: true}) +
    empty('View your adviser in HeRo', 'Open the official app and choose My Adviser from its menu.') +
    section('HeRo Study Space', official('Open HeRo app', 'app')));
}
function scan(update) {
  const result = state.attendance;
  const receipt = result?.entries
    ? `<div class="attendance-receipt" role="status"><h3>Attendance results</h3><p>${esc(result.summary)}</p><ul>${result.entries.map(entry => {
      const details = entry.accepted
        ? ['Check-in accepted', entry.subject, displayTime(entry.time)].filter(Boolean).join(' · ')
        : entry.error || 'HeRo did not confirm attendance.';
      return `<li><div><strong>${esc(entry.name)}</strong><small>${esc(details)}</small></div>
        <span class="outcome ${entry.accepted ? 'accepted' : 'failed'}">${entry.accepted ? 'Success' : 'Failed'}</span></li>`;
    }).join('')}</ul></div>`
    : result?.error ? `<div role="alert"><h3>Check-in unconfirmed</h3><p>${esc(result.error)}</p></div>` : '';
  const checkIn = result?.pending ? loading('Waiting for attendance check-in…') :
    `${receipt}<p>${state.demo ? 'Sign in to HeRo to submit attendance.' : 'Scan the attendance QR code shown in class.'}</p>
    ${!state.demo && hasAccounts ? '<p class="meta">One scan submits attendance for your signed-in and saved accounts.</p>' : ''}
    ${state.demo ? '<button class="primary" data-signout>Sign in to HeRo</button>' :
      '<button class="primary" data-attendance>Scan attendance QR</button>'}`;
  const savedAccounts = hasAccounts && !state.demo
    ? panel(listRow('Saved accounts', '', 'person', '', 'data-go="accounts" data-push'))
    : '';
  update(header('Class attendance') + `<div class="stack"><section class="panel scan-card">
    <span class="scan-icon">${icon('scan')}</span>${checkIn}</section>${savedAccounts}</div>`);
}
async function checkInWithScanner() {
  if (accountBusy) {
    toast('Wait for the saved account action to finish.');
    return;
  }
  if (state.attendance?.pending) return;
  const session = sessionRevision;
  state.attendance = {pending: true};
  render();
  try {
    const result = await native('scanAttendance');
    if (session !== sessionRevision) return;
    state.attendance = null;
    if (result) {
      const succeeded = result.filter(entry => entry.accepted === true).length;
      const summary = `${succeeded} succeeded · ${result.length - succeeded} failed`;
      state.attendance = {entries: result, summary};
      for (const entry of result) {
        addActivity('Attendance', entry.name, entry.accepted === true, entry.error || entry.subject || '');
      }
      if (succeeded) {
        for (const path of new Set([...cache.keys(), ...reads.keys()])) {
          if (path.startsWith('/gradebook/subject?') || path.startsWith('/gradebook/gradebook-data?')) {
            cache.delete(path);
            reads.delete(path);
          }
        }
      }
      toast(`Attendance: ${summary}`);
    }
  } catch (error) {
    if (session !== sessionRevision) return;
    addActivity('Attendance', '', false, error.message);
    if (error.status === 401) {
      showLogin(error.message);
      return;
    }
    state.attendance = {error: error.status === 0 ? 'Could not confirm with HeRo. Check your attendance in HeRo.' : error.message};
  }
  if (state.route === 'scan') render();
}
function attendanceDemo(update) {
  if (!state.demo) {
    update(header('Attendance test', '', {back: true}) + empty('Available in sample data mode'));
    return;
  }
  const test = state.attendanceDemo;
  const accounts = test.accounts.map((name, index) =>
    `<label class="row checkbox"><input type="checkbox" data-test-account="${index}" ${test.selected.has(index) ? 'checked' : ''}>
      <span class="row-text"><strong>${esc(name)}</strong></span></label>`
  ).join('');
  const actions = `<div class="stack">
    ${bridge ? '<button class="primary" data-test-camera>Scan demo QR</button>' : ''}
    <button class="secondary" data-test-simulate>Simulate one scan</button>
  </div>`;
  const results = test.results.length
    ? section('Last simulated scan', panel(test.results.map(name => listRow(name, 'Simulated acceptance')).join('')))
    : '';
  update(header('Attendance test', 'Synthetic accounts and on-device results.', {back: true}) +
    section('Test accounts', panel(accounts) + '<button class="link-button" data-test-add>Add test account</button>') +
    section('Test scan', (test.error ? `<p class="message-error" role="alert">${esc(test.error)}</p>` : '') + actions) + results);
}

function finishAttendanceDemo(value) {
  if (!state.demo || state.route !== 'attendanceDemo') return;
  const test = state.attendanceDemo;
  test.results = [];
  if (value !== Demo.attendanceQr) {
    test.error = 'Use the Campus Desk demo QR.';
  } else if (test.selected.size === 0) {
    test.error = 'Select at least one test account.';
  } else {
    test.error = '';
    test.results = test.accounts.filter((_, index) => test.selected.has(index));
  }
  render();
}

window.scanResult = value => {
  if (state.profile && state.demo && state.route === 'attendanceDemo') finishAttendanceDemo(value);
};

const pages = {classroom, logs, today, schedule, grades, subject, more, scan, accounts, courses, assignments, assignment, transcript, requests, news, notifications, adviser, help, appearance: appearancePage, attendanceDemo};
document.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  const d = button.dataset;
  if ('today' in d) {
    state.day = campusToday();
    state.month = null;
    if (d.go) go(d.go);
    else render();
  } else if (d.dashboard) {
    if (state.dashboardView !== d.dashboard) {
      state.dashboardView = d.dashboard;
      render();
    }
  } else if (d.go) {
    if (d.go === 'classroom') state.classroomView = d.classroomOpen || 'due';
    go(d.go, 'push' in d);
  } else if (d.classroomView) { state.classroomView = d.classroomView; render(); }
  else if (d.classroomLink) bridge?.openClassroom(d.classroomLink);
  else if ('classroomConnect' in d || 'classroomDisconnect' in d) {
    if (state.demo) return;
    button.disabled = true;
    try {
      await native('classroomConnect' in d ? 'classroomConnect' : 'classroomDisconnect');
    } catch (error) {
      toast(error.message);
    }
    classroomCache = null;
    render();
  }
  else if ('back' in d) window.handleBack();
  else if ('retry' in d) { clearReads(); render(); }
  else if (d.day) { state.day = d.day; state.month = `${d.day.slice(0, 7)}-01`; render(); }
  else if (d.month) {
    const month = state.month || `${state.day.slice(0, 7)}-01`;
    const time = utcDate(month);
    time.setUTCMonth(time.getUTCMonth() + Number(d.month));
    state.month = dayKey(time);
    state.day = state.month;
    render();
  } else if (d.subject) {
    state.subject = d.subject;
    state.filter = 'graded';
    go('subject', true);
  } else if (d.filter) { state.filter = d.filter; render(); }
  else if (d.homeworkPage) { state.homeworkPage = Math.max(1, Number(d.homeworkPage)); render(true); }
  else if (d.assignment) {
    state.homeworkId = d.assignment;
    state.homeworkTitle = button.querySelector('strong')?.textContent || '';
    go('assignment', true);
  } else if (d.official) openOfficial(d.official);
  else if ('attendance' in d) await checkInWithScanner();
  else if ('loginAccounts' in d) showLoginAccounts();
  else if ('reloadAccounts' in d) reloadAccounts();
  else if (d.useAccount) await changeAccount('useAccount', button, 'Switching…', '', d.useAccount);
  else if ('refreshAll' in d) await changeAccount('refreshAll', button, 'Updating tokens…', '');
  else if (d.refreshAccount) await changeAccount('refreshAccount', button, 'Refreshing…', 'Token refreshed.', d.refreshAccount);
  else if (d.removeAccount) await changeAccount('removeAccount', button, 'Removing…', 'Account removed.', d.removeAccount);
  else if (state.demo && state.route === 'attendanceDemo') {
    if ('testAdd' in d) {
      const test = state.attendanceDemo;
      test.selected.add(test.accounts.length);
      test.accounts.push('Test student ' + (test.accounts.length + 1));
      test.error = '';
      render();
    } else if ('testSimulate' in d) {
      finishAttendanceDemo(Demo.attendanceQr);
    } else if ('testCamera' in d && bridge) {
      if (state.attendanceDemo.selected.size) bridge.scan();
      else finishAttendanceDemo(Demo.attendanceQr);
    }
  }
  else if ('demo' in d) showApp(Demo.profile, true);
  else if (d.loginMode) showLogin('', d.loginMode === 'token');
  else if ('signout' in d) {
    if (accountBusy) return;
    button.disabled = true;
    try {
      if (!state.demo) await native('signOut');
      showLogin();
    } catch (error) {
      button.disabled = false;
      toast(error.message);
    }
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.profile && state.route === 'today' && renderedToday !== campusToday()) render();
});
document.addEventListener('change', event => {
  const input = event.target;
  if (state.demo && state.route === 'attendanceDemo' && 'testAccount' in input.dataset) {
    const index = Number(input.dataset.testAccount);
    const selected = state.attendanceDemo.selected;
    if (input.checked) selected.add(index);
    else selected.delete(index);
  } else if (input.dataset.appearance && input.checked) {
    setAppearance(input.dataset.appearance, input.value);
  } else if (input.id === 'semester' && numericId(input.value)) {
    state.semester = input.value;
    render();
  }
});

async function start() {
  if (!bridge) {
    showApp(Demo.profile, true);
    return;
  }
  if (!bridge.hasSession()) {
    showLogin();
    return;
  }
  loginScreen.hidden = false;
  loginScreen.innerHTML = loading('Connecting to HeRo…');
  try {
    showApp(await get('/users/current'));
  } catch (error) {
    showLogin(error.message);
  }
}
initializeAppearance();
start();
