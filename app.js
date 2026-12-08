'use strict';

/* ===== Armazenamento ===== */
const K = { progs: 'tr_programs', logs: 'tr_logs', set: 'tr_settings', old: 'tr_program' };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const store = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch { toast('Não consegui salvar no aparelho'); return false; }
};

// Fichas que já vêm no app (aparecem em "Trocar ficha" para adicionar com um toque)
const BUNDLED = [
  { id: 'fase-1-cutting', nome: 'Fase 1 — Cutting', file: 'treino-fase1.json' },
  { id: 'fase-2-hipertrofia', nome: 'Fase 2 — Hipertrofia', file: 'treino-fase2.json' },
];

let programs = load(K.progs, {});     // { fichaId: ficha }
let logs = load(K.logs, {});          // { exercicioId: [ {date, tipo, nome, ...dados} ] }
let settings = load(K.set, {});       // { active: fichaId, inicios: { fichaId: 'YYYY-MM-DD' } }
let program = null;

/* ===== Utilidades ===== */
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const today = () => ymd(new Date());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtShort = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
const fmtLong = s => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const fmtNum = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
const topOf = r => { const m = String(r ?? '').match(/(\d+)\D*$/); return m ? +m[1] : null; };
const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const maxOf = a => a.length ? Math.max(...a) : null;
const progId = p => p.id ? String(p.id) : (slug(p.programa || '') || 'ficha');

/* Migração da versão antiga (uma ficha só) */
(function migrate() {
  settings.inicios = settings.inicios || {};
  const old = load(K.old, null);
  if (old && Array.isArray(old.treinos)) {
    const id = progId(old); old.id = id;
    if (!programs[id]) programs[id] = old;
    if (!settings.active) settings.active = id;
    if (settings.inicio && !settings.inicios[id]) settings.inicios[id] = settings.inicio;
    store(K.progs, programs);
    localStorage.removeItem(K.old);
  }
  delete settings.inicio;
  store(K.set, settings);
  program = programs[settings.active] || null;
})();
const inicioAtual = () => (program && settings.inicios[program.id]) || null;

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

function weekOf(dateStr) {
  const ini = inicioAtual();
  if (!ini) return null;
  const days = Math.round((parseYmd(dateStr) - parseYmd(ini)) / 86400000);
  return days < 0 ? 0 : Math.floor(days / 7) + 1;
}

const entries = id => (logs[id] || []).slice().sort((a, b) => a.date.localeCompare(b.date));
const entryOn = (id, date) => (logs[id] || []).find(e => e.date === date);
const lastBefore = (id, date) => entries(id).filter(e => e.date < date).pop();

function upsert(id, entry) {
  const arr = (logs[id] || []).filter(e => e.date !== entry.date);
  arr.push(entry);
  logs[id] = arr;
  store(K.logs, logs);
}

/* ===== Ícones ===== */
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

