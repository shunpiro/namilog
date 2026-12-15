/* ===== 【JavaScript】Nami Club（旧名：波ログ）の動き =====
   ① 選択肢  ② 便利な道具  ③ ログインとデータ保存（Supabase）  ④ 写真・動画
   ⑤ 記録フォーム  ⑥ 画面を描く  ⑦ うねりの絵  ⑧ AIコーチ（Gemini／いつものAI）
   ⑨ 設定画面（これまでの記録の取り込みもここ）  ⑩ 起動                          */
{

/* ① 選択肢 ― ここを書き換えると選択肢が変わります（いちばん簡単な改造ポイント） */
const OPT = {
  timeOfDay: ['早朝', '朝', '昼', '午後', '夕方'],
  stance: ['レギュラー', 'グーフィー'],
  weather: ['晴れ', '晴れ時々くもり', 'くもり', '雨'],
  sizeFt: ['<1 ft', '1–2 ft', '2–3 ft', '3–4 ft', '4–6 ft', '6+ ft'], // 波のサイズ（波の表面の高さ・体感）
  size: ['ひざ', 'もも', '腰', '腹', '胸', '肩', '頭', '頭オーバー'], // 旧形式（2026-11以前の記録の表示・取り込み用）
  swellDir: ['北', '北東', '東', '南東', '南', '南西', '西', '北西'],
  wind: ['オフショア', 'サイド', 'オンショア'],
  windStr: ['無風', '弱い', 'ふつう', '強い'],
  tide: ['干潮', '上げ', '満潮', '下げ'],
  waveType: ['A中心', 'B中心', 'AもBも'],
  feel: ['bigger', 'same', 'smaller'], // 沖の推定と比べた体感（表示名は i18n の _opt）
  falls: ['波が下を通過', 'パーリング', '立つのが遅れた', '立った後に減速', 'バランスを崩した', '波がすぐ潰れた', 'ワイプアウト', '人を避けた'],
};
const LEVEL = { // 1〜5の段階で保存するもの
  ach: ['まだまだ', '少し', '半分', 'ほぼ', 'できた！'],
  paddle: ['きつい', 'やや重い', 'ふつう', 'よく進む', '絶好調'],
  rate: ['★', '★★', '★★★', '★★★★', '★★★★★'],
};
const PRESET_THEMES = ['座ったまま方向転換', 'パドルで波をキャッチ', '波選び（A/B）', 'テイクオフのタイミング', '寝る位置', '立つ位置と体重', '立った後の加速', 'パーリングしない', '横に滑る'];
// 最初から入っているポイント：名前・エリア・座標（出典：OpenStreetMap。approx は近くの公園の位置＝おおよそ）
const SPOTS = [
  { name: 'Canoes', area: 'Waikīkī', lat: 21.2737, lng: -157.8277 },
  { name: "Queen's", area: 'Waikīkī', lat: 21.2726, lng: -157.8264 },
  { name: 'Populars', area: 'Waikīkī', lat: 21.2724, lng: -157.8327 },
  { name: 'Publics', area: 'Waikīkī', lat: 21.2678, lng: -157.8253 },
  { name: 'Ala Moana Bowls', area: 'Ala Moana', lat: 21.2804, lng: -157.8445 },
  { name: 'Kewalos', area: 'Kaka‘ako', lat: 21.2912, lng: -157.8576, approx: true },
  { name: 'Diamond Head', area: 'Diamond Head', lat: 21.2559, lng: -157.8049, approx: true },
];
const DEFAULT_MODEL = 'gemini-3.5-flash';

/* ② 便利な道具 */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const store = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} } };

/* 言語 ― 画面の文字は i18n.js の対応表から取り出す
   決め方：設定で選んだ言語 → なければ端末の言語 → 対応していなければ英語                */
const I18N = window.NAMILOG_I18N || { en: {} };
const lang = (() => {
  const saved = store.get('namilog-lang'); if (I18N[saved]) return saved;
  const prefs = (navigator.languages?.length ? navigator.languages : [navigator.language || '']).map(l => String(l).slice(0, 2).toLowerCase());
  return prefs.find(l => I18N[l]) || 'en';
})();
const TX = I18N[lang], EN = I18N.en || {};
const fill = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m); // {n} を数字などに置き換える
const t = (k, v) => fill(TX[k] ?? EN[k] ?? k, v);                 // 画面の文字
window.T = t;
const optL = v => TX._opt?.[v] ?? v;                               // 選択肢の表示名（保存は日本語のまま）
const lvL = (k, n) => (TX._level?.[k] || LEVEL[k])[n - 1];         // 1〜5段階の表示名
const fld = k => TX._field?.[k] ?? EN._field?.[k] ?? k;            // 記録の項目名
const pt = (k, v) => fill(TX._prompt?.[k] ?? EN._prompt?.[k] ?? '', v); // AIへの指示書の文
const DOW = TX._dow || ['日', '月', '火', '水', '木', '金', '土'];
const THEMES = TX._themes || PRESET_THEMES;
// 用意してあるテーマは、どの言語で選んでも同じテーマとして数え、表示は選んだ言語にする（自分で書いたテーマはそのまま）
const themeIdx = s => { const v = String(s || '').trim(); for (const L of [PRESET_THEMES, ...Object.values(I18N).map(x => x._themes).filter(Boolean)]) { const i = L.indexOf(v); if (i >= 0) return i; } return -1; };
const themeKey = s => { const i = themeIdx(s); return i >= 0 ? PRESET_THEMES[i] : s; }; // 数えるとき・比べるとき用
const themeL = s => { const i = themeIdx(s); return i >= 0 ? THEMES[i] : s; };            // 表示用
// ポイント名・ボード名の表示（保存は書いたまま）：まず丸ごとの言い換え（ワイキキ→Waikīkī）、なければ言葉ごとに置き換え（ロング→Long）
const nameL = s => { if (!s) return s || ''; const a = TX._alias?.[String(s).trim()]; if (a) return a; let r = String(s); for (const [from, to] of TX._words || []) r = r.split(from).join(to); return r; };
const fmtH = m => { const h = Math.floor(m / 60), r = m % 60; return h ? t(r ? 'hm' : 'h', { h, m: r }) : t('m', { m: r }); };
// 画面に最初からある文字を、選んだ言語に入れ替える（data-i18n＝文字、-ph＝入力欄の薄い例文、-aria＝読み上げ用の名前）
function applyI18n() {
  document.documentElement.lang = lang; document.title = t('app');
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  // 言語の切り替えボタン（ログイン画面と設定画面）。押したら覚えて、ページを読み込み直す
  const names = window.NAMILOG_LANG_NAMES || {};
  document.querySelectorAll('.langsw').forEach(el => {
    el.innerHTML = Object.keys(I18N).map(c => `<button type="button" data-lang="${c}" class="${c === lang ? 'on' : ''}">${esc(names[c] || c)}</button>`).join('');
  });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lang]'); if (!b || b.dataset.lang === lang) return;
  store.set('namilog-lang', b.dataset.lang); location.reload();
});
applyI18n();
const minutesBetween = (a, b) => { if (!a || !b) return null; const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); let d = (h2 * 60 + m2) - (h1 * 60 + m1); if (d < 0) d += 1440; return d; };
function setStatus(t, bad) { $('status').className = 'status' + (bad ? ' bad' : ''); $('status').innerHTML = '<i></i><span>' + esc(t) + '</span>'; }

/* アプリの「状態」 */
let sb = null, user = null, items = [], profile = {}, editing = null, confirmId = null;
let formMedia = [], origMedia = [], urlCache = {}, coachBusy = {}, coachErr = {}, openAdv = new Set(), pasteOpen = null;
let lastDeleted = null, toastT = 0, loaded = false;
let offline = false, formPos = null, formCond = null, condKey = ''; // offline：サーバーにつながらず端末の控えで表示中 // loaded：記録とプロフィールを読み込み終えたか

/* ③ ログインとデータ保存（Supabase）
   sessions テーブル：1回のセッション = 1行。中身は data（JSON）にまとめて入れる
   profile テーブル：自分のプロフィール 1行                                      */
async function loadAll() {
  const [s, p] = await Promise.all([
    sb.from('sessions').select('id,date,data,updated_at').order('date', { ascending: false }),
    sb.from('profile').select('data').maybeSingle(),
  ]);
  if (s.error) throw s.error;
  items = s.data.map(r => ({ id: r.id, ...r.data, date: r.date }));
  if (p.error) throw p.error; // プロフィールだけ読めなかったとき、空で上書きしないように止める
  profile = p.data?.data || {}; loaded = true; offline = false;
  mergeQueue(); cacheAll();
  await signMedia(items.flatMap(x => x.media || []));
}
async function saveRec(rec) {
  const { id, ...data } = rec;
  const row = { date: rec.date, data, updated_at: new Date().toISOString() };
  if (id) row.id = id;
  const { data: out, error } = await sb.from('sessions').upsert(row).select('id').single();
  if (error) throw error;
  const saved = { ...rec, id: out.id };
  const i = items.findIndex(x => x.id === saved.id);
  if (i >= 0) items[i] = saved; else items.push(saved);
  return saved;
}
async function deleteRec(id) {
  if (String(id).startsWith('q-')) { queue.set(queue.get().filter(x => x.id !== id)); items = items.filter(x => x.id !== id); return; } // 未送信なら端末から消すだけ
  const { error } = await sb.from('sessions').delete().eq('id', id);
  if (error) throw error;
  items = items.filter(x => x.id !== id);
}
/* ③-2 オフライン ― 電波がない・サーバーが止まっているときは端末に一時保存し、つながったらまとめて送る
   namilog-queue：未送信の記録 ／ namilog-cache：前に読み込んだ記録とプロフィールの控え（開けないときに表示する） */
const QKEY = 'namilog-queue', CKEY = 'namilog-cache';
const queue = { get: () => { try { return JSON.parse(store.get(QKEY) || '[]'); } catch (e) { return []; } }, set: q => store.set(QKEY, q.length ? JSON.stringify(q) : '') };
const isNetErr = e => /fetch|network|load failed|timeout|offline|internet/i.test(String(e?.message || e));
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, ng) => setTimeout(() => ng(new Error('timeout')), ms))]);
function mergeQueue() { for (const q of queue.get()) { const i = items.findIndex(x => x.id === q.id); if (i >= 0) items[i] = q; else items.push(q); } }
function cacheAll() { if (user) store.set(CKEY, JSON.stringify({ uid: user.id, email: user.email, items: items.filter(x => !x.pending), profile })); }
function readCache() { try { return JSON.parse(store.get(CKEY) || 'null'); } catch (e) { return null; } }
async function saveOrQueue(rec) { // まずサーバーへ。だめなら端末に置いておく
  if (!offline && navigator.onLine && !String(rec.id || '').startsWith('q-')) {
    try { return await saveRec(rec); } catch (e) { if (!isNetErr(e)) throw e; }
  }
  const q = { ...rec, id: rec.id || 'q-' + Date.now().toString(36), pending: true };
  queue.set([...queue.get().filter(x => x.id !== q.id), q]);
  const i = items.findIndex(x => x.id === q.id); if (i >= 0) items[i] = q; else items.push(q);
  return q;
}
let flushing = false;
async function flushQueue() { // 未送信をまとめて送る（条件がまだなら、ここで取得してから）
  if (flushing || offline || !navigator.onLine || !sb || !user || !queue.get().length) return;
  flushing = true; let n = 0;
  for (const q of queue.get()) {
    const { pending, ...r } = q; if (String(r.id).startsWith('q-')) delete r.id;
    if (!r.cond && r.pos) { try { r.cond = await fetchCond(r.pos.lat, r.pos.lng, r.date, r.start, r.end); } catch (e) {} }
    try { items = items.filter(x => x.id !== q.id); await saveRec(r); queue.set(queue.get().filter(x => x.id !== q.id)); n++; }
    catch (e) { items.push(q); break; }
  }
  flushing = false;
  if (n) { cacheAll(); render(); toast(t('flushed', { n })); }
}
addEventListener('online', () => { if (offline) location.reload(); else flushQueue(); });

async function saveProfile(p) {
  if (!loaded) throw new Error(t('notLoaded')); // 読み込む前に保存すると、元のプロフィールが消えてしまう
  const { error } = await sb.from('profile').upsert({ user_id: user.id, data: p });
  if (error) throw error;
  profile = p;
}

