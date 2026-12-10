// Conexión con Supabase y adaptador que imita la base de datos que usaba la app en Claude
// (doc/collection/onSnapshot/set/update/delete), para no reescribir la lógica de la app.
import { createClient } from '@supabase/supabase-js';
import { cget, cset } from './cache.js';

export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

/* Supabase entrega como máximo 1000 filas por consulta: lee por páginas hasta traer todo. */
export async function selectAll(table, cols, order) {
  const out = [], step = 1000;
  for (let from = 0; ; from += step) {
    let q = sb.from(table).select(cols);
    for (const c of order) q = q.order(c, { ascending: true, nullsFirst: true });
    const { data, error } = await q.range(from, from + step - 1);
    if (error) return { data: null, error };
    out.push(...data);
    if (data.length < step) return { data: out, error: null };
  }
}

/* ---------- tiempo real: un canal por tabla, refresca a quien escucha ---------- */
const listeners = {};
const channels = {};
function watch(tables, fn) {
  for (const table of tables) {
    (listeners[table] ||= new Set()).add(fn);
    if (!channels[table]) {
      let t = null;
      channels[table] = sb.channel('rt-' + table)
        .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
          clearTimeout(t); t = setTimeout(() => listeners[table].forEach(f => f()), 150);
        })
        .subscribe();
    }
  }
  return () => tables.forEach(table => listeners[table].delete(fn));
}

const META = { fromCache: false, hasPendingWrites: false };
const docSnap = (id, data) => ({ id, exists: data !== undefined && data !== null, data: () => data ?? undefined, metadata: META });
const querySnap = docs => ({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: META });
const fail = (error) => { if (error) { console.warn(error); throw { code: error.code === '42501' ? 'invalid_argument' : 'unavailable', message: error.message }; } };

/* Varias mesas: la app pide rutas como jug/<uid>/fichas_m2, master/m2/fichas, bitacora/m2/notas, tiradas/m2/log, combate/actual_m2.
   Sin sufijo es la mesa 1 (RPG 1). Cada fila guarda su mesa en mesa_id; el combate de la mesa N es la fila id = N. */
const cfgKey = (k, M) => M > 1 ? `${k}:${M}` : k;
function parse(path) {
  let M = 1; let m;
  if ((m = /^jug\/([^/]+)\/(fichas|notas)_m(\d+)(?:\/(.+))?$/.exec(path))) return { kind: m[2], uid: m[1], id: m[4], mesa: +m[3] };
  if ((m = /^(master|bitacora|tiradas)\/m(\d+)\/(?:fichas|notas|log)(?:\/(.+))?$/.exec(path))) { const k = m[1]; M = +m[2]; return k === 'tiradas' ? { kind: k, uid: m[3], mesa: M } : { kind: k, id: m[3], mesa: M }; }
  if ((m = /^(combate\/actual|concurso\/actual|exp\/actual|pokedex\/visibles|config\/vistas|config\/mesa)_m(\d+)$/.exec(path))) { const r = parse(m[1]); r.mesa = +m[2]; return r; }
  if (path === 'config/mesas') return { kind: 'mesas' };
  if ((m = /^lectura(?:\/m(\d+))?(?:\/(.+))?$/.exec(path))) return m[2] === undefined ? { kind: 'lectura', mesa: m[1] ? +m[1] : 1 } : { kind: 'lectura', id: m[2], mesa: m[1] ? +m[1] : 1 };
  const r = parse1(path); r.mesa = 1; return r;
}
function parse1(path) {
  const p = path.split('/');
  if (p[0] === 'jug' && p.length === 1) return { kind: 'jugadores' };
  if (p[0] === 'jug' && p.length === 2) return { kind: 'jugador', uid: p[1] };
  if (p[0] === 'jug' && p[2] === 'fichas') return { kind: 'fichas', uid: p[1], id: p[3] };
  if (p[0] === 'jug' && p[2] === 'notas') return { kind: 'notas', uid: p[1], id: p[3] };
  if (p[0] === 'master') return { kind: 'master', id: p[1] };
  if (p[0] === 'bitacora') return { kind: 'bitacora', id: p[1] };
  if (p[0] === 'tiradas') return { kind: 'tiradas', uid: p[1] };
  if (path === 'config/mesa') return { kind: 'masters' };
  if (path === 'pokedex/visibles') return { kind: 'pokedex' };
  if (path === 'config/vistas') return { kind: 'vistas' };
  if (path === 'config/kits') return { kind: 'kits' };
  if (path === 'combate/actual') return { kind: 'combate' };
  if (path === 'concurso/actual') return { kind: 'concurso' };
  if (path === 'exp/actual') return { kind: 'exp' };
  throw new Error('Ruta no soportada: ' + path);
}

