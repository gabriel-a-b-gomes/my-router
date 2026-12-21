// Modo Viajar: pessoas da viagem, malas de cada pessoa, divisão de gastos e planilha.
// Dados na viagem:
//   t.people = [{id, name}]                      — ids padrão p1, p2… (iguais em todos os aparelhos)
//   t.bags   = [{id, person, type, name, custom: [{key, text, cat}]}]
//   t.packing = {types, done: {'p1:key': true}, hidden: {'p1:key': true}, assign: {'p1:key': bagId}, v: 2}
//   gasto: {…, payer?: personId, split?: [personId]}  — sem split = dividido entre todos
import { uid, num, EXP_CATS, PAY_METHODS } from './util.js';
import { PACK_CATS, ensurePacking, templateItems } from './packing.js';

export const BAG_TYPES = {
  mao: ['🧳', 'Mala de mão'],
  despachada: ['🛄', 'Despachada'],
  mochila: ['🎒', 'Mochila'],
  outra: ['👜', 'Outra'],
};
// para onde vai cada categoria quando a pessoa tem mais de uma mala (1ª que existir)
const CAT_PREF = {
  docs: ['mao', 'mochila', 'despachada'],
  eletronicos: ['mao', 'mochila', 'despachada'],
  saude: ['mao', 'mochila', 'despachada'],
  acessorios: ['mochila', 'mao', 'despachada'],
};
const DEFAULT_PREF = ['despachada', 'mao', 'mochila'];

// ---------------------------------------------------------------- pessoas
export function ensurePeople(t) {
  if (!Array.isArray(t.people)) t.people = [];
  const want = Math.max(1, Math.round(num(t.travelers)) || 1);
  for (let k = t.people.length; k < want; k++) {
    let id = `p${k + 1}`;
    while (t.people.some((p) => p.id === id)) id = `p${k + 1}-${uid().slice(0, 4)}`;
    t.people.push({ id, name: k === 0 ? 'Eu' : `Pessoa ${k + 1}` });
  }
  return t.people;
}
export const personName = (t, id) => (t.people || []).find((p) => p.id === id)?.name || '—';

export function addPerson(t, name) {
  ensurePeople(t);
  const p = { id: uid(), name: (name || '').trim() || `Pessoa ${t.people.length + 1}` };
  t.people.push(p);
  t.travelers = t.people.length;
  return p;
}
/** Tira a pessoa: some das divisões, os gastos que ela pagou ficam sem pagador e as malas dela saem. */
export function removePerson(t, id) {
  if ((t.people || []).length <= 1) return false;
  t.people = t.people.filter((p) => p.id !== id);
  t.travelers = t.people.length;
  t.bags = (t.bags || []).filter((b) => b.person !== id);
  for (const e of t.expenses || []) {
    if (e.payer === id) delete e.payer;
    if (Array.isArray(e.split)) {
      e.split = e.split.filter((x) => x !== id);
      if (!e.split.length) delete e.split;
    }
  }
  return true;
}

// ---------------------------------------------------------------- malas
/** Garante pessoas, malas e o formato novo da checklist (migra a mala única antiga para a 1ª pessoa). */
export function ensureBags(t) {
  const people = ensurePeople(t);
  const pk = ensurePacking(t);
  pk.assign ||= {};
  if (!Array.isArray(t.bags)) t.bags = [];
  if (pk.v !== 2) {
    // mala antiga (uma lista só): vira a "Mala" da 1ª pessoa, com o que já estava marcado/oculto
    const p1 = people[0].id;
    const pre = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.includes(':') ? k : `${p1}:${k}`, v]));
    pk.done = pre(pk.done);
    pk.hidden = pre(pk.hidden);
    if (pk.custom?.length && !t.bags.some((b) => b.person === p1)) t.bags.push({ id: `${p1}-b1`, person: p1, type: 'despachada', name: 'Mala', custom: pk.custom });
    delete pk.custom;
    pk.v = 2;
  }
  for (const p of people) {
    if (!t.bags.some((b) => b.person === p.id)) t.bags.push({ id: `${p.id}-b1`, person: p.id, type: 'despachada', name: 'Mala', custom: [] });
  }
  for (const b of t.bags) b.custom ||= [];
  return t.bags;
}
export const bagsOf = (t, personId) => (t.bags || []).filter((b) => b.person === personId);
export const bagLabel = (b) => b.name || BAG_TYPES[b.type]?.[1] || 'Mala';
export const bagIcon = (b) => BAG_TYPES[b.type]?.[0] || '👜';

export function addBag(t, personId, type) {
  ensureBags(t);
  const same = bagsOf(t, personId).filter((b) => b.type === type).length;
  const b = { id: uid(), person: personId, type, name: BAG_TYPES[type][1] + (same ? ` ${same + 1}` : ''), custom: [] };
  t.bags.push(b);
  return b;
}
/** Remove a mala; os itens próprios dela vão para outra mala da mesma pessoa (se houver). */
export function removeBag(t, bagId) {
  const b = t.bags.find((x) => x.id === bagId);
  if (!b) return false;
  const others = bagsOf(t, b.person).filter((x) => x !== b);
  if (!others.length) return false;
  others[0].custom.push(...b.custom);
  t.bags = t.bags.filter((x) => x !== b);
  for (const [k, v] of Object.entries(t.packing.assign)) if (v === bagId) delete t.packing.assign[k];
  return true;
}