/* ===== Gráfico (SVG feito à mão) ===== */
function chart(points, unit) {
  if (!points.length) return '<p class="muted">Sem registros ainda. Salve um treino para começar o gráfico.</p>';
  const W = 340, H = 190, pl = 38, pr = 16, pt = 22, pb = 26;
  const vs = points.map(p => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (lo === hi) { lo -= 1; hi += 1; }
  const padv = (hi - lo) * 0.18; lo -= padv; hi += padv;
  if (lo < 0 && Math.min(...vs) >= 0) lo = 0;
  const n = points.length;
  const x = i => n === 1 ? pl + (W - pl - pr) / 2 : pl + i * (W - pl - pr) / (n - 1);
  const y = v => pt + (hi - v) * (H - pt - pb) / (hi - lo);

  let g = '';
  [0, 0.5, 1].forEach(t => {
    const v = lo + (hi - lo) * t, yy = y(v);
    g += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="#2a2f3a" stroke-dasharray="3 4"/>`;
    g += `<text x="${pl - 6}" y="${yy + 4}" text-anchor="end" font-size="10" fill="#8b93a3">${fmtNum(Math.round(v * 10) / 10)}</text>`;
  });
  const line = points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
  const area = n > 1 ? `<polygon points="${x(0)},${H - pb} ${line} ${x(n - 1)},${H - pb}" fill="url(#gfill)"/>` : '';
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${i === n - 1 ? 4.5 : 3}" fill="${i === n - 1 ? '#fff' : '#4f8cff'}" stroke="#4f8cff" stroke-width="2"/>`).join('');
  const lastP = points[n - 1];
  const lx = Math.min(Math.max(x(n - 1), pl + 20), W - pr - 20);
  const label = `<text x="${lx}" y="${y(lastP.v) - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="#eef1f5">${fmtNum(lastP.v)} ${esc(unit)}</text>`;
  const idx = n > 4 ? [0, Math.floor((n - 1) / 2), n - 1] : n > 1 ? [0, n - 1] : [0];
  const xl = idx.map(i => `<text x="${x(i)}" y="${H - 8}" text-anchor="${i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'}" font-size="10" fill="#8b93a3">${esc(points[i].label)}</text>`).join('');

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de evolução">
    <defs><linearGradient id="gfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8cff" stop-opacity=".35"/><stop offset="1" stop-color="#4f8cff" stop-opacity="0"/></linearGradient></defs>
    ${g}${area}<polyline points="${line}" fill="none" stroke="#4f8cff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}${label}${xl}
  </svg>`;
}

/* ===== Métricas por tipo de exercício ===== */
const METRICS = {
  carga: [
    { label: 'Carga máx', unit: 'kg', f: e => maxOf((e.sets || []).map(s => s.kg).filter(v => v != null)) },
    { label: 'Volume', unit: 'kg', f: e => { const v = (e.sets || []).reduce((t, s) => t + (s.kg || 0) * (s.reps || 0), 0); return v || null; } },
    { label: 'Reps totais', unit: 'reps', f: e => { const v = (e.sets || []).reduce((t, s) => t + (s.reps || 0), 0); return v || null; } },
  ],
  tempo: [{ label: 'Melhor série', unit: 's', f: e => maxOf((e.sets || []).map(s => s.s).filter(v => v != null)) }],
  cardio: [
    { label: 'Tempo', unit: 'min', f: e => e.min },
    { label: 'Distância', unit: 'km', f: e => e.km },
    { label: 'Velocidade', unit: 'km/h', f: e => e.vel ?? (e.km && e.min ? e.km / (e.min / 60) : null) },
  ],
  check: [],
};

function summary(e) {
  if (e.tipo === 'carga') return (e.sets || []).map(s => `${fmtNum(s.kg)}kg×${s.reps ?? '?'}`).join(' · ');
  if (e.tipo === 'tempo') return (e.sets || []).map(s => `${fmtNum(s.s)}s`).join(' · ');
  if (e.tipo === 'cardio') return [
    e.min != null && `${fmtNum(e.min)} min`, e.km != null && `${fmtNum(e.km)} km`,
    e.vel != null && `${fmtNum(e.vel)} km/h`, e.incl != null && `${fmtNum(e.incl)}% incl.`, e.fc != null && `${fmtNum(e.fc)} bpm`,
  ].filter(Boolean).join(' · ');
  return 'Feito';
}

/* ===== Navegação / barra lateral ===== */
function openMenu(open) {
  $('#sidebar').classList.toggle('open', open);
  $('#backdrop').classList.toggle('show', open);
}
$('#menuBtn').addEventListener('click', () => openMenu(!$('#sidebar').classList.contains('open')));
$('#backdrop').addEventListener('click', () => openMenu(false));

function renderNav(active) {
  $('#progName').textContent = program ? (program.programa || 'Minha ficha') : 'Sem ficha';
  $('#switchName').textContent = program ? (program.programa || 'Minha ficha') : 'Escolher ficha';
  const w = weekOf(today());
  $('#progWeek').textContent = program && w ? `Semana ${w} · início ${fmtLong(inicioAtual())}` : '';
  let h = '';
  if (program) {
    program.treinos.forEach(t => {
      const done = t.exercicios.some(ex => entryOn(ex.id, today()));
      h += `<li><a href="#/t/${encodeURIComponent(t.id)}" class="${active === 't/' + t.id ? 'active' : ''}"><span>${esc(t.titulo)}</span>${done ? '<i class="dot" title="Treinado hoje"></i>' : ''}</a></li>`;
    });
    h += '<li class="sep"></li>';
    h += `<li><a href="#/cardio" class="${active === 'cardio' ? 'active' : ''}">Progressão do cardio</a></li>`;
  }
  h += `<li><a href="#/config" class="${active === 'config' ? 'active' : ''}">Configurações</a></li>`;
  $('#navList').innerHTML = h;
}

function setTitle(t) { $('#title').textContent = t; document.title = 'FEfit'; }
function showEditBtn(show) { $('#editBtn').classList.toggle('hidden-btn', !show); }

function route() {
  openMenu(false);
  showEditBtn(false);
  if (draft && !location.hash.endsWith('/' + encodeURIComponent(draft.id))) draft = null;
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  if (!program && h !== 'config') { renderNav(''); return renderWelcome(); }
  const [kind, ...rest] = h.split('/');
  const id = rest.join('/');
  if (kind === 't') {
    const t = program.treinos.find(x => x.id === id);
    if (t) { renderNav('t/' + id); return renderTreino(t); }
  }
  if (kind === 'cardio') { renderNav('cardio'); return renderCardio(); }
  if (kind === 'config') { renderNav('config'); return renderConfig(); }
  const dow = new Date().getDay();
  const t = program.treinos.find(x => x.dia === dow) || program.treinos[0];
  location.replace('#/t/' + encodeURIComponent(t.id));
}
window.addEventListener('hashchange', route);

/* ===== Tela do treino ===== */
function chips(ex, week) {
  const c = [];
  if (ex.series && ex.reps) c.push(`${ex.series} × ${ex.reps}`);
  else if (ex.series) c.push(`${ex.series} séries`);
  else if (ex.reps) c.push(ex.reps);
  if (ex.rir) c.push(`RIR ${ex.rir}`);
  if (ex.descanso) c.push(`Descanso ${ex.descanso}`);
  let h = c.map(x => `<span class="chip">${esc(x)}</span>`).join('');
  if (ex.metas && week != null) {
    const m = ex.metas.find(m => week >= (m.de ?? 1) && (m.ate == null || week <= m.ate));
    if (m) h += `<span class="chip meta">Meta semana ${week}: ${esc(m.valor)}</span>`;
  }
  return h ? `<div class="chips">${h}</div>` : '';
}

function exCard(ex, week) {
  const d = today();
  const todayE = entryOn(ex.id, d);
  const prev = lastBefore(ex.id, d);
  const base = todayE || prev;
  const tipo = ex.tipo || 'carga';
  let body = '';
  let hint = '';

  if (tipo === 'carga' || tipo === 'tempo') {
    const n = ex.series || 1;
    for (let i = 0; i < n; i++) {
      const s = base?.sets?.[i] || {};
      if (tipo === 'carga') {
        body += `<div class="set"><span class="set-n">${i + 1}</span>
          <input inputmode="decimal" data-f="kg" placeholder="kg" value="${fmtNum(s.kg)}" aria-label="Carga série ${i + 1}"><span class="unit">kg</span>
          <input inputmode="numeric" data-f="reps" placeholder="reps" value="${s.reps ?? ''}" aria-label="Repetições série ${i + 1}"><span class="unit">reps</span></div>`;
      } else {
        body += `<div class="set one"><span class="set-n">${i + 1}</span>
          <input inputmode="numeric" data-f="s" placeholder="segundos" value="${fmtNum(s.s)}" aria-label="Tempo série ${i + 1}"><span class="unit">seg</span></div>`;
      }
    }
    if (tipo === 'carga' && prev && !todayE) {
      const top = topOf(ex.reps);
      const sets = prev.sets || [];
      if (top && sets.length >= n && sets.every(s => (s.reps || 0) >= top)) hint = '↑ Bateu o topo da faixa em todas as séries: suba a carga hoje.';
    }
  } else if (tipo === 'cardio') {
    const v = base || {};
    const f = (k, label, mode) => `<label>${label}<input inputmode="${mode}" data-f="${k}" value="${fmtNum(v[k])}"></label>`;
    body = `<div class="fields">${f('min', 'Tempo (min)', 'decimal')}${f('km', 'Distância (km)', 'decimal')}${f('vel', 'Velocidade (km/h)', 'decimal')}${f('incl', 'Inclinação (%)', 'decimal')}${f('fc', 'FC média (bpm)', 'numeric')}</div>`;
  } else {
    body = `<label class="check"><input type="checkbox" data-f="feito" ${todayE ? 'checked' : ''}> Feito hoje</label>`;
  }

  const last = prev ? `<div class="last">Último (${fmtShort(prev.date)}): ${esc(summary(prev))}</div>` : '';
  const btn = tipo === 'check' ? '' : `<button class="btn ${todayE ? 'ok' : 'primary'} full save">${todayE ? '✓ Salvo hoje · atualizar' : 'Salvar'}</button>`;
  const hist = tipo === 'check' ? '' : `<button class="icon-btn clock hist" aria-label="Histórico de ${esc(ex.nome)}">${CLOCK}</button>`;

  return `<div class="card ${todayE ? 'done' : ''}" data-id="${esc(ex.id)}" data-tipo="${tipo}">
    <div class="card-head"><h3>${esc(ex.nome)}${todayE ? '<span class="ok">✓</span>' : ''}</h3>${hist}</div>
    ${chips(ex, weekOf(d))}
    ${ex.nota ? `<div class="exnote">${esc(ex.nota)}</div>` : ''}
    ${hint ? `<div class="hint">${hint}</div>` : ''}
    ${last}${body}${btn}
  </div>`;
}

let currentTreino = null;
let draft = null;   // cópia do treino em edição
function renderTreino(t) {
  currentTreino = t;
  if (draft && draft.id === t.id) return renderEditor();
  setTitle(t.titulo);
  showEditBtn(true);
  const w = weekOf(today());
  let h = t.subtitulo ? `<p class="sub">${esc(t.subtitulo)}</p>` : '';
  if (!t.exercicios.length) h += '<p class="muted">Sem exercícios neste dia.</p>';
  t.exercicios.forEach(ex => { h += exCard(ex, w); });
  if (t.notas) h += `<p class="note">${esc(t.notas)}</p>`;
  main.innerHTML = h;
  window.scrollTo(0, 0);
}

/* ===== Edição do treino ===== */
const TIPOS = [['carga', 'Carga (kg × reps)'], ['tempo', 'Tempo (segundos)'], ['cardio', 'Cardio (min/km)'], ['check', 'Só marcar feito']];

function startEdit() {
  if (!currentTreino) return;
  draft = JSON.parse(JSON.stringify(currentTreino));
  renderEditor();
}

function renderEditor() {
  setTitle('Editando treino');
  showEditBtn(false);
  const field = (k, label, v, mode = 'text', ph = '') =>
    `<label>${label}<input data-k="${k}" ${mode !== 'text' ? `inputmode="${mode}"` : ''} value="${esc(v ?? '')}" placeholder="${esc(ph)}"></label>`;
  let h = `<div class="section"><h2>Treino</h2>
    <div class="fields one">${field('titulo', 'Título', draft.titulo)}${field('subtitulo', 'Subtítulo', draft.subtitulo, 'text', 'opcional')}${field('notas', 'Observação no fim do treino', draft.notas, 'text', 'opcional')}</div></div>`;
  draft.exercicios.forEach((ex, i) => {
    const n = draft.exercicios.length;
    h += `<div class="card edit" data-i="${i}">
      <div class="card-head"><h3>${i + 1}. ${esc(ex.nome || 'Novo exercício')}</h3>
        <div class="tools"><button class="icon-btn" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
        <button class="icon-btn" data-act="down" ${i === n - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
        <button class="icon-btn" data-act="del" aria-label="Remover">🗑</button></div></div>
      <div class="fields one">${field('nome', 'Nome', ex.nome, 'text', 'ex.: Supino máquina')}
        <label>Tipo<select data-k="tipo">${TIPOS.map(([v, l]) => `<option value="${v}" ${ex.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div class="fields">${field('series', 'Séries', ex.series, 'numeric')}${field('reps', ex.tipo === 'tempo' ? 'Tempo alvo' : 'Repetições', ex.reps, 'text', 'ex.: 8–12')}
        ${field('rir', 'RIR', ex.rir, 'text', 'ex.: 1–2')}${field('descanso', 'Descanso', ex.descanso, 'text', 'ex.: 2 min')}</div>
      <div class="fields one">${field('nota', 'Observação', ex.nota, 'text', 'opcional')}</div>
      ${ex.metas ? `<p class="muted">Metas por semana do cardio: ${esc(ex.metas.map(m => `${m.de}${m.ate ? '–' + m.ate : '+'}: ${m.valor}`).join(' · '))} (não mudam aqui)</p>` : ''}
    </div>`;
  });
  h += `<button class="btn full" data-act="add">+ Adicionar exercício</button>
    <p class="muted">Mudar o nome mantém o histórico do exercício. Exercício novo começa com histórico vazio.</p>
    <div class="row" style="margin-top:10px"><button class="btn primary" data-act="save" style="flex:1">Salvar alterações</button><button class="btn" data-act="cancel">Cancelar</button></div>`;
  main.innerHTML = h;
}

function syncDraft() {
  main.querySelectorAll('.section [data-k]').forEach(i => { draft[i.dataset.k] = i.value.trim() || undefined; });
  main.querySelectorAll('.card.edit').forEach(c => {
    const ex = draft.exercicios[+c.dataset.i];
    c.querySelectorAll('[data-k]').forEach(i => {
      const k = i.dataset.k, v = i.value.trim();
      if (k === 'series') ex.series = num(v) ? Math.round(num(v)) : undefined;
      else ex[k] = v || undefined;
    });
  });
}

function editAction(act, i) {
  syncDraft();
  const arr = draft.exercicios;
  if (act === 'up' && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
  if (act === 'down' && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
  if (act === 'del' && confirm(`Remover "${arr[i].nome || 'exercício'}" deste treino? O histórico dele continua salvo.`)) arr.splice(i, 1);
  if (act === 'add') { arr.push({ nome: '', tipo: 'carga', series: 3, reps: '8–12', rir: '1–2', descanso: '2 min', _novo: true }); }
  if (act === 'cancel') { draft = null; return renderTreino(currentTreino); }
  if (act === 'save') return saveDraft();
  const y = window.scrollY; renderEditor();
  if (act === 'add') { const c = main.querySelectorAll('.card.edit'); c[c.length - 1]?.scrollIntoView({ block: 'center' }); c[c.length - 1]?.querySelector('[data-k=nome]').focus(); }
  else window.scrollTo(0, y);
}

function saveDraft() {
  if (!draft.titulo) return toast('O treino precisa de um título');
  const semNome = draft.exercicios.findIndex(ex => !ex.nome);
  if (semNome >= 0) return toast(`Exercício ${semNome + 1} está sem nome`);
  const usados = new Set(draft.exercicios.filter(ex => !ex._novo).map(ex => ex.id));
  draft.exercicios.forEach(ex => {
    if (!ex._novo) return;
    let id = slug(ex.nome) || 'exercicio', base = id, n = 2;
    while (usados.has(id)) id = `${base}-${n++}`;
    ex.id = id; usados.add(id); delete ex._novo;
  });
  Object.keys(draft).forEach(k => draft[k] === undefined && delete draft[k]);
  draft.exercicios.forEach(ex => Object.keys(ex).forEach(k => ex[k] === undefined && delete ex[k]));
  const idx = program.treinos.findIndex(t => t.id === draft.id);
  program.treinos[idx] = draft;
  programs[program.id] = program; store(K.progs, programs);
  const t = draft; draft = null;
  toast('Treino salvo ✓');
  renderNav('t/' + t.id); renderTreino(t);
}

$('#editBtn').addEventListener('click', startEdit);
main.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || !draft) return;
  const c = b.closest('.card.edit');
  editAction(b.dataset.act, c ? +c.dataset.i : -1);
});

function findEx(id) {
  for (const t of program?.treinos || []) { const ex = t.exercicios.find(e => e.id === id); if (ex) return ex; }
  return null;
}

function saveCard(card) {
  const id = card.dataset.id, tipo = card.dataset.tipo, ex = findEx(id);
  const entry = { date: today(), tipo, nome: ex?.nome || id };
  if (tipo === 'carga' || tipo === 'tempo') {
    entry.sets = [...card.querySelectorAll('.set')].map(r => {
      const o = {};
      r.querySelectorAll('input').forEach(i => { o[i.dataset.f] = num(i.value); });
      return o;
    }).filter(o => Object.values(o).some(v => v != null));
    if (!entry.sets.length) return toast('Preencha pelo menos uma série');
  } else if (tipo === 'cardio') {
    card.querySelectorAll('input').forEach(i => { entry[i.dataset.f] = num(i.value); });
    if (entry.min == null && entry.km == null) return toast('Coloque pelo menos o tempo');
  }
  upsert(id, entry);
  toast('Salvo ✓');
  const y = window.scrollY;
  renderTreino(currentTreino); renderNav('t/' + currentTreino.id);
  window.scrollTo(0, y);
}

main.addEventListener('click', e => {
  const card = e.target.closest('.card');
  if (e.target.closest('.save') && card) return saveCard(card);
  if (e.target.closest('.hist') && card) return openHistory(card.dataset.id);
});
main.addEventListener('change', e => {
  if (e.target.matches('.card input[type=checkbox]')) {
    const card = e.target.closest('.card'), id = card.dataset.id;
    if (e.target.checked) upsert(id, { date: today(), tipo: 'check', nome: findEx(id)?.nome || id });
    else { logs[id] = (logs[id] || []).filter(x => x.date !== today()); store(K.logs, logs); }
    const y = window.scrollY; renderTreino(currentTreino); renderNav('t/' + currentTreino.id); window.scrollTo(0, y);
  }
});
main.addEventListener('focusin', e => { if (e.target.matches('.card input[inputmode]')) setTimeout(() => e.target.select(), 0); });

/* ===== Histórico (reloginho) ===== */
function openModal(title, html) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html;
  $('#modal').classList.remove('hidden'); document.body.classList.add('lock');
}
function closeModal() { $('#modal').classList.add('hidden'); document.body.classList.remove('lock'); }
$('#modalClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function openHistory(id, mi = 0) {
  const ex = findEx(id);
  const list = entries(id);
  const tipo = ex?.tipo || list[list.length - 1]?.tipo || 'carga';
  const metrics = METRICS[tipo] || [];
  const m = metrics[mi] || metrics[0];
  const pts = m ? list.map(e => ({ label: fmtShort(e.date), v: m.f(e) })).filter(p => p.v != null) : [];

  let h = '';
  if (metrics.length > 1) h += `<div class="seg">${metrics.map((x, i) => `<button data-mi="${i}" class="${i === mi ? 'on' : ''}">${x.label}</button>`).join('')}</div>`;
  if (m) h += chart(pts, m.unit);
  if (pts.length) {
    const first = pts[0].v, last = pts[pts.length - 1].v, best = Math.max(...pts.map(p => p.v));
    const diff = last - first;
    h += `<div class="stats">
      <div class="stat"><b>${fmtNum(last)}</b><span>Atual (${esc(m.unit)})</span></div>
      <div class="stat"><b>${fmtNum(best)}</b><span>Recorde</span></div>
      <div class="stat"><b style="color:${diff > 0 ? 'var(--ok)' : diff < 0 ? 'var(--bad)' : 'inherit'}">${diff > 0 ? '+' : ''}${fmtNum(diff)}</b><span>Desde o início</span></div>
    </div>`;
  }
  h += '<ul class="hist">';
  list.slice().reverse().forEach(e => {
    const w = weekOf(e.date);
    h += `<li><div><div class="d">${fmtLong(e.date)}${w ? ` <span class="muted">· sem ${w}</span>` : ''}</div><div class="v">${esc(summary(e))}</div></div>
      <button class="del" data-date="${e.date}" aria-label="Apagar registro">🗑</button></li>`;
  });
  h += '</ul>';
  if (!list.length) h += '<p class="muted">Nada registrado ainda.</p>';
  openModal(ex?.nome || 'Histórico', h);

  $('#modalBody').onclick = ev => {
    const b = ev.target.closest('[data-mi]');
    if (b) return openHistory(id, +b.dataset.mi);
    const d = ev.target.closest('.del');
    if (d && confirm(`Apagar o registro de ${fmtLong(d.dataset.date)}?`)) {
      logs[id] = (logs[id] || []).filter(x => x.date !== d.dataset.date); store(K.logs, logs);
      openHistory(id, mi);
      if (currentTreino && location.hash.startsWith('#/t/')) renderTreino(currentTreino);
    }
  };
}

/* ===== Progressão do cardio ===== */
function renderCardio() {
  setTitle('Progressão do cardio');
  const w = weekOf(today());
  const cp = program.cardio_progressao;
  let h = '';
  if (cp) {
    h += `<div class="section"><h2>Plano${w ? ` · você está na semana ${w}` : ''}</h2><table class="tbl"><tr>${cp.colunas.map(c => `<th>${esc(c)}</th>`).join('')}</tr>`;
    cp.linhas.forEach(l => {
      const now = w != null && w >= (l.de ?? 1) && (l.ate == null || w <= l.ate);
      h += `<tr class="${now ? 'now' : ''}">${l.valores.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`;
    });
    h += '</table>';
    if (cp.nota) h += `<p class="muted">${esc(cp.nota)}</p>`;
    h += '</div>';
  }

  const all = [];
  Object.entries(logs).forEach(([id, arr]) => arr.forEach(e => { if (e.tipo === 'cardio') all.push({ ...e, id }); }));
  all.sort((a, b) => a.date.localeCompare(b.date));

  const byWeek = new Map();
  all.forEach(e => {
    const wk = weekOf(e.date);
    const key = wk != null ? `S${wk}` : fmtShort(e.date);
    const o = byWeek.get(key) || { min: 0, km: 0, n: 0 };
    o.min += e.min || 0; o.km += e.km || 0; o.n++;
    byWeek.set(key, o);
  });
  const mode = renderCardio.mode || 'min';
  const pts = [...byWeek.entries()].map(([label, o]) => ({ label, v: mode === 'km' ? o.km : o.min })).filter(p => p.v > 0);

  h += `<div class="section"><h2>Seu cardio por semana</h2>
    <div class="seg"><button data-m="min" class="${mode === 'min' ? 'on' : ''}">Minutos</button><button data-m="km" class="${mode === 'km' ? 'on' : ''}">Quilômetros</button></div>
    ${chart(pts, mode === 'km' ? 'km' : 'min')}`;
  const thisW = w != null ? byWeek.get(`S${w}`) : null;
  if (thisW) h += `<p class="muted">Esta semana: ${fmtNum(thisW.min)} min em ${thisW.n} sessões${thisW.km ? ` · ${fmtNum(thisW.km)} km` : ''}.</p>`;
  h += '</div>';

  h += '<div class="section"><h2>Últimas sessões</h2>';
  if (!all.length) h += '<p class="muted">Nenhum cardio salvo ainda.</p>';
  else {
    h += '<ul class="hist">';
    all.slice(-15).reverse().forEach(e => {
      h += `<li><div><div class="d">${fmtLong(e.date)} · ${esc(e.nome)}</div><div class="v">${esc(summary(e))}</div></div></li>`;
    });
    h += '</ul>';
  }
  h += '</div>';
  main.innerHTML = h;
  main.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { renderCardio.mode = b.dataset.m; renderCardio(); });
}

