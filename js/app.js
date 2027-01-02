import {
  uid, h, num, money, attractionTotals, km, dur, fmtDate, fmtTime, localToday, daysBetween, tripDays, carOn, modeFor,
  dayPlaces, flightsOn, hasPos, dayPlan, dayColor, CATEGORIES, catIcon, EXP_CATS, PAY_METHODS, plannedDay, spentOn,
  sumAmount, tripSummary, newTrip, flightLeg, carRental, carKm, computedDailies, LEG_CATS, flightKm, flightEnds,
  greatCircle, dayKm, pickupAfterFlight, returnBeforeFlight, haversineKm, transferCostOf, stayTransfer, transferVia, useStayOption, optionalCost, FEE_KINDS, feeTotal, legCostOf, setLegCost, BOAT_KMH, BOAT_DETOUR, dayAnchors, MEALS, dayMeals, breakfastStay, PRICE_TAGS, FOOD_STYLES,
  mealPlan, placeCost, DURATIONS, fmtDuration, isActive, act, groupOf, currentChoices, applyChoices, sameChoices, simulate,
  ensurePackages, normalizeTrip, activePackage, switchPackage, clonePackageData, packageCost, packageData, nightStay, morningStay, disabledPlaces,
  normText, cityOfTrip, sameCity, placeName, isMulti, tripDests, destOn, destLeaving, destTitle, destFull, destIssues, syncDests, libToPlace, libUpsert, libByCity, libFind, libFromPlace,
} from './util.js';
import { PACK_CATS, TRIP_TYPES, ensurePacking } from './packing.js';
import { tripReport, reportHtml } from './report.js';
import { hasVersions, activeVersion, ensureVersions, addVersion, duplicateVersion, switchVersion, renameVersion, deleteVersion, versionTrip } from './versions.js';
import { fetchTides, tidesAt, tideInRange, noTideData, minTxt, TIDE_RANGE_DAYS } from './tides.js';
import {
  BAG_TYPES, ensurePeople, personName, addPerson, removePerson, ensureBags, bagsOf, bagLabel, bagIcon, addBag, removeBag,
  bagList, personProgress, moveItem, splitOf, hasPayer, balances, expensesCsv,
} from './travel.js';
import { forecastAt, fetchForecast, inRange, hourlyAt, rainWindows, isRainy } from './weather.js';
import { api, getPassword, setPassword, geocode, getRoute, forgetEstimates } from './api.js';
import { store, loadData, loadOffline, save, getTrip, onSync, replaceAll, onRemote, pull, setApplyGuard, flush } from './store.js';
import { mountMap, drawMap, refreshSize, setPicking } from './map.js';

const app = document.getElementById('app');

const freshNewPlace = (day = null) => ({
  open: false, query: '', results: [], searching: false, error: '',
  name: '', category: 'passeio', day, time: '', cost: '', lat: null, lng: null, address: '',
  meal: '', price: '', style: '', costPP: '', duration: '',
});

const ui = {
  features: {},
  tripId: null,
  tab: 'roteiro',
  day: 'all',
  expDay: null,
  expCat: 'comida',
  expPay: loadPref('roteiro:expPay') || '', // última forma de pagamento usada
  expFormDay: null, // dia escolhido no "Lançar em"
  np: freshNewPlace(),
  pick: null, // { kind, id, prefix, label }
  open: new Set(), // blocos "Editar" abertos na aba Reservas
  busy: {},
  routes: new Map(), // cache: chave → resultado da rota
  fitKey: '',
  layers: loadLayers(), // camadas visíveis no mapa
  kmMode: loadPref('roteiro:kmMode') === '1', // mostra os km entre cada etapa do dia
  attrOpen: new Set(), // checklists de atrações abertos
  attrRoutes: new Map(), // trajetos entre atrações (cache da sessão; as consultas ficam no cache de rotas)
  detail: null, // passeio aberto em "Detalhes"
  detailAll: false,
  resTab: ['passeios', 'restaurantes'].includes(loadPref('roteiro:resTab')) ? loadPref('roteiro:resTab') : 'custos', // abas do Resumo
  wxOpen: loadPref('roteiro:wxHourly') === '1', // faixa da previsão hora a hora aberta
  cmpIds: (loadPref('roteiro:cmp') || '').split(',').filter(Boolean), // viagens escolhidas para comparar
  packClosed: new Set(), packCat: 'outros', packPerson: null, packBag: {}, // malas
  lastTab: { planejar: 'roteiro', viajar: 'hoje' }, hojeDay: null,
  expView: loadPref('roteiro:expView') || 'lancar', expPayer: loadPref('roteiro:expPayer') || '', expSplit: null,
  sheet: { day: 'all', cat: '', pay: '', payer: '', q: '', sort: 'date' }, sheetNew: new Set(),
  libQuery: '', libNew: null, libEdit: null, libGeo: null, libLastCity: '', libClosed: new Set(), // repositório de restaurantes
  autoRoutes: loadPref('roteiro:autoRoutes') !== '0', // consulta rotas novas sozinho (com espera)
  editOpt: null, // opção de restaurante sendo editada no bloco Refeições
  homeTab: 'ativas', // 'ativas' | 'canceladas'
  mapOnly: false, // celular: esconde os cadastros e deixa só o mapa
  mapHidden: loadPref('roteiro:mapHidden') === '1', // celular: esconde o mapa (em todas as abas)
  mapBusy: new Map(), // tarefas em andamento mostradas sobre o mapa
};

function loadPref(key) { try { return localStorage.getItem(key); } catch { return null; } }
function savePref(key, v) { try { localStorage.setItem(key, v); } catch {} }
// ---------- tema (automático / claro / escuro) ----------
const THEMES = { auto: ['🖥️', 'Automático'], light: ['☀️', 'Claro'], dark: ['🌙', 'Escuro'] };
const getTheme = () => (THEMES[loadPref('roteiro:theme')] ? loadPref('roteiro:theme') : 'auto');
function applyTheme(th) {
  if (th === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = th;
  savePref('roteiro:theme', th);
  document.querySelectorAll('.theme-btn').forEach((b) => { b.outerHTML = themeButton(); });
  document.querySelectorAll('.theme-seg button').forEach((b) => {
    const on = b.dataset.next === th;

    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on);
  });
}
function themeButton() {
  const th = getTheme();
  const next = { auto: 'light', light: 'dark', dark: 'auto' }[th];
  return `<button class="theme-btn" data-action="theme" data-next="${next}" title="Tema: ${THEMES[th][1]}. Toque para ${THEMES[next][1].toLowerCase()}" aria-label="Tema ${THEMES[th][1]}. Trocar para ${THEMES[next][1]}">${THEMES[th][0]}</button>`;
}
const themeSeg = () => `
  <div class="seg theme-seg" role="radiogroup" aria-label="Tema">
    ${Object.entries(THEMES).map(([k, [icon, label]]) => {
      return (`<button class="${getTheme() === k ? 'active' : ''}" data-action="theme" data-next="${k}" role="radio" aria-checked="${`${getTheme()}` === k}">${icon} ${label}</button>`)
    }).join('')}
  </div>`;

function loadLayers() {
  const def = { air: true, car: true, foot: true };
  try { return { ...def, ...JSON.parse(localStorage.getItem('roteiro:layers') || '{}') }; } catch { return def; }
}
function saveLayers() {
  try { localStorage.setItem('roteiro:layers', JSON.stringify(ui.layers)); } catch {}
}

// Dois modos por viagem: Planejar (montar a viagem) e Viajar (usar durante a viagem)
const PLAN_TABS = [
  ['roteiro', '🗺️', 'Roteiro'],
  ['reservas', '🎫', 'Reservas'],
  ['resumo', '📊', 'Resumo'],
];
const TRAVEL_TABS = [
  ['hoje', '☀️', 'Hoje'],
  ['gastos', '💸', 'Gastos'],
  ['malas', '🧳', 'Malas'],
];
const TABS = [...PLAN_TABS, ...TRAVEL_TABS];
const modeOf = (tab) => (TRAVEL_TABS.some((x) => x[0] === tab) ? 'viajar' : 'planejar');
const onTrip = (t) => tripDays(t).includes(localToday());
const MODES = { 'foot-walking': '🚶 A pé', 'cycling-regular': '🚲 Bicicleta', 'driving-car': '🚗 Carro' };
const MODE_ICON = { 'foot-walking': '🚶', 'driving-car': '🚗', 'cycling-regular': '🚲' };
const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP', 'UYU', 'MXN', 'COP', 'PEN', 'JPY', 'CAD', 'AUD', 'CHF'];
const LEGS = { '': 'Automático', ida: 'Ida (chega ao destino)', volta: 'Volta (sai do destino)', interno: 'Entre cidades da viagem' };

// ---------------------------------------------------------------- utilidades de UI
// action opcional: { label, fn } — vira um botão no aviso (ex.: "Desfazer"), que fica um pouco mais na tela
function toast(msg, kind = 'info', action = null) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.className = `toast show ${kind} ${action ? 'has-action' : ''}`;
  el.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = action.label;
    b.addEventListener('click', () => { clearTimeout(toast.t); el.className = 'toast'; action.fn(); }, { once: true });
    el.appendChild(b);
  }
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.className = 'toast'), action ? 6000 : 3500);
}

// Diálogo de confirmação (substitui o confirm() do navegador).
function confirmDialog({ title, message = '', confirmLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    document.getElementById('confirm-dialog')?.remove();
    const dlg = document.createElement('dialog');
    dlg.id = 'confirm-dialog';
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-body">
        <h2>${h(title)}</h2>
        ${message ? `<p>${h(message)}</p>` : ''}
        <div class="dialog-actions">
          <button class="btn ghost" value="cancel">Voltar</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" value="ok">${h(confirmLabel)}</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok');
      setTimeout(() => dlg.remove(), 200);
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
    dlg.showModal();
    dlg.querySelector('button[value="ok"]').focus();
  });
}

// Diálogo com várias ações; devolve o valor da escolhida (ou null).
function choiceDialog({ title, message = '', choices }) {
  return new Promise((resolve) => {
    document.getElementById('confirm-dialog')?.remove();
    const dlg = document.createElement('dialog');
    dlg.id = 'confirm-dialog';
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-body">
        <h2>${h(title)}</h2>
        ${message ? `<p>${h(message)}</p>` : ''}
        <div class="dialog-choices">
          ${choices.map((c) => `<button class="btn ${c.cls || ''}" value="${c.value}"><span class="choice-label">${h(c.label)}</span>${c.hint ? `<small>${h(c.hint)}</small>` : ''}</button>`).join('')}
          <button class="btn ghost" value="__back">Voltar</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue && dlg.returnValue !== '__back' ? dlg.returnValue : null);
      setTimeout(() => dlg.remove(), 200);
    });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('__back'); });
    dlg.showModal();
  });
}

// Cancelar (vai para "Canceladas", dá para reativar) ou excluir (apaga de vez, inclusive da nuvem).
async function tripAction(t, action) {
  const name = t.name || t.destination || 'esta viagem';
  if (action === 'cancel') {
    if (!await confirmDialog({ title: `Cancelar "${name}"?`, message: 'Ela sai da lista principal e fica na aba "Canceladas", com tudo guardado. Você pode reativar quando quiser.', confirmLabel: 'Cancelar viagem', danger: true })) return false;
    t.cancelled = true;
    t.cancelledAt = new Date().toISOString();
    save();
    toast(`"${name}" foi para Canceladas.`, 'ok');
    return true;
  }
  if (action === 'restore') {
    t.cancelled = false;
    delete t.cancelledAt;
    save();
    toast(`"${name}" voltou para as viagens ativas.`, 'ok');
    return true;
  }
  if (action === 'delete') {
    if (!await confirmDialog({ title: `Excluir "${name}" definitivamente?`, message: 'Apaga a viagem com reservas, roteiro e gastos, também da nuvem. Não dá para desfazer. Se quiser guardar uma cópia, exporte um backup antes.', confirmLabel: 'Excluir para sempre', danger: true })) return false;
    store.data.trips = store.data.trips.filter((x) => x !== t);
    save();
    toast(`"${name}" foi excluída.`, 'ok');
    return true;
  }
  return false;
}

// Aviso de carregamento sobre o mapa ("Procurando no mapa…", "Calculando rotas…").
function renderMapStatus() {
  const el = document.getElementById('map-status');
  if (!el) return;
  const labels = [...ui.mapBusy.values()];
  el.hidden = !labels.length;
  el.innerHTML = labels.length ? `<span class="spin-sm" aria-hidden="true"></span>${h(labels[labels.length - 1])}` : '';
}
async function withMapBusy(label, fn) {
  const key = Symbol(label);
  ui.mapBusy.set(key, label);
  renderMapStatus();
  try {
    return await fn();
  } finally {
    ui.mapBusy.delete(key);
    renderMapStatus();
  }
}

const trip = () => getTrip(ui.tripId);
const cur = () => trip()?.currency || 'BRL';
const dec = (v) => (num(v) ? String(num(v)).replace('.', ',') : '');

async function withBusy(key, fn) {
  if (ui.busy[key]) return;
  ui.busy[key] = true;
  renderPanel();
  try {
    await fn();
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    ui.busy[key] = false;
    renderPanel();
  }
}

// Contagem regressiva da viagem.
function countdown(t) {
  if (!t.startDate || !t.endDate) return '';
  const today = localToday();
  if (today > t.endDate) return 'Viagem concluída';
  if (today >= t.startDate) return `Dia ${daysBetween(t.startDate, today) + 1} de ${tripDays(t).length}`;
  const n = daysBetween(today, t.startDate);
  return n === 1 ? 'É amanhã!' : `Faltam ${n} dias`;
}

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function dateRange(t) {
  if (!t.startDate) return 'Sem datas';
  const [, m1, d1] = t.startDate.split('-').map(Number);
  const [, m2, d2] = t.endDate.split('-').map(Number);
  return m1 === m2 ? `${d1} a ${d2} de ${MONTHS[m2 - 1]}` : `${d1} de ${MONTHS[m1 - 1]} a ${d2} de ${MONTHS[m2 - 1]}`;
}

// ---------------------------------------------------------------- inicialização
async function boot() {
  if (!getPassword()) return renderLogin();
  app.innerHTML = '<div class="center-screen"><div class="spinner" aria-label="Carregando"></div></div>';
  try {
    const s = await api('status');
    ui.features = s.features;
    await loadData();
    route();
  } catch (e) {
    if (e.status === 401 || e.status === 500) return renderLogin(e.message);
    if (e.status === 0 && loadOffline()) {
      route();
      return toast('Sem internet: mostrando o roteiro salvo neste aparelho.', 'warn');
    }
    renderLogin(`Não foi possível conectar: ${e.message}`);
  }
}

window.addEventListener('auth-required', () => {
  setPassword('');
  renderLogin('Senha inválida ou alterada. Entre novamente.');
});
window.addEventListener('hashchange', route);
onSync(renderSync);

// ---------------------------------------------------------------- vários aparelhos
// Só troca os dados quando é seguro: sem modal aberto e sem marcar no mapa (e, ao receber, sem ninguém digitando).
setApplyGuard((kind) => {
  if (document.querySelector('dialog[open]') || ui.pick) return false;
  if (kind === 'push') return true;
  // receber: não redesenha a tela no meio de algo sendo digitado
  const el = document.activeElement;
  return !(el?.matches?.('input:not([type=checkbox]):not([type=radio]), textarea') && el.value);
});
// chegaram alterações de outro aparelho: redesenha a tela atual
onRemote(({ merged }) => {
  if (app.dataset.view === 'login') return;
  if (ui.tripId && !trip()) { location.hash = '#/'; return; }
  route();
  toast(merged ? '🔄 Juntei com alterações feitas em outro aparelho.' : '🔄 Atualizado com alterações de outro aparelho.', 'info');
});
// ao voltar para o app (aba/app em primeiro plano) e a cada minuto com ele aberto, busca o que mudou
const pullSoon = () => { if (getPassword() && Date.now() - store.lastPull > 5000) pull(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullSoon(); });
window.addEventListener('focus', pullSoon);
window.addEventListener('online', pullSoon);
setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - store.lastPull > 60000) pull(); }, 15000);
// fechou um modal ou saiu de um campo: envia o que ficou pendente
document.addEventListener('close', (e) => { if (e.target.tagName === 'DIALOG') setTimeout(flush, 250); }, true);

const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7a9.9 9.9 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

function renderLogin(error = '') {
  app.dataset.view = 'login';
  app.innerHTML = `
    <div class="center-screen login-screen">
      <div class="login-theme">${themeButton()}</div>
      <form class="login" data-form="login">
        <div class="login-mark" aria-hidden="true">✈</div>
        <h1>Meu Roteiro</h1>
        <p>Seu planejador de viagens.</p>
        <div class="pw-wrap">
          <input type="password" name="pw" id="pw" placeholder="Senha do app" autocomplete="current-password" required autofocus>
          <button type="button" class="pw-eye" data-action="toggle-pw" aria-label="Mostrar senha" aria-pressed="false" aria-controls="pw" title="Mostrar senha">${EYE}</button>
        </div>
        ${error ? `<p class="error">${h(error)}</p>` : ''}
        <button class="btn primary" type="submit">Entrar</button>
      </form>
    </div>`;
}

function cancelPick() {
  ui.pick = null;
  setPicking(null);
}

// toda troca de página/aba começa no topo (atualizações vindas de outro aparelho não mexem no scroll)
function route() {
  routeInner();
  const key = location.hash || '#/';
  if (key !== ui.lastRouteKey) { ui.lastRouteKey = key; scrollTopAll(); }
}
function routeInner() {
  if (app.dataset.view === 'login' && !getPassword()) return;
  if (/^#\/comparar/.test(location.hash)) {
    ui.tripId = null;
    cancelPick();
    return renderCompare();
  }
  if (/^#\/restaurantes/.test(location.hash)) {
    ui.tripId = null;
    cancelPick();
    return renderLibrary();
  }
  const m = location.hash.match(/^#\/t\/([^/]+)(?:\/(\w+))?/);
  if (m && getTrip(m[1])) {
    const t = getTrip(m[1]);
    if (ui.tripId !== m[1]) {
      ui.tripId = m[1];
      ui.detail = null;
      // durante a viagem, o roteiro já abre no dia de hoje
      const ti = tripDays(t).indexOf(localToday());
      ui.day = ti >= 0 ? ti : 'all';
      ui.np = freshNewPlace();
      ui.open.clear();
      const days = tripDays(t);
      ui.expDay = days.includes(localToday()) ? localToday() : days[0] || null;
    }
    const asked = m[2] === 'mala' ? 'malas' : m[2];
    // sem aba no endereço: durante a viagem abre no Modo Viajar (Hoje)
    const tab = TABS.some((x) => x[0] === asked) ? asked : onTrip(t) ? 'hoje' : 'roteiro';
    if (tab !== ui.tab) { cancelPick(); purgeEmptyRows(t, tab); }
    ui.tab = tab;
    ui.lastTab[modeOf(tab)] = tab;
    renderTrip();
  } else {
    ui.tripId = null;
    cancelPick();
    renderHome();
  }
}

// ---------------------------------------------------------------- cartão de embarque
function firstFlight(t, leg) {
  return act(t.flights).filter((f) => flightLeg(t, f) === leg).sort((a, b) => (a.depart || '').localeCompare(b.depart || ''))[0];
}

function passHtml({ from, to, fromSub, toSub, metaLeft, metaRight, stubLabel, stubValue, stubSub, stubExtra = '', big = false }) {
  return `
    <div class="pass ${big ? 'pass-big' : ''}">
      <div class="pass-main">
        <div class="pass-route">
          <div class="pass-city"><span class="iata">${h(from || '—')}</span><span class="pass-sub">${h(fromSub || '')}</span></div>
          <div class="pass-path" aria-hidden="true"><span class="plane">✈</span></div>
          <div class="pass-city to"><span class="iata">${h(to || '—')}</span><span class="pass-sub">${h(toSub || '')}</span></div>
        </div>
        <div class="pass-meta"><span>${metaLeft || ''}</span><span>${metaRight || ''}</span></div>
      </div>
      <div class="pass-stub">
        <span class="stub-label">${h(stubLabel || '')}</span>
        <b class="stub-value">${h(stubValue || '—')}</b>
        <span class="stub-sub">${stubSub || ''}</span>
        ${stubExtra}
      </div>
    </div>`;
}

// ---------------------------------------------------------------- repositório de restaurantes
const lib = () => (store.data.library ||= []);
function libSummaryTxt() {
  const list = lib();
  if (!list.length) return 'Guarde restaurantes por cidade e reaproveite em qualquer viagem';
  const cities = libByCity(list).length;
  return `${list.length} restaurante${list.length > 1 ? 's' : ''} em ${cities} cidade${cities > 1 ? 's' : ''}`;
}
// em quantas viagens um restaurante do repositório está sendo usado
const libUses = (r) => store.data.trips.filter((t) => t.places.some((p) => p.libId === r.id)).length;
const libMatches = (r, q) => !q || normText(`${r.name} ${r.city} ${r.note || ''} ${FOOD_STYLES[r.style] || ''} ${r.address || ''}`).includes(q);
const mapsLink = (r) => (hasPos(r) ? `https://www.google.com/maps/search/?api=1&query=${r.lat},${r.lng}` : r.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.name}, ${r.address}`)}` : '');

function libItemHtml(r) {
  const editing = ui.libEdit === r.id;
  const uses = libUses(r);
  const link = mapsLink(r);
  return `
    <li class="lib-item ${editing ? 'open' : ''}" data-lib-id="${r.id}">
      <div class="lib-sum">
        <div class="grow">
          <b>${h(r.name || 'Sem nome')}</b>
          <div class="flags">${foodTags(r)}${num(r.costPP) ? `<span class="muted small">${money(r.costPP, 'BRL')}/pessoa</span>` : ''}${uses ? `<span class="muted small">· em ${uses} viagem${uses > 1 ? 'ns' : ''}</span>` : ''}</div>
          ${r.note && !editing ? `<div class="muted small lib-note">${h(r.note)}</div>` : ''}
        </div>
        ${link ? `<a class="icon small-icon" href="${link}" target="_blank" rel="noopener" title="Abrir no mapa" aria-label="Abrir ${h(r.name)} no mapa">🗺️</a>` : ''}
        <button class="icon small-icon ${editing ? 'done-icon' : ''}" data-action="lib-edit" data-id="${r.id}" title="${editing ? 'Concluir' : 'Editar'}" aria-label="${editing ? 'Concluir' : 'Editar'} ${h(r.name)}">${editing ? '✓' : '✎'}</button>
      </div>
      ${editing ? libFields(r, `lib-${r.id}`) + `
        <div class="edit-foot">
          <button class="link small danger" data-action="lib-del" data-id="${r.id}">Excluir do repositório</button>
          <button class="btn primary small" data-action="lib-edit" data-id="${r.id}">✓ Concluir</button>
        </div>` : ''}
    </li>`;
}
// campos do restaurante do repositório (data-lib="<id>.<campo>"; id "new" = rascunho de cadastro)
function libFields(r, key) {
  const id = r.id || 'new';
  const b = (f) => `data-lib="${id}.${f}"`;
  return `
    <div class="lib-edit">
      <div class="form-grid">
        <label>Nome<input ${b('name')} value="${h(r.name || '')}" placeholder="Nome do restaurante"></label>
        <label>Cidade<input ${b('city')} value="${h(r.city || '')}" placeholder="Maceió" list="lib-cities"></label>
        <label>Por pessoa (R$)<input ${b('costPP')} inputmode="decimal" value="${dec(r.costPP)}" placeholder="0"></label>
        <label>Preço<select ${b('price')}>${opts(PRICE_TAGS, r.price || '', '—')}</select></label>
        <label>Estilo<select ${b('style')}>${opts(FOOD_STYLES, r.style || '', '—')}</select></label>
        <label>Link (cardápio, reserva…)<input ${b('url')} type="url" inputmode="url" value="${h(r.url || '')}" placeholder="https://…"></label>
        <label class="span2">Endereço
          <span class="input-with-btn"><input ${b('address')} value="${h(r.address || '')}" placeholder="Rua, número, bairro">
          <button class="icon" data-action="lib-geo" data-id="${id}" title="Buscar no mapa" aria-label="Buscar endereço">🔎</button></span>
        </label>
        <div class="span2 lib-geo-results" data-lib-geo="${id}"></div>
        <span class="span2 small ${hasPos(r) ? 'ok' : 'muted'}">${hasPos(r) ? '✓ Com posição no mapa' : 'Sem posição: use 🔎 para achar o endereço (sem posição, ele não entra na rota)'}</span>
        <label class="span2">Anotação<input ${b('note')} value="${h(r.note || '')}" placeholder="Prato que vale a pena, reservar antes…"></label>
      </div>
    </div>`;
}

function renderLibrary() {
  app.dataset.view = 'library';
  const q = normText(ui.libQuery);
  const groups = libByCity(lib().filter((r) => libMatches(r, q)));
  const cities = libByCity(lib()).map((g) => g.city);
  const draft = ui.libNew;
  app.innerHTML = `
    <header class="home-hero lib-hero">
      <div class="home-top">
        <span class="brand"><a href="#/" class="back" aria-label="Voltar para minhas viagens">←</a> 🍽️ Meus restaurantes</span>
        <span class="top-actions"><span id="sync" class="sync"></span>${themeButton()}</span>
      </div>
      <p class="lib-sub">${libSummaryTxt()}. Nas viagens, use <b>📚 Do repositório</b> nas refeições para adicionar sem recadastrar.</p>
    </header>
    <main class="home lib-page">
      <div class="lib-tools">
        <input type="search" class="lib-search" data-lib-search value="${h(ui.libQuery)}" placeholder="Buscar por nome, cidade, estilo…" aria-label="Buscar restaurantes">
        <button class="btn primary" data-action="lib-new">＋ Restaurante</button>
        ${store.data.trips.some((t) => t.places.some((p) => p.category === 'comida')) ? '<button class="btn" data-action="lib-import">⤓ Importar de uma viagem</button>' : ''}
      </div>
      <datalist id="lib-cities">${cities.map((c) => `<option value="${h(c)}">`).join('')}</datalist>
      ${draft ? `
      <section class="card lib-new">
        <h2>Novo restaurante</h2>
        ${libFields(draft, 'new')}
        <div class="edit-foot">
          <button class="link small" data-action="lib-new-cancel">Cancelar</button>
          <button class="btn primary small" data-action="lib-new-save">Salvar no repositório</button>
        </div>
      </section>` : ''}
      ${groups.length ? groups.map((g) => `
        <details class="lib-city" ${ui.libClosed.has(g.key) && !q ? '' : 'open'} data-lib-city="${h(g.key)}">
          <summary><span>📍 ${h(g.city)}</span><span class="lib-count">${g.items.length}</span></summary>
          <ul class="lib-list">${g.items.map(libItemHtml).join('')}</ul>
        </details>`).join('')
      : `<div class="empty card">${q ? 'Nenhum restaurante encontrado para essa busca.' : 'Seu repositório está vazio. Cadastre um restaurante, importe os de uma viagem ou, no roteiro, use <b>📚 Salvar no repositório</b> num restaurante.'}</div>`}
    </main>`;
  renderSync?.();
}

// Seletor dentro da viagem: escolhe restaurantes do repositório e adiciona como opções do almoço/jantar.
function libPickerDialog(t, day, meal) {
  document.getElementById('lib-dialog')?.remove();
  const city = cityOfTrip(t, tripDays(t)[day]);
  const dlg = document.createElement('dialog');
  dlg.id = 'lib-dialog';
  dlg.className = 'dialog dialog-wide';
  const picked = new Set();
  let q = '';
  const already = (r) => t.places.some((p) => p.libId === r.id && p.day === day && p.meal === meal);
  const list = () => {
    const nq = normText(q);
    const groups = libByCity(lib().filter((r) => libMatches(r, nq)));
    // cidade da viagem primeiro
    groups.sort((a, b) => sameCity(b.city, city) - sameCity(a.city, city));
    if (!groups.length) return `<p class="muted">${lib().length ? 'Nada encontrado.' : 'O repositório ainda está vazio.'}</p>`;
    return groups.map((g) => `
      <details class="lib-city" ${sameCity(g.city, city) || nq || groups.length === 1 ? 'open' : ''}>
        <summary><span>📍 ${h(g.city)}${sameCity(g.city, city) ? ' <span class="tag">destino</span>' : ''}</span><span class="lib-count">${g.items.length}</span></summary>
        <ul class="lib-pick">${g.items.map((r) => {
          const dup = already(r);
          return `<li><label class="lib-pick-row ${dup ? 'dup' : ''}">
            <input type="checkbox" value="${r.id}" ${picked.has(r.id) ? 'checked' : ''} ${dup ? 'disabled' : ''}>
            <span class="grow"><b>${h(r.name)}</b><span class="flags">${foodTags(r)}${num(r.costPP) ? `<span class="muted small">${money(r.costPP, t.currency)}/pessoa</span>` : ''}${dup ? '<span class="muted small">já está nesta refeição</span>' : ''}${hasPos(r) ? '' : '<span class="warn small">sem posição</span>'}</span></span>
          </label></li>`;
        }).join('')}</ul>
      </details>`).join('');
  };
  const btnTxt = () => (picked.size ? `Adicionar ${picked.size}` : 'Adicionar');
  dlg.innerHTML = `
    <form method="dialog" class="dialog-body">
      <h2>📚 Do repositório</h2>
      <p class="muted small">${MEALS[meal].icon} ${MEALS[meal].label} do dia ${day + 1}${city ? ` · restaurantes de <b>${h(city)}</b> aparecem primeiro` : ''}.</p>
      <input type="search" class="lib-search" placeholder="Buscar…" aria-label="Buscar no repositório">
      <div class="lib-pick-list">${list()}</div>
      <div class="dialog-actions">
        <a class="btn ghost" href="#/restaurantes">Gerenciar repositório</a>
        <button class="btn" value="cancel">Cancelar</button>
        <button class="btn primary" value="add" data-lib-add disabled>${btnTxt()}</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  const box = dlg.querySelector('.lib-pick-list');
  const addBtn = dlg.querySelector('[data-lib-add]');
  dlg.querySelector('input[type=search]').addEventListener('input', (e) => { q = e.target.value; box.innerHTML = list(); });
  box.addEventListener('change', (e) => {
    if (e.target.type !== 'checkbox') return;
    e.target.checked ? picked.add(e.target.value) : picked.delete(e.target.value);
    addBtn.textContent = btnTxt();
    addBtn.disabled = !picked.size;
  });
  dlg.querySelector('a.btn').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => {
    setTimeout(() => dlg.remove(), 200);
    if (dlg.returnValue !== 'add' || !picked.size) return;
    let order = Math.max(-1, ...t.places.filter((p) => p.day === day).map((p) => p.order || 0));
    const added = [];
    for (const id of picked) {
      const r = lib().find((x) => x.id === id);
      if (!r) continue;
      t.places.push({ id: uid(), ...libToPlace(r), day, meal, chosen: false, order: ++order });
      added.push(r.name);
    }
    save();
    renderPanel();
    toast(added.length === 1 ? `"${added[0]}" adicionado como opção.` : `${added.length} restaurantes adicionados como opções.`, 'ok');
  });
  dlg.showModal();
}
// botão "salvar no repositório" de um restaurante da viagem
function libSaveBtn(p) {
  const inLib = p.libId && lib().some((r) => r.id === p.libId);
  return `<button class="link small" data-action="lib-save" data-id="${p.id}" title="${inLib ? 'Atualiza o restaurante no repositório com estes dados' : 'Guarda este restaurante para usar em outras viagens'}">📚 ${inLib ? 'Atualizar no repositório' : 'Salvar no repositório'}</button>`;
}

// grava um campo do repositório (rascunho "new" ou item existente)
function libSet(el) {
  const [id, field] = el.dataset.lib.split('.');
  const r = id === 'new' ? ui.libNew : lib().find((x) => x.id === id);
  if (!r) return;
  let v = el.value;
  if (field === 'costPP') v = num(String(v).includes(',') ? v.replace(/\./g, '').replace(',', '.') : v);
  r[field] = v;
  if (field === 'address') { delete r.lat; delete r.lng; }
  if (id !== 'new') save();
}

// ---------------------------------------------------------------- tela inicial
// plano (em estudo) × viagem definitiva
function setPlan(tr, plan) {
  if (plan) tr.plan = true; else delete tr.plan;
  save();
  const v = hasVersions(tr) ? activeVersion(tr) : null;
  toast(plan ? `"${tr.name || 'Viagem'}" agora é um plano (aba Planos)${v ? ': dá para trocar de versão de novo' : ''}.` : `"${tr.name || 'Plano'}" agora é uma viagem definitiva${v ? `, com a versão "${v.name}"` : ''}.`, 'ok');
}

// ---------------------------------------------------------------- versões (cenários de um plano)
function versionMetrics(t, v) {
  const vt = versionTrip(t, v);
  const S = tripSummary(vt);
  const days = tripDays(vt).length;
  return { vt, planned: S.planned, optional: S.optional, days, perPerson: S.planned / Math.max(1, num(vt.travelers)), dest: destTitle(vt) || vt.destination || '—' };
}
function versionBar(t) {
  if (!hasVersions(t)) {
    return `<div class="ver-bar empty"><span aria-hidden="true">🧪</span><span class="grow"><b>Versões</b><small>Explore cenários deste plano (ex.: econômico × confortável) e compare antes de decidir.</small></span>
      <button class="btn small" data-action="ver-new">＋ Criar versão</button></div>`;
  }
  const v = activeVersion(t);
  const k = t.versions.indexOf(v) + 1;
  return `<div class="ver-bar">
    <span aria-hidden="true">🧪</span>
    <button class="ver-current" data-action="ver-open" aria-haspopup="dialog"><small>Versão em edição · ${k} de ${t.versions.length}</small><b>${h(v.name)}</b></button>
    <div class="ver-quick" role="group" aria-label="Trocar de versão">
      ${t.versions.map((x, i) => `<button class="ver-dot ${x === v ? 'on' : ''}" data-action="ver-use" data-id="${x.id}" title="${h(x.name)}" aria-label="Usar ${h(x.name)}" aria-pressed="${x === v}">${i + 1}</button>`).join('')}
    </div>
    <button class="btn small ghost" data-action="ver-compare" title="Comparar as versões lado a lado">⚖️</button>
    <button class="btn small ghost" data-action="ver-open" aria-label="Gerenciar versões">⋯</button>
  </div>`;
}
function versionsBody(t) {
  ensureVersions(t);
  const c = t.currency;
  const editable = !!t.plan;
  const Ms = t.versions.map((v) => versionMetrics(t, v));
  const cheapest = Math.min(...Ms.map((m) => m.planned).filter((x) => x > 0));
  return `
    <div class="dialog-body ver-dlg">
      <div class="dlg-head"><div class="grow"><h2>🧪 Versões</h2><p class="muted small">${editable
        ? 'Cada versão é uma cópia inteira do planejamento (datas, destinos, voos, hotéis, roteiro…). Toque numa para editar; as outras ficam guardadas.'
        : 'Viagem definitiva: vale a versão em uso. Se mudar de ideia, escolha outra abaixo.'}</p></div>
        <button class="icon" data-close aria-label="Fechar">✕</button></div>
      <ul class="ver-list">
        ${t.versions.map((v, i) => {
          const m = Ms[i];
          const on = v.id === t.versionId;
          return `
          <li class="ver-item ${on ? 'on' : ''}">
            <button class="ver-main" ${on ? 'disabled' : ''} data-action="ver-use" data-id="${v.id}" aria-label="${on ? 'Em uso' : `Usar ${h(v.name)}`}">
              <span class="opt-radio" aria-hidden="true"></span>
              <span class="grow"><b>${h(v.name)}</b><small class="muted">${h(m.dest)} · ${m.days} dia${m.days === 1 ? '' : 's'}${m.vt.startDate ? ` · ${dateRange(m.vt)}` : ''}${on ? ' · em uso' : ''}</small></span>
              <span class="opt-price"><b>${money(m.planned, c)}</b>${m.optional ? `<small class="muted">+ ${money(m.optional, c)}</small>` : ''}${m.planned === cheapest && t.versions.length > 1 ? '<small class="ok">mais barata</small>' : ''}</span>
            </button>
            ${editable ? `<span class="ver-tools">
            <button class="icon small-icon" data-action="ver-ren" data-id="${v.id}" title="Renomear" aria-label="Renomear ${h(v.name)}">✎</button>
            <button class="icon small-icon" data-action="ver-dup" data-id="${v.id}" title="Duplicar" aria-label="Duplicar ${h(v.name)}">⧉</button>
            ${on ? '<span class="ver-pad"></span>' : `<button class="icon small-icon danger" data-action="ver-del" data-id="${v.id}" title="Excluir" aria-label="Excluir ${h(v.name)}">✕</button>`}</span>` : ''}
          </li>`;
        }).join('')}
      </ul>
      <div class="ver-actions">
        ${editable ? '<button class="opt-add-row compact" data-action="ver-new"><span class="opt-plus" aria-hidden="true">＋</span><b>Nova versão (cópia da atual)</b></button>' : ''}
        ${t.versions.length > 1 ? '<button class="btn" data-action="ver-compare">⚖️ Comparar versões</button>' : ''}
      </div>
      ${editable ? '<p class="muted small">Quando o plano virar viagem definitiva, vale a versão em uso. Gastos, pessoas e malas são da viagem e não mudam entre versões.</p>' : ''}
    </div>`;
}
function openVersions(t) {
  document.getElementById('ver-dialog')?.remove();
  const dlg = document.createElement('dialog');
  dlg.id = 'ver-dialog';
  dlg.className = 'dialog';
  dlg.innerHTML = versionsBody(t);
  document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 200));
  dlg.showModal();
}
function refreshVersions() {
  const dlg = document.getElementById('ver-dialog');
  const t = trip();
  if (dlg?.open && t) dlg.innerHTML = versionsBody(t);
}
// depois de trocar de versão: o dia/lugar aberto pode não existir mais
function afterVersionSwitch(t) {
  normalizeTrip(t);
  ui.detail = null;
  if (ui.day !== 'all' && ui.day >= tripDays(t).length) ui.day = 'all';
  ui.hojeDay = null;
  save();
  route();
  scheduleRoutes(t, tripDays(t).map((_, i) => i));
  refreshVersions();
}

// ---------------------------------------------------------------- comparar viagens
function compareMetrics(t) {
  const s = tripSummary(t);
  const days = Math.max(1, tripDays(t).length);
  const n = Math.max(1, num(t.travelers));
  const row = (k) => s.rows.find((r) => r[0] === k)?.[2] || 0;
  const places = tripDays(t).flatMap((_, i) => dayPlaces(t, i));
  const routesDone = tripDays(t).filter((_, i) => t.dayStats?.[i]).length;
  return {
    days, n, planned: s.planned, spent: s.spent,
    perPerson: s.planned / n, perDay: s.planned / days, perPersonDay: s.planned / n / days,
    voos: row('voos'), hospedagem: row('hospedagem'), transfer: row('transfer'), carro: row('carro'),
    combustivel: row('combustivel') + row('pedagio') + row('excedente'),
    comida: row('comida'), passeios: row('passeios'), transporte: row('transporte'), outros: row('compras'),
    kmAir: s.km.air, kmGround: s.km.ground, kmCar: s.kmCar,
    tours: places.filter((p) => p.category !== 'comida').length, food: places.filter((p) => p.category === 'comida').length,
    routesMissing: tripDays(t).length - routesDone,
  };
}
function renderCompare() {
  app.dataset.view = 'compare';
  const trips = [...store.data.trips].filter((t) => !t.cancelled).sort((a, b) => (a.startDate || '9').localeCompare(b.startDate || '9'));
  // cada versão de um plano entra como uma opção à parte ("Bahia · Econômica")
  const list = trips.flatMap((t) => (hasVersions(t)
    ? t.versions.map((v) => Object.assign(versionTrip(t, v), { _key: `${t.id}@${v.id}`, _vname: v.name, _tripId: t.id }))
    : [{ ...t, _key: t.id, _tripId: t.id }]));
  const keyOf = (x) => x._key;
  // id antigo de uma viagem que hoje tem versões → a versão em uso
  ui.cmpIds = ui.cmpIds.map((id) => { const tr = trips.find((t) => t.id === id); return tr && hasVersions(tr) ? `${id}@${tr.versionId}` : id; })
    .filter((id) => list.some((x) => keyOf(x) === id));
  if (ui.cmpIds.length < 2) ui.cmpIds = [...new Set([...ui.cmpIds, ...list.map(keyOf)])].slice(0, Math.min(2, list.length));
  const sel = ui.cmpIds.map((id) => list.find((x) => keyOf(x) === id)).filter(Boolean);
  const M = sel.map(compareMetrics);
  const cur = sel[0]?.currency || 'BRL';
  const mixed = sel.some((t) => t.currency !== cur);
  // linha da tabela: destaca o menor (verde) e o maior (vermelho) quando "menor é melhor"
  const line = (label, key, fmt, { better = 'low', sub = '' } = {}) => {
    const vals = M.map((m) => m[key]);
    const real = vals.filter((v) => v > 0);
    const lo = Math.min(...real), hi = Math.max(...real);
    if (vals.every((v) => !v)) return '';
    return `<tr><th scope="row">${label}${sub ? `<small>${sub}</small>` : ''}</th>${vals.map((v) => {
      const cls = real.length > 1 && better && v > 0 ? (v === lo ? (better === 'low' ? 'best' : 'worst') : v === hi ? (better === 'low' ? 'worst' : 'best') : '') : '';
      return `<td class="${cls}">${v ? fmt(v) : '<span class="muted">—</span>'}</td>`;
    }).join('')}</tr>`;
  };
  const m$ = (v) => money(v, cur);
  const kmf = (v) => `${Math.round(v).toLocaleString('pt-BR')} km`;
  const n0 = (v) => String(Math.round(v));
  const group = (title, ...rows) => (rows.join('').trim() ? `<tr class="group-row"><th colspan="${sel.length + 1}">${title}</th></tr>${rows.join('')}` : '');
  app.innerHTML = `
    <header class="home-hero lib-hero">
      <div class="home-top">
        <span class="brand"><a href="#/" class="back" aria-label="Voltar">←</a> ⚖️ Comparar viagens</span>
        <span class="top-actions"><span id="sync" class="sync"></span>${themeButton()}</span>
      </div>
      <p class="lib-sub">Escolha de 2 a 4 viagens ou planos. Em cada linha, o <b class="ok">menor</b> custo fica em verde e o <b class="error">maior</b> em vermelho.</p>
    </header>
    <main class="home cmp-page">
      <div class="cmp-picks">
        ${list.map((t) => `<button class="chip-btn ${ui.cmpIds.includes(t._key) ? 'active' : ''}" data-action="cmp-toggle" data-id="${t._key}" aria-pressed="${ui.cmpIds.includes(t._key)}">${t.plan ? '📝' : '✈️'} ${h(t.name || t.destination)}${t._vname ? ` <span class="cmp-ver">🧪 ${h(t._vname)}</span>` : ''}<small>${dateRange(t)}</small></button>`).join('')}
      </div>
      ${sel.length < 2 ? '<div class="empty card">Escolha pelo menos duas para comparar.</div>' : `
      ${mixed ? '<div class="hint">⚠️ As viagens usam moedas diferentes; os valores estão na moeda de cada uma.</div>' : ''}
      <section class="card cmp-card">
        <div class="table-wrap">
          <table class="cmp-table cmp-trips">
            <thead><tr><th></th>${sel.map((t, k) => `<th scope="col"><a href="#/t/${t._tripId}/resumo">${t.plan ? '📝 ' : ''}${h(t.name || t.destination)}</a>${t._vname ? `<span class="cmp-ver">🧪 ${h(t._vname)}${t.versionId === store.data.trips.find((x) => x.id === t._tripId)?.versionId ? ' · em uso' : ''}</span>` : ''}<small>${h(destFull(t))} · ${M[k].days} dias · ${M[k].n} ${M[k].n > 1 ? 'pessoas' : 'pessoa'}</small></th>`).join('')}</tr></thead>
            <tbody>
              ${group('💰 Total',
                line('Previsto', 'planned', m$), line('Por pessoa', 'perPerson', m$), line('Por dia', 'perDay', m$),
                line('Por pessoa por dia', 'perPersonDay', m$), line('Já gasto', 'spent', m$, { better: null }))}
              ${group('🧾 Custos',
                line('✈️ Voos', 'voos', m$), line('🏨 Hospedagem', 'hospedagem', m$), line('🚐 Transfers', 'transfer', m$),
                line('🚗 Aluguel do carro', 'carro', m$), line('⛽ Combustível e pedágio', 'combustivel', m$), line('🍽️ Comida', 'comida', m$),
                line('🎟️ Passeios', 'passeios', m$), line('🚇 Transporte local', 'transporte', m$), line('🛍️ Compras', 'outros', m$))}
              ${group('📏 Distâncias',
                line('Avião', 'kmAir', kmf), line('Por terra', 'kmGround', kmf, { sub: M.some((m) => m.routesMissing) ? 'só dias com rota calculada' : '' }),
                line('De carro alugado', 'kmCar', kmf))}
              ${group('🗺️ Roteiro',
                line('Dias', 'days', n0, { better: null }), line('Passeios', 'tours', n0, { better: 'high' }), line('Restaurantes', 'food', n0, { better: null }))}
            </tbody>
          </table>
        </div>
      </section>
      ${(() => {
        const cheap = sel[M.reduce((b, m, k) => (m.perPerson < M[b].perPerson ? k : b), 0)];
        const diff = Math.max(...M.map((m) => m.perPerson)) - Math.min(...M.map((m) => m.perPerson));
        return mixed ? '' : `<p class="cmp-verdict">💡 <b>${h(cheap.name || cheap.destination)}${cheap._vname ? ` · ${h(cheap._vname)}` : ''}</b> sai mais barata por pessoa, ${m$(diff)} a menos que a mais cara.</p>`;
      })()}`}
    </main>`;
  renderSync?.();
}

function renderHome() {
  app.dataset.view = 'home';
  const today = localToday();
  const all = [...store.data.trips].sort((a, b) => (a.startDate || '9').localeCompare(b.startDate || '9'));
  // plano = viagem em estudo: não aparece entre as viagens (nem no destaque), só na aba Planos
  const active = all.filter((t) => !t.cancelled && !t.plan);
  const plans = all.filter((t) => !t.cancelled && t.plan);
  const cancelled = all.filter((t) => t.cancelled);
  if (ui.homeTab === 'canceladas' && !cancelled.length) ui.homeTab = 'ativas';
  if (ui.homeTab === 'planos' && !plans.length) ui.homeTab = 'ativas';
  const trips = ui.homeTab === 'canceladas' ? cancelled : ui.homeTab === 'planos' ? plans : active;
  const next = active.find((t) => t.endDate && t.endDate >= today) || null;
  const comparable = all.filter((t) => !t.cancelled);
  const f = ui.features;

  let hero;
  if (next) {
    const ida = firstFlight(next, 'ida');
    const dest = isMulti(next) ? destTitle(next) : next.destination.split(',')[0];
    hero = `
      <a class="hero-pass" href="#/t/${next.id}" aria-label="Abrir ${h(next.name || dest)}">
        <p class="hero-kicker">${h(countdown(next))}</p>
        ${passHtml({
          big: true,
          from: ida?.from || 'Casa', to: ida?.to || dest.slice(0, 3).toUpperCase(),
          fromSub: ida ? `${fmtDate(ida.depart)} ${fmtTime(ida.depart)}` : '',
          toSub: dest,
          metaLeft: h(next.name || 'Viagem'),
          metaRight: dateRange(next),
          stubLabel: 'Passageiros', stubValue: String(num(next.travelers) || 1),
          stubSub: `${tripDays(next).length} dias`,
        })}
      </a>`;
  } else {
    hero = `<div class="hero-empty"><h1>Para onde vamos?</h1><p>Crie sua viagem e monte o roteiro dia a dia, com mapa e controle de gastos.</p></div>`;
  }

  app.innerHTML = `
    <header class="home-hero">
      <div class="home-top">
        <span class="brand"><span class="brand-mark" aria-hidden="true">✈</span> Meu Roteiro</span>
        <span class="top-actions"><span id="sync" class="sync"></span>${themeButton()}</span>
      </div>
      ${hero}
    </header>
    <main class="home">
      ${all.length ? `
      <section>
        <div class="section-head">
          <h2 class="section-h">Minhas viagens</h2>
          ${cancelled.length || plans.length ? `
          <div class="seg" role="tablist" aria-label="Filtrar viagens">
            <button class="${ui.homeTab === 'ativas' ? 'active' : ''}" data-action="home-tab" data-tab="ativas" role="tab" aria-selected="${ui.homeTab === 'ativas'}">Viagens <span>${active.length}</span></button>
            ${plans.length ? `<button class="${ui.homeTab === 'planos' ? 'active' : ''}" data-action="home-tab" data-tab="planos" role="tab" aria-selected="${ui.homeTab === 'planos'}">Planos <span>${plans.length}</span></button>` : ''}
            ${cancelled.length ? `<button class="${ui.homeTab === 'canceladas' ? 'active' : ''}" data-action="home-tab" data-tab="canceladas" role="tab" aria-selected="${ui.homeTab === 'canceladas'}">Canceladas <span>${cancelled.length}</span></button>` : ''}
          </div>` : ''}
        </div>
        ${ui.homeTab === 'planos' ? '<p class="muted small">Planos são viagens em estudo: não aparecem entre as suas viagens. Quando decidir, abra o menu ⋯ e escolha <b>Tornar viagem definitiva</b>.</p>' : ''}
        ${!trips.length ? `<p class="muted">${ui.homeTab === 'canceladas' ? 'Nenhuma viagem cancelada.' : 'Nenhuma viagem definitiva ainda. Crie uma abaixo, ou transforme um plano em viagem.'}</p>` : ''}
        <div class="trip-grid">
          ${trips.map((t) => {
            const s = tripSummary(t);
            const past = t.endDate && t.endDate < today;
            return `
            <div class="ticket ${past ? 'past' : ''} ${t.cancelled ? 'cancelled' : ''} ${t.plan ? 'is-plan' : ''}">
              <div class="ticket-main">
                <a class="ticket-link" href="#/t/${t.id}"><b>${h(t.name || t.destination || 'Viagem')}</b></a>
                ${t.plan ? '<span class="plan-badge">📝 Plano</span>' : ''}
                <span>${isMulti(t) ? `🧭 ${h(destFull(t))}` : h(t.destination)}</span>
                <span class="muted small">${dateRange(t)}</span>
                ${t.cancelled
                  ? `<div class="ticket-actions">
                      <button class="btn small" data-action="trip-restore" data-id="${t.id}">Reativar</button>
                      <button class="btn small danger-outline" data-action="trip-delete" data-id="${t.id}">Excluir</button>
                    </div>`
                  : ''}
                  ${t.cancelled ? '' : `<button class="ticket-menu" data-action="trip-menu" data-id="${t.id}" aria-label="Opções de ${h(t.name || 'viagem')}" title="${t.plan ? 'Tornar definitiva, cancelar ou excluir' : 'Tornar plano, cancelar ou excluir'}">⋯</button>`}
              </div>
              <div class="ticket-stub">
                ${t.cancelled
                  ? `<span class="small">Cancelada</span><b>${t.cancelledAt ? fmtDate(t.cancelledAt.slice(0, 10), false) : ''}</b>`
                  : t.plan ? `<span class="small">Previsto</span><b>${money(s.planned, t.currency)}</b><span class="small">${tripDays(t).length} dias</span>`
                  : `<span class="small">${past ? 'Gasto' : 'Previsto'}</span>
                     <b>${money(past ? s.spent : s.planned, t.currency)}</b>
                     <span class="small">${h(countdown(t))}</span>`}
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>` : ''}

      ${comparable.length >= 2 ? `<a class="card lib-link" href="#/comparar">
        <span class="lib-link-icon" aria-hidden="true">⚖️</span>
        <span class="grow"><b>Comparar viagens</b><span class="muted small">Custos, km, dias e custo por pessoa lado a lado${plans.length ? ' — ótimo para decidir entre planos' : ''}</span></span>
        <span class="tour-chip-go" aria-hidden="true">›</span>
      </a>` : ''}

      <a class="card lib-link" href="#/restaurantes">
        <span class="lib-link-icon" aria-hidden="true">🍽️</span>
        <span class="grow"><b>Meus restaurantes</b><span class="muted small">${libSummaryTxt()}</span></span>
        <span class="tour-chip-go" aria-hidden="true">›</span>
      </a>

      <section class="card">
        <h2>Nova viagem</h2>
        <form data-form="new-trip" class="form-grid">
          <label>Nome<input name="name" placeholder="Férias em Maragogi" required></label>
          <label>Destino<input name="destination" placeholder="Maragogi, Brasil" required></label>
          <label>Início<input name="startDate" type="date" required></label>
          <label>Fim<input name="endDate" type="date" required></label>
          <label>Pessoas<input name="travelers" type="number" min="1" value="1"></label>
          <label>Moeda<select name="currency">${CURRENCIES.map((c) => `<option>${c}</option>`).join('')}</select></label>
          <fieldset class="span2 kind-field">
            <legend>É uma</legend>
            <label class="kind-opt"><input type="radio" name="kind" value="trip" ${ui.homeTab !== 'planos' ? 'checked' : ''}><span><b>✈️ Viagem definitiva</b><small>Aparece em Minhas viagens</small></span></label>
            <label class="kind-opt"><input type="radio" name="kind" value="plan" ${ui.homeTab === 'planos' ? 'checked' : ''}><span><b>📝 Plano</b><small>Em estudo: fica só na aba Planos</small></span></label>
          </fieldset>
          <button class="btn primary span2" type="submit">Criar</button>
        </form>
      </section>

      <section class="card">
        <h2>Configuração</h2>
        <div class="setting-row"><span>Tema</span>${themeSeg()}</div>
        <div class="chips">
          <span class="chip ${f.routes ? 'on' : 'off'}">${f.routes ? '✓' : '○'} Rotas reais${f.routes ? '' : ' (usando estimativa)'}</span>
          <span class="chip ${f.cloud ? 'on' : 'off'}">${f.cloud ? '✓' : '○'} Sincronização na nuvem</span>
        </div>
        <p class="muted small">${f.cloud
          ? 'Seus dados ficam salvos na nuvem e aparecem em todos os seus aparelhos.'
          : 'Sem Supabase configurado, os dados ficam só neste navegador. Faça backups ou configure a nuvem (veja o README).'}</p>
        <div class="row wrap">
          <button class="btn" data-action="export">Exportar backup</button>
          <label class="btn">Importar backup<input type="file" accept="application/json" data-action="import" hidden></label>
          <button class="btn ghost" data-action="logout">Sair</button>
        </div>
      </section>
    </main>`;
  renderSync();
}

function renderSync() {
  const el = document.getElementById('sync');
  if (!el) return;
  if (store.mode === 'offline') el.innerHTML = '<span title="Será sincronizado quando voltar a internet">📴 Offline</span>';
  else if (store.mode !== 'cloud') el.innerHTML = '<span title="Dados salvos só neste navegador">📱 Neste aparelho</span>';
  else if (store.sync === 'saving') el.innerHTML = '<span>Salvando…</span>';
  else if (store.sync === 'error') el.innerHTML = `<span class="sync-error" title="${h(store.syncError)}">⚠️ Erro ao salvar</span>`;
  else el.innerHTML = '<span title="Sincronizado">☁️ Salvo</span>';
}

// ---------------------------------------------------------------- tela da viagem
function renderTrip() {
  const t = trip();
  if (app.dataset.view !== `trip:${t.id}`) {
    app.dataset.view = `trip:${t.id}`;
    app.innerHTML = `
      <header class="topbar">
        <a class="back" href="#/" aria-label="Voltar para minhas viagens">←</a>
        <div class="title" id="trip-title"></div>
        <div class="mode-switch" id="mode-switch" role="group" aria-label="Modo"></div>
        <span id="countdown" class="countdown"></span>
        <span id="sync" class="sync"></span>
        ${themeButton()}
      </header>
      <nav class="tabs" id="tabs" aria-label="Seções da viagem"></nav>
      <main class="trip-layout" id="layout">
        <section class="panel" id="panel"></section>
        <div class="mapwrap">
          <div id="map"></div>
          <div class="map-layers" id="map-layers" role="group" aria-label="Rotas visíveis no mapa"></div>
          <div class="map-status" id="map-status" role="status" hidden></div>
          <div class="map-mobile-btns">
            <button class="map-only-btn" id="map-only-btn" data-action="map-only" aria-pressed="false">⤢ Só o mapa</button>
            <button class="map-only-btn map-hide-btn" data-action="map-hide" aria-label="Esconder o mapa">▴ Esconder mapa</button>
          </div>
        </div>
      </main>`;
    mountMap(document.getElementById('map'));
    ui.fitKey = '';
  }
  renderHeader();
  const mode = modeOf(ui.tab);
  app.classList.toggle('mode-viajar', mode === 'viajar');
  document.getElementById('mode-switch').innerHTML = `
    <a href="#/t/${t.id}/${ui.lastTab.planejar}" class="${mode === 'planejar' ? 'active' : ''}" ${mode === 'planejar' ? 'aria-current="true"' : ''} title="Montar a viagem: roteiro, reservas e resumo"><span aria-hidden="true">🗺️</span><span class="ms-l">Planejar</span></a>
    <a href="#/t/${t.id}/${ui.lastTab.viajar}" class="${mode === 'viajar' ? 'active' : ''}" ${mode === 'viajar' ? 'aria-current="true"' : ''} title="Durante a viagem: hoje, gastos e malas"><span aria-hidden="true">🎒</span><span class="ms-l">Viajar</span></a>`;
  const tabs = mode === 'viajar' ? TRAVEL_TABS : PLAN_TABS;
  document.getElementById('tabs').innerHTML = tabs.map(([id, icon, label]) =>
    `<a href="#/t/${t.id}/${id}" class="${ui.tab === id ? 'active' : ''}" ${ui.tab === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span>${label}</a>`).join('');
  document.getElementById('tabs').setAttribute('aria-label', mode === 'viajar' ? 'Modo Viajar' : 'Planejar a viagem');
  renderPanel();
  renderSync();
}

function renderHeader() {
  const t = trip();
  const el = document.getElementById('trip-title');
  if (!el || !t) return;
  el.innerHTML = `<b>${h(destTitle(t) || t.name || 'Viagem')}</b><small>${h(t.name)}${t.name ? ' — ' : ''}${dateRange(t)}</small>`;
  document.getElementById('countdown').textContent = countdown(t);
}

function renderPanel() {
  const panel = document.getElementById('panel');
  const t = trip();
  if (!panel || !t) return;
  const layout = document.getElementById('layout');
  const hidden = ui.mapHidden && !ui.mapOnly && !ui.pick;
  const cls = `trip-layout tab-${ui.tab}${ui.tab === 'gastos' ? ` exp-${ui.expView}` : ''}${ui.pick ? ' picking' : ''}${ui.mapOnly ? ' map-only' : ''}${hidden ? ' map-hidden' : ''}`;
  if (layout.className !== cls) {
    layout.className = cls;
    refreshSize();
  }
  const activeBind = document.activeElement?.dataset?.bind;
  const html = { roteiro: panelRoteiro, gastos: panelGastos, reservas: panelReservas, malas: panelMalas, resumo: panelResumo, hoje: panelHoje }[ui.tab](t);
  const cancelledBanner = t.cancelled ? `<div class="cancel-banner" role="status">Esta viagem está cancelada.
    <button class="btn small" data-action="trip-restore" data-id="${t.id}">Reativar</button></div>` : '';
  const showMapBar = hidden ? '<button class="map-show-bar" data-action="map-hide">🗺️ Mostrar mapa</button>' : '';
  const chipsScroll = panel.querySelector('.day-chips')?.scrollLeft || 0;
  const verBar = t.plan && !t.cancelled && modeOf(ui.tab) === 'planejar' ? versionBar(t) : '';
  panel.innerHTML = (ui.pick ? pickBanner() : '') + showMapBar + cancelledBanner + verBar + html;
  keepChipInView(panel.querySelector('.day-chips'), chipsScroll);
  const strip = panel.querySelector('[data-wx-strip]');
  const focus = strip?.querySelector('[data-focus]');
  if (strip && focus) strip.scrollLeft = Math.max(0, focus.offsetLeft - strip.offsetLeft - 8);
  if (activeBind) panel.querySelector(`[data-bind="${CSS.escape(activeBind)}"]`)?.focus();
  updateMap();
  if (ui.tab === 'roteiro' || ui.tab === 'hoje') { ensureWeather(t); ensureTides(t); }
  if (ui.tab === 'roteiro' && ui.detail) {
    const dp = t.places.find((x) => x.id === ui.detail);
    if (dp) ensureAttrRoute(t, dp);
    return; // nos detalhes, as rotas do dia não são consultadas
  }
  // rotas: o que já está salvo aparece na hora; o que falta é consultado depois de uma pausa
  if (ui.tab === 'roteiro' && ui.day !== 'all') scheduleRoutes(t, [ui.day]);
  else if (ui.tab === 'hoje') scheduleRoutes(t, [ui.hojeDay]);
  else if (ui.tab !== 'gastos' && ui.tab !== 'malas') scheduleRoutes(t, tripDays(t).map((_, i) => i));
  refreshStayOpts();
  refreshTransferModal();
}

// ---------------------------------------------------------------- tempo (Open-Meteo)
// Local da previsão de cada dia: hotel da noite (ou da manhã) e, sem hotel, o destino.
function dayPos(t, i) {
  const date = tripDays(t)[i];
  const st = nightStay(t, date) || morningStay(t, date);
  if (st && hasPos(st)) return { lat: st.lat, lng: st.lng };
  const d = destOn(t, date);
  if (hasPos(d)) return { lat: d.lat, lng: d.lng };
  return hasPos(t.center) ? t.center : null;
}
function dayWeather(t, i) {
  const date = tripDays(t)[i];
  return date && inRange(date, localToday()) ? forecastAt(dayPos(t, i), date) : null;
}
const tempTxt = (v) => (Number.isFinite(v) ? `${Math.round(v)}°` : '–');
function wxChip(t, i, big = false) {
  const w = dayWeather(t, i);
  if (!w) return '';
  const rain = Number.isFinite(w.rain) && w.rain >= 10 ? ` · 💧${Math.round(w.rain)}%` : '';
  return `<span class="wx ${big ? 'wx-big' : ''} ${w.rain >= 60 ? 'wx-rain' : ''}" title="${h(w.label)}${Number.isFinite(w.rain) ? ` · chance de chuva ${Math.round(w.rain)}%` : ''}"><span aria-hidden="true">${w.icon}</span> ${tempTxt(w.max)}<small>/${tempTxt(w.min)}</small>${rain}</span>`;
}
// ---------------------------------------------------------------- tempo hora a hora
const hh = (x) => `${x}h`;
const winTxt = (w) => (w.from === w.to ? `às ${hh(w.from)}` : `${hh(w.from)}–${hh(w.to + 1)}`);
function dayHours(t, i) {
  const date = tripDays(t)[i];
  return date && inRange(date, localToday()) ? hourlyAt(dayPos(t, i), date) : null;
}
// horário ocupado por um passeio com hora marcada (duração padrão: 1 h)
function busySpan(p) {
  const m = /^(\d{1,2}):(\d{2})/.exec(p.time || '');
  if (!m) return null;
  const start = +m[1] + +m[2] / 60;
  return { start, end: start + (num(p.duration) || 60) / 60 };
}
// passeios (não restaurantes) com horário que caem numa janela de chuva
function rainClashes(t, i, wins) {
  const out = [];
  for (const p of dayPlaces(t, i)) {
    if (p.category === 'comida') continue;
    const sp = busySpan(p);
    if (!sp) continue;
    const hit = wins.find((w) => w.from < sp.end && w.to + 1 > sp.start);
    if (hit) out.push({ p, w: hit, sp });
  }
  return out;
}
const spanTxt = (sp) => `${Math.floor(sp.start)}h${String(Math.round((sp.start % 1) * 60)).padStart(2, '0').replace(/^00$/, '')}–${Math.floor(sp.end)}h${String(Math.round((sp.end % 1) * 60)).padStart(2, '0').replace(/^00$/, '')}`;
// Resumo da chuva no dia + faixa hora a hora (recolhida por padrão)
function hourlyBlock(t, i) {
  const hours = dayHours(t, i);
  if (!hours) return '';
  const date = tripDays(t)[i];
  const isToday = date === localToday();
  const nowH = new Date().getHours();
  const wins = rainWindows(hours);
  const future = isToday ? wins.filter((w) => w.to >= nowH) : wins;
  const clashes = rainClashes(t, i, wins);
  const busy = new Set();
  dayPlaces(t, i).forEach((p) => { const sp = busySpan(p); if (sp) for (let x = Math.floor(sp.start); x < Math.ceil(sp.end); x++) busy.add(x); });
  const summary = future.length
    ? `🌧️ Chuva provável ${future.slice(0, 3).map((w) => `<b>${winTxt(w)}</b>`).join(', ')}${future.length > 3 ? '…' : ''} <span class="muted">(até ${Math.round(Math.max(...future.map((w) => w.pop)))}%)</span>`
    : `${isToday && wins.length ? '🌤️ Sem mais chuva prevista hoje' : '🌤️ Sem chuva prevista no dia'}`;
  const focus = isToday ? nowH : (busy.size ? Math.min(...busy) : 7);
  const cells = hours.map((x) => {
    const pop = Number.isFinite(x.pop) ? Math.round(x.pop) : null;
    const cls = [isRainy(x) ? 'rainy' : '', isToday && x.hour === nowH ? 'now' : '', isToday && x.hour < nowH ? 'past' : '', busy.has(x.hour) ? 'busy' : ''].filter(Boolean).join(' ');
    return `<div class="wx-h ${cls}" ${x.hour === focus ? 'data-focus' : ''} title="${hh(x.hour)} · ${h(x.label)}${pop != null ? ` · chuva ${pop}%` : ''}${Number.isFinite(x.mm) && x.mm > 0 ? ` · ${String(x.mm).replace('.', ',')} mm` : ''}">
      <small>${isToday && x.hour === nowH ? 'agora' : hh(x.hour)}</small>
      <span class="wx-ic" aria-hidden="true">${x.icon}</span>
      <b>${tempTxt(x.temp)}</b>
      <span class="wx-bar" aria-hidden="true"><i style="height:${pop || 0}%"></i></span>
      <small class="wx-pop">${pop != null ? `${pop}%` : '–'}</small>
    </div>`;
  }).join('');
  return `
    <section class="wx-hourly ${ui.wxOpen ? 'open' : ''}" aria-label="Previsão hora a hora">
      <button class="wx-sum" data-action="wx-toggle" aria-expanded="${ui.wxOpen}">
        <span class="grow">${summary}</span><span class="wx-more">${ui.wxOpen ? 'fechar ▴' : 'hora a hora ▾'}</span>
      </button>
      ${clashes.map(({ p, w, sp }) => `<div class="wx-warn">⚠️ <b>${h(p.name)}</b> (${spanTxt(sp)}) — chuva prevista ${winTxt(w)} (${Math.round(w.pop)}%)</div>`).join('')}
      ${ui.wxOpen ? `<div class="wx-strip" data-wx-strip>${cells}</div>
        <div class="wx-legend muted small"><span><i class="lg-rain"></i> chuva provável</span>${busy.size ? '<span><i class="lg-busy"></i> passeio marcado</span>' : ''}<span>Fonte: Open-Meteo</span></div>` : ''}
    </section>`;
}

// Busca a previsão dos locais da viagem (uma consulta por local, com cache de 3 h).
let wxAsked = '';
// ---------------------------------------------------------------- marés
// Ligadas quando a viagem é de praia (tipo "Praia" na mala) ou pelo botão em Reservas.
const tidesOn = (t) => (t.tides != null ? !!t.tides : !!t.packing?.types?.includes('praia'));
let tideAsked = '';
function ensureTides(t) {
  if (!tidesOn(t)) return;
  const today = localToday();
  const locs = new Map();
  tripDays(t).forEach((d, i) => { if (tideInRange(d, today)) { const pos = dayPos(t, i); if (pos) locs.set(`${pos.lat.toFixed(2)},${pos.lng.toFixed(2)}`, pos); } });
  const sig = `${t.id}|${[...locs.keys()].join(';')}|${today}`;
  if (!locs.size || sig === tideAsked) return;
  tideAsked = sig;
  Promise.all([...locs.values()].map(fetchTides)).then((news) => {
    if (news.some(Boolean) && ui.tripId === t.id && (ui.tab === 'roteiro' || ui.tab === 'hoje') && !document.activeElement?.matches?.('input, textarea')) renderPanel();
  });
}
function tideBlock(t, i) {
  if (!tidesOn(t)) return '';
  const date = tripDays(t)[i];
  const pos = dayPos(t, i);
  if (!pos) return '<div class="tide-line muted small">🌊 Marés: localize a hospedagem ou o destino no mapa para ver a tábua do dia.</div>';
  const td = tidesAt(pos, date);
  if (!td) {
    if (noTideData(pos)) return '<div class="tide-line muted small">🌊 Sem dados de maré para este local (longe do mar?).</div>';
    if (!tideInRange(date, localToday())) return `<div class="tide-line muted small">🌊 A tábua de marés aparece até ${TIDE_RANGE_DAYS} dias antes do dia.</div>`;
    return '';
  }
  // curva do dia (SVG) com os horários dos passeios em destaque
  const W = 240, H = 44, vals = td.hours.filter(Number.isFinite);
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (hr) => (hr / 23) * W, y = (v) => H - 4 - ((v - lo) / span) * (H - 8);
  const path = td.hours.map((v, hr) => (Number.isFinite(v) ? `${hr === 0 ? 'M' : 'L'}${x(hr).toFixed(1)},${y(v).toFixed(1)}` : '')).join(' ');
  const busy = dayPlaces(t, i).map(busySpan).filter(Boolean).map((sp) => `<rect x="${x(sp.start).toFixed(1)}" y="0" width="${Math.max(2, x(sp.end) - x(sp.start)).toFixed(1)}" height="${H}" class="tide-busy"/>`).join('');
  const isToday = date === localToday();
  const now = isToday ? new Date().getHours() + new Date().getMinutes() / 60 : null;
  const marks = td.extremes.map((e) => `<circle cx="${x(e.min / 60).toFixed(1)}" cy="${y(e.h).toFixed(1)}" r="3" class="tide-${e.type}"/>`).join('');
  const chips = td.extremes.map((e) => `<span class="tide-chip tide-${e.type}${isToday && e.min / 60 < now ? ' past' : ''}">${e.type === 'alta' ? '⬆︎' : '⬇︎'} ${e.type === 'alta' ? 'Alta' : 'Baixa'} <b>${minTxt(e.min)}</b> <small>${String(e.h.toFixed(1)).replace('.', ',')} m</small></span>`).join('');
  return `
    <section class="tides" aria-label="Tábua de marés">
      <div class="tides-head"><b>🌊 Marés</b><span class="muted small">variação de ${String(td.range.toFixed(1)).replace('.', ',')} m</span></div>
      <div class="tide-chips">${chips || '<span class="muted small">sem pico de maré no dia</span>'}</div>
      <svg class="tide-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${busy}<path d="${path}" class="tide-path"/>${marks}${now != null ? `<line x1="${x(now).toFixed(1)}" x2="${x(now).toFixed(1)}" y1="0" y2="${H}" class="tide-now"/>` : ''}</svg>
      <div class="tide-axis muted"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
      <p class="muted tide-note">Previsão de modelo (Open-Meteo), boa para planejar passeios na maré baixa; não serve para navegação. Faixas claras = seus passeios.</p>
    </section>`;
}
function ensureWeather(t) {
  const today = localToday();
  const days = tripDays(t);
  const locs = new Map();
  days.forEach((d, i) => { if (inRange(d, today)) { const pos = dayPos(t, i); if (pos) locs.set(`${pos.lat.toFixed(2)},${pos.lng.toFixed(2)}`, pos); } });
  const sig = `${t.id}|${[...locs.keys()].join(';')}|${today}`;
  if (!locs.size || sig === wxAsked) return;
  wxAsked = sig;
  Promise.all([...locs.values()].map(fetchForecast)).then((news) => {
    if (news.some(Boolean) && ui.tripId === t.id && (ui.tab === 'roteiro' || ui.tab === 'hoje') && !document.activeElement?.matches?.('input, textarea')) renderPanel();
  });
}

// ---------------------------------------------------------------- modo "Hoje"
// Link de navegação até um ponto (Google Maps: funciona no app do celular e no navegador).
const GMAPS_MODE = { foot: 'walking', bike: 'bicycling', rental: 'driving', drive: 'driving', transfer: 'driving' };
const navLinks = (pt, cat) => {
  const ll = `${pt.lat},${pt.lng}`;
  const car = !['foot', 'bike'].includes(cat);
  return `<a class="btn primary small" href="https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=${GMAPS_MODE[cat] || 'driving'}" target="_blank" rel="noopener">🧭 Ir com Google Maps</a>
    ${car ? `<a class="btn small" href="https://waze.com/ul?ll=${ll}&navigate=yes" target="_blank" rel="noopener">Waze</a>` : ''}`;
};
function todayCard(t, i) {
  const rf = routeFor(t, i);
  const ps = dayPlaces(t, i);
  const pd = plannedDay(t, i);
  const spent = sumAmount(spentOn(t, tripDays(t)[i]));
  const pct = pd.total > 0 ? Math.min(100, (spent / pd.total) * 100) : 0;
  const next = ps.find((p) => !p.done);
  // trecho que chega à próxima parada (para escolher a pé / carro no link)
  const legCat = (owner) => { const k = rf.owners.findIndex((o) => o.includes(owner)); return k > 0 ? rf.legs[k - 1]?.cat : 'drive'; };
  const end = rf.end && hasPos(rf.end) ? rf.end : null;
  let nextHtml;
  if (next) {
    const leg = rf.route && (() => { const k = rf.owners.findIndex((o) => o.includes(next.id)); return k > 0 ? rf.route.legs[k - 1] : null; })();
    nextHtml = `
      <div class="today-next">
        <div class="muted small">Próxima parada</div>
        <div class="today-name">${catIcon(next.category)} ${h(next.name)}</div>
        <div class="muted small">${[next.time ? `🕒 ${h(next.time)}` : '', next.duration ? `⏱️ ${fmtDuration(next.duration)}` : '', leg ? `${LEG_CATS[legCat(next.id)]?.icon || ''} ${dur(leg.duration)} · ${km(leg.distance)} até lá` : ''].filter(Boolean).join(' · ')}</div>
        <div class="row wrap today-actions">
          ${hasPos(next) ? navLinks(next, legCat(next.id)) : '<span class="warn small">Sem posição no mapa</span>'}
          <button class="btn small" data-action="today-done" data-id="${next.id}">✓ Feito</button>
        </div>
      </div>`;
  } else if (ps.length) {
    nextHtml = `<div class="today-next"><div class="today-name">🎉 Tudo feito por hoje!</div>
      ${end ? `<div class="row wrap today-actions">${navLinks(end, legCat('end'))}<span class="muted small">Voltar para ${h(end.name)}</span></div>` : ''}</div>`;
  } else {
    nextHtml = '<div class="today-next"><div class="muted">Nenhuma parada hoje. Dia livre!</div></div>';
  }
  return `
    <section class="today-card" aria-label="Hoje">
      <div class="today-head">
        <div><span class="today-kicker">${tripDays(t)[i] === localToday() ? 'Hoje' : fmtDate(tripDays(t)[i])}</span> <b>Dia ${i + 1}</b>${isMulti(t) && destOn(t, tripDays(t)[i]) ? ` <span class="today-dest">📍 ${h(placeName(destOn(t, tripDays(t)[i]).name))}</span>` : ''} <span class="muted small">${WEEKDAYS[new Date(`${tripDays(t)[i]}T12:00`).getDay()]}</span></div>
        ${wxChip(t, i, true)}
      </div>
      ${(() => {
        const hrs = dayHours(t, i);
        if (!hrs) return '';
        const nowH = new Date().getHours();
        const wins = rainWindows(hrs).filter((w) => w.to >= nowH);
        return `<div class="today-rain">${wins.length ? `🌧️ Chuva provável ${wins.slice(0, 3).map(winTxt).join(', ')}` : '🌤️ Sem chuva prevista para o resto do dia'}</div>`;
      })()}
      ${nextHtml}
      ${ps.length > 1 ? `<ol class="today-list">${ps.map((p) => `
        <li class="${p.done ? 'done' : ''} ${p === next ? 'is-next' : ''}">
          <button class="today-check" data-action="today-done" data-id="${p.id}" aria-pressed="${!!p.done}" aria-label="${p.done ? 'Desmarcar' : 'Marcar como feito'}: ${h(p.name)}">${p.done ? '✓' : ''}</button>
          <span class="grow ellipsis">${h(p.name)}</span><span class="muted small">${h(p.time || '')}</span>
        </li>`).join('')}</ol>` : ''}
      <div class="today-money">
        <div class="row"><span class="grow small">${tripDays(t)[i] === localToday() ? 'Gasto hoje' : 'Gasto no dia'} <b>${money(spent, t.currency)}</b> de ${money(pd.total, t.currency)} previsto</span>
          <a class="btn small" href="#/t/${t.id}/gastos" data-action="hoje-gasto" data-date="${tripDays(t)[i]}">＋ Gasto</a></div>
        <div class="bar thin ${spent > pd.total ? 'over' : ''}"><div style="width:${pct}%"></div></div>
      </div>
    </section>`;
}

// Fileira de dias: ao redesenhar, mantém a rolagem onde estava e traz o dia escolhido
// para o centro se ele estiver fora da vista (antes voltava sempre para o início).
function keepChipInView(row, prevLeft) {
  if (!row) return;
  row.scrollLeft = prevLeft;
  const active = row.querySelector('.chip-btn.active');
  if (!active) return;
  const left = active.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft, right = left + active.offsetWidth;
  if (left < row.scrollLeft + 8 || right > row.scrollLeft + row.clientWidth - 8) {
    const target = left - (row.clientWidth - active.offsetWidth) / 2;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollTo({ left: Math.max(0, target), behavior: prevLeft || !smooth ? 'smooth' : 'auto' });
  }
}

// Evita gastar a cota: lê o cache imediatamente e só consulta o servidor 1,5 s depois da
// última mudança (várias edições seguidas viram uma consulta só), um dia de cada vez.
let routeTimer = null;
function scheduleRoutes(t, days) {
  days.forEach((i) => ensureRoute(t, i, { cacheOnly: true }));
  const tours = (ui.tab === 'roteiro' && ui.day !== 'all') ? dayPlaces(t, ui.day).filter((p) => p.attractions?.length) : [];
  tours.forEach((p) => ensureAttrRoute(t, p, { all: false, cacheOnly: true }));
  clearTimeout(routeTimer);
  if (!ui.autoRoutes) return;
  routeTimer = setTimeout(async () => {
    for (const i of days) {
      if (ui.tripId !== t.id) return;
      await ensureRoute(t, i);
    }
    for (const p of tours) if (ui.tripId === t.id) await ensureAttrRoute(t, p, { all: false });
  }, 1500);
}
// quantos dias da viagem ainda estão sem rota calculada
const missingRouteDays = (t) => tripDays(t).filter((_, i) => { const rf = routeFor(t, i); return rf.points.length > 1 && !rf.route; }).length;
// avisos de rota aparecem uma vez por sessão (e não a cada dia)
const shownNotes = new Set();
const noteOnce = (msg, kind) => { if (msg && !shownNotes.has(msg)) { shownNotes.add(msg); toast(msg, kind); } };

// ---------------------------------------------------------------- posições (endereços e "marcar no mapa")
// kind: stay | place | flight | car | new ; prefix: '' (lat/lng) ou from/to/pickup/return
const coordKeys = (prefix) => (prefix ? [`${prefix}Lat`, `${prefix}Lng`] : ['lat', 'lng']);
const posOf = (obj, prefix) => {
  const [a, b] = coordKeys(prefix);
  return obj && Number.isFinite(obj[a]) && Number.isFinite(obj[b]) ? { lat: obj[a], lng: obj[b] } : null;
};
function objOf(t, kind, id) {
  if (kind === 'new') return ui.np;
  if (kind === 'attr') {
    const [pid, aid] = id.split(':');
    return t.places.find((x) => x.id === pid)?.attractions?.find((a) => a.id === aid);
  }
  return ({ stay: t.stays, place: t.places, flight: t.flights, car: t.cars }[kind] || []).find((x) => x.id === id);
}
function setPos(obj, prefix, pos) {
  const [a, b] = coordKeys(prefix);
  obj[a] = pos ? pos.lat : null;
  obj[b] = pos ? pos.lng : null;
}

function pickBanner() {
  return `<div class="pick-banner" role="status">📍 Toque no mapa para marcar <b>${h(ui.pick.label)}</b>
    <button class="btn small" data-action="pick-cancel">Cancelar</button></div>`;
}

function reopenAttrDialog() {
  if (ui.reopenTransfer) {
    const sid = ui.reopenTransfer;
    ui.reopenTransfer = null;
    const t = trip();
    const s = t?.stays.find((x) => x.id === sid);
    if (s) openTransferModal(t, s);
    return;
  }
  if (ui.reopenPlace) {
    const pid = ui.reopenPlace;
    ui.reopenPlace = null;
    const t = trip();
    const p = t?.places.find((x) => x.id === pid);
    if (p) placeDialog(t, p);
    return;
  }
  const id = ui.reopenAttr;
  ui.reopenAttr = null;
  const t = trip();
  const p = id && t?.places.find((x) => x.id === id);
  if (p) attractionsDialog(t, p);
}

function startPick(kind, id, prefix, label) {
  const t = trip();
  ui.pick = { kind, id, prefix, label };
  setPicking((pos) => {
    const obj = objOf(t, kind, id);
    if (obj) {
      setPos(obj, prefix, pos);
      if (kind === 'attr') delete obj.addr;
      if (kind === 'new') obj.address = '';
      else save();
    }
    cancelPick();
    toast('Posição marcada.', 'ok');
    renderPanel();
    reopenAttrDialog();
  });
  renderPanel();
  if (window.innerWidth < 900) window.scrollTo(0, 0);
}

// Texto usado para buscar a posição de um endereço.
function locateQuery(t, kind, obj, prefix) {
  if (kind === 'stay') return prefix ? obj[`${prefix}Address`] || '' : obj.address || obj.name;
  if (kind === 'flight') return obj[`${prefix}Address`] || (obj[prefix] ? `Aeroporto ${obj[prefix]}` : '');
  if (kind === 'car') return obj[`${prefix}Address`] || '';
  return '';
}

// ponto de referência das buscas: destino do dia (multidestino) ou o destino da viagem
function nearOf(t, i) {
  const date = i != null ? tripDays(t)[i] : null;
  const d = date ? destOn(t, date) : null;
  return hasPos(d) ? { lat: d.lat, lng: d.lng } : t.center;
}
const nearDate = (t, date) => { const i = date ? tripDays(t).indexOf(date) : -1; return nearOf(t, i >= 0 ? i : null); };

async function locate(t, kind, id, prefix) {
  const obj = objOf(t, kind, id);
  const q = locateQuery(t, kind, obj, prefix);
  if (!q) throw new Error('Preencha o endereço primeiro.');
  const near = kind === 'stay' ? nearDate(t, /^transferOut/.test(prefix || '') ? obj.checkout : obj.checkin) : kind === 'car' ? nearDate(t, (obj[prefix === 'return' ? 'returnAt' : 'pickupAt'] || '').slice(0, 10)) : t.center;
  let r = await geocode(q, near);
  if (!r.results.length && kind === 'stay' && !prefix && obj.name && obj.address) r = await geocode(`${obj.name}, ${obj.address}`, near);
  const p = r.results[0];
  if (!p) throw new Error('Endereço não encontrado. Use "Marcar no mapa".');
  setPos(obj, prefix, p);
  save();
  return p;
}

// Campo de endereço com botões "buscar" e "marcar no mapa".
function addressField(t, kind, obj, prefix, label, placeholder = '') {
  const field = prefix ? `${prefix}Address` : 'address';
  const busyKey = `loc-${kind}-${obj.id}-${prefix}`;
  const located = posOf(obj, prefix);
  return `
    <label class="span2">${label}
      <span class="input-with-btn">
        <input data-bind="${kind}:${obj.id}.${field}" data-coords="${prefix}" value="${h(obj[field] || '')}" placeholder="${h(placeholder)}">
        <button class="icon ibig" data-action="locate" data-kind="${kind}" data-id="${obj.id}" data-prefix="${prefix}" title="Buscar endereço no mapa" aria-label="Buscar endereço no mapa" ${ui.busy[busyKey] ? 'disabled aria-busy="true"' : ''}>${ui.busy[busyKey] ? '<span class="spin-sm"></span>' : '🔎'}</button>
        <button class="icon ibig" data-action="pick" data-kind="${kind}" data-id="${obj.id}" data-prefix="${prefix}" data-label="${h(label.toLowerCase())}" title="Marcar no mapa" aria-label="Marcar no mapa">📍</button>
      </span>
      <span class="loc-status ${located ? 'ok' : 'muted'}">${ui.busy[busyKey] ? 'Procurando…' : located ? '✓ No mapa' : 'Ainda não está no mapa'}</span>
    </label>`;
}

// ---------------------------------------------------------------- aba Roteiro
function placeMeta(p) {
  const t = trip();
  return [
    `${catIcon(p.category)} ${h((CATEGORIES[p.category] || CATEGORIES.outro).split(' ')[1])}`,
    p.category !== 'comida' && num(p.duration) ? `⏱️ ${fmtDuration(p.duration)}` : '',
    t && placeCost(t, p) ? `${p.optional && p.category !== 'comida' ? '+' : ''}${money(placeCost(t, p), cur())}` : '',
    p.optional && p.category !== 'comida' ? '<span class="opt-tag">opcional</span>' : '',
    hasPos(p) ? '' : '<span class="warn">sem posição no mapa</span>',
  ].filter(Boolean).join(' · ');
}

function daySelect(t, value, attrs) {
  const days = tripDays(t);
  return `<select ${attrs} aria-label="Dia">
    <option value="">Sem dia</option>
    ${days.map((d, i) => `<option value="${i}" ${value === i ? 'selected' : ''}>Dia ${i + 1} · ${fmtDate(d)}</option>`).join('')}
  </select>`;
}

function routeFor(t, i) {
  const plan = dayPlan(t, i);
  const key = JSON.stringify([plan.points, plan.legs.map((l) => l.cat)]);
  return { ...plan, key, route: ui.routes.get(key) };
}

// trecho que chega ao ponto deste dono (só para o primeiro dono de pontos repetidos)
function legInto(rf, owner) {
  if (!rf.route) return null;
  const k = rf.owners.findIndex((o) => o[0] === owner);
  return k > 0 ? rf.route.legs[k - 1] : null;
}
// Seletor "como chegar" do trecho: Automático / A pé / Bike / Carro / Táxi
const LEG_LABEL_SHORT = { rental: 'Carro alugado', drive: 'Carro/app', transfer: 'Táxi/traslado', foot: 'A pé', bike: 'Bike', boat: 'Barco' };
function legSelect(rf, owner, k) {
  const plan = rf.legs[k - 1];
  const choices = plan.carLeg ? ['rental', 'foot', 'bike', 'transfer', 'boat'] : ['foot', 'bike', 'drive', 'transfer', 'boat'];
  const a = LEG_CATS[plan.auto];
  return `<select class="leg-mode ${plan.manual ? 'manual' : ''}" data-leg-owner="${h(owner)}" data-leg-date="${rf.date}" aria-label="Como chegar" title="Como chegar até aqui">
    <option value="">${a.icon} Auto</option>
    ${choices.map((c) => `<option value="${c}" ${plan.manual && plan.cat === c ? 'selected' : ''}>${LEG_CATS[c].icon} ${LEG_LABEL_SHORT[c]}</option>`).join('')}
  </select>`;
}
const legRow = (rf, owner) => {
  const k = rf.owners.findIndex((o) => o[0] === owner);
  if (k <= 0 || !rf.legs[k - 1]) return '';
  const plan = rf.legs[k - 1];
  const c = LEG_CATS[plan.cat] || LEG_CATS.foot;
  const leg = rf.route?.legs[k - 1];
  const info = leg ? `${dur(leg.duration)} · ${km(leg.distance)}` : '<span class="muted">sem rota ainda</span>';
  const sel = legSelect(rf, owner, k);
  const t = trip();
  const lc = legCostOf(t, rf.date, owner);
  const price = `<button class="leg-cost ${lc.total ? 'on' : ''}" data-action="leg-cost" data-owner="${h(owner)}" data-date="${rf.date}" title="${lc.total ? `Translado${lc.note ? `: ${h(lc.note)}` : ''} — editar valor` : 'Colocar o valor do translado (barco, táxi, van…)'}">${lc.total ? `💰 ${money(lc.total, t.currency)}` : '＋ R$'}</button>`;
  const kind = plan.cat === 'transfer' ? ' <span class="muted">táxi/traslado</span>' : plan.cat === 'boat' ? ' <span class="muted">barco · tempo estimado</span>' : '';
  if (ui.kmMode && leg) {
    return `<li class="leg leg-${c.group} leg-km" title="${h(c.label)}"><span class="km-pill">${km(leg.distance)}</span> ${c.icon} ${h(c.label)} · ${dur(leg.duration)} ${price} ${sel}</li>`;
  }
  return `<li class="leg leg-${c.group}" title="${h(c.label)}">${c.icon} ${info}${kind}${lc.note && lc.total ? ` <span class="muted">· ${h(lc.note)}</span>` : ''} ${price} ${sel}</li>`;
};
// odômetro: km acumulados do dia até o ponto deste dono
function odometer(rf, owner) {
  if (!ui.kmMode || !rf.route) return '';
  const k = rf.owners.findIndex((o) => o.includes(owner));
  if (k < 0) return '';
  const total = rf.route.legs.slice(0, k).reduce((s, l) => s + (l?.distance || 0), 0);
  return `<span class="odo" title="Distância acumulada no dia">km ${(total / 1000).toFixed(1).replace('.', ',')}</span>`;
}
const anchorRow = (a, extra = '', odo = '') => (a ? `<li class="anchor"><span class="anchor-icon" aria-hidden="true">${a.icon}</span><span class="grow"><b>${h(a.name)}</b>${extra}</span>${odo}</li>` : '');
const kmFmt = (k) => `${Math.round(k).toLocaleString('pt-BR')} km`;

// voos do dia, com a distância de avião
// modo km na visão geral: "Pousada · 12 km · Galés · 12 km · Pousada"
function kmStages(t, i) {
  const rf = routeFor(t, i);
  if (rf.points.length < 2) return '<span class="muted small">Dia livre</span>';
  const names = rf.owners.map((o) => {
    const it = rf.items.find((x) => x.owner === o[0]);
    return it ? (it.kind === 'place' ? it.name : it.name.replace('Retirada do carro', 'Retirada').replace('Devolução do carro', 'Devolução')) : '';
  });
  const parts = [`<span>${h(names[0])}</span>`];
  for (let k = 1; k < names.length; k++) {
    const leg = rf.route?.legs[k - 1];
    parts.push(`<span class="km-pill">${leg ? km(leg.distance) : '…'}</span>`, `<span>${h(names[k])}</span>`);
  }
  return `<span class="small stages">${parts.join('')}</span>`;
}

// alternativas de um passeio, logo abaixo do vigente
// ---------------------------------------------------------------- atrações do passeio
// Checklist recolhido no cartão: só as atrações marcadas com ⭐ (as que mais interessam).
function attractionChecklist(t, p) {
  const list = p.attractions || [];
  if (!list.length) return '';
  const st = attractionTotals(p);
  const fav = list.filter((a) => a.interest);
  const priceTxt = (a) => (a.price === '' || a.price == null ? '' : num(a.price) ? money(a.price, t.currency) : 'grátis');
  const summary = fav.length
    ? `⭐ Quero ver <b class="attr-count">${st.done}/${st.fav}</b>${st.favPP ? ` · ${money(st.favPP, t.currency)}/pessoa` : ''}`
    : `🎟️ ${list.length} ${list.length > 1 ? 'atrações' : 'atração'} · nenhuma marcada com ⭐`;
  return `
    <details class="attr-check" data-attr-place="${p.id}" ${ui.attrOpen.has(p.id) ? 'open' : ''}>
      <summary>${summary}</summary>
      ${fav.length ? `<ul>${fav.map((a) => `
        <li class="${a.done ? 'done' : ''}">
          <label><input type="checkbox" data-attr-done="${p.id}:${a.id}" ${a.done ? 'checked' : ''}><span>${h(a.name || 'Sem nome')}</span></label>
          <span class="muted small">${priceTxt(a)}</span>
        </li>`).join('')}</ul>` : ''}
      <button class="link small" data-action="attr-open" data-id="${p.id}">Ver todas e editar</button>
    </details>`;
}

// Trajeto dentro do passeio: entrada do passeio → atrações localizadas (as ⭐, se houver; senão todas).
const ATTR_MODES = ['foot', 'bike', 'drive', 'transfer', 'boat'];
const ATTR_MODE_LABEL = { foot: '🚶 A pé', bike: '🚲 Bike', drive: '🚗 Carro', transfer: '🚐 Táxi/app', boat: '⛵ Barco' };
function attrTour(p, all = ui.detailAll) {
  const list = (p.attractions || []).filter((a) => hasPos(a));
  const anyFav = list.some((a) => a.interest);
  const stops = all || !anyFav ? list : list.filter((a) => a.interest);
  const start = hasPos(p) ? [[p.lat, p.lng]] : [];
  const points = [...start, ...stops.map((a) => [a.lat, a.lng])];
  const cats = stops.slice(start.length ? 0 : 1).map((a) => (ATTR_MODES.includes(a.by) ? a.by : 'foot'));
  const key = JSON.stringify([points, cats]);
  return { stops, points, cats, key, hasStart: !!start.length, anyFav, route: ui.attrRoutes.get(key) };
}
const attrPending = new Set();
async function ensureAttrRoute(t, p, { all = ui.detailAll, cacheOnly = false } = {}) {
  const tour = attrTour(p, all);
  if (tour.points.length < 2 || attrPending.has(tour.key)) return;
  if (tour.route) { if (!all) keepTourStats(p, tour, tour.route); return; }
  attrPending.add(tour.key);
  try {
    const cached = await chainCached(tour.points, tour.cats);
    if (!cached && (cacheOnly || (!ui.autoRoutes && !ui.forceAttr))) return;
    const run = () => routeChain(tour.points, tour.cats);
    const r = cached ? await run() : await withMapBusy('Calculando o trajeto do passeio…', run);
    ui.attrRoutes.set(tour.key, r);
    if (r.warning) noteOnce(r.warning, 'warn');
    const changed = !all && keepTourStats(p, tour, r);
    if (ui.detail === p.id || (changed && ui.tab === 'roteiro' && !ui.detail)) renderPanel();
  } catch (e) {
    if (e.status !== 0) toast(`Trajeto do passeio: ${e.message}`, 'error');
  } finally {
    attrPending.delete(tour.key);
    ui.forceAttr = false;
  }
}

// km do trajeto entre as atrações (modo padrão: só as ⭐) guardado no passeio, para o cartão
function keepTourStats(p, tour, r) {
  const st = { key: tour.key, n: tour.stops.length, distance: Math.round(r.distance), duration: Math.round(r.duration), estimate: r.source === 'estimate' };
  if (JSON.stringify(p.tourStats) === JSON.stringify(st)) return false;
  p.tourStats = st;
  save();
  return true;
}
// Resumo do passeio no cartão: atrações e km entre elas (quando calculado). Abre os Detalhes.
function tourChip(p) {
  const list = p.attractions || [];
  if (!list.length) return '';
  const tour = attrTour(p, false);
  const st = p.tourStats?.key === tour.key ? p.tourStats : null;
  const fav = list.filter((a) => a.interest).length;
  const parts = [`🎟️ ${list.length} atraç${list.length === 1 ? 'ão' : 'ões'}${fav ? ` · ⭐ ${fav}` : ''}`];
  if (st) parts.push(`<b>📏 ${km(st.distance)}</b> · ${dur(st.duration)}${st.estimate ? ' (estimado)' : ''}`);
  else if (tour.points.length > 1) parts.push('<span class="muted">trajeto não calculado</span>');
  else parts.push('<span class="muted">sem locais</span>');
  return `<button class="tour-chip" data-action="detail-open" data-id="${p.id}" title="Ver atrações, rotas e km entre elas">${parts.join(' · ')}<span class="tour-chip-go" aria-hidden="true">›</span></button>`;
}

// Passeios desativados: recolhidos, com Reativar (volta para o mesmo dia e posição) e Remover.
function disabledList(t, list) {
  if (!list.length) return '';
  return `
    <details class="off-list" ${ui.offOpen ? 'open' : ''} data-off-list>
      <summary>⏸ ${list.length} passeio${list.length > 1 ? 's' : ''} desativado${list.length > 1 ? 's' : ''}</summary>
      <ul>${list.map((p) => `
        <li>
          <span class="grow"><b>${h(p.name)}</b><span class="muted small">${placeMeta(p)}</span></span>
          <button class="btn small" data-action="place-enable" data-id="${p.id}">▶ Reativar</button>
          <button class="icon small-icon danger" data-action="remove-place" data-id="${p.id}" aria-label="Remover ${h(p.name)}" title="Remover de vez">✕</button>
        </li>`).join('')}</ul>
      <p class="muted small">Desativados não entram no roteiro, na rota, nos custos nem no mapa.</p>
    </details>`;
}

// Painel "Detalhes do passeio": atrações na ordem, trechos com km e tempo, e o mapa só com elas.
function detailPanel(t, p) {
  const tour = attrTour(p);
  const r = tour.route;
  const c = t.currency;
  const all = p.attractions || [];
  const noPos = all.filter((a) => !hasPos(a));
  const st = attractionTotals(p);
  const i = p.day;
  const legHtml = (k) => {
    const cat = tour.cats[k];
    const leg = r?.legs[k];
    const ci = LEG_CATS[cat];
    return `<li class="leg leg-${ci.group}">${ci.icon} ${leg ? `${dur(leg.duration)} · <b>${km(leg.distance)}</b>` : '<span class="muted">calculando…</span>'} <span class="muted">${ci.label}</span></li>`;
  };
  let k = 0;
  const priceTxt = (a) => (a.price === '' || a.price == null ? '' : num(a.price) ? money(a.price, c) : 'grátis');
  const byCat = r ? Object.entries(r.byCat).filter(([, v]) => v > 1).map(([cat, v]) => `<span class="chip">${LEG_CATS[cat].icon} ${km(v)}</span>`).join('') : '';
  return `
    <div class="detail-top">
      <button class="btn small" data-action="detail-close">← Voltar${Number.isInteger(i) ? ` ao dia ${i + 1}` : ''}</button>
      <button class="btn small ghost" data-action="attr-open" data-id="${p.id}">🎟️ Editar atrações</button>
    </div>
    <section class="card detail-card">
      <div class="muted small">Detalhes do passeio</div>
      <h2>${catIcon(p.category)} ${h(p.name)}</h2>
      <div class="muted small">${placeMeta(p)}</div>
      <div class="km-grid">
        <div class="km-box"><span class="km-icon" aria-hidden="true">🎟️</span><b>${tour.stops.length}</b><span class="muted small">atraç${tour.stops.length === 1 ? 'ão' : 'ões'} no trajeto</span></div>
        <div class="km-box"><span class="km-icon" aria-hidden="true">📏</span><b>${r ? km(r.distance) : '–'}</b><span class="muted small">${r ? `${dur(r.duration)} de deslocamento${r.source === 'estimate' ? ' (estimado)' : ''}` : tour.points.length > 1 ? (ui.autoRoutes ? 'calculando…' : 'rota não calculada') : 'entre as atrações'}</span></div>
      </div>
      ${byCat ? `<div class="chips">${byCat}</div>` : ''}
      ${tour.anyFav ? `<div class="seg detail-seg" role="tablist">
        <button class="${ui.detailAll ? '' : 'active'}" data-action="detail-all" data-all="0">⭐ Só as marcadas</button>
        <button class="${ui.detailAll ? 'active' : ''}" data-action="detail-all" data-all="1">Todas</button>
      </div>` : ''}
      ${!r && tour.points.length > 1 && !ui.autoRoutes ? '<button class="btn small" data-action="attr-calc" data-id="' + p.id + '">Calcular trajeto</button>' : ''}
    </section>
    ${tour.points.length ? `
    <ol class="stops">
      ${tour.hasStart ? `<li class="anchor"><span class="anchor-icon" aria-hidden="true">${catIcon(p.category)}</span><span class="grow"><b>Entrada · ${h(p.name)}</b></span></li>` : ''}
      ${tour.stops.map((a, idx) => `
        ${tour.hasStart || idx > 0 ? legHtml(tour.hasStart ? idx : idx - 1) : ''}
        <li class="card stop attr-stop ${a.done ? 'done' : ''}">
          <div class="stop-head">
            <span class="num ${a.interest ? 'num-fav' : ''}">${++k}</span>
            <div class="grow"><b>${h(a.name || 'Sem nome')}</b>${a.interest ? ' <span class="fav-star" title="Marcada">★</span>' : ''}
              <div class="muted small">${[priceTxt(a), a.done ? '✓ visitada' : ''].filter(Boolean).join(' · ')}</div></div>
            <a class="icon small-icon" href="https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}&travelmode=${GMAPS_MODE[tour.cats[tour.hasStart ? idx : idx - 1]] || 'walking'}" target="_blank" rel="noopener" title="Navegar até aqui" aria-label="Navegar até ${h(a.name)}">🧭</a>
          </div>
        </li>`).join('')}
    </ol>` : ''}
    ${!all.length ? '<div class="empty card">Este passeio ainda não tem atrações. Toque em "🎟️ Editar atrações" para adicionar.</div>' : ''}
    ${noPos.length ? `<div class="hint">📍 ${noPos.length} atraç${noPos.length === 1 ? 'ão' : 'ões'} sem localização (${noPos.map((a) => h(a.name || 'sem nome')).join(', ')}). Abra <b>Editar atrações</b> e use 🔎 ou 📍 para entrar no trajeto.</div>` : ''}
    ${!hasPos(p) && tour.stops.length ? '<div class="hint">O passeio está sem posição no mapa: o trajeto começa na primeira atração.</div>' : ''}
    <p class="muted small">Os km entre as atrações aparecem aqui e não entram no total de km nem no combustível da viagem. ${st.fav ? `Marcadas: ⭐ ${st.fav} · ${money(st.favPP, c)}/pessoa.` : ''}</p>`;
}

// Modal com a lista completa: nome, preço por pessoa e ⭐ de interesse.
function attractionsDialog(t, p) {
  p.attractions ||= [];
  document.getElementById('attr-dialog')?.remove();
  const dlg = document.createElement('dialog');
  dlg.id = 'attr-dialog';
  dlg.className = 'dialog dialog-wide';
  const n = Math.max(1, num(t.travelers));
  let openId = ui.attrEdit || null; // atração com a edição aberta (uma por vez)
  ui.attrEdit = null;
  const priceTxt = (a) => (a.price === '' || a.price == null ? '<span class="muted">—</span>' : num(a.price) ? money(a.price, t.currency) : 'grátis');
  const priceVal = (a) => (a.price === '' || a.price == null ? '' : String(a.price).replace('.', ','));
  const modeOf = (a) => (ATTR_MODES.includes(a.by) ? a.by : 'foot');
  const meta = (a) => {
    const m = LEG_CATS[modeOf(a)];
    return `<span>${m.icon} ${ATTR_MODE_LABEL[modeOf(a)].split(' ').slice(1).join(' ')}</span>${hasPos(a) ? '<span class="attr-ok">📍 no mapa</span>' : '<span class="attr-warn">sem local</span>'}`;
  };
  const row = (a) => {
    const idx = p.attractions.indexOf(a);
    const open = a.id === openId;
    return `
    <li class="attr-item ${a.interest ? 'fav' : ''} ${open ? 'open' : ''}" data-aid="${a.id}">
      <div class="attr-sum">
        <span class="attr-handle" data-attr="handle" tabindex="0" role="button" aria-label="Arrastar para mudar a ordem (ou use as setas ↑ ↓)" title="Arraste para mudar a ordem">⋮⋮</span>
        <button type="button" class="star" data-attr="star" aria-pressed="${!!a.interest}" title="${a.interest ? 'Desmarcar' : 'Marcar como interesse'}" aria-label="Interesse">${a.interest ? '★' : '☆'}</button>
        <button type="button" class="attr-main" data-attr="toggle" aria-expanded="${open}">
          <span class="attr-title">${h(a.name) || '<span class="muted">Sem nome</span>'}</span>
          <span class="attr-meta">${meta(a)}</span>
        </button>
        <span class="attr-price-tag">${priceTxt(a)}</span>
        <button type="button" class="icon small-icon ${open ? 'done-icon' : ''}" data-attr="toggle" aria-label="${open ? 'Concluir' : 'Editar'} ${h(a.name)}" title="${open ? 'Concluir' : 'Editar'}">${open ? '✓' : '✎'}</button>
      </div>
      ${open ? `
      <div class="attr-edit">
        <div class="attr-edit-grid">
          <label>Nome<input data-attr="name" value="${h(a.name)}" placeholder="Nome da atração"></label>
          <label>Preço por pessoa<input data-attr="price" inputmode="decimal" value="${priceVal(a)}" placeholder="vazio = não sei · 0 = grátis"></label>
        </div>
        <div class="attr-field">
          <span class="attr-label">Como chegar ${idx === 0 ? '(saindo da entrada do passeio)' : '(vindo da anterior)'}</span>
          <div class="seg attr-modes" role="radiogroup">
            ${ATTR_MODES.map((m) => `<button type="button" class="${modeOf(a) === m ? 'active' : ''}" data-attr="mode" data-mode="${m}" role="radio" aria-checked="${modeOf(a) === m}">${ATTR_MODE_LABEL[m]}</button>`).join('')}
          </div>
        </div>
        <div class="attr-field">
          <span class="attr-label">Local</span>
          <div class="attr-loc">
            <span class="attr-loc-txt">${hasPos(a) ? `📍 ${h(a.addr || 'Marcado no mapa')}` : '<span class="muted">Ainda sem local</span>'}</span>
            <button type="button" class="btn small" data-attr="search">🔎 Buscar</button>
            <button type="button" class="btn small" data-attr="pin">📍 No mapa</button>
          </div>
          <div class="attr-results"></div>
        </div>
        <div class="attr-field">
          <span class="attr-label">Ordem no trajeto</span>
          <div class="attr-order">
            <button type="button" class="btn small" data-attr="up" ${idx === 0 ? 'disabled' : ''}>↑ Subir</button>
            <button type="button" class="btn small" data-attr="down" ${idx === p.attractions.length - 1 ? 'disabled' : ''}>↓ Descer</button>
            <span class="muted small">${idx + 1}ª de ${p.attractions.length}</span>
          </div>
        </div>
        <div class="edit-foot">
          <button type="button" class="link small danger" data-attr="del">Excluir atração</button>
          <button type="button" class="btn primary small" data-attr="toggle">✓ Concluir</button>
        </div>
      </div>` : ''}
    </li>`;
  };
  const totals = () => {
    const st = attractionTotals(p);
    return `<div><b>⭐ ${st.fav}</b> de ${st.count} marcadas · <b>${money(st.favPP, t.currency)}</b>/pessoa${n > 1 ? ` · <b>${money(st.favPP * n, t.currency)}</b> para ${n}` : ''}</div>
      <div class="muted small">Todas: ${money(st.allPP, t.currency)}/pessoa · ${p.attractions.filter(hasPos).length} de ${st.count} com local</div>`;
  };
  dlg.innerHTML = `
    <form method="dialog" class="dialog-body">
      <div class="attr-dlg-head">
        <h2>🎟️ Atrações</h2>
        <span class="muted small">${h(p.name)}</span>
      </div>
      <p class="muted small">⭐ marca as que mais te interessam. Toque numa atração para editar preço, local e como chegar até ela. Arraste pela alça ⋮⋮ para mudar a ordem do trajeto.</p>
      <ul class="attr-list">${p.attractions.map(row).join('')}</ul>
      <div class="attr-add">
        <input data-new="name" placeholder="Nova atração" aria-label="Nova atração">
        <input data-new="price" inputmode="decimal" placeholder="R$/pessoa" aria-label="Preço da nova atração">
        <button type="button" class="btn primary" data-attr="add" aria-label="Adicionar">＋</button>
      </div>
      <div class="attr-totals">${totals()}</div>
      <div class="dialog-actions">
        <button type="button" class="btn ghost" data-attr="use-cost" title="Coloca a soma das ⭐ como custo do passeio">Usar ⭐ como custo</button>
        <button class="btn primary" value="ok">Pronto</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  const list = dlg.querySelector('.attr-list');
  const refresh = () => { dlg.querySelector('.attr-totals').innerHTML = totals(); save(); };
  const find = (el) => p.attractions.find((a) => a.id === el.closest('[data-aid]')?.dataset.aid);
  const liOf = (a) => list.querySelector(`[data-aid="${a.id}"]`);
  const redraw = (a) => { const li = liOf(a); if (li) li.outerHTML = row(a); };
  const setOpen = (id) => {
    const prev = p.attractions.find((x) => x.id === openId);
    openId = id;
    if (prev) redraw(prev);
    const cur = p.attractions.find((x) => x.id === id);
    if (cur) { redraw(cur); liOf(cur)?.scrollIntoView({ block: 'nearest' }); }
  };
  const parsePrice = (v) => { const x = String(v).trim(); return x === '' ? '' : num(x.includes(',') ? x.replace(/\./g, '').replace(',', '.') : x); };
  // ordem: o texto "Como chegar (saindo da entrada / vindo da anterior)" e a posição dependem dela
  const redrawAll = () => { list.innerHTML = p.attractions.map(row).join(''); };
  const move = (a, dir, focusSel) => {
    const i = p.attractions.indexOf(a), j = i + dir;
    if (i < 0 || j < 0 || j >= p.attractions.length) return;
    [p.attractions[i], p.attractions[j]] = [p.attractions[j], p.attractions[i]];
    redrawAll();
    save();
    const li = liOf(a);
    li?.classList.add('moved');
    setTimeout(() => li?.classList.remove('moved'), 400);
    li?.scrollIntoView({ block: 'nearest' });
    if (focusSel) li?.querySelector(focusSel)?.focus();
  };
  // arrastar pela alça ⋮⋮ (pointer events: funciona com o dedo e com o mouse)
  let drag = null;
  list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-attr=handle]');
    if (!handle || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    const li = handle.closest('li');
    drag = { li, id: li.dataset.aid, pointer: e.pointerId, startY: e.clientY, moved: false };
    try { handle.setPointerCapture(e.pointerId); } catch {}
    li.classList.add('dragging');
    list.classList.add('is-dragging');
    // ouve na página toda: mover a linha no DOM pode soltar a captura do ponteiro em alguns navegadores
    document.addEventListener('pointermove', onDragMove, { passive: false });
    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', endDrag);
  });
  const onDragMove = (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    e.preventDefault();
    const y = e.clientY;
    drag.li.style.transform = '';
    const items = [...list.children].filter((x) => x !== drag.li);
    const before = items.find((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
    if (before !== drag.li.nextElementSibling || (!before && drag.li !== list.lastElementChild)) {
      list.insertBefore(drag.li, before || null);
      drag.moved = true;
    }
    // rola o modal quando o dedo chega perto das bordas
    const body = dlg.querySelector('.dialog-body');
    const r = body.getBoundingClientRect();
    if (y < r.top + 40) body.scrollTop -= 12;
    else if (y > r.bottom - 40) body.scrollTop += 12;
  };
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.pointer)) return;
    document.removeEventListener('pointermove', onDragMove);
    document.removeEventListener('pointerup', endDrag);
    document.removeEventListener('pointercancel', endDrag);
    const { li, moved } = drag;
    drag = null;
    li.classList.remove('dragging');
    list.classList.remove('is-dragging');
    if (!moved) return;
    const order = [...list.children].map((x) => x.dataset.aid);
    p.attractions.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    redrawAll();
    save();
    const cur = list.querySelector(`[data-aid="${li.dataset.aid}"]`);
    cur?.classList.add('moved');
    setTimeout(() => cur?.classList.remove('moved'), 400);
  };
  const add = () => {
    const ni = dlg.querySelector('[data-new=name]'), pi = dlg.querySelector('[data-new=price]');
    if (!ni.value.trim()) { ni.focus(); return; }
    const a = { id: uid(), name: ni.value.trim(), price: parsePrice(pi.value), interest: false, done: false, by: 'foot' };
    p.attractions.push(a);
    list.insertAdjacentHTML('beforeend', row(a));
    ni.value = ''; pi.value = ''; ni.focus();
    refresh();
  };
  dlg.addEventListener('input', (e) => {
    const a = find(e.target);
    const f = e.target.dataset.attr;
    if (!a || (f !== 'name' && f !== 'price')) return;
    if (f === 'name') {
      a.name = e.target.value;
      liOf(a).querySelector('.attr-title').textContent = a.name || 'Sem nome';
    } else {
      a.price = parsePrice(e.target.value);
      liOf(a).querySelector('.attr-price-tag').innerHTML = priceTxt(a);
    }
    refresh();
  });
  dlg.addEventListener('keydown', (e) => {
    // teclado: setas na alça mudam a ordem
    if (e.target.dataset.attr === 'handle' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      return move(find(e.target), e.key === 'ArrowUp' ? -1 : 1, '[data-attr=handle]');
    }
    if (e.key === 'Enter' && e.target.dataset.new) { e.preventDefault(); add(); }
    else if (e.key === 'Enter' && e.target.dataset.attr) { e.preventDefault(); setOpen(null); }
  });
  dlg.addEventListener('click', async (e) => {
    if (e.target === dlg) return dlg.close();
    const b = e.target.closest('[data-attr]');
    const kind = b?.dataset.attr;
    if (kind === 'add') return add();
    const a = b && find(b);
    if (kind === 'toggle') return setOpen(openId === a.id ? null : a.id);
    if (kind === 'up' || kind === 'down') return move(a, kind === 'up' ? -1 : 1, `[data-attr=${kind}]:not(:disabled)`);
    if (kind === 'star') {
      a.interest = !a.interest;
      if (!a.interest) a.done = false;
      redraw(a);
      return refresh();
    }
    if (kind === 'mode') {
      a.by = b.dataset.mode;
      redraw(a);
      return save();
    }
    if (kind === 'del') {
      if (!await confirmInline(b, 'Excluir?')) return;
      p.attractions = p.attractions.filter((x) => x !== a);
      liOf(a)?.remove();
      openId = null;
      return refresh();
    }
    if (kind === 'search') {
      const li = liOf(a);
      const box = li.querySelector('.attr-results');
      if (!a.name?.trim()) { li.querySelector('[data-attr=name]')?.focus(); return; }
      b.disabled = true;
      box.innerHTML = '<span class="muted small"><span class="spin-sm"></span> Procurando…</span>';
      try {
        const near = hasPos(p) ? { lat: p.lat, lng: p.lng } : nearOf(t, p.day);
        let r = await geocode(a.name, near);
        if (!r.results.length) r = await geocode(`${a.name}, ${p.name}`, near);
        box.innerHTML = r.results.length
          ? r.results.slice(0, 5).map((x, k) => `<button type="button" class="geo-result" data-attr="use-result" data-k="${k}"><span class="grow"><b>${h(x.name)}</b><span class="muted small">${h(x.address || '')}</span></span><span class="muted small">${hasPos(p) ? km(haversineKm(p, x) * 1000) : ''}</span></button>`).join('')
          : '<span class="muted small">Nada encontrado. Use 📍 No mapa.</span>';
        box._results = r.results;
      } catch (err) {
        box.innerHTML = `<span class="error small">${h(err.message)}</span>`;
      } finally {
        b.disabled = false;
      }
      return;
    }
    if (kind === 'use-result') {
      const x = liOf(a).querySelector('.attr-results')._results?.[Number(b.dataset.k)];
      if (!x) return;
      a.lat = x.lat; a.lng = x.lng; a.addr = x.name;
      redraw(a);
      return refresh();
    }
    if (kind === 'pin') {
      // fecha o modal, marca no mapa e reabre o modal com esta atração aberta
      ui.reopenAttr = p.id;
      ui.attrEdit = a.id;
      dlg.close();
      startPick('attr', `${p.id}:${a.id}`, '', a.name || 'a atração');
      return;
    }
    if (kind === 'use-cost') {
      const st = attractionTotals(p);
      p.cost = st.favPP * n;
      save();
      toast(`Custo do passeio: ${money(p.cost, t.currency)}${n > 1 ? ` (${n} pessoas)` : ''}.`, 'ok');
    }
  });
  dlg.addEventListener('close', () => { setTimeout(() => dlg.remove(), 200); renderPanel(); });
  dlg.showModal();
  if (openId) liOf(p.attractions.find((x) => x.id === openId) || {})?.scrollIntoView?.({ block: 'nearest' });
  else if (!p.attractions.length) dlg.querySelector('[data-new=name]').focus();
}

// Confirmação rápida dentro do próprio botão (1º toque arma, 2º confirma) — evita abrir outro modal.
function confirmInline(btn, label) {
  if (btn.dataset.armed) return Promise.resolve(true);
  const old = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = label;
  btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; btn.classList.remove('armed'); } }, 2500);
  return Promise.resolve(false);
}

function placeAlternatives(t, p) {
  const others = groupOf(t.places, p).filter((x) => x !== p);
  if (!others.length) return '';
  return `<div class="alt-chips"><span class="muted small full-width">Alternativas:</span>
    ${others.map((x) => {
      const diff = placeCost(t, x) - placeCost(t, p);
      return `<span class="alt-chip"><b>${h(x.name)}</b>${num(x.duration) ? ` <span class="muted">${fmtDuration(x.duration)}</span>` : ''}
        <span class="small ${diff > 0 ? 'error' : diff < 0 ? 'ok' : 'muted'}">${diff ? `${diff > 0 ? '+' : '−'}${money(Math.abs(diff), t.currency)}` : ''}</span>
        <button class="btn small" data-action="opt-use" data-kind="place" data-id="${x.id}">Usar</button>
        <button class="icon small-icon danger" data-action="remove-place" data-id="${x.id}" aria-label="Remover alternativa ${h(x.name)}">✕</button></span>`;
    }).join('')}</div>`;
}

function flightRow(t, f, which) {
  const k = flightKm(f);
  return `<li class="anchor anchor-air"><span class="anchor-icon" aria-hidden="true">✈️</span>
    <span><b>Voo ${h(f.from || '?')} → ${h(f.to || '?')}</b> <span class="muted">${which === 'arrive' ? `chega ${fmtTime(f.arrive)}` : `sai ${fmtTime(f.depart)}`}${f.number ? ` · ${h(f.number)}` : ''}${k ? ` · ${kmFmt(k)} de avião` : ''}</span></span></li>`;
}

const opts = (map, value, empty) => `${empty != null ? `<option value="">${empty}</option>` : ''}${Object.entries(map).map(([k, v]) => `<option value="${k}" ${value === k ? 'selected' : ''}>${v}</option>`).join('')}`;
const durationSelect = (attrs, value) => `<select ${attrs}><option value="">—</option>${DURATIONS.map(([m, l]) => `<option value="${m}" ${num(value) === m ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const MEAL_LABELS = Object.fromEntries(Object.entries(MEALS).map(([k, m]) => [k, `${m.icon} ${m.label}`]));
// flags do restaurante: faixa de preço e estilo
function foodTags(p) {
  return [p.price ? `<span class="flag flag-${p.price}">${PRICE_TAGS[p.price]}</span>` : '', p.style ? `<span class="flag">${FOOD_STYLES[p.style]}</span>` : '']
    .filter(Boolean).join('');
}

function newPlaceForm(t) {
  const np = ui.np;
  const isFood = np.category === 'comida';
  const altOf = np.altOf ? t.places.find((x) => x.id === np.altOf) : null;
  const title = altOf ? `Alternativa para ${altOf.name}` : isFood && np.meal ? `Opção de ${MEALS[np.meal].label.toLowerCase()}${np.day != null ? ` · dia ${np.day + 1}` : ''}` : 'Novo lugar';
  return `
    <div class="card add-place">
      <div class="section-head"><h2>${title}</h2><button class="icon" data-action="np-cancel" aria-label="Fechar">✕</button></div>
      <form class="search" data-form="geo">
        <input name="q" data-np="query" value="${h(np.query)}" placeholder="${isFood ? 'Buscar restaurante por nome ou endereço' : 'Buscar por nome ou endereço'}" autocomplete="off">
        <button class="btn" type="submit" ${np.searching ? 'disabled' : ''}>${np.searching ? '<span class="spin-sm"></span> Buscando' : 'Buscar'}</button>
      </form>
      ${np.error ? `<p class="error small">${h(np.error)}</p>` : ''}
      ${np.results.length ? `<div class="geo-results">${np.results.map((r, k) => `
        <button class="geo-result" data-action="np-use" data-k="${k}">
          <span class="num result-num">${k + 1}</span>
          <span class="grow"><b>${h(r.name)}</b><span class="muted small ellipsis">${h(r.address)}</span></span>
        </button>`).join('')}</div>` : ''}
      <div class="row wrap">
        <button class="btn small" data-action="pick" data-kind="new" data-prefix="" data-label="o novo lugar">📍 Marcar no mapa</button>
        <span class="small ${hasPos(np) ? 'ok' : 'muted'}">${hasPos(np) ? `✓ Posição definida${np.address ? ` · ${h(np.address)}` : ''}` : 'Sem posição ainda (opcional)'}</span>
      </div>
      <div class="form-grid">
        <label class="span2">Nome<input data-np="name" value="${h(np.name)}" placeholder="${isFood ? 'Ex.: Restaurante Frutos do Mar' : 'Ex.: Galés de Maragogi'}"></label>
        <label>Tipo<select data-np="category">${opts(CATEGORIES, np.category)}</select></label>
        <label>Dia${daySelect(t, np.day, 'data-np="day"')}</label>
        ${isFood ? `
          <label>Refeição<select data-np="meal">${opts(MEAL_LABELS, np.meal, 'Outra (lanche…)')}</select></label>
          <label>Custo por pessoa (${h(t.currency)})<input inputmode="decimal" data-np="costPP" value="${h(np.costPP)}" placeholder="0"></label>
          <label>Faixa de preço<select data-np="price">${opts(PRICE_TAGS, np.price, '—')}</select></label>
          <label>Estilo<select data-np="style">${opts(FOOD_STYLES, np.style, '—')}</select></label>
          ${np.meal ? '' : `<label>Horário<input type="time" data-np="time" value="${h(np.time)}"></label>`}`
        : `
          <label>Horário<input type="time" data-np="time" value="${h(np.time)}"></label>
          <label>Duração esperada${durationSelect('data-np="duration"', np.duration)}</label>
          <label>Custo previsto (${h(t.currency)})<input inputmode="decimal" data-np="cost" value="${h(np.cost)}" placeholder="0"></label>`}
      </div>
      ${isFood && np.meal ? '<p class="muted small">Fica como opção do dia. Escolha qual vai ser no bloco "Refeições"; só a escolhida entra no roteiro e na rota.</p>' : ''}
      <button class="btn primary" data-action="np-save">${isFood && np.meal ? 'Salvar opção' : 'Salvar lugar'}</button>
    </div>`;
}

// Bloco "Refeições" do dia: café no hotel, opções de almoço e jantar.
function mealsBlock(t, i, rf) {
  const n = Math.max(1, num(t.travelers));
  const bs = breakfastStay(t, i);
  return `
    <section class="meals">
      <h3 class="section-h">Refeições</h3>
      ${bs?.breakfast ? `<div class="meal meal-cafe"><span class="meal-icon" aria-hidden="true">☕</span><div class="grow"><b>Café da manhã</b><div class="muted small">Incluso no hotel · ${h(bs.name || 'hospedagem')}</div></div></div>` : ''}
      ${dayMeals(t, i).map((m) => [m, MEALS[m]]).map(([m, info]) => {
        const plan = mealPlan(t, i, m);
        return `
        <div class="meal">
          <div class="meal-head">
            <span class="meal-icon" aria-hidden="true">${info.icon}</span>
            <div class="grow"><b>${info.label}</b>
              ${m === 'cafe' ? `<div class="muted small">${h(bs?.name || 'A hospedagem')} não tem café incluso</div>` : ''}
              <div class="muted small">${plan.chosen ? `Escolhido: ${h(plan.chosen.name)}` : plan.opts.length ? `${plan.opts.length} opç${plan.opts.length === 1 ? 'ão' : 'ões'} · escolha uma` : 'Nenhuma opção ainda'}${plan.value ? ` · ${money(plan.value, t.currency)}${plan.basis === 'escolhido' ? '' : ` <span class="muted">(${plan.basis})</span>`}` : ''}</div>
            </div>
            <div class="meal-btns">
              <button class="btn small ghost" data-action="lib-pick" data-day="${i}" data-meal="${m}" title="Escolher do repositório de restaurantes">📚 Do repositório</button>
              <button class="btn small" data-action="meal-add" data-day="${i}" data-meal="${m}">＋ Opção</button>
            </div>
          </div>
          ${plan.opts.length ? `<ul class="meal-opts">${plan.opts.map((p) => `
            <li class="meal-opt ${p.chosen ? 'chosen' : ''} ${ui.editOpt === p.id ? 'editing' : ''}">
              <button class="choose" data-action="meal-choose" data-id="${p.id}" role="radio" aria-checked="${!!p.chosen}" title="${p.chosen ? 'Desmarcar' : 'Escolher este'}" aria-label="${p.chosen ? 'Desmarcar' : 'Escolher'} ${h(p.name)}"></button>
              <div class="grow">
                <b>${h(p.name)}</b>
                <div class="flags">${foodTags(p)}${num(p.costPP) ? `<span class="muted small">${money(p.costPP, t.currency)}/pessoa${n > 1 ? ` · ${money(placeCost(t, p), t.currency)}` : ''}</span>` : ''}${hasPos(p) ? '' : '<span class="warn small">sem posição</span>'}</div>
              </div>
              <button class="icon small-icon" data-action="opt-edit" data-id="${p.id}" aria-label="Editar ${h(p.name)}" title="Editar">✎</button>
              <button class="icon small-icon danger" data-action="remove-place" data-id="${p.id}" aria-label="Remover ${h(p.name)}" title="Remover">✕</button>
            </li>`).join('')}</ul>` : ''}
        </div>`;
      }).join('')}
      <p class="muted small">Sem restaurante escolhido, o previsto usa a média das opções ou o orçamento por pessoa (Reservas → Orçamento diário).</p>
    </section>`;
}

// modo do trecho que chega a um lugar (para o link de navegação)
function legCatInto(rf, owner) {
  const k = rf.owners.findIndex((o) => o.includes(owner));
  return k > 0 ? rf.legs[k - 1]?.cat : 'drive';
}

// ---------------------------------------------------------------- modal de edição do lugar
// Tudo o que antes ficava aberto no cartão: a timeline mostra só o resumo e os atalhos.
function placeDialogBody(t, p) {
  const food = p.category === 'comida';
  const i = Number.isInteger(p.day) ? p.day : null;
  return `
    <form method="dialog" class="dialog-body place-dlg">
      <div class="pd-head">
        <span class="num" style="--c:${i != null ? dayColor(i) : 'var(--primary)'}">${catIcon(p.category)}</span>
        <div class="grow"><h2>${h(p.name || 'Sem nome')}</h2><div class="muted small">${placeMeta(p)}</div></div>
        <button type="button" class="icon small-icon" data-pd-close aria-label="Fechar">✕</button>
      </div>
      <label>Nome<input data-bind="place:${p.id}.name" value="${h(p.name)}" placeholder="Nome"></label>
      ${food ? '' : `<label>Dia${daySelect(t, p.day, `data-bind="place:${p.id}.day" data-rerender`)}</label>`}
      <div class="stop-fields">
        <label>Horário<input type="time" data-bind="place:${p.id}.time" data-rerender value="${h(p.time)}"></label>
        ${food ? '' : `
        <label>Duração${durationSelect(`data-bind="place:${p.id}.duration" data-type="number" data-rerender`, p.duration)}</label>
        <label>Custo (${h(t.currency)})<input inputmode="decimal" data-bind="place:${p.id}.cost" data-type="number" data-rerender value="${dec(p.cost)}" placeholder="0"></label>`}
        <label>Tipo<select data-bind="place:${p.id}.category" data-rerender>${opts(CATEGORIES, p.category)}</select></label>
      </div>
      ${food ? foodFields(t, p) : ''}
      <label>Anotação<input class="note" placeholder="Prato, reserva, horário de funcionamento…" data-bind="place:${p.id}.note" value="${h(p.note)}"></label>
      ${food ? '' : `
      <label class="pd-optional">
        <input type="checkbox" data-bind="place:${p.id}.optional" data-type="check" data-rerender ${p.optional ? 'checked' : ''}>
        <span><b>Opcional</b><small>Talvez eu faça. Continua no roteiro, mas o custo fica fora do previsto e aparece à parte no Resumo${num(p.cost) ? `, como “+ ${money(p.cost, t.currency)}”` : ', como “+ R$”'}.</small></span>
      </label>`}
      <div class="pd-links">
        <button type="button" class="btn small" data-action="pick" data-kind="place" data-id="${p.id}" data-prefix="" data-label="${h(p.name)}">📍 ${hasPos(p) ? 'Ajustar no mapa' : 'Marcar no mapa'}</button>
        ${hasPos(p) ? `<a class="btn small" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank" rel="noopener">🗺️ Abrir no mapa</a>` : ''}
        ${food ? libSaveBtn(p).replace('class="link small"', 'type="button" class="btn small"') : `
        <button type="button" class="btn small" data-action="attr-open" data-id="${p.id}">🎟️ Atrações${p.attractions?.length ? ` (${p.attractions.length})` : ''}</button>
        ${p.attractions?.length ? `<button type="button" class="btn small" data-action="detail-open" data-id="${p.id}">🔍 Detalhes</button>` : ''}
        <button type="button" class="btn small" data-action="alt-add" data-kind="place" data-id="${p.id}">⇄ Alternativa</button>`}
      </div>
      <div class="edit-foot">
        <button type="button" class="link small danger" data-action="remove-place" data-id="${p.id}">Remover</button>
        ${food ? '' : `<button type="button" class="link small" data-action="place-disable" data-id="${p.id}" title="Tira do roteiro sem apagar">⏸ Desativar</button>`}
        <button class="btn primary small" value="ok">✓ Concluir</button>
      </div>
    </form>`;
}
function placeDialog(t, p) {
  document.getElementById('place-dialog')?.remove();
  const dlg = document.createElement('dialog');
  dlg.id = 'place-dialog';
  dlg.className = 'dialog dialog-wide';
  dlg.dataset.id = p.id;
  dlg.innerHTML = placeDialogBody(t, p);
  document.body.appendChild(dlg);
  // redesenha o conteúdo (ex.: trocar o tipo para restaurante muda os campos), mantendo foco e rolagem
  const refresh = () => {
    const cur = trip()?.places.find((x) => x.id === p.id);
    if (!cur || !dlg.open) { if (dlg.open) dlg.close(); return; }
    const body = dlg.querySelector('.dialog-body');
    const top = body?.scrollTop || 0;
    const focus = document.activeElement?.dataset?.bind;
    dlg.innerHTML = placeDialogBody(trip(), cur);
    dlg.querySelector('.dialog-body').scrollTop = top;
    if (focus) dlg.querySelector(`[data-bind="${focus}"]`)?.focus({ preventScroll: true });
  };
  dlg.addEventListener('change', () => setTimeout(refresh, 20));
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-pd-close]')) return dlg.close();
    const a = e.target.closest('[data-action]')?.dataset.action;
    // ações que levam para outra tela/modal: fecha este antes (o clique segue para o handler geral)
    if (['pick', 'attr-open', 'detail-open', 'alt-add', 'place-disable'].includes(a)) {
      if (a === 'pick') ui.reopenPlace = p.id;
      dlg.close();
    }
    if (a === 'lib-save') setTimeout(refresh, 50);
  });
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } });
  dlg.addEventListener('close', () => { setTimeout(() => dlg.remove(), 200); renderPanel(); });
  dlg.showModal();
}


// campos de um restaurante (no cartão do roteiro e na edição da opção)
function foodFields(t, p) {
  return `
    <div class="stop-fields">
      <label>Refeição<select data-bind="place:${p.id}.meal" data-rerender>${opts(MEAL_LABELS, p.meal || '', 'Outra')}</select></label>
      <label>Por pessoa (${h(t.currency)})<input inputmode="decimal" data-bind="place:${p.id}.costPP" data-type="number" data-rerender value="${dec(p.costPP)}" placeholder="0"></label>
      <label>Preço<select data-bind="place:${p.id}.price" data-rerender>${opts(PRICE_TAGS, p.price || '', '—')}</select></label>
      <label>Estilo<select data-bind="place:${p.id}.style" data-rerender>${opts(FOOD_STYLES, p.style || '', '—')}</select></label>
    </div>`;
}

function panelRoteiro(t) {
  const days = tripDays(t);
  if (!days.length) {
    return `<div class="empty card">Defina as datas da viagem na aba <a href="#/t/${t.id}/reservas">Reservas</a> para montar o roteiro.</div>`;
  }
  if (ui.day !== 'all' && ui.day >= days.length) ui.day = 'all';
  if (ui.detail) {
    const dp = t.places.find((x) => x.id === ui.detail);
    if (dp) return detailPanel(t, dp);
    ui.detail = null;
  }
  const unplanned = t.places.filter((p) => isActive(p) && !p.disabled && (p.day == null || p.day >= days.length));
  const hasCar = act(t.cars).length > 0;

  const dayChips = `
    <div class="day-chips" role="tablist" aria-label="Dias">
      <button class="chip-btn ${ui.day === 'all' ? 'active' : ''}" data-action="day" data-day="all" role="tab" aria-selected="${ui.day === 'all'}">Todos os dias</button>
      ${days.map((d, i) => `<button class="chip-btn ${ui.day === i ? 'active' : ''}" style="--c:${dayColor(i)}" data-action="day" data-day="${i}" role="tab" aria-selected="${ui.day === i}">
        <span class="dot"></span>Dia ${i + 1}<small>${fmtDate(d)}${carOn(t, d) ? ' 🚗' : ''}</small></button>`).join('')}
    </div>`;

  const toolbar = `
    <div class="toolbar">
      <button class="btn primary" data-action="np-open">＋ Lugar</button>
      <label class="inline-label">${hasCar ? 'Dias sem carro' : 'Deslocamento'}
        <select data-bind="trip.mode" data-rerender>
          ${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${t.mode === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </label>
      <button class="btn ${ui.kmMode ? 'toggle-on' : 'ghost'}" data-action="km-mode" aria-pressed="${ui.kmMode}" title="Mostrar a distância entre cada etapa do dia">📏 Modo km</button>
      <button class="btn ${ui.autoRoutes ? 'toggle-on' : 'ghost'}" data-action="auto-routes" aria-pressed="${ui.autoRoutes}" title="Desligado: as rotas só são consultadas quando você tocar em Calcular rotas (as já salvas continuam aparecendo)">🔁 Rotas automáticas</button>
      ${(() => { const miss = missingRouteDays(t); return `<button class="btn ghost" data-action="calc-routes" ${ui.busy.routes ? 'disabled' : ''}>${ui.busy.routes ? 'Calculando…' : miss ? `Calcular rotas (${miss} ${miss > 1 ? 'dias' : 'dia'})` : 'Calcular rotas'}</button>`; })()}
    </div>
    ${ui.np.open ? newPlaceForm(t) : ''}`;

  // km do dia por tipo de trecho, ex.: "🚗 104 km · 🚶 2,1 km"
  const dayKmText = (i) => Object.entries(dayKm(t.dayStats?.[i]))
    .filter(([, v]) => v > 0.05).map(([c, v]) => `${LEG_CATS[c]?.icon || ''} ${km(v * 1000)}`).join(' · ');

  let body;
  if (ui.day === 'all') {
    const multi = isMulti(t);
    body = `<div class="day-list">${days.map((d, i) => {
      const dst = multi ? destOn(t, d) : null;
      const sep = multi && dst && (i === 0 || destOn(t, days[i - 1]) !== dst)
        ? `<div class="dest-sep"><span aria-hidden="true">📍</span><b>${h(placeName(dst.name) || 'Destino')}</b><span class="muted small">${fmtDate(dst.from, false)} → ${fmtDate(dst.to, false)} · ${destNights(dst)}</span></div>`
        : multi && !dst && (i === 0 || destOn(t, days[i - 1])) ? '<div class="dest-sep warn"><span aria-hidden="true">⚠️</span><b>Sem destino</b><span class="muted small">ajuste as datas em Reservas</span></div>' : '';
      const ps = dayPlaces(t, i);
      const car = carOn(t, d);
      const kmText = dayKmText(i);
      const flights = flightsOn(t, d);
      return `${sep}
        <button class="day-card" style="--c:${dayColor(i)}" data-action="day" data-day="${i}">
          <span class="day-num"><b>${i + 1}</b><small>${fmtDate(d, false)}</small></span>
          <span class="day-body">
            <span class="day-card-head">
              <span>${WEEKDAYS[new Date(`${d}T12:00`).getDay()]}${car ? ' <span class="tag">🚗 com carro</span>' : ''}</span>
              <span class="muted small">${wxChip(t, i)} ${ps.length} parada${ps.length === 1 ? '' : 's'}</span>
            </span>
            ${flights.map((f) => `<span class="small">✈️ ${h(f.from)} → ${h(f.to)} ${f.depart?.startsWith(d) ? `sai ${fmtTime(f.depart)}` : `chega ${fmtTime(f.arrive)}`}${flightKm(f) ? ` <span class="muted">· ${kmFmt(flightKm(f))}</span>` : ''}</span>`).join('')}
            ${car?.pickupAt?.startsWith(d) ? `<span class="small">🔑 Retirada do carro ${fmtTime(car.pickupAt)}</span>` : ''}
            ${car?.returnAt?.startsWith(d) ? `<span class="small">🔑 Devolução do carro ${fmtTime(car.returnAt)}</span>` : ''}
            ${ui.kmMode ? kmStages(t, i) : `<span class="muted small ellipsis">${ps.map((p) => h(p.name)).join(' → ') || 'Dia livre'}</span>`}
            <span class="small meals-line">${dayMeals(t, i).map((m) => [m, MEALS[m]]).map(([m, info]) => {
              const plan = mealPlan(t, i, m);
              return `${info.icon} ${plan.chosen ? h(plan.chosen.name) : plan.opts.length ? `<span class="muted">${plan.opts.length} opç${plan.opts.length === 1 ? 'ão' : 'ões'}</span>` : '<span class="muted">—</span>'}`;
            }).join(' · ')}</span>
            ${kmText ? `<span class="small day-km">${kmText}</span>` : ''}
          </span>
        </button>`;
    }).join('')}</div>`;
  } else {
    const i = ui.day;
    const date = days[i];
    const ps = dayPlaces(t, i);
    const rf = routeFor(t, i);
    const car = rf.car;
    const pd = plannedDay(t, i);
    const breakdown = [
      pd.food ? `🍽️ ${money(pd.food, t.currency)}` : '',
      pd.tours ? `🎟️ ${money(pd.tours, t.currency)}` : '',
      pd.legs ? `⛴️ ${money(pd.legs, t.currency)} translados` : '',
      pd.transport ? `🚇 ${money(pd.transport, t.currency)}` : '',
      pd.fuel ? `⛽ ${money(pd.fuel, t.currency)}` : '',
      pd.parking ? `🅿️ ${money(pd.parking, t.currency)}` : '',
    ].filter(Boolean).join(' + ');
    const unlocated = flightsOn(t, date).filter((f) => {
      const leg = flightLeg(t, f);
      return (leg !== 'volta' && f.arrive?.startsWith(date) && !posOf(f, 'to')) || (leg !== 'ida' && f.depart?.startsWith(date) && !posOf(f, 'from'));
    });
    const arrivals = act(t.flights).filter((f) => flightLeg(t, f) !== 'volta' && (f.arrive || '').startsWith(date));
    const departures = act(t.flights).filter((f) => flightLeg(t, f) !== 'ida' && (f.depart || '').startsWith(date));
    const kmText = dayKmText(i);
    const tourMin = ps.filter((p) => p.category !== 'comida').reduce((a, p) => a + num(p.duration), 0);
    const timeText = [tourMin ? `⏱️ ${fmtDuration(tourMin)} em passeios` : '', rf.route ? `${dur(rf.route.duration)} de deslocamento` : ''].filter(Boolean).join(' + ');
    let n = 0;
    const timeNote = (owner) => {
      if (owner === 'pickup' && car?.pickupAt) return ` <span class="muted">${fmtTime(car.pickupAt)}${rf.afterFlight ? ' · logo após o desembarque' : ''}</span>`;
      if (owner === 'return' && car?.returnAt) return ` <span class="muted">${fmtTime(car.returnAt)}${rf.beforeFlight ? ' · depois segue para o aeroporto' : ''}</span>`;
      // hotel: check-out no início do dia de saída; check-in e chegada prevista no fim do dia de entrada
      const ms = morningStay(t, date), ns = nightStay(t, date);
      // transfer logo no início do dia (no mesmo hotel): uma linha só para check-out + transfer
      const outAtStart = owner === 'start' && rf.owners[0]?.includes('transferOut');
      if (outAtStart) return ` <span class="muted">· ${ms?.checkoutTime ? `check-out até ${h(ms.checkoutTime)} · ` : ''}${timeNote('transferOut').replace(/^ <span class="muted">· /, '').replace(/<\/span>$/, '')}</span>`;
      if (owner === 'start' && ms && ms.checkout === date && ms.checkoutTime && rf.start?.icon === '🏨') return ` <span class="muted">· check-out até ${h(ms.checkoutTime)}</span>`;
      const checkinBits = (st) => [st.checkinTime ? `check-in ${h(st.checkinTime)}` : '', st.arrivalTime ? `chegada prevista ${h(st.arrivalTime)}` : ''].filter(Boolean);
      // transfer da hospedagem: chegada (deixar as malas) e saída (pegar as malas)
      if (owner === 'transferIn' && (rf.transferIn || rf.hop)) {
        const st = rf.transferIn || rf.hop.to;
        const time = rf.hop ? rf.hop.from.transferOutTime : st.transferInTime;
        const bits = [rf.hop ? '🚐 chegada do transfer' : time ? `🚐 transfer ${h(time)}` : '🚐 transfer', ...checkinBits(st), 'deixar as malas'];
        return ` <span class="muted">· ${bits.join(' · ')}</span>`;
      }
      const viaM = /^transfer(In|Out)(From|To)$/.exec(owner);
      if (viaM) {
        const d = viaM[1], end = viaM[2];
        const st = d === 'In' ? rf.transferIn : rf.transferOut || rf.hop?.from;
        if (!st) return '';
        const by = LEG_CATS[st[`transfer${d}By`]]?.label;
        if (end === 'From') return ` <span class="muted">· ponto de partida${st[`transfer${d}Time`] ? ` · saída ${h(st[`transfer${d}Time`])}` : ''}${by ? ` · ${h(by.toLowerCase())}` : ''}</span>`;
        return ' <span class="muted">· ponto de chegada</span>';
      }
      if (owner === 'transferOut' && (rf.transferOut || rf.hop)) {
        const st = rf.transferOut || rf.hop.from;
        const time = st.transferOutTime;
        const dest = rf.hop ? ` para ${h(rf.hop.to.name || 'a próxima hospedagem')}` : '';
        const atStart = rf.owners.some((o) => o.includes('start') && o.includes('transferOut')); // o check-out já aparece no início do dia
        return ` <span class="muted">· ${rf.hop && st.checkoutTime && !atStart ? `check-out até ${h(st.checkoutTime)} · ` : ''}pegar as malas · 🚐 transfer${time ? ` ${h(time)}` : ''}${dest}</span>`;
      }
      // chegada ao hotel no meio do dia (horário da chegada prevista / check-in)
      if (owner === 'checkin' && rf.checkin) {
        const st = rf.checkin;
        const early = st.arrivalTime && st.checkinTime && st.arrivalTime < st.checkinTime; // "HH:MM" compara como texto
        return ` <span class="muted">· ${[...checkinBits(st), early ? 'deixar as malas' : 'check-in'].join(' · ')}</span>`;
      }
      if (owner === 'end' && ns && ns.checkin === date && rf.end?.icon === '🏨') {
        if (rf.transferIn || rf.hop || rf.checkin) return ' <span class="muted">· volta para a hospedagem</span>';
        const bits = checkinBits(ns);
        return bits.length ? ` <span class="muted">· ${bits.join(' · ')}</span>` : '';
      }
      return '';
    };
    const itemHtml = (it) => {
      // saída do hotel no mesmo ponto do início do dia: já aparece na linha do início
      if (it.kind === 'anchor' && it.owner === 'transferOut' && rf.owners[0]?.includes('start') && rf.owners[0].includes('transferOut')) return '';
      if (it.kind === 'anchor') {
        // ponto repetido (ex.: retirada no próprio aeroporto): sem trecho antes dele
        const merged = rf.owners.find((o) => o.includes(it.owner) && o[0] !== it.owner);
        return legRow(rf, it.owner) + anchorRow(it, timeNote(it.owner) + (merged ? ' <span class="muted">· no mesmo local</span>' : ''), merged ? '' : odometer(rf, it.owner));
      }
      const p = t.places.find((x) => x.id === it.id);
      const k = n++;
      return `
          ${legRow(rf, p.id)}
          <li class="card stop stop-compact ${p.done ? 'is-done' : ''}">
            <div class="stop-head">
              <span class="num" style="--c:${dayColor(i)}">${k + 1}</span>
              <button class="stop-main" data-action="place-edit" data-id="${p.id}" title="Editar ${h(p.name)}">
                <span class="stop-title">${p.time ? `<span class="stop-time">${h(p.time)}</span>` : ''}<b>${h(p.name)}</b></span>
                <span class="muted small">${placeMeta(p)}${p.done ? ' · <span class="ok">✓ feito</span>' : ''}</span>
                ${p.category === 'comida' && (p.meal || p.price || p.style) ? `<span class="flags">${p.meal ? `<span class="flag flag-meal">${MEAL_LABELS[p.meal]}</span>` : ''}${foodTags(p)}</span>` : ''}
                ${p.note ? `<span class="stop-note">📝 ${h(p.note)}</span>` : ''}
              </button>
              ${odometer(rf, p.id)}
              <div class="stop-actions stop-grid">
                <button class="icon" data-action="move" data-id="${p.id}" data-dir="-1" ${k === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
                <button class="icon" data-action="move" data-id="${p.id}" data-dir="1" ${k === ps.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>
                ${hasPos(p) ? `<a class="icon" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=${GMAPS_MODE[legCatInto(rf, p.id)] || 'driving'}" target="_blank" rel="noopener" title="Navegar até aqui" aria-label="Navegar até ${h(p.name)}">🧭</a>` : `<button class="icon warn-icon" data-action="pick" data-kind="place" data-id="${p.id}" data-prefix="" data-label="${h(p.name)}" title="Sem posição: marcar no mapa" aria-label="Marcar ${h(p.name)} no mapa">📍</button>`}
                <button class="icon" data-action="place-edit" data-id="${p.id}" title="Editar" aria-label="Editar ${h(p.name)}">✎</button>
              </div>
            </div>
            ${p.category === 'comida' ? '' : tourChip(p)}
            ${p.category === 'comida' ? '' : attractionChecklist(t, p)}
            ${placeAlternatives(t, p)}
          </li>`;
    };
    body = `
      <div class="day-head" style="--c:${dayColor(i)}">
        <div>
          <h2>Dia ${i + 1}</h2>
          <span class="muted">${fmtDate(date)}${car ? ` · 🚗 ${h(car.company || 'carro alugado')}` : ''}</span>
          ${wxChip(t, i, true)}
        </div>
        <div class="stats">
          ${rf.route ? `<b>${km(rf.route.distance)}</b> · ${dur(rf.route.duration)}${rf.route.source === 'estimate' ? ' <span class="muted" title="Estimativa em linha reta">(estimado)</span>' : ''}` : rf.points.length > 1 ? (ui.autoRoutes ? '<span class="muted"><span class="spin-sm"></span> calculando rota</span>' : '<span class="muted">rota não calculada</span>') : ''}
          <div>Previsto <b>${money(pd.total, t.currency)}</b></div>
        </div>
      </div>
      ${kmText || breakdown || timeText ? `<p class="muted small breakdown">${[kmText, timeText, breakdown].filter(Boolean).join('<br>')}</p>` : ''}
      ${hourlyBlock(t, i)}
      ${tideBlock(t, i)}
      ${unlocated.map((f) => `<div class="hint">✈️ ${h(f.from)} → ${h(f.to)}: adicione o endereço do aeroporto em Reservas para ele entrar na rota.</div>`).join('')}
      <ol class="stops">
        ${arrivals.map((f) => flightRow(t, f, 'arrive')).join('')}
        ${rf.items.map(itemHtml).join('')}
        ${departures.map((f) => flightRow(t, f, 'depart')).join('')}
      </ol>
      ${!ps.length ? '<div class="empty">Nenhum lugar neste dia. Toque em "＋ Lugar" ou escolha um em "Para encaixar".</div>' : ''}
      ${ps.length > 1 ? '<button class="btn ghost small" data-action="sort-time">Ordenar por horário</button>' : ''}
      ${disabledList(t, disabledPlaces(t, i))}
      ${mealsBlock(t, i, rf)}`;
  }

  // na visão geral: passeios desativados sem dia (os com dia aparecem dentro do dia)
  const offNoDay = t.places.filter((p) => p.disabled && isActive(p) && (p.day == null || p.day >= days.length));
  const unplannedHtml = (ui.day === 'all' ? disabledList(t, offNoDay) : '') + (unplanned.length ? `
    <h3 class="section-h">Para encaixar <span class="muted">${unplanned.length}</span></h3>
    <div class="list">
      ${unplanned.map((p) => `
        <div class="card mini">
          <div class="grow"><b>${h(p.name)}</b><div class="muted small">${placeMeta(p)}</div></div>
          ${daySelect(t, p.day, `data-bind="place:${p.id}.day" data-rerender`)}
          <button class="icon danger" data-action="remove-place" data-id="${p.id}" aria-label="Remover">✕</button>
        </div>`).join('')}
    </div>` : (t.places.length || ui.np.open ? '' : '<div class="empty card">Ainda não há lugares. Toque em "＋ Lugar" para adicionar praias, passeios e restaurantes.</div>'));

  const ti = days.indexOf(localToday());
  const today = ti >= 0 && (ui.day === 'all' || ui.day === ti)
    ? `<a class="travel-hint" href="#/t/${t.id}/hoje"><span aria-hidden="true">🎒</span><span class="grow"><b>Você está viajando!</b> Abra o Modo Viajar para ver a próxima parada, a chuva e os gastos de hoje.</span><span aria-hidden="true">›</span></a>`
    : '';
  const destLine = ui.day !== 'all' && isMulti(t) ? destDayLine(t, days[ui.day]) : '';
  const nav = ui.day !== 'all' ? dayNav(t, ui.day, 'day-nav') : '';
  return dayChips + today + toolbar + destLine + body + unplannedHtml + nav;
}

// Rota de uma sequência de pontos com o modo de cada trecho (cats[k] = trecho k → k+1).
// Trechos seguidos do mesmo tipo viram uma consulta só; tudo passa pelo cache de rotas.
function chainGroups(cats) {
  const groups = [];
  cats.forEach((cat, k) => {
    const g = groups[groups.length - 1];
    if (g && g.cat === cat) g.end = k + 1;
    else groups.push({ cat, start: k, end: k + 1 });
  });
  return groups;
}
// barco: sem rota de rua — linha direta sobre a água, distância com um desvio médio e tempo pela velocidade
function boatRoute(pts) {
  const legs = pts.slice(1).map((p, k) => {
    const d = haversineKm({ lat: pts[k][0], lng: pts[k][1] }, { lat: p[0], lng: p[1] }) * BOAT_DETOUR * 1000;
    return { distance: d, duration: (d / 1000 / BOAT_KMH) * 3600 };
  });
  return { legs, line: pts, distance: legs.reduce((a, l) => a + l.distance, 0), duration: legs.reduce((a, l) => a + l.duration, 0), source: 'boat' };
}
async function chainCached(points, cats) {
  const hits = await Promise.all(chainGroups(cats).map((g) => (g.cat === 'boat' ? true : getRoute(points.slice(g.start, g.end + 1), LEG_CATS[g.cat].profile, { cacheOnly: true }))));
  return hits.every(Boolean);
}
async function routeChain(points, cats) {
  const out = { legs: [], lines: [], distance: 0, duration: 0, byCat: {}, source: 'route', warning: '', note: '' };
  for (const g of chainGroups(cats)) {
    const pts = points.slice(g.start, g.end + 1);
    const r = g.cat === 'boat' ? boatRoute(pts) : await getRoute(pts, LEG_CATS[g.cat].profile);
    // proteção: sem a distância de cada trecho, reparte o total pela linha reta entre as paradas
    let legs = r.legs || [];
    if (legs.length !== pts.length - 1) {
      const straight = pts.slice(1).map((p, k) => haversineKm({ lat: pts[k][0], lng: pts[k][1] }, { lat: p[0], lng: p[1] }));
      const sum = straight.reduce((a, b) => a + b, 0) || 1;
      legs = straight.map((d) => ({ distance: (r.distance * d) / sum, duration: (r.duration * d) / sum }));
    }
    legs.forEach((leg) => out.legs.push({ ...leg, cat: g.cat }));
    out.lines.push({ points: r.line, cat: g.cat, estimate: r.source === 'estimate' });
    out.distance += r.distance;
    out.duration += r.duration;
    out.byCat[g.cat] = (out.byCat[g.cat] || 0) + r.distance;
    if (r.source === 'estimate') out.source = 'estimate';
    if (r.warning) out.warning = r.warning;
    if (r.note) out.note = r.note;
  }
  return out;
}

// Busca as rotas do dia (com cache): trechos seguidos do mesmo tipo viram uma consulta.
const pending = new Set();
async function ensureRoute(t, i, { cacheOnly = false } = {}) {
  const rf = routeFor(t, i);
  if (rf.points.length < 2) {
    if (t.dayStats?.[i]) { delete t.dayStats[i]; save(); }
    return;
  }
  if (rf.route || pending.has(rf.key)) return;
  const cats = rf.legs.map((l) => l.cat);
  if (cacheOnly && !(await chainCached(rf.points, cats))) return; // só monta o dia se tudo já estiver no cache
  if (cacheOnly && ui.routes.has(rf.key)) return;
  pending.add(rf.key);
  try {
    const run = () => routeChain(rf.points, cats);
    const result = cacheOnly ? await run() : await withMapBusy('Calculando rotas…', run);
    ui.routes.set(rf.key, result);
    if (result.warning) noteOnce(result.warning, 'warn');
    else if (result.note) noteOnce(result.note, 'info');
    const prev = t.dayStats[i];
    const stats = { v: 2, distance: result.distance, duration: result.duration, byCat: result.byCat, source: result.source };
    if (!prev || JSON.stringify(prev) !== JSON.stringify(stats)) {
      t.dayStats[i] = stats;
      save();
    }
    if (ui.tripId === t.id && ui.tab !== 'gastos' && ui.tab !== 'malas') {
      // na aba Reservas só atualiza o mapa, para não atrapalhar quem está digitando
      if (ui.tab === 'reservas' || (ui.tab === 'roteiro' && ui.day !== 'all' && ui.day !== i)) updateMap();
      else renderPanel();
    }
  } catch (e) {
    if (e.status !== 0) toast(`Rota do dia ${i + 1}: ${e.message}`, 'error');
  } finally {
    pending.delete(rf.key);
  }
}

// ---------------------------------------------------------------- aba Gastos
// Gasto × previsto por categoria (as que existem no previsto do dia)
const EXP_PLAN_GROUPS = [
  ['food', '🍽️', 'Comida', ['comida']],
  ['tours', '🎟️', 'Passeios (com day use e passeio c/ fotos)', ['passeios', 'passeio_fotos', 'dayuse']],
  ['transport', '🚇', 'Transporte', ['transporte']],
  ['legs', '⛴️', 'Translados', ['translado']],
  ['fuel', '⛽', 'Combustível', ['combustivel']],
  ['parking', '🅿️', 'Pedágio/Estac.', ['pedagio']],
];
const EXP_PLAN = Object.fromEntries(EXP_PLAN_GROUPS.flatMap(([key, , , cats]) => cats.map((c) => [c, key])));
const payTag = (e) => (PAY_METHODS[e.pay] ? ` · ${PAY_METHODS[e.pay][1]}` : '');
const dayLabel = (t, d) => {
  const k = tripDays(t).indexOf(d);
  return d === localToday() ? `Hoje · ${fmtDate(d)}` : k >= 0 ? `Dia ${k + 1} · ${fmtDate(d)}` : fmtDate(d);
};
// descrições mais usadas (da categoria escolhida primeiro), para lançar com um toque
function expSuggestions(t, cat) {
  const count = new Map();
  for (const e of t.expenses) {
    const d = (e.desc || '').trim();
    if (!d) continue;
    const k = normText(d);
    const c = count.get(k) || { text: d, n: 0, cat: e.cat, sameCat: 0 };
    c.n++; if (e.cat === cat) c.sameCat++;
    count.set(k, c);
  }
  return [...count.values()].sort((a, b) => b.sameCat - a.sameCat || b.n - a.n).slice(0, 6);
}
const expSuggestHtml = (t) => expSuggestions(t, ui.expCat).map((x) => `<button type="button" class="chip-btn sugg" data-action="exp-sugg" data-text="${h(x.text)}" data-cat="${x.cat}">${EXP_CATS[x.cat]?.[0] || ''} ${h(x.text)}</button>`).join('');

// liga/desliga uma pessoa na divisão (null = todos); não deixa ficar sem ninguém
function toggleSplit(t, split, id) {
  const ids = t.people.map((p) => p.id);
  const cur = new Set(split && split.length ? split : ids);
  if (cur.has(id)) { if (cur.size === 1) { toast('A divisão precisa de pelo menos uma pessoa.', 'warn'); return split; } cur.delete(id); } else cur.add(id);
  const out = ids.filter((x) => cur.has(x));
  return out.length === ids.length ? null : out;
}

// redesenha só o bloco "quem pagou / dividir" do formulário (sem perder o que já foi digitado)
function renderExpPeople(t) {
  const box = document.querySelector('.exp-form .exp-people');
  if (box) box.outerHTML = peoplePickHtml(t, t.people.some((p) => p.id === ui.expPayer) ? ui.expPayer : '', ui.expSplit);
}
// escolher entre quem dividir um gasto (planilha). Retorna lista, null (todos) ou undefined (cancelou)
function splitDialog(t, ex) {
  return new Promise((resolve) => {
    let split = Array.isArray(ex.split) ? splitOf(t, ex) : null;
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    const body = () => `
      <form method="dialog" class="dialog-body">
        <h2>Dividir entre</h2>
        <p class="muted small">${h(ex.desc || EXP_CATS[ex.cat]?.[1] || 'Gasto')} · ${money(ex.amount, t.currency, true)}</p>
        <div class="split-chips">${t.people.map((p) => { const on = !split || split.includes(p.id); return `<button type="button" class="split-chip ${on ? 'on' : ''}" data-id="${p.id}" aria-pressed="${on}">${on ? '✓ ' : ''}${h(p.name)}</button>`; }).join('')}</div>
        <p class="small">${money(num(ex.amount) / (split ? split.length : t.people.length), t.currency, true)} para cada</p>
        <div class="dialog-actions"><button class="btn" value="cancel">Cancelar</button><button class="btn primary" value="ok">Salvar</button></div>
      </form>`;
    dlg.innerHTML = body();
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) return dlg.close('cancel');
      const b = e.target.closest('[data-id]');
      if (!b) return;
      split = toggleSplit(t, split, b.dataset.id);
      dlg.innerHTML = body();
    });
    dlg.addEventListener('close', () => { setTimeout(() => dlg.remove(), 200); resolve(dlg.returnValue === 'ok' ? split : undefined); });
    dlg.showModal();
  });
}

// seletor de forma de pagamento (tocar de novo desmarca)
const paySeg = (cur, action) => `
  <div class="pay-seg" role="radiogroup" aria-label="Forma de pagamento">
    ${Object.entries(PAY_METHODS).map(([k, [icon, label]]) => `<button type="button" class="pay-btn ${cur === k ? 'active' : ''}" ${action ? `data-action="${action}"` : ''} data-pay="${k}" role="radio" aria-checked="${cur === k}"><span aria-hidden="true">${icon}</span> ${label}</button>`).join('')}
  </div>`;

function expRow(t, e) {
  const [icon, label] = EXP_CATS[e.cat] || EXP_CATS.outros;
  return `
    <button class="exp-row" data-action="exp-edit" data-id="${e.id}" title="Editar gasto">
      <span class="exp-icon" aria-hidden="true">${icon}</span>
      <span class="grow"><span class="exp-desc">${h(e.desc || label)}</span><span class="muted small">${h(label)}${e.at ? ` · ${new Date(e.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}${payTag(e)}${multiPeople(t) ? ` · ${hasPayer(t, e) ? `<span class="who">💳 ${h(personName(t, e.payer))}</span>` : '<span class="who missing">quem pagou?</span>'}${splitTxt(t, e) !== 'Todos' ? ` · ÷ ${h(splitTxt(t, e))}` : ''}` : ''}</span></span>
      <b>${money(e.amount, t.currency, true)}</b>
      <span class="exp-go" aria-hidden="true">›</span>
    </button>`;
}

function panelGastos(t) {
  ensurePeople(t);
  const v = ['lancar', 'planilha', 'divisao'].includes(ui.expView) ? ui.expView : 'lancar';
  const body = v === 'planilha' ? panelPlanilha(t) : v === 'divisao' ? panelDivisao(t) : panelLancar(t);
  return expViewSeg(t) + body;
}

function panelLancar(t) {
  const days = tripDays(t);
  if (!days.length) return `<div class="empty card">Defina as datas da viagem na aba <a href="#/t/${t.id}/reservas">Reservas</a>.</div>`;
  const all = ui.expDay === 'all';
  if (!all && !days.includes(ui.expDay)) ui.expDay = days.includes(localToday()) ? localToday() : days[0];
  // dia em que o formulário lança: o dia aberto; em "Todos", hoje (ou o 1º dia)
  if (!days.includes(ui.expFormDay) || (!all && ui.expFormDay !== ui.expDay)) ui.expFormDay = all ? (days.includes(localToday()) ? localToday() : days[0]) : ui.expDay;
  const totalSpent = sumAmount(t.expenses);
  const byCat = Object.entries(EXP_CATS)
    .map(([k, [icon, label]]) => [icon, label, sumAmount(t.expenses.filter((e) => e.cat === k))])
    .filter((x) => x[2] > 0);
  const plannedAll = days.reduce((a, _, k) => a + plannedDay(t, k).total, 0);

  const chips = `
    <div class="day-chips" role="tablist" aria-label="Dias">
      <button class="chip-btn ${all ? 'active' : ''}" data-action="exp-day" data-date="all" role="tab" aria-selected="${all}">Todos<small>${money(totalSpent, t.currency)}</small></button>
      ${days.map((d, k) => {
        const v = sumAmount(spentOn(t, d));
        return `<button class="chip-btn ${d === ui.expDay ? 'active' : ''}" style="--c:${dayColor(k)}" data-action="exp-day" data-date="${d}" role="tab" aria-selected="${d === ui.expDay}">
          ${d === localToday() ? 'Hoje' : `Dia ${k + 1}`}<small>${v ? money(v, t.currency) : fmtDate(d)}</small></button>`;
      }).join('')}
    </div>`;

  let head;
  if (all) {
    const pct = plannedAll > 0 ? Math.min(100, (totalSpent / plannedAll) * 100) : totalSpent > 0 ? 100 : 0;
    head = `
      <div class="exp-head">
        <div><div class="muted small">Gasto na viagem</div><div class="big">${money(totalSpent, t.currency, true)}</div></div>
        <div class="right"><div class="muted small">Previsto nos dias</div><div class="mid">${money(plannedAll, t.currency)}</div></div>
      </div>
      <div class="bar ${totalSpent > plannedAll && plannedAll > 0 ? 'over' : ''}"><div style="width:${pct}%"></div></div>`;
  } else {
    const i = days.indexOf(ui.expDay);
    const list = spentOn(t, ui.expDay);
    const spent = sumAmount(list);
    const pd = plannedDay(t, i);
    const pct = pd.total > 0 ? Math.min(100, (spent / pd.total) * 100) : spent > 0 ? 100 : 0;
    const cmp = EXP_PLAN_GROUPS.map(([key, icon, label, cats]) => {
      const sp = sumAmount(list.filter((e) => cats.includes(e.cat)));
      const pl = num(pd[key]);
      if (!sp && !pl) return '';
      return `<span class="exp-cmp ${pl && sp > pl ? 'over' : ''}" title="${label}: gasto ${money(sp, t.currency)} de ${money(pl, t.currency)} previstos">${icon} <b>${money(sp, t.currency)}</b>${pl ? ` <span class="muted">de ${money(pl, t.currency)}</span>` : ''}</span>`;
    }).filter(Boolean).join('');
    const extra = sumAmount(list.filter((e) => !EXP_PLAN[e.cat]));
    head = `
      <div class="exp-head">
        <div><div class="muted small">Gasto em ${dayLabel(t, ui.expDay)}</div><div class="big">${money(spent, t.currency, true)}</div></div>
        <div class="right"><div class="muted small">Previsto</div><div class="mid">${money(pd.total, t.currency)}</div></div>
      </div>
      <div class="bar ${spent > pd.total && pd.total > 0 ? 'over' : ''}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><div style="width:${pct}%"></div></div>
      ${cmp || extra ? `<div class="exp-cmps">${cmp}${extra ? `<span class="exp-cmp" title="Fotos, farmácia, compras, presentes e outros">➕ <b>${money(extra, t.currency)}</b> <span class="muted">fora do previsto</span></span>` : ''}</div>` : ''}`;
  }

  const form = `
      <form class="exp-form" data-form="expense" autocomplete="off">
        <div class="amount-wrap">
          <span class="cur">${h(t.currency)}</span>
          <input name="amount" class="amount" inputmode="decimal" enterkeyhint="done" placeholder="0,00" aria-label="Valor do gasto">
        </div>
        <div class="cat-grid" role="radiogroup" aria-label="Categoria">
          ${Object.entries(EXP_CATS).map(([k, [icon, label]]) => `
            <button type="button" class="cat ${ui.expCat === k ? 'active' : ''}" data-action="exp-cat" data-cat="${k}" role="radio" aria-checked="${ui.expCat === k}">
              <span aria-hidden="true">${icon}</span>${label}</button>`).join('')}
        </div>
        <input name="desc" placeholder="Descrição (opcional)" enterkeyhint="done" list="exp-descs">
        <div class="exp-suggs" data-exp-suggs>${expSuggestHtml(t)}</div>
        ${paySeg(ui.expPay, 'exp-pay')}
        ${multiPeople(t) ? peoplePickHtml(t, t.people.some((p) => p.id === ui.expPayer) ? ui.expPayer : '', ui.expSplit) : ''}
        <div class="exp-submit">
          <label class="exp-when">Lançar em
            <select name="date" aria-label="Dia do gasto">${days.map((d) => `<option value="${d}" ${d === ui.expFormDay ? 'selected' : ''}>${dayLabel(t, d)}</option>`).join('')}</select>
          </label>
          <button class="btn primary" type="submit">Adicionar gasto</button>
        </div>
      </form>`;

  let listHtml;
  if (all) {
    const withSpend = [...new Set(t.expenses.map((e) => e.date))].sort().reverse();
    listHtml = withSpend.length ? withSpend.map((d) => {
      const l = spentOn(t, d).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
      const k = days.indexOf(d);
      return `
        <section class="card exp-day-card">
          <div class="section-head"><h2><span class="dot" style="--c:${k >= 0 ? dayColor(k) : 'var(--muted)'}"></span>${dayLabel(t, d)}</h2><b>${money(sumAmount(l), t.currency, true)}</b></div>
          <div class="exp-list">${l.map((e) => expRow(t, e)).join('')}</div>
        </section>`;
    }).join('') : '<p class="muted center small">Nenhum gasto lançado na viagem ainda.</p>';
  } else {
    const l = spentOn(t, ui.expDay).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    listHtml = l.length ? `
      <section class="card">
        <div class="section-head"><h2>Lançamentos</h2><span class="muted small">toque para editar</span></div>
        <div class="exp-list">${l.map((e) => expRow(t, e)).join('')}</div>
      </section>` : '<p class="muted center small">Nenhum gasto lançado neste dia ainda.</p>';
  }

  return `
    ${chips}
    <section class="card exp-card">${head}${form}</section>
    <datalist id="exp-descs">${expSuggestions(t, ui.expCat).map((x) => `<option value="${h(x.text)}">`).join('')}</datalist>
    ${listHtml}
    ${all ? '' : `
    <section class="card">
      <div class="section-head"><h2>Total na viagem</h2><b class="mid">${money(totalSpent, t.currency, true)}</b></div>
      ${byCat.length ? `<div class="chips">${byCat.map(([icon, label, v]) => `<span class="chip">${icon} ${h(label)} ${money(v, t.currency)}</span>`).join('')}</div>
      ${payTotalsHtml(t)}
      <button class="link small" data-action="exp-day" data-date="all">Ver todos os lançamentos ›</button>` : '<p class="muted small">Os gastos lançados aparecem aqui e no Resumo, comparados ao previsto. Voos, hospedagem e aluguel do carro já contam como pagos.</p>'}
    </section>`}`;
}

// total por forma de pagamento (ex.: quanto foi no crédito, para a fatura)
function payTotalsHtml(t) {
  const rows = Object.entries(PAY_METHODS).map(([k, [icon, label]]) => [icon, label, sumAmount(t.expenses.filter((e) => e.pay === k))]).filter((x) => x[2] > 0);
  const none = sumAmount(t.expenses.filter((e) => !PAY_METHODS[e.pay]));
  if (!rows.length) return '';
  return `<div class="pay-totals"><span class="muted small">Por pagamento:</span>${rows.map(([icon, label, v]) => `<span class="chip">${icon} ${label} <b>${money(v, t.currency)}</b></span>`).join('')}${none ? `<span class="chip muted">sem forma ${money(none, t.currency)}</span>` : ''}</div>`;
}

// Modal para alterar um gasto: valor, data, categoria e descrição (só grava no "Salvar").
function expenseDialog(t, ex) {
  document.getElementById('exp-dialog')?.remove();
  const days = tripDays(t);
  const dates = days.includes(ex.date) ? days : [ex.date, ...days];
  const draft = { cat: ex.cat in EXP_CATS ? ex.cat : 'outros', pay: PAY_METHODS[ex.pay] ? ex.pay : '', payer: hasPayer(t, ex) ? ex.payer : '', split: Array.isArray(ex.split) ? splitOf(t, ex) : null };
  const multi = multiPeople(t);
  const dlg = document.createElement('dialog');
  dlg.id = 'exp-dialog';
  dlg.className = 'dialog';
  dlg.innerHTML = `
    <form method="dialog" class="dialog-body exp-dlg">
      <div class="pd-head"><h2 class="grow">Editar gasto</h2><button type="button" class="icon small-icon" data-close aria-label="Fechar">✕</button></div>
      <div class="amount-wrap">
        <span class="cur">${h(t.currency)}</span>
        <input name="amount" class="amount" inputmode="decimal" value="${dec(ex.amount)}" aria-label="Valor">
      </div>
      <label>Data<select name="date">${dates.map((d) => `<option value="${d}" ${d === ex.date ? 'selected' : ''}>${dayLabel(t, d)}</option>`).join('')}</select></label>
      <div class="cat-grid" role="radiogroup" aria-label="Categoria">
        ${Object.entries(EXP_CATS).map(([k, [icon, label]]) => `<button type="button" class="cat ${draft.cat === k ? 'active' : ''}" data-cat="${k}" role="radio" aria-checked="${draft.cat === k}"><span aria-hidden="true">${icon}</span>${label}</button>`).join('')}
      </div>
      <label>Descrição<input name="desc" value="${h(ex.desc || '')}" placeholder="${h(EXP_CATS[draft.cat][1])}" list="exp-descs"></label>
      <div><span class="attr-label">Forma de pagamento</span>${paySeg(draft.pay, '')}</div>
      ${multi ? `<div data-people>${peoplePickHtml(t, draft.payer, draft.split, 'dlg')}</div>` : ''}
      <div class="dialog-actions exp-dlg-actions">
        <button type="button" class="link danger" data-del>Apagar</button>
        <button class="btn" value="cancel">Cancelar</button>
        <button class="btn primary" value="save">Salvar</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form');
  dlg.addEventListener('click', async (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close('cancel');
    const pp = e.target.closest('[data-action="dlg-payer"], [data-action="dlg-split"]');
    if (pp) {
      const id = pp.dataset.id;
      if (pp.dataset.action === 'dlg-payer') draft.payer = draft.payer === id ? '' : id;
      else draft.split = toggleSplit(t, draft.split, id);
      dlg.querySelector('[data-people]').innerHTML = peoplePickHtml(t, draft.payer, draft.split, 'dlg');
      return;
    }
    const pb = e.target.closest('[data-pay]');
    if (pb) {
      draft.pay = draft.pay === pb.dataset.pay ? '' : pb.dataset.pay;
      dlg.querySelectorAll('.pay-btn').forEach((b) => { const on = b.dataset.pay === draft.pay; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); });
      return;
    }
    const c = e.target.closest('[data-cat]');
    if (c) {
      draft.cat = c.dataset.cat;
      dlg.querySelectorAll('.cat').forEach((b) => { const on = b.dataset.cat === draft.cat; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); });
      form.desc.placeholder = EXP_CATS[draft.cat][1];
    }
    if (e.target.closest('[data-del]')) {
      dlg.close('cancel');
      deleteExpense(t, ex);
    }
  });
  form.amount.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); form.desc.focus(); } });
  dlg.addEventListener('close', () => {
    setTimeout(() => dlg.remove(), 200);
    if (dlg.returnValue !== 'save') return;
    const amount = num(form.amount.value);
    if (amount <= 0) { toast('O valor precisa ser maior que zero.', 'warn'); return; }
    const before = { ...ex };
    Object.assign(ex, { amount: Math.round(amount * 100) / 100, date: form.date.value, cat: draft.cat, desc: form.desc.value.trim() });
    if (draft.pay) ex.pay = draft.pay; else delete ex.pay;
    if (multi) {
      if (draft.payer) ex.payer = draft.payer; else delete ex.payer;
      if (draft.split && draft.split.length < t.people.length) ex.split = draft.split; else delete ex.split;
    }
    save();
    renderPanel();
    const moved = before.date !== ex.date;
    toast(moved ? `Gasto movido para ${dayLabel(t, ex.date)}.` : 'Gasto atualizado.', 'ok', { label: 'Desfazer', fn: () => { Object.assign(ex, before); save(); renderPanel(); } });
  });
  dlg.showModal();
}
function deleteExpense(t, ex) {
  const idx = t.expenses.indexOf(ex);
  if (idx < 0) return;
  t.expenses.splice(idx, 1);
  save();
  renderPanel();
  toast(`Gasto de ${money(ex.amount, t.currency, true)} apagado.`, 'info', { label: 'Desfazer', fn: () => { t.expenses.splice(Math.min(idx, t.expenses.length), 0, ex); save(); renderPanel(); } });
}

// ---------------------------------------------------------------- aba Reservas
const inp = (bind, label, value, type = 'text', extra = '', labelclass = '') => {
  const isNum = type === 'number';
  return `<label class="${labelclass ?? 'lbl'}">${label}<input type="${isNum ? 'text' : type}" ${isNum ? 'inputmode="decimal" data-type="number"' : ''} data-bind="${bind}" value="${h(isNum ? dec(value) : value ?? '')}" ${isNum ? 'placeholder="0"' : ''} ${extra}></label>`;
};

// Link da reserva: aceita só http(s); sem "https://" na frente, completa.
function safeUrl(u) {
  const x = String(u || '').trim();
  if (!x) return '';
  const full = /^https?:\/\//i.test(x) ? x : `https://${x}`;
  try { const url = new URL(full); return /^https?:$/.test(url.protocol) ? url.href : ''; } catch { return ''; }
}
// No Android, o link vira um "intent": o sistema abre o app da empresa (se estiver instalado e
// registrado para esse site) ou pergunta qual app usar; sem app, cai no navegador (fallback).
// iPhone/computador: link normal (no iPhone, o próprio iOS abre o app quando o site suporta).
const IS_ANDROID = /Android/i.test(navigator.userAgent);
function appHref(url) {
  if (!IS_ANDROID) return url;
  const u = new URL(url);
  const path = `${u.host}${u.pathname}${u.search}`; // o "#" da URL conflitaria com o formato do intent
  return `intent://${path}#Intent;scheme=${u.protocol.replace(':', '')};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
const resLink = (u, label = 'Abrir reserva', cls = '') => {
  const url = safeUrl(u);
  if (!url) return '';
  return `<a class="res-link ${cls}" href="${h(appHref(url))}" ${IS_ANDROID ? '' : 'target="_blank"'} rel="noopener noreferrer" title="${IS_ANDROID ? 'Abre no app (se instalado) ou no navegador' : h(url)}" data-url="${h(url)}">🔗 ${label}</a>`;
};
const linkField = (kind, o) => `<label class="span2">Link da reserva<input type="url" inputmode="url" data-bind="${kind}:${o.id}.url" data-rerender value="${h(o.url || '')}" placeholder="https://… (site da companhia, Booking, locadora…)"></label>`;

function editBlock(key, summaryText, inner, forceOpen) {
  const open = ui.open.has(key) || forceOpen;
  return `<details class="edit" data-open-key="${key}" ${open ? 'open' : ''}><summary>${summaryText}</summary><div class="edit-body">${inner}</div></details>`;
}

function flightCard(t, f) {
  const leg = flightLeg(t, f);
  const nights = '';
  const pass = passHtml({
    from: f.from, to: f.to,
    fromSub: f.depart ? `${fmtDate(f.depart)} ${fmtTime(f.depart)}` : '',
    toSub: f.arrive ? `${fmtDate(f.arrive)} ${fmtTime(f.arrive)}` : '',
    metaLeft: h([f.airline, f.number].filter(Boolean).join(' ') || 'Voo'),
    metaRight: { ida: 'Ida', volta: 'Volta', interno: 'Trecho interno' }[leg] + (flightKm(f) ? ` · ${kmFmt(flightKm(f))}` : ''),
    stubLabel: 'Localizador', stubValue: f.code || '—', stubSub: num(f.price) ? money(f.price, t.currency) : nights,
    stubExtra: resLink(f.url, 'Reserva', 'res-link-stub'),
  });
  const fk = flightKm(f);
  const incomplete = !f.from || !f.to || !f.depart;
  return `
    <article class="res-item res-flight">
      ${pass}
      ${editBlock(`flight-${f.id}`, 'Editar voo', `
        <div class="form-grid">
          ${inp(`flight:${f.id}.airline`, 'Companhia', f.airline)}
          ${inp(`flight:${f.id}.number`, 'Número do voo', f.number)}
          ${inp(`flight:${f.id}.from`, 'Sigla de origem', f.from, 'text', 'placeholder="GRU" data-rerender maxlength="4"')}
          ${inp(`flight:${f.id}.to`, 'Sigla de destino', f.to, 'text', 'placeholder="MCZ" data-rerender maxlength="4"')}
          ${inp(`flight:${f.id}.depart`, 'Partida', f.depart, 'datetime-local', 'data-rerender')}
          ${inp(`flight:${f.id}.arrive`, 'Chegada', f.arrive, 'datetime-local', 'data-rerender')}
          <label>Trecho<select data-bind="flight:${f.id}.leg" data-rerender>${Object.entries(LEGS).map(([k, v]) => `<option value="${k}" ${f.leg === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          ${inp(`flight:${f.id}.price`, `Preço (${t.currency})`, f.price, 'number', 'data-rerender')}
          ${inp(`flight:${f.id}.code`, 'Localizador', f.code, 'text', 'data-rerender')}
          ${linkField('flight', f)}
          ${addressField(t, 'flight', f, 'from', 'Endereço do aeroporto de partida', 'Ex.: Aeroporto de Guarulhos')}
          ${addressField(t, 'flight', f, 'to', 'Endereço do aeroporto de chegada', 'Ex.: Aeroporto Zumbi dos Palmares, Maceió')}
        </div>
        <p class="muted small">${fk ? `Distância de avião: <b>${kmFmt(fk)}</b> (linha reta entre os aeroportos). ` : 'Com os dois aeroportos no mapa, o app calcula a distância de avião. '}No dia da chegada, a rota começa no aeroporto de chegada. No dia da volta, termina no aeroporto de partida. Os km de avião nunca entram no carro.</p>
        <button class="link danger" data-action="del-flight" data-id="${f.id}">Remover voo</button>`, incomplete)}
    </article>`;
}

// De onde/para onde vai o transfer da hospedagem (aeroporto do voo do dia ou hotel anterior/seguinte)
function transferEnds(t, s) {
  const ci = s.checkin ? dayAnchors(t, s.checkin) : {};
  const co = s.checkout ? dayAnchors(t, s.checkout) : {};
  const from = ci.start && !(hasPos(s) && Math.abs(ci.start.lat - s.lat) < 1e-5 && Math.abs(ci.start.lng - s.lng) < 1e-5) ? ci.start.name : '';
  const to = co.end && !(hasPos(s) && Math.abs(co.end.lat - s.lat) < 1e-5 && Math.abs(co.end.lng - s.lng) < 1e-5) ? co.end.name : '';
  return { from, to };
}
// trajeto do transfer: ponto de partida e de chegada (terminal, porto, rodoviária) e o custo de chegar/sair deles
function viaFields(t, o, d, fromLabel, toLabel) {
  const v = transferVia(o, d);
  const has = v.from || v.to || o[`transfer${d}FromAddress`] || o[`transfer${d}ToAddress`] || v.by;
  const BY = [['', '🚐', 'Táxi / van'], ['boat', '⛵', 'Barco / lancha'], ['drive', '🚗', 'Carro / app'], ['transfer', '🚌', 'Ônibus']];
  const stop = (end, title, hint) => {
    const prefix = `transfer${d}${end}`;
    const busyKey = `loc-stay-${o.id}-${prefix}`;
    const located = posOf(o, prefix);
    return `
      <div class="via-stop ${located ? 'ok' : ''}">
        <div class="via-stop-head"><span class="via-dot" aria-hidden="true">🚏</span><b>${title}</b>
          <span class="via-status ${located ? 'ok' : 'muted'}">${ui.busy[busyKey] ? 'procurando…' : located ? '✓ no mapa' : 'fora do mapa'}</span></div>
        <div class="via-stop-grid">
          <span class="input-with-btn">
            <input data-bind="stay:${o.id}.${prefix}Address" data-coords="${prefix}" value="${h(o[`${prefix}Address`] || '')}" placeholder="${h(hint)}" aria-label="${title}">
            <button class="icon" data-action="locate" data-kind="stay" data-id="${o.id}" data-prefix="${prefix}" title="Buscar no mapa" aria-label="Buscar ${title.toLowerCase()} no mapa" ${ui.busy[busyKey] ? 'disabled' : ''}>${ui.busy[busyKey] ? '<span class="spin-sm"></span>' : '🔎'}</button>
            <button class="icon" data-action="pick" data-kind="stay" data-id="${o.id}" data-prefix="${prefix}" data-label="${h(title.toLowerCase())}" title="Marcar no mapa" aria-label="Marcar ${title.toLowerCase()} no mapa">📍</button>
          </span>
        </div>
      </div>`;
  };
  return `
    <details class="transfer-via" ${has ? 'open' : ''}>
      <summary><span>🚏 Trajeto</span> <small>ponto de partida e de chegada · barco, ônibus, van…</small></summary>
      <div class="via-body">
        ${stop('From', 'Partida', 'Ex.: Terminal Náutico, Salvador')}
        <div class="via-link">
          <span class="via-line" aria-hidden="true"></span>
          <label class="via-by"><span class="sr-only">Meio do trecho principal</span>
            <select data-bind="stay:${o.id}.transfer${d}By" data-rerender>
              ${BY.map(([k, ic, l]) => `<option value="${k}" ${(o[`transfer${d}By`] || '') === k ? 'selected' : ''}>${ic} ${l}</option>`).join('')}
            </select>
          </label>
          <span class="via-line" aria-hidden="true"></span>
        </div>
        ${stop('To', 'Chegada', 'Ex.: Porto de Morro de São Paulo')}
      </div>
      <p class="via-foot small muted">No dia: ${h(fromLabel)} → 🚏 partida → 🚏 chegada → ${h(toLabel)}. O valor de cada trecho (táxi até o terminal, barco…) vai no “＋ R$” do trecho, no roteiro do dia.</p>
    </details>`;
}
// no "Editar hospedagem" fica só um resumo; os campos do transfer abrem num modal
function transferSummary(t, s) {
  const line = (dir) => {
    const x = stayTransfer(t, s, dir);
    const icon = dir === 'In' ? '🛬' : '🛫';
    const label = dir === 'In' ? 'Chegada' : 'Saída';
    if (!x.on) return `<span class="tr-sum off">${icon} ${label}: <span class="muted">sem transfer</span></span>`;
    const by = { boat: '⛵', drive: '🚗', transfer: '🚌' }[x.via.by] || '';
    const bits = [x.price ? money(x.price, t.currency) : '', x.time ? h(x.time) : '', x.via.from || x.via.to ? `${by ? `${by} ` : ''}via ${h([x.via.from?.name, x.via.to?.name].filter(Boolean).join(' → '))}` : '', x.linked ? `${dir === 'In' ? 'de' : 'para'} ${h(x.linked.name || 'outra hospedagem')}` : ''].filter(Boolean);
    return `<span class="tr-sum on">${icon} ${label}: <b>${bits.join(' · ') || 'sim'}</b></span>`;
  };
  return `
    <div class="tr-summary">
      <div class="tr-summary-head"><h3 class="sub-h">🚐 Transfer</h3><button class="btn small" data-action="transfer-open" data-stay="${s.id}">Configurar transfer</button></div>
      <div class="tr-sum-lines">${line('In')}${line('Out')}</div>
    </div>`;
}
function openTransferModal(t, s) {
  document.getElementById('transfer-dialog')?.remove();
  const dlg = document.createElement('dialog');
  dlg.id = 'transfer-dialog';
  dlg.className = 'dialog';
  dlg.dataset.stay = s.id;
  dlg.innerHTML = transferModalBody(t, s);
  document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 200));
  dlg.showModal();
}
function transferModalBody(t, s) {
  return `
    <div class="dialog-body transfer-dlg">
      <div class="dlg-head"><div class="grow"><h2>🚐 Transfer</h2><p class="muted small">${h(s.name || 'Hospedagem')}${s.checkin ? ` · ${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}` : ''}</p></div>
        <button class="icon" data-close aria-label="Fechar">✕</button></div>
      ${transferFields(t, s)}
      <div class="dialog-actions"><button class="btn primary" data-close>Concluir</button></div>
    </div>`;
}
// mantém o modal do transfer em dia (marcar/desmarcar, trajeto localizado…) preservando o scroll
function refreshTransferModal() {
  const dlg = document.getElementById('transfer-dialog');
  if (!dlg?.open) return;
  const t = trip();
  const s = t?.stays.find((x) => x.id === dlg.dataset.stay);
  if (!s) return dlg.close();
  const body = dlg.querySelector('.transfer-dlg');
  const y = dlg.scrollTop, focusBind = document.activeElement?.dataset?.bind;
  dlg.innerHTML = transferModalBody(t, s);
  dlg.scrollTop = y;
  if (focusBind) dlg.querySelector(`[data-bind="${focusBind}"]`)?.focus();
}

function transferFields(t, s) {
  const { from, to } = transferEnds(t, s);
  const cc = t.currency;
  const block = (dir) => {
    const tr = stayTransfer(t, s, dir); // entre hospedagens, a chegada aponta para a saída da anterior
    const o = tr.owner, d = tr.dir;
    const isIn = dir === 'In';
    const route = isIn ? (from ? `${h(from)} → ${h(s.name || 'hospedagem')}` : '') : (to ? `${h(s.name || 'hospedagem')} → ${h(to)}` : '');
    const mirror = tr.linked
      ? `<span class="transfer-link">🔗 ${isIn ? `Mesmo transfer da saída de <b>${h(tr.linked.name || 'hospedagem anterior')}</b>` : `Aparece também como chegada em <b>${h(tr.linked.name || 'próxima hospedagem')}</b>`}. Alterar aqui ou lá muda o mesmo transfer.</span>`
      : '';
    const help = tr.linked
      ? 'No dia da troca de hotel, vai de uma hospedagem à outra no horário do transfer (sem horário, logo após o check-out); os passeios do dia seguem a partir da nova hospedagem.'
      : isIn
        ? 'No roteiro do check-in, vai direto à hospedagem deixar as malas (de transfer) e os passeios saem de lá.'
        : 'No dia do check-out, depois dos passeios volta à hospedagem pegar as malas e segue de transfer.';
    return `
      <div class="transfer-box ${tr.on ? 'on' : ''}">
        <label class="check">
          <input type="checkbox" data-bind="stay:${o.id}.transfer${d}" data-type="check" data-rerender ${tr.on ? 'checked' : ''}>
          <span><b>${isIn ? '🛬 Transfer de chegada' : '🛫 Transfer de saída'}</b>
          <small>${route ? `${route}. ` : ''}${help}${!route ? ` <span class="warn">${isIn ? 'Cadastre o voo de chegada (com aeroporto no mapa) ou a hospedagem anterior para traçar o caminho.' : 'Cadastre o voo de volta (com aeroporto no mapa) ou a próxima hospedagem para traçar o caminho.'}</span>` : ''}</small>
          ${mirror}</span>
        </label>
        ${tr.on ? `<div class="form-grid transfer-fields">
          ${inp(`stay:${o.id}.transfer${d}Price`, `Valor (${cc})`, o[`transfer${d}Price`], 'number', 'data-rerender')}
          ${inp(`stay:${o.id}.transfer${d}Time`, 'Horário', o[`transfer${d}Time`], 'time', 'data-rerender')}
          ${inp(`stay:${o.id}.transfer${d}Note`, 'Empresa / contato', o[`transfer${d}Note`], 'text', 'placeholder="Ex.: Translado Sol, (82) 9…"', 'span2')}
        </div>
        ${viaFields(t, o, d, isIn ? (from || 'origem') : s.name || 'hospedagem', isIn ? s.name || 'hospedagem' : (to || 'destino'))}` : ''}
      </div>`;
  };
  return `
    <h3 class="sub-h">🚐 Transfer</h3>
    <div class="checks">${block('In')}${block('Out')}</div>
    <p class="muted small">O valor entra no Resumo junto com as reservas (como já pago) e no custo do pacote. Numa troca de hotel, conta uma vez só.</p>`;
}

// opções de hospedagem do mesmo período: no cartão só um botão; a lista fica num modal
function stayOptions(t, s) {
  const alts = s.alts || [];
  if (!alts.length) {
    return `<div class="stay-opts-line"><button class="opt-chip" data-action="stay-opt-add" data-stay="${s.id}" title="Cadastrar outro hotel para as mesmas datas e comparar">＋ Comparar com outra opção</button></div>`;
  }
  const cur = num(s.price);
  const cheapest = Math.min(...alts.map((a) => num(a.price)).filter(Boolean), Infinity);
  const save = cur && cheapest < cur ? cur - cheapest : 0;
  return `<div class="stay-opts-line"><button class="opt-chip has" data-action="stay-opts" data-stay="${s.id}" aria-haspopup="dialog">
    <span aria-hidden="true">🏨</span> <b>${alts.length + 1} opções</b>${save ? `<span class="opt-chip-save" title="A opção mais barata sai ${money(save, t.currency)} a menos">−${money(save, t.currency)}</span>` : ''}<span class="opt-chip-go" aria-hidden="true">›</span>
  </button></div>`;
}
function stayOptsBody(t, s) {
  const alts = s.alts || [];
  const c = t.currency;
  const nights = s.checkin && s.checkout ? daysBetween(s.checkin, s.checkout) : 0;
  const per = (v) => (nights && num(v) ? `${money(num(v) / nights, c)}/noite` : '');
  const cur = num(s.price);
  const row = (a) => {
    const diff = num(a.price) - cur;
    return `
      <li class="stay-opt">
        <button class="stay-opt-main" data-action="stay-opt-use" data-stay="${s.id}" data-id="${a.id}" aria-label="Escolher ${h(a.name || 'opção')}">
          <span class="opt-radio" aria-hidden="true"></span>
          <span class="grow"><b>${h(a.name || 'Opção sem nome')}</b><small class="muted">${[per(a.price), a.breakfast ? '☕ café incluso' : '', a.note ? h(a.note) : '', hasPos(a) ? '' : a.address ? 'localiza ao escolher' : 'sem endereço'].filter(Boolean).join(' · ')}</small></span>
          <span class="opt-price"><b>${num(a.price) ? money(a.price, c) : '—'}</b>${num(a.price) && cur ? `<small class="${diff > 0 ? 'error' : diff < 0 ? 'ok' : 'muted'}">${diff ? `${diff > 0 ? '+' : '−'}${money(Math.abs(diff), c)}` : 'mesmo valor'}</small>` : ''}</span>
        </button>
        ${safeUrl(a.url) ? `<a class="icon small-icon" href="${h(safeUrl(a.url))}" target="_blank" rel="noopener" aria-label="Abrir link de ${h(a.name || 'opção')}" title="Abrir link">↗</a>` : ''}
        <button class="icon small-icon" data-action="stay-opt-edit" data-stay="${s.id}" data-id="${a.id}" aria-label="Editar ${h(a.name || 'opção')}" title="Editar">✎</button>
        <button class="icon small-icon danger" data-action="stay-opt-del" data-stay="${s.id}" data-id="${a.id}" aria-label="Excluir ${h(a.name || 'opção')}" title="Excluir">✕</button>
      </li>`;
  };
  return `
    <div class="dialog-body stay-opts-dlg">
      <div class="dlg-head"><div class="grow"><h2>Opções de hospedagem</h2><p class="muted small">${s.checkin ? `${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}` : 'Mesmo período'}${nights ? ` · ${nights} noite${nights > 1 ? 's' : ''}` : ''} · toque numa opção para escolher</p></div>
        <button class="icon" data-close aria-label="Fechar">✕</button></div>
      <ul class="stay-opt-list">
        <li class="stay-opt on"><span class="stay-opt-main"><span class="opt-radio" aria-hidden="true"></span><span class="grow"><b>${h(s.name || 'Hospedagem sem nome')}</b><small class="muted">${['escolhida', per(s.price), s.breakfast ? '☕ café incluso' : ''].filter(Boolean).join(' · ')}</small></span><span class="opt-price"><b>${cur ? money(cur, c) : '—'}</b></span></span></li>
        ${alts.map(row).join('')}
      </ul>
      <button class="opt-add-row compact" data-action="stay-opt-add" data-stay="${s.id}"><span class="opt-plus" aria-hidden="true">＋</span><b>Adicionar opção</b></button>
      <p class="muted small">As datas, a chegada e os transfers são da estadia: não mudam ao trocar de hotel.</p>
    </div>`;
}
function openStayOpts(t, s) {
  document.getElementById('stay-opts-dialog')?.remove();
  const dlg = document.createElement('dialog');
  dlg.id = 'stay-opts-dialog';
  dlg.className = 'dialog';
  dlg.dataset.stay = s.id;
  dlg.innerHTML = stayOptsBody(t, s);
  document.body.appendChild(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 200));
  dlg.showModal();
}
// mantém o modal de opções em dia depois de escolher/editar/excluir (e do "Desfazer")
function refreshStayOpts() {
  const dlg = document.getElementById('stay-opts-dialog');
  if (!dlg?.open) return;
  const t = trip();
  const s = t?.stays.find((x) => x.id === dlg.dataset.stay);
  if (!s || !s.alts?.length) return dlg.close();
  dlg.innerHTML = stayOptsBody(t, s);
}

// janela para criar/editar uma opção. Resolve com o objeto ou null
function stayOptDialog(t, s, alt) {
  return new Promise((resolve) => {
    const a = alt || {};
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-body stay-opt-form">
        <h2>${alt ? 'Editar opção' : 'Nova opção de hospedagem'}</h2>
        <p class="muted small">${s.checkin ? `${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}` : 'Mesmo período'} · as datas e o transfer continuam os da estadia.</p>
        <div class="form-grid">
          <label class="span2">Nome<input name="name" value="${h(a.name || '')}" required autocomplete="off" placeholder="Ex.: Pousada Encantes"></label>
          <label>Preço total (${t.currency})<input name="price" inputmode="decimal" value="${num(a.price) ? dec(a.price) : ''}" placeholder="0,00"></label>
          <label>Link<input name="url" type="url" value="${h(a.url || '')}" placeholder="https://…"></label>
          <label class="span2">Endereço<input name="address" value="${h(a.address || '')}" placeholder="Rua, número, cidade (para o mapa)" autocomplete="off"></label>
          <label>Check-in<input name="checkinTime" type="time" value="${h(a.checkinTime || '')}"></label>
          <label>Check-out<input name="checkoutTime" type="time" value="${h(a.checkoutTime || '')}"></label>
          <label class="span2">Observação<input name="note" value="${h(a.note || '')}" placeholder="Ex.: cancelamento grátis" autocomplete="off"></label>
          <label class="check span2"><input type="checkbox" name="breakfast" ${a.breakfast ? 'checked' : ''}> ☕ Café da manhã incluso</label>
        </div>
        <div class="dialog-actions"><button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">${alt ? 'Salvar' : 'Adicionar'}</button></div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
    dlg.addEventListener('close', () => {
      setTimeout(() => dlg.remove(), 200);
      if (dlg.returnValue !== 'ok') return resolve(null);
      const fd = Object.fromEntries(new FormData(dlg.querySelector('form')));
      const out = { id: a.id || uid() };
      for (const k of ['name', 'url', 'address', 'checkinTime', 'checkoutTime', 'note']) if (fd[k]?.trim()) out[k] = fd[k].trim();
      out.price = Math.round(num(fd.price) * 100) / 100;
      if (fd.breakfast) out.breakfast = true;
      // mantém a posição se o endereço não mudou
      if (hasPos(a) && (a.address || '') === (out.address || '') && a.name === out.name) { out.lat = a.lat; out.lng = a.lng; }
      resolve(out.name ? out : null);
    });
    dlg.showModal();
    dlg.querySelector('[name=name]').focus();
  });
}
// localiza a opção em segundo plano (perto do destino do período), para trocar sem perder o mapa
async function locateStayOpt(t, s, alt) {
  if (hasPos(alt) || (!alt.address && !alt.name)) return;
  try {
    const near = nearDate(t, s.checkin);
    let r = alt.address ? await geocode(`${alt.name}, ${alt.address}`, near) : { results: [] };
    if (!r.results.length) r = await geocode(alt.address || alt.name, near);
    const p = r.results[0];
    if (!p) return;
    const live = s.alts?.find((x) => x.id === alt.id);
    if (!live) return;
    live.lat = p.lat; live.lng = p.lng;
    save();
    if (ui.tripId === t.id && ui.tab === 'reservas') renderPanel();
  } catch { /* sem rede: localiza ao escolher */ }
}

function stayCard(t, s) {
  const nights = s.checkin && s.checkout ? Math.max(0, daysBetween(s.checkin, s.checkout)) : 0;
  const chip = (dir, icon) => {
    const x = stayTransfer(t, s, dir);
    if (!x.on) return '';
    const total = x.price;
    const by = { boat: '⛵', drive: '🚗', transfer: '🚐' }[x.via.by] || '';
    return `${icon} transfer${total ? ` ${money(total, t.currency)}` : ''}${x.time ? ` · ${h(x.time)}` : ''}${dir === 'In' && x.linked ? ` · de ${h(x.linked.name || 'hotel anterior')}` : ''}${dir === 'Out' && x.linked ? ` · para ${h(x.linked.name || 'próximo hotel')}` : ''}${x.via.from || x.via.to ? ` · ${by ? `${by} ` : ''}via ${h((x.via.from || x.via.to).name)}` : ''}`;
  };
  const tr = [chip('In', '🛬'), chip('Out', '🛫')].filter(Boolean);
  const ownTransfer = transferCostOf(act(t.stays), s);
  const early = s.arrivalTime && s.checkinTime && s.arrivalTime < s.checkinTime;
  const times = [
    s.checkinTime ? `🛎️ check-in ${h(s.checkinTime)}` : '',
    s.arrivalTime ? `🧳 chegada prevista ${h(s.arrivalTime)}` : '',
    s.checkoutTime ? `🚪 check-out ${h(s.checkoutTime)}` : '',
    s.breakfast ? '☕ café incluso' : '',
  ].filter(Boolean);
  return `
    <article class="res-item res-card">
      <div class="res-head">
        <span class="res-icon" aria-hidden="true">🏨</span>
        <div class="grow">
          <b>${h(s.name || 'Hospedagem sem nome')}</b>
          <div class="muted small">${s.checkin ? `${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}` : 'sem datas'}${nights ? ` · ${nights} noite${nights > 1 ? 's' : ''}` : ''}${hasPos(s) ? '' : ' · <span class="warn">fora do mapa</span>'}</div>
        </div>
        <div class="res-price">
          <b>${num(s.price) ? money(s.price, t.currency) : ''}</b>
          ${ownTransfer ? `<small class="muted">+ ${money(ownTransfer, t.currency)} transfer</small>` : ''}
        </div>
      </div>
      ${times.length || tr.length ? `<div class="res-times">${times.map((x) => `<span class="res-time">${x}</span>`).join('')}${tr.map((x) => `<span class="res-time res-transfer">${x}</span>`).join('')}</div>` : ''}
      ${early ? `<div class="hint small res-hint">⏰ Você chega às ${h(s.arrivalTime)}, antes do check-in (${h(s.checkinTime)}). Vale pedir early check-in ou guardar as malas.</div>` : ''}
      <div class="res-foot">${stayOptions(t, s)}${safeUrl(s.url) ? resLink(s.url, 'Reserva') : ''}</div>
      ${editBlock(`stay-${s.id}`, 'Editar hospedagem', `
        <div class="form-grid">
          ${inp(`stay:${s.id}.name`, 'Nome', s.name, 'text', 'data-rerender')}
          ${inp(`stay:${s.id}.price`, `Preço total (${t.currency})`, s.price, 'number', 'data-rerender')}
          ${inp(`stay:${s.id}.checkin`, 'Check-in', s.checkin, 'date', 'data-rerender')}
          ${inp(`stay:${s.id}.checkinTime`, 'Horário do check-in', s.checkinTime, 'time', 'data-rerender')}
          ${inp(`stay:${s.id}.checkout`, 'Check-out', s.checkout, 'date', 'data-rerender')}
          ${inp(`stay:${s.id}.checkoutTime`, 'Horário do check-out', s.checkoutTime, 'time', 'data-rerender')}
          ${inp(`stay:${s.id}.arrivalTime`, 'Previsão de chegada', s.arrivalTime, 'time', 'data-rerender')}
          ${inp(`stay:${s.id}.code`, 'Nº da reserva', s.code)}
          ${linkField('stay', s)}
          ${addressField(t, 'stay', s, '', 'Endereço', 'Rua, número, cidade')}
        </div>
        <div class="checks">
          <label class="check">
            <input type="checkbox" data-bind="stay:${s.id}.breakfast" data-type="check" data-rerender ${s.breakfast ? 'checked' : ''}>
            <span><b>☕ Café da manhã incluso</b><small>Sem café, os dias em que você acorda aqui ganham a refeição "Café da manhã" para escolher onde tomar (e entra no previsto pelo orçamento de café).</small></span>
          </label>
        </div>
        ${transferSummary(t, s)}
        <div class="edit-foot"><button class="link danger" data-action="del-stay" data-id="${s.id}">Remover hospedagem</button></div>`, !s.name || !hasPos(s))}
    </article>`;
}

function carCard(t, c) {
  const r = carRental(c);
  const k = carKm(t, c);
  const cc = t.currency;
  const m = (v) => money(v, cc, true);
  const voucherRows = [
    [`Diárias: ${r.days} × ${m(c.dailyRate)}`, r.daily],
    num(c.protectionPerDay) ? [`${h(c.protectionName || 'Proteção')}: ${r.days} × ${m(c.protectionPerDay)}`, r.protection] : null,
    ...(c.addons || []).map((a) => [`${h(a.name || 'Adicional')}${a.perDay ? `: ${r.days} × ${m(a.value)}` : ' (valor único)'}`, a.perDay ? num(a.value) * r.days : num(a.value)]),
    num(c.feePct) ? [`Taxa de aluguel: ${dec(c.feePct)}% do valor`, r.fee] : null,
  ].filter(Boolean);
  const incomplete = !c.pickupAt || !num(c.dailyRate);

  return `
    <article class="res-item voucher">
      <div class="res-head">
        <span class="res-icon" aria-hidden="true">🚗</span>
        <div class="grow">
          <b>${h(c.company || 'Carro alugado')}${c.model ? ` <span class="muted">${h(c.model)}</span>` : ''}</b>
          <div class="muted small">${c.pickupAt ? `${fmtDate(c.pickupAt)} ${fmtTime(c.pickupAt)} → ${fmtDate(c.returnAt)} ${fmtTime(c.returnAt)}` : 'sem datas'}</div>
        </div>
      </div>
      ${safeUrl(c.url) ? `<div class="res-links">${resLink(c.url)}</div>` : ''}
      <table class="voucher-table">
        <tbody>
          ${voucherRows.map(([label, v]) => `<tr><td>${label}</td><td>${m(v)}</td></tr>`).join('')}
          <tr class="voucher-total"><td>Total do aluguel</td><td>${m(r.total)}</td></tr>
        </tbody>
      </table>
      <div class="car-sum small">
        <div>📏 <b>${Math.round(k.total)} km</b> com o carro = ${Math.round(k.routes)} km nas rotas (só trechos com o carro em mãos) + ${Math.round(k.extra)} km fora do roteiro${r.kmAllowance ? ` · franquia ${r.kmAllowance} km${k.excessKm ? ` <span class="error">(${Math.round(k.excessKm)} km acima)</span>` : ''}` : ' · km livre'}</div>
        ${k.liters ? `<div>⛽ ${Math.round(k.liters)} L ≈ <b>${money(k.fuel, cc)}</b> de combustível</div>` : '<div class="muted">Preencha consumo e preço do litro para estimar o combustível.</div>'}
      </div>
      ${editBlock(`car-${c.id}`, 'Editar aluguel', `
        <h3 class="sub-h">Retirada e devolução</h3>
        <div class="form-grid">
          ${inp(`car:${c.id}.company`, 'Locadora', c.company, 'text', 'data-rerender')}
          ${inp(`car:${c.id}.model`, 'Modelo / grupo', c.model, 'text', 'data-rerender')}
          ${inp(`car:${c.id}.pickupAt`, 'Retirada', c.pickupAt, 'datetime-local', 'data-rerender')}
          ${inp(`car:${c.id}.returnAt`, 'Devolução', c.returnAt, 'datetime-local', 'data-rerender')}
          ${addressField(t, 'car', c, 'pickup', 'Endereço de retirada', 'Ex.: Aeroporto de Maceió')}
          ${addressField(t, 'car', c, 'return', 'Endereço de devolução')}
        </div>
        ${c.pickupAddress && !c.returnAddress ? `<button class="btn small" data-action="same-return" data-id="${c.id}">Devolver no mesmo local da retirada</button>` : ''}
        <div class="checks">
          <label class="check">
            <input type="checkbox" data-bind="car:${c.id}.pickupAfterFlight" data-type="check" data-rerender ${pickupAfterFlight(t, c) ? 'checked' : ''}>
            <span><b>Retiro o carro logo após desembarcar</b><small>A rota do dia da chegada vai do aeroporto até a locadora (táxi/traslado) e de lá segue de carro. Sem endereço de retirada, considera a locadora no próprio aeroporto.</small></span>
          </label>
          <label class="check">
            <input type="checkbox" data-bind="car:${c.id}.returnBeforeFlight" data-type="check" data-rerender ${returnBeforeFlight(t, c) ? 'checked' : ''}>
            <span><b>Devolvo o carro e sigo direto para o aeroporto</b><small>No dia da volta, a devolução é a última parada antes do embarque, e a rota locadora → aeroporto é de táxi/traslado. Desmarcado, a devolução acontece no horário informado e o resto do dia é sem carro.</small></span>
          </label>
        </div>

        <h3 class="sub-h">Valores da reserva</h3>
        <div class="form-grid">
          ${inp(`car:${c.id}.dailies`, `Nº de diárias${computedDailies(c) ? ` (pelas datas: ${computedDailies(c)})` : ''}`, c.dailies, 'number', `data-rerender placeholder="${computedDailies(c) || 0}"`)}
          ${inp(`car:${c.id}.dailyRate`, `Valor da diária (${cc})`, c.dailyRate, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.protectionName`, 'Pacote de proteção', c.protectionName, 'text', 'data-rerender placeholder="Ex.: Pacote Completo"')}
          ${inp(`car:${c.id}.protectionPerDay`, `Proteção por dia (${cc})`, c.protectionPerDay, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.feePct`, 'Taxa de aluguel (%)', c.feePct, 'number', 'data-rerender placeholder="Ex.: 15"')}
          ${inp(`car:${c.id}.kmPerDay`, 'Franquia de km por dia (0 = livre)', c.kmPerDay, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.excessKmPrice`, `Valor do km excedente (${cc})`, c.excessKmPrice, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.code`, 'Nº da reserva', c.code)}
          ${linkField('car', c)}
        </div>
        <div class="addons">
          <div class="section-head"><span class="sub-h">Adicionais e taxas</span><button class="btn small" data-action="add-addon" data-id="${c.id}">＋ Adicional</button></div>
          ${(c.addons || []).length ? '' : '<p class="muted small">Ex.: limpeza, cadeirinha, condutor adicional.</p>'}
          ${(c.addons || []).map((a) => `
            <div class="addon-row">
              <input data-bind="addon:${c.id}-${a.id}.name" value="${h(a.name)}" placeholder="Ex.: Limpeza garantida" aria-label="Nome do adicional" data-rerender>
              <input inputmode="decimal" data-type="number" data-bind="addon:${c.id}-${a.id}.value" value="${dec(a.value)}" placeholder="0" aria-label="Valor" data-rerender>
              <select data-bind="addon:${c.id}-${a.id}.perDay" data-type="bool" data-rerender aria-label="Cobrança">
                <option value="" ${a.perDay ? '' : 'selected'}>valor único</option>
                <option value="1" ${a.perDay ? 'selected' : ''}>por diária</option>
              </select>
              <button class="icon danger" data-action="del-addon" data-id="${c.id}" data-addon="${a.id}" aria-label="Remover adicional">✕</button>
            </div>`).join('')}
        </div>

        <h3 class="sub-h">Gastos com o carro durante a viagem</h3>
        <div class="form-grid">
          ${inp(`car:${c.id}.kml`, 'Consumo (km por litro)', c.kml, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.fuelPrice`, `Combustível (${cc} por litro)`, c.fuelPrice, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.parkingPerDay`, `Estacionamento por dia (${cc})`, c.parkingPerDay, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.tolls`, `Pedágios no total (${cc})`, c.tolls, 'number', 'data-rerender')}
          ${inp(`car:${c.id}.extraKm`, 'Km fora do roteiro', c.extraKm, 'number', 'data-rerender')}
        </div>
        <p class="muted small">"Km fora do roteiro" é só o que não aparece nas rotas dos dias (ex.: uma ida à praia que você não cadastrou como lugar). Trajetos para lugares do roteiro e para aeroporto/locadora já são calculados automaticamente. Não repita esses km aqui.</p>
        <button class="link danger" data-action="del-car" data-id="${c.id}">Remover carro</button>`, incomplete)}
    </article>`;
}

// ---------------------------------------------------------------- multidestino
const destNights = (d) => { const n = d.from && d.to ? daysBetween(d.from, d.to) : 0; return n ? `${n} noite${n > 1 ? 's' : ''}` : 'sem pernoite'; };
function destDayLine(t, date) {
  const d = destOn(t, date);
  const from = destLeaving(t, date);
  if (!d) return '<div class="dest-day warn">⚠️ Este dia não tem destino. Ajuste as datas dos destinos em Reservas.</div>';
  return `<div class="dest-day"><span aria-hidden="true">📍</span>${from ? `<span>${h(placeName(from.name))}</span><span class="dest-arrow" aria-label="para">→</span>` : ''}<b>${h(placeName(d.name))}</b>${from ? '<span class="muted small">dia de troca</span>' : ''}</div>`;
}
function destsEditor(t) {
  if (!isMulti(t)) {
    return `<button class="link small span2 dest-multi" data-action="dest-multi">🧭 Vai passar por mais de uma cidade? Ativar multidestino</button>`;
  }
  const ds = tripDests(t);
  const I = destIssues(t);
  const busy = (d) => ui.busy[`dest-${d.id}`];
  return `
    <div class="span2 dests">
      <div class="dests-head"><b>🧭 Destinos</b><span class="muted small">Cada cidade com a data em que você chega e a data em que sai. No dia da troca, vale a cidade nova.</span></div>
      <ol class="dest-list">
        ${ds.map((d, k) => `
        <li class="dest-row">
          <span class="dest-n" aria-hidden="true">${k + 1}</span>
          <div class="dest-fields">
            <span class="input-with-btn">
              <input data-dest="${d.id}.name" value="${h(d.name || '')}" placeholder="Cidade, Estado" aria-label="Destino ${k + 1}" autocomplete="off">
              <button class="icon ibig" data-action="dest-locate" data-id="${d.id}" title="Localizar no mapa" aria-label="Localizar ${h(d.name || 'destino')} no mapa" ${busy(d) ? 'disabled' : ''}>${busy(d) ? '<span class="spin-sm"></span>' : hasPos(d) ? '✅' : '📍'}</button>
              <button class="icon ibig danger" data-action="dest-del" data-id="${d.id}" aria-label="Remover ${h(d.name || 'destino')}" title="Remover destino">✕</button>
            </span>
            <div class="dest-dates">
              <label>Chega<input type="date" data-dest="${d.id}.from" value="${d.from || ''}" min="${t.startDate || ''}" max="${t.endDate || ''}"></label>
              <label>Sai<input type="date" data-dest="${d.id}.to" value="${d.to || ''}" min="${t.startDate || ''}" max="${t.endDate || ''}"></label>
              <span class="dest-nights muted small">${destNights(d)}</span>
            </div>
          </div>
        </li>`).join('')}
      </ol>
      <button class="btn small" data-action="dest-add">＋ Destino</button>
      ${I.gaps.length ? `<div class="hint warn-hint">⚠️ ${I.gaps.length === 1 ? 'O dia' : 'Os dias'} ${I.gaps.map((d) => fmtDate(d, false)).join(', ')} ${I.gaps.length === 1 ? 'está' : 'estão'} sem destino.</div>` : ''}
      ${I.overlaps.length ? `<div class="hint warn-hint">⚠️ Dois destinos ao mesmo tempo em ${I.overlaps.map((d) => fmtDate(d, false)).join(', ')}. Só o dia da troca pode ser compartilhado.</div>` : ''}
      ${I.outside.length ? `<div class="hint warn-hint">⚠️ ${I.outside.map((d) => h(placeName(d.name) || 'Destino')).join(', ')} fora das datas da viagem.</div>` : ''}
    </div>`;
}
// resumo: noites, passeios, hospedagem e previsto do dia a dia em cada destino
function destsSummary(t) {
  if (!isMulti(t)) return '';
  const days = tripDays(t);
  const rows = tripDests(t).map((d) => {
    const idx = days.map((x, i) => (destOn(t, x) === d ? i : -1)).filter((i) => i >= 0);
    const planned = idx.reduce((a, i) => a + plannedDay(t, i).total, 0);
    const stays = act(t.stays).filter((s) => s.checkin && s.checkin >= d.from && s.checkin < d.to).reduce((a, s) => a + num(s.price), 0);
    const tours = idx.reduce((a, i) => a + dayPlaces(t, i).filter((p) => p.category !== 'comida').length, 0);
    return `<tr><th scope="row">📍 ${h(placeName(d.name) || 'Destino')}<small>${fmtDate(d.from, false)} → ${fmtDate(d.to, false)}</small></th><td>${destNights(d)}</td><td>${tours}</td><td>${stays ? money(stays, t.currency) : '—'}</td><td>${money(planned, t.currency)}</td></tr>`;
  }).join('');
  return `
    <section class="card">
      <h2>Por destino</h2>
      <div class="table-wrap">
        <table class="cmp-table dest-table">
          <thead><tr><th></th><th>Noites</th><th>Passeios</th><th>Hospedagem</th><th>Dia a dia</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="muted small">Hospedagem: hotéis com check-in dentro das datas de cada destino. Dia a dia: comida, passeios, transporte e carro previstos nos dias de cada cidade.</p>
    </section>`;
}

// ---------------------------------------------------------------- taxas
function feesSection(t) {
  const fees = t.fees || [];
  const c = t.currency;
  const n = Math.max(1, num(t.travelers));
  const total = fees.reduce((a, f) => a + feeTotal(t, f), 0);
  const paid = fees.filter((f) => f.paid).reduce((a, f) => a + feeTotal(t, f), 0);
  return `
    <section>
      <div class="section-head"><h2 class="section-h">Taxas</h2><button class="btn small" data-action="fee-add">＋ Taxa</button></div>
      ${fees.length ? '' : '<p class="muted small">Taxa ambiental, de preservação, de turismo ou entrada de parque (ex.: TPA de Jericoacoara, taxa dos Lençóis, Fernando de Noronha). Valem para a viagem toda, em qualquer pacote.</p>'}
      ${fees.length ? `
      <div class="card fee-card">
        <ul class="fee-list">
          ${fees.map((f) => { const [icon, kind] = FEE_KINDS[f.kind] || FEE_KINDS.outra; return `
          <li class="fee-row ${f.paid ? 'paid' : ''}">
            <span class="fee-icon" aria-hidden="true">${icon}</span>
            <button class="fee-main" data-action="fee-edit" data-id="${f.id}" aria-label="Editar ${h(f.name || kind)}">
              <b>${h(f.name || kind)}</b>
              <small class="muted">${[kind, f.perPerson ? `${money(f.amount, c)} × ${n} pessoa${n > 1 ? 's' : ''}` : '', f.date ? fmtDate(f.date) : '', f.note ? h(f.note) : ''].filter(Boolean).join(' · ')}</small>
            </button>
            <span class="fee-value"><b>${money(feeTotal(t, f), c)}</b>
              <button class="fee-paid ${f.paid ? 'on' : ''}" data-action="fee-paid" data-id="${f.id}" aria-pressed="${!!f.paid}" title="${f.paid ? 'Marcar como não paga' : 'Marcar como paga'}">${f.paid ? '✓ paga' : 'a pagar'}</button>
            </span>
            ${safeUrl(f.url) ? `<a class="icon small-icon" href="${h(safeUrl(f.url))}" target="_blank" rel="noopener" aria-label="Abrir site de pagamento" title="Abrir site">↗</a>` : ''}
          </li>`; }).join('')}
        </ul>
        <div class="fee-total"><span>Total em taxas</span><b>${money(total, c)}</b>${paid && paid < total ? `<span class="muted small">falta pagar ${money(total - paid, c)}</span>` : paid >= total ? '<span class="ok small">tudo pago</span>' : ''}</div>
      </div>` : ''}
    </section>`;
}
function feeDialog(t, fee) {
  return new Promise((resolve) => {
    const f = fee || { kind: 'ambiental', perPerson: true };
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-body fee-form">
        <h2>${fee ? 'Editar taxa' : 'Nova taxa'}</h2>
        <div class="form-grid">
          <label class="span2">Tipo<select name="kind">${Object.entries(FEE_KINDS).map(([k, [icon, label]]) => `<option value="${k}" ${k === f.kind ? 'selected' : ''}>${icon} ${label}</option>`).join('')}</select></label>
          <label class="span2">Nome<input name="name" value="${h(f.name || '')}" placeholder="Ex.: TPA Jericoacoara" autocomplete="off"></label>
          <label>Valor (${t.currency})<input name="amount" inputmode="decimal" value="${num(f.amount) ? dec(f.amount) : ''}" placeholder="0,00"></label>
          <label>Data<input name="date" type="date" value="${h(f.date || '')}" min="${t.startDate || ''}" max="${t.endDate || ''}"></label>
          <label class="check span2"><input type="checkbox" name="perPerson" ${f.perPerson ? 'checked' : ''}> Valor por pessoa (× ${Math.max(1, num(t.travelers))})</label>
          <label class="check span2"><input type="checkbox" name="paid" ${f.paid ? 'checked' : ''}> Já paguei</label>
          <label class="span2">Site para pagar<input name="url" type="url" value="${h(f.url || '')}" placeholder="https://…"></label>
          <label class="span2">Observação<input name="note" value="${h(f.note || '')}" placeholder="Ex.: pagar até 48 h antes, por dia de estadia" autocomplete="off"></label>
        </div>
        <div class="dialog-actions">
          ${fee ? '<button class="link danger" value="del" formnovalidate>Excluir</button><span class="grow"></span>' : ''}
          <button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">${fee ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
    dlg.addEventListener('close', () => {
      setTimeout(() => dlg.remove(), 200);
      if (dlg.returnValue === 'del') return resolve('del');
      if (dlg.returnValue !== 'ok') return resolve(null);
      const fd = new FormData(dlg.querySelector('form'));
      const out = { id: f.id || uid(), kind: fd.get('kind'), amount: Math.round(num(fd.get('amount')) * 100) / 100 };
      for (const k of ['name', 'date', 'url', 'note']) { const v = String(fd.get(k) || '').trim(); if (v) out[k] = v; }
      if (fd.get('perPerson')) out.perPerson = true;
      if (fd.get('paid')) out.paid = true;
      resolve(out);
    });
    dlg.showModal();
    dlg.querySelector('[name=name]').focus();
  });
}

// valor fixo de um trecho (barco, táxi, van…). Resolve com {price, pp, note} ou null (cancelou)
function legCostDialog(t, cur) {
  return new Promise((resolve) => {
    const n = Math.max(1, num(t.travelers));
    const dlg = document.createElement('dialog');
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-body">
        <h2>💰 Valor do translado</h2>
        <p class="muted small">Barco, táxi, van, ônibus… O valor entra no Resumo em <b>Translados entre passeios</b>, separado do custo dos passeios.</p>
        <div class="form-grid">
          <label>Valor (${t.currency})<input name="price" inputmode="decimal" value="${cur.price ? dec(cur.price) : ''}" placeholder="0,00"></label>
          <label class="check"><input type="checkbox" name="pp" ${cur.pp || !cur.price ? 'checked' : ''}> Por pessoa (× ${n})</label>
          <label class="span2">Observação<input name="note" value="${h(cur.note)}" placeholder="Ex.: lancha Atins → Caburé" autocomplete="off"></label>
        </div>
        <div class="dialog-actions">
          ${cur.price ? '<button class="link danger" value="clear" formnovalidate>Remover valor</button><span class="grow"></span>' : ''}
          <button class="btn" value="cancel" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Salvar</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close('cancel'); });
    dlg.addEventListener('close', () => {
      setTimeout(() => dlg.remove(), 200);
      if (dlg.returnValue === 'clear') return resolve({ price: 0 });
      if (dlg.returnValue !== 'ok') return resolve(null);
      const fd = new FormData(dlg.querySelector('form'));
      resolve({ price: num(fd.get('price')), pp: !!fd.get('pp'), note: String(fd.get('note') || '').trim() });
    });
    dlg.showModal();
    dlg.querySelector('[name=price]').focus();
  });
}

// botões "dia anterior / próximo" no fim da página de um dia
function dayNav(t, i, action) {
  const days = tripDays(t);
  if (!days.length) return '';
  const btn = (k, dir) => (k < 0 || k >= days.length
    ? '<span></span>'
    : `<button class="day-nav-btn ${dir}" style="--c:${dayColor(k)}" data-action="${action}" data-day="${k}" data-i="${k}">
        ${dir === 'prev' ? '<span class="day-nav-arrow" aria-hidden="true">←</span>' : ''}
        <span class="day-nav-txt"><small>${dir === 'prev' ? 'Dia anterior' : 'Próximo dia'}</small><b>Dia ${k + 1}</b><small class="muted">${fmtDate(days[k])}</small></span>
        ${dir === 'next' ? '<span class="day-nav-arrow" aria-hidden="true">→</span>' : ''}
      </button>`);
  return `<nav class="day-nav" aria-label="Navegar entre os dias">${btn(i - 1, 'prev')}${btn(i + 1, 'next')}</nav>`;
}
function scrollTopAll() {
  document.getElementById('panel')?.scrollTo?.(0, 0);
  window.scrollTo(0, 0);
}

function panelReservas(t) {
  return `
    <section class="card">
      <h2>Viagem</h2>
      <div class="form-grid">
        ${inp('trip.name', 'Nome', t.name, 'text', 'data-header', 'span2')}
        ${isMulti(t) ? '' : `<label class="span2">Destino
          <span class="input-with-btn">
            <input data-bind="trip.destination" data-header data-rerender value="${h(t.destination)}">
            <button class="icon ibig" data-action="locate-dest" title="Localizar no mapa" aria-label="Localizar destino no mapa" ${ui.busy.dest ? 'disabled' : ''}>${ui.busy.dest ? '<span class="spin-sm"></span>' : hasPos(t.center) ? '✅' : '📍'}</button>
          </span>
        </label>`}
        ${inp('trip.startDate', isMulti(t) ? 'Início da viagem' : 'Início', t.startDate, 'date', 'data-header data-rerender')}
        ${inp('trip.endDate', isMulti(t) ? 'Fim da viagem' : 'Fim', t.endDate, 'date', 'data-header data-rerender')}
        <label class="check span2 tide-toggle">
          <input type="checkbox" data-bind="trip.tides" data-type="check" data-rerender ${tidesOn(t) ? 'checked' : ''}>
          <span><b>🌊 Tábua de marés nos dias</b><small>Para viagem de praia/mar: horários de maré alta e baixa de cada dia, até ${TIDE_RANGE_DAYS} dias antes.</small></span>
        </label>
        ${destsEditor(t)}
        ${inp('trip.travelers', 'Pessoas', t.travelers, 'number')}
        <label>Moeda<select data-bind="trip.currency" data-rerender>${CURRENCIES.map((c) => `<option ${t.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      </div>
      <h3 class="sub-h">Orçamento diário previsto</h3>
      <p class="muted small">Almoço e jantar valem quando o dia ainda não tem restaurante escolhido (o café é no hotel). "Lanches e extras" é somado todo dia.</p>
      <div class="form-grid">
        ${inp('trip.cafeBudget', 'Café da manhã por pessoa', t.cafeBudget, 'number', 'placeholder="Hotéis sem café incluso"')}
        ${inp('trip.almocoBudget', 'Almoço por pessoa', t.almocoBudget, 'number')}
        ${inp('trip.jantarBudget', 'Jantar por pessoa', t.jantarBudget, 'number')}
        ${inp('trip.dailyFood', 'Lanches e extras por dia', t.dailyFood, 'number')}
        ${inp('trip.shoppingBudget', 'Compras (total da viagem)', t.shoppingBudget, 'number')}
        ${inp('trip.dailyTransport', t.cars.length ? 'Transporte local (dias sem carro)' : 'Transporte local por dia', t.dailyTransport, 'number')}
      </div>
    </section>

    ${packagesHtml(t)}

    <section>
      <div class="section-head"><h2 class="section-h">Voos</h2><button class="btn small" data-action="add-flight">＋ Voo</button></div>
      ${t.flights.length ? '' : '<p class="muted small">Nenhum voo cadastrado.</p>'}
      ${[...t.flights].sort((a, b) => (a.depart || '9').localeCompare(b.depart || '9')).map((f) => flightCard(t, f)).join('')}
    </section>

    <section>
      <div class="section-head"><h2 class="section-h">Hospedagens</h2><button class="btn small" data-action="add-stay">＋ Hospedagem</button></div>
      ${t.stays.length ? '' : '<p class="muted small">Nenhuma hospedagem cadastrada.</p>'}
      ${t.stays.map((x) => stayCard(t, x)).join('')}
    </section>

    <section>
      <div class="section-head"><h2 class="section-h">Aluguel de carro</h2><button class="btn small" data-action="add-car">＋ Carro</button></div>
      ${t.cars.length ? '' : '<p class="muted small">Nenhum carro cadastrado. Nos dias com carro, as rotas são calculadas de carro e o combustível é estimado pela distância.</p>'}
      ${t.cars.map((c) => carCard(t, c)).join('')}
    </section>

    ${feesSection(t)}

    <section class="card manage">
      <h2>Gerenciar viagem</h2>
      <p class="muted small">${t.plan ? 'Este é um <b>plano</b>: fica só na aba Planos da tela inicial.' : 'Viagem definitiva: aparece em Minhas viagens.'} Cancelar tira a viagem da lista principal, mas guarda tudo na aba "Canceladas". Excluir apaga de vez.</p>
      ${!t.plan && hasVersions(t) ? `<div class="ver-used"><span aria-hidden="true">🧪</span><span class="grow">Versão em uso: <b>${h(activeVersion(t).name)}</b> <span class="muted small">(de ${t.versions.length})</span></span><button class="btn small" data-action="ver-open">Escolher outra versão</button></div>` : ''}
      <div class="row wrap">
        ${t.cancelled ? '' : t.plan
          ? `<button class="btn primary" data-action="trip-plan" data-id="${t.id}" data-plan="0">✈️ Tornar viagem definitiva</button>`
          : `<button class="btn" data-action="trip-plan" data-id="${t.id}" data-plan="1">📝 Tornar plano</button>`}
        ${t.cancelled
          ? `<button class="btn" data-action="trip-restore" data-id="${t.id}">Reativar viagem</button>`
          : `<button class="btn danger-outline" data-action="trip-cancel" data-id="${t.id}">Cancelar viagem</button>`}
        <button class="btn danger-outline" data-action="trip-delete" data-id="${t.id}">Excluir viagem</button>
      </div>
    </section>`;
}

// ---------- alternativas (opções de um mesmo voo/hotel/carro/passeio) ----------
const LISTS = { place: 'places' };

// ---------- pacotes de reservas ----------
// Voos, hospedagens e carros pertencem a um pacote. Trocar o pacote troca tudo de uma vez.
function packagesHtml(t) {
  ensurePackages(t);
  const cur = activePackage(t);
  const c = t.currency;
  const count = (p) => {
    const d = packageData(t, p);
    return [d.flights.length && `${d.flights.length} voo${d.flights.length > 1 ? 's' : ''}`, d.stays.length && `${d.stays.length} hospedage${d.stays.length > 1 ? 'ns' : 'm'}`, d.cars.length && `${d.cars.length} carro${d.cars.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ') || 'vazio';
  };
  const curCost = packageCost(t, cur);
  return `
    <section class="card packages">
      <div class="section-head"><h2>Pacote de reservas</h2><button class="btn small" data-action="pkg-new">＋ Novo pacote</button></div>
      <p class="muted small">Voos, hospedagens e carro ficam dentro do pacote. Monte pacotes diferentes (ex.: "Econômico" e "Conforto") e troque entre eles: tudo muda de uma vez. Roteiro, refeições e gastos são os mesmos em todos.</p>
      <div class="pkg-list" role="radiogroup" aria-label="Pacote vigente">
        ${t.packages.map((p) => {
          const on = p.id === cur.id;
          const cost = packageCost(t, p);
          const diff = cost - curCost;
          return `
          <div class="pkg ${on ? 'on' : ''}">
            <button class="pkg-main" data-action="pkg-use" data-id="${p.id}" role="radio" aria-checked="${on}" ${on ? 'tabindex="-1"' : ''}>
              <span class="pkg-radio" aria-hidden="true"></span>
              <span class="grow"><b>${h(p.name)}</b><span class="muted small">${count(p)}</span></span>
              <span class="pkg-cost"><b>${money(cost, c)}</b>${on ? '<span class="small">vigente</span>' : `<span class="small ${diff > 0 ? 'error' : diff < 0 ? 'ok' : 'muted'}">${diff ? `${diff > 0 ? '+' : '−'}${money(Math.abs(diff), c)}` : 'mesmo valor'}</span>`}</span>
            </button>
            <span class="pkg-actions">
              <button class="icon small-icon" data-action="pkg-rename" data-id="${p.id}" aria-label="Renomear ${h(p.name)}" title="Renomear">✎</button>
              ${t.packages.length > 1 ? `<button class="icon small-icon danger" data-action="pkg-del" data-id="${p.id}" aria-label="Excluir ${h(p.name)}" title="Excluir pacote">✕</button>` : ''}
            </span>
          </div>`;
        }).join('')}
      </div>
      ${t.packages.length > 1 ? `<p class="small pkg-editing">Editando abaixo: <b>${h(cur.name)}</b></p>` : ''}
    </section>`;
}

// Torna uma opção a vigente; no roteiro, ela assume o lugar (dia e ordem) da anterior.
function useOption(t, kind, item) {
  const members = groupOf(t[LISTS[kind]], item);
  const prev = members.find((m) => m.active);
  if (kind === 'place' && prev && prev !== item) Object.assign(item, { day: prev.day, order: prev.order, time: item.time || prev.time });
  members.forEach((m) => { m.active = m === item; });
}

// Depois de remover uma opção: grupo de 1 vira item normal; sem vigente, a primeira assume.
function fixGroup(arr, group) {
  if (!group) return;
  const members = arr.filter((x) => x.group === group);
  if (members.length === 1) { delete members[0].group; delete members[0].active; }
  else if (members.length && !members.some((m) => m.active)) members[0].active = true;
}

// Diálogo com um campo de texto (ex.: nome do cenário).
function promptDialog({ title, label = '', value = '', confirmLabel = 'Salvar' }) {
  return new Promise((resolve) => {
    document.getElementById('confirm-dialog')?.remove();
    const dlg = document.createElement('dialog');
    dlg.id = 'confirm-dialog';
    dlg.className = 'dialog';
    dlg.innerHTML = `
      <form method="dialog" class="dialog-body">
        <h2>${h(title)}</h2>
        <label>${h(label)}<input name="v" value="${h(value)}" maxlength="60" required></label>
        <div class="dialog-actions">
          <button class="btn ghost" value="cancel" formnovalidate>Voltar</button>
          <button class="btn primary" value="ok">${h(confirmLabel)}</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);
    const input = dlg.querySelector('input');
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok' && input.value.trim() ? input.value.trim() : null);
      setTimeout(() => dlg.remove(), 200);
    });
    dlg.showModal();
    input.select();
  });
}

// novo destino: divide as datas do último ao meio (ou começa no fim dele, se ele tiver só uma noite)
function addDest(t) {
  const ds = tripDests(t);
  const last = ds.at(-1);
  const end = t.endDate || last?.to;
  let from = last?.to || t.startDate;
  if (last?.from && last?.to && daysBetween(last.from, last.to) >= 2) {
    const mid = new Date(`${last.from}T12:00`);
    mid.setDate(mid.getDate() + Math.floor(daysBetween(last.from, last.to) / 2));
    from = mid.toISOString().slice(0, 10);
    last.to = from;
  }
  const d = { id: uid(), name: '', from, to: end };
  t.dests.push(d);
  syncDests(t);
  return d;
}
async function locateOneDest(t, d) {
  const r = await geocode(d.name);
  const p = r.results[0];
  if (!p) return false;
  d.lat = p.lat; d.lng = p.lng;
  syncDests(t);
  save();
  if (ui.tripId === t.id) { if (ui.tab === 'reservas') renderPanel(); updateMap(); }
  return true;
}

async function locateDest(t) {
  if (!t.destination) return;
  const r = await geocode(t.destination);
  const p = r.results[0];
  if (p) {
    t.center = { lat: p.lat, lng: p.lng };
    save();
  }
}

// ---------------------------------------------------------------- aba Resumo
// Passeios e restaurantes que entraram no roteiro (restaurantes: só os escolhidos/no roteiro)
function chosenPlaces(t, kind) {
  const out = [];
  tripDays(t).forEach((d, i) => dayPlaces(t, i).forEach((p) => {
    if ((p.category === 'comida') === (kind === 'restaurantes')) out.push({ p, i, date: d });
  }));
  return out;
}
function resumoTabs(t) {
  const nT = chosenPlaces(t, 'passeios').length, nR = chosenPlaces(t, 'restaurantes').length;
  return `<div class="seg res-tabs" role="tablist" aria-label="Resumo">
    ${[['custos', '📊 Custos', ''], ['passeios', '📍 Passeios', nT], ['restaurantes', '🍽️ Restaurantes', nR]].map(([k, l, n]) =>
      `<button class="${ui.resTab === k ? 'active' : ''}" data-action="res-tab" data-tab="${k}" role="tab" aria-selected="${ui.resTab === k}">${l}${n !== '' ? `<span>${n}</span>` : ''}</button>`).join('')}
  </div>`;
}
function placesSummary(t, kind) {
  const list = chosenPlaces(t, kind);
  const c = t.currency, n = Math.max(1, num(t.travelers));
  const food = kind === 'restaurantes';
  const optTotal = food ? 0 : list.reduce((a, x) => a + optionalCost(t, x.p), 0);
  const total = list.reduce((a, x) => a + placeCost(t, x.p), 0) - optTotal;
  const unscheduled = t.places.filter((p) => isActive(p) && !p.disabled && (p.category === 'comida') === food && !p.meal && (p.day == null || p.day >= tripDays(t).length)).length;
  if (!list.length) {
    return `<div class="empty card">${food ? 'Nenhum restaurante escolhido ainda. Escolha as opções de almoço e jantar no Roteiro (círculo ao lado da opção).' : 'Nenhum passeio no roteiro ainda. Adicione em Roteiro → "＋ Lugar".'}</div>`;
  }
  let head;
  if (food) {
    const byPrice = Object.entries(PRICE_TAGS).map(([k, l]) => [l, list.filter((x) => x.p.price === k).length]).filter(([, v]) => v);
    const meals = list.filter((x) => x.p.meal).length;
    head = `
      <div class="totals">
        <div><div class="muted small">Restaurantes</div><div class="big">${list.length}</div><div class="muted small">${meals} refeiç${meals === 1 ? 'ão' : 'ões'} escolhida${meals === 1 ? '' : 's'}</div></div>
        <div><div class="muted small">Previsto</div><div class="big">${money(total, c)}</div><div class="muted small">${money(total / list.length / n, c)} por pessoa/refeição</div></div>
      </div>
      ${byPrice.length ? `<div class="chips">${byPrice.map(([l, v]) => `<span class="chip">${l} · ${v}</span>`).join('')}</div>` : ''}`;
  } else {
    const minutes = list.reduce((a, x) => a + num(x.p.duration), 0);
    const fav = list.reduce((a, x) => a + attractionTotals(x.p).fav, 0);
    head = `
      <div class="totals">
        <div><div class="muted small">Passeios</div><div class="big">${list.length}</div><div class="muted small">${minutes ? `⏱️ ${fmtDuration(minutes)} no total` : 'sem duração definida'}</div></div>
        <div><div class="muted small">Previsto</div><div class="big">${money(total, c)}${optTotal ? `<span class="big-plus">+ ${money(optTotal, c)}</span>` : ''}</div><div class="muted small">${optTotal ? 'opcionais à parte · ' : ''}${fav ? `⭐ ${fav} atraç${fav === 1 ? 'ão' : 'ões'} marcada${fav === 1 ? '' : 's'}` : n > 1 ? `${money(total / n, c)} por pessoa` : ''}</div></div>
      </div>`;
  }
  let k = 0;
  const byDay = new Map();
  for (const x of list) { if (!byDay.has(x.i)) byDay.set(x.i, []); byDay.get(x.i).push(x); }
  const item = ({ p, i }) => {
    const num1 = ++k;
    const cost = placeCost(t, p);
    const at = attractionTotals(p);
    const meta = food
      ? [p.meal ? MEAL_LABELS[p.meal] : (p.time ? `🕒 ${h(p.time)}` : 'Outra'), num(p.costPP) ? `${money(p.costPP, c)}/pessoa` : ''].filter(Boolean).join(' · ')
      : [p.time ? `🕒 ${h(p.time)}` : '', p.duration ? `⏱️ ${fmtDuration(p.duration)}` : '', at.count ? `🎟️ ${at.count} atraç${at.count === 1 ? 'ão' : 'ões'}${at.fav ? ` · ⭐ ${at.done}/${at.fav}` : ''}` : ''].filter(Boolean).join(' · ');
    return `
      <li class="sum-item ${p.done ? 'done' : ''}">
        <span class="num" style="--c:${dayColor(i)}">${num1}</span>
        <div class="grow">
          <b>${h(p.name)}</b>${!food && p.optional ? ' <span class="opt-tag">opcional</span>' : ''}${p.done ? ' <span class="ok small">✓ feito</span>' : ''}
          <div class="muted small">${meta || placeMeta(p)}</div>
          ${food ? `<div class="flags">${foodTags(p)}</div>` : ''}
          ${p.note ? `<div class="small sum-note">${h(p.note)}</div>` : ''}
        </div>
        <div class="sum-side">
          ${!food && p.optional ? (cost ? `<span class="opt-plus-tag" title="Passeio opcional: fora do previsto">+ ${money(cost, c)}</span>` : '<span class="muted small">—</span>') : cost ? `<b>${money(cost, c)}</b>` : '<span class="muted small">—</span>'}
          <button class="link small" data-action="go-day" data-day="${i}">Ver no dia</button>
        </div>
      </li>`;
  };
  return `
    <section class="card total">${head}</section>
    ${[...byDay.entries()].map(([i, xs]) => `
      <section class="sum-day">
        <h3 class="sum-day-h" style="--c:${dayColor(i)}"><span class="dot"></span>Dia ${i + 1} <span class="muted small">${fmtDate(tripDays(t)[i])}</span>${wxChip(t, i)}</h3>
        <ol class="sum-list">${xs.map(item).join('')}</ol>
      </section>`).join('')}
    ${unscheduled ? `<p class="muted small">${unscheduled} ${food ? 'restaurante(s)' : 'passeio(s)'} ainda sem dia não aparece(m) aqui.</p>` : ''}
    <p class="muted small">${food ? 'Só os restaurantes que entraram no roteiro: as opções escolhidas de almoço/jantar e os restaurantes adicionados direto em um dia.' : 'Passeios ativos do roteiro (alternativas não escolhidas ficam de fora).'} O mapa mostra só estes lugares.</p>`;
}

// ---------------------------------------------------------------- Modo Viajar: Hoje
function panelHoje(t) {
  const days = tripDays(t);
  if (!days.length) return `<div class="empty card">Defina as datas da viagem em <a href="#/t/${t.id}/reservas">Planejar → Reservas</a>.</div>`;
  const today = localToday();
  const ti = days.indexOf(today);
  if (ui.hojeDay == null || ui.hojeDay >= days.length) ui.hojeDay = ti >= 0 ? ti : today < days[0] ? 0 : days.length - 1;
  const i = ui.hojeDay;
  let note = '';
  if (ti < 0 && today < days[0]) note = `<div class="hoje-note">⏳ A viagem começa em <b>${daysBetween(today, days[0])} dia${daysBetween(today, days[0]) > 1 ? 's' : ''}</b>. Aqui você vê como vai ser cada dia; durante a viagem esta aba abre direto no dia de hoje.</div>`;
  else if (ti < 0) note = '<div class="hoje-note">🏁 A viagem já terminou. Os gastos e a divisão continuam na aba Gastos.</div>';
  else if (i !== ti) note = `<button class="hoje-note link-note" data-action="hoje-day" data-i="${ti}">↩ Voltar para hoje (Dia ${ti + 1})</button>`;
  const chips = `
    <div class="day-chips" role="tablist" aria-label="Dias">
      ${days.map((d, k) => `<button class="chip-btn ${k === i ? 'active' : ''}" style="--c:${dayColor(k)}" data-action="hoje-day" data-i="${k}" role="tab" aria-selected="${k === i}">${k === ti ? 'Hoje' : `Dia ${k + 1}`}<small>${fmtDate(d)}</small></button>`).join('')}
    </div>`;
  // atalhos: malas (antes e no 1º dia) e divisão de gastos
  ensureBags(t);
  const nd = Math.max(1, days.length);
  const prog = t.people.reduce((a, p) => { const x = personProgress(t, p.id, nd); a.done += x.done; a.total += x.total; return a; }, { done: 0, total: 0 });
  const showBags = i === 0 || ti < 0 && today < days[0];
  const B = t.people.length > 1 ? balances(t) : null;
  const shortcuts = [
    showBags ? `<a class="hoje-short" href="#/t/${t.id}/malas"><span aria-hidden="true">🧳</span><span class="grow"><b>Malas</b><span class="muted small">${prog.done} de ${prog.total} itens prontos</span></span><span class="hoje-pct">${prog.total ? Math.round((prog.done / prog.total) * 100) : 0}%</span></a>` : '',
    B && B.transfers.length ? `<a class="hoje-short" href="#/t/${t.id}/gastos" data-action="exp-view" data-view="divisao"><span aria-hidden="true">👥</span><span class="grow"><b>Acerto de contas</b><span class="muted small">${B.transfers.slice(0, 2).map((x) => `${h(personName(t, x.from))} → ${h(personName(t, x.to))} ${money(x.amount, t.currency)}`).join(' · ')}</span></span><span aria-hidden="true">›</span></a>` : '',
  ].join('');
  return chips + note + todayCard(t, i) + hourlyBlock(t, i) + tideBlock(t, i) + (shortcuts ? `<div class="hoje-shorts">${shortcuts}</div>` : '') + dayNav(t, i, 'hoje-nav');
}

// ---------------------------------------------------------------- Modo Viajar: Malas
function peopleChips(t, action, current, extra = (p) => '') {
  return t.people.map((p) => `<button class="chip-btn person-chip ${p.id === current ? 'active' : ''}" data-action="${action}" data-id="${p.id}" aria-pressed="${p.id === current}">👤 ${h(p.name)}${extra(p)}</button>`).join('');
}
function panelMalas(t) {
  ensureBags(t);
  const pk = t.packing;
  const days = Math.max(1, tripDays(t).length);
  if (!t.people.some((p) => p.id === ui.packPerson)) ui.packPerson = t.people[0].id;
  const pid = ui.packPerson;
  const bags = bagsOf(t, pid);
  if (!bags.some((b) => b.id === ui.packBag[pid])) ui.packBag[pid] = bags[0].id;
  const bag = bags.find((b) => b.id === ui.packBag[pid]);
  const L = bagList(t, bag, days);
  const all = t.people.reduce((a, p) => { const x = personProgress(t, p.id, days); a.done += x.done; a.total += x.total; return a; }, { done: 0, total: 0 });
  const pct = all.total ? Math.round((all.done / all.total) * 100) : 0;
  const q = (x) => (x.qty ? ` <span class="pack-qty">× ${x.qty}</span>` : '');
  const multiBag = bags.length > 1;
  const person = t.people.find((p) => p.id === pid);
  const hiddenN = bags.reduce((a, b) => a + bagList(t, b, days).hidden, 0);
  return `
    <section class="card pack-head">
      <div class="row">
        <div class="grow"><h2>🧳 Malas</h2><div class="muted small">${t.people.length} pessoa${t.people.length > 1 ? 's' : ''} · ${days} dia${days > 1 ? 's' : ''}${days > 7 ? ' · roupas para até 7 dias (contando com lavar)' : ''}</div></div>
        <div class="pack-count"><b>${all.done}</b>/${all.total}</div>
      </div>
      <div class="bar ${pct === 100 ? 'full' : ''}"><div style="width:${pct}%"></div></div>
      <details class="pack-types-box" ${pk.types.length ? '' : 'open'}>
        <summary>Tipo de viagem: <b>${pk.types.length ? pk.types.map((k) => TRIP_TYPES[k]?.icon + ' ' + TRIP_TYPES[k]?.label).join(', ') : 'só o básico'}</b></summary>
        <div class="muted small">Vale para todas as pessoas. O básico já está incluído.</div>
        <div class="pack-types">
          ${Object.entries(TRIP_TYPES).map(([k, v]) => `<button class="chip-btn ${pk.types.includes(k) ? 'active' : ''}" data-action="pack-type" data-type="${k}" aria-pressed="${pk.types.includes(k)}">${v.icon} ${v.label}</button>`).join('')}
        </div>
      </details>
    </section>

    <div class="person-row" role="group" aria-label="Pessoas">
      ${peopleChips(t, 'pack-person', pid, (p) => { const x = personProgress(t, p.id, days); return `<small>${x.done}/${x.total}</small>`; })}
      <button class="chip-btn add-chip" data-action="person-add">＋ Pessoa</button>
    </div>

    <section class="card bag-card">
      <div class="bag-person">
        <b class="grow">Malas de ${h(person.name)}</b>
        <button class="btn small ghost" data-action="person-rename" data-id="${pid}">✎ Nome</button>
        ${t.people.length > 1 ? `<button class="icon small-icon danger" data-action="person-del" data-id="${pid}" aria-label="Tirar ${h(person.name)} da viagem" title="Tirar da viagem">✕</button>` : ''}
      </div>
      <div class="bag-tabs" role="tablist" aria-label="Malas de ${h(person.name)}">
        ${bags.map((b) => { const x = bagList(t, b, days); return `<button class="bag-tab ${b === bag ? 'active' : ''}" data-action="pack-bag" data-id="${b.id}" role="tab" aria-selected="${b === bag}"><span aria-hidden="true">${bagIcon(b)}</span><span class="grow bag-name">${h(bagLabel(b))}</span><small>${x.done}/${x.total}</small></button>`; }).join('')}
        <button class="bag-tab add" data-action="bag-add" data-person="${pid}">＋ Mala</button>
      </div>
      <div class="bag-tools">
        <span class="muted small bag-hint">${multiBag ? 'Documentos, eletrônicos e remédios vão para a mala de mão ou mochila; roupas para a despachada. Use ⇄ para trocar um item de mala.' : 'Tem mala de mão ou mochila? Toque em <b>＋ Mala</b> e os itens se dividem sozinhos.'}</span>
        <button class="btn small ghost" data-action="bag-edit" data-id="${bag.id}">✎ Mala</button>
        ${multiBag ? `<button class="icon small-icon danger" data-action="bag-del" data-id="${bag.id}" aria-label="Excluir ${h(bagLabel(bag))}" title="Excluir mala">✕</button>` : ''}
      </div>
      <form class="pack-add" data-form="pack-add" data-bag="${bag.id}">
        <input name="text" placeholder="Adicionar em ${h(bagLabel(bag))} (ex.: câmera)" aria-label="Novo item" autocomplete="off">
        <select name="cat" aria-label="Categoria">${Object.entries(PACK_CATS).map(([k, v]) => `<option value="${k}" ${k === (ui.packCat || 'outros') ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <button class="btn primary" type="submit" aria-label="Adicionar item">＋</button>
      </form>
    </section>
    ${L.groups.length ? '' : `<div class="empty card">${bag.type === 'outra' ? 'Mala vazia. Adicione itens acima ou traga itens de outra mala com ⇄.' : 'Nenhum item nesta mala.'}</div>`}
    ${L.groups.map((g) => {
      const d = g.items.filter((x) => x.done).length;
      const closed = ui.packClosed.has(g.cat);
      return `
      <details class="pack-group ${d === g.items.length ? 'complete' : ''}" data-pack-cat="${g.cat}" ${closed ? '' : 'open'}>
        <summary><span>${g.label}</span><span class="pack-gcount">${d}/${g.items.length}</span></summary>
        <ul>${g.items.map((x) => `
          <li class="${x.done ? 'done' : ''}">
            <label><input type="checkbox" data-pack="${h(x.id)}" ${x.done ? 'checked' : ''}><span>${h(x.text)}${q(x)}</span></label>
            ${multiBag ? `<button class="icon small-icon pack-x" data-action="pack-move" data-key="${h(x.key)}" title="Levar para outra mala" aria-label="Trocar ${h(x.text)} de mala">⇄</button>` : ''}
            <button class="icon small-icon pack-x" data-action="pack-hide" data-key="${h(x.key)}" data-custom="${x.custom ? 1 : ''}" title="${x.custom ? 'Excluir item' : 'Não preciso deste item'}" aria-label="${x.custom ? 'Excluir' : 'Ocultar'} ${h(x.text)}">✕</button>
          </li>`).join('')}</ul>
      </details>`;
    }).join('')}
    <div class="pack-foot">
      ${personProgress(t, pid, days).done ? `<button class="btn small ghost" data-action="pack-reset">↺ Desmarcar tudo de ${h(person.name)} (mala da volta)</button>` : ''}
      ${hiddenN ? `<button class="btn small ghost" data-action="pack-unhide">Mostrar ${hiddenN} item${hiddenN > 1 ? 's' : ''} oculto${hiddenN > 1 ? 's' : ''}</button>` : ''}
    </div>`;
}
// contadores da mala sem redesenhar (ao marcar um item)
function packCounters(t) {
  const days = Math.max(1, tripDays(t).length);
  const all = t.people.reduce((a, p) => { const x = personProgress(t, p.id, days); a.done += x.done; a.total += x.total; return a; }, { done: 0, total: 0 });
  const pct = all.total ? Math.round((all.done / all.total) * 100) : 0;
  const head = document.querySelector('.pack-head');
  if (head) {
    head.querySelector('.pack-count').innerHTML = `<b>${all.done}</b>/${all.total}`;
    head.querySelector('.bar > div').style.width = `${pct}%`;
    head.querySelector('.bar').classList.toggle('full', pct === 100);
  }
  document.querySelectorAll('[data-action="pack-person"]').forEach((b) => { const x = personProgress(t, b.dataset.id, days); b.querySelector('small').textContent = `${x.done}/${x.total}`; });
  document.querySelectorAll('[data-action="pack-bag"]').forEach((b) => { const bg = t.bags.find((x) => x.id === b.dataset.id); if (bg) { const x = bagList(t, bg, days); b.querySelector('small').textContent = `${x.done}/${x.total}`; } });
  return { pct, person: personProgress(t, ui.packPerson, days) };
}

// ---------------------------------------------------------------- Modo Viajar: gastos (planilha e divisão)
const multiPeople = (t) => (t.people || []).length > 1;
function splitTxt(t, e) {
  const s = splitOf(t, e);
  return s.length === t.people.length ? 'Todos' : s.map((id) => personName(t, id)).join(' + ');
}
// quem pagou / dividir entre, no formulário de lançar e no modal
function peoplePickHtml(t, payer, split, prefix = 'exp') {
  const all = !split || split.length === t.people.length;
  return `
    <div class="exp-people">
      <div class="exp-people-row"><span class="attr-label">Quem pagou</span>
        <div class="pay-seg people-seg" role="radiogroup" aria-label="Quem pagou">
          ${t.people.map((p) => `<button type="button" class="pay-btn ${payer === p.id ? 'active' : ''}" data-action="${prefix}-payer" data-id="${p.id}" role="radio" aria-checked="${payer === p.id}">${h(p.name)}</button>`).join('')}
        </div></div>
      <div class="exp-people-row"><span class="attr-label">Dividir entre ${all ? '<span class="muted">(todos)</span>' : ''}</span>
        <div class="split-chips" role="group" aria-label="Dividir entre">
          ${t.people.map((p) => { const on = all || split.includes(p.id); return `<button type="button" class="split-chip ${on ? 'on' : ''}" data-action="${prefix}-split" data-id="${p.id}" aria-pressed="${on}">${on ? '✓ ' : ''}${h(p.name)}</button>`; }).join('')}
        </div></div>
    </div>`;
}
function expViewSeg(t) {
  const v = ui.expView;
  const b = (id, icon, label) => `<button class="${v === id ? 'active' : ''}" data-action="exp-view" data-view="${id}" role="tab" aria-selected="${v === id}"><span aria-hidden="true">${icon}</span> ${label}</button>`;
  return `<div class="seg exp-views" role="tablist" aria-label="Como ver os gastos">${b('lancar', '➕', 'Lançar')}${b('planilha', '📋', 'Planilha')}${b('divisao', '👥', 'Divisão')}</div>`;
}

function sheetRows(t) {
  const f = ui.sheet;
  const nq = normText(f.q);
  let list = t.expenses.filter((e) => (f.day === 'all' || e.date === f.day) && (!f.cat || (f.cat === 'outros' ? !(e.cat in EXP_CATS) || e.cat === 'outros' : e.cat === f.cat))
    && (!f.pay || (f.pay === 'none' ? !PAY_METHODS[e.pay] : e.pay === f.pay))
    && (!f.payer || (f.payer === 'none' ? !hasPayer(t, e) : e.payer === f.payer || (f.payer.startsWith('for:') && splitOf(t, e).includes(f.payer.slice(4)))))
    && (!nq || normText(`${e.desc} ${EXP_CATS[e.cat]?.[1] || ''}`).includes(nq)) || ui.sheetNew.has(e.id));
  const key = f.sort.replace('-', '');
  const dir = f.sort.startsWith('-') ? -1 : 1;
  const cmp = { date: (a, b) => (a.date + (a.at || '')).localeCompare(b.date + (b.at || '')), amount: (a, b) => num(a.amount) - num(b.amount), cat: (a, b) => (EXP_CATS[a.cat]?.[1] || '').localeCompare(EXP_CATS[b.cat]?.[1] || '') }[key];
  return list.sort((a, b) => dir * cmp(a, b));
}
function panelPlanilha(t) {
  const days = tripDays(t);
  const f = ui.sheet;
  const multi = multiPeople(t);
  const rows = sheetRows(t);
  const total = sumAmount(rows);
  const opt = (v, label, cur) => `<option value="${h(v)}" ${v === cur ? 'selected' : ''}>${label}</option>`;
  const dates = [...new Set([...days, ...t.expenses.map((e) => e.date)])].sort();
  const sortBtn = (k, label) => {
    const on = f.sort.replace('-', '') === k;
    const arrow = on ? (f.sort.startsWith('-') ? ' ↓' : ' ↑') : '';
    return `<button class="th-sort ${on ? 'on' : ''}" data-action="sheet-sort" data-key="${k}" aria-label="Ordenar por ${label}">${label}${arrow}</button>`;
  };
  const filtered = f.day !== 'all' || f.cat || f.pay || f.payer || f.q;
  const byCat = Object.entries(EXP_CATS).map(([k, [icon, label]]) => [icon, label, sumAmount(rows.filter((e) => e.cat === k))]).filter((x) => x[2] > 0).sort((a, b) => b[2] - a[2]);
  return `
    <section class="card sheet-card">
      <div class="sheet-filters">
        <label>Dia<select data-sheet="day">${opt('all', 'Todos', f.day)}${dates.map((d) => opt(d, dayLabel(t, d), f.day)).join('')}</select></label>
        <label>Categoria<select data-sheet="cat">${opt('', 'Todas', f.cat)}${Object.entries(EXP_CATS).map(([k, [icon, label]]) => opt(k, `${icon} ${label}`, f.cat)).join('')}</select></label>
        <label>Pagamento<select data-sheet="pay">${opt('', 'Todos', f.pay)}${Object.entries(PAY_METHODS).map(([k, [icon, label]]) => opt(k, `${icon} ${label}`, f.pay)).join('')}${opt('none', 'Sem forma', f.pay)}</select></label>
        ${multi ? `<label>Pessoa<select data-sheet="payer">${opt('', 'Todas', f.payer)}${t.people.map((p) => opt(p.id, `Pago por ${h(p.name)}`, f.payer)).join('')}${t.people.map((p) => opt(`for:${p.id}`, `Inclui ${h(p.name)}`, f.payer)).join('')}${opt('none', 'Sem quem pagou', f.payer)}</select></label>` : ''}
        <label class="sheet-q">Buscar<input type="search" data-sheet="q" value="${h(f.q)}" placeholder="descrição…" autocomplete="off"></label>
      </div>
      <div class="sheet-bar">
        <span class="grow small sheet-count"><b>${rows.length}</b> lançamento${rows.length === 1 ? '' : 's'}${filtered ? ' (filtrados)' : ''} · <b data-sheet-total>${money(total, t.currency, true)}</b></span>
        ${filtered ? '<button class="btn small ghost" data-action="sheet-clear">Limpar filtros</button>' : ''}
        <button class="btn small" data-action="sheet-csv" title="Baixar planilha (abre no Excel / Google Planilhas)">⬇ CSV</button>
        <button class="btn small primary" data-action="sheet-add">＋ Linha</button>
      </div>
      <div class="table-wrap sheet-wrap">
        <table class="sheet ${multi ? 'multi' : ''}">
          <thead><tr>
            <th class="c-date">${sortBtn('date', 'Data')}</th><th class="c-desc">Descrição</th><th class="c-cat">${sortBtn('cat', 'Categoria')}</th><th class="c-pay">Pagamento</th>
            ${multi ? '<th class="c-payer">Pago por</th><th class="c-split">Dividido</th>' : ''}
            <th class="c-amt">${sortBtn('amount', 'Valor')}</th><th class="c-x"><span class="sr-only">Apagar</span></th>
          </tr></thead>
          <tbody>
            ${rows.map((e) => `
            <tr data-exp="${e.id}" class="${!num(e.amount) ? 'zero' : ''}">
              <td class="c-date"><select data-cell="${e.id}.date" aria-label="Data">${(dates.includes(e.date) ? dates : [e.date, ...dates]).map((d) => `<option value="${d}" ${d === e.date ? 'selected' : ''}>${fmtDate(d)}</option>`).join('')}</select></td>
              <td class="c-desc"><input data-cell="${e.id}.desc" value="${h(e.desc || '')}" placeholder="${h((EXP_CATS[e.cat] || EXP_CATS.outros)[1])}" aria-label="Descrição" list="exp-descs" autocomplete="off"></td>
              <td class="c-cat"><select data-cell="${e.id}.cat" aria-label="Categoria">${Object.entries(EXP_CATS).map(([k, [icon, label]]) => `<option value="${k}" ${k === (e.cat in EXP_CATS ? e.cat : 'outros') ? 'selected' : ''}>${icon} ${label}</option>`).join('')}</select></td>
              <td class="c-pay"><select data-cell="${e.id}.pay" aria-label="Pagamento"><option value="">—</option>${Object.entries(PAY_METHODS).map(([k, [icon, label]]) => `<option value="${k}" ${k === e.pay ? 'selected' : ''}>${icon} ${label}</option>`).join('')}</select></td>
              ${multi ? `
              <td class="c-payer"><select data-cell="${e.id}.payer" aria-label="Pago por" class="${hasPayer(t, e) ? '' : 'missing'}"><option value="">—</option>${t.people.map((p) => `<option value="${p.id}" ${p.id === e.payer ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></td>
              <td class="c-split"><button class="cell-btn" data-action="sheet-split" data-id="${e.id}" title="Escolher entre quem dividir">${h(splitTxt(t, e))}</button></td>` : ''}
              <td class="c-amt"><input data-cell="${e.id}.amount" value="${num(e.amount) ? dec(e.amount) : ''}" inputmode="decimal" placeholder="0,00" aria-label="Valor"></td>
              <td class="c-x"><button class="icon small-icon" data-action="sheet-del" data-id="${e.id}" aria-label="Apagar linha" title="Apagar">✕</button></td>
            </tr>`).join('')}
            ${rows.length ? '' : `<tr><td colspan="${multi ? 8 : 6}" class="muted center small sheet-empty">${t.expenses.length ? 'Nenhum gasto com esses filtros.' : 'Nenhum gasto ainda. Toque em ＋ Linha ou lance pela aba Lançar.'}</td></tr>`}
          </tbody>
          ${rows.length ? `<tfoot><tr><th colspan="${multi ? 6 : 4}">Total${filtered ? ' filtrado' : ''}</th><th class="c-amt" data-sheet-total>${money(total, t.currency, true)}</th><th></th></tr></tfoot>` : ''}
        </table>
      </div>
      <p class="muted small sheet-help">Toque numa célula para editar; <b>Enter</b> desce para a linha de baixo. O CSV abre no Excel e no Google Planilhas.</p>
    </section>
    ${byCat.length > 1 ? `<section class="card"><h2>Por categoria${filtered ? ' (filtrado)' : ''}</h2><div class="cat-bars">${byCat.map(([icon, label, v]) => `
      <div class="cat-bar"><span>${icon} ${h(label)}</span><div class="bar thin"><div style="width:${Math.round((v / byCat[0][2]) * 100)}%"></div></div><b>${money(v, t.currency)}</b></div>`).join('')}</div></section>` : ''}
    <datalist id="exp-descs">${expSuggestions(t, '').map((x) => `<option value="${h(x.text)}">`).join('')}</datalist>`;
}
function sheetTotals(t) {
  const txt = money(sumAmount(sheetRows(t)), t.currency, true);
  document.querySelectorAll('[data-sheet-total]').forEach((el) => { el.textContent = txt; });
}
// linhas criadas pelo "＋ Linha" e deixadas sem valor nem descrição somem ao sair da planilha
function purgeEmptyRows(t, nextTab) {
  if (!t || !ui.sheetNew.size || (nextTab === 'gastos' && ui.expView === 'planilha')) return;
  const before = t.expenses.length;
  t.expenses = t.expenses.filter((e) => !(ui.sheetNew.has(e.id) && !num(e.amount) && !(e.desc || '').trim()));
  ui.sheetNew.clear();
  if (t.expenses.length !== before) save();
}

function panelDivisao(t) {
  ensurePeople(t);
  const c = t.currency;
  const people = t.people;
  const B = balances(t);
  const total = sumAmount(t.expenses);
  const editor = `
    <section class="card people-card">
      <div class="section-head"><h2>👥 Pessoas</h2><button class="btn small" data-action="person-add">＋ Pessoa</button></div>
      <div class="people-list">
        ${people.map((p) => `
          <div class="person-line">
            <input data-person-name="${p.id}" value="${h(p.name)}" aria-label="Nome" autocomplete="off">
            ${people.length > 1 ? `<button class="icon small-icon danger" data-action="person-del" data-id="${p.id}" aria-label="Tirar ${h(p.name)} da viagem">✕</button>` : ''}
          </div>`).join('')}
      </div>
      <p class="muted small">As mesmas pessoas aparecem nas Malas. O número de pessoas da viagem acompanha esta lista.</p>
    </section>`;
  if (people.length < 2) {
    return `${editor}<div class="empty card">Viajando com mais alguém? Adicione as pessoas acima e, em cada gasto, marque <b>quem pagou</b> e <b>entre quem dividir</b>. Aqui aparece quanto cada um gastou e quem deve a quem.</div>`;
  }
  const max = Math.max(1, ...B.rows.map((r) => Math.abs(r.bal)));
  return `
    <section class="card settle-card">
      <div class="section-head"><h2>Acerto de contas</h2><span class="muted small">${money(total, c, true)} em ${t.expenses.length} gasto${t.expenses.length === 1 ? '' : 's'}</span></div>
      ${B.transfers.length ? `<ul class="settle-list">${B.transfers.map((x) => `
        <li><b>${h(personName(t, x.from))}</b><span class="settle-arrow" aria-label="paga para">→</span><b>${h(personName(t, x.to))}</b><span class="grow"></span><b class="settle-amt">${money(x.amount, c, true)}</b></li>`).join('')}</ul>
        <p class="muted small">O menor número de pagamentos para todo mundo ficar quite.</p>`
        : `<p class="settle-ok">✅ ${B.rows.some((r) => r.paid) ? 'Ninguém deve nada a ninguém.' : 'Nenhum gasto com “quem pagou” ainda.'}</p>`}
      ${B.unassigned.n ? `<div class="hint warn-hint">⚠️ ${B.unassigned.n} gasto${B.unassigned.n > 1 ? 's' : ''} (${money(B.unassigned.total, c, true)}) sem quem pagou não ${B.unassigned.n > 1 ? 'entram' : 'entra'} no acerto.
        <button class="btn small" data-action="payer-bulk">Definir quem pagou</button></div>` : ''}
    </section>
    <section class="card">
      <h2>Por pessoa</h2>
      <div class="table-wrap">
        <table class="cmp-table bal-table">
          <thead><tr><th></th><th>Pagou</th><th>Parte</th><th>Saldo</th></tr></thead>
          <tbody>${B.rows.map((r) => `
            <tr>
              <th scope="row">${h(r.name)}<div class="bal-bar ${r.bal < 0 ? 'neg' : ''}"><div style="width:${Math.round((Math.abs(r.bal) / max) * 100)}%"></div></div></th>
              <td>${money(r.paid, c)}</td><td>${money(r.share, c)}</td>
              <td class="${r.bal > 0.004 ? 'ok' : r.bal < -0.004 ? 'error' : 'muted'}">${r.bal > 0.004 ? `recebe ${money(r.bal, c)}` : r.bal < -0.004 ? `deve ${money(-r.bal, c)}` : 'quite'}</td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="muted small"><b>Pagou</b>: o que saiu do bolso de cada um. <b>Parte</b>: quanto do total foi para cada um, pela divisão de cada gasto. Reservas (voos, hotel, carro) não entram; lance-as como gasto se quiser dividir.</p>
    </section>
    ${editor}`;
}

function panelResumo(t) {
  const ai = `<button class="ai-doc-btn" data-action="ai-doc"><span aria-hidden="true">🤖</span><span class="grow"><b>Documento da viagem para IA</b><small>Plano e viagem em texto organizado, para pedir insights e ajuda nas decisões</small></span><span aria-hidden="true">›</span></button>`;
  if (ui.resTab !== 'custos') return resumoTabs(t) + ai + placesSummary(t, ui.resTab);
  return resumoTabs(t) + ai + panelResumoCustos(t);
}

// documento para IA: escolher as partes e copiar, baixar (.md) ou salvar em PDF
function aiDocDialog(t) {
  document.getElementById('ai-doc-dialog')?.remove();
  const sel = { plan: true, travel: (t.expenses || []).length > 0 || tripDays(t).includes(localToday()) };
  const dlg = document.createElement('dialog');
  dlg.id = 'ai-doc-dialog';
  dlg.className = 'dialog';
  const md = () => tripReport(t, { ...sel, today: localToday() });
  const fileName = (ext) => `roteiro-${normText(t.name || t.destination || 'viagem').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'viagem'}.${ext}`;
  const body = () => {
    const text = sel.plan || sel.travel ? md() : '';
    const words = text.split(/\s+/).filter(Boolean).length;
    return `
      <div class="dialog-body ai-doc">
        <div class="dlg-head"><div class="grow"><h2>🤖 Documento para IA</h2><p class="muted small">Cole numa conversa com uma IA e peça insights: onde economizar, ritmo dos dias, qual hotel ou pacote vale mais a pena…</p></div>
          <button class="icon" data-close aria-label="Fechar">✕</button></div>
        <div class="ai-parts">
          <label class="ai-part ${sel.plan ? 'on' : ''}"><input type="checkbox" data-part="plan" ${sel.plan ? 'checked' : ''}><span><b>📋 Plano</b><small>Custos previstos, pacotes, voos, hotéis e opções, carro, taxas e roteiro dia a dia</small></span></label>
          <label class="ai-part ${sel.travel ? 'on' : ''}"><input type="checkbox" data-part="travel" ${sel.travel ? 'checked' : ''}><span><b>🎒 Viagem</b><small>Previsto × gasto, gastos por dia, categoria e pagamento, divisão e malas</small></span></label>
        </div>
        ${text ? `<details class="ai-preview"><summary>Ver o texto (${words.toLocaleString('pt-BR')} palavras)</summary><pre>${h(text)}</pre></details>` : '<p class="muted small">Escolha pelo menos uma parte.</p>'}
        <div class="ai-actions">
          <button class="btn primary" data-do="copy" ${text ? '' : 'disabled'}>📋 Copiar texto</button>
          <button class="btn" data-do="md" ${text ? '' : 'disabled'}>⬇ Baixar .md</button>
          <button class="btn" data-do="pdf" ${text ? '' : 'disabled'}>🖨️ Salvar PDF</button>
        </div>
        <p class="muted small">Para IA, prefira <b>copiar</b> ou o arquivo <b>.md</b>: o texto e as tabelas chegam inteiros. O PDF é bom para ler ou imprimir.</p>
      </div>`;
  };
  dlg.innerHTML = body();
  document.body.appendChild(dlg);
  dlg.addEventListener('change', (e) => {
    const k = e.target.dataset?.part;
    if (!k) return;
    sel[k] = e.target.checked;
    dlg.innerHTML = body();
  });
  dlg.addEventListener('click', async (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
    const act = e.target.closest('[data-do]')?.dataset.do;
    if (!act) return;
    const text = md();
    if (act === 'copy') {
      try { await navigator.clipboard.writeText(text); toast('Texto copiado. Cole na conversa com a IA.', 'ok'); }
      catch { const ta = dlg.querySelector('pre'); dlg.querySelector('details')?.setAttribute('open', ''); const r = document.createRange(); r.selectNodeContents(ta); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Não deu para copiar sozinho: o texto está selecionado, use Ctrl+C.', 'warn'); }
    } else if (act === 'md') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
      a.download = fileName('md');
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast('Arquivo .md baixado.', 'ok');
    } else if (act === 'pdf') {
      const html = reportHtml(text, t.name || 'Viagem');
      const frame = document.createElement('iframe');
      frame.className = 'print-frame';
      frame.setAttribute('aria-hidden', 'true');
      document.body.appendChild(frame);
      frame.contentDocument.open(); frame.contentDocument.write(html); frame.contentDocument.close();
      setTimeout(() => {
        try { frame.contentWindow.focus(); frame.contentWindow.print(); toast('Na janela de impressão, escolha "Salvar como PDF".', 'info'); }
        catch { toast('Não deu para abrir a impressão. Use "Baixar .md".', 'warn'); }
        setTimeout(() => frame.remove(), 60000);
      }, 300);
    }
  });
  dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 200));
  dlg.showModal();
}

function panelResumoCustos(t) {
  const s = tripSummary(t);
  const n = Math.max(1, num(t.travelers));
  const c = t.currency;
  const remaining = s.planned - s.spent;
  const pct = s.planned > 0 ? Math.min(100, (s.spent / s.planned) * 100) : 0;
  const today = localToday();
  const groups = [
    ['reservas', 'Reservas', 'Valores das reservas, considerados já pagos (as taxas contam como pagas só quando marcadas).'],
    ['carro', 'Carro durante a viagem', act(t.cars).length ? `Combustível pelos km previstos: ${Math.round(s.kmCar)} km (rotas dos dias com carro + km fora do roteiro). Cada km entra uma vez só.` : ''],
    ['dia', 'Dia a dia', 'Previsto pelo orçamento diário e pelos custos dos lugares do roteiro.'],
  ];
  const rowHtml = ([key, label, p, g, group]) => {
    const prepaid = group === 'reservas' && key !== 'taxas';
    const plus = key === 'passeios' && s.optional ? `<div class="opt-plus-tag">+ ${money(s.optional, c)} em passeios opcionais</div>` : '';
    if (key === 'taxas') {
      return `
      <tr>
        <td>${label}</td>
        <td>${money(p, c)}</td>
        <td>${g >= p ? '<span class="muted small">pago</span>' : g ? `${money(g, c)}<div class="muted small">falta ${money(p - g, c)}</div>` : '<span class="muted small">a pagar</span>'}</td>
      </tr>`;
    }
    return `
      <tr>
        <td>${label}${plus}${!prepaid && p > 0 ? `<div class="bar thin ${g > p ? 'over' : ''}"><div style="width:${Math.min(100, (g / p) * 100)}%"></div></div>` : ''}</td>
        <td>${money(p, c)}</td>
        <td class="${!prepaid && g > p ? 'error' : ''}">${prepaid ? '<span class="muted small">pago</span>' : money(g, c)}</td>
      </tr>`;
  };
  return `
    <section class="card total">
      <div class="totals">
        <div><div class="muted small">Previsto</div><div class="big">${money(s.planned, c)}${s.optional ? `<span class="big-plus">+ ${money(s.optional, c)}</span>` : ''}</div>${n > 1 || s.optional ? `<div class="muted small">${n > 1 ? `${money(s.planned / n, c)} por pessoa` : ''}${n > 1 && s.optional ? ' · ' : ''}${s.optional ? 'opcionais à parte' : ''}</div>` : ''}</div>
        <div><div class="muted small">Gasto até agora</div><div class="big">${money(s.spent, c)}</div><div class="muted small">${remaining >= 0 ? `faltam ${money(remaining, c)}` : `<span class="error">${money(-remaining, c)} acima</span>`}</div></div>
      </div>
      <div class="bar ${remaining < 0 ? 'over' : ''}"><div style="width:${pct}%"></div></div>
      <div class="muted small">${tripDays(t).length} dias de viagem</div>
    </section>

    ${destsSummary(t)}

    <section class="card">
      <div class="section-head"><h2>Quilometragem</h2><b class="mid">${kmFmt(s.km.total)}</b></div>
      <div class="km-grid">
        <div class="km-box"><span class="km-icon" aria-hidden="true">✈️</span><b>${kmFmt(s.km.air)}</b><span class="muted small">de avião</span></div>
        <div class="km-box"><span class="km-icon" aria-hidden="true">🛣️</span><b>${kmFmt(s.km.ground)}</b><span class="muted small">por terra</span></div>
      </div>
      <div class="chips">
        ${['rental', 'transfer', 'drive', 'foot', 'bike', 'boat'].filter((c) => s.km.byCat[c] > 0.05).map((c) => `<span class="chip">${LEG_CATS[c].icon} ${LEG_CATS[c].label} ${km(s.km.byCat[c] * 1000)}</span>`).join('')}
        ${act(t.cars).reduce((a, c) => a + num(c.extraKm), 0) ? `<span class="chip">🚗 Fora do roteiro ${kmFmt(act(t.cars).reduce((a, c) => a + num(c.extraKm), 0))}</span>` : ''}
      </div>
      ${s.km.flightsMissing ? `<p class="muted small">${s.km.flightsMissing} voo(s) sem os dois aeroportos no mapa ficaram fora da conta de avião. Complete em Reservas.</p>` : ''}
      <p class="muted small">Só os km do carro alugado (trechos depois da retirada e antes da devolução, mais os km fora do roteiro) entram no combustível.</p>
    </section>

    ${scenariosHtml(t, s)}

    <section class="card">
      <h2>Por categoria</h2>
      <table class="cmp-table">
        <thead><tr><th></th><th>Previsto</th><th>Gasto</th></tr></thead>
        ${groups.map(([g, title, note]) => {
          const rows = s.rows.filter((r) => r[4] === g);
          if (!rows.length) return '';
          const tp = rows.reduce((a, r) => a + r[2], 0);
          return `
          <tbody>
            <tr class="group-row"><th>${title}</th><th>${money(tp, c)}</th><th></th></tr>
            ${rows.map(rowHtml).join('')}
            ${note ? `<tr class="note-row"><td colspan="3">${note}</td></tr>` : ''}
          </tbody>`;
        }).join('')}
      </table>
    </section>

    <section class="card">
      <h2>Por dia</h2>
      <div class="table-wrap">
        <table class="days-table">
          <thead><tr><th>Dia</th><th>Previsto</th><th>Gasto</th><th>Diferença</th><th>Km por terra</th></tr></thead>
          <tbody>
            ${s.days.map((d, i) => {
              const g = sumAmount(spentOn(t, d.date));
              const diff = d.total - g;
              const started = d.date <= today || g > 0;
              const st = t.dayStats?.[i];
              const parts = [
                d.food ? `🍽️ ${money(d.food, c)}` : '', d.tours ? `🎟️ ${money(d.tours, c)}` : '', d.legs ? `⛴️ ${money(d.legs, c)}` : '',
                d.transport ? `🚇 ${money(d.transport, c)}` : '', d.fuel ? `⛽ ${money(d.fuel, c)}` : '', d.parking ? `🅿️ ${money(d.parking, c)}` : '',
              ].filter(Boolean).join(' ');
              return `
              <tr>
                <td><span class="dot" style="--c:${dayColor(i)}"></span>${i + 1} · ${fmtDate(d.date)}${d.car ? ' 🚗' : ''}${parts ? `<div class="muted tiny">${parts}</div>` : ''}</td>
                <td>${money(d.total, c)}</td>
                <td>${g ? money(g, c) : '—'}</td>
                <td class="${started && diff < 0 ? 'error' : started && g ? 'ok' : 'muted'}">${started && g ? `${diff < 0 ? '−' : '+'}${money(Math.abs(diff), c)}` : '—'}</td>
                <td>${st ? `${km(st.distance)}${st.source === 'estimate' ? '*' : ''}${Object.entries(dayKm(st)).filter(([, v]) => v > 0.05).length > 1 ? `<div class="muted tiny">${Object.entries(dayKm(st)).filter(([, v]) => v > 0.05).map(([c, v]) => `${LEG_CATS[c]?.icon} ${km(v * 1000)}`).join(' ')}</div>` : ''}` : '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <p class="muted small">O previsto do dia soma alimentação, passeios e transporte (ou combustível e estacionamento nos dias com carro). Os km fora do roteiro e os pedágios entram só no total do carro, acima.${ui.features.routes ? '' : ' * = distância estimada em linha reta.'}</p>
    </section>`;
}

// ---------------------------------------------------------------- cenários
function scenariosHtml(t, cur) {
  t.scenarios ??= [];
  ensurePackages(t);
  const groups = t.packages.length - 1 + new Set(t.places.filter((x) => x.group).map((x) => x.group)).size;
  const now = currentChoices(t);
  const c = t.currency;
  // composição: só categorias com valor
  const parts = (sum) => sum.rows.filter((r) => ['voos', 'hospedagem', 'carro', 'passeios', 'comida'].includes(r[0]) && r[2] > 0)
    .map((r) => `<span>${r[1].split(' ')[0]} ${money(r[2], c)}</span>`).join('');
  const pkgName = (ch) => t.packages?.find((p) => p.id === ch?.packageId)?.name;
  const card = ({ name, sum, diff, using, id, choices }) => `
    <div class="scn ${using ? 'scn-using' : ''}">
      <div class="scn-head">
        <b>${h(name)}</b>${using ? '<span class="tag">em uso</span>' : ''}
        <span class="scn-total">${money(sum.planned, c)}</span>
      </div>
      ${pkgName(choices) && t.packages.length > 1 ? `<div class="small">🎫 ${h(pkgName(choices))}</div>` : ''}
      <div class="scn-parts">${parts(sum)}</div>
      ${id ? `
      <div class="scn-foot">
        <span class="small ${diff > 0 ? 'error' : diff < 0 ? 'ok' : 'muted'}">${diff ? `${diff > 0 ? '+' : '−'}${money(Math.abs(diff), c)} em relação às escolhas atuais` : 'Igual às escolhas atuais'}</span>
        <span class="row push-right">
          ${using ? '' : `<button class="btn small primary" data-action="scn-apply" data-id="${id}">Aplicar</button>`}
          <button class="icon small-icon danger" data-action="scn-del" data-id="${id}" aria-label="Excluir cenário ${h(name)}" title="Excluir cenário">✕</button>
        </span>
      </div>` : ''}
    </div>`;
  return `
    <section class="card scenarios">
      <div class="section-head"><h2>Cenários</h2><button class="btn small" data-action="scn-save">＋ Salvar escolhas atuais</button></div>
      <p class="muted small">Um cenário guarda o pacote de reservas vigente, os passeios escolhidos entre as alternativas e os restaurantes escolhidos. ${groups ? '' : 'Crie pacotes em Reservas ou alternativas de passeio (⇄) no Roteiro para ter o que comparar.'}</p>
      ${t.scenarios.length ? `
      <div class="scn-list">
        ${t.scenarios.some((sc) => sameChoices(sc.choices, now)) ? '' : card({ name: 'Escolhas atuais (não salvas)', sum: cur, using: true, choices: now })}
        ${t.scenarios.map((sc) => {
          const sim = simulate(t, sc.choices);
          return card({ name: sc.name, sum: sim, diff: sim.planned - cur.planned, using: sameChoices(sc.choices, now), id: sc.id, choices: sc.choices });
        }).join('')}
      </div>
      <p class="muted small">Os km e o combustível dos cenários usam as rotas já calculadas; ao aplicar um cenário, as rotas são refeitas.</p>` : ''}
    </section>`;
}

// ---------------------------------------------------------------- mapa
// Estilo de cada tipo de trecho: avião tracejado escuro, carro contínuo, traslado tracejado, a pé pontilhado.
function lineStyle(cat, color, estimate) {
  const base = { color, opacity: estimate ? 0.55 : 0.9 };
  switch (cat) {
    case 'air': return { ...base, color: '#0d3b4f', weight: 2.5, dash: '2 9', opacity: 0.9 };
    case 'rental': case 'drive': return { ...base, weight: 5, dash: estimate ? '10 8' : null };
    case 'transfer': return { ...base, weight: 4, dash: '10 8' };
    case 'bike': return { ...base, weight: 4, dash: '6 7' };
    case 'boat': return { ...base, color: '#1e88e5', weight: 4, dash: '14 6 3 6', opacity: 0.95 };
    default: return { ...base, weight: 4, dash: '1 8' };
  }
}
const LAYERS = [
  ['air', '✈️', 'Avião'],
  ['car', '🚗', 'Carro'],
  ['foot', '🚶', 'A pé/bike'],
];
function renderLayerToggles() {
  const el = document.getElementById('map-layers');
  if (!el) return;
  const t = trip();
  const hasBoat = t && (t.places.some((p) => p.arriveBy === 'boat' || p.attractions?.some((a) => a.by === 'boat')) || Object.values(t.legBy || {}).includes('boat'));
  el.innerHTML = [...LAYERS, ...(hasBoat ? [['boat', '⛵', 'Barco']] : [])].map(([k, icon, label]) => `
    <button class="layer ${ui.layers[k] !== false ? 'on' : ''}" data-action="layer" data-layer="${k}" aria-pressed="${ui.layers[k] !== false}" title="${ui.layers[k] !== false ? 'Ocultar' : 'Mostrar'} rotas: ${label}">
      <span aria-hidden="true">${icon}</span>${label}</button>`).join('');
}

function updateMap() {
  const t = trip();
  if (!t) return;
  renderLayerToggles();
  const markers = [];
  const lines = [];
  const days = tripDays(t);
  let fitKey = `${t.id}|${ui.tab}|${ui.day}`;
  const show = (cat) => ui.layers[(LEG_CATS[cat] || LEG_CATS.foot).group] !== false;

  const placePopup = (p, extra = '') => `<b>${h(p.name)}</b><br><span class="muted">${placeMeta(p)}</span>${extra}`;
  const addAnchor = (a, popup, nofit = false) => {
    if (a && hasPos(a) && !markers.some((m) => Math.abs(m.lat - a.lat) < 1e-5 && Math.abs(m.lng - a.lng) < 1e-5)) {
      markers.push({ lat: a.lat, lng: a.lng, label: a.icon || '🏨', color: '#0d3b4f', cls: 'stay', z: 500, nofit, popup: popup || `<b>${h(a.name)}</b>` });
    }
  };
  // linhas de um dia: rota calculada por trecho, ou linha reta enquanto calcula
  const kmLabels = (rf) => {
    // só na visão de um dia: na visão geral os rótulos se amontoam
    if (!ui.kmMode || !rf.route || ui.day === 'all' || ui.tab !== 'roteiro') return;
    rf.route.legs.forEach((leg, k) => {
      if (!leg || leg.distance < 50 || !show(leg.cat)) return;
      const [a, b] = [rf.points[k], rf.points[k + 1]];
      markers.push({ lat: (a[0] + b[0]) / 2, lng: (a[1] + b[1]) / 2, label: km(leg.distance), cls: 'km-label', color: '#0d3b4f', nofit: true, z: 1200, size: [72, 24] });
    });
  };
  const dayLines = (i) => {
    const rf = routeFor(t, i);
    kmLabels(rf);
    if (rf.route) {
      for (const l of rf.route.lines) if (show(l.cat)) lines.push({ points: l.points, ...lineStyle(l.cat, dayColor(i), l.estimate) });
    } else {
      rf.legs.forEach((l, k) => show(l.cat) && lines.push({ points: [rf.points[k], rf.points[k + 1]], ...lineStyle(l.cat, dayColor(i), true) }));
    }
    return rf;
  };
  // voos: arco entre os aeroportos (os aeroportos distantes não entram no enquadramento)
  const flightLines = (list) => {
    if (!ui.layers.air) return;
    for (const f of list) {
      const { from, to } = flightEnds(f);
      if (!from || !to) continue;
      lines.push({ points: greatCircle(from, to), ...lineStyle('air') });
      addAnchor({ ...from, icon: '✈️', name: `Aeroporto ${f.from}` }, `<b>Aeroporto ${h(f.from)}</b><br>Voo para ${h(f.to)} · ${kmFmt(flightKm(f))}`, true);
      addAnchor({ ...to, icon: '✈️', name: `Aeroporto ${f.to}` }, `<b>Aeroporto ${h(f.to)}</b><br>Voo de ${h(f.from)} · ${kmFmt(flightKm(f))}`, true);
    }
  };

  const dp = ui.tab === 'roteiro' && (ui.detail || (ui.pick?.kind === 'attr' && ui.pick.id.split(':')[0]));
  const detailPlace = dp && t.places.find((x) => x.id === dp);
  if (detailPlace) {
    // Detalhes do passeio (ou marcando uma atração): só o passeio, as atrações e o trajeto entre elas
    const p = detailPlace;
    const tour = attrTour(p);
    fitKey += `|detail|${p.id}|${tour.stops.length}`;
    if (hasPos(p)) markers.push({ lat: p.lat, lng: p.lng, label: catIcon(p.category), color: '#0d3b4f', cls: 'stay', z: 900, popup: placePopup(p, '<br>Entrada do passeio') });
    tour.stops.forEach((a, k) => markers.push({ lat: a.lat, lng: a.lng, label: k + 1, color: a.interest ? '#e0a024' : '#128c8c', z: 1000, popup: `<b>${h(a.name)}</b>${a.interest ? ' ★' : ''}` }));
    // atrações localizadas fora do trajeto (ex.: não marcadas com ⭐): pontos pequenos
    (p.attractions || []).filter((a) => hasPos(a) && !tour.stops.includes(a)).forEach((a) => markers.push({ lat: a.lat, lng: a.lng, label: '', color: '#6b7280', cls: 'small', nofit: true, popup: `<b>${h(a.name)}</b><br>fora do trajeto` }));
    if (tour.route) for (const l of tour.route.lines) lines.push({ points: l.points, ...lineStyle(l.cat, '#128c8c', l.estimate) });
    else tour.cats.forEach((cat, k) => lines.push({ points: [tour.points[k], tour.points[k + 1]], ...lineStyle(cat, '#128c8c', true) }));
  } else if (ui.tab === 'resumo' && ui.resTab !== 'custos') {
    // Resumo → Passeios / Restaurantes: só esses lugares, numerados como na lista, sem rotas
    fitKey += `|${ui.resTab}`;
    chosenPlaces(t, ui.resTab).forEach(({ p, i }, k) => {
      if (hasPos(p)) markers.push({ lat: p.lat, lng: p.lng, label: k + 1, color: dayColor(i), z: 1000, cls: ui.resTab === 'restaurantes' ? 'food' : '', popup: placePopup(p, `<br>Dia ${i + 1}${p.time ? ` · ${h(p.time)}` : ''}`) });
    });
  } else if ((ui.tab === 'roteiro' && ui.day !== 'all') || (ui.tab === 'hoje' && ui.hojeDay != null)) {
    const i = ui.tab === 'hoje' ? ui.hojeDay : ui.day;
    const date = days[i];
    let n = 0;
    const rf = dayLines(i);
    rf.items.forEach((it) => {
      if (it.kind === 'place') {
        const k = n++;
        if (hasPos(it)) markers.push({ lat: it.lat, lng: it.lng, label: k + 1, color: dayColor(i), z: 1000, popup: placePopup(it, it.time ? `<br>🕒 ${h(it.time)}` : '') });
      } else addAnchor(it);
    });
    flightLines(flightsOn(t, date));
  } else {
    days.forEach((_, i) => {
      dayPlaces(t, i).forEach((p, k) => hasPos(p) && markers.push({ lat: p.lat, lng: p.lng, label: k + 1, color: dayColor(i), popup: placePopup(p, `<br>Dia ${i + 1}${p.time ? ` · ${h(p.time)}` : ''}`) }));
      const rf = dayLines(i);
      [rf.start, rf.pickup, rf.ret, rf.end].forEach((a) => addAnchor(a));
    });
    t.places.filter((p) => isActive(p) && !p.disabled && (p.day == null || p.day >= days.length)).forEach((p) => hasPos(p) && markers.push({ lat: p.lat, lng: p.lng, label: '•', color: dayColor(null), cls: 'small', popup: placePopup(p, '<br>Ainda sem dia') }));
    for (const s of act(t.stays)) addAnchor({ ...s, icon: '🏨' }, `<b>${h(s.name)}</b>${s.checkin ? `<br>${fmtDate(s.checkin)} → ${fmtDate(s.checkout)}` : ''}`);
    if (isMulti(t)) {
      for (const d of tripDests(t)) {
        const hasStay = act(t.stays).some((s) => hasPos(s) && s.checkin && s.checkin >= d.from && s.checkin < (d.to || d.from));
        if (hasPos(d) && !hasStay) addAnchor({ lat: d.lat, lng: d.lng, icon: '📍', name: placeName(d.name) }, `<b>${h(placeName(d.name))}</b><br>${fmtDate(d.from)} → ${fmtDate(d.to)}`);
      }
    }
    flightLines(act(t.flights));
  }

  // formulário de novo lugar: resultados da busca e posição escolhida
  if (ui.tab === 'roteiro' && ui.np.open) {
    ui.np.results.forEach((r, k) => markers.push({
      lat: r.lat, lng: r.lng, label: k + 1, color: '#128C8C', cls: 'result', z: 1500,
      popup: `<b>${h(r.name)}</b><br><span class="muted">${h(r.address)}</span><br><button class="btn small" data-action="np-use" data-k="${k}">Usar este</button>`,
    }));
    if (hasPos(ui.np)) markers.push({ lat: ui.np.lat, lng: ui.np.lng, label: '＋', color: '#F2B33D', z: 2000, popup: 'Novo lugar' });
    fitKey += `|np${ui.np.results.length}|${ui.np.lat}`;
  } else {
    fitKey += `|${markers.filter((m) => !m.nofit).length}`; // reenquadra quando um ponto novo aparece
  }
  const fit = fitKey !== ui.fitKey && !ui.pick;
  ui.fitKey = fitKey;
  drawMap({ markers, lines, center: t.center, fit });
}

// Encaixa um lugar no dia pela hora: antes do primeiro lugar com horário maior.
function placeByTime(t, p) {
  const list = dayPlaces(t, p.day).filter((x) => x !== p);
  let k = list.findIndex((x) => x.time && p.time && x.time > p.time);
  if (k < 0) k = list.length;
  list.splice(k, 0, p);
  list.forEach((x, n) => (x.order = n));
}

// ---------------------------------------------------------------- binding de campos
function setBound(t, path, el) {
  const type = el.dataset.type;
  const raw = el.value;
  const value = type === 'number' ? num(raw) : type === 'bool' ? !!raw : type === 'check' ? el.checked : raw;
  const [target, field] = path.split('.');
  const [kind, id] = target.split(':');
  if (kind === 'trip') {
    t[field] = value;
    if (field === 'destination') t.center = null;
    return;
  }
  if (kind === 'addon') {
    const [carId, addonId] = id.split('-');
    const a = t.cars.find((c) => c.id === carId)?.addons.find((x) => x.id === addonId);
    if (a) a[field] = value;
    return;
  }
  const obj = objOf(t, kind, id);
  if (!obj) return;
  if (kind === 'place' && field === 'day') {
    const d = raw === '' ? null : Number(raw);
    obj.day = d;
    obj.order = d == null ? 0 : Math.max(-1, ...dayPlaces(t, d).filter((p) => p.id !== obj.id).map((p) => p.order)) + 1;
    for (const x of groupOf(t.places, obj)) if (x !== obj) Object.assign(x, { day: obj.day, order: obj.order });
    return;
  }
  obj[field] = typeof value === 'string' && (field === 'from' || field === 'to') ? value.toUpperCase() : value;
  if (kind === 'place' && field === 'meal') obj.chosen = false;
  if (kind === 'place' && field === 'category' && value === 'comida' && obj.costPP == null) obj.costPP = 0;
  // endereço alterado: a posição antiga deixa de valer
  if (el.dataset.coords != null) setPos(obj, el.dataset.coords, null);
}

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset?.np && el.tagName !== 'SELECT') ui.np[el.dataset.np] = el.value;
  if (el.matches?.('[data-lib-search]')) {
    ui.libQuery = el.value;
    const pos = el.selectionStart;
    renderLibrary();
    const ni = document.querySelector('[data-lib-search]');
    ni?.focus(); ni?.setSelectionRange(pos, pos);
  }
  if (el.dataset?.lib && el.tagName !== 'SELECT') libSet(el);
});

document.addEventListener('toggle', (e) => {
  const pc = e.target.dataset?.packCat;
  if (pc) e.target.open ? ui.packClosed.delete(pc) : ui.packClosed.add(pc);
  const lc = e.target.dataset?.libCity;
  if (lc != null && !normText(ui.libQuery)) e.target.open ? ui.libClosed.delete(lc) : ui.libClosed.add(lc);
  const key = e.target.dataset?.openKey;
  if (key) e.target.open ? ui.open.add(key) : ui.open.delete(key);
}, true);

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.matches('[data-action="import"]')) return importBackup(el);
  if (el.dataset?.lib) { libSet(el); if (el.tagName === 'SELECT' || el.dataset.lib.endsWith('.city')) renderLibrary(); return; }
  if (el.dataset?.np) {
    ui.np[el.dataset.np] = el.dataset.np === 'day' ? (el.value === '' ? null : Number(el.value)) : el.value;
    if (['category', 'meal', 'day'].includes(el.dataset.np)) renderPanel();
    return;
  }
  const bind = el.dataset?.bind;
  const t = trip();
  if (!bind || !t) return;
  setBound(t, bind, el);
  save();
  if (el.hasAttribute('data-header')) renderHeader();
  if (el.hasAttribute('data-rerender') || el.dataset.coords != null) setTimeout(renderPanel, 0);
  else updateMap();
});

// ---------------------------------------------------------------- formulários
document.addEventListener('submit', async (e) => {
  const form = e.target;
  const kind = form.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(form));
  const t = trip();

  if (kind === 'login') {
    setPassword(fd.pw);
    app.dataset.view = '';
    return boot();
  }
  if (kind === 'new-trip') {
    if (fd.endDate < fd.startDate) return toast('A data final é anterior à inicial.', 'error');
    const { kind, ...fields } = fd;
    const nt = ensurePackages(newTrip({ ...fields, travelers: Math.max(1, num(fd.travelers)) }));
    if (kind === 'plan') nt.plan = true;
    store.data.trips.push(nt);
    save();
    location.hash = `#/t/${nt.id}/reservas`;
    locateDest(nt).then(() => ui.tripId === nt.id && updateMap()).catch(() => {});
    return;
  }
  if (kind === 'pack-add') {
    const text = (fd.text || '').trim();
    if (!text) return form.text.focus();
    ensureBags(t);
    const bag = t.bags.find((b) => b.id === form.dataset.bag) || t.bags[0];
    bag.custom.push({ key: `c-${uid()}`, text, cat: fd.cat || 'outros' });
    ui.packCat = fd.cat;
    ui.packClosed.delete(fd.cat);
    save();
    renderPanel();
    document.querySelector('.pack-add input[name=text]')?.focus();
    return;
  }
  if (kind === 'expense') {
    const amount = num(fd.amount);
    if (amount <= 0) {
      toast('Digite o valor do gasto.', 'warn');
      form.amount.focus();
      return;
    }
    const date = tripDays(t).includes(fd.date) ? fd.date : ui.expFormDay;
    const ex = { id: uid(), date, amount: Math.round(amount * 100) / 100, cat: ui.expCat, desc: (fd.desc || '').trim(), at: new Date().toISOString() };
    if (PAY_METHODS[ui.expPay]) ex.pay = ui.expPay;
    if (multiPeople(t)) {
      if (t.people.some((p) => p.id === ui.expPayer)) ex.payer = ui.expPayer;
      const sp = (ui.expSplit || []).filter((id) => t.people.some((p) => p.id === id));
      if (sp.length && sp.length < t.people.length) ex.split = sp;
    }
    t.expenses.push(ex);
    ui.expFormDay = date;
    save();
    renderPanel();
    const where = ui.expDay !== 'all' && date !== ui.expDay ? ` em ${dayLabel(t, date)}` : '';
    toast(`${EXP_CATS[ui.expCat][0]} ${money(amount, t.currency, true)} lançado${where}.`, 'ok', { label: 'Desfazer', fn: () => { t.expenses = t.expenses.filter((x) => x !== ex); save(); renderPanel(); } });
    document.querySelector('.exp-form .amount')?.focus();
    return;
  }
  if (kind === 'geo') {
    const q = (fd.q || '').trim();
    if (!q) return;
    ui.np.query = q;
    ui.np.searching = true;
    ui.np.error = '';
    renderPanel();
    try {
      const r = await withMapBusy('Procurando no mapa…', () => geocode(q, nearOf(t, ui.np.day)));
      ui.np.results = r.results;
      if (!r.results.length) ui.np.error = 'Nada encontrado. Tente outro nome ou marque no mapa.';
    } catch (err) {
      ui.np.results = [];
      ui.np.error = err.message;
    }
    ui.np.searching = false;
    renderPanel();
  }
});

// ---------------------------------------------------------------- cliques

// mala: marcar item (atualiza contadores sem redesenhar a tela toda)
document.addEventListener('change', (e) => {
  const key = e.target.dataset?.pack;
  const t = trip();
  if (key == null || !t) return;
  ensureBags(t);
  const pk = t.packing;
  if (e.target.checked) pk.done[key] = true; else delete pk.done[key];
  save();
  e.target.closest('li')?.classList.toggle('done', e.target.checked);
  const { pct, person } = packCounters(t);
  const grp = e.target.closest('details');
  if (grp) {
    const boxes = [...grp.querySelectorAll('input[data-pack]')];
    const d = boxes.filter((b) => b.checked).length;
    grp.querySelector('.pack-gcount').textContent = `${d}/${boxes.length}`;
    grp.classList.toggle('complete', d === boxes.length);
  }
  if (e.target.checked) {
    if (pct === 100) toast(t.people.length > 1 ? '🧳 Todas as malas prontas! Boa viagem.' : '🧳 Mala pronta! Boa viagem.', 'ok');
    else if (person.total && person.done === person.total) toast(`🧳 Malas de ${personName(t, ui.packPerson)} prontas!`, 'ok');
  }
});

// multidestino: nome e datas de cada destino
document.addEventListener('change', (e) => {
  const key = e.target.dataset?.dest;
  const t = trip();
  if (!key || !t?.dests) return;
  const [id, field] = key.split('.');
  const d = t.dests.find((x) => x.id === id);
  if (!d) return;
  const v = e.target.value.trim();
  if (field === 'name') {
    if (v === d.name) return;
    d.name = v;
    delete d.lat; delete d.lng;
    if (v) locateOneDest(t, d).catch(() => {});
  } else {
    d[field] = v;
    if (d.from && d.to && d.to < d.from) { [d.from, d.to] = [d.to, d.from]; toast('A saída era antes da chegada; inverti as datas.', 'warn'); }
  }
  syncDests(t);
  save();
  renderHeader();
  renderPanel();
  updateMap();
});

// planilha de gastos: edição direto na célula (sem redesenhar: só os totais)
document.addEventListener('change', (e) => {
  const el = e.target;
  const t = trip();
  if (!t) return;
  if (el.dataset?.personName) {
    const p = t.people?.find((x) => x.id === el.dataset.personName);
    const name = el.value.trim();
    if (p && name && name !== p.name) { p.name = name; save(); }
    else if (p && !name) el.value = p.name;
    return;
  }
  if (el.dataset?.sheet && el.dataset.sheet !== 'q') { ui.sheet[el.dataset.sheet] = el.value; return renderPanel(); }
  const cell = el.dataset?.cell;
  if (!cell) return;
  const [id, field] = cell.split('.');
  const ex = t.expenses.find((x) => x.id === id);
  if (!ex) return;
  const v = el.value;
  if (field === 'amount') {
    const n = num(v);
    if (v.trim() && !(n >= 0)) { el.value = dec(ex.amount); return toast('Valor inválido.', 'warn'); }
    ex.amount = Math.round(n * 100) / 100;
    el.value = ex.amount ? dec(ex.amount) : '';
    el.closest('tr')?.classList.toggle('zero', !ex.amount);
  } else if (field === 'desc') ex.desc = v.trim();
  else if (field === 'pay' || field === 'payer') { if (v) ex[field] = v; else delete ex[field]; el.classList.toggle('missing', field === 'payer' && !v); }
  else if (field === 'cat') { ex.cat = v; const d = el.closest('tr')?.querySelector('.c-desc input'); if (d) d.placeholder = EXP_CATS[v][1]; }
  else if (field === 'date') ex.date = v;
  save();
  sheetTotals(t);
});
document.addEventListener('input', (e) => {
  if (e.target.dataset?.sheet !== 'q') return;
  ui.sheet.q = e.target.value;
  clearTimeout(ui.sheetQT);
  ui.sheetQT = setTimeout(() => {
    const pos = e.target.selectionStart;
    renderPanel();
    const ni = document.querySelector('[data-sheet="q"]');
    ni?.focus(); ni?.setSelectionRange(pos, pos);
  }, 250);
});
// Enter na planilha: grava e desce para a mesma coluna da linha de baixo
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (e.key !== 'Enter' || !el.dataset?.cell || el.tagName !== 'INPUT') return;
  e.preventDefault();
  const field = el.dataset.cell.split('.')[1];
  const tr = el.closest('tr')?.nextElementSibling;
  el.blur();
  const next = tr?.querySelector(`[data-cell$=".${field}"]`);
  if (next) { next.focus(); next.select?.(); }
});

// como chegar a um ponto (trecho escolhido à mão)
document.addEventListener('change', (e) => {
  const owner = e.target.dataset?.legOwner;
  if (!owner) return;
  const t = trip();
  const p = t?.places.find((x) => x.id === owner);
  const v = e.target.value;
  if (p) { if (v) p.arriveBy = v; else delete p.arriveBy; }
  else {
    t.legBy ||= {};
    const key = `${e.target.dataset.legDate}:${owner}`;
    if (v) t.legBy[key] = v; else delete t.legBy[key];
  }
  save();
  renderPanel();
});
// checklist de atrações: marcar como visitada e lembrar se está aberto
document.addEventListener('change', (e) => {
  const key = e.target.dataset?.attrDone;
  if (!key) return;
  const [pid, aid] = key.split(':');
  const p = trip()?.places.find((x) => x.id === pid);
  const a = p?.attractions?.find((x) => x.id === aid);
  if (!a) return;
  a.done = e.target.checked;
  e.target.closest('li').classList.toggle('done', a.done);
  const st = attractionTotals(p);
  const c = e.target.closest('details')?.querySelector('.attr-count');
  if (c) c.textContent = `${st.done}/${st.fav}`;
  save();
});
document.addEventListener('toggle', (e) => {
  if (e.target.matches?.('[data-off-list]')) ui.offOpen = e.target.open;
  const id = e.target.dataset?.attrPlace;
  if (id) e.target.open ? ui.attrOpen.add(id) : ui.attrOpen.delete(id);
}, true);

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'INPUT') return;
  const action = el.dataset.action;
  const t = trip();

  switch (action) {
    case 'logout':
      if (!await confirmDialog({ title: 'Sair do app?', message: 'Você vai precisar da senha para entrar de novo neste aparelho.', confirmLabel: 'Sair' })) return;
      setPassword('');
      return renderLogin();
    case 'layer':
      ui.layers[el.dataset.layer] = ui.layers[el.dataset.layer] === false; // sem valor = ligado
      saveLayers();
      return updateMap();
    case 'export':
      return exportBackup();
    case 'day':
      ui.detail = null;
      ui.day = el.dataset.day === 'all' ? 'all' : Number(el.dataset.day);
      if (ui.np.open && ui.np.day == null && ui.day !== 'all') ui.np.day = ui.day;
      renderPanel();
      document.getElementById('panel')?.scrollTo?.({ top: 0 });
      return;
    case 'move': {
      const ps = dayPlaces(t, ui.day);
      const k = ps.findIndex((p) => p.id === el.dataset.id);
      const j = k + Number(el.dataset.dir);
      if (k < 0 || j < 0 || j >= ps.length) return;
      [ps[k], ps[j]] = [ps[j], ps[k]];
      ps.forEach((p, n) => (p.order = n));
      save();
      return renderPanel();
    }
    case 'sort-time': {
      const ps = dayPlaces(t, ui.day);
      ps.sort((a, b) => (a.time || '99').localeCompare(b.time || '99')).forEach((p, n) => (p.order = n));
      save();
      return renderPanel();
    }
    case 'lib-pick':
      return libPickerDialog(t, Number(el.dataset.day), el.dataset.meal);
    case 'lib-save': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (!p) return;
      const pc = cityOfTrip(t, tripDays(t)[p.day]);
      const { created } = libUpsert(lib(), p, pc);
      save();
      toast(created ? `"${p.name}" salvo em Meus restaurantes (${pc || 'sem cidade'}).` : `"${p.name}" atualizado em Meus restaurantes.`, 'ok');
      return renderPanel();
    }
    case 'lib-new':
      ui.libNew = { city: ui.libLastCity || '' };
      renderLibrary();
      document.querySelector('[data-lib="new.name"]')?.focus();
      return;
    case 'lib-new-cancel':
      ui.libNew = null;
      return renderLibrary();
    case 'lib-new-save': {
      const d = ui.libNew;
      if (!d?.name?.trim()) { toast('Dê um nome ao restaurante.', 'warn'); document.querySelector('[data-lib="new.name"]')?.focus(); return; }
      if (libFind(lib(), d.name, d.city)) { toast(`"${d.name}" já está em ${d.city || 'sem cidade'}.`, 'warn'); return; }
      const item = libFromPlace(d, d.city);
      lib().push(item);
      ui.libLastCity = d.city || '';
      ui.libNew = null;
      save();
      toast(`"${item.name}" salvo.`, 'ok');
      return renderLibrary();
    }
    case 'lib-edit':
      ui.libEdit = ui.libEdit === el.dataset.id ? null : el.dataset.id;
      return renderLibrary();
    case 'lib-del': {
      const r = lib().find((x) => x.id === el.dataset.id);
      if (!r) return;
      const uses = libUses(r);
      if (!await confirmDialog({ title: `Excluir "${r.name}"?`, message: `Sai do repositório.${uses ? ` As ${uses} viage${uses > 1 ? 'ns' : 'm'} que já usam este restaurante continuam com a cópia delas.` : ''}`, confirmLabel: 'Excluir', danger: true })) return;
      store.data.library = lib().filter((x) => x !== r);
      ui.libEdit = null;
      save();
      return renderLibrary();
    }
    case 'lib-geo': {
      const id = el.dataset.id;
      const r = id === 'new' ? ui.libNew : lib().find((x) => x.id === id);
      const box = document.querySelector(`[data-lib-geo="${id}"]`);
      if (!r || !box) return;
      const query = [r.address || r.name, r.city].filter(Boolean).join(', ');
      if (!query.trim()) { toast('Preencha o nome ou o endereço.', 'warn'); return; }
      box.innerHTML = '<span class="muted small"><span class="spin-sm"></span> Procurando…</span>';
      try {
        let res = await geocode(query);
        if (!res.results.length && r.address) res = await geocode([r.name, r.city].filter(Boolean).join(', '));
        ui.libGeo = { id, results: res.results };
        box.innerHTML = res.results.length
          ? res.results.slice(0, 5).map((x, k) => `<button class="geo-result" data-action="lib-geo-use" data-id="${id}" data-k="${k}"><span class="grow"><b>${h(x.name)}</b><span class="muted small">${h(x.address || '')}</span></span></button>`).join('')
          : '<span class="muted small">Nada encontrado. Tente o endereço completo.</span>';
      } catch (err) {
        box.innerHTML = `<span class="error small">${h(err.message)}</span>`;
      }
      return;
    }
    case 'lib-geo-use': {
      const id = el.dataset.id;
      const r = id === 'new' ? ui.libNew : lib().find((x) => x.id === id);
      const x = ui.libGeo?.id === id ? ui.libGeo.results[Number(el.dataset.k)] : null;
      if (!r || !x) return;
      r.lat = x.lat; r.lng = x.lng;
      if (!r.address) r.address = x.address || x.name;
      ui.libGeo = null;
      if (id !== 'new') save();
      return renderLibrary();
    }
    case 'lib-import': {
      const trips = store.data.trips.filter((tr) => tr.places.some((p) => p.category === 'comida'));
      const choice = await choiceDialog({
        title: 'Importar restaurantes',
        message: 'Todos os restaurantes da viagem (escolhidos e opções) entram no repositório, na cidade do destino de cada dia. Os que já existem são atualizados.',
        choices: trips.map((tr) => ({ value: tr.id, label: tr.name || tr.destination, hint: `${tr.places.filter((p) => p.category === 'comida').length} restaurantes · ${isMulti(tr) ? destTitle(tr) : cityOfTrip(tr) || 'sem cidade'}` })),
      });
      const tr = trips.find((x) => x.id === choice);
      if (!tr) return;
      let created = 0, updated = 0;
      for (const p of tr.places.filter((x) => x.category === 'comida' && x.name?.trim())) {
        libUpsert(lib(), p, cityOfTrip(tr, tripDays(tr)[p.day])).created ? created++ : updated++;
      }
      save();
      toast(`${created} novo${created === 1 ? '' : 's'}${updated ? ` · ${updated} atualizado${updated === 1 ? '' : 's'}` : ''} em ${isMulti(tr) ? destTitle(tr) : cityOfTrip(tr) || 'sem cidade'}.`, 'ok');
      return renderLibrary();
    }
    case 'hoje-day':
      ui.hojeDay = Number(el.dataset.i);
      return renderPanel();
    case 'hoje-gasto':
      ui.expView = 'lancar';
      ui.expDay = el.dataset.date;
      return; // o link segue para a aba Gastos
    case 'exp-view':
      ui.expView = el.dataset.view;
      savePref('roteiro:expView', ui.expView);
      purgeEmptyRows(t, 'gastos');
      if (ui.tab !== 'gastos') return; // link do Hoje: segue para Gastos
      renderPanel();
      return scrollTopAll();
    case 'exp-payer':
      ui.expPayer = ui.expPayer === el.dataset.id ? '' : el.dataset.id;
      savePref('roteiro:expPayer', ui.expPayer);
      return renderExpPeople(t);
    case 'exp-split':
      ui.expSplit = toggleSplit(t, ui.expSplit, el.dataset.id);
      return renderExpPeople(t);
    case 'payer-bulk': {
      const list = t.expenses.filter((e) => num(e.amount) && !hasPayer(t, e));
      const id = await choiceDialog({
        title: 'Quem pagou estes gastos?',
        message: `${list.length} gasto${list.length > 1 ? 's' : ''} sem quem pagou (${money(sumAmount(list), t.currency, true)}). Dá para ajustar um a um depois, na Planilha.`,
        choices: t.people.map((p) => ({ value: p.id, label: `💳 ${p.name}` })),
      });
      if (!id) return;
      list.forEach((e) => { e.payer = id; });
      save();
      toast(`${list.length} gasto${list.length > 1 ? 's' : ''} marcado${list.length > 1 ? 's' : ''} como pago${list.length > 1 ? 's' : ''} por ${personName(t, id)}.`, 'ok', { label: 'Desfazer', fn: () => { list.forEach((e) => delete e.payer); save(); renderPanel(); } });
      return renderPanel();
    }
    case 'sheet-sort': {
      const k = el.dataset.key;
      ui.sheet.sort = ui.sheet.sort === k ? `-${k}` : k;
      return renderPanel();
    }
    case 'sheet-clear':
      ui.sheet = { ...ui.sheet, day: 'all', cat: '', pay: '', payer: '', q: '' };
      return renderPanel();
    case 'sheet-add': {
      const days = tripDays(t);
      const f = ui.sheet;
      const date = f.day !== 'all' ? f.day : days.includes(localToday()) ? localToday() : days[0] || localToday();
      const ex = { id: uid(), date, amount: 0, cat: f.cat && f.cat in EXP_CATS ? f.cat : 'outros', desc: '', at: new Date().toISOString() };
      if (PAY_METHODS[f.pay]) ex.pay = f.pay;
      if (multiPeople(t)) { const py = t.people.some((p) => p.id === f.payer) ? f.payer : t.people.some((p) => p.id === ui.expPayer) ? ui.expPayer : ''; if (py) ex.payer = py; }
      t.expenses.push(ex);
      ui.sheetNew.add(ex.id);
      ui.sheet.sort = 'date';
      save();
      renderPanel();
      document.querySelector(`[data-cell="${ex.id}.desc"]`)?.focus();
      return;
    }
    case 'sheet-del': {
      const ex = t.expenses.find((x) => x.id === el.dataset.id);
      if (ex) deleteExpense(t, ex);
      return;
    }
    case 'sheet-split': {
      const ex = t.expenses.find((x) => x.id === el.dataset.id);
      if (!ex) return;
      const picked = await splitDialog(t, ex);
      if (picked === undefined) return;
      if (picked) ex.split = picked; else delete ex.split;
      save();
      return renderPanel();
    }
    case 'sheet-csv': {
      const rows = sheetRows(t).filter((e) => num(e.amount));
      if (!rows.length) return toast('Nenhum gasto para exportar.', 'warn');
      const blob = new Blob([expensesCsv(t, rows)], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `gastos-${normText(t.name || t.destination || 'viagem').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'viagem'}.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return toast(`Planilha com ${rows.length} gasto${rows.length > 1 ? 's' : ''} baixada.`, 'ok');
    }
    case 'person-add': {
      const name = await promptDialog({ title: 'Nova pessoa', label: 'Nome', value: '', confirmLabel: 'Adicionar' });
      if (name == null) return;
      const p = addPerson(t, name);
      ensureBags(t);
      if (ui.tab === 'malas') ui.packPerson = p.id;
      save();
      toast(`${p.name} entrou na viagem (${t.people.length} pessoas).`, 'ok');
      return renderPanel();
    }
    case 'person-rename': {
      const p = t.people.find((x) => x.id === el.dataset.id);
      if (!p) return;
      const name = await promptDialog({ title: 'Nome da pessoa', label: 'Nome', value: p.name });
      if (!name?.trim()) return;
      p.name = name.trim();
      save();
      return renderPanel();
    }
    case 'person-del': {
      const p = t.people.find((x) => x.id === el.dataset.id);
      if (!p) return;
      const paid = t.expenses.filter((e) => e.payer === p.id).length;
      if (!await confirmDialog({ title: `Tirar ${p.name} da viagem?`, message: `As malas de ${p.name} serão apagadas${paid ? ` e ${paid} gasto${paid > 1 ? 's' : ''} que ${p.name} pagou ficarão sem quem pagou` : ''}. Os gastos continuam na viagem.`, confirmLabel: 'Tirar', danger: true })) return;
      removePerson(t, p.id);
      save();
      return renderPanel();
    }
    case 'pack-person':
      ui.packPerson = el.dataset.id;
      return renderPanel();
    case 'pack-bag':
      ui.packBag[ui.packPerson] = el.dataset.id;
      return renderPanel();
    case 'bag-add': {
      const type = await choiceDialog({
        title: 'Que mala?',
        message: 'Os itens se dividem sozinhos entre as malas da pessoa; dá para trocar qualquer item de mala depois.',
        choices: Object.entries(BAG_TYPES).map(([k, [icon, label]]) => ({ value: k, label: `${icon} ${label}`, hint: { mao: 'Documentos, eletrônicos e remédios vêm para cá.', despachada: 'Roupas, higiene e o resto.', mochila: 'Acessórios do dia a dia; também recebe documentos se não houver mala de mão.', outra: 'Começa vazia: só os itens que você puser.' }[k] })),
      });
      if (!type) return;
      const b = addBag(t, el.dataset.person, type);
      ui.packBag[el.dataset.person] = b.id;
      save();
      return renderPanel();
    }
    case 'bag-edit': {
      const b = t.bags.find((x) => x.id === el.dataset.id);
      if (!b) return;
      const name = await promptDialog({ title: 'Nome da mala', label: `${bagIcon(b)} ${BAG_TYPES[b.type]?.[1] || ''}`, value: bagLabel(b) });
      if (!name?.trim()) return;
      b.name = name.trim();
      save();
      return renderPanel();
    }
    case 'bag-del': {
      const b = t.bags.find((x) => x.id === el.dataset.id);
      if (!b || !await confirmDialog({ title: `Excluir ${bagLabel(b)}?`, message: 'Os itens dela passam para as outras malas da pessoa; os que já estavam marcados continuam marcados.', confirmLabel: 'Excluir', danger: true })) return;
      removeBag(t, b.id);
      save();
      return renderPanel();
    }
    case 'pack-move': {
      const others = bagsOf(t, ui.packPerson).filter((b) => b.id !== ui.packBag[ui.packPerson]);
      const to = others.length === 1 ? others[0].id : await choiceDialog({ title: 'Levar para qual mala?', choices: others.map((b) => ({ value: b.id, label: `${bagIcon(b)} ${bagLabel(b)}` })) });
      if (!to) return;
      moveItem(t, ui.packPerson, el.dataset.key, to);
      save();
      toast(`Item levado para ${bagLabel(t.bags.find((b) => b.id === to))}.`, 'ok');
      return renderPanel();
    }
    case 'pack-type': {
      const pk = ensurePacking(t);
      const k = el.dataset.type;
      pk.types = pk.types.includes(k) ? pk.types.filter((x) => x !== k) : [...pk.types, k];
      save();
      return renderPanel();
    }
    case 'pack-hide': {
      ensureBags(t);
      const pk = t.packing;
      const pid = ui.packPerson;
      const k = el.dataset.key;
      const own = bagsOf(t, pid).find((b) => b.custom.some((c) => c.key === k));
      if (own) own.custom = own.custom.filter((c) => c.key !== k);
      else pk.hidden[`${pid}:${k}`] = true;
      delete pk.done[`${pid}:${k}`];
      save();
      return renderPanel();
    }
    case 'pack-unhide': {
      const pk = t.packing;
      for (const k of Object.keys(pk.hidden)) if (k.startsWith(`${ui.packPerson}:`)) delete pk.hidden[k];
      save();
      return renderPanel();
    }
    case 'pack-reset': {
      const name = personName(t, ui.packPerson);
      if (!await confirmDialog({ title: `Desmarcar os itens de ${name}?`, message: 'Útil para conferir a mala na volta. As malas e os itens continuam iguais.', confirmLabel: 'Desmarcar' })) return;
      const pk = t.packing;
      for (const k of Object.keys(pk.done)) if (k.startsWith(`${ui.packPerson}:`)) delete pk.done[k];
      save();
      return renderPanel();
    }
    case 'wx-toggle':
      ui.wxOpen = !ui.wxOpen;
      savePref('roteiro:wxHourly', ui.wxOpen ? '1' : '0');
      return renderPanel();
    case 'detail-open':
      ui.detail = el.dataset.id;
      ui.detailAll = false;
      renderPanel();
      document.getElementById('panel')?.scrollTo?.(0, 0);
      if (window.innerWidth < 900) window.scrollTo(0, 0);
      return;
    case 'detail-close':
      ui.detail = null;
      return renderPanel();
    case 'detail-all':
      ui.detailAll = el.dataset.all === '1';
      return renderPanel();
    case 'attr-calc': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      ui.forceAttr = true;
      if (p) ensureAttrRoute(t, p);
      return;
    }
    case 'place-disable':
    case 'place-enable': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (!p) return;
      if (action === 'place-disable') p.disabled = true; else delete p.disabled;
      save();
      toast(action === 'place-disable' ? `"${p.name}" desativado. Ele fica guardado no fim do dia.` : `"${p.name}" voltou para o roteiro.`, 'ok');
      if (ui.detail === p.id) ui.detail = null;
      return renderPanel();
    }
    case 'today-done': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (!p) return;
      p.done = !p.done;
      if (!p.done) delete p.done;
      save();
      if (p.done) toast(`✓ ${p.name}`, 'ok');
      return renderPanel();
    }
    case 'res-tab':
      ui.resTab = el.dataset.tab;
      savePref('roteiro:resTab', ui.resTab);
      renderPanel();
      return scrollTopAll();
    case 'go-day':
      ui.day = Number(el.dataset.day);
      location.hash = `#/t/${t.id}/roteiro`;
      return;
    case 'attr-open': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (p) attractionsDialog(t, p);
      return;
    }
    case 'remove-place': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (p && await confirmDialog({ title: `Remover "${p.name}"?`, message: 'O lugar sai do roteiro e do mapa.', confirmLabel: 'Remover', danger: true })) {
        t.places = t.places.filter((x) => x !== p);
        fixGroup(t.places, p.group);
        save();
        if (document.getElementById('place-dialog')?.dataset.id === p.id) document.getElementById('place-dialog').close();
        renderPanel();
      }
      return;
    }
    case 'calc-routes':
      // não apaga o cache salvo: consulta só o que falta e refaz o que era estimativa
      return withBusy('routes', async () => {
        forgetEstimates();
        for (const [k, r] of ui.routes) if (r.source === 'estimate') ui.routes.delete(k);
        shownNotes.clear();
        for (let i = 0; i < tripDays(t).length; i++) await ensureRoute(t, i);
      });
    case 'auto-routes':
      ui.autoRoutes = !ui.autoRoutes;
      savePref('roteiro:autoRoutes', ui.autoRoutes ? '1' : '0');
      toast(ui.autoRoutes ? 'Rotas novas serão calculadas sozinhas.' : 'Rotas só serão calculadas quando você tocar em “Calcular rotas”.');
      return renderPanel();

    case 'theme':
      return applyTheme(el.dataset.next);
    case 'toggle-pw': {
      const input = document.getElementById('pw');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      el.innerHTML = show ? EYE_OFF : EYE;
      el.setAttribute('aria-pressed', show);
      el.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
      el.title = show ? 'Ocultar senha' : 'Mostrar senha';
      input.focus();
      return;
    }
    case 'map-hide':
      ui.mapHidden = !ui.mapHidden;
      ui.mapOnly = false;
      savePref('roteiro:mapHidden', ui.mapHidden ? '1' : '0');
      document.getElementById('map-only-btn')?.replaceChildren('⤢ Só o mapa');
      renderPanel();
      if (!ui.mapHidden) window.scrollTo(0, 0);
      return;
    case 'map-only': {
      ui.mapOnly = !ui.mapOnly;
      el.setAttribute('aria-pressed', ui.mapOnly);
      el.textContent = ui.mapOnly ? '☰ Mostrar cadastros' : '⤢ Só o mapa';
      if (ui.mapOnly) window.scrollTo(0, 0);
      return renderPanel();
    }
    case 'alt-add': {
      const { kind, id } = el.dataset;
      const item = t[LISTS[kind]].find((x) => x.id === id);
      if (!item) return;
      if (kind === 'place') {
        ui.np = { ...freshNewPlace(item.day), open: true, category: item.category, altOf: item.id };
        renderPanel();
        document.getElementById('panel')?.scrollTo?.({ top: 0, behavior: 'smooth' });
        if (window.innerWidth < 900) document.querySelector('.add-place')?.scrollIntoView({ block: 'start' });
        document.querySelector('[data-np="query"]')?.focus({ preventScroll: true });
        return;
      }
      return;
    }
    case 'pkg-use': {
      const pkg = t.packages.find((x) => x.id === el.dataset.id);
      if (!pkg || pkg.id === t.packageId) return;
      switchPackage(t, pkg.id);
      ui.open.clear();
      save();
      renderPanel();
      toast(`Pacote "${pkg.name}" vigente. Rotas e custos atualizados.`, 'ok');
      return;
    }
    case 'pkg-new': {
      ensurePackages(t);
      const cur = activePackage(t);
      const how = await choiceDialog({
        title: 'Novo pacote de reservas',
        message: 'O novo pacote passa a ser o vigente, e você edita os voos, hospedagens e carro dele.',
        choices: [
          { value: 'copy', label: `Copiar "${cur.name}"`, hint: 'Começa com as mesmas reservas; você troca só o que muda.', cls: 'primary' },
          { value: 'empty', label: 'Começar vazio', hint: 'Sem voos, hospedagens nem carro.' },
        ],
      });
      if (!how) return;
      const name = await promptDialog({ title: 'Nome do pacote', label: 'Ex.: Econômico, Conforto, Resort', value: `Pacote ${'ABCDEFGHIJ'[t.packages.length] || t.packages.length + 1}`, confirmLabel: 'Criar' });
      if (!name) return;
      const data = how === 'copy' ? clonePackageData(packageData(t, cur)) : { flights: [], stays: [], cars: [] };
      const pkg = { id: uid(), name, ...data };
      t.packages.push(pkg);
      switchPackage(t, pkg.id);
      ui.open.clear();
      save();
      renderPanel();
      toast(`Pacote "${name}" criado e vigente.`, 'ok');
      return;
    }
    case 'pkg-rename': {
      const pkg = t.packages.find((x) => x.id === el.dataset.id);
      if (!pkg) return;
      const name = await promptDialog({ title: 'Renomear pacote', label: 'Nome', value: pkg.name });
      if (!name) return;
      pkg.name = name;
      save();
      return renderPanel();
    }
    case 'pkg-del': {
      const pkg = t.packages.find((x) => x.id === el.dataset.id);
      if (!pkg || t.packages.length < 2) return;
      if (!await confirmDialog({ title: `Excluir o pacote "${pkg.name}"?`, message: 'Os voos, hospedagens e carros desse pacote são apagados. Os outros pacotes não mudam.', confirmLabel: 'Excluir pacote', danger: true })) return;
      if (pkg.id === t.packageId) switchPackage(t, t.packages.find((x) => x.id !== pkg.id).id);
      t.packages = t.packages.filter((x) => x !== pkg);
      t.scenarios = (t.scenarios || []).filter((sc) => sc.choices.packageId !== pkg.id);
      save();
      renderPanel();
      toast(`Pacote "${pkg.name}" excluído.`, 'ok');
      return;
    }
    case 'opt-use': {
      const { kind, id } = el.dataset;
      const item = t[LISTS[kind]].find((x) => x.id === id);
      if (!item) return;
      useOption(t, kind, item);
      save();
      renderPanel();
      toast('Opção vigente trocada. Rotas e custos já foram atualizados.', 'ok');
      return;
    }
    case 'scn-save': {
      t.scenarios ??= [];
      const now = currentChoices(t);
      const dup = t.scenarios.find((x) => sameChoices(x.choices, now));
      if (dup) return toast(`Essas escolhas já estão salvas como "${dup.name}".`, 'warn');
      const name = await promptDialog({ title: 'Salvar cenário', label: 'Nome do cenário', value: `Cenário ${t.scenarios.length + 1}` });
      if (!name) return;
      t.scenarios.push({ id: uid(), name, choices: now, createdAt: new Date().toISOString() });
      save();
      return renderPanel();
    }
    case 'scn-apply': {
      const sc = t.scenarios.find((x) => x.id === el.dataset.id);
      if (!sc) return;
      applyChoices(t, sc.choices);
      save();
      renderPanel();
      toast(`Cenário "${sc.name}" aplicado.`, 'ok');
      return;
    }
    case 'scn-del': {
      const sc = t.scenarios.find((x) => x.id === el.dataset.id);
      if (!sc || !await confirmDialog({ title: `Excluir o cenário "${sc.name}"?`, message: 'As opções continuam cadastradas; só a combinação salva é removida.', confirmLabel: 'Excluir', danger: true })) return;
      t.scenarios = t.scenarios.filter((x) => x !== sc);
      save();
      return renderPanel();
    }
    case 'home-tab':
      ui.homeTab = el.dataset.tab;
      renderHome();
      return scrollTopAll();
    case 'trip-menu': {
      const tr = getTrip(el.dataset.id);
      if (!tr) return;
      const choice = await choiceDialog({
        title: tr.name || tr.destination || 'Viagem',
        choices: [
          { value: 'open', label: tr.plan ? 'Abrir plano' : 'Abrir viagem', cls: 'primary' },
          tr.plan
            ? { value: 'make-trip', label: '✈️ Tornar viagem definitiva', hint: 'Passa a aparecer em Minhas viagens.' }
            : { value: 'make-plan', label: '📝 Tornar plano', hint: 'Sai de Minhas viagens e vai para a aba Planos.' },
          { value: 'cancel', label: 'Cancelar viagem', hint: 'Vai para a aba Canceladas; dá para reativar.' },
          { value: 'delete', label: 'Excluir definitivamente', hint: 'Apaga tudo, também da nuvem.', cls: 'danger-outline' },
        ],
      });
      if (choice === 'open') location.hash = `#/t/${tr.id}/roteiro`;
      else if (choice === 'make-trip' || choice === 'make-plan') {
        setPlan(tr, choice === 'make-plan');
        ui.homeTab = choice === 'make-plan' ? 'planos' : 'ativas';
        renderHome();
      } else if (choice && await tripAction(tr, choice)) renderHome();
      return;
    }
    case 'trip-plan': {
      const tr = getTrip(el.dataset.id);
      if (!tr) return;
      setPlan(tr, el.dataset.plan === '1');
      return route();
    }
    case 'ver-open':
      return openVersions(t);
    case 'ver-new': {
      const first = !hasVersions(t);
      const name = await promptDialog({ title: first ? 'Criar versão' : 'Nova versão', label: 'Nome da nova versão (cópia da atual)', value: '', confirmLabel: 'Criar' });
      if (name == null) return;
      const v = addVersion(t, name);
      if (first) renameVersion(t, t.versionId, 'Original');
      switchVersion(t, v.id);
      afterVersionSwitch(t);
      return toast(`Editando "${v.name}". A anterior ficou guardada; troque pelos números no topo.`, 'ok');
    }
    case 'ver-use': {
      const v = t.versions?.find((x) => x.id === el.dataset.id);
      if (!v || v.id === t.versionId) return;
      if (!t.plan && !await confirmDialog({ title: `Usar a versão "${v.name}"?`, message: 'Esta viagem já é definitiva. O roteiro, as reservas e os custos passam a ser os dessa versão (a atual fica guardada, dá para voltar).', confirmLabel: 'Usar esta versão' })) return;
      const back = switchVersion(t, v.id);
      document.getElementById('ver-dialog')?.close(); // escolhida: volta ao roteiro (e o "Desfazer" fica à mão)
      afterVersionSwitch(t);
      return toast(`Agora: ${v.name}.`, 'ok', { label: 'Desfazer', fn: () => { switchVersion(t, back); afterVersionSwitch(t); } });
    }
    case 'ver-dup': {
      const v = duplicateVersion(t, el.dataset.id);
      if (!v) return;
      save();
      refreshVersions();
      renderPanel();
      return toast(`"${v.name}" criada.`, 'ok');
    }
    case 'ver-ren': {
      const v = t.versions?.find((x) => x.id === el.dataset.id);
      if (!v) return;
      const name = await promptDialog({ title: 'Renomear versão', label: 'Nome', value: v.name });
      if (!name?.trim()) return;
      renameVersion(t, v.id, name);
      save();
      refreshVersions();
      return renderPanel();
    }
    case 'ver-del': {
      const v = t.versions?.find((x) => x.id === el.dataset.id);
      if (!v || !await confirmDialog({ title: `Excluir "${v.name}"?`, message: 'A versão some de vez (as outras não mudam).', confirmLabel: 'Excluir', danger: true })) return;
      deleteVersion(t, v.id);
      save();
      if (!hasVersions(t)) document.getElementById('ver-dialog')?.close(); else refreshVersions();
      return renderPanel();
    }
    case 'ver-compare':
      if (!hasVersions(t)) return;
      ui.cmpIds = t.versions.slice(0, 4).map((v) => `${t.id}@${v.id}`);
      savePref('roteiro:cmp', ui.cmpIds.join(','));
      document.getElementById('ver-dialog')?.close();
      location.hash = '#/comparar';
      return;
    case 'cmp-toggle': {
      const id = el.dataset.id;
      const sel = new Set(ui.cmpIds);
      if (sel.has(id)) sel.delete(id); else if (sel.size < 4) sel.add(id); else { toast('Compare até 4 de cada vez.', 'warn'); return; }
      ui.cmpIds = [...sel];
      savePref('roteiro:cmp', ui.cmpIds.join(','));
      return renderCompare();
    }
    case 'trip-cancel':
    case 'trip-restore':
    case 'trip-delete': {
      const tr = getTrip(el.dataset.id);
      if (!tr) return;
      const done = await tripAction(tr, action.replace('trip-', ''));
      if (!done) return;
      if (ui.tripId) {
        if (action === 'trip-restore') return renderPanel();
        ui.homeTab = action === 'trip-cancel' ? 'canceladas' : ui.homeTab;
        location.hash = '#/';
      } else renderHome();
      return;
    }
    case 'km-mode':
      ui.kmMode = !ui.kmMode;
      savePref('roteiro:kmMode', ui.kmMode ? '1' : '0');
      return renderPanel();
    case 'meal-add': {
      ui.np = { ...freshNewPlace(Number(el.dataset.day)), open: true, category: 'comida', meal: el.dataset.meal };
      renderPanel();
      document.getElementById('panel')?.scrollTo?.({ top: 0, behavior: 'smooth' });
      if (window.innerWidth < 900) document.querySelector('.add-place')?.scrollIntoView({ block: 'start' });
      document.querySelector('[data-np="query"]')?.focus({ preventScroll: true });
      return;
    }
    case 'meal-choose': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (!p) return;
      if (p.chosen) p.chosen = false;
      else {
        t.places.forEach((x) => { if (x.day === p.day && x.category === 'comida' && x.meal === p.meal) x.chosen = false; });
        p.chosen = true;
        p.time ||= MEALS[p.meal]?.time || '';
        placeByTime(t, p);
        if (!hasPos(p)) toast(`"${p.name}" está sem posição no mapa e não entra na rota. Use "Marcar no mapa".`, 'warn');
      }
      save();
      return renderPanel();
    }
    case 'opt-edit':
    case 'place-edit': {
      const p = t.places.find((x) => x.id === el.dataset.id);
      if (p) placeDialog(t, p);
      return;
    }

    // novo lugar
    case 'np-open':
      ui.np = { ...freshNewPlace(ui.day === 'all' ? null : ui.day), open: true };
      renderPanel();
      document.querySelector('[data-np="query"]')?.focus();
      return;
    case 'np-cancel':
      ui.np = freshNewPlace();
      if (ui.pick?.kind === 'new') cancelPick();
      return renderPanel();
    case 'np-use': {
      const r = ui.np.results[Number(el.dataset.k)];
      if (!r) return;
      Object.assign(ui.np, { lat: r.lat, lng: r.lng, address: r.address });
      if (!ui.np.name.trim()) ui.np.name = r.name;
      return renderPanel();
    }
    case 'np-save': {
      const np = ui.np;
      if (!np.name.trim()) return toast('Dê um nome ao lugar.', 'warn');
      const isFood = np.category === 'comida';
      const isOpt = isFood && !!np.meal;
      const altOf = np.altOf ? t.places.find((x) => x.id === np.altOf) : null;
      const order = np.day == null || isOpt ? 0 : Math.max(-1, ...dayPlaces(t, np.day).map((p) => p.order)) + 1;
      const place = {
        id: uid(), name: np.name.trim(), address: np.address, lat: hasPos(np) ? np.lat : null, lng: hasPos(np) ? np.lng : null,
        category: np.category, day: np.day, order, time: isOpt ? '' : np.time, note: '',
        ...(isFood
          ? { meal: np.meal || '', price: np.price, style: np.style, costPP: num(np.costPP), chosen: false, cost: 0 }
          : { duration: num(np.duration), cost: num(np.cost) }),
      };
      if (altOf) {
        if (!altOf.group) { altOf.group = uid(); altOf.active = true; }
        Object.assign(place, { group: altOf.group, active: false, day: altOf.day, order: altOf.order });
      }
      t.places.push(place);
      save();
      toast(altOf
        ? `"${place.name}" adicionado como alternativa de "${altOf.name}". Toque em "Usar" para trocar.`
        : isOpt
        ? `"${place.name}" adicionado como opção de ${MEALS[np.meal].label.toLowerCase()}${np.day == null ? '' : ` do dia ${np.day + 1}`}.`
        : `"${place.name}" adicionado${np.day == null ? ' em "Para encaixar"' : ` ao dia ${np.day + 1}`}.`, 'ok');
      if (ui.pick?.kind === 'new') cancelPick();
      ui.np = freshNewPlace();
      return renderPanel();
    }

    // posições
    case 'pick':
      if (el.closest('#transfer-dialog')) { ui.reopenTransfer = el.closest('#transfer-dialog').dataset.stay; el.closest('dialog').close(); }
      return startPick(el.dataset.kind, el.dataset.id, el.dataset.prefix || '', el.dataset.label || 'o local');
    case 'pick-cancel':
      cancelPick();
      renderPanel();
      return reopenAttrDialog();
    case 'locate': {
      const { kind, id, prefix = '' } = el.dataset;
      return withBusy(`loc-${kind}-${id}-${prefix}`, async () => {
        const p = await withMapBusy('Procurando endereço…', () => locate(t, kind, id, prefix));
        toast(`Encontrado: ${p.name}${p.address ? ` — ${p.address}` : ''}. Se não for o lugar certo, use 📍 para marcar no mapa.`, 'ok');
      });
    }
    case 'dest-multi': {
      t.dests = [
        { id: uid(), name: t.destination || '', from: t.startDate, to: t.endDate, ...(hasPos(t.center) ? { lat: t.center.lat, lng: t.center.lng } : {}) },
      ];
      const nd = addDest(t);
      save();
      renderHeader();
      renderPanel();
      document.querySelector(`[data-dest="${nd.id}.name"]`)?.focus();
      return toast('Multidestino ativado. Dividi as datas no meio; ajuste a chegada e a saída de cada cidade.', 'ok');
    }
    case 'dest-add': {
      const d = addDest(t);
      save();
      renderPanel();
      document.querySelector(`[data-dest="${d.id}.name"]`)?.focus();
      return;
    }
    case 'dest-del': {
      const d = t.dests?.find((x) => x.id === el.dataset.id);
      if (!d) return;
      const before = JSON.parse(JSON.stringify(t.dests));
      t.dests = t.dests.filter((x) => x !== d);
      syncDests(t);
      save();
      renderHeader();
      renderPanel();
      updateMap();
      return toast(isMulti(t) ? `${placeName(d.name) || 'Destino'} removido.` : 'Voltou a ser uma viagem de um destino só.', 'info', { label: 'Desfazer', fn: () => { t.dests = before; syncDests(t); save(); renderHeader(); renderPanel(); updateMap(); } });
    }
    case 'dest-locate': {
      const d = t.dests?.find((x) => x.id === el.dataset.id);
      if (!d?.name?.trim()) return toast('Escreva o nome do destino primeiro.', 'warn');
      return withBusy(`dest-${d.id}`, async () => {
        const ok = await withMapBusy('Procurando destino…', () => locateOneDest(t, d));
        toast(ok ? `${placeName(d.name)} localizado no mapa.` : 'Destino não encontrado. Tente "Cidade, Estado".', ok ? 'ok' : 'warn');
      });
    }
    case 'locate-dest':
      return withBusy('dest', async () => {
        await withMapBusy('Procurando destino…', () => locateDest(t));
        toast(hasPos(t.center) ? 'Destino localizado no mapa.' : 'Destino não encontrado.', hasPos(t.center) ? 'ok' : 'warn');
      });

    // gastos
    case 'exp-day':
      ui.expDay = el.dataset.date;
      return renderPanel();
    case 'exp-cat':
      // troca a categoria sem redesenhar, para não perder o valor digitado
      ui.expCat = el.dataset.cat;
      document.querySelectorAll('.exp-form .cat-grid .cat').forEach((b) => {
        const on = b.dataset.cat === ui.expCat;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', on);
      });
      { const sg = document.querySelector('[data-exp-suggs]'); if (sg) sg.innerHTML = expSuggestHtml(t); }
      return;
    case 'exp-pay': {
      ui.expPay = ui.expPay === el.dataset.pay ? '' : el.dataset.pay;
      savePref('roteiro:expPay', ui.expPay);
      document.querySelectorAll('.exp-form .pay-btn').forEach((b) => { const on = b.dataset.pay === ui.expPay; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); });
      return;
    }
    case 'exp-sugg': {
      // preenche a descrição (e a categoria dela) sem apagar o valor digitado
      const f = document.querySelector('.exp-form');
      if (!f) return;
      f.desc.value = el.dataset.text;
      if (el.dataset.cat in EXP_CATS && el.dataset.cat !== ui.expCat) {
        ui.expCat = el.dataset.cat;
        f.querySelectorAll('.cat-grid .cat').forEach((b) => { const on = b.dataset.cat === ui.expCat; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); });
      }
      (num(f.amount.value) > 0 ? f.querySelector('button[type=submit]') : f.amount).focus();
      return;
    }
    case 'exp-edit': {
      const ex = t.expenses.find((x) => x.id === el.dataset.id);
      if (ex) expenseDialog(t, ex);
      return;
    }
    case 'exp-del': {
      const ex = t.expenses.find((x) => x.id === el.dataset.id);
      if (ex) deleteExpense(t, ex);
      return;
    }

    // reservas
    case 'add-flight': {
      const f = { id: uid(), airline: '', number: '', from: '', to: '', depart: '', arrive: '', price: 0, code: '', leg: '', fromAddress: '', toAddress: '' };
      t.flights.push(f);
      ui.open.add(`flight-${f.id}`);
      save();
      return renderPanel();
    }
    case 'del-flight':
      if (!await confirmDialog({ title: 'Remover este voo?', confirmLabel: 'Remover', danger: true })) return;
      { const g = t.flights.find((f) => f.id === el.dataset.id)?.group;
        t.flights = t.flights.filter((f) => f.id !== el.dataset.id);
        fixGroup(t.flights, g); }
      save();
      return renderPanel();
    case 'transfer-open': {
      const s = t.stays.find((x) => x.id === el.dataset.stay);
      if (s) openTransferModal(t, s);
      return;
    }
    case 'ai-doc':
      return aiDocDialog(t);
    case 'stay-opts': {
      const s = t.stays.find((x) => x.id === el.dataset.stay);
      if (s) openStayOpts(t, s);
      return;
    }
    case 'stay-opt-add':
    case 'stay-opt-edit': {
      const s = t.stays.find((x) => x.id === el.dataset.stay);
      if (!s) return;
      const old = action === 'stay-opt-edit' ? s.alts?.find((a) => a.id === el.dataset.id) : null;
      const alt = await stayOptDialog(t, s, old);
      if (!alt) return;
      s.alts ||= [];
      if (old) s.alts = s.alts.map((a) => (a === old ? alt : a)); else s.alts.push(alt);
      save();
      renderPanel();
      locateStayOpt(t, s, alt);
      if (!old) {
        if (!document.getElementById('stay-opts-dialog')?.open) openStayOpts(t, s);
        toast(`"${alt.name}" adicionada como opção. Toque nela para escolher.`, 'ok');
      }
      return;
    }
    case 'stay-opt-del': {
      const s = t.stays.find((x) => x.id === el.dataset.stay);
      const a = s?.alts?.find((x) => x.id === el.dataset.id);
      if (!a) return;
      const before = [...s.alts];
      s.alts = s.alts.filter((x) => x !== a);
      if (!s.alts.length) delete s.alts;
      save();
      renderPanel();
      return toast(`Opção "${a.name}" excluída.`, 'info', { label: 'Desfazer', fn: () => { s.alts = before; save(); renderPanel(); } });
    }
    case 'stay-opt-use': {
      const s = t.stays.find((x) => x.id === el.dataset.stay);
      if (!s) return;
      const before = { name: s.name, price: num(s.price) };
      const back = useStayOption(s, el.dataset.id);
      if (!back) return;
      document.getElementById('stay-opts-dialog')?.close(); // escolhido: volta ao cartão (e o "Desfazer" fica à mão)
      save();
      renderPanel();
      updateMap();
      scheduleRoutes(t, tripDays(t).map((_, i) => i));
      if (!hasPos(s) && (s.address || s.name)) locate(t, 'stay', s.id, '').then(() => { renderPanel(); updateMap(); }).catch(() => {});
      const diff = num(s.price) - before.price;
      return toast(`Agora: ${s.name}${diff ? ` (${diff > 0 ? '+' : '−'}${money(Math.abs(diff), t.currency)})` : ''}.`, 'ok', {
        label: 'Desfazer',
        fn: () => { useStayOption(s, back); save(); renderPanel(); updateMap(); scheduleRoutes(t, tripDays(t).map((_, i) => i)); },
      });
    }
    case 'fee-add':
    case 'fee-edit': {
      const old = action === 'fee-edit' ? (t.fees || []).find((f) => f.id === el.dataset.id) : null;
      const r = await feeDialog(t, old);
      if (!r) return;
      t.fees ||= [];
      if (r === 'del') {
        const before = [...t.fees];
        t.fees = t.fees.filter((f) => f !== old);
        save(); renderPanel();
        return toast(`Taxa "${old.name || 'sem nome'}" excluída.`, 'info', { label: 'Desfazer', fn: () => { t.fees = before; save(); renderPanel(); } });
      }
      if (old) t.fees = t.fees.map((f) => (f === old ? r : f)); else t.fees.push(r);
      save();
      return renderPanel();
    }
    case 'fee-paid': {
      const f = (t.fees || []).find((x) => x.id === el.dataset.id);
      if (!f) return;
      if (f.paid) delete f.paid; else f.paid = true;
      save();
      return renderPanel();
    }
    case 'leg-cost': {
      const owner = el.dataset.owner, date = el.dataset.date;
      const cur = legCostOf(t, date, owner);
      const r = await legCostDialog(t, cur);
      if (r === null) return;
      setLegCost(t, date, owner, r);
      save();
      renderPanel();
      return toast(num(r.price) ? `Translado: ${money(legCostOf(t, date, owner).total, t.currency)} (entra em "Translados", separado dos passeios).` : 'Valor do translado removido.', 'ok');
    }
    case 'day-nav':
      ui.day = Number(el.dataset.day);
      renderPanel();
      return scrollTopAll();
    case 'hoje-nav':
      ui.hojeDay = Number(el.dataset.i);
      renderPanel();
      return scrollTopAll();
    case 'add-stay': {
      const s = { id: uid(), name: '', address: '', checkin: t.startDate || '', checkout: t.endDate || '', price: 0, code: '', lat: null, lng: null };
      t.stays.push(s);
      ui.open.add(`stay-${s.id}`);
      save();
      return renderPanel();
    }
    case 'del-stay':
      if (!await confirmDialog({ title: 'Remover esta hospedagem?', confirmLabel: 'Remover', danger: true })) return;
      { const g = t.stays.find((x) => x.id === el.dataset.id)?.group;
        t.stays = t.stays.filter((x) => x.id !== el.dataset.id);
        fixGroup(t.stays, g); }
      save();
      return renderPanel();
    case 'add-car': {
      const c = {
        id: uid(), company: '', model: '', pickupAt: t.startDate ? `${t.startDate}T12:00` : '', returnAt: t.endDate ? `${t.endDate}T12:00` : '',
        pickupAddress: '', returnAddress: '', dailies: 0, dailyRate: 0, protectionName: '', protectionPerDay: 0, addons: [], feePct: 0,
        kmPerDay: 0, excessKmPrice: 0, kml: 10, fuelPrice: 0, parkingPerDay: 0, tolls: 0, extraKm: 0, code: '',
      };
      t.cars.push(c);
      ui.open.add(`car-${c.id}`);
      save();
      return renderPanel();
    }
    case 'del-car':
      if (!await confirmDialog({ title: 'Remover este carro?', message: 'Os valores do aluguel e os km do carro saem do previsto.', confirmLabel: 'Remover', danger: true })) return;
      { const g = t.cars.find((x) => x.id === el.dataset.id)?.group;
        t.cars = t.cars.filter((x) => x.id !== el.dataset.id);
        fixGroup(t.cars, g); }
      save();
      return renderPanel();
    case 'same-return': {
      const c = t.cars.find((x) => x.id === el.dataset.id);
      if (!c) return;
      c.returnAddress = c.pickupAddress;
      setPos(c, 'return', posOf(c, 'pickup'));
      save();
      return renderPanel();
    }
    case 'add-addon': {
      const c = t.cars.find((x) => x.id === el.dataset.id);
      c?.addons.push({ id: uid(), name: '', value: 0, perDay: false });
      save();
      return renderPanel();
    }
    case 'del-addon': {
      const c = t.cars.find((x) => x.id === el.dataset.id);
      if (!await confirmDialog({ title: 'Remover este adicional?', confirmLabel: 'Remover', danger: true })) return;
      if (c) c.addons = c.addons.filter((a) => a.id !== el.dataset.addon);
      save();
      return renderPanel();
    }
  }
});

// ---------------------------------------------------------------- backup
function exportBackup() {
  const blob = new Blob([JSON.stringify(store.data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `meu-roteiro-backup-${localToday()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importBackup(input) {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.trips)) throw new Error('Arquivo não é um backup do Meu Roteiro.');
    if (!await confirmDialog({ title: 'Importar backup?', message: `Os dados atuais serão substituídos por ${data.trips.length} viagem(ns) do arquivo.`, confirmLabel: 'Substituir dados', danger: true })) return;
    replaceAll(data);
    renderHome();
    toast('Backup importado.', 'ok');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    input.value = '';
  }
}

// ---------------------------------------------------------------- PWA
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

boot();
