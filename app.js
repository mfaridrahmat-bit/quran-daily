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
const TAFSIR_API = 'https://api.quran.com/api/v4/tafsirs';
const TAFSIR_ID = 169; // Ibn Kathir (Abridged), English
const TAFSIR_CACHE_VER = 2;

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
  tafsirBox: $('tafsirBox'), tafsirBody: $('tafsirBody'), tafsirScope: $('tafsirScope'),
  tafsirStatus: $('tafsirStatus'), tafsirSub: $('tafsirSub'), tafsirNote: $('tafsirNote'),
  tafsirLangBtn: $('tafsirLangBtn'),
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

// Ibn Kathir explains verses in groups; the API returns the whole group's text
// plus the list of verse keys it covers. The HTML is reduced to plain paragraphs
// and headings so nothing from the response is injected as markup.
async function fetchTafsir(surah, ayah) {
  const key = `tafsir:${TAFSIR_ID}:v${TAFSIR_CACHE_VER}:${surah}:${ayah}`;
  const cached = store.get(key, null);
  if (cached) return cached;

  const res = await fetch(`${TAFSIR_API}/${TAFSIR_ID}/by_ayah/${surah}:${ayah}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const t = json && json.tafsir;
  if (!t || typeof t.text !== 'string') throw new Error('Unexpected response');

  const doc = new DOMParser().parseFromString(t.text, 'text/html');
  const blocks = [];
  const sel = 'h1, h2, h3, h4, p, .arabic';
  for (const node of doc.body.querySelectorAll(sel)) {
    if (node.parentElement && node.parentElement.closest(sel)) continue; // nested; parent covers it
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const kind = node.classList.contains('arabic') ? 'ar' : /^H\d$/.test(node.tagName) ? 'h' : 'p';
    blocks.push({ kind, text });
  }
  if (!blocks.length) {
    const text = doc.body.textContent.replace(/\s+/g, ' ').trim();
    if (text) blocks.push({ kind: 'p', text });
  }
  const verses = Object.keys(t.verses || {});
  const tafsir = { blocks, verses };
  store.set(key, tafsir);
  return tafsir;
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
  if (tafsirFor !== v.number) resetTafsir();
  loadTafsir();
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

// ---- Tafsir ----------------------------------------------------------------
// The English tafsir comes from the Quran.com API. For days that have one, an
// AI-made Malay translation is published in tafsir-ms/ in this repo; it is shown
// first, with a switch back to the English original.
let tafsirFor = null;   // verse number whose tafsir is currently shown or loading
let tafsirData = null;  // { ms, en, verses } for that verse
let tafsirLang = store.get('tafsirLang', 'ms');

async function fetchTafsirMs(surah, ayah) {
  try {
    const res = await fetch(`tafsir-ms/${surah}_${ayah}.json`);
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json.blocks) && json.blocks.length ? json : null;
  } catch { return null; }
}

function resetTafsir() {
  tafsirFor = null;
  tafsirData = null;
  el.tafsirBody.replaceChildren();
  el.tafsirScope.hidden = true;
  el.tafsirStatus.hidden = true;
  el.tafsirNote.hidden = true;
  el.tafsirLangBtn.hidden = true;
  el.tafsirSub.textContent = 'English, abridged';
}

function scopeLabel(verses, ms) {
  if (!verses || verses.length < 2) return '';
  const [s1, a1] = verses[0].split(':');
  const a2 = verses[verses.length - 1].split(':')[1];
  return ms
    ? `Ibn Kathir mentafsir ayat-ayat ini bersama: ${s1}:${a1}–${a2}`
    : `Ibn Kathir explains these verses together: ${s1}:${a1}–${a2}`;
}

function renderTafsir() {
  const d = tafsirData;
  if (!d) return;
  const useMs = !!d.ms && (tafsirLang === 'ms' || !d.en);
  const blocks = useMs ? d.ms.blocks : (d.en ? d.en.blocks : []);
  el.tafsirSub.textContent = useMs ? 'Bahasa Melayu (terjemahan AI)' : 'English, abridged';
  el.tafsirNote.hidden = !useMs;
  el.tafsirLangBtn.hidden = !(d.ms && d.en);
  el.tafsirLangBtn.textContent = useMs ? 'Baca versi asal (English)' : 'Baca terjemahan Bahasa Melayu';
  const label = scopeLabel(d.verses, useMs);
  el.tafsirScope.textContent = label;
  el.tafsirScope.hidden = !label;
  el.tafsirBody.lang = useMs ? 'ms' : 'en';
  el.tafsirBody.replaceChildren(...blocks.map((b) => {
    const n = document.createElement(b.kind === 'h' ? 'h3' : 'p');
    if (b.kind === 'ar') { n.className = 'tafsir-ar'; n.lang = 'ar'; n.dir = 'rtl'; n.translate = false; }
    n.textContent = b.text;
    return n;
  }));
  el.tafsirBody.scrollTop = 0;
  el.tafsirStatus.hidden = blocks.length > 0;
  if (!blocks.length) {
    el.tafsirStatus.className = 'status';
    el.tafsirStatus.textContent = 'No tafsir is available for this verse.';
  }
}

async function loadTafsir() {
  const v = state.current;
  if (!v || !el.tafsirBox.open || tafsirFor === v.number) return;
  resetTafsir();
  tafsirFor = v.number;
  el.tafsirStatus.hidden = false;
  el.tafsirStatus.className = 'status';
  el.tafsirStatus.textContent = 'Loading tafsir…';
  const [ms, en] = await Promise.all([
    fetchTafsirMs(v.surahNumber, v.numberInSurah),
    fetchTafsir(v.surahNumber, v.numberInSurah).catch((err) => { console.error(err); return null; }),
  ]);
  if (tafsirFor !== v.number) return;
  if (!ms && !en) {
    tafsirFor = null; // allow retry on next open
    el.tafsirStatus.className = 'status error';
    el.tafsirStatus.textContent = navigator.onLine === false
      ? 'You are offline and this tafsir has not been saved on this device yet.'
      : 'Could not load the tafsir. Close and reopen to try again.';
    return;
  }
  tafsirData = { ms, en, verses: en ? en.verses : null };
  renderTafsir();
}
el.tafsirBox.addEventListener('toggle', loadTafsir);
el.tafsirLangBtn.addEventListener('click', () => {
  tafsirLang = tafsirLang === 'ms' ? 'en' : 'ms';
  store.set('tafsirLang', tafsirLang);
  renderTafsir();
});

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
    resetTafsir();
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