/* ===== Importação ===== */
function extractJson(text) {
  text = text.trim();
  if (text.startsWith('{')) return JSON.parse(text);
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const s = doc.querySelector('script#treino, script[type="application/json"]');
  if (!s) throw new Error('Não achei os dados do treino nesse arquivo.');
  return JSON.parse(s.textContent);
}

function validateProgram(p) {
  if (!p || !Array.isArray(p.treinos) || !p.treinos.length) throw new Error('O arquivo não tem a lista "treinos".');
  p.treinos.forEach((t, i) => {
    t.id = t.id ? String(t.id) : 't' + (i + 1);
    t.titulo = t.titulo || 'Treino ' + (i + 1);
    t.exercicios = Array.isArray(t.exercicios) ? t.exercicios : [];
    t.exercicios.forEach(ex => {
      if (!ex.nome) throw new Error(`Exercício sem nome em "${t.titulo}".`);
      ex.id = ex.id ? String(ex.id) : slug(ex.nome);
      ex.tipo = ['carga', 'tempo', 'cardio', 'check'].includes(ex.tipo) ? ex.tipo : 'carga';
    });
  });
  return p;
}

function importText(text) {
  let data;
  try { data = extractJson(text); } catch (err) { return toast(err.message.length < 60 ? err.message : 'Arquivo inválido'); }
  if (data.tipo === 'backup-treino') return restoreBackup(data);
  try { validateProgram(data); } catch (err) { return toast(err.message); }
  data.id = progId(data);
  const existia = !!programs[data.id];
  programs[data.id] = data; store(K.progs, programs);
  if (data.inicio) settings.inicios[data.id] = data.inicio;
  else if (!settings.inicios[data.id]) settings.inicios[data.id] = today();
  toast(existia ? 'Ficha atualizada ✓' : 'Ficha adicionada ✓');
  switchTo(data.id);
}

