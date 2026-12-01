// Estado do app: carrega/salva na nuvem (Supabase, via /api/data) quando
// configurado, e sempre mantém uma cópia no navegador.
//
// Vários aparelhos: o app guarda a "base" (a última versão recebida da nuvem). Cada
// gravação informa essa versão; se outro aparelho gravou antes, o servidor recusa
// (409) e o app junta as duas versões (js/merge.js) antes de gravar de novo.
// Ao voltar para o app (e a cada minuto com ele aberto), busca o que mudou na nuvem.

import { api } from './api.js';
import { normalizeTrip } from './util.js';
import { merge3, same } from './merge.js';

const normalize = (d) => { d.trips = (d.trips || []).map(normalizeTrip); d.library = Array.isArray(d.library) ? d.library : []; return d; };
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const EMPTY = () => ({ version: 1, trips: [], library: [] });

const LOCAL_KEY = 'roteiro:data';
const BASE_KEY = 'roteiro:base';
const BASE_AT_KEY = 'roteiro:baseAt';
const listeners = new Set();
const remoteListeners = new Set();

export const store = {
  data: EMPTY(),
  mode: 'local', // 'cloud' | 'local' | 'offline'
  sync: 'ok', // 'ok' | 'saving' | 'error'
  syncError: '',
  baseAt: null, // versão (updated_at) da nuvem em que este aparelho se baseia
  lastPull: 0,
};
let base = null; // cópia da última versão recebida da nuvem (normalizada)

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); } catch { return null; }
}
function writeLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(store.data)); } catch {}
}
function setBase(data, at) {
  base = clone(data);
  store.baseAt = at || null;
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify(base));
    localStorage.setItem(BASE_AT_KEY, store.baseAt || '');
  } catch {}
}
function readBase() {
  try { return { data: JSON.parse(localStorage.getItem(BASE_KEY) || 'null'), at: localStorage.getItem(BASE_AT_KEY) || null }; } catch { return { data: null, at: null }; }
}

// O app informa quando é seguro trocar os dados: canApply('push') antes de enviar (um
// conflito pode trocar os dados) e canApply('pull') antes de receber. Enquanto não for,
// espera — a cópia local é salva na hora.
let canApply = () => true;
export const setApplyGuard = (fn) => { canApply = fn; };

export const onSync = (fn) => listeners.add(fn);
/** fn({merged}) — chamado quando chegam alterações de outro aparelho (os dados mudaram). */
export const onRemote = (fn) => remoteListeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());
const emitRemote = (info) => remoteListeners.forEach((fn) => fn(info));

const DIRTY_KEY = 'roteiro:dirty';
const isDirty = () => { try { return localStorage.getItem(DIRTY_KEY) === '1'; } catch { return false; } };
const setDirty = (v) => { try { v ? localStorage.setItem(DIRTY_KEY, '1') : localStorage.removeItem(DIRTY_KEY); } catch {} };

/** Junta a versão da nuvem (theirs) com a deste aparelho, usando a base guardada. */
function mergeWith(theirsRaw, theirsAt) {
  const theirs = normalize(clone(theirsRaw));
  const merged = normalize(merge3(base ?? undefined, store.data, theirs));
  const changed = !same(merged, store.data);
  store.data = merged;
  setBase(theirs, theirsAt);
  writeLocal();
  return changed;
}

export async function loadData() {
  const local = readLocal();
  const res = await api('data');
  store.mode = res.mode;
  store.lastPull = Date.now();
  if (res.mode !== 'cloud') {
    store.data = normalize(local || EMPTY());
    return;
  }
  if (isDirty() && local) {
    // alterações feitas offline neste aparelho: junta com o que está na nuvem e envia
    const b = readBase();
    base = b.data ? normalize(clone(b.data)) : null;
    store.data = normalize(local);
    if (res.data) mergeWith(res.data, res.updatedAt);
    else store.baseAt = null;
    await pushNow();
  } else if (res.data) {
    store.data = normalize(clone(res.data));
    setBase(store.data, res.updatedAt);
    writeLocal();
  } else {
    // primeira vez na nuvem: envia o que está neste aparelho
    store.data = normalize(local || EMPTY());
    setBase(null, null);
    if (store.data.trips.length) await pushNow();
  }
}