/* ④ 写真・動画 ― Storage の media フォルダに「自分のID/ファイル名」で保存 */
const BUCKET = 'media';
async function signMedia(list) {
  const need = list.map(m => m.path).filter(p => p && !urlCache[p]);
  if (!need.length) return;
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(need, 60 * 60 * 12);
  (data || []).forEach(d => { if (d.signedUrl) urlCache[d.path] = d.signedUrl; });
}
async function shrink(file) { // 写真を長辺1600pxのJPEGに縮める
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b), 'image/jpeg', 0.82));
  } catch (e) { return null; }
}
async function addFiles(files) {
  if (offline || !navigator.onLine) { toast(t('mediaOffline')); return; }
  for (const f of files) {
    const tmp = { path: 'up' + Math.random(), kind: 'up' }; formMedia.push(tmp); drawFormMedia();
    try {
      let blob = f, kind = 'image', ext = 'jpg';
      if (f.type.startsWith('image/')) { blob = await shrink(f) || f; }
      else if (f.type.startsWith('video/')) { kind = 'video'; ext = (f.name.split('.').pop() || 'mp4').toLowerCase(); if (f.size > 50 * 1024 * 1024) throw new Error('too_large'); }
      else throw new Error('type');
      const path = `${user.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || f.type || 'application/octet-stream' });
      if (error) throw error;
      Object.assign(tmp, { path, kind }); await signMedia([tmp]);
    } catch (e) {
      formMedia = formMedia.filter(x => x !== tmp);
      toast(e.message === 'too_large' ? t('tooLarge') : t('upFail', { e: e.message || 'error' }));
    }
    drawFormMedia();
  }
}
async function dropMedia(list) { const paths = list.map(m => m.path).filter(p => p && !p.startsWith('up')); if (paths.length) await sb.storage.from(BUCKET).remove(paths).catch(() => {}); }
function thumbHtml(m, removable) {
  if (m.kind === 'up') return `<div class="thumb up">${t('uploading')}</div>`;
  const u = esc(urlCache[m.path] || '');
  const inner = m.kind === 'video' ? `<video src="${u}#t=0.1" muted playsinline preload="metadata"></video><span class="play">▶</span>` : `<img src="${u}" alt="" loading="lazy">`;
  return `<button type="button" class="thumb" data-view="${esc(m.path)}" data-kind="${m.kind}" aria-label="${t('zoom')}">${inner}${removable ? `<span class="x" data-rm="${esc(m.path)}" role="button" aria-label="${t('remove')}">×</span>` : ''}</button>`;
}
function drawFormMedia() {
  $('formMedia').innerHTML = formMedia.map(m => thumbHtml(m, true)).join('') +
    `<label class="addm">${t('addMedia')}<input type="file" id="fileIn" accept="image/*,video/*" multiple></label>`;
}
$('formMedia').addEventListener('change', e => { if (e.target.id === 'fileIn' && e.target.files.length) addFiles([...e.target.files]); });
$('formMedia').addEventListener('click', e => {
  const rm = e.target.closest('[data-rm]');
  if (rm) { e.preventDefault(); e.stopPropagation(); formMedia = formMedia.filter(m => m.path !== rm.dataset.rm); drawFormMedia(); saveDraft(); return; }
  openViewer(e);
});
function openViewer(e) {
  const t = e.target.closest('[data-view]'); if (!t) return; e.preventDefault();
  const src = esc(urlCache[t.dataset.view] || '');
  $('lbBody').innerHTML = t.dataset.kind === 'video' ? `<video src="${src}" controls autoplay playsinline></video>` : `<img src="${src}" alt="">`;
  $('lb').classList.add('on');
}
const closeViewer = () => { $('lb').classList.remove('on'); $('lbBody').innerHTML = ''; };
$('lbClose').addEventListener('click', closeViewer);
$('lb').addEventListener('click', e => { if (e.target.id === 'lb') closeViewer(); });

/* ⑤ 記録フォーム ― チップを作り、開く・閉じる・下書き保存・保存する */
const form = $('form');
document.querySelectorAll('[data-chips]').forEach(el => {
  // 保存する値（value）は日本語や数字のまま。見える文字（span）だけ選んだ言語にする
  const k = el.dataset.chips, lv = LEVEL[k], arr = lv || OPT[k];
  const hint = v => TX._hint?.[v] ? `<small>${esc(TX._hint[v])}</small>` : ''; // 選択肢の目安（波サイズの体の高さなど）
  el.innerHTML = arr.map((v, i) => `<label><input type="radio" name="${k}" value="${lv ? i + 1 : esc(v)}"><span>${esc(lv ? lvL(k, i + 1) : optL(v))}${lv ? '' : hint(v)}</span></label>`).join('');
});
document.querySelectorAll('[data-multi]').forEach(el => {
  const k = el.dataset.multi;
  el.innerHTML = OPT[k].map(v => `<label><input type="checkbox" name="${k}" value="${esc(v)}"><span>${esc(optL(v))}</span></label>`).join('');
});
document.querySelectorAll('[data-step-for]').forEach(el => {
  const k = el.dataset.stepFor;
  el.innerHTML = `<button type="button" data-step="-1" data-k="${k}" aria-label="${t('minus')}">−</button><input type="number" name="${k}" min="0" max="200" inputmode="numeric"><button type="button" data-step="1" data-k="${k}" aria-label="${t('plus')}">＋</button>`;
});
$('themePresets').innerHTML = THEMES.map(v => `<button type="button" data-theme="${esc(v)}">${esc(v)}</button>`).join('');
$('themePresets').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (b) { form.theme.value = b.dataset.theme; saveDraft(); } });
// ラジオは「もう一度押すと解除」できるようにする（押す前に選ばれていたかを覚えておく）
let wasChecked = null;
form.addEventListener('pointerdown', e => { const r = e.target.closest('.chips label')?.querySelector('input[type=radio]'); wasChecked = r?.checked ? r : null; });
form.addEventListener('click', e => {
  const b = e.target.closest('[data-step]');
  if (b) { const inp = form[b.dataset.k]; inp.value = Math.max(0, (+inp.value || 0) + (+b.dataset.step)); saveDraft(); return; }
  if (e.target.type === 'radio' && e.target === wasChecked) { e.target.checked = false; wasChecked = null; saveDraft(); }
});

const TEXTS = ['date', 'start', 'end', 'spot', 'board', 'forecast', 'theme', 'longest', 'newSkill', 'growth', 'next', 'memo', 'body', 'english'];
const NUMS = ['period', 'takeoffs', 'caught', 'rides', 'longestSec'];
const RADIOS = ['feel', 'timeOfDay', 'stance', 'weather', 'sizeFt', 'swellDir', 'wind', 'windStr', 'tide', 'waveType', 'ach', 'paddle', 'rate'];
const LEVELS = ['ach', 'paddle', 'rate'];
function readForm() {
  const rec = {};
  for (const k of TEXTS) { const v = form[k].value.trim(); if (v) rec[k] = v; }
  for (const k of NUMS) { const v = form[k].value; if (v !== '') rec[k] = +v; }
  for (const k of RADIOS) { const r = form.querySelector(`input[name=${k}]:checked`); if (r) rec[k] = LEVELS.includes(k) ? +r.value : r.value; }
  const falls = [...form.querySelectorAll('input[name=falls]:checked')].map(x => x.value); if (falls.length) rec.falls = falls;
  const mins = minutesBetween(rec.start, rec.end); if (mins != null) rec.mins = mins;
  rec.media = formMedia.filter(m => m.kind !== 'up').map(({ path, kind }) => ({ path, kind }));
  if (form.countsApprox.checked) rec.approx = true;   // 本数は「だいたい」
  if (form.best.checked) rec.best = true;             // 過去一
  const pos = formPos || spotPos(rec.spot); if (pos) rec.pos = pos; // 場所の座標（GPS・地図・登録ポイント）
  if (formCond) rec.cond = formCond;                  // 自動取得した沖の推定コンディション
  return rec;
}
function fillForm(rec) {
  form.reset();
  for (const k of [...TEXTS, ...NUMS]) form[k].value = rec[k] ?? '';
  for (const k of RADIOS) { if (rec[k] == null) continue; const r = form.querySelector(`input[name=${k}][value="${CSS.escape(String(rec[k]))}"]`); if (r) r.checked = true; }
  for (const v of rec.falls || []) { const c = form.querySelector(`input[name=falls][value="${CSS.escape(v)}"]`); if (c) c.checked = true; }
  form.countsApprox.checked = !!rec.approx; form.best.checked = !!rec.best;
}
// ポイントとボードの「選ぶだけ」ボタン ― 登録したもの＋記録で使ったもの（＋最初からあるポイント）を並べる
const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const uniqName = a => a.filter((v, i) => v && a.findIndex(w => sameName(v, w)) === i);
const mySpots = () => profile.mySpots || [], myBoards = () => profile.boards || [];
function drawPicks() {
  const all = sorted();
  const list = { spot: uniqName([...mySpots().map(s => s.name), ...all.map(x => x.spot), ...SPOTS.map(s => s.name)]).slice(0, 14),
    board: uniqName([...myBoards(), ...all.map(x => x.board)]).slice(0, 8) };
  drawBoardBuild();
  for (const k of ['spot', 'board']) $(k + 'Picks').innerHTML = list[k].map(v => `<button type="button" data-pick="${k}" data-v="${esc(v)}">${esc(nameL(v))}</button>`).join('');
  markPicks();
}
function markPicks() { // いま入力されているものに色をつける
  form.querySelectorAll('[data-pick]').forEach(b => { const on = sameName(form[b.dataset.pick].value, b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const cur = parseBoard(form.board.value);
  form.querySelectorAll('[data-blen],[data-btype]').forEach(b => { const on = b.dataset.blen ? b.dataset.blen === cur.len : b.dataset.btype === cur.type; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
// ボードを「長さ」と「種類」のボタンで組み立てる（例：9'0 ロングボード）。保存は日本語、表示は nameL で英語にも
const BOARD_LEN = ["5'10", "6'0", "6'4", "6'8", "7'0", "7'6", "8'0", "8'6", "9'0", "9'6", "10'0", "11'0"];
const BOARD_TYPE = ['ソフトボード', 'ロングボード', 'ミッドレングス', 'ファンボード', 'フィッシュ', 'ショートボード', 'ボディボード'];
function parseBoard(v) {
  v = String(v || '');
  const len = (v.match(/(\d{1,2})'(\d{1,2})?/) || [])[0] || '', m = len.match(/(\d+)'(\d*)/);
  return { len: m ? `${m[1]}'${m[2] || '0'}` : '', type: BOARD_TYPE.find(x => v.includes(x)) || BOARD_TYPE.find(x => /ボード$/.test(x) && v.includes(x.replace(/ボード$/, ''))) || '' /* 「ロング」も「ロングボード」とみなす */ };
}
function drawBoardBuild() {
  $('boardLen').innerHTML = BOARD_LEN.map(x => `<button type="button" data-blen="${x}">${x}</button>`).join('');
  $('boardType').innerHTML = BOARD_TYPE.map(x => `<button type="button" data-btype="${x}">${esc(nameL(x))}</button>`).join('');
  $('boardBuild').open = !myBoards().length; // 自分のボードを登録していなければ開いておく
}
$('boardBuild').addEventListener('click', e => {
  const b = e.target.closest('[data-blen],[data-btype]'); if (!b) return;
  const c = parseBoard(form.board.value);
  if (b.dataset.blen) c.len = c.len === b.dataset.blen ? '' : b.dataset.blen; // もう一度押すと外す
  else c.type = c.type === b.dataset.btype ? '' : b.dataset.btype;
  form.board.value = [c.len, c.type].filter(Boolean).join(' ');
  markPicks(); saveDraft();
});
form.addEventListener('click', e => {
  const b = e.target.closest('[data-pick]'); if (!b) return;
  const inp = form[b.dataset.pick]; inp.value = sameName(inp.value, b.dataset.v) ? '' : b.dataset.v; // もう一度押すと解除
  // 登録ポイントをボタンで選んだら、その場所の座標を使う（📍や地図のピンは外す。家で押した📍の場所で波を取らないように）
  if (b.dataset.pick === 'spot' && spotPos(inp.value) && formPos) { formPos = null; $('posMsg').textContent = ''; $('nearPicks').innerHTML = ''; }
  markPicks(); saveDraft();
});
form.addEventListener('input', e => { if (e.target.name === 'spot' || e.target.name === 'board') markPicks(); });
/* ⑤-2 場所 ― 登録ポイントの座標／📍GPS（押したときだけ）／🗺地図。保存するのは座標だけ */
const knownSpots = () => [...mySpots(), ...SPOTS].filter(s => s.lat != null);
const spotPos = name => { const s = name && knownSpots().find(k => sameName(k.name, name)); return s ? { lat: s.lat, lng: s.lng, src: 'spot' } : null; };
const loose = v => String(v || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9\u3040-\u9fff]/g, ''); // Public's と Publics を同じに
const distM = (a, b) => { const R = 6371e3, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';
async function getJSON(u) { const r = await fetch(u); const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.reason || 'HTTP ' + r.status); return j; }
const osmCache = {};
async function osmBox(w, so, e, n) { // 四角の範囲（西・南・東・北）の中で、OpenStreetMap に「○○ Surf Break」として載っているブレイク
  const r = x => x.toFixed(2), k = [w, so, e, n].map(r).join(','); if (osmCache[k]) return osmCache[k];
  const u = `https://nominatim.openstreetmap.org/search?q=Surf%20Break&format=jsonv2&limit=50&bounded=1&viewbox=${r(w)},${r(n)},${r(e)},${r(so)}`;
  const [a, b] = await Promise.allSettled([
    getJSON(u).then(j => j.map(e => ({ name: String(e.name || e.display_name.split(',')[0]).replace(/\s*Surf Break$/i, ''), lat: +e.lat, lng: +e.lon }))),
    overpassSurf(w, so, e, n)]);
  if (a.status === 'rejected' && b.status === 'rejected') throw a.reason; // 両方だめなときだけ失敗
  const list = [...(a.value || []), ...(b.value || [])].filter((s, i, all) => // 同じ名前・150m以内の重なりは1つに
    s.name && all.findIndex(x => loose(x.name) === loose(s.name) || distM(x, s) < 150) === i);
  return (osmCache[k] = list);
}
// 世界中のサーフポイント：OpenStreetMap で sport=surfing の印がついた名前つきの場所（Overpass API）
// 無料の公開サーバーは混むことが多いので、2台を順に試して8秒であきらめる（だめでも Nominatim の結果だけで続ける）
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function overpassSurf(w, so, e, n) {
  const q = `[out:json][timeout:8];nwr["sport"="surfing"]["name"](${so.toFixed(3)},${w.toFixed(3)},${n.toFixed(3)},${e.toFixed(3)});out center 60;`;
  for (const host of OVERPASS) {
    try {
      const j = await withTimeout(getJSON(host + '?data=' + encodeURIComponent(q)), 8000);
      if (!Array.isArray(j.elements)) throw new Error('bad'); // 壊れたサーバーはHTMLを返すことがある → 次へ
      return j.elements.map(x => ({ name: x.tags.name, lat: x.lat ?? x.center?.lat, lng: x.lon ?? x.center?.lon })).filter(x => x.lat != null);
    } catch (err) {}
  }
  throw new Error('overpass');
}
const osmBreaks = (lat, lng) => osmBox(lng - 0.05, lat - 0.05, lng + 0.05, lat + 0.05); // ピンのまわり約5km
async function setPos(lat, lng, src) {
  formPos = { lat: +lat.toFixed(5), lng: +lng.toFixed(5), src };
  $('posMsg').textContent = t('posSet', { lat: formPos.lat, lng: formPos.lng });
  scheduleCond(); saveDraft();
  let list = knownSpots().map(s => ({ ...s }));
  try { list = list.concat(await osmBreaks(formPos.lat, formPos.lng)); } catch (e) {}
  const seen = new Set(); list = list.filter(s => { const k = loose(s.name); if (!k || seen.has(k)) return false; seen.add(k); return true; })
    .map(s => ({ ...s, d: distM(formPos, s) })).filter(s => s.d < 5000).sort((a, b) => a.d - b.d).slice(0, 4);
  $('nearPicks').innerHTML = list.length ? `<span class="near-l">${t('near')}</span>` + list.map(s => `<button type="button" data-near="${esc(s.name)}">${esc(nameL(s.name))} · ${fmtDist(s.d)}</button>`).join('') : `<span class="near-l">${t('noNear')}</span>`;
  // すぐ近く（400m以内）にポイントがあれば、その名前に合わせる。いま入っている名前の場所がピンから遠い（前回の場所のまま等）ときも置き換える
  const cur = spotPos(form.spot.value);
  if (list[0] && list[0].d < 400 && (!form.spot.value.trim() || (cur && distM(formPos, cur) > 600))) { form.spot.value = list[0].name; markPicks(); $('posMsg').textContent += ' → ' + nameL(list[0].name); }
  else if (src !== 'search' && !form.spot.value.trim()) { // 近くにポイントがない → この場所の地名を候補に出す
    try {
      const pn = await placeName(formPos.lat, formPos.lng);
      if (pn && !list.some(x => loose(x.name) === loose(pn))) $('nearPicks').insertAdjacentHTML('beforeend', `<button type="button" data-near="${esc(pn)}">📍 ${esc(pn)}</button>`);
      if (pn && !list.length) $('nearPicks').querySelector('.near-l').textContent = t('nearPlace');
    } catch (e) {}
  }
}
// 登録していないポイント名を打ったとき：地名検索（Nominatim）で場所を推定してピンにする → 波・風・潮も取れる
// 前に入った場所の近く（±1.5°）を先に探し、なければ世界中から探す。違っていたら📍か🗺で直せる
async function guessSpot() {
  const name = form.spot.value.trim();
  if (!name || (formPos && formPos.src !== 'search') || spotPos(name) || offline || !navigator.onLine) return;
  const near = sorted().find(x => x.pos)?.pos || knownSpots()[0], d = 1.5;
  const u = vb => `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(name)}&format=jsonv2&limit=1&accept-language=${lang}${vb}`;
  try {
    let j = near ? await getJSON(u(`&bounded=1&viewbox=${near.lng - d},${near.lat + d},${near.lng + d},${near.lat - d}`)) : [];
    if (!j.length) { await wait(1100); j = await getJSON(u('')); } // Nominatim は1秒に1回まで
    if (form.spot.value.trim() !== name || (formPos && formPos.src !== 'search')) return; // 待っている間に変わった
    if (!j.length) { formPos = null; $('posMsg').textContent = t('geoNone'); renderCond(''); return; }
    await setPos(+j[0].lat, +j[0].lon, 'search');
    $('posMsg').textContent = t('geoGuess', { n: j[0].display_name.split(',').slice(0, 3).join(',') });
  } catch (e) {}
}
form.addEventListener('change', e => {
  if (e.target.name !== 'spot') return;
  if (formPos?.src === 'search') formPos = null; // 名前を変えたら、前の推定ピンは外す
  guessSpot();
});
// ピンの場所の地名（近くにポイントがないとき、名前の候補として出す）
async function placeName(lat, lng) {
  const j = await getJSON(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&zoom=16&accept-language=${lang}`);
  const a = j.address || {};
  const own = ['highway', 'building', 'shop', 'amenity', 'office'].includes(j.category) ? '' : j.name; // 道路・建物・店の名前は使わない
  return a.beach || a.natural || own || a.leisure || a.suburb || a.neighbourhood || a.quarter || a.village || a.town || a.city || '';
}
$('nearPicks').addEventListener('click', e => { const b = e.target.closest('[data-near]'); if (!b) return; form.spot.value = b.dataset.near; markPicks(); saveDraft(); });
$('gpsBtn').addEventListener('click', () => {
  if (!navigator.geolocation) { $('posMsg').textContent = t('gpsFail'); return; }
  $('posMsg').textContent = t('gpsWorking');
  navigator.geolocation.getCurrentPosition(p => setPos(p.coords.latitude, p.coords.longitude, 'gps'),
    () => { $('posMsg').textContent = t('gpsFail'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});
// 地図：開いたときだけ Leaflet を読み込む（地図の絵は OpenStreetMap）
let leaflet = null, map = null, mapMarker = null, mapPick = null, brkLayer = null, brkTimer = null;
const loadLeaflet = () => leaflet ||= new Promise((ok, ng) => {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'; document.head.append(css);
  const js = document.createElement('script'); js.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
  js.onload = () => ok(window.L); js.onerror = () => { leaflet = null; ng(new Error('leaflet')); }; document.head.append(js);
});
function mapChoose(lat, lng, name) {
  mapPick = { lat, lng, name: name || '' };
  if (mapMarker) mapMarker.setLatLng([lat, lng]); else mapMarker = window.L.marker([lat, lng]).addTo(map);
  $('mapMsg').textContent = (name ? nameL(name) + ' · ' : '') + `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
$('mapBtn').addEventListener('click', async () => {
  $('mapSheet').hidden = false; $('mapMsg').textContent = '';
  try {
    const L = await loadLeaflet(), c = formPos || spotPos(form.spot.value) || SPOTS[0];
    if (!map) {
      map = L.map('map').setView([c.lat, c.lng], 14);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
      for (const s of knownSpots()) L.circleMarker([s.lat, s.lng], { radius: 8, color: '#0e9aa7', weight: 2 }).addTo(map).bindTooltip(nameL(s.name))
        .on('click', ev => { L.DomEvent.stopPropagation(ev); mapChoose(s.lat, s.lng, s.name); });
      map.on('click', ev => mapChoose(ev.latlng.lat, ev.latlng.lng));
      brkLayer = L.layerGroup().addTo(map);
      map.on('moveend', () => { clearTimeout(brkTimer); brkTimer = setTimeout(showBreaks, 800); }); // 動かし終わって少し待ってから（Nominatim は1秒1回まで）
    } else map.setView([c.lat, c.lng], 14);
    showBreaks();
    setTimeout(() => map.invalidateSize(), 60);
    mapChoose(c.lat, c.lng, formPos ? '' : (spotPos(form.spot.value) ? form.spot.value : ''));
  } catch (e) { $('mapMsg').textContent = t('mapLoadFail'); }
});
// 地図に OpenStreetMap のサーフポイントをオレンジの丸で出す（登録済みと同じ場所は出さない）。広すぎる範囲では探さない
async function showBreaks() {
  if (!map || $('mapSheet').hidden) return;
  if (map.getZoom() < 11) { brkLayer.clearLayers(); $('mapBrk').textContent = t('mapZoom'); return; }
  const b = map.getBounds();
  try {
    const known = knownSpots(), list = (await osmBox(b.getWest(), b.getSouth(), b.getEast(), b.getNorth()))
      .filter(s => !known.some(k => loose(k.name) === loose(s.name) || distM(k, s) < 150));
    brkLayer.clearLayers();
    for (const s of list) window.L.circleMarker([s.lat, s.lng], { radius: 7, color: '#e8833a', weight: 2, fillOpacity: .35 }).addTo(brkLayer).bindTooltip(s.name)
      .on('click', ev => { window.L.DomEvent.stopPropagation(ev); mapChoose(s.lat, s.lng, s.name); });
    $('mapBrk').textContent = list.length ? t('mapBrkN', { n: list.length }) : t('mapBrk0');
  } catch (e) { $('mapBrk').textContent = t('mapBrkFail'); }
}
// 地名検索（Nominatim）。候補を最大5つ出して、押すとそこへ移動
$('mapQForm').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('mapQ').value.trim(); if (!q || !map) return;
  $('mapQ').blur(); $('mapRes').innerHTML = '';
  try {
    const j = await getJSON(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=5&accept-language=${lang}`);
    if (!j.length) { $('mapRes').innerHTML = `<span class="near-l">${t('mapNoHit')}</span>`; return; }
    $('mapRes').innerHTML = j.map((r, i) => `<button type="button" data-hit="${i}">${esc(r.display_name.split(',').slice(0, 3).join(','))}</button>`).join('');
    $('mapRes').onclick = ev => {
      const btn = ev.target.closest('[data-hit]'); if (!btn) return;
      const r = j[+btn.dataset.hit], bb = r.boundingbox && r.boundingbox.map(Number); // [南, 北, 西, 東]
      if (bb && (bb[1] - bb[0] > 0.02 || bb[3] - bb[2] > 0.02)) map.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]], { maxZoom: 15 }); // 町など広い場所は全体を見せる
      else map.setView([+r.lat, +r.lon], 15);
      $('mapRes').innerHTML = '';
    };
    if (j.length === 1) $('mapRes').querySelector('button').click(); // 1件だけならすぐ移動
  } catch (err) { $('mapRes').innerHTML = `<span class="near-l">${t('mapSearchFail')}</span>`; }
});
const closeMap = () => { $('mapSheet').hidden = true; };
$('mapClose').addEventListener('click', closeMap);
$('mapUse').addEventListener('click', () => {
  if (!mapPick) return;
  if (mapPick.name) { form.spot.value = mapPick.name; markPicks(); }
  closeMap(); setPos(mapPick.lat, mapPick.lng, 'map');
});
async function rememberSpot(rec) { // GPS・地図で決めた新しい名前は、自分のポイントに覚えておく（次から押すだけ）
  if (!rec.spot || !rec.pos || rec.pos.src === 'spot' || !loaded) return;
  if ([...mySpots(), ...SPOTS].some(s => loose(s.name) === loose(rec.spot))) return;
  try { await saveProfile({ ...profile, mySpots: [...mySpots(), { name: rec.spot, lat: rec.pos.lat, lng: rec.pos.lng }] }); } catch (e) {}
}
const todOf = hm => { const h = +hm.slice(0, 2); return h < 7 ? '早朝' : h < 10 ? '朝' : h < 13 ? '昼' : h < 16 ? '午後' : '夕方'; };

/* ⑤-3 条件の自動取得 ― 場所と時間から、その時間帯の波・うねり・風・天気・水温・気温・潮を取る（無料・キー不要）
   波・水温：Open-Meteo Marine／天気・風・気温：Open-Meteo（3か月より前は archive）／潮：NOAA（ハワイの観測所の近く）
   ※沖の予報モデルの値で、ポイントで割れる波そのものではない。体感（feel）とは分けて保存する */
const TIDE_ST = [{ id: '1612340', name: 'Honolulu', lat: 21.3033, lng: -157.8645 }, { id: '1612480', name: 'Mokuoloe', lat: 21.4331, lng: -157.79 }];
const avg = a => { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((p, x) => p + x, 0) / v.length : null; };
const avgDir = a => { const v = a.filter(x => x != null); if (!v.length) return null; // 角度の平均（350°と10°の平均を0°にする）
  const sn = v.reduce((p, d) => p + Math.sin(d * Math.PI / 180), 0), cs = v.reduce((p, d) => p + Math.cos(d * Math.PI / 180), 0);
  return (Math.round(Math.atan2(sn, cs) * 180 / Math.PI) + 360) % 360; };
const r1 = v => v == null ? null : Math.round(v * 10) / 10;
async function fetchCond(lat, lng, date, start, end) {
  const h0 = start ? +start.slice(0, 2) : 8, h1 = end ? Math.max(+end.slice(0, 2), h0) : h0 + 1;
  const pick = (times, arr) => arr ? times.map((tm, i) => [+tm.slice(11, 13), arr[i]]).filter(([h]) => h >= h0 && h <= h1).map(([, v]) => v) : [];
  const q = `latitude=${lat}&longitude=${lng}&start_date=${date}&end_date=${date}&timezone=auto`;
  const old = (Date.now() - Date.parse(date + 'T12:00')) / 864e5 > 80;
  const st = TIDE_ST.map(s => ({ ...s, d: distM({ lat, lng }, s) })).filter(s => s.d < 40000).sort((a, b) => a.d - b.d)[0];
  const ymd = date.replace(/-/g, '');
  const [m, w, td] = await Promise.allSettled([
    getJSON(`https://marine-api.open-meteo.com/v1/marine?${q}&cell_selection=sea&hourly=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature,sea_level_height_msl`),
    getJSON(`https://${old ? 'archive-api' : 'api'}.open-meteo.com/v1/${old ? 'archive' : 'forecast'}?${q}&hourly=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m`),
    st ? getJSON(`https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station=${st.id}&begin_date=${ymd}&end_date=${ymd}&datum=MLLW&units=english&time_zone=lst_ldt&interval=h&format=json&application=NamiClub`) : Promise.reject(new Error('no station')),
  ]);
  const c = { src: [], at: Date.now(), from: pad(h0) + ':00', to: pad(h1) + ':00' };
  const trend = a => a.length >= 2 && a.at(-1) !== a[0] ? (a.at(-1) > a[0] ? 'rising' : 'falling') : null;
  if (m.status === 'fulfilled') { const H = m.value.hourly, P = k => pick(H.time, H[k]);
    Object.assign(c, { waveM: r1(avg(P('wave_height'))), wavePer: r1(avg(P('wave_period'))), waveDir: avgDir(P('wave_direction')),
      swellM: r1(avg(P('swell_wave_height'))), swellPer: r1(avg(P('swell_wave_period'))), swellDir: avgDir(P('swell_wave_direction')),
      sstC: r1(avg(P('sea_surface_temperature'))), grid: [m.value.latitude, m.value.longitude] });
    if (!st) { const sl = P('sea_level_height_msl').filter(v => v != null); if (sl.length) { c.tideM = r1(avg(sl)); c.tideTrend = trend(sl); } }
    c.src.push('Open-Meteo'); }
  if (w.status === 'fulfilled') { const H = w.value.hourly, P = k => pick(H.time, H[k]);
    const codes = P('weather_code').filter(v => v != null);
    Object.assign(c, { airC: r1(avg(P('temperature_2m'))), windKmh: r1(avg(P('wind_speed_10m'))), windDir: avgDir(P('wind_direction_10m')), wcode: codes[Math.floor(codes.length / 2)] ?? null });
    if (!c.src.includes('Open-Meteo')) c.src.push('Open-Meteo'); }
  if (td.status === 'fulfilled' && td.value.predictions) { const pr = td.value.predictions, v = pick(pr.map(x => x.t.replace(' ', 'T')), pr.map(x => +x.v));
    if (v.length) { c.tideFt = r1(avg(v)); c.tideTrend = trend(v.length >= 2 ? v : pick(pr.map(x => x.t.replace(' ', 'T')), pr.map(x => +x.v))) || null; c.tideSt = st.name; c.src.push('NOAA'); } }
  for (const k in c) if (c[k] == null) delete c[k];
  if (!c.src.length) throw (m.reason || w.reason || new Error('no data'));
  return c;
}
// 表示：波は ft（日本語は m も）、風は 日本語 km/h・英語 mph、温度は 日本語 ℃・英語 °F
const compass = d => d == null ? '' : ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16];
const ftOf = m => lang === 'en' ? `${(m * 3.281).toFixed(1)} ft` : `${(m * 3.281).toFixed(1)} ft（${m} m）`;
const tempOf = c => lang === 'en' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${c}℃`;
const windOf = k => lang === 'en' ? `${Math.round(k * 0.621)} mph` : `${Math.round(k)} km/h`;
function condText(c) {
  const out = [], wx = TX._wx || EN._wx || {};
  if (c.waveM != null) out.push(t('condWave', { h: ftOf(c.waveM), p: c.wavePer ? Math.round(c.wavePer) + 's' : '', d: compass(c.waveDir) }).trim());
  if (c.swellM != null) out.push(t('condSwell', { h: ftOf(c.swellM), p: c.swellPer ? Math.round(c.swellPer) + 's' : '', d: compass(c.swellDir) }).trim());
  if (c.windKmh != null) out.push(t('condWind', { d: compass(c.windDir), s: windOf(c.windKmh) }));
  if (c.tideFt != null || c.tideM != null) out.push(t('condTide', { tr: c.tideTrend ? t(c.tideTrend === 'rising' ? 'tideRising' : 'tideFalling') : '', h: c.tideFt != null ? c.tideFt + ' ft' : c.tideM + ' m' }).trim());
  if (c.sstC != null) out.push(t('condWater', { t: tempOf(c.sstC) }));
  if (c.airC != null) out.push(t('condAir', { t: tempOf(c.airC) }));
  if (c.wcode != null) { const k = Object.keys(wx).map(Number).filter(n => n <= c.wcode).pop(); if (k != null) out.push(wx[k]); }
  return out;
}
const condKeyOf = () => { const p = formPos || spotPos(form.spot.value); return p ? [p.lat.toFixed(3), p.lng.toFixed(3), form.date.value, form.start.value, form.end.value].join(',') : ''; };
function renderCond(state) {
  const msg = k => `<p class="hint">${t(k)}</p>`;
  $('condInfo').innerHTML = formCond
    ? `<b>${t('condTitle')}</b><p>${esc(condText(formCond).join(' · '))}</p><small>${esc(t('srcLabel', { s: formCond.src.join(' / ') }))} · ${t('condNote')}</small>`
    : msg(state === 'loading' ? 'condLoading' : state === 'offline' ? 'condOffline' : state === 'fail' ? 'condFail' : state === 'needTime' ? 'condNeedTime' : 'condNoPos');
  $('feelSet').hidden = !formCond;
}
let condTimer = 0;
function scheduleCond() { // 場所・日付・時間が変わったら、少し待ってから取り直す
  clearTimeout(condTimer);
  condTimer = setTimeout(async () => {
    const key = condKeyOf(); if (!key || !form.date.value || !form.start.value) { if (!formCond) renderCond(key ? 'needTime' : ''); return; }
    if (key === condKey && formCond) return;
    if (offline || !navigator.onLine) { renderCond('offline'); return; }
    renderCond('loading'); const p = formPos || spotPos(form.spot.value);
    try { formCond = await fetchCond(p.lat, p.lng, form.date.value, form.start.value, form.end.value); condKey = key; renderCond(); saveDraft(); }
    catch (e) { formCond = null; renderCond('fail'); }
  }, 700);
}
form.addEventListener('change', e => { if (['date', 'start', 'end', 'spot'].includes(e.target.name)) scheduleCond(); });
form.addEventListener('click', e => { if (e.target.closest('[data-pick="spot"],[data-near]')) scheduleCond(); });

// 処理中のボタン：色を変えて「考え中…」にし、押せないようにする（終わったら元に戻す）
function busy(b, on) {
  if (on) { b.dataset.label = b.textContent; b.textContent = t('thinking'); } else if (b.dataset.label) b.textContent = b.dataset.label;
  b.disabled = on; b.classList.toggle('busy', on);
}
/* ⑤-4 話した（書いた）ことを、AIで項目に振り分ける ― 取り込み機能と同じ仕組み。確定と概算を分け、書いていないことは入れない */
function fillPrompt(text, voice) { // voice=true のときは、添付の音声から書き起こし（transcript）も作ってもらう
  const ch = k => OPT[k].map(optL).join(' / '), d = k => TX._impf?.[k] ?? EN._impf?.[k] ?? '';
  return `${pt(voice ? 'voiceIntro' : 'fillIntro')}

${pt('fillRules', { date: form.date.value, start: form.start.value || '-', theme: form.theme.value || '-' })}

${pt('impFormat')}
{${voice ? `"transcript":"${d('transcript')}", ` : ''}"spot":"${d('spot')}", "start":"${d('start')}", "end":"${d('end')}", "rides":"${d('rides')}", "caught":"${d('caught')}", "takeoffs":"${d('takeoffs')}", "approx":"${d('approx')}",
 "ach":"${d('ach')}", "rate":"${d('rate')}", "best":"${d('best')}", "longestSec":"${d('longestSec')}", "waveType":"${ch('waveType')} ${d('waveTypeNote')}",
 "falls":["${d('falls')}: ${ch('falls')}"], "newSkill":"${d('newSkill')}", "next":"${d('next')}", "body":"${d('body')}"}

${voice ? '' : pt('impNotes') + '\n' + text}`;
}
function applyFill(o) { // AIの答えをフォームに入れる（数字・時間は上書き、文章は空欄のときだけ）
  const r = cleanImport({ sessions: [{ date: form.date.value, ...o }] }).sessions[0] || {}, done = [];
  const setV = (k, v) => { form[k].value = v; done.push(t(k === 'rides' ? 'ridesF' : k)); };
  for (const k of ['start', 'end', 'rides', 'caught', 'takeoffs', 'longestSec']) if (r[k] != null) setV(k, r[k]);
  for (const k of ['newSkill', 'next', 'body']) if (r[k] && !form[k].value.trim()) setV(k, r[k]);
  if (r.spot && !form.spot.value.trim() && !formPos) { // ポイントは空欄のときだけ。登録済みのポイントなら正式な名前にそろえる
    const k = knownSpots().find(x => loose(x.name) === loose(r.spot) || loose(nameL(x.name)) === loose(r.spot));
    setV('spot', k ? k.name : String(r.spot).trim()); markPicks();
  }
  for (const k of ['ach', 'rate', 'waveType']) if (r[k] != null) { const el = form.querySelector(`input[name=${k}][value="${CSS.escape(String(r[k]))}"]`); if (el) { el.checked = true; done.push(t(k)); } }
  for (const v of r.falls || []) { const el = form.querySelector(`input[name=falls][value="${CSS.escape(v)}"]`); if (el) el.checked = true; }
  if (r.falls?.length) done.push(t('falls'));
  if (o.approx === true || o.approx === 'true') { form.countsApprox.checked = true; done.push(t('approxLabel')); }
  if (o.best === true || o.best === 'true') { form.best.checked = true; done.push(t('bestPill')); }
  $('fillMsg').textContent = done.length ? t('fillDone', { f: done.join(t('listSep')) }) : t('fillNone');
  saveDraft(); scheduleCond(); showMissing();
}
$('aiFill').addEventListener('click', async () => {
  const text = form.memo.value.trim(); if (!text) { $('fillMsg').textContent = t('fillNeed'); return; }
  if (!store.get('namilog-gkey')) { $('fillMsg').textContent = t('fillNoKey'); return; }
  const b = $('aiFill'); busy(b, true); $('fillMsg').textContent = t('impWorking');
  try { const o = parseJson(await askGemini([{ text: fillPrompt(text) }])); if (!o) throw new Error(t('impUnread')); applyFill(o); }
  catch (e) { $('fillMsg').textContent = t('impFail', { e: (e.message || '').slice(0, 120) }); }
  busy(b, false);
});
$('chatFill').addEventListener('click', async () => {
  const text = form.memo.value.trim(); if (!text) { $('fillMsg').textContent = t('fillNeed'); return; }
  try { await navigator.clipboard.writeText(fillPrompt(text)); toast(t('copied')); } catch (e) { toast(t('copyFail')); }
  $('fillPaste').hidden = false;
});
$('fillLoad').addEventListener('click', () => {
  let o = null; try { o = parseJson($('fillAnswer').value.trim()); } catch (e) {}
  if (!o) { $('fillMsg').textContent = t('impBadPaste'); return; }
  if (o.sessions?.[0]) o = o.sessions[0];
  applyFill(o); $('fillPaste').hidden = true; $('fillAnswer').value = '';
});

/* ⑤-5 🎙 話して振り返る ― 録音 → Gemini に送って、書き起こし（今日のこと）＋項目の振り分けを一度にする
   ・音声は保存しない（文字にしたら捨てる）。電波がないときは端末（IndexedDB）に1つだけ置いておき、あとで文字にする
   ・キーがないときは、キーボードのマイク（今日のこと）を使ってもらう */
const VOICE_MAX = 300; // 最長5分（無料枠と送るサイズのため）
let recNow = null; // 録音中の { mr: MediaRecorder, stream, chunks, t0, timer, cancel }
const idb = (mode, fn) => new Promise((ok, ng) => { // 小さなIndexedDB：録音を1つだけ置く場所
  const o = indexedDB.open('namilog', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('kv');
  o.onerror = () => ng(o.error);
  o.onsuccess = () => { const tx = o.result.transaction('kv', mode), st = tx.objectStore('kv'), r = fn(st); tx.oncomplete = () => ok(r?.result); tx.onerror = () => ng(tx.error); };
});
const voiceGet = () => idb('readonly', st => st.get('voice')).catch(() => null);
const voiceSet = v => idb('readwrite', st => v ? st.put(v, 'voice') : st.delete('voice')).catch(() => {});
// 話すことガイド：まだ空欄の項目に合わせて質問を変える
function drawGuide() {
  const last = sorted()[0], g = [];
  if (!editing && last?.next && !form.querySelector('input[name=ach]:checked')) g.push(t('gHw', { h: last.next }));
  if (!form.start.value || !form.end.value) g.push(t('gTime'));
  if (!form.spot.value.trim() && !formPos) g.push(t('gSpot'));
  if (!form.rides.value || !form.caught.value) g.push(t('gCount'));
  g.push(t('gGood'));
  if (!form.next.value.trim()) g.push(t('gNext'));
  if (!form.body.value.trim()) g.push(t('gBody'));
  if (!form.querySelector('input[name=rate]:checked')) g.push(t('gRate'));
  $('recGuide').innerHTML = g.map(x => `<li>${esc(x)}</li>`).join('');
}
// 抜けている主な項目を知らせる（振り分けのあと）
function showMissing() {
  if (form.hidden) return;
  const m = [], last = sorted()[0];
  if (!form.start.value) m.push(t('start'));
  if (!form.end.value) m.push(t('end'));
  if (!form.spot.value.trim() && !formPos) m.push(t('spot'));
  if (!form.rides.value) m.push(t('ridesF'));
  if (!form.caught.value) m.push(t('caught'));
  if (!editing && last?.next && !form.querySelector('input[name=ach]:checked')) m.push(t('ach'));
  if (!form.querySelector('input[name=rate]:checked')) m.push(t('rate'));
  $('missMsg').hidden = false;
  $('missMsg').textContent = m.length ? t('missing', { f: m.join(t('listSep')) }) : t('allSet');
  $('recBtn').textContent = t('recMore');
}
form.addEventListener('change', () => { if (!$('missMsg').hidden) showMissing(); });
function recUI(on) { $('recBtn').hidden = on; $('recLive').hidden = !on; }
async function showPending() { // まだ文字にしていない録音があれば知らせる
  const v = await voiceGet();
  $('recPend').hidden = !v;
  if (v) $('recPendMsg').textContent = t('recPendAgain', { s: v.secs });
  return v;
}
$('recBtn').addEventListener('click', async () => {
  $('recMsg').textContent = '';
  if (!store.get('namilog-gkey')) { $('recMsg').textContent = t('recNoKey'); form.memo.focus(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { $('recMsg').textContent = t('recNoMic'); return; }
  // iPhone(Safari) は mp4、Chrome は webm。使える形を選ぶ
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(x => window.MediaRecorder?.isTypeSupported?.(x)) || '';
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  recNow = { mr, stream, chunks: [], t0: Date.now(), cancel: false };
  mr.ondataavailable = e => { if (e.data.size) recNow.chunks.push(e.data); };
  mr.onstop = () => onRecStop();
  mr.start(1000);
  drawGuide(); recUI(true);
  const tick = () => { const sec = Math.floor((Date.now() - recNow.t0) / 1000); $('recTime').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; if (sec >= VOICE_MAX) mr.stop(); };
  tick(); recNow.timer = setInterval(tick, 500);
});
$('recStop').addEventListener('click', () => { if (recNow?.mr.state === 'recording') recNow.mr.stop(); });
$('recCancel').addEventListener('click', () => { if (recNow) { recNow.cancel = true; if (recNow.mr.state === 'recording') recNow.mr.stop(); } });
async function onRecStop() {
  const r = recNow; recNow = null; if (!r) return;
  clearInterval(r.timer); r.stream.getTracks().forEach(x => x.stop()); recUI(false); // マイクを切る
  if (r.cancel) return;
  const secs = Math.round((Date.now() - r.t0) / 1000), blob = new Blob(r.chunks, { type: r.mr.mimeType || r.chunks[0]?.type || 'audio/mp4' });
  if (secs < 2 || !blob.size) { $('recMsg').textContent = t('recShort'); return; }
  await voiceSet({ blob, type: blob.type, secs, date: form.date.value, at: Date.now() }); // 先に端末に置く（途中で失敗しても消えない）
  if (!navigator.onLine) { $('recMsg').textContent = t('recSaved', { s: secs }); showPending(); return; }
  runVoice();
}
async function runVoice() { // 置いてある録音を文字にして、項目に振り分ける。うまくいったら録音は捨てる
  const v = await voiceGet(); if (!v) return;
  if (!store.get('namilog-gkey')) { $('recMsg').textContent = t('recNoKey'); return; }
  $('recPend').hidden = true; busy($('recBtn'), true); $('recMsg').textContent = t('recWorking');
  try {
    const mime = (v.type || 'audio/mp4').split(';')[0];
    const o = parseJson(await askGemini([{ text: fillPrompt('', true) }, { inline_data: { mime_type: mime, data: await toB64(v.blob) } }]));
    if (!o) throw new Error(t('impUnread'));
    await voiceSet(null);
    const said = String(o.transcript || '').trim();
    if (!said || o.clear === false || o.clear === 'false') { $('recMsg').textContent = t('recUnclear'); } // 聞き取れない → 何も入れない
    else showReview(o, said);
  } catch (e) {
    $('recMsg').textContent = isNetErr(e) ? t('recSaved', { s: v.secs }) : t('recFail', { e: (e.message || '').slice(0, 120) });
    showPending();
  }
  busy($('recBtn'), false);
}
// 聞き取った内容の確認：文は直せる。「これで入れる」を押すまでフォームには入れない
let review = null;
function fillList(o) { // AIの答えのうち、フォームに入る項目を「入水 16:00」のように並べる
  const r = cleanImport({ sessions: [{ date: form.date.value, ...o }] }).sessions[0] || {}, out = [];
  const lab = { spot: 'spot', start: 'start', end: 'end', rides: 'ridesF', caught: 'caught', takeoffs: 'takeoffs', longestSec: 'longestSec', ach: 'ach', rate: 'rate', waveType: 'waveType', newSkill: 'newSkill', next: 'next', body: 'body' };
  for (const [k, l] of Object.entries(lab)) if (r[k] != null && r[k] !== '') out.push(`${t(l)} ${k === 'waveType' ? optL(r[k]) : r[k]}`);
  if (o.approx === true || o.approx === 'true') out.push(t('approxLabel'));
  if (o.best === true || o.best === 'true') out.push(t('bestPill'));
  return out;
}
function showReview(o, said) {
  review = { o, said };
  $('recText').value = said;
  const f = fillList(o);
  $('recFields').textContent = f.length ? t('recWill', { f: f.join(t('listSep')) }) : t('recWillNone');
  $('recReview').hidden = false; $('recMsg').textContent = ''; $('recBtn').hidden = true;
  $('recReview').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeReview() { review = null; $('recReview').hidden = true; $('recBtn').hidden = false; }
$('recApply').addEventListener('click', async () => {
  if (!review) return;
  const text = $('recText').value.trim(), { o, said } = review;
  if (!text) { closeReview(); return; }
  form.memo.value = form.memo.value.trim() ? form.memo.value.trim() + '\n' + text : text; // 2回目以降は後ろに足す
  if (text === said) { closeReview(); applyFill(o); $('recMsg').textContent = t('recDone'); return; }
  // 文を直したときは、直した文でもう一度振り分ける（聞き間違いの数字を入れないため）
  const b = $('recApply'); busy(b, true);
  try { const o2 = parseJson(await askGemini([{ text: fillPrompt(text) }])); closeReview(); if (o2) applyFill(o2); $('recMsg').textContent = t('recDone'); }
  catch (e) { closeReview(); $('recMsg').textContent = t('impFail', { e: (e.message || '').slice(0, 120) }); }
  busy(b, false);
});
$('recRetry').addEventListener('click', () => { closeReview(); $('recBtn').click(); });
$('recDiscard').addEventListener('click', () => { closeReview(); $('recMsg').textContent = ''; });
$('memoMic').addEventListener('click', () => { $('voiceBox').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (!$('recBtn').hidden) $('recBtn').click(); });
$('recRun').addEventListener('click', runVoice);
$('recDrop').addEventListener('click', async () => { await voiceSet(null); $('recPend').hidden = true; $('recMsg').textContent = ''; });
addEventListener('online', async () => { if (!form.hidden && !recNow && await voiceGet()) runVoice(); }); // 電波が戻ったら自動で文字にする

const DRAFT = 'namilog-draft';
function saveDraft() { if (form.hidden || editing) return; store.set(DRAFT, JSON.stringify(readForm())); }
form.addEventListener('input', saveDraft); form.addEventListener('change', saveDraft);

function openForm(rec) {
  editing = rec ? rec.id : null;
  const last = sorted()[0];
  let draft = null; if (!rec) { try { draft = JSON.parse(store.get(DRAFT) || 'null'); } catch (e) {} }
  const d = new Date();
  const base = rec || draft || {
    date: today(), // 入水時刻は空欄（記録はたいてい海から上がったあとなので「いま」は違う。話した内容からAIが入れることもできる）
    spot: last?.spot || '', board: last?.board || myBoards()[0] || '', stance: last?.stance || (/グーフィー/.test(profile.stance || '') ? 'グーフィー' : 'レギュラー'),
    theme: last?.next || themeL(last?.theme) || '',
  };
  fillForm(base); drawPicks();
  formPos = base.pos || null; formCond = base.cond || null; condKey = formCond ? condKeyOf() : '';
  $('nearPicks').innerHTML = ''; $('posMsg').textContent = formPos?.src === 'gps' || formPos?.src === 'map' ? t('posSet', { lat: formPos.lat, lng: formPos.lng }) : '';
  $('fillMsg').textContent = ''; $('fillPaste').hidden = true;
  $('recMsg').textContent = ''; $('missMsg').hidden = true; $('recBtn').textContent = t('recStart'); busy($('recBtn'), false); $('recBtn').textContent = t('recStart'); closeReview(); recUI(false); showPending();
  // 宿題のワンタップ：前回の宿題があれば「どうだった？」と聞く（答え＝今日のテーマの達成度）
  const hwq = !rec && last?.next ? last.next : '';
  $('achLegend').textContent = hwq ? t('hwAsk', { h: hwq }) : t('ach');
  $('moreBox').open = !!rec; // 編集のときは詳しい項目も開いておく
  renderCond(); scheduleCond();
  origMedia = rec?.media ? [...rec.media] : []; formMedia = [...(base.media || [])];
  drawFormMedia();
  form.hidden = false; $('openForm').hidden = true; $('homework').hidden = true;
  $('saveBtn').textContent = rec ? t('saveChanges') : t('saveOnly'); $('saveCoach').hidden = !!rec;
  $('saveBtn').classList.toggle('pri', !!rec);
  if (draft && !rec) toast(t('draftBack'));
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeForm(saved) {
  if (recNow) { recNow.cancel = true; if (recNow.mr.state === 'recording') recNow.mr.stop(); } // 録音中に閉じたら録音をやめる
  if (!saved && !editing) { /* 下書きは残す（写真も残す） */ }
  if (!saved && editing) dropMedia(formMedia.filter(m => !origMedia.some(o => o.path === m.path)));
  form.hidden = true; editing = null; formMedia = []; origMedia = [];
  $('openForm').hidden = false; $('homework').hidden = false;
}
$('openForm').addEventListener('click', () => openForm(null));
$('cancelBtn').addEventListener('click', () => closeForm(false));

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (formMedia.some(m => m.kind === 'up')) { toast(t('waitUpload')); return; }
  const old = editing ? items.find(x => x.id === editing) : null;
  const rec = { ...readForm(), id: editing || undefined, updated: Date.now() };
  if (old?.advice) rec.advice = old.advice;
  for (const k of ['seedId', 'dateNote', 'size']) if (old?.[k]) rec[k] = old[k]; // size は旧形式。フォームにはもう無いので引き継ぐ
  if (!rec.date || (!rec.spot && !rec.pos)) { toast(t('needDateSpot')); return; }
  if (!rec.timeOfDay && rec.start) rec.timeOfDay = todOf(rec.start); // 時間帯は入水時刻から自動
  const withCoach = e.submitter?.dataset.coach === '1';
  const btns = [$('saveBtn'), $('saveCoach')]; btns.forEach(b => b.disabled = true);
  try {
    const saved = await saveOrQueue(rec);
    console.log('保存できた', saved); // 確認用：保存したデータを開発者ツールのConsoleに出す
    if (old && !saved.pending) dropMedia(origMedia.filter(o => !formMedia.some(m => m.path === o.path)));
    if (!old) store.set(DRAFT, '');
    if (!saved.pending) rememberSpot(rec);
    closeForm(true); render(); cacheAll();
    if (saved.pending) toast(t('savedLocal'));
    else if (withCoach) { openAdv.add(saved.id); goTo(saved.id); askCoach(saved.id); }
    else toast(old ? t('changed') : t('saved'));
  } catch (err) { toast(t('saveFail', { e: err.message || 'error' })); }
  btns.forEach(b => b.disabled = false);
});

function toast(msg, undo) {
  $('toastMsg').textContent = msg; $('undo').hidden = !undo; $('toast').classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => { $('toast').classList.remove('on'); if (undo && lastDeleted) { dropMedia(lastDeleted.media || []); lastDeleted = null; } }, undo ? 7000 : 2800);
}
$('undo').addEventListener('click', async () => {
  const r = lastDeleted; lastDeleted = null; $('toast').classList.remove('on');
  if (r) { const { id, ...rest } = r; await saveRec(rest).catch(() => toast(t('undoFail'))); render(); }
});

/* ⑥ 画面を描く ― データ(items)から毎回作り直す。これがアプリの心臓部 */
const sorted = () => [...items].sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')));
const uniq = a => [...new Set(a.filter(Boolean))];
const md = s => { const [, m, d] = s.split('-'); return `${+m}/${+d}`; };

function render() {
  const nq = queue.get().length;
  if (offline) setStatus(t('offlineView') + (nq ? ' · ' + t('pendingN', { n: nq }) : ''), true);
  else if (loaded) setStatus(t('synced') + (nq ? ' · ' + t('pendingN', { n: nq }) : ''), !!nq);
  const all = sorted();
  const ym = today().slice(0, 7);
  const mins = all.reduce((s, x) => s + (x.mins || 0), 0), rides = all.reduce((s, x) => s + (x.rides || 0), 0);
  $('stats').innerHTML = [[t('times', { n: all.filter(x => x.date.startsWith(ym)).length }), t('statMonth')], [t('times', { n: all.length }), t('statAll')],
    [t('rides', { n: rides }), t('statRides')], [mins ? fmtH(mins) : '—', t('statTime')]]
    .map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join('');
  const hw = all.find(x => x.next);
  $('homework').innerHTML = hw && hw === all[0] ? `<div class="hw"><small>${esc(t('prevHw', { d: md(hw.date), s: nameL(hw.spot) }))}</small><b>${esc(hw.next)}</b></div>` : '';
  $('spotList').innerHTML = uniq([...mySpots().map(s => s.name), ...all.map(x => x.spot), ...SPOTS.map(s => s.name)]).map(s => `<option value="${esc(s)}">`).join('');
  $('boardList').innerHTML = uniq([...myBoards(), ...all.map(x => x.board)]).map(s => `<option value="${esc(s)}">`).join('');
  $('themeList').innerHTML = uniq([...all.map(x => themeL(x.theme)), ...THEMES]).map(s => `<option value="${esc(s)}">`).join('');

  const fold = v => String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u02bb\u2018']/g, ''); // ī→i、ʻ や ' を無視して比べる
  const q = fold($('q').value.trim());
  // 検索は、保存した文字に加えて表示名（Waikīkī・英語のテーマ名など）でも見つかるようにする
  const shown = q ? all.filter(x => fold(JSON.stringify(x) + nameL(x.spot) + nameL(x.board) + themeL(x.theme)).includes(q)) : all;
  $('list').innerHTML = shown.length ? shown.map(logHtml).join('')
    : q ? `<div class="empty"><b>${t('notFound')}</b>${t('notFoundSub')}</div>`
      : `<div class="empty"><b>${t('noLogs')}</b>${t('noLogsSub')}</div>`;

  const sk = all.filter(x => x.newSkill);
  $('skills').innerHTML = sk.length ? `<ul class="skills">${sk.map(x => `<li><time>${md(x.date)}</time><span>${esc(x.newSkill)}</span></li>`).join('')}</ul>`
    : `<div class="empty">${t('skillsEmpty')}</div>`;

  const th = {}; for (const x of [...all].reverse()) if (x.theme) (th[themeL(x.theme)] ??= []).push(x); // 同じテーマ（言語違いも）をまとめる
  const tl = Object.entries(th).sort((a, b) => b[1].at(-1).date.localeCompare(a[1].at(-1).date)).slice(0, 8);
  $('growthBox').innerHTML = tl.length ? tl.map(([k, l]) => { const last = l.at(-1); return `<button type="button" class="tm" data-q="${esc(k)}"><b>${esc(k)}</b><span class="num">${t('spotTimes', { n: l.length })}${last.ach ? ' · ' + lvL('ach', last.ach) : ''}</span>
    <span class="dots" aria-hidden="true">${l.slice(-12).map(x => `<i style="height:${x.ach ? x.ach / 5 * 100 : 10}%;opacity:${x.ach ? 1 : .25}"></i>`).join('')}</span></button>`; }).join('')
    : `<div class="empty">${t('growthEmpty')}</div>`;

  const by = {}; for (const x of all) { const o = (by[x.spot] ??= { n: 0, r: 0, rn: 0 }); o.n++; if (x.rate) { o.r += x.rate; o.rn++; } }
  const sp = Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 8), max = sp[0]?.[1].n || 1;
  $('spots').innerHTML = sp.length ? sp.map(([k, o]) => `<div class="spot"><span>${esc(nameL(k))}</span><span class="barx"><i style="width:${o.n / max * 100}%"></i></span><span class="num">${t('spotTimes', { n: o.n })}${o.rn ? ' · ★' + (o.r / o.rn).toFixed(1) : ''}</span></div>`).join('')
    : `<div class="empty">${t('spotsEmpty')}</div>`;
  drawWave();
}
function logHtml(x) {
  const d = new Date(x.date + 'T00:00');
  const time = x.start ? x.start + (x.end ? '–' + x.end : '') : optL(x.timeOfDay || '');
  const swell = [x.swellDir ? t('swellOf', { d: optL(x.swellDir) }) : '', x.period ? t('sec', { n: x.period }) : ''].filter(Boolean).join(' ');
  const wind = [optL(x.wind || ''), x.windStr && x.windStr !== '無風' ? t('windOf', { s: optL(x.windStr) }) : optL(x.windStr || '')].filter(Boolean).join(' ');
  const meta = [x.mins ? fmtH(x.mins) : '', optL(x.weather || ''), swell, wind, optL(x.tide || ''), nameL(x.board), optL(x.stance || '')].filter(Boolean).map(esc).join(' · ');
  const ap = n => (x.approx ? t('about') : '') + n; // 「だいたい」のときは「約」を付ける
  const counts = [x.takeoffs != null && x.takeoffs !== 0 ? t('tries', { n: ap(x.takeoffs) }) : '', x.caught ? t('caughtN', { n: ap(x.caught) }) : '', x.rides ? t('ridesN', { n: ap(x.rides) }) : ''].filter(Boolean).join(' / ');
  const wt = x.waveType ? `<span class="pill ${x.waveType === 'A中心' ? 'a' : x.waveType === 'B中心' ? 'b' : ''}">${esc(optL(x.waveType))}</span>` : '';
  const L = (label, v) => v ? `<p class="line"><small>${label}</small>${esc(v)}</p>` : '';
  const del = confirmId === x.id;
  return `<article class="log" id="log-${esc(x.id)}"><div class="when"><b>${d.getMonth() + 1}/${d.getDate()}</b><span>(${DOW[d.getDay()]}) ${esc(time)}</span></div>
  <div><h3>${esc(nameL(x.spot) || t('pinned'))}${x.best ? `<span class="pill best">${t('bestPill')}</span>` : ''}${x.pending ? `<span class="pill wait">${t('pendingTag')}</span>` : ''}${x.sizeFt || x.size ? `<span class="pill">${esc(x.sizeFt || optL(x.size))}</span>` : ''}${wt}</h3>
  ${x.dateNote ? `<p class="note">※ ${esc(x.dateNote)}</p>` : ''}
  ${meta ? `<p class="meta">${meta}</p>` : ''}
  ${counts ? `<p class="meta">${esc(counts)}${x.paddle ? ' · ' + esc(t('paddleOf', { s: lvL('paddle', x.paddle) })) : ''}</p>` : ''}
  ${x.theme ? `<p class="line"><small>${t('themeL')}</small>${esc(themeL(x.theme))}${x.ach ? `<span class="tag">${esc(lvL('ach', x.ach))}</span>` : ''}</p>` : ''}
  ${L(t('longestL'), [x.longestSec ? t('sec', { n: x.longestSec }) : '', x.longest].filter(Boolean).join(' · '))}${x.falls?.length ? L(t('fallsL'), x.falls.map(optL).join(t('listSep'))) : ''}
  ${L(t('newSkillL'), x.newSkill)}${L(t('growthL'), x.growth)}${L(t('nextL'), x.next)}
  ${x.memo ? `<p class="memo">${esc(x.memo)}</p>` : ''}
  ${x.body ? `<p class="body">${esc(t('bodyL', { s: x.body }))}</p>` : ''}
  ${L(t('englishL'), x.english)}${L(t('forecastL'), x.forecast)}
  ${x.media?.length ? `<div class="media" style="margin-top:8px">${x.media.map(m => thumbHtml(m, false)).join('')}</div>` : ''}
  ${x.cond ? `<p class="cline">🌊 ${esc(condText(x.cond).join(' · '))}${x.feel ? ` · ${esc(t('feltAs', { f: optL(x.feel) }))}` : ''}<br><small>${esc(t('srcLabel', { s: (x.cond.src || []).join(' / ') }))} · ${t('condNote')}</small></p>` : ''}
  ${coachHtml(x)}
  <div class="foot2">${x.rate ? `<span class="st" aria-label="${t('rateAria', { n: x.rate })}">${'★'.repeat(x.rate)}${'☆'.repeat(5 - x.rate)}</span>` : '<span></span>'}
  <span><button class="mini" data-edit="${esc(x.id)}">${t('edit')}</button> <button class="mini${del ? ' warn' : ''}" data-del="${esc(x.id)}">${del ? t('delSure') : t('del')}</button></span></div>
  </div></article>`;
}
$('q').addEventListener('input', () => {
  // ブラウザのパスワード自動入力が、検索欄にメールアドレスを入れてしまうことがある → それなら消す
  if (user && $('q').value.trim().toLowerCase() === (user.email || '').toLowerCase()) $('q').value = '';
  render();
});
$('growthBox').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { $('q').value = b.dataset.q; render(); $('h-log').scrollIntoView({ behavior: 'smooth' }); } });
$('list').addEventListener('toggle', e => { const d = e.target; if (d.dataset?.adv) d.open ? openAdv.add(d.dataset.adv) : openAdv.delete(d.dataset.adv); }, true);
$('list').addEventListener('click', async e => {
  if (e.target.closest('[data-view]')) return openViewer(e);
  const t = e.target.closest('button'); if (!t) return; // ※この中の t はボタン（文字の t() は window.T で呼ぶ）
  const ds = t.dataset;
  const rid = ds.coach || ds.chat || ds.savepaste || ds.hw; if (rid && String(rid).startsWith('q-')) { toast(window.T('pendingWait')); return; }
  if (ds.coach) { openAdv.add(ds.coach); askCoach(ds.coach); return; }
  if (ds.chat) { copyForChat(ds.chat); return; }
  if (ds.savepaste) { savePasted(ds.savepaste); return; }
  if (ds.hw) { setHomework(ds.hw, ds.v); return; }
  if (ds.edit) { const r = items.find(x => x.id === ds.edit); if (r) openForm(r); return; }
  if (ds.del) {
    const id = ds.del;
    if (confirmId !== id) { confirmId = id; render(); setTimeout(() => { if (confirmId === id) { confirmId = null; render(); } }, 4000); return; }
    confirmId = null; const r = items.find(x => x.id === id);
    try { await deleteRec(id); lastDeleted = r; render(); toast(t('deleted'), true); } catch (err) { toast(t('delFail')); }
  }
});
function goTo(id) { setTimeout(() => document.getElementById('log-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); }

/* ⑦ うねりの絵 ― 最近の「立って滑れた本数」を線でつないで、海の断面のように描く */
const svg = $('wave'), fig = $('fig');
function drawWave() {
  const W = fig.clientWidth, H = fig.clientHeight; if (!W) return;
  const recent = sorted().slice(0, 16).reverse();
  const vals = recent.map(x => x.rides ?? x.caught ?? 0);
  const real = vals.filter(v => v > 0).length >= 2;
  const data = real ? vals : [1, 2, 1, 3, 2, 1, 2, 1];
  $('figcap').textContent = real ? t('waveCap', { n: data.length }) : t('waveEmpty');
  const n = data.length, step = W / (n - 1), mx = Math.max(3, ...data), y = v => H - 16 - (v / mx) * (H - 40);
  const pts = data.map((v, i) => [i * step, y(v)]);
  const line = off => { let d = `M${-30 + off},${pts[0][1]} L${pts[0][0] + off},${pts[0][1]}`;
    for (let i = 1; i < n; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], m = (x0 + x1) / 2 + off; d += ` C${m},${y0} ${m},${y1} ${x1 + off},${y1}`; }
    return d + ` L${W + 30 + off},${pts[n - 1][1]}`; };
  const d = line(0), area = d + ` L${W + 30},${H} L-30,${H} Z`, back = line(step * .45) + ` L${W + 30 + step * .45},${H} L-30,${H} Z`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  // 色は時間帯の海（--sea2・--wav）→ 下で透明になって背景に溶ける。var() は style に書く（属性だと効かないため）
  svg.innerHTML = `<defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sea2)"/><stop offset="1" style="stop-color:var(--sea2);stop-opacity:0"/></linearGradient></defs>
  <path d="${back}" style="fill:var(--wav)" opacity=".55" transform="translate(0,10)"/>
  <path d="${area}" fill="url(#g1)"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"/>
  ${real ? pts.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="3.5" fill="#fff"/>`).join('') : ''}
`;
}
// 時間帯（早朝 4〜10時／昼 10〜16時／夕方・夜 それ以外）を <html data-tod> に付ける → CSS で空の色と差し色が変わる
function setTod() {
  const h = new Date().getHours(), tod = h >= 4 && h < 10 ? 'dawn' : h >= 10 && h < 16 ? 'day' : 'dusk';
  document.documentElement.dataset.tod = tod;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', { dawn: '#24345E', day: '#2E8FD0', dusk: '#2E1A4A' }[tod]);
}
setTod(); setInterval(setTod, 10 * 60 * 1000); // 10分ごとに確かめる
new ResizeObserver(drawWave).observe(fig);