function switchTo(id) {
  if (!programs[id]) return;
  settings.active = id; store(K.set, settings);
  program = programs[id];
  closeModal();
  if (location.hash === '#/' || location.hash === '') route(); else location.hash = '#/';
}

/* ===== Trocar ficha (botão no rodapé da barra lateral) ===== */
function openSwitcher() {
  openMenu(false);
  let h = '<ul class="plist">';
  Object.values(programs).forEach(p => {
    const on = p.id === settings.active, ini = settings.inicios[p.id];
    h += `<li><button class="pitem ${on ? 'on' : ''}" data-pid="${esc(p.id)}"><span><b>${esc(p.programa || p.id)}</b>
      <small>${p.treinos.length} treinos${ini ? ` · início ${fmtLong(ini)}` : ''}${on ? ' · em uso' : ''}</small></span><i>${on ? '✓' : '›'}</i></button></li>`;
  });
  BUNDLED.filter(b => !programs[b.id]).forEach(b => {
    h += `<li><button class="pitem add" data-file="${esc(b.file)}"><span><b>${esc(b.nome)}</b><small>Pronta no app · toque para adicionar</small></span><i>＋</i></button></li>`;
  });
  h += '</ul><p class="muted">Ao trocar, a semana 1 conta a partir do início de cada ficha. Dá para mudar a data em Configurações.</p>';
  h += '<button class="btn full" id="swImport">Importar outra ficha</button>';
  openModal('Trocar ficha', h);
  $('#modalBody').onclick = ev => {
    const p = ev.target.closest('[data-pid]');
    if (p) return switchTo(p.dataset.pid);
    const f = ev.target.closest('[data-file]');
    if (f) return loadBundled(f.dataset.file);
    if (ev.target.closest('#swImport')) { closeModal(); location.hash = '#/config'; }
  };
}
$('#switchBtn').addEventListener('click', openSwitcher);

