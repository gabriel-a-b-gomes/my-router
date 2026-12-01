// Junção de três vias (base × meu × deles) para o documento do app.
// base   = a última versão que este aparelho recebeu da nuvem
// ours   = a versão deste aparelho (com as alterações feitas aqui)
// theirs = a versão que está na nuvem agora (alterada por outro aparelho)
//
// Regras:
// - o que só um lado mudou, vale o que mudou;
// - objetos são juntados campo a campo; listas de itens com "id" (viagens, lugares,
//   gastos, reservas, atrações…) item a item, pela id;
// - item novo de qualquer lado entra; item apagado de um lado sai, a não ser que o
//   outro lado tenha alterado esse item depois (aí a alteração é mantida);
// - se os dois mudaram o MESMO campo, vale o deste aparelho (a alteração mais recente).

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export function same(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

const hasIds = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((x) => isObj(x) && x.id != null);
const isIdList = (...arrs) => arrs.some(hasIds) && arrs.every((a) => a === undefined || (Array.isArray(a) && a.every((x) => isObj(x) && x.id != null)));
const isPrimList = (...arrs) => arrs.every((a) => a === undefined || (Array.isArray(a) && a.every((x) => x === null || typeof x !== 'object')));

export function merge3(base, ours, theirs) {
  if (same(ours, theirs)) return ours;
  if (same(ours, base)) return theirs;
  if (same(theirs, base)) return ours;
  // os dois lados mudaram
  if (isObj(ours) && isObj(theirs)) return mergeObj(isObj(base) ? base : {}, ours, theirs);
  if (Array.isArray(ours) && Array.isArray(theirs)) {
    if (isIdList(base, ours, theirs)) return mergeById(Array.isArray(base) ? base : [], ours, theirs);
    if (isPrimList(base, ours, theirs)) return mergeSet(Array.isArray(base) ? base : [], ours, theirs);
  }
  return ours === undefined && theirs !== undefined && base === undefined ? theirs : ours;
}

function mergeObj(base, ours, theirs) {
  const out = {};
  const keys = new Set([...Object.keys(ours), ...Object.keys(theirs), ...Object.keys(base)]);
  for (const k of keys) {
    const v = merge3(base[k], ours[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

// lista de valores simples (ex.: tipos de viagem marcados na mala): junta como conjunto
function mergeSet(base, ours, theirs) {
  const removed = new Set([...base.filter((x) => !ours.includes(x)), ...base.filter((x) => !theirs.includes(x))]);
  const out = [];
  for (const x of [...ours, ...theirs]) if (!removed.has(x) && !out.includes(x)) out.push(x);
  return out;
}

function mergeById(base, ours, theirs) {
  const B = new Map(base.map((x) => [x.id, x]));
  const O = new Map(ours.map((x) => [x.id, x]));
  const T = new Map(theirs.map((x) => [x.id, x]));
  const keep = new Map();
  for (const id of new Set([...O.keys(), ...T.keys()])) {
    const b = B.get(id), o = O.get(id), t = T.get(id);
    if (o && t) keep.set(id, merge3(b, o, t));
    else if (o) { if (!b || !same(o, b)) keep.set(id, o); }   // apagado por eles: some, salvo se eu alterei
    else if (t) { if (!b || !same(t, b)) keep.set(id, t); }   // apagado por mim: some, salvo se eles alteraram
  }
  // ordem: a de quem reordenou (se fui eu, a minha)
  const reordered = (l, M) => !same(l.map((x) => x.id).filter((id) => B.has(id)), base.map((x) => x.id).filter((id) => M.has(id)));
  // só uso a ordem de lá se eles reordenaram e eu não
  const theirsFirst = reordered(theirs, T) && !reordered(ours, O);
  const [first, second] = theirsFirst ? [theirs, ours] : [ours, theirs];
  const ids = first.map((x) => x.id).filter((id) => keep.has(id));
  // item que só o outro lado tem: entra antes do próximo vizinho dele que já está na lista
  // (sem vizinho depois, vai para o fim — itens acrescentados no fim continuam no fim)
  second.forEach((x, i) => {
    if (!keep.has(x.id) || ids.includes(x.id)) return;
    let at = ids.length;
    for (let j = i + 1; j < second.length; j++) { const k = ids.indexOf(second[j].id); if (k >= 0) { at = k; break; } }
    ids.splice(at, 0, x.id);
  });
  return ids.map((id) => keep.get(id));
}