/* ⑧ AIコーチ ― 記録とプロフィールを「指示書（prompt）」にまとめて、Gemini（自動）か いつものAI（コピペ）に渡す
   ここの文章を書き換えると、コーチの性格や答え方が変わります                                   */
// 1回分の記録を「項目名：値」の形にまとめる（項目名・選択肢は選んだ言語で。空の項目は省く）
const brief = r => {
  const o = [['date', r.date + (r.dateNote ? ` (${r.dateNote})` : '')], ['time', r.start ? `${r.start}–${r.end || ''}` : optL(r.timeOfDay || '')],
    ['spot', nameL(r.spot)], ['board', nameL(r.board)], ['stance', optL(r.stance || '')], ['weather', optL(r.weather || '')], ['size', r.sizeFt || optL(r.size || '')],
    ['swellDir', optL(r.swellDir || '')], ['period', r.period], ['wind', [r.wind, r.windStr].filter(Boolean).map(optL).join(' ')], ['tide', optL(r.tide || '')],
    ['forecast', r.forecast], ['theme', themeL(r.theme)], ['ach', r.ach ? `${r.ach}/5 (${lvL('ach', r.ach)})` : ''], ['takeoffs', r.takeoffs && r.approx ? t('about') + r.takeoffs : r.takeoffs], ['caught', r.caught && r.approx ? t('about') + r.caught : r.caught],
    ['rides', r.rides && r.approx ? t('about') + r.rides : r.rides], ['best', r.best ? t('bestPill') : ''],
    ['cond', r.cond ? condText(r.cond).join(' · ') + ' (' + t('condNote') + ')' : ''], ['feel', r.feel ? optL(r.feel) : ''], ['waveType', optL(r.waveType || '')], ['paddle', r.paddle ? lvL('paddle', r.paddle) : ''], ['longest', [r.longestSec ? t('sec', { n: r.longestSec }) : '', r.longest].filter(Boolean).join(' · ')],
    ['falls', (r.falls || []).map(optL).join(t('listSep'))], ['newSkill', r.newSkill], ['growth', r.growth], ['next', r.next], ['memo', r.memo],
    ['body', r.body], ['english', r.english], ['rate', r.rate ? r.rate + '/5' : '']];
  const out = {};
  for (const [k, v] of o) if (!(v === '' || v == null || v === 0 && k !== 'rides')) out[fld(k)] = v;
  return out;
};
function buildPrompt(x, forChat) {
  const key = r => r.date + (r.start || '');
  const past = sorted().filter(r => r.id !== x.id && key(r) <= key(x));
  const same = x.theme ? past.filter(r => themeKey(r.theme) === themeKey(x.theme)).slice(0, 5) : [];
  const other = past.filter(r => !same.includes(r)).slice(0, 4);
  const prev = past[0];
  // 指示書の文章そのものは i18n.js の _prompt にある（言語ごとに、答えてほしい言語で書いてある）
  const p = profile, P = k => p[k] ? `- ${t('pf_' + k)}: ${p[k].replace(/\n/g, ' / ')}\n` : '';
  const J = r => JSON.stringify(brief(r)), none = pt('none');
  return `${pt('coachIntro')}

${pt('coachRules')}

${forChat ? pt('outChat') : pt('outJson')}

${pt('profile')}
${['level', 'spots', 'stance', 'board', 'waveAB', 'canDo', 'issues', 'goals'].map(P).join('')}
${pt('today')}
${J(x)}

${pt('prev')}
${prev ? J(prev) : none}

${pt('same', { t: themeL(x.theme) || pt('noTheme') })}
${same.length ? same.map(J).join('\n') : none}

${pt('other')}
${other.length ? other.map(J).join('\n') : none}`;
}