/* ---------- lecturas con caché (ahorro de egress) ----------
   Las fichas, notas y bitácora se guardan en el navegador. En cada lectura se pide solo id + fecha de
   actualización (pocos bytes) y se descargan completas únicamente las filas nuevas o cambiadas. */
let curUid = 'anon';
const mem = {};
async function deltaRows(table, where, key) {
  key = curUid + ':' + key;
  const old = mem[key] || (mem[key] = (await cget(key)) || {});
  const { data: idx, error } = await where(sb.from(table).select('id,actualizado')); fail(error);
  const need = idx.filter(x => !old[x.id] || old[x.id].a !== x.actualizado).map(x => x.id);
  const got = {};
  for (let i = 0; i < need.length; i += 100) {
    const { data, error: e } = await where(sb.from(table).select('id,data,actualizado').in('id', need.slice(i, i + 100))); fail(e);
    for (const x of data) got[x.id] = { a: x.actualizado, d: x.data };
  }
  const next = {};
  for (const x of idx) { const v = got[x.id] || old[x.id]; if (v) next[x.id] = v; }
  mem[key] = next; if (need.length || Object.keys(old).length !== idx.length) cset(key, next);
  return Object.entries(next).map(([id, v]) => docSnap(id, v.d));
}

/* Especies: el catálogo casi no cambia. Se guarda en el navegador y solo se descargan las especies que faltan.
   Si cambia config.especies_version (lo sube un trigger al editar la tabla), se descarta la caché. */
export async function selectEspecies() {
  const key = curUid + ':especies';
  const [{ data: ver }, { data: ids, error }] = await Promise.all([
    sb.from('config').select('valor').eq('clave', 'especies_version').maybeSingle(),
    selectAll('especies', 'id', ['id'])]);
  if (error) return { data: null, error };
  const v = ver ? JSON.stringify(ver.valor) : null;
  let c = await cget(key);
  if (!c || !v || c.v !== v) c = { v, rows: {} };
  const need = ids.map(x => x.id).filter(id => !(id in c.rows));
  for (let i = 0; i < need.length; i += 200) {
    const { data, error: e } = await sb.from('especies').select('id,data').in('id', need.slice(i, i + 200));
    if (e) return { data: null, error: e };
    for (const x of data) c.rows[x.id] = x.data;
  }
  const rows = {}; for (const x of ids) rows[x.id] = c.rows[x.id];
  if (v) cset(key, { v, rows });
  return { data: ids.map(x => ({ id: x.id, data: rows[x.id] })), error: null };
}

