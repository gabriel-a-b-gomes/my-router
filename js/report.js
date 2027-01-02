// Documento da viagem para uma IA: Markdown com duas partes (Plano e Viagem).
// Texto estruturado (títulos, tabelas e listas) é o formato que uma IA lê melhor; o mesmo texto vira PDF pela impressão.
import {
  num, act, tripDays, dayPlaces, plannedDay, tripSummary, packageData, packageCost, ensurePackages,
  carRental, transferCostOf, attractionTotals, placeCost, optionalCost, legCostOf, LEG_CATS, MEALS, mealPlan,
  EXP_CATS, PAY_METHODS, FEE_KINDS, feeTotal, isMulti, tripDests, destOn, placeName, flightKm, hasPos,
} from './util.js';
import { ensurePeople, balances, personName, splitOf, hasPayer, ensureBags, bagsOf, bagLabel, bagList } from './travel.js';

const BRL = (v, c) => {
  try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: c || 'BRL', maximumFractionDigits: 2 }).format(num(v)); } catch { return `${c} ${num(v).toFixed(2)}`; }
};
const d2 = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
const wd = (iso) => (iso ? new Date(`${iso.slice(0, 10)}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') : '');
const hm = (iso) => (iso && iso.length > 10 ? iso.slice(11, 16) : '');
const cell = (v) => String(v ?? '').replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ').trim() || '—';
const table = (head, rows) => (rows.length ? [`| ${head.map(cell).join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n') : '_(nada cadastrado)_');
const dur = (min) => { const m = Math.round(num(min)); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`; };
const km = (m) => `${(num(m) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
const nightsOf = (s) => (s.checkin && s.checkout ? Math.max(0, Math.round((new Date(`${s.checkout}T12:00`) - new Date(`${s.checkin}T12:00`)) / 864e5)) : 0);

/**
 * @param {object} t viagem
 * @param {{plan?: boolean, travel?: boolean, today?: string}} opt
 * @returns {string} Markdown
 */
export function tripReport(t, { plan = true, travel = true, today = new Date().toISOString().slice(0, 10) } = {}) {
  ensurePackages(t);
  const c = t.currency || 'BRL';
  const m = (v) => BRL(v, c);
  const n = Math.max(1, num(t.travelers));
  const days = tripDays(t);
  const S = tripSummary(t);
  const out = [];
  const gaps = []; // dados faltando, para a IA saber o que é estimativa
  const status = t.cancelled ? 'cancelada' : t.plan ? 'plano (em estudo, ainda não decidida)' : 'definitiva';
  const phase = !days.length ? 'sem datas' : today < days[0] ? `antes da viagem (faltam ${Math.round((new Date(`${days[0]}T12:00`) - new Date(`${today}T12:00`)) / 864e5)} dias)` : today > days.at(-1) ? 'viagem encerrada' : `durante a viagem (dia ${days.indexOf(today) + 1} de ${days.length})`;

  out.push(`# Viagem: ${t.name || t.destination || 'sem nome'}`);
  out.push(`> **Para a IA:** este documento foi exportado do app de roteiro "Meu Roteiro" em ${d2(today)}. Valores em ${c}. ` +
    '"Previsto" é o planejado no app; "gasto" é o que foi lançado durante a viagem. ' +
    'Use-o para dar insights e ajudar a decidir: custo-benefício, onde economizar, ritmo dos dias (deslocamentos longos, dias vazios ou cheios demais), ' +
    'opções de hospedagem e pacotes, riscos de logística e o que está faltando planejar. Diga quando uma conclusão depende de dado estimado ou ausente.');

  // ------------------------------------------------ visão geral
  out.push('## Visão geral');
  const ov = [
    `- **Destino:** ${isMulti(t) ? tripDests(t).map((d) => placeName(d.name)).join(' → ') : t.destination || '—'}`,
    `- **Datas:** ${d2(t.startDate)} a ${d2(t.endDate)} (${days.length} dia${days.length === 1 ? '' : 's'})`,
    `- **Pessoas:** ${n}${(t.people || []).length > 1 ? ` (${t.people.map((p) => p.name).join(', ')})` : ''}`,
    `- **Status:** ${status} · **Momento:** ${phase}`,
    Array.isArray(t.versions) && t.versions.length > 1 ? `- **Versão:** ${t.versions.find((v) => v.id === t.versionId)?.name || '—'} (de ${t.versions.length}: ${t.versions.map((v) => v.name).join(', ')})` : '',
    `- **Previsto total:** ${m(S.planned)}${S.optional ? ` + ${m(S.optional)} em passeios opcionais` : ''} · ${m(S.planned / n)} por pessoa · ${m(S.planned / Math.max(1, days.length))} por dia`,
    `- **Gasto até agora:** ${m(S.spent)} (reservas pagas ${m(S.prepaid)} + lançamentos ${m(S.spent - S.prepaid)})`,
    `- **Distâncias:** ${Math.round(S.km.air)} km de avião, ${Math.round(S.km.ground)} km por terra/água${S.kmCar ? `, ${Math.round(S.kmCar)} km de carro alugado` : ''}`,
  ];
  out.push(ov.filter(Boolean).join('\n'));
  if (isMulti(t)) {
    out.push('### Destinos');
    out.push(table(['#', 'Cidade', 'Chega', 'Sai', 'Noites'], tripDests(t).map((d, k) => [k + 1, d.name, d2(d.from), d2(d.to), d.from && d.to ? Math.round((new Date(`${d.to}T12:00`) - new Date(`${d.from}T12:00`)) / 864e5) : '—'])));
  }

  if (plan) planPart();
  if (travel) travelPart();

  if (gaps.length) {
    out.push('## Dados faltando ou estimados');
    out.push([...new Set(gaps)].map((g) => `- ${g}`).join('\n'));
  }
  return `${out.join('\n\n')}\n`;

  // ================================================= PARTE 1: PLANO
  function planPart() {
    out.push('---\n\n# Parte 1 — Plano');

    out.push('## Custos previstos');
    const rows = S.rows.map(([key, label, p, g, group]) => [label.replace(/^\S+\s/, ''), group === 'reservas' ? 'reserva' : 'dia a dia', m(p), key === 'passeios' && S.optional ? `+ ${m(S.optional)} opcionais` : '']);
    out.push(table(['Categoria', 'Tipo', 'Previsto', 'Obs.'], [...rows, ['**Total**', '', `**${m(S.planned)}**`, S.optional ? `+ ${m(S.optional)} opcionais` : '']]));

    // pacotes
    const pk = t.packages || [];
    if (pk.length > 1) {
      out.push('## Pacotes (alternativas de voos + hospedagem + carro)');
      out.push(table(['Pacote', 'Reservas', 'Vigente'], pk.map((p) => [p.name, m(packageCost(t, p)), p.id === t.packageId ? 'sim' : ''])));
    }
    for (const p of pk) {
      const d = packageData(t, p);
      out.push(pk.length > 1 ? `## Reservas — ${p.name}${p.id === t.packageId ? ' (vigente)' : ''}` : '## Reservas');
      // voos
      out.push('### Voos');
      out.push(table(['Trecho', 'Saída', 'Chegada', 'Cia / voo', 'Preço', 'Distância'], d.flights.map((f) => [
        `${f.from || '?'} → ${f.to || '?'}`, `${d2(f.depart)} ${hm(f.depart)}`, `${d2(f.arrive)} ${hm(f.arrive)}`, [f.airline, f.number || f.code].filter(Boolean).join(' '), m(f.price), flightKm(f) ? `${Math.round(flightKm(f))} km` : '',
      ])));
      d.flights.filter((f) => !num(f.price)).forEach((f) => gaps.push(`Voo ${f.from || '?'} → ${f.to || '?'} sem preço.`));
      // hospedagens
      out.push('### Hospedagens');
      const st = act(d.stays);
      out.push(table(['Hotel', 'Check-in', 'Check-out', 'Noites', 'Preço', 'Por noite', 'Café', 'Transfer'], st.map((s) => {
        const nn = nightsOf(s);
        const tr = transferCostOf(d.stays, s);
        return [s.name, `${d2(s.checkin)}${s.checkinTime ? ` ${s.checkinTime}` : ''}`, `${d2(s.checkout)}${s.checkoutTime ? ` ${s.checkoutTime}` : ''}`, nn, m(s.price), nn ? m(num(s.price) / nn) : '—', s.breakfast ? 'incluso' : 'não', tr ? m(tr) : ''];
      })));
      for (const s of st) {
        if (!num(s.price)) gaps.push(`Hospedagem "${s.name || 'sem nome'}" sem preço.`);
        if (s.note) out.push(`- _${s.name}:_ ${s.note}`);
        if (s.alts?.length) {
          out.push(`**Opções para ${s.name} (${d2(s.checkin)}–${d2(s.checkout)}):**`);
          out.push(table(['Opção', 'Preço', 'Diferença', 'Café', 'Obs.'], [[`${s.name} (escolhida)`, m(s.price), '', s.breakfast ? 'incluso' : 'não', s.note || ''], ...s.alts.map((a) => [a.name, m(a.price), `${num(a.price) - num(s.price) >= 0 ? '+' : '−'}${m(Math.abs(num(a.price) - num(s.price)))}`, a.breakfast ? 'incluso' : 'não', a.note || ''])]));
        }
      }
      // carro
      if (d.cars.length) {
        out.push('### Aluguel de carro');
        out.push(table(['Locadora', 'Retirada', 'Devolução', 'Diárias', 'Total', 'Km incluso'], d.cars.map((cr) => {
          const r = carRental(cr);
          return [cr.company || cr.name || 'Carro', `${d2(cr.pickupAt)} ${hm(cr.pickupAt)} ${cr.pickupAddress || ''}`, `${d2(cr.returnAt)} ${hm(cr.returnAt)} ${cr.returnAddress || ''}`, r.days, m(r.total), r.kmAllowance ? `${r.kmAllowance} km` : 'livre/—'];
        })));
      }
    }
    // taxas
    if ((t.fees || []).length) {
      out.push('## Taxas (ambientais, preservação…)');
      out.push(table(['Taxa', 'Tipo', 'Valor', 'Total', 'Paga'], t.fees.map((f) => [f.name, (FEE_KINDS[f.kind] || FEE_KINDS.outra)[1], `${m(f.amount)}${f.perPerson ? ' por pessoa' : ''}`, m(feeTotal(t, f)), f.paid ? 'sim' : 'não'])));
    }
    // configuração do dia a dia
    out.push('## Premissas do dia a dia');
    out.push([
      `- Comida extra por dia: ${m(t.dailyFood)} · transporte local por dia: ${m(t.dailyTransport)}`,
      Object.keys(MEALS).map((k) => `- Orçamento de ${MEALS[k].label.toLowerCase()} por pessoa (quando não há restaurante escolhido): ${m(t[`${k}Budget`])}`).join('\n'),
      t.shoppingBudget ? `- Compras: ${m(t.shoppingBudget)}` : '',
    ].filter(Boolean).join('\n'));

    // roteiro
    out.push('## Roteiro dia a dia');
    days.forEach((date, i) => {
      const pd = plannedDay(t, i);
      const ds = t.dayStats?.[i];
      const dest = isMulti(t) ? destOn(t, date) : null;
      const ps = dayPlaces(t, i).filter((p) => p.category !== 'comida');
      out.push(`### Dia ${i + 1} — ${wd(date)} ${d2(date)}${dest ? ` · ${placeName(dest.name)}` : ''}`);
      out.push([
        `Previsto do dia: **${m(pd.total)}** (passeios ${m(pd.tours)}, comida ${m(pd.food)}, transporte ${m(pd.transport)}${pd.legs ? `, translados ${m(pd.legs)}` : ''}${pd.fuel ? `, combustível ${m(pd.fuel)}` : ''}${pd.parking ? `, estacionamento/pedágio ${m(pd.parking)}` : ''})${pd.optional ? ` + ${m(pd.optional)} opcionais` : ''}`,
        ds ? `Deslocamento calculado: ${km(ds.distance)} · ${dur(num(ds.duration) / 60)}` : 'Deslocamento: rota não calculada',
      ].join('  \n'));
      if (!ps.length) { out.push('_Sem passeios (dia livre)._'); gaps.push(`Dia ${i + 1} (${d2(date)}) sem passeios.`); }
      else {
        out.push(table(['#', 'Horário', 'Lugar', 'Duração', 'Custo', 'Como chegar', 'Obs.'], ps.map((p, k) => {
          const by = LEG_CATS[p.arriveBy]?.label || '';
          const lc = legCostOf(t, date, p.id);
          const at = attractionTotals(p);
          const obs = [p.optional ? 'OPCIONAL' : '', p.note, at.count ? `${at.count} atrações (${at.fav} marcadas, ${m(at.favPP)}/pessoa)` : '', hasPos(p) ? '' : 'sem local no mapa'].filter(Boolean).join('; ');
          return [k + 1, p.time || '', p.name, p.duration ? dur(p.duration) : '', placeCost(t, p) ? `${p.optional ? '+' : ''}${m(placeCost(t, p))}` : '—', [by, lc.total ? `${m(lc.total)}${lc.note ? ` (${lc.note})` : ''}` : ''].filter(Boolean).join(' · '), obs];
        })));
        ps.filter((p) => !placeCost(t, p) && !p.optional).forEach((p) => gaps.push(`Passeio "${p.name}" (dia ${i + 1}) sem custo.`));
        for (const p of ps) {
          const fav = (p.attractions || []).filter((a) => a.interest);
          if (fav.length) out.push(`- Atrações marcadas em _${p.name}_: ${fav.map((a) => `${a.name}${num(a.price) ? ` (${m(a.price)}/pessoa)` : ''}`).join(', ')}`);
        }
      }
      const meals = pd.meals.map((mp) => `${MEALS[mp.meal].label}: ${mp.chosen ? mp.chosen.name : mp.opts.length ? `${mp.opts.length} opções (${mp.opts.map((o) => o.name).join(', ')})` : 'sem restaurante'} — ${m(mp.value)} (${mp.basis})`);
      out.push(meals.map((x) => `- ${x}`).join('\n'));
    });
    const unscheduled = (t.places || []).filter((p) => p.day == null || p.day === '' || p.day < 0 || p.day >= days.length);
    if (unscheduled.length) {
      out.push('## Lugares sem dia definido');
      out.push(unscheduled.map((p) => `- ${p.name}${placeCost(t, p) ? ` — ${m(placeCost(t, p))}` : ''}${p.note ? ` (${p.note})` : ''}`).join('\n'));
    }
  }

  // ================================================= PARTE 2: VIAGEM
  function travelPart() {
    out.push('---\n\n# Parte 2 — Viagem (o que foi gasto e organizado)');
    const ex = [...(t.expenses || [])].filter((e) => num(e.amount)).sort((a, b) => (a.date + (a.at || '')).localeCompare(b.date + (b.at || '')));
    if (!ex.length) {
      out.push('_Nenhum gasto lançado ainda._');
    } else {
      const total = ex.reduce((s, e) => s + num(e.amount), 0);
      out.push('## Previsto × gasto por categoria');
      out.push(table(['Categoria', 'Previsto', 'Gasto', 'Diferença'], S.rows.filter((r) => r[4] !== 'reservas' || r[0] === 'taxas').map(([, label, p, g]) => [label.replace(/^\S+\s/, ''), m(p), m(g), `${g - p >= 0 ? '+' : '−'}${m(Math.abs(g - p))}`])));
      out.push('## Gastos por dia');
      const byDay = [...new Set(ex.map((e) => e.date))];
      out.push(table(['Dia', 'Previsto', 'Gasto', 'Lançamentos'], byDay.map((d) => {
        const i = days.indexOf(d);
        const l = ex.filter((e) => e.date === d);
        return [`${i >= 0 ? `Dia ${i + 1} · ` : ''}${wd(d)} ${d2(d)}`, i >= 0 ? m(plannedDay(t, i).total) : '—', m(l.reduce((s, e) => s + num(e.amount), 0)), l.length];
      })));
      out.push('## Gastos por categoria e forma de pagamento');
      const byCat = Object.entries(EXP_CATS).map(([k, [, label]]) => [label, ex.filter((e) => (e.cat in EXP_CATS ? e.cat : 'outros') === k)]).filter(([, l]) => l.length);
      out.push(table(['Categoria', 'Gasto', '% do total', 'Lançamentos'], byCat.map(([label, l]) => { const v = l.reduce((s, e) => s + num(e.amount), 0); return [label, m(v), `${Math.round((v / total) * 100)}%`, l.length]; })));
      const byPay = [...Object.entries(PAY_METHODS).map(([k, [, label]]) => [label, ex.filter((e) => e.pay === k)]), ['Sem forma', ex.filter((e) => !PAY_METHODS[e.pay])]].filter(([, l]) => l.length);
      out.push(table(['Pagamento', 'Total'], byPay.map(([label, l]) => [label, m(l.reduce((s, e) => s + num(e.amount), 0))])));
      out.push('## Todos os lançamentos');
      const multi = (t.people || []).length > 1;
      out.push(table(['Data', 'Descrição', 'Categoria', 'Pagamento', ...(multi ? ['Pago por', 'Dividido entre'] : []), 'Valor'], ex.map((e) => [
        d2(e.date), e.desc || '', (EXP_CATS[e.cat] || EXP_CATS.outros)[1], PAY_METHODS[e.pay]?.[1] || '',
        ...(multi ? [hasPayer(t, e) ? personName(t, e.payer) : '?', splitOf(t, e).map((id) => personName(t, id)).join(', ')] : []), m(e.amount),
      ])));
    }
    // divisão
    ensurePeople(t);
    if (t.people.length > 1) {
      const B = balances(t);
      out.push('## Divisão entre pessoas');
      out.push(table(['Pessoa', 'Pagou', 'Parte', 'Saldo'], B.rows.map((r) => [r.name, m(r.paid), m(r.share), r.bal > 0.004 ? `recebe ${m(r.bal)}` : r.bal < -0.004 ? `deve ${m(-r.bal)}` : 'quite'])));
      out.push(B.transfers.length ? `Acerto sugerido: ${B.transfers.map((x) => `${personName(t, x.from)} paga ${m(x.amount)} para ${personName(t, x.to)}`).join('; ')}.` : 'Ninguém deve a ninguém.');
      if (B.unassigned.n) gaps.push(`${B.unassigned.n} gasto(s) (${m(B.unassigned.total)}) sem "quem pagou" — fora do acerto.`);
    }
    // malas
    if (t.bags?.length || t.packing) {
      ensureBags(t);
      const nd = Math.max(1, days.length);
      out.push('## Malas');
      out.push(table(['Pessoa', 'Mala', 'Prontos', 'Faltando (exemplos)'], t.people.flatMap((p) => bagsOf(t, p.id).map((b) => {
        const L = bagList(t, b, nd);
        const missing = L.groups.flatMap((g) => g.items.filter((x) => !x.done).map((x) => x.text));
        return [p.name, bagLabel(b), `${L.done}/${L.total}`, missing.slice(0, 6).join(', ') + (missing.length > 6 ? `… (+${missing.length - 6})` : '')];
      }))));
    }
  }
}

// ---------------------------------------------------------------- Markdown → HTML (para o PDF)
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])_(.+?)_(?=[\s).,;:]|$)/g, '$1<i>$2</i>');
export function mdToHtml(md) {
  const lines = md.split('\n');
  const html = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    if (l.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      i--;
      const cells = (r) => r.slice(1, -1).split('|').map((x) => x.trim());
      html.push(`<table><thead><tr>${cells(rows[0]).map((x) => `<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${cells(r).map((x) => `<td>${inline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    } else if (l.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2));
      i--;
      html.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`);
    } else if (/^#{1,3} /.test(l)) {
      const lv = l.match(/^#+/)[0].length;
      html.push(`<h${lv}>${inline(l.slice(lv + 1))}</h${lv}>`);
    } else if (l.startsWith('> ')) html.push(`<blockquote>${inline(l.slice(2))}</blockquote>`);
    else if (l.trim() === '---') html.push('<hr>');
    else html.push(`<p>${inline(l).replace(/ {2}$/, '')}</p>`);
  }
  return html.join('\n').replace(/<\/p>\n<p>/g, '<br>');
}
export function reportHtml(md, title) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { margin: 14mm; }
  body { font: 11pt/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #17202a; max-width: 900px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 20pt; margin: 18px 0 6px; } h2 { font-size: 14pt; margin: 18px 0 6px; border-bottom: 1px solid #d5dde3; padding-bottom: 3px; }
  h3 { font-size: 11.5pt; margin: 14px 0 4px; } hr { border: 0; border-top: 2px solid #0f3d55; margin: 22px 0 6px; page-break-after: avoid; }
  blockquote { margin: 8px 0; padding: 8px 12px; background: #eef4f7; border-left: 3px solid #0f3d55; font-size: 10pt; }
  table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; font-size: 9.5pt; page-break-inside: auto; }
  th, td { border: 1px solid #d5dde3; padding: 3px 6px; text-align: left; vertical-align: top; } th { background: #f2f5f7; }
  tr { page-break-inside: avoid; } ul { margin: 4px 0 8px; padding-left: 20px; } p { margin: 4px 0; }
  h1, h2, h3 { page-break-after: avoid; }
</style></head><body>${mdToHtml(md)}</body></html>`;
}