// Sem internet: abre a última cópia salva neste aparelho. As alterações
// ficam marcadas e são enviadas para a nuvem na próxima vez que o app abrir online.
export function loadOffline() {
  const local = readLocal();
  if (!local) return false;
  store.data = normalize(local);
  store.mode = 'offline';
  const b = readBase();
  base = b.data ? normalize(clone(b.data)) : null;
  store.baseAt = b.at;
  return true;
}

let timer = null;
export function save() {
  writeLocal();
  setDirty(true);
  if (store.mode === 'offline') { emit(); return; }
  if (store.mode !== 'cloud') { setDirty(false); return; }
  store.sync = 'saving';
  emit();
  schedulePush(800);
}
function schedulePush(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => { timer = null; pushNow(); }, ms);
}

let pushing = null;
let again = false;
async function pushNow({ force = false } = {}) {
  if (pushing) { again = true; return pushing; }
  if (!force && !canApply('push')) { schedulePush(1500); return; } // espera o modal fechar
  pushing = (async () => {
    let mergedRemote = false;
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        const sent = clone(store.data);
        try {
          const r = await api('data', { method: 'PUT', body: { data: sent, base: store.baseAt ?? null } });
          setBase(sent, r.updatedAt);
          if (same(sent, store.data)) setDirty(false);
          store.sync = 'ok';
          store.syncError = '';
          break;
        } catch (e) {
          if (e.status !== 409 || !e.body) throw e;
          // outro aparelho gravou antes: junta (ou, ao restaurar backup, mantém o daqui) e tenta de novo
          if (force) setBase(base, e.body.updatedAt);
          else if (e.body.data) mergedRemote = mergeWith(e.body.data, e.body.updatedAt) || mergedRemote;
          else store.baseAt = e.body.updatedAt;
        }
      }
    } catch (e) {
      store.sync = 'error';
      store.syncError = e.message;
    }
    emit();
    if (mergedRemote) emitRemote({ merged: true });
  })();
  await pushing;
  pushing = null;
  if (again) { again = false; await pushNow(); }
}

/** Busca o que mudou na nuvem (outro aparelho). Seguro chamar a qualquer momento. */
export async function pull() {
  if (store.mode !== 'cloud' || pushing || !canApply('pull')) return false;
  store.lastPull = Date.now();
  let res;
  try { res = await api('data'); } catch { return false; }
  if (res.mode !== 'cloud' || !res.updatedAt || res.updatedAt === store.baseAt) return false;
  if (pushing || !canApply('pull')) return false; // começou uma gravação ou abriu um modal nesse meio-tempo
  const pending = isDirty() || timer;
  if (!pending) {
    store.data = normalize(clone(res.data));
    setBase(store.data, res.updatedAt);
    writeLocal();
    emitRemote({ merged: false });
    return true;
  }
  // há alterações deste aparelho ainda não enviadas: junta e envia já
  mergeWith(res.data, res.updatedAt);
  emitRemote({ merged: true });
  clearTimeout(timer);
  timer = null;
  await pushNow();
  return true;
}
/** Há alterações deste aparelho ainda não enviadas? */
export const hasPending = () => !!timer || !!pushing || (store.mode === 'cloud' && isDirty());
/** Envia já o que estiver pendente (ex.: ao fechar um modal). */
export const flush = () => { if (timer) { clearTimeout(timer); timer = null; return pushNow(); } };

export const getTrip = (id) => store.data.trips.find((t) => t.id === id);

/** Restaurar backup: substitui tudo (sem juntar com a nuvem). */
export function replaceAll(data) {
  store.data = normalize(data);
  writeLocal();
  setDirty(true);
  if (store.mode !== 'cloud') { if (store.mode !== 'offline') setDirty(false); emit(); return; }
  store.sync = 'saving';
  emit();
  clearTimeout(timer);
  timer = null;
  pushNow({ force: true });
}