/* ---------- lecturas ---------- */
const tiradasCache = {}; // uid -> Map(ts -> id)
async function readCollection(r) {
  if (r.kind === 'lectura') return deltaRows('lectura', q => q.eq('mesa_id', r.mesa), `lectura:${r.mesa}`);
  if (r.kind === 'jugadores') {
    const { data, error } = await sb.from('jugadores').select('id,alias,creado,foto,color,tema,visto'); fail(error);
    return data.map(x => docSnap(x.id, { alias: x.alias, creado: x.creado, ...(x.foto ? { foto: x.foto } : {}), ...(x.color ? { color: x.color } : {}), ...(x.tema ? { tema: x.tema } : {}), ...(x.visto ? { visto: x.visto } : {}) }));
  }
  if (r.kind === 'fichas') {
    return deltaRows('fichas', q => q.eq('ambito', 'jug').eq('owner', r.uid).eq('mesa_id', r.mesa), `fichas:${r.uid}:${r.mesa}`);
  }
  if (r.kind === 'notas') {
    return deltaRows('notas', q => q.eq('owner', r.uid).eq('mesa_id', r.mesa), `notas:${r.uid}:${r.mesa}`);
  }
  if (r.kind === 'master') {
    return deltaRows('fichas', q => q.eq('ambito', 'master').eq('mesa_id', r.mesa), `master:${r.mesa}`);
  }
  if (r.kind === 'bitacora') {
    return deltaRows('bitacora', q => q.eq('mesa_id', r.mesa), `bitacora:${r.mesa}`);
  }
  if (r.kind === 'tiradas') {
    const { data, error } = await sb.from('tiradas').select('id,user_id,quien,txt,val,ts,sec').eq('mesa_id', r.mesa).order('ts', { ascending: false }).limit(400); fail(error);
    const by = {};
    for (const k of Object.keys(tiradasCache)) tiradasCache[k] = new Map();
    for (const x of data.reverse()) {
      const ts = new Date(x.ts).getTime(); const u = x.user_id || 'anon';
      (by[u] ||= []).push({ ts, quien: x.quien, txt: x.txt, val: x.val === null ? null : Number(x.val), ...(x.sec ? { sec: true } : {}) });
      (tiradasCache[u] ||= new Map()).set(ts, x.id);
    }
    return Object.entries(by).map(([u, log]) => docSnap(u, { log }));
  }
  throw new Error('Colección no soportada');
}
async function readDoc(r) {
  if (r.kind === 'lectura') { const { data, error } = await sb.from('lectura').select('data').eq('id', r.id).eq('mesa_id', r.mesa).maybeSingle(); fail(error); return data ? data.data : undefined; }
  if (r.kind === 'mesas') {
    const { data, error } = await sb.from('config').select('valor').eq('clave', 'mesas').maybeSingle(); fail(error);
    return data ? data.valor : undefined;
  }
  if (r.kind === 'masters') {
    const { data, error } = await sb.from('masters').select('user_id').eq('mesa_id', r.mesa); fail(error);
    return { masters: data.map(x => x.user_id) };
  }
  if (r.kind === 'pokedex') {
    const [{ data: rows, error: e1 }, { data: cfg, error: e2 }] = await Promise.all([
      selectAll('pokedex_visible', 'especie_id,user_id,mesa_id', ['especie_id', 'user_id']),
      sb.from('config').select('valor').eq('clave', cfgKey('pokedex_evento', r.mesa)).maybeSingle()]);
    fail(e1); fail(e2);
    const ids = [], jug = {};
    for (const x of rows.filter(x => (x.mesa_id ?? 1) === r.mesa)) { if (x.user_id) (jug[x.user_id] ||= []).push(x.especie_id); else ids.push(x.especie_id); }
    return { ids, jug, evento: cfg ? cfg.valor === true : false };
  }
  if (r.kind === 'vistas') {
    const { data, error } = await sb.from('config').select('valor').eq('clave', cfgKey('vistas', r.mesa)).maybeSingle(); fail(error);
    return data ? data.valor : undefined;
  }
  if (r.kind === 'kits') {
    const { data, error } = await sb.from('config').select('valor').eq('clave', 'kits').maybeSingle(); fail(error);
    return data ? data.valor : undefined;
  }
  if (r.kind === 'combate') {
    const { data, error } = await sb.from('combate').select('data').eq('id', r.mesa).maybeSingle(); fail(error);
    return data ? data.data : undefined;
  }
  if (r.kind === 'exp') {
    const { data, error } = await sb.from('experiencia').select('data').eq('mesa_id', r.mesa).maybeSingle(); fail(error);
    return data ? data.data : undefined;
  }
  if (r.kind === 'concurso') {
    const { data, error } = await sb.from('concurso').select('data').eq('id', r.mesa).maybeSingle(); fail(error);
    return data && Object.keys(data.data || {}).length ? data.data : undefined;
  }
  if (r.kind === 'jugador') {
    const { data, error } = await sb.from('jugadores').select('alias,creado,foto,color,tema,visto').eq('id', r.uid).maybeSingle(); fail(error);
    return data || undefined;
  }
  const tbl = r.kind === 'master' || r.kind === 'fichas' ? 'fichas' : r.kind;
  const { data, error } = await sb.from(tbl).select('data').eq('id', r.id).maybeSingle(); fail(error);
  return data ? data.data : undefined;
}
const TABLES = {
  jugadores: ['jugadores'], jugador: ['jugadores'], fichas: ['fichas'], master: ['fichas'], notas: ['notas'],
  bitacora: ['bitacora'], lectura: ['lectura'], tiradas: ['tiradas'], masters: ['masters'], pokedex: ['pokedex_visible', 'config'], vistas: ['config'], kits: ['config'], mesas: ['config'], combate: ['combate'], concurso: ['concurso'], exp: ['experiencia']
};

/* ---------- escrituras ---------- */
const isPlainObj = v => v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(a, b) { const o = { ...(a || {}) }; for (const [k, v] of Object.entries(b)) o[k] = isPlainObj(v) && isPlainObj(o[k]) ? deepMerge(o[k], v) : v; return o; }