/* Gemini（無料枠）に聞く */
async function gemini(model, key, parts) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(j.error?.message || 'HTTP ' + res.status); e.status = res.status; throw e; }
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) { const e = new Error(j.promptFeedback?.blockReason ? 'blocked' : 'empty'); throw e; }
  return text;
}
// 使えるFlashモデルの一覧を、新しい順に取ってくる（lite=true なら軽い lite 版も後ろに入れる）
async function listFlash(key, lite = false) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } });
  const j = await res.json(); if (!res.ok) throw new Error(j.error?.message || 'models');
  const names = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', ''))
    .filter(n => /flash/.test(n) && !/(tts|live|image|audio|exp|preview|thinking|embed|transcribe)/.test(n) && (lite || !/lite/.test(n)));
  const ver = n => +(n.match(/(\d+(?:\.\d+)?)/)?.[1] || 0);
  const isLite = n => /lite/.test(n) ? 1 : 0;
  names.sort((a, b) => isLite(a) - isLite(b) || ver(b) - ver(a) || a.length - b.length); // 通常版→lite版、それぞれ新しい順
  return names;
}
async function pickModel(key) { // 使えるFlashモデルを自動で探す（モデル名は時々変わるため）
  const names = await listFlash(key);
  if (!names[0]) throw new Error(t('noModel'));
  return names[0];
}
// 「混んでいる・回数オーバー」のエラーかどうか（503 high demand / 429 / 500）
const isBusy = e => [429, 500, 503].includes(e.status) || /high demand|overloaded|unavailable|exhausted/i.test(e.message || '');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function askGemini(parts) {
  const key = store.get('namilog-gkey'); if (!key) throw new Error('nokey');
  let model = store.get('namilog-gmodel') || DEFAULT_MODEL;
  try { return await gemini(model, key, parts); }
  catch (e) {
    // モデルが見つからない → 使えるモデルを探して、設定ごと差し替える
    if (e.status === 404 || /not found|not supported/i.test(e.message)) {
      model = await pickModel(key); store.set('namilog-gmodel', model);
      return await gemini(model, key, parts);
    }
    if (!isBusy(e)) throw e;
    // 混んでいる → 2秒待って同じモデルでもう1回
    await wait(2000);
    try { return await gemini(model, key, parts); } catch (e2) { if (!isBusy(e2)) throw e2; }
    // まだ混んでいる → 別のflash系（lite版も含む）を順に最大3つ試す。設定のモデルは変えない（一時的な混雑のため）
    const others = (await listFlash(key, true).catch(() => [])).filter(n => n !== model).slice(0, 3);
    const tried = [model];
    for (const m of others) {
      tried.push(m);
      try { return await gemini(m, key, parts); }
      catch (e3) { if (!isBusy(e3) && e3.status !== 404) throw e3; }
    }
    // 全部だめなら、どのモデルを試したかを添えてエラーを出す（原因を調べやすくするため）
    e.busy = true;
    e.message = t('busyAll', { m: tried.join(', ') });
    throw e;
  }
}
const toB64 = blob => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ng; r.readAsDataURL(blob); });
const parseJson = t => { const s = t.replace(/^```(?:json)?\s*|\s*```$/g, ''); try { return JSON.parse(s); } catch (e) { const m = s.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; } };

