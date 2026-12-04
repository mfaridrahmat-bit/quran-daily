'use strict';

const API = 'https://api.alquran.cloud/v1';
const TOTAL_AYAHS = 6236;
// 6236 = 4 × 1559 (prime). Any odd multiplier that is not a multiple of 1559
// gives a permutation, so no verse repeats for 6236 consecutive days (~17 years).
const STEP = 2459;
const OFFSET = 1000;
const AUDIO_EDITION = 'ar.alafasy';
const ARABIC_EDITION = 'quran-uthmani';
const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const RTL_EDITIONS = new Set(['ur.jalandhry']);

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  },
};

const $ = (id) => document.getElementById(id);
const el = {
  card: $('card'), ref: $('ref'), arabic: $('arabic'), translation: $('translation'),
  meta: $('meta'), status: $('status'), dateLabel: $('dateLabel'), todayBtn: $('todayBtn'),
  prevDay: $('prevDay'), nextDay: $('nextDay'), playBtn: $('playBtn'),
  bookmarkBtn: $('bookmarkBtn'), shareBtn: $('shareBtn'), readBtn: $('readBtn'),
  translationSelect: $('translationSelect'), savedList: $('savedList'),
  savedEmpty: $('savedEmpty'), streakCount: $('streakCount'), audio: $('audio'),
};