// mala que recebe um item do modelo: escolha manual (assign) ou pela categoria
function targetBag(t, personId, item, bags) {
  const manual = t.packing.assign[`${personId}:${item.key}`];
  if (manual && bags.some((b) => b.id === manual)) return manual;
  const auto = bags.filter((b) => b.type !== 'outra');
  if (!auto.length) return bags[0]?.id;
  for (const type of CAT_PREF[item.cat] || DEFAULT_PREF) {
    const b = auto.find((x) => x.type === type);
    if (b) return b.id;
  }
  return auto[0].id;
}

/**
 * Checklist de uma mala: itens do modelo que caem nela + os próprios dela.
 * Retorna {groups:[{cat,label,items:[{key,id,text,qty,done,custom}]}], total, done, hidden}.
 */
export function bagList(t, bag, days) {
  ensureBags(t);
  const pk = t.packing;
  const pid = bag.person;
  const bags = bagsOf(t, pid);
  const all = [];
  for (const it of templateItems(pk.types, days)) if (targetBag(t, pid, it, bags) === bag.id) all.push({ ...it, custom: false });
  for (const c of bag.custom) all.push({ ...c, qty: null, custom: true });
  const k = (x) => `${pid}:${x.key}`;
  const visible = all.filter((x) => !pk.hidden[k(x)]);
  const groups = Object.entries(PACK_CATS)
    .map(([cat, label]) => ({ cat, label, items: visible.filter((x) => x.cat === cat).map((x) => ({ ...x, id: k(x), done: !!pk.done[k(x)] })) }))
    .filter((g) => g.items.length);
  return { groups, total: visible.length, done: visible.filter((x) => pk.done[k(x)]).length, hidden: all.length - visible.length };
}
export function personProgress(t, personId, days) {
  return bagsOf(t, personId).reduce((a, b) => { const l = bagList(t, b, days); a.total += l.total; a.done += l.done; return a; }, { total: 0, done: 0 });
}
/** Leva um item para outra mala da mesma pessoa. */
export function moveItem(t, personId, key, toBagId) {
  const from = bagsOf(t, personId).find((b) => b.custom.some((c) => c.key === key));
  if (from) {
    const c = from.custom.find((x) => x.key === key);
    from.custom = from.custom.filter((x) => x !== c);
    t.bags.find((b) => b.id === toBagId)?.custom.push(c);
  } else t.packing.assign[`${personId}:${key}`] = toBagId;
}

// ---------------------------------------------------------------- divisão de gastos
export const splitOf = (t, e) => {
  const ids = (t.people || []).map((p) => p.id);
  const s = Array.isArray(e.split) ? e.split.filter((x) => ids.includes(x)) : [];
  return s.length ? s : ids;
};
export const hasPayer = (t, e) => !!e.payer && (t.people || []).some((p) => p.id === e.payer);

/**
 * Quanto cada um pagou, quanto consumiu (sua parte) e o saldo. Gastos sem "quem pagou" ficam de fora
 * do acerto (aparecem em `unassigned`). `transfers` é o acerto com o menor número de pagamentos.
 */
export function balances(t, list = t.expenses || []) {
  const people = ensurePeople(t);
  const rows = new Map(people.map((p) => [p.id, { id: p.id, name: p.name, paid: 0, share: 0 }]));
  const unassigned = { n: 0, total: 0 };
  for (const e of list) {
    const amt = num(e.amount);
    if (!amt) continue;
    if (!hasPayer(t, e)) { unassigned.n++; unassigned.total += amt; continue; }
    rows.get(e.payer).paid += amt;
    const s = splitOf(t, e);
    for (const id of s) rows.get(id).share += amt / s.length;
  }
  const out = [...rows.values()].map((r) => ({ ...r, bal: Math.round((r.paid - r.share) * 100) / 100 }));
  return { rows: out, unassigned, transfers: settle(out) };
}
export function settle(rows) {
  const cred = rows.filter((r) => r.bal > 0.004).map((r) => ({ id: r.id, v: r.bal })).sort((a, b) => b.v - a.v);
  const debt = rows.filter((r) => r.bal < -0.004).map((r) => ({ id: r.id, v: -r.bal })).sort((a, b) => b.v - a.v);
  const out = [];
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const v = Math.min(debt[i].v, cred[j].v);
    if (v > 0.004) out.push({ from: debt[i].id, to: cred[j].id, amount: Math.round(v * 100) / 100 });
    debt[i].v -= v; cred[j].v -= v;
    if (debt[i].v < 0.005) i++;
    if (cred[j].v < 0.005) j++;
  }
  return out;
}

// ---------------------------------------------------------------- planilha
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV no formato do Excel em português: ";" separa colunas e "," é o decimal. */
export function expensesCsv(t, list) {
  const multi = (t.people || []).length > 1;
  const head = ['Data', 'Descrição', 'Categoria', 'Pagamento', ...(multi ? ['Pago por', 'Dividido entre'] : []), `Valor (${t.currency})`];
  const lines = list.map((e) => [
    e.date.split('-').reverse().join('/'),
    e.desc || '',
    (EXP_CATS[e.cat] || EXP_CATS.outros)[1],
    PAY_METHODS[e.pay]?.[1] || '',
    ...(multi ? [hasPayer(t, e) ? personName(t, e.payer) : '', splitOf(t, e).map((id) => personName(t, id)).join(', ')] : []),
    num(e.amount).toFixed(2).replace('.', ','),
  ]);
  return '\ufeff' + [head, ...lines].map((r) => r.map(csvCell).join(';')).join('\r\n');
}