async function writeDoc(r, data, uidActual) {
  switch (r.kind) {
    case 'jugador': { const { error } = await sb.from('jugadores').update({ alias: data.alias, foto: data.foto ?? null, color: data.color ?? null, tema: data.tema ?? null, visto: data.visto ?? null }).eq('id', r.uid); return fail(error); }
    case 'fichas': { const { error } = await sb.from('fichas').upsert({ id: r.id, ambito: 'jug', owner: r.uid, mesa_id: r.mesa, data, actualizado: new Date().toISOString() }); return fail(error); }
    case 'master': { const { error } = await sb.from('fichas').upsert({ id: r.id, ambito: 'master', owner: null, mesa_id: r.mesa, data, actualizado: new Date().toISOString() }); return fail(error); }
    case 'notas': {
      /* Nota ajena (editor o Master): update. El upsert pasa también por la política de INSERT, que solo deja al dueño o al Master, y rechazaba a los editores. */
      if (r.uid !== curUid) { const { data: up, error } = await sb.from('notas').update({ data, actualizado: new Date().toISOString() }).eq('id', r.id).select('id'); fail(error); if (!up || !up.length) fail({ code: '42501', message: 'Sin permiso para escribir en esta nota' }); return; }
      const { error } = await sb.from('notas').upsert({ id: r.id, owner: r.uid, mesa_id: r.mesa, data, actualizado: new Date().toISOString() }); return fail(error); }
    case 'lectura': { const { error } = await sb.from('lectura').upsert({ id: r.id, mesa_id: r.mesa, data, actualizado: new Date().toISOString() }); return fail(error); }
    case 'bitacora': { const { error } = await sb.from('bitacora').upsert({ id: r.id, mesa_id: r.mesa, data, actualizado: new Date().toISOString() }); return fail(error); }
    case 'exp': { const { error } = await sb.from('experiencia').upsert({ mesa_id: r.mesa, data, actualizado: new Date().toISOString() }); return fail(error); }
    case 'combate': {
      const { data: up, error } = await sb.from('combate').update({ data }).eq('id', r.mesa).select('id'); fail(error);
      if (!up || !up.length) fail((await sb.from('combate').insert({ id: r.mesa, data })).error); /* primera vez en una mesa nueva (solo un Master) */
      return;
    }
    /* Concurso: siempre por guardar_concurso(), que mezcla en el servidor y deja a cada jugador cambiar solo lo suyo */
    case 'concurso': { const { error } = await sb.rpc('guardar_concurso', { m: r.mesa, parche: data, completo: true }); return fail(error); }
    case 'mesas': { const { error } = await sb.from('config').upsert({ clave: 'mesas', valor: data }); return fail(error); }
    case 'masters': {
      const { data: cur, error } = await sb.from('masters').select('user_id').eq('mesa_id', r.mesa); fail(error);
      const have = new Set(cur.map(x => x.user_id)), want = new Set(data.masters || []);
      const add = [...want].filter(u => !have.has(u)), del = [...have].filter(u => !want.has(u));
      if (add.length) fail((await sb.from('masters').insert(add.map(user_id => ({ user_id, mesa_id: r.mesa })))).error);
      if (del.length) fail((await sb.from('masters').delete().eq('mesa_id', r.mesa).in('user_id', del)).error);
      return;
    }
    case 'kits': { const { error } = await sb.from('config').upsert({ clave: 'kits', valor: data }); return fail(error); }
    case 'vistas': { const { error } = await sb.from('config').upsert({ clave: cfgKey('vistas', r.mesa), valor: data }); return fail(error); }
    case 'pokedex': {
      const { data: all, error } = await selectAll('pokedex_visible', 'especie_id,user_id,mesa_id', ['especie_id', 'user_id']); fail(error);
      const cur = all.filter(x => (x.mesa_id ?? 1) === r.mesa);
      const key = (e, u) => e + '|' + (u || '');
      const have = new Set(cur.map(x => key(x.especie_id, x.user_id)));
      const want = new Set([...(data.ids || []).map(e => key(e, null)), ...Object.entries(data.jug || {}).flatMap(([u, l]) => l.map(e => key(e, u)))]);
      const add = [...want].filter(k => !have.has(k)).map(k => { const [e, u] = k.split('|'); return { especie_id: e, user_id: u || null, mesa_id: r.mesa }; });
      const del = [...have].filter(k => !want.has(k)).map(k => k.split('|'));
      for (let i = 0; i < add.length; i += 500) fail((await sb.from('pokedex_visible').insert(add.slice(i, i + 500))).error);
      const delAll = del.filter(([, u]) => !u).map(([e]) => e);
      for (let i = 0; i < delAll.length; i += 200) fail((await sb.from('pokedex_visible').delete().eq('mesa_id', r.mesa).is('user_id', null).in('especie_id', delAll.slice(i, i + 200))).error);
      const byU = {}; del.filter(([, u]) => u).forEach(([e, u]) => (byU[u] ||= []).push(e));
      for (const [u, l] of Object.entries(byU)) for (let i = 0; i < l.length; i += 200) fail((await sb.from('pokedex_visible').delete().eq('mesa_id', r.mesa).eq('user_id', u).in('especie_id', l.slice(i, i + 200))).error);
      fail((await sb.from('config').upsert({ clave: cfgKey('pokedex_evento', r.mesa), valor: !!data.evento })).error);
      return;
    }
    case 'tiradas': {
      const u = r.uid; const cache = tiradasCache[u] ||= new Map();
      const log = data.log || [];
      const nuevos = log.filter(e => !cache.has(e.ts));
      if (nuevos.length) {
        const { data: ins, error } = await sb.from('tiradas').insert(nuevos.map(e => ({ user_id: u, mesa_id: r.mesa, quien: e.quien || '', txt: e.txt, val: e.val, ts: new Date(e.ts).toISOString(), sec: !!e.sec }))).select('id,ts'); fail(error);
        ins.forEach(x => cache.set(new Date(x.ts).getTime(), x.id));
      }
      // Borrados: vaciar el historial, o quitar una tirada concreta (no las que solo salen por el recorte a 50)
      const keep = new Set(log.map(e => e.ts)); const minTs = log.length ? Math.min(...log.map(e => e.ts)) : Infinity;
      const borrar = [...cache.entries()].filter(([ts]) => !keep.has(ts) && (log.length === 0 || ts >= minTs)).map(([, id]) => id);
      if (borrar.length) { fail((await sb.from('tiradas').delete().in('id', borrar)).error); }
      return;
    }
  }
  throw new Error('Escritura no soportada');
}
async function deleteDoc(r) {
  if (r.kind === 'fichas') return fail((await sb.from('fichas').delete().eq('id', r.id).eq('ambito', 'jug')).error);
  if (r.kind === 'master') return fail((await sb.from('fichas').delete().eq('id', r.id).eq('ambito', 'master')).error);
  if (r.kind === 'notas') return fail((await sb.from('notas').delete().eq('id', r.id)).error);
  if (r.kind === 'bitacora') return fail((await sb.from('bitacora').delete().eq('id', r.id)).error);
  throw new Error('Borrado no soportado');
}