function pickFile(cb) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = '.json,.html,.htm,.txt,application/json,text/html,text/plain';
  i.onchange = () => { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => cb(String(r.result)); r.readAsText(f); };
  i.click();
}

async function loadBundled(file) {
  try { const r = await fetch(file, { cache: 'no-cache' }); if (!r.ok) throw 0; importText(await r.text()); }
  catch { toast('Não consegui carregar essa ficha'); }
}

/* ===== Backup ===== */
async function shareFile(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function exportBackup() {
  const data = { tipo: 'backup-treino', versao: 2, criado: new Date().toISOString(), programs, logs, settings };
  shareFile(`backup-fefit-${today()}.json`, JSON.stringify(data, null, 1), 'application/json');
}

/* Exporta a ficha como HTML legível, com o JSON dentro (dá para importar de volta) */
function fichaHtml(p) {
  const prescr = ex => ex.series && ex.reps ? `${ex.series} × ${ex.reps}` : ex.series ? `${ex.series} séries` : (ex.reps || '—');
  let body = `<h1>${esc(p.programa || 'Ficha')}</h1>`;
  const ini = settings.inicios[p.id];
  if (ini) body += `<p class="m">Início: ${fmtLong(ini)}</p>`;
  p.treinos.forEach(t => {
    body += `<h2>${esc(t.titulo)}</h2>${t.subtitulo ? `<p class="m">${esc(t.subtitulo)}</p>` : ''}
      <table><tr><th>Exercício</th><th>Séries × reps</th><th>RIR</th><th>Descanso</th></tr>`;
    t.exercicios.forEach(ex => {
      const metas = ex.metas ? ` (meta: ${ex.metas.map(m => `sem ${m.de}${m.ate ? '–' + m.ate : '+'} ${m.valor}`).join(', ')})` : '';
      body += `<tr><td>${esc(ex.nome)}${ex.nota ? `<br><small>${esc(ex.nota)}</small>` : ''}${metas ? `<br><small>${esc(metas)}</small>` : ''}</td>
        <td>${esc(ex.tipo === 'cardio' ? 'cardio' : prescr(ex))}</td><td>${esc(ex.rir || '—')}</td><td>${esc(ex.descanso || '—')}</td></tr>`;
    });
    body += '</table>';
    if (t.notas) body += `<p class="m">${esc(t.notas)}</p>`;
  });
  const cp = p.cardio_progressao;
  if (cp) {
    body += `<h2>Progressão do cardio</h2><table><tr>${cp.colunas.map(c => `<th>${esc(c)}</th>`).join('')}</tr>
      ${cp.linhas.map(l => `<tr>${l.valores.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
    if (cp.nota) body += `<p class="m">${esc(cp.nota)}</p>`;
  }
  const { id, ...dados } = p;
  const json = JSON.stringify(dados, null, 1).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.programa || 'Ficha')}</title>
<style>body{font-family:-apple-system,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.4;margin:16px;color:#111}
h1{font-size:22px}h2{font-size:18px;margin:24px 0 8px}table{border-collapse:collapse;width:100%;margin-bottom:8px}
th,td{border:1px solid #999;padding:6px;text-align:left;vertical-align:top}th{background:#eee}small,.m{color:#555}</style>
</head><body>
${body}
<script type="application/json" id="treino">
${json}
</script>
</body></html>`;
}

function exportFicha() {
  if (!program) return toast('Nenhuma ficha carregada');
  shareFile(`${slug(program.programa || 'ficha')}.html`, fichaHtml(program), 'text/html');
}

/* Instruções para o Claude (ou outra IA) montar a ficha no formato do app */
function aiPrompt() {
  const ids = new Map();
  Object.values(programs).forEach(p => p.treinos.forEach(t => t.exercicios.forEach(ex => { if (!ids.has(ex.id)) ids.set(ex.id, ex.nome); })));
  const lista = ids.size ? [...ids].map(([id, nome]) => `- ${id} (${nome})`).join('\n') : '- (nenhum ainda)';
  const fichas = Object.values(programs).map(p => `"${p.programa}"`).join(', ') || 'nenhuma';
  return `Monte uma ficha de treino para o app FEfit.

Responda SOMENTE com um JSON válido, sem texto antes ou depois, sem comentários e sem bloco de código. Formato:

{
  "programa": "Nome da ficha",
  "inicio": "2027-03-01",
  "treinos": [
    {
      "id": "upper-a",
      "dia": 1,
      "titulo": "Segunda — Upper A",
      "subtitulo": "Ênfase em força",
      "notas": "Observação opcional no fim do treino",
      "exercicios": [
        { "id": "supino-maquina", "nome": "Supino máquina", "tipo": "carga", "series": 3, "reps": "6–8", "rir": "1–2", "descanso": "3 min", "nota": "opcional" },
        { "id": "prancha", "nome": "Prancha", "tipo": "tempo", "series": 2, "reps": "30–45 s", "descanso": "1 min" },
        { "id": "cardio-segunda", "nome": "Esteira inclinada", "tipo": "cardio", "metas": [ { "de": 1, "ate": 2, "valor": "15 min" }, { "de": 3, "valor": "20 min" } ] },
        { "id": "mobilidade", "nome": "Mobilidade", "tipo": "check" }
      ]
    }
  ],
  "cardio_progressao": {
    "colunas": ["Semanas", "Terça", "Quinta"],
    "linhas": [ { "de": 1, "ate": 2, "valores": ["1–2", "15 min", "30 min"] }, { "de": 3, "valores": ["3+", "20 min", "35 min"] } ],
    "nota": "opcional"
  }
}

Regras:
1. "programa": nome da ficha. Ficha nova = nome diferente das que já existem (${fichas}). Para atualizar uma ficha existente, use exatamente o mesmo nome.
2. "treinos": um item por dia. "dia": 0 = domingo, 1 = segunda, ... 6 = sábado. "id" do treino: curto, minúsculo, sem acento, sem espaço, único.
3. Cada exercício precisa de "id", "nome" e "tipo".
   - "tipo": "carga" (kg × reps), "tempo" (segundos, ex.: prancha), "cardio" (minutos/km) ou "check" (só marcar feito).
   - "id": minúsculo, sem acento, palavras separadas por hífen (ex.: "supino-maquina"). O mesmo exercício precisa ter o mesmo id em qualquer dia e em qualquer ficha: é isso que mantém o histórico de cargas. Reutilize os ids da lista abaixo sempre que o exercício for o mesmo.
   - "series" é número. "reps", "rir" e "descanso" são texto (ex.: "8–12", "1–2", "2 min"). "nota" é opcional.
   - Cardio pode ter "metas" por semana do programa: [{"de": 1, "ate": 2, "valor": "15 min"}]. Sem "ate" = até o fim.
4. "subtitulo", "notas", "inicio" (AAAA-MM-DD, semana 1) e "cardio_progressao" são opcionais.
5. Use só aspas duplas e não deixe vírgula sobrando no fim de listas.

Exercícios que já existem no app (reutilize o id quando for o mesmo exercício):
${lista}

Minha ficha / objetivo:
[descreva aqui o treino que você quer]`;
}

function openAiHelp() {
  openModal('Instruções para a IA', `<p class="muted">Copie, cole no Claude (ou outra IA), troque a última linha pelo seu pedido e mande. Depois copie o JSON da resposta e cole em "Importar texto colado".</p>
    <textarea id="aiText" readonly style="min-height:260px">${esc(aiPrompt())}</textarea>
    <button class="btn primary full" id="aiCopy">Copiar instruções</button>`);
  $('#aiCopy').onclick = async () => {
    const t = $('#aiText');
    try { await navigator.clipboard.writeText(t.value); toast('Copiado ✓'); }
    catch { t.focus(); t.select(); t.setSelectionRange(0, t.value.length); document.execCommand('copy') ? toast('Copiado ✓') : toast('Selecione e copie manualmente'); }
  };
}

function restoreBackup(data) {
  if (!confirm('Restaurar o backup? Isso substitui a ficha e os registros atuais deste aparelho.')) return;
  logs = data.logs || {}; settings = data.settings || {}; settings.inicios = settings.inicios || {};
  programs = data.programs || {};
  if (data.program) {            // backup da versão antiga
    const id = progId(data.program); data.program.id = id; programs[id] = data.program;
    settings.active = id; if (settings.inicio) settings.inicios[id] = settings.inicio;
  }
  delete settings.inicio;
  if (!programs[settings.active]) settings.active = Object.keys(programs)[0] || null;
  program = programs[settings.active] || null;
  store(K.progs, programs); store(K.logs, logs); store(K.set, settings);
  toast('Backup restaurado ✓');
  if (location.hash === '#/') route(); else location.hash = '#/';
}

/* ===== Configurações e boas-vindas ===== */
function importBlock() {
  return `<div class="section"><h2>Importar ficha</h2>
    <p class="muted">Aceita o .json ou .html que o Claude gerar. Seus registros antigos continuam (ficam ligados ao id de cada exercício).</p>
    <div class="row"><button class="btn primary" id="btnFile">Escolher arquivo</button>${BUNDLED.map(b => `<button class="btn" data-file="${esc(b.file)}">Carregar ${esc(b.nome.split(' — ')[0])}</button>`).join('')}</div>
    <p class="muted" style="margin-top:12px">Ou cole o conteúdo aqui:</p>
    <textarea id="paste" placeholder='{"programa": "...", "treinos": [...]}'></textarea>
    <button class="btn full" id="btnPaste">Importar texto colado</button>
    <button class="btn full" id="btnAi">✦ Instruções para a IA montar a ficha</button></div>`;
}
function bindImport() {
  $('#btnAi').onclick = openAiHelp;
  $('#btnFile').onclick = () => pickFile(importText);
  main.querySelectorAll('.section [data-file]').forEach(b => { b.onclick = () => loadBundled(b.dataset.file); });
  $('#btnPaste').onclick = () => { const v = $('#paste').value; if (v.trim()) importText(v); else toast('Cole o conteúdo primeiro'); };
}

function renderWelcome() {
  setTitle('Treino');
  main.innerHTML = `<div class="section"><h2>Bem-vindo</h2><p>Carregue uma ficha para começar. Depois é só abrir o treino do dia, preencher as cargas e tocar em Salvar.</p></div>${importBlock()}
    <div class="section"><h2>Já tem backup?</h2><button class="btn" id="btnRestore">Restaurar backup</button></div>`;
  bindImport();
  $('#btnRestore').onclick = () => pickFile(importText);
}

function renderConfig() {
  setTitle('Configurações');
  const total = Object.values(logs).reduce((t, a) => t + a.length, 0);
  main.innerHTML = `
    ${program ? `<div class="section"><h2>Ficha atual</h2><p><b>${esc(program.programa || 'Minha ficha')}</b></p>
      <p class="muted">${program.treinos.length} treinos · ${total} registros salvos</p>
      <label class="muted" for="inicio">Início do programa (define a semana atual)</label>
      <input type="date" id="inicio" value="${inicioAtual() || ''}">
      <div class="row" style="margin-top:10px"><button class="btn primary" id="btnExportFicha">Exportar ficha (HTML)</button><button class="btn" id="btnSwitch">Trocar ficha</button></div></div>` : ''}
    ${importBlock()}
    <div class="section"><h2>Backup</h2>
      <p class="muted">Os dados ficam só neste iPhone. Exporte de vez em quando e guarde no Arquivos/iCloud.</p>
      <div class="row"><button class="btn primary" id="btnExport">Exportar backup</button><button class="btn" id="btnRestore">Restaurar backup</button></div></div>
    <div class="section"><h2>Zona de perigo</h2><div class="row">
      ${program ? '<button class="btn danger" id="btnRemove">Remover ficha atual</button>' : ''}
      <button class="btn danger" id="btnWipe">Apagar tudo</button></div>
      <p class="muted">Remover a ficha mantém os registros de carga. Apagar tudo remove fichas e registros.</p></div>`;
  bindImport();
  const ini = $('#inicio');
  if (ini) ini.onchange = () => { if (ini.value) settings.inicios[program.id] = ini.value; else delete settings.inicios[program.id]; store(K.set, settings); renderNav('config'); toast('Data salva ✓'); };
  const sw = $('#btnSwitch'); if (sw) sw.onclick = openSwitcher;
  const ef = $('#btnExportFicha'); if (ef) ef.onclick = exportFicha;
  $('#btnExport').onclick = exportBackup;
  $('#btnRestore').onclick = () => pickFile(importText);
  const rm = $('#btnRemove');
  if (rm) rm.onclick = () => {
    if (!confirm(`Remover a ficha "${program.programa}"? Os registros de carga continuam salvos.`)) return;
    delete programs[program.id]; delete settings.inicios[program.id];
    settings.active = Object.keys(programs)[0] || null; program = programs[settings.active] || null;
    store(K.progs, programs); store(K.set, settings);
    location.hash = '#/'; route();
  };
  $('#btnWipe').onclick = () => {
    if (!confirm('Apagar tudo deste aparelho? Exporte um backup antes se quiser guardar.')) return;
    [K.progs, K.logs, K.set, K.old].forEach(k => localStorage.removeItem(k));
    programs = {}; program = null; logs = {}; settings = { inicios: {} }; location.hash = '#/'; route();
  };
}

/* ===== Início ===== */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
route();
