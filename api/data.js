import { send, checkAuth, readBody, allow, features, supabaseHeaders, supabaseUrl } from './_lib.js';

// Armazena todas as viagens como um único documento JSON no Supabase
// (tabela app_state, linha id = 'main'). Sem Supabase, o app guarda os
// dados só no navegador (modo "local").
//
// Vários aparelhos: cada gravação diz em qual versão (updated_at) o aparelho se baseou.
// Se a nuvem já tiver uma versão mais nova (outro aparelho gravou antes), nada é
// sobrescrito: a resposta é 409 com a versão atual, e o app junta as alterações e tenta de novo.

async function current() {
  const r = await fetch(supabaseUrl('app_state?id=eq.main&select=data,updated_at'), { headers: supabaseHeaders() });
  if (!r.ok) throw new Error(`Supabase: ${await r.text()}`);
  const rows = await r.json();
  return { data: rows[0]?.data ?? null, updatedAt: rows[0]?.updated_at ?? null };
}

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PUT'])) return;
  if (!checkAuth(req, res)) return;
  if (!features().cloud) return send(res, 200, { mode: 'local' });

  try {
    if (req.method === 'GET') return send(res, 200, { mode: 'cloud', ...(await current()) });

    const { data, base } = await readBody(req);
    if (!data || typeof data !== 'object' || !Array.isArray(data.trips)) return send(res, 400, { error: 'Dados inválidos.' });
    const now = new Date().toISOString();
    const conflict = async () => send(res, 409, { conflict: true, ...(await current()) });

    // app antigo (não informa a versão): grava como antes
    if (base === undefined) {
      const r = await fetch(supabaseUrl('app_state'), {
        method: 'POST',
        headers: { ...supabaseHeaders(), Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({ id: 'main', data, updated_at: now }),
      });
      if (!r.ok) return send(res, 502, { error: `Supabase: ${await r.text()}` });
      const rows = await r.json();
      return send(res, 200, { ok: true, updatedAt: rows[0]?.updated_at ?? now });
    }

    // primeira gravação (o aparelho não viu nenhuma versão): só cria se ainda não existir
    if (base === null) {
      const r = await fetch(supabaseUrl('app_state'), {
        method: 'POST',
        headers: { ...supabaseHeaders(), Prefer: 'return=representation' },
        body: JSON.stringify({ id: 'main', data, updated_at: now }),
      });
      if (r.status === 409) return conflict();
      if (!r.ok) return send(res, 502, { error: `Supabase: ${await r.text()}` });
      const rows = await r.json();
      return send(res, 200, { ok: true, updatedAt: rows[0]?.updated_at ?? now });
    }

    // gravação condicional: só atualiza se a versão na nuvem ainda for a que o aparelho tinha
    const r = await fetch(supabaseUrl(`app_state?id=eq.main&updated_at=eq.${encodeURIComponent(base)}`), {
      method: 'PATCH',
      headers: { ...supabaseHeaders(), Prefer: 'return=representation' },
      body: JSON.stringify({ data, updated_at: now }),
    });
    if (!r.ok) return send(res, 502, { error: `Supabase: ${await r.text()}` });
    const rows = await r.json();
    if (!rows.length) return conflict(); // outro aparelho gravou antes
    send(res, 200, { ok: true, updatedAt: rows[0].updated_at });
  } catch (e) {
    send(res, 502, { error: `Falha ao acessar o Supabase: ${e.message}` });
  }
}