async function askCoach(id) {
  const x = items.find(r => r.id === id); if (!x || coachBusy[id]) return;
  if (!store.get('namilog-gkey')) { coachErr[id] = t('noKey'); render(); return; }
  coachBusy[id] = true; delete coachErr[id]; render();
  try {
    const parts = [{ text: buildPrompt(x, false) }];
    let n = 0;
    for (const m of (x.media || []).filter(m => m.kind === 'image').slice(0, 3)) {
      try { await signMedia([m]); const b = await (await fetch(urlCache[m.path])).blob(); parts.push({ inline_data: { mime_type: b.type || 'image/jpeg', data: await toB64(b) } }); n++; } catch (e) {}
    }
    const out = parseJson(await askGemini(parts));
    if (!out || (!out.happened && !out.actions)) throw new Error('empty');
    const advice = { source: 'gemini', happened: String(out.happened || ''), causes: (out.causes || []).slice(0, 4).map(String),
      actions: (out.actions || []).slice(0, 3).map(a => ({ title: String(a?.title || ''), detail: String(a?.detail || '') })),
      homework: (out.homework || []).slice(0, 3).map(String), photo: n ? String(out.photo || '') : '', safety: String(out.safety || ''), photos: n, at: Date.now() };
    await saveRec({ ...items.find(r => r.id === id), advice });
    openAdv.add(id);
  } catch (e) {
    const m = e.message || '';
    coachErr[id] = e.busy ? m // 混雑で全モデルだめだったとき：試したモデル名入りのメッセージをそのまま出す
      : e.status === 429 || /quota|exhausted/i.test(m) ? t('quota')
      : e.status === 400 && /key/i.test(m) || e.status === 403 ? t('badKey')
      : m === 'blocked' ? t('blocked') : t('recvFail', { e: m.slice(0, 80) });
  }
  delete coachBusy[id]; render();
}
/* いつものAIに聞く（コピペ）― 指示書をコピー → ChatGPT・Claude・Geminiなど自分のAIに貼る → 答えをここに貼って保存
   キーもお金もいらない。使う人それぞれのAIアカウントで答えてもらう                                       */
