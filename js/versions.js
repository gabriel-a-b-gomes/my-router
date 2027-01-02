// Versões de uma viagem: cópias inteiras do planejamento (destinos, datas, voos, hotéis, carro, roteiro,
// pacotes, taxas, orçamentos…) para explorar cenários e comparar. A versão em uso fica "ao vivo" na própria
// viagem; as outras guardam a foto em v.data. Trocar de versão guarda a atual e carrega a escolhida.
// O que é da viagem em si (nome, status, gastos lançados, pessoas, malas) não muda entre versões.
import { uid } from './util.js';

const META = new Set(['id', 'name', 'plan', 'cancelled', 'versions', 'versionId', 'expenses', 'people', 'bags', 'packing', 'createdAt']);
const clone = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

/** Foto do planejamento atual (sem os campos da viagem em si). */
export const snapshot = (t) => clone(Object.fromEntries(Object.entries(t).filter(([k]) => !META.has(k))));

export const hasVersions = (t) => Array.isArray(t?.versions) && t.versions.length > 1;
export const activeVersion = (t) => t?.versions?.find((v) => v.id === t.versionId) || t?.versions?.[0] || null;

/** Garante a lista (a viagem atual vira a "Versão 1"). */
export function ensureVersions(t) {
  if (!Array.isArray(t.versions) || !t.versions.length) {
    const id = uid();
    t.versions = [{ id, name: 'Versão 1', at: new Date().toISOString(), data: null }];
    t.versionId = id;
  }
  if (!t.versions.some((v) => v.id === t.versionId)) t.versionId = t.versions[0].id;
  return t.versions;
}

/** Nova versão copiando a atual (não troca para ela). */
export function addVersion(t, name) {
  ensureVersions(t);
  const v = { id: uid(), name: (name || '').trim() || nextName(t), at: new Date().toISOString(), data: snapshot(t) };
  t.versions.push(v);
  return v;
}
/** Duplica uma versão qualquer (a em uso é copiada do estado atual). */
export function duplicateVersion(t, id) {
  ensureVersions(t);
  const src = t.versions.find((v) => v.id === id);
  if (!src) return null;
  const v = { id: uid(), name: `${src.name} (cópia)`, at: new Date().toISOString(), data: src.id === t.versionId ? snapshot(t) : clone(src.data) };
  t.versions.splice(t.versions.indexOf(src) + 1, 0, v);
  return v;
}
function nextName(t) {
  let n = t.versions.length + 1;
  while (t.versions.some((v) => v.name === `Versão ${n}`)) n++;
  return `Versão ${n}`;
}

/** Troca para a versão `id`. Retorna o id da que estava em uso (para desfazer) ou null. */
export function switchVersion(t, id) {
  ensureVersions(t);
  const cur = activeVersion(t);
  const target = t.versions.find((v) => v.id === id);
  if (!target || target === cur || !target.data) return null;
  cur.data = snapshot(t);
  cur.at = new Date().toISOString();
  for (const k of Object.keys(t)) if (!META.has(k)) delete t[k];
  Object.assign(t, clone(target.data));
  target.data = null;
  t.versionId = target.id;
  return cur.id;
}

export function renameVersion(t, id, name) {
  const v = t.versions?.find((x) => x.id === id);
  if (v && name?.trim()) v.name = name.trim();
}
/** Exclui uma versão que não está em uso. Com uma só sobrando, some a lista (viagem volta ao normal). */
export function deleteVersion(t, id) {
  if (!t.versions || id === t.versionId) return false;
  t.versions = t.versions.filter((v) => v.id !== id);
  if (t.versions.length <= 1) { delete t.versions; delete t.versionId; }
  return true;
}

/** A viagem como ela fica numa versão (objeto só para leitura: comparar, resumir). */
export function versionTrip(t, v) {
  if (!v || v.id === t.versionId || !v.data) return t;
  const meta = Object.fromEntries(Object.entries(t).filter(([k]) => META.has(k)));
  return { ...clone(v.data), ...meta, versionId: v.id };
}