// ---- Dates -----------------------------------------------------------------
function dayIndexFor(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}
function todayIndex() { return dayIndexFor(new Date()); }
function dateFromIndex(i) {
  const d = new Date(i * 86400000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
function ayahForDay(i) {
  return (((i * STEP + OFFSET) % TOTAL_AYAHS) + TOTAL_AYAHS) % TOTAL_AYAHS + 1;
}

// ---- State -----------------------------------------------------------------
const state = {
  day: todayIndex(),
  ayah: null,          // set when viewing a saved verse instead of a day's verse
  current: null,       // last loaded verse
  translation: store.get('translation', 'ms.basmeih'),
  bookmarks: store.get('bookmarks', []),
  readDays: store.get('readDays', []),
  requestId: 0,
};

// ---- Data ------------------------------------------------------------------
async function fetchVerse(n, translation) {
  const key = `ayah:${n}:${translation}`;
  const cached = store.get(key, null);
  if (cached) return cached;

  const editions = [ARABIC_EDITION, translation, AUDIO_EDITION].join(',');
  const res = await fetch(`${API}/ayah/${n}/editions/${editions}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.code !== 200 || !Array.isArray(json.data)) throw new Error('Unexpected response');

  const byId = Object.fromEntries(json.data.map((d) => [d.edition.identifier, d]));
  const ar = byId[ARABIC_EDITION];
  const tr = byId[translation];
  const au = byId[AUDIO_EDITION];
  let arabic = ar.text.replace(/^﻿/, '');
  if (ar.numberInSurah === 1 && ar.surah.number !== 1 && arabic.startsWith(BISMILLAH)) {
    arabic = arabic.slice(BISMILLAH.length).trim();
  }
  const verse = {
    number: n,
    arabic,
    translation: tr ? tr.text : '',
    translationName: tr ? tr.edition.englishName : '',
    audio: au ? au.audio : null,
    surahNumber: ar.surah.number,
    surahName: ar.surah.englishName,
    surahMeaning: ar.surah.englishNameTranslation,
    surahArabic: ar.surah.name,
    numberInSurah: ar.numberInSurah,
    juz: ar.juz,
  };
  store.set(key, verse);
  return verse;
}

// ---- Rendering -------------------------------------------------------------
function formatDate(i) {
  return dateFromIndex(i).toLocaleDateString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}

function renderNav() {
  const today = todayIndex();
  if (state.ayah) {
    el.dateLabel.textContent = 'Saved verse';
    el.todayBtn.hidden = false;
    el.prevDay.disabled = true;
    el.nextDay.disabled = true;
  } else {
    el.dateLabel.textContent = state.day === today ? `Today · ${formatDate(state.day)}` : formatDate(state.day);
    el.todayBtn.hidden = state.day === today;
    el.prevDay.disabled = false;
    el.nextDay.disabled = state.day >= today;
  }
  const isTodayView = !state.ayah && state.day === today;
  const doneToday = state.readDays.includes(today);
  el.readBtn.hidden = !isTodayView;
  el.readBtn.disabled = doneToday;
  el.readBtn.textContent = doneToday ? '✓ Read today' : 'Mark today as read';
}

function renderVerse(v) {
  el.status.hidden = true;
  el.ref.textContent = `${v.surahName} (${v.surahMeaning}) · ${v.surahNumber}:${v.numberInSurah}`;
  el.arabic.textContent = v.arabic;
  el.translation.textContent = v.translation;
  el.translation.dir = RTL_EDITIONS.has(state.translation) ? 'rtl' : 'ltr';
  el.meta.textContent = `${v.surahArabic} · Juz ${v.juz} · ${v.translationName}`;
  el.playBtn.disabled = !v.audio;
  renderBookmarkBtn();
}

function renderBookmarkBtn() {
  const saved = state.current && state.bookmarks.some((b) => b.number === state.current.number);
  el.bookmarkBtn.setAttribute('aria-pressed', String(!!saved));
  el.bookmarkBtn.textContent = saved ? '★ Saved' : '☆ Save';
}

function renderSaved() {
  el.savedList.replaceChildren();
  el.savedEmpty.hidden = state.bookmarks.length > 0;
  for (const b of state.bookmarks) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.textContent = `${b.surahName} ${b.ref}`;
    const small = document.createElement('small');
    small.textContent = b.snippet;
    btn.append(small);
    btn.addEventListener('click', () => {
      state.ayah = b.number;
      load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    li.append(btn);
    el.savedList.append(li);
  }
}

function currentStreak() {
  const days = new Set(state.readDays);
  let d = todayIndex();
  if (!days.has(d)) d -= 1; // today not read yet doesn't break the streak
  let count = 0;
  while (days.has(d)) { count++; d--; }
  return count;
}
function renderStreak() { el.streakCount.textContent = currentStreak(); }

// ---- Loading ---------------------------------------------------------------
async function load() {
  stopAudio();
  renderNav();
  const n = state.ayah || ayahForDay(state.day);
  const id = ++state.requestId;
  el.card.classList.add('loading');
  try {
    const v = await fetchVerse(n, state.translation);
    if (id !== state.requestId) return;
    state.current = v;
    renderVerse(v);
  } catch (err) {
    if (id !== state.requestId) return;
    state.current = null;
    el.ref.textContent = '';
    el.arabic.textContent = '';
    el.translation.textContent = '';
    el.meta.textContent = '';
    el.status.hidden = false;
    el.status.className = 'status error';
    el.status.textContent = navigator.onLine === false
      ? 'You are offline and this verse has not been saved on this device yet.'
      : 'Could not load the verse. Please try again.';
    console.error(err);
  } finally {
    if (id === state.requestId) el.card.classList.remove('loading');
  }
}

// ---- Audio -----------------------------------------------------------------
function stopAudio() {
  el.audio.pause();
  el.playBtn.textContent = '▶ Listen';
}
el.playBtn.addEventListener('click', () => {
  if (!state.current || !state.current.audio) return;
  if (!el.audio.paused) { stopAudio(); return; }
  if (el.audio.src !== state.current.audio) el.audio.src = state.current.audio;
  el.audio.play().then(() => { el.playBtn.textContent = '❚❚ Pause'; })
    .catch(() => { el.playBtn.textContent = '▶ Listen'; });
});
el.audio.addEventListener('ended', stopAudio);

// ---- Actions ---------------------------------------------------------------
el.prevDay.addEventListener('click', () => { state.day -= 1; load(); });
el.nextDay.addEventListener('click', () => {
  if (state.day < todayIndex()) { state.day += 1; load(); }
});
el.todayBtn.addEventListener('click', () => { state.ayah = null; state.day = todayIndex(); load(); });

el.translationSelect.value = state.translation;
el.translationSelect.addEventListener('change', () => {
  state.translation = el.translationSelect.value;
  store.set('translation', state.translation);
  load();
});

el.bookmarkBtn.addEventListener('click', () => {
  const v = state.current;
  if (!v) return;
  const i = state.bookmarks.findIndex((b) => b.number === v.number);
  if (i >= 0) state.bookmarks.splice(i, 1);
  else {
    const snippet = v.translation.length > 90 ? `${v.translation.slice(0, 90)}…` : v.translation;
    state.bookmarks.unshift({ number: v.number, surahName: v.surahName, ref: `${v.surahNumber}:${v.numberInSurah}`, snippet });
  }
  store.set('bookmarks', state.bookmarks);
  renderBookmarkBtn();
  renderSaved();
});

el.shareBtn.addEventListener('click', async () => {
  const v = state.current;
  if (!v) return;
  const text = `${v.arabic}\n\n"${v.translation}"\n— Quran ${v.surahNumber}:${v.numberInSurah} (${v.surahName})`;
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    el.shareBtn.textContent = 'Copied ✓';
    setTimeout(() => { el.shareBtn.textContent = 'Share'; }, 1500);
  } catch { /* user cancelled or clipboard blocked */ }
});

el.readBtn.addEventListener('click', () => {
  const t = todayIndex();
  if (!state.readDays.includes(t)) {
    state.readDays.push(t);
    state.readDays = state.readDays.slice(-400);
    store.set('readDays', state.readDays);
  }
  renderNav();
  renderStreak();
});

// Roll over to the new day if the app is left open past midnight.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = todayIndex();
  if (!state.ayah && state.day === t - 1 && state.current) { state.day = t; load(); }
  else { renderNav(); renderStreak(); }
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

renderSaved();
renderStreak();
load();