async function copyForChat(id) {
  const x = items.find(r => r.id === id); if (!x) return;
  const imgs = (x.media || []).filter(m => m.kind === 'image').length;
  const text = buildPrompt(x, true) + (imgs ? '\n\n' + pt('photosNote', { n: imgs }) : '');
  try { await navigator.clipboard.writeText(text); toast(t('copied')); }
  catch (e) { toast(t('copyFail')); }
  pasteOpen = id; render();
}
async function savePasted(id) {
  const ta = document.getElementById('paste-' + id); const text = ta?.value.trim(); if (!text) return;
  try { await saveRec({ ...items.find(r => r.id === id), advice: { source: 'paste', text, at: Date.now() } }); pasteOpen = null; openAdv.add(id); render(); toast(t('adviceSaved')); }
  catch (e) { toast(t('saveFail', { e: e.message || 'error' })); }
}
async function setHomework(id, text) {
  const r = items.find(x => x.id === id); if (!r) return;
  try { await saveRec({ ...r, next: r.next === text ? '' : text }); render(); toast(r.next === text ? t('hwOff') : t('hwSet')); } catch (e) { toast(t('saveFail', { e: e.message || 'error' })); }
}
function coachHtml(x) {
  const a = x.advice, busy = coachBusy[x.id], err = coachErr[x.id];
  let h = '';
  if (a) {
    const d = new Date(a.at);
    const pasted = a.source === 'paste' || a.source === 'claude'; // 'claude' は前の版で保存したもの
    const body = pasted ? `<p class="free">${esc(a.text)}</p>` : `
      ${a.happened ? `<h4>${t('happened')}</h4><p>${esc(a.happened)}</p>` : ''}
      ${a.causes?.length ? `<h4>${t('causes')}</h4><ul>${a.causes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      ${a.actions?.length ? `<h4>${t('actions')}</h4><ol>${a.actions.map(p => `<li><b>${esc(p.title)}</b>${esc(p.detail)}</li>`).join('')}</ol>` : ''}
      ${a.photo ? `<h4>${t('fromPhoto')}</h4><p>${esc(a.photo)}</p>` : ''}
      ${a.safety ? `<p class="body">${esc(a.safety)}</p>` : ''}
      ${a.homework?.length ? `<h4>${t('tapHw')}</h4><div class="hwc">${a.homework.map(v => `<button type="button" class="${x.next === v ? 'on' : ''}" data-hw="${esc(x.id)}" data-v="${esc(v)}">${x.next === v ? '✓ ' : ''}${esc(v)}</button>`).join('')}</div>` : ''}`;
    h += `<details class="coach" data-adv="${esc(x.id)}" ${openAdv.has(x.id) ? 'open' : ''}><summary data-open="${esc(t('show'))}" data-close="${esc(t('hide'))}">${t('coachAdvice')}</summary><div class="cb">${body}
      <small class="note">${d.getMonth() + 1}/${d.getDate()} · ${pasted ? t('viaChat') : t('viaCoach')}${a.photos ? ' · ' + t('photosUsed', { n: a.photos }) : ''} · ${t('generalAdvice')}</small></div></details>`;
  }
  if (busy) h += `<p class="thinking"><i></i>${t('thinking')}</p>`;
  else h += `<div class="asks"><button type="button" class="ask" data-coach="${esc(x.id)}">${a ? t('askAgain') : t('askCoach')}</button><button type="button" class="ask" data-chat="${esc(x.id)}">${t('askChat')}</button></div>`;
  if (err) h += `<p class="err">${esc(err)}</p>`;
  if (pasteOpen === x.id) h += `<div class="paste"><p>${t('pasteHelp')}</p>
    <textarea id="paste-${esc(x.id)}" placeholder="${esc(t('pastePh'))}"></textarea><button type="button" class="btn pri" data-savepaste="${esc(x.id)}">${t('saveAdvice')}</button></div>`;
  return h;
}

/* ⑨ 設定画面 */
const PF = ['level', 'spots', 'stance', 'board', 'waveAB', 'canDo', 'issues', 'goals', 'gear', 'why'];
function openSettings() {
  $('gKey').value = store.get('namilog-gkey'); $('gModel').value = store.get('namilog-gmodel') || DEFAULT_MODEL; $('gMsg').textContent = '';
  const f = $('profileForm'); for (const k of PF) f[k].value = profile[k] || '';
  drawPlaces();
  $('whoami').textContent = user ? t('loggedInAs', { e: user.email }) : '';
  $('settings').hidden = false; document.body.style.overflow = 'hidden';
}
$('openSettings').addEventListener('click', openSettings);
$('closeSettings').addEventListener('click', () => { $('settings').hidden = true; document.body.style.overflow = ''; });
$('gSave').addEventListener('click', async () => {
  store.set('namilog-gkey', $('gKey').value.trim()); store.set('namilog-gmodel', $('gModel').value.trim() || DEFAULT_MODEL);
  if (!$('gKey').value.trim()) { $('gMsg').textContent = t('keyCleared'); return; }
  $('gMsg').textContent = t('testing');
  try { await askGemini([{ text: 'Return only this JSON: {"ok":true}' }]); $('gMsg').textContent = t('connected', { m: store.get('namilog-gmodel') }); $('gModel').value = store.get('namilog-gmodel'); }
  catch (e) { $('gMsg').textContent = t('notConnected', { e: (e.message || '').slice(0, 120) }); }
});
$('profileForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, p = { ...profile };
  for (const k of PF) p[k] = f[k].value.trim();
  try { await saveProfile(p); toast(t('pfSaved')); } catch (err) { toast(t('saveFail', { e: err.message || 'error' })); }
});
/* ボードとポイントの登録 ― プロフィールの boards（名前の一覧）と mySpots（名前・エリア・座標）に保存する
   消しても、これまでの記録に入っている名前は変わらない                                        */
function drawPlaces() {
  const row = (kind, i, name, sub) => `<li><span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><button type="button" class="mini" data-rmplace="${kind}" data-i="${i}" aria-label="${esc(t('rmPlace', { n: name }))}">×</button></li>`;
  $('boardRows').innerHTML = myBoards().map((b, i) => row('boards', i, b)).join('') || `<li class="note">${t('noBoards')}</li>`;
  $('spotRows').innerHTML = mySpots().map((s, i) => row('mySpots', i, s.name, [s.area, s.lat != null ? `${s.lat}, ${s.lng}` : ''].filter(Boolean).join(' · '))).join('');
  $('presetSpots').textContent = t('presetSpots', { s: SPOTS.map(s => s.name).join(t('listSep')) });
}
async function savePlaces(patch) { // 成功したら true
  try { await saveProfile({ ...profile, ...patch }); drawPlaces(); render(); if (!form.hidden) drawPicks(); return true; }
  catch (e) { toast(t('placeFail', { e: e.message || 'error' })); return false; }
}
$('boardForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, name = f.boardName.value.trim(); if (!name) return;
  if (myBoards().some(b => sameName(b, name))) { toast(t('dupPlace')); return; }
  if (await savePlaces({ boards: [...myBoards(), name] })) f.reset();
});
$('spotForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, name = f.spotName.value.trim(), area = f.spotArea.value.trim(), pos = f.spotPos.value.trim(); if (!name) return;
  if ([...mySpots(), ...SPOTS].some(s => sameName(s.name, name))) { toast(t('dupPlace')); return; }
  const s = { name }; if (area) s.area = area;
  if (pos) { // 「21.27, -157.82」の形（地図アプリからコピーした座標）だけ受け付ける
    const m = pos.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*[,、\s]\s*(-?\d+(?:\.\d+)?)\s*\)?$/);
    if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) { toast(t('badPos')); return; }
    s.lat = +(+m[1]).toFixed(5); s.lng = +(+m[2]).toFixed(5);
  }
  if (await savePlaces({ mySpots: [...mySpots(), s] })) f.reset();
});
$('places').addEventListener('click', e => {
  const b = e.target.closest('[data-rmplace]'); if (!b) return;
  const k = b.dataset.rmplace; savePlaces({ [k]: (profile[k] || []).filter((_, i) => i !== +b.dataset.i) });
});

/* これまでの記録を取り込む ― アプリを使う前のメモを貼る → AIが記録の形に分ける → 確認して保存
   AIは「AIコーチ（Gemini）」でも「いつものAI（コピペ）」でもOK。書いていないことは空欄のまま */
let impData = null, impDup = []; // AIが変換した結果（保存前の確認用）と「同じ日・同じ場所の記録がもうあるか」
function importPrompt(memo) {
  const ch = k => OPT[k].map(optL).join(' / ');                 // 選択肢を「A / B / C」の形で並べる（選んだ言語で）
  const d = k => TX._impf?.[k] ?? EN._impf?.[k] ?? '';         // 各項目の説明
  return `${pt('impIntro')}

${pt('impRules', { today: today() })}

${pt('impFormat')}
{"sessions":[{
 "date":"${d('date')}", "dateNote":"${d('dateNote')}", "spot":"${d('spot')}", "start":"${d('start')}", "end":"${d('end')}", "timeOfDay":"${ch('timeOfDay')}",
 "spot":"${d('spot')}", "board":"${d('board')}", "stance":"${ch('stance')}", "weather":"${ch('weather')}", "sizeFt":"${ch('sizeFt')}",
 "swellDir":"${ch('swellDir')}", "period":"${d('period')}", "wind":"${ch('wind')}", "windStr":"${ch('windStr')}", "tide":"${ch('tide')}", "forecast":"${d('forecast')}",
 "theme":"${d('theme')}", "ach":"${d('ach')}", "takeoffs":"${d('takeoffs')}", "caught":"${d('caught')}", "rides":"${d('rides')}",
 "waveType":"${ch('waveType')} ${d('waveTypeNote')}", "paddle":"${d('paddle')}", "longestSec":"${d('longestSec')}", "longest":"${d('longest')}",
 "falls":["${d('falls')}: ${ch('falls')}"], "newSkill":"${d('newSkill')}", "growth":"${d('growth')}", "next":"${d('next')}",
 "memo":"${d('memo')}", "body":"${d('body')}", "english":"${d('english')}", "rate":"${d('rate')}"
}],
"profile":{${PF.map(k => `"${k}":"${t('pf_' + k)}"`).join(', ')}}}

${pt('impNotes')}
${memo}`;
}
// 英語などの表示名（Waist など）で返ってきた選択肢を、保存用の日本語（腰）に戻す
const OPT_BACK = {};
for (const L of Object.values(I18N)) for (const [ja, label] of Object.entries(L._opt || {})) OPT_BACK[label.toLowerCase()] = ja;
const optBack = v => { const s = v == null ? '' : String(v).trim(); return OPT_BACK[s.toLowerCase()] ?? s; };
// AIの答えを、アプリで使える形に整える（知らない項目や、選択肢にない言葉は捨てる）
function cleanImport(o) {
  const out = { sessions: [], profile: {} };
  const txt = v => v == null ? '' : String(v).trim();
  const hhmm = v => { const m = txt(v).match(/^(\d{1,2}):(\d{2})$/); return m ? pad(m[1]) + ':' + m[2] : ''; };
  for (const s of Array.isArray(o?.sessions) ? o.sessions : []) {
    const r = { date: /^\d{4}-\d{2}-\d{2}$/.test(txt(s.date)) ? txt(s.date) : '' };
    for (const k of ['dateNote', 'spot', 'board', 'period', 'forecast', 'theme', 'longest', 'newSkill', 'growth', 'next', 'memo', 'body', 'english']) if (txt(s[k])) r[k] = txt(s[k]);
    for (const k of ['start', 'end']) if (hhmm(s[k])) r[k] = hhmm(s[k]);
    if (r.start && r.end) r.mins = minutesBetween(r.start, r.end);
    for (const k of ['takeoffs', 'caught', 'rides', 'longestSec']) if (txt(s[k]) && Number.isFinite(+s[k])) r[k] = Math.max(0, Math.round(+s[k]));
    for (const k of ['ach', 'paddle', 'rate']) { const n = Math.round(+s[k]); if (n >= 1 && n <= 5) r[k] = n; }
    for (const k of ['timeOfDay', 'stance', 'weather', 'size', 'swellDir', 'wind', 'windStr', 'tide', 'waveType']) { const v = optBack(s[k]); if (OPT[k].includes(v)) r[k] = v; }
    // ft の書き方の揺れ（2-3ft、2 - 3 feet など）をそろえる
    const ft = txt(s.sizeFt).replace(/\s*[-~〜]\s*/, '–').replace(/\s*(ft|feet)?\.?$/i, ' ft'); if (OPT.sizeFt.includes(ft)) r.sizeFt = ft;
    const falls = (Array.isArray(s.falls) ? s.falls : []).map(optBack).filter(v => OPT.falls.includes(v)); if (falls.length) r.falls = falls;
    if (Object.keys(r).length > 1 || r.date) out.sessions.push(r);
  }
  for (const k of PF) if (txt(o?.profile?.[k])) out.profile[k] = txt(o.profile[k]);
  return out;
}
function setImport(o) { // 変換結果を受け取って、確認画面を出す
  impData = cleanImport(o);
  impDup = impData.sessions.map(s => items.some(x => x.date === s.date && x.spot === s.spot));
  const n = impData.sessions.length, pf = Object.keys(impData.profile).length;
  $('impMsg').textContent = n || pf ? t('impFound', { n, p: pf ? t('impPlusPf') : '' }) : t('impNone');
  drawImport();
}
function drawImport() {
  const box = $('impPreview'); if (!impData) { box.innerHTML = ''; return; }
  const { sessions, profile: pf } = impData, pfKeys = PF.filter(k => pf[k]);
  const sum = s => Object.entries(brief(s)).filter(([k]) => k !== fld('date') && k !== fld('spot')).map(([k, v]) => `${k}: ${v}`).join(' / ');
  const row = (s, i) => `<div class="paste">
      <label style="display:flex;gap:8px;align-items:center;font-weight:700"><input type="checkbox" data-impon="${i}" ${impDup[i] ? '' : 'checked'}> ${t('impNth', { n: i + 1 })}${impDup[i] ? `<span class="tag">${t('impDup')}</span>` : ''}</label>
      <label class="f">${t('date')}<input type="date" data-impdate="${i}" value="${esc(s.date)}"></label>
      <label class="f">${t('spot')}<input type="text" data-impspot="${i}" value="${esc(s.spot || '')}"></label>
      ${s.dateNote ? `<p class="note">※ ${esc(s.dateNote)}</p>` : ''}
      <p class="hint">${esc(sum(s).slice(0, 300)) || t('impOther')}</p></div>`;
  box.innerHTML = (sessions.length || pfKeys.length) ? `<div class="gbody">
    <p class="hint">${t('impCheck')}</p>
    ${sessions.map(row).join('')}
    ${pfKeys.length ? `<div class="paste"><label style="display:flex;gap:8px;align-items:center;font-weight:700"><input type="checkbox" id="impPf" checked> ${t('impPf')}</label>
      <p class="hint">${pfKeys.map(k => esc(t('pf_' + k))).join(t('listSep'))}</p></div>` : ''}
    <button class="btn pri" type="button" id="impSave">${t('impSave')}</button></div>` : '';
}
async function saveImport() {
  const box = $('impPreview'), q = s => box.querySelector(s);
  const rows = impData.sessions.map((s, i) => ({ ...s, date: q(`[data-impdate="${i}"]`).value, spot: q(`[data-impspot="${i}"]`).value.trim() }))
    .filter((_, i) => q(`[data-impon="${i}"]`).checked);
  const usePf = q('#impPf')?.checked;
  if (!rows.length && !usePf) { toast(t('impNothing')); return; }
  if (rows.some(r => !r.date || !r.spot)) { toast(t('impMissing')); return; }
  q('#impSave').disabled = true;
  try {
    for (const r of rows) await saveRec({ ...r, updated: Date.now() });
    if (usePf) { const p = { ...profile }; for (const k of PF) if (!p[k] && impData.profile[k]) p[k] = impData.profile[k]; await saveProfile(p); }
    impData = null; $('impText').value = ''; $('impAnswer').value = ''; $('impPaste').hidden = true; $('impMsg').textContent = '';
    drawImport(); render(); openSettings();
    toast(t('impDone', { n: rows.length, p: usePf ? t('impPlusPf') : '' }));
  } catch (e) { toast(t('saveFail', { e: e.message || 'error' })); q('#impSave').disabled = false; }
}
const impMemo = () => { const s = $('impText').value.trim(); if (!s) $('impMsg').textContent = t('impNeedMemo'); return s; };
$('impAi').addEventListener('click', async () => { // AIコーチ（Gemini）で自動変換
  const memo = impMemo(); if (!memo) return;
  if (!store.get('namilog-gkey')) { $('impMsg').textContent = t('impNoKey'); return; }
  const b = $('impAi'); b.disabled = true; $('impMsg').textContent = t('impWorking');
  try { const o = parseJson(await askGemini([{ text: importPrompt(memo) }])); if (!o) throw new Error(t('impUnread')); setImport(o); }
  catch (e) { $('impMsg').textContent = t('impFail', { e: (e.message || '').slice(0, 120) }); }
  b.disabled = false;
});
$('impCopy').addEventListener('click', async () => { // いつものAI（コピペ）で変換
  const memo = impMemo(); if (!memo) return;
  try { await navigator.clipboard.writeText(importPrompt(memo)); toast(t('copied')); } catch (e) { toast(t('copyFail')); }
  $('impPaste').hidden = false; $('impMsg').textContent = '';
});
$('impLoad').addEventListener('click', () => {
  let o = null; try { o = parseJson($('impAnswer').value.trim()); } catch (e) {}
  if (!o) { $('impMsg').textContent = t('impBadPaste'); return; }
  setImport(o);
});
$('impPreview').addEventListener('click', e => { if (e.target.id === 'impSave') saveImport(); });
$('copyCsv').addEventListener('click', async () => {
  // 見出しは選んだ言語。選択肢も表示名にする（数字の項目はそのまま）
  const cols = ['date', 'start', 'end', 'timeOfDay', 'spot', 'board', 'stance', 'weather', 'sizeFt', 'size', 'swellDir', 'period', 'wind', 'windStr', 'tide', 'forecast',
    'theme', 'ach', 'takeoffs', 'caught', 'rides', 'waveType', 'paddle', 'longestSec', 'longest', 'falls', 'newSkill', 'growth', 'next', 'memo', 'body', 'english', 'rate', 'approx', 'best', 'feel', 'lat', 'lng', 'cond'];
  const c = v => '"' + String(Array.isArray(v) ? v.map(optL).join(t('listSep')) : optL(v ?? '')).replace(/"/g, '""') + '"';
  const csv = [cols.map(fld).join(','), ...sorted().map(r => cols.map(k => c(k === 'spot' || k === 'board' ? nameL(r[k]) : k === 'theme' ? themeL(r[k]) : k === 'lat' || k === 'lng' ? r.pos?.[k] : k === 'cond' ? (r.cond ? condText(r.cond).join(' · ') : '') : r[k])).join(','))].join('\n');
  try { await navigator.clipboard.writeText(csv); toast(t('csvCopied')); } catch (e) { toast(t('copyFail')); }
});
$('logout').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });

/* ⑩ 起動 ― 設定を確認 → ログイン → データを読み込んで描く */
async function start() {
  const C = window.NAMILOG_CONFIG || {};
  if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY || !window.supabase) { $('setupView').hidden = false; return; }
  sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  let session = null, err = null;
  try { const r = await withTimeout(sb.auth.getSession(), 8000); session = r.data?.session; err = r.error; } catch (e) { err = e; }
  const cache = readCache();
  const useCache = () => { items = cache.items || []; profile = cache.profile || {}; mergeQueue(); offline = true; };
  if (!session) {
    if (cache && (err || !navigator.onLine)) { user = { id: cache.uid, email: cache.email }; useCache(); $('appView').hidden = false; render(); return; }
    $('loginView').hidden = false; return;
  }
  user = session.user;
  $('appView').hidden = false; render();
  try { await withTimeout(loadAll(), 15000); flushQueue(); }
  catch (e) { if (cache && cache.uid === user.id) useCache(); else setStatus(t('loadFail', { e: e.message || e.code || '' }), true); }
  render();
}
async function auth(signup) {
  const f = $('loginForm'), email = f.email.value.trim(), password = f.password.value;
  if (!email || password.length < 6) { $('loginMsg').textContent = t('needEmailPw'); return; }
  $('loginMsg').textContent = signup ? t('signingUp') : t('loggingIn');
  const { data, error } = signup ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  if (error) { $('loginMsg').textContent = '✗ ' + (error.message.includes('Invalid login') ? t('wrongPw') : error.message); return; }
  if (signup && !data.session) { $('loginMsg').textContent = t('checkMail'); return; }
  location.reload();
}
$('loginForm').addEventListener('submit', e => { e.preventDefault(); auth(false); });
$('signupBtn').addEventListener('click', () => auth(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && user && !offline) loadAll().then(() => { render(); flushQueue(); }).catch(() => {}); });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
start();
}