/* ---------- API que usa la app ---------- */
function docRef(path) {
  const r = parse(path);
  return {
    id: path.split('/').pop(), path,
    get: async () => docSnap(path.split('/').pop(), await readDoc(r)),
    set: async data => writeDoc(r, data),
    update: async fields => {
      if (r.kind === 'concurso') { const { error } = await sb.rpc('guardar_concurso', { m: r.mesa, parche: fields, completo: false }); return fail(error); }
      if (r.kind !== 'combate') throw new Error('update solo en combate');
      const cur = await readDoc(r); return writeDoc(r, deepMerge(cur, fields));
    },
    delete: async () => deleteDoc(r),
    onSnapshot(next, onErr) {
      const id = path.split('/').pop();
      const run = () => readDoc(r).then(d => next(docSnap(id, d))).catch(e => onErr && onErr(e));
      run(); return watch(TABLES[r.kind], run);
    },
    collection: sub => collectionRef(path + '/' + sub)
  };
}
function collectionRef(path) {
  const r = parse(path);
  const q = {
    path,
    doc: id => docRef(path + '/' + (id || crypto.randomUUID().replace(/-/g, '').slice(0, 16))),
    get: async () => querySnap(await readCollection(r)),
    onSnapshot(next, onErr) {
      const run = () => readCollection(r).then(d => next(querySnap(d))).catch(e => onErr && onErr(e));
      run(); return watch(TABLES[r.kind], run);
    }
  };
  return q;
}
export const db = { doc: docRef, collection: collectionRef };

export function makeUser(session) {
  const u = session.user; const md = u.user_metadata || {}; curUid = u.id;
  let master = null;
  const isMaster = async () => { if (master === null) { const { data } = await sb.rpc('es_dueno'); master = !!data; } return master; }; /* el dueño es Master en todas las mesas */
  return {
    me: async () => ({ id: u.id, name: md.full_name || md.name || u.email, avatarUrl: md.avatar_url || md.picture || '', color: '#888', email: u.email, isOwner: await isMaster(), canEdit: true }),
    id: async () => u.id,
    can: async () => true,
    canEdit: async () => true,
    isOwner: isMaster,
    profiles: async ids => Object.fromEntries(ids.map(i => [i, { id: i, name: '', avatarUrl: '', color: '#888', email: null, isMe: i === u.id, guest: false }]))
  };
}
