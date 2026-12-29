import D from './data.json';
const ATTR = ['FUE','VIT','ENE','SAB','DES','CAR'];
const ATTR_FULL = {FUE:'Fuerza',VIT:'Vitalidad',ENE:'Energía',SAB:'Sabiduría',DES:'Destreza',CAR:'Carisma'};
const RANGOS = D.rangos.map(r=>r[0]);
const CODE = Object.fromEntries(D.rangos.map(r=>[r[0],r[5]]));
const ATTR_PTS=[3,6,10,14,19,24], TAL_PTS=[6,12,18,24,30,36], FREE_MV=[2,2,3,4,5,6];
const TALENTOS = [
  ['Batalla','#d9822b',['Combatir','Precision','Acrobacias','Herramientas']],
  ['Adaptación','#3f9a5a',['Atletismo','Percepcion','Sigilo','Supervivencia']],
  ['Social','#d6578f',['Presencia','Manipulacion','Perspicacia','Interpretacion']],
  ['Intelecto','#3f7fc1',['Teoria','Aplicacion','Compostura','Comprension']]];
const ALL_TAL = TALENTOS.flatMap(c=>c[2]);
const TAL_LABEL = t=>({Precision:'Precisión',Percepcion:'Percepción',Manipulacion:'Manipulación',Interpretacion:'Interpretación',Teoria:'Teoría',Aplicacion:'Aplicación',Comprension:'Comprensión'}[t]||t);
const TYPE_COLOR = {Bicho:'#8a9a1b',Siniestro:'#5a4a42',Dragon:'#5b4fd1',Electrico:'#c99a00',Hada:'#d1609c',Lucha:'#b23a2e',Fuego:'#e0602a',Volador:'#7c8fd6',Fantasma:'#6a4f93',Planta:'#4f9a35',Tierra:'#b08a3c',Hielo:'#3fa3b5',Normal:'#8b8a72',Veneno:'#9a45a0',Psiquico:'#e04f7a',Roca:'#a3903c',Acero:'#7b8b9a',Agua:'#3f7fd6','Sin Tipo':'#777'};
const SPEEDS = Object.keys(D.speed);
// dex: 0 id,1 especie,2 forma,3 t1,4 t2,5 etapa,6 rango,7 tipoMov,8 movBase,9-14 attrs,15-17 hab,18 region,19 ndex
const dexById = new Map(D.dex.map(r=>[r[0],r]));
const dexLabel = r => r[2] && r[2]!==r[1] ? `${r[1]} (${r[2]})` : r[1];
const dexByLabel = new Map(D.dex.filter(r=>r[1]).map(r=>[dexLabel(r),r[0]]));
/* El nombre solo (p. ej. «Ivysaur») también encuentra la forma base, aunque su etiqueta lleve región */
for(const r of D.dex){ if(r[1]&&/_1$/.test(r[0])&&!dexByLabel.has(r[1])) dexByLabel.set(r[1],r[0]); }
/* El catálogo completo de especies viene de Supabase según lo que cada jugador puede ver */
let especiesTimer=null;
function reloadEspecies(){ clearTimeout(especiesTimer); especiesTimer=setTimeout(loadEspecies,300); }
async function loadEspecies(){
  const sb=window.__sb; if(!sb) return;
  const { data, error } = window.__selectEspecies ? await window.__selectEspecies() : await window.__selectAll('especies', 'id,data', ['id']);
  if(error){ console.warn(error); return; }
  for(const row of data){ const t=dexById.get(row.id); if(t&&Array.isArray(row.data)) row.data.forEach((v,i)=>{ t[i]=v; }); }
  dexByLabel.clear(); D.dex.forEach(r=>{ if(r[1]) dexByLabel.set(dexLabel(r),r[0]); });
  buildDexList(); if(S.db) render();
}
const dexTypes = d=>[d[3],d[4]].filter((t,i,a)=>t&&t!=='-'&&a.indexOf(t)===i);
// atk: 0 id,1 nombre,2 tipo,3 clase,4 atributo,5 nivel,6 prec,7 base,8 prio,9 blanco,10 dist,11 efecto,12 RE,13 categoria,14 concurso,15 costos,16 precio MT
const atkById = new Map(D.atk.map(r=>[r[0],r]));
const atkByName = new Map(D.atk.map(r=>[r[1].toLowerCase(),r[0]]));
const habMap = new Map(D.hab.map(r=>[r[0],r[1]]));
const natMap = new Map(D.nat.map(r=>[r[0],r]));
const estMap = new Map(D.estados.map(r=>[r[0],r]));
const EST_F = D.estados.filter(r=>r[2]==='Fisico').map(r=>r[0]);
const EST_M = D.estados.filter(r=>r[2]==='Mental').map(r=>r[0]);
/* Méritos y Defectos del Entrenador. rasgos: 0 nombre,1 M/D,2 categoría,3 valor,4 aplicación,5 efecto,6 incompatible
   rasgoFx: 0 rasgo,1 clave (tal:X, attr:X, vel, ps%, pd, cdRecv:Tipo, salv:Estado, salvM, all, talSoc, nota),2 mod,3 automático,4 condición,5 campo */
const RASGOS = new Map((D.rasgos||[]).map(r=>[r[0],r]));
const RFX = D.rasgoFx||[];
const N_DEF=3, N_MER=6, PTS_LIBRES=5;
const sg = v=>(num(v)>0?'+':num(v)<0?'−':'')+Math.abs(num(v));
const TAL_SOC=['Presencia','Manipulacion','Perspicacia','Interpretacion'];
const nivelGrupo = n=>{ const m=/^(.*) (I{1,3})(?: \(.*\))?$/.exec(n); return m?m[1]:null; };
/* «Vínculo Pokémon» pasó a «Vínculo Pokémon 1»: las fichas guardadas con el nombre viejo se leen como el 1 */
const rasgoAlias=n=>n==='Vínculo Pokémon'?'Vínculo Pokémon 1':n;
function rasgosDe(f){ if(!f||f.tipo!=='E') return []; return [...(f.defectos||[]),...(f.meritos||[])].map(rasgoAlias).filter(n=>RASGOS.has(n)); }
function rasgoFxDe(f){ const s=new Set(rasgosDe(f)); return RFX.filter(x=>s.has(x[0])).map(x=>rasgoFxOp(f,x)); }
/* Méritos y Defectos que piden elegir algo: tipo, sentido, Pokémon del equipo, clima, Talento u objeto */
const SENTIDOS=['Vista','Oído','Olfato','Gusto','Tacto'];
const RASGO_OP={'Sentido Agudo':['sentido','Sentido'],'Rito':['talento','Tirada del ritual'],'Estudioso de un Tipo':['tipo','Tipo'],'Vínculo Pokémon':['pokemon','Pokémon'],'Vínculo Pokémon 1':['pokemon','Pokémon'],'Vínculo Pokémon 2':['pokemon','Pokémon'],'Dominio Elemental':['tipo','Tipo'],
  'Alergia a un Tipo I':['tipo','Tipo'],'Alergia a un Tipo II':['tipo','Tipo'],'Alergia a un Tipo III':['tipo','Tipo'],'Sensible al Clima':['clima','Clima'],'Sensible al Campo':['campo','Campo'],'Afinidad al Clima':['clima','Clima'],'Afinidad al Campo':['campo','Campo'],
  'Fobia I':['texto','Miedo a'],'Fobia II':['texto','Miedo a'],'Fobia III':['texto','Miedo a'],'Odio':['texto','Odia a']};
function rasgoOp(f,n){ for(const k of ['meritos','defectos']){ const arr=f[k]||[]; for(let i=0;i<arr.length;i++) if(rasgoAlias(arr[i])===n){ const v=(((f.rasgoOp||{})[k])||[])[i]; if(v) return v; } } return ''; }
function rasgoOpLabel(f,n,v){ const k=(RASGO_OP[n]||[])[0]; if(k==='talento') return TAL_LABEL(v);
  if(k==='pokemon'){ const t=(S.open?teamOf(S.open):[]).find(x=>x.id===v); return t?charName(t.f):'su Pokémon vinculado'; } return v; }
function rasgoFxOp(f,x){ if(!RASGO_OP[x[0]]) return x; const v=rasgoOp(f,x[0]); if(!v) return x; const y=[...x];
  if(x[0]==='Rito'){ y[1]='tal:'+v; y[4]=`si hace su ritual antes de la tirada de ${TAL_LABEL(v)}`; }
  else y[4]=`${x[4]}: ${rasgoOpLabel(f,x[0],v)}`;
  return y; }
/* Entrenador de un Pokémon (su ficha, o la copia del combate si es del Master) */
function entrenadorDe(f,K){ let src='jug',uid=null; if(K){ [src,uid]=K.split('|'); uid=uid||null; } else if(S.open){ src=S.open.src; uid=S.open.uid; }
  if(src!=='jug'&&src!=='master') return null;
  const x=poolOf(src,uid).find(y=>y.id===f.entrenador); if(x) return x.f;
  return src==='master'?(CB.snaps||{})['master||'+f.entrenador]||null:null; }
/* bono extra de las Órdenes de Comandar por Vínculo Pokémon y Dominio Elemental */
function ordenExtra(f,y){ let b=0; const why=[];
  for(const vn of ['Vínculo Pokémon 1','Vínculo Pokémon 2']){ if(y&&rasgosDe(f).includes(vn)&&rasgoOp(f,vn)===y.id){ const v=vn.endsWith('2')?3:2; b+=v; why.push(`${vn} +${v}`); } }
  const dt=rasgosDe(f).includes('Dominio Elemental')?rasgoOp(f,'Dominio Elemental'):''; if(y&&dt&&tiposDe(y.f).includes(dt)){ b+=2; why.push(`Dominio Elemental (${dt}) +2`); }
  return {b,why}; }
/* suma automática de una clave (sin preguntar) y los rasgos que la causan */
function rasgoAuto(f,key){ let v=0; const src=[]; for(const x of rasgoFxDe(f)) if(x[3]&&x[1]===key){ v+=num(x[2]); src.push(`${x[0]} ${sg(x[2])}`); } return {v,src}; }
/* efectos condicionales que se consultan al tirar */
function rasgoCond(f,keys){ return rasgoFxDe(f).filter(x=>!x[3]&&keys.includes(x[1])&&num(x[2])!==0); }
const condKeysTal = t=>['tal:'+t].concat(TAL_SOC.includes(t)?['talSoc']:[]);
/* bonus de un Talento: su Rango + los rasgos automáticos */
const talBonus = (f,t)=> rb((f.tal||{})[t]) + (f.tipo==='E'?rasgoAuto(f,'tal:'+t).v:0);
/* marca de color: verde si sube, rojo si baja (automático), amarillo si hay condicional */
function rasgoMark(f,autoKey,condKeys){ const a=autoKey?rasgoAuto(f,autoKey):{v:0,src:[]}; const c=condKeys?rasgoCond(f,condKeys):[];
  const tip=[...a.src,...c.map(x=>`${x[0]} ${x[2]===-99?'falla':sg(x[2])}${x[4]?' ('+x[4]+')':''}: se consulta al tirar`)].join(' · ');
  const cls=a.v>0?'rs-up':a.v<0?'rs-down':c.length?'rs-cond':''; return {cls, tip, auto:a.v, cond:c}; }

/* ---------- utilidades ---------- */
const $ = s=>document.querySelector(s);
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v=>{const n=Number(v);return Number.isFinite(n)?n:0};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pct = v=>Math.round(v*100)+'%';
const ri = r=>RANGOS.indexOf(r);
/* Crítico (2026-12-27): el efecto de estado, residual o regeneración sube 1 Rango; Legend es el tope */
const rankUp=(r,on)=>{ const i=ri(r); return on&&i>=0?RANGOS[Math.min(i+1,RANGOS.length-1)]:r; };
const rb = r=>{const i=ri(r);return i<0?0:D.rangos[i][1]};
const hpBase = r=>{const i=ri(r);return i<0?5:D.rangos[i][2]};
const newId = ()=> (crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random()).replace(/[^a-z0-9]/gi,'').slice(0,16);
const TYPE_BG={Normal:'E5DBE3',Fuego:'FF603B',Agua:'49A9F9',Planta:'44B276',Electrico:'FFFF66',Hielo:'66FFFF',Psiquico:'FF00FF',Dragon:'606DCC',Hada:'FF99FF',Lucha:'FF9B09',Volador:'B4C7E7',Veneno:'9933FF',Tierra:'ECB546',Roca:'996600',Bicho:'92D050',Fantasma:'8992D3',Siniestro:'808080',Acero:'B2B2B2','Sin Tipo':'CCCCCC','???':'CCCCCC'};
const RANK_BG={Starter:'B5E7E5',Beginner:'92D050',Amateur:'FEF79A',Elite:'FFC000',Master:'FF5050',Legend:'9966FF'};
const SOCIAL_BG={Dureza:'FFE699',Estilo:'F4B183',Dulzura:'FFCCFF',Astucia:'C5E0B4',Belleza:'B4C7E7'};
const CLASE_C={Fisico:['FF0000','FFCCCC'],Especial:['1F3864','DEEBF7'],Estado:['7030A0','CCCCFF']};
const ATTR_BG={FUE:'E53935',VIT:'8E44AD',ENE:'1E88E5',SAB:'43A047',DES:'F2C200',CAR:'EC6FA8'};
const inkOn=hex=>{const n=parseInt(hex,16),r=n>>16&255,g=n>>8&255,b=n&255;return (0.299*r+0.587*g+0.114*b)>150?'#1a1a1a':'#ffffff'};
const badge=(txt,bg,fg)=>txt?`<span class="chip" style="background:#${bg};color:${fg?'#'+fg:inkOn(bg)}">${esc(txt)}</span>`:'';
const chip = t=>t?badge(t,TYPE_BG[t]||'CCCCCC'):'';
const rankChip = (r,label)=>r&&RANK_BG[r]?badge(label||r,RANK_BG[r]):(r?`<span class="pill">${esc(label||r)}</span>`:'');
const claseChip = c=>CLASE_C[c]?badge(c==='Fisico'?'Físico':c,CLASE_C[c][1],CLASE_C[c][0]):esc(c||'');
const socialChip = x=>SOCIAL_BG[x]?badge(x,SOCIAL_BG[x]):esc(x||'');
const attrChip = k=>ATTR_BG[k]?badge(k,ATTR_BG[k]):esc(k||'');
function selColor(el){ const v=el.value, p=el.dataset.f||'';
  let bg=null;
  if(p==='rango'||/^attr\.\w+\.r$/.test(p)||p.startsWith('tal.')) bg=RANK_BG[v];
  else if(p==='nat'){ const n=natMap.get(v); bg=n?SOCIAL_BG[n[1]]:null; }
  else if(p==='estF'||p==='estM'){ const e=estMap.get(v); bg=e?TYPE_BG[e[1]]:null; }
  else if(p==='tipos.0'||p==='tipos.1') bg=TYPE_BG[v];
  if(bg){ el.style.background='#'+bg; el.style.color=inkOn(bg); el.style.webkitTextFillColor=inkOn(bg); } else { el.style.background=''; el.style.color=''; el.style.webkitTextFillColor=''; } }
function colorSelects(){ document.querySelectorAll('#sheet select[data-f]').forEach(selColor); }
const opts = (list,sel,blank)=> (blank!==undefined?`<option value="">${esc(blank)}</option>`:'')+list.map(o=>`<option${o===sel?' selected':''}>${esc(o)}</option>`).join('');
const optsCode = (sel)=>`<option value="">—</option>`+RANGOS.map(r=>`<option value="${r}"${r===sel?' selected':''}>${CODE[r]}</option>`).join('');
const natOpts = sel=>`<option value="">—</option>`+D.nat.map(n=>`<option value="${esc(n[0])}"${n[0]===sel?' selected':''}>${esc(n[0])}  (+${n[2]} −${n[3]})</option>`).join('');
const short = full=>String(full||'').slice(0,3).toUpperCase();
const pick = a=>a[Math.floor(Math.random()*a.length)];
const d = n=>1+Math.floor(Math.random()*n);
const hhmm = ts=>{try{return new Date(ts).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}catch(e){return ''}};

/* ---------- reglas ---------- */
function attrs(f){
  const o={};
  if(f.tipo==='E'){ for(const k of ATTR){const a=(f.attr||{})[k]||{}; o[k]=rb(a.r)+num(a.b)+rb(f.rango);} return o;}
  const dx=dexById.get(f.especie); if(!dx) return null;
  const nat=natMap.get(f.nat);
  ATTR.forEach((k,i)=>{const a=(f.attr||{})[k]||{};
    const nm = nat? (nat[2]===k?1:nat[3]===k?-1:0):0;
    o[k]=rb(a.r)+num(dx[9+i])+nm+num(a.b)+rb(f.rango)+num((f.evoBon||{})[k]);});
  return o;
}
const deacc = x => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '');
function estModsOf(name){ const e=estMap.get(name); if(!e) return null; const t=String(e[3]); const o={attr:{},prec:0,esq:0,tem:0,cdOwn:{},cdRecv:{},cancel:[],noCrit:false}; let m;
  const re=/Reduce -(\d+) (FUE|VIT|ENE|SAB|DES|CAR)/g; while((m=re.exec(t))) o.attr[m[2]]=(o.attr[m[2]]||0)-Number(m[1]);
  if((m=/Reduce -?(\d+)% Precisi/.exec(t))) o.prec=-Number(m[1]);
  if((m=/(\d+)% la Evasi[oó]n F[ií]sica/.exec(t))) o.esq=-Number(m[1])/100;
  if((m=/(\d+)% la Evasi[oó]n Mental/.exec(t))) o.tem=-Number(m[1])/100;
  if((m=/Sus movimientos de tipo (\S+) reducen (\d+) CD/.exec(t))) o.cdOwn[deacc(m[1])]=-Number(m[2]);
  if((m=/Recibe \+(\d+) CD de movimientos de tipo (\S+?)(?: y (\S+?))?\./.exec(t))) [m[2],m[3]].filter(Boolean).forEach(x=>o.cdRecv[deacc(x)]=Number(m[1]));
  if((m=/Tirada de Precisi[oó]n es mayor a (\d+)/.exec(t))) o.cancel.push({est:name,thr:Number(m[1]),kind:/pierde la acci/.test(t)?'pierde':/cambia de objetivo/.test(t)?'self':'causante'});
  if(/^Pierde su siguiente Acci/.test(t)) o.cancel.push({est:name,thr:0,kind:'aturdido'});
  if(/Rango Cr[ií]tico y el Rango Extra a 0/.test(t)) o.noCrit=true;
  return o; }
function estImmune(f,name){ const e=estMap.get(name); return !!(e&&f.tipo==='P'&&tiposDe(f).includes(e[1])); }
function estEffects(f,key){ const o={attr:{},prec:0,esq:0,tem:0,cdOwn:{},cdRecv:{},cancel:[],noCrit:false,src:{},vel:0,ic:0,resid:{},skipSalv:[],noEst:'',cn:[]};
  for(const n of [f.estF,f.estM].filter(Boolean)){ if(estImmune(f,n)) continue; const m=estModsOf(n); if(!m) continue;
    for(const [k,v] of Object.entries(m.attr)){ o.attr[k]=(o.attr[k]||0)+v; (o.src[k] ||= []).push(n); }
    o.prec+=m.prec; o.esq+=m.esq; o.tem+=m.tem; Object.assign(o.cdOwn,m.cdOwn); Object.assign(o.cdRecv,m.cdRecv); o.cancel.push(...m.cancel); o.noCrit=o.noCrit||m.noCrit; }
  /* resistencias pasivas de los Méritos: −1 CD al daño recibido de un tipo y + a la Salvación de un estado */
  o.salv={}; o.resist=[];
  for(const x of rasgoFxDe(f)){ const [n,k,v]=x;
    if(k.startsWith('cdRecv:')){ const t=k.slice(7); o.cdRecv[t]=num(o.cdRecv[t])+num(v); o.resist.push(`${n}: ${sg(v)} CD de ${t}`); }
    else if(k.startsWith('salv:')){ const e=k.slice(5); o.salv[e]=num(o.salv[e])+num(v); o.resist.push(`${n}: Salvación de ${e} ${sg(v)}`); }
    else if(k==='salvM'){ EST_M.forEach(e=>o.salv[e]=num(o.salv[e])+num(v)); o.resist.push(`${n}: Salvación de estados Mentales ${sg(v)}`); }
    else if(n==='Dominio Elemental'&&/^CD/.test(String(x[5]))){ const t=deacc(rasgoOp(f,n)); if(t){ o.cdOwn[t]=num(o.cdOwn[t])+1; o.resist.push(`${n}: +1 CD a sus movimientos de tipo ${t}`); } } }
  /* climas, campos y entornos: solo en combate */
  const K=key||condKeyOf(f);
  if(f.tipo==='P'&&f.entrenador){ const tr=entrenadorDe(f,K); const t=tr&&rasgosDe(tr).includes('Dominio Elemental')?deacc(rasgoOp(tr,'Dominio Elemental')):''; if(t){ o.cdOwn[t]=num(o.cdOwn[t])+1; o.resist.push(`Dominio Elemental de ${charName(tr)}: +1 CD a sus movimientos de tipo ${t}`); } }
  if(K&&inCombat(K)){ o.cond=condPara(f,K); condAplica(o,f,o.cond); condEquipo(o,f,o.cond); }
  habAplica(o,f,K&&inCombat(K)?K:'');
  return o; }

/* ---------- Habilidades en combate (Habilidades 1.3, hoja «Efectos en combate») ---------- */
/* fila: [habilidad, n, activación, condición, alcance, clave, valor, prob, automatización, nota] */
/* ---------- Objetos: grupos extra, etiquetas de uso, efectos al equipar y al usar ---------- */
/* pre: [Etapa, IDgrupo, Grupo, IDitem, Item, Precio, Rareza, Tipo, Acceso, Efecto, Peso, Otros grupos (IDs con coma), Uso (etiquetas con «·»)] */
const GRUPOS=new Map(); (D.pre||[]).forEach(r=>{ if(!GRUPOS.has(r[1])) GRUPOS.set(r[1],[r[0],r[2]]); });
const otrosGr=r=>String(r[11]||'').split(',').map(s=>s.trim()).filter(id=>GRUPOS.has(id)&&id!==r[1]);
const etapasDe=r=>[r[0],...otrosGr(r).map(id=>GRUPOS.get(id)[0])];
const gruposDe=(r,e)=>[[r[0],r[2]],...otrosGr(r).map(id=>GRUPOS.get(id))].filter(([et])=>!e||et===e).map(([,g])=>g);
const USO_ORD=['Equipable','Usable','En combate','Permanente','Automático','Captura','Evolutivo','Material','Decoración','Comida','Herramienta','Vestimenta','Montura','Servicio','Objeto clave','Exploración','General'];
const usoTags=r=>String((r&&r[12])||'').split('·').map(s=>s.trim()).filter(Boolean);
/* Efectos al equipar: filas con el formato de las Habilidades (el motor de combate ya las aplica) */
const OBJ_EQ=new Map();
{ const eq=(n,...rows)=>OBJ_EQ.set(n.toLowerCase(),rows.map((r,i)=>[n,i+1,r[0],r[1]||'','Propio',r[2],String(r[3]),'','Sí','']));
  const TIPO={'Agua Mística':'Agua','Antiderretir':'Hielo','Arena Fina':'Tierra','Carbón':'Fuego','Cinturón Negro':'Lucha','Colmillo Dragón':'Dragon','Cuchara Torcida':'Psiquico','Flecha Venenosa':'Veneno','Gafas de Sol':'Siniestro','Hechizo':'Fantasma','Imán':'Electrico','Pañuelo Seda':'Normal','Pico Afilado':'Volador','Piedra Dura':'Roca','Polvo Plata':'Bicho','Semilla Milagro':'Planta','Revestimiento Metálico':'Acero','Incienso Marino':'Agua','Incienso Acua':'Agua','Incienso Floral':'Planta','Incienso Roca':'Roca','Incienso Raro':'Psiquico'};
  for(const [n,t] of Object.entries(TIPO)) eq(n,['Siempre','','cdOwn:'+t,1]);
  eq('Cinta Elección',['Siempre','','cdOwn:clase:Fisico',2]); eq('Gafas Elección',['Siempre','','cdOwn:clase:Especial',2]); eq('Pañuelo Elección',['Siempre','','vel',10]);
  eq('Vidasfera',['Siempre','','cdOwn:todos',1]); eq('Chaleco Asalto',['Siempre','','attr:SAB',2]);
  eq('Restos',['Fin de ronda','','curaPS','1/16']); eq('Casco Dentado',['Al recibir un ataque','recibe:contacto','dañoAtacante','1/6']);
  eq('Periscopio',['Siempre','','ic',1]); eq('Lupa',['Siempre','','prec',5]); eq('Piedra Pómez',['Siempre','','vel',5]); eq('Incienso Suave',['Siempre','','evasion',10]);
  eq('Banda Focus',['Mientras se cumpla','psMax','sobrevive1PS','—']); eq('Gafas Protectoras',['Siempre','','inmuneCat:Polvo','—']); }
/* Quién lleva equipado un objeto de la Mochila: it.eq = 'E' (Entrenador) o ids de Pokémon, separados por coma (1 unidad cada uno) */
const eqIds=it=>String((it&&it.eq)||'').split(',').filter(Boolean), eqHas=(it,id)=>eqIds(it).includes(id);
const eqQuita=(it,id)=>{ if(eqHas(it,id)) it.eq=eqIds(it).filter(x=>x!==id).join(','); };
const eqTrim=it=>{ const l=eqIds(it), n=Math.max(0,Math.floor(num(it.cant))); if(l.length>n) it.eq=l.slice(0,n).join(','); }; /* no más portadores que unidades */
/* Grupo de los objetos propios (los que no están en la Tienda): it.gr = ID de grupo, 'EQ' (equipable) u 'OT' (otro) */
const GR_PROPIO=new Map([['EQ',['Propio','Equipable']],['OT',['Propio','Otro']]]);
const GR_EQ=new Set([...GRUPOS.keys()].filter(id=>{ const l=D.pre.filter(r=>r[1]===id); return l.filter(r=>usoTags(r).includes('Equipable')).length*2>l.length; }));
const gruposMoch=(it,r)=>r?[r[1],...otrosGr(r)].map(id=>GRUPOS.get(id)):it.gr?[GRUPOS.get(it.gr)||GR_PROPIO.get(it.gr)].filter(Boolean):[];
const esEquipable=it=>{ if(!it||!it.obj) return false; const r=preNombre(it.obj); return r?usoTags(r).includes('Equipable'):it.gr==='EQ'||GR_EQ.has(it.gr); };
/* objeto que lleva equipado un Pokémon (en la Mochila de su Entrenador) */
function objEquipado(f){ if(!f||f.tipo!=='P'||!f.entrenador) return null; const K=condKeyOf(f); const id=K?K.split('|')[2]:''; if(!id) return null;
  const tr=entrenadorDe(f,K||undefined); const it=tr?(tr.mochila||[]).find(it=>eqHas(it,id)&&it.obj&&num(it.cant)>0):null; return it&&!(f.bayaGast&&f.bayaGast.o===it.obj)?it:null; }
const objRows=f=>{ const it=objEquipado(f); return it?(OBJ_EQ.get(String(it.obj).trim().toLowerCase())||[]):[]; };

/*EVO-BEGIN*/
/* Evoluciones (2026-12-27): D.evo = [origen, destino, Tipo, Condición, Rango requerido] (hoja Evoluciones de la BBDD).
   El rango nunca cambia: solo es prerrequisito (≥). El aviso de dinero no descuenta nada. */
const evoNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const evoCond=c=>String(c||'').replace(/\s*·\s*popup día\/noche/i,'').trim();
const evoMarca=c=>/popup día\/noche/i.test(String(c||''));
const evoHora=c=>/\bde noche\b/i.test(String(c||''))?'noche':/\bde día\b/i.test(String(c||''))?'dia':null;
const evoGen=c=>{ const m=/solo (macho|hembra)/i.exec(String(c||'')); return m?(m[1].toLowerCase()==='macho'?'M':'F'):null; };
const evoNombre=id=>{ const r=dexById.get(id); return r?(r[2]?`${r[1]} (${r[2]})`:r[1]):String(id||''); };
/* Nincada: Shedinja no es una opción (aparece gratis al evolucionar a Ninjask). Tyrogue: la especie la define Ataque (FUE) vs Defensa (VIT). */
const EVO_SHEDINJA=['P0290_1','P0292_1'];
const evoOpciones=f=>{
  if(!f||f.tipo!=='P'||!f.especie) return [];
  let os=D.evo.filter(r=>r[0]===f.especie&&!(r[0]===EVO_SHEDINJA[0]&&r[1]===EVO_SHEDINJA[1]));
  if(f.especie==='P0236_1'){ const A=attrs(f)||{}; const c=Math.sign(num(A.FUE)-num(A.VIT)); const want={1:'P0106_1',0:'P0237_1','-1':'P0107_1'}[c]; os=os.filter(r=>r[1]===want); }
  return os;
};
/* Nombre del objeto que pide la evolución (Objeto o Piedra) */
const evoItemNombre=(c,tipo)=>(tipo==='Objeto'?c.replace(/^Equipando\s+/i,''):c).split(/ \(| o |,/)[0].trim();
/* Objeto o Piedra evolutiva: se consume de la Mochila del entrenador al evolucionar */
function evoConsumir(f,o){
  const nom=evoItemNombre(evoCond(o[3]),o[2]);
  const K=condKeyOf(f)||''; const [src,uid,pid]=K.split('|'); if(!pid) return null;
  const tr=poolOf(src,uid||null).find(y=>y.id===f.entrenador); if(!tr) return null;
  const tf=structuredClone(tr.f), l=tf.mochila||[];
  const i=l.findIndex(it=>eqHas(it,pid)&&it.obj&&evoNorm(it.obj)===evoNorm(nom)); if(i<0) return null;
  l[i].cant=num(l[i].cant)-1; eqQuita(l[i],pid); eqTrim(l[i]); if(l[i].cant<=0) l.splice(i,1);
  saveFicha({src,uid:uid||null,id:tr.id},tf); return nom;
}
/* Requisitos de una fila de evolución para este Pokémon */
function evoReqs(f,o){
  const [,,tipo,cnd,rq]=o, c=evoCond(cnd), mot=[], av=[];
  if(rq&&rq!=='-'&&ri(f.rango)<ri(rq)) mot.push(`Rango ${rq} o más`);
  const g=evoGen(c); if(g&&f.genero!==g) mot.push(g==='M'?'Solo macho':'Solo hembra');
  if(tipo==='Amistad'){ const v=f.expVinc!==undefined?vinOf(f.expVinc):num(f.vinculo); if(v<9) mot.push('Vínculo 9 o más'); }
  else if(tipo==='Objeto'||tipo==='Piedra'){
    const nomTxt=evoItemNombre(c,tipo);
    const it=objEquipado(f); if(!it||evoNorm(it.obj)!==evoNorm(nomTxt)) mot.push(`Llevar equipado ${nomTxt}`); }
  else if(tipo==='Movimiento'){
    const mvs=(f.moves||[]).map(id=>atkById.get(id)).filter(Boolean), t=/tipo (\w+)/i.exec(c);
    if(t){ if(!mvs.some(m=>evoNorm(m[2])===evoNorm(t[1]))) mot.push(`Conocer un movimiento tipo ${t[1]}`); }
    else { const nom=c.replace(/^Conociendo\s+/i,'').split(/ y /)[0].trim(); if(!mvs.some(m=>evoNorm(m[1])===evoNorm(nom))) mot.push(`Conocer ${nom}`); } }
  else if(tipo==='Intercambio') av.push('Requiere intercambio');
  if(/₽/.test(c)) av.push(`Requiere dinero: ${c}`);
  return {ok:!mot.length, mot, av};
}
/* Bono de evolución: +1 en los dos atributos más altos (primera evolución) o en el más alto (siguientes); empates al azar */
function evoAplica(f,o){
  const old=dexById.get(f.especie), nu=dexById.get(o[1]); if(!old||!nu) return null;
  const A=attrs(f)||{};
  const oldH=[old[15],old[16],old[17]]; let idx=oldH.indexOf(f.habilidad); if(idx<0) idx=0;
  const newH=[nu[15],nu[16],nu[17]].filter(x=>x&&x!=='-');
  f.habilidad=newH[Math.min(idx,newH.length-1)]||f.habilidad;
  const primera=!(f.evoHist&&f.evoHist.length);
  const barajar=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
  const orden=barajar(ATTR.map(k=>[k,num(A[k])])).sort((a,b)=>b[1]-a[1]);
  const top=orden.slice(0,primera?2:1).map(x=>x[0]);
  f.evoBon={...(f.evoBon||{})}; top.forEach(k=>{ f.evoBon[k]=num(f.evoBon[k])+1; });
  f.evoHist=[...(f.evoHist||[]),{de:old[0],a:nu[0],bono:top}];
  f.especie=nu[0];
  return {top};
}
/* Especie en la tabla de atributos: base + bono de evolución en verde */
const evoSpTxt=(f,k,base)=>{ const b=num((f&&f.evoBon||{})[k]); return b>0?`${base} <span class="ok" title="Bono de evolución">+${b}</span>`:`${base}`; };
/* Texto de lo que falta: con una sola evolución, todas sus condiciones; con varias, solo el rango mínimo */
function evoFalta(f,os){
  if(os.length===1) return evoReqs(f,os[0]).mot.join(', ');
  const rangos=os.map(o=>o[4]).filter(rq=>rq&&rq!=='-'&&ri(f.rango)<ri(rq));
  if(!rangos.length) return 'Revisa la condición de evolución';
  return `Rango ${rangos.reduce((a,b)=>ri(b)<ri(a)?b:a)} o más`;
}
function evoHTML(f){
  if(!f||f.tipo!=='P') return '';
  const os=evoOpciones(f); if(!os.length) return '';
  const ok=os.some(o=>evoReqs(f,o).ok);
  return `<div class="row" style="margin-top:8px"><button class="btn sm${ok?' pri':''}" data-act="evolve" data-c="evoBtn" ${S.ro||!ok?'disabled':''} title="${ok?'Evolucionar':'Requisitos no cumplidos'}">Evolucionar</button><span class="note">${ok?'Elige la especie a la que evoluciona':'Falta: '+esc(evoFalta(f,os))}</span>${os.filter(o=>o[2]==='Especial').map(o=>`<div class="note" style="width:100%">Requisito: ${esc(evoCond(o[3]))}</div>`).join('')}</div>`;
}
function evoAbrir(f){
  if(isLocked(f)) return;
  const os=evoOpciones(f).map(o=>({o,r:evoReqs(f,o)})).filter(x=>x.r.ok);
  if(!os.length){ showBanner('Esta ficha no cumple los requisitos para evolucionar.'); return; }
  if(os.some(x=>evoMarca(x.o[3]))){
    const m=modalOpen(`<div class="card evo-modal" role="dialog" aria-modal="true" aria-label="Hora de la evolución"><h2>¿Es de día o de noche?</h2><p class="note">Algunas evoluciones dependen de la hora. La app no la verifica: confírmala con el Master.</p><div class="row"><button class="btn pri" data-evo-hora="dia">De día</button><button class="btn pri" data-evo-hora="noche">De noche</button><button class="btn" data-evo-cancel>Cancelar</button></div></div>`);
    m.addEventListener('click',e=>{ const h=e.target.closest('[data-evo-hora]'); if(h){ m.remove(); evoElegir(f,h.dataset.evoHora); } else if(e.target.closest('[data-evo-cancel]')||e.target===m) m.remove(); });
  } else evoElegir(f,null);
}
function evoElegir(f,hora){
  const os=evoOpciones(f).map(o=>({o,r:evoReqs(f,o)})).filter(x=>x.r.ok&&(!hora||!evoMarca(x.o[3])||!evoHora(x.o[3])||evoHora(x.o[3])===hora));
  if(!os.length){ showBanner('Ninguna evolución coincide con esa hora.'); return; }
  const m=modalOpen(`<div class="card evo-modal" role="dialog" aria-modal="true" aria-label="Elegir especie"><h2>Evolucionar ${esc(evoNombre(f.especie))}</h2><p class="note">Elige la especie. Conserva entrenamiento, movimientos y rango. La habilidad sigue el mismo número (1, 2 o 3).</p><div class="evolist" style="display:grid;gap:6px">${os.map((x,i)=>`<button class="btn" data-evo-i="${i}"><b>${esc(evoNombre(x.o[1]))}</b> <span class="note">${esc(evoCond(x.o[3]))}${x.r.av.length?' · '+esc(x.r.av.join(' · ')):''}</span></button>`).join('')}</div><div class="row" style="margin-top:8px"><button class="btn" data-evo-cancel>Cancelar</button></div></div>`);
  m.addEventListener('click',e=>{ const b=e.target.closest('[data-evo-i]'); if(b){ const x=os[+b.dataset.evoI]; m.remove(); evoConfirma(f,x.o,x.r); } else if(e.target.closest('[data-evo-cancel]')||e.target===m) m.remove(); });
}
/* Nincada → Ninjask: Shedinja nace del Nincada (con sus entrenamientos, movimientos y bono) si hay espacio libre en el equipo. Se guarda después de Ninjask, sin cambiar la ficha abierta. */
async function evoAlta(src,f){
  if(!S.canWrite) return;
  if(src==='jug'&&f.enMesa===undefined) f.enMesa=false;
  const r={src,uid:(src==='jug'||src==='nota')?S.uid:null,id:newId()};
  if(src==='jug'||src==='nota') await ensurePlayerDoc();
  putF(r,f); render();
  try{ await S.db.doc(pathOf(r)).set(f); setStatus('Guardado'); }catch(e){ onWriteError(e); }
}
function evoShedinjaDe(antes,K){
  if(!antes.entrenador) return {ok:false,motivo:'sin Entrenador no hay equipo'};
  const [src,uid]=(K||'').split('|'); const fuente=src||'jug';
  const team=teamOf({src:fuente,uid:uid||null,id:antes.entrenador}).filter(p=>p.f.lugar!=='caja');
  if(team.length>=6) return {ok:false,motivo:'el equipo está completo'};
  const sh=structuredClone(antes); delete sh.creado; sh.especie=EVO_SHEDINJA[1]; sh.lugar=''; sh.enMesa=false;
  const old=dexById.get(antes.especie), nu=dexById.get(EVO_SHEDINJA[1]);
  if(old&&nu){ const oH=[old[15],old[16],old[17]]; let idx=oH.indexOf(antes.habilidad); if(idx<0) idx=0; const nH=[nu[15],nu[16],nu[17]].filter(x=>x&&x!=='-'); sh.habilidad=nH[Math.min(idx,nH.length-1)]||antes.habilidad; }
  evoAlta(fuente,sh);
  return {ok:true};
}
function evoConfirma(f,o,r){
  if(isLocked(f)||S.ro) return;
  let gastado=null;
  if(o[2]==='Objeto'||o[2]==='Piedra'){ gastado=evoConsumir(f,o); if(!gastado){ showBanner('No se encontró el objeto evolutivo en la Mochila. No se evolucionó.'); return; } }
  const K=condKeyOf(f)||(S.open?refKey(S.open):'');
  const antes=structuredClone(f);
  const res=evoAplica(f,o); if(!res) return;
  S.formOpen=false; commit(true);
  const sh=o[0]===EVO_SHEDINJA[0]&&o[1]==='P0291_1'?evoShedinjaDe(antes,K):null;
  logRoll(charName(f),`Evoluciona a ${evoNombre(o[1])} · bono +1 en ${res.top.join(' y ')}${gastado?' · consume '+gastado:''}${sh&&sh.ok?' · aparece Shedinja':''}`,null);
  const avS=sh?(sh.ok?'Aparece Shedinja en el equipo, con los entrenamientos del Nincada.':`No aparece Shedinja: ${sh.motivo}.`):'';
  showBanner(`${charName(f)} evoluciona a ${evoNombre(o[1])}.${gastado?' Se consume '+gastado+'.':''}${r.av.length?' Aviso: '+r.av.join(' · '):''}${avS?' '+avS:''}`);
}
/*EVO-END*/
/* Bayas (trabajo/Bayas.xlsx). Equipada, cada una se activa sola una vez y se consume:
   est = estados que cura (lista, 'F' físicos, 'M' mentales, 'todos') · um = se activa por debajo de esa fracción de PS ·
   tipo / clase / sup / crit / ko = defensa ante un golpe · golpe = daña a quien lo golpea con esa clase.
   fx = efecto (aplicarObjeto); req = a mano solo funciona por debajo de esa fracción de PS. */
const BAYA=new Map();
{ const b=(n,o)=>BAYA.set('Baya '+n,o);
  for(const [n,...e] of [['Meloc','Envenenado','Maldito'],['Perasi','Congelado','Aterrado'],['Safre','Quemado','Provocado'],['Zreza','Paralizado','Aturdido'],['Atania','Cegado','Adormilado'],['Caquic','Drenado','Infestado'],['Oram','Aprisionado','Magnetizado','Encantado'],['Pinia','Empapado','Enlodado','Mareado']]) b(n,{est:e,fx:{cura:e}});
  b('Peragu',{est:'F',fx:{cura:'F'}}); b('Latano',{est:'M',fx:{cura:'M'}}); b('Ziuela',{est:'todos',fx:{cura:'todos',inmEst:2}});
  for(const [n,t] of [['Chilan','Normal'],['Caoca','Fuego'],['Pasio','Agua'],['Tamar','Planta'],['Gualot','Eléctrico'],['Rimoya','Hielo'],['Pomaro','Lucha'],['Kebia','Veneno'],['Acardo','Tierra'],['Kouba','Volador'],['Payapa','Psíquico'],['Yecana','Bicho'],['Alcho','Roca'],['Drasi','Fantasma'],['Anjiro','Dragón'],['Dillo','Siniestro'],['Baribá','Acero'],['Hibis','Hada']]) b(n,{tipo:deacc(t)});
  b('Biglia',{clase:'Fisico'}); b('Maranga',{clase:'Especial'}); b('Enigma',{sup:1}); b('Almenda',{crit:1}); b('Perenna',{ko:1});
  b('Aranja',{um:.5,fx:{ps:10}}); b('Zidra',{um:.5,fx:{ps:'1/4'}});
  for(const [n,x] of [['Higog','Picante'],['Pabaya','Ácido'],['Guaya','Amargo'],['Ango','Dulce'],['Wiki','Salado']]) b(n,{um:.5,fx:{ps:'1/3',sab:x}});
  b('Savia',{um:.5,fx:{savia:4}}); b('Áurea',{um:.1,req:.1,fx:{ps:'max'}});
  for(const [n,x] of [['Frambu','Picante'],['Monli','Ácido'],['Rautan','Amargo'],['Aostan','Dulce'],['Mais','Salado']]) b(n,{fx:{entrena:x}});
  b('Sambia',{fx:{entrena:'*',txt:'repite su próxima tirada de entrenamiento y se queda con la mejor'}}); b('Rudion',{fx:{entrena:'*',txt:'su próximo entrenamiento se considera de un Rango menor (mínimo Starter)'}});
  for(const [n,a] of [['Lichi','FUE'],['Gonlan','VIT'],['Yapati','ENE'],['Aricoc','SAB'],['Aslac','DES'],['Plama','CAR']]) b(n,{um:.5,req:.5,fx:{attr:{[a]:2}}});
  b('Jaboca',{golpe:'Fisico'}); b('Magua',{golpe:'Especial'}); b('Chiri',{um:.5,req:.5,fx:{primero:1}}); b('Lagro',{um:.5,req:.5,fx:{prec:2}}); b('Zonlan',{um:.5,req:.5,fx:{ic:1}});
  b('Arabá',{um:.2,req:.2,fx:{attr:{FUE:2,VIT:2,ENE:2,SAB:2,DES:2,CAR:2}}}); }
/* Sabor favorito: el del atributo social de la naturaleza (SOC). El Glosario solo se lo muestra al Master: los jugadores lo descubren usando Bayas */
const SAB_SOC={Dureza:'Picante',Estilo:'Ácido',Belleza:'Amargo',Dulzura:'Dulce',Astucia:'Salado'};
const saborFav=f=>f&&f.tipo==='P'?SAB_SOC[(natMap.get(f.nat)||[])[1]]||'':''; /* un Entrenador no tiene sabor favorito */
const curaDe=(q,e)=>q==='todos'||(Array.isArray(q)?q.includes(e):q==='F'||q==='M'?(estMap.get(e)||[])[2]===(q==='F'?'Fisico':'Mental'):q===e);
const bayaDe=f=>{ const it=objEquipado(f), b=it&&BAYA.get(String(it.obj).trim()); return b?{...b,n:it.obj}:null; };
const inmBaya=f=>!!(f.inmEst&&num(f.inmEst.d)<=num(CB.ronda)&&num(CB.ronda)<=num(f.inmEst.h));
/* Gasta la Baya: queda marcada en el Pokémon (se puede Deshacer) y se descuenta de la Mochila al cambiar la ronda (cobrarBayas) */
function gastarBaya(f,n){ f.bayaGast={o:n,r:num(CB.ronda)}; }
const FIN_R={on:false}; /* true mientras se procesa el fin de ronda: CB.ronda ya es la nueva */
function bayaCheck(f){ if(f.tipo!=='P'||!f.entrenador) return ''; const b=bayaDe(f); if(!b||!b.fx) return ''; const c=calc(f); if(c.act<=0) return '';
  if(b.est?![f.estF,f.estM].some(e=>e&&curaDe(b.est,e)):!(b.um&&c.act<c.ps*b.um)) return '';
  const t=aplicarObjeto({n:b.n,fx:b.fx},f,''); if(/no tiene efecto/.test(t)) return ''; gastarBaya(f,b.n); return `${b.n} se activa sola. ${t}`; }
/* Descuenta de la Mochila las Bayas gastadas. Lo hace una sola cuenta: la del dueño (o el Master con las suyas) */
function cobrarBayas(){ if(!S.canWrite) return; const refs=[...Object.entries(S.fichas[S.uid]||{}).map(([id,f])=>({src:'jug',uid:S.uid,id,f})),...(isMaster()?Object.entries(S.master||{}).map(([id,f])=>({src:'master',uid:null,id,f})):[])];
  for(const x of refs){ const g=x.f&&x.f.bayaGast; if(!g||!g.o) continue; if(inCombat(refKey(x))&&num(CB.ronda)===num(g.r)) continue;
    if(S.open&&S.open.src===x.src&&(S.open.id===x.id||S.open.id===x.f.entrenador)&&document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) continue;
    const pf=structuredClone(x.f); pf.bayaGast=''; const tr=poolOf(x.src,x.uid).find(y=>y.id===x.f.entrenador);
    if(tr){ const tf=structuredClone(tr.f), l=tf.mochila||[]; let i=l.findIndex(it=>eqHas(it,x.id)&&it.obj===g.o); if(i<0) i=l.findIndex(it=>it.obj===g.o);
      if(i>=0){ l[i].cant=num(l[i].cant)-1; eqQuita(l[i],x.id); eqTrim(l[i]); if(l[i].cant<=0) l.splice(i,1); saveFicha({src:x.src,uid:x.uid,id:tr.id},tf); } }
    saveFicha({src:x.src,uid:x.uid,id:x.id},pf); } }
/* Efectos al usar: para = P (Pokémon), E (Entrenador) o * · combate = se puede usar con Comandar › Usar Objeto */
const OBJ_USO=new Map();
{ const u=(n,para,combate,fx)=>OBJ_USO.set(n.toLowerCase(),{n,para,combate,fx});
  for(const [n,v] of [['Poción',20],['Superpoción',60],['Hiperpoción',120],['Agua Fresca',30],['Refresco',50],['Limonada',70],['Leche Mu-Mu',100]]) u(n,'P',true,{ps:v});
  u('Poción Máxima','P',true,{ps:'max'}); u('Restaurar Todo','P',true,{ps:'max',cura:'todos'});
  u('Revivir','P',true,{revive:'1/2'}); u('Revivir Máximo','P',true,{revive:'max'});
  for(const [n,e] of [['Antídoto','Envenenado'],['Antiparalizador','Paralizado'],['Antihielo','Congelado'],['Antiquemar','Quemado'],['Despertar','Adormilado']]) u(n,'P',true,{cura:e});
  u('Cura Total','P',true,{cura:'todos'});
  u('Polvo Energía','P',true,{ps:60,expVinc:-8}); u('Raíz Energía','P',true,{ps:120,expVinc:-8}); u('Polvo Curación','P',true,{cura:'todos',expVinc:-8}); u('Hierba Revivir','P',true,{revive:'max',expVinc:-8});
  u('Éter','P',true,{rep0:1}); u('Baya Zanama','*',true,{rep0:1}); u('Éter Máximo','P',true,{rep0:1,repLibre:1}); u('Elixir','P',true,{sinRep:3}); u('Elixir Máximo','P',true,{sinRep:'combate'});
  u('PP Más','P',false,{movRep:'menos'}); u('PP Máximos','P',false,{movRep:'sin'});
  for(const [n,a] of [['Ataque X','FUE'],['Defensa X','VIT'],['Especial X','ENE'],['Protección Especial','SAB'],['Velocidad X','DES']]) u(n,'P',true,{attr:{[a]:3}});
  u('Precisión X','P',true,{prec:3}); u('Directo','P',true,{ic:2});
  for(const [n,a] of [['Calcio','ENE'],['Carburante','DES'],['Hierro','VIT'],['Más PS','CAR'],['Proteínas','FUE'],['Zinc','SAB']]) u(n,'P',false,{attr:{[a]:1}});
  for(const [n,a] of [['Grana','CAR'],['Algama','FUE'],['Ispero','VIT'],['Meluce','ENE'],['Uvav','SAB'],['Tamate','DES']]) u('Baya '+n,'*',false,{expVinc:8,attr:{[a]:-1}});
  u('Vendas limpias','E',true,{ps:4}); u('Apósito adhesivo','E',true,{ps:1}); u('Desinfectante','E',true,{cura:'todos'});
  for(const n of ['Cápsula habilidad','Chapa plateada','Golosina entrenamiento (unidad)']) u(n,'P',false,{manual:1});
  for(const n of ['Repelente','Superrepelente','Repelente Máximo','Cuerda Huida']) u(n,'*',false,{manual:1});
  u('Poké Muñeco','*',true,{manual:1});
  for(const [n,b] of BAYA) if(b.fx&&!OBJ_USO.has(n.toLowerCase())) u(n,'*',!b.fx.entrena,{...b.fx,...(b.req?{req:b.req}:{})}); }
const usoDe=nombre=>OBJ_USO.get(String(nombre||'').trim().toLowerCase())||null;
/* Aplica el efecto de un objeto a una ficha (la modifica) y devuelve el texto del resultado */
function aplicarObjeto(spec,f,mv){ const fx=spec.fx, out=[], c=calc(f), ps=c.ps, act=c.act, nm=charName(f); const baya=BAYA.has(spec.n);
  if(baya&&act<=0) return `${nm} está debilitado: ${spec.n} no tiene efecto.`;
  if(fx.req&&act>=ps*fx.req) return `${nm} tiene ${Math.round(fx.req*100)} % de sus PS o más: ${spec.n} no tiene efecto.`;
  if(baya&&fx.cura&&![f.estF,f.estM].some(e=>e&&curaDe(fx.cura,e))) return `${nm} no tiene un estado que cure: ${spec.n} no tiene efecto.`;
  if(fx.revive){ if(act>0) return `${nm} no está debilitado: ${spec.n} no tiene efecto.`; const v=fx.revive==='max'?ps:Math.floor(ps/2); f.dano=ps-v; out.push(`se reanima con ${v} PS`); }
  else if(fx.ps){ if(act<=0) return `${nm} está debilitado: ${spec.n} no tiene efecto (necesita Revivir).`;
    if(num(f.dano)<=0&&!fx.cura) return `${nm} tiene los PS completos: ${spec.n} no tiene efecto.`;
    const fav=fx.sab&&saborFav(f)===fx.sab; if(fav) out.push('le encanta su sabor'); const v=fx.ps==='max'?num(f.dano):fav?Math.floor(ps/2):fx.ps==='1/4'?Math.floor(ps/4):fx.ps==='1/3'?Math.floor(ps/3):num(fx.ps); const real=Math.min(num(f.dano),Math.max(0,v)); f.dano=num(f.dano)-real; out.push(`recupera ${real} PS`); }
  if(fx.cura){ const l=[f.estF,f.estM].filter(Boolean); const q=l.filter(e=>curaDe(fx.cura,e));
    if(q.length){ q.forEach(e=>{ if(f.estF===e){ f.estF=''; if(f.estFx) delete f.estFx.F; } if(f.estM===e){ f.estM=''; if(f.estFx) delete f.estFx.M; } }); out.push(`se cura de ${q.join(' y ')}`); }
    else out.push(fx.cura==='todos'?'no tenía estados alterados':`no estaba ${fx.cura}`); }
  if(fx.inmEst){ f.inmEst={d:num(CB.ronda),h:num(CB.ronda)+fx.inmEst-1}; out.push(`es inmune a estados durante ${fx.inmEst} rondas`); }
  if(fx.savia){ f.savia=fx.savia; out.push(`recuperará 1/8 de sus PS al final de ${fx.savia} rondas`); }
  if(fx.primero){ f.primero=num(CB.ronda)+(FIN_R.on?0:1); out.push(`actúa primero en la ronda ${f.primero}`); }
  if(fx.entrena){ const fav=saborFav(f)===fx.entrena; out.push(fx.txt||`${fav?'le encanta su sabor: +3':'+1'} a su próxima tirada de entrenamiento`); }
  if(fx.rep0){ f.rep={}; out.push('su contador de repeticiones vuelve a 0'); }
  if(fx.repLibre){ f.repLibre=1; out.push('su siguiente repetición no penaliza'); }
  if(fx.sinRep){ f.sinRepHasta=fx.sinRep==='combate'?9999:num(CB.ronda)+fx.sinRep-1; out.push(fx.sinRep==='combate'?'no sufre penalización por repetir en el resto del combate':`no sufre penalización por repetir durante ${fx.sinRep} rondas`); }
  if(fx.movRep){ const m=atkById.get(mv); if(!m) return `Elige un movimiento para ${spec.n}.`; f.movRep={...(f.movRep||{}),[mv]:fx.movRep}; out.push(fx.movRep==='sin'?`${m[1]} ya no sufre penalización por repetición`:`${m[1]} penaliza la repetición como un movimiento de 1 Rango menos`); }
  if(fx.attr) for(const [k,v] of Object.entries(fx.attr)){ const d=bumpAttr(f,k,v); out.push(`${d?sg(d):'±0'} ${k}`); }
  if(fx.prec){ const p0=num(f.prec), p1=clamp(p0+fx.prec,-6,6); f.prec=p1; out.push(`Precisión ${sg((p1-p0)*5)} %`); }
  if(fx.ic){ f.ic=clamp(num(f.ic)+fx.ic,0,5); out.push(`+${fx.ic} al Índice de Crítico`); }
  if(fx.expVinc&&f.tipo==='P'){ syncVinc(f); f.expVinc=num(f.expVinc)+fx.expVinc; syncVinc(f); out.push(`Exp. Vínculo ${sg(fx.expVinc)} (queda en ${f.expVinc}; Vínculo ${f.vinculo})`); }
  if(fx.manual) out.push('aplica el efecto a mano');
  return `${nm}: ${out.join(', ')}.`; }
/* objetivos posibles de un objeto: el Entrenador y su equipo (no los de la caja) */
function usoObjetivos(spec,ref,tf){ const l=[]; if(spec.para!=='P') l.push({id:'E',f:tf,ref}); if(spec.para!=='E') teamOf(ref).filter(p=>p.f.lugar!=='caja').forEach(p=>l.push({id:p.id,f:p.f,ref:{src:ref.src,uid:ref.uid,id:p.id}})); return l; }
/* Usar un objeto de la Mochila del Entrenador abierto; gasta 1 unidad */
function usarObjeto(i,tid,mv){ const ref=S.open, f=structuredClone(S.cur); const it=(f.mochila||[])[i]; if(!it||num(it.cant)<1) return; const spec=usoDe(it.obj); if(!spec) return;
  const obj=usoObjetivos(spec,ref,f).find(o=>o.id===tid); if(!obj) return;
  if(spec.combate&&!isMaster()&&inCombat(obj.id==='E'?refKey(ref):refKey(obj.ref))){ showBanner('En combate, los objetos los usa el Entrenador con su Acción: Combate › Comandar › Usar Objeto.'); return; }
  let txt=''; if(obj.id==='E') txt=aplicarObjeto(spec,f,mv);
  else { const k=refKey(obj.ref); if(inCombat(k)) txt=mutate(k,pf=>aplicarObjeto(spec,pf,mv)); else { const pf=structuredClone(obj.f); txt=aplicarObjeto(spec,pf,mv); saveFicha(obj.ref,pf); } }
  if(/no tiene efecto|Elige un movimiento/.test(txt)){ showBanner(txt); return; }
  it.cant=num(it.cant)-1; eqTrim(it); if(it.cant<=0){ f.mochila.splice(i,1); }
  saveFicha(ref,f); logRoll(charName(f),`Usa ${spec.n}: ${txt}`,null); if(spec.fx.expVinc&&obj.id!=='E') logBitVinculo(obj,txt); showBanner(`${spec.n}: ${txt}`); T.useI=null; renderSheet(); }
/* Un objeto que cambia Exp. Vínculo deja una nota en la Bitácora (misma forma que la Herramienta Experiencia), sin abrirla */
function logBitVinculo(obj,txt){ if(!S.canWrite||!S.db) return; const hoy=new Date().toISOString().slice(0,10); const f={autor:S.uid,vis:'todos',titulo:`Exp. Vínculo · ${hoy}`,clase:'Experiencia',fecha:hoy,texto:`${charName(obj.f)} — ${txt}`,creado:new Date().toISOString()}; const r={src:'bit',uid:null,id:newId()}; putF(r,f); S.db.doc(pathOf(r)).set(f).catch(e=>onWriteError(e)); }
function usoHTML(i,it,span){ const spec=usoDe(it.obj); const objs=usoObjetivos(spec,S.open,S.cur); if(!objs.some(o=>o.id===T.useT)) T.useT=(objs[0]||{}).id||'';
  const sel=objs.find(o=>o.id===T.useT); const mvs=spec.fx.movRep&&sel?(sel.f.moves||[]).map(id=>atkById.get(id)).filter(Boolean):[];
  return `<tr class="fx"><td colspan="${span}"><div class="row usepanel">
    <div class="usebox"><div class="note" style="margin-bottom:6px">¿Quién usa ${esc(it.obj)}?</div><div class="usegrid" role="group" aria-label="Objetivo de ${esc(it.obj)}">${objs.map(o=>{ const c=calc(o.f), es=[o.f.estF,o.f.estM].filter(Boolean); return `<button class="btn useobj" data-act="useT" data-t="${esc(o.id)}" aria-pressed="${o.id===T.useT}"><b>${esc(charName(o.f))}</b><span class="note">${o.id==='E'?'Entrenador · ':''}PS ${c.act}/${c.ps}${es.length?' · '+esc(es.join(' y ')):''}</span></button>`; }).join('')}</div>
    ${(spec.fx.sab||(spec.fx.entrena&&spec.fx.entrena!=='*'))?'<p class="note" style="margin:6px 0 0">El Entrenador no tiene sabor favorito: siempre recibe el efecto base.</p>':spec.fx.expVinc&&spec.para==='*'?'<p class="note" style="margin:6px 0 0">Al Entrenador solo le cambia el Atributo: no tiene Vínculo.</p>':''}</div>
    ${spec.fx.movRep?`<label class="f" style="min-width:200px">Movimiento<select id="useM">${mvs.map(m=>`<option value="${m[0]}"${m[0]===T.useM?' selected':''}>${esc(m[1])}</option>`).join('')}</select></label>`:''}
    <button class="btn pri" data-act="useYes" data-i="${i}" ${sel?'':'disabled'}>Usar${sel?` en ${esc(charName(sel.f))}`:''}</button><button class="btn" data-act="useNo">Cancelar</button>
    <span class="note">${esc(it.efecto||'')}</span></div></td></tr>`; }
const HFX=new Map(); for(const r of (D.habFx||[])) if(r[8]==='Sí'||r[8]==='Botón'){ if(!HFX.has(r[0])) HFX.set(r[0],[]); HFX.get(r[0]).push(r); }
const hval=v=>{ const n=Number(String(v??'').replace(/−/g,'-').replace(',','.').replace(/^×/,'').replace(/\s*%$/,'')); return Number.isFinite(n)?n:0; };
const habOf=f=>f?(f.tipo==='P'&&f.estM==='Mareado'?'Tumbos':f.habAnul?'':(f.habilidad||'')):''; /* Mareado reemplaza la Habilidad por Tumbos mientras dure */
const habRowsOf=(f,acts)=>[...(HFX.get(habOf(f))||[]),...objRows(f)].filter(r=>!acts||acts.includes(r[2])); /* + el objeto equipado (OBJ_EQ) */
const PASIVA=['Siempre','Mientras se cumpla'];
function habCondOk(c,f,key,x){ return !c||String(c).split('+').every(p=>habCond1(p,f,key,x||{})); }
function habCond1(c,f,key,x){ let m;
  if(c==='estado') return !!(f.estF||f.estM);
  if((m=/^estado:(\w+)$/.exec(c))) return f.estF===m[1]||f.estM===m[1];
  if(c==='ps<=1/3') return psFrac(f)<=1/3; if(c==='ps<1/2') return psFrac(f)<VIDA_BAJA; if(c==='vida:baja') return psFrac(f)<VIDA_BAJA; if(c==='vida:critica') return psFrac(f)<VIDA_CRIT; if(c==='psMax') return psFrac(f)>=1;
  if((m=/^(clima|campo|entorno):(.+)$/.exec(c))){ if(!key||!inCombat(key)) return false; const P=condPara(f,key); return m[2]==='cualquiera'?!!P[m[1]]:P[m[1]]===m[2]; }
  if(c==='ronda=1') return num(CB.ronda)<=1; if(c==='ronda<=5') return num(CB.ronda)<=5;
  if((m=/^rival:(\w+)$/.exec(c))) return !!key&&combatants().some(y=>!aliados(y.key,key)&&(y.f.estF===m[1]||y.f.estM===m[1]));
  if((m=/^blanco:(\w+)$/.exec(c))) return !!x.blanco&&(x.blanco.estF===m[1]||x.blanco.estM===m[1]);
  if(c==='mov:contacto') return !!x.mov&&/^contacto/i.test(String(x.mov[10]));
  if((m=/^mov:(.+)$/.exec(c))) return !!x.mov&&m[1].split('/').some(n=>deacc(n)===deacc(x.mov[1]));
  if(c.startsWith('recibe:')){ const r=x.recibe; if(!r) return false; const q=c.slice(7);
    if(q==='contacto') return /^contacto/i.test(String(r.mov[10])); if(q==='critico') return !!r.crit;
    if((m=/^clase:(\w+)$/.exec(q))) return deacc(r.mov[3])===deacc(m[1]); if((m=/^cat:(\w+)$/.exec(q))) return hasCat(r.mov,m[1]);
    if((m=/^tipo:(.+)$/.exec(q))) return m[1].split('/').some(t=>deacc(t)===deacc(r.tipo));
    if(q==='mismoTipo') return tiposDe(f).includes(deacc(r.tipo)); return false; }
  if(c==='debilitado') return !!x.ko; if(c==='cruza:ps<1/2') return !!x.cruza; if(c==='rivalBaja') return !!x.rivalBaja;
  return false; }
/* Filas pasivas que alcanzan a esta ficha (las suyas y las de otros combatientes según su Alcance) */
function habPasivas(f,key){ const out=[];
  for(const r of habRowsOf(f,PASIVA)) if(['Propio','Equipo','Todos'].includes(r[4])&&habCondOk(r[3],f,key,{})) out.push(r);
  if(key) for(const y of combatants()){ if(y.key===key) continue; for(const r of habRowsOf(y.f,PASIVA)){ const a=r[4];
      const ok=(a==='Aliados'||a==='Equipo')?aliados(y.key,key):a==='Rivales'?!aliados(y.key,key):(a==='Todos'||a==='Todos los demás');
      if(ok&&habCondOk(r[3],y.f,y.key,{})) out.push(r); } }
  return out; }
const bestAttr=f=>{ const A=attrs(f)||{}; return ATTR.reduce((a,z)=>num(A[z])>num(A[a])?z:a,ATTR[0]); };
function habAplica(o,f,key){
  o.hk=[]; o.inmEst=new Map(); o.salvMul={}; o.residMod={};
  for(const r of habPasivas(f,key)){ const k=r[5], v=r[6], nm=r[0]; let m;
    const at=(a,val)=>{ if(!key&&(D.hab.find(h=>h[0]===nm)||[])[3]!=='Ficha (automático)') return; /* 2026-12-17: un bono de combate solo existe en combate */ o.attr[a]=(o.attr[a]||0)+val; (o.src[a] ||= []).push(nm); o.cn.push(`${nm} ${sg(val)} ${a}`); };
    if((m=/^attr:(FUE|VIT|ENE|SAB|DES|CAR)$/.exec(k))) at(m[1],hval(v));
    else if(k==='attr:max') at(bestAttr(f),hval(v));
    else if(k==='evasion'){ o.esq+=hval(v)/100; o.tem+=hval(v)/100; o.cn.push(`${nm} ${sg(hval(v))} % Evasión`); }
    else if(k==='prec'){ o.prec+=hval(v); o.cn.push(`${nm} ${sg(hval(v))} % Precisión`); }
    else if(k==='ic'){ o.ic+=hval(v); o.cn.push(`${nm} +${hval(v)} IC`); }
    else if(k==='vel'){ o.vel+=hval(v); }
    else if((m=/^cdOwn:([^:→]+)$/.exec(k))&&!['todos','super','critico','conRE','siguiente','base<=6'].includes(m[1])){ const t=deacc(m[1]); o.cdOwn[t]=num(o.cdOwn[t])+hval(v); }
    else if((m=/^cdRecv:([^:]+)$/.exec(k))&&!['todos','super'].includes(m[1])){ const t=deacc(m[1]); o.cdRecv[t]=num(o.cdRecv[t])+hval(v); }
    else if((m=/^inmuneEst:(.+)$/.exec(k))) o.inmEst.set(m[1],nm);
    else if((m=/^salv:(\w+)$/.exec(k))) o.salvMul[m[1]]=hval(v)||2;
    else if((m=/^residual:(\w+)$/.exec(k))) o.residMod[m[1]]=String(v);
    else o.hk.push({k,v:String(v),nm});
  } }
const hkOf=(em,re)=>((em&&em.hk)||[]).filter(h=>re.test(h.k));
/* CD, Precisión, Prioridad, tipo y STAB que la Habilidad del atacante da a un movimiento */
function habMov(m,em){
  const o={tipo:m[2],cd:0,prec:0,prio:num(m[8]),stab:null,notes:[],golpea:[],ignEv:false,siempre:false,reMul:null,changed:false};
  for(const h of hkOf(em,/^tipoMov:/)){ const [a,b]=h.k.slice(8).split('→'); const ok=a==='todos'||(a==='cat:Sonido'?hasCat(m,'Sonido'):deacc(a)===m[2]);
    if(ok&&deacc(b)!==o.tipo){ o.tipo=deacc(b); o.changed=true; o.notes.push(`${h.nm}: pasa a ${b}`); } }
  if(m[3]!=='Estado') for(const h of hkOf(em,/^cdOwn:/)){ const q=h.k.slice(6), v=hval(h.v); let ok=false;
    if(q==='todos') ok=true; else if(q==='cat:Contacto') ok=/^contacto/i.test(String(m[10])); else if(q.startsWith('cat:')) ok=hasCat(m,q.slice(4));
    else if(q.startsWith('clase:')) ok=deacc(m[3])===deacc(q.slice(6)); else if(q==='base<=6') ok=typeof m[7]==='number'&&m[7]<=6;
    else if(q==='conRE') ok=typeof m[12]==='number'; else if(q.includes('→')) ok=o.changed&&deacc(q.split('→')[1])===o.tipo;
    if(ok){ o.cd+=v; o.notes.push(`${h.nm} ${sg(v)} CD`); } }
  for(const h of hkOf(em,/^prec:clase:/)) if(deacc(m[3])===deacc(h.k.split(':')[2])){ o.prec+=hval(h.v); o.notes.push(`${h.nm} ${sg(hval(h.v))} % Precisión`); }
  for(const h of hkOf(em,/^prioridad:/)){ const q=h.k.slice(10); const ok=q==='todos'||(q==='Estado'?m[3]==='Estado':/^curaci/.test(q)?hasCat(m,'Curacion'):deacc(q)===o.tipo); if(ok) o.prio+=hval(h.v); }
  for(const h of hkOf(em,/^stab$/)) o.stab=hval(h.v);
  for(const h of hkOf(em,/^golpea:/)){ const [a,b]=h.k.slice(7).split('→'); if(a.split(',').some(t=>deacc(t)===o.tipo)) o.golpea.push(deacc(b)); }
  o.ignEv=hkOf(em,/^ignoraEvasion$/).length>0; o.siempre=hkOf(em,/^siempreGolpea$/).length>0;
  for(const h of hkOf(em,/^re$/)) o.reMul=hval(h.v)===0?0:2;
  return o; }
/* «No le reducen atributos» (Cuerpo Puro, Humo Blanco, Guardia Metálica: clave noBajaAttr:atributos o :todos) o solo uno (Corte Fuerte, Sacapecho) */
const noBaja=(rows,k)=>rows.some(r=>r[5]==='noBajaAttr:todos'||r[5]==='noBajaAttr:atributos'||r[5]==='noBajaAttr:'+k);
const reflejaBaja=rows=>rows.find(r=>r[5]==='reflejaBaja');
function bumpAttr(f,k,v){ f.attr ||= blankAttr(); f.attr[k] ||= {r:'',b:0}; const b0=num(f.attr[k].b), b1=clamp(b0+v,-6,6); f.attr[k].b=b1; if(b1<b0) f.bajaR=num(CB.ronda); return b1-b0; }
/* 2026-12-16: un bono de combate de una Habilidad (Herbívoro, Colector, Tenacidad…) no es permanente: queda en f.tmpAttr, se ve en la columna Bonus y se suma al Total; se borra al terminar el combate. Las de Aplicación «Ficha (automático)» siguen siendo permanentes. */
/* bono temporal de Habilidades de combate: lo que da la app en combate + lo acumulado en tmpAttr */
function tempSum(f,em,k){ return num(((em&&em.attr)||{})[k])+((f.tmpAttr&&f.tmpAttr[k])||[]).reduce((a,x)=>a+x.v,0); }
function tempT(f,k){ return tempSum(f,calc(f).em,k); }
function habBump(f,k,v,why){ const ap=(D.hab.find(h=>h[0]===why)||[])[3]; if(ap==='Ficha (automático)') return bumpAttr(f,k,v); f.tmpAttr ||= {}; const L=(f.tmpAttr[k]||[]).slice(); const b0=L.reduce((a,x)=>a+x.v,0), b1=clamp(b0+v,-6,6); if(b1!==b0) L.push({n:why,v:b1-b0}); f.tmpAttr[k]=L; return b1-b0; }
/* Cambia un atributo por una Habilidad (respeta «No le reducen» y Simple/Respondón) */
function habAttr(f,k,v,why,riv){ if(k==='max') k=bestAttr(f); if(k==='azar') k=pick(ATTR);
  const own=habRowsOf(f);
  if(v<0&&riv&&noBaja(own,k)) return `${charName(f)}: ${habOf(f)} impide bajar ${k}`;
  const rf=v<0&&typeof riv==='string'?reflejaBaja(own):null;
  if(rf&&combatant(riv)){ let n=''; mutate(riv,af=>{ n=habAttr(af,k,v,`${rf[0]} de ${charName(f)}`,true); }); return `${charName(f)}: ${rf[0]} devuelve la baja de ${k}${n?' → '+n:''}`; }
  const ca=own.find(r=>r[5]==='cambiosAttr'); if(ca) v=ca[6]==='×2'?v*2:-v;
  const d=habBump(f,k,v,why); let t=`${charName(f)} ${d?sg(d):'±0'} ${k} (${why})`;
  if(riv&&d<0) for(const r of habRowsOf(f,['Al cambiar atributos'])) if(r[3]==='rivalBaja'){ const mm=/^attr:(\w+)$/.exec(r[5]); if(mm){ const d2=habBump(f,mm[1],hval(r[6]),r[0]); t+=` · ${r[0]}: ${sg(d2)} ${mm[1]}`; } }
  return t; }
function rollResid(rank){ const dd=dice(clamp(ri(rank||'Starter')+2,1,24)); const rl=rollDice(dd); return {t:rl.t,txt:`${dd} [${rl.r.join(', ')}]`}; }

/* ---------- climas, campos y entornos (Condiciones de campo) ---------- */
const COND_TIPO={'Tormenta de Arena':'Roca',Granizo:'Hielo',Llovizna:'Agua','Sol Intenso':'Fuego',Miasma:'Veneno',Plaga:'Bicho',Penumbra:'Siniestro',Ectoplasma:'Fantasma','Campo Eléctrico':'Electrico','Campo de Hierba':'Planta','Campo Psíquico':'Psiquico','Campo de Niebla':'Hada','Campo Magnético':'Acero',Alboroto:'Normal','Turbulencia Ancestral':'Dragon','Arena de Combate':'Lucha',Lodazal:'Tierra','Viento Afín':'Volador','Arcoíris':''};
const COND_CLS={clima:'Clima',campo:'Campo',entorno:'Entorno'};
/* +1 CD al primer tipo y −1 CD al segundo */
const COND_CD={Llovizna:['Agua','Fuego'],'Sol Intenso':['Fuego','Agua'],Plaga:['Bicho','Fantasma'],Penumbra:['Siniestro','Bicho'],Ectoplasma:['Fantasma','Siniestro'],'Campo Eléctrico':['Electrico'],'Campo de Hierba':['Planta'],'Campo Psíquico':['Psiquico'],'Campo de Niebla':['Hada','Dragon'],'Turbulencia Ancestral':['Dragon','Hada']};
const COND_EV={Plaga:'Siniestro',Penumbra:'Fantasma',Ectoplasma:'Bicho'};
const condRow=n=>CONDS.find(r=>r[0]===n);
const condsDe=cls=>CONDS.filter(r=>r[1].startsWith(COND_CLS[cls]));
const condCls=n=>{ const r=condRow(n); return !r?'':r[1].startsWith('Clima')?'clima':r[1].startsWith('Campo')?'campo':'entorno'; };
const condDur=n=>/^(Viento Afín|Arcoíris)$/.test(n)?4:5;
/* Aliados: mismo Equipo (1 a 4) en Combate; «Sin Equipo» solo es aliado de sí mismo */
const eqOf=k=>num((CB.eq||{})[k]);
const aliados=(a,b)=>!!a&&!!b&&(a===b||(eqOf(a)>0&&eqOf(a)===eqOf(b)));
/* Habilidad activa (Mareado la reemplaza por Tumbos) */
const habDe=f=>deacc(habOf(f)).toLowerCase();
const CKEY=new WeakMap();
function condKeyOf(f){ if(!f) return ''; const k=CKEY.get(f); if(k) return k; if(f===S.cur&&S.open&&S.open.src!=='hist') return refKey(S.open); return ''; }
function condActivas(){ const C=CB.cond||{}, o={}; for(const k of ['clima','campo','entorno']) if(C[k]&&C[k].n) o[k]=C[k]; return o; }
const anulaClima=()=>combatants().find(x=>['aclimatacion','esclusadeaire'].includes(habDe(x.f)));
function condPara(f,key){
  const A=condActivas(), h=habDe(f);
  const clima=A.clima&&!anulaClima()?A.clima.n:'';
  const campo=A.campo&&h!=='levitacion'?A.campo.n:''; /* Levitación no recibe los efectos de los campos */
  const enSuelo=!tiposDe(f).includes('Volador')&&h!=='levitacion';
  const ent=A.entorno||null;
  return {clima, campo, entorno:ent?ent.n:'', aliado:ent&&ent.by?aliados(key,ent.by):null, rival:!!(ent&&ent.by&&!aliados(key,ent.by)), enSuelo, h, key, climaMov:h==='megasolar'?'Sol Intenso':clima};
}
function condAplica(o,f,P){
  const T=tiposDe(f), h=P.h;
  const add=(k,v,why)=>{ o.attr[k]=(o.attr[k]||0)+v; (o.src[k] ||= []).push(why); o.cn.push(`${why} ${sg(v)} ${k}`); };
  const ev=(v,why)=>{ o.esq+=v; o.tem+=v; o.cn.push(`${why} ${v>0?'+':'−'}${Math.abs(v*100)} % Evasión`); };
  const cd=(t,v,why)=>{ o.cdOwn[t]=num(o.cdOwn[t])+v; };
  const est=n=>[f.estF,f.estM].includes(n);
  { /* también a los Entrenadores */
    if(P.clima==='Tormenta de Arena'&&T.includes('Roca')) add('SAB',2,'Tormenta de Arena');
    if(P.clima==='Granizo'&&T.includes('Hielo')) add('SAB',2,'Granizo');
    if(P.campo==='Campo Magnético'&&T.includes('Acero')){ add('VIT',1,'Campo Magnético'); add('SAB',1,'Campo Magnético'); }
    if(COND_EV[P.clima]&&T.includes(COND_EV[P.clima])) ev(-0.10,P.clima);
    if(P.campo==='Arena de Combate'){ o.ic+=1; o.cn.push('Arena de Combate +1 IC'); }
    if(P.entorno==='Lodazal'&&P.rival) o.cn.push('Lodazal: se desplaza a la mitad');
  }
  for(const n of [P.clima,P.campo]){ const t=COND_CD[n]; if(!t) continue; cd(t[0],1,n); if(t[1]) cd(t[1],-1,n); }
  if(P.entorno==='Viento Afín'&&P.aliado){ add('DES',3,'Viento Afín'); o.vel+=10; }
  /* potencia al estado */
  if(P.entorno==='Lodazal'&&est('Enlodado')) add('DES',-2,'Lodazal (Enlodado)');
  if(P.clima==='Penumbra'&&est('Cegado')){ o.prec-=10; o.cn.push('Penumbra (Cegado) −10 % Precisión'); }
  if(P.entorno==='Viento Afín'&&est('Mareado')){ o.prec-=10; o.cn.push('Viento Afín (Mareado) −10 % Precisión'); }
  const thr={Paralizado:P.campo==='Campo Eléctrico'?30:0,Adormilado:P.campo==='Campo Psíquico'?30:0,Infestado:P.clima==='Plaga'?40:0};
  o.cancel=o.cancel.map(c=>thr[c.est]?{...c,thr:thr[c.est]}:c);
  if(P.campo==='Campo Magnético'&&est('Magnetizado')) for(const t of ['Electrico','Roca']) o.cdRecv[t]=num(o.cdRecv[t])+1;
  if(P.clima==='Granizo') o.salv.Congelado=num(o.salv.Congelado)-10;
  if(P.campo==='Turbulencia Ancestral') o.salv.Aterrado=num(o.salv.Aterrado)-10;
  if(P.clima==='Tormenta de Arena') o.resid.Aprisionado=1;
  if(P.clima==='Sol Intenso') o.resid.Quemado=1;
  if(P.clima==='Miasma') o.resid.Envenenado=1;
  if(P.clima==='Ectoplasma') o.resid.Maldito=1;
  if(P.clima==='Llovizna') o.skipSalv.push('Empapado');
  if(P.campo==='Campo de Niebla') o.skipSalv.push('Encantado');
  if(P.campo==='Arena de Combate') o.skipSalv.push('Provocado');
  /* Habilidades que dependen del clima o del campo */
  if(!h) return;
  const name=(D.hab.find(r=>deacc(r[0]).toLowerCase()===h)||[f.habilidad])[0];
  const up=(c,k,v)=>{ if(c) add(k,v,name); };
  up(P.clima==='Sol Intenso'&&h==='clorofila','DES',3); up(P.clima==='Llovizna'&&h==='nadorapido','DES',3);
  up(P.clima==='Granizo'&&h==='quitanieves','DES',3); up(P.clima==='Tormenta de Arena'&&h==='impetuarena','DES',3);
  up(P.campo==='Campo Eléctrico'&&h==='colasurf','DES',3); up(P.clima==='Sol Intenso'&&h==='latidooricalco','FUE',2);
  up(P.campo==='Campo Eléctrico'&&h==='motorhadronico','ENE',2); up(P.clima==='Sol Intenso'&&h==='podersolar','ENE',2);
  up(P.entorno==='Viento Afín'&&h==='surcavientos','FUE',1);
  if((P.campo==='Campo Eléctrico'&&h==='cargacuark')||(P.clima==='Sol Intenso'&&h==='paleosintesis')){ const A=attrs(f)||{}; const best=ATTR.reduce((a,k)=>num(A[k])>num(A[a])?k:a,ATTR[0]); add(best,2,name); }
  if(P.clima==='Granizo'&&h==='mantoniveo') ev(0.10,name);
  if(P.clima==='Tormenta de Arena'&&h==='veloarena') ev(0.10,name);
  if(P.clima==='Tormenta de Arena'&&h==='poderarena') ['Tierra','Roca','Acero'].forEach(t=>cd(t,1,name));
  if(P.clima==='Sol Intenso'&&h==='defensahoja') o.noEst=name;
  if(P.clima==='Sol Intenso'&&combatants().some(x=>aliados(x.key,P.key)&&habDe(x.f)==='mantofrondoso')) o.noEst='Manto Frondoso';
}
/* Don Floral alcanza al usuario y a sus aliados */
function condEquipo(o,f,P){ if(P.clima!=='Sol Intenso'||f.tipo!=='P') return;
  if(combatants().some(x=>aliados(x.key,P.key)&&habDe(x.f)==='donfloral')){ for(const k of ['FUE','SAB']){ o.attr[k]=(o.attr[k]||0)+1; (o.src[k] ||= []).push('Don Floral'); } o.cn.push('Don Floral +1 FUE y +1 SAB'); } }
/* ¿La condición impide recibir este estado? */
function condInmune(f,name){ const em=estEffects(f); const P=em.cond; if(!P) return ''; const e=estMap.get(name);
  if(em.noEst) return em.noEst;
  if(name==='Adormilado'&&P.campo==='Alboroto') return 'Alboroto';
  if(name==='Adormilado'&&P.campo==='Campo Eléctrico'&&P.enSuelo) return 'Campo Eléctrico';
  if(e&&e[2]==='Fisico'&&P.campo==='Campo de Niebla'&&P.enSuelo) return 'Campo de Niebla';
  return ''; }
/* Efecto del clima o del campo en un movimiento concreto (Precisión, CD, bloqueo) */
function condMov(m,P){ const o={cd:0,prec:0,prio:0,x2:false,block:'',notes:[]}; const t=String(m[11]||''); let r; if((r=/[Aa]umenta el CD en \+(\d+)/.exec(t))){ o.cd+=Number(r[1]); o.notes.push(`+${r[1]} CD`); } /* Meteorobola y Pulso de Campo: +3 CD, también fuera de combate (2026-12-26) */
  if(!P) return o;
  const act=n=>[P.climaMov,P.campo,P.entorno].includes(n.trim());
  if(P.campo==='Alboroto'&&hasCat(m,'Sonido')){ o.cd+=1; o.notes.push('Alboroto +1 CD'); }
  if((r=/Con ([^,;]+?), aumenta su Precisi[oó]n en (\d+)\s*%; con otro clima, la reduce en (\d+)\s*%/.exec(t))){ if(act(r[1])){ o.prec+=Number(r[2]); o.notes.push(`${r[1]} +${r[2]} % Precisión`); } else if(P.climaMov){ o.prec-=Number(r[3]); o.notes.push(`${P.climaMov} −${r[3]} % Precisión`); } }
  if((r=/Con ([^,;]+?), aumenta la Clase de Dado \(CD\) en (\d+)/.exec(t))&&act(r[1])){ o.cd+=Number(r[2]); o.notes.push(`${r[1]} +${r[2]} CD`); }
  if((r=/Con ([^;]+?), reduce la Clase de Dado \(CD\) en (\d+)/.exec(t))&&r[1].split(/,\s*|\s+o\s+/).some(act)){ o.cd-=Number(r[2]); o.notes.push(`${P.climaMov} −${r[2]} CD`); }
  if((r=/Con ([^,;]+?), \+(\d+) CD; con otro (clima|Campo), −(\d+) CD/.exec(t))){ if(act(r[1])){ o.cd+=Number(r[2]); o.notes.push(`${r[1]} +${r[2]} CD`); } else if(r[3]==='clima'?P.climaMov:P.campo){ o.cd-=Number(r[4]); o.notes.push(`${r[3]==='clima'?P.climaMov:P.campo} −${r[4]} CD`); } }
  if((r=/Con ([^,;]+?), gana Prioridad \+(\d+)/.exec(t))&&act(r[1])){ o.prio+=Number(r[2]); o.notes.push(`${r[1]}: Prioridad +${r[2]}`); }
  if((r=/El da[ñn]o es doble con ([^.]+)\./.exec(t))&&act(r[1])){ o.x2=true; o.notes.push(`${r[1]}: daño doble`); }
  const C=(CB.cond||{}).clima; if(C&&C.anula&&m[2]===C.anula&&P.clima) o.block=`${C.n} anula los movimientos de tipo ${C.anula}`;
  if(P.campo==='Campo Psíquico'&&num(m[8])>0) o.block='Campo Psíquico bloquea los movimientos con Prioridad';
  return o; }
/* Condición que crea un movimiento o una Habilidad (texto del efecto) */
function condDeTexto(t){ t=String(t||''); let r;
  if((r=/[Pp]uede crear (?:la condici[oó]n de campo|el campo|el entorno|el clima) ([A-ZÁÉÍÓÚ][^.(;]*?) durante (\d+) rondas/.exec(t))&&condRow(r[1].trim())) return {n:r[1].trim(),r:Number(r[2]),re:true};
  if(/elimina el clima y la condici[oó]n de campo/i.test(t)) return {clear:true};
  if((r=/(?:[Cc]ambia el clima a|[Cc]rea la condici[oó]n de campo|[Cc]rea el entorno) ([A-ZÁÉÍÓÚ][^.(;]*?)(?: \(\w+\))? (?:durante (\d+) rondas|mientras siga)/.exec(t))){ const n=r[1].trim(); if(!condRow(n)) return null;
    const an=/anula los movimientos de tipo (\w+)/.exec(t); return {n,r:r[2]?Number(r[2]):null,anula:an?an[1]:''}; }
  return null; }
const condDeMov=m=>m[0]==='M0830'?{n:'Viento Afín',r:4}:m[0]==='M0364'?{n:'Alboroto',r:2}:condDeTexto(m[11]);
function setCond(cls,n,r,by,anula,rk){
  const prev=((CB.cond||{})[cls]||{}).n||''; const v=n?{n,r:r===undefined?condDur(n):r,by:by||'',anula:anula||'',rk:rk||'Starter'}:null;
  cbWrite({cond:{[cls]:v}});
  if(prev!==(n||'')) prediccion();
  return v; }
/* Una condición creada por un combatiente (movimiento o Habilidad) */
function crearCond(c,key,lines,why,rk){
  if(c.clear){ setCond('clima',''); setCond('campo',''); lines.push(`${why}: elimina el clima y el campo.`); return; }
  const cls=condCls(c.n); if(!cls) return; setCond(cls,c.n,c.r,key,c.anula,rk||((combatant(key)||{}).f||{}).rango);
  lines.push(`${why}: ${cls==='clima'?'el clima pasa a':cls==='campo'?'crea el campo':'crea el entorno'} ${c.n}${c.r?` (${c.r} rondas)`:' (mientras siga en combate)'}.`); }
const habNombre=h=>{ const r=D.hab.find(z=>z[0]===h); return r?r[0]:h; };
/* Botón de Habilidad en Atacar: activa su efecto cuando el jugador lo decide (al entrar, en la ronda 1 o cuando corresponda) */
function activarHab(){ const x=combatant(CBU.atk); if(!x||!canEditRef(x)||!x.f.habilidad) return; const h=x.f.habilidad; const ht=habMap.get(h)||'';
  const lines=[]; const nc=/^Cuando recibe/.test(ht)?null:condDeTexto(ht);
  if(x.f.estM==='Mareado') lines.push(`${h} está reemplazada por Tumbos mientras siga Mareado.`);
  else { if(nc) crearCond(nc,x.key,lines,`${charName(x.f)} (${h})`,x.f.rango);
    const rows=habRowsOf(x.f,['Botón']).filter(r=>r[8]==='Botón');
    const rivales=combatants().filter(y=>!aliados(y.key,x.key)), otros=combatants().filter(y=>y.key!==x.key), alis=combatants().filter(y=>y.key!==x.key&&aliados(y.key,x.key));
    for(const r of rows){ const k=r[5], v=hval(r[6]); let mm;
      if((mm=/^attr:(\w+)(?:\/(\w+))?$/.exec(k))){ let a=mm[1];
        if(mm[2]){ const rv=rivales[0]; const A=rv?calc(rv.f).A:null; a=A&&A.VIT<A.SAB?mm[1]:mm[2]; }
        const dest=r[4]==='Rivales'?rivales:r[4]==='Todos los demás'?otros:r[4]==='Aliados'?alis:r[4]==='Equipo'?[x,...alis]:[x];
        for(const y of dest){ let n=''; mutate(y.key,f=>{ n=habAttr(f,a,v,h,!aliados(y.key,x.key)&&x.key); }); if(n) lines.push(n); }
        if(!dest.length) lines.push(`${h}: no hay a quién afectar.`); }
      else if(k==='curaPS'&&r[4]==='Aliado'){ const best=alis.map(y=>({y,c:calc(y.f)})).sort((a,b)=>a.c.act/a.c.ps-b.c.act/b.c.ps)[0];
        if(best){ const val=num(calc(x.f).A.CAR); mutate(best.y.key,f=>{ f.dano=Math.max(0,num(f.dano)-val); }); lines.push(`${charName(best.y.f)} recupera ${val} PS (${h}).`); } else lines.push(`${h}: no hay aliados en su Equipo.`); }
      else if(k==='nota'||k==='evasion') lines.push(`${h}: ${r[9]||ht}`); }
    if(/^(Aclimatacion|Esclusadeaire|Prediccion)$/.test(h)) prediccion();
    if(!lines.length) lines.push(`${charName(x.f)} activa ${h}: ${ht||'sin texto.'}`); }
  CBU.habMsg={k:x.key,lines}; logRoll(charName(x.f),`Habilidad ${h}: ${lines.join(' ')}`,null); renderSheet(); }
/* Predicción: Castform cambia de forma según el clima */
function prediccion(){ if(!S.canWrite) return; const cl=((CB.cond||{}).clima||{}).n||''; const clima=anulaClima()?'':cl;
  const want=clima==='Sol Intenso'?/Sol/:clima==='Llovizna'?/Lluvia/:clima==='Granizo'?/Nieve/:null;
  for(const x of combatants()){ if(habDe(x.f)!=='prediccion') continue; const dx=dexById.get(x.f.especie); if(!dx) continue;
    const all=[dx,...formasDe(dx)]; const to=want?all.find(r=>want.test(r[2])):all.find(r=>!/Sol|Lluvia|Nieve/.test(r[2]));
    if(to&&to[0]!==dx[0]&&canWriteCombat(x)) mutate(x.key,f=>{ f.especie=to[0]; }); } }
const canWriteCombat=x=>canEditRef(x)||(S.canWrite&&inCombat(x.key));
function cbCondHTML(){
  const C=CB.cond||{}; const M=isMaster()&&S.canWrite; const an=anulaClima();
  const box=(cls,lbl,none)=>{ const c=C[cls]; const n=c&&c.n||''; const row=condRow(n);
    const sel=M?`<select data-cond="${cls}" aria-label="${lbl}"><option value="">${none}</option>${condsDe(cls).map(r=>`<option${r[0]===n?' selected':''}>${esc(r[0])}</option>`).join('')}</select>`:`<div class="cond-ro">${esc(n||none)}</div>`;
    let ex='';
    if(n&&row){ const by=c.by?combatant(c.by):null;
      ex+=`<div class="cond-meta">${M&&c.r!=null?`<label class="mini">Rondas <input type="number" min="1" max="20" data-condr="${cls}" value="${num(c.r)}"></label>`:`<span>${c.r==null?'Mientras siga su causante':`Quedan ${c.r} ${c.r===1?'ronda':'rondas'}`}</span>`}`;
      if(cls==='entorno'&&M) ex+=`<label class="mini">Causante <select data-condby="${cls}"><option value="">—</option>${combatants().map(y=>`<option value="${esc(y.key)}"${y.key===c.by?' selected':''}>${esc(charName(y.f))} · ${esc(ownerLabel(y))}</option>`).join('')}</select></label>`;
      else if(by||cls==='entorno') ex+=`<span>Causante: ${by?esc(charName(by.f)):'—'}</span>`;
      ex+=`</div><div class="cond-fx">${esc(row[2])}${row[3]&&row[3]!=='—'?`<br>Potencia: ${esc(row[3])}`:''}${c.anula?`<br>Anula los movimientos de tipo ${esc(c.anula)}.`:''}${cls==='clima'&&an?`<br><b>${esc(charName(an.f))}</b> anula los efectos del clima.`:''}</div>`; }
    return `<div class="cond-box${n?' on':''}"${n&&COND_TIPO[n]?` style="--ct:#${TYPE_BG[COND_TIPO[n]]||'CCCCCC'}"`:''}><div class="k">${lbl}</div>${sel}${ex}</div>`; };
  return `<div class="cond-grid">${box('clima','Clima','Sin Clima')}${box('campo','Campo','Sin Campo')}${box('entorno','Entorno','Sin Entorno')}</div>`; }
/* Fondo de Combate: color del tipo del clima; si no hay, del campo; si no, del entorno */
function cbTint(){ const b=document.body; const C=CB.cond||{}; const n=S.view==='combate'?((C.clima||{}).n||(C.campo||{}).n||(C.entorno||{}).n||''):'';
  b.classList.toggle('cb-tint',!!n&&!!COND_TIPO[n]); b.classList.toggle('cb-rainbow',n==='Arcoíris');
  if(n&&COND_TIPO[n]) b.style.setProperty('--cb-tint','#'+(TYPE_BG[COND_TIPO[n]]||'CCCCCC')); else b.style.removeProperty('--cb-tint'); }
function tiposDe(f){ if(f.tipo==='E') return (f.tipos||[]).filter(Boolean); const dx=dexById.get(f.especie); return dx?dexTypes(dx):[]; }
function hpOf(f,A0){ A0=A0||attrs(f)||{FUE:0,VIT:0,ENE:0,SAB:0,DES:0,CAR:0}; const dx=f.tipo==='P'?dexById.get(f.especie):null;
  if(f.tipo==='E') return Math.ceil((0.8*hpBase(f.rango)+1.5*(A0.VIT+A0.CAR))*(1+rasgoAuto(f,'ps%').v/100));
  // Megaevolución: la Vida usa el HP Base de un Rango más (tope Legend); los atributos no cambian
  return dx?Math.ceil(hpBase(dx[5]==='Mega'&&ri(f.rango)>=0?RANGOS[Math.min(RANGOS.length-1,ri(f.rango)+1)]:f.rango)+(A0.VIT+A0.CAR)*(D.etapa[dx[5]]??1)):0; }
const psFrac=f=>{ const p=hpOf(f); return p?clamp((p-num(f.dano))/p,0,1):1; };
/* Vida Baja (menos de 50 % de PS) y Vida Crítica (menos de 20 %): misma regla para barras, habilidades y movimientos */
const VIDA_CRIT=.2, VIDA_BAJA=.5;
const vidaColor=r=>r<VIDA_CRIT?'var(--bad)':r<VIDA_BAJA?'var(--warn)':'var(--good)';
function calc(f){
  const A0=attrs(f)||{FUE:0,VIT:0,ENE:0,SAB:0,DES:0,CAR:0};
  const em=estEffects(f); const A={...A0}; for(const k of ATTR){ const bk=num(((f.attr||{})[k]||{}).b); A[k]=(A0[k]||0)+clamp(bk+tempSum(f,em,k),-6,6)-bk; }
  const dx=f.tipo==='P'?dexById.get(f.especie):null;
  const ps=hpOf(f,A0);
  const base = f.tipo==='E'?25:(dx?num(dx[8])||25:25);
  const vel = clamp(base+num(D.speed[f.velMod||'Normal'])+rasgoAuto(f,'vel').v+num(em.vel)+(f.orden&&f.orden.k==='mueve'?num(f.orden.v):0),10,60);
  const ev=(c,a,x)=>clamp(1-0.15*num(c)+0.15*Math.floor(a/2)+0.15*num(f.bEv)+x,0.2,1);
  const talB = f.tipo==='E'&&f.iniTal? talBonus(f,f.iniTal) : 0;
  const pdMax = f.tipo==='E'? Math.max(0,3+rasgoAuto(f,'pd').v) : 0;
  return {A, A0, em, ps, act:ps-num(f.dano), vel, talB, pdMax, ini: vel/5+A.DES+A.SAB+talB,
    esq:ev(f.cEsq,A.DES,em.esq), tem:ev(f.cTem,A.CAR,em.tem), crit:em.noCrit?0:D.crit[clamp(num(f.ic)+num(em.ic),0,5)], prec:clamp(clamp(75+5*num(f.prec),30,100)+em.prec,0,100), tipos:tiposDe(f)};
}
const dice = idx=>D.dados[clamp(idx,1,24)-1];
function moveInfo(f,id,c){
  const m=atkById.get(id); if(!m) return null;
  const hm = habMov(m, c.em); const tipo = (m[0]==='M0478'&&COND_TIPO[c.em&&c.em.cond&&c.em.cond.climaMov])||(m[0]==='M0499'&&COND_TIPO[c.em&&c.em.cond&&c.em.cond.campo])||hm.tipo; /* Meteorobola: tipo del clima activo; Pulso de Campo: tipo del campo activo (COND_TIPO, 2026-12-26) */
  const stab = c.tipos.includes(tipo)?(hm.stab??1):0;
  const prec = clamp(clamp(75+5*(num(m[6])+num(f.prec)),30,100)+(c.em?c.em.prec:0),0,100);
  const isNum = typeof m[7]==='number' && m[7]>0;
  const ak = short(m[4]);
  const cm = condMov(m, c.em&&c.em.cond);
  const idx = isNum? clamp(m[7]+stab+num(c.em&&c.em.cdOwn[deacc(tipo)])+cm.cd+hm.cd,1,24):0;
  const prio = hm.prio+cm.prio;
  if(prio>0&&!cm.block&&c.em&&c.em.cond&&c.em.cond.campo==='Campo Psíquico') cm.block='Campo Psíquico bloquea los movimientos con Prioridad';
  return {m, stab, prec:clamp(prec+cm.prec+hm.prec-(ri(m[5])===ri(f.rango)+1?15:0),0,100), /* OverRanked: −3 de Precisión = −15 % (cada punto de Precisión son 5 %, precision.md; 2026-12-26) */ dice: isNum?dice(idx):'-', idx, atr: isNum? (c.A[ak]??0):null, ak, cm, hm, tipo, prio};
}
/* movimientos que alcanzan a un tipo que sería inmune (Luz Devastadora alcanza a los tipo Hada) */
const IGNORA_INMUNIDAD={M0832:['Hada']};
/* Cada relación de tipos de la tabla (+1/−1) suma o resta CD_POR_TIPO a la CD del daño */
const CD_POR_TIPO=2;
function effectiveness(mtype, defTypes, mvId, extra, porTipo=1){
  const row=D.chart[mtype]; if(!row) return {steps:0,immune:false};
  let s=0, imm=false; const ign=[...(IGNORA_INMUNIDAD[mvId]||[]),...(extra||[])];
  for(const t of defTypes){ const i=D.types.indexOf(t); if(i<0) continue; const v=row[i];
    if(v==='x0'){ if(!ign.includes(t)) imm=true; } else if(typeof v==='number') s+=v; }
  return {steps:s*porTipo, immune:imm};
}
/* límites de Creación de Personaje */
function checkSheet(f,c){
  const R=ri(f.rango); const out={attr:[],tal:[],mv:[]}; if(R<0) return out;
  const isP=f.tipo==='P';
  let used=0; const over=[];
  ATTR.forEach(k=>{const r=((f.attr||{})[k]||{}).r; used+=rb(r); if(rb(r)>R+1) over.push(k);});
  out.attrUsed=used; out.attrMax=ATTR_PTS[R];
  if(used>ATTR_PTS[R]) out.attr.push(`Usas ${used} puntos y el máximo es ${ATTR_PTS[R]}.`);
  if(over.length) out.attr.push(`${over.join(', ')} supera${over.length>1?'n':''} el techo (${f.rango}).`);
  if(!isP){ let tu=0; const to=[], or=[];
    /* Talento OverRanked: uno solo puede quedar 1 Rango sobre el del Entrenador; ese nivel extra es un punto adicional */
    ALL_TAL.forEach(t=>{const r=(f.tal||{})[t]; tu+=rb(r); const ex=ri(r)-R; if(ex===1) or.push(TAL_LABEL(t)); else if(ex>1) to.push(TAL_LABEL(t));});
    out.talOR=or.length; out.talUsed=tu; out.talMax=TAL_PTS[R]+(or.length?1:0);
    if(tu>out.talMax) out.tal.push(`Usas ${tu} puntos y el máximo es ${out.talMax}${or.length?' (incluye el punto OverRanked)':''}.`);
    if(or.length>1) out.tal.push(`Solo 1 Talento puede ser OverRanked y hay ${or.length}: ${or.join(', ')}.`);
    if(to.length) out.tal.push(`${to.join(', ')} supera${to.length>1?'n':''} el techo (${f.rango}) en más de 1 Rango.`);
    /* Méritos y Defectos: 3 puntos libres + Defectos − Méritos; avisos sin bloquear */
    const elegidos=rasgosDe(f), rs=[];
    const desconocidos=[...(f.defectos||[]),...(f.meritos||[])].filter(n=>n&&!RASGOS.has(n));
    const dPts=(f.defectos||[]).filter(n=>RASGOS.has(n)).reduce((a,n)=>a+Math.abs(num(RASGOS.get(n)[3])),0);
    const mPts=(f.meritos||[]).filter(n=>RASGOS.has(n)).reduce((a,n)=>a+num(RASGOS.get(n)[3]),0);
    out.rasLibres=PTS_LIBRES; out.rasDef=dPts; out.rasMer=mPts; out.rasSaldo=PTS_LIBRES+dPts-mPts;
    if(out.rasSaldo<0) rs.push(`Los Méritos cuestan ${mPts} y tienes ${PTS_LIBRES+dPts} puntos (${PTS_LIBRES} libres + ${dPts} de Defectos).`);
    if(desconocidos.length) rs.push(`${desconocidos.join(', ')}: no está en la lista.`);
    (f.defectos||[]).forEach(n=>{ const r=RASGOS.get(n); if(r&&r[1]!=='D') rs.push(`${n} es un Mérito, no un Defecto.`); });
    (f.meritos||[]).forEach(n=>{ const r=RASGOS.get(n); if(r&&r[1]!=='M') rs.push(`${n} es un Defecto, no un Mérito.`); });
    const norm=s=>deacc(String(s)).toLowerCase().trim();
    const vistos=new Set();
    for(const a of elegidos){ for(const b of elegidos){ if(a>=b) continue; const k=a+'|'+b; if(vistos.has(k)) continue; vistos.add(k);
      const ga=nivelGrupo(a), gb=nivelGrupo(b);
      if(a===b || (ga&&ga===gb)){ rs.push(`${a} y ${b}: solo se toma un nivel de ${ga||a}.`); continue; }
      const hits=(x,y)=>{ const items=String(RASGOS.get(x)[6]||'').split(/[,()]/).map(norm).filter(Boolean); const ny=norm(y), gy=norm(nivelGrupo(y)||y);
        return items.some(it=>it===ny||it===gy||it.startsWith(ny+' ')||it.startsWith(gy+' ')); };
      if(hits(a,b)||hits(b,a)) rs.push(`${a} y ${b} son incompatibles (el Narrador puede hacer una excepción).`); } }
    if(elegidos.length!==new Set(elegidos).size) rs.push('Hay un rasgo repetido.');
    out.ras=rs; }
  const mv=(f.moves||[]).filter(id=>id!=='M0000').slice(0,6).map(id=>atkById.get(id)).filter(Boolean);
  const ors=mv.filter(m=>ri(m[5])===R+1), bad=mv.filter(m=>ri(m[5])>R+1), free=mv.filter(m=>ri(m[5])<=R);
  /* 2026-12-06: el OverRanked también ocupa un libre, y los libres suben en 1 (quien no usa el OR puede tener un libre más) */
  out.orN=ors.length; out.freeN=free.length+ors.length; out.freeMax=R===5?6:FREE_MV[R]+1;
  if(bad.length) out.mv.push(`${bad.map(m=>m[1]).join(', ')}: más de un Rango por encima.`);
  if(R<5 && ors.length>1) out.mv.push(`Solo se permite 1 OverRanked y hay ${ors.length}.`);
  ors.forEach(m=>{ if(!c.tipos.includes(m[2])) out.mv.push(`${m[1]} (OverRanked) no es de ${c.tipos.length?c.tipos.join(' ni '):'su tipo'}.`); });
  if(out.freeN>out.freeMax) out.mv.push(`Tiene ${out.freeN} movimientos libres${ors.length?' (el OverRanked cuenta como uno)':''} y el máximo es ${out.freeMax}.`);
  return out;
}

/* ---------- estado ---------- */
const S = { db:null, user:null, uid:null, me:null, owner:false, canWrite:false, masters:[], players:{}, fichas:{}, notas:{}, master:{}, bit:{}, tir:{}, lect:{}, mesasDoc:null, allPlayers:{}, raw:null, vis:new Set(), visJ:{}, evento:false, vistas:{mov:{on:false,ids:[]},hab:{on:false,ids:[]},pre:{on:false,ids:[]}}, view:'mesa', open:null, cur:null, subs:{}, tool:'dex', folders:{} };
try{ const v=localStorage.getItem('pkrpg.view'); /* la vista de inicio es siempre Mesa */ const t=localStorage.getItem('pkrpg.tool'); if(t) S.tool=t; const fo=JSON.parse(localStorage.getItem('pkrpg.folders')||'{}'); S.folders=fo||{}; }catch(e){}
/* ---- Varias mesas (2026-11-08): cada mesa tiene sus fichas, notas, Bitácora, tiradas, combate y Visibilidad. La RPG 1 usa las rutas de siempre. ---- */
let MESA=1; try{ MESA=Math.max(1,parseInt(localStorage.getItem('pkrpg.mesa')||'1',10)||1); }catch(_){}
function mesaPath(p,M){ if(M===1) return p; let r;
  if((r=/^jug\/([^/]+)\/(fichas|notas)(\/.*)?$/.exec(p))) return `jug/${r[1]}/${r[2]}_m${M}${r[3]||''}`;
  if((r=/^master(\/.*)?$/.exec(p))) return `master/m${M}/fichas${r[1]||''}`;
  if((r=/^bitacora(\/.*)?$/.exec(p))) return `bitacora/m${M}/notas${r[1]||''}`;
  if((r=/^tiradas(\/.*)?$/.exec(p))) return `tiradas/m${M}/log${r[1]||''}`;
  if((r=/^lectura(\/.*)?$/.exec(p))) return `lectura/m${M}${r[1]||''}`;
  if(/^(combate\/actual|concurso\/actual|pokedex\/visibles|config\/vistas|config\/mesa)$/.test(p)) return `${p}_m${M}`;
  return p; }
const scopeDb=(db,M)=>M===1?db:{doc:p=>db.doc(mesaPath(p,M)),collection:p=>db.collection(mesaPath(p,M))};
const sinMesas=m=>{ for(const k of Object.keys(m)) if(/^m\d+$/.test(k)) delete m[k]; return m; };
const mesaLista=()=>{ const l=[...((S.mesasDoc||{}).lista||[])]; if(!l.some(x=>num(x.id)===1)) l.unshift({id:1,nombre:'RPG 1'}); return l.sort((a,b)=>num(a.id)-num(b.id)); };
const mesaNombre=id=>(mesaLista().find(x=>num(x.id)===num(id))||{}).nombre||`RPG ${id}`;
function miembrosDe(M){ const mm=((S.mesasDoc||{}).miembros||{})[M]; return mm===undefined&&num(M)===1?null:(mm||{}); } /* null: la RPG 1 de siempre, todos son parte */
function enMesa(u,M=MESA){ const mm=miembrosDe(M); return mm===null||!!mm[u]||(num(M)===MESA&&S.masters.includes(u)); }
const misMesas=()=>mesaLista().filter(x=>S.owner||enMesa(S.uid,num(x.id)));
function aplicarMiembros(){ S.players=Object.fromEntries(Object.entries(S.allPlayers||{}).filter(([u])=>enMesa(u)||(u===S.uid&&S.owner))); }
function cambiarMesa(id){ try{ localStorage.setItem('pkrpg.mesa',String(id)); }catch(_){} location.reload(); }
async function saveMesas(){ try{ await S.raw.doc('config/mesas').set(S.mesasDoc); setStatus('Guardado'); }catch(e){ onWriteError(e); } renderWho(); render(); }
const colorDe=u=>((S.allPlayers||{})[u]||{}).color||'';
const enLinea=u=>{ const v=((S.allPlayers||{})[u]||{}).visto; return !!v&&Date.now()-Date.parse(v)<400000; };
const puntoDe=u=>`<span class="status" data-st="${u===S.uid||enLinea(u)?'ok':'off'}" title="${u===S.uid||enLinea(u)?'Conectado':'Desconectado'}" aria-label="${u===S.uid||enLinea(u)?'Conectado':'Desconectado'}"></span>`;
function aplicarTema(){ const t=((S.allPlayers||{})[S.uid]||{}).tema||(()=>{ try{ return localStorage.getItem('pkrpg.tema')||''; }catch(_){ return ''; } })(); if(t) document.documentElement.dataset.theme=t; else delete document.documentElement.dataset.theme; }
function guardarPerfil(campos){ if(!S.uid) return; const dd={...(S.allPlayers[S.uid]||{creado:new Date().toISOString()}),...campos}; S.allPlayers[S.uid]=dd; aplicarMiembros(); queueSave(`jug/${S.uid}`,dd,200); }
/* latido: cada 3 minutos el perfil marca la hora, así la Mesa muestra quién está conectado */
function latido(){ if(!S.uid||!S.canWrite||document.hidden||!S.allPlayers[S.uid]) return; const dd={...S.allPlayers[S.uid],visto:new Date().toISOString()}; S.allPlayers[S.uid]=dd; if(!pend[`jug/${S.uid}`]) S.raw.doc(`jug/${S.uid}`).set(dd).catch(()=>{}); }
function fotoDe(u){ const p=(S.allPlayers||{})[u]||{}; return p.foto||(u===S.uid&&S.me&&S.me.avatarUrl)||''; }
function renderWho(){ const b=$('#whoName'); if(!b) return; const me=(S.allPlayers||{})[S.uid]||{}; b.textContent=me.alias||S.me?.name||'';
  const av=$('#avatar'); const f=fotoDe(S.uid); if(av){ av.hidden=!f; if(f) av.src=f; } const mt=$('#mesaTag'); if(mt) mt.textContent=mesaNombre(MESA);
  const m=$('#whoMenu'); if(!m||m.hidden) return; const mesas=misMesas();
  m.innerHTML=`<div class="wm-sec"><label class="f">Tu nombre en la campaña<input id="alias" value="${esc(me.alias||S.me?.name||'')}" ${S.canWrite?'':'disabled'}></label></div>
   <div class="wm-sec"><span class="lbl">Foto de perfil</span><div class="row" style="gap:8px;align-items:center">${f?`<img class="wm-foto" src="${esc(f)}" alt="">`:'<span class="wm-foto wm-vacia" aria-hidden="true">?</span>'}<label class="btn sm">Subir foto<input type="file" id="fotoIn" accept="image/*" hidden ${S.canWrite?'':'disabled'}></label>${me.foto?'<button class="btn sm" data-act="fotoQuitar">Quitar</button>':''}</div></div>
   <div class="wm-sec"><div class="row" style="gap:10px;align-items:end"><label class="f" style="flex:0 0 auto">Color propio<input type="color" id="colorIn" class="colorin" value="${esc(colorDe(S.uid)||'#3b82f6')}" ${S.canWrite?'':'disabled'} aria-label="Color propio"></label>
     <label class="f" style="flex:1">Tema<select id="temaSel">${[['','Automático'],['light','Claro'],['dark','Oscuro']].map(([v,n])=>`<option value="${v}"${(me.tema||'')===v?' selected':''}>${n}</option>`).join('')}</select></label></div></div>
   <div class="wm-sec"><label class="f">Campaña<select id="mesaSel">${mesas.map(x=>`<option value="${num(x.id)}"${num(x.id)===MESA?' selected':''}>${esc(x.nombre)}</option>`).join('')}</select></label>
   ${S.owner?`<label class="f">Nombre de esta campaña<input id="mesaNom" value="${esc(mesaNombre(MESA))}"></label><button class="btn sm" data-act="mesaNueva">+ Nueva campaña</button>`:''}</div>${window.__salir?'<div class="wm-sec"><button class="btn" data-act="salir">Salir</button></div>':''}`; }
async function subirFoto(file){ if(!file||!S.uid) return; const img=new Image(); const url=URL.createObjectURL(file);
  img.onload=()=>{ const n=128, c=document.createElement('canvas'); c.width=c.height=n; const g=c.getContext('2d'); const s0=Math.min(img.width,img.height);
    g.drawImage(img,(img.width-s0)/2,(img.height-s0)/2,s0,s0,0,0,n,n); URL.revokeObjectURL(url);
    const foto=c.toDataURL('image/jpeg',0.82); const dd={...(S.allPlayers[S.uid]||{creado:new Date().toISOString()}),foto}; S.allPlayers[S.uid]=dd; aplicarMiembros(); queueSave(`jug/${S.uid}`,dd,100); renderWho(); render(); };
  img.src=url; }
async function copiarAMesa(M){ const r=S.open; if(!r||!M||(r.src!=='jug'&&r.src!=='master')) return; const pool=poolOf(r.src,r.uid); const x=pool.find(y=>y.id===r.id); if(!x) return;
  const grupo=[x,...(x.f.tipo==='E'?pool.filter(y=>y.f.entrenador===x.id):[])]; const ids={}; grupo.forEach(y=>ids[y.id]=newId());
  try{ for(const y of grupo){ const f=structuredClone(y.f); if(f.entrenador&&ids[f.entrenador]) f.entrenador=ids[f.entrenador]; delete f.bloq; if(M===MESA&&y===x) f.nombre=`${f.nombre||'Ficha'} (copia)`;
      const base=r.src==='master'?`master/${ids[y.id]}`:`jug/${r.uid}/fichas/${ids[y.id]}`; await S.raw.doc(mesaPath(base,M)).set(f); }
    showBanner(M===MESA?`Copia creada en esta campaña: ${grupo.length} ficha${grupo.length>1?'s':''} nueva${grupo.length>1?'s':''}.`:`Copiado a ${mesaNombre(M)}: ${grupo.length} ficha${grupo.length>1?'s':''} nueva${grupo.length>1?'s':''}, sin sincronizar con estas.`); setStatus('Guardado'); }catch(e){ onWriteError(e); } }
const isMaster = ()=> S.owner || (!!S.uid && S.masters.includes(S.uid));
const setStatus = t=>{ const el=$('#status'); if(!el) return; el.title=t; el.setAttribute('aria-label',t); el.dataset.st=/^(Conectado|Guardado)/.test(t)?'ok':/(Conectando|sin guardar|Guardando)/i.test(t)?'busy':'err'; };
function pathOf(r){ return r.src==='master'?`master/${r.id}`: r.src==='bit'?`bitacora/${r.id}` : r.src==='nota'?`jug/${r.uid}/notas/${r.id}` : `jug/${r.uid}/fichas/${r.id}`; }
function bucket(r,create){ if(r.src==='master') return S.master; if(r.src==='bit') return S.bit; const m=r.src==='nota'?S.notas:S.fichas; if(create) m[r.uid] ||= {}; return m[r.uid]||{}; }
const getF = r=>bucket(r)[r.id];
const putF = (r,f)=>{ bucket(r,true)[r.id]=f; };
const delLocal = r=>{ delete bucket(r)[r.id]; };
function canEditRef(r){ if(!S.canWrite||!r) return false; if(r.src==='master'||r.src==='bit') return isMaster(); if(r.src==='nota'){ const nf=(S.notas[r.uid]||{})[r.id]; return r.uid===S.uid||isMaster()||!!(nf&&(nf.editores||[]).includes(S.uid)); } return r.uid===S.uid || isMaster(); }
const refKey = r=>`${r.src}|${r.uid||''}|${r.id}`;
function refByKey(k){ if(!k) return null; const [src,uid,id]=k.split('|'); const r={src,uid:uid||null,id}; const f=getF(r); return f?{...r,f}:null; }
function visFor(id,uid){ uid=uid===undefined?S.uid:uid; return !!(S.evento || S.vis.has(id) || (uid&&S.visJ[uid]&&S.visJ[uid].has(id))); }
function speciesAllowed(id){ return isMaster() || visFor(id); }
function dexPlayers(){ return Object.keys(S.players).filter(u=>!S.masters.includes(u)&&!(S.owner&&u===S.uid)); }
function visState(id){ if(S.vis.has(id)) return 'all'; return dexPlayers().some(u=>S.visJ[u]&&S.visJ[u].has(id))?'some':'none'; }
/* Vista de jugadores en Movimientos, Habilidades y Tienda: con el bloqueo activo, los jugadores solo ven lo que el Master desbloquea */
const VSET={mov:new Set(),hab:new Set(),pre:new Set()};
function setVistas(v){ for(const k of ['mov','hab','pre']){ const o=(v||{})[k]||{}; S.vistas[k]={on:!!o.on,ids:[...(o.ids||[])],evento:!!o.evento}; VSET[k]=new Set(S.vistas[k].ids); } }
const vistaOn=k=>!!(S.vistas[k]&&S.vistas[k].on);
const vistaEv=k=>!!(S.vistas[k]&&S.vistas[k].evento);
const veJug=(k,id)=>!vistaOn(k)||vistaEv(k)||VSET[k].has(id);
const vistaVe=(k,id)=>isMaster()||veJug(k,id);
function saveVistas(){ for(const k of ['mov','hab','pre']) S.vistas[k].ids=[...VSET[k]]; queueSave('config/vistas',structuredClone(S.vistas),500); renderSheet(); }
function vistaBar(k,ids,nombre){ if(!isMaster()) return ''; const op=!!T.vopen[k], on=vistaOn(k), ev=vistaEv(k); const vis=ids.filter(id=>ev||VSET[k].has(id)).length;
  let h=`<div class="row vistabar" style="margin-top:8px;gap:6px;flex-wrap:wrap;align-items:center"><button class="btn sm ${op?'pri':''}" data-vopen="${k}" aria-expanded="${op}">Visibilidad</button>`;
  if(op){ h+=on?`<span class="pill">${vis} de ${ids.length} visibles en este filtro</span>${k!=='pre'?`<button class="btn sm ${ev?'pri':''}" data-vista-evento="${k}" aria-pressed="${ev}">${ev?'Modo evento activo: todas visibles · Desactivar':'Activar modo evento (mostrar todas)'}</button><span class="note">El modo evento muestra todo sin tocar los bloqueos; al desactivarlo vuelven los de antes.</span>`:''}<button class="btn sm" data-vistabulk="${k}|1">Desbloquear lo filtrado</button><button class="btn sm" data-vistabulk="${k}|0">Bloquear lo filtrado</button><button class="btn sm" data-vistaall="${k}|1">Desbloquear todo</button><button class="btn sm" data-vistaall="${k}|0">Bloquear todo</button>`:`<span class="note">Sin bloqueo, los jugadores ven ${nombre} completos.</span>`; }
  return h+'</div>'; }
const vistaBtn=(k,id)=>{ if(!(isMaster()&&T.vopen[k]&&vistaOn(k))) return ''; const v=vistaEv(k)||VSET[k].has(id); return `<button class="lockbtn vbtn" data-vistaid="${k}|${esc(id)}" aria-pressed="${v}" title="${v?'Visible para los jugadores: clic para ocultar':'Oculto para los jugadores: clic para mostrar'}" aria-label="${v?'Ocultar a los jugadores':'Mostrar a los jugadores'}">${v?'👁':'🔒'}</button> `; };
const VLAST={mov:[],hab:[],pre:[]};
function saveVis(){ const jug={}; for(const [u,set] of Object.entries(S.visJ)) if(set.size) jug[u]=[...set]; queueSave('pokedex/visibles',{ids:[...S.vis],jug,evento:!!S.evento},600); buildDexList(); renderSheet(); }

/* ---------- guardado (una escritura a la vez por documento) ---------- */
const pend={}, inflight={}, timers={};
function queueSave(path,data,delay=450){ pend[path]=data; clearTimeout(timers[path]); timers[path]=setTimeout(()=>flush(path),delay); setStatus('Cambios sin guardar'); }
async function flush(path){
  if(inflight[path]){ timers[path]=setTimeout(()=>flush(path),300); return; }
  const data=pend[path]; if(!data) return; delete pend[path];
  inflight[path]=true; setStatus('Guardando…');
  try{ await S.db.doc(path).set(data); setStatus(Object.keys(pend).length?'Guardando…':'Guardado'); }
  catch(e){ onWriteError(e); }
  finally{ inflight[path]=false; }
}
function onWriteError(e){
  console.warn(e); setStatus('No se guardó');
  if(e&&e.code==='invalid_argument'){ showBanner('No se pudo guardar: tu cuenta no tiene permiso para cambiar eso.'); }
  else if(e&&e.code==='quota_exceeded') showBanner('La base de datos llegó a su límite. Borra fichas o notas que ya no uses.');
  else showBanner('No se pudo guardar el último cambio. Revisa tu conexión y vuelve a intentarlo.');
}
let BANNER_T=0;
function mostrarAviso(t,fijo){ const b=$('#banner'); clearTimeout(BANNER_T); b.textContent=t; b.hidden=!t; b.classList.toggle('toast',!!t&&!fijo);
  if(t&&!fijo) BANNER_T=setTimeout(()=>{ b.hidden=true; b.classList.remove('toast'); },3200); }
function showBanner(t){ mostrarAviso(t,false); }
function showBannerFijo(t){ mostrarAviso(t,true); }
async function ensurePlayerDoc(){
  if(!S.uid||S.allPlayers[S.uid]) return;
  const dd={alias:S.me?.name||'Jugador', creado:new Date().toISOString()};
  S.allPlayers[S.uid]=dd; aplicarMiembros();
  try{ await S.db.doc(`jug/${S.uid}`).set(dd);}catch(e){onWriteError(e)}
}

/* ---------- historial de dados (compartido) ---------- */
function logRoll(quien,txt,val,sec){
  const e={ts:Date.now(),quien:String(quien||''),txt:String(txt),val:val??null,...(sec?{sec:true}:{})};
  if(S.uid && S.canWrite && S.db){
    const mine=(S.tir[S.uid]?.log||[]).slice(-49); mine.push(e);
    S.tir[S.uid]={log:mine}; queueSave(`tiradas/${S.uid}`,{log:mine},250);
  } else { (S.tir.__local ||= {log:[]}).log.push(e); }
  if(S.view==='mesa'&&S.open?.src==='hist' || S.view==='tools'&&S.tool==='dados') safeSheet();
}
const MAX_TIR=50; /* el historial guarda solo las últimas 50 tiradas */
function allRolls(){
  const out=[]; for(const [u,dd] of Object.entries(S.tir)) for(const e of (dd.log||[])) if(!e.sec||isMaster()) out.push({...e,uid:u});
  return out.sort((a,b)=>b.ts-a.ts).slice(0,MAX_TIR);
}
function histHTML(limit=MAX_TIR){
  const rs=allRolls().slice(0,limit);
  if(!rs.length) return '<p class="note">Todavía no hay tiradas. Tira un dado desde una ficha (clic en un atributo, un talento o el botón d100 de un movimiento) o desde Herramientas › Dados.</p>';
  return `<div class="hist">${rs.map(r=>`<div class="h${r.sec?' sec':''}"><span class="t">${hhmm(r.ts)}</span><span><b>${esc(r.quien||'—')}</b> <span class="w"${colorDe(r.uid)?` style="color:${esc(colorDe(r.uid))}"`:''}>${esc(r.uid==='__local'?'(solo tú)':(S.players[r.uid]?.alias||''))}</span></span><span class="v">${r.val??''}</span><span class="d">${r.sec?'<b class="note">[secreta] </b>':''}${esc(r.txt)}${canDelRolls()&&r.uid!=='__local'?` <button class="btn sm" data-act="rmRoll" data-u="${esc(r.uid)}" data-ts="${r.ts}" aria-label="Eliminar tirada">Eliminar</button>`:''}</span></div>`).join('')}</div>`;
}


const canDelRolls = ()=> isMaster() && S.canWrite;
function delRoll(u,ts){ if(!canDelRolls()||!S.tir[u]) return; const log=(S.tir[u].log||[]).filter(e=>e.ts!==ts); S.tir[u]={log}; queueSave(`tiradas/${u}`,{log},200); render(); }
function clearRolls(){ if(!canDelRolls()) return; for(const u of Object.keys(S.tir)){ if(u==='__local') continue; if((S.tir[u].log||[]).length){ S.tir[u]={log:[]}; queueSave(`tiradas/${u}`,{log:[]},200); } } render(); }
function estOpts(list,sel){ return `<option value="">Ninguno</option>`+list.map(n=>{const e=estMap.get(n); const t=e?({Electrico:'Eléctrico',Psiquico:'Psíquico',Dragon:'Dragón'}[e[1]]||e[1]):''; return `<option value="${esc(n)}"${n===sel?' selected':''}>${esc(n)} · ${esc(t)}</option>`;}).join(''); }
function speedOpts(sel){ return SPEEDS.map(s=>`<option value="${esc(s)}"${s===sel?' selected':''}>${esc(s)} ${D.speed[s]>0?'+'+D.speed[s]:D.speed[s]<0?'−'+(-D.speed[s]):'±0'}</option>`).join(''); }
/* mochila */
function trainerOf(f){ if(f.tipo==='E') return {ref:S.open,f}; if(!f.entrenador||!S.open) return null; const r={src:S.open.src,uid:S.open.uid,id:f.entrenador}; const tf=r.id===S.open.id?f:getF(r); return tf?{ref:r,f:tf}:null; }
/* portadores posibles: el Entrenador y sus Pokémon (id → nombre) */
function eqPort(ref,f){ const m=new Map([['E',charName(f)]]); teamOf(ref).forEach(p=>m.set(p.id,charName(p.f)+(p.f.lugar==='caja'?' (caja)':''))); return m; }
const eqVivos=(it,H)=>eqIds(it).filter(x=>H.has(x));
/* Equipa el objeto i a id (1 por personaje). Sin unidades libres, se lo quita a «de» o al único que lo lleva. Devuelve el aviso, o null si no se pudo */
function equipar(f,H,i,id,de){ const it=(f.mochila||[])[i]; if(!it) return null; let l=eqVivos(it,H), av='';
  if(!l.includes(id)){ if(l.length>=Math.floor(num(it.cant))){ const q=de&&l.includes(de)?de:l.length===1?l[0]:''; if(!q) return null; l=l.filter(x=>x!==q); av=`${H.get(q)} ya no lleva ${it.obj}: ahora lo lleva ${H.get(id)}.`; } l.push(id); }
  f.mochila.forEach((x,j)=>{ if(j!==i) eqQuita(x,id); }); it.eq=l.join(','); return av; }
const libresTxt=n=>n===1?'queda 1':`quedan ${n}`;
function eqItemHTML(f){
  const tr=trainerOf(f); if(!tr) return '';
  const holder = f.tipo==='E'?'E':S.open.id, H=eqPort(tr.ref,tr.f), l=tr.f.mochila||[];
  const it=l.find(x=>eqHas(x,holder)&&x.obj), ab=!S.ro&&T.eqP===S.open.id;
  let h=`<div class="eqbox"><div>${it?`<b>${esc(it.obj)}</b>${it.efecto?` <span class="note">— ${esc(it.efecto)}</span>`:''}`:'<span class="note">Sin objeto</span>'}</div>${S.ro?'':`<button type="button" class="btn sm" data-act="eqOpen" aria-expanded="${ab}">${ab?'Cerrar':it?'Cambiar':'Equipar'}</button>`}</div>`;
  if(ab){ const op=[]; l.forEach((x,i)=>{ if(x===it||!esEquipable(x)||num(x.cant)<1) return; const v=eqVivos(x,H), lib=Math.floor(num(x.cant))-v.length;
      const b=(de,t)=>`<button type="button" class="btn useobj" data-act="eqPick" data-i="${i}" data-n="${esc(x.obj)}"${de?` data-de="${esc(de)}"`:''}><span><b>${esc(x.obj)}</b> <span class="note">· ${esc(t)}</span></span>${x.efecto?`<span class="note">${esc(x.efecto)}</span>`:''}</button>`;
      if(lib>0) op.push(b('',libresTxt(lib))); else v.forEach(q=>op.push(b(q,`lo lleva ${H.get(q)}, se lo quitas`))); });
    h+=`<div class="eqlist">${op.join('')||`<p class="note" style="margin:0">No hay ${it?'otros ':''}objetos equipables en la Mochila${f.tipo==='E'?'':' de '+esc(charName(tr.f))}. A un objeto propio se le elige el Grupo en la Mochila.</p>`}${it?'<button type="button" class="btn sm" data-act="eqPick" data-i="-1">Quitar objeto</button>':''}</div>`; }
  return h;
}
/* Carga del Entrenador: 20 kg + 5 kg por punto de FUE (propuesta del 2026-11-09) */
const CARGA_BASE=20, CARGA_FUE=5;
/* Objetos de la Tienda para la Mochila (sin Servicios; el jugador solo ve los visibles) */
function preNombres(){ const m=new Map(); (D.pre||[]).forEach(r=>{ const n=String(r[4]||'').trim(); if(n&&r[7]!=='Servicio'&&vistaVe('pre',r[3])&&!m.has(n)) m.set(n,r); }); return m; }
function preDe(nombre){ const n=String(nombre||'').trim().toLowerCase(); if(!n) return null; for(const [k,r] of preNombres()) if(k.toLowerCase()===n) return r; return null; }
/* el objeto que lleva equipado un Pokémon (1 unidad) no pesa en la Mochila */
/* Mochilas: «Aumenta en N kg la carga máxima». Solo cuenta la que el Entrenador marca como «en uso» (una a la vez) */
const cargaDe=it=>{ if(!it||num(it.cant)<1) return 0; const r=preDe(it.obj); const m=/Aumenta en (\d+(?:[.,]\d+)?) kg la carga m[aá]xima/i.exec(String(it.efecto||'')+' '+String(r?r[9]:'')); return m?num(String(m[1]).replace(',','.')):0; };
const mochilaEnUso=f=>(f.mochila||[]).find(it=>it.uso&&cargaDe(it))||null;
function mochilaTotals(f){ const c=calc(f); let peso=0,valor=0; (f.mochila||[]).forEach(it=>{ const enPoke=eqIds(it).filter(x=>x!=='E').length; peso+=num(it.peso)*Math.max(0,num(it.cant)-enPoke); valor+=num(it.precio)*num(it.cant); }); const mu=mochilaEnUso(f); return {peso:Math.round(peso*100)/100,valor,cap:CARGA_BASE+Math.max(0,c.A.FUE)*CARGA_FUE+(mu?cargaDe(mu):0),mu}; }
function mochilaHTML(f){
  mkDL('dl-pre',[...preNombres().keys()]);
  const items=f.mochila||[]; const H=eqPort(S.open,f), caja=new Set(teamOf(S.open).filter(p=>p.f.lugar==='caja').map(p=>p.id));
  const dis=S.ro?'disabled':'', lk=S.ro||lockJug(f)?'disabled':''; /* ficha fijada (jugadores): solo usar, equipar o quitar */
  /* filtros de la Tienda (según el ítem de la Tienda con el mismo nombre) y orden por columna o arrastrando */
  const F=T.bfl, info=items.map(it=>preNombre(it.obj)), gm=items.map((it,i)=>gruposMoch(it,info[i])), sinN=t=>String(t).replace(/^\d+\s+/,'');
  const ord=(arr,ref)=>[...new Set(arr)].sort((a,b)=>{ const x=ref.indexOf(a), y=ref.indexOf(b); return (x<0?99:x)-(y<0?99:y)||String(a).localeCompare(String(b),'es'); });
  const conInfo=info.filter(Boolean); const etapas=ord(gm.flat().map(g=>g[0]),[]);
  if(F.e&&!etapas.includes(F.e)) F.e=''; const grupos=ord(gm.flat().filter(g=>!F.e||g[0]===F.e).map(g=>g[1]),[]); if(F.g&&!grupos.includes(F.g)) F.g='';
  const rarezas=ord(conInfo.map(r=>r[6]).filter(v=>v&&v!=='-'),RAREZAS), gastos=ord(conInfo.map(r=>r[7]).filter(v=>v&&v!=='-'),[]);
  const catF=F.e||F.g||F.rar||F.gas; const hayF=catF;
  let vis=items.map((it,i)=>i).filter(i=>{ const r=info[i], it=items[i]; if((F.e||F.g)&&!gm[i].some(g=>(!F.e||g[0]===F.e)&&(!F.g||g[1]===F.g))) return false;
    if((F.rar&&(!r||r[6]!==F.rar))||(F.gas&&(!r||r[7]!==F.gas))) return false;
    return true; });
  const st=T.bsort, sorted=st.col!==''&&st.dir;
  if(sorted){ const k=st.col; const val=i=>k==='et'||k==='gr'?(gm[i][0]||['',''])[k==='et'?0:1]:items[i][k];
    vis.sort((a,b)=>{ const A=val(a),B=val(b); const r=['cant','peso','precio'].includes(k)?num(A)-num(B):String(A??'').localeCompare(String(B??''),'es',{sensitivity:'base',numeric:true}); return r*st.dir||String(items[a].obj).localeCompare(String(items[b].obj),'es'); }); }
  const canDrag=!S.ro&&!sorted&&items.length>1;
  const BCOLS=[['Objeto','obj'],['Etapa','et'],['Grupo','gr'],['Cant.','cant'],['Peso (kg)','peso'],['Precio (₽)','precio'],['Efecto','efecto']];
  let h=`<div class="card"><h2><span class="row" style="gap:8px;letter-spacing:inherit">Mochila${items.length?`<span class="pill" style="text-transform:none;letter-spacing:0">${vis.length} de ${items.length} objetos</span>${hayF?'<button class="btn sm" data-act="mochLimpiar" style="text-transform:none;letter-spacing:0">Quitar filtros</button>':''}`:''}</span><span class="pill" data-c="mochTot"></span></h2>${items.length?`<div class="grid g4 mfl">
    <label class="f">Etapa<select data-bfl="e">${opts(etapas,F.e,'Todo')}</select></label>
    <label class="f">Grupo<select data-bfl="g">${opts(grupos,F.g,'Todo')}</select></label>
    <label class="f">Rareza<select data-bfl="rar">${opts(rarezas,F.rar,'Todas')}</select></label>
    <label class="f">Tipo de gasto<select data-bfl="gas">${opts(gastos,F.gas,'Todos')}</select></label>
</div>`:''}
    <div class="tw"><table class="moch bag"><thead><tr>${S.ro?'':'<th class="mx"><span class="sr">Ordenar</span></th><th class="mx"><span class="sr">Usar</span></th>'}${sortHead(BCOLS,st,'bsort')}${S.ro?'':'<th class="mx"></th>'}</tr></thead><tbody class="dlist" data-scope="moch">`;
  const grOpts=sel=>{ const o=id=>{ const g=GRUPOS.get(id)||GR_PROPIO.get(id); return `<option value="${id}"${id===sel?' selected':''}>${esc(g[1])}</option>`; };
    return `<option value="">Elegir grupo</option><optgroup label="Se puede equipar">${['EQ',...GR_EQ].map(o).join('')}</optgroup><optgroup label="Otros">${['OT',...[...GRUPOS.keys()].filter(id=>!GR_EQ.has(id))].map(o).join('')}</optgroup>`; };
  vis.forEach(i=>{ const it=items[i], r=info[i], g=gm[i], v=eqVivos(it,H), lib=Math.max(0,Math.floor(num(it.cant))-v.length), ab=T.mdet===i, pan=!S.ro&&T.eqI===i;
    const carga=cargaDe(it), auto=OBJ_EQ.has(String(it.obj).trim().toLowerCase())?' Su efecto se aplica solo en combate.':'';
    const quien=v.map(x=>H.get(x)).join(', ')+(v.length&&lib?` · ${libresTxt(lib)}`:'');
    const chip=v.length?(S.ro?`<span class="pill eqpill">Lo lleva ${esc(quien)}</span>`:`<button class="pill eqpill" data-act="eqPan" data-i="${i}" aria-expanded="${pan}" title="Cambiar quién lo lleva.${auto}">Lo lleva ${esc(quien)}</button>`):!S.ro&&num(it.cant)>0&&esEquipable(it)?`<button class="pill eqpill no" data-act="eqPan" data-i="${i}" aria-expanded="${pan}" title="Elegir quién lo lleva.${auto}">Equipar</button>`:'';
    h+=`<tr class="ditem${ab?' ab':''}" data-drag="${i}">${S.ro?'':`<td class="c-g">${canDrag?`<span class="grip" data-grip title="Arrastra para ordenar" aria-label="Arrastrar ${esc(it.obj||'objeto')}">⋮⋮</span>`:''}</td>`}
    ${S.ro?'':`<td class="c-u">${packItems(it.obj)&&num(it.cant)>0?`<button class="btn sm" data-act="openPack" data-i="${i}" title="Separa el kit en sus ítems">Abrir</button>`:esBall(it.obj)&&num(it.cant)>0?`<button class="btn sm" data-act="ballOpen" data-i="${i}" aria-haspopup="dialog" aria-label="Usar ${esc(it.obj)}">Usar</button>`:estucheBlanco(it.obj)&&num(it.cant)>0?`<button class="btn sm" data-act="estUso" data-i="${i}" aria-label="Usar ${esc(it.obj)}">Usar</button>`:usoDe(it.obj)&&num(it.cant)>0?`<button class="btn sm" data-act="useOpen" data-i="${i}" aria-expanded="${T.useI===i}" aria-label="Usar ${esc(it.obj)}">Usar</button>`:''}</td>`}
    <td class="c-o">${carga?`<div class="row" style="gap:6px;flex-wrap:nowrap"><button class="glove" data-act="mochUso" data-i="${i}" aria-pressed="${!!it.uso}" ${dis} title="${it.uso?'Mochila en uso: +'+carga+' kg de carga. Pulsa para dejar de usarla.':'Usar esta mochila: +'+carga+' kg de carga'}" aria-label="${it.uso?'Dejar de usar':'Usar'} ${esc(it.obj)}">🎒</button><div style="flex:1;min-width:0">`:''}<input data-f="mochila.${i}.obj" list="dl-pre" value="${esc(it.obj)}" title="${esc(it.obj)}" placeholder="Escribe un objeto" ${S.ro||(lk&&r)?'disabled':''} aria-label="Objeto">${carga&&it.uso?`<span class="pill sel" style="margin-top:4px;display:inline-block">En uso · +${carga} kg</span>`:''}${chip}${carga?'</div></div>':''}</td>
    <td class="c-e"${g.length>1?` title="También en ${esc(g.slice(1).map(x=>sinN(x[0])+' › '+x[1]).join(', '))}"`:''}>${g.length?esc(sinN(g[0][0])):'—'}${g.length&&(r||S.ro)?`<span class="mgr"> · ${esc(g[0][1])}</span>`:''}</td>
    <td class="c-r${r||!it.obj||S.ro?' tx':''}">${r||!it.obj?(g.length?esc(g[0][1]):'—'):S.ro?(g.length?esc(g[0][1]):'—'):`<select data-f="mochila.${i}.gr" aria-label="Grupo de ${esc(it.obj)}">${grOpts(it.gr||'')}</select>`}</td>
    <td class="c-c"><input type="number" min="0" data-f="mochila.${i}.cant" value="${num(it.cant)}" ${dis} aria-label="Cantidad"></td>
    <td class="c-p" data-l="Peso (kg)"><input type="number" min="0" step="0.1" data-f="mochila.${i}.peso" value="${num(it.peso)}" ${lk} aria-label="Peso en kg"></td>
    <td class="c-v" data-l="Precio"><span class="money"><input type="number" min="0" data-f="mochila.${i}.precio" value="${num(it.precio)}" ${lk} aria-label="Precio unitario en Pokepesos"><i aria-hidden="true">₽</i></span></td>
    <td class="c-f" data-l="Efecto"><input data-f="mochila.${i}.efecto" value="${esc(it.efecto)}" title="${esc(it.efecto)}" ${lk} aria-label="Efecto"><span class="eftxt">${esc(it.efecto||'')}</span></td>
    ${S.ro?'':`<td class="c-a"><button class="btn sm rm" data-act="rmItem" data-i="${i}" aria-label="Quitar ${esc(it.obj||'objeto')}">✕</button></td>`}
    <td class="c-m"><button class="btn sm" data-act="mochDet" data-i="${i}" aria-expanded="${ab}" aria-label="${ab?'Ocultar':'Ver'} detalle de ${esc(it.obj||'objeto')}">${ab?'▴':'▾'}</button></td></tr>${pan?`<tr class="fx"><td colspan="10"><div class="row usepanel"><div class="usebox"><div class="note" style="margin-bottom:6px">¿Quién lleva ${esc(it.obj)}? ${v.length?(lib?libresTxt(lib)[0].toUpperCase()+libresTxt(lib).slice(1)+'.':'No quedan libres.'):''}</div><div class="usegrid" role="group" aria-label="Quién lleva ${esc(it.obj)}">${[...H].filter(([id])=>!caja.has(id)||v.includes(id)).map(([id,n])=>{ const on=v.includes(id), ot=on?null:items.find(x=>x.obj&&eqHas(x,id)); return `<button class="btn useobj" data-act="eqTog" data-i="${i}" data-h="${esc(id)}" aria-pressed="${on}"><b>${esc(n)}</b><span class="note">${on?'Lo lleva · toca para quitar':ot?'Lleva '+esc(ot.obj):id==='E'?'Entrenador':'Sin objeto'}</span></button>`; }).join('')}</div></div><button class="btn" data-act="eqPan" data-i="${i}">Listo</button></div></td></tr>`:''}${T.useI===i&&usoDe(it.obj)?usoHTML(i,it,10):''}`; });
  if(!items.length) h+=`<tr><td colspan="10" class="note">La mochila está vacía.</td></tr>`; else if(!vis.length) h+=`<tr><td colspan="10" class="note">Ningún objeto cumple los filtros.</td></tr>`;
  const ordBar=S.ro?'':sorted?`<span class="note">Ordenada por columna: quita el orden (clic en el encabezado hasta que no tenga flecha) para arrastrar.</span><button class="btn sm" data-act="mochFijarOrden">Guardar este orden</button>`:items.length>1?'<span class="note">Arrastra ⋮⋮ para cambiar el orden.</span>':'';
  h+=`</tbody></table></div><div class="row" style="margin-top:8px">${S.ro||lockJug(f)?'':'<button class="btn" data-act="addItem">+ Objeto</button>'}${ordBar}</div><p class="note">El Entrenador carga 20 kg más 5 kg por cada punto de Fuerza, más lo que suma la mochila que marque con 🎒 (solo una a la vez). El objeto que lleva equipado un Pokémon no cuenta en el peso. Si el objeto está en la Tienda, su peso, precio y efecto se llenan solos (se agrega sin cobrar; para cobrarlo, usa «Comprar» en la Tienda). Los packs se guardan como unidades: «Ración de viaje (5 días)» queda como 5 × «Ración humana (día)».${lockJug(f)?' Ficha fijada: puedes usar (bajar la cantidad), equipar o quitar objetos, cambiar el nombre y el Grupo de los propios y comprar en la Tienda, pero no crear objetos ni editar su efecto, peso o precio.':''} Cada personaje (Entrenador y cada Pokémon del equipo) puede llevar 1 objeto: se elige en su ficha o aquí, con «Equipar», y cada uno ocupa 1 unidad. A un objeto propio (que no está en la Tienda) se le elige el Grupo; si es de «Se puede equipar», también se puede equipar.</p></div>`;
  return h;
}
/* nuevo orden de los objetos visibles (índices originales): ocupan, en ese orden, los mismos lugares que tenían */
function moverMochila(orden){ const f=S.cur; if(!f||S.ro||!f.mochila) return; const pos=[...orden].sort((a,b)=>a-b); const src=f.mochila.slice(); pos.forEach((p,k)=>{ f.mochila[p]=src[orden[k]]; }); T.eqI=T.useI=T.mdet=null; commit(true); }
function fillMochila(){ const f=S.cur; if(!f||f.tipo!=='E') return; const t=mochilaTotals(f); const el=document.querySelector('[data-c="mochTot"]'); if(el){ el.textContent=`Peso ${t.peso}/${t.cap} kg${t.mu?' (🎒 +'+cargaDe(t.mu)+')':''} · Valor ${t.valor.toLocaleString('es-CL')}\u00a0₽`; el.classList.toggle('ko',t.peso>t.cap); } }

/* ---------- Estuche MT (Entrenador): MT y MO aprendidas o por enseñar. Decisión del 2026-12-24: las MT no son objetos de la Mochila ----------
   f.estuche = [{c:'MT'|'MO', n:cantidad natural, m:ID del movimiento}]. Las MO son infinitas: enseñar no descuenta. */
const ESTUCHE_CLASES=['MT','MO'];
const estucheBlanco=nombre=>{ const k=String(nombre||'').trim().toLowerCase(); return k==='mt blanca'?'MT':k==='mo blanca'?'MO':null; };
function estucheHTML(f){
  const lk=S.ro||lockJug(f), items=f.estuche||[];
  let h=`<div class="card"><h2><span class="row" style="gap:8px;letter-spacing:inherit">Estuche MT${items.length?`<span class="pill" style="text-transform:none;letter-spacing:0">${items.length} ${items.length===1?'fila':'filas'}</span>`:''}</span></h2>
    <div class="tw"><table class="moch est"><thead><tr><th>Clase</th><th>Cantidad</th><th>Movimiento</th><th class="mx"><span class="sr">Detalles</span></th><th class="mx"><span class="sr">Enseñar</span></th>${S.ro?'':'<th class="mx"></th>'}</tr></thead><tbody>`;
  items.forEach((r,i)=>{ const m=atkById.get(r.m), dis=lk?'disabled':'', mt=r.c==='MT';
    h+=`<tr><td><select data-f="estuche.${i}.c" ${dis} aria-label="Clase de la fila ${i+1}">${ESTUCHE_CLASES.map(c=>`<option value="${c}"${r.c===c?' selected':''}>${c}</option>`).join('')}</select></td>
      <td><input type="number" min="0" step="1" data-f="estuche.${i}.n" value="${num(r.n)}" ${dis} aria-label="Cantidad de la fila ${i+1}"></td>
      <td><input data-f="estuche.${i}.m" list="dl-atk" value="${esc(m?m[1]:'')}" ${dis} placeholder="Movimiento" aria-label="Movimiento de la fila ${i+1}"></td>
      <td class="c-m"><button class="btn sm" data-act="estDet" data-i="${i}" ${m?'':'disabled'} aria-label="Ver detalle de ${esc(m?m[1]:'la fila '+(i+1))}">Detalles</button></td>
      <td class="c-m"><button class="btn sm" data-act="estEns" data-i="${i}" ${!S.ro&&m&&(!mt||num(r.n)>0)?'':'disabled'} aria-label="Enseñar ${esc(m?m[1]:'')}">Enseñar</button></td>
      ${S.ro?'':`<td class="c-a">${lk?'':`<button class="btn sm rm" data-act="rmEst" data-i="${i}" aria-label="Quitar fila ${i+1}">✕</button>`}</td>`}</tr>`; });
  if(!items.length) h+=`<tr><td colspan="${S.ro?5:6}" class="note">El Estuche está vacío.</td></tr>`;
  h+=`</tbody></table></div>${S.ro||lk?'':'<div class="row" style="margin-top:8px"><button class="btn" data-act="addEst">+ Movimiento</button></div>'}
    <p class="note">Enseñar a un Entrenador o a uno de sus Pokémon le graba el movimiento como en Herramientas › Movimientos. Una MT baja 1 al enseñarse; las MO son infinitas. Las MT Blanca y MO Blanca de la Mochila se usan con «Usar»: escribes el movimiento y se agrega aquí (gasta 1 de la Mochila).${lk?' Ficha fijada: puedes ver los detalles y enseñar, pero no agregar, quitar ni cambiar filas.':''}</p></div>`;
  return h;
}
/* Detalles de un movimiento del Estuche, con su Precio MT */
function estDetModal(i){ const r=(S.cur.estuche||[])[i], m=r&&atkById.get(r.m); if(!m) return;
  const precio=typeof m[16]==='number'?m[16].toLocaleString('es-CL')+'\u00a0₽':'—';
  const cel=(l,v)=>`<div><span class="note">${l}</span><div><b>${esc(v===undefined||v===''||v===null?'—':v)}</b></div></div>`;
  const md=modalOpen(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="estd-t"><h3 id="estd-t">${esc(m[1])}</h3>
    <p><span class="pill sel">Precio MT ${precio}</span></p>
    <div class="grid g4">${cel('Tipo',m[2])}${cel('Clase',m[3])}${cel('Atributo',m[4])}${cel('Nivel',m[5])}${cel('Precisión',m[6])}${cel('Base',m[7])}${cel('Clase de dado',m[8])}${cel('Blanco',m[9])}${cel('Distancia',m[10])}</div>
    <p><b>Efecto:</b> ${esc(m[11]||'—')}</p>${m[15]?`<p><b>Costos y bonos:</b> ${esc(m[15])}</p>`:''}
    <div class="row modal-acts"><button class="btn" data-m="x">Cerrar</button></div></div>`);
  md.addEventListener('click',e=>{ if(e.target===md||e.target.closest('[data-m="x"]')) md.remove(); }); }
/* Enseñar: elige el Entrenador o uno de sus Pokémon (fuera de la caja). Mismo criterio que Herramientas › Movimientos */
function estEnsModal(i){ const ref=S.open, r=(S.cur.estuche||[])[i], m=r&&atkById.get(r.m); if(!m||S.ro) return;
  const mt=r.c==='MT', quedan=num(r.n);
  const quien=[{id:'E',nom:charName(S.cur),f:S.cur}].concat(teamOf(ref).filter(p=>p.f.lugar!=='caja').map(p=>({id:p.id,nom:charName(p.f),f:p.f})));
  const body=quien.map(x=>{ const ya=(x.f.moves||[]).includes(r.m), sin=mt&&quedan<1, off=ya||sin;
    return `<button class="pick" data-est-pick="${esc(x.id)}"${off?' disabled':''}><span>${esc(x.nom)}</span><span class="note">${ya?'Ya conoce este movimiento':sin?'No quedan MT de este movimiento':'Aprende '+esc(m[1])}</span></button>`; }).join('');
  const md=modalOpen(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="este-t"><h3 id="este-t">Enseñar «${esc(m[1])}»</h3>
    <p class="note">${mt?`Quedan ${quedan} MT de este movimiento. Al elegir a alguien, baja 1.`:'Las MO son infinitas: no se gastan al enseñar.'} Ocupa su primer espacio libre de movimientos.</p>
    <div class="pk-list">${body}</div><div class="row modal-acts"><button class="btn" data-m="x">Cerrar</button></div></div>`);
  md.addEventListener('click',e=>{ if(e.target===md||e.target.closest('[data-m="x"]')){ md.remove(); return; }
    const b=e.target.closest('[data-est-pick]'); if(!b||b.disabled) return; md.remove(); ensenar(i,b.dataset.estPick); }); }
function ensenar(i,tid){ const ref=S.open, f=structuredClone(S.cur), r=(f.estuche||[])[i]; if(!r||!atkById.get(r.m)) return;
  const mv=r.m, mt=r.c==='MT', nombre=atkById.get(mv)[1];
  if(mt&&num(r.n)<1){ showBanner('No quedan MT de ese movimiento.'); return; }
  let tf, tref; if(tid==='E'){ tf=f; tref=ref; }
  else { const p=teamOf(ref).find(x=>x.id===tid); if(!p) return; tf=structuredClone(p.f); tref={src:ref.src,uid:ref.uid,id:p.id}; }
  if((tf.moves||[]).includes(mv)){ showBanner(`${charName(tf)} ya conoce ${nombre}.`); return; }
  tf.moves=[...(tf.moves||[])]; const k=tf.moves.findIndex(v=>!v); if(k<0) tf.moves.push(mv); else tf.moves[k]=mv;
  if(mt) r.n=num(r.n)-1;
  if(tid!=='E') saveFicha(tref,tf);
  saveFicha(ref,f); logRoll(charName(tf),`Aprende ${nombre} (Estuche ${mt?'MT':'MO'} de ${charName(f)})`,null);
  showBanner(`${charName(tf)} aprende ${nombre}.`); renderSheet(); }
/* Usar MT Blanca o MO Blanca: se escribe el movimiento y se graba en el Estuche de esa clase; gasta 1 de la Mochila */
function estUsoModal(i){ const it=(S.cur.mochila||[])[i], c=it&&estucheBlanco(it.obj); if(!c||S.ro||num(it.cant)<1) return;
  const md=modalOpen(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="estu-t"><h3 id="estu-t">Usar ${esc(it.obj)}</h3>
    <p class="note">Escribe el movimiento que se graba en el Estuche ${c}. Se gasta 1 ${esc(it.obj)}.</p>
    <input type="search" list="dl-atk" id="estu-q" placeholder="Nombre del movimiento…" aria-label="Movimiento a grabar" style="width:100%;text-align:left;margin-bottom:6px">
    <p class="note ko" id="estu-err"></p>
    <div class="row modal-acts"><button class="btn" data-m="x">Cancelar</button><button class="btn pri" data-m="ok">Grabar en el Estuche ${c}</button></div></div>`);
  const q=md.querySelector('#estu-q'); if(q) q.focus();
  md.addEventListener('click',e=>{ if(e.target===md||e.target.closest('[data-m="x"]')){ md.remove(); return; }
    if(!e.target.closest('[data-m="ok"]')) return;
    const id=atkByName.get(q.value.toLowerCase().trim())||'';
    if(!id){ md.querySelector('#estu-err').textContent='Movimiento no encontrado.'; return; }
    md.remove(); usarBlanco(i,c,id); }); }
function usarBlanco(i,c,mv){ const ref=S.open, f=structuredClone(S.cur), it=(f.mochila||[])[i];
  if(!it||num(it.cant)<1||estucheBlanco(it.obj)!==c){ showBanner('Ese objeto ya no está en la Mochila.'); renderSheet(); return; }
  f.estuche ||= []; const r=f.estuche.find(x=>x.c===c&&x.m===mv); if(r) r.n=num(r.n)+1; else f.estuche.push({c,n:1,m:mv});
  const nombre=atkById.get(mv)[1]; it.cant=num(it.cant)-1; eqTrim(it); if(num(it.cant)<=0) f.mochila.splice(i,1);
  saveFicha(ref,f); logRoll(charName(f),`Graba ${nombre} en el Estuche ${c} (usa ${it.obj})`,null);
  showBanner(`${nombre} grabado en el Estuche ${c}.`); T.useI=null; renderSheet(); }

/* ---------- plantillas ---------- */
function blankAttr(){ const o={}; ATTR.forEach(k=>o[k]={r:'',b:0}); return o; }
/* Vínculo del Pokémon con su Entrenador (−10 a 10): frase de la escala y tramo con efecto */
const VIN_FRASE=['Te odio. Si puedo te mato','Te odio, Te dañaré y escaparé','Te odio. Escaparé y si puedo te daño','Te odio. Mi prioridad es escapar.','Te detesto. Cuando pueda te daño','Te detesto. Te obedezco, Dañaré a tus pokes y a ti y escaparé cuando pueda','Te detesto. Te obedezco pero escaparé cuando pueda','Me caes muy mal. Me alejo de ti.','Me caes mal. Te doy la espalda','Ojalá estuviera otro en tu lugar.','Neutral','Pareces simpático','Me agradas','Me caes Bien','Somos conocidos','Somos amigos','Somos buenos amigos','Somos amigos cercanos','Eres mi mejor amigo.','Te protegeré para que no te hieran, incluso si me hieren','Moriré por ti si es necesario'];
const VIN_TRAMOS=[[-10,-6,'Hostil','dn','No obedece. El Master lo maneja según la escala (escapar o dañar).'],[-5,-4,'Rebelde','dn','Obedece. Si queda suelto o sin vigilancia, escapa. −4 a las tiradas de Comandar.'],[-3,-1,'Distante','wa','Obedece. −2 a las tiradas de Comandar.'],[0,4,'Neutral','','Sin cambios.'],[5,8,'Amistad','up','+2 a las tiradas de Comandar.'],[9,10,'Lealtad','up','+4 a Comandar. 9: una vez por combate, usa su Reacción para recibir un ataque dirigido al Entrenador. 10: además, una vez por combate resiste con 1 PS un golpe que lo debilitaría.']];
function vinTramo(v){ const t=VIN_TRAMOS.find(t=>v>=t[0]&&v<=t[1])||VIN_TRAMOS[3]; return {t:t[2],c:t[3],fx:t[4]}; }
function newTrainer(extra={}){ const tal={}; ALL_TAL.forEach(t=>tal[t]=''); return Object.assign({tipo:'E',genero:'M',nombre:'Nuevo entrenador',rango:'Starter',attr:blankAttr(),tal,tipos:['',''],habilidad:'',estF:'',estM:'',profesion:'',edad:'',dinero:0,exp:0,pd:3,defectos:['','',''],meritos:['','','','','',''],dano:0,velMod:'Normal',iniTal:'',cEsq:0,cTem:0,bEv:0,ic:0,prec:0,moves:['M0000','','','','',''],notas:'',img:'',creado:new Date().toISOString()},extra); }
/* Vínculo = signo × parte entera del log base 2 de |Exp. Vínculo| (−16 → −4), acotado a −10…10 */
const vinOf=e=>{ e=Math.round(num(e)); if(!e) return 0; const v=Math.floor(Math.log2(Math.abs(e))); return clamp(e<0?-v:v,-10,10); };
/* Exp. Vínculo que da un Vínculo t (inversa de vinOf) */
const expDeVinc=t=>{ t=clamp(Math.round(num(t)),-10,10); return t===0?0:t>0?2**t:-(2**-t); };
function syncVinc(f){ if(f.expVinc===undefined) f.expVinc=expDeVinc(num(f.vinculo)); f.vinculo=vinOf(f.expVinc); return f.vinculo; }
function newPokemon(extra={}){ return Object.assign({tipo:'P',vinculo:0,expVinc:0,exp:0,genero:'M',nombre:'',especie:'',rango:'Starter',nat:'',attr:blankAttr(),habilidad:'',estF:'',estM:'',dano:0,velMod:'Normal',cEsq:0,cTem:0,bEv:0,ic:0,prec:0,moves:['M0000','','','','',''],entrenador:'',lugar:'',objeto:'',notas:'',img:'',creado:new Date().toISOString()},extra); }

async function createDoc(src,f){
  if(!S.canWrite) return;
  if(src==='jug'&&f.enMesa===undefined) f.enMesa=false;
  const id=newId(); const r={src,uid:(src==='jug'||src==='nota')?S.uid:null,id};
  if(src==='jug'||src==='nota') await ensurePlayerDoc();
  putF(r,f); openRef(r);
  try{ await S.db.doc(pathOf(r)).set(f); setStatus('Guardado'); }catch(e){ onWriteError(e); }
}
async function deleteRef(r,conEquipo){
  if(!getF(r)) return;
  const kids = (r.src==='jug'||r.src==='master')? teamOf(r):[];
  delLocal(r); if(conEquipo) kids.forEach(k=>delLocal(k)); S.open=null; S.cur=null; render();
  try{
    await S.db.doc(pathOf(r)).delete();
    if(conEquipo){ for(const k of kids) await S.db.doc(pathOf(k)).delete(); setStatus('Borrado'); return; }
    for(const k of kids){ const kf=structuredClone(getF(k)); if(!kf) continue; kf.entrenador=''; kf.lugar=''; putF(k,kf); await S.db.doc(pathOf(k)).set(kf); }
    setStatus('Borrado');
  }catch(e){ onWriteError(e); }
}
function poolOf(src,uid){ return src==='master'? Object.entries(S.master).map(([id,f])=>({src,uid:null,id,f})) : Object.entries(S.fichas[uid]||{}).map(([id,f])=>({src:'jug',uid,id,f})); }
function teamOf(r){
  return poolOf(r.src,r.uid).filter(x=>x.f.tipo==='P'&&x.f.entrenador===r.id).sort((a,b)=>(a.f.lugar==='caja')-(b.f.lugar==='caja')||(a.f.creado||'').localeCompare(b.f.creado||''));
}

/* ---------- listas ---------- */
function itemHTML(x,sub,conEsp){
  const f=x.f, c=calc(f), dx=f.tipo==='P'?dexById.get(f.especie):null; const oc=S.view==='combate'&&cbOcultoKey(refKey(x));
  const r=c.ps?clamp(c.act/c.ps,0,1):0;
  const nm = f.tipo==='P'?(f.nombre||(dx?dx[1]:'Pokémon sin especie')):(f.nombre||'Entrenador');
  const sub2 = f.tipo==='P'? `${dx?dexLabel(dx):'—'} · ${f.rango||''}${f.lugar==='caja'?' · caja':''}` : `Entrenador · ${f.rango||''}`;
  const cur = S.open&&S.open.id===x.id;
  const btn=`<button class="item${sub?' sub':''}" data-open="${esc(refKey(x))}" aria-current="${cur}"><span class="n">${inCombat(refKey(x))?'🥊 ':''}${cnIn(refKey(x))?'🎀 ':''}${esc(oc?'???':nm)}${conEsp?` <span class="note">(${esc(especieTxt(f))})</span>`:''}</span>${oc?'':`<span class="pill">${c.act}/${c.ps}</span>`}<span class="s">${esc(oc?'Incógnita':conEsp?statsCombate(f):sub2)}</span><span class="hp" style="${oc?'display:none':''}"><i style="width:${r*100}%;background:${vidaColor(r)}"></i></span></button>`;
  const propio=S.canWrite&&((x.src==='jug'&&x.uid===S.uid)||isMaster())&&(S.view==='mis'||S.view==='mesa'||S.view==='master');
  const gl=canGlove(x)&&(S.view==='mesa'||S.view==='master'||S.view==='mis');
  if(gl||propio) return `<div class="irow${sub?' sub':''}">${btn.replace('class="item sub"','class="item"')}<div class="acts">${gl?gloveBtn(refKey(x)):''}${gl&&f.tipo==='E'?ribbonBtn(refKey(x)):''}${propio?mesaBtn(x):''}</div></div>`;
  return btn;
}
/* visibilidad de las notas: pub = toda la mesa · priv = su dueño y los Masters (por defecto) · yo = solo su dueño (opción de los Masters) */
const NOTA_VIS={pub:'Pública',priv:'Privada',yo:'Solo yo'};
const notaVis=f=>NOTA_VIS[f.vis]?f.vis:'priv';
function notaVisible(u,f){ if(u===S.uid) return true; const v=notaVis(f); return v==='pub'||(v==='priv'&&isMaster())||(f.editores||[]).includes(S.uid); }
/* Avisar (2026-12-06, reemplaza el @jugador en el texto): se puede avisar a quien puede leer la nota, incluido su autor (si otro editor le contestó), salvo a uno mismo.
   La visibilidad decide quién la lee; un editor también la lee porque la escribe. */
function lectoresNota(f,owner){ const v=notaVis(f);
  return Object.keys(S.players||{}).filter(u=>u!==S.uid&&enMesa(u)&&(u===owner||v==='pub'||(f.editores||[]).includes(u)||(v==='priv'&&(S.masters||[]).includes(u)))); }
const bitVis=f=>f.vis==='yo'?'yo':f.vis==='todos'?'todos':'masters';
const bitVisible=f=>bitVis(f)!=='yo'||!f.autor||f.autor===S.uid;
function notasDe(u){ return Object.entries(S.notas[u]||{}).filter(([,f])=>notaVisible(u,f)).map(([id,f])=>({src:'nota',uid:u,id,f})).sort((a,b)=>(b.f.creado||'').localeCompare(a.f.creado||'')); }
const NOTES_OPEN=new Set((()=>{ try{ return JSON.parse(localStorage.getItem('pkrpg.notas')||'[]')||[]; }catch(_){ return []; } })());
function toggleNotes(u){ NOTES_OPEN.has(u)?NOTES_OPEN.delete(u):NOTES_OPEN.add(u); try{ localStorage.setItem('pkrpg.notas',JSON.stringify([...NOTES_OPEN])); }catch(_){} renderList(); }
/* 🔔 cuando hay alguna nota con aviso sin leer (en la categoría, el jugador y la carpeta) */
const BELL='<span class="bell" title="Tienes una nota por leer" aria-label="Nota por leer">🔔</span>';
const hayAviso=l=>l.some(pingActivo);
function notesBlock(u,notas,empty,carpetas=false,label=''){ if(!notas.length) return empty?`<p class="note">${empty}</p>`:''; const open=NOTES_OPEN.has(u);
  return `<div class="nblk"><button class="item ntog" data-notes="${esc(u)}" aria-expanded="${open}"><span class="n">${open?'▾':'▸'} ${label||'Notas'}${hayAviso(notas)?' '+BELL:''}</span><span class="pill">${notas.length}</span></button>${open?`<div class="team">${notesInner(u,notas,carpetas)}</div>`:''}</div>`; }
/* Notas: orden por fecha o manual (arrastrando) y carpetas; el orden y el modo quedan en este navegador */
const nordKey=u=>'pkrpg.nord.'+(S.uid||'')+'.'+u;
function nordOf(u){ try{ return localStorage.getItem(nordKey(u))==='manual'?'manual':'fecha'; }catch(_){ return 'fecha'; } }
function setNord(u,m){ try{ localStorage.setItem(nordKey(u),m); }catch(_){} renderList(); }
const porFecha=(a,b)=>(b.f.fecha||'').localeCompare(a.f.fecha||'')||(b.f.creado||'').localeCompare(a.f.creado||'');
function notesInner(u,notas,carpetas){ /* las carpetas se muestran en Mesa y en la Ficha del jugador */
  const mode=nordOf(u); const groups={}; notas.forEach(x=>{ (groups[carpetas?(x.f.carpeta||'').trim():''] ||= []).push(x); });
  const names=Object.keys(groups).sort((a,b)=>(a!=='')-(b!=='')||a.localeCompare(b));
  const bar=`<div class="nbar" role="group" aria-label="Orden de las notas"><span class="note">Orden</span><button class="btn sm" data-nord="${esc(u)}|fecha" aria-pressed="${mode==='fecha'}">Fecha</button><button class="btn sm" data-nord="${esc(u)}|manual" aria-pressed="${mode==='manual'}" title="Arrastra el asa ⋮⋮ para ordenar">Manual</button></div>`;
  return bar+names.map(n=>{ const sc='nota.'+u+'.'+n; let l=groups[n].slice().sort(porFecha); if(mode==='manual') l=sortByOrder(l,sc,x=>x.id);
    const items=mode==='manual'?`<div class="dlist nitems" data-scope="${esc(sc)}">${l.map(x=>`<div class="ditem nrow" data-drag="${esc(x.id)}"><span class="grip" data-grip title="Arrastra para ordenar" aria-label="Arrastrar ${esc(x.f.titulo||'la nota')}">⋮⋮</span>${noteItem(x)}</div>`).join('')}</div>`:`<div class="nitems">${l.map(noteItem).join('')}</div>`;
    if(!n) return items; const key='nf|'+u+'|'+n; const open=S.folders[key]!==false;
    return `<details class="fold nfold" data-fold="${esc(key)}" ${open?'open':''}><summary><span>${esc(n)}${hayAviso(l)?' '+BELL:''} <span class="pill">${l.length}</span></span></summary>${items}</details>`; }).join(''); }
function carpetasNotas(u){ const src=u==='__bit'?Object.values(S.bit):Object.values(S.notas[u]||{}); return [...new Set(src.map(f=>(f.carpeta||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b)); }
function noteItem(x){ const cur=S.open&&S.open.id===x.id; const vis=x.src==='bit'?(bitVis(x.f)==='yo'?'Solo yo':''):NOTA_VIS[notaVis(x.f)]; return `<button class="item note-i${pingActivo(x)?' ping':''}" data-open="${esc(refKey(x))}" aria-current="${cur}"><span class="n">${vis&&vis!=='Pública'?'🔒 ':''}${esc(x.f.titulo||'Sin título')}</span><span class="pill">${esc(x.f.fecha||'')}</span><span class="s">${esc((x.f.texto||'').slice(0,80))}</span></button>`; }
/* orden propio de cada jugador (en este navegador) y equipos desplegables */
const ordKey=scope=>'pkrpg.ord.'+(S.uid||'')+'.'+scope;
function loadOrder(scope){ try{ return JSON.parse(localStorage.getItem(ordKey(scope))||'[]')||[]; }catch(_){ return []; } }
function saveOrder(scope,ids){ try{ localStorage.setItem(ordKey(scope),JSON.stringify(ids)); }catch(_){} }
const TEAM_OPEN=new Set((()=>{ try{ return JSON.parse(localStorage.getItem('pkrpg.teams')||'[]')||[]; }catch(_){ return []; } })());
function toggleTeam(k){ TEAM_OPEN.has(k)?TEAM_OPEN.delete(k):TEAM_OPEN.add(k); try{ localStorage.setItem('pkrpg.teams',JSON.stringify([...TEAM_OPEN])); }catch(_){} renderList(); }
function groupHTML(pool,scope='mis'){
  const o=loadOrder(scope); const pos=id=>{ const i=o.indexOf(id); return i<0?1e9:i; };
  const trainers=pool.filter(x=>x.f.tipo==='E').sort((a,b)=>pos(a.id)-pos(b.id)||(a.f.creado||'').localeCompare(b.f.creado||''));
  const ids=new Set(trainers.map(t=>t.id));
  let h='';
  for(const t of trainers){ const team=teamOf(t); const k=refKey(t); const open=TEAM_OPEN.has(k);
    h+=`<div class="tgrp ditem" data-drag="${esc(t.id)}"><div class="trow"><span class="grip" data-grip title="Arrastra para ordenar" aria-label="Arrastrar ${esc(charName(t.f))}">⋮⋮</span><button class="tog" data-team="${esc(k)}" aria-expanded="${open}" title="${open?'Ocultar':'Mostrar'} equipo" aria-label="${open?'Ocultar':'Mostrar'} el equipo de ${esc(charName(t.f))}" ${team.length?'':'disabled'}>${open?'▾':'▸'}<small>${team.length}</small></button>${itemHTML(t)}</div>${open&&team.length?`<div class="team">${team.map(p=>itemHTML(p,true)).join('')}</div>`:''}</div>`; }
  const loose=pool.filter(x=>x.f.tipo==='P'&&!ids.has(x.f.entrenador));
  return {h: h?`<div class="tlist dlist" data-scope="${esc(scope)}">${h}</div>`:'', loose:loose.map(p=>itemHTML(p)).join('')};
}
/* arrastrar para ordenar (mouse y pantalla táctil): .dlist[data-scope] > .ditem[data-drag], asa [data-grip] */
let DRAG=null, DRAG_END=0;
function sortByOrder(list,scope,idOf){ const o=loadOrder(scope); const pos=x=>{ const i=o.indexOf(idOf(x)); return i<0?1e9:i; }; return list.map((x,i)=>[x,i]).sort((a,b)=>pos(a[0])-pos(b[0])||a[1]-b[1]).map(a=>a[0]); }
document.addEventListener('pointerdown',e=>{ const g=e.target.closest('[data-grip]'); if(!g||(e.button!==undefined&&e.button>0)) return; const el=g.closest('.ditem'); const box=el&&el.parentElement; if(!el||!box||!box.classList.contains('dlist')) return;
  e.preventDefault(); DRAG={el,box,id:e.pointerId,moved:false,y:e.clientY,late:false}; el.classList.add('dragging'); document.body.classList.add('is-dragging'); requestAnimationFrame(dragScroll); });
function dragPlace(){ const y=DRAG.y; const sibs=[...DRAG.box.children].filter(x=>x!==DRAG.el&&x.classList.contains('ditem'));
  const ref=sibs.find(x=>{ const r=x.getBoundingClientRect(); return y<r.top+r.height/2; })||null;
  if(DRAG.el.nextElementSibling!==ref||(!ref&&DRAG.box.lastElementChild!==DRAG.el)){ DRAG.box.insertBefore(DRAG.el,ref); DRAG.moved=true; } }
/* Cerca del borde de arriba o de abajo, la página se desplaza sola mientras se arrastra */
function dragScroll(){ if(!DRAG) return; const top=Math.max(0,...[...document.querySelectorAll('header')].filter(h=>/sticky|fixed/.test(getComputedStyle(h).position)).map(h=>h.getBoundingClientRect().bottom))+56, bot=innerHeight-56, y=DRAG.y;
  const v=y<top?-Math.min(16,3+(top-y)/5):y>bot?Math.min(16,3+(y-bot)/5):0; if(v&&DRAG.moved){ let c=DRAG.box.parentElement; while(c&&c!==document.body&&!(c.scrollHeight>c.clientHeight+1&&/auto|scroll/.test(getComputedStyle(c).overflowY))) c=c.parentElement; (c&&c!==document.body?c:window).scrollBy(0,v); dragPlace(); }
  requestAnimationFrame(dragScroll); }
window.addEventListener('pointermove',e=>{ if(!DRAG||e.pointerId!==DRAG.id) return; if(e.pointerType==='mouse'&&!e.buttons){ endDrag(e); return; } e.preventDefault(); DRAG.y=e.clientY; dragPlace(); },{passive:false});
function endDrag(e){ if(!DRAG||e.pointerId!==DRAG.id) return; const {el,box,moved,late}=DRAG; DRAG=null; el.classList.remove('dragging'); document.body.classList.remove('is-dragging'); DRAG_END=Date.now();
  if(box.dataset.scope==='moch'){ const orden=[...box.children].filter(x=>x.classList.contains('ditem')).map(x=>num(x.dataset.drag));
    if(late&&S.open&&S.cur){ const f=getF(S.open), path=pathOf(S.open), ids=m=>JSON.stringify((m||[]).map(it=>it.obj)); /* llegó algo mientras se arrastraba: se ordena sobre lo último guardado */
      if(f&&!pend[path]&&!inflight[path]){ const igual=ids(f.mochila)===ids(S.cur.mochila); S.cur=structuredClone(f); if(!igual){ if(moved) showBanner('La Mochila cambió mientras la ordenabas. Inténtalo de nuevo.'); render(); return; } } }
    if(moved) moverMochila(orden); if(late) onRemote(); return; }
  if(moved) saveOrder(box.dataset.scope,[...box.children].filter(x=>x.classList.contains('ditem')).map(x=>x.dataset.drag)); if(late) onRemote(); else renderList(); }
window.addEventListener('pointerup',endDrag); window.addEventListener('pointercancel',endDrag); window.addEventListener('blur',()=>{ if(DRAG) endDrag({pointerId:DRAG.id}); });
/* tocar el asa no abre ni pliega nada */
/* menú del perfil: nombre, foto y mesa */
document.addEventListener('click',e=>{ const m=$('#whoMenu'); if(!m) return; const b=e.target.closest('#whoBtn');
  if(b){ m.hidden=!m.hidden; b.setAttribute('aria-expanded',String(!m.hidden)); renderWho(); return; }
  if(!m.hidden&&!e.target.closest('#whoMenu')){ m.hidden=true; $('#whoBtn').setAttribute('aria-expanded','false'); } });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ const m=$('#whoMenu'); if(m&&!m.hidden){ m.hidden=true; $('#whoBtn').setAttribute('aria-expanded','false'); $('#whoBtn').focus(); } } });
document.addEventListener('click',e=>{ if(e.target.closest('[data-grip]')||Date.now()-DRAG_END<250&&e.target.closest('.dlist')){ e.preventDefault(); e.stopPropagation(); } },true);
function folderHTML(pool,addAct){
  const groups={}; pool.forEach(x=>{ if(x.f.tipo==='P'&&x.f.entrenador&&pool.some(t=>t.id===x.f.entrenador)) return; const k=x.f.carpeta||''; (groups[k] ||= []).push(x); });
  const names=sortByOrder(Object.keys(groups).sort((a,b)=>(a==='')-(b==='')||a.localeCompare(b)),'mf.'+addAct,n=>n);
  if(!names.length) return '';
  return `<div class="dlist" data-scope="${esc('mf.'+addAct)}">`+names.map(n=>{ const sel=groups[n]; const all=pool.filter(x=>sel.includes(x)||sel.some(t=>t.id===x.f.entrenador));
    const key=addAct+'|'+n; const g=groupHTML(all,'m.'+key); const open=S.folders[key]!==false;
    return `<details class="fold ditem" data-drag="${esc(n)}" data-fold="${esc(key)}" ${open?'open':''}><summary><span><span class="grip" data-grip title="Arrastra para ordenar" aria-label="Arrastrar la carpeta ${esc(n||'Sin carpeta')}">⋮⋮</span>${esc(n||'Sin carpeta')} <span class="pill">${sel.length}</span></span>${S.canWrite?`<button class="btn sm" data-act="${addAct}" data-folder="${esc(n)}">+</button>`:''}</summary><div class="items">${g.h+g.loose}</div></details>`; }).join('')+`</div>`;
}
function renderList(){
  if(DRAG) return;
  const L=$('#list'); let h='';
  if(S.view==='mis'){
    const g=groupHTML(poolOf('jug',S.uid),'mis');
    const alias = (S.players[S.uid]||{}).alias || S.me?.name || '';
    const notas=notasDe(S.uid);
    h+=`<div class="grp"><h3>Mis notas ${S.canWrite?'<button class="btn sm" data-act="newNota">+ Nota</button>':''}</h3><div class="items">${notesBlock(S.uid,notas,'Notas de tu personaje. Son privadas (solo tú y los Masters) hasta que las hagas públicas.',true)}</div></div>`;
    h+=`<div class="grp"><h3>Entrenadores ${S.canWrite?'<button class="btn sm" data-act="newE">+ Entrenador</button>':''}</h3><div class="items">${g.h||'<p class="note">Aún no tienes entrenadores.</p>'}</div></div>`;
    h+=`<div class="grp"><h3>Pokémon sueltos ${S.canWrite?'<button class="btn sm" data-act="newP">+ Pokémon</button>':''}</h3><div class="items">${g.loose||'<p class="note">Pokémon sin entrenador, para probar o guardar.</p>'}</div></div>`;
    if(isMaster()){ const otros=Object.keys(S.allPlayers).filter(u=>u!==S.uid).sort((a,b)=>String(S.allPlayers[a].alias||'').localeCompare(String(S.allPlayers[b].alias||''),'es'));
      for(const u of otros){ const head=`<span class="row" style="gap:6px;flex-wrap:nowrap">${puntoDe(u)}${fotoDe(u)?`<img class="av" src="${esc(fotoDe(u))}" alt="">`:''}<span${colorDe(u)?` style="color:${esc(colorDe(u))}"`:''}>${esc(S.allPlayers[u].alias||'Jugador')}</span>${S.masters.includes(u)?' · Master':''}</span>`;
        if(S.players[u]){ const gu=groupHTML(poolOf('jug',u),'fichas.'+u);
          h+=`<div class="grp"><h3>${head}</h3><div class="items">${(gu.h+gu.loose)||'<p class="note">Sin fichas.</p>'}</div></div>`; }
        else { /* fuera de la campaña: sus fichas se piden solo al abrir la sección */
          const gu=S.subs['f'+u]?groupHTML(poolOf('jug',u),'fichas.'+u):null;
          h+=`<details class="fold cat" data-fold="${esc('lazy|'+u)}" ${S.folders['lazy|'+u]===true?'open':''}><summary>${head}</summary><div class="items">${gu?((gu.h+gu.loose)||'<p class="note">Sin fichas.</p>'):'<p class="note">Abre esta sección para cargar sus fichas.</p>'}</div></details>`; } } }
  } else if(S.view==='mesa'){
    h+=`<div class="grp"><h3>Mesa</h3><div class="items"><button class="item" data-hist="1" aria-current="${S.open?.src==='hist'}"><span class="n">Historial de dados</span><span class="pill">${allRolls().length}</span></button></div></div>`;
    const bitMesa=Object.entries(S.bit).filter(([,f])=>bitVis(f)==='todos').map(([id,f])=>({src:'bit',uid:null,id,f})).sort((a,b)=>(b.f.fecha||'').localeCompare(a.f.fecha||'')||(b.f.creado||'').localeCompare(a.f.creado||''));
    const catOpen=k=>S.folders['cat|'+k]!==false;
    h+=`<details class="fold cat" data-fold="cat|bitacora" ${catOpen('bitacora')?'open':''}><summary><span>Bitácora</span> <span class="pill">${bitMesa.length}</span></summary><div class="items">${bitMesa.map(noteItem).join('')||'<p class="note">Sin registros todavía.</p>'}</div></details>`;
    const uids=sortByOrder(Object.keys(S.players).sort((a,b)=>(a===S.uid)-(b===S.uid)||String(S.players[a].alias).localeCompare(String(S.players[b].alias))),'mesa',u=>u);
    h+=`<details class="fold cat" data-fold="cat|fichas" ${catOpen('fichas')?'open':''}><summary><span>Fichas</span></summary><div class="dlist" data-scope="mesa">`;
    for(const u of uids){ const g=groupHTML(poolOf('jug',u).filter(x=>x.f.enMesa!==false),'mesa.'+u);
      h+=`<div class="grp ditem" data-drag="${esc(u)}"><h3><span class="row" style="gap:6px;flex-wrap:nowrap"><span class="grip" data-grip title="Arrastra para ordenar" aria-label="Arrastrar a ${esc(S.players[u].alias||'Jugador')}">⋮⋮</span>${puntoDe(u)}${fotoDe(u)?`<img class="av" src="${esc(fotoDe(u))}" alt="">`:''}<span${colorDe(u)?` style="color:${esc(colorDe(u))}"`:''}>${esc(S.players[u].alias||'Jugador')}</span>${u===S.uid?' (tú)':''}${S.masters.includes(u)?' · Master':''}</span></h3><div class="items">${(g.h+g.loose)||'<p class="note">Sin fichas.</p>'}</div></div>`; }
    h+=`</div></details>`;
    const npcs=Object.entries(S.master).filter(([,f])=>enMesaOn({src:'master',f})).map(([id,f])=>({src:'master',uid:null,id,f})).sort((a,b)=>charName(a.f).localeCompare(charName(b.f),'es'));
    h+=`<details class="fold cat" data-fold="cat|npc" ${catOpen('npc')?'open':''}><summary><span>NPC en la Mesa</span></summary><div class="items">${npcs.map(x=>itemHTML(x)).join('')||'<p class="note">Ningún NPC acompaña a los jugadores todavía.</p>'}</div></details>`;
    const conNotas=uids.map(u=>[u,notasDe(u)]).filter(([,n])=>n.length);
    h+=`<details class="fold cat" data-fold="cat|notas" ${catOpen('notas')?'open':''}><summary><span>Notas${conNotas.some(([,n])=>hayAviso(n))?' '+BELL:''} <span class="pill">${conNotas.reduce((a,[,n])=>a+n.length,0)}</span></span></summary>`;
    /* cada jugador se despliega desde su nombre (sin el «Notas» repetido) */
    h+=conNotas.length?`<div class="items">${conNotas.map(([u,n])=>notesBlock(u,n,'',true,`<span class="row" style="gap:6px;flex-wrap:nowrap;display:inline-flex">${puntoDe(u)}<span${colorDe(u)?` style="color:${esc(colorDe(u))}"`:''}>${esc(S.players[u].alias||'Jugador')}</span>${u===S.uid?' (tú)':''}</span>`)).join('')}</div>`:'<p class="note">Nadie ha compartido notas todavía.</p>';
    h+=`</details>`;
  } else if(S.view==='master'){
    const pool=Object.entries(S.master).map(([id,f])=>({src:'master',uid:null,id,f}));
      /* un Pokémon con Entrenador va en el equipo de ese Entrenador, nunca también en Salvajes */
    const npcs=pool.filter(x=>x.f.cat!=='salvaje'||!!x.f.entrenador); const wild=pool.filter(x=>x.f.cat==='salvaje'&&!x.f.entrenador);
    const bits=Object.entries(S.bit).filter(([,f])=>bitVisible(f)).map(([id,f])=>({src:'bit',uid:null,id,f})).sort((a,b)=>(b.f.fecha||'').localeCompare(a.f.fecha||'')||(b.f.creado||'').localeCompare(a.f.creado||''));
    h+=`<div class="grp"><h3>Bitácora y notas ${S.canWrite?'<button class="btn sm" data-act="newBit">+ Entrada</button>':''}</h3><div class="items">${notesBlock('__bit',bits,'Resúmenes de sesión y notas de los Masters. Cada entrada puede quedar solo para ti.',true)}</div></div>`;
    h+=`<div class="grp"><h3>NPC ${S.canWrite?'<button class="btn sm" data-act="newNpc" data-folder="">+ NPC</button>':''}</h3>
      ${S.canWrite?`<div class="row" style="margin-bottom:6px"><input id="newFolder" class="btn" style="flex:1;min-width:0;text-align:left" placeholder="Nueva carpeta (p. ej. Gimnasio Plateada)" aria-label="Nombre de la carpeta"><button class="btn sm" data-act="newFolderNpc">Crear</button></div>`:''}
      ${folderHTML(npcs,'newNpc')||'<p class="note">Entrenadores y Pokémon de NPC, ordenados por carpeta.</p>'}</div>`;
    h+=`<div class="grp"><h3>Salvajes ${S.canWrite?'<button class="btn sm" data-act="newWild" data-folder="">+ Salvaje</button>':''}</h3>${folderHTML(wild,'newWild')||'<p class="note">Pokémon salvajes para los encuentros. También admiten carpetas (p. ej. Ruta 1).</p>'}</div>`;
    if(S.owner){
      const mm=miembrosDe(MESA); const todos=Object.keys(S.allPlayers).filter(u=>u!==S.uid).sort((a,b)=>String(S.allPlayers[a].alias).localeCompare(String(S.allPlayers[b].alias)));
      h+=`<div class="grp"><h3>Campaña · ${esc(mesaNombre(MESA))}</h3><div class="items">${todos.map(u=>{ const r=mm===null?(S.masters.includes(u)?'master':'jug'):(mm[u]||(S.masters.includes(u)?'master':'')); return `<label class="row mrow"><span>${fotoDe(u)?`<img class="av" src="${esc(fotoDe(u))}" alt="">`:''}${esc(S.allPlayers[u].alias||'Jugador')}</span><select class="btn sm" data-mrole="${esc(u)}" aria-label="Rol de ${esc(S.allPlayers[u].alias||'Jugador')} en esta mesa"><option value=""${r===''?' selected':''}>No participa</option><option value="jug"${r==='jug'?' selected':''}>Jugador</option><option value="master"${r==='master'?' selected':''}>Master</option></select></label>`; }).join('')||'<p class="note">Aún no hay perfiles.</p>'}
      <p class="note">${mm===null?'En la RPG 1 todos participan hasta que cambies a alguien.':'Solo quienes participan ven esta campaña.'} Tú eres Master en todas.</p></div></div>`;
    }
  } else if(S.view==='combate'){
    const ord=cbOrder();
    h+=`<div class="grp"><h3>Combatientes</h3><div class="items">${ord.map(({x})=>x.src==='master'&&!isMaster()?`<div class="item"><span class="n">${esc(charName(x.f))} <span class="note">(${esc(especieTxt(x.f))})</span></span><span class="pill">${calc(x.f).act}/${calc(x.f).ps}</span><span class="s">${esc(statsCombate(x.f))}</span></div>`:itemHTML(x,undefined,true)).join('')||'<p class="note">Sin combatientes.</p>'}</div></div>`;
  } else if(S.view==='concurso'){
    h+=`<div class="grp"><h3>Participantes</h3><div class="items">${cnParts().map(p=>p.src==='master'&&!isMaster()?`<div class="item"><span class="n">🎀 ${esc(charName(p.f))}</span><span class="s">Master</span></div>`:itemHTML(p)).join('')||'<p class="note">Sin participantes.</p>'}</div></div>`;
  } else if(S.view==='glos'){
    h+=`<div class="grp"><h3>Glosario</h3>${glosIndiceHTML()}</div>`;
  } else {
    const tools=[['dex','Pokédex'],['gen','Generador de Pokémon'],['genE','Generador de Entrenadores'],['mov','Movimientos'],['hab','Habilidades'],['ras','Méritos y Defectos'],['pre','Tienda'],['dados','Dados'],...(isMaster()?[['exp','Experiencia'],['bloq','Bloquear Fichas'],['kits','Kits de Recompensas']]:[])];
    h+=`<div class="grp"><h3>Herramientas</h3><div class="items">${tools.map(([k,n])=>`<button class="item" data-tool="${k}" aria-current="${S.tool===k}"><span class="n">${n}</span></button>`).join('')}</div></div>`;
  }
  L.innerHTML=h;
}

/* ---------- hoja ---------- */
/* openRef recibe la referencia sin la nota (x.f): se busca con getF. Antes leía x.f.pings y fallaba al abrir notas ajenas. */
const pingActivo=x=>{ if(!x||x.src!=='nota'||!S.uid) return false; const f=x.f||getF(x); const t=f&&f.pings&&f.pings[S.uid];
  return !!t&&((S.lect[S.uid]||{}).marks||{})[refKey(x)]!==t; };
function openRef(r){ S.open=r; let f=getF(r); if(pingActivo(r)&&S.uid){ const marks={...((S.lect[S.uid]||{}).marks||{}), [refKey(r)]:f.pings[S.uid]}; S.lect[S.uid]={marks}; queueSave(`lectura/${S.uid}`,{marks},250); } S.cur=f?structuredClone(f):null; render(); window.scrollTo({top:0}); }
function field(lbl,path,val,kind,extra=''){
  const dis=S.ro?'disabled':'';
  if(kind==='sel') return `<label class="f">${lbl}<select data-f="${path}" ${dis}>${val}</select></label>`;
  if(kind==='area') return `<label class="f">${lbl}<textarea data-f="${path}" rows="${extra||3}" ${dis}>${esc(val)}</textarea></label>`;
  return `<label class="f">${lbl}<input data-f="${path}" ${kind==='num'?'type="number"':kind==='date'?'type="date"':''} value="${esc(val)}" ${extra} ${dis}></label>`;
}
function renderSheet(){
  if(DRAG){ DRAG.late=true; return; }
  const el=$('#sheet'); cbTint();
  if(S.view==='tools'){ el.innerHTML=renderTool(); bindTool(); return; }
  if(S.view==='glos'){ el.innerHTML=glosHTML(); return; }
  if(S.view==='combate'){ el.innerHTML=combatHTML(); return; }
  if(S.view==='concurso'){ el.innerHTML=concursoHTML(); return; }
  if(S.view==='mesa' && (!S.open || S.open.src==='hist')){ el.innerHTML=`<div class="card"><h2>Historial de dados <span class="row"><span class="note" style="text-transform:none;letter-spacing:0">Tiradas de toda la mesa, la más nueva arriba</span>${canDelRolls()&&allRolls().length?'<button class="btn sm danger" data-act="clearRolls">Vaciar historial</button><span id="clrConfirm"></span>':''}</span></h2>${histHTML()}</div>`; return; }
  const f=S.cur;
  if(!f){ el.innerHTML=emptyHTML(); return; }
  S.ro=!canEditRef(S.open);
  if(S.open.src==='nota'||S.open.src==='bit'){ el.innerHTML=noteHTML(f); return; }
  const isP=f.tipo==='P'; const dx=isP?dexById.get(f.especie):null;
  let h='';
  const kind = isP?(S.open.src==='master'?(f.cat==='salvaje'?'Pokémon salvaje':'Pokémon de NPC'):'Pokémon'):(S.open.src==='master'?'Entrenador NPC':'Entrenador');
  const imgSrc = f.img || (isP?speciesImg(f):'');
  const img = imgSrc?`<img src="${esc(imgSrc)}" alt="Imagen de ${esc(f.nombre||'la ficha')}" onerror="this.onerror=null;this.style.visibility='hidden'">`:`<span>${S.ro?'Sin imagen':'Agrega una imagen'}</span>`;
  h+=`<div class="card"><div class="head"><div><div class="portrait">${img}${S.ro?'':`<label for="imgIn">${f.img?'Cambiar':'Subir'} imagen</label><input type="file" id="imgIn" accept="image/*">`}</div>${S.ro?'':'<button class="btn sm restore" data-act="restore" title="Daño 0, intentos 0, IC, bonos y estados a 0, repeticiones reiniciadas">Restaurar Todo</button><span id="restoreConfirm"></span>'}${isP?'<div class="psub" data-c="psub"></div>':`<div class="pdest">P. Destino<b data-c="pdv">${num(f.pd)}/3</b>Quedan <input type="number" min="0" max="6" data-f="pd" value="${num(f.pd)}" ${S.ro?'disabled':''} aria-label="Puntos de Destino"></div>`}</div><div style="min-width:0">
    <div class="kind">${kind}${S.ro?' · solo lectura':''}${isLocked(f)?' · <span class="lockpill" title="El Master fijó esta ficha: Habilidad, Atributos (salvo el bonus), Talentos, Movimientos y Méritos y Defectos no se pueden cambiar, y para los jugadores la Experiencia no cambia y la Mochila solo deja usar, equipar o quitar objetos">🔒 Fijada</span>':''}</div><div class="headline">
    <span class="namewrap">${genderBtn(f)}<input class="name" data-f="nombre" value="${esc(f.nombre)}" placeholder="${isP?(dx?esc(dx[1]):'Apodo'):'Nombre'}" aria-label="Nombre" ${S.ro?'disabled':''}></span>
    <span data-c="tipos"></span>${f.img&&!S.ro?'<button class="btn sm" data-act="rmImg">Quitar imagen</button>':''}</div>
    <div class="grid ${isP?'g3':'g4'}" style="margin-top:12px">`;
  if(isP){
    h+=`<label class="f">Especie<input data-f="especieL" list="dl-dex" value="${esc(dx?dexLabel(dx):'')}" placeholder="Escribe la especie" ${S.ro?'disabled':''}></label>`;
    h+=field('Rango','rango',opts(RANGOS,f.rango),'sel');
    h+=field('Naturaleza','nat',natOpts(f.nat),'sel');
    const pool = poolOf(S.open.src,S.open.uid).filter(x=>x.f.tipo==='E');
    const own=pool.map(x=>`<option value="${x.id}"${f.entrenador===x.id?' selected':''}>${esc(x.f.nombre||'Entrenador')}</option>`).join('');
    let trOpts=`<option value="">${S.open.src==='master'?'Sin entrenador':'Sin entrenador (suelto)'}</option>`;
    if(S.open.src==='master'&&isMaster()){
      trOpts+=`<optgroup label="NPC">${own}</optgroup>`;
      Object.keys(S.players).forEach(u=>{ const ts=poolOf('jug',u).filter(x=>x.f.tipo==='E'); if(ts.length) trOpts+=`<optgroup label="Capturar para ${esc(S.players[u].alias||'Jugador')}">${ts.map(x=>`<option value="jug|${esc(u)}|${x.id}">${esc(x.f.nombre||'Entrenador')} (${esc(S.players[u].alias||'Jugador')})</option>`).join('')}</optgroup>`; });
    } else trOpts+=own;
    h+=field('Entrenador','entrenador',trOpts,'sel');
    if(f.entrenador) h+=field('Lugar','lugar',`<option value="">Equipo</option><option value="caja"${f.lugar==='caja'?' selected':''}>Caja</option>`,'sel');
    if(S.open.src==='master'){ h+=field('Categoría','cat',`<option value="npc">De NPC</option><option value="salvaje"${f.cat==='salvaje'?' selected':''}>Salvaje</option>`,'sel'); if(!f.entrenador) h+=`<label class="f">Carpeta<input data-f="carpeta" list="dl-fold" value="${esc(f.carpeta||'')}" ${S.ro?'disabled':''}></label>`; }
    h+=`<div class="fstack">${f.entrenador? `<div class="fdiv">Objeto equipado<div class="fx-box" data-c="eqItem"></div></div>` : field('Objeto','objeto',f.objeto||'','txt')}<div class="note tmov" data-c="tmov"></div></div>`;
    { const vd=S.ro?'disabled':''; const vn=syncVinc(f), vt=vinTramo(vn);
      h+=`<label class="f">Vínculo<span class="vinrow vinonly"><span class="pill vin ${vt.c}" title="${esc(vt.fx)}">${esc(VIN_FRASE[vn+10])}</span></span></label>`;
      h+=`<label class="f">Exp. Vínculo<input type="number" step="1" data-f="expVinc" value="${num(f.expVinc)}" ${S.ro||!isMaster()?'disabled':''} title="El Vínculo es el log base 2 de esta Exp. (−16 → −4)" aria-label="Exp. Vínculo"></label>`;
      h+=`<label class="f">Experiencia<input type="text" inputmode="text" data-f="exp" value="${num(f.exp)}" ${S.ro||!isMaster()?'disabled':''} title="Bolsa propia del Pokémon. Escribe un número, o +15 / −5 para sumar o restar" aria-label="Experiencia del Pokémon (admite +15 o −5)"></label>`; }
  } else {
    h+=field('Rango','rango',opts(RANGOS,f.rango),'sel');
    h+=field('Tipo primario','tipos.0',opts(D.types,f.tipos?.[0],'—'),'sel');
    h+=field('Tipo secundario','tipos.1',opts(D.types,f.tipos?.[1],'—'),'sel');
    h+=`<div class="fdiv">Objeto equipado<div class="fx-box" data-c="eqItem"></div></div>`;
    h+=field('Profesión','profesion',f.profesion||'','txt');
    h+=field('Edad','edad',f.edad||'','txt');
    h+=`<label class="f">Dinero (₽)<span class="money"><input type="text" inputmode="text" data-f="dinero" value="${num(f.dinero)}" ${S.ro||!isMaster()?'disabled':''} title="Escribe un número, o +500 / −200 para sumar o restar" aria-label="Dinero en Pokepesos (admite +500 o −200)"><i aria-hidden="true">₽</i></span></label>`;
    h+=`<label class="f">Experiencia<input type="text" inputmode="text" data-f="exp" value="${num(f.exp)}" ${S.ro||!isMaster()?'disabled':''} title="Escribe un número, o +15 / −5 para sumar o restar" aria-label="Experiencia (admite +15 o −5)"></label>`;
    if(S.owner) h+=`<label class="f">Exp. histórica<input type="text" inputmode="text" data-f="expHist" value="${num(f.expHist)}" ${S.ro?'disabled':''} title="Total ganado en toda la mesa. No baja al gastar Experiencia. Solo tú (dueño de la app) lo corriges: escribe un número, o +15 / −5" aria-label="Experiencia ganada histórica (admite +15 o −5)"></label>`;
    if(S.open.src==='master') h+=`<label class="f">Carpeta<input data-f="carpeta" list="dl-fold" value="${esc(f.carpeta||'')}" ${S.ro?'disabled':''}></label>`;
  }
  h+=`</div><div class="note" data-c="sub" style="margin-top:8px"></div></div></div></div>`;
  if(!isP){ /* Equipo y caja: antes de Combate, en 2 columnas y con los tipos de cada especie */
    const team=teamOf(S.open);
    h+=`<div class="card"><h2>Equipo y caja</h2><div class="items team2">${team.map(p=>teamItemHTML(p)).join('')||'<p class="note">Sin Pokémon todavía.</p>'}</div>
      ${S.ro?'':`<div class="row" style="margin-top:8px"><button class="btn" data-act="addTeam">+ Pokémon al equipo</button><span class="note">${team.filter(p=>p.f.lugar!=='caja').length}/6 en el equipo</span></div>`}</div>`;
  }
  // combate
  h+=`<div class="card"><h2>Combate</h2><div class="cstats">
    <div class="stat" style="grid-area:ps"><div class="k">PS</div><div class="v" data-c="ps"></div><div class="psbar"><i data-c="psbar"></i></div><div class="x">Daño <input type="text" inputmode="text" data-f="dano" value="${num(f.dano)}" ${S.ro?'disabled':''} aria-label="Daño recibido (admite +15 o −5)" title="Escribe un número, o +15 / −5 para sumar o restar" style="width:72px"></div></div>
    <div class="stat" style="grid-area:ini"><div class="k">Iniciativa</div><div class="v" data-c="ini"></div>${isP?'<div class="x">Vel ÷ 5 + DES + SAB</div>':`<div class="x"><select data-f="iniTal" ${S.ro?'disabled':''} aria-label="Talento para la Iniciativa"><option value="">Sin talento</option>${ALL_TAL.map(t=>`<option value="${t}"${f.iniTal===t?' selected':''}>+ ${TAL_LABEL(t)}</option>`).join('')}</select></div>`}</div>
    <div class="stat" style="grid-area:vel"><div class="k">Velocidad</div><div class="v" data-c="vel"></div><div class="x"><select data-f="velMod" ${S.ro?'disabled':''} aria-label="Modificador de Velocidad">${speedOpts(f.velMod||'Normal')}</select></div><div class="x" data-c="velx"></div></div>
    <div class="stat evs" style="grid-area:esq"><div style="min-width:0"><div class="k">Esquiva</div><div class="v" data-c="esq"></div><div class="x">Intentos <input type="number" min="0" data-f="cEsq" value="${num(f.cEsq)}" ${S.ro?'disabled':''} aria-label="Intentos de Esquiva"></div></div>${S.ro?'':`<button class="d20btn" data-act="evade" data-k="esq" title="Tirar Esquiva" aria-label="Tirar Esquiva">${D20_SVG}</button>`}</div>
    <div class="stat evs" style="grid-area:tem"><div style="min-width:0"><div class="k">Temple</div><div class="v" data-c="tem"></div><div class="x">Intentos <input type="number" min="0" data-f="cTem" value="${num(f.cTem)}" ${S.ro?'disabled':''} aria-label="Intentos de Temple"></div></div>${S.ro?'':`<button class="d20btn" data-act="evade" data-k="tem" title="Tirar Temple" aria-label="Tirar Temple">${D20_SVG}</button>`}</div>
    <div class="stat" style="grid-area:bev"><div class="k">Bono de Evasión</div><div class="v" data-c="bEv"></div><div class="x">−3 a +3 <input type="number" min="-3" max="3" data-f="bEv" value="${num(f.bEv)}" ${S.ro?'disabled':''} aria-label="Bono de Evasión"></div></div>
    <div class="stat" style="grid-area:ic"><div class="k">Índice Crítico</div><div class="v" data-c="crit"></div><div class="x">IC <input type="number" min="0" max="5" data-f="ic" value="${num(f.ic)}" ${S.ro?'disabled':''} aria-label="Índice de Crítico"></div></div>
    <div class="stat" style="grid-area:pre"><div class="k">Precisión base</div><div class="v" data-c="prec"></div><div class="x">Mod <input type="number" data-f="prec" value="${num(f.prec)}" ${S.ro?'disabled':''} aria-label="Modificador de Precisión"></div></div>
    </div>
    <div class="grid g2" style="margin-top:10px">
      ${field('Estado físico','estF',estOpts(EST_F,f.estF),'sel')}
      ${field('Estado mental','estM',estOpts(EST_M,f.estM),'sel')}
    </div><div data-c="estfx"></div><div data-c="rascomb"></div></div>`;
  let habOpts;
  if(isP && dx){ habOpts=[...new Set([dx[15],dx[16],dx[17]].filter(x=>x&&x!=='-'))]; }
  const LK=isLocked(f)&&!S.ro; const lockDis=html=>LK?html.replace(/<(select|input|textarea)\b/g,'<$1 disabled').replace(/<button class="btn sm" data-act="(addMer|rmMer|forma[^"]*)"[^>]*>[^<]*<\/button>/g,''):html; let h0=h.length;
  h+=`<div class="card"><h2>Habilidad y Evolución</h2><div class="grid g2">`;
  if(habOpts) h+=field('De su especie','habilidad',opts(habOpts.includes(f.habilidad)||!f.habilidad?habOpts:[...habOpts,f.habilidad],f.habilidad,'—'),'sel');
  else h+=`<label class="f">Habilidad<input data-f="habilidad" list="dl-hab" value="${esc(f.habilidad||'')}" placeholder="Escribe una habilidad" ${S.ro?'disabled':''}></label>`;
  h+=`</div><div class="fx-box" data-c="habfx"></div>${isP?formaHTML(f,dx)+evoHTML(f):''}</div>`;
  h=h.slice(0,h0)+lockDis(h.slice(h0)); h0=h.length;
  // atributos
  h+=`<div class="card"><h2>Atributos <span class="pill" data-c="attrPts"></span></h2><div class="tw"><table class="attrt"><thead><tr><th>Atributo</th>${isP?'<th>Especie</th><th>Nat.</th>':''}<th class="wide">Entrenado</th><th>Bonus</th><th>Rango</th><th>Total</th><th>Tirar</th></tr></thead><tbody>`;
  ATTR.forEach(k=>{ const a=(f.attr||{})[k]||{};
    const amk=isP?{cls:'',tip:''}:rasgoMark(f,null,['attr:'+k]);
    h+=`<tr><td class="attr-name"><span class="attrdot" style="background:#${ATTR_BG[k]}"></span><span class="${amk.cls}"${amk.tip?` title="${esc(amk.tip)}"`:''}>${ATTR_FULL[k]}</span></td>${isP?`<td class="num" data-c="sp${k}"></td><td class="num" data-c="nt${k}"></td>`:''}
      <td><select data-f="attr.${k}.r" ${S.ro?'disabled':''} aria-label="Rango de ${ATTR_FULL[k]}">${opts(RANGOS,a.r,'—')}</select></td>
      <td><input type="number" data-f="attr.${k}.b" value="${clamp(num(a.b)+tempT(f,k),-6,6)}" ${S.ro?'disabled':''} aria-label="Bonus de ${ATTR_FULL[k]}"></td>
      <td class="num" data-c="rk${k}"></td><td class="tot" data-c="at${k}"></td><td><button class="d20btn" data-rollattr="${k}" title="Tirar 1d20 + ${ATTR_FULL[k]}" aria-label="Tirar 1d20 + ${ATTR_FULL[k]}">${D20_SVG}</button></td></tr>`; });
  h+=`</tbody></table></div><div class="check" data-c="attrChk"></div>${LK?'<p class="note lknote">🔒 Ficha fijada: solo el bonus se puede cambiar.</p>':''}<p class="note">${isP?'Total = entrenamiento + especie + naturaleza + bonus + rango del Pokémon.':'Total = rango del atributo + bonus + rango del Entrenador.'} Cada nivel entrenado cuesta 1 punto y ninguno supera el Rango del personaje.</p></div>`;
  if(LK) h=h.slice(0,h0)+h.slice(h0).replace(/<select data-f="attr\./g,'<select disabled data-f="attr.'); h0=h.length;
  if(!isP){
    h+=`<div class="card"><h2>Talentos <span class="pill" data-c="talPts"></span></h2><div class="tal">`;
    for(const [cat,col,list] of TALENTOS){ h+=`<div><div class="cat" style="color:${col}">${cat}</div>`;
      for(const t of list){ const r=(f.tal||{})[t]||''; const mk=rasgoMark(f,'tal:'+t,condKeysTal(t));
        h+=`<div class="t"><button class="linkbtn ${mk.cls}" data-rolltal="${t}"${mk.tip?` title="${esc(mk.tip)}"`:''}>${TAL_LABEL(t)}</button><select data-f="tal.${t}" ${S.ro?'disabled':''} aria-label="Rango de ${TAL_LABEL(t)}">${optsCode(r)}</select><b class="${mk.auto>0?'rs-up':mk.auto<0?'rs-down':''}">${talBonus(f,t)}</b></div>`; }
      h+=`</div>`; }
    h+=`</div><div class="check" data-c="talChk"></div><p class="note">Clic en un talento para tirar 1d20 + talento + el atributo que elijas.</p></div>`;
    h+=rasgosCardHTML(f);
    h=h.slice(0,h0)+lockDis(h.slice(h0));
  }
  h+=`<div class="card"><h2>Movimientos <span class="pill" data-c="mvPts"></span></h2><div class="moves">`;
  const nMv=Math.max(6,(f.moves||[]).length);
  const mvCard=i=>{ const m=atkById.get((f.moves||[])[i]); return `<div class="mv"><div class="top"><input data-f="moves.${i}" list="dl-atk" value="${esc(m?m[1]:'')}" placeholder="Movimiento ${i+1}" ${S.ro?'disabled':''} aria-label="Movimiento ${i+1}">${m?`<button class="btn sm" data-rollmv="${i}" title="Tirar Precisión">d100</button>`:''}${i>=6&&!S.ro?`<button class="btn sm" data-act="rmMove" data-i="${i}" aria-label="Quitar movimiento ${i+1}">✕</button>`:''}</div><div class="meta" data-c="mv${i}"></div><div class="fx" data-c="mvfx${i}"></div></div>`; };
  for(let i=0;i<6;i++) h+=mvCard(i);
  h+=`</div>`;
  if(nMv>6||!S.ro){ h+=`<h3 class="subh">Movimientos adicionales</h3><div class="moves">`; for(let i=6;i<nMv;i++) h+=mvCard(i); h+=`</div>${S.ro?'':'<div class="row" style="margin-top:8px"><button class="btn sm" data-act="addMove">+ Movimiento</button><span class="note">Los adicionales no cuentan para los límites de creación.</span></div>'}`; }
  h+=`<div class="check" data-c="mvChk"></div><p class="note">Precisión = 75 % + 5 % × (precisión del movimiento + modificador). Daño = dado de (Base + STAB) + atributo. Máximo 6. Libres: los de su Rango + 1. El OverRanked (un Rango más, de su tipo; máximo 1) también ocupa un libre.</p></div>`;
  if(!isP) h+=mochilaHTML(f)+estucheHTML(f);
  h+=`<div class="card"><h2>Notas</h2>${field('','notas',f.notas||'','area')}</div>`;
  if(!S.ro) h+=`<div class="row">${S.open.src==='jug'||S.open.src==='master'?'<button class="btn" data-act="copyOpen">Copiar</button><span id="copyConfirm" class="row" style="gap:6px"></span>':''}${isP&&S.open.src==='jug'?'<button class="btn" data-act="free">Liberar</button><span id="freeConfirm"></span>':''}${S.cur&&S.cur.tipo==='E'&&isMaster()?'<button class="btn" data-act="mover">Mover</button><span id="moverConfirm"></span>':''}<button class="btn danger" data-act="del">Borrar ficha</button><span id="delConfirm"></span></div>`;
  el.innerHTML=h; fillComputed(); fillMochila(); colorSelects();
  const im=$('#imgIn'); if(im) im.addEventListener('change',onImage);
}
const AP_CLS={'Ficha (automático)':'ap-auto','Situacional':'ap-sit','Combate':'ap-comb','Creación':'ap-crea','Narrativo':'ap-narr'};
/* Cambios de forma: cambian la especie (ID de la Pokédex) y conservan todo lo demás */
const FORMA_HAB={Mododaruma:'ps50',Fuerteafecto:'master+ps50',Escudolimitado:'ps50',Agrupamiento:'ps50',Banco:'banco',Cambioheroico:'',Cambiotactico:'',Mutapetito:'',Teracambio:'',Disfraz:'',Caradehielo:''};
const formasDe = dx => dx? D.dex.filter(r=>r[1]===dx[1]&&r[0]!==dx[0]&&r[5]!=='Mega') : [];
function formaLista(f,c,dx){ const k=FORMA_HAB[f.habilidad]; if(!k||!dx) return false; const pr=c.ps?c.act/c.ps:1, M=ri(f.rango)>=4;
  if(k==='ps50') return pr<0.5 && !/Daruma|Completa|N[uú]cleo|V[ií]nculo/i.test(dx[2]);
  if(k==='master+ps50') return M&&pr<0.5 && !/V[ií]nculo/i.test(dx[2]);
  if(k==='banco') return (M&&pr>0.25)!==/Banco/i.test(dx[2]);
  return false; }
function formaHTML(f,dx){ if(!(f.habilidad in FORMA_HAB)) return ''; const fs=formasDe(dx); if(!fs.length) return '';
  let h=`<div class="row" style="margin-top:8px"><button class="btn sm" data-act="formas" data-c="formaBtn" ${S.ro?'disabled':''}>Cambiar forma</button><span class="note" data-c="formaHint"></span></div>`;
  if(S.formOpen&&!S.ro){ h+=`<div class="row" style="margin-top:6px">${fs.map(r=>`<button class="btn sm" data-act="setForma" data-id="${esc(r[0])}" title="${esc(dexTypes(r).join(' / '))}">${esc(r[2]||r[1])}${fs.filter(x=>x[2]===r[2]).length>1?` (${esc(dexTypes(r).join('/'))})`:''}</button>`).join('')}${f.habilidad==='Escudolimitado'?'<button class="btn sm pri" data-act="setForma" data-id="__nucleo">Núcleo al azar</button>':''}</div>`; }
  return h; }
function rasgoOpHTML(f,kind,i,n){ const [k,lbl]=RASGO_OP[n]; const v=(((f.rasgoOp||{})[kind])||[])[i]||''; const path=`rasgoOp.${kind}.${i}`, dis=S.ro?'disabled':'';
  const sel=list=>`<select data-f="${path}" ${dis} aria-label="${esc(lbl)} de ${esc(n)}"><option value="">Elegir…</option>${list.map(([val,t])=>`<option value="${esc(val)}"${val===v?' selected':''}>${esc(t)}</option>`).join('')}</select>`;
  let ctl;
  if(k==='tipo') ctl=sel(D.types.map(t=>[t,t]));
  else if(k==='tipoPropio'){ const ts=tiposDe(f); ctl=ts.length?sel(ts.map(t=>[t,t])):'<span class="note">Primero elige los tipos del Entrenador</span>'; }
  else if(k==='sentido') ctl=sel(SENTIDOS.map(t=>[t,t]));
  else if(k==='clima') ctl=sel(condsDe('clima').map(r=>[r[0],r[0]]));
  else if(k==='campo') ctl=sel(condsDe('campo').map(r=>[r[0],r[0]]));
  else if(k==='talento') ctl=sel(ALL_TAL.map(t=>[t,TAL_LABEL(t)]));
  else if(k==='pokemon'){ const team=S.open?teamOf(S.open):[]; ctl=team.length?sel(team.map(x=>[x.id,charName(x.f)])):'<span class="note">Sin Pokémon en su equipo</span>'; }
  else ctl=`<input data-f="${path}" value="${esc(v)}" list="dl-tipos" placeholder="Un tipo, una especie, un Team…" ${dis} aria-label="${esc(lbl)}">`;
  return `<label class="rasop${v?'':' falta'}"><span>${esc(lbl)}</span>${ctl}</label>`; }
/* 2026-12-07: en la descripción, los bonos (+N) en verde y los castigos (−N / -N) en rojo; el costo va aparte en gris */
const bonoColor=t=>esc(t).replace(/(^|[\s(\[,;:])([+][0-9]+d?[0-9]*)/g,'$1<b class="ok">$2</b>').replace(/(^|[\s(\[,;:])([−-][0-9]+d?[0-9]*)/g,'$1<b class="ko">$2</b>');
function rasgosCardHTML(f){
  const def=[...(f.defectos||[])]; while(def.length<N_DEF) def.push('');
  const mer=[...(f.meritos||[])]; while(mer.length<N_MER) mer.push('');
  const slot=(kind,i,n)=>{ const r=RASGOS.get(n); const isD=kind==='defectos';
    return `<div class="ras ${isD?'def':'mer'}"><input data-f="${kind}.${i}" list="dl-${isD?'def':'mer'}" value="${esc(n||'')}" placeholder="${isD?'Defecto':'Mérito'} ${i+1}" ${S.ro?'disabled':''} aria-label="${isD?'Defecto':'Mérito'} ${i+1}">${r&&RASGO_OP[n]?rasgoOpHTML(f,kind,i,n):''}${r?`<div class="meta"><span class="rcost">Costo: ${sg(r[3])}</span><span class="pill ${AP_CLS[r[4]]||''}">${esc(r[4])}</span><span>${esc(r[2])}</span></div><div class="fx">${bonoColor(r[5])}</div>`:''}</div>`; };
  const nM=mer.length, last3=mer.slice(-3).every(x=>!x);
  return `<div class="card"><h2>Méritos y Defectos <span class="pill" data-c="rasPts"></span></h2>
    <h3 class="subh" style="margin-top:0">Defectos · máximo ${N_DEF}</h3><div class="ras-grid">${def.slice(0,N_DEF).map((n,i)=>slot('defectos',i,n)).join('')}</div>
    <h3 class="subh">Méritos</h3><div class="ras-grid">${mer.map((n,i)=>slot('meritos',i,n)).join('')}</div>
    ${S.ro?'':`<div class="row" style="margin-top:8px"><button class="btn sm" data-act="addMer">+Agregar</button>${nM>N_MER&&last3?'<button class="btn sm" data-act="rmMer">Quitar 3 vacíos</button>':''}</div>`}
    <div class="check" data-c="rasChk"></div>
    </div>`;
}
function openEditores(){ const f=S.cur||{}; const sel=new Set(f.editores||[]);
  const others=Object.entries(S.players||{}).filter(([u])=>u!==S.uid&&enMesa(u));
  const m=modalOpen(`<div class="modal" role="dialog" aria-modal="true"><h3>Editores de la nota</h3><p class="note">Un editor siempre ve la nota y puede cambiar su texto. No cambia la visibilidad ni los editores.</p>${others.length?others.map(([u,p])=>`<label class="row" style="gap:6px"><input type="checkbox" data-edit-uid="${esc(u)}"${sel.has(u)?' checked':''}> ${esc(p.alias||'Jugador')}</label>`).join(''):'<p class="note">No hay otros jugadores en la mesa.</p>'}<div class="row modal-acts"><button class="btn pri" data-edit-close>Listo</button></div></div>`);
  m.addEventListener('change',e=>{ const u=e.target.dataset.editUid; if(!u||!S.open) return; const nf=structuredClone(S.cur||{}); const set=new Set(nf.editores||[]); e.target.checked?set.add(u):set.delete(u); nf.editores=[...set]; S.cur=nf; saveFicha(S.open,nf); });
  m.addEventListener('click',e=>{ if(e.target.closest('[data-edit-close]')){ m.remove(); render(); } }); }
/* Avisar: marca la nota para los jugadores elegidos; se resalta en su lista hasta que la abren */
function openAvisar(){ if(!S.open||S.open.src!=='nota') return; const f=S.cur||{}; const us=lectoresNota(f,S.open.uid);
  const m=modalOpen(`<div class="modal" role="dialog" aria-modal="true"><h3>Avisar de esta nota</h3><p class="note">La nota se resalta en su lista hasta que la abran. Solo aparecen quienes pueden leerla según la visibilidad y los editores.</p>${us.length?us.map(u=>`<label class="row" style="gap:6px"><input type="checkbox" data-avisar-uid="${esc(u)}"> ${esc(S.players[u]?.alias||'Jugador')}${S.masters.includes(u)?' · Master':''}</label>`).join(''):'<p class="note">Nadie más puede leer esta nota. Cambia la visibilidad o agrega editores.</p>'}<div class="row modal-acts"><button class="btn" data-avisar-close>Cancelar</button>${us.length?'<button class="btn pri" data-avisar-ok>Avisar</button>':''}</div></div>`);
  m.addEventListener('click',e=>{
    if(e.target.closest('[data-avisar-close]')){ m.remove(); return; }
    if(e.target.closest('[data-avisar-ok]')){ const sel=[...m.querySelectorAll('[data-avisar-uid]:checked')].map(i=>i.dataset.avisarUid); if(!sel.length){ m.remove(); return; }
      const nf=structuredClone(S.cur||{}), t=Date.now(); nf.pings={...(nf.pings||{}),...Object.fromEntries(sel.map(u=>[u,t]))}; S.cur=nf; saveFicha(S.open,nf); m.remove();
      setStatus(`Aviso enviado a ${sel.map(u=>S.players[u]?.alias||'Jugador').join(', ')}`); render(); } }); }
function visHTML(f,isBit){
  const mine=isBit?(!f.autor||f.autor===S.uid):S.open.uid===S.uid; const dis=S.ro||!mine?'disabled':'';
  const o=isBit?[['todos','Pública (toda la mesa)'],['masters','Masters (todos los Masters la ven)'],['yo','Solo yo (oculta para los demás Masters)']]
    :[['priv','Privada (tú y los Masters)'],['pub','Pública (toda la mesa)'],...(isMaster()?[['yo','Solo yo (oculta también para los demás Masters)']]:[])];
  const cur=isBit?bitVis(f):notaVis(f);
  return `<div class="grid g2" style="margin-top:10px"><label class="f">Visibilidad<select data-f="vis" ${dis}>${o.map(([v,t])=>`<option value="${v}"${v===cur?' selected':''}>${t}</option>`).join('')}</select></label>${!isBit&&mine&&!S.ro?`<button class="btn sm" data-act="editores" style="align-self:end">Editores (${(f.editores||[]).length})</button>`:''}</div>
    <p class="note">${isBit?(cur==='yo'?'Solo tú ves esta entrada.':cur==='todos'?'Toda la mesa puede leer esta entrada.':'Solo los Masters ven la bitácora.'):cur==='pub'?'Toda la mesa puede leer esta nota.':cur==='yo'?'Solo tú ves esta nota.':'Solo tú y los Masters ven esta nota.'}${mine?'':' Solo su autor cambia la visibilidad.'}</p>`; }
/* Formato de notas: **negrita** y *cursiva* se ven formateados mientras escribes (capa de vista sobre el cuadro); emojis en un panel flotante */
const EMO_DATA=['😀 cara sonrisa feliz risa','😂 risa llorar reir','😍 amor ojos corazon','🥺 pena ruego suplica','😎 gafas cool','🤔 pensar duda','😱 miedo grito sorpresa','😡 enojo rabia','😢 llorar triste pena','😭 llanto triste','😴 dormir sueño','🤩 emocion estrella','😇 angel inocente','😈 diablo travieso','🤗 abrazo','🙄 ojos rodar','😏 picaro','😬 nervioso mueca','🥳 fiesta celebrar','😤 orgullo bufido','👍 ok bien pulgar','👎 mal pulgar','👏 aplausos','🙏 gracias rezar','💪 fuerza musculo','👀 ojos mirar','🤝 acuerdo trato','✌️ paz victoria','👋 hola adios saludo','❤️ corazon amor','🧡 corazon naranja','💛 corazon amarillo','💚 corazon verde','💙 corazon azul','💜 corazon morado','🖤 corazon negro','💔 corazon roto','💕 corazones amor','✨ brillo magia','🌟 estrella brillo','⭐ estrella','🔥 fuego llama','⚡ rayo electricidad','💧 agua gota','🌊 ola mar','🍃 hoja viento','🌱 planta brote','🌳 arbol bosque','🌸 flor sakura','🌹 rosa flor amor','🌙 luna noche','☀️ sol dia','⛅ nube clima','❄️ nieve hielo frio','🌈 arcoiris','💤 dormir zzz','🎉 fiesta confeti','🎁 regalo','🏆 trofeo victoria','🥇 oro primero','💎 diamante gema','🔮 bola magia cristal','📜 pergamino carta','📖 libro leer','✉️ carta correo','🗝️ llave','⚔️ espada batalla','🛡️ escudo','🏹 arco flecha','🧭 brujula','🗺️ mapa','🏰 castillo','⛺ campamento tienda','🍎 manzana','🍓 fresa','🍕 pizza','🍪 galleta','☕ cafe','🍵 te','🧃 jugo','🍯 miel','🥚 huevo','🐶 perro','🐱 gato','🐭 raton','🐰 conejo','🦊 zorro','🐻 oso','🐼 panda','🐸 rana','🐵 mono','🐔 pollo','🐧 pinguino','🐢 tortuga','🐍 serpiente','🐙 pulpo','🐬 delfin','🦋 mariposa','🐝 abeja','🐞 mariquita','🦉 buho','🦄 unicornio','🐉 dragon','🐾 huellas','⚽ futbol','🎮 videojuego','🎵 musica nota','🎶 musica notas','📷 foto camara','💡 idea bombilla','📌 chincheta','✅ listo check','❌ no cruz','⚠️ advertencia','❓ pregunta','❗ importante','💬 chat mensaje','🕰️ reloj tiempo','⏳ espera arena','🔒 candado cerrado','🔓 candado abierto','💰 dinero bolsa','🪙 moneda','🎲 dado','🃏 carta comodin']
.map(x=>{ const i=x.indexOf(' '); return {e:x.slice(0,i), k:x.slice(i+1).toLowerCase()}; });
/* Editor de notas tipo chat: el texto se escribe con formato. Al cerrar **x** o *x* se convierte en negrita o cursiva.
   El texto en formato simple vive en un campo oculto (data-f="texto") para guardarlo como siempre. */
function mdHTML(t){ return esc(t||'').replace(/\*\*(?=[^*\s])([^*\n]+?)\*\*|\*(?=[^*\s])([^*\n]+?)\*/g,(m,b,i)=> b!==undefined?`<b>${b}</b>`:`<i>${i}</i>`).replace(/\n/g,'<br>'); }
function rteSer(n){ let out=''; n.childNodes.forEach(c=>{
  if(c.nodeType===3){ out+=c.nodeValue.replace(/\u200b/g,''); return; }
  const t=c.nodeName; if(t==='BR'){ out+='\n'; return; }
  const inner=rteSer(c);
  if(t==='B'||t==='STRONG'){ if(inner) out+='**'+inner+'**'; }
  else if(t==='I'||t==='EM'){ if(inner) out+='*'+inner+'*'; }
  else if(t==='DIV'||t==='P'){ if(out&&!out.endsWith('\n')) out+='\n'; out+=inner; if(c.nextSibling) out+='\n'; }
  else out+=inner; }); return out; }
const curRTE=()=>document.querySelector('#sheet .rte');
function rteSync(rte){ const ta=rte&&rte.parentElement.querySelector('textarea[data-f="texto"]'); if(ta) ta.value=rteSer(rte); }
function rteSave(rte){ rteSync(rte); const ta=rte&&rte.parentElement.querySelector('textarea[data-f="texto"]'); if(ta) ta.dispatchEvent(new Event('change',{bubbles:true})); }
/* Convierte **x** o *x* recién cerrados en el texto junto al cursor */
function rteConvert(rte){ const sel=getSelection(); if(!sel.rangeCount||!sel.isCollapsed) return; const node=sel.anchorNode; if(!node||node.nodeType!==3||!rte.contains(node)) return;
  const off=sel.anchorOffset, before=node.nodeValue.slice(0,off); let tag='b', m=/\*\*([^*\n]+)\*\*$/.exec(before);
  if(!m){ m=/(^|[^*])\*([^*\n]+)\*$/.exec(before); tag='i'; if(!m) return; }
  const inner=tag==='b'?m[1]:m[2]; const markerStart=off-m[0].length+(tag==='i'?m[1].length:0);
  const pre=document.createTextNode(node.nodeValue.slice(0,markerStart)), el=document.createElement(tag), post=document.createTextNode('\u200b'+node.nodeValue.slice(off));
  el.textContent=inner; const par=node.parentNode; par.insertBefore(pre,node); par.insertBefore(el,node); par.insertBefore(post,node); par.removeChild(node);
  const r=document.createRange(); r.setStart(post,1); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
function fmtBar(){ return `<div class="fmtbar" role="toolbar" aria-label="Formato del texto"><button type="button" class="btn sm" data-fmt="b" title="Negrita" aria-label="Negrita"><b>B</b></button><button type="button" class="btn sm" data-fmt="i" title="Cursiva" aria-label="Cursiva"><i>I</i></button><button type="button" class="btn sm" data-fmt="emo" title="Emojis" aria-label="Emojis" aria-expanded="false">😀</button></div>`; }
/* Sube por el árbol hasta el elemento <B> o <I> del cursor, si lo hay (dentro del editor) */
function fmtAncestor(node,tag){ const rte=curRTE(); let n=node&&node.nodeType===3?node.parentNode:node; while(n&&n!==rte){ if(n.nodeName===tag) return n; n=n.parentNode; } return null; }
function setCaret(node,off){ const sel=getSelection(), r=document.createRange(); r.setStart(node,off); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
/* B/I: alterna el formato. Con texto seleccionado lo aplica o lo quita de ese tramo; sin selección, lo activa o desactiva desde el cursor */
function fmtHasText(f){ return !!(f.textContent.replace(/\u200b/g,'').length||f.querySelector('br')); }
function unformat(A,r,tag){ const parent=A.parentNode, collapsed=r.collapsed;
  const m1=document.createTextNode('\u0001'); let m2=null;
  if(collapsed){ r.cloneRange().insertNode(m1); }
  else { m2=document.createTextNode('\u0002'); const re=r.cloneRange(); re.collapse(false); re.insertNode(m2); const rs=r.cloneRange(); rs.collapse(true); rs.insertNode(m1); }
  const endMark=m2||m1;
  const post=document.createRange(); post.setStartAfter(endMark); post.setEnd(A,A.childNodes.length); const postF=post.extractContents(); if(m2) m2.remove();
  const pre=document.createRange(); pre.setStart(A,0); pre.setEndBefore(m1); const preF=pre.extractContents(); m1.remove();
  const wrapF=(frag)=>{ const e=A.cloneNode(false); e.appendChild(frag); return e; };
  if(fmtHasText(preF)) parent.insertBefore(wrapF(preF),A);
  let first=null,last=null;
  if(collapsed){ const z=document.createTextNode('\u200b'); parent.insertBefore(z,A); first=z; last=z; }
  else { for(const n of [...A.childNodes]){ parent.insertBefore(n,A); first=first||n; last=n; } }
  if(fmtHasText(postF)) parent.insertBefore(wrapF(postF),A);
  parent.removeChild(A);
  const sel=getSelection();
  if(collapsed){ setCaret(first,1); }
  else if(first){ const nr=document.createRange(); nr.setStartBefore(first); nr.setEndAfter(last); sel.removeAllRanges(); sel.addRange(nr); }
}
function allFmt(rte,r,T){ const tw=document.createTreeWalker(rte,4); let any=false; while(tw.nextNode()){ const t=tw.currentNode; if(!r.intersectsNode(t)||!t.nodeValue.replace(/\u200b/g,'')) continue; if(!fmtAncestor(t,T)) return false; any=true; } return any; }
function wrapSel(tag){ const rte=curRTE(); if(!rte) return; const sel=getSelection(); let r=sel.rangeCount?sel.getRangeAt(0).cloneRange():null; if(document.activeElement!==rte) rte.focus();
  if(!r||!rte.contains(r.commonAncestorContainer)){ r=document.createRange(); r.selectNodeContents(rte); r.collapse(false); }
  const T=tag.toUpperCase(); const A=fmtAncestor(r.commonAncestorContainer,T);
  if(A) unformat(A,r,tag);
  else if(r.collapsed){ const el=document.createElement(tag); el.textContent='\u200b'; r.insertNode(el); setCaret(el.firstChild,1); }
  else if(allFmt(rte,r,T)){ /* todo lo seleccionado ya tiene el formato: lo quita (solo los elementos que quedan completos dentro de la selección) */
    [...rte.querySelectorAll(tag)].filter(E=>{ const er=document.createRange(); er.selectNodeContents(E); return r.compareBoundaryPoints(Range.START_TO_START,er)<=0&&r.compareBoundaryPoints(Range.END_TO_END,er)>=0; })
      .forEach(E=>{ while(E.firstChild) E.parentNode.insertBefore(E.firstChild,E); E.remove(); }); }
  else { const el=document.createElement(tag); const f=r.extractContents();
    f.querySelectorAll(tag).forEach(n=>{ while(n.firstChild) n.parentNode.insertBefore(n.firstChild,n); n.remove(); });
    el.appendChild(f); r.insertNode(el); const nr=document.createRange(); nr.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(nr); }
  rteSync(rte); }
document.addEventListener('selectionchange',()=>{ const rte=curRTE(); if(!rte) return; const sel=getSelection(); if(!sel.rangeCount) return; const n=sel.anchorNode;
  if(!n||!rte.contains(n)) return;
  document.querySelectorAll('[data-fmt="b"]').forEach(x=>x.classList.toggle('on',!!fmtAncestor(n,'B')));
  document.querySelectorAll('[data-fmt="i"]').forEach(x=>x.classList.toggle('on',!!fmtAncestor(n,'I'))); });
let EMO_RANGE=null, EMO_DIRTY=false;
function recentEmo(){ try{ return JSON.parse(localStorage.getItem('pkrpg.emoRec')||'[]'); }catch(_){ return []; } }
function addRecentEmo(e){ const r=[e,...recentEmo().filter(x=>x!==e)].slice(0,16); try{ localStorage.setItem('pkrpg.emoRec',JSON.stringify(r)); }catch(_){} }
function emoGridHTML(list){ return list.map(x=>`<button type="button" data-pick="${x}" aria-label="Insertar ${x}">${x}</button>`).join(''); }
function renderEmoPanel(){ const p=$('#emoPanel'); if(!p) return; const q=(p.querySelector('#emoSearch').value||'').trim().toLowerCase();
  const rec=recentEmo(); p.querySelector('#emoRecBox').hidden=!!q||!rec.length; p.querySelector('#emoRec').innerHTML=emoGridHTML(rec);
  const all=q?EMO_DATA.filter(x=>x.k.includes(q)||x.e===q).map(x=>x.e):EMO_DATA.map(x=>x.e);
  p.querySelector('#emoAll').innerHTML=emoGridHTML(all)||'<p class="note">Sin resultados</p>'; }
function openEmoPanel(btn){ closeEmoPanel(); const rte=curRTE(); if(!rte) return;
  const sel=getSelection(); EMO_RANGE=(sel.rangeCount&&rte.contains(sel.anchorNode))?sel.getRangeAt(0).cloneRange():(()=>{ const r=document.createRange(); r.selectNodeContents(rte); r.collapse(false); return r; })(); EMO_DIRTY=false;
  const p=document.createElement('div'); p.id='emoPanel'; p.className='emopanel'; p.setAttribute('role','dialog'); p.setAttribute('aria-label','Emojis');
  p.innerHTML=`<input id="emoSearch" type="search" placeholder="Buscar emojis" aria-label="Buscar emojis"><div id="emoRecBox"><div class="emolabel">Recientes</div><div class="emogrid" id="emoRec"></div></div><div class="emolabel">Todos</div><div class="emogrid" id="emoAll"></div>`;
  document.body.appendChild(p); btn.setAttribute('aria-expanded','true');
  const r=btn.getBoundingClientRect(); p.style.left=Math.max(8,Math.min(r.right-300,innerWidth-308))+'px';
  const h=p.offsetHeight; p.style.top=(r.bottom+6+h>innerHeight?Math.max(8,r.top-h-6):r.bottom+6)+'px';
  renderEmoPanel(); p.querySelector('#emoSearch').focus(); }
function closeEmoPanel(){ const p=$('#emoPanel'); if(!p) return; p.remove(); document.querySelectorAll('[data-fmt="emo"]').forEach(b=>b.setAttribute('aria-expanded','false'));
  if(EMO_DIRTY){ EMO_DIRTY=false; rteSave(curRTE()); } }
function insertEmoji(e){ const rte=curRTE(); if(!rte||!EMO_RANGE) return; rte.focus(); const sel=getSelection(); sel.removeAllRanges(); sel.addRange(EMO_RANGE);
  document.execCommand('insertText',false,e); EMO_RANGE=sel.getRangeAt(0).cloneRange(); EMO_DIRTY=true; rteSync(rte); addRecentEmo(e); renderEmoPanel(); }
document.addEventListener('mousedown',e=>{ if(e.target.closest('[data-fmt],[data-pick]')) e.preventDefault(); });
document.addEventListener('input',e=>{ if(e.target.id==='emoSearch') return renderEmoPanel(); const rte=e.target.closest&&e.target.closest('.rte'); if(!rte) return; if(e.inputType==='insertText') rteConvert(rte); rteSync(rte); });
document.addEventListener('focusout',e=>{ const rte=e.target.closest&&e.target.closest('.rte'); if(!rte) return; if($('#emoPanel')) rteSync(rte); else rteSave(rte); },true);
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&$('#emoPanel')) return closeEmoPanel(); const rte=e.target.closest&&e.target.closest('.rte'); if(rte&&e.key==='Enter'){ e.preventDefault(); document.execCommand('insertLineBreak'); } });
document.addEventListener('paste',e=>{ const rte=e.target.closest&&e.target.closest('.rte'); if(!rte) return; e.preventDefault(); const t=(e.clipboardData||window.clipboardData).getData('text/plain');
  t.split('\n').forEach((line,i)=>{ if(i) document.execCommand('insertLineBreak'); if(line) document.execCommand('insertText',false,line); }); });
document.addEventListener('click',e=>{
  const pick=e.target.closest('[data-pick]'); if(pick&&$('#emoPanel')&&$('#emoPanel').contains(pick)){ insertEmoji(pick.dataset.pick); return; }
  const b=e.target.closest('[data-fmt]');
  if(b&&e.target.closest('#sheet')){ const k=b.dataset.fmt;
    if(k==='emo'){ $('#emoPanel')?closeEmoPanel():openEmoPanel(b); return; }
    if(k==='b') wrapSel('b'); else if(k==='i') wrapSel('i'); return; }
  if($('#emoPanel')&&!e.target.closest('#emoPanel')&&!e.target.closest('[data-fmt="emo"]')) closeEmoPanel();
});
function noteHTML(f){
  const isBit=S.open.src==='bit'; mkDL('dl-nfold',carpetasNotas(isBit?'__bit':S.open.uid));
  return `<div class="card"><div class="kind">${isBit?'Bitácora del Master':'Nota de '+esc(S.players[S.open.uid]?.alias||'jugador')}${S.ro?' · solo lectura':''}</div>
    <div class="headline"><input class="name" data-f="titulo" value="${esc(f.titulo||'')}" placeholder="Título" aria-label="Título" ${S.ro?'disabled':''}>${!isBit&&!S.ro?'<button class="btn sm" data-act="avisar" title="Resalta la nota en la lista de los jugadores que elijas hasta que la abran">🔔 Avisar</button>':''}</div>
    <div class="grid g3" style="margin-top:12px">${field('Fecha','fecha',f.fecha||'','date')}${isBit?field('Tipo','clase',opts(['Sesión','Nota','Trama','Lugar','Personaje'],f.clase||'Sesión'),'sel'):''}<label class="f">Carpeta<input data-f="carpeta" list="dl-nfold" value="${esc(f.carpeta||'')}" placeholder="Sin carpeta" ${S.ro?'disabled':''} title="Agrupa la entrada en esa carpeta; vacío la deja suelta"></label></div>
    <div style="margin-top:10px"><div class="rte-wrap"><span>Texto</span><div class="rte" contenteditable="${S.ro?'false':'true'}" role="textbox" aria-multiline="true" aria-label="Texto" spellcheck="true">${mdHTML(f.texto)}</div><textarea data-f="texto" hidden>${esc(f.texto||'')}</textarea></div>${S.ro?'':fmtBar()}</div>
    ${visHTML(f,isBit)}</div>
    ${S.ro||(!isBit&&S.open.uid!==S.uid&&!isMaster())?'':`<div class="row"><button class="btn danger" data-act="del">Borrar</button><span id="delConfirm"></span></div>`}`;
}
function emptyHTML(){
  if(S.view==='mis') return `<div class="card empty"><h2>Tus fichas</h2><p>Crea un entrenador con su equipo, o un Pokémon suelto. Los PS, atributos, evasión, iniciativa y el daño de cada movimiento se calculan solos.</p>${S.canWrite?'<div class="row" style="justify-content:center"><button class="btn pri" data-act="newE">Crear entrenador</button><button class="btn" data-act="newP">Crear Pokémon suelto</button></div>':''}</div>`;
  return `<div class="card empty"><h2>Panel del Master</h2><p>Registra NPC en carpetas, Pokémon salvajes y la bitácora de la campaña. Los jugadores no ven esta sección.</p></div>`;
}
function fillComputed(){
  const f=S.cur; if(!f||f.tipo===undefined) return; const c=calc(f); const isP=f.tipo==='P'; const dx=isP?dexById.get(f.especie):null;
  const set=(k,v)=>document.querySelectorAll(`[data-c="${k}"]`).forEach(e=>e.innerHTML=v);
  set('tipos',c.tipos.map(chip).join(' '));
  set('sub', isP? (dx?'':'Elige una especie para calcular la ficha.') : `${rankChip(f.rango)} · bonus de rango +${rb(f.rango)}<br>Experiencia ganada histórica: <b>${num(f.expHist)}</b>`);
  if(isP){ set('psub', dx?`<div><span>Etapa</span> ${esc(dx[5])}</div><div><span>Nivel</span> ${rankChip(dx[6])}</div><div><span>Región</span> ${esc(dx[18])}</div>`:''); set('tmov', dx?`<b>Movimiento:</b> ${esc(dx[7])} (${dx[8]} ft)`:''); }
  set('ps',`${c.act}<span class="note"> / ${c.ps}</span>`);
  const r=c.ps?clamp(c.act/c.ps,0,1):0; const pb=document.querySelector('[data-c="psbar"]'); if(pb){pb.style.width=(r*100)+'%';pb.style.background=vidaColor(r);}
  set('ini',(Number.isInteger(c.ini)?c.ini:c.ini.toFixed(1))+(c.talB?` <span class="note">(+${c.talB})</span>`:''));
  set('vel',c.vel+' ft'); set('velx',`${isP?'Base '+(dx?dx[8]:25):'Humano 25'} ft`);
  set('eqItem', eqItemHTML(f));
  set('esq',pct(c.esq)); set('tem',pct(c.tem)); set('bEv',(num(f.bEv)>0?'+':'')+num(f.bEv)); set('crit',pct(c.crit)); set('prec',c.prec+'%');
  const imm = isP? c.tipos.map(t=>D.estados.find(e=>e[1]===t)?.[0]).filter(Boolean):[];
  const ef=[f.estF,f.estM].filter(Boolean).map(e=>{const rr=estMap.get(e);return rr?`<div class="fx-box"><b>${esc(e)}</b> (${esc(rr[1])}) — ${esc(rr[3])} <span class="note">Salvación ${esc(rr[4])}${num((c.em.salv||{})[e])?` <span class="rs-up">${sg(c.em.salv[e])} por rasgo</span>`:''}${rr[5]!=='-'?' · +'+esc(rr[5])+' por ronda':''}</span>${imm.includes(e)?' <b class="ko">Es inmune a este estado por su tipo.</b>':''}</div>`:''}).join('');
  const ap=[...Object.entries(c.em.attr).map(([k,v])=>`${v} ${k}`), c.em.prec?`${c.em.prec}% Precisión`:'', c.em.esq?`${Math.round(c.em.esq*100)}% Esquiva`:'', c.em.tem?`${Math.round(c.em.tem*100)}% Temple`:'', c.em.noCrit?'Crítico 0%':''].filter(Boolean);
  set('estfx',ef+(ap.length?`<p class="note">Ya aplicado en la ficha: ${ap.join(' · ')}.</p>`:'')+(imm.length?`<p class="note">Inmune por su tipo: ${imm.join(', ')}.</p>`:''));
  const nat=natMap.get(f.nat);
  ATTR.forEach((k,i)=>{ set('at'+k, attrs(f)?c.A[k]:'—'); set('tmp'+k, (()=>{ const L=[...(c.em.attr[k]?[{n:(c.em.src[k]||[]).join(', '),v:c.em.attr[k]}]:[]), ...((f.tmpAttr&&f.tmpAttr[k])||[])]; return L.map(x=>`<span class="${x.v>0?'ok':'ko'}" style="font-size:12px" title="${esc(x.n)}">${sg(x.v)}</span>`).join(' '); })()); set('rk'+k,'+'+rb(f.rango));
    if(isP){ set('sp'+k, dx?evoSpTxt(f,k,dx[9+i]):'—'); set('nt'+k, nat?(nat[2]===k?'<span class="ok">+1</span>':nat[3]===k?'<span class="ko">−1</span>':'0'):'0'); }});
  set('habfx', (f.tipo==='P'&&f.estM==='Mareado'?`<b>Mareado: reemplazada por Tumbos mientras dure.</b> ${esc(habMap.get('Tumbos')||'')}<br><span class="note">${f.habilidad?esc(f.habilidad)+' vuelve al terminar Mareado.':''}</span>`:'')||(f.habilidad? esc(habMap.get(f.habilidad)||'Habilidad fuera de la lista.') : '<span class="note">Sin habilidad elegida.</span>'));
  if(isP){ const fb=document.querySelector('[data-c="formaBtn"]'); if(fb){ const ok=formaLista(f,c,dx); fb.classList.toggle('pri',ok); set('formaHint',ok?'Se cumple la condición para cambiar de forma.':''); } }
  const ck=checkSheet(f,c);
  const list=a=>a.map(x=>`<span class="ko">${esc(x)}</span>`).join('');
  if(ck.attrMax!==undefined){ set('attrPts',`${ck.attrUsed}/${ck.attrMax} pts`); document.querySelector('[data-c="attrPts"]')?.classList.toggle('ko',ck.attr.length>0); }
  set('attrChk',list(ck.attr));
  if(ck.talMax!==undefined){ set('talPts',`${ck.talUsed}/${ck.talMax} pts`); document.querySelector('[data-c="talPts"]')?.classList.toggle('ko',ck.tal.length>0); }
  set('talChk',list(ck.tal||[]));
  if(!isP){
    if(ck.talMax!==undefined) set('talPts',`${ck.talUsed}/${ck.talMax} pts · OR ${Math.min(1,ck.talOR)}/1`);
    const sal=ck.rasSaldo; set('rasPts',`${ck.rasLibres} libres + ${ck.rasDef} Defectos − ${ck.rasMer} Méritos = ${sal}`);
    document.querySelector('[data-c="rasPts"]')?.classList.toggle('ko',(ck.ras||[]).length>0);
    set('rasChk',list(ck.ras||[]));
    const mark=(k,key)=>{ const a=rasgoAuto(f,key); document.querySelectorAll(`[data-c="${k}"]`).forEach(e=>{ e.classList.toggle('rs-up',a.v>0); e.classList.toggle('rs-down',a.v<0); e.title=a.src.join(' · '); }); };
    mark('ps','ps%'); mark('vel','vel'); mark('pdv','pd');
    set('pdv',`${num(f.pd)}/${c.pdMax}`);
    const comb=rasgosDe(f).map(n=>RASGOS.get(n)).filter(r=>r[4]==='Combate'&&!RFX.some(x=>x[0]===r[0]&&/^(cdRecv|salv)/.test(x[1])));
    const res=c.em.resist||[];
    set('rascomb',(res.length?`<p class="note">Resistencias pasivas (se aplican solas): ${res.map(x=>`<span class="rs-up">${esc(x)}</span>`).join(' · ')}.</p>`:'')
      +(comb.length?`<p class="note">Rasgos de combate: ${comb.map(r=>`<span class="rs-cond" title="${esc(r[5])}">${esc(r[0])}</span>`).join(' · ')}.</p>`:''));
  }
  if(ck.freeMax!==undefined){ set('mvPts',`OverRanked ${ck.orN}/${ri(f.rango)===5?0:1} · libres ${ck.freeN}/${ck.freeMax}`); document.querySelector('[data-c="mvPts"]')?.classList.toggle('ko',ck.mv.length>0); }
  set('mvChk',list(ck.mv));
  const R=ri(f.rango);
  for(let i=0;i<Math.max(6,(f.moves||[]).length);i++){ const mi=moveInfo(f,(f.moves||[])[i],c);
    if(!mi){ set('mv'+i,''); set('mvfx'+i,''); continue; }
    set('mv'+i, moveMeta(f,mi,c,i<6&&ri(mi.m[5])===R+1));
    set('mvfx'+i, fxCombate(mi.m)+fxConcurso(mi.m[0]));
  }
}
function moveMeta(f,mi,c,isOR){ const m=mi.m; return `${chip(mi.tipo)} ${claseChip(m[3])} <span>${rankChip(m[5])}${isOR?' <span class="pill">OverRanked</span>':''}</span><span>Prec <b>${mi.prec}%</b></span><span>Daño <b>${mi.dice==='-'?'—':mi.dice+' + '+mi.atr}</b> ${mi.dice==='-'?'':attrChip(mi.ak)}${mi.stab?' <span class="pill">STAB</span>':''}</span>${typeof m[12]==='number'?`<span>R. Extra <b>${pct(m[12])}</b></span>`:''}<span>Prioridad <b>${num(m[8])>0?'+':''}${num(m[8])}</b></span><span>${esc(m[10])}</span>${m[14]&&m[14]!=='-'?`<span>Concurso ${socialChip(m[14])}</span>`:''}${m[13]&&m[13]!=='-'?`<span class="pill">${esc(m[13])}</span>`:''}`; }
function restoreAll(f){ delete f.tmpAttr; if(f.savia) f.savia=0; if(f.inmEst) f.inmEst=''; if(f.primero) f.primero=0; f.dano=0; f.cEsq=0; f.cTem=0; f.ic=0; f.bEv=0; f.prec=0; f.estF=''; f.estM=''; f.estFx={}; f.rep=null;
  ATTR.forEach(k=>{ if(f.attr&&f.attr[k]) f.attr[k].b=0; }); return f; }
function setPath(o,path,v){ const ks=path.split('.'); let t=o; for(let i=0;i<ks.length-1;i++){ const k=ks[i]; if(t[k]==null) t[k]= /^\d+$/.test(ks[i+1])?[]:{}; t=t[k]; } t[ks.at(-1)]=v; }
function commit(full){
  putF(S.open,structuredClone(S.cur));
  queueSave(pathOf(S.open), structuredClone(S.cur));
  { const k=refKey(S.open); if(S.open.src==='master'&&inCombat(k)) cbWrite({snaps:{[k]:snapOf(S.cur)}}); }
  renderList(); if(full) renderSheet(); else fillComputed();
}
function onField(e){
  const el=e.target; const p=el.dataset.f; if(!p||!S.cur||S.ro) return;
  if(p==='expHist'&&!S.owner){ showBanner('La Experiencia ganada histórica solo la corrige el dueño de la app.'); renderSheet(); return; }
  if(!isMaster()&&(p==='exp'||p==='dinero'||p==='expVinc')){ showBanner('Experiencia, Exp. Vínculo y Dinero solo los ajusta el Master.'); renderSheet(); return; }
  const mab=/^attr\.(\w+)\.b$/.exec(p); if(mab&&!isLocked(S.cur)){ const f=S.cur, k=mab[1]; f.attr ||= blankAttr(); f.attr[k] ||= {r:'',b:0}; f.attr[k].b=clamp(num(el.value)-tempT(f,k),-6,6); commit(false); renderSheet(); return; }
  if(isLocked(S.cur)&&(LOCK_RX.test(p)||(!isMaster()&&LOCK_JUG_RX.test(p)))){ showBanner('Esta ficha está fijada por el Master.'); renderSheet(); return; }
  if(lockJug(S.cur)&&/^mochila\.\d+\.cant$/.test(p)&&num(el.value)>num(((S.cur.mochila||[])[num(p.split('.')[1])]||{}).cant)){ showBanner('Ficha fijada: la cantidad solo puede bajar. Para tener más, cómpralo en la Tienda.'); renderSheet(); return; }
  if(el.tagName==='SELECT') selColor(el);
  const f=S.cur; let v=el.value; let full=false;
  if(el.type==='number') v=num(v);
  if(p==='dano'||p==='exp'||p==='expHist'||p==='dinero'){ const r=calcExpr(f[p],v); if(r===null){ el.setCustomValidity('Usa un número, o +15 / −5'); el.reportValidity(); return; } el.setCustomValidity(''); f[p]=r; el.value=r; commit(false); return; }
  if(p==='especieL'){ const id=dexByLabel.get(v)||''; if(v&&(!id||!speciesAllowed(id)&&f.especie!==id)){ el.setCustomValidity(id?'El Master aún no desbloquea esta especie en la Pokédex':'Especie no encontrada'); el.reportValidity(); return;} el.setCustomValidity(''); f.especie=id; const dx=dexById.get(id); if(dx) f.habilidad=dx[15]||''; full=true; }
  else if(p.startsWith('moves.')){ const id=v?atkByName.get(v.toLowerCase().trim())||'':''; if(v&&!id){ el.setCustomValidity('Movimiento no encontrado'); el.reportValidity(); return;} el.setCustomValidity(''); setPath(f,p,id); full=true; }
  else if(p==='entrenador'&&v.startsWith('jug|')){ const [,u,tid]=v.split('|'); capturePokemon(u,tid); return; }
  else if(p==='entrenador'){ if(v){ const team=teamOf({...S.open,id:v}).filter(x=>x.id!==S.open.id&&x.f.lugar!=='caja'); f.lugar= team.length>=6?'caja':''; } else f.lugar=''; f.entrenador=v; if(v&&isMaster()&&f.cat==='salvaje') f.cat='npc'; full=true; }
  else if(p==='lugar'){ if(!v){ const team=teamOf({...S.open,id:f.entrenador}).filter(x=>x.id!==S.open.id&&x.f.lugar!=='caja'); if(team.length>=6){ showBanner('El equipo ya tiene 6 Pokémon. Pasa uno a la caja primero.'); el.value='caja'; return;} } f.lugar=v; }
  else if(/^mochila\.\d+\.obj$/.test(p)){ const it=f.mochila[num(p.split('.')[1])];
    if(lockJug(f)){ /* ficha fijada: solo se renombran objetos propios, y no a uno de la Tienda o con efecto programado */ const k=v.trim().toLowerCase();
      if(preNombre(it.obj)||!k||preNombre(v)||OBJ_EQ.has(k)||OBJ_USO.has(k)||BAYA.has(v.trim())||packItems(v.trim())){ showBanner(k?'Ficha fijada: ese nombre es de un objeto de la Tienda. Para tenerlo, cómpralo ahí.':'Ficha fijada: el objeto necesita un nombre.'); renderSheet(); return; } it.obj=v.trim(); commit(true); return; } const antes=preDe(it.obj), r=preDe(v); it.obj=r?String(r[4]).trim():v;
    if(r&&packItems(it.obj)){ abrirPack(f,num(p.split('.')[1]),num(it.cant)||1); }
    else if(r){ const u=desempacar({obj:it.obj,cant:num(it.cant)||1,peso:typeof r[10]==='number'?r[10]:0,precio:typeof r[5]==='number'?r[5]:0,efecto:r[9]&&r[9]!=='-'?r[9]:''}); Object.assign(it,{obj:u.obj,cant:u.cant,peso:u.peso,precio:u.precio,efecto:u.efecto}); }
    else if(antes){ it.peso=0; it.precio=0; it.efecto=''; }
    if(r) delete it.gr; full=true; }
  else if(/^mochila\.\d+\.gr$/.test(p)){ setPath(f,p,v); full=true; }
  else if(/^mochila\.\d+\.cant$/.test(p)){ setPath(f,p,v); eqTrim(f.mochila[num(p.split('.')[1])]); full=true; }
  else if(p.startsWith('mochila.')){ setPath(f,p,v); fillMochila(); }
  else if(/^estuche\.\d+\.(c|n|m)$/.test(p)){ const k=num(p.split('.')[1]), fld=p.split('.')[2], r=(f.estuche||[])[k];
    if(!r) return; if(lockJug(f)){ showBanner('Ficha fijada: no se cambian las filas del Estuche MT; puedes ver sus detalles y enseñar.'); renderSheet(); return; }
    if(fld==='m'){ const id=v?atkByName.get(v.toLowerCase().trim())||'':''; if(v&&!id){ el.setCustomValidity('Movimiento no encontrado'); el.reportValidity(); return; } el.setCustomValidity(''); r.m=id; }
    else if(fld==='c') r.c=v==='MO'?'MO':'MT';
    else r.n=Math.max(0,Math.floor(num(v)));
    full=true; }
  else if(p.startsWith('tal.')||p==='cat'){ setPath(f,p,v); full=true; }
  else if(/^(defectos|meritos)\.\d+$/.test(p)){ v=v.trim(); const r=RASGOS.get(v); const want=p.startsWith('defectos')?'D':'M';
    if(v&&(!r||r[1]!==want)){ el.setCustomValidity(r?(want==='D'?'Ese es un Mérito: va en Méritos':'Ese es un Defecto: va en Defectos'):'No está en la lista de '+(want==='D'?'Defectos':'Méritos')); el.reportValidity(); return; }
    el.setCustomValidity(''); const k=p.split('.')[0]; const arr=[...(f[k]||[])]; while(arr.length<(k==='defectos'?N_DEF:N_MER)) arr.push(''); arr[num(p.split('.')[1])]=v; f[k]=arr; if(f.rasgoOp&&f.rasgoOp[k]) f.rasgoOp[k][num(p.split('.')[1])]=''; full=true; }
  else if(p.startsWith('rasgoOp.')){ setPath(f,p,v.trim()); full=true; }
  else if(p==='expVinc'){ f.expVinc=Math.round(num(v)); syncVinc(f); full=true; }
  else if(p==='vis'){ if(S.open.src==='bit'){ if(f.autor&&f.autor!==S.uid) return; if(!f.autor) f.autor=S.uid; } else if(S.open.uid!==S.uid) return; f.vis=v; full=true; }
  else if(p==='estF'||p==='estM'){ setPath(f,p,v); setEstFx(f,p==='estF'?'F':'M',v?{r:f.rango||'Starter'}:null); if(v==='Aturdido'){ const m=aturdir(refKey(S.open),f); if(m) showBanner(`${charName(f)}: ${m}.`); } full=true; }
  else setPath(f,p,v);
  commit(full);
}
function calcExpr(cur,str){ let s=String(str).replace(/\s+/g,'').replace(/[−–]/g,'-'); if(s==='') return 0; if(/^[+\-]/.test(s)) s=String(num(cur))+s; if(!/^\d+(?:[+\-]\d+)*$/.test(s)) return null; const v=(s.match(/[+\-]?\d+/g)||[]).reduce((a,b)=>a+Number(b),0); return Math.max(0,v); }
function onImage(e){
  const file=e.target.files&&e.target.files[0]; if(!file||!S.cur) return;
  const fr=new FileReader();
  fr.onload=()=>{ const im=new Image(); im.onload=()=>{ const max=360; let w=im.width,h=im.height; const s=Math.min(1,max/Math.max(w,h)); w=Math.round(w*s); h=Math.round(h*s);
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const cx=cv.getContext('2d'); cx.fillStyle='#ffffff'; cx.fillRect(0,0,w,h); cx.drawImage(im,0,0,w,h);
      let url=cv.toDataURL('image/jpeg',0.8); if(url.length>150000) url=cv.toDataURL('image/jpeg',0.6);
      if(url.length>200000){ showBanner('La imagen es demasiado pesada incluso reducida. Prueba con otra.'); return; }
      S.cur.img=url; if(isMaster()) S.cur.imgMini=miniatura(cv); commit(true); };
    im.onerror=()=>showBanner('No se pudo leer esa imagen. Usa un archivo JPG o PNG.'); im.src=fr.result; };
  fr.readAsDataURL(file);
}

/* ---------- panel de tiradas ---------- */
let RP=null;

const GEN_SVG={
  M:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="14" r="6"/><path d="M14.5 9.5 20 4M14.5 4H20v5.5"/></svg>',
  F:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="9" r="6"/><path d="M12 15v7M8.5 18.5h7"/></svg>',
  N:'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="9" r="6"/><path d="M12 15v7"/></svg>'};
const GEN_TXT={M:'Masculino',F:'Femenino',N:'Sin género'};
function genderBtn(f){ let g=f.genero||'M'; if(f.tipo!=='P'&&g==='N') g='M';
  return `<button class="gender ${g.toLowerCase()}" data-act="gen" title="${GEN_TXT[g]}" aria-label="Género: ${GEN_TXT[g]}" ${S.ro?'disabled':''}>${GEN_SVG[g]}</button>`; }
const D20_SVG='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 6.5 17.5 15h-11z"/><path d="M12 2v4.5M21 7l-3.5 8M3 7l3.5 8M6.5 15 3 17M17.5 15 21 17M6.5 15 12 22l5.5-7"/></svg>';
function charName(f){ const dx=f.tipo==='P'?dexById.get(f.especie):null; return f.nombre||(dx?dx[1]:'Sin nombre'); }
function openRP(o){ RP=o; renderRP(); }
/* consultas de rasgos para una tirada d20: las del Talento y del Atributo elegidos y las que valen para cualquier tirada */
function rpConsultas(f){
  if(f&&f.tipo==='P'){ if(!f.entrenador||RP.kind!=='attr') return []; const v=f.expVinc!==undefined?vinOf(f.expVinc):num(f.vinculo); return [{r:['Vínculo','all',v,'','nivel de Vínculo con su Entrenador'],id:'vinculo',auto:false}]; } /* Pokémon: puede sumar su nivel de Vínculo (no la Exp.) */
  if(!f||f.tipo!=='E') return []; const keys=['all','attr:'+RP.attr].concat(RP.tal?condKeysTal(RP.tal):[]);
  return rasgoFxDe(f).map((r,i)=>({r,id:r[0]+'|'+r[1]+'|'+r[4],auto:rasgoOpAuto(f,r[0])})).filter(x=>!x.r[3]&&keys.includes(x.r[1])&&num(x.r[2])!==0); }
/* Rasgos que se consultan en una tirada d20 del Entrenador fuera del panel de dados (Comandar y Concurso):
   los del Atributo y el Talento usados y los que valen para cualquier tirada. ctx 'concurso' marca solos los de Concursos. */
function rasgoConsultas(f,attr,tal,ctx){ if(!f||f.tipo!=='E') return []; const keys=['all'].concat(attr?['attr:'+attr]:[],tal?condKeysTal(tal):[]);
  return rasgoFxDe(f).filter(r=>!r[3]&&keys.includes(r[1])&&num(r[2])!==0).map(r=>({r,id:r[0]+'|'+r[1]+'|'+r[4],auto:rasgoOpAuto(f,r[0])||(ctx==='concurso'&&/concurso/i.test(String(r[4])))})); }
const rasgoOn=(x,chk)=>chk&&chk[x.id]!==undefined?!!chk[x.id]:x.auto;
function rasgoAskHTML(cq,chk,attrs,dis){ return cq.length?`<div class="rs-ask"><div class="k">¿Aplica algún rasgo?</div>${cq.map(x=>`<label><input type="checkbox" ${attrs} data-rid="${esc(x.id)}"${rasgoOn(x,chk)?' checked':''}${dis?' disabled':''}> <b class="rs-cond">${esc(x.r[0])}</b> ${x.r[2]===-99?'falla automáticamente':sg(x.r[2])}${x.r[4]?` <span class="note">(${esc(x.r[4])})</span>`:''}</label>`).join('')}</div>`:''; }
function rasgoSuma(cq,chk){ const on=cq.filter(x=>rasgoOn(x,chk)); const fail=on.filter(x=>x.r[2]===-99), ok=on.filter(x=>x.r[2]!==-99);
  return {v:ok.reduce((s,x)=>s+num(x.r[2]),0),fail:fail.length?fail.map(x=>x.r[0]).join(', '):'',txt:ok.map(x=>` ${x.r[2]<0?'−':'+'} ${Math.abs(x.r[2])} ${x.r[0]}`).join('')}; }
/* ¿La condición de la subopción se cumple ahora? (clima activo, o alguien de ese tipo en el combate) */
function rasgoOpAuto(f,n){ const v=rasgoOp(f,n); if(!v) return false; const K=condKeyOf(f); if(!K||!inCombat(K)) return false;
  if(/^(Sensible|Afinidad) al Clima$/.test(n)) return (((CB.cond||{}).clima||{}).n||'')===v&&!anulaClima();
  if(/^(Sensible|Afinidad) al Campo$/.test(n)) return (((CB.cond||{}).campo||{}).n||'')===v;
  if(/^Alergia a un Tipo/.test(n)) return combatants().some(y=>y.key!==K&&tiposDe(y.f).includes(v));
  return false; }
function renderRP(){
  const el=$('#rp'); if(!RP||!S.cur){ el.hidden=true; return; }
  if(RP.kind==='res'){ el.innerHTML=`<h4>${esc(RP.title)} <button class="btn sm" data-rp="close" aria-label="Cerrar">✕</button></h4><div class="out"><span class="big ${RP.res.cls}">${RP.res.v}</span><span class="note" style="text-align:right">${RP.res.html}</span></div>`; el.hidden=false; return; }
  const f=S.cur, c=calc(f); let h='';
  if(RP.kind==='attr'||RP.kind==='tal'){
    const isE=f.tipo==='E';
    h+=`<h4>Tirada 1d20 <button class="btn sm" data-rp="close" aria-label="Cerrar">✕</button></h4><div class="note"><b>${esc(charName(f))}</b></div>`;
    h+=`<div class="grid g2"><label class="f">Atributo<select id="rpA">${ATTR.map(k=>`<option value="${k}"${RP.attr===k?' selected':''}>${ATTR_FULL[k]} (${c.A[k]>=0?'+':''}${c.A[k]})</option>`).join('')}${RP.kind==='tal'?'':''}</select></label>`;
    h+= isE?`<label class="f">Talento<select id="rpT"><option value="">Ninguno</option>${ALL_TAL.map(t=>`<option value="${t}"${RP.tal===t?' selected':''}>${TAL_LABEL(t)} (${talBonus(f,t)>=0?'+':''}${talBonus(f,t)})</option>`).join('')}</select></label>`:'<div></div>';
    h+=`</div>`;
    const cq=rpConsultas(f); RP.cq=cq; RP.chk ||= {}; cq.forEach(x=>{ if(x.auto&&RP.chk[x.id]===undefined) RP.chk[x.id]=true; });
    if(cq.length) h+=`<div class="rs-ask"><div class="k">${isE?'¿Aplica algún rasgo?':'¿Suma el Vínculo?'}</div>${cq.map((x,i)=>`<label><input type="checkbox" data-rc="${i}"${RP.chk[x.id]?' checked':''}> <b class="rs-cond">${esc(x.r[0])}</b> ${x.r[2]===-99?'falla automáticamente':sg(x.r[2])}${x.r[4]?` <span class="note">(${esc(x.r[4])})</span>`:''}</label>`).join('')}</div>`;
    h+=`<label class="f">Bonus extra<input type="number" id="rpX" value="${num(RP.x)}"></label><button class="btn pri" data-rp="roll">Tirar</button>`;
  } else if(RP.kind==='move'){
    const mi=moveInfo(f,(f.moves||[])[RP.i],c); if(!mi){ el.hidden=true; return; }
    h+=`<h4>${esc(mi.m[1])} <button class="btn sm" data-rp="close" aria-label="Cerrar">✕</button></h4>
      <div class="row"><span class="pill">Precisión ${mi.prec}%</span><span class="pill">R. Extra ${typeof mi.m[12]==='number'?pct(mi.m[12]):'—'}</span><span class="pill">Crítico ${pct(c.crit)}</span></div>
      <button class="btn pri" data-rp="roll">Tirar d100</button>`;
    if(f.tipo==='E'){ const comb=rasgosDe(f).map(n=>RASGOS.get(n)).filter(r=>r[4]==='Combate'); if(comb.length) h+=`<div class="rs-ask"><div class="k">Rasgos de combate</div>${comb.map(r=>`<div><b class="rs-cond">${esc(r[0])}</b> <span class="note">${esc(r[5])}</span></div>`).join('')}</div>`; }
  }
  if(RP.res) h+=`<div class="out"><span class="big ${RP.res.cls||''}">${RP.res.v}</span><span class="note" style="text-align:right">${RP.res.html}</span></div>`;
  el.innerHTML=h; el.hidden=false;
}
/* Aprender / Asignar (Movimientos y Méritos y Defectos): elige una ficha propia; las bloqueadas se ven pero no se pueden elegir */
function modalOpen(html){ const m=document.createElement('div'); m.className='modal-bg'; m.innerHTML=html; document.body.appendChild(m); return m; }
function askSecreta(cb){
  const m=modalOpen('<div class="modal" role="dialog" aria-modal="true" aria-labelledby="md-t"><h3 id="md-t">¿Tirada secreta?</h3><p class="note">Una tirada secreta solo la ven los Masters en el historial.</p><div class="row modal-acts"><button class="btn" data-m="x">Cancelar</button><button class="btn" data-m="no">Pública</button><button class="btn secret" data-m="si">Secreta</button></div></div>');
  const done=v=>{ m.remove(); if(v!=='x') cb(v==='si'); };
  m.addEventListener('click',e=>{ const b=e.target.closest('[data-m]'); if(b) done(b.dataset.m); else if(e.target===m) done('x'); });
}
/* helpers del selector (Aprender/Asignar y Asignar Kit): categorías como barras desplegables y buscador por nombre */
const asigFold=(titulo,inner)=>`<details class="fold asig-fold"><summary><span>${esc(titulo)}</span></summary><div class="asig-in">${inner}</div></details>`;
const tagsDe=f=>[badge(f.rango,'5a6a76'),...tiposDe(f).map(chip)].filter(Boolean).join(' ');
function porCarpeta(list,fila){ const by={}; list.forEach(x=>{ (by[x.f.carpeta||'Sin carpeta'] ||= []).push(x); });
  return Object.keys(by).sort((a,b)=>a.localeCompare(b,'es')).map(k=>asigFold(k,by[k].map(fila).join(''))).join(''); }
function asigFiltro(m){ const q=m.querySelector('.asig-q'); if(!q) return;
  q.addEventListener('input',()=>{ const t=q.value.trim().toLowerCase();
    m.querySelectorAll('.pick,.lkrow').forEach(b=>{ b.hidden=!!t&&!(b.dataset.n||'').includes(t); });
    m.querySelectorAll('.pk-sub').forEach(el=>{ el.hidden=!!t&&!el.querySelector('.pick:not([hidden])'); });
    m.querySelectorAll('.asig-fold').forEach(el=>{ const vis=!!el.querySelector('.pick:not([hidden]),.lkrow:not([hidden])'); el.hidden=!!t&&!vis; if(t&&vis) el.open=true; }); }); }
function openAsig(kind,id){
  if(!S.canWrite) return;
  const mov=kind==='mov'?atkById.get(id):null, ras=kind==='ras'?RASGOS.get(id):null;
  if(!mov&&!ras) return;
  const M=isMaster(), o=loadOrder('mis'); const pos=k=>{ const i=o.indexOf(k); return i<0?1e9:i; };
  const isM=!!ras&&ras[1]==='M', mx=isM?N_MER:N_DEF, lista=isM?'meritos':'defectos';
  const pick=(x,why,w)=>{ const lk=isLocked(x.f), off=lk||!!why, wz=!off&&!lk&&w?w:null;
    const sub=lk?'Bloqueada por el Master':(why||(wz?wz.t:(x.f.tipo==='P'?(dexById.get(x.f.especie)?dexLabel(dexById.get(x.f.especie)):'Pokémon'):'Entrenador')));
    return `<button class="pick${lk?' locked':''}" data-pick="${esc(refKey(x))}" data-n="${esc(charName(x.f).toLowerCase())}"${off?' disabled':''} title="${esc(sub)}"><span class="${wz?wz.c:''}">${lk?'🔒 ':''}${esc(charName(x.f))} <span class="tags">${tagsDe(x.f)}</span></span><span class="note${wz?' '+wz.c:''}">${esc(sub)}</span></button>`; };
  /* advertencias (sin bloquear): Pokémon o Entrenador con movimiento sobre su Rango (rojo) o en el límite de libres (amarillo); Entrenador que supera los puntos de Méritos (rojo) */
  const wMov=p=>{ if(!mov) return null; const R=ri(p.f.rango); if(R<0) return null;
    if(ri(mov[5])>R) return {c:'w-red',t:'Movimiento sobre el Rango'};
    const n=(p.f.moves||[]).filter(v=>v!=='M0000').slice(0,6).map(v=>atkById.get(v)).filter(m=>m&&ri(m[5])<=R+1).length, max=R===5?6:FREE_MV[R]+1;
    if(ri(mov[5])<=R && n>=max) return {c:'w-yel',t:'En el límite de movimientos: pasará de él'};
    return null; };
  const wRas=t=>{ if(!isM) return null;
    const dP=(t.f.defectos||[]).filter(n=>RASGOS.has(n)).reduce((a,n)=>a+Math.abs(num(RASGOS.get(n)[3])),0);
    const mP=(t.f.meritos||[]).filter(n=>RASGOS.has(n)).reduce((a,n)=>a+num(RASGOS.get(n)[3]),0);
    return PTS_LIBRES+dP-mP-num(ras[3])<0?{c:'w-red',t:'Supera el total de puntos aceptado'}:null; };
  const fila=x=>{ if(mov) return pick(x,(x.f.moves||[]).includes(id)?'Ya conoce este movimiento':'',wMov(x));
    const tiene=[...(x.f.defectos||[]),...(x.f.meritos||[])].includes(ras[0]);
    const libre=(x.f[lista]||[]).slice(0,mx).some(v=>!v)||(x.f[lista]||[]).length<mx;
    return pick(x,tiene?'Ya lo tiene':(!libre?'Sin espacio libre':''),wRas(x)); };
  /* las fichas de un jugador: Entrenadores (con su equipo para Aprender) y Pokémon sueltos */
  const bloque=pl=>{ const trs=pl.filter(x=>x.f.tipo==='E').sort((a,b)=>pos(a.id)-pos(b.id)||(a.f.creado||'').localeCompare(b.f.creado||''));
    if(!mov) return trs.map(fila).join('');
    let s2=''; for(const t of trs){ s2+=`<div class="pk-sub">${fila(t)}<div class="pk-team">${teamOf(t).map(fila).join('')}</div></div>`; }
    const sue=pl.filter(x=>x.f.tipo==='P'&&!trs.some(t=>t.id===x.f.entrenador));
    if(sue.length) s2+=`<div class="pk-sub"><div class="pk-g">Pokémon sueltos</div>${sue.map(fila).join('')}</div>`;
    return s2; };
  /* NPC con movimiento: cada Entrenador con su equipo dentro, agrupados por la carpeta del Entrenador; Pokémon sueltos por carpeta */
  const npcPorEquipo=list=>{ const trs=list.filter(x=>x.f.tipo==='E'); const sue=list.filter(x=>x.f.tipo==='P'&&!trs.some(t=>t.id===x.f.entrenador)); const by={};
    trs.forEach(t=>{ (by[t.f.carpeta||'Sin carpeta'] ||= []).push(t); });
    let h=Object.keys(by).sort((a,b)=>a.localeCompare(b,'es')).map(k=>asigFold(k,by[k].sort((a,b)=>(a.f.creado||'').localeCompare(b.f.creado||'')).map(t=>`<div class="pk-sub">${fila(t)}<div class="pk-team">${teamOf(t).map(fila).join('')}</div></div>`).join(''))).join('');
    if(sue.length) h+=porCarpeta(sue,fila);
    return h; };
  let body='';
  if(!M) body=bloque(poolOf('jug',S.uid));
  else{
    const uids=Object.keys(S.players).sort((a,b)=>String(S.players[a].alias||'').localeCompare(String(S.players[b].alias||''),'es'));
    const jug=uids.map(u=>{ const b=bloque(poolOf('jug',u)); return b?asigFold(S.players[u].alias||'Jugador',b):''; }).join('');
    body+=asigFold('Jugadores',jug||'<p class="note">Aún no hay fichas de jugadores en esta campaña.</p>');
    const master=poolOf('master',null).filter(x=>mov?(x.f.tipo==='P'||x.f.tipo==='E'):x.f.tipo==='E');
    body+=asigFold('NPC',(mov?npcPorEquipo(master.filter(x=>x.f.cat!=='salvaje')):porCarpeta(master.filter(x=>x.f.cat!=='salvaje'),fila))||'<p class="note">Sin fichas.</p>');
    if(mov) body+=asigFold('Salvajes',porCarpeta(master.filter(x=>x.f.cat==='salvaje'),fila)||'<p class="note">Sin fichas.</p>');
  }
  if(!body) body='<p class="note">No tienes fichas que puedan recibir esto.</p>';
  const title=mov?`Aprender «${mov[1]}»`:`${isM?'Asignar Mérito':'Asignar Defecto'} «${ras[0]}»`;
  const hint=mov?'Elige el Pokémon o Entrenador que lo aprende. Ocupa su primer espacio libre de movimientos.':`Elige el Entrenador. Ocupa su primer espacio libre de ${isM?'Méritos':'Defectos'}.`;
  const m=modalOpen(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="md-t"><h3 id="md-t">${esc(title)}</h3><p class="note">${hint}</p><input class="btn asig-q" type="search" placeholder="Buscar por nombre…" aria-label="Buscar por nombre" style="width:100%;text-align:left;margin-bottom:8px"><div class="pk-list">${body}</div><div class="row modal-acts"><button class="btn" data-m="x">Cerrar</button></div></div>`);
  asigFiltro(m);
  m.addEventListener('click',e=>{ if(e.target===m||e.target.closest('[data-m="x"]')){ m.remove(); return; }
    const b=e.target.closest('[data-pick]'); if(!b||b.disabled) return;
    const x=refByKey(b.dataset.pick); if(!x) return;
    if(isLocked(x.f)){ m.remove(); showBanner('Esa ficha está bloqueada por el Master.'); return; }
    const nf=structuredClone(x.f);
    if(mov){ nf.moves=[...(nf.moves||[])]; const i=nf.moves.findIndex(v=>!v); if(i<0) nf.moves.push(id); else nf.moves[i]=id; }
    else { const cur=[...(nf[lista]||[])]; while(cur.length<mx) cur.push(''); const i=cur.findIndex(v=>!v); if(i<0){ showBanner('No hay espacio libre en '+(isM?'Méritos':'Defectos')+' de '+charName(x.f)+'.'); return; } cur[i]=ras[0]; nf[lista]=cur; }
    saveFicha({src:x.src,uid:x.uid,id:x.id},nf);
    m.remove(); showBanner(`${mov?'Aprendido':'Asignado'}: ${charName(x.f)}`);
  });
}
/* Asignar Kit: modal con Jugadores y Master (por carpeta); buscador por nombre */
const kitFila=x=>`<label class="lkrow" data-n="${esc(charName(x.f).toLowerCase())}"><input type="checkbox" data-kitto="${esc(refKey(x))}" ${T.kitTo.has(refKey(x))?'checked':''}><span class="n">${esc(charName(x.f))}</span><span class="note">${num(x.f.dinero).toLocaleString('es-CL')} ₽</span></label>`;
function abrirKitAsignar(){ if(!isMaster()||!S.canWrite) return; const k=kitSel(); if(!k) return;
  T.kitTo=new Set();
  const uids=Object.keys(S.players).sort((a,b)=>String(S.players[a].alias||'').localeCompare(String(S.players[b].alias||''),'es'));
  const jug=uids.map(u=>{ const tr=poolOf('jug',u).filter(x=>x.f.tipo==='E'); return tr.length?asigFold(S.players[u].alias||'Jugador',tr.map(kitFila).join('')):''; }).join('');
  const npc=poolOf('master',null).filter(x=>x.f.tipo==='E'&&x.f.cat!=='salvaje');
  const body=asigFold('Jugadores',jug||'<p class="note">No hay Entrenadores de jugadores en esta campaña.</p>')+asigFold('Master',porCarpeta(npc,kitFila)||'<p class="note">No hay Entrenadores del Master.</p>');
  const n=T.kitTo.size;
  const m=modalOpen(`<div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="ka-t"><h3 id="ka-t">Asignar «${esc(k.nombre||'Kit')}»</h3><p class="note">Marca los Entrenadores que reciben el kit. Se suma a su Mochila y a sus Pokédólares.</p><input class="btn asig-q" type="search" placeholder="Buscar por nombre…" aria-label="Buscar por nombre" style="width:100%;text-align:left;margin-bottom:8px"><div class="pk-list">${body}</div><div class="row modal-acts"><button class="btn" data-m="x">Cerrar</button><button class="btn pri" data-m="ok"${n?'':' disabled'}>Asignar a ${n} Entrenador${n===1?'':'es'}</button></div></div>`);
  asigFiltro(m);
  m.addEventListener('change',e=>{ const key=e.target.dataset&&e.target.dataset.kitto; if(key===undefined) return; e.target.checked?T.kitTo.add(key):T.kitTo.delete(key);
    const b=m.querySelector('[data-m="ok"]'); if(b){ b.disabled=!T.kitTo.size; b.textContent=`Asignar a ${T.kitTo.size} Entrenador${T.kitTo.size===1?'':'es'}`; } });
  m.addEventListener('click',e=>{ if(e.target===m||e.target.closest('[data-m="x"]')){ m.remove(); renderSheet(); return; }
    if(e.target.closest('[data-m="ok"]')&&T.kitTo.size){ m.remove(); regalarKit(); } });
}
function doRP(sec){
  const f=S.cur, c=calc(f);
  if(RP.kind==='attr'||RP.kind==='tal'){
    RP.attr=$('#rpA').value; RP.tal=$('#rpT')?$('#rpT').value:''; RP.x=num($('#rpX').value);
    const cq=(RP.cq||[]).filter(x=>RP.chk&&RP.chk[x.id]); const fail=cq.some(x=>x.r[2]===-99); const rmod=cq.filter(x=>x.r[2]!==-99).reduce((s,x)=>s+num(x.r[2]),0);
    const r=d(20); const a=c.A[RP.attr]; const t=RP.tal?(f.tipo==='E'?talBonus(f,RP.tal):rb((f.tal||{})[RP.tal])):0; const tot=r+a+t+rmod+RP.x;
    const nat = fail?'<b class="ko">Falla automáticamente por un rasgo</b>':r===20?'<b class="ok">20 natural: éxito</b>':r===1?'<b class="ko">1 natural: fallo</b>':'';
    const txt=`1d20 [${r}] + ${RP.attr} ${a}${RP.tal?` + ${TAL_LABEL(RP.tal)} ${t}`:''}${cq.filter(x=>x.r[2]!==-99).map(x=>` ${x.r[2]<0?'−':'+'} ${Math.abs(x.r[2])} ${x.r[0]}`).join('')}${RP.x?` + ${RP.x}`:''}${fail?' · '+cq.filter(x=>x.r[2]===-99).map(x=>x.r[0]).join(', ')+': falla':''}`;
    RP.res={v:tot,cls:fail||r===1?'ko':r===20?'ok':'',html:esc(txt)+(nat?'<br>'+nat:'')};
    logRoll(charName(f),txt+(r===20?' · 20 natural':r===1?' · 1 natural':''),tot,!!sec);
  } else {
    const mi=moveInfo(f,(f.moves||[])[RP.i],c); const r=d(100);
    const hit=r<=mi.prec&&r!==100, crit=hit&&r<=Math.round(c.crit*100), re=hit&&typeof mi.m[12]==='number'&&r<=Math.round(mi.m[12]*100);
    let parts=[hit?(crit?'<b class="ok">Crítico</b>':'<b>Conecta</b>'):'<b class="ko">Falla</b>'];
    if(re) parts.push('<span class="ok">Rango Extra</span>');
    if(r===1) parts.push('<span class="ok">01: +1 Bono de Evasión</span>');
    if(r===100) parts.push('<span class="ko">100: fallo crítico, −1 Bono de Evasión</span>');
    RP.res={v:r,cls:hit?'ok':'ko',html:parts.join('<br>')};
    logRoll(charName(f),`${mi.m[1]}: d100 [${r}] vs ${mi.prec}% · ${hit?(crit?'crítico':'conecta'):'falla'}${re?' · Rango Extra':''}`,r,!!sec);
  }
  renderRP();
}
document.getElementById('rp').addEventListener('change',e=>{ if(!RP) return; const el=e.target;
  if(el.dataset.rc!==undefined){ const x=(RP.cq||[])[num(el.dataset.rc)]; if(x){ RP.chk ||= {}; RP.chk[x.id]=el.checked; } return; }
  if(el.id==='rpA'||el.id==='rpT'){ RP.attr=$('#rpA').value; RP.tal=$('#rpT')?$('#rpT').value:''; RP.x=num($('#rpX')?.value); renderRP(); } });
document.getElementById('rp').addEventListener('click',e=>{ const b=e.target.closest('[data-rp]'); if(!b) return; if(b.dataset.rp==='close'){ RP=null; renderRP(); } else if(isMaster()&&S.open?.src==='master') askSecreta(s=>doRP(s)); else doRP(false); });

/* ---------- glosario ---------- */
const tbl=(hd,rows)=>`<div class="tw"><table class="gt"><thead><tr>${hd.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i===0?' class="attr-name"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const ej=t=>`<div class="ej"><b>Ejemplo.</b> ${t}</div>`;
const SOC=[['Dureza','Picante','Amarillo','Ácida, Salada','Dulce, Amarga'],['Estilo','Ácida','Rojo','Amarga, Picante','Salada, Dulce'],['Belleza','Amarga','Azul','Dulce, Ácida','Picante, Salada'],['Dulzura','Dulce','Rosa','Salada, Amarga','Ácida, Picante'],['Astucia','Salada','Verde','Picante, Dulce','Amarga, Ácida']];
const CONDS=[['Tormenta de Arena','Clima','Roca +2 SAB. Quien no es Roca, Tierra ni Acero recibe residual cada ronda.','Aprisionado: residual +1 Rango.'],['Granizo','Clima','Hielo +2 SAB. Quien no es Hielo recibe residual cada ronda.','Congelado: Salvación −10.'],['Llovizna','Clima','Agua +1 CD y Fuego −1 CD.','Empapado: evita la Salvación 1 ronda.'],['Sol Intenso','Clima','Fuego +1 CD y Agua −1 CD.','Quemado: residual +1 Rango.'],['Miasma','Clima','Al final de cada ronda, quien no es Veneno ni tiene estado Físico tiene un 20 % (d100 ≤ 20) de quedar Envenenado.','Envenenado: residual +1 Rango.'],['Plaga','Clima','Bicho +1 CD, Fantasma −1 CD; los Siniestro −10 % de Evasión.','Infestado: umbral 40 (en vez de 50).'],['Penumbra','Clima','Siniestro +1 CD, Bicho −1 CD; los Fantasma −10 % de Evasión.','Cegado: −10 % de Precisión extra.'],['Ectoplasma','Clima','Fantasma +1 CD, Siniestro −1 CD; los Bicho −10 % de Evasión.','Maldito: residual +1 Rango.'],['Campo Eléctrico','Campo','Eléctrico +1 CD. Nadie en el suelo puede quedar Adormilado.','Paralizado: umbral 30 (en vez de 45).'],['Campo de Hierba','Campo','Planta +1 CD. Quien está en el suelo recupera residual cada ronda.','Drenado: quien lo causó recupera el doble.'],['Campo Psíquico','Campo','Psíquico +1 CD. Bloquea los movimientos con Prioridad.','Adormilado: umbral 30 (en vez de 45).'],['Campo de Niebla','Campo','Hada +1 CD y Dragón −1 CD. Nadie en el suelo recibe estados Físicos.','Encantado: evita la Salvación 1 ronda.'],['Campo Magnético','Campo','Acero +1 VIT y +1 SAB.','Magnetizado: Eléctrico y Roca +1 CD extra.'],['Alboroto','Campo','Movimientos de Sonido +1 CD. Nadie puede quedar Adormilado.','Aturdido: además no puede moverse.'],['Turbulencia Ancestral','Campo','Dragón +1 CD y Hada −1 CD.','Aterrado: Salvación −10.'],['Arena de Combate','Campo','+1 al IC de todos los Pokémon en el campo.','Provocado: evita la Salvación 1 ronda.'],['Lodazal','Entorno','Los rivales se desplazan a la mitad.','Enlodado: además −2 DES.'],['Viento Afín','Entorno','Los aliados ganan +3 DES y +10 ft de Velocidad durante 4 rondas.','Mareado: −10 % de Precisión extra.'],['Arcoíris','Entorno (4 rondas)','Se crea al combinar 2 movimientos Voto en la misma ronda. Duplica el Rango Extra del equipo.','—']];
const condTipo=t=>{const e=estMap.get(String(t).split(':')[0].trim()); return e?chip(e[1]):'—';};
const MONTURAS=[["Arnés de hombro", 1, "Mediano", 4, "Tierra firme (Pokémon bípedos medianos)", "Caídas leves", 2000], ["Silla de montar", 1, "Mediano", 3, "Tierra firme, Montaña, Arena, Nieve y hielo", "Caídas leves, polvo y barro", 3500], ["Cesta de carga", 1, "Mediano", 4, "Aire (corto alcance), Montaña (escalada)", "Caídas y golpes contra la roca", 4000], ["Silla marina", 1, "Mediano", 3, "Agua, Corrientes y cascadas", "Agua, oleaje y corrientes", 4500], ["Balsa", 2, "Pequeño", 5, "Agua (aguas tranquilas; no sube cascadas)", "Agua y oleaje leve", 5000], ["Remolque", 2, "Pequeño", 5, "Tierra firme, Subterráneo (túnel terminado)", "Carga pesada y terreno irregular", 6000], ["Silla de montar doble", 2, "Grande", 6, "Tierra firme, Montaña, Arena, Nieve y hielo", "Caídas leves, polvo y barro", 7000], ["Silla ignífuga", 1, "Mediano", 3, "La del Pokémon (obligatoria si es de tipo Fuego)", "Fuego, calor extremo y Quemado", 8000], ["Silla aislante", 1, "Mediano", 3, "La del Pokémon (obligatoria si es de tipo Eléctrico)", "Descargas eléctricas, Paralizado y Magnetizado", 8000], ["Silla marina doble", 2, "Grande", 6, "Agua, Corrientes y cascadas", "Agua, oleaje y corrientes", 9000], ["Traje de buceo", 1, "Mediano", 3, "Bajo el agua (lo usa el jinete, con la Silla marina)", "Falta de aire, presión y frío del agua", 9000], ["Arnés de vuelo", 1, "Mediano", 4, "Aire", "Viento, frío de altura y maniobras bruscas", 12000], ["Silla ignífuga doble", 2, "Grande", 6, "La del Pokémon (obligatoria si es de tipo Fuego)", "Fuego, calor extremo y Quemado", 15000], ["Silla aislante doble", 2, "Grande", 6, "La del Pokémon (obligatoria si es de tipo Eléctrico)", "Descargas eléctricas, Paralizado y Magnetizado", 15000], ["Cabina de excavación", 3, "Grande", 7, "Subterráneo", "Derrumbes, oscuridad y gases", 15000], ["Cabina", 3, "Grande (o bandada)", 7, "Aire (aerotaxi; en bandada si la especie es Mediana o menor)", "Clima: lluvia, viento, frío y granizo", 25000], ["Cabina sumergible", 3, "Grande", 7, "Bajo el agua, Agua", "Falta de aire, presión y frío del agua", 32000], ["Plataforma", 4, "Enorme", 8, "Tierra firme, Agua, Aire", "Oleaje, caídas y clima", 35000], ["Plataforma grande", 6, "Colosal", 10, "Tierra firme, Agua, Aire", "Oleaje, caídas y clima", 60000]]; // Pokemon_RPG 3.2.14, hoja Monturas
const GLOS=[
{id:'evoluciones',t:'Evoluciones',h:()=>`<p>En la ficha de un Pokémon con evolución aparece el botón <b>Evolucionar</b>. Si la ficha está bloqueada no hace nada, y el Pokémon debe tener al menos el <b>Rango</b> requerido. Si hay varias evoluciones, el botón indica solo el Rango mínimo que falta.</p><p>Eliges la especie destino. La <b>habilidad</b> se toma del mismo número de la especie anterior (1, 2 o 3). El entrenamiento y los movimientos se conservan, y el <b>Rango no cambia</b>.</p><p><b>Bono:</b> en la primera evolución, +1 a los dos atributos más altos; en la siguiente, +1 solo al más alto. En caso de empate se elige al azar. El bono queda anotado en <b>Especie</b>, en verde.</p><p>Los <b>Objetos</b> y <b>Piedras</b> evolutivos deben estar <b>equipados</b> y se consumen de la Mochila al evolucionar.</p><table class="gt"><thead><tr><th>Método</th><th>Cómo se cumple en la app</th></tr></thead><tbody><tr><td>Nivel e Intercambio</td><td>Solo el Rango requerido</td></tr><tr><td>Amistad</td><td>Vínculo 9 o más</td></tr><tr><td>Objeto y Piedra</td><td>Llevar equipado el objeto</td></tr><tr><td>Movimiento</td><td>Conocer el movimiento</td></tr><tr><td>Género</td><td>Género de la ficha</td></tr><tr><td>Especial</td><td>Narrativo, según el Reglamento</td></tr></tbody></table><p class="note">Día y noche se pregunta con un popup, pero la app no lo verifica. Las Megaevoluciones están pendientes.</p>`},
{id:'atacar',t:'Atacar, paso a paso',h:()=>`<ol class="steps"><li><b>Declarar</b> el movimiento y su objetivo.</li><li><b>Tirada de Precisión (1d100):</b> conecta si el resultado es menor o igual que la Precisión del movimiento.</li><li><b>Efecto secundario:</b> si la misma tirada es menor o igual que su <b>Rango Extra</b>, el efecto se aplica.</li><li><b>Crítico:</b> si la misma tirada es menor o igual que el Ratio del Índice de Crítico del atacante.</li><li><b>Respuesta del objetivo:</b> tras ver la tirada, decide si esquiva o colisiona.</li><li><b>Daño</b> (o el efecto del movimiento).</li></ol>
<p><b>Precisión del movimiento = 75 % + 5 % × (Precisión del movimiento + modificador)</b>, entre 30 % y 100 %. Un 100 en el dado siempre es fallo crítico; un 01 da +1 al Bono de Evasión.</p>
${tbl(['Penalización por repetición','Starter','Beginner','Amateur','Elite','Master','Legend'],[['Precisión','0','−10','−20','−30','−40','−40']])}
${tbl(['Índice de Crítico','{0}','{1}','{2}','{3}','{4}','{5}'],[['Ratio','1 %','10 %','20 %','30 %','40 %','50 %']])}
<p><b>Daño = dado de la Clase de Daño + Atributo del movimiento − defensa del objetivo</b> (VIT contra Físico, SAB contra Especial). STAB +1 CD; cada relación de tipos ±2 CD (x0 = inmune); máximo CD 24. El crítico duplica el daño y aplica el estado del tipo del movimiento.</p>
${ej('Un Pokémon de tipo Fuego usa un movimiento Especial de Fuego con Precisión +1 y Base 3, sin modificador: su Precisión es 80 %. Saca 12 en el d100: conecta (12 ≤ 80) y, si el Rango Extra es 20 %, también aplica el efecto secundario (12 ≤ 20). Con IC {0} (1 %) no es crítico. La CD es 3 + 1 por STAB = 4, o sea 2d4. Con ENE 3 contra un rival de SAB 2, el daño es 2d4 + 3 − 2.')}`},
{id:'tipos',t:'Tabla de tipos',h:()=>`<p>Fila: tipo del <b>movimiento</b>. Columna: tipo del <b>defensor</b>. Cada relación <b>+1</b> sube la Clase de Dado en <b>2</b> (súper eficaz), cada <b>−1</b> la baja en <b>2</b> (poco eficaz) y <b>x0</b> deja inmune. Con dos tipos, se suman.</p>
<div class="tw"><table class="typet"><thead><tr><th class="corner">Mov. \\ Def.</th>${D.types.map(t=>`<th><span class="tcol" style="background:#${TYPE_BG[t]||'CCCCCC'};color:${inkOn(TYPE_BG[t]||'CCCCCC')}" title="${esc(t)}">${esc(TYPE_ABBR(t))}</span></th>`).join('')}</tr></thead>
<tbody>${D.types.map(a=>`<tr><th>${chip(a)}</th>${(D.chart[a]||[]).map((v,i)=>{ const cls=v==='x0'?'x0':v>0?'up':v<0?'dn':''; const txt=v==='x0'?'x0':typeof v==='number'&&v!==0?(v>0?'+'+v:'−'+(-v)):''; return `<td class="${cls}" title="${esc(a)} contra ${esc(D.types[i])}">${txt}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
${ej('Un movimiento de Agua contra un Pokémon Fuego/Roca: +1 (Fuego) +1 (Roca) = +4 CD, así que una CD 4 (2d4) pasa a CD 8 (2d8).')}`},
{id:'evasion',t:'Esquiva y Temple',h:()=>`<p>Esquivar es gratis y se decide justo después de ver la Precisión del atacante. <b>Esquiva</b> se usa contra movimientos Físicos, Especiales y trampas (atributo DES); <b>Temple</b> contra movimientos de Estado (atributo CAR).</p>
<p><b>Evasión = 100 % − 15 % × intentos previos + 15 % × ⌊atributo ÷ 2⌋ + 15 % × Bono de Evasión</b>, entre 20 % y 100 %.</p>
<p>Para esquivar, la tirada de 1d100 debe ser <b>menor o igual que la Evasión y también que la tirada de Precisión del atacante</b>. Por eso un crítico solo se esquiva con otro crítico.</p>
${tbl(['Intentos previos','0','1','2','3','4','5','6+'],[['Evasión base','100 %','85 %','70 %','55 %','40 %','25 %','20 %']])}
<ul><li><b>Desgaste:</b> cada intento cuenta, salga bien o mal.</li><li><b>Bono de Evasión</b> (−3 a +3, 15 % por punto): Reposicionar +1 o +2, 01 natural +1, fallo crítico −1.</li><li>Fuera del combate, un Pokémon recupera 1 intento por ronda.</li><li><b>Esquiva crítica:</b> si esquiva sacando 01 en el dado, puede atacar otra vez esta ronda: si ya atacó recupera su Acción; si no, su próximo ataque no la gasta.</li></ul>
${ej('Un Pokémon con DES 5, 2 intentos previos y Bono +1 tiene 100 − 30 + 30 + 15 = 115 %, que queda en 100 %. El atacante sacó 12 y conectó; el defensor tira 9, que es ≤ 100 y ≤ 12: esquiva. Si el atacante hubiera sacado 3 (crítico), el defensor necesitaría 3 o menos.')}`},
{id:'movesp',t:'Movimientos Especiales',h:()=>`<p>Mecánicas que la app aplica sola al usar estos movimientos.</p>
<ul><li><b>Preparación:</b> Excavar (bajo tierra), Buceo (bajo el agua), Vuelo (en el aire) y Golpe Umbrío (desaparece) usan la primera Acción para prepararse y atacan con la siguiente. Mientras tanto solo los alcanzan: bajo tierra, Terremoto (daño doble), Magnitud y Fisura; bajo el agua, Surf y Torbellino (daño doble); en el aire, Gancho Alto, Mil Flechas, Antiaéreo, Trueno, Vendaval y Tornado. Si no ataca, sale al final de la ronda siguiente.</li>
<li><b>Carga:</b> Rayo Solar y Cuchilla Solar cargan una Acción, salvo con Sol Intenso.</li>
<li><b>Recarga:</b> los movimientos que dicen «pierde su Acción en la siguiente ronda» (Hiperrayo, Gigaimpacto, Taladro Abisal…) dejan al usuario sin Acción en la ronda siguiente. Taladro Abisal además lo deja bajo tierra esa ronda.</li>
<li><b>Según el Blanco o el usuario:</b> Golpe Crítico con Infortunio, Carga Tóxica, Imagen y As Oculto; +25 % de Precisión de Electromagnetismo; Absorbe Radiación cura el Envenenado y drena todo el daño.</li>
<li><b>Límite de usos:</b> Reserva acumula hasta 3 puntos (+1 VIT y +1 SAB cada uno); Escupir (+2 CD por punto) y Tragar (Base 4 × puntos) los gastan; Restauración falla con +3 o más en VIT y SAB; Absorbefuerza falla si la FUE del Blanco ya está en −6 y cura al usuario con Base 2 × la FUE del Blanco.</li>
<li><b>Empuje:</b> Rugido, Remolino, Cola Dragón, Llave Giro y Tromba Marina muestran la distancia: 40 ft − 5 ft por punto del Atributo que indica el movimiento, mínimo 5 ft.</li>
<li><b>Recurrente</b> (categorías Bis, Recurrente y Multiple): el primer uso de la ronda que no falle ni sea esquivado no gasta la Acción y permite usar de inmediato el mismo movimiento. Hasta entonces la lista queda bloqueada en ese movimiento; el segundo uso gasta la Acción. Si el primero falla o es esquivado, gasta la Acción y no pasa nada extra.</li>
<li><b>Con una condición:</b> Desarrollo (Sol Intenso) y Desfile Aéreo (Viento Afín) suben +2 en vez de +1.</li></ul>`},
{id:'colision',t:'Colisión',h:()=>`<p>En vez de esquivar, el objetivo puede <b>chocar</b> el ataque con un movimiento de daño propio. Gasta su Acción (o toma prestada la de la ronda siguiente; solo una a la vez). Tira la Precisión de su movimiento: si falla, recibe el golpe completo y pierde su Acción. Si conecta, cada lado suma puntos:</p>
${tbl(['Factor','Puntos'],[['Ser el atacante','+1'],['Nivel del movimiento','Starter 1 · Beginner 2 · Amateur 3 · Elite 4 · Master 5 · Legend 6'],['Tamaño','Contacto 0 · A distancia +1 · Cono, Línea o Área 5 ft +2 · Área 15 ft o Campo +3'],['Tipo contra tipo','Súper eficaz +2 · Poco eficaz −2 · Sin efecto −4'],['Atributo del Pokémon','FUE ÷ 3 si el movimiento es Físico, ENE ÷ 3 si es Especial (hacia arriba)'],['Crítico (cualquiera)','+2']])}
${tbl(['Diferencia','Resultado'],[['Empate','Ambos reciben el promedio de la CD y del Atributo de los dos movimientos, sin restar defensas.'],['1 a 3','El perdedor recibe el promedio de la CD de los dos movimientos.'],['4 o más','El perdedor recibe el daño completo del movimiento ganador.']])}
<ul><li>Si el defensor ya usó su Acción, toma prestada la de la ronda siguiente: empezará esa ronda sin Acción.</li><li>Solo el ganador aplica sus efectos secundarios; si es crítico, su daño aumenta como en un crítico normal.</li><li>Contra un área, cada defensor colisiona por separado. Una trampa también se puede colisionar.</li><li>El movimiento usado cuenta para la penalización por repetición.</li></ul>
${ej('El atacante lanza un movimiento Starter de Fuego a distancia: 1 (atacante) + 1 (nivel) + 1 (tamaño) = 3. El defensor responde con un movimiento Starter de Agua a distancia, súper eficaz contra Fuego: 1 + 1 + 2 = 4. Gana el defensor por 1, así que el atacante recibe el promedio de la CD de ambos movimientos.')}`},
{id:'reacciones-prioridad',t:'Reacciones y prioridad',h:()=>`<h3>Prioridad</h3><p>Los movimientos tienen Prioridad: <b>positiva</b> (+1, +2…), <b>0</b> (normal) o <b>negativa</b> (−1…).</p><ul><li>Los movimientos de <b>Prioridad negativa</b> solo pueden usarse como <b>Reacción</b>.</li><li>Dentro de las Reacciones, las de Prioridad positiva van arriba del orden y las de Prioridad negativa al final. Entre varias del mismo grupo manda la de mayor valor; en empate, la que se posicionó antes.</li><li>Campo Psíquico bloquea los movimientos con Prioridad positiva.</li><li>Algunas Habilidades o estados dan <b>Prioridad +N</b> a ciertos movimientos.</li></ul><h3>Reacción</h3><ul><li>Se activa en la tarjeta del Pokémon con el botón <b>Reacción</b>. Puede elegir entre sus movimientos con Prioridad distinta de 0.</li><li>No gasta la Acción del Pokémon ni cuenta como repetición del movimiento.</li><li>Solo puede usar el movimiento elegido. <b>Cancelar reacción</b> lo quita sin gastar la Reacción.</li><li>El botón tiene cuatro momentos: <b>Reacción</b> (rojo, disponible); <b>Usada</b> (gris) al atacar con ella, aunque falle; <b>Cargando</b> (gris) al pulsar «Finalizar Ronda» en la ronda en que se usó; y de nuevo <b>Reacción</b> al pulsar «Finalizar Ronda» estando en Cargando.</li><li>Un Pokémon <b>Aprisionado</b> no puede usar Reacción.</li><li>Un Pokémon en modo <b>Venganza</b> no puede usar Reacción en la ronda siguiente a usarla.</li></ul>`},
{id:'reflejar-danio',t:'Reflejar daño',h:()=>`<ul><li><b>Contraataque</b> (Físico): devuelve el doble del daño Físico recibido en la ronda a cada Pokémon que lo causó. Sin daño Físico en la ronda, no devuelve nada.</li><li><b>Manto Espejo</b> (Especial): igual, con el daño Especial.</li><li><b>Represión Metal</b> y <b>Resarcimiento</b>: como acción, devuelven 1,5 veces el daño recibido hasta ese momento en la ronda a cada atacante.</li><li><b>Venganza</b>: al usarla, el Pokémon entra en modo Venganza y acumula el daño recibido hasta el final de la ronda siguiente. En esa ronda no puede actuar ni usar Reacción. Al pulsar «Finalizar Ronda» en esa ronda devuelve el doble de lo acumulado a cada atacante.</li></ul><p>El daño devuelto se aplica directo a los PS y no activa otros reflejos.</p>`},
{id:'comandar',t:'Comandar',h:()=>`<p>En Atacar, el Entrenador tiene la opción <b>Comandar</b> («Toma una acción de entrenador»), que despliega sus acciones. Usa su Acción en vez de atacar; una acción de Entrenador por ronda. Todo Entrenador tiene además <b>Forcejeo</b> como movimiento estándar, sin penalización por repetición.</p>
${tbl(['Acción','Tirada','Efecto si tiene éxito'],[['¡Apunta!','1d20 + DES + Precisión','El Pokémon resta 10 a la tirada de Precisión de su siguiente ataque.'],['¡Esquiva!','1d20 + SAB + Perspicacia','El Pokémon resta 10 a su siguiente tirada de Esquiva o Temple.'],['¡Punto débil!','1d20 + SAB + Teoría','+1 al Índice de Crítico del siguiente ataque del Pokémon.'],['¡Muévete!','1d20 + CAR + Presencia','+1 etapa de Velocidad (+5 ft).'],['Retrasar Acción','Sin tirada','El Pokémon espera; el jugador indica cuándo actúa, gastando la Reacción del Entrenador.'],['Usar Objeto','1d20 + ENE + Aplicación','El Entrenador usa un objeto de su mochila. Si falla, el rival se antepone sin darle tiempo de usarlo.'],['Lanzar Pokéball','1d20 + DES + Precisión','Intenta capturar al Pokémon salvaje (efectos pendientes).']])}
<ul><li>Las Órdenes (¡Apunta!, ¡Esquiva!, ¡Punto débil! y ¡Muévete!) y Usar Objeto se tiran contra la dificultad del rival de mayor Rango: Starter 9 · Beginner 13 · Amateur 17 · Elite 21 · Master 27 · Legend 33. El 1 natural falla y el 20 natural acierta.</li><li>El bono es fijo: dura hasta usarse o hasta el final de la siguiente ronda.</li><li>El Atributo de cada tirada se puede cambiar al ordenar.</li></ul>
${ej('En la ronda 2, un Entrenador con DES +2 y Precisión +2 grita «¡Apunta!» contra un rival Beginner (13): saca 11 y suma 15, éxito. Si su Pokémon saca 58 en la Precisión de su siguiente ataque, cuenta como 48. Si no ataca antes del final de la ronda 3, la Orden se pierde.')}`},
{id:'naturalezas',t:'Naturalezas',h:()=>`<p>Cada naturaleza da <b>+1 a un atributo</b> y <b>−1 a otro</b>, y se asocia a un atributo social. Cada Pokémon tiene además un <b>sabor favorito</b>, que importa para las Bayas y las Balls de Bonguri: se descubre dándole Bayas. El color de la naturaleza es el de su atributo social, y las columnas de la derecha dan su <b>afinidad</b> con cada categoría de Concurso.</p>
${tbl(['Naturaleza','Bono','Debuff','Dureza','Estilo','Belleza','Dulzura','Astucia'],D.nat.map(n=>[SOCIAL_BG[n[1]]?badge(n[0],SOCIAL_BG[n[1]]):esc(n[0]),attrChip(n[2]),attrChip(n[3]),...[0,1,2,3,4].map(i=>{ const v=((D.natSoc||{})[n[0]]||[])[i]; return v==null?'—':(v>=90?`<b>${v} %</b>`:`${v} %`); })]))}
${isMaster()?`<p class="note">Solo lo ve el Master:</p>${tbl(['Atributo social','Sabor favorito','Bonguri','Sabores neutros','Sabores que rechaza'],SOC.map(r=>[socialChip(r[0]),...r.slice(1)]))}`:''}
${ej('Un Pokémon Alegre gana +1 DES y pierde 1 ENE. Su atributo social es Belleza.')}`},
{id:'estados',t:'Estados Alterados',h:()=>`<p>18 estados, uno por tipo. Cada criatura puede tener <b>uno Físico y uno Mental</b> a la vez; uno nuevo de la misma clase no reemplaza al anterior, salvo con un crítico. <b>Cada Pokémon es inmune al estado de su propio tipo.</b></p>
<ul><li><b>Duración mínima:</b> todo estado dura al menos 1 ronda: en el primer fin de ronda no se tira Salvación (el residual sí se aplica).</li><li><b>Aturdido</b> quita la Acción: si el afectado ya la usó, empieza la ronda siguiente sin Acción; si además tenía prestada la Acción de una Colisión, queda Aturdido una ronda más.</li><li><b>Mareado</b> reemplaza la Habilidad del Pokémon por Tumbos mientras dure.</li><li><b>Salvación X (+Y):</b> al final de cada ronda tira 1d100 y se libera con un resultado ≤ X; cada fallo suma Y.</li><li><b>Daño residual</b> según el Nivel del movimiento que lo causó: Starter 1d6 · Beginner 1d8 · Amateur 2d4 · Elite 1d10 · Master 2d6 · Legend 3d4.</li></ul>
${tbl(['Estado','Tipo','Clase','Efecto','Salvación'],D.estados.map(e=>[esc(e[0])+(e[0]==='Aturdido'?' <span class="note">(Retroceso)</span>':''),chip(e[1]),e[2]==='Fisico'?'Físico':esc(e[2]),esc(e[3]),e[4]==='-'?'—':`${e[4]} (+${e[5]})`]))}
${ej('Un Pokémon queda Quemado (Salvación 15 +30). Al final de la ronda 1 recibe el residual y tira 1d100: saca 40, falla. En la ronda 2 necesita 45 o menos; saca 33 y se libera. Un Pokémon de tipo Fuego nunca podría quedar Quemado.')}`},
{id:'campo',t:'Condiciones de Campo',h:()=>`<p>Climas, campos y entornos que afectan a todo el terreno. Duran 5 rondas salvo que se indique otra cosa, y potencian al estado alterado afín.</p>
${tbl(['Condición','Tipo','Clase','Efecto general','Potencia al estado'],CONDS.map(r=>[r[0],condTipo(r[3]),r[1],r[2],r[3]]))}
${ej('Con Sol Intenso, un movimiento de Fuego de CD 6 (2d6) pasa a CD 7 (3d4) y uno de Agua de CD 6 baja a CD 5 (1d10). Además, el daño residual de Quemado sube un Rango.')}`},
{id:'captura',t:'Captura',h:()=>`<p><b>Tirada de captura = 1d20 + Talento Precisión + Atributo + méritos + Ball</b>, contra la dificultad del Pokémon. En combate cuesta la Acción. Un 1 natural siempre falla y un 20 natural siempre captura.</p>
${tbl(['Rango del Pokémon','Starter','Beginner','Amateur','Elite','Master','Legend'],[['Dificultad','10','15','20','25','30','35']])}
<ul><li><b>Deméritos:</b> +5 a la dificultad por cada Rango que el Pokémon esté por encima del Entrenador.</li><li><b>Méritos (0 a +6):</b> a criterio del Narrador (p. ej., PS ≤ 33 % +1, PS ≤ 10 % +2).</li><li><b>Ball (0 a +4)</b>.</li></ul>
${tbl(['Bono','Ball','Condición'],[['+0','Poké Ball','Siempre'],['+1','Super Ball','Siempre'],['+2','Ultra Ball','Siempre'],['+3','Veloz Ball','Solo en la 1.ª ronda'],['+3','Luna Ball','Evolucionan con Piedra Lunar'],['+3','Ensueño Ball','El Pokémon está Adormilado'],['+3','Ente Ball','Ultraentes (contra otros, −2)'],['+3','Amor Ball','Misma especie y género opuesto que tu Pokémon'],['+1 a +3','Turno Ball','+1 desde la ronda 4, +2 desde la 7, +3 desde la 10'],['+2','Buceo Ball','Bajo el agua'],['+2','Cebo Ball','Pokémon pescado'],['+2','Ocaso Ball','De noche, en cueva o con Penumbra'],['+2','Malla Ball','Tipo Agua o Bicho'],['+1 a +2','Peso Ball','VIT del salvaje: +1 si es mayor a 3, +2 si es mayor a 6'],['+2','Rapid Ball','Mov Base de 35 ft o más'],['+2','Nivel Ball','Tu Pokémon activo es de Rango mayor'],['+1','Acopio Ball','Especie ya capturada'],['+1','Nido Ball','Rango menor que el Entrenador'],['+1','Safari, Parque y Competi Ball','Solo en sus eventos'],['+0','Amigo, Lujo, Sana, Honor y Gloria Ball','Efectos no numéricos'],['—','Master Ball','Captura segura']])}
${tbl(['Bonguri (2 por Ball)','Bonus'],[['De color','+2 si su sabor es el favorito del Pokémon'],['Negro','+2 contra Rango superior al Entrenador'],['Blanco','+2 contra Rango inferior al Entrenador'],['Blanco + Negro','+1 en cualquier caso']])}
${ej('Un Entrenador Beginner con Precisión [S] (+1) y DES 4 lanza una Ultra Ball (+2) a un Pokémon Amateur al que dejó con un 30 % de PS (mérito +1). La dificultad es 20 + 5 (está un Rango por encima) = 25. Saca 15: 15 + 1 + 4 + 1 + 2 = 23, no lo captura.')}`},
{id:'monturas',t:'PokéMonturas',h:()=>`<p>Con la especie en tu <b>equipo</b> puedes viajar sobre ella. Hay dos formas: <b>treparte</b> sin montura (con tirada) o usar la <b>montura indicada</b>. Cada especie de la <b>Pokédex</b> indica su Tamaño y, si se puede montar, sus Terrenos y las Monturas que admite; un <b>—</b> significa que no es montura.</p>
<p><b>Treparse sin montura:</b> tirada de Equilibrio = <b>1d20 + DES + Acrobacias</b>. Parte en <b>Media (17)</b> y cada condición sube un escalón: Media 17 → Desafiante 21 → Difícil 27 → Imposible 33; más allá, no se puede. Se tira al subir y cada vez que cambia el terreno o el clima. Sin montura solo va el Entrenador.</p>
${tbl(['Condición','Escalones'],[['Velocidad 35 ft','+1'],['Velocidad 40 ft','+2'],['Tamaño Mediano (poco lomo)','+1'],['Tamaño Grande o Enorme','+0'],['Tamaño Colosal (altura de caída)','+1'],['Tamaño Pequeño','No se puede trepar'],['Tierra firme','+0'],['Montaña, Arena, Nieve y hielo, Agua','+1'],['Corrientes y cascadas, Aire','+2'],['Bajo el agua, Subterráneo, Especial','No se puede sin montura'],['Clima adverso (Llovizna, Granizo, Tormenta de Arena…)','+1']])}
<p><b>Con la montura indicada</b> (cumple el Tamaño y la FUE mínimos, y el terreno está en su Tipo de viaje) la tirada es <b>Natural (5)</b>.</p>
<ul><li>Las <b>Plazas</b> incluyen al Entrenador. La <b>FUE mínima</b> se compara con la FUE del Pokémon en su ficha.</li><li>Un Pokémon de tipo <b>Fuego</b> solo admite la Silla ignífuga y uno de tipo <b>Eléctrico</b> la Silla aislante (o sus versiones dobles); ambos pueden usar Cabinas y Plataformas, pero no cestas, arneses ni sillas normales.</li><li>Un Pokémon <b>Pequeño</b> solo tira de un Remolque o una Balsa, o lleva una Cabina en bandada.</li><li>Para ir <b>bajo el agua</b> el jinete necesita el <b>Traje de buceo</b> (junto con la Silla marina) o una <b>Cabina sumergible</b>.</li><li>El viaje y las distancias se definirán con el mapa.</li></ul>
${tbl(['Montura','Plazas','Tamaño mín.','FUE mín.','Tipo de viaje','Resistencias','Precio'],MONTURAS.map(m=>[esc(m[0]),m[1],esc(m[2]),m[3],esc(m[4]),esc(m[5]),m[6].toLocaleString('es-CL')+'\u00a0₽']))}
<p><b>Consecuencias al fallar</b> (o si el terreno trae un peligro que la montura no resiste). El daño residual es el del Rango del Entrenador: Starter 1d6 · Beginner 1d8 · Amateur 2d4 · Elite 1d10 · Master 2d6 · Legend 3d4.</p>
${tbl(['Terreno','Consecuencia'],[['Tierra firme','Cae: pierde PS iguales al daño residual.'],['Montaña','Rueda por la ladera: el doble del daño residual.'],['Arena','Caída blanda: sin daño, queda Enlodado y pierde el rumbo.'],['Nieve y hielo','Daño residual y queda Congelado.'],['Agua','Cae al agua: queda Empapado y se estropea lo que no resista el agua.'],['Corrientes y cascadas','Lo arrastra la corriente: daño residual, Empapado y separado de su Pokémon.'],['Aire','Cae desde la altura: el triple del daño residual y queda Mareado, salvo que el Narrador permita un rescate.'],['Bajo el agua','Le falta el aire: daño residual cada ronda hasta salir a la superficie.'],['Subterráneo','Derrumbe: daño residual y queda Aprisionado hasta que lo saquen.']])}
<p>Si la montura recibe un peligro que no está en sus Resistencias, o el jinete saca un <b>1 natural</b> usándola, la montura <b>se rompe</b> y no sirve hasta repararla.</p>
${ej('Un Entrenador con DES 3 y Acrobacias [B] (+2) se trepa a un Mudsdale (Grande, 30 ft) para cruzar una montaña: Media +1 (Montaña) = Desafiante (21); necesita 16 o más en el d20. Si falla, rueda por la ladera y pierde el doble del daño residual de su Rango. Con una Silla de montar (Mudsdale tiene FUE 3 o más), la tirada es Natural (5).')}`}];
/* Rasgos: explicación y tablas de Méritos y Defectos (datos de D.rasgos) */
const RAS_CAT=['Físico','Mental','Social','Sobrenatural'];
GLOS.push({id:'rasgos',t:'Rasgos',h:()=>`<p>Los <b>Méritos</b> y <b>Defectos</b> son rasgos opcionales del Entrenador que dan más detalle a su historia y a sus capacidades. Se eligen <b>solo al crear el personaje</b>, en la sección Méritos y Defectos de su ficha.</p>
<ul><li><b>Puntos:</b> cada jugador parte con <b>${PTS_LIBRES} puntos</b> para Méritos y puede tomar <b>hasta ${N_DEF} Defectos</b>, que suman sus puntos. Con el total compra los Méritos que le alcancen.</li>
<li><b>Valores:</b> un Mérito cuesta de +1 a +6 y un Defecto aporta de −1 a −6. Hay 4 categorías: Físicos, Mentales, Sociales y Sobrenaturales.</li>
<li><b>Coherencia:</b> no se toman rasgos que se contradigan (columna «Incompatible con»). De los rasgos con niveles (I, II, III) se toma uno solo. La ficha lo avisa en rojo, y el Narrador puede hacer excepciones.</li>
<li><b>Bonos de Talento:</b> un Mérito que siempre aplica da <b>+1</b>; uno que aplica solo en cierta situación da <b>+2</b>.</li>
<li><b>Atributos:</b> un rasgo que afecta un Atributo solo en cierta situación da <b>±1</b>; si lo afecta siempre, cuesta u otorga <b>2 puntos</b>.</li>
<li><b>En la ficha:</b> lo que se suma solo se ve en <span class="rs-up">verde</span> si sube y en <span class="rs-down">rojo</span> si baja (Talentos, PS, Velocidad, Puntos de Destino). Lo condicional se pinta en <span class="rs-cond">amarillo</span> y, al tirar, el panel pregunta si el rasgo aplica.</li>
<li><b>Resistencias pasivas:</b> se aplican solas: −1 CD al daño recibido del tipo y +20 a la Salvación de su estado.</li>
<li><b>Narrativos:</b> los demás los maneja el Narrador en la historia (Favor, Enemigo, Aristócrata, Pobre…).</li></ul>
${ej(`Un Entrenador toma Cojera (−3) y Timidez (−2): suma ${PTS_LIBRES} + 5 = ${PTS_LIBRES+5} puntos. Compra Rastreador (+1), Suerte (+3) y Resistencia al Calor (+2), y le sobran 4. Su Velocidad baja 10 ft y su Atletismo y Acrobacias −2 (rojo), sus Talentos sociales −1 (rojo), su máximo de Puntos de Destino sube a 4 (verde) y, al tirar Supervivencia, el panel pregunta si aplica Rastreador (+2).`)}
<p>Las listas completas, con filtros, están en <b>Herramientas › Méritos y Defectos</b>.</p>`});
/* Experiencia y Vínculo: reglas manuales (la app solo guarda los valores) */
const RG6=['Starter','Beginner','Amateur','Elite','Master','Legend'];
const DIF6=['Fácil (9)','Sencilla (13)','Media (17)','Desafiante (21)','Difícil (27)','Imposible (33)'];
GLOS.push({id:'experiencia',t:'Experiencia',h:()=>`<p>La <b>Experiencia</b> se gana con logros y combates y se gasta en <b>intentos</b> de mejorar. Todo se lleva <b>a mano</b>: el casillero Experiencia de la ficha admite +15 o −5.</p>
<ul><li><b>Bolsas separadas:</b> el Entrenador y cada Pokémon tienen la suya. Al <b>Enseñar</b>, el Entrenador puede pagar con su Experiencia los puntos que le falten a un Pokémon de su equipo.</li>
<li><b>Intento:</b> si tiene éxito, se gastan los puntos y se logra el efecto; si falla, se recupera el <b>50 %</b> y no hay efecto. No hay límite de intentos por sesión.</li>
<li><b>Siempre se entrena</b> (Atributos, Talentos, Movimientos y Rango), salvo al crear el personaje.</li>
<li><b>Rango del Entrenador:</b> sube con <b>Hitos</b> de la historia, no con Experiencia.</li>
<li><b>Pokémon:</b> puede ser capturado con más Rango que su Entrenador, pero no se entrena más allá del Rango del Entrenador.</li>
<li>Los Puntos de Destino también se pueden ganar por decisión del Master.</li></ul>
${tbl(['Ganancia','Bolsa',...RG6],[['Combate ganado','Quien participó','2','4','8','16','32','64'],['Combate perdido o empatado','Quien participó','1','2','4','6','8','12'],['Jugar la sesión / MVP','Entrenador','1','2','4','6','8','12'],['Gimnasio (gana / pierde)','Quien participó','8/4','16/8','32/16','64/32','128/64','256/128'],['Concurso (1.º / 2.º / 3.º y 4.º)','Quien participó','8/6/4','16/12/8','32/24/16','64/48/32','128/96/64','256/192/128'],['Encargo','Quien participó','6','12','24','48','96','192'],['Narrador','Entrenador','Libre','Libre','Libre','Libre','Libre','Libre']])}
<p><b>Combate ganado:</b> se usa la columna del propio Rango. Si el derrotado es de <b>menor</b> Rango, se divide por 2 por cada Rango de diferencia; si es de <b>mayor</b> Rango, se multiplica por 2 por cada Rango de diferencia.</p>
<p><b>Jugar la sesión / MVP:</b> cada uno da su valor, así que el MVP gana el doble esa sesión. Es un ingreso constante, pensado para recuperar Puntos de Destino cada algunas sesiones.</p>
${tbl(['Costo','Bolsa',...RG6],[['Atributo +1','Ambos','4','8','16','32','64','128'],['Talento +1','Entrenador','1','2','4','8','16','32'],['Movimiento (dentro de su Rango)','Ambos','2','4','8','16','32','64'],['Movimiento O.R.','Ambos','—','8','16','32','64','128'],['Subir de Rango','Pokémon','—','8','16','32','64','128'],['Asegurar encuentro con Pokémon salvaje','Entrenador','2','4','8','16','32','64'],['Recuperar Punto de Destino','Entrenador','3','6','12','16','24','36'],['Fomentar Vínculo','Ambos','ver Vínculo','','','','','']])}
<p><b>Atributo +1 y Talento +1</b> cuestan según el Rango al que se lleva: un Entrenador Amateur que entrena un Talento a Starter paga 1.</p>
<p><b>Tiradas sugeridas</b> (la narrativa puede cambiarlas): Movimiento, SAB + Comprensión · Enseñar, CAR + Teoría · Atributo, el mismo Atributo + Aplicación · Talento, Atributo + el mismo Talento · Vínculo, CAR + Perspicacia · Encuentro, SAB + Supervivencia. Siempre que el Entrenador y el Pokémon tiren juntos, el Pokémon suma la <b>mitad de su Vínculo</b> (positivo o negativo).</p>
${tbl(['Dificultad sugerida',...RG6],[['Según el Rango de lo que se entrena o se busca',...DIF6]])}
${ej('Un Entrenador Beginner gana un combate contra un Pokémon Amateur: 4 × 2 = 8 de Experiencia, y el Pokémon que combatió también gana 8. Luego intenta enseñarle a ese Pokémon un movimiento Beginner (4): tira CAR + Teoría contra Sencilla (13). Si falla, recupera 2 y puede volver a intentarlo.')}`});
GLOS.push({id:'vinculo',t:'Vínculo',h:()=>`<p>El <b>Vínculo</b> mide la relación entre un Pokémon y su Entrenador, de <b>−10 a 10</b>. Está en la ficha del Pokémon: al crearse es 0 y se cambia <b>a mano</b>. Obedece desde −5; por debajo pasa de rebelde a agresivo contra su Entrenador.</p>
${tbl(['Tramo','Valores','Efecto'],VIN_TRAMOS.map(t=>[t[2],t[0]===t[1]?String(t[0]):`${t[0]<0?'−'+(-t[0]):t[0]} a ${t[1]<0?'−'+(-t[1]):t[1]}`,t[4]]))}
<p><b>Vínculo inicial:</b> un Pokémon capturado suele empezar en 0, y la interacción lo mueve: −1 si fue capturado tras debilitarlo; +1 o +2 si se ganó con golosinas o sin combate; −1 si llegó por intercambio. El <b>Pokémon inicial</b> empieza con +5 (decisión del Master), y el Mérito <b>Vínculo Pokémon</b> da +1 más a ese Pokémon.</p>
<p><b>Fomentar Vínculo</b> se paga con Experiencia (del Entrenador o del Pokémon). Cuesta según el valor al que llega. Tirada sugerida: CAR + Perspicacia del Entrenador, y el Pokémon suma la mitad de su Vínculo.</p>
${tbl(['Llega a','−2 a +2','±3 y ±4','±5 y ±6','±7 y ±8','±9','±10'],[['Costo','2','4','8','16','32','64'],['Dificultad sugerida',...DIF6]])}
<p><b>Frustración</b> suma +1 a la CD por cada punto de Vínculo bajo 0 (máximo +5) y <b>Retribución</b> +1 por cada 2 puntos sobre 0 (máximo +5). La app lo suma sola al atacar.</p>
${tbl(['Vínculo','Lo que siente'],VIN_FRASE.map((t,i)=>[String(i-10).replace('-','−'),t]))}`});
/* el índice del Glosario va en orden alfabético */
GLOS.push(...cnGlos());
/* Índice en carpetas, en el orden del Reglamento (Parte II, Combate, Captura…); lo que no esté en la lista cae en «Otros» */
/* Apéndices del glosario: tiradas d20 y clases de dado / daño residual */
GLOS.push({id:'tiradas-dificultad',t:'Tiradas de Dificultad (d20)',h:()=>`<p>Cuando el éxito de una decisión es incierto, se tira <b>1d20 + Atributo + Talento</b> que aplique, y se compara con una dificultad. El éxito es un resultado <b>igual o mayor</b> que la dificultad.</p>
${tbl(['Dificultad','Valor'],[['Natural','5'],['Fácil','9'],['Sencilla','13'],['Media','17'],['Desafiante','21'],['Difícil','27'],['Imposible','33']])}
<p><b>Críticos:</b> un <b>1 natural siempre falla</b> y un <b>20 natural siempre tiene éxito</b>, sin importar el total. Es una regla de todo el sistema.</p>
<p>Las Órdenes y Usar Objeto se tiran contra la dificultad del rival de mayor Rango: Starter 9 · Beginner 13 · Amateur 17 · Elite 21 · Master 27 · Legend 33.</p>
<p class="note">En las tiradas d20 no hay crítico de daño: el Índice de Crítico (IC) y el d100 pertenecen al ataque; ver Golpe Crítico en Combate.</p>`});
GLOS.push({id:'clases-dado-residuales',t:'Clases de Dados y Daños Residuales',h:()=>{
  const filas=Array.from({length:24},(_,i)=>{ const n=i+1, dd=dice(n), mm=/^(\d+)d(\d+)$/.exec(dd)||[]; return [String(n), dd, `${Number(mm[1])}–${Number(mm[1])*Number(mm[2])}`]; });
  return `<p><b>Clase de Dado (CD):</b> el valor Base de un movimiento (de 1 a 24) se convierte en el dado de daño de esta tabla. Sobre ese dado se aplican el STAB, la efectividad de tipos y el Atributo del movimiento; la defensa del objetivo lo reduce.</p>
${tbl(['Base','Dado','Mín–Máx'],filas)}
<p><b>Daño residual:</b> el daño o la curación que se aplica al final de cada ronda por un estado o un campo (Envenenado, Quemado, Drenado…). Su dado es el de la tabla anterior, dos pasos por encima del Rango:</p>
${tbl(['Rango','Residual'],RANGOS.map(r=>[r,dice(ri(r)+2)]))}
<p>Cuando un estado o campo dice «su daño residual sube un rango», el residual se calcula con el Rango siguiente (Starter pasa de 1d6 a 1d8).</p>`; }});
GLOS.push({id:'recompensas',t:'Recompensas',h:()=>`
<h3>1. Combate oficial</h3>${tbl(['Rango','Premio por combate','Cada (días)','Ingreso/día'],[['Starter','600','2','300'],['Beginner','1.200','2','600'],['Amateur','2.400','2','1.200'],['Elite','3.600','2','1.800'],['Master','7.200','2','3.600'],['Legend','14.400','2','7.200']])}
<h3>2. Gimnasio</h3>${tbl(['Medalla','Premio','Cada (días)','Ingreso/día'],[['1','1.500','20','75'],['2','3.000','20','150'],['3','4.500','20','225'],['4','6.000','20','300'],['5','8.000','20','400'],['6','10.000','20','500'],['7','12.500','20','625'],['8','15.000','20','750']])}
<h3>3. Concurso</h3>${tbl(['Nivel','Premio','Cada (días)','Ingreso/día'],[['Listón Starter','4.000','30','133'],['Listón Beginner','6.000','30','200'],['Listón Amateur','8.000','30','267'],['Listón Elite','10.000','30','333'],['Listón Master','12.000','30','400'],['Gran Concurso Legendario','20.000','30','667']])}
<h3>4. Misiones</h3>${tbl(['Rango','Premio','Cada (días)','Ingreso/día'],[['Starter','1.200','1','1.200'],['Beginner','2.500','3','833'],['Amateur','5.000','5','1.000'],['Elite','10.000','7','1.429'],['Master','20.000','10','2.000'],['Legend','40.000','10','4.000']])}
<h3>5. Arte</h3>${tbl(['Rango','Premio por acción','Acciones/día','Ingreso/día'],[['Starter','200','2','400'],['Beginner','400','2','800'],['Amateur','800','2','1.600'],['Elite','1.600','2','3.200'],['Master','3.200','2','6.400'],['Legend','6.400','2','12.800']])}
`});
const GLOS_ORD=[['El Entrenador y los Pokémon',['naturalezas','vinculo','rasgos','experiencia','evoluciones']],['Combate',['atacar','evasion','colision','reacciones-prioridad','reflejar-danio','comandar','estados','campo','movesp']],['Concursos',['concurso-pres','concurso-enf']],['Viajes',['captura','monturas']],['Apéndices',['tipos','tiradas-dificultad','clases-dado-residuales','recompensas']]];
{ const pos=new Map(GLOS_ORD.flatMap(([,ids])=>ids).map((id,i)=>[id,i])); GLOS.sort((a,b)=>(pos.has(a.id)?pos.get(a.id):99)-(pos.has(b.id)?pos.get(b.id):99)||a.t.localeCompare(b.t,'es')); }
function glosIndiceHTML(){ const usados=new Set(GLOS_ORD.flatMap(([,ids])=>ids)); const otros=GLOS.filter(g=>!usados.has(g.id)).map(g=>g.id);
  return [...GLOS_ORD,...(otros.length?[['Otros',otros]]:[])].map(([n,ids])=>{ const gs=ids.map(id=>GLOS.find(g=>g.id===id)).filter(Boolean); if(!gs.length) return '';
    return `<details class="fold glosf" data-fold="${esc('glos|'+n)}" ${S.folders['glos|'+n]!==false?'open':''}><summary><span>📁 ${esc(n)} <span class="pill">${gs.length}</span></span></summary><div class="items">${gs.map(g=>`<button class="item" data-glos="${g.id}" aria-current="${GLOS_OPEN===g.id}"><span class="n">${g.t}</span></button>`).join('')}</div></details>`; }).join(''); }
let GLOS_OPEN='';
const TYPE_ABBR=t=>({Electrico:'ELÉ',Psiquico:'PSÍ',Dragon:'DRA',Siniestro:'SIN',Fantasma:'FAN'}[t]||deacc(t).slice(0,3).toUpperCase());
function glosHTML(){ const g=GLOS.find(x=>x.id===GLOS_OPEN); return g?`<div class="card glos"><h2>${g.t}</h2>${g.h()}</div>`:`<div class="card"><h2>Glosario</h2><p class="note">Elige un tema en el índice de la izquierda: aparece aquí.</p></div>`; }

/* ---------- herramientas ---------- */
function visibleRefs(){
  const out=[];
  for(const [u,fs] of Object.entries(S.fichas)) for(const [id,f] of Object.entries(fs)) out.push({src:'jug',uid:u,id,f});
  if(isMaster()) for(const [id,f] of Object.entries(S.master)) out.push({src:'master',uid:null,id,f});
  return out;
}
const refName = r=>charName(r.f)+(r.src==='master'?' · Master':(S.players[r.uid]?' · '+S.players[r.uid].alias:''));
const T = {vopen:{}, pq:'', useI:null, eqI:null, eqP:null, mdet:null, useT:'', useM:'', popen:'', pbuy:'', pbuyK:'', pbuyN:1, pfl:{e:null,g:'',min:'',max:'',rar:'',gas:'',ran:'',uso:''}, psort:{col:'',dir:0}, bfl:{e:'',g:'',rar:'',gas:''}, bsort:{col:'',dir:0}, hq:'', hfl:{g:'',a:'',d:''}, hsort:{col:'',dir:0}, rq:'', rfl:{t:'',c:'',a:'',v:''}, rsort:{col:'',dir:0}, atk:'', mv:'', ex:0, riv:[{k:'',t1:'',t2:'',vit:0,sab:0}], roll:null, ini:new Set(), tie:{}, q:'', fl:{niv:'',tipo:'',clase:'',atr:'',cat:'',con:''},
  dq:'', dfl:{tipo:'',region:'',rango:'',estado:'',pest:'todos',hab:'',habitat:'',cron:'',comp:'',color:'',etapa:'',bmin:'',bmax:''}, msort:{col:'',dir:0}, dpage:0, dsel:'', g:{especie:'',ent:'',rango:'',attrMode:'max',movMode:'max',t1:'',t2:'',region:'',habitat:'',cron:'',comp:'',color:'',hab:'',etapa:''}, gSave:false, gDest:'', gen:null, ge:{rango:'',t1:'',t2:'',habMode:'',hab:'',attr:'max',tal:'max',ras:'max',mov:'max'}, genE:null, kit:'', kitTo:new Set(), kitDel:false};
/* ---------- Experiencia y Vínculo (Master): una fila por Entrenador En Mesa; el equipo se despliega entre filas ---------- */
const EXP_DEF={exp:['Combate','Narración','Logro','Otros'],vin:['Interacción','Narración','Cuidado','Otros']};
let EXP_TAB='exp', EXP_OPEN=new Set(), EXPD=null;
/* Estado compartido de la mesa: documento exp/actual (los Masters lo ven al mismo tiempo) */
function expNorm(d){ d=d&&typeof d==='object'?d:{}; const cols={}, vals={};
  for(const k of ['exp','vin']){ cols[k]=Array.isArray(d.cols&&d.cols[k])&&d.cols[k].length?d.cols[k].slice():EXP_DEF[k].slice(); vals[k]=(d.vals&&d.vals[k])||{}; }
  return {cols,vals}; }
function expData(){ if(!EXPD) EXPD=expNorm(null); return EXPD; }
function expCols(tab){ return expData().cols[tab]; }
function expVals(tab){ return expData().vals[tab]; }
function expSave(){ if(!S.db) return; S.db.doc('exp/actual').set(expData()).then(()=>setStatus('Guardado')).catch(onWriteError); }
function expSet(tab,k,c,v){ const V=expVals(tab); (V[k] ||= {})[c]=num(v); expSave(); }
function expClear(){ EXPD=expNorm({cols:expData().cols}); expSave(); }
function expAdd(tab,name){ name=String(name||'').trim(); const cols=expCols(tab);
  if(!name){ showBanner('Escribe el nombre de la columna.'); return false; }
  if(cols.includes(name)){ showBanner('Ya existe una columna con ese nombre.'); return false; }
  cols.push(name); expSave(); return true; }
function expRen(tab,i,name){ name=String(name||'').trim(); const cols=expCols(tab), old=cols[i];
  if(old===undefined||name===old) return;
  if(!name||cols.includes(name)){ showBanner(name?'Ya existe una columna con ese nombre.':'El nombre no puede quedar vacío.'); return; }
  cols[i]=name; const V=expVals(tab); for(const k of Object.keys(V)){ if(old in V[k]){ V[k][name]=V[k][old]; delete V[k][old]; } }
  expSave(); }
function expDel(tab,i){ const cols=expCols(tab); if(cols.length<=1){ showBanner('Debe quedar al menos una columna.'); return; }
  const [old]=cols.splice(i,1); const V=expVals(tab); for(const k of Object.keys(V)) delete V[k][old]; expSave(); }
function expSum(tab,k){ const D=expVals(tab); return expCols(tab).reduce((a,c)=>a+num((D[k]||{})[c]),0); }
/* Solo lo ganado (celdas positivas): alimenta la Experiencia ganada histórica, que nunca baja al descontar o gastar */
function expGan(tab,k){ const D=expVals(tab); return expCols(tab).reduce((a,c)=>a+Math.max(0,num((D[k]||{})[c])),0); }
function expTrainers(){ const out=[]; Object.keys(S.players||{}).forEach(u=>{ if(!enMesa(u)) return; poolOf('jug',u).forEach(x=>{ if(x.f.tipo==='E'&&enMesaOn(x)) out.push(x); }); }); return out; }
function expTeam(x){ return poolOf('jug',x.uid).filter(p=>p.f.tipo==='P'&&p.f.entrenador===x.id); }
function toolExp(){
  if(!isMaster()) return '<div class="card"><p class="note">Solo el Master.</p></div>';
  const tab=EXP_TAB, cols=expCols(tab), D=expVals(tab);
  const cellIn=k=>cols.map(c=>`<td><input type="number" class="expin" data-expkey="${esc(k)}" data-expcol="${esc(c)}" value="${num((D[k]||{})[c])}"></td>`).join('');
  const body=expTrainers().map(x=>{ const k=refKey(x), team=expTeam(x), open=EXP_OPEN.has(k);
    const tr=`<tr class="exp-tr"><th><button class="btn sm" data-expopen="${esc(k)}" aria-expanded="${open}">${open?'▾':'▸'} ${esc(charName(x.f))}${team.length?` (${team.length})`:''}</button></th>${tab==='exp'?cellIn(k):`<td colspan="${cols.length}" class="note">Solo Pokémon: despliega el equipo</td>`}<td class="exp-sub"><b>${tab==='exp'?expSum(tab,k):'—'}</b></td></tr>`;
    const ps=open?team.map(p=>{ const pk=refKey(p); return `<tr class="exp-pk"><th>↳ ${esc(charName(p.f))}</th>${cellIn(pk)}<td class="exp-sub">${expSum(tab,pk)}</td></tr>`; }).join(''):'';
    return tr+ps; }).join('');
  return `<div class="card" id="expRoot"><h2>Experiencia</h2>
    <div class="row" style="gap:6px;margin-bottom:8px"><button class="btn${tab==='exp'?' pri':''}" data-exptab="exp" aria-pressed="${tab==='exp'}">Experiencia</button><button class="btn${tab==='vin'?' pri':''}" data-exptab="vin" aria-pressed="${tab==='vin'}">Exp. Vínculo</button></div>
    <div class="tw"><table class="mtable"><thead><tr><th>Personaje</th>${cols.map((c,i)=>`<th><input class="expname" data-expren="${i}" value="${esc(c)}" aria-label="Nombre de la columna" title="Cambia el nombre y sale del campo para guardar"><button class="btn sm" data-expdel="${i}" title="Quitar esta columna" aria-label="Quitar la columna ${esc(c)}">×</button></th>`).join('')}<th>Subtotal</th></tr></thead><tbody>${body||'<tr><td colspan="99" class="note">No hay personajes En Mesa.</td></tr>'}</tbody></table></div>
    <div class="row" style="gap:8px;margin-top:10px;justify-content:flex-end;flex-wrap:wrap"><input id="expNewCol" placeholder="Nombre de la nueva columna" aria-label="Nombre de la nueva columna"><button class="btn sm" data-expact="addcol">+ Columna</button><button class="btn" data-expact="reset">Resetear</button><button class="btn pri" data-expact="apply">Aplicar</button></div>
    <p class="note">Las dos tablas se conservan al cambiar entre ellas. Aplicar suma los subtotales a cada personaje (Experiencia a Entrenadores y Pokémon; Exp. Vínculo solo a Pokémon) y guarda un registro en la Bitácora. La Experiencia ganada histórica del Entrenador solo suma los valores positivos: los descuentos no la bajan. Resetear limpia las dos tablas.</p></div>`; }
function expDetalle(tab,k){ const D=expVals(tab); const parts=expCols(tab).filter(c=>num((D[k]||{})[c])!==0).map(c=>`${c} ${sg(num((D[k]||{})[c]))}`); if(!parts.length) return '—'; return `${parts.join(' + ')} = ${sg(expSum(tab,k))}`; }
function expApply(){ const det=(t,k)=>expDetalle(t,k).replace(/ = \S+$/,''); const bloques=[], hoy=new Date().toISOString().slice(0,10); let n=0;
  /* texto de la Bitácora: 👤 Entrenador con su total, 🔰 Pokémon sangrado (3 espacios) con su total y detalle debajo */
  for(const x of expTrainers()){ const se=expSum('exp',refKey(x)), gan=expGan('exp',refKey(x)); const equipo=[]; const team=expTeam(x); let hist=null;
    if(se||gan){ const f2=structuredClone(x.f); f2.exp=num(f2.exp)+se; f2.expHist=num(f2.expHist)+gan; hist=f2.expHist; saveFicha(x,f2); n++; }
    team.forEach((p,i)=>{ const pk=refKey(p), sE=expSum('exp',pk), sV=expSum('vin',pk); if(!sE&&!sV) return;
      const f3=structuredClone(p.f); if(sE) f3.exp=num(f3.exp)+sE; if(sV){ syncVinc(f3); f3.expVinc=num(f3.expVinc)+sV; syncVinc(f3); }
      saveFicha(p,f3); n++;
      const tot=[sE?`${sg(sE)} EXP`:'',sV?`${sg(sV)} Vínculo`:''].filter(Boolean).join(' ; ');
      equipo.push(`   🔰 ${i+1}. ${charName(p.f)}: ${tot}`,`   Experiencia: ${det('exp',pk)}`,`   Vínculo: ${det('vin',pk)}`); });
    if(!se&&!gan&&!equipo.length) continue;
    const cab=se||gan?`👤 ${charName(x.f)}: ${sg(se)} EXP`:`👤 ${charName(x.f)}:`;
    bloques.push([cab,...(se||gan?[`Experiencia: ${det('exp',refKey(x))}`,`Experiencia ganada histórica: ${hist}`]:[]),...equipo].join('\n')); }
  if(!n){ setStatus('No hay subtotales para aplicar'); return; }
  createDoc('bit',{autor:S.uid,vis:'todos',titulo:`Experiencia · ${hoy}`,clase:'Experiencia',fecha:hoy,texto:bloques.join('\n\n'),creado:new Date().toISOString()});
  expClear(); render(); }
function renderTool(){
  return ({mov:toolMov,hab:toolHab,pre:toolPre,ras:toolRas,dex:toolDex,gen:toolGen,genE:toolGenE,dados:toolDados,exp:isMaster()?toolExp:toolDex,bloq:isMaster()?toolBloq:toolDex,kits:isMaster()?toolKits:toolDex}[S.tool]||toolDex)();
}
/* Bloquear Fichas (solo Master): una ficha fijada no deja cambiar Habilidad, Atributos (salvo el bonus), Talentos ni Méritos y Defectos */
const LOCK_SVG=on=>on?'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>'
  :'<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/></svg>';
const isLocked=f=>!!(f&&f.bloq);
const LOCK_RX=/^(habilidad|nat$|attr\.[A-Z]{3}\.r|tal\.|meritos\.|defectos\.|rasgoOp\.|moves\.)/;
/* Mochila, Vínculo y Experiencia: con la ficha fijada se bloquean solo para jugadores, nunca para los Masters */
const LOCK_JUG_RX=/^(mochila\.\d+\.(peso|precio|efecto))$/;
const lockJug=f=>isLocked(f)&&!isMaster();
function lockBtn(x){ const on=isLocked(x.f); return `<button class="lockbtn${on?' on':''}" data-lock="${esc(refKey(x))}" aria-pressed="${on}" title="${on?'Desbloquear':'Fijar'} la ficha de ${esc(charName(x.f))}" aria-label="${on?'Desbloquear':'Fijar'} la ficha de ${esc(charName(x.f))}">${LOCK_SVG(on)}</button>`; }
function toolBloq(){
  const row=(x,sub)=>`<div class="lkrow${sub?' sub':''}${isLocked(x.f)?' on':''}"><span class="n">${esc(charName(x.f))}</span><span class="note">${x.f.tipo==='E'?'Entrenador':'Pokémon'}${x.f.lugar==='caja'?' · caja':''}</span>${lockBtn(x)}</div>`;
  let h=`<div class="card"><h2>Bloquear Fichas</h2><p class="note">Una ficha fijada ya no deja cambiar su <b>Habilidad</b>, sus <b>Atributos</b> (el bonus sí), sus <b>Talentos</b>, sus <b>Movimientos</b> ni sus <b>Méritos y Defectos</b>, y su <b>Mochila</b> solo deja usar (bajar la cantidad), equipar o quitar objetos: lo nuevo se compra en la Tienda. Vale para todos, Masters incluidos: para editarla, desbloquéala aquí.</p></div>`;
  const uids=Object.keys(S.players).sort((a,b)=>String(S.players[a].alias).localeCompare(String(S.players[b].alias)));
  for(const u of uids){ const pool=poolOf('jug',u); if(!pool.length) continue;
    const tr=pool.filter(x=>x.f.tipo==='E'); const ids=new Set(tr.map(t=>t.id)); const loose=pool.filter(x=>x.f.tipo==='P'&&!ids.has(x.f.entrenador));
    const all=pool.every(x=>isLocked(x.f));
    h+=`<div class="card"><h2><span>${esc(S.players[u].alias||'Jugador')}</span><button class="btn sm" data-lockall="${esc(u)}" data-v="${all?0:1}">${all?'Desbloquear todas':'Fijar todas'}</button></h2>`;
    for(const t of tr){ h+=`<div class="lkgrp">${row(t,false)}${teamOf(t).map(p=>row(p,true)).join('')}</div>`; }
    if(loose.length) h+=`<div class="lkgrp"><div class="note" style="margin:4px 0">Pokémon sueltos</div>${loose.map(p=>row(p,true)).join('')}</div>`;
    h+=`</div>`; }
  return h;
}
/* ---------- Kits de Recompensas (solo Master): paquetes de ₽ y objetos que se regalan a las Mochilas sin costo ---------- */
S.kits=null; /* {lista:[{id,nombre,dinero,items:[{obj,cant,peso,precio,efecto}]}]}; null = aún no se guarda nada */
function kitItem(nombre,cant){ const r=(D.pre||[]).find(x=>String(x[4]).trim()===nombre); return {obj:nombre,cant,peso:r&&typeof r[10]==='number'?r[10]:0,precio:r&&typeof r[5]==='number'?r[5]:0,efecto:r&&r[9]&&r[9]!=='-'?String(r[9]):''}; }
const KIT_BASICO=[['Mochila Básica',1],['Saco de dormir',1],['Toldo ligero',1],['Ración de viaje (5 días)',1],['Ración de campo (día)',2],['Ración Pokémon de campo (día)',14],['Baya Frambu',1],['Baya Monli',1],['Baya Rautan',1],['Baya Aostan',1],['Baya Mais',1],['Cantimplora',1],['Pastillas potabilizadoras (10)',2],['Linterna',1],
  ['Jabón corporal 120 g',1],['Cepillo de dientes',1],['Pasta dental 100 ml',1],['Toalla de manos',1],['Papel higiénico (4)',1],['Repelente de insectos',1],['Cepillo de pelaje Pokémon',1],['Jabón Pokémon',1],['Vendas limpias',1],['Desinfectante',1],['Poké Ball',10],['Poción',2]];
function kitsData(){ return S.kits&&Array.isArray(S.kits.lista)&&S.kits.lista.length?S.kits:{lista:[{id:'kit-basico',nombre:'Kit Básico',dinero:0,items:KIT_BASICO.map(([n,c])=>kitItem(n,c))}]}; }
function saveKits(k){ S.kits=k; queueSave('config/kits',structuredClone(k),400); }
function kitSel(k){ k=k||kitsData(); return k.lista.find(x=>x.id===T.kit)||k.lista[0]; }
function toolKits(){
  const K=kitsData(), k=kitSel(K); const ro=!S.canWrite; const dis=ro?'disabled':'';
  mkDL('dl-pre',[...preNombres().keys()]);
  const items=k.items||[]; const val=items.reduce((a,it)=>a+num(it.precio)*num(it.cant),0), kg=Math.round(items.reduce((a,it)=>a+num(it.peso)*num(it.cant),0)*100)/100;
  let h=`<div class="card"><h2>Kits de Recompensas</h2><p class="note">Arma paquetes de Pokedólares y objetos para asignarlos a los Entrenadores: se suman a su Mochila sin costo, aunque la ficha esté fijada.</p>
    <div class="row" style="margin-top:8px">${K.lista.map(x=>`<button class="btn sm ${x.id===k.id?'pri':''}" data-act="kitSel" data-id="${esc(x.id)}" aria-pressed="${x.id===k.id}">${esc(x.nombre||'Kit sin nombre')}</button>`).join('')}${ro?'':'<button class="btn sm" data-act="kitNew">+ Nuevo kit</button>'}</div></div>`;
  h+=`<div class="card"><h2><span>${esc(k.nombre||'Kit sin nombre')}</span>${ro?'':'<button class="btn sm pri" data-act="kitAsignar">Asignar Kit</button>'}<span class="pill">Valor ${val.toLocaleString('es-CL')} ₽ · ${String(kg).replace('.',',')} kg</span></h2>
    <div class="grid g2"><label class="f">Nombre del kit<input data-kit="nombre" value="${esc(k.nombre)}" ${dis}></label>
    <label class="f">Pokédólares ₽<span class="money"><input type="number" step="1" data-kit="dinero" value="${num(k.dinero)}" ${dis} title="Positivo: se suma al Entrenador. Negativo: se le resta." aria-label="Pokédólares que entrega el kit"><i aria-hidden="true">₽</i></span></label></div>
    <p class="note" style="margin:6px 0 10px">Pokédólares: 0 o más se suman al Entrenador; un número negativo se le resta (sin bajar de 0).</p>
    <div class="tw"><table class="moch"><thead><tr><th>Objeto</th><th>Cant.</th><th>Peso (kg)</th><th>Precio (₽)</th><th>Efecto</th>${ro?'':'<th></th>'}</tr></thead><tbody>`;
  items.forEach((it,i)=>{ h+=`<tr><td style="min-width:150px"><input data-kiti="${i}.obj" list="dl-pre" value="${esc(it.obj)}" placeholder="Escribe un objeto" ${dis} aria-label="Objeto"></td>
    <td style="width:70px"><input type="number" min="1" data-kiti="${i}.cant" value="${num(it.cant)}" ${dis} aria-label="Cantidad"></td>
    <td style="width:80px"><input type="number" min="0" step="0.1" data-kiti="${i}.peso" value="${num(it.peso)}" ${dis} aria-label="Peso en kg"></td>
    <td style="width:110px"><span class="money"><input type="number" min="0" data-kiti="${i}.precio" value="${num(it.precio)}" ${dis} aria-label="Precio unitario en Pokepesos"><i aria-hidden="true">₽</i></span></td>
    <td style="min-width:200px"><input data-kiti="${i}.efecto" value="${esc(it.efecto)}" ${dis} aria-label="Efecto"></td>${ro?'':`<td style="white-space:nowrap"><button class="btn sm" data-act="kitUpItem" data-i="${i}" aria-label="Subir objeto" title="Subir"${i?'':' disabled'}>▲</button> <button class="btn sm" data-act="kitDnItem" data-i="${i}" aria-label="Bajar objeto" title="Bajar"${i<items.length-1?'':' disabled'}>▼</button> <button class="btn sm" data-act="kitRmItem" data-i="${i}" aria-label="Quitar objeto">✕</button></td>`}</tr>`; });
  if(!items.length) h+=`<tr><td colspan="6" class="note">El kit no tiene objetos.</td></tr>`;
  h+=`</tbody></table></div>${ro?'':`<div class="row" style="margin-top:8px"><button class="btn sm" data-act="kitAddItem">+ Objeto</button><span class="note">Al escribir un objeto de la Tienda se llenan solos el peso, el precio y el efecto.</span><span style="margin-left:auto"></span>${T.kitDel?`<span class="note">¿Eliminar «${esc(k.nombre)}»?</span><button class="btn sm danger" data-act="kitDelYes">Sí, eliminar</button><button class="btn sm" data-act="kitDelNo">Cancelar</button>`:`<button class="btn sm danger" data-act="kitDel">Eliminar kit</button>`}</div>`}</div>`;
  return h;
}
function regalarKit(){ if(!isMaster()||!S.canWrite) return; const k=kitSel(); if(!k) return; const its=(k.items||[]).filter(it=>String(it.obj||'').trim()&&num(it.cant)>0); const din=Math.round(num(k.dinero)); const nombres=[];
  for(const key of T.kitTo){ const x=refByKey(key); if(!x||x.f.tipo!=='E') continue; const f=structuredClone(x.f);
    if(din) f.dinero=Math.max(0,num(f.dinero)+din);
    if(its.length) for(const it of its) guardarEnMochila(f,{obj:String(it.obj).trim(),cant:num(it.cant),peso:num(it.peso),precio:num(it.precio),efecto:it.efecto||''});
    saveFicha({src:x.src,uid:x.uid,id:x.id},f); nombres.push(charName(f));
    logRoll(charName(f),`Kit asignado por el Master: ${k.nombre||'Kit'}${din?` · ${din>0?'+':'−'}${Math.abs(din).toLocaleString('es-CL')} ₽`:''}${its.length?` · ${its.length} objeto${its.length===1?'':'s'}`:''}`,null); }
  if(nombres.length) showBanner(`Asignaste «${k.nombre||'Kit'}» a ${nombres.join(', ')}.`); T.kitTo=new Set(); renderSheet(); }
function kitField(el){ if(!isMaster()||!S.canWrite) return; const K=structuredClone(kitsData()); const k=K.lista.find(x=>x.id===kitSel(K).id);
  if(el.dataset.kit==='nombre') k.nombre=el.value.trim()||'Kit sin nombre';
  else if(el.dataset.kit==='dinero') k.dinero=Math.round(num(el.value));
  else if(el.dataset.kiti){ const [i,c]=el.dataset.kiti.split('.'); const it=k.items[num(i)]; if(!it) return;
    if(c==='obj'){ const r=preDe(el.value); it.obj=r?String(r[4]).trim():el.value.trim(); if(r){ it.peso=typeof r[10]==='number'?r[10]:0; it.precio=typeof r[5]==='number'?r[5]:0; it.efecto=r[9]&&r[9]!=='-'?String(r[9]):''; } }
    else if(c==='efecto') it.efecto=el.value; else it[c]=c==='cant'?Math.max(1,num(el.value)||1):Math.max(0,num(el.value)); }
  saveKits(K); renderSheet(); }
function kitAct(act,a){ if(!isMaster()||!S.canWrite) return false; const K=structuredClone(kitsData()); const k=K.lista.find(x=>x.id===kitSel(K).id);
  if(act==='kitSel'){ T.kit=a.dataset.id; T.kitDel=false; renderSheet(); return true; }
  if(act==='kitNew'){ const id='kit-'+newId(); K.lista.push({id,nombre:`Kit ${K.lista.length+1}`,dinero:0,items:[]}); T.kit=id; T.kitDel=false; saveKits(K); renderSheet(); return true; }
  if(act==='kitAddItem'){ (k.items ||= []).push({obj:'',cant:1,peso:0,precio:0,efecto:''}); saveKits(K); renderSheet(); return true; }
  if(act==='kitUpItem'||act==='kitDnItem'){ const i=num(a.dataset.i), j=i+(act==='kitUpItem'?-1:1); if(k.items&&k.items[i]&&k.items[j]){ [k.items[i],k.items[j]]=[k.items[j],k.items[i]]; saveKits(K); renderSheet(); } return true; }
  if(act==='kitRmItem'){ k.items.splice(num(a.dataset.i),1); saveKits(K); renderSheet(); return true; }
  if(act==='kitDel'){ T.kitDel=true; renderSheet(); return true; }
  if(act==='kitDelNo'){ T.kitDel=false; renderSheet(); return true; }
  if(act==='kitDelYes'){ K.lista=K.lista.filter(x=>x.id!==k.id); T.kitDel=false; T.kit=''; if(!K.lista.length) K.lista.push({id:'kit-'+newId(),nombre:'Kit 1',dinero:0,items:[]}); saveKits(K); renderSheet(); return true; }
  if(act==='kitGive'){ regalarKit(); return true; }
  if(act==='kitAsignar'){ abrirKitAsignar(); return true; }
  return false; }
function setLock(x,on){ if(!isMaster()||!S.canWrite||!x) return; if(isLocked(x.f)===on) return; const nf=structuredClone(x.f); if(on) nf.bloq=true; else delete nf.bloq; saveFicha(x,nf); }
function toolDano(){
  const refs=visibleRefs().filter(r=>r.f.tipo==='E'||dexById.get(r.f.especie));
  const atk=refByKey(T.atk);
  let h=`<div class="card"><h2>Calculadora de daño</h2><div class="grid g3">
    <label class="f">Atacante<select id="t-atk"><option value="">Elige una ficha</option>${refs.map(r=>`<option value="${esc(refKey(r))}"${refKey(r)===T.atk?' selected':''}>${esc(refName(r))}</option>`).join('')}</select></label>`;
  let mi=null, c=null;
  if(atk){ c=calc(atk.f); const mvs=(atk.f.moves||[]).filter(Boolean);
    h+=`<label class="f">Movimiento<select id="t-mv"><option value="">Elige</option>${mvs.map(id=>`<option value="${id}"${id===T.mv?' selected':''}>${esc(atkById.get(id)?.[1]||id)}</option>`).join('')}</select></label>`;
    mi=moveInfo(atk.f,T.mv,c);
  } else h+=`<div></div>`;
  h+=`<label class="f">CD extra (habilidades, climas…)<input type="number" id="t-ex" value="${T.ex}"></label></div>`;
  if(mi) h+=`<p class="note" style="margin-top:8px">${chip(mi.tipo)} ${esc(mi.m[3])} · Base ${esc(mi.m[7])} · Precisión ${mi.prec}% · IC ${pct(c.crit)}${typeof mi.m[12]==='number'?' · Rango Extra '+pct(mi.m[12]):''} · ${esc(mi.m[11])}</p>`;
  h+=`</div><div class="card"><h2>Rivales <button class="btn sm" id="t-addriv">+ Rival</button></h2><div class="tw"><table><thead><tr><th>Rival</th><th>Tipo 1</th><th>Tipo 2</th><th>VIT</th><th>SAB</th><th>Efectividad</th><th>Daño</th><th></th></tr></thead><tbody>`;
  T.riv.forEach((r,i)=>{
    const rr=refByKey(r.k); let t1=r.t1,t2=r.t2,vit=r.vit,sab=r.sab;
    if(rr){ const cc=calc(rr.f); [t1,t2]=[cc.tipos[0]||'',cc.tipos[1]||'']; vit=cc.A.VIT; sab=cc.A.SAB; }
    let eff='—', dmg='—';
    if(mi && (t1||t2||r.k||vit||sab)){
      const e=effectiveness(mi.tipo,[t1,t2].filter(Boolean),mi.m[0],undefined,CD_POR_TIPO);
      const isNum=typeof mi.m[7]==='number'&&mi.m[7]>0;
      if(e.immune){ eff='<span class="ko">Inmune</span>'; dmg='0'; }
      else { eff = e.steps>0?`<span class="ok">Súper eficaz +${e.steps}</span>`:e.steps<0?`<span class="wa">Poco eficaz ${e.steps}</span>`:'Normal';
        if(isNum){ const idx=clamp(mi.m[7]+mi.stab+e.steps+num(T.ex),1,24); const def=mi.m[3]==='Fisico'?vit:mi.m[3]==='Especial'?sab:0; dmg=`<b>${dice(idx)}</b> + ${mi.atr} ${mi.ak}${def?' − '+def+(mi.m[3]==='Fisico'?' VIT':' SAB'):''}`; }
        else dmg='Sin dado'; }
    }
    h+=`<tr><td><select data-riv="${i}.k"><option value="">Manual</option>${refs.map(x=>`<option value="${esc(refKey(x))}"${refKey(x)===r.k?' selected':''}>${esc(refName(x))}</option>`).join('')}</select></td>
      <td><select data-riv="${i}.t1" ${rr?'disabled':''}>${opts(D.types,t1,'—')}</select></td><td><select data-riv="${i}.t2" ${rr?'disabled':''}>${opts(D.types,t2,'—')}</select></td>
      <td style="width:70px"><input type="number" data-riv="${i}.vit" value="${vit}" ${rr?'disabled':''}></td><td style="width:70px"><input type="number" data-riv="${i}.sab" value="${sab}" ${rr?'disabled':''}></td>
      <td>${eff}</td><td>${dmg}</td><td><button class="btn sm" data-rmriv="${i}" aria-label="Quitar rival ${i+1}">✕</button></td></tr>`; });
  if(!T.riv.length) h+=`<tr><td colspan="8" class="note">Sin rivales. Agrega uno con «+ Rival».</td></tr>`;
  h+=`</tbody></table></div><p class="note">Cada +1 o −1 de la tabla de tipos sube o baja un paso de Daño; con dos tipos se suman. Defensa: VIT contra Físico, SAB contra Especial. El crítico duplica el daño.</p></div>`;
  if(mi) h+=`<div class="card"><h2>Tirada</h2><div class="row"><button class="btn pri" id="t-roll">Tirar Precisión y daño</button><span class="note">Una tirada de Precisión y el daño contra cada rival · queda en el historial de la mesa</span></div>${T.roll?rollHTML(T.roll):''}</div>`;
  return h;
}
function rollDice(expr){ const m=/^(\d+)d(\d+)$/.exec(expr); if(!m) return {t:0,r:[]}; const r=[]; for(let i=0;i<+m[1];i++) r.push(d(+m[2])); return {t:r.reduce((a,b)=>a+b,0),r}; }
function doRoll(){
  const atk=refByKey(T.atk); if(!atk) return; const c=calc(atk.f); const mi=moveInfo(atk.f,T.mv,c); if(!mi) return;
  const d100=d(100);
  const hit=d100<=mi.prec && d100!==100; const crit=hit && d100<=Math.round(c.crit*100);
  const re=typeof mi.m[12]==='number' && hit && d100<=Math.round(mi.m[12]*100);
  const res=[];
  T.riv.forEach((r,i)=>{ const rr=refByKey(r.k); let types=[r.t1,r.t2].filter(Boolean), vit=r.vit, sab=r.sab;
    if(rr){ const cc=calc(rr.f); types=cc.tipos; vit=cc.A.VIT; sab=cc.A.SAB; }
    const e=effectiveness(mi.tipo,types,mi.m[0],undefined,CD_POR_TIPO); const name=rr?charName(rr.f):`Rival ${i+1}`;
    if(!hit) return;
    if(e.immune){ res.push({name,dmg:0,det:'Inmune'}); return; }
    if(!(typeof mi.m[7]==='number' && mi.m[7]>0)) return;
    const idx=clamp(mi.m[7]+mi.stab+e.steps+num(T.ex),1,24); const dd=dice(idx); const rl=rollDice(dd);
    const def=mi.m[3]==='Fisico'?vit:mi.m[3]==='Especial'?sab:0;
    let v=Math.max(0,rl.t+mi.atr-def); if(crit) v*=2;
    res.push({name,dmg:v,det:`${dd} [${rl.r.join(', ')}] + ${mi.atr} ${mi.ak}${def?' − '+def:''}${crit?' × 2 (crítico)':''}`}); });
  T.roll={d100,prec:mi.prec,hit,crit,re,res};
  logRoll(charName(atk.f),`${mi.m[1]}: d100 [${d100}] vs ${mi.prec}% · ${hit?(crit?'crítico':'conecta'):'falla'}${res.length?' · '+res.map(x=>`${x.name} ${x.dmg}`).join(' · '):''}`,res.length===1?res[0].dmg:d100);
}
function rollHTML(r){
  const tags=[]; if(r.d100===1) tags.push('<span class="ok">01 natural: +1 al Bono de Evasión</span>');
  if(r.d100===100) tags.push('<span class="ko">100: fallo crítico, −1 al Bono de Evasión</span>');
  return `<div class="res" style="margin-top:10px"><div class="r"><div><div class="note">Precisión (d100 ≤ ${r.prec})</div><div class="big ${r.hit?'ok':'ko'}">${r.d100}</div></div><div style="text-align:right">${r.hit?(r.crit?'<b class="ok">Crítico</b>':'<b>Conecta</b>'):'<b class="ko">Falla</b>'}${r.re?'<br><span class="ok">Rango Extra activado</span>':''}</div>
  ${tags.length?`<div style="grid-column:1/-1">${tags.join('<br>')}</div>`:''}</div>
  ${(r.res||[]).map(x=>`<div class="r"><div><div class="note">Daño a ${esc(x.name)}</div><div class="big">${x.dmg}</div></div><div class="note" style="text-align:right">${esc(x.det)}</div></div>`).join('')}
  <p class="note">El rival aún puede esquivar o colisionar: para evitar un crítico, su tirada de Esquiva debe ser menor o igual a ${r.d100}.</p></div>`;
}
function iniList(){
  const refs=visibleRefs().filter(r=>r.f.tipo==='E'||(dexById.get(r.f.especie)&&r.f.lugar!=='caja'));
  const sel=refs.filter(r=>T.ini.has(refKey(r))).map(r=>({r,c:calc(r.f),k:refKey(r)}));
  sel.sort((a,b)=>b.c.ini-a.c.ini || (T.tie[b.k]||0)-(T.tie[a.k]||0));
  return {refs,sel};
}
function toolIni(){
  const {refs,sel}=iniList();
  const tied=sel.filter(x=>sel.some(y=>y!==x&&y.c.ini===x.c.ini));
  let h=`<div class="card"><h2>Orden de iniciativa ${tied.length?'<button class="btn sm pri" id="t-tie">Desempatar con 1d20</button>':''}</h2>${sel.length?`<div class="res">${sel.map((x,i)=>{const tie=tied.includes(x);return `<div class="r"><div><b>${i+1}. ${esc(refName(x.r))}</b><div class="note">Vel ${x.c.vel} ft · DES ${x.c.A.DES} · SAB ${x.c.A.SAB}${x.c.talB?' · Talento +'+x.c.talB:''}</div></div><div class="big">${x.c.ini}${tie?` <span class="pill">${T.tie[x.k]?'d20: '+T.tie[x.k]:'empate'}</span>`:''}</div></div>`}).join('')}</div>`:'<p class="note">Marca quiénes participan en el combate.</p>'}
    <p class="note">Iniciativa = Velocidad ÷ 5 + DES + SAB (los Entrenadores pueden sumar un Talento). Los empates se definen con 1d20; vuelve a desempatar si sale otro empate. Se recalcula al final de la ronda si algo cambió.</p></div>
    <div class="card"><h2>Participantes</h2>${iniGroups(refs)}</div>`;
  return h;
}
function iniGroups(refs){
  const set=new Set(refs.map(refKey));
  const cb=x=>set.has(refKey(x))?`<label class="row" style="gap:6px"><input type="checkbox" data-ini="${esc(refKey(x))}" ${T.ini.has(refKey(x))?'checked':''}> ${esc(charName(x.f))}${x.f.tipo==='E'?' <span class="pill">Entrenador</span>':''}</label>`:'';
  const block=pool=>{ const tr=pool.filter(x=>x.f.tipo==='E'); const ids=new Set(tr.map(t=>t.id)); let h='';
    tr.forEach(t=>{ h+=`<div class="inig">${cb(t)}<div style="padding-left:20px">${teamOf(t).map(cb).join('')}</div></div>`; });
    const loose=pool.filter(x=>x.f.tipo==='P'&&!ids.has(x.f.entrenador)).map(cb).join(''); if(loose) h+=`<div class="inig"><div class="note">Sueltos</div>${loose}</div>`; return h; };
  let h='';
  Object.keys(S.players).forEach(u=>{ const b=block(poolOf('jug',u)); if(b) h+=`<div class="grp"><h3>${esc(S.players[u].alias||'Jugador')}</h3><div class="inigrid">${b}</div></div>`; });
  if(isMaster()){ const pool=poolOf('master',null); const folders={}; pool.forEach(x=>{ if(x.f.tipo==='P'&&x.f.entrenador&&pool.some(t=>t.id===x.f.entrenador)) return; (folders[(x.f.cat==='salvaje'?'Salvajes · ':'NPC · ')+(x.f.carpeta||'Sin carpeta')] ||= []).push(x); });
    Object.keys(folders).sort().forEach(k=>{ const sel=folders[k]; const all=pool.filter(x=>sel.includes(x)||sel.some(t=>t.id===x.f.entrenador)); const b=block(all); if(b) h+=`<div class="grp"><h3>Master · ${esc(k)}</h3><div class="inigrid">${b}</div></div>`; }); }
  return h||'<p class="note">No hay fichas todavía.</p>';
}
function doTie(){
  const {sel}=iniList(); const tied=sel.filter(x=>sel.some(y=>y!==x&&y.c.ini===x.c.ini));
  const parts=[]; tied.forEach(x=>{ T.tie[x.k]=d(20); parts.push(`${charName(x.r.f)} ${T.tie[x.k]}`); });
  if(parts.length) logRoll('Iniciativa','Desempate 1d20: '+parts.join(' · '),null);
}
const MCOLS=[['Movimiento',1],['Tipo',2],['Clase',3],['Nivel',5],['Prec',6],['Prioridad',8],['Base',7],['Atrib.',4],['Distancia',10],['R.E.',12],['Concurso',14],['Precio MT',16]];
const uniq=(i)=>[...new Set(D.atk.map(a=>a[i]).filter(x=>x&&x!=='-'))].sort();
const CATS=[...new Set(D.atk.flatMap(a=>String(a[13]||'').split(/[,;]\s*/)).map(s=>s.trim()).filter(x=>x&&x!=='-'))].sort();
function toolMov(){
  const fl=T.fl; const q=T.q.toLowerCase();
  const res=D.atk.filter(a=>vistaVe('mov',a[0])&&(!q||a[1].toLowerCase().includes(q)||String(a[11]).toLowerCase().includes(q))&&(!fl.niv||a[5]===fl.niv)&&(!fl.tipo||a[2]===fl.tipo)&&(!fl.clase||a[3]===fl.clase)&&(!fl.atr||a[4]===fl.atr)&&(!fl.cat||String(a[13]).includes(fl.cat))&&(!fl.con||a[14]===fl.con)&&(!fl.dist||a[10]===fl.dist));
  const sel=(k,lbl,list)=>`<label class="f">${lbl}<select data-fl="${k}">${opts(list,fl[k],'Todos')}</select></label>`;
  let h=`<div class="card"><h2>Buscador de movimientos</h2><div class="grid g4">
    <label class="f">Nombre o efecto<input id="mq" value="${esc(T.q)}" placeholder="p. ej. Quemado"></label>
    ${sel('niv','Nivel',RANGOS)}${sel('tipo','Tipo',uniq(2))}${sel('clase','Clase',uniq(3))}${sel('atr','Atributo',uniq(4))}${sel('cat','Categoría',CATS)}${sel('con','Concurso',uniq(14))}${sel('dist','Distancia',uniq(10))}
    <div class="f" style="justify-content:end"><span class="pill">${res.length} movimientos</span></div></div>${(VLAST.mov=res.map(a=>a[0]),vistaBar('mov',VLAST.mov,'los movimientos'))}</div>
    <div class="card"><div class="tw"><table class="mtable"><thead><tr><th></th>${MCOLS.map(([lbl,i])=>{ const on=T.msort.col===i&&T.msort.dir; return `<th><button class="sortbtn" data-msort="${i}" aria-sort="${on?(T.msort.dir>0?'ascending':'descending'):'none'}">${lbl}<span class="arw">${on?(T.msort.dir>0?' ▲':' ▼'):''}</span></button></th>`; }).join('')}</tr></thead><tbody>`;
  if(T.msort.col!==''&&T.msort.dir){ const i=num(T.msort.col), dir=T.msort.dir; const key=a=>{ const v=i===5?ri(a[5]):a[i]; return v===''||v==='-'||v==null?null:v; };
    res.sort((x,y)=>{ const A=key(x),B=key(y);
      if(A===null||B===null){ if(A===null&&B===null) return x[1].localeCompare(y[1],'es'); return A===null?1:-1; }
      const an=typeof A==='number', bn=typeof B==='number'; let r;
      if(an&&bn) r=A-B; else if(an) r=-1; else if(bn) r=1; else r=String(A).localeCompare(String(B),'es',{sensitivity:'base',numeric:true}); return r*dir||x[1].localeCompare(y[1],'es'); }); }
  for(const a of res.slice(0,150)) h+=`<tr class="main"><td>${S.canWrite?`<button class="btn sm asig" data-asig-kind="mov" data-asig-id="${esc(a[0])}">Aprender</button>`:''}</td><td>${vistaBtn('mov',a[0])}<button class="linkbtn" data-movopen="${esc(a[0])}" aria-expanded="${T.mopen===a[0]}"><b>${esc(a[1])}</b></button></td><td>${chip(a[2])}</td><td>${claseChip(a[3])}</td><td>${rankChip(a[5])}</td><td class="num">${a[6]>0?'+':''}${esc(a[6])}</td><td class="num">${num(a[8])>0?'+':''}${num(a[8])}</td><td class="num">${esc(a[7])}${typeof a[7]==='number'&&a[7]>0?' <span class="note">'+dice(a[7])+'</span>':''}</td><td>${attrChip(short(a[4]))}</td><td>${esc(a[10])}</td><td class="num">${typeof a[12]==='number'?pct(a[12]):'—'}</td><td>${socialChip(a[14])}</td><td class="num">${typeof a[16]==='number'?a[16].toLocaleString('es-CL')+' ₽':'—'}</td></tr>${T.mopen===a[0]?`<tr class="fx"><td colspan="13">${fxCombate(a)}${fxConcurso(a[0])}</td></tr>`:''}`;
  h+=`</tbody></table></div>${res.length>150?'<p class="note">Se muestran los primeros 150. Afina los filtros para ver el resto.</p>':''}</div>`;
  return h;
}
/* Buscadores de Habilidades y de Méritos y Defectos: mismos filtros y orden por columna que Movimientos */
const listOpts=(rows,i)=>[...new Set(rows.map(r=>r[i]).filter(x=>x!==''&&x!=null&&x!=='-'))].sort((a,b)=>String(a).localeCompare(String(b),'es',{numeric:true}));
function sortRows(rows,st,nameIdx){ if(st.col===''||!st.dir) return rows; const i=num(st.col), dir=st.dir;
  return rows.sort((x,y)=>{ const A=x[i],B=y[i]; const an=typeof A==='number', bn=typeof B==='number'; let r;
    if(an&&bn) r=A-B; else r=String(A??'').localeCompare(String(B??''),'es',{sensitivity:'base',numeric:true}); return r*dir||String(x[nameIdx]).localeCompare(String(y[nameIdx]),'es'); }); }
const sortHead=(cols,st,attr)=>cols.map(([lbl,i])=>{ const on=String(st.col)===String(i)&&st.dir; return `<th><button class="sortbtn" data-${attr}="${i}" aria-sort="${on?(st.dir>0?'ascending':'descending'):'none'}">${lbl}<span class="arw">${on?(st.dir>0?' ▲':' ▼'):''}</span></button></th>`; }).join('');
const AP_HAB={'Ficha (automático)':'ap-auto','Combate (pasiva)':'ap-auto','Situacional':'ap-sit','Evento':'ap-comb','Regla especial':'ap-comb','Forma':'ap-crea','Narrativo':''};
// hab: 0 nombre,1 efecto RPG,2 grupo,3 aplicación,4 disparador,5 condición,6 efecto en ficha,7 especies
const HCOLS=[['Habilidad',0],['Grupo',2],['Aplicación',3],['Disparador',4],['Especies',7]];
function toolHab(){
  const fl=T.hfl, q=T.hq.toLowerCase();
  const res=sortRows(D.hab.filter(h=>vistaVe('hab',h[0])&&(!q||h[0].toLowerCase().includes(q)||String(h[1]).toLowerCase().includes(q))&&(!fl.g||h[2]===fl.g)&&(!fl.a||h[3]===fl.a)&&(!fl.d||h[4]===fl.d)),T.hsort,0);
  const sel=(k,lbl,i)=>`<label class="f">${lbl}<select data-hfl="${k}">${opts(listOpts(D.hab,i),fl[k],'Todos')}</select></label>`;
  let h=`<div class="card"><h2>Buscador de habilidades</h2><div class="grid g4">
    <label class="f">Nombre o efecto<input id="hq" value="${esc(T.hq)}" placeholder="p. ej. Llovizna"></label>
    ${sel('g','Grupo',2)}${sel('a','Aplicación',3)}${sel('d','Disparador',4)}
    <div class="f" style="justify-content:end"><span class="pill">${res.length} habilidades</span></div></div>${(VLAST.hab=res.map(r=>r[0]),vistaBar('hab',VLAST.hab,'las habilidades'))}</div>
    <div class="card"><div class="tw"><table class="mtable"><thead><tr>${sortHead(HCOLS,T.hsort,'hsort')}</tr></thead><tbody>`;
  for(const r of res.slice(0,150)) h+=`<tr class="main"><td>${vistaBtn('hab',r[0])}<b>${esc(r[0])}</b></td><td>${esc(r[2])}</td><td><span class="pill ${AP_HAB[r[3]]||''}">${esc(r[3])}</span></td><td>${esc(r[4]||'—')}${r[5]?` <span class="note">(${esc(r[5])})</span>`:''}</td><td class="num">${num(r[7])}</td></tr><tr class="fx"><td colspan="5">${esc(r[1])}${r[6]?` <span class="note">· En la ficha: ${esc(r[6])}</span>`:''}</td></tr>`;
  h+=`</tbody></table></div>${res.length>150?'<p class="note">Se muestran las primeras 150. Afina los filtros para ver el resto.</p>':''}</div>`;
  return h;
}
// precios: 0 Etapa,1 ID grupo,2 Grupo,3 ID ítem,4 Ítem,5 Precio,6 Rareza,7 Tipo de gasto,8 Acceso por Rango
const PCOLS=[['Ítem',4],['Precio',5],['Rareza',6],['Tipo de gasto',7],['Acceso por Rango',8]];
const RAREZAS=['Común','Poco común','Raro','Muy raro','Único'];

/* Comprar desde la Tienda: elige el Entrenador, suma el ítem a su Mochila y descuenta el precio */
function compradores(){ const l=[]; const add=(src,uid,lbl)=>poolOf(src,uid).filter(x=>x.f.tipo==='E').forEach(x=>l.push({k:`${src}|${uid||''}|${x.id}`,n:`${charName(x.f)}${lbl}`,f:x.f}));
  if(S.uid) add('jug',S.uid,''); if(isMaster()) add('master',null,' (Master)'); return l; }
function compraHTML(r,span){ const cs=compradores(); const sel=T.pbuyK&&cs.some(c=>c.k===T.pbuyK)?T.pbuyK:(cs[0]||{}).k; const c=cs.find(x=>x.k===sel); const n=Math.max(1,num(T.pbuyN)||1); const tot=r[5]*n;
  if(!cs.length) return `<tr class="fx"><td colspan="${span}"><span class="note">No tienes Entrenadores en esta mesa.</span> <button class="btn sm" data-act="buyNo">Cerrar</button></td></tr>`;
  const din=c?num(c.f.dinero):0; const falta=din<tot;
  return `<tr class="fx"><td colspan="${span}"><div class="row" style="gap:8px;align-items:end;flex-wrap:wrap"><label class="f" style="min-width:220px">Entrenador<select id="buyWho">${cs.map(x=>`<option value="${esc(x.k)}"${x.k===sel?' selected':''}>${esc(x.n)} · ${num(x.f.dinero).toLocaleString('es-CL')} ₽</option>`).join('')}</select></label>
    <label class="f" style="width:90px">Cantidad<input type="number" min="1" id="buyN" value="${n}"></label>
    <span class="pill">Total ${tot.toLocaleString('es-CL')}\u00a0₽${r[7]==='Servicio'?' · servicio, no va a la Mochila':''}</span>
    <button class="btn pri" data-act="buyYes" data-id="${esc(r[3])}"${falta?' disabled':''}>Confirmar</button><button class="btn" data-act="buyNo">Cancelar</button>
    ${falta?`<span class="note ko">No le alcanza: tiene ${din.toLocaleString('es-CL')} ₽.</span>`:''}</div></td></tr>`; }
/* Packs de la Tienda: en la Mochila se guardan como unidades (D.packs: ID del pack → [unidades, nombre de la unidad]).
   P. ej. «Ración de viaje (5 días)» → «Ración de campo (día)» × 5, con precio y peso por unidad. */
function preNombre(n){ const k=String(n||'').trim().toLowerCase(); return k?(D.pre||[]).find(r=>String(r[4]).trim().toLowerCase()===k)||null:null; }
function desempacar(o){ const r=preNombre(o.obj); const pk=r&&(D.packs||{})[r[3]]; if(!pk||typeof pk[0]==='string') return o; /* los packs de oficio (lista de ítems) se abren en guardarEnMochila */
  const [u,uni]=pk, ur=preNombre(uni), ef=ur&&ur[9]&&ur[9]!=='-'?ur[9]:o.efecto||'';
  return {...o, obj:uni, cant:num(o.cant)*u, peso:ur&&typeof ur[10]==='number'?ur[10]:Math.max(0.01,Math.round(num(o.peso)/u*100)/100), precio:ur&&typeof ur[5]==='number'?ur[5]:Math.round(num(o.precio)/u), efecto:ef}; }
/* Pack de oficio: D.packs[ID] = [ítem fijo, material, …] (nombres de la Tienda); cada uno entra por separado a la Mochila */
function packItems(n){ const r=preNombre(n), pk=r&&(D.packs||{})[r[3]]; return pk&&typeof pk[0]==='string'?pk:null; }
/* Separa n unidades de un pack que está en la fila i de la Mochila */
function abrirPack(f,i,n){ const it=(f.mochila||[])[i], its=it&&packItems(it.obj); if(!its) return; const nom=it.obj, q=num(it.cant)-n; if(q>0){ it.cant=q; eqTrim(it); } else f.mochila.splice(i,1);
  T.useI=null; guardarEnMochila(f,{obj:nom,cant:n}); showBanner(`${nom}${n>1?` ×${n}`:''}: ${its.length} ítems en la Mochila.`); }
function guardarEnMochila(f,o){ const its=packItems(o.obj);
  if(its){ for(const n of its) guardarEnMochila(f,kitItem(n,num(o.cant)||1)); return {...o,pack:its}; }
  o=desempacar(o); f.mochila ||= []; const k=String(o.obj).trim().toLowerCase(); const it=f.mochila.find(m=>String(m.obj).trim().toLowerCase()===k);
  if(it) it.cant=num(it.cant)+num(o.cant); else f.mochila.push({obj:String(o.obj).trim(),eq:'',cant:num(o.cant),peso:num(o.peso),precio:num(o.precio),efecto:o.efecto||''}); return o; }
function comprar(id){ const r=(D.pre||[]).find(x=>x[3]===id); const cs=compradores(); const k=T.pbuyK&&cs.some(c=>c.k===T.pbuyK)?T.pbuyK:(cs[0]||{}).k; if(!r||!k) return; const [src,uid,fid]=k.split('|');
  const x=poolOf(src,uid||null).find(y=>y.id===fid); if(!x) return; const n=Math.max(1,num(T.pbuyN)||1), tot=r[5]*n; const f=structuredClone(x.f);
  if(num(f.dinero)<tot){ showBanner(`No le alcanza: ${charName(f)} tiene ${num(f.dinero).toLocaleString('es-CL')} ₽.`); return; }
  f.dinero=num(f.dinero)-tot;
  let g=null; if(r[7]!=='Servicio') g=guardarEnMochila(f,{obj:r[4],cant:n,peso:typeof r[10]==='number'?r[10]:0,precio:r[5],efecto:r[9]&&r[9]!=='-'?r[9]:''});
  saveFicha({src,uid:uid||null,id:fid},f); logRoll(charName(f),`Compra: ${n} × ${r[4]} por ${tot.toLocaleString('es-CL')} ₽`,null);
  const t=mochilaTotals(f); showBanner(`${charName(f)} compró ${n} × ${r[4]} por ${tot.toLocaleString('es-CL')} ₽${g&&g.pack?` (${g.pack.length} ítems en la Mochila)`:g&&g.obj!==r[4]?` (${g.cant} × ${g.obj} en la Mochila)`:''}. Le quedan ${num(f.dinero).toLocaleString('es-CL')} ₽.${t.peso>t.cap?` Ojo: su Mochila pesa ${t.peso} kg y carga ${t.cap} kg.`:''}`);
  T.pbuy=''; T.pbuyN=1; renderSheet(); }
function toolPre(){
  const F=T.pfl; const all=(D.pre||[]).filter(r=>vistaVe('pre',r[3]));
  const etapas=[...new Set(all.map(r=>r[0]))];
  if(F.e==null||(F.e!==''&&!etapas.includes(F.e))) F.e=etapas[0]||'';   /* '' = Todo */
  const enE=all.filter(r=>F.e===''||etapasDe(r).includes(F.e)); const grupos=[...new Set(enE.flatMap(r=>gruposDe(r,F.e)))]; /* un ítem puede estar en más de un grupo */
  if(F.g==null||(F.g!==''&&!grupos.includes(F.g))) F.g=grupos[0]||'';
  const ord=(arr,ref)=>[...new Set(arr)].sort((a,b)=>{ const x=ref.indexOf(a), y=ref.indexOf(b); return (x<0?99:x)-(y<0?99:y)||String(a).localeCompare(String(b)); });
  const rarezas=ord(all.map(r=>r[6]).filter(v=>v&&v!=='-'),RAREZAS), gastos=ord(all.map(r=>r[7]).filter(v=>v&&v!=='-'),[]), rangos=ord(all.map(r=>r[8]).filter(v=>v&&v!=='-'),[...RANGOS,'—']), usos=ord(all.flatMap(usoTags),USO_ORD);
  const mn=F.min===''||F.min==null?null:num(F.min), mx=F.max===''||F.max==null?null:num(F.max);
  const pq=deacc(String(T.pq||'').trim().toLowerCase()); /* buscador: nombre o efecto */
  const res=sortRows(enE.filter(r=>(!pq||deacc(`${r[4]} ${r[9]}`.toLowerCase()).includes(pq))&&(F.g===''||gruposDe(r).includes(F.g))&&(!F.rar||r[6]===F.rar)&&(!F.gas||r[7]===F.gas)&&(!F.ran||r[8]===F.ran)&&(!F.uso||usoTags(r).includes(F.uso))
    &&(mn==null||(typeof r[5]==='number'&&r[5]>=mn))&&(mx==null||(typeof r[5]==='number'&&r[5]<=mx))),T.psort,4);
  const cols=[['Ítem',4],...(F.e===''?[['Etapa',0]]:[]),...(F.g===''?[['Grupo',2]]:[]),['Precio',5],['Peso',10],['Rareza',6],['Tipo de gasto',7],['Acceso por Rango',8],['Uso',12]];
  const filtros=T.pq||F.min||F.max||F.rar||F.gas||F.ran||F.uso;
  let h=`<div class="card"><div class="row cardhead"><h2>Tienda</h2><div class="row" style="gap:6px;align-items:center"><span class="pill">${res.length} ítems</span>${filtros?'<button class="btn sm" data-act="preLimpiar">Quitar filtros</button>':''}</div></div><div class="grid g4">
    <label class="f" style="grid-column:1/-1">Buscar<input id="pq" type="search" value="${esc(T.pq||'')}" placeholder="Nombre o efecto, p. ej. Vidrio" aria-label="Buscar ítems por nombre o efecto"></label>
    <label class="f">Etapa<select data-pfl="e">${opts(etapas,F.e,'Todo')}</select></label>
    <label class="f">Grupo<select data-pfl="g">${opts(grupos,F.g,'Todo')}</select></label>
    <label class="f">Precio mínimo (₽)<input type="number" min="0" data-pfl="min" value="${esc(F.min??'')}" placeholder="Sin mínimo"></label>
    <label class="f">Precio máximo (₽)<input type="number" min="0" data-pfl="max" value="${esc(F.max??'')}" placeholder="Sin máximo"></label>
    <label class="f">Rareza<select data-pfl="rar">${opts(rarezas,F.rar,'Todas')}</select></label>
    <label class="f">Tipo de gasto<select data-pfl="gas">${opts(gastos,F.gas,'Todos')}</select></label>
    <label class="f">Rango<select data-pfl="ran">${opts(rangos,F.ran,'Todos')}</select></label>
    <label class="f">Uso<select data-pfl="uso">${opts(usos,F.uso,'Todos')}</select></label></div>${(VLAST.pre=res.map(r=>r[3]),vistaBar('pre',VLAST.pre,'los ítems'))}</div>`;
  if(!etapas.length) return h+'<div class="card"><p class="note">El Master todavía no desbloquea precios.</p></div>';
  const tit=F.g!==''?`${esc(F.g)} <span class="note">${esc(res[0]?res[0][1]:'')}</span>`:F.e!==''?`${esc(F.e)} · todos los grupos`:'Todos los ítems';
  h+=`<div class="card"><h2>${tit}</h2>${res.length?`<div class="tw"><table class="mtable"><thead><tr>${sortHead(cols,T.psort,'psort')}${S.canWrite?'<th><span class="sr">Comprar</span></th>':''}</tr></thead><tbody>`:'<p class="note">Ningún ítem cumple los filtros.</p>'}`;
  for(const r of res) h+=`<tr class="main"><td>${vistaBtn('pre',r[3])}<button class="linkbtn" data-preopen="${esc(r[3])}" aria-expanded="${T.popen===r[3]}"><b>${esc(r[4])}</b></button></td>${F.e===''?`<td>${esc(r[0])}</td>`:''}${F.g===''?`<td>${esc(r[2])}</td>`:''}<td class="num">${typeof r[5]==='number'?r[5].toLocaleString('es-CL')+' ₽':esc(r[5]??'—')}</td><td class="num">${typeof r[10]==='number'?String(r[10]).replace('.',',')+' kg':'—'}</td><td>${esc(r[6]||'—')}</td><td>${esc(r[7]||'—')}</td><td>${r[8]&&r[8]!=='—'?rankChip(r[8]):'—'}</td><td class="usos">${usoTags(r).map(t=>`<span class="pill">${esc(t)}</span>`).join(' ')||'—'}</td>${S.canWrite?`<td>${typeof r[5]==='number'&&r[7]!=='No venta'?`<button class="btn sm" data-prebuy="${esc(r[3])}" aria-expanded="${T.pbuy===r[3]}">Comprar</button>`:''}</td>`:''}</tr>${T.pbuy===r[3]?compraHTML(r,cols.length+(S.canWrite?1:0)):''}${T.popen===r[3]?`<tr class="fx"><td colspan="${cols.length+(S.canWrite?1:0)}">${r[9]&&r[9]!=='-'?esc(r[9]):'<span class="note">Efecto por definir.</span>'}${otrosGr(r).length?`<div class="note">También en: ${otrosGr(r).map(id=>esc(GRUPOS.get(id)[1])).join(', ')}</div>`:''}</td></tr>`:''}`;
  return h+(res.length?`</tbody></table></div>`:'')+`</div>`;
}
// rasgos: 0 nombre,1 M/D,2 categoría,3 valor,4 aplicación,5 efecto,6 incompatible
const RCOLS=[['Rasgo',0],['Tipo',1],['Valor',3],['Categoría',2],['Aplicación',4]];
function toolRas(){
  const fl=T.rfl, q=T.rq.toLowerCase(), R=D.rasgos||[];
  const res=sortRows(R.filter(r=>(!q||r[0].toLowerCase().includes(q)||String(r[5]).toLowerCase().includes(q))&&(!fl.t||r[1]===fl.t)&&(!fl.c||r[2]===fl.c)&&(!fl.a||r[4]===fl.a)&&(!fl.v||String(Math.abs(r[3]))===fl.v)),T.rsort,0);
  if(T.rsort.col===''||!T.rsort.dir) res.sort((a,b)=>a[1].localeCompare(b[1])*-1||RAS_CAT.indexOf(a[2])-RAS_CAT.indexOf(b[2])||Math.abs(a[3])-Math.abs(b[3])||a[0].localeCompare(b[0],'es'));
  const sel=(k,lbl,list,labels)=>`<label class="f">${lbl}<select data-rfl="${k}"><option value="">Todos</option>${list.map((o,i)=>`<option value="${esc(o)}"${o===fl[k]?' selected':''}>${esc(labels?labels[i]:o)}</option>`).join('')}</select></label>`;
  let h=`<div class="card"><h2>Méritos y Defectos</h2><div class="grid g4">
    <label class="f">Nombre o efecto<input id="rq" value="${esc(T.rq)}" placeholder="p. ej. Fuerza"></label>
    ${sel('t','Tipo',['M','D'],['Méritos','Defectos'])}${sel('c','Categoría',RAS_CAT)}${sel('a','Aplicación',listOpts(R,4))}${sel('v','Valor',['1','2','3','4','5','6'])}
    <div class="f" style="justify-content:end"><span class="pill">${res.length} rasgos</span></div></div><p class="note">Cómo funcionan: Glosario › Rasgos.</p></div>
    <div class="card"><div class="tw"><table class="mtable"><thead><tr><th></th>${sortHead(RCOLS,T.rsort,'rsort')}</tr></thead><tbody>`;
  for(const r of res) h+=`<tr class="main"><td>${S.canWrite?`<button class="btn sm asig" data-asig-kind="ras" data-asig-id="${esc(r[0])}">Asignar</button>`:''}</td><td><b>${esc(r[0])}</b></td><td>${r[1]==='M'?'Mérito':'Defecto'}</td><td class="num"><b class="${r[3]<0?'ko':'ok'}">${sg(r[3])}</b></td><td>${esc(r[2])}</td><td><span class="pill ${AP_CLS[r[4]]||''}">${esc(r[4])}</span></td></tr><tr class="fx"><td colspan="6">${esc(r[5])}${r[6]?` <span class="note">· Incompatible con: ${esc(r[6])}</span>`:''}</td></tr>`;
  h+=`</tbody></table></div></div>`;
  return h;
}
/* Pokédex */
const baseStats=r=>[9,10,11,12,13,14].reduce((a,i)=>a+num(r[i]),0);
/* Columnas nuevas de la Pokédex (índices 23 a 26 de la fila): valores separados por ';' */
const DEX_CAT=[['habitat',23,'Hábitat'],['cron',24,'Cronotipo'],['comp',25,'Comportamiento'],['color',26,'Color']];
const multiVals=(r,i)=>String(r[i]==null?'':r[i]).split(';').map(x=>x.trim()).filter(x=>x&&x!=='-');
const catCache={};
const catOpts=i=>catCache[i]||(catCache[i]=[...new Set(D.dex.flatMap(r=>multiVals(r,i)))].sort((a,b)=>a.localeCompare(b,'es')));
function dexFiltered(){
  const q=T.dq.toLowerCase(), fl=T.dfl, M=isMaster();
  return D.dex.filter(r=>{
    const shown = M || visFor(r[0]); const st=M?visState(r[0]):'';
    if(fl.estado==='vis'&&st!=='all') return false;
    if(fl.estado==='parcial'&&st!=='some') return false;
    if(fl.estado==='oculto'&&st!=='none') return false;
    if(!M){ const all=S.evento||S.vis.has(r[0]); const mine=!all&&S.uid&&S.visJ[S.uid]&&S.visJ[S.uid].has(r[0]);
      if(fl.pest==='todos'&&!all) return false;
      if(fl.pest==='mio'&&!mine) return false;
      if(fl.pest==='bloq'&&(all||mine)) return false; }
    if(q){ if(!shown) return false; if(!(dexLabel(r).toLowerCase().includes(q)||String(r[19]).toLowerCase().includes(q))) return false; }
    if(fl.region&&r[18]!==fl.region) return false;
    if(fl.tipo&&(!shown||!dexTypes(r).includes(fl.tipo))) return false;
    if(fl.rango&&(!shown||r[6]!==fl.rango)) return false;
    if(fl.hab&&(!shown||![r[15],r[16],r[17]].some(h=>String(h||'').toLowerCase()===fl.hab.toLowerCase()))) return false;
    for(const [k,i] of DEX_CAT) if(fl[k]&&(!shown||!multiVals(r,i).includes(fl[k]))) return false;
    if(fl.etapa&&(!shown||r[5]!==fl.etapa)) return false;
    if((fl.bmin!==''||fl.bmax!=='')&&!shown) return false;
    if(fl.bmin!==''&&baseStats(r)<num(fl.bmin)) return false;
    if(fl.bmax!==''&&baseStats(r)>num(fl.bmax)) return false;
    return true; });
}
function toolDex(){
  const M=isMaster(); const res=dexFiltered(); const per=96; const pages=Math.max(1,Math.ceil(res.length/per)); T.dpage=clamp(T.dpage,0,pages-1);
  const pageRows=res.slice(T.dpage*per,(T.dpage+1)*per);
  const nPart=M?D.dex.filter(r=>visState(r[0])==='some').length:0; const nMine=M?0:D.dex.filter(r=>visFor(r[0])).length;
  let h=`<div class="card"><h2>Pokédex <span class="pill">${M?`${S.vis.size} para todos · ${nPart} por jugador`:`${nMine} de ${D.dex.length} desbloqueadas`}${S.evento?' · modo evento':''}</span></h2>
    ${!M&&S.evento?'<p class="note ok">Modo evento: todas las especies están visibles por ahora.</p>':''}
    <div class="grid g4">
    <label class="f">Nombre o número<input id="dq" value="${esc(T.dq)}" placeholder="p. ej. Pikachu o P0025"></label>
    <label class="f">Tipo<select data-dfl="tipo">${opts(D.types,T.dfl.tipo,'Todos')}</select></label>
    <label class="f">Región<select data-dfl="region">${opts(D.regions,T.dfl.region,'Todas')}</select></label>
    <label class="f">Rango<select data-dfl="rango">${opts(RANGOS,T.dfl.rango,'Todos')}</select></label>
    <label class="f">Habilidad<input data-dfl="hab" list="dl-hab" value="${esc(T.dfl.hab)}" placeholder="p. ej. Espesura"></label>
    ${DEX_CAT.map(([k,i,n])=>`<label class="f">${n}<select data-dfl="${k}">${opts(catOpts(i),T.dfl[k],'Todos')}</select></label>`).join('')}
    <label class="f">Etapa<select data-dfl="etapa"><option value="">Todas</option>${Object.keys(ETAPA_LBL).sort((a,b)=>(D.etapa[a]??9)-(D.etapa[b]??9)).map(v=>`<option value="${v}"${v===T.dfl.etapa?' selected':''}>${ETAPA_LBL[v]}</option>`).join('')}</select></label>
    <label class="f">Puntos Base<div class="row" style="gap:6px;flex-wrap:nowrap"><input type="number" min="0" data-dfl="bmin" value="${esc(T.dfl.bmin)}" placeholder="mín." aria-label="Puntos Base mínimos" style="width:50%"><input type="number" min="0" data-dfl="bmax" value="${esc(T.dfl.bmax)}" placeholder="máx." aria-label="Puntos Base máximos" style="width:50%"></div></label>
    ${M?`<label class="f">Estado<select data-dfl="estado"><option value="">Todas</option><option value="vis"${T.dfl.estado==='vis'?' selected':''}>Para todos</option><option value="parcial"${T.dfl.estado==='parcial'?' selected':''}>Para algunos jugadores</option><option value="oculto"${T.dfl.estado==='oculto'?' selected':''}>Ocultas</option></select></label>`:`<label class="f">Estado<select data-dfl="pest"><option value="todos"${T.dfl.pest==='todos'?' selected':''}>Desbloqueadas para todos</option><option value="mio"${T.dfl.pest==='mio'?' selected':''}>Desbloqueadas para mí</option><option value="bloq"${T.dfl.pest==='bloq'?' selected':''}>Bloqueadas</option><option value=""${!T.dfl.pest?' selected':''}>Pokédex completa</option></select></label>`}
    </div>${M&&S.canWrite?`<div class="row vistabar" style="margin-top:10px;gap:6px;flex-wrap:wrap;align-items:center"><button class="btn sm ${T.vopen.dex?'pri':''}" data-vopen="dex" aria-expanded="${!!T.vopen.dex}">Visibilidad</button>${T.vopen.dex?`<button class="btn sm ${S.evento?'pri':''}" data-act="dexEvento" aria-pressed="${!!S.evento}">${S.evento?'Modo evento activo: todas visibles · Desactivar':'Activar modo evento (mostrar todas)'}</button><span class="note">El modo evento muestra todas las especies sin tocar las desbloqueadas; al desactivarlo vuelven las de antes.</span><select id="dexFor" class="btn sm" aria-label="Para quién"><option value="">Para todos</option>${dexPlayers().map(u=>`<option value="${esc(u)}"${T.dfor===u?' selected':''}>Para ${esc(S.players[u].alias||'Jugador')}</option>`).join('')}</select><button class="btn sm" data-dexall="1">Desbloquear las ${res.length} filtradas</button><button class="btn sm" data-dexall="0">Ocultar las ${res.length} filtradas</button><span class="note">Toca la Poké Ball de una especie para elegir qué jugadores la ven.</span>`:(S.evento?'<span class="note ok">Modo evento activo: todas visibles.</span>':'')}</div>`:(M?'':'<p class="note">El Master va desbloqueando especies a medida que las encuentran.</p>')}</div>`;
  const sel=T.dsel&&dexById.get(T.dsel); if(sel&&(M||visFor(sel[0]))) h+=dexDetail(sel);
  h+=`<div class="card"><div class="dex">${pageRows.map(r=>{ const v=visFor(r[0]); const st=M?visState(r[0]):''; const shown=M||v;
      const pop = M&&T.dpop===r[0] ? `<div class="dexpop"><label class="row" style="gap:6px"><input type="checkbox" data-dexall1="${r[0]}" ${st==='all'?'checked':''} ${S.canWrite?'':'disabled'}> <b>Todos los jugadores</b></label>${dexPlayers().map(u=>`<label class="row" style="gap:6px"><input type="checkbox" data-dexj="${esc(u)}" data-id="${r[0]}" ${st==='all'||(S.visJ[u]&&S.visJ[u].has(r[0]))?'checked':''} ${st==='all'||!S.canWrite?'disabled':''}> ${esc(S.players[u].alias||'Jugador')}</label>`).join('')||'<span class="note">Aún no hay jugadores.</span>'}<button class="btn sm" data-dexpop="">Listo</button></div>` : '';
      return `<div class="sp${shown?'':' hidden'}" ${shown?`data-dsel="${r[0]}" role="button" tabindex="0"`:''} aria-current="${T.dsel===r[0]}"><div class="no"><span>#${esc(String(r[19]).slice(1))} · ${esc(r[18])}</span>${M&&T.vopen.dex?`<button class="ballbtn" data-dexpop="${r[0]}" title="${st==='all'?'Visible para todos':st==='some'?'Visible para algunos jugadores':'Oculta'}: clic para elegir quién la ve" aria-label="Elegir quién ve ${esc(dexLabel(r))}"><span class="ball${st==='none'?' off':st==='some'?' some':''}"></span></button>`:M?`<span class="ball${st==='none'?' off':st==='some'?' some':''}" aria-hidden="true"></span>`:(v?'<span class="ball" aria-hidden="true"></span>':'')}</div>
        <div class="nm">${shown?esc(dexLabel(r)):'???'}</div><div>${shown?dexTypes(r).map(chip).join(' '):'<span class="note">Sin registrar</span>'}</div>${pop}</div>`;}).join('')||'<p class="note">Nada coincide con los filtros.</p>'}</div>
      ${pages>1?`<div class="row" style="margin-top:10px;justify-content:center"><button class="btn sm" data-dpage="-1" ${T.dpage===0?'disabled':''}>Anterior</button><span class="pill">Página ${T.dpage+1} de ${pages}</span><button class="btn sm" data-dpage="1" ${T.dpage>=pages-1?'disabled':''}>Siguiente</button></div>`:''}</div>`;
  return h;
}
function evoDexTxt(r){
  const ev=(D.evo||[]).filter(x=>x[0]===r[0]);
  if(!ev.length) return '<p class="note"><b>Evolución:</b> no evoluciona.</p>';
  const li=ev.map(x=>{
    const d=dexById.get(x[1]); const nom=d?dexLabel(d):x[1];
    const rango=x[4]&&x[4]!=='-'&&!String(x[3]).includes('Rango')?`, Rango ${esc(x[4])}`:'';
    return `${esc(nom)} (${esc(x[2])}: ${esc(x[3])}${rango})`;
  });
  if(li.length===1) return `<p class="note"><b>Evolución:</b> ${li[0]}</p>`;
  return `<p class="note"><b>Evolución:</b></p><ul class="note" style="margin:4px 0 8px 18px;padding:0">${li.map(t=>`<li>${t}</li>`).join('')}</ul>`;
}
function dexDetail(r){
  const hab=[...new Set([r[15],r[16],r[17]].filter(x=>x&&x!=='-'))];
  return `<div class="card"><h2>${esc(dexLabel(r))} <button class="btn sm" data-dsel="">Cerrar</button></h2><div class="grid g2">
    <div><div class="row">${dexTypes(r).map(chip).join(' ')}<span class="pill">${esc(r[18])}</span>${rankChip(r[6])}<span class="pill">${esc(r[5])}</span></div>
    <p class="note">Puntos Base ${baseStats(r)} · Movimiento: ${esc(r[7])} · ${r[8]} ft · PS en Starter: ${Math.ceil(15+(num(r[10])+num(r[14]))*(D.etapa[r[5]]??1))}</p>
    <div class="statbars">${ATTR.map((k,i)=>`${attrChip(k)}<i style="width:${Math.min(100,num(r[9+i])*11)}%;background:#${ATTR_BG[k]}"></i><b>${r[9+i]}</b>`).join('')}</div>
    ${evoDexTxt(r)}
    <p class="note">Tamaño ${esc(r[20]||'—')}${r[21]&&r[21]!=='-'?` · Terrenos: ${esc(r[21])}`:''}</p>
    ${r[22]&&r[22]!=='-'?`<div class="fx-box"><b>Monturas</b> — ${esc(r[22])}. Ver <b>Glosario › PokéMonturas</b>.</div>`:'<p class="note">No se puede montar.</p>'}</div>
    <div>${hab.map(x=>`<div class="fx-box"><b>${esc(x)}</b> — ${esc(habMap.get(x)||'')}</div>`).join('')}</div></div></div>`;
}
function setVis(ids,on,uid){ if(!isMaster()||!S.canWrite) return;
  if(uid){ const set=(S.visJ[uid] ||= new Set()); ids.forEach(id=>on?set.add(id):set.delete(id)); }
  else ids.forEach(id=>{ if(on) S.vis.add(id); else { S.vis.delete(id); for(const st of Object.values(S.visJ)) st.delete(id); } });
  saveVis(); }
/* Generador */
const ETAPA_LBL={Bebe:'Bebé',Basico:'Básico',Unica:'Única',Evolucion:'Evolución',Avanzada:'Avanzada',Mega:'Mega',Legendario:'Legendario'};
const habsDe=r=>[r[15],r[16],r[17]].filter(x=>x&&x!=='-').map(x=>String(x).toLowerCase());
/* Especies que coinciden con lo escrito: «Vulpix» da Vulpix (Kanto) y Vulpix (Alola); «Vulpix (Alola)» da una */
const espSel=()=>{ const t=String(T.g.espTxt||'').trim(); return t?espCands(t).map(r=>r[0]):null; };
const espCands=v=>{ const t=String(v||'').trim(); if(!t) return []; const d=deacc(t).toLowerCase();
  return D.dex.filter(r=>r[1]&&(isMaster()||visFor(r[0]))&&(dexLabel(r)===t||deacc(r[1]).toLowerCase()===d)); };
function genPool(){
  const g=T.g; const R=g.rango?ri(g.rango):Infinity;
  /* Especie fija: ignora todos los demás filtros */
  const E=espSel(); if(E) return D.dex.filter(r=>E.includes(r[0]));
  return D.dex.filter(r=>{ if(!(isMaster()||visFor(r[0]))) return false; if(R!==Infinity&&ri(r[6])!==R) return false; /* Rango exacto de la BBDD */
    const ts=dexTypes(r);
    if(g.t1&&g.t2){ if(!(ts.includes(g.t1)&&ts.includes(g.t2))) return false; }
    else if(g.t1||g.t2){ if(!ts.includes(g.t1||g.t2)) return false; }
    if(g.t1&&g.t2&&g.t1===g.t2&&ts.length!==1) return false;
    if(g.hab&&!habsDe(r).includes(g.hab.trim().toLowerCase())) return false;
    if(g.etapa&&r[5]!==g.etapa) return false;
    for(const [k,i] of DEX_CAT) if(g[k]&&!multiVals(r,i).includes(g[k])) return false;
    if(g.region&&r[18]!==g.region) return false; return true; });
}
function pickMove(level,cls,types,taken,stab){
  const isCls=a=>cls==='FE'?(a[3]==='Fisico'||a[3]==='Especial'):a[3]==='Estado';
  const ok=a=>a[0]!=='M0000'&&!taken.has(a[0])&&isCls(a);
  const Lv=ri(level);
  const tries= stab ? [ a=>a[5]===level&&types.includes(a[2]) ]
    : [ a=>a[5]===level&&a[2]!=='Sin Tipo', a=>ri(a[5])<=Lv&&ri(a[5])>=Lv-1 ];
  for(const t of tries){ const pool=D.atk.filter(a=>ok(a)&&t(a)); if(pool.length){ const m=pick(pool); taken.add(m[0]); return m[0]; } }
  return '';
}
/* ---------- Generador de Pokémon y de Entrenadores: reglas compartidas ---------- */
const MODOS=[['max','Maxeado'],['ent','Entrenado'],['sin','Sin entrenar']];
const modoOpts=sel=>MODOS.map(([v,l])=>`<option value="${v}"${v===sel?' selected':''}>${l}</option>`).join('');
const MODO_RAS=[['max','Maxeado (considera Defectos)'],['std','Estándar (sin Defectos)'],['vac','Vacíos (sin Méritos ni Defectos)']];
const gRasOpts=sel=>MODO_RAS.map(([v,l])=>`<option value="${v}"${v===sel?' selected':''}>${l}</option>`).join('');
const gMezclar=a=>{ const b=[...a]; for(let i=b.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [b[i],b[j]]=[b[j],b[i]]; } return b; };
const gRellena=(a,n)=>{ const b=[...a]; while(b.length<n) b.push(''); return b; };
/* Nombres genéricos para los Entrenadores al azar */
const NOM_F=['Ana','Lucía','Marta','Carmen','Elena','Sofía','Laura','Paula','Irene','Claudia','Sara','Julia','Alba','Noelia','Raquel','Patricia','Silvia','Rocío','Olga','Beatriz','Cristina','Diana','Eva','Gloria','Inés','Jimena','Karen','Leticia','Mónica','Nerea','Olivia','Pilar','Rebeca','Susana','Teresa','Valeria','Yolanda','Zoe','Adela','Berta','Camila','Dolores','Esther','Fátima','Gabriela','Helena','Isabel','Josefa','Kiara','Lorena','Magdalena','Natalia','Ofelia','Pamela','Regina','Samanta','Tamara','Ursula','Vanesa','Wendy','Ximena','Yasmín','Aitana','Bianca','Cecilia','Dafne','Emma','Florencia','Greta','Hanna','Ivana','Jazmín','Lidia','Mía','Nadia','Ariadna','Brisa','Candela','Delfina','Estela','Frida','Guadalupe','Hilda','Itziar','Juliana','Lara','Malena','Naiara','Renata','Salma','Violeta','Yara','Abril','Antonia','Blanca','Catalina','Dulce'];
const NOM_M=['Adrián','Alberto','Álvaro','Andrés','Antonio','Arturo','Bruno','Carlos','César','Claudio','Cristian','Damián','Daniel','David','Diego','Eduardo','Emilio','Enrique','Esteban','Ernesto','Ezequiel','Fabián','Federico','Felipe','Fernando','Francisco','Gabriel','Germán','Gerardo','Guillermo','Héctor','Hugo','Ignacio','Iker','Iván','Javier','Jesús','Joaquín','Jorge','José','Juan','Julián','Kevin','Lautaro','Leandro','Leonel','Lucas','Luis','Manuel','Marcos','Mario','Martín','Mateo','Matías','Maximiliano','Miguel','Nicolás','Nicanor','Noel','Oliver','Omar','Óscar','Pablo','Patricio','Pedro','Rafael','Ramón','Raúl','Renato','Ricardo','Roberto','Rodrigo','Rubén','Salvador','Samuel','Santiago','Sebastián','Sergio','Simón','Tomás','Vicente','Víctor','Xavier','Yago','Yeray','Zacarías','Agustín','Aitor','Benjamín','Cosme','Dante','Edgar','Gael','Hernán','Ismael','Jairo','Leo','Mauro','Nahuel','Orlando','Quentin','Rolando','Tadeo','Urbano','Valentín'];

/* Atributos y Talentos: Maxeado = puntos del Rango actual, repartidos al azar sin pasar su techo;
   Entrenado = lo mismo con el Rango anterior (vacío en Starter); Sin entrenar = vacío */
const gRepartir=(keys,pts,techo)=>{ const lv={}; keys.forEach(k=>lv[k]=0); for(let p=0;p<pts;p++){ const can=keys.filter(k=>lv[k]<techo); if(!can.length) break; lv[pick(can)]++; } return lv; };
const gAtributos=(R,modo)=>{ const at=blankAttr(); if(modo==='sin'||(modo==='ent'&&R<1)) return at;
  const Rr=modo==='ent'?R-1:R; const lv=gRepartir(ATTR,ATTR_PTS[Rr],Rr+1); ATTR.forEach(k=>at[k].r=lv[k]?RANGOS[lv[k]-1]:''); return at; };
const gTalentos=(R,modo)=>{ const tal={}; ALL_TAL.forEach(t=>tal[t]=''); if(modo==='sin'||(modo==='ent'&&R<1)) return tal;
  const Rr=modo==='ent'?R-1:R; const lv=gRepartir(ALL_TAL,TAL_PTS[Rr],Rr+1); ALL_TAL.forEach(t=>tal[t]=lv[t]?RANGOS[lv[t]-1]:''); return tal; };

/* Movimientos. Sin tipos, no hay STAB: se eligen al azar del Rango. */
const gNMov=R=>Math.min(6,FREE_MV[R]+1);
const gMvStab=(rango,types)=>a=>ri(a[5])===rango&&(types.length?types.includes(a[2]):true);
const gMvResto=(R,menor)=>a=>{ const r=ri(a[5]); return r>=0&&(menor?r<R:r<=R); };
const gMvElegir=(pred,taken)=>{ const pool=D.atk.filter(a=>a[0]!=='M0000'&&!taken.has(a[0])&&pred(a)); if(!pool.length) return ''; const m=pick(pool); taken.add(m[0]); return m[0]; };
function gMovs(R,types,modo){
  const taken=new Set(), out=[], N=gNMov(R); const add=id=>{ if(id) out.push(id); };
  const llena=pred=>{ while(out.length<N){ const id=gMvElegir(pred,taken); if(!id) break; out.push(id); } };
  if(modo==='sin'){ add(gMvElegir(gMvStab(R,types),taken)); add(gMvElegir(gMvStab(R,types),taken)); return out; }
  if(modo==='ent'){ if(R<1) return out; add(gMvElegir(gMvStab(R,types),taken)); add(gMvElegir(gMvStab(R-1,types),taken)); llena(gMvResto(R,true)); return out; }
  /* Maxeado: OverRanked con STAB, 1 libre del Rango con STAB y el resto de Rango igual o menor */
  if(R<5&&types.length) add(gMvElegir(gMvStab(R+1,types),taken));
  add(gMvElegir(gMvStab(R,types),taken)); llena(gMvResto(R,false)); return out;
}

/* Méritos y Defectos: los Defectos suman puntos (5 libres + los Defectos); los Méritos gastan ese saldo */
const gRasgoChoca=(a,b)=>{ if(a===b) return true; const ga=nivelGrupo(a), gb=nivelGrupo(b); if(ga&&ga===gb) return true;
  const norm=s=>deacc(String(s)).toLowerCase().trim();
  const hits=(x,y)=>{ const items=String(RASGOS.get(x)[6]||'').split(/[,()]/).map(norm).filter(Boolean); const ny=norm(y), gy=norm(nivelGrupo(y)||y); return items.some(it=>it===ny||it===gy||it.startsWith(ny+' ')||it.startsWith(gy+' ')); };
  return hits(a,b)||hits(b,a); };
function gRasgos(modo){
  const out={meritos:[],defectos:[]}; if(modo==='vac') return out;
  const todos=D.rasgos||[]; const Ms=todos.filter(r=>r[1]==='M').map(r=>r[0]), Ds=todos.filter(r=>r[1]==='D').map(r=>r[0]);
  const valor=n=>Math.abs(num(RASGOS.get(n)[3])); const elegidos=[]; const ok=n=>elegidos.every(x=>!gRasgoChoca(x,n));
  let saldo=PTS_LIBRES;
  if(modo==='max'){ const nD=1+Math.floor(Math.random()*N_DEF); for(const n of gMezclar(Ds)){ if(out.defectos.length>=nD) break; if(ok(n)){ out.defectos.push(n); elegidos.push(n); saldo+=valor(n); } } }
  for(const n of gMezclar(Ms)){ if(out.meritos.length>=N_MER) break; const c=valor(n); if(c>saldo||!ok(n)) continue; out.meritos.push(n); elegidos.push(n); saldo-=c; }
  return out;
}

/* Forcejeo: si el generado no trae movimientos o solo trae de estado, se agrega como extra (no cuenta como libre) */
const gConForcejeo=ids=>{ const v=ids.filter(Boolean); if(v.includes('M0000')) return gRellena(v,6);
  if(!v.length) return gRellena(['M0000'],6);
  const danino=v.some(id=>{ const m=atkById.get(id); return m&&m[3]!=='Estado'; });
  return danino?gRellena(v,6):gRellena([...v,'M0000'],6); };

/* ---------- Pokémon ---------- */
/* Movimientos del generador de Pokémon (reglas de Gonzalo, 2026-12-15) */
const gDmg=a=>a[3]==='Fisico'||a[3]==='Especial';
const gClaseStat=attr=>{ const lv=k=>attr&&attr[k]&&attr[k].r?ri(attr[k].r)+1:0; const f=lv('FUE'), e=lv('ENE'); return f>e?'Fisico':e>f?'Especial':(Math.random()<.5?'Fisico':'Especial'); };
/* Maxeado: OverRanked con STAB, libre de daño del Rango con STAB, libre de estado del Rango con STAB, y el resto de Rango igual o menor, tipo libre y clase según FUE/ENE */
function gMovsPokeMax(R,types,attr,N){
  const taken=new Set(), out=[]; const add=id=>{ if(id) out.push(id); }; const stab=a=>types.length?types.includes(a[2]):true; const cls=gClaseStat(attr);
  if(R<5&&types.length) add(gMvElegir(a=>gDmg(a)&&ri(a[5])===R+1&&stab(a),taken));
  add(gMvElegir(a=>gDmg(a)&&ri(a[5])===R&&stab(a),taken));
  add(gMvElegir(a=>a[3]==='Estado'&&ri(a[5])===R&&stab(a),taken)||gMvElegir(a=>a[3]==='Estado'&&ri(a[5])===R,taken)); /* sin estado con STAB en ese Rango: cualquier tipo */
  while(out.length<N){ const id=gMvElegir(a=>a[3]===cls&&ri(a[5])>=0&&ri(a[5])<=R,taken); if(!id) break; out.push(id); }
  return out;
}
/* Entrenado: 1 OverRanked de daño, 1 de estado del Rango (tipo libre), 1 libre del Rango anterior con STAB (en Starter, del mismo Rango) y el resto de Rangos menores */
function gMovsPokeEnt(R,types,N){
  const taken=new Set(), out=[]; const add=id=>{ if(id) out.push(id); }; const stab=a=>types.length?types.includes(a[2]):true;
  if(R<5) add(gMvElegir(a=>gDmg(a)&&ri(a[5])===R+1,taken));
  add(gMvElegir(a=>a[3]==='Estado'&&ri(a[5])===R,taken));
  const rAnt=R>0?R-1:R; add(gMvElegir(a=>ri(a[5])===rAnt&&stab(a),taken));
  while(out.length<N){ const id=gMvElegir(a=>ri(a[5])>=0&&ri(a[5])<R,taken); if(!id) break; out.push(id); }
  return out;
}
/* Sin entrenar: 2 movimientos del Rango con STAB (al menos 1 de daño) y Forcejeo */
function gMovsPokeSin(R,types){
  const taken=new Set(), out=[]; const stab=a=>types.length?types.includes(a[2]):true;
  const d=gMvElegir(a=>gDmg(a)&&ri(a[5])===R&&stab(a),taken)||gMvElegir(a=>gDmg(a)&&ri(a[5])===R,taken);
  if(d) out.push(d);
  const o=gMvElegir(a=>ri(a[5])===R&&stab(a),taken); if(o) out.push(o);
  out.push('M0000'); return out;
}

function generate(){
  T.gSave=false; T.gDest='';
  const pool=genPool(); if(!pool.length){ T.gen={error:'Ninguna especie cumple esos filtros'+(isMaster()?'.':' entre las desbloqueadas.')}; return; }
  const sp=pick(pool); const R=T.g.ent?ri(T.g.ent):((T.g.rango&&!espSel())?ri(T.g.rango):ri(sp[6])); const types=dexTypes(sp);
  const attr=gAtributos(R,T.g.attrMode||'max');
  const taken=new Set(); const L=i=>RANGOS[i];
  const plan=[[['OR','FE'],[L(0),'FE'],[L(0),'Est']],[['OR','FE'],[L(1),'FE'],[L(0),'Est']],[['OR','FE'],[L(2),'FE'],[L(2),'Est'],[L(1),'FE']],
    [['OR','FE'],[L(3),'FE'],[L(3),'FE'],[L(3),'Est'],[L(2),'Est']],[['OR','FE'],[L(4),'FE'],[L(4),'FE'],[L(4),'Est'],[L(4),'Est'],[L(2),'FE']],
    [[L(5),'FE'],[L(5),'FE'],[L(5),'FE'],[L(5),'FE'],[L(5),'Est'],[L(5),'Est']]][R];
  const modoMv=T.g.movMode||'max';
  const moves = modoMv==='max' ? gMovsPokeMax(R,types,attr,plan.length)
    : modoMv==='ent' ? gMovsPokeEnt(R,types,gNMov(R)) : gMovsPokeSin(R,types);
  const movesF=gConForcejeo(moves);
  const hab=[...new Set([sp[15],sp[16],sp[17]].filter(x=>x&&x!=='-'))];
  T.gen={f:newPokemon({especie:sp[0],genero:Math.random()<.5?'M':'F',rango:RANGOS[R],nat:pick(D.nat)[0],attr,moves:movesF,habilidad:(T.g.hab&&hab.find(h=>h.toLowerCase()===T.g.hab.trim().toLowerCase()))||pick(hab)||''})};
}
/* Destinos para guardar un Pokémon: 'npc' = entrenadores NPC de la pestaña Master (solo Master);
   'jug' = entrenadores de jugadores (solo Master) y los propios */
function gDestinos(kind){
  const grp=(label,list,pre)=>list.length?`<optgroup label="${esc(label)}">${list.map(x=>`<option value="${esc(pre(x))}">${esc(charName(x.f))}</option>`).join('')}</optgroup>`:'';
  let h='<option value="">Elige un entrenador…</option>';
  if(kind==='npc'){ if(isMaster()) h+=grp('NPC (Master)',poolOf('master').filter(x=>x.f.tipo==='E'),x=>'master|'+x.id); return h; }
  if(isMaster()) Object.keys(S.players).filter(u=>u!==S.uid).forEach(u=>{ h+=grp('Jugador: '+(S.players[u].alias||'Jugador'),poolOf('jug',u).filter(x=>x.f.tipo==='E'),x=>'jug|'+u+'|'+x.id); });
  h+=grp('Mis entrenadores',poolOf('jug',S.uid).filter(x=>x.f.tipo==='E'),x=>'own|'+x.id);
  return h;
}
function genAsignar(){
  const v=document.getElementById('gen-asig')?.value; if(!v||!T.gen?.f) return;
  T.gSave=false; T.gDest='';
  const [kind,a,b]=v.split('|'); const f=structuredClone(T.gen.f); delete f.cat; delete f.carpeta;
  const dest=kind==='jug'?{src:'jug',uid:a,id:b}:kind==='master'?{src:'master',uid:null,id:a}:{src:'jug',uid:S.uid,id:a};
  if(!getF(dest)) return;
  f.entrenador=dest.id; f.lugar=teamOf(dest).filter(x=>x.f.lugar!=='caja').length>=6?'caja':'';
  if(kind==='master'){ f.cat='npc'; S.view='master'; createDoc('master',f); }
  else if(kind==='jug'){ createForUser('jug',a,f); }
  else { S.view='mis'; createDoc('jug',f); }
}
/* Guarda una ficha de jugador en las fichas de otro jugador (lo hace el Master, igual que capturar) */
async function createForUser(src,uid,f){
  if(!S.canWrite||!uid) return;
  if(src==='jug'&&f.enMesa===undefined) f.enMesa=false;
  const r={src,uid,id:newId()};
  putF(r,f); render();
  try{ await S.db.doc(pathOf(r)).set(f); setStatus('Guardado'); showBanner(`Guardado en las fichas de ${S.players[uid]?.alias||'el jugador'}.`); }
  catch(e){ onWriteError(e); }
}

/* ---------- Entrenador ---------- */
function generarEntrenador(){
  const g=T.ge; const R=g.rango?ri(g.rango):Math.floor(Math.random()*RANGOS.length);
  const tipos=(()=>{ let t1=g.t1==='*'?pick(D.types):(g.t1||''); let t2=g.t2==='*'?pick(D.types.filter(t=>t!==t1)):(g.t2||''); if(t2===t1) t2=''; if(!t1&&t2){ t1=t2; t2=''; } return [t1,t2]; })();
  const types=tipos.filter(Boolean);
  const genero=Math.random()<.5?'M':'F';
  const hab=g.habMode==='*'?pick(D.hab)[0]:g.habMode==='eleg'?String(g.hab||'').trim():'';
  const r=gRasgos(g.ras||'max');
  T.genE={f:newTrainer({nombre:pick(genero==='M'?NOM_M:NOM_F),genero,rango:RANGOS[R],tipos,habilidad:hab,
    attr:gAtributos(R,g.attr||'max'),tal:gTalentos(R,g.tal||'max'),
    meritos:gRellena(r.meritos,N_MER),defectos:gRellena(r.defectos,N_DEF),moves:gConForcejeo(gMovs(R,types,g.mov||'max'))})};
}
function toolGenE(){
  const g=T.ge; const tipoOpts=sel=>`<option value=""${sel===''?' selected':''}>Vacío</option><option value="*"${sel==='*'?' selected':''}>Al azar</option>`+D.types.map(t=>`<option${t===sel?' selected':''}>${esc(t)}</option>`).join('');
  let h=`<div class="card"><h2>Generador de Entrenadores</h2><div class="grid g4">
    <label class="f">Rango<select data-ge="rango"><option value=""${!g.rango?' selected':''}>Al azar</option>${RANGOS.map(r=>`<option${r===g.rango?' selected':''}>${r}</option>`).join('')}</select></label>
    <label class="f">Tipo primario<select data-ge="t1">${tipoOpts(g.t1)}</select></label>
    <label class="f">Tipo secundario<select data-ge="t2">${tipoOpts(g.t2)}</select></label>
    <label class="f">Habilidad<select data-ge="habMode"><option value="">Vacía</option><option value="*"${g.habMode==='*'?' selected':''}>Al azar</option><option value="eleg"${g.habMode==='eleg'?' selected':''}>Elegida</option></select></label>
    ${g.habMode==='eleg'?`<label class="f">Nombre de la habilidad<input data-ge="hab" list="dl-hab" value="${esc(g.hab||'')}" placeholder="p. ej. Absorbeagua"></label>`:''}
    <label class="f">Atributos<select data-ge="attr">${modoOpts(g.attr)}</select></label>
    <label class="f">Talentos<select data-ge="tal">${modoOpts(g.tal)}</select></label>
    <label class="f">Méritos y Defectos<select data-ge="ras">${gRasOpts(g.ras)}</select></label>
    <label class="f">Movimientos<select data-ge="mov">${modoOpts(g.mov)}</select></label></div>
    <div class="row" style="margin-top:10px"><button class="btn pri" id="ge-go">Generar</button><span class="note">Nombre y género al azar.</span></div>
    <p class="note">Atributos y Talentos: <b>Maxeado</b> = los puntos del Rango actual, repartidos al azar sin pasar su máximo; <b>Entrenado</b> = los del Rango anterior (vacío en Starter); <b>Sin entrenar</b> = vacío. Movimientos: <b>Maxeado</b> = OverRanked con STAB, 1 libre del Rango con STAB y el resto de Rango igual o menor; <b>Entrenado</b> = 1 del Rango con STAB, 1 del Rango menor con STAB y el resto de Rangos menores; <b>Sin entrenar</b> = 2 del Rango con STAB. Méritos y Defectos: <b>Maxeado</b> considera Defectos (1 a 3) y gasta los puntos libres; <b>Estándar</b> solo Méritos; <b>Vacíos</b> ninguno.</p></div>`;
  if(T.genE?.f){ const f=T.genE.f;
    const dP=(f.defectos||[]).filter(Boolean).reduce((a,n)=>a+Math.abs(num(RASGOS.get(n)[3])),0);
    const cost=(f.meritos||[]).filter(Boolean).reduce((a,n)=>a+num(RASGOS.get(n)[3]),0);
    const jugOpts=Object.keys(S.players).filter(u=>u!==S.uid).map(u=>`<option value="${esc(u)}">${esc(S.players[u].alias||'Jugador')}</option>`).join('');
    h+=`<div class="card"><h2>${esc(f.nombre)} <span class="row">${rankChip(f.rango)}${chip(f.tipos[0])}${chip(f.tipos[1])}<span class="pill">${f.genero==='M'?'Masculino':'Femenino'}</span></span></h2>
      <p class="note">Habilidad: ${f.habilidad?`<b>${esc(f.habilidad)}</b>`:'ninguna'}</p>
      <div class="tw"><table><thead><tr>${ATTR.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody><tr>${ATTR.map(k=>`<td class="tot" style="text-align:left">${f.attr[k].r?rankChip(f.attr[k].r,CODE[f.attr[k].r]):'—'}</td>`).join('')}</tr></tbody></table></div>
      <p class="note">Talentos: ${ALL_TAL.filter(t=>f.tal[t]).map(t=>`${esc(TAL_LABEL(t))} ${rankChip(f.tal[t],CODE[f.tal[t]])}`).join(' · ')||'ninguno'}</p>
      <p class="note">Méritos (costo ${cost} de ${PTS_LIBRES+dP} puntos): ${(f.meritos||[]).filter(Boolean).map(n=>`<span class="pill">${esc(n)} ${sg(RASGOS.get(n)[3])}</span>`).join(' ')||'ninguno'}</p>
      <p class="note">Defectos: ${(f.defectos||[]).filter(Boolean).map(n=>`<span class="pill">${esc(n)} ${sg(RASGOS.get(n)[3])}</span>`).join(' ')||'ninguno'}</p>
      <div class="res" style="margin-top:10px">${f.moves.filter(Boolean).map(id=>{ const m=atkById.get(id); return m?`<div class="r"><div><b>${esc(m[1])}</b> ${chip(m[2])} ${claseChip(m[3])} ${rankChip(m[5])}</div></div>`:''; }).join('')||'<p class="note">Sin movimientos</p>'}</div>
      <div class="row" style="margin-top:10px">${S.canWrite?`<button class="btn" data-act="geSave" data-to="suelto">Guardar en Fichas</button>`+(isMaster()?`<button class="btn pri" data-act="geSave" data-to="master">Guardar como NPC</button>`+(jugOpts?`<select id="ge-jug" aria-label="Jugador">${jugOpts}</select><button class="btn" data-act="geSave" data-to="jug">Dar a jugador</button>`:''):''):''}<button class="btn" id="ge-go2">Otro</button></div></div>`;
  }
  return h;
}

function toolGen(){
  const g=T.g; const n=genPool().length;
  /* Con Especie elegida, los demás filtros se desactivan (la especie los ignora) */
  const esp=espSel(), dis=esp?' disabled':'';
  const espTxt=g.espTxt!==undefined?g.espTxt:(g.especie&&dexById.get(g.especie)?dexLabel(dexById.get(g.especie)):'');
  const cat=k=>{ const [kk,i,lb]=DEX_CAT.find(c=>c[0]===k); return `<label class="f">${lb}<select data-g="${kk}"${dis}>${opts(catOpts(i),g[kk],'Cualquiera')}</select></label>`; };
  const etapaOpts=Object.keys(ETAPA_LBL).sort((a,b)=>(D.etapa[a]??9)-(D.etapa[b]??9)).map(v=>`<option value="${v}"${v===g.etapa?' selected':''}>${ETAPA_LBL[v]}</option>`).join('');
  const bad=esp&&!esp.length?'<span class="ko">Especie no encontrada</span>':'';
  let h=`<div class="card"><h2>Generador de Pokémon</h2>
    <div class="grid g4">
      <label class="f">Especie<span class="ac"><input data-ac="esp" autocomplete="off" value="${esc(espTxt)}" placeholder="Escribe un Pokémon"><span class="sug"></span></span>${bad}</label>
      <label class="f">Habilidad<span class="ac"><input data-ac="hab" autocomplete="off" value="${esc(g.hab)}" placeholder="Cualquiera"${dis}><span class="sug"></span></span></label>
      <label class="f">Tipo 1<select data-g="t1"${dis}>${opts(D.types,g.t1,'Cualquiera')}</select></label>
      <label class="f">Tipo 2<select data-g="t2"${dis}>${opts(D.types,g.t2,'Cualquiera')}</select></label>
    </div>
    <div class="grid g4" style="margin-top:8px">
      <label class="f">Región<select data-g="region"${dis}>${opts(D.regions,g.region,'Todas')}</select></label>
      ${cat('habitat')}${cat('cron')}${cat('comp')}
    </div>
    <div class="grid g4" style="margin-top:8px">
      <label class="f">Rango<select data-g="rango"${dis}>${opts(RANGOS,g.rango,'Todos')}</select></label>
      <label class="f">Etapa<select data-g="etapa"${dis}><option value="">Cualquiera</option>${etapaOpts}</select></label>
      ${cat('color')}
    </div>
    <div class="grid g4" style="margin-top:8px">
      <label class="f">Atributos<select data-g="attrMode">${modoOpts(g.attrMode||'max')}</select></label>
      <label class="f">Movimientos<select data-g="movMode">${modoOpts(g.movMode||'max')}</select></label>
      <label class="f">Entrenado<select data-g="ent">${opts(RANGOS,g.ent,'Predeterminado')}</select></label>
    </div>
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" id="g-go">Generar</button></div>
    <p class="note" style="text-align:center">${n} especie${n===1?'':'s'} posible${n===1?'':'s'}</p>
    <p class="note">Rango: especies de ese Rango en la BBDD (con «Todos», de cualquier Rango). Entrenado: Rango con el que sale la ficha, aunque la especie sea de otro. Movimientos: <b>Maxeado</b> = OverRanked con STAB, libre de daño con STAB, libre de estado con STAB y el resto de Rango igual o menor, tipo libre y clase según FUE/ENE; <b>Entrenado</b> = OverRanked de daño, estado del Rango, libre del Rango anterior con STAB y el resto de Rangos menores; <b>Sin entrenar</b> = 2 del Rango con STAB (al menos 1 de daño) y Forcejeo.</p></div>`;
  if(T.gen?.error) h+=`<div class="card"><p class="ko">${esc(T.gen.error)}</p></div>`;
  else if(T.gen?.f){ const f=T.gen.f, c=calc(f), dx=dexById.get(f.especie), nat=natMap.get(f.nat);
    h+=`<div class="card">${cnImg(f,true)}<h2>${esc(dexLabel(dx))} <span class="row">${c.tipos.map(chip).join(' ')}<span class="pill">${esc(dx[18])}</span></span></h2>
      <div class="stats"><div class="stat"><div class="k">Rango</div><div class="v">${rankChip(f.rango)}</div></div><div class="stat"><div class="k">PS</div><div class="v">${c.ps}</div></div><div class="stat"><div class="k">Iniciativa</div><div class="v">${c.ini}</div></div><div class="stat"><div class="k">Naturaleza</div><div class="v" style="font-size:16px">${esc(f.nat)}</div><div class="x">+${nat[2]} −${nat[3]} ${socialChip(nat[1])}</div></div><div class="stat"><div class="k">Habilidad</div><div class="v" style="font-size:16px">${esc(f.habilidad)}</div></div></div>
      <div class="tw" style="margin-top:10px"><table><thead><tr>${ATTR.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody><tr>${ATTR.map(k=>`<td class="tot" style="text-align:left">${c.A[k]} <span class="note">${f.attr[k].r?CODE[f.attr[k].r]:''}</span></td>`).join('')}</tr></tbody></table></div>
      <div class="res" style="margin-top:10px">${f.moves.filter(Boolean).map(id=>{const mi=moveInfo(f,id,c); const m=mi.m; return `<div class="r"><div><b>${esc(m[1])}</b> ${chip(m[2])} ${claseChip(m[3])} ${rankChip(m[5])}${ri(m[5])===ri(f.rango)+1?' <span class="pill">OverRanked</span>':''}</div><span class="pill">${mi.dice==='-'?'—':mi.dice+' + '+mi.atr}</span></div>`}).join('')}</div>
      <div class="row" style="margin-top:10px">${S.canWrite?'<button class="btn pri" data-act="gOpen">Guardar</button>':''}<button class="btn" id="g-go2">Regenerar</button></div>
      ${S.canWrite&&T.gSave?`<div class="row" style="margin-top:8px"><span class="note">Guardar en:</span><button class="btn" data-act="genSave" data-to="suelto">Mis Fichas</button><button class="btn${T.gDest==='jug'?' pri':''}" data-act="gDest" data-to="jug">En Entrenador</button>${isMaster()?`<button class="btn${T.gDest==='npc'?' pri':''}" data-act="gDest" data-to="npc">En NPC</button><button class="btn" data-act="genSave" data-to="salvaje">Pokémon Salvaje</button>`:''}</div>`:''}
      ${S.canWrite&&T.gSave&&T.gDest?`<div class="row" style="margin-top:8px"><select id="gen-asig" aria-label="Entrenador donde guardar">${gDestinos(T.gDest)}</select><button class="btn pri" data-act="genAsig">Guardar aquí</button></div>`:''}</div>`; }
  return h;
}
/* Modo incógnito (Master): todas las tiradas de Dados salen en secreto y la página se pone morada */
let INCOG=(()=>{ try{ return localStorage.getItem('pkrpg.incog')==='1'; }catch(_){ return false; } })();
function setIncog(v){ INCOG=!!v; try{ localStorage.setItem('pkrpg.incog',INCOG?'1':'0'); }catch(_){} applyIncog(); }
function applyIncog(){ const on=INCOG&&isMaster(); document.body.classList.toggle('incog',on); const b=document.getElementById('dincog'); if(b){ b.setAttribute('aria-pressed',on); b.textContent='Modo incógnito: '+(on?'activado':'desactivado'); } }
const rollSec=sec=>!!sec||(isMaster()&&INCOG);
function toolDados(){
  return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Dados</h2>${isMaster()?`<button class="btn incog-btn" id="dincog" aria-pressed="${INCOG&&isMaster()}">Modo incógnito: ${INCOG&&isMaster()?'activado':'desactivado'}</button>`:''}</div><div class="row">${['1d100','1d20','1d4','1d6','1d8','1d10','2d6'].map(x=>`<button class="btn" data-dice="${x}">${x}</button>`).join('')}</div>
  <div class="row" style="margin-top:10px"><label class="f" style="flex:1">Expresión<input id="dexpr" placeholder="3d6+2" value=""></label><button class="btn pri" id="droll" style="align-self:end">Tirar</button></div>
  <div class="row dmg-row" style="margin-top:10px"><label class="f">Ponderación<input class="dmg-box" type="number" id="dpond" step="any" aria-label="Ponderación"></label><label class="f">Base (1–24)<input class="dmg-box" type="number" id="ddmg" min="1" max="24"></label><label class="f">Clase de Dado<span id="ddmgout" class="pill dmg-box">—</span></label><div class="row dmg-acts"><button class="btn" id="ddmgroll">Tirar ese dado</button></div></div>
  <div class="card"><h2>Historial de la mesa</h2>${histHTML(40)}</div>`;
}
function rollExpr(s){
  s=s.replace(/\s+/g,'').toLowerCase(); if(!/^[0-9d+\-]+$/.test(s)) return null;
  let tot=0, parts=[];
  for(const tok of s.match(/[+\-]?[^+\-]+/g)||[]){ const sg=tok[0]==='-'?-1:1; const t=tok.replace(/^[+\-]/,'');
    if(t.includes('d')){ const [n,f]=t.split('d').map(Number); if(!(f>0)||(n||1)>100) return null; const r=rollDice(`${n||1}d${f}`); tot+=sg*r.t; parts.push(`${sg<0?'−':''}${t}[${r.r.join(',')}]`); }
    else { tot+=sg*Number(t); parts.push(`${sg<0?'−':'+'}${t}`); } }
  return {txt:`${s}: ${parts.join(' ')}`,tot};
}
function bindTool(){
  const on=(id,ev,fn)=>{const e=document.getElementById(id); if(e) e.addEventListener(ev,fn);};
  on('t-atk','change',e=>{T.atk=e.target.value;T.mv='';T.roll=null;renderSheet();});
  on('t-mv','change',e=>{T.mv=e.target.value;T.roll=null;renderSheet();});
  on('t-ex','change',e=>{T.ex=num(e.target.value);renderSheet();});
  on('t-roll','click',()=>{doRoll();renderSheet();});
  on('t-addriv','click',()=>{T.riv.push({k:'',t1:'',t2:'',vit:0,sab:0}); renderSheet();});
  document.querySelectorAll('[data-rmriv]').forEach(b=>b.addEventListener('click',()=>{T.riv.splice(num(b.dataset.rmriv),1); T.roll=null; renderSheet();}));
  on('t-tie','click',()=>{doTie();renderSheet();});
  document.querySelectorAll('[data-riv]').forEach(el=>el.addEventListener('change',e=>{const [i,k]=e.target.dataset.riv.split('.'); T.riv[i][k]=e.target.type==='number'?num(e.target.value):e.target.value; renderSheet();}));
  document.querySelectorAll('[data-ini]').forEach(el=>el.addEventListener('change',e=>{const k=e.target.dataset.ini; e.target.checked?T.ini.add(k):T.ini.delete(k); renderSheet();}));
  document.querySelectorAll('[data-fl]').forEach(el=>el.addEventListener('change',e=>{T.fl[e.target.dataset.fl]=e.target.value; renderSheet();}));
  document.querySelectorAll('[data-dfl]').forEach(el=>el.addEventListener('change',e=>{T.dfl[e.target.dataset.dfl]=e.target.value; T.dpage=0; renderSheet();}));
  document.querySelectorAll('[data-msort]').forEach(b=>b.addEventListener('click',()=>{ const c=b.dataset.msort; if(T.msort.col!==c) T.msort={col:c,dir:1}; else T.msort.dir=T.msort.dir===1?-1:T.msort.dir===-1?0:1; renderSheet(); }));
  document.querySelectorAll('[data-g]').forEach(el=>el.addEventListener('change',e=>{ const k=e.target.dataset.g, v=e.target.value; if(k==="especie"){ const t=v.trim(); T.g.espTxt=t; T.g.especie=t?(dexByLabel.get(t)||""):""; } else T.g[k]=v; renderSheet(); }));
  /* Texto predictivo de Especie y Habilidad: las sugerencias cambian con cada letra */
  document.querySelectorAll('input[data-ac]').forEach(inp=>{
    const kind=inp.dataset.ac, box=inp.parentElement.querySelector('.sug'); let idx=0, items=[];
    const items_=()=>kind==='esp'?D.dex.filter(r=>isMaster()||visFor(r[0])).map(r=>dexLabel(r)):D.hab.map(r=>r[0]);
    const draw=()=>{ const q=deacc(inp.value.trim()).toLowerCase(); items=q?items_().filter(x=>deacc(x).toLowerCase().includes(q)).slice(0,8):[]; idx=0;
      box.innerHTML=items.map((x,i)=>`<button type="button" data-pick="${esc(x)}"${i===0?' class="on"':''}>${esc(x)}</button>`).join(''); };
    const pick=v=>{ box.innerHTML=''; inp.dataset.done='1'; if(kind==='hab') T.g.hab=v; else T.g.espTxt=v; renderSheet(); };
    inp.addEventListener('input',()=>{ if(kind==='hab') T.g.hab=inp.value; else T.g.espTxt=inp.value; draw(); });
    inp.addEventListener('keydown',e=>{ const bs=[...box.querySelectorAll('button')];
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){ if(!bs.length) return; e.preventDefault(); idx=(idx+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length; bs.forEach((b,i)=>b.classList.toggle('on',i===idx)); }
      else if(e.key==='Enter'){ e.preventDefault(); const b=bs[idx]; if(b) pick(b.dataset.pick); else if(kind==='esp'&&espCands(inp.value).length===1) pick(dexLabel(espCands(inp.value)[0])); }
      else if(e.key==='Escape') box.innerHTML=''; });
    inp.addEventListener('blur',()=>{ setTimeout(()=>{ box.innerHTML=''; },150);
      if(kind==='esp'&&inp.isConnected&&!inp.dataset.done){ const v=inp.value.trim(); if(v!==(T.g.espTxt||'').trim()){ T.g.espTxt=v; renderSheet(); } } });
    box.addEventListener('mousedown',e=>{ if(e.target.closest('button[data-pick]')) e.preventDefault(); });
    box.addEventListener('click',e=>{ const b=e.target.closest('button[data-pick]'); if(b) pick(b.dataset.pick); });
  });
  on('g-go','click',()=>{generate();renderSheet();}); on('g-go2','click',()=>{generate();renderSheet();});
  document.querySelectorAll('[data-ge]').forEach(el=>el.addEventListener('change',e=>{ T.ge[e.target.dataset.ge]=e.target.value; renderSheet(); }));
  on('ge-go','click',()=>{generarEntrenador();renderSheet();}); on('ge-go2','click',()=>{generarEntrenador();renderSheet();});
  on('mq','change',e=>{T.q=e.target.value;renderSheet();});
  on('hq','change',e=>{T.hq=e.target.value;renderSheet();});
  on('useM','change',e=>{ T.useM=e.target.value; });
  on('pq','change',e=>{ T.pq=e.target.value; if(T.pq.trim()){ T.pfl.e=''; T.pfl.g=''; } renderSheet(); const i=$('#pq'); if(i){ i.focus(); i.setSelectionRange(i.value.length,i.value.length); } }); /* al buscar, Etapa y Grupo pasan a «Todo» */ on('rq','change',e=>{T.rq=e.target.value;renderSheet();});
  document.querySelectorAll('[data-pfl]').forEach(el=>el.addEventListener('change',e=>{ const k=e.target.dataset.pfl; T.pfl[k]=e.target.value; if(k==='e') T.pfl.g=''; renderSheet(); }));
  document.querySelectorAll('[data-hfl]').forEach(el=>el.addEventListener('change',e=>{T.hfl[e.target.dataset.hfl]=e.target.value; renderSheet();}));
  document.querySelectorAll('[data-rfl]').forEach(el=>el.addEventListener('change',e=>{T.rfl[e.target.dataset.rfl]=e.target.value; renderSheet();}));
  const cyc=(st,c)=>{ if(String(st.col)!==String(c)){ st.col=c; st.dir=1; } else st.dir=st.dir===1?-1:st.dir===-1?0:1; };
  document.querySelectorAll('[data-hsort]').forEach(b=>b.addEventListener('click',()=>{ cyc(T.hsort,b.dataset.hsort); renderSheet(); }));
  document.querySelectorAll('[data-rsort]').forEach(b=>b.addEventListener('click',()=>{ cyc(T.rsort,b.dataset.rsort); renderSheet(); }));
  document.querySelectorAll('[data-psort]').forEach(b=>b.addEventListener('click',()=>{ cyc(T.psort,b.dataset.psort); renderSheet(); }));
  on('dq','change',e=>{T.dq=e.target.value;T.dpage=0;renderSheet();});
  const quien=()=> (S.players[S.uid]?.alias||S.me?.name||'Dados');
  document.querySelectorAll('[data-dice]').forEach(b=>b.addEventListener('click',()=>{const r=rollExpr(b.dataset.dice); logRoll(quien(),r.txt,r.tot,rollSec(false));}));
  on('droll','click',()=>{const v=$('#dexpr').value; const r=rollExpr(v); if(!r){ $('#dexpr').setCustomValidity('Usa el formato 2d6+3'); $('#dexpr').reportValidity(); return;} logRoll(quien(),r.txt,r.tot,rollSec(false));});
  on('dincog','click',()=>setIncog(!(INCOG&&isMaster())));
  on('expRoot','click',e=>{ const t=e.target.closest('[data-exptab],[data-expopen],[data-expact],[data-expdel]'); if(!t) return;
    if(t.dataset.exptab){ EXP_TAB=t.dataset.exptab; render(); return; }
    if(t.dataset.expopen){ const k=t.dataset.expopen; EXP_OPEN.has(k)?EXP_OPEN.delete(k):EXP_OPEN.add(k); render(); return; }
    if(t.dataset.expdel!==undefined){ expDel(EXP_TAB,num(t.dataset.expdel)); render(); return; }
    if(t.dataset.expact==='addcol'){ const i=document.getElementById('expNewCol'); if(expAdd(EXP_TAB,i&&i.value)) render(); return; }
    if(t.dataset.expact==='reset'){ expClear(); render(); return; }
    if(t.dataset.expact==='apply'){ expApply(); } });
  on('expRoot','change',e=>{ const i=e.target; if(i.dataset&&i.dataset.expren!==undefined){ expRen(EXP_TAB,num(i.dataset.expren),i.value); render(); return; } if(!i.dataset||!i.dataset.expkey) return; expSet(EXP_TAB,i.dataset.expkey,i.dataset.expcol,i.value); render(); });
  applyIncog();
  document.querySelectorAll('[data-asig-kind]').forEach(b=>b.addEventListener('click',()=>openAsig(b.dataset.asigKind,b.dataset.asigId)));
  on('ddmg','input',e=>{$('#ddmgout').textContent=e.target.value===''?'—':dice(clamp(num(e.target.value),1,24));});
  const tirarDado=sec=>{ const el=$('#ddmg'); if(el.value===''){ el.setCustomValidity('Ingresa la Base (1–24)'); el.reportValidity(); return; } el.setCustomValidity(''); const n=clamp(num(el.value),1,24); const r=rollExpr(dice(n)); const pv=$('#dpond').value; const tot=pv===''?r.tot:r.tot*num(pv); logRoll(quien(),'Base '+n+(pv===''?'':' × '+num(pv))+' → '+r.txt,tot,rollSec(sec)); };
  on('ddmgroll','click',()=>tirarDado(false));
}

/* ---------- combate ---------- */
const PEN={Starter:0,Beginner:10,Amateur:20,Elite:30,Master:40,Legend:40};
const CB={exists:false,parts:[],snaps:{},ties:{},last:null,lastFx:{},ronda:0,rondaLog:null,cond:{},voto:null,eq:{},acted:null,tn:null};
const CBU={atk:'',mv:'',bon:{},picking:false,targets:[],colFor:''};
let cbChain=Promise.resolve();
function cbWrite(fields,full){
  for(const [k,v] of Object.entries(fields)){ if(!full&&['snaps','ties','lastFx','cond','eq'].includes(k)) CB[k]={...(CB[k]||{}),...v}; else CB[k]=v; }
  cbChain=cbChain.then(async()=>{ try{
      const ref=S.db.doc('combate/actual');
      if(full||!CB.exists){ await ref.set({parts:CB.parts,snaps:CB.snaps,ties:CB.ties,last:CB.last,lastFx:CB.lastFx,ronda:num(CB.ronda),rondaLog:CB.rondaLog||null,cond:CB.cond||{},voto:CB.voto||null,eq:CB.eq||{},acted:CB.acted||null,tn:CB.tn||null,undoStack:CB.undoStack||[],react:JSON.stringify(CB.react||{})}); CB.exists=true; }
      else { const up={...fields}; for(const k of ['cond','eq']) if(k in up) up[k]=CB[k]; if('react' in up) up.react=JSON.stringify(CB.react||{}); await ref.update(up); } /* condición y equipos se mandan completos */
      setStatus('Guardado');
    }catch(e){ onWriteError(e); } });
}
const snapOf=f=>{ const o=structuredClone(f); delete o.img; return o; };
/* Miniatura chica (96 px) para que los participantes vean al Master solo en combate o Concurso */
function miniatura(cv){ const sc=Math.min(1,96/Math.max(cv.width,cv.height)); const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(cv.width*sc)); c.height=Math.max(1,Math.round(cv.height*sc)); c.getContext('2d').drawImage(cv,0,0,c.width,c.height); return c.toDataURL('image/jpeg',0.7); }
/* Imagen de quien usa un movimiento: jugadores desde su ficha; Master desde la miniatura de la copia de combate o Concurso */
/* Imágenes predefinidas (sin imagen propia): Entrenadores → Character.png, Pokémon → Undefined.png (la versión de Claude las incrusta) */
const PH_CHR='/character.png', PH_UND='/undefined.png';
/* Imagen de la especie: public/pokes/<ID de la Pokédex>.png (p. ej. P0026_3.png) */
const POKES_BASE='/pokes/';
const speciesImg=f=>{ const dx=f&&f.tipo==='P'?dexById.get(f.especie):null; return dx?`${POKES_BASE}${dx[0]}.png`:''; };
const imgDe=f=>f&&f.tipo==='E'?(f.img||f.imgMini||PH_CHR):((f&&(f.img||f.imgMini))||speciesImg(f)||PH_UND);
const cnImg=(f,big)=>`<img class="cnimg${big?' big':''}" src="${esc(imgDe(f))}" onerror="this.onerror=null;this.style.visibility='hidden'" alt="">`;
const cnImgs=(p,s,big)=>`<div class="cnimgs">${[s.p1,s.p2].map(id=>{ const y=p.team.find(z=>z.id===id); return y?cnImg(y.f,big):''; }).join('')}</div>`;
function fotoDeKey(k){ if(!k) return ''; const [src,uid,id]=k.split('|');
  return imgDe(src==='jug'?(S.fichas[uid]||{})[id]:(isMaster()?S.master[id]:(CB.snaps[k]||(CN.snaps[k]||{}).e))); }
/* Especie junto al nombre: Pokémon por su especie; Entrenador */
const statsCombate=f=>{ const c=calc(f); return `Vel ${c.vel} ft · Esquiva ${pct(c.esq)} · Temple ${pct(c.tem)}`; };
const especieTxt=f=>f.tipo==='E'?'Entrenador':(dexById.get(f.especie)?dexLabel(dexById.get(f.especie)):'Pokémon');
const inCombat=k=>CB.parts.includes(k);
function combatant(k){ if(!k) return null; const [src,uid,id]=k.split('|'); const ref={src,uid:uid||null,id};
  let f = src==='master' ? (isMaster()? S.master[id] : CB.snaps[k]) : (S.fichas[uid]||{})[id];
  if(f) CKEY.set(f,k);
  return f?{...ref,key:k,f}:null; }
function ownerLabel(x){ return x.src==='master'?'Master':(S.players[x.uid]?.alias||''); }
function saveFicha(ref,f){
  putF(ref,f);
  if(S.open&&S.open.src===ref.src&&S.open.id===ref.id) S.cur=structuredClone(f);
  queueSave(pathOf(ref),structuredClone(f),250);
  const k=refKey(ref); if(ref.src==='master'&&inCombat(k)) cbWrite({snaps:{[k]:snapOf(f)}});
}
/* Guarda una ficha en combate aunque sea de otro jugador o del Master (colisión, residuales, efectos) */
function saveAny(x,f){
  if(canEditRef(x)){ saveFicha(x,f); return; }
  if(!S.canWrite||!inCombat(x.key)) return;
  if(x.src==='master') cbWrite({snaps:{[x.key]:snapOf(f)}}); else putF(x,f);
  if(S.open&&S.open.src===x.src&&S.open.id===x.id) S.cur=structuredClone(f);
  const sb=window.__sb; if(!sb) return;
  setStatus('Guardando…');
  sb.rpc('guardar_ficha_combate',{fid:x.id,nueva:snapOf(f)}).then(({error})=>{ if(error) onWriteError({code:'invalid_argument',message:error.message}); else setStatus('Guardado'); });
}
const BTX=[]; /* Bayas activadas desde el último golpe (connectHit las muestra en el resultado) */
function mutate(key,fn){ const x=combatant(key); if(!x) return null; const f=structuredClone(x.f); CKEY.set(f,key); const out=fn(f); const bt=inCombat(key)?bayaCheck(f):''; if(bt){ BTX.push(bt); logRoll(charName(f),bt,null); } saveAny(x,f); return out; }
function canGlove(x){ if(!S.canWrite||!x) return false; return isMaster() || (x.src==='jug'&&x.uid===S.uid); }
function toggleGlove(k){
  const [src,uid,id]=k.split('|'); if(!canGlove({src,uid:uid||null,id})) return;
  let parts=[...CB.parts], snaps={...CB.snaps};
  if(parts.includes(k)){ parts=parts.filter(x=>x!==k); delete snaps[k]; }
  else { parts.push(k); const c=combatant(k); if(c&&c.src==='master') snaps[k]=snapOf(c.f); }
  const entra=!CB.parts.includes(k);
  if(!entra){ const c0=combatant(k); if(c0&&c0.f.regen) mutate(k,f=>{ delete f.regen; }); }
  if(isMaster()) cbWrite({parts,snaps},true); else cbWrite({parts});
  if(entra){ const c=combatant(k); const h=c?c.f.habilidad:'';
    if(/^(Aclimatacion|Esclusadeaire|Prediccion)$/.test(h)) prediccion(); }
  else { for(const cls of ['clima','campo','entorno']){ const c=(CB.cond||{})[cls]; if(c&&c.by===k&&c.r==null){ setCond(cls,''); logRoll('Condición',`${c.n} termina: su causante salió del combate.`,null); } }
    prediccion(); }
  render();
}
function enMesaOn(x){ return x.src==='master'?x.f.enMesa===true:x.f.enMesa!==false; }
function mesaBtn(x){ const on=enMesaOn(x); return `<button class="mesa-tog" data-mesa="${esc(refKey(x))}" aria-pressed="${on}" title="${on?'Quitar de la Mesa de la campaña':'Mostrar en la Mesa de la campaña'}">${on?'En Mesa':'+ Mesa'}</button>`; }
function toggleMesa(k){ const x=refByKey(k); if(!x||!S.canWrite||!((x.src==='jug'&&x.uid===S.uid)||isMaster())) return; const nf=structuredClone(x.f); nf.enMesa=!enMesaOn(x); saveFicha({src:x.src,uid:x.uid,id:x.id},nf); }
function gloveBtn(k){ const on=inCombat(k); return `<button class="glove" data-glove="${esc(k)}" aria-pressed="${on}" title="${on?'Quitar del combate':'Agregar al combate'}" aria-label="${on?'Quitar del combate':'Agregar al combate'}">🥊</button>`; }
function combatants(){ return CB.parts.map(combatant).filter(Boolean); }
/* Indefenso: mientras quien lo tiene está en combate, todo movimiento golpea y nadie puede esquivar */
function indefensoEnCombate(){ return combatants().find(t=>habRowsOf(t.f,['Siempre']).some(r=>r[5]==='siempreGolpea'))||null; }
/* Quién ya usó su Acción en la ronda (se reinicia sola al cambiar de ronda) */
const actedKeys=()=>CB.acted&&num(CB.acted.r)===num(CB.ronda)?(CB.acted.k||[]):[];
/* tn: {r, prest:[quien tomó prestada la Acción de la ronda siguiente], extra:[quien puede atacar otra vez], debt:{clave: rondas que empezará sin Acción}} */
function TN(){ const t=CB.tn||{}; const same=num(t.r)===num(CB.ronda); return {r:num(CB.ronda),prest:same?[...(t.prest||[])]:[],extra:same?[...(t.extra||[])]:[],colLibre:same?[...(t.colLibre||[])]:[],cambio:same?[...(t.cambio||[])]:[],recu:Object.fromEntries(Object.entries(t.recu||{}).filter(([,v])=>v&&num(v.r)===num(CB.ronda))),debt:{...(t.debt||{})}}; }
function markActed(k){ if(!k) return; const t=TN(); if(t.extra.includes(k)){ t.extra=t.extra.filter(x=>x!==k); cbWrite({tn:t}); return; } /* Esquiva crítica: este ataque no gasta la Acción */
  const ks=actedKeys(); if(!ks.includes(k)) cbWrite({acted:{r:num(CB.ronda),k:[...ks,k]}}); }
function esquivaCritica(k){ if(!inCombat(k)) return 'Esquiva crítica.'; if(actedKeys().includes(k)){ unAct(k); return 'Esquiva crítica: recupera su Acción y puede atacar otra vez esta ronda.'; }
  const t=TN(); t.extra=[...new Set([...t.extra,k])]; cbWrite({tn:t}); return 'Esquiva crítica: su próximo ataque de esta ronda no gasta la Acción, así que puede atacar otra vez.'; }
/* Estado de Acción (2026-12-21): Acción adicional = escudo que evita gastar la siguiente acción; si ya estaba gastada, la recupera */
function accionAdicional(k){ if(!inCombat(k)) return ''; if(actedKeys().includes(k)){ unAct(k); return 'Acción adicional: recupera su Acción de esta ronda.'; } const t=TN(); t.extra=[...new Set([...t.extra,k])]; cbWrite({tn:t}); return 'Acción adicional: su próxima acción de esta ronda no se gasta.'; }
/* 1 natural: pierde una Acción adicional si la tiene; si no, pierde la Acción de la ronda siguiente (Acción agotada +1) */
function accionPerdida(k){ if(!inCombat(k)) return ''; const t=TN(); if(t.extra.includes(k)){ t.extra=t.extra.filter(x=>x!==k); cbWrite({tn:t}); return 'Pierde la Acción adicional.'; } t.debt[k]=num(t.debt[k])+1; cbWrite({tn:t}); return 'Pierde la Acción de la ronda siguiente (Acción agotada +1).'; }
/* Marcas de Estado de Acción en la tarjeta de Iniciativa */
function cbMarksHTML(x){ const t=TN(), k=x.key; let h=''; if(x.f.vengR) h+='<span class="pill" style="background:#7b2cbf;color:#fff;border:1px solid #5a1d91" title="Modo Venganza: acumula daño hasta el final de la siguiente ronda">Venganza</span>'; if(x.f.cargado) h+='<span class="pill" style="background:#f2c744;color:#222;border:1px solid #b08d00" title="El siguiente movimiento Eléctrico causa el doble de daño, falle o no">Cargado</span>'; if(atrapadoF(x.f)) h+='<span class="pill" title="No puede cambiar de Pokémon hasta que caiga debilitado o se quite el efecto">Atrapado</span>'; if(t.extra.includes(k)) h+='<span class="pill sel" title="Su próxima acción de esta ronda no se gasta">Acción adicional</span>'; if(x.f.regen&&x.f.regen.arr) h+='<span class="pill" title="Recupera PS al final de cada ronda mientras esté Atrapado">Regenerando · mientras Atrapado</span>'; else if(x.f.regen&&num(x.f.regen.hasta)>=num(CB.ronda)) h+=`<span class="pill" title="Recupera PS al final de cada ronda">Regenerando · ${num(x.f.regen.hasta)-num(CB.ronda)+1} ronda${num(x.f.regen.hasta)-num(CB.ronda)+1>1?'s':''}</span>`; if(recuOf(k)) h+=`<span class="pill sel" title="Puede usar de nuevo el mismo movimiento sin gastar otra Acción">Recurrente</span>`; if(t.prest.includes(k)) h+='<span class="pill" title="Usó la Acción de la ronda siguiente">Acción prestada</span>'; const dz=num(t.debt[k]); const ap=dz>0?` +${dz}`:''; h+=actedKeys().includes(k)?`<span class="pill" title="Ya usó su Acción esta ronda">Acción agotada${ap}</span>`:`<span class="pill" title="Puede actuar esta ronda">Acción libre${ap}</span>`; return h; }
/* Cambiar: solo Pokémon con Entrenador; con Acción libre, o debilitado (0 PS) aunque ya no tenga Acción */
const atrapadoF=f=>!!(f&&(f.atrapado||f.estF==='Aprisionado'||f.estM==='Aprisionado')); /* Atrapado (2026-12-27): por Bastión Final o Arraigo, o mientras esté Aprisionado */
function cbCambiarBtn(x){ if(x.f.tipo!=='P'||!x.f.entrenador||!canGlove(x)||!CB.parts.length) return ''; const c=calc(x.f); if(recuOf(x.key)&&c.act>0) return ''; /* Recurrente: primero repite o renuncia */ if(atrapadoF(x.f)&&c.act>0) return ''; if(actedKeys().includes(x.key)&&c.act>0&&!TN().cambio.includes(x.key)) return ''; return `<button class="btn sm" data-cb="cambiar" data-k="${esc(x.key)}">Cambiar</button>`; }
function cbCambiarModal(k){
  const x=combatant(k); if(!x||x.f.tipo!=='P') return;
  if(atrapadoF(x.f)&&calc(x.f).act>0){ showBanner('Está Atrapado: no puede cambiar de Pokémon hasta que caiga debilitado o se quite el efecto.'); return; }
  const zero=calc(x.f).act<=0||TN().cambio.includes(k);
  const cands=teamOf({src:x.src,uid:x.uid||null,id:x.f.entrenador}).filter(p=>refKey(p)!==k&&!inCombat(refKey(p))&&p.f.lugar!=='caja');
  if(!cands.length){ showBanner('No hay otro Pokémon de este Entrenador disponible fuera del combate.'); return; }
  const opts=cands.map(p=>`<label class="row" style="gap:6px"><input type="radio" name="cbcamb" value="${esc(refKey(p))}"> ${esc(charName(p.f))} <span class="note">(${esc(especieTxt(p.f))})</span></label>`).join('');
  const m=modalOpen(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cb-camb-t"><h3 id="cb-camb-t">Cambiar a ${esc(charName(x.f))}</h3><p class="note">${zero?'Sale debilitado y no gasta Acción.':'Gasta la Acción de este Pokémon.'} El que entra llega sin Acción y calcula su propia Iniciativa.</p>${opts}<div class="row modal-acts"><button class="btn" data-m="x">Cancelar</button><button class="btn pri" data-m="ok" disabled>Cambiar</button></div></div>`);
  m.querySelector('[data-m="x"]').onclick=()=>m.remove();
  m.querySelectorAll('input[name="cbcamb"]').forEach(i=>i.onchange=()=>{ m.querySelector('[data-m="ok"]').disabled=false; });
  m.querySelector('[data-m="ok"]').onclick=()=>{ const sel=m.querySelector('input[name="cbcamb"]:checked'); if(!sel) return; cambiarPokemon(k,sel.value,zero); m.remove(); };
}
/* Sale uno del combate y entra otro del mismo Entrenador: el que entra llega sin Acción; reinician sus contadores de repetición */
function cambiarPokemon(outK,inK,zero){
  const out=combatant(outK), inn=combatant(inK); if(!out||!inn||!inCombat(outK)) return;
  pushUndo();
  mutate(outK,f=>{ f.rep={}; });
  mutate(inK,f=>{ f.rep={}; f.entroR=num(CB.ronda)+1; }); /* el cambio gasta su Acción: su primera ronda para actuar es la siguiente (Sorpresa/Escaramuza) */
  const parts=CB.parts.map(k=>k===outK?inK:k);
  const snaps={...CB.snaps}; delete snaps[outK]; if(inn.src==='master') snaps[inK]=snapOf(inn.f);
  const ks=actedKeys().filter(x=>x!==outK&&x!==inK); if(!zero) ks.push(outK);
  const t=TN(); t.extra=t.extra.filter(x=>x!==outK); t.prest=t.prest.filter(x=>x!==outK); t.cambio=t.cambio.filter(x=>x!==outK); delete t.debt[outK]; delete t.recu[outK];
  cbWrite({parts,snaps,acted:{r:num(CB.ronda),k:[...ks,inK]},tn:t},true);
  logRoll(charName(out.f),`Cambia ${charName(out.f)} por ${charName(inn.f)}${zero?' (debilitado)':''}`,null); renderSheet();
}
/* Deshacer (2026-12-21): antes de cada cambio (Ataque, Colisión, Comandar, Cambiar, Curar/Dañar) se guarda el estado; se conservan los últimos 2 */
function undoSnap(){ const fichas={}; CB.parts.forEach(k=>{ const c=combatant(k); if(c) fichas[k]=snapOf(c.f); });
  return {parts:[...CB.parts],snaps:structuredClone(CB.snaps||{}),ties:structuredClone(CB.ties||{}),last:structuredClone(CB.last),lastFx:structuredClone(CB.lastFx||{}),ronda:CB.ronda,acted:structuredClone(CB.acted),tn:structuredClone(CB.tn),react:structuredClone(CB.react||{}),cond:structuredClone(CB.cond||{}),eq:structuredClone(CB.eq||{}),fichas}; }
function pushUndo(){ CB.undoStack=[...(CB.undoStack||[]),undoSnap()].slice(-2); cbWrite({undoStack:CB.undoStack},true); }
/* Deshacer: vuelve al estado anterior al último cambio; después no se puede deshacer de nuevo */
function undoLast(){ const st=CB.undoStack||[]; if(!st.length) return; const s=st[st.length-1];
  const imgs={}; Object.keys(s.fichas).forEach(k=>{ const c=combatant(k); imgs[k]=c?c.f.img:undefined; });
  CB.parts=s.parts; CB.snaps=s.snaps; CB.ties=s.ties; CB.last=s.last; CB.lastFx=s.lastFx; CB.ronda=s.ronda; CB.acted=s.acted; CB.tn=s.tn; CB.react=s.react; CB.cond=s.cond; CB.eq=s.eq; CB.undoStack=[];
  cbWrite({parts:CB.parts,snaps:CB.snaps,ties:CB.ties,last:CB.last,lastFx:CB.lastFx,ronda:CB.ronda,acted:CB.acted,tn:CB.tn,react:CB.react,cond:CB.cond,eq:CB.eq,undoStack:[]},true);
  Object.entries(s.fichas).forEach(([k,f])=>{ const [src,uid,id]=k.split('|'); const ff={...structuredClone(f)}; if(imgs[k]) ff.img=imgs[k]; saveAny({src,uid:uid||null,id,key:k},ff); });
  showBanner('Se deshizo el último cambio de combate.'); renderSheet(); }
/* Confirmación común de Deshacer, Terminar combate y Finalizar Ronda: oculta los tres botones y muestra Cancelar (gris) y Confirmar (rojo) */
function cbAsk(msg,yes){ document.querySelectorAll('[data-cb="undo"],[data-cb="end"],[data-cb="round"]').forEach(e=>e.hidden=true); const sp=$('#cbConfirm'); if(sp) sp.innerHTML=`<span class="note">${esc(msg)}</span> <button class="btn sm" data-cb="cbNo">Cancelar</button> <button class="btn sm pri" data-cb="${yes}">Confirmar</button>`; }
function cbClearConfirm(){ const sp=$('#cbConfirm'); if(sp) sp.innerHTML=''; document.querySelectorAll('[data-cb="undo"],[data-cb="end"],[data-cb="round"]').forEach(e=>e.hidden=false); }
function unAct(k){ const ks=actedKeys(); if(ks.includes(k)) cbWrite({acted:{r:num(CB.ronda),k:ks.filter(x=>x!==k)}}); }
/* Colisionar gasta la Acción; si ya la usó, toma prestada la de la ronda siguiente (solo una a la vez) */
const puedeColisionar=k=>!(actedKeys().includes(k)&&TN().prest.includes(k));
function accionColision(k){ if(!actedKeys().includes(k)){ markActed(k); return ''; } const t=TN(); t.prest=[...new Set([...t.prest,k])]; t.debt[k]=num(t.debt[k])+1; cbWrite({tn:t}); return 'Ya había usado su Acción: toma prestada la de la ronda siguiente.'; }
/* Aturdido: quita la Acción. Si ya la usó, empieza la ronda siguiente sin Acción; si además la tenía prestada, dura una ronda más */
function aturdir(k,f){ if(!k||!inCombat(k)) return ''; const cur=num(CB.ronda); let hasta=cur, msg='pierde su Acción de esta ronda';
  if(!actedKeys().includes(k)) markActed(k);
  else { const t=TN(); const pres=t.prest.includes(k); t.debt[k]=num(t.debt[k])+1; cbWrite({tn:t}); hasta=cur+(pres?2:1); msg=pres?'ya tenía prestada la Acción siguiente: queda Aturdido una ronda más y pierde la Acción de la ronda que sigue':'ya usó su Acción: empieza la ronda siguiente sin Acción'; }
  f.estFx={...(f.estFx||{}),M:{...((f.estFx||{}).M||{}),hasta}}; return msg; }
const iAmIn=()=> isMaster() || CB.parts.some(k=>k.startsWith(`jug|${S.uid}|`));
/* Reacción: una miniacción por ronda (sin gastar la Acción). Se pide con «Reacción» en el Orden de iniciativa (solo Master).
   Bloquea su uso la ronda en que se pide y la siguiente (hasta = ronda + 1). Expira al terminar la ronda si no se usó. */
const reactOf=k=>{ const r=(CB.react||{})[k]; return r&&typeof r==='object'?r:null; };
const reactActive=k=>{ const r=reactOf(k); return !!(r&&r.mv&&num(r.r)===num(CB.ronda)); };
const reactLocked=k=>{ const r=reactOf(k); return !!(r&&(r.st==='usada'||r.st==='cargando')); }; /* Usada/Cargando: no se puede usar; el estado cambia solo al Finalizar Ronda o al usar el movimiento */
const reactPrio=mv=>num((atkById.get(mv)||[])[8]);
/* Reflejar daño (2026-12-28): Contraataque/Manto Espejo devuelven 2x del daño recibido en la ronda; Represión Metal/Resarcimiento (solo Reacción) 1,5x del último golpe; Venganza acumula y devuelve 2x al final de la ronda siguiente */
const REFL={M0307:{cat:'fis'},M0638:{cat:'esp'},M0030:{tot:1.5},M0733:{tot:1.5},M0542:{venganza:true}};
function reactMoves(x){ return (x.f.moves||[]).filter(Boolean).map(id=>atkById.get(id)).filter(m=>m&&num(m[8])!==0&&!(['M0306','M0552'].includes(m[0])&&atrapadoF(x.f))); }
function canReact(x){ return !!(x&&canEditRef(x)&&inCombat(x.key)&&!reactActive(x.key)&&!reactLocked(x.key)&&!vengBloq(x)&&!(x.f.estF==='Aprisionado'||x.f.estM==='Aprisionado')&&reactMoves(x).length); } /* Aprisionado: pierde su Reacción (2026-12-27) */
/* Quita la reacción activa (al usarla o al cancelarla) y conserva el bloqueo: mv:null se escribe explícito */
function reactUsada(k,used){ const r=reactOf(k)||{}; const n={mv:null,pos:null,r:null,seq:null}; if(used) n.st='usada'; else if(r.st) n.st=r.st; cbWrite({react:{...(CB.react||{}),[k]:n}},true); } /* used: Reacción→Usada; cancelar solo limpia la selección */
function cbOrder(){ const ult=a=>num(CB.ronda)>0&&num(a.x.f.ultimoHasta)>=num(CB.ronda)?1:0; /* Último Lugar (M0742): actúa último en la ronda que lo recibe y en la siguiente */ const base=combatants().map(x=>{ const c=calc(x.f), b=cnIniBono(x); return {x,c:b?{...c,ini:c.ini+b}:c,cnb:b}; }).sort((a,b)=>(num(b.x.f.primero)===num(CB.ronda))-(num(a.x.f.primero)===num(CB.ronda))||ult(a)-ult(b)||b.c.ini-a.c.ini||(CB.ties[b.x.key]||0)-(CB.ties[a.x.key]||0)); /* Baya Chiri: actúa primero */
  const act=base.filter(a=>reactActive(a.x.key)); if(!act.length) return base;
  const rest=base.filter(a=>!reactActive(a.x.key)||reactPrio(reactOf(a.x.key).mv)===0);
  /* prioridad positiva arriba y negativa al final; entre varias, la de mayor valor primero y, en empate, quien se posicionó antes */
  const byVal=(p,q)=>reactPrio(reactOf(q.x.key).mv)-reactPrio(reactOf(p.x.key).mv)||num(reactOf(p.x.key).seq)-num(reactOf(q.x.key).seq);
  const tops=act.filter(a=>reactPrio(reactOf(a.x.key).mv)>0).sort(byVal), bots=act.filter(a=>reactPrio(reactOf(a.x.key).mv)<0).sort(byVal);
  return [...tops,...rest,...bots]; }
function targetMode(m){ const b=m[9], dist=String(m[10]);
  if(b==='Usuario'||dist==='Propio') return 'none';
  if(m[3]==='Estado'&&condDeMov(m)) return 'none'; /* crea un clima, campo o entorno */
  if(['Area','Oponentes','Equipo','Campo','Aliados'].includes(b)) return 'multi';
  if(/^(cono|l[ií]nea)/i.test(dist)) return 'multi'; /* Cono y Línea: se eligen varios objetivos, como Área */
  return 'single'; }
/* Categoría Sacrificio (2026-12-22): 1 PS y cambio manual; +5 a Colisionar. Sacrificio, Danza Lunar, Deseo Cura, Explosión, Autodestrucción y Bruma Explosiva */
const SACRIFICIO=new Set(['M0350','M0621','M0623','M0447','M0379','M0250']);
const hasCat=(m,c)=>String(m[13]||'').split(/[;,]\s*/).map(x=>x.trim().toLowerCase()).includes(c.toLowerCase());
/* Movimientos de tramo: Bis (2–3 usos), Recurrente (4–5), Multiple (más de 5). Su primer uso de la ronda que conecte y no sea esquivado no gasta la Acción y deja usar de inmediato el mismo movimiento (2026-12-28) */
const recTier=m=>hasCat(m,'Bis')||hasCat(m,'Recurrente')||hasCat(m,'Multiple');
/* tn.recu: {clave: {mv, r: ronda (la base mezcla los objetos y conserva los de rondas pasadas: solo valen los de la ronda actual), ts del ataque que lo dio, on: puede repetir ahora, us: [movimientos que ya lo dieron en la ronda]}} */
const recuOf=k=>{ const r=TN().recu[k]; return r&&r.on?r:null; };
/* el golpe que lo dio todavía espera a que el Blanco lo evada, colisione o lo reciba */
const recuEspera=k=>{ const r=recuOf(k), L=CB.last; return !!(r&&L&&L.ts===r.ts&&(L.res||[]).some(z=>combatant(z.key)&&!((CB.lastFx||{})[`${L.ts}|${z.key}`]||{}).done)); };
const recuDa=(k,mv)=>!((TN().recu[k]||{}).us||[]).includes(mv);
function recuAbre(k,mv,ts){ const t=TN(); t.recu[k]={mv,ts,r:num(CB.ronda),on:true,us:[...((t.recu[k]||{}).us||[]),mv]}; cbWrite({tn:t}); }
/* se usó la repetición, se renunció a ella o el primer golpe fue esquivado: se cierra y se gasta la Acción */
function recuCierra(k){ const t=TN(); if(!t.recu[k]||!t.recu[k].on) return false; t.recu[k]={...t.recu[k],on:false}; cbWrite({tn:t}); markActed(k); return true; }
function repOf(f,mv){ return f.rep&&f.rep.mv===mv?num(f.rep.n):0; }
function attackInfo(x,mv,reac){
  const f=x.f, c=calc(f), mi=moveInfo(f,mv,c); if(!mi) return null;
  const n=reac?num(f.rep&&f.rep.n):repOf(f,mv), rec=hasCat(mi.m,'Multiple')||mv==='M0000'; /* reacción: contador más alto de sus movimientos, sin cambiarlo */ /* Forcejeo no se penaliza por repetición */
  const sinRep=hkOf(c.em,/^sinRepeticion$/), menos=hkOf(c.em,/^repMenos$/).reduce((a,h)=>a+(hval(h.v)||1),0); /* Encadenado: no penaliza; Vistalince: penaliza como un movimiento de 1 Rango menos (mínimo Starter) */
  const mr=(f.movRep||{})[mv], libre=(f.repLibre&&n>0)||(f.sinRepHasta!=null&&num(f.sinRepHasta)>=num(CB.ronda)); /* Éter Máximo, Elixir y PP Más/Máximos */
  const RK=Object.keys(PEN), nivPen=RK[Math.max(0,RK.indexOf(mi.m[5])-menos-(mr==='menos'?1:0))]||mi.m[5];
  const pen = (rec||sinRep.length||libre||mr==='sin'?0:n*(PEN[nivPen]||0)); /* el −3 de OverRanked va en moveInfo */
  const od=f.orden||null; /* Sorpresa (M0526) y Escaramuza (M0090, 2026-12-27): 100 % la 1.ª ronda de combate y −20 % de la Precisión base por cada ronda que pase; no depende de cuántas veces se use */ const sor=(mv==='M0526'||mv==='M0090')&&inCombat(x.key)?100:null; const prec=sor!==null?clamp(sor+(od&&od.k==='apunta'?num(od.v):0),0,100):clamp(mi.prec-pen+(od&&od.k==='apunta'?num(od.v):0),0,100);
  let ic=clamp(num(f.ic)+num(c.em.ic)+(hasCat(mi.m,'Preciso')?1:0)+(/Preciso Aumentado/.test(String(mi.m[11]||''))?1:0)+(od&&od.k==='critico'?num(od.v):0),0,5);
  let critR=D.crit[ic]; let reR=typeof mi.m[12]==='number'?mi.m[12]:null;
  if(reR!==null&&c.em.cond&&c.em.cond.entorno==='Arcoíris'&&c.em.cond.aliado) reR=Math.min(1,reR*2); /* Arcoíris duplica el Rango Extra del equipo */
  if(reR!==null&&mi.hm.reMul!==null) reR=Math.min(1,reR*mi.hm.reMul); /* Dicha ×2, Potencia Bruta 0 */
  if(c.em.noCrit){ critR=0; if(reR!==null) reR=0; }
  return {x,f,c,mi,n,rec,pen,prec,ic,critR,reR,cg:!!f.cargado&&mi.tipo==='Electrico'};
}

/* ---------- efectos automáticos de los movimientos ---------- */
const EST_NAMES=D.estados.map(e=>e[0]);
const EST_RX=new RegExp('\\b('+EST_NAMES.join('|')+')\\b','g');
const FX_CACHE=new Map();
/* ---- Mecánicas de movimientos (2026-11-08): según el Blanco, límite de usos, preparación (bajo tierra, agua, aire), empuje y Reserva ---- */
const LUGAR={tierra:'Bajo tierra',agua:'Bajo el agua',aire:'En el aire',sombra:'Desaparecido',carga:'Cargando'};
/* Quién alcanza a cada uno, con daño doble (decisión del usuario 2026-11-08) */
const ALCANZA={tierra:['Terremoto','Magnitud','Fisura','Mil Temblores'],agua:['Surf','Torbellino','Tromba Marina','Remolino'],aire:['Gancho Alto','Mil Flechas','Antiaereo','Trueno','Vendaval','Tornado'],sombra:[]};
const DOBLE_OC=ALCANZA;
/* Categorías Alejarse (preparación: bajo tierra, agua, aire o desaparece) y Carga */
function prepDe(m){ const t=String(m[11]||''); let r;
  if(hasCat(m,'Alejarse')||/Requiere una ronda de preparaci[oó]n/.test(t)) return {l:/bajo el agua/.test(t)?'agua':/desaparece/.test(t)?'sombra':(m[1]==='Excavar'||/bajo tierra/.test(t))?'tierra':'aire'};
  if(hasCat(m,'Carga')||/Requiere una ronda de carga/.test(t)){ r=/salvo con ([^.]+)/.exec(t); return {l:'carga',salvo:r?r[1].split(/,\s*|\s+o\s+/).map(z=>z.trim()):[]}; }
  return null; }
function ocBadge(f){ if(!f) return ''; let h=''; if(f.oculto) h+=' '+badge(LUGAR[f.oculto.l]||'Oculto','5b6b7a'); if(num(f.reserva)) h+=' '+badge(`Reserva ${f.reserva}`,'8a6d3b'); return h; }
function cumpleEstado(f,q){ if(!f) return false; q=String(q).trim(); let r;
  if((r=/^tiene un estado alterado(?: (F[ií]sico|Mental))?$/.exec(q))) return !r[1]?!!(f.estF||f.estM):/^F/.test(r[1])?!!f.estF:!!f.estM;
  if((r=/^est[aá] (.+)$/.exec(q))) return r[1].split(/\s+o\s+|,\s*/).some(n=>n.trim()&&(f.estF===n.trim()||f.estM===n.trim()));
  return false; }
/* Golpe Crítico por condición (antes «daño doble»; 2026-12-28): ronda, orden, aliados, fallos, bajas, estados y PS */
function critCond(m,A,Tf,tk,ak){ const t=String(m[11]||''), ron=num(CB.ronda), acted=actedKeys(); let r;
  if(/Es Golpe Cr[ií]tico si el usuario recibi[oó] da[ñn]o antes en esta ronda\./.test(t)) return !!(A&&A.golpeR&&A.golpeR.dano&&num(A.golpeR.r)===ron);
  if(/Es Golpe Cr[ií]tico si el usuario actúa antes que el Blanco\./.test(t)) return !acted.includes(tk);
  if(/Es Golpe Cr[ií]tico si el Blanco ya actuó en esta ronda\./.test(t)) return acted.includes(tk);
  if(/Es Golpe Cr[ií]tico si cualquier Pokémon ya usó este movimiento en esta ronda\./.test(t)) return combatants().some(y=>y.f.usoR&&num(y.f.usoR.r)===ron&&y.f.usoR.mv===m[0]);
  if((r=/Es Golpe Cr[ií]tico si otro Pokémon us[oó] (.+?) justo antes en esta ronda\./.exec(t))){ const L=CB.last; const names=r[1].split(/\s+o\s+/).map(z=>z.trim()); const mv=L&&L.mvId?atkById.get(L.mvId):null; return !!(ron>0&&L&&L.byKey!==ak&&mv&&names.includes(mv[1])); }
  if(/Es Golpe Cr[ií]tico si el usuario fall[oó] (su|el) [uú]ltimo movimiento/i.test(t)) return !!(A&&A.ultFallo);
  if(/Si en la ronda se han reducido las caracteristicas del Usuario, es Golpe Cr[ií]tico/.test(t)) return !!(A&&num(A.bajaR)===ron&&ron>0);
  if(/Es Golpe Cr[ií]tico si el Blanco tiene menos de la mitad de sus PS\./.test(t)){ const c=calc(Tf); return c.act<c.ps/2; }
  if((r=/Si el Blanco (tiene [^,]+|est[aá] [^,]+), es Golpe Cr[ií]tico\./.exec(t))) return cumpleEstado(Tf,r[1]);
  if((r=/Es Golpe Cr[ií]tico si el Blanco (est[aá] [^,]+), y lo libera/.exec(t))) return cumpleEstado(Tf,r[1]);
  if((r=/Es Golpe Cr[ií]tico si el usuario (tiene [^.]+)\./.exec(t))) return cumpleEstado(A,r[1]);
  if(/Es Golpe Cr[ií]tico si el usuario no lleva objeto\./.test(t)) return !!(A&&!objEquipado(A));
  return false; }
function condBlanco(m,A,Tf){ const t=String(m[11]||''); const o={x2:false,prec:0,notes:[],drainAll:''}; let r;
  if((r=/Si el Blanco (tiene [^,]+|est[aá] [^,]+), duplica el da[ñn]o causado/.exec(t))&&cumpleEstado(Tf,r[1])){ o.x2=true; o.notes.push(`el Blanco ${r[1]}: daño doble`); }
  if((r=/El da[ñn]o es doble si el usuario (tiene [^.]+)\./.exec(t))&&cumpleEstado(A,r[1])){ o.x2=true; o.notes.push(`el usuario ${r[1]}: daño doble`); }
  if((r=/Si el Blanco (est[aá] [^,]+), aumenta su Precisi[oó]n en (\d+)\s*%/.exec(t))&&cumpleEstado(Tf,r[1])){ o.prec=Number(r[2]); o.notes.push(`el Blanco ${r[1]}: +${r[2]} % Precisión`); }
  if((r=/Si el Blanco est[aá] (\w+), le cura ese estado y el usuario recupera PS iguales a todo el da[ñn]o causado/.exec(t))&&cumpleEstado(Tf,'está '+r[1])) o.drainAll=r[1];
  return o; }
/* Empuje: fijo (Cola Dragón, Llave Giro: 40 ft) o según el usuario (Remolino ENE, Rugido CAR, Tromba Marina DES: 5 ft por punto, máx. 40); menos 5 ft por punto del Atributo del Blanco; mínimo 5 ft */
function empuje(m,f,A){ const t=String(m[11]||''); if(!f) return null; let r, base, txt;
  if((r=/empujado (\d+) pies por cada punto de (FUE|VIT|ENE|SAB|DES|CAR) del usuario \(m[aá]x\. (\d+) pies\)/.exec(t))){ const u=A?num(calc(A).A[r[2]]):0; base=Math.min(Number(r[3]),Number(r[1])*u); txt=`${r[1]} × ${r[2]} ${u}${Number(r[1])*u>Number(r[3])?` (máx. ${r[3]})`:''}`; }
  else if((r=/empujado (\d+) pies,/.exec(t))){ base=Number(r[1]); txt=String(base); }
  else return null;
  const q=/se reduce (\d+) pies por (FUE|VIT|ENE|SAB|DES|CAR) del objetivo/.exec(t); const v=q?num(calc(f).A[q[2]]):0;
  return {ft:Math.max(5,base-(q?Number(q[1])*v:0)),det:`${txt}${q?` − ${q[1]} × ${q[2]} ${v}`:''}, mínimo 5`}; }
function fallaUso(m,f,tkeys){ const t=String(m[11]||''); let r; const b=k=>num(((f.attr||{})[k]||{}).b);
  if((r=/Falla si el usuario ya tiene \+(\d+) o m[aá]s en (FUE|VIT|ENE|SAB|DES|CAR) y en (FUE|VIT|ENE|SAB|DES|CAR)/.exec(t))&&b(r[2])>=Number(r[1])&&b(r[3])>=Number(r[1])) return `ya tiene +${r[1]} o más en ${r[2]} y en ${r[3]}`;
  if(/Acumula un punto de Reserva/.test(t)&&num(f.reserva)>=3) return 'ya acumuló 3 puntos de Reserva (máx. 3)';
  if(/Falla si el usuario no recibi[oó] un ataque F[ií]sico en esta ronda/.test(t)&&!(f.golpeR&&f.golpeR.fis&&num(f.golpeR.r)===num(CB.ronda))) return 'no recibió un ataque Físico en esta ronda';
  if(/Falla si el usuario recibi[oó] da[ñn]o antes en esta ronda/.test(t)&&f.golpeR&&f.golpeR.dano&&num(f.golpeR.r)===num(CB.ronda)) return 'recibió daño antes en esta ronda';
  if(/Falla si el Blanco no est[aá] Envenenado/.test(t)&&tkeys.length&&tkeys.every(k=>{ const y=combatant(k); return y&&!(y.f.estF==='Envenenado'||y.f.estM==='Envenenado'); })) return 'el Blanco no está Envenenado';
  if(/^M0526$|^M0090$/.test(m[0])&&num(CB.ronda)>0&&num(f.entroR||1)!==num(CB.ronda)) return 'solo puede usarse en la primera ronda en combate';
  if(/Falla si el Blanco no tiene objeto/.test(t)&&tkeys.length&&tkeys.every(k=>{ const y=combatant(k); return y&&!objEquipado(y.f); })) return 'el Blanco no tiene objeto';
  if(/(puntos de Reserva acumulados|punto Reserva acumulado)/.test(t)&&!num(f.reserva)) return 'no tiene puntos de Reserva';
  if(/su Base es \d+ veces la FUE actualizada del Blanco/.test(t)&&tkeys.length&&tkeys.every(k=>{ const y=combatant(k); return y&&(num(((y.f.attr||{}).FUE||{}).b)<=-6||num(calc(y.f).A.FUE)<=1); })) return 'la FUE del Blanco ya está en −6 o en 1';
  return ''; }
function baseDe(m,A,Tf){ const t=String(m[11]||''); let r;
  if((r=/su Base es (\d+) veces los puntos de Reserva/.exec(t))) return clamp(Number(r[1])*num(A&&A.reserva),0,24);
  if((r=/su Base es (\d+) veces la FUE actualizada del Blanco/.exec(t))&&Tf) return clamp(Number(r[1])*num(calc(Tf).A.FUE),0,24);
  return m[7]; }
const cdVinculo=(m,f)=>{ const t=String(m[11]||''), v=num(f&&f.vinculo); if(/por cada punto de Vínculo negativo/.test(t)) return Math.min(5,Math.max(0,-v)); if(/por cada 2 puntos de Vínculo positivo/.test(t)) return Math.min(5,Math.floor(Math.max(0,v)/2)); return 0; };
const cdReserva=(m,A)=>{ const r=/Clase de Dado \(CD\) en (\d+) por cada punto Reserva/.exec(String(m[11]||'')); return r?Number(r[1])*num(A&&A.reserva):0; };
function parseFx(m){
  if(FX_CACHE.has(m[0])) return FX_CACHE.get(m[0]);
  const ops=[]; const txt=String(m[11]||'');
  for(let s of txt.split(/(?<=\.)\s+/)){ s=s.trim(); if(!s) continue;
    if(/^Cura al usuario/.test(s)){ /* Spa Calor, Restauracion, Corazon De La Tierra: la curación va por la Base; aquí, lo que agrega */
      if(/libera de sus estados/.test(s)) ops.push({k:'cura',who:'self',ch:'always'});
      const at={}; let mm; const rx=/([+-])(\d+)\s+(FUE|VIT|ENE|SAB|DES|CAR)\b/g; while((mm=rx.exec(s))) at[mm[3]]=(at[mm[3]]||0)+(mm[1]==='-'?-1:1)*Number(mm[2]);
      if(Object.keys(at).length) ops.push({k:'attr',at,who:'self',ch:'always'}); continue; }
    if(/^(Si |Con |Requiere|Mientras|Durante|Tras usarlo|El siguiente|Cuando|Debe |Usa |Cancela|Esparce|Planta |Como |Cura |Evita|Ignora|Los movimientos|Los aliados|Puede crear)/i.test(s)) continue;
    if(/(cada ronda|por cada|cada vez|al final de|en su lugar|según|a quien|\bsi (el|la|es|hay|en)\b|hasta el final|siguiente ronda|por punto|durante \d)/i.test(s)) continue;
    const both=/(al Blanco y al usuario|incluido el usuario)/i.test(s);
    const self=!both&&/(al usuario|del usuario|su Precisi[oó]n|a s[ií] mismo)/i.test(s)&&!/(al rival|al Blanco|del rival|a todos los rivales)/i.test(s);
    if(!self&&!both&&/\ba sus aliados\b/i.test(s)) continue;
    const who=both?'both':self?'self':'target';
    const puede=/\b[Pp]uede\b/.test(s);
    let alt=null; const ar=/;\s*con ([^,]+), \+(\d+)\.?$/.exec(s); if(ar){ alt={n:ar[1].trim(),v:Number(ar[2])}; s=s.slice(0,ar.index); }
    if(/(Inflige|inflige|[Pp]uede causar)/.test(s)){ const names=[...new Set(s.match(EST_RX)||[])]; if(names.length) ops.push({k:'est',names,rand:/al azar/i.test(s),who,ch:'re'}); }
    const at={}; let mm; const rx=/([+-])(\d+)\s+(FUE|VIT|ENE|SAB|DES|CAR)\b/g;
    while((mm=rx.exec(s))) at[mm[3]]=(at[mm[3]]||0)+(mm[1]==='-'?-1:1)*Number(mm[2]);
    if((mm=/\+(\d+) a todos los atributos/.exec(s))) ATTR.forEach(k=>at[k]=(at[k]||0)+Number(mm[1]));
    if((mm=/\+(\d+) a un atributo al azar/.exec(s))) at.__rand=Number(mm[1]);
    if(Object.keys(at).length) ops.push({k:'attr',at,who,ch:puede?'re':'always',alt});
    if((mm=/(Reduce|reduce|reducir|Aumenta|aumenta|aumentar)[^.]*?Precisi[oó]n[^.]*?en (\d+)\s*%/.exec(s))){ const v=Math.max(1,Math.round(Number(mm[2])/5))*(/^[Rr]educ/.test(mm[1])?-1:1); ops.push({k:'prec',v,who:/del rival/.test(s)?'target':who,ch:puede?'re':'always'}); }
    if((mm=/Evasi[oó]n del rival en (\d+)\s*%/.exec(s))) ops.push({k:'bev',v:-Math.max(1,Math.round(Number(mm[1])/15)),who:'target',ch:puede?'re':'always'});
    if((mm=/\(\+(\d+) al bono de Evasi[oó]n\)/i.exec(s))) ops.push({k:'bev',v:Number(mm[1]),who:'self',ch:'always'});
  }
  FX_CACHE.set(m[0],ops); return ops;
}
function setEstFx(f,cls,meta){ f.estFx={...(f.estFx||{})}; if(meta) f.estFx[cls]={r:meta.r||'Starter',by:meta.by||'',n:0,pr:0,desde:num(CB.ronda)}; else delete f.estFx[cls]; }
function giveEstado(f,name,ctx,force){
  const e=estMap.get(name); if(!e) return '';
  const cls=e[2]==='Fisico'?'F':'M', field=cls==='F'?'estF':'estM';
  if(estImmune(f,name)) return `inmune a ${name}`;
  const ci=condInmune(f,name); if(ci) return `${ci}: no puede quedar ${name}`;
  const ih=estEffects(f).inmEst; const hi=ih&&(ih.get('todos')||ih.get(name)); if(hi) return `${hi}: no puede quedar ${name}`;
  if(inmBaya(f)) return `Baya Ziuela: no puede quedar ${name}`;
  { const b=(!f[field]||force)&&calc(f).act>0?bayaDe(f):null; if(b&&b.est&&curaDe(b.est,name)){ const l=[f.estF,f.estM].filter(e=>e&&curaDe(b.est,e)); /* se cura al recibirlo: no llega a perder la Acción por Aturdido */
      l.forEach(e=>{ if(f.estF===e){ f.estF=''; setEstFx(f,'F',null); } if(f.estM===e){ f.estM=''; setEstFx(f,'M',null); } }); if(b.fx.inmEst) f.inmEst={d:num(CB.ronda),h:num(CB.ronda)+b.fx.inmEst-1}; gastarBaya(f,b.n);
      return `${b.n} se activa sola: cura ${[name,...l.filter(e=>e!==name)].join(' y ')}${b.fx.inmEst?` e inmune a estados durante ${b.fx.inmEst} rondas`:''}`; } }
  if(f[field]&&!force) return f[field]===name?`ya estaba ${name}`:`ya tiene ${f[field]}, no se aplica ${name}`;
  const prev=f[field]; f[field]=name; setEstFx(f,cls,{r:ctx.rank,by:ctx.by});
  const at=name==='Aturdido'?aturdir(CKEY.get(f),f):'';
  return (prev&&prev!==name?`${name} (reemplaza a ${prev})`:name)+(at?` (${at})`:'');
}
/* Aplica los efectos de un movimiento a una ficha. role: 'target' o 'self' */
/* Descanso: restaura los estados alterados, aplica Adormilado por 2 rondas (sin Salvación) y toma prestada la Acción de la ronda siguiente */
function descansoFx(f,ctx){ const out=[]; const l=[f.estF,f.estM].filter(Boolean);
  if(l.length){ f.estF=''; f.estM=''; f.estFx={}; out.push(`se libera de ${l.join(' y ')}`); }
  const r=giveEstado(f,'Adormilado',ctx,true);
  if(f.estM==='Adormilado'){ f.estFx={...(f.estFx||{}),M:{...((f.estFx||{}).M||{}),libre:1}}; out.push('Adormilado (2 rondas, sin Salvación)'); } else out.push(r);
  f.ic=clamp(num(f.ic)+1,0,5); out.push('+1 al Índice de Crítico');
  if(ctx.by&&inCombat(ctx.by)){ const t=TN(); t.prest=[...new Set([...t.prest,ctx.by])]; t.debt[ctx.by]=num(t.debt[ctx.by])+1; cbWrite({tn:t}); out.push('su Acción de la ronda siguiente queda prestada'); }
  return out; }
function applyOps(f,ops,role,ctx){
  const notes=[];
  for(const op of ops){
    if(!(role==='all'||op.who===role||op.who==='both')) continue;
    if(op.ch==='re'&&!ctx.re) continue;
    if(op.k==='est'){ const n=op.rand?pick(op.names):op.names[0]; const t=giveEstado(f,n,ctx,false); if(t) notes.push(t); }
    else if(op.k==='cura'){ const l=[f.estF,f.estM].filter(Boolean); if(l.length){ f.estF=''; f.estM=''; f.estFx={}; notes.push(`se libera de ${l.join(' y ')}`); } }
    else if(op.k==='attr'){ const at={...op.at}; if(at.__rand){ at[pick(ATTR)]=(at[pick(ATTR)]||0)+at.__rand; delete at.__rand; }
      if(op.alt){ const P=condPara(f,ctx.by||CKEY.get(f))||{}; const n=op.alt.n; if([P.climaMov,P.campo,P.entorno].includes(n)&&!(P.entorno===n&&P.aliado===false)){ for(const k in at) at[k]=Math.sign(at[k])*op.alt.v; notes.push(`${n}: +${op.alt.v}`); } }
      f.attr ||= blankAttr(); const own=role==='target'?habRowsOf(f):[]; const ca=own.find(r=>r[5]==='cambiosAttr');
      const riv=role==='target'&&!!ctx.by&&!!ctx.tk&&ctx.by!==ctx.tk&&!aliados(ctx.by,ctx.tk); const rf=riv?reflejaBaja(own):null;
      for(let [k,v] of Object.entries(at)){ if(!ATTR.includes(k)) continue;
        if(v<0&&riv&&noBaja(own,k)){ notes.push(`${habOf(f)} impide bajar ${k}`); continue; }
        if(v<0&&rf&&combatant(ctx.by)){ let n=''; mutate(ctx.by,af=>{ n=habAttr(af,k,v,`${rf[0]} de ${charName(f)}`,true); }); notes.push(`${rf[0]} devuelve la baja de ${k}${n?' → '+n:''}`); continue; }
        if(ca){ v=ca[6]==='×2'?v*2:-v; }
        if(v<0&&role==='target'&&ctx.by&&ctx.tk&&ctx.by!==ctx.tk&&!aliados(ctx.by,ctx.tk)) ctx.rivalBaja=true;
        f.attr[k] ||= {r:'',b:0}; const b0=num(f.attr[k].b); const b1=clamp(b0+v,-6,6); f.attr[k].b=b1; if(b1!==b0) notes.push(`${b1-b0>0?'+':''}${b1-b0} ${k} (bono ${b1>0?'+':''}${b1})`); else notes.push(`${k} ya está en el tope (${b0>0?'+':''}${b0})`); }
      if(ctx.rivalBaja&&!ctx.rbDone){ ctx.rbDone=true; for(const r of habRowsOf(f,['Al cambiar atributos'])) if(r[3]==='rivalBaja'){ const mm=/^attr:(\w+)$/.exec(r[5]); if(mm){ const d=habBump(f,mm[1],hval(r[6]),r[0]); notes.push(`${r[0]}: ${sg(d)} ${mm[1]}`); } } } }
    else if(op.k==='prec'&&op.v<0&&role==='target'&&habRowsOf(f).some(r=>/^noBajaAttr:Precisi/.test(r[5]))){ notes.push(`${habOf(f)} impide bajar la Precisión`); }
    else if(op.k==='prec'){ const p0=num(f.prec), p1=clamp(p0+op.v,-6,6); f.prec=p1; notes.push(`Precisión ${p1-p0>0?'+':''}${(p1-p0)*5}% (mod ${p1>0?'+':''}${p1})`); }
    else if(op.k==='bev'){ const b0=num(f.bEv), b1=clamp(b0+op.v,-3,3); f.bEv=b1; notes.push(`Bono de Evasión ${b1>0?'+':''}${b1}`); }
  }
  return notes;
}
function critEstado(m){ return D.estados.find(e=>e[1]===m[2])?.[0]||''; }

/* ---------- orden de iniciativa y rondas ---------- */
function reacBtnsHTML(x){ const k=x.key; let h=''; if(reactActive(k)&&canEditRef(x)) h+=`<button class="btn sm pri" data-cb="reacCancel" data-k="${esc(k)}">Cancelar reacción</button>`; if(canEditRef(x)&&inCombat(k)&&!reactActive(k)&&!vengBloq(x)&&!(x.f.estF==='Aprisionado'||x.f.estM==='Aprisionado')&&reactMoves(x).length){ const st=(reactOf(k)||{}).st; if(st==='usada'||st==='cargando'){ h+=`<button class="btn sm" disabled style="background:#9aa0a6;border-color:#9aa0a6;color:#fff">${st==='usada'?'Usada':'Cargando'}</button>`; } else { h+=`<button class="btn sm" data-cb="reacOpen" data-k="${esc(k)}" style="background:#c0392b;border-color:#c0392b;color:#fff">Reacción</button>`; } } return h; }
function reacBlockHTML(x){ const k=x.key; let h='';
  if(reactActive(k)){ const m=atkById.get(reactOf(k).mv); h+=`<div class="note cond-cn">Reacción: ${esc(m?m[1]:'')} (${reactPrio(reactOf(k).mv)>0?'arriba':'al final'}) · sin gastar la Acción</div>`; }
  if(CBU.reacFor===k&&canReact(x)) h+=`<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${reactMoves(x).map(m=>`<button class="btn sm" data-cb="reacPick" data-k="${esc(k)}" data-mv="${esc(m[0])}">${esc(m[1])} (${m[8]>0?'+':''}${m[8]})</button>`).join('')}<button class="btn sm" data-cb="reacClose">Cancelar</button></div>`;
  return h; }
function cbOrderHTML(){
  const ord=cbOrder(); const tied=ord.filter(a=>ord.some(b=>b!==a&&b.c.ini===a.c.ini));
  let h=`<div class="card"><h2><span>Orden de iniciativa <span class="ronda">Ronda ${num(CB.ronda)}</span></span><span class="row">${tied.length?'<button class="btn sm" data-cb="tie">Desempatar con 1d20</button>':''}${CB.undoStack&&CB.undoStack.length&&S.canWrite&&(isMaster()||iAmIn())?'<button class="btn sm danger" data-cb="undo">Deshacer</button>':''}${isMaster()&&CB.parts.length?'<button class="btn sm danger" data-cb="end">Terminar combate</button>':''}${CB.parts.length&&S.canWrite&&iAmIn()?'<button class="btn sm danger" data-cb="round">Finalizar Ronda</button>':''}<span id="cbConfirm"></span></span></h2>`;
  h+=cbCondHTML();
  if(!ord.length) return h+`<p class="note">${isMaster()?'Agrega combatientes con el guante 🥊 junto a cada personaje en Mesa o en Master.':'Nadie entró al combate todavía. Usa el guante 🥊 junto a tus personajes (en Fichas o en Mesa) para entrar.'}</p></div>`;
  h+=`<div class="res">`+ord.map(({x,c,cnb},i)=>{ const r=c.ps?clamp(c.act/c.ps,0,1):0; const ests=[x.f.estF,x.f.estM].filter(Boolean).map(e=>{const er=estMap.get(e); const cls=er&&er[2]==='Fisico'?'F':'M'; const fx=(x.f.estFx||{})[cls]; return er?badge(e+(fx&&num(fx.n)?` ·${fx.n}`:''),TYPE_BG[er[1]]||'CCCCCC'):''}).join(' ');
    const rsOn=CBU.rs&&CBU.rs.k===x.key;
    return `<div class="r cbrow${canGlove(x)?' rsable':''}${actedKeys().includes(x.key)?' acted':''}${reactActive(x.key)?' reacting':''}"${actedKeys().includes(x.key)?' title="Ya usó su Acción esta ronda"':''}${x.src==='jug'&&colorDe(x.uid)?` style="border-left:4px solid ${esc(colorDe(x.uid))}"`:''}>${canGlove(x)?`<div class="rsbtns"><button class="btn sm" data-cb="rs" data-k="${esc(x.key)}" data-m="heal" aria-pressed="${rsOn&&CBU.rs.m==='heal'}">Curar</button><button class="btn sm" data-cb="rs" data-k="${esc(x.key)}" data-m="dmg" aria-pressed="${rsOn&&CBU.rs.m==='dmg'}">Dañar</button></div>`:''}<div style="min-width:0"><img class="cb-foto" src="${esc(fotoDeKey(x.key))}" alt=""><b>${i+1}. ${esc(charName(x.f))}</b> <span class="note">${esc(ownerLabel(x))}</span> ${c.tipos.map(chip).join(' ')} ${ests}${ocBadge(x.f)}
      <div class="psbar" style="max-width:260px"><i style="width:${r*100}%;background:${vidaColor(r)}"></i></div>
      <div class="note">PS ${c.act}/${c.ps} · Esquiva ${pct(c.esq)} (${num(x.f.cEsq)}) · Temple ${pct(c.tem)} (${num(x.f.cTem)}) · Vel ${c.vel} ft</div>${c.em.cn.length?`<div class="note cond-cn">${esc(c.em.cn.join(' · '))}</div>`:''}${x.f.orden?`<div class="note cond-cn">Orden ${esc(x.f.orden.n)} de ${esc(x.f.orden.by)}: ${esc(ORDEN_TXT(x.f.orden))} en su siguiente movimiento</div>`:''}</div>
      <div style="text-align:right"><div class="row" style="justify-content:flex-end;align-items:center;gap:8px;flex-wrap:nowrap"><div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;margin-right:8px">${cbMarksHTML(x)}</div>${cbCambiarBtn(x)}${canGlove(x)?`<select class="eqsel" data-cbeq="${esc(x.key)}" aria-label="Equipo de ${esc(charName(x.f))}">${[0,1,2,3,4].map(n=>`<option value="${n}"${eqOf(x.key)===n?' selected':''}>${n?'Equipo '+n:'Sin Equipo'}</option>`).join('')}</select>`:(eqOf(x.key)?`<span class="pill">Equipo ${eqOf(x.key)}</span>`:'')}<span class="big">${Number.isInteger(c.ini)?c.ini:c.ini.toFixed(1)}</span></div>${reacBlockHTML(x)}${cnb?`<div><span class="pill sel" title="${Math.abs(cnb)>=100?'Orden de la ronda por Adelantarse, Retrasarse o Desorden':'Fue quien más Clamor le quitó al rival en la ronda anterior'}">${Math.abs(cnb)>=100?(cnb>0?'Actúa primero (orden forzado)':'Actúa último (orden forzado)'):'+'+cnb+' Concurso'}</span></div>`:''}${tied.some(t=>t.x===x)?`<div><span class="pill">${CB.ties[x.key]?'d20: '+CB.ties[x.key]:'empate'}</span></div>`:''}${(canGlove(x)||reacBtnsHTML(x))?`<div class="row" style="justify-content:flex-end;gap:6px;margin-top:6px">${reacBtnsHTML(x)}${canGlove(x)?`<button class="btn sm" data-glove="${esc(x.key)}">Quitar</button>`:''}</div>`:''}</div>${rsOn?rsPanelHTML(x):''}</div>`; }).join('')+`</div>
    <p class="note">Iniciativa = Velocidad ÷ 5 + DES + SAB (+ Talento del Entrenador). Los empates se definen con 1d20. «Finalizar Ronda» aplica el daño residual, tira las Salvaciones, quita los estados superados y descuenta las rondas del clima, el campo y el entorno. El Master los elige a mano; los jugadores los crean con un movimiento o una Habilidad.</p>`;
  const RL=CB.rondaLog; if(RL&&RL.lines) h+=`<details class="rlog" open><summary>Fin de la ronda ${num(RL.n)-1}</summary><div class="steps-res">${RL.lines.map((l,i)=>`<div class="${l.k||''}${i===RL.lines.length-1?' final':''}">${stepTxt(l.t)}</div>`).join('')||'<div>Nadie tenía estados alterados.</div>'}</div></details>`;
  return h+`</div>`;
}
/* Habilidades de fin de ronda (Impulso, Veleta, Mudar) y Pesadilla de los rivales */
function habFinRonda(f,key,name,lines){ let ch=false;
  for(const r of habRowsOf(f,['Fin de ronda'])){ if(!habCondOk(r[3],f,key,{})) continue; const k=r[5]; let mm;
    if(r[7]&&!/^attr/.test(k)&&d(100)>hval(r[7])){ continue; }
    if((mm=/^attr:(\w+)$/.exec(k))){ const n=habAttr(f,mm[1],hval(r[6]),r[0]); lines.push({k:'',t:n}); ch=true; }
    else if(k==='curaPS'&&/^1\/\d+$/.test(String(r[6]))){ const c0=calc(f), v=Math.max(1,Math.floor(c0.ps/Number(String(r[6]).split('/')[1]))), real=Math.min(v,num(f.dano)); if(real>0&&c0.act>0){ f.dano=num(f.dano)-real; lines.push({k:'ok',t:`${name}: ${r[0]}, recupera ${real} PS.`}); ch=true; } }
    else if(k==='liberaEst'&&(f.estF||f.estM)){ lines.push({k:'ok',t:`${name}: ${r[0]}, se libera de ${[f.estF,f.estM].filter(Boolean).join(' y ')}.`}); f.estF=''; f.estM=''; f.estFx={}; ch=true; } }
  if(f.estM==='Adormilado') for(const y of combatants()){ if(y.key===key||aliados(y.key,key)) continue;
    for(const r of habRowsOf(y.f,['Fin de ronda'])) if(r[5]==='pierdePS'&&r[4]==='Rivales'){ const rr=rollResid(y.f.rango); f.dano=num(f.dano)+rr.t; ch=true; lines.push({k:'ko',t:`${name}: ${r[0]} de ${charName(y.f)}, ${rr.txt} = ${rr.t} de daño.`}); } }
  return ch; }
/* Efectos de fin de ronda del clima y el campo sobre un Pokémon */
function condFinRonda(f,em,name,lines){ const P=em.cond; if(!P) return false; const T=tiposDe(f), h=P.h; let ch=false;
  /* el residual de la condición usa el Rango de quien la creó (mínimo si la puso el Master); las Habilidades usan el Rango propio */
  const C=CB.cond||{}; const rk=cls=>ri((C[cls]&&C[cls].rk)||'Starter');
  const idxC=cls=>clamp(rk(cls)+2,1,24), idxP=clamp(ri(f.rango||'Starter')+2,1,24);
  const pierde=(why,idx)=>{ const dd=dice(idx), rl=rollDice(dd); f.dano=num(f.dano)+rl.t; ch=true; lines.push({k:'ko',t:`${name}: ${why}, residual ${dd} [${rl.r.join(', ')}] = ${rl.t} de daño.`}); };
  const gana=(why,idx)=>{ const dd=dice(idx), rl=rollDice(dd); const v=Math.min(num(f.dano),rl.t); f.dano=num(f.dano)-v; ch=true; lines.push({k:'ok',t:`${name}: ${why}, recupera ${dd} [${rl.r.join(', ')}] = ${v} PS.`}); };
  const sinDanoClima=['funda','muromagico'].includes(h);
  if(P.clima==='Tormenta de Arena'&&!T.some(t=>['Roca','Tierra','Acero'].includes(t))&&!sinDanoClima&&!['poderarena','veloarena'].includes(h)) pierde('Tormenta de Arena',idxC('clima'));
  if(P.clima==='Granizo'){ if(h==='gelido') gana('Gélido con Granizo',idxP); else if(!T.includes('Hielo')&&!sinDanoClima) pierde('Granizo',idxC('clima')); }
  if(P.clima==='Llovizna'&&(h==='curalluvia'||h==='pielseca')) gana(`${f.habilidad} con Llovizna`,idxP);
  if(P.clima==='Sol Intenso'&&(h==='pielseca'||h==='podersolar')) pierde(`${f.habilidad} con Sol Intenso`,idxP);
  if(P.clima==='Llovizna'&&h==='hidratacion'&&(f.estF||f.estM)){ lines.push({k:'ok',t:`${name}: Hidratación con Llovizna, se libera de ${[f.estF,f.estM].filter(Boolean).join(' y ')}.`}); f.estF=''; f.estM=''; f.estFx={}; ch=true; }
  if(P.campo==='Campo de Hierba'&&P.enSuelo&&num(f.dano)>0) gana('Campo de Hierba',idxC('campo'));
  /* Miasma: 20 % de envenenar (d100 ≤ 20) */
  if(P.clima==='Miasma'&&!T.includes('Veneno')&&!f.estF){ const r=d(100);
    if(r>20) lines.push({k:'ok',t:`${name}: Miasma, d100 [${r}] > 20 → no queda Envenenado.`});
    else { const t=giveEstado(f,'Envenenado',{rank:(C.clima&&C.clima.rk)||'Starter',by:''},false); ch=true; lines.push({k:'ko',t:`${name}: Miasma, d100 [${r}] ≤ 20 → ${t}.`}); } }
  return ch; }
/* Curar o Dañar a mano con un daño residual (trampas, efectos que la app no calcula) */
function rsPanelHTML(x){ const R=CBU.rs; const dmg=R.m==='dmg'; const rk=R.r||x.f.rango||'Starter';
  return `<div class="rspanel"><label class="f">Residual de Rango<select data-rs="r">${RANGOS.map(n=>`<option value="${esc(n)}"${n===rk?' selected':''}>${esc(n)} · ${dice(ri(n)+2)}</option>`).join('')}</select></label>
    ${dmg?`<label class="f">Tipo del daño<select data-rs="t"><option value="">Sin tipo</option>${D.types.map(t=>`<option value="${esc(t)}"${t===R.t?' selected':''}>${esc(t)}</option>`).join('')}</select></label>`:''}
    <div class="row" style="align-self:end"><button class="btn sm pri" data-cb="rsGo">${dmg?'Tirar daño':'Tirar curación'}</button><button class="btn sm" data-cb="rsNo">Cerrar</button></div>
    ${R.msg?`<div class="note rsmsg">${esc(R.msg)}</div>`:''}</div>`; }
function rsGo(){ const R=CBU.rs; if(!R) return; const x=combatant(R.k); if(!x||!canGlove(x)) return; const rk=R.r||x.f.rango||'Starter'; const dmg=R.m==='dmg';
  pushUndo(); const c=calc(x.f); let idx=ri(rk)+2; const ex=[];
  if(dmg&&R.t){ const e=effectiveness(R.t,c.tipos,'',undefined,CD_POR_TIPO);
    if(e.immune){ R.msg=`${charName(x.f)} es inmune al tipo ${R.t}: no recibe daño.`; logRoll(charName(x.f),`Daño residual ${R.t}: inmune`,0); renderSheet(); return; }
    if(e.steps){ idx+=e.steps; ex.push(e.steps>0?`súper eficaz +${e.steps}`:`poco eficaz ${e.steps}`); }
    const rv=num(c.em.cdRecv[R.t]); if(rv){ idx+=rv; ex.push(`${rv>0?'+':''}${rv} CD recibida`); }
    if(R.t==='Roca'&&((CB.cond||{}).clima||{}).n==='Tormenta de Arena'){ idx+=1; ex.push('Tormenta de Arena +1 Rango'); } }
  if(dmg){ const mur=(c.em.hk||[]).find(h=>h.k==='sinDañoIndirecto'); if(mur){ R.msg=`${mur.nm}: ${charName(x.f)} no recibe daño residual.`; renderSheet(); return; } }
  const dd=dice(clamp(idx,1,24)), rl=rollDice(dd); let v=rl.t;
  mutate(x.key,f=>{ if(dmg) f.dano=num(f.dano)+v; else { v=Math.min(v,num(f.dano)); f.dano=num(f.dano)-v; } });
  R.msg=`${dmg?'Daño':'Curación'} residual ${rk}${R.t&&dmg?` de tipo ${R.t}`:''}: ${dd} [${rl.r.join(', ')}] = ${v}${ex.length?' · '+ex.join(', '):''}.`;
  logRoll(charName(x.f),`${dmg?'Recibe':'Recupera'} ${v} PS · ${R.msg}`,v); renderSheet(); }
async function endRound(){
  if(!CB.parts.length||!S.canWrite||!iAmIn()) return;
  const cur=num(CB.ronda); const sb=window.__sb;
  if(sb){ const {data,error}=await sb.rpc('avanzar_ronda',MESA===1?{esperada:cur}:{esperada:cur,mesa:MESA}); if(error){ onWriteError({code:'invalid_argument'}); return; } if(!data){ showBanner('Otra persona ya terminó esta ronda. Revisa el resumen.'); return; } }
  CB.ronda=cur+1; FIN_R.on=true;
  const lines=[], heals=[];
  try{
  /* Regenerando (Acua Aro, Arraigo): pasada propia al final de la ronda, 2026-12-26 */
  for(const x of combatants()){ if(x.f.atrapado&&calc(x.f).act<=0) mutate(x.key,f=>{ delete f.atrapado; }); }
  for(const x of combatants()){ const rg=x.f.regen; if(!rg) continue;
    if(num(rg.hasta)<cur){ mutate(x.key,f=>{ delete f.regen; }); continue; }
    if(rg.arr){ if(!x.f.atrapado){ mutate(x.key,f=>{ delete f.regen; }); continue; } if(x.f.estF==='Aprisionado'||x.f.estM==='Aprisionado') continue; /* el residual de Aprisionado ya cura */ }
    const dd=dice(clamp(ri(rg.r)+2,1,24)), rl=rollDice(dd);
    mutate(x.key,f=>{ f.dano=Math.max(0,num(f.dano)-rl.t); });
    lines.push({k:'ok',t:`${charName(x.f)}: Regenerando, recupera ${dd} [${rl.r.join(', ')}] = ${rl.t} PS.`}); }
  for(const x of combatants()){
    const f=structuredClone(x.f); CKEY.set(f,x.key); let changed=false; const name=charName(f); const em=estEffects(f,x.key);
    if(f.oculto&&num(f.oculto.hasta)<=cur){ lines.push({k:'',t:`${name}: ya no está ${(LUGAR[f.oculto.l]||'oculto').toLowerCase()}.`}); delete f.oculto; changed=true; }
    if(f.orden&&(f.orden.hasta==null||num(f.orden.hasta)<=cur)){ lines.push({k:'',t:`${name}: la Orden ${f.orden.n||''} de ${f.orden.by||'su Entrenador'} se pierde sin usar.`}); delete f.orden; changed=true; }
    for(const cls of ['F','M']){ const field=cls==='F'?'estF':'estM'; const est=f[field]; if(!est) continue; const e=estMap.get(est); if(!e) continue;
      const fx={r:f.rango||'Starter',n:0,pr:0,...((f.estFx||{})[cls]||{})};
      if(estImmune(f,est)){ f[field]=''; setEstFx(f,cls,null); changed=true; lines.push({k:'ok',t:`${name}: es inmune a ${est} por su tipo; se quita.`}); continue; }
      if(e[4]==='-'||e[4]===''||e[4]==null){ if(fx.hasta!=null&&num(fx.hasta)>cur){ lines.push({k:'',t:`${name}: sigue ${est} (hasta el final de la ronda ${fx.hasta}).`}); continue; }
        f[field]=''; setEstFx(f,cls,null); changed=true; lines.push({k:'ok',t:`${name}: ${est} termina.`}); continue; }
      const th=num(e[4])*(em.salvMul[est]||1)+num(e[5])*num(fx.n)+num((em.salv||{})[est]); /* + resistencias pasivas, condiciones y Habilidades */
      const primera=fx.desde!=null&&num(fx.desde)===cur; /* todo estado dura al menos 1 ronda */
      if(th>=100&&!primera){ f[field]=''; setEstFx(f,cls,null); changed=true; lines.push({k:'ok',t:`${name}: su Salvación de ${est} llegó a ${th}; se libera sin residual.`}); continue; }
      if(/Residual/i.test(e[3])){ const poison=est==='Envenenado'; const up=num(em.resid[est]); const idx=clamp(ri(fx.r)+(poison?1+num(fx.pr):2)+up,1,24); const dd=dice(idx); const rl=rollDice(dd);
        const rm=em.residMod[est]||(est==='Aprisionado'&&f.regen&&f.regen.arr&&num(f.regen.hasta)>=cur?'arr':undefined), mur=(em.hk||[]).find(h=>h.k==='sinDañoIndirecto'); let rt=rl.t, why='';
        if(rm==='×0,5'){ rt=Math.floor(rt/2); why=` (mitad por ${habOf(f)})`; }
        if(rm==='cura'||rm==='arr'){ f.dano=Math.max(0,num(f.dano)-rt); changed=true; lines.push({k:'ok',t:rm==='arr'?`${name}: Arraigo, en vez del residual de ${est} recupera ${dd} [${rl.r.join(', ')}] = ${rt} PS.`:`${name}: ${habOf(f)}, el residual de ${est} lo cura ${dd} [${rl.r.join(', ')}] = ${rt} PS.`}); }
        else if(mur){ changed=true; lines.push({k:'ok',t:`${name}: ${mur.nm}, no recibe el residual de ${est}.`}); }
        else { f.dano=num(f.dano)+rt; changed=true;
        lines.push({k:'ko',t:`${name}: residual de ${est} (${fx.r}${poison?`, ronda ${num(fx.pr)+1}`:''}${up?`, +${up} Rango por ${em.cond.clima}`:''}) ${dd} [${rl.r.join(', ')}] = ${rt} de daño${why}.`}); }
        const hierba=((CB.cond||{}).campo||{}).n==='Campo de Hierba';
        if(est==='Drenado'&&fx.by&&fx.by!==x.key&&inCombat(fx.by)) heals.push({key:fx.by,val:hierba?rl.t*2:rl.t,from:name+(hierba?' (doble por Campo de Hierba)':'')});
        if(poison) fx.pr=num(fx.pr)+1; }
      if(primera){ lines.push({k:'',t:`${name}: primera ronda con ${est}, todavía no tira Salvación.`}); continue; }
      if(num(fx.libre)>0){ fx.libre=num(fx.libre)-1; f.estFx={...(f.estFx||{}),[cls]:fx}; changed=true; lines.push({k:'',t:`${name}: ${est} no tira Salvación esta ronda (Descanso).`}); continue; }
      if(em.skipSalv.includes(est)&&!fx.sk){ fx.sk=1; f.estFx={...(f.estFx||{}),[cls]:fx}; changed=true; lines.push({k:'',t:`${name}: ${est} evita la Salvación esta ronda (${em.cond.clima==='Llovizna'&&est==='Empapado'?'Llovizna':em.cond.campo}).`}); continue; }
      const r=d(100);
      if(r<=th){ f[field]=''; setEstFx(f,cls,null); lines.push({k:'ok',t:`${name}: Salvación de ${est} d100 [${r}] ≤ ${th} → se libera.`}); }
      else { fx.n=num(fx.n)+1; f.estFx={...(f.estFx||{}),[cls]:fx}; lines.push({k:'',t:`${name}: Salvación de ${est} d100 [${r}] > ${th} → sigue (próxima: ${Math.min(100,th+num(e[5]))}).`}); }
      changed=true; }
    if(condFinRonda(f,em,name,lines)) changed=true;
    if(habFinRonda(f,x.key,name,lines)) changed=true;
    if(f.tipo==='P'&&f.habilidad==='Mutapetito'){ const dx=dexById.get(f.especie); const alt=formasDe(dx).find(r=>/Saciada|Voraz/i.test(r[2]));
      if(alt){ f.especie=alt[0]; changed=true; lines.push({k:'',t:`${name}: Mutapetito, pasa a ${alt[2]}.`}); } }
    if(num(f.savia)>0){ const c0=calc(f); f.savia=num(f.savia)-1; changed=true; if(c0.act>0){ const v=Math.min(num(f.dano),Math.max(1,Math.floor(c0.ps/8))); f.dano=num(f.dano)-v; lines.push({k:'ok',t:`${name}: Baya Savia, recupera ${v} PS (${f.savia?`quedan ${f.savia} rondas`:'termina'}).`}); } else f.savia=0; }
    if(changed){ const bt=bayaCheck(f); if(bt) lines.push({k:'ok',t:bt}); saveAny(x,f); }
  }
  } finally { FIN_R.on=false; }
  for(const hl of heals){ mutate(hl.key,f=>{ f.dano=Math.max(0,num(f.dano)-hl.val); }); const t=combatant(hl.key); lines.push({k:'ok',t:`${t?charName(t.f):'Quien lo causó'} recupera ${hl.val} PS por el Drenado de ${hl.from}.`}); }
  /* duración de climas, campos y entornos */
  for(const cls of ['clima','campo','entorno']){ const c=(CB.cond||{})[cls]; if(!c||!c.n||c.r==null) continue;
    if(num(c.r)<=1){ setCond(cls,''); lines.push({k:'',t:`${c.n} termina.`}); } else { cbWrite({cond:{[cls]:{...c,r:num(c.r)-1}}}); lines.push({k:'',t:`${c.n}: quedan ${num(c.r)-1} rondas.`}); } }
  { const t=CB.tn||{}; const debt={...(t.debt||{})}; const sin=Object.entries(debt).filter(([k,n])=>num(n)>0&&inCombat(k)).map(([k])=>k);
    for(const k of Object.keys(debt)) debt[k]=Math.max(0,num(debt[k])-1);
    sin.forEach(k=>{ const y=combatant(k); lines.push({k:'',t:`${y?charName(y.f):k} empieza la ronda ${CB.ronda} sin Acción (prestada en una Colisión o por Aturdido).`}); });
    CB.acted={r:CB.ronda,k:sin}; CB.tn={r:CB.ronda,prest:[],extra:[],debt}; }
  CB.rondaLog={n:CB.ronda,lines};
  /* Reacción (2026-12-28): al terminar la ronda en que se usó queda Apagada; al terminar la siguiente vuelve a Encendida. No cuenta rondas: solo Finalizar Ronda */
  combatants().forEach(x=>{ const v=x.f.vengR; if(!v||num(cur)!==num(v.from)+1) return; mutate(x.key,f=>{ delete f.vengR; }); Object.entries(v.por||{}).forEach(([k,n])=>{ const amt=2*num(n); if(amt>0&&combatant(k)){ damageTo(k,amt); lines.push({k:'',t:`Venganza de ${charName(x.f)} devuelve ${amt} de daño a ${charName(combatant(k).f)}.`}); } }); });
  const RN={...(CB.react||{})}; combatants().forEach(x=>{ const r=RN[x.key]; if(!r) return; if(r.st==='usada') RN[x.key]={...r,st:'cargando'}; else if(r.st==='cargando') RN[x.key]={...r,st:null}; });
  cbWrite({ronda:CB.ronda,rondaLog:CB.rondaLog,acted:CB.acted,tn:CB.tn,react:RN});
  logRoll('Fin de ronda',`Ronda ${cur} terminada${lines.length?' · '+lines.map(l=>l.t).join(' · '):' · sin estados'}`,null);
  renderSheet();
}

/* ---------- atacar ---------- */
function cbAttackHTML(){
  const mine=combatants().filter(x=>canEditRef(x));
  let h=`<div class="card"><h2>Atacar</h2>`;
  if(!mine.length) return h+`<p class="note">No controlas a ningún combatiente.</p></div>`;
  if(!mine.some(x=>x.key===CBU.atk)){ CBU.atk=mine[0].key; CBU.mv=''; CBU.picking=false; }
  const x=combatant(CBU.atk); let mvs=(x.f.moves||[]).filter(Boolean);
  if(x.key!==CBU.cmdFor){ CBU.cmdFor=x.key; CBU.cmdOpen=false; }
  const hb=x.f.habilidad||'';
  h+=`<div class="grid g3"><label class="f">Personaje<select data-cbf="atk">${mine.map(y=>`<option value="${esc(y.key)}"${y.key===CBU.atk?' selected':''}>${esc(charName(y.f))} · ${esc(ownerLabel(y))}</option>`).join('')}</select></label>${hb?`<div class="f habact"><span>Habilidad</span><button class="btn" data-cb="hab" title="${esc(habMap.get(hb)||'')}">✦ ${esc(habNombre(hb))}</button></div>`:''}</div>`;
  if(hb&&CBU.habMsg&&CBU.habMsg.k===x.key) h+=`<div class="steps-res" style="margin-top:8px">${CBU.habMsg.lines.map(t=>`<div class="ok">${esc(t)}</div>`).join('')}</div>`;
  if(x.f.tipo==='E'&&!mvs.includes('M0000')) mvs.unshift('M0000'); /* Forcejeo: movimiento estándar de todo Entrenador */
  if(reactActive(x.key)){ mvs=mvs.filter(id=>id===reactOf(x.key).mv); h+=`<p class="note">Reacción: solo puede usar ${esc((atkById.get(reactOf(x.key).mv)||[])[1]||'su movimiento')} y no gasta la Acción.</p>`; }
  const ru=reactActive(x.key)?null:recuOf(x.key), ruE=!!ru&&recuEspera(x.key);
  if(ru){ mvs=[ru.mv]; const nm=esc((atkById.get(ru.mv)||[])[1]||'el mismo movimiento'); h+=`<div class="row" style="margin-top:8px"><span class="note">Recurrente: ${ruE?`falta que el Blanco evada, colisione o reciba el golpe. Si no lo esquiva, puede repetir ${nm}`:`puede usar ${nm} de nuevo ahora`}. Después gasta la Acción.</span>${ruE?'':`<button class="btn sm" data-cb="recuNo" data-k="${esc(x.key)}">No repetir</button>`}</div>`; }
  if(!reactActive(x.key)) mvs=mvs.filter(id=>num((atkById.get(id)||[])[8])>=0); /* prioridad negativa: solo se usan como Reacción */
  mvs=mvs.filter(id=>!(['M0306','M0552'].includes(id)&&atrapadoF(x.f))); /* Bastión Final y Arraigo: no se usan mientras esté Atrapado */
  if(!mvs.length) return h+`<p class="note">Este personaje no tiene movimientos.</p></div>`;
  h+=`<div class="mvlist">`;
  if(x.f.tipo==='E'&&!ru) h+=`<div class="mvrow cmdrow${CBU.cmdOpen?' on':''}"><div class="mvhead"><button class="mvname" data-cb="cmdopen" aria-expanded="${!!CBU.cmdOpen}" title="Ver las acciones de Entrenador">Comandar</button></div>
      <div class="mvdata">${badge('Sin Tipo','DDDDDD')} <span class="pill">Acción de Entrenador</span></div>
      <div class="mvfx">Toma una acción de entrenador.</div>${CBU.cmdOpen?cmdHTML(x):''}</div>`;
  for(const id of mvs){ const ai=attackInfo(x,id,reactActive(x.key)&&reactOf(x.key).mv===id); if(!ai) continue; const m=ai.mi.m; const on=CBU.picking&&CBU.mv===id; const mode=targetMode(m);
    h+=`<div class="mvrow${on?' on':''}"${CN_SOC.includes(m[14])?` style="border-left:6px solid #${SOCIAL_BG[m[14]]}"`:''}><div class="mvhead"><button class="mvname" data-cb="pick" data-mv="${id}"${ruE?' disabled':''} title="Atacar con ${esc(m[1])}">${esc(m[1])}</button>
        <label class="mini" title="Bonus a la Clase de Dado">CD <input type="number" data-cbf="bonus" data-mv="${id}" value="${num(CBU.bon[id])}" aria-label="Bonus CD de ${esc(m[1])}"></label>
        <label class="mini" title="Repeticiones seguidas">Rep. <input type="number" min="0" data-cbf="rep" data-mv="${id}" value="${ai.n}" aria-label="Repeticiones de ${esc(m[1])}"></label></div>
      <div class="mvdata">${chip(ai.mi.tipo)} ${claseChip(m[3])} <span>Prec <b>${ai.prec}%</b>${ai.pen?` <span class="ko">(−${ai.pen})</span>`:''}</span><span>CD <b>${ai.mi.dice==='-'?'—':ai.mi.dice}</b></span><span>Prio <b>${ai.mi.prio>0?'+':''}${ai.mi.prio}</b></span><span>${esc(m[10])}</span>${m[14]&&m[14]!=='-'?socialChip(m[14]):''}</div>
      <div class="mvfx">${fxCombate(m,ai.mi.tipo)}${CN.fase===4?fxConcurso(m[0]):''}${ai.reR!==null?`<div class="re">R. Extra <b>${pct(ai.reR)}</b></div>`:''}</div>`;
    if(on){ const others=combatants().filter(y=>y.key!==x.key);
      h+=`<div class="mvpick">${mode==='none'?'':`<div class="note">${mode==='single'?'Elige el objetivo':'Elige los objetivos'}</div><div class="grid g2" style="margin-top:6px">${others.map(y=>`<label class="row" style="gap:6px"><input type="${mode==='single'?'radio':'checkbox'}" name="cbt" data-cbt="${esc(y.key)}" ${CBU.targets.includes(y.key)?'checked':''}> ${esc(charName(y.f))} <span class="note">${esc(ownerLabel(y))}</span></label>`).join('')||'<p class="note">No hay otros combatientes.</p>'}</div>`}
        <div class="row" style="margin-top:8px"><button class="btn pri" data-cb="roll" ${mode!=='none'&&!CBU.targets.length?'disabled':''}>Lanzar dados</button><button class="btn" data-cb="cancel">Cancelar</button></div></div>`; }
    h+=`</div>`; }
  return h+`</div><p class="note">Clic en el nombre de un movimiento para atacar con él. La Precisión ya descuenta las repeticiones.</p></div>`;
}
/* ---------- Comandar: acciones del Entrenador (se despliegan desde la opción «Comandar») ---------- */
/* [nombre, Talento, Atributo por defecto, efecto, clave] · las Órdenes (clave apunta/esquiva/critico/mueve) van a un Pokémon suyo y se tiran contra la dificultad del rival */
const COMANDAR=[
  ['¡Apunta!','Precision','DES','El Pokémon resta 10 a la tirada de Precisión de su siguiente ataque.','apunta'],
  ['¡Esquiva!','Perspicacia','SAB','El Pokémon resta 10 a su siguiente tirada de Esquiva o Temple.','esquiva'],
  ['¡Punto débil!','Teoria','SAB','+1 al Índice de Crítico del siguiente ataque del Pokémon.','critico'],
  ['¡Muévete!','Presencia','CAR','+1 etapa de Velocidad del Pokémon (+5 ft).','mueve'],
  ['Retrasar Acción','','','El Pokémon espera: el jugador indica cuándo actúa, gastando la Reacción del Entrenador. Si la ronda termina, se pierde.',''],
  ['Usar Objeto','Aplicacion','ENE','Si supera la dificultad, el Entrenador usa un objeto de su mochila.','obj'],
  ['Lanzar Pokéball','Precision','DES','Abre la ventana de Captura: elige la Ball, el objetivo y los bonos. Siempre se gasta 1 Ball. El Master define la dificultad.','ball']];
const ORDEN_FIJA={apunta:10,esquiva:10,critico:1,mueve:5};
const DIF_RANGO={Starter:['Fácil',9],Beginner:['Sencilla',13],Amateur:['Media',17],Elite:['Desafiante',21],Master:['Difícil',27],Legend:['Imposible',33]};
/* Dificultad de Comandar: la del rival de mayor Rango (Starter = Fácil, Beginner = Sencilla…) */
function cmdDif(x){ const riv=combatants().filter(y=>!aliados(y.key,x.key)&&!(y.src===x.src&&y.uid===x.uid)); let best=null;
  for(const y of riv) if(!best||ri(y.f.rango)>ri(best.f.rango)) best=y;
  const rk=best&&DIF_RANGO[best.f.rango]?best.f.rango:'Starter'; const [n,v]=DIF_RANGO[rk]; return {n,v,rk,by:best?charName(best.f):''}; }
const ORDEN_TXT=o=>o.k==='apunta'?`−${o.v} a su tirada de Precisión`:o.k==='esquiva'?`−${o.v} a su tirada de Esquiva o Temple`:o.k==='critico'?`+${o.v} al Índice de Crítico`:`+1 etapa de Velocidad (+${o.v} ft)`;
const misPokemon=x=>combatants().filter(y=>y.f.tipo==='P'&&y.src===x.src&&y.uid===x.uid&&(!y.f.entrenador||y.f.entrenador===x.id));
/* Comandar › Usar Objeto: objetos de su Mochila con efecto usable en combate, y a quién se los da (él o sus Pokémon en combate) */
/* Usar una Ball: la misma ventana en la Mochila (fuera de combate) y en Comandar › Lanzar Pokéball. Tira en Mesa y gasta 1.
   Regla: 1d20 + Atributo + Talento + Bonos de Captura + Ball (wiki/captura.md). La guía es 0 a +6, pero el Master puede dar el que quiera: el campo es libre. El Master compara con la dificultad.
   En combate se elige Ball y objetivo, y la app suma sola la barra del rival (+1 amarilla, +2 roja) y +1 por estado */
const esBall=n=>{ const r=preNombre(n); return !!r&&/\bBall\b/.test(r[4])&&usoTags(r).includes('Captura'); };
/* Bono de la Ball según su texto de la Tienda: fijo, condiciones que se marcan, u opciones excluyentes */
const ballsDe=x=>(x.f.mochila||[]).map((it,i)=>({it,i})).filter(o=>num(o.it.cant)>0&&esBall(o.it.obj));
/* Condiciones que la app comprueba sola en combate. El sabor favorito no se marca: es secreto */
const BALL_AUTO={'Malla Ball':y=>tiposDe(y.f).some(t=>t==='Agua'||t==='Bicho'),'Veloz Ball':()=>num(CB.ronda)<=1,'Ensueño Ball':y=>y.f.estF==='Adormilado'||y.f.estM==='Adormilado'};
function ballAuto(n,txt,x,y){ if(!y) return false; if(BALL_AUTO[n]) return !!BALL_AUTO[n](y,x);
  if(/Rango (menor que|inferior al) el? ?Entrenador/i.test(txt)) return ri(y.f.rango)<ri(x.f.rango); if(/Rango superior al Entrenador/i.test(txt)) return ri(y.f.rango)>ri(x.f.rango); return false; }
function ballCombate(y){ const why=[]; let v=0; if(!y) return {v,why}; const vf=psFrac(y.f); if(vf<VIDA_CRIT){ v+=2; why.push('barra roja +2'); } else if(vf<VIDA_BAJA){ v+=1; why.push('barra amarilla +1'); }
  const ne=(y.f.estF?1:0)+(y.f.estM?1:0); if(ne){ v+=ne; why.push(`${ne} estado${ne>1?'s':''} alterado${ne>1?'s':''} +${ne}`); } return {v,why}; }
function ballBono(n){ const r=preNombre(n), N=String(r[4]), tx=String(r[9]||'');
  if(/captura segura/i.test(tx)) return {segura:true,fijo:0,conds:[],ops:null};
  if(N==='Turno Ball') return {fijo:0,conds:[],ops:[[0,'Rondas 1 a 3, o fuera de combate'],[1,'Desde la ronda 4'],[2,'Desde la ronda 7'],[3,'Desde la ronda 10']]};
  if(N==='Peso Ball') return {fijo:0,conds:[],ops:[[0,'VIT del Pokémon de 3 o menos'],[1,'VIT mayor a 3'],[2,'VIT mayor a 6']]};
  if(N==='Ente Ball') return {fijo:0,conds:[],ops:[[-2,'Cualquier otro Pokémon'],[3,'Es un Ultraente']]};
  const o={fijo:0,conds:[],ops:null};
  for(const m of tx.matchAll(/([+−-]\d+)\s*(?:a la (?:tirada de )?Captura)?([^+]*)/g)){ const v=num(m[1].replace('−','-')), c=m[2].replace(/^[\s,;:.]+|[\s;.]+$/g,''); if(!v) continue; if(!c||c[0]==='(') o.fijo+=v; else o.conds.push([v,c[0].toUpperCase()+c.slice(1)]); }
  return o; }
function ballModal(i,ck){ const ref=S.open, cx=()=>ck?combatant(ck):null; let it=((ck?cx().f:S.cur).mochila||[])[i]; if(!it||num(it.cant)<1||!esBall(it.obj)) return; let nom=it.obj, bb;
  if(!ck&&!isMaster()&&inCombat(refKey(ref))){ showBanner('En combate, la Ball se lanza con la Acción del Entrenador: Combate › Comandar › Lanzar Pokéball.'); return; }
  const riv=()=>ck?cmdRivales(cx()).filter(y=>y.f.tipo==='P'):[];
  const st={attr:'DES',tal:'Precision',x:0,op:0,on:[],chk:{},t:ck?(riv()[0]||{}).key||'':''};
  const inicia=()=>{ bb=ballBono(nom); const y=ck?combatant(st.t):null, r=num(CB.ronda); st.op=!bb.ops?0:ck&&nom==='Turno Ball'?(r>=10?3:r>=7?2:r>=4?1:0):bb.ops[0][0]; st.on=bb.conds.map(q=>!!ck&&ballAuto(nom,q[1],cx(),y)); };
  inicia();
  const m=modalOpen('<div class="modal ballm" role="dialog" aria-modal="true" aria-labelledby="bl-t"></div>'), box=m.firstChild;
  const datos=()=>{ const f=ck?cx().f:S.cur, c=calc(f), cb=ballCombate(ck?combatant(st.t):null), cq=rasgoConsultas(f,st.attr,st.tal).map(x=>/\bBalls?\b/.test(String(x.r[4]))?{...x,auto:true}:x), rs=rasgoSuma(cq,st.chk), a=num(c.A[st.attr]), t=st.tal?talBonus(f,st.tal):0, b=bb.fijo+st.op+bb.conds.reduce((s,q,j)=>s+(st.on[j]?q[0]:0),0); return {f,c,cq,rs,a,t,b,cb,tot:a+t+b+rs.v+st.x+cb.v}; };
  const pinta=()=>{ const {f,c,cq,rs,b,cb,tot}=datos(), rv=riv(); it=(f.mochila||[]).find(q=>q.obj===nom)||it;
    box.innerHTML=`<h3 id="bl-t">${ck?'Lanzar Pokéball':'Usar '+esc(nom)}</h3>`+(ck?`<div class="grid g2"><label class="f">Ball<select data-b="ball">${ballsDe({f}).map(o=>`<option value="${o.i}"${o.it.obj===nom?' selected':''}>${esc(o.it.obj)} (${num(o.it.cant)})</option>`).join('')}</select></label><label class="f">Objetivo<select data-b="t">${rv.map(y=>`<option value="${esc(y.key)}"${y.key===st.t?' selected':''}>${esc(charName(y.f))} (${Math.round(psFrac(y.f)*100)} % PS)</option>`).join('')||'<option value="">Sin rivales</option>'}</select></label></div>`:'')+(bb.segura?`<p class="note" style="margin:0">${esc((preNombre(nom)||[])[9])} No necesita tirada.</p>`:`
    <div class="grid g2"><label class="f">Atributo<select data-b="attr">${ATTR.map(k=>`<option value="${k}"${st.attr===k?' selected':''}>${ATTR_FULL[k]} (${sg(c.A[k])||'+0'})</option>`).join('')}</select></label>
    <label class="f">Talento<select data-b="tal"><option value="">Ninguno</option>${ALL_TAL.map(t=>`<option value="${t}"${st.tal===t?' selected':''}>${TAL_LABEL(t)} (${sg(talBonus(f,t))||'+0'})</option>`).join('')}</select></label></div>
    ${cq.length?`<div class="rs-ask"><div class="k">Méritos y Defectos</div>${cq.map(x=>`<label><input type="checkbox" data-b="ras" data-rid="${esc(x.id)}"${rasgoOn(x,st.chk)?' checked':''}> <b class="rs-cond">${esc(x.r[0])}</b> ${x.r[2]===-99?'falla automáticamente':sg(x.r[2])}${x.r[4]?` <span class="note">(${esc(x.r[4])})</span>`:''}</label>`).join('')}</div>`:'<div class="rs-ask"><div class="k">Méritos y Defectos</div><span class="note">Ninguno de los suyos se consulta con este Atributo y Talento.</span></div>'}
    <label class="f">Bono de Captura (lo define el Master)<input type="number" step="1" data-b="x" value="${st.x}"></label>
    ${ck?`<div class="rs-ask"><div class="k">Bono de combate: ${sg(cb.v)||'+0'}</div><span class="note">${cb.why.length?esc(cb.why.join(' · ')):'El objetivo tiene la mitad o más de sus PS y ningún estado.'}</span></div>`:''}
    <div class="rs-ask"><div class="k">Bono de la Ball: ${sg(b)||'+0'}</div>${bb.ops?bb.ops.map(q=>`<label><input type="radio" name="blop" data-b="op" value="${q[0]}"${st.op===q[0]?' checked':''}> ${sg(q[0])||'+0'} · ${esc(q[1])}</label>`).join(''):bb.conds.length?bb.conds.map((q,j)=>`<label><input type="checkbox" data-b="on" data-j="${j}"${st.on[j]?' checked':''}> ${sg(q[0])} · ${esc(q[1])}</label>`).join(''):'<span class="note">Fijo, siempre se aplica.</span>'}</div>
    <div class="balltot">1d20 ${tot<0?'−':'+'} <b>${Math.abs(tot)}</b>${rs.fail?` · <span class="ko">${esc(rs.fail)}: falla automáticamente</span>`:''}</div>`)+
    `<p class="note" style="margin:0">${ck?'Gasta la Acción y 1 Ball siempre. ':'Se gasta 1 siempre. '}${num(it.cant)>1?`Te quedarán ${num(it.cant)-1}.`:'Es la última.'}</p><div class="row modal-acts"><button class="btn" data-m="x">Cancelar</button><button class="btn pri" data-m="ok"${ck&&!combatant(st.t)?' disabled':''}>${bb.segura?'Usar':'Lanzar'}</button></div>`; };
  const cierra=()=>{ document.removeEventListener('keydown',tecla); m.remove(); }, tecla=e=>{ if(e.key==='Escape') cierra(); };
  const lanza=sec=>{ const X=cx(), Y=ck?combatant(st.t):null; if(ck?!X||!canEditRef(X):!S.cur||!S.open||refKey(S.open)!==refKey(ref)) return; if(ck&&(!Y||!riv().some(y=>y.key===st.t))){ showBanner('El objetivo ya no está en el combate.'); return; }
    const f=structuredClone(ck?X.f:S.cur), l=f.mochila||[]; let j=l[i]&&l[i].obj===nom?i:l.findIndex(q=>q.obj===nom&&num(q.cant)>0); if(j<0||num(l[j].cant)<1){ showBanner(`Ya no queda ${nom} en la Mochila.`); return; }
    const a_=ck?`Comandar Lanzar Pokéball a ${charName(Y.f)} · `:''; let res, txt, nat='', val=null; if(ck) pushUndo();
    if(bb.segura){ txt=`${nom}: captura segura`; res={v:'✓',cls:'ok',html:'Captura segura'}; }
    else { const D_=datos(), r=D_.rs.fail?1:d(20), tot=r+D_.tot; nat=D_.rs.fail?`${D_.rs.fail}: falla automáticamente`:r===20?'20 natural: captura':r===1?'1 natural: falla':'';
      const mas=(v,n)=>` ${v<0?'−':'+'} ${n?n+' ':''}${Math.abs(v)}`;
      val=tot; txt=`${nom}: 1d20 [${D_.rs.fail?'—':r}]${mas(D_.a,st.attr)}${st.tal?mas(D_.t,TAL_LABEL(st.tal)):''}${D_.b?mas(D_.b,'Ball'):''}${D_.rs.txt}${D_.cb.v?mas(D_.cb.v,`Combate (${D_.cb.why.join(', ')})`):''}${st.x?mas(st.x,'Bono de Captura'):''}`;
      res={v:tot,cls:D_.rs.fail||r===1?'ko':r===20?'ok':'',html:esc(txt)+(nat?`<br><b class="${r===20?'ok':'ko'}">${esc(nat)}</b>`:'')}; }
    logRoll(charName(f),a_+txt+(nat?' · '+nat:''),val,sec);
    if(ck){ mutate(ck,tf=>{ const l2=tf.mochila||[], q=l2[j]; if(!q||q.obj!==nom) return; q.cant=num(q.cant)-1; eqTrim(q); if(q.cant<=0) l2.splice(j,1); });
      const steps=[{k:nat?(res.cls||'ko'):'',t:txt+(val!==null?` = ${val}`:'')+(nat?` → ${nat}`:'')},{k:'ok',t:`Gasta 1 ${nom}.${bb.segura?'':' El Master define si la captura prospera.'}`}];
      cbWrite({last:{ts:Date.now(),by:charName(f),byKey:ck,mv:`Lanzar Pokéball a ${charName(Y.f)}`,mvId:'',cls:'Comandar',cmd:true,go:true,steps,res:[],selfDone:true}}); CBU.cmdOpen=false; markActed(ck); renderSheet(); return; }
    l[j].cant=num(l[j].cant)-1; eqTrim(l[j]); if(l[j].cant<=0){ l.splice(j,1); T.eqI=T.useI=T.mdet=null; }
    saveFicha(ref,f); renderSheet(); openRP({kind:'res',title:`Captura · ${nom}`,res}); };
  m.addEventListener('change',e=>{ const el=e.target, k=el.dataset.b; if(!k) return;
    if(k==='attr'||k==='tal') st[k]=el.value; else if(k==='ball'){ nom=((cx().f.mochila||[])[num(el.value)]||{obj:nom}).obj; inicia(); } else if(k==='t'){ st.t=el.value; inicia(); } else if(k==='x') st.x=Math.round(num(el.value)); else if(k==='op') st.op=num(el.value); else if(k==='on') st.on[num(el.dataset.j)]=el.checked; else if(k==='ras') st.chk[el.dataset.rid]=el.checked;
    const q=k==='op'?`[data-b="op"][value="${el.value}"]`:k==='on'?`[data-b="on"][data-j="${el.dataset.j}"]`:k==='ras'?`[data-rid="${CSS.escape(el.dataset.rid)}"]`:`[data-b="${k}"]`; setTimeout(()=>{ if(!m.isConnected) return; const foco=box.contains(document.activeElement)&&document.activeElement===el; pinta(); if(foco){ const n=box.querySelector(q); if(n) n.focus(); } },0); });
  m.addEventListener('pointerdown',e=>{ if(e.target.closest('[data-m]')) { const x=box.querySelector('[data-b="x"]'); if(x) st.x=Math.round(num(x.value)); } });
  m.addEventListener('click',e=>{ const b=e.target.closest('[data-m]'); if(!b){ if(e.target===m) cierra(); return; } const x=box.querySelector('[data-b="x"]'); if(x) st.x=Math.round(num(x.value)); cierra(); if(b.dataset.m==='ok'){ if(!ck&&isMaster()&&ref.src==='master') askSecreta(lanza); else lanza(false); } });
  document.addEventListener('keydown',tecla); pinta(); (box.querySelector('select')||box.querySelector('[data-m="ok"]')).focus(); }
function cmdRivales(x){ return combatants().filter(y=>!aliados(y.key,x.key)&&!(y.src===x.src&&y.uid===x.uid)); }
function cmdObjetos(x){ return (x.f.mochila||[]).map((it,i)=>({it,i,spec:usoDe(it.obj)})).filter(o=>o.spec&&o.spec.combate&&num(o.it.cant)>0); }
function cmdObjDest(x,spec){ const l=[]; if(spec.para!=='P') l.push(x); if(spec.para!=='E') l.push(...misPokemon(x)); return l; }
function cmdObjHTML(x){ const os=cmdObjetos(x); if(!os.length) return '<div class="note">No tiene objetos usables en combate en su Mochila.</div>';
  if(!os.some(o=>o.i===CBU.objI)) CBU.objI=os[0].i; const sel=os.find(o=>o.i===CBU.objI); const ds=cmdObjDest(x,sel.spec); if(!ds.some(y=>y.key===CBU.objT)) CBU.objT=(ds[0]||{}).key||'';
  return `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><label class="mini">Objeto <select data-cmdobj>${os.map(o=>`<option value="${o.i}"${o.i===CBU.objI?' selected':''}>${esc(o.it.obj)} (${num(o.it.cant)})</option>`).join('')}</select></label>
    <label class="mini">Para <select data-cmdobjt>${ds.map(y=>`<option value="${esc(y.key)}"${y.key===CBU.objT?' selected':''}>${esc(charName(y.f))}</option>`).join('')}</select></label><span class="note">${esc(sel.it.efecto||'')}</span></div>`; }
function cmdHTML(x){ const f=x.f, c=calc(f); const pk=misPokemon(x); CBU.cmdA ||= {};
  if(!pk.some(y=>y.key===CBU.cmdT)) CBU.cmdT=pk[0]?pk[0].key:'';
  const dif=cmdDif(x);
  let h=`<div class="mvpick cmdpick"><p class="note" style="margin:0 0 6px">Las Órdenes y Usar Objeto se tiran contra la dificultad <b>${dif.n} (${dif.v})</b>${dif.by?`, por el rival de mayor Rango: ${esc(dif.by)} (${esc(dif.rk)})`:' (no hay rivales)'}. Si tienen éxito, el bono dura hasta usarse o hasta el final de la siguiente ronda. Una acción de Entrenador por ronda.</p>`;
  h+=pk.length?`<div class="grid g3"><label class="f">Pokémon que recibe la Orden<select data-cmdt>${pk.map(y=>`<option value="${esc(y.key)}"${y.key===CBU.cmdT?' selected':''}>${esc(charName(y.f))}</option>`).join('')}</select></label></div>`:'<p class="note">No tiene Pokémon suyos en el combate: las Órdenes y Retrasar Acción no están disponibles.</p>';
  h+=`<div class="mvlist">`+COMANDAR.map((o,i)=>{ if(o[4]==='ball'){ const n=ballsDe(x).reduce((s,q)=>s+num(q.it.cant),0); return `<div class="mvrow"><div class="mvhead"><button class="mvname" data-cb="cmd" data-i="${i}" aria-haspopup="dialog" ${n?'':'disabled'}>${esc(o[0])}</button></div>
      <div class="mvdata">${badge('Sin Tipo','DDDDDD')} <span class="pill">Comandar</span><span>${n?`${n} ${n===1?'Ball':'Balls'} en la Mochila`:'No tiene Balls en su Mochila'}</span><span>Tirada <b>1d20 + Atributo + Talento</b></span></div>
      <div class="mvfx">${esc(o[3])}</div></div>`; }
    const t=o[1], orden=!!ORDEN_FIJA[o[4]], need=orden||!o[4]; const ex=orden?ordenExtra(f,combatant(CBU.cmdT)):{b:0,why:[]}, b=t?talBonus(f,t)+ex.b:0, a=CBU.cmdA[i]||o[2];
    return `<div class="mvrow"><div class="mvhead"><button class="mvname" data-cb="cmd" data-i="${i}" ${need&&!pk.length?'disabled':''}>${esc(o[0])}</button>
      ${t?`<label class="mini">Atributo <select data-cmda="${i}">${ATTR.map(k=>`<option value="${k}"${k===a?' selected':''}>${k} (${sg(c.A[k])||0})</option>`).join('')}</select></label>`:''}</div>
      <div class="mvdata">${badge('Sin Tipo','DDDDDD')} <span class="pill">Comandar</span>${t?`<span>${esc(TAL_LABEL(t))} <b>${sg(b)||0}</b>${ex.why.length?` <span class="note">(${esc(ex.why.join(', '))})</span>`:''}</span><span>Tirada <b>1d20 + ${a} + ${esc(TAL_LABEL(t))}</b></span>`:'<span>Sin tirada</span>'}</div>
      <div class="mvfx">${esc(o[3])}</div>${t?rasgoAskHTML(rasgoConsultas(f,a,t),(CBU.cmdR||{})[i],`data-cmdr="${i}"`):''}${o[4]==='obj'?cmdObjHTML(x):''}</div>`; }).join('')+`</div></div>`;
  return h; }
function doComandar(i){ const x=combatant(CBU.atk); if(!x||!canEditRef(x)||x.f.tipo!=='E') return; const o=COMANDAR[i]; if(!o) return;
  if(o[4]==='ball'){ const b=ballsDe(x)[0]; if(b) ballModal(b.i,x.key); else showBanner('No tiene Balls en su Mochila.'); return; }
  const orden=!!ORDEN_FIJA[o[4]], need=orden||!o[4]; const y=combatant(CBU.cmdT); if(need&&!y) return;
  pushUndo();
  const f=x.f, c=calc(f), t=o[1], ex=orden?ordenExtra(f,y):{b:0,why:[]}, b=t?talBonus(f,t)+ex.b:0; const steps=[]; let val=null, short;
  if(t){ const a=(CBU.cmdA||{})[i]||o[2]; const rs=rasgoSuma(rasgoConsultas(f,a,t),(CBU.cmdR||{})[i]); const r=rs.fail?1:d(20), tot=r+num(c.A[a])+b+rs.v; val=tot;
    const roll=`1d20 [${rs.fail?'—':r}] + ${a} ${sg(c.A[a])||0} + ${TAL_LABEL(t)} ${sg(b)||0}${ex.why.length?` (${ex.why.join(', ')})`:''}${rs.txt} = ${tot}${rs.fail?` · ${rs.fail}: falla automáticamente`:''}`;
    if(o[4]==='obj'){ const dif=cmdDif(x); const ok=r!==1&&(r===20||tot>=dif.v);
      steps.push({k:ok?'ok':'ko',t:`${roll} contra ${dif.n} (${dif.v}) → ${ok?'éxito':'falla'}${r===20?' (20 natural)':r===1?' (1 natural)':''}`});
      const os=cmdObjetos(x), ob=os.find(q=>q.i===CBU.objI), dest=ob&&cmdObjDest(x,ob.spec).find(y=>y.key===CBU.objT);
      if(ok&&ob&&dest){ let txt=''; const gasta=tf=>{ const it=(tf.mochila||[])[ob.i]; if(it){ it.cant=num(it.cant)-1; eqTrim(it); if(it.cant<=0) tf.mochila.splice(ob.i,1); } };
        const nada=t=>/no tiene efecto/.test(t);
        if(dest.key===x.key) mutate(x.key,tf=>{ txt=aplicarObjeto(ob.spec,tf,''); if(!nada(txt)) gasta(tf); });
        else { txt=mutate(dest.key,pf=>aplicarObjeto(ob.spec,pf,'')); if(!nada(txt)) mutate(x.key,gasta); }
        if(nada(txt)) txt+=' No se gasta.';
        steps.push({k:'ok',t:`Usa ${ob.it.obj}. ${txt}`}); }
      else steps.push({k:ok?'ok':'ko',t:ok?'El Entrenador usa un objeto de su mochila (elige el objeto en Comandar para aplicarlo solo).':'El rival se antepone al Entrenador sin dar tiempo de usarlo; no gasta el objeto.'});
      short=`${o[0]}: ${roll} vs ${dif.v} · ${ok?'éxito':'falla'}`; }
    else if(orden){ const dif=cmdDif(x); const ok=r!==1&&(r===20||tot>=dif.v); const k=o[4], v=ORDEN_FIJA[k];
      steps.push({k:ok?'ok':'ko',t:`${roll} contra ${dif.n} (${dif.v}) → ${ok?'éxito':'falla'}${r===20?' (20 natural)':r===1?' (1 natural)':''}`});
      if(ok){ mutate(y.key,pf=>{ pf.orden={k,v,n:o[0],by:charName(f),hasta:num(CB.ronda)+1}; }); steps.push({k:'ok',t:`${charName(y.f)}: ${ORDEN_TXT({k,v})} hasta usarlo o hasta el final de la ronda ${num(CB.ronda)+1}.`}); }
      else steps.push({k:'ko',t:'La Orden no se cumple.'});
      short=`${o[0]} (${charName(y.f)}): ${roll} vs ${dif.v} · ${ok?'éxito':'falla'}`; }
    else { steps.push({k:'',t:roll}); steps.push({k:'fx',t:o[3]}); short=`${o[0]}: ${roll}`; } }
  else { steps.push({k:'fx',t:`${charName(y.f)} espera. ${o[3]}`}); short=`${o[0]} (${charName(y.f)})`; }
  const last={ts:Date.now(),by:charName(f),byKey:x.key,mv:o[0],mvId:'',cls:'Comandar',cmd:true,go:true,steps,res:[],selfDone:true};
  cbWrite({last}); logRoll(charName(f),'Comandar '+short,val);
  CBU.cmdOpen=false; markActed(x.key); renderSheet(); }
function rollDamage(ai,target,crit,bonus){
  const m=ai.mi.m; const tc=calc(target.f); const heal=hasCat(m,'Curacion')&&!hasCat(m,'Drenaje');
  const B0=baseDe(m,ai.f,target.f); const isNum=typeof B0==='number'&&B0>0;
  if(heal){ if(!isNum) return {heal:true,val:null,det:'Sin dado'}; const idx=clamp(B0+ai.mi.stab+num(bonus)+ai.mi.cm.cd,1,24); const dd=dice(idx); const rl=rollDice(dd); let v=rl.t+(ai.mi.atr||0); if(crit) v*=2; return {heal:true,val:v,det:`${dd} [${rl.r.join(', ')}] + ${ai.mi.atr||0}${crit?' × 2 (crítico)':''}`}; }
  const T=ai.mi.tipo, hm=ai.mi.hm, th=tc.em.hk||[], self=ai.x&&ai.x.key===target.key;
  /* inmunidades por la Habilidad del objetivo */
  if(!self){
    const ab=th.find(h=>/^(inmuneTipo|absorbe):/.test(h.k)&&deacc(h.k.split(':')[1])===T);
    if(ab&&!ab.k.startsWith('absorbe')) return {val:0,det:`Inmune (${ab.nm})`,immune:true};
    if(ab) var absorbe=ab.nm;
    const ic=th.find(h=>h.k.startsWith('inmuneCat:')&&hasCat(m,h.k.slice(10))); if(ic) return {val:0,det:`Inmune (${ic.nm})`,immune:true};
    const ie=th.find(h=>h.k==='inmuneClase:Estado'); if(ie&&m[3]==='Estado') return {val:null,det:`Sin efecto (${ie.nm})`,immune:true};
    const sa=th.find(h=>h.k==='sinDañoAliados'); if(sa&&ai.x&&aliados(ai.x.key,target.key)) return {val:0,det:`Sin daño de aliados (${sa.nm})`,immune:true}; }
  const e=effectiveness(T,tc.tipos,m[0],hm.golpea,CD_POR_TIPO);
  if(e.immune) return {val:0,det:'Inmune',immune:true};
  const sg2=th.find(h=>h.k==='soloSuper'); if(sg2&&!self&&e.steps<=0&&m[3]!=='Estado') return {val:0,det:`Inmune: solo le daña lo súper eficaz (${sg2.nm})`,immune:true};
  const pe=th.find(h=>h.k==='pocoEficazRecv'); if(pe&&!self) e.steps=Math.min(e.steps,-CD_POR_TIPO);
  const hx=[];
  const nc=th.find(h=>h.k==='noCritRecv'); if(crit&&nc){ crit=false; hx.push(`${nc.nm}: no recibe críticos`); }
  if(!crit&&ai.mi.m[0]==='M0790'&&[target.f.estF,target.f.estM].includes('Envenenado')){ crit=true; hx.push('Blanco Envenenado: Golpe Crítico (Mil Puas Tóxicas)'); }
  if(!crit&&ai.x&&habRowsOf(ai.f,['Siempre']).some(r=>r[5]==='critico'&&habCondOk(r[3],ai.f,ai.x.key,{blanco:target.f}))){ crit=true; hx.push(`${habOf(ai.f)}: siempre crítico`); }
  if(!isNum){ if(m[3]==='Estado'&&crit){ const ak=short(m[4]); const v=ai.c.A[ak]||0; return {val:v,det:`Crítico de Estado: daño igual a ${ak} (${v})`}; } return {val:null,det:'Sin daño'}; }
  const by=self?null:bayaDe(target.f); let usaB=''; if(by&&by.crit&&crit){ crit=false; usaB=by.n; hx.push(`${by.n}: el crítico pasa a golpe normal`); }
  const own=num(ai.c.em.cdOwn[T]), recv=num(tc.em.cdRecv[T]);
  let hcd=0;
  for(const h of hkOf(ai.c.em,/^cdOwn:(super|critico)$/)) if(h.k==='cdOwn:super'?e.steps>0:crit){ hcd+=hval(h.v); hx.push(`${h.nm} ${sg(hval(h.v))} CD`); }
  for(const h of th.filter(h=>h.k.startsWith('cdRecv:'))){ const q=h.k.slice(7); let ok=false;
    if(q==='todos') ok=true; else if(q==='super') ok=e.steps>0; else if(q==='cat:Contacto') ok=/^contacto/i.test(String(m[10])); else if(q.startsWith('cat:')) ok=hasCat(m,q.slice(4)); else if(q.startsWith('clase:')) ok=deacc(m[3])===deacc(q.slice(6));
    if(ok){ hcd+=hval(h.v); hx.push(`${h.nm} ${sg(hval(h.v))} CD`); } }
  const cm=ai.mi.cm;
  const rsv=cdReserva(m,ai.f); if(rsv) hx.push(`Reserva +${rsv} CD`);
  const vcd=cdVinculo(m,ai.f); if(vcd) hx.push(`Vínculo ${num(ai.f.vinculo)>0?'+':''}${num(ai.f.vinculo)}: +${vcd} CD`);
  let idx=clamp(B0+ai.mi.stab+e.steps+num(bonus)+own+recv+cm.cd+hcd+rsv+vcd,1,24);
  if(by&&by.tipo&&by.tipo===deacc(T)&&idx>1){ idx=Math.max(1,idx-3); usaB=by.n; hx.push(`${by.n} −3 CD`); }
  if(by&&by.clase&&by.clase===m[3]&&idx>1){ idx=Math.max(1,Math.floor(idx/2)); usaB=by.n; hx.push(`${by.n}: mitad de la CD`); }
  const dd=dice(idx); const rl=rollDice(dd);
  const def=m[3]==='Fisico'?tc.A.VIT:m[3]==='Especial'?tc.A.SAB:0;
  let v=Math.max(0,rl.t+ai.mi.atr-def); if(crit) v*=2; if(cm.x2) v*=2; if(ai.cg) v*=2;
  const cbx=self?null:condBlanco(m,ai.f,target.f); if(cbx&&cbx.x2){ v*=2; hx.push(...cbx.notes); }
  const x2=th.find(h=>h.k.startsWith('dañoRecv×2:')&&deacc(h.k.split(':')[1])===T); if(x2){ v*=2; hx.push(`${x2.nm}: recibe doble de ${T}`); }
  const pc=hkOf(ai.c.em,/^daño×2:pocoEficaz$/)[0]; if(pc&&e.steps<0){ v*=2; hx.push(`${pc.nm}: doble daño (poco eficaz)`); }
  if(typeof absorbe!=='undefined'&&absorbe) return {heal:true,val:v,det:`${absorbe}: en vez de recibir daño recupera ${v} PS (${dd} [${rl.r.join(', ')}])`,absorbe:true,immune:true};
  if(by&&by.sup&&e.steps>0&&v>1){ v=Math.floor(v/2); usaB=by.n; hx.push(`${by.n}: mitad del daño`); }
  const ex=[e.steps>0?`súper eficaz +${e.steps}`:e.steps<0?`poco eficaz ${e.steps}`:'',own?`propio ${own>0?'+':''}${own} CD`:'',recv?`objetivo ${recv>0?'+':''}${recv} CD`:'',...cm.notes,...hm.notes,...hx].filter(Boolean).join(', ');
  return {val:v,crit,baya:usaB,det:`${dd} [${rl.r.join(', ')}] + ${ai.mi.atr} ${ai.mi.ak}${def?' − '+def+(m[3]==='Fisico'?' VIT':' SAB'):''}${crit?' × 2 (crítico)':''}${cm.x2?' × 2':''}${ai.cg?' × 2 (Cargado)':''}${ex?' · '+ex:''}`};
}
function doAttack(){
  const x=combatant(CBU.atk); if(!x||!canEditRef(x)) return; { const bl=cnBloqueo(x); if(bl){ showBanner(bl); return; } } const mvId=CBU.mv; const reac=reactActive(x.key)&&reactOf(x.key).mv===mvId; const ai=attackInfo(x,mvId,reac); if(!ai) return; const m=ai.mi.m;
  const ru=reac?null:recuOf(x.key); /* Recurrente: solo puede repetir el mismo movimiento */
  if(ru&&ru.mv!==mvId){ showBanner(`Recurrente: solo puede repetir ${(atkById.get(ru.mv)||[])[1]||'el mismo movimiento'}.`); return; }
  if(ru&&recuEspera(x.key)){ showBanner('Recurrente: primero el Blanco debe evadir, colisionar o recibir el golpe anterior.'); return; }
  if(REFL[mvId]){ reflectUse(x,mvId,reac); return; }
  pushUndo(); const mode=targetMode(m); let tkeys=mode==='none'?[]:CBU.targets.slice();
  const bonus=num(CBU.bon[mvId]);
  /* Movimientos con ronda de preparación o de carga (Excavar, Buceo, Vuelo, Golpe Umbrío, Rayo Solar…): la primera Acción prepara */
  const pr=prepDe(m);
  if(pr&&!(x.f.oculto&&x.f.oculto.mv===mvId)){ const P=condPara(x.f,x.key)||{}; const salta=pr.l==='carga'&&(pr.salvo||[]).some(n=>[P.climaMov,P.campo,P.entorno].includes(n));
    if(!salta){ const nf=structuredClone(x.f); nf.oculto={l:pr.l,mv:mvId,hasta:num(CB.ronda)+1}; if(mvId==='M0156') bumpAttr(nf,'ENE',1); saveFicha(x,nf);
      const txt=pr.l==='carga'?`${m[1]}: usa esta Acción para cargar y lo lanza con su próxima Acción.${mvId==='M0156'?' Gana +1 ENE.':''}`:`${m[1]}: queda ${LUGAR[pr.l].toLowerCase()} y ataca con su próxima Acción. Mientras tanto ${pr.l==='sombra'?'nadie puede golpearlo':'solo lo alcanzan '+ALCANZA[pr.l].join(', ')}.`;
      const last={ts:Date.now(),by:charName(x.f),byKey:x.key,mv:m[1],mvId,tipo:ai.mi.tipo,cls:m[3],rank:m[5],d100:0,prec:ai.prec,hit:false,crit:false,re:false,go:false,steps:[{k:'ok',t:txt}],res:[],selfDone:true};
      CBU.picking=false; CBU.targets=[]; cbWrite({last}); markActed(x.key); logRoll(charName(x.f),`${m[1]}: prepara (${LUGAR[pr.l]})`,null); renderSheet(); return; } }
  const r=d(100); const steps=[]; const ts=Date.now(); if(reac) steps.push({k:'wa',t:'Reacción: no gasta la Acción y el contador de repeticiones no cambia.'});
  if(r===1&&!reac) steps.push({k:'ok',t:accionAdicional(x.key)}); if(r===100) steps.push({k:'ko',t:accionPerdida(x.key)}); /* 01 natural gana Acción adicional; 100 natural la pierde (2026-12-21) */
  const indf=indefensoEnCombate()||(ai.mi.hm.siempre?x:null), siempre=!!indf; /* Indefenso de cualquiera en combate: todo golpea, nadie esquiva */
  const pT=k=>{ const t=combatant(k); return t&&k!==x.key?clamp(ai.prec+condBlanco(m,x.f,t.f).prec,0,100):ai.prec; };
  const best=tkeys.length?Math.max(ai.prec,...tkeys.map(pT)):ai.prec;
  const hit=(r<=best||siempre)&&r!==100;
  steps.push({k:hit?'ok':'ko',t:`Precisión: d100 [${r}] contra ${ai.prec}%${best>ai.prec?` (${best}% contra quien cumple la condición)`:''} → ${hit?'conecta':'falla'}${siempre&&r>ai.prec&&r!==100?` (${habOf(indf.f)}${indf===x?'':' de '+charName(indf.f)}: siempre golpea)`:''}`});
  if(r===1) steps.push({k:'ok',t:'01 natural: +1 al Bono de Evasión.'});
  if(r===100) steps.push({k:'ko',t:'100: fallo crítico, −1 al Bono de Evasión.'});
  let go=hit, crit=false, re=false, postCond=null;
  if(go&&ai.mi.cm.block){ steps.push({k:'ko',t:ai.mi.cm.block+': el movimiento no tiene efecto.'}); go=false; }
  if(go){ const fu=fallaUso(m,x.f,tkeys); if(fu){ steps.push({k:'ko',t:`${m[1]} falla: ${fu}.`}); go=false; } }
  if(go){ for(const cn of ai.c.em.cancel){
      if(cn.kind==='aturdido'){ steps.push({k:'ko',t:`${cn.est}: pierde su Acción.`}); go=false; break; }
      if(r>cn.thr){ if(cn.kind==='pierde'){ steps.push({k:'ko',t:`${cn.est}: la tirada (${r}) supera ${cn.thr}, pierde la acción.`}); go=false; break; }
        if(cn.kind==='self'){ steps.push({k:'wa',t:`${cn.est}: la tirada (${r}) supera ${cn.thr}, el ataque cambia de objetivo hacia sí mismo.`}); tkeys=[x.key]; }
        if(cn.kind==='causante') steps.push({k:'wa',t:`${cn.est}: la tirada (${r}) supera ${cn.thr}, no puede atacar a quien se lo causó.`}); }
      else steps.push({k:'',t:`${cn.est}: la tirada (${r}) no supera ${cn.thr}, actúa con normalidad.`}); } }
  const res=[];
  const nf=structuredClone(x.f); CKEY.set(nf,x.key); nf.usoR={r:num(CB.ronda),mv:mvId}; nf.ultFallo=!hit; if(mvId==='M0156'&&(condPara(x.f,x.key)||{}).climaMov==='Llovizna'){ bumpAttr(nf,'ENE',1); steps.push({k:'ok',t:'Llovizna: salta la carga, gana +1 ENE y golpea en este turno.'}); } if(!reac){ nf.rep={mv:mvId,n:ai.n+1}; if(nf.repLibre&&ai.n>0) delete nf.repLibre; } if(nf.oculto) delete nf.oculto; /* al actuar sale de bajo tierra, del agua o del aire */
  const tx=String(m[11]||''); let recarga=false;
  if(nf.orden&&nf.orden.k!=='esquiva'){ steps.splice(1,0,{k:'ok',t:`Orden ${nf.orden.n} de ${nf.orden.by}: ${ORDEN_TXT(nf.orden)} (se usa en este movimiento).`}); delete nf.orden; }
  let selfNow=false;
  if(go){ crit=r<=Math.round(ai.critR*100); steps.push({k:crit?'ok':'',t:`Crítico (IC ${ai.ic} = ${num(ai.f.ic)} de la ficha${num(ai.c.em.ic)?` + ${num(ai.c.em.ic)} de efectos`:''}${hasCat(m,'Preciso')?' + 1 Preciso':''} → ${pct(ai.critR)}): ${crit?'¡sí!':'no'}`});
    if(ai.reR!==null){ re=r<=Math.round(ai.reR*100); steps.push({k:re?'ok':'',t:`Rango Extra ${pct(ai.reR)}: ${re?'se activa el efecto':'no se activa'}`}); }
    steps.push({k:'fx',t:`Efecto: ${m[11]}`});
    if(ai.mi.cm.notes.length) steps.push({k:'',t:`Condición: ${ai.mi.cm.notes.join(' · ')}`});
    const cl=[]; const nc=condDeMov(m); if(nc&&(!nc.re||re)) postCond=()=>crearCond(nc,x.key,cl,m[1],m[5]);
    if(/^Voto (Agua|Fuego|Planta)$/.test(m[1])){ const V=CB.voto; const ally=V&&num(V.ronda)===num(CB.ronda)&&V.key!==x.key&&V.mv!==mvId&&aliados(V.key,x.key)&&inCombat(V.key);
      if(ally) postCond=()=>crearCond({n:'Arcoíris',r:4},x.key,cl,`${V.name} y ${charName(x.f)} combinan sus Voto`,m[5]);
      cbWrite({voto:ally?null:{ronda:num(CB.ronda),key:x.key,mv:mvId,name:charName(x.f)}}); }
    if(postCond) steps.push({k:'ok',t:'',cl});
    let atibSinBaya=false; if(mvId==='M0375'){ const b=bayaDe(nf); if(!b){ atibSinBaya=true; steps.push({k:'wa',t:'Atiborramiento: no tiene una Baya equipada, falla.'}); } else { gastarBaya(nf,b.n); steps.push({k:'ok',t:`Atiborramiento: se come ${b.n}.`}); if(b.fx){ const tb=aplicarObjeto({n:'',fx:b.fx},nf,''); steps.push({k:'ok',t:`${b.n}: ${tb||'efecto aplicado'}`}); } } }
    if(mode==='none'||!tkeys.length){
      if(mvId==='M0622'&&nf.estM==='Adormilado'){ steps.push({k:'wa',t:`${charName(x.f)} ya está Adormilado: Descanso falla.`}); selfNow=true; }
      else {
      const dr=rollDamage(ai,x,crit,bonus); if(dr.val!==null&&dr.heal) res.push({key:x.key,name:charName(x.f),...dr,selfMove:true});
      const notes=atibSinBaya?[]:mvId==='M0622'?descansoFx(nf,{rank:m[5],by:x.key}):applyOps(nf,parseFx(m),'all',{re,rank:m[5],by:x.key});
      if(notes.length) steps.push({k:'ok',t:`Efectos en ${charName(x.f)}: ${notes.join(' · ')}`});
      selfNow=true; } }
    else for(const k of tkeys){ const t=combatant(k); if(!t) continue;
      if(!siempre&&r>pT(k)){ res.push({key:k,name:charName(t.f),val:null,det:`Falla contra este Blanco: d100 [${r}] > ${pT(k)}%`,immune:true}); continue; }
      const oc=t.f.oculto; let ocx2=false;
      if(oc&&oc.l!=='carga'&&k!==x.key){ if(!(ALCANZA[oc.l]||[]).includes(m[1])){ res.push({key:k,name:charName(t.f),val:null,det:`No lo alcanza: está ${LUGAR[oc.l].toLowerCase()}`,immune:true}); continue; } ocx2=(DOBLE_OC[oc.l]||[]).includes(m[1]); }
      const cc=critCond(m,x.f,t.f,k,x.key); const dr=mvId==='M0350'?{val:Math.max(0,calc(x.f).act),det:`PS actuales del usuario (${calc(x.f).act})`}:rollDamage(ai,t,crit||cc,bonus); /* Sacrificio: sin tirada de daño */
      if(ocx2&&num(dr.val)>0&&!dr.heal){ dr.val*=2; dr.det+=` × 2 (${LUGAR[oc.l].toLowerCase()})`; }
      const ck=dr.crit??(crit||cc); let est=''; if(ck&&!dr.heal&&!dr.immune){ const ce=critEstado(m); if(ce) est=estImmune(t.f,ce)?`Inmune a ${ce}`:`Crítico: aplica ${ce}`; }
      const ign=ai.mi.hm.ignEv&&!siempre?habOf(x.f):''; /* Ojomental: el Blanco puede evadir, pero sin sus cambios de Evasión */
      res.push({key:k,name:charName(t.f),...dr,crit:ck,est,ign,kind:dr.immune||siempre?null:m[3]==='Estado'?'tem':'esq'}); }
    /* Reserva (Reserva acumula; Escupir y Tragar gastan los puntos) */
    if(/Acumula un punto de Reserva/.test(tx)){ nf.reserva=Math.min(3,num(nf.reserva)+1); const up=[]; for(const [k,v] of [...tx.matchAll(/\+(\d+) (FUE|VIT|ENE|SAB|DES|CAR) /g)].map(z=>[z[2],Number(z[1])])){ const dd=bumpAttr(nf,k,v); if(dd) up.push(`+${dd} ${k}`); } steps.push({k:'ok',t:`Reserva: ${nf.reserva} punto${nf.reserva>1?'s':''} (máx. 3)${up.length?' · '+up.join(' y '):''}.`}); }
    if(/resetea los [Pp]untos/.test(tx)&&num(nf.reserva)){ steps.push({k:'',t:`Reserva: gasta ${nf.reserva} punto${nf.reserva>1?'s':''}.`}); nf.reserva=0; }
    /* Recarga (Hiperrayo, Gigaimpacto, Taladro Abisal…) y quedar bajo tierra tras usarlo */
    if(hit&&/pierde su Acci[oó]n en la siguiente ronda/.test(tx)){ recarga=true; steps.push({k:'wa',t:'Recarga: pierde su Acción en la siguiente ronda y no puede ser cambiado.'}); }
    if(hit&&/queda bajo tierra/.test(tx)){ nf.oculto={l:'tierra',mv:'',hasta:num(CB.ronda)+1}; steps.push({k:'ok',t:`Queda bajo tierra hasta el final de la siguiente ronda: solo lo alcanzan ${ALCANZA.tierra.join(', ')}.`}); }
  }
  if(go&&(mvId==='M0035'||mvId==='M0552')) nf.regen=mvId==='M0552'?{hasta:9999,r:rankUp(m[5],!!crit),arr:true}:{hasta:num(CB.ronda)+4,r:rankUp(m[5],!!crit),arr:false}; /* Arraigo: Regenerando mientras dure Atrapado (2026-12-27) */
  if(go&&(mvId==='M0306'||mvId==='M0552')) nf.atrapado={by:m[1],mods:mvId==='M0306'?[...String(m[11]).matchAll(/\+(\d+) (FUE|VIT|DES|ENE|SAB)\b/g)].map(z=>[z[2],Number(z[1])]):[]}; /* Bastión Final y Arraigo: Atrapado indefinido; Bastión guarda sus subidas para revertirlas */
  if(go&&hasCat(m,'Reposicionar')&&(nf.atrapado||(nf.regen&&nf.regen.arr))){ (((nf.atrapado||{}).mods)||[]).forEach(([k,v])=>bumpAttr(nf,k,-v)); delete nf.atrapado; if(nf.regen&&nf.regen.arr) delete nf.regen; steps.push({k:'ok',t:'Reposicionar: Libera del Atrapado'}); }
  if(ai.cg){ delete nf.cargado; steps.push({k:'ok',t:'Cargado: el movimiento Eléctrico duplica su daño (falle o no) y el Cargado se gasta.'}); }
  if(go&&mvId==='M0142'){ nf.cargado=true; } /* Carga: queda Cargado (reemplaza al anterior) */ /* Regenerando: 5 rondas, empieza al final de esta (dentro de la misma ficha, 2026-12-26) */
  saveFicha(x,nf);
  /* la condición se crea después de guardar al atacante (Predicción puede cambiar su forma) */
  if(postCond){ postCond(); const i=steps.findIndex(z=>z.cl); const cl=steps[i].cl; steps.splice(i,1,...cl.map(t=>({k:'ok',t}))); }
  { const cl=cnDuelMove(x,m,mvId,r,go,ts,hit); if(cl) steps.push(...cl); } /* Duelo de Gala: efecto de Concurso */
  const rda=!reac&&!ru&&recTier(m)&&go&&inCombat(x.key)&&recuDa(x.key,mvId);
  if(rda) steps.push({k:'ok',t:`Recurrente: si no lo esquivan, no gasta la Acción y puede usar ${m[1]} de nuevo de inmediato.`});
  if(ru) steps.push({k:'',t:'Recurrente: segundo uso, gasta la Acción.'});
  const last={ts,by:charName(x.f),byKey:x.key,mv:m[1],mvId,tipo:ai.mi.tipo,cls:m[3],rank:m[5],d100:r,prec:ai.prec,hit,crit,re,go,steps,res,selfDone:selfNow,rf:rda?x.key:''};
  CBU.picking=false; CBU.targets=[]; CBU.colFor='';
  if(dmgMoves(x.f).includes(mvId)){ CL.am=mvId; CL.ca=crit; }
  cbWrite({last}); if(reac) reactUsada(x.key,true); else if(ru) recuCierra(x.key); else if(rda) recuAbre(x.key,mvId,ts); else markActed(x.key);
  if(!reac&&SACRIFICIO.has(mvId)){ mutate(x.key,f=>{ f.dano=Math.max(num(f.dano),calc(f).ps-1); }); const t=TN(); if(!t.cambio.includes(x.key)) t.cambio=[...t.cambio,x.key]; cbWrite({tn:t}); }
  if(recarga){ const t=TN(); t.debt[x.key]=num(t.debt[x.key])+1; cbWrite({tn:t}); }
  logRoll(charName(x.f),`${m[1]}: d100 [${r}] vs ${ai.prec}% · ${!hit?'falla':!go?'pierde la acción':crit?'crítico':'conecta'}${res.length?' · '+res.map(z=>`${z.name} ${z.heal?'+':''}${z.val??'—'}`).join(' · '):''}`,r);
  renderSheet();
}
/* Habilidades que reaccionan al golpe: del que recibe (al recibir un ataque) y del atacante (causa estados, al debilitar) */
function habAlGolpear(L,z,t,A,m,act0,act1,ps){ const out=[]; const dmg=num(z.val)>0;
  const x={recibe:{mov:m,crit:!!(z.crit??L.crit),tipo:L.tipo||m[2]},ko:act1<=0&&act0>0,cruza:act0>=ps/2&&act1<ps/2&&act1>0};
  for(const r of habRowsOf(t.f,['Al recibir un ataque'])){ if(!habCondOk(r[3],t.f,z.key,x)) continue; const k=r[5], v=r[6]; let mm;
    if(!dmg&&!/^attr:/.test(k)) continue; /* sin daño (p. ej. inmunidad) solo cuentan los bonos por golpe recibido */
    if(r[7]&&d(100)>hval(r[7])) continue;
    if((mm=/^attr:(\w+)$/.exec(k))){ let n=''; mutate(r[4]==='Atacante'?L.byKey:z.key,f=>{ n=habAttr(f,mm[1],hval(v),r[0],r[4]==='Atacante'&&!aliados(L.byKey,z.key)&&z.key); }); if(n) out.push(n); }
    else if((mm=/^causaEst:(\w+)$/.exec(k))){ let n=''; mutate(L.byKey,f=>{ n=giveEstado(f,mm[1],{rank:t.f.rango||'Starter',by:z.key},false); }); if(n) out.push(`${r[0]}: ${charName(A.f)} ${n}`); }
    else if(k==='dañoAtacante'){ const pa=calc(A.f).ps; const val=v==='1/4'?Math.floor(pa/4):v==='1/6'?Math.floor(pa/6):/^2×/.test(v)?2*num(z.val):rollResid(t.f.rango).t; mutate(L.byKey,f=>{ f.dano=num(f.dano)+val; }); out.push(`${r[0]}: ${charName(A.f)} pierde ${val} PS`); } }
  if(m[3]!=='Estado') for(const r of habRowsOf(A.f,['Siempre'])){ let mm=/^causaEst:(.+)$/.exec(r[5]); if(!mm||(!dmg&&r[3]!=='mov:contacto')||!habCondOk(r[3],A.f,L.byKey,{blanco:t.f,mov:m})) continue;
    if(d(100)>hval(r[7]||100)) continue; const e=pick(mm[1].split('/')); let n=''; mutate(z.key,f=>{ n=giveEstado(f,e,{rank:A.f.rango||'Starter',by:L.byKey},false); }); if(n) out.push(`${r[0]}: ${n}`); }
  if(x.ko) for(const r of habRowsOf(A.f,['Al debilitar'])){ const mm=/^attr:(\w+)(?:\/(\w+))?$/.exec(r[5]); if(!mm) continue; let n=''; mutate(L.byKey,f=>{ n=habAttr(f,mm[1],hval(r[6]),r[0]); }); if(n) out.push(n); }
  return out; }
/* El ataque conecta con un objetivo: daño (o curación), estado por crítico y efectos */
function damageTo(k,amt){ mutate(k,f=>{ f.dano=num(f.dano)+amt; }); }
function vengBloq(x){ const v=x.f.vengR; return !!(v&&num(CB.ronda)===num(v.from)+1); } /* Venganza: la ronda siguiente no puede actuar ni usar Reacción */
function reflectUse(x,mvId,reac){ pushUndo(); const sp=REFL[mvId]; const n=num(CB.ronda); const R=x.f.recR&&num(x.f.recR.r)===n?x.f.recR:null; const out=[]; const nm=(atkById.get(mvId)||[])[1];
  if(sp.venganza){ mutate(x.key,f=>{ f.vengR={from:n,por:{}}; }); out.push('acumula el daño recibido hasta el final de la siguiente ronda'); }
  else if(sp.tot){ let nn=0; Object.entries(R?R.por:{}).forEach(([k,pp])=>{ const amt=Math.floor((num(pp.fis)+num(pp.esp))*sp.tot); if(amt>0&&combatant(k)){ damageTo(k,amt); nn++; out.push(`devuelve ${amt} de daño a ${charName(combatant(k).f)}`); } }); if(!nn) out.push('no recibió daño en esta ronda: no devuelve nada'); }
  else { let tot=0; Object.entries(R?R.por:{}).forEach(([k,pp])=>{ const amt=num(pp[sp.cat])*2; if(amt>0&&combatant(k)){ damageTo(k,amt); tot+=amt; out.push(`devuelve ${amt} de daño a ${charName(combatant(k).f)}`); } }); if(!tot) out.push(sp.cat==='fis'?'no recibió ataque Físico en esta ronda: no devuelve daño':'no recibió ataque Especial en esta ronda: no devuelve daño'); }
  if(reac) reactUsada(x.key,true); else markActed(x.key);
  CBU.picking=false; CBU.targets=[]; logRoll(charName(x.f),`${nm}: ${out.join(' · ')}`,null); renderSheet(); }
function connectHit(L,z,extra){
  const t=combatant(z.key); if(!t) return [];
  const A=combatant(L.byKey); const m=atkById.get(L.mvId); const ops=m?parseFx(m):[]; const ctx={re:!!L.re,rank:rankUp(L.rank,!!(z.crit??L.crit)),by:L.byKey,tk:z.key};
  const out=[]; BTX.length=0; const tc0=calc(t.f); const ps=tc0.ps, act0=tc0.act; let act1=act0;
  if((tc0.em.hk||[]).some(h=>h.k==='noReRecv')) ctx.re=false; /* Polvo Escudo */
  const selfHeal=!!(z.heal&&!z.selfMove&&z.key!==L.byKey&&m&&/El usuario se cura/.test(m[11]));
  const cbx=m&&A&&!z.selfMove&&!z.immune?condBlanco(m,A.f,t.f):null;
  /* Espejo Mágico: un movimiento de Estado de un rival se devuelve a quien lo usó */
  const em=m&&A&&m[3]==='Estado'&&!z.heal&&!z.selfMove&&z.key!==L.byKey&&!aliados(L.byKey,z.key)?habRowsOf(t.f).find(r=>r[5]==='reflejaEstado'):null;
  if(em){ const out=[`${em[0]}: devuelve ${L.mv} a ${charName(A.f)}`]; const c2={...ctx,by:z.key,tk:L.byKey};
    mutate(L.byKey,f=>{ out.push(...applyOps(f,ops,'target',c2)); });
    if(!L.selfDone){ const n=[]; mutate(L.byKey,f=>{ n.push(...applyOps(f,ops,'self',ctx)); }); if(n.length) out.push(`${charName(A.f)}: ${n.join(' · ')}`); L.selfDone=true; cbWrite({last:L}); }
    logRoll(charName(t.f),`${L.mv} de ${L.by}: ${out.join(' · ')}${extra?' · '+extra:''}`,null);
    return out; }
  const perse=m&&m[0]==='M0729'&&!z.heal&&!z.selfMove&&!z.immune&&z.key!==L.byKey&&(z.evFallo||TN().cambio.includes(z.key)); /* Persecución: crítico si el Blanco fue cambiado o intentó evadir fallidamente */
  if(perse&&num(z.val)>0&&!z.crit){ z.val*=2; z.crit=true; out.push('Persecución: Golpe Crítico (daño doble)'); }
  mutate(z.key,f=>{
    if(z.val&&!selfHeal){ if(z.heal) f.dano=Math.max(0,num(f.dano)-z.val); else { f.dano=num(f.dano)+z.val;
        const sv=(tc0.em.hk||[]).find(h=>h.k==='sobrevive1PS'); if(sv&&act0>=ps&&num(f.dano)>=ps){ f.dano=ps-1; out.push(`${sv.nm}: queda con 1 PS`); }
        const bk=bayaDe(f); if(bk&&bk.ko&&act0>0&&num(f.dano)>=ps){ f.dano=ps-1; gastarBaya(f,bk.n); out.push(`${bk.n}: queda con 1 PS`); }
        else if(z.baya&&bk&&bk.n===z.baya){ gastarBaya(f,bk.n); out.push(`gasta ${bk.n}`); } }
      act1=ps-num(f.dano); out.push(z.heal?`recupera ${z.val} PS`:`recibe ${z.val} de daño`); }
    if(z.selfMove||z.immune) return;
    if((z.crit??L.crit)&&m&&!z.heal){ const ce=critEstado(m); if(ce){ const tx=giveEstado(f,ce,ctx,true); if(tx) out.push('crítico: '+tx); } }
    const n=applyOps(f,ops,'target',ctx); out.push(...n);
    if(m&&m[0]==='M0444'&&!z.heal&&!z.selfMove&&!z.immune&&z.key!==L.byKey&&(f.estF==='Paralizado'||f.estM==='Paralizado')){ if(f.estF==='Paralizado'){ f.estF=''; setEstFx(f,'F',null); } else { f.estM=''; setEstFx(f,'M',null); } out.push('Estímulo: libera del Paralizado'); }
  if(m&&!z.heal&&!z.selfMove&&!z.immune&&z.key!==L.byKey){ const g=f.golpeR&&num(f.golpeR.r)===num(CB.ronda)?f.golpeR:{}; f.golpeR={r:num(CB.ronda),dano:!!g.dano||num(z.val)>0,fis:!!g.fis||m[3]==='Fisico'}; } /* registro de golpes de esta ronda (Alud, Coraza Trampa) */
    if(num(z.val)>0&&!z.heal&&!z.selfMove&&!z.immune&&L.byKey&&L.byKey!==z.key){ const cat=m&&m[3]==='Especial'?'esp':'fis'; const n0=num(CB.ronda); const rr=f.recR&&num(f.recR.r)===n0?{...f.recR,por:{...(f.recR.por||{})}}:{r:n0,por:{}}; const pp=rr.por[L.byKey]||{fis:0,esp:0}; rr.por[L.byKey]={...pp,[cat]:num(pp[cat])+num(z.val)}; rr.ult={k:L.byKey,v:num(z.val),cat}; f.recR=rr;
      const v=f.vengR; if(v&&n0>=num(v.from)&&n0<=num(v.from)+1){ f.vengR={...v,por:{...(v.por||{}),[L.byKey]:num((v.por||{})[L.byKey])+num(z.val)}}; } }
    if(cbx&&cbx.drainAll&&(f.estF===cbx.drainAll||f.estM===cbx.drainAll)){ if(f.estF===cbx.drainAll){ f.estF=''; setEstFx(f,'F',null); } else { f.estM=''; setEstFx(f,'M',null); } out.push(`se cura de ${cbx.drainAll}`); }
    const ep=m?empuje(m,f,A&&A.f):null; if(ep) out.push(`es empujado ${ep.ft} ft (${ep.det})`);
  });
  if(selfHeal&&num(z.val)>0&&A){ mutate(L.byKey,f=>{ f.dano=Math.max(0,num(f.dano)-num(z.val)); }); out.push(`${charName(A.f)} recupera ${z.val} PS`); }
  if(m&&A&&!z.heal&&!z.selfMove&&z.key!==L.byKey) out.push(...habAlGolpear(L,z,t,A,m,act0,act1,ps));
  if(m&&m[0]==='M0130'&&!z.heal&&!z.selfMove&&!z.immune&&z.key!==L.byKey&&actedKeys().includes(z.key)){ mutate(z.key,f=>{ f.habAnul=true; }); out.push('Núcleo Castigo: anula su Habilidad mientras siga en combate'); }
  if(m&&m[0]==='M0742'&&!z.heal&&!z.selfMove&&!z.immune&&z.key!==L.byKey){ mutate(z.key,f=>{ f.ultimoHasta=num(CB.ronda)+1; }); out.push('Último Lugar: actúa último en esta ronda y la siguiente'); }
  if(m&&A&&!z.heal&&!z.selfMove&&!z.immune&&num(z.val)>0&&z.key!==L.byKey){ const y=combatant(z.key), bg=y&&bayaDe(y.f); if(bg&&bg.golpe===m[3]){ const v=Math.max(1,Math.floor(calc(A.f).ps/8)); mutate(z.key,f=>gastarBaya(f,bg.n)); mutate(L.byKey,f=>{ f.dano=num(f.dano)+v; }); out.push(`${bg.n}: ${charName(A.f)} pierde ${v} PS`); } }
  if(m&&hasCat(m,'Drenaje')&&!z.heal&&num(z.val)>0&&A){ const hv=cbx&&cbx.drainAll?num(z.val):Math.floor(num(z.val)/2); if(hv){ mutate(L.byKey,f=>{ f.dano=Math.max(0,num(f.dano)-hv); }); out.push(`${charName(A.f)} recupera ${hv} PS (Drenaje)`); } }
  if(!L.selfDone&&!z.selfMove&&A&&m){ const n=[]; mutate(L.byKey,f=>{ n.push(...applyOps(f,ops,'self',ctx)); }); if(n.length) out.push(`${charName(A.f)}: ${n.join(' · ')}`); L.selfDone=true; cbWrite({last:L}); }
  if(!z.heal&&!z.immune&&num(z.val)>0&&z.key!==L.byKey){ const tf=(combatant(z.key)||{}).f; const h=tf&&tf.estM!=='Mareado'?habOf(tf):''; const ht=h?habMap.get(h):'';
    if(ht&&/^Cuando recibe un ataque/.test(ht)){ const c=condDeTexto(ht); if(c){ const cl=[]; crearCond(c,z.key,cl,h); out.push(...cl); } } }
  out.push(...BTX.splice(0));
  logRoll(charName(t.f),`${L.mv} de ${L.by}: ${out.join(' · ')||'sin efecto'}${extra?' · '+extra:''}`,z.val??null);
  return out;
}
function stepTxt(t){ const m=/ = (-?\d+)(?=\s|·|$)/.exec(String(t)); if(!m) return esc(t); return esc(t.slice(0,m.index))+' = <span class="tot">'+esc(m[1])+'</span>'+esc(t.slice(m.index+m[0].length)); }
function cbLastHTML(){
  const L=CB.last; if(!L) return '';
  const foto=fotoDeKey(L.byKey);
  let h=`<div class="card">${foto?`<img class="atk-foto" src="${esc(foto)}" alt="">`:''}<h2>Último ataque <span class="note" style="text-transform:none;letter-spacing:0">${esc(L.by)} · ${L.cmd?'Comandar: ':''}${esc(L.mv)} · ${hhmm(L.ts)}</span></h2><div class="steps-res">${L.steps.map((s,i)=>`<div class="${s.k==='fx'?'fx-box':s.k||''}${i===L.steps.length-1?' final':''}">${stepTxt(s.t)}</div>`).join('')}</div>`;
  if(L.res&&L.res.length) h+=`<div class="res" style="margin-top:10px">`+L.res.map(z=>{ const fk=`${L.ts}|${z.key}`; const fx=CB.lastFx[fk]||{}; const t=combatant(z.key); const can=t&&canEditRef(t)&&S.canWrite;
    const canCol=!z.heal&&L.cls!=='Estado'&&t&&dmgMoves(t.f).length>0&&z.key!==L.byKey&&puedeColisionar(z.key);
    let btns='';
    if(can&&!fx.done){
      if(!z.heal&&z.kind) btns+=`<button class="btn sm" data-cb="evade" data-k="${esc(z.key)}">Evadir (${z.kind==='tem'?'Temple':'Esquiva'})</button>`;
      if(canCol) btns+=`<button class="btn sm" data-cb="col" data-k="${esc(z.key)}" aria-expanded="${CBU.colFor===fk}">Colisionar</button>`;
      btns+=`<button class="btn sm pri" data-cb="apply" data-k="${esc(z.key)}">${z.heal?'Aplicar curación':z.val?'Recibir':'Recibir efecto'}</button>`; }
    let colPick='';
    if(can&&!fx.done&&CBU.colFor===fk&&t){ colPick=`<div class="colpick"><div class="note">Elige el movimiento para colisionar (se tira su Precisión):</div><div class="row" style="margin-top:6px">${dmgMoves(t.f).map(id=>{ const ai=attackInfo(t,id); return ai?`<button class="btn sm" data-cb="colmv" data-k="${esc(z.key)}" data-mv="${id}">${esc(ai.mi.m[1])} <span class="note">${ai.prec}%${ai.pen?' (−'+ai.pen+')':''}</span></button>`:''; }).join('')}<button class="btn sm" data-cb="colno">Cancelar</button></div></div>`; }
    return `<div class="r"><div><div class="note">${z.heal?'Curación a':'Daño a'} ${esc(z.name)}${z.est?` · ${esc(z.est)}`:''}</div><div class="big ${fx.ev?'ko':''}">${z.val??'—'}</div><div class="note">${esc(z.det)}</div>${(fx.log||[]).map(l=>`<div class="${l.k||''}">${esc(l.t)}</div>`).join('')}</div>
      <div class="row" style="justify-content:flex-end;align-content:flex-start">${btns}</div>${colPick}</div>`; }).join('')+`</div>`;
  if(!L.res||!L.res.length) return h+`</div>`;
  return h+`<p class="note">Cada defensor elige: <b>Evadir</b> (su d100 debe ser ≤ su Evasión y ≤ ${L.d100}), <b>Colisionar</b> con un movimiento de daño, o <b>Recibir</b>. Si no logra evitarlo, el daño y los efectos se aplican solos.</p></div>`;
}
function combatHTML(){ if(num(CB.ronda)===0) return cnDueloAviso()+cbFase0HTML(); return cnDueloAviso()+cbOrderHTML()+cbLastHTML()+cbAttackHTML()+cbClashHTML(); }
/* Fase 0 (2026-12-27): sin combate en curso los participantes van de Incógnita para todos salvo su dueño (el Master solo ve sus fichas y NPC). Aquí no hay iniciativa ni ataques */
function cbOcultoKey(k){ if(num(CB.ronda)!==0||!inCombat(k)) return false; const x=combatant(k); if(!x) return false; if(x.src==='jug') return x.uid!==S.uid; return !isMaster(); }
function cbFase0HTML(){
  const can=S.canWrite&&(isMaster()||iAmIn());
  let h=`<div class="card"><h2><span>Combate · Ronda 0 <span class="note">Fase 0: se definen los equipos</span></span><span class="row">${isMaster()&&CB.parts.length?'<button class="btn sm danger" data-cb="end">Terminar combate</button>':''}${can&&CB.parts.length?'<button class="btn sm pri" data-cb="start">Iniciar Combate</button>':''}<span id="cbConfirm"></span></span></h2>`;
  if(!CB.parts.length) return h+`<p class="note">${isMaster()?'Agrega combatientes con el guante 🥊 junto a cada personaje en Mesa o en Master.':'Nadie entró al combate todavía. Usa el guante 🥊 junto a tus personajes (en Fichas o en Mesa) para entrar.'}</p></div>`;
  h+=`<div class="res">`+CB.parts.map(k=>{ const x=combatant(k); if(!x) return ''; const oc=cbOcultoKey(k);
    return `<div class="r cbrow"><div style="min-width:0"><b>${oc?'???':esc(charName(x.f))}</b> ${oc?'':`<span class="note">${esc(ownerLabel(x))}</span>`}</div><div style="text-align:right"><div class="row" style="justify-content:flex-end;align-items:center;gap:8px">${canGlove(x)?`<select class="eqsel" data-cbeq="${esc(k)}" aria-label="Equipo de ${esc(charName(x.f))}">${[0,1,2,3,4].map(n=>`<option value="${n}"${eqOf(k)===n?' selected':''}>${n?'Equipo '+n:'Sin Equipo'}</option>`).join('')}</select>`:(eqOf(k)?`<span class="pill">Equipo ${eqOf(k)}</span>`:'')}</div></div></div>`; }).join('')+`</div>`;
  return h+`<p class="note">Los participantes aparecen como ??? para los demás. «Iniciar Combate» pasa a la Ronda 1 y calcula la iniciativa.</p></div>`;
}
/* ---------- colisión ---------- */
const CL={am:'',dm:'',ca:false,cd:false};
const dmgMoves=f=>(f.moves||[]).filter(id=>{ const m=atkById.get(id); return m&&m[3]!=='Estado'; });
function clashSize(dist){ const t=String(dist).toLowerCase();
  if(t.startsWith('contacto')) return {p:0,t:'Contacto'};
  if(/^(corta|lanzar|larga)/.test(t)) return {p:1,t:'A distancia, un objetivo'};
  if(/^(cono|l[ií]nea)/.test(t)||/^[áa]rea \(5/.test(t)) return {p:2,t:'Cono, Línea o Área (5 ft)'};
  if(/^[áa]rea \(15/.test(t)||t.startsWith('campo')) return {p:3,t:'Área (15 ft) o Campo'};
  return {p:0,t:`${dist}: sin puntos`}; }
function clashSide(x,mv,other,isAtk,crit){
  const c=calc(x.f), mi=moveInfo(x.f,mv,c); if(!mi) return null; const m=mi.m;
  const rows=[]; let tot=0; const add=(t,v)=>{ rows.push([t,v]); tot+=v; };
  if(isAtk) add('Ser el atacante',1);
  if(SACRIFICIO.has(mv)) add('Categoría Sacrificio',5);
  add(`Nivel ${m[5]}`,ri(m[5])+1);
  const sz=clashSize(m[10]); add(`Tamaño: ${sz.t}`,sz.p);
  const om=atkById.get(other); const e=om?effectiveness(m[2],[om[2]]):{steps:0,immune:false};
  if(e.immune) add(`${m[2]} contra ${om[2]}: sin efecto`,-4);
  else if(e.steps>0) add(`${m[2]} contra ${om[2]}: súper eficaz`,2);
  else if(e.steps<0) add(`${m[2]} contra ${om[2]}: poco eficaz`,-2);
  const ak=m[3]==='Fisico'?'FUE':m[3]==='Especial'?'ENE':''; if(ak){ const av=num(c.A[ak]); add(`${ak} ${av} ÷ 3 (hacia arriba)`,Math.ceil(av/3)); }
  if(crit) add('Crítico',2);
  return {x,c,mi,m,rows,tot,ai:attackInfo(x,mv)};
}
/* Calculadora de Colisión: solo informativa, con los movimientos de daño de los combatientes */
function clashMovePts(m,om,isAtk,crit){
  const rows=[]; let tot=0; const add=(t,v)=>{ rows.push([t,v]); tot+=v; };
  if(isAtk) add('Ser el atacante',1);
  if(SACRIFICIO.has(m[0])) add('Categoría Sacrificio',5);
  add(`Nivel ${m[5]}`,ri(m[5])+1);
  const sz=clashSize(m[10]); add(`Tamaño: ${sz.t}`,sz.p);
  const e=om?effectiveness(m[2],[om[2]]):{steps:0,immune:false};
  if(e.immune) add(`${m[2]} contra ${om[2]}: sin efecto`,-4);
  else if(e.steps>0) add(`${m[2]} contra ${om[2]}: súper eficaz`,2);
  else if(e.steps<0) add(`${m[2]} contra ${om[2]}: poco eficaz`,-2);
  if(crit) add('Crítico',2);
  return {m,rows,tot};
}
function cbClashHTML(){
  const ids=[...new Set(combatants().flatMap(x=>dmgMoves(x.f)))].map(id=>atkById.get(id)).filter(Boolean)
    .sort((a,b)=>deacc(a[2]).localeCompare(deacc(b[2]))||a[1].localeCompare(b[1],'es'));
  let h=`<div class="card"><h2>Calculadora de Colisión <span class="note" style="text-transform:none;letter-spacing:0">Solo informativa</span></h2>`;
  if(!ids.length) return h+`<p class="note">Los combatientes no tienen movimientos de daño.</p></div>`;
  if(!ids.some(m=>m[0]===CL.am)) CL.am=ids[0][0]; if(!ids.some(m=>m[0]===CL.dm)) CL.dm=(ids[1]||ids[0])[0];
  const mvo=sel=>ids.map(m=>`<option value="${m[0]}"${m[0]===sel?' selected':''}>${esc(m[2]==='Electrico'?'Eléctrico':m[2]==='Psiquico'?'Psíquico':m[2]==='Dragon'?'Dragón':m[2])} · ${esc(m[1])}</option>`).join('');
  h+=`<div class="grid g2"><label class="f">Movimiento atacante<select data-clf="am">${mvo(CL.am)}</select></label><label class="f">Movimiento defensivo<select data-clf="dm">${mvo(CL.dm)}</select></label></div>
    <div class="row" style="margin-top:8px"><label class="row" style="gap:6px"><input type="checkbox" data-clf="ca" ${CL.ca?'checked':''}> Crítico del atacante</label><label class="row" style="gap:6px"><input type="checkbox" data-clf="cd" ${CL.cd?'checked':''}> Crítico del defensor</label></div>`;
  const ma=atkById.get(CL.am), md=atkById.get(CL.dm);
  const SA=clashMovePts(ma,md,true,CL.ca), SB=clashMovePts(md,ma,false,CL.cd);
  const diff=SA.tot-SB.tot, ad=Math.abs(diff); const win=diff>0?SA:diff<0?SB:null, lose=diff>0?SB:diff<0?SA:null;
  const cd=m=>typeof m[7]==='number'&&m[7]>0?m[7]:1;
  const avgDice=dice(Math.round((cd(ma)+cd(md))/2));
  const side=(S_,lbl)=>`<div class="side${win===S_?' win':''}"><div class="note">${lbl}</div><b>${esc(S_.m[1])}</b> ${chip(S_.m[2])} ${claseChip(S_.m[3])} ${rankChip(S_.m[5])}
    <table><tbody>${S_.rows.map(([t,v])=>`<tr><td>${esc(t)}</td><td>${v>0?'+':''}${v}</td></tr>`).join('')}<tr><td><b>Total</b></td><td><b>${S_.tot}</b></td></tr></tbody></table></div>`;
  h+=`<div class="clpts">${side(SA,'Atacante')}${side(SB,'Defensor')}</div>`;
  let out;
  if(!win) out=`<b>Empate.</b> Ambos reciben el promedio de las CD (<b>${avgDice}</b>, sin STAB) más el promedio del Atributo de los dos movimientos, sin restar defensas. Nadie aplica efectos secundarios.`;
  else if(ad<=3) out=`<b>Gana ${esc(win.m[1])} por ${ad}.</b> El perdedor recibe el promedio de las CD de los dos movimientos (<b>${avgDice}</b>, sin STAB)${(win===SA?CL.ca:CL.cd)?' × 2 por el crítico del ganador':''}. Solo el ganador aplica sus efectos secundarios.`;
  else out=`<b>Gana ${esc(win.m[1])} por ${ad}.</b> El perdedor recibe el daño completo de ${esc(win.m[1])}${(win===SA?CL.ca:CL.cd)?' × 2 por el crítico':''}. Solo el ganador aplica sus efectos secundarios.`;
  return h+`<div class="fx-box" style="margin-top:10px">${out}${win?`<div class="note" style="margin-top:4px">Efecto de ${esc(win.m[1])}: ${esc(win.m[11])}</div>`:''}</div><p class="note">En combate cada lado suma además su FUE ÷ 3 (movimiento Físico) o su ENE ÷ 3 (Especial), redondeado hacia arriba; aquí no se cuenta porque no hay participantes.</p></div>`;
}
function clChange(el){
  const k=el.dataset.clf;
  if(k==='am'||k==='dm') CL[k]=el.value;
  else if(k==='ca'||k==='cd') CL[k]=el.checked;
  renderSheet();
}

function doEvade(ref,f,kind,against){
  const c=calc(f); const od=f.orden&&f.orden.k==='esquiva'?f.orden:null; const ign=against&&against.ign;
  /* con Ojomental del atacante se ignoran el Bono de Evasión y los % de Evasión de Habilidades y estados */
  const base=ign?clamp(1-0.15*num(kind==='esq'?f.cEsq:f.cTem)+0.15*Math.floor((kind==='esq'?c.A.DES:c.A.CAR)/2),0.2,1):(kind==='esq'?c.esq:c.tem);
  const need=Math.min(100,Math.round(base*100)+(od?num(od.v):0)); const r=d(100);
  const lim=against?Math.min(need,against.d100):need; const ok=r<=lim&&r!==100; const crit=ok&&r===1; /* Esquiva crítica: solo con 01 en el dado */ if(ok&&against&&against.rf) recuCierra(against.rf); /* primer golpe de un Recurrente esquivado: gasta la Acción y no se repite */
  const nf=structuredClone(f); const key=kind==='esq'?'cEsq':'cTem'; nf[key]=num(nf[key])+1; if(od) delete nf.orden; if(ref.key) saveAny(ref,nf); else saveFicha(ref,nf);
  const txt=`${od?`Orden ${od.n}: +${od.v} % a la Evasión. `:''}Intentó evitar ${against?`${against.mv} de ${against.by}`:'un movimiento'} con ${kind==='esq'?'Esquiva':'Temple'}${ign?` (${ign} ignora sus cambios de Evasión)`:''}: d100 [${r}] vs ${need}%${against?` y ≤ ${against.d100}`:''} → ${ok?(crit?'¡Esquiva crítica! Lo evita y puede atacar otra vez':'lo evita'):'no lo evita'}`;
  logRoll(charName(f),txt,r);
  if(r===100&&ref.key) accionPerdida(ref.key); /* 100 natural en la Esquiva/Temple pierde la Acción (2026-12-21); el 01 ya es Esquiva crítica */
  return {r,ok,txt,crit};
}
/* Colisión desde el último ataque */
function doCollide(L,z,mv){
  const t=combatant(z.key), A=combatant(L.byKey); if(!t||!A) return [];
  const log=[]; const dai=attackInfo(t,mv); if(!dai) return [];
  pushUndo();
  const dm=dai.mi.m; const r=d(100); const hit=r<=dai.prec&&r!==100;
  mutate(t.key,f=>{ f.rep={mv,n:dai.n+1}; });
  if(r===1) log.push({k:'ok',t:accionAdicional(t.key)}); if(r===100) log.push({k:'ko',t:accionPerdida(t.key)}); /* 01 gana Acción adicional; 100 la pierde en la Colisión (2026-12-21) */
  log.push({k:hit?'ok':'ko',t:`Colisiona con ${dm[1]}: d100 [${r}] contra ${dai.prec}% → ${hit?'conecta':'falla'}`});
  if(!hit){ log.push({k:'ko',t:'Falla la Colisión: recibe el golpe completo y pierde su Acción.'}); const out=connectHit(L,z,`Colisión fallida con ${dm[1]}`); out.forEach(o=>log.push({k:'',t:o})); return log; }
  const dcrit=r<=Math.round(dai.critR*100); const dre=dai.reR!==null&&r<=Math.round(dai.reR*100);
  if(dcrit) log.push({k:'ok',t:'¡Crítico del defensor!'});
  const SA=clashSide(A,L.mvId,mv,true,!!L.crit), SB=clashSide(t,mv,L.mvId,false,dcrit);
  const diff=SA.tot-SB.tot, ad=Math.abs(diff); const win=diff>0?SA:diff<0?SB:null, lose=diff>0?SB:diff<0?SA:null;
  log.push({k:'',t:`Puntos: ${charName(A.f)} ${SA.tot} · ${charName(t.f)} ${SB.tot} → ${win?`gana ${charName(win.x.f)} por ${ad}`:'empate'}`});
  cnDuelCol(L,A,t,win?win.x.key:null).forEach(l=>log.push(l)); /* Duelo de Gala */
  const avgDice=dice(Math.round((SA.mi.idx+SB.mi.idx)/2));
  const avgHit=(S_,crit)=>{ const rl=rollDice(avgDice); const v=rl.t*(crit?2:1); mutate(S_.x.key,f=>{ f.dano=num(f.dano)+v; }); log.push({k:'ko',t:`${charName(S_.x.f)} recibe ${v} (promedio de CD ${avgDice} [${rl.r.join(', ')}]${crit?' × 2 por el crítico del ganador':''}).`}); };
  if(!win){ const atr=Math.round((num(SA.mi.atr)+num(SB.mi.atr))/2);
    for(const S_ of [SA,SB]){ const rl=rollDice(avgDice); const v=rl.t+atr; mutate(S_.x.key,f=>{ f.dano=num(f.dano)+v; }); log.push({k:'ko',t:`${charName(S_.x.f)} recibe ${v} (promedio de CD ${avgDice} [${rl.r.join(', ')}] + promedio de Atributo ${atr}, sin defensa).`}); }
    log.push({k:'',t:'Empate: nadie aplica efectos secundarios.'}); }
  else {
    const wcrit=win===SA?!!L.crit:dcrit;
    if(win===SA){ // gana el atacante: su golpe conecta con el defensor
      if(ad<=3){ avgHit(SB,wcrit); const zz={...z,val:null}; connectHit(L,zz,'Colisión perdida').forEach(o=>log.push({k:'',t:o})); }
      else { connectHit(L,z,'Colisión perdida por 4 o más').forEach(o=>log.push({k:'',t:o})); }
    } else { // gana el defensor: su movimiento conecta con el atacante
      const ctx={re:dre,rank:rankUp(dm[5],!!wcrit),by:t.key,tk:A.key}; const ops=parseFx(dm); const out=[];
      let val=null, det='';
      if(ad<=3){ const rl=rollDice(avgDice); val=rl.t*(wcrit?2:1); det=`promedio de CD ${avgDice} [${rl.r.join(', ')}]${wcrit?' × 2':''}`; }
      else { const dr=rollDamage(dai,A,wcrit,0); val=dr.val; det=dr.det; }
      mutate(A.key,f=>{ if(val) f.dano=num(f.dano)+val; if(wcrit){ const ce=critEstado(dm); if(ce){ const tx=giveEstado(f,ce,ctx,true); if(tx) out.push('crítico: '+tx); } } out.push(...applyOps(f,ops,'target',ctx)); });
      log.push({k:'ko',t:`${charName(A.f)} recibe ${val??0} (${det}).`}); if(out.length) log.push({k:'',t:`Efectos en ${charName(A.f)}: ${out.join(' · ')}`});
      const so=[]; mutate(t.key,f=>{ so.push(...applyOps(f,ops,'self',ctx)); }); if(so.length) log.push({k:'',t:`Efectos en ${charName(t.f)}: ${so.join(' · ')}`});
    }
  }
  logRoll('Colisión',`${charName(t.f)} colisiona ${L.mv} de ${L.by} con ${dm[1]} · `+log.map(l=>l.t).join(' · '),r);
  return log;
}
function cbClick(b){
  const act=b.dataset.cb;
  if(act==='tie'){ const ord=cbOrder(); const tied=ord.filter(a=>ord.some(z=>z!==a&&z.c.ini===a.c.ini)); const ties={}; const parts=[]; tied.forEach(t=>{ ties[t.x.key]=d(20); parts.push(`${charName(t.x.f)} ${ties[t.x.key]}`); }); if(parts.length){ cbWrite({ties}); logRoll('Iniciativa','Desempate 1d20: '+parts.join(' · '),null); } renderSheet(); }
  else if(act==='cambiar'){ cbCambiarModal(b.dataset.k); }
  else if(act==='undo'){ if(!(CB.undoStack||[]).length) return; cbAsk('¿Deshacer la última acción?','undoYes'); }
  else if(act==='cbNo'){ cbClearConfirm(); }
  else if(act==='undoYes'){ undoLast(); }
  else if(act==='start'){ if(!S.canWrite||!(isMaster()||iAmIn())) return; cbWrite({ronda:1,rondaLog:null,acted:null,tn:null},true); combatants().forEach(x=>mutate(x.key,f=>{ f.entroR=1; })); render(); }
  else if(act==='end'){ cbAsk('¿Terminar el combate?','endYes'); }
  else if(act==='endYes'){ cnFinCombate(); combatants().forEach(x=>{ if(x.f.tmpAttr||x.f.regen||x.f.atrapado||x.f.cargado||x.f.habAnul||x.f.ultimoHasta||x.f.vengR) mutate(x.key,f=>{ delete f.vengR; delete f.tmpAttr; delete f.regen; delete f.atrapado; delete f.cargado; delete f.habAnul; delete f.ultimoHasta; }); }); cbWrite({parts:[],snaps:{},ties:{},last:null,lastFx:{},ronda:0,rondaLog:null,cond:{},voto:null,eq:{},acted:null,tn:null,react:{}},true); render(); }
  else if(act==='round'){ cbAsk(`¿Terminar la ronda ${num(CB.ronda)}?`,'roundYes'); }

  else if(act==='roundYes'){ b.disabled=true; endRound(); }
  else if(act==='reacOpen'){ CBU.reacFor=b.dataset.k; renderSheet(); }
  else if(act==='reacClose'){ CBU.reacFor=''; renderSheet(); }
  else if(act==='reacCancel'){ const k=b.dataset.k; const x=combatant(k); if(!x||!canEditRef(x)||!reactActive(k)) return; reactUsada(k,false); logRoll(charName(x.f),'Reacción cancelada',null); renderSheet(); }
  else if(act==='reacPick'){ const k=b.dataset.k, mv=b.dataset.mv; const x=combatant(k); if(!x||!canReact(x)||!reactMoves(x).some(m=>m[0]===mv)) return;
    const pos=reactPrio(mv)>0?'arriba':'al final';
    cbWrite({react:{...(CB.react||{}),[k]:{...(reactOf(k)||{}),mv,r:num(CB.ronda),seq:Date.now()}}},true); CBU.reacFor='';
    logRoll(charName(x.f),`Reacción: ${(atkById.get(mv)||[])[1]} (${pos})`,null); renderSheet(); }
  else if(act==='pick'){ const mv=b.dataset.mv; const x=combatant(CBU.atk); const m=atkById.get(mv); if(!x||!m) return; CBU.mv=mv; CBU.targets=[];
    /* movimientos a aliados: se marcan los del mismo Equipo, pero se pueden quitar (distancias en el mapa) */
    const al=combatants().filter(y=>y.key!==x.key&&aliados(y.key,x.key)).map(y=>y.key);
    if(['Aliados','Equipo'].includes(m[9])) CBU.targets=al; else if(m[9]==='Aliado'&&al.length===1) CBU.targets=al;
    if(targetMode(m)==='none'){ CBU.picking=false; doAttack(); return; } CBU.picking=true; renderSheet(); }
  else if(act==='recuNo'){ const k=b.dataset.k, x=combatant(k); if(!x||!canEditRef(x)||recuEspera(k)) return; pushUndo(); if(recuCierra(k)) logRoll(charName(x.f),'Recurrente: no repite el movimiento',null); CBU.picking=false; renderSheet(); }
  else if(act==='hab'){ activarHab(); }
  else if(act==='cmd'){ doComandar(num(b.dataset.i)); }
  else if(act==='cmdopen'){ CBU.cmdOpen=!CBU.cmdOpen; CBU.picking=false; renderSheet(); }
  else if(act==='rs'){ const k=b.dataset.k, mm=b.dataset.m; CBU.rs=CBU.rs&&CBU.rs.k===k&&CBU.rs.m===mm?null:{k,m:mm,r:'',t:'',msg:''}; renderSheet(); }
  else if(act==='rsNo'){ CBU.rs=null; renderSheet(); }
  else if(act==='rsGo'){ rsGo(); }
  else if(act==='cancel'){ CBU.picking=false; CBU.targets=[]; renderSheet(); }
  else if(act==='roll'){ doAttack(); }
  else if(act==='colno'){ CBU.colFor=''; renderSheet(); }
  else if(['evade','apply','col','colmv'].includes(act)){
    const L=CB.last; if(!L) return; const z=L.res.find(q=>q.key===b.dataset.k); const t=combatant(b.dataset.k); if(!z||!t||!canEditRef(t)) return;
    const fk=`${L.ts}|${z.key}`; const fx={...(CB.lastFx[fk]||{})}; if(fx.done) return; const log=[...(fx.log||[])];
    if(act==='col'){ CBU.colFor=CBU.colFor===fk?'':fk; renderSheet(); return; }
    if(act==='evade'){ const ev=doEvade(t,t.f,z.kind,{d100:L.d100,mv:L.mv,by:L.by,ign:z.ign||'',rf:L.rf||''}); log.push({k:ev.ok?'ok':'ko',t:ev.txt});
      if(ev.crit) log.push({k:'ok',t:esquivaCritica(t.key)});
      if(ev.ok){ fx.ev=true; fx.done=true; if(L.rf) log.push({k:'',t:'Recurrente: fue esquivado, no puede repetirlo.'}); log.push(...cnDuelEsquiva(L)); }
      else { z.evFallo=true; connectHit(L,z,'no logró evadir').forEach(o=>log.push({k:'',t:o})); fx.done=true; } }
    else if(act==='apply'){ const out=connectHit(L,z,''); log.push({k:'ok',t:(z.heal?'Curación aplicada':'Recibido')+(out.length?': '+out.join(' · '):'')}); fx.done=true; }
    else if(act==='colmv'){ const mvC=D.atk.find(a=>a[0]===b.dataset.mv); const libreCl=!!mvC&&/Permite Clashear con él sin usar acción una vez/.test(String(mvC[11])); /* Paliza: colisión sin Acción, solo una vez por ronda */ let sinAcc=!!mvC&&(hasCat(mvC,'Recurrente')||hasCat(mvC,'Multiple')); if(libreCl){ const tl=TN(); sinAcc=!tl.colLibre.includes(z.key); if(sinAcc){ tl.colLibre=[...tl.colLibre,z.key]; cbWrite({tn:tl}); } } const pa=sinAcc?'':accionColision(z.key); if(pa) log.push({k:'wa',t:pa}); log.push(...doCollide(L,z,b.dataset.mv)); fx.done=true; CBU.colFor=''; }
    fx.log=log; cbWrite({lastFx:{[fk]:fx}}); renderSheet(); }
}
function cbChange(el){
  const k=el.dataset.cbf;
  if(k==='atk'){ CBU.atk=el.value; CBU.mv=''; CBU.picking=false; CBU.targets=[]; }
  else if(k==='bonus'){ CBU.bon[el.dataset.mv]=num(el.value); }
  else if(k==='rep'){ const x=combatant(CBU.atk); if(x&&canEditRef(x)){ const nf=structuredClone(x.f); nf.rep={mv:el.dataset.mv,n:Math.max(0,num(el.value))}; saveFicha(x,nf); } }
  renderSheet();
}

/* ---------- eventos globales ---------- */
/* ---------- Concurso (2026-11-15): Fases de Jueces (0 a 2) y de Enfrentamiento (3 y 4) ---------- */
const CN_SOC=['Dureza','Estilo','Belleza','Dulzura','Astucia'];
const SOC_NEG={Dureza:['Dulzura','Belleza'],Estilo:['Astucia','Dulzura'],Belleza:['Dureza','Astucia'],Dulzura:['Estilo','Dureza'],Astucia:['Belleza','Estilo']};
/* cef: 0 efecto,1 familia,2 Clamor,3 Tropiezo,4 texto · catk: movimiento → índice de cef · jueces: 0 Arte Afín,1-5 afinidad por categoría,6 nombre · natSoc: naturaleza → afinidad por categoría */
const CEF=D.cef||[], JUECES=D.jueces||[];
const cefDe=id=>CEF[(D.catk||{})[id]]||CEF[0]||['Gran Exhibición','Exhibición',4,0,''];
const cefN=n=>CEF.find(e=>e[0]===n)||CEF[0];
const CN_FASES=['Preparación','Exhibición','Coordinación','Presentación','Duelo'];
const CN_R3=[4,4,6,6,8,10], CN_R4=[5,7,10,12,15,20], CN_PASAN=[0,8,4,2];
const CN0=()=>({parts:[],snaps:{},fase:0,ini:1,cat:'Belleza',rango:'Starter',jz:[],jv:{},out:{},m1:{},f3:null,f4:null});
const CN={exists:false,u:{},...CN0()};
const CNU={sel:{},conf:'',res:'',vopen:false};
let cnChain=Promise.resolve();
const cnObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
function cnMerge(a,b){ if(!cnObj(a)||!cnObj(b)) return b; const o={...a}; for(const [k,v] of Object.entries(b)) o[k]=cnMerge(a[k],v); return o; }
const cnUk=k=>'u_'+String(k).replace(/[^A-Za-z0-9]/g,'_');
const cnU=k=>CN.u[cnUk(k)]||{};
function cnData(){ const o={}; for(const k of Object.keys(CN0())) o[k]=CN[k]; for(const [k,v] of Object.entries(CN.u)) o[k]=v; return o; }
/* Cada campo se manda completo: lo del Master en sus campos y lo de cada participante en el suyo (u_…), para que dos personas no se pisen */
function cnSend(up,full){
  cnChain=cnChain.then(async()=>{ try{ const ref=S.db.doc('concurso/actual');
      if(full||!CN.exists){ await ref.set(cnData()); CN.exists=true; } else await ref.update(up);
      setStatus('Guardado'); }catch(e){ onWriteError(e); } });
}
function cnWrite(fields,full){ for(const [k,v] of Object.entries(fields)) CN[k]=v; cnSend({...fields},full); }
function cnWriteU(k,patch){ const f=cnUk(k); CN.u[f]=cnMerge(CN.u[f]||{},patch); cnSend({[f]:CN.u[f]}); }
function cnRemote(dd){ Object.assign(CN,CN0()); CN.u={}; for(const [k,v] of Object.entries(dd||{})){ if(k.startsWith('u_')) CN.u[k]=v; else if(k in CN) CN[k]=v; }
  if(CN.fase===4&&CN.f4&&!CN.f4.armado) setTimeout(cnArmarDuelo,0); }
const cnIn=k=>CN.parts.includes(k);
function cnPart(k){ const [src,uid,id]=String(k).split('|'); const ref={src,uid:uid||null,id,key:k};
  const sn=CN.snaps[k]||{}; const mine=src!=='master'||isMaster();
  const f=src==='master'?(isMaster()?S.master[id]:sn.e):(S.fichas[uid]||{})[id]; if(!f) return null;
  const team=mine?teamOf(ref).filter(y=>y.f.lugar!=='caja').slice(0,6):Object.entries(sn.team||{}).map(([pid,pf])=>({src,uid:null,id:pid,f:pf}));
  return {...ref,f,team}; }
const cnParts=()=>CN.parts.map(cnPart).filter(Boolean);
const cnActivos=()=>cnParts().filter(p=>!CN.out[p.key]);
const cnCan=p=>!!p&&S.canWrite&&(isMaster()||(p.src==='jug'&&p.uid===S.uid));
const cnNombre=k=>{ const p=cnPart(k); return p?charName(p.f):'Participante'; };
const cnJuegos=k=>num(((cnU(k).f1||{}).r||{}).cl)+num(((cnU(k).f2||{}).r||{}).cl); /* Clamor de las Fases de Jueces */
function cnClamor(k){
  if(CN.fase===4&&CN.f4) return k in (CN.f4.cl||{})?num(CN.f4.cl[k]):num(((CN.f3||{}).cl||{})[k]);
  if(CN.fase===3&&CN.f3){ const F=CN.f3; if(!(k in (F.cl||{}))) return cnJuegos(k);
    if(F.q){ let v=num(F.q.start[k]); F.q.acts.slice(0,num(F.q.i)).forEach(a=>{ v+=num((a.dl||{})[k]); }); return v; } return num(F.cl[k]); }
  return cnJuegos(k); }
const cnFuror=()=>{ if(CN.fase===4&&CN.f4) return num(CN.f4.fu); const F=CN.f3; if(CN.fase!==3||!F) return 0; if(F.q){ const i=num(F.q.i); return i?num(F.q.acts[i-1].fu):num(F.q.fu0); } return num(F.fu); };
const cnSnapDe=ref=>{ const team={}; teamOf(ref).filter(y=>y.f.lugar!=='caja').slice(0,6).forEach(y=>{ team[y.id]=snapOf(y.f); }); return {e:snapOf(S.master[ref.id]),team}; };
function cnToggle(k){ const [src,uid,id]=String(k).split('|'); const ref={src,uid:uid||null,id}; if(!canGlove(ref)) return;
  const f=src==='master'?S.master[id]:(S.fichas[uid]||{})[id]; if(!f||f.tipo!=='E') return;
  if(CN.fase>0&&!isMaster()){ showBanner('El Concurso ya empezó: solo el Master puede agregar o quitar participantes.'); return; }
  let parts=[...CN.parts]; const snaps={...CN.snaps};
  if(parts.includes(k)){ parts=parts.filter(x=>x!==k); delete snaps[k]; } else { parts.push(k); if(src==='master') snaps[k]=cnSnapDe(ref); }
  cnWrite({parts,snaps}); render(); }
const ribbonBtn=k=>{ const on=cnIn(k); return `<button class="glove" data-ribbon="${esc(k)}" aria-pressed="${on}" title="${on?'Quitar del Concurso':'Enviar al Concurso'}" aria-label="${on?'Quitar del Concurso':'Enviar al Concurso'}">🎀</button>`; };
const juezCat=j=>CN_SOC[j.slice(1).indexOf(100)]||'';
/* Visibilidad de los jueces: jv['n:dato'] = jugadores que lo ven ('*' = toda la mesa). Datos: nom, arte y cada categoría */
const CN_JITEMS=['nom','arte',...CN_SOC];
const cnVe=(n,it)=>{ if(isMaster()) return true; const l=(CN.jv||{})[`${n}:${it}`]||[]; return l.includes('*')||l.includes(S.uid); };
const cnArteChip=j=>badge(j[0],SOCIAL_BG[juezCat(j)]||'CCCCCC');
function fxCombate(m,tp){ const t=tp||m[2]; return `<div class="fxbox" style="--tc:#${TYPE_BG[t]||'CCCCCC'}">${chip(t)} <span>${esc(m[11])}</span> ${attrChip(short(m[4]))}${m[13]&&m[13]!=='-'?` <span class="pill">${esc(m[13])}</span>`:''}</div>`; }
function fxConcurso(id){ const m=atkById.get(id); if(!m||!CN_SOC.includes(m[14])) return ''; const e=cefDe(id); return `<div class="fxbox" style="--tc:#${SOCIAL_BG[m[14]]}">${socialChip(m[14])} <b>${esc(e[0])}</b> <span>${esc(e[4])}</span> <span class="note">Clamor ${num(e[2])}${num(e[3])?` · Tropiezo ${num(e[3])}`:''}</span></div>`; }
const cnFxHTML=id=>{ const m=atkById.get(id); if(!m||!CN_SOC.includes(m[14])) return ''; const e=cefDe(id), col=SOCIAL_BG[m[14]]; return `<div class="cnfx" style="border-left:4px solid #${col}"><div class="row">${chip(m[2])} ${socialChip(m[14])} <b>${esc(e[0])}</b> <span class="note">Clamor ${num(e[2])}${num(e[3])?` · Tropiezo ${num(e[3])}`:''}</span></div><div>${esc(e[4])}</div></div>`; };
const catSty=id=>{ const c=SOCIAL_BG[(atkById.get(id)||[])[14]]; return c?` style="background:#${c};color:#111"`:''; };
const teamItemHTML=p=>itemHTML(p).replace('<span class="s">',`<span class="s">${tiposDe(p.f).map(chip).join(' ')} `);
const cnAff=(ji,cat)=>num((JUECES[ji]||[])[1+CN_SOC.indexOf(cat)]);
function cnSortear(){ const all=JUECES.map((j,i)=>i); const main=all.filter(i=>juezCat(JUECES[i])===CN.cat); const a=main.length?main[d(main.length)-1]:all[d(all.length)-1];
  const rest=all.filter(i=>i!==a); const b=rest.splice(d(rest.length)-1,1)[0]; const c=rest[d(rest.length)-1]; return [a,b,c]; }
const cnRi=()=>Math.max(0,RANGOS.indexOf(CN.rango));
const cnIni=()=>Math.min(4,Math.max(1,num(CN.ini)||1)); /* fase en la que empieza el Concurso (Fase 0) */
const cnCl4=()=>15+5*cnRi(); /* Clamor inicial de la Fase 4: 15 en Starter y +5 por cada Rango */
const r1=v=>Math.round(v*10)/10;

/* ---- Fase 1 · Exhibición: 1d20 + Atributo + Talento (+ bono) − Exigencia (2 × bonus del Rango); cada juez pondera por su afinidad y × 1,5 si es su Arte Afín; Clamor = suma × 0,75 (máx. 50) ---- */
function cnPresentar1(k){ const p=cnPart(k), s=cnU(k).f1||{}, mm=CN.m1[k]||{}; if(!p||!cnCan(p)||s.r||!s.atr||!s.tal||!mm.cat||!mm.arte||CN.jz.length!==3) return;
  const A=num(calc(p.f).A[s.atr]), T=talBonus(p.f,s.tal), B=num(s.bono), rs=rasgoSuma(rasgoConsultas(p.f,s.atr,s.tal,'concurso'),s.rs), r=rs.fail?1:d(20), res=r+A+T+B+rs.v, ex=2*rb(CN.rango);
  const notas=CN.jz.map(ji=>{ const af=cnAff(ji,mm.cat), afin=JUECES[ji][0]===mm.arte; return {af,afin,n:Math.max(0,res-ex)*af/100*(afin?1.5:1)}; });
  const sum=notas.reduce((a,x)=>a+x.n,0), cl=r===1?0:r===20?50:Math.min(50,Math.floor(sum*0.75));
  cnWriteU(k,{f1:{r:{d:r,A,T,B,R:rs.txt,RF:rs.fail,res,ex,cat:mm.cat,arte:mm.arte,notas:notas.map(x=>({...x,n:r1(x.n)})),sum:r1(sum),cl}}});
  logRoll(charName(p.f),`Concurso · Exhibición (${mm.cat}): d20 [${r}] + ${s.atr} ${A} + ${TAL_LABEL(s.tal)} ${T}${B?` + bono ${B}`:''}${rs.txt} = ${res} → Clamor ${cl}`,r); renderSheet(); }
/* ---- Fase 2 · Coordinación: cada Pokémon tira 1d20 + Atributo del movimiento + Talento del Entrenador + Sincronía (3 si comparten categoría) − Exigencia (3 × bonus del Rango); aporte = suma × 0,45 (máx. 25 cada uno) ---- */
function cnPresentar2(k){ const p=cnPart(k), s=cnU(k).f2||{}; if(!p||!cnCan(p)||s.r||!s.tal||!s.p1||!s.p2||s.p1===s.p2||CN.jz.length!==3) return;
  const P=[[s.p1,s.m1],[s.p2,s.m2]].map(([pid,mid])=>({y:p.team.find(z=>z.id===pid),m:atkById.get(mid)})); if(P.some(z=>!z.y||!z.m)) return;
  const rs=rasgoSuma(rasgoConsultas(p.f,'',s.tal,'concurso'),s.rs), T=talBonus(p.f,s.tal)+rs.v, sinc=P[0].m[14]===P[1].m[14]?3:0, ex=3*rb(CN.rango);
  const ap=P.map(z=>{ const r=rs.fail?1:d(20), A=num((calc(z.y.f).A||{})[short(z.m[4])]), tir=r+A+T+sinc;
    const notas=CN.jz.map(ji=>{ const af=cnAff(ji,z.m[14]); return {af,n:Math.max(0,tir-ex)*af/100}; }); const sum=notas.reduce((a,x)=>a+x.n,0);
    return {n:charName(z.y.f),mv:z.m[1],cat:z.m[14],ak:short(z.m[4]),d:r,A,tir,notas:notas.map(x=>({...x,n:r1(x.n)})),sum:r1(sum),cl:r===1?0:r===20?25:Math.min(25,Math.floor(sum*0.45))}; });
  const cl=ap[0].cl+ap[1].cl; cnWriteU(k,{f2:{r:{T,R:rs.txt,RF:rs.fail,sinc,ex,ap,cl}}});
  logRoll(charName(p.f),`Concurso · Presentación: ${ap.map(a=>`${a.n} con ${a.mv} d20 [${a.d}] → ${a.tir}`).join(' · ')} → Clamor +${cl}`,ap[0].d); renderSheet(); }

/* ---- Paso de fase (Master): pasan los 8, 4 y 2 con más Clamor ---- */
/* Fase 3: los que pasan parten con Clamor 0 (puede bajar de 0). La iniciativa de la Ronda 1 sale del Clamor de las Fases de Jueces (0 si se saltaron) */
function cnF3(pasan,out){ const base={}, cl={}; CN.parts.forEach(k=>{ base[k]=cnJuegos(k); }); pasan.forEach(k=>{ cl[k]=0; });
  const F={n:CN_R3[cnRi()],ronda:1,base,cl,br:{},fu:0,fl:{},prev:{},next:null,q:null,fin:false,ini:[]}; CN.out=out; F.ini=cnOrden3(F); return F; }
/* Fase 4: el Clamor inicial depende del Rango del Concurso */
function cnF4(pasan){ const cl={}; pasan.forEach(k=>{ cl[k]=cnCl4(); }); return {fin:pasan,n:CN_R4[cnRi()],cl,fu:0,st:{},log:[],undo:null,res:null,armado:false}; }
function cnAvanzar(){ if(!isMaster()) return; const f=CN.fase;
  if(f===0){ if(!CN.parts.length) return; CN.u={}; const ini=cnIni();
    /* Fases que se saltan: su corte se resuelve con empate (Clamor 0 para todos), así que pasan los primeros inscritos en orden de entrada */
    let act=CN.parts.slice(); const out={};
    for(let x=1;x<ini;x++){ act.slice(CN_PASAN[x]).forEach(k=>{ out[k]=true; }); act=act.slice(0,CN_PASAN[x]); }
    const jz=CN.jz.length===3?CN.jz:cnSortear();
    if(ini===1) cnWrite({fase:1,jz,out:{},m1:{},f3:null,f4:null},true);
    else if(ini===2) cnWrite({fase:2,jz,out,m1:{},f3:null,f4:null},true);
    else if(ini===3) cnWrite({fase:3,jz,out,m1:{},f4:null,f3:cnF3(act,out)},true);
    else cnWrite({fase:4,jz,out,m1:{},f3:null,f4:cnF4(act)},true); }
  else if(f>=1&&f<=3){ const act=cnActivos().sort((a,b)=>cnClamor(b.key)-cnClamor(a.key)); const out={...CN.out}; act.slice(CN_PASAN[f]).forEach(p=>{ out[p.key]=true; }); const pasan=act.slice(0,CN_PASAN[f]).map(p=>p.key);
    if(f===1) cnWrite({fase:2,out},true);
    else if(f===2) cnWrite({fase:3,out,f3:cnF3(pasan,out)},true);
    else { pasan.forEach(k=>{ const uk=cnUk(k); if(CN.u[uk]) CN.u[uk]={...CN.u[uk],f4:null}; }); cnWrite({fase:4,out,f4:cnF4(pasan)},true); } }
  CNU.conf=''; render(); }

/* ---- Fase 3 · Presentaciones Paralelas ---- */
const cnFl=(F,k)=>(F.fl[k] ||= {});
/* Iniciativa: Ronda 1 por el Clamor de las Fases de Jueces; después por el Clamor ganado en la ronda previa (empate: criterio de la Ronda 1). Los efectos de Orden se aplican después; Desorden baraja. */
function cnOrden3(F){ const byBase=(a,b)=>num(F.base[b])-num(F.base[a]);
  let o=CN.parts.filter(k=>!CN.out[k]&&!cnFl(F,k).fin&&cnFl(F,k).skip!==F.ronda);
  o.sort(F.ronda===1?byBase:(a,b)=>num(F.prev[b])-num(F.prev[a])||byBase(a,b));
  const nx=F.next||{}; if(nx.shuffle){ for(let i=o.length-1;i>0;i--){ const j=d(i+1)-1; [o[i],o[j]]=[o[j],o[i]]; } }
  else { const fi=(nx.first||[]).filter(k=>o.includes(k)), la=(nx.last||[]).filter(k=>o.includes(k)&&!fi.includes(k)); o=[...fi,...o.filter(k=>!fi.includes(k)&&!la.includes(k)),...la]; }
  return o; }
const cnSel3=k=>{ const s=cnU(k).f3||{}; return {pk:s.pk||'',mv:s.rd===num((CN.f3||{}).ronda)?s.mv||'':'',ok:s.rd===num((CN.f3||{}).ronda)&&!!s.ok}; };
function cnResolver3(){ if(!isMaster()||!CN.f3||CN.f3.q||CN.f3.fin) return; const F=structuredClone(CN.f3); const ord=F.ini; if(!ord.length||ord.some(k=>!cnSel3(k).ok)) return;
  const act=CN.parts.filter(k=>!CN.out[k]); const C={}; act.forEach(k=>{ C[k]=num(F.cl[k]); }); const start={...C}, fu0=num(F.fu);
  const st={acted:[],gain:{},cat:{},filled:{},gAll:{},g1:{},risky:{},nerv:{},calma:false}; const nx={first:[],last:[],shuffle:false}; const acts=[];
  ord.forEach((k,pos)=>{ const p=cnPart(k), sel=cnSel3(k), y=p&&p.team.find(z=>z.id===sel.pk), m=atkById.get(sel.mv); const H=[], La=[], Le=[], Lc=[], Lf=[], dl={}, fl=cnFl(F,k);
    const add=(t,v)=>{ if(!v||C[t]===undefined) return; const n0=C[t]; C[t]=C[t]+v; dl[t]=num(dl[t])+(C[t]-n0); };
    const fin=()=>{ st.acted.push(k); acts.push({k,pid:sel.pk||'',L:[...H,...La,...Le,...Lc,...Lf],dl,fu:num(F.fu)}); };
    const eraConc=!!fl.conc; delete fl.conc; /* Concentración dura hasta su próxima exhibición */
    if(!y||!m){ H.push({k:'ko',t:`${cnNombre(k)} no presentó un movimiento.`}); st.gain[k]=0; st.cat[k]=''; fl.racha=0; fin(); return; }
    const nm=charName(y.f);
    if(st.nerv[k]&&!eraConc){ H.push({k:'ko',t:`${nm} está Nervioso y pierde su exhibición.`}); st.gain[k]=0; st.cat[k]=''; fl.racha=0; fin(); return; }
    const ef0=cefDe(sel.mv); let ef=ef0; if(ef0[0]==='Bis'){ ef=cefN(fl.lastEf&&fl.lastEf!=='Bis'?fl.lastEf:'Gran Exhibición'); }
    const efN=ef[0], cat=m[14], r=d(100), hit=true, br=num(F.br[k]); /* en la Fase 3 el movimiento siempre se realiza: solo cuenta la afinidad */
    const soc=Math.min(100,num(((D.natSoc||{})[y.f.nat]||[])[CN_SOC.indexOf(cat)]||20)+10*br), crit=hit&&r<=10;
    H.push({k:'',t:`${nm} usa ${m[1]} · ${cat}`});
    La.push(crit?{k:'ok',t:`d100 [${r}]: crítico de Clamor (10 o menos), el doble.`}
      :r>soc?{k:'wa',t:`d100 [${r}]: supera su afinidad con ${cat} (${soc}%), la mitad del Clamor.`}
      :{k:'ok',t:`d100 [${r}]: dentro de su afinidad con ${cat} (${soc}%), Clamor completo.`});
    let rep=0; if(fl.lastMv===sel.mv&&ef0[0]!=='Bis'&&ef0[0]!=='Incansable'){ fl.rep=num(fl.rep)+1; rep=3+2*(fl.rep-1); } else fl.rep=0;
    const prevK=st.acted[st.acted.length-1]; let gain=0;
    const jam=(t,n)=>{ if(t===k||C[t]===undefined) return; const ft=cnFl(F,t), tn=cnNombre(t);
      if(st.gAll[t]||ft.conc||ft.inm===F.ronda){ Lc.push({k:'',t:`${tn} está protegido y no tropieza.`}); return; }
      if(st.g1[t]){ st.g1[t]=false; Lc.push({k:'',t:`${tn} anula el tropiezo con su Guardia.`}); return; }
      const v=n*(st.risky[t]?2:1); add(t,-v); Lc.push({k:'ko',t:`${tn} tropieza: −${v} de Clamor${st.risky[t]?' (Arriesgado: el doble)':''} → queda en ${C[t]}.`}); };
    if(hit){ let V=num(ef[2]), post=null, mult=1, agit=false; const why=[];
      if(fl.dbl){ mult*=2; delete fl.dbl; why.push('Preparación × 2'); }
      if(fl.combo){ if(fl.combo.t===m[2]||fl.combo.c===cat){ mult*=2; why.push('Preludio: combo × 2'); } delete fl.combo; }
      switch(efN){
        case 'Arriesgado': st.risky[k]=true; break;
        case 'Gran Final': fl.fin=true; break;
        case 'Azar': { const z=d(4); V=[1,2,4,8][z-1]; why.push(`1d4 [${z}]`); } break;
        case 'Tropiezo': post=()=>{ if(prevK) jam(prevK,3); }; break;
        case 'Tropiezo en cadena': post=()=>st.acted.forEach(t=>jam(t,2)); break;
        case 'Rivalidad': post=()=>st.acted.forEach(t=>jam(t,st.cat[t]===cat?4:1)); break;
        case 'Golpe de Escena': post=()=>act.forEach(t=>jam(t,4)); fl.skip=F.ronda+1; fl.inm=F.ronda+1; break;
        case 'Nervios': post=()=>ord.slice(pos+1).forEach(t=>{ const tn=cnNombre(t); if(cnFl(F,t).conc){ Le.push({k:'',t:`${tn} está concentrado: no se pone Nervioso.`}); return; }
          const z=d(100), u=Math.min(95,50+10*num(F.br[t])); if(z>u){ st.nerv[t]=true; Le.push({k:'ko',t:`${tn} se pone Nervioso: d100 [${z}] sobre ${u}.`}); } else Le.push({k:'',t:`${tn} mantiene la calma: d100 [${z}] contra ${u}.`}); }); break;
        case 'Guardia Total': st.gAll[k]=true; break;
        case 'Guardia': st.g1[k]=true; break;
        case 'Contraste': { const g=prevK?num(st.gain[prevK]):null; V=g===null?3:g<=2?6:g===3?3:0; } break;
        case 'Sintonía': V=prevK&&st.cat[prevK]===cat?6:2; break;
        case 'Eco': V=(prevK?num(st.gain[prevK]):0)+1; break;
        case 'Euforia': V=[1,1,3,4,6][Math.min(4,num(F.fu))]; break;
        case 'Agitador': agit=true; break;
        case 'Calma': st.calma=true; break;
        case 'Apertura': V=pos===0?6:2; break;
        case 'Cierre': V=pos===ord.length-1?6:2; break;
        case 'Crescendo': V=ord.length>1&&pos===ord.length-1?6:pos===0?1:pos===1?2:4; break;
        case 'Adelantarse': nx.first.push(k); break;
        case 'Retrasarse': nx.last.push(k); break;
        case 'Desorden': nx.shuffle=true; break;
        case 'Brillo': F.br[k]=Math.min(3,br+1); break;
        case 'Lucimiento': V=[1,3,5,7][Math.min(3,br)]; break;
        case 'Apagar': post=()=>st.acted.forEach(t=>{ if(num(F.br[t])){ F.br[t]=0; Le.push({k:'ko',t:`${cnNombre(t)} pierde su Brillo.`}); } }); break;
        case 'Clímax': V=1+Math.min(8,F.ronda-1); break;
        case 'Primer Acto': V=F.ronda<=2?6:1; break;
        case 'Racha': V=2+Math.min(4,num(fl.racha)); break;
        case 'Gran Cierre': V=F.ronda===F.n?8:3; break;
        case 'Preparación': fl.dbl=true; break;
        case 'Preludio': fl.combo={t:m[2],c:cat}; break;
        case 'Robar Foco': post=()=>{ if(!prevK) return; jam(prevK,1); if(num(F.br[prevK])>0){ F.br[prevK]=num(F.br[prevK])-1; F.br[k]=Math.min(3,num(F.br[k])+1); Le.push({k:'ok',t:`Le quita 1 Brillo a ${cnNombre(prevK)}.`}); } }; break;
        case 'Remontada': { const s=act.filter(t=>!cnFl(F,t).fin).map(t=>C[t]).sort((a,b)=>a-b); V=C[k]<=s[0]?6:s.length>2&&C[k]<=s[1]?3:1; } break;
        case 'Ovación Sostenida': V=prevK&&st.filled[prevK]?5:2; break;
        case 'Concentración': fl.conc=true; break;
      }
      V=V*mult+br; if(br) why.push(`Brillo +${br}`);
      if(crit) V*=2; else if(r>soc) V=Math.floor(V/2);
      Le.unshift({k:'fx',t:`${ef0[0]==='Bis'?`Bis (repite ${efN})`:efN}: ${ef[4]}${why.length?' · '+why.join(' · '):''}`});
      gain=V; add(k,V); Lc.push({k:'ok',t:`Clamor +${V} → queda en ${C[k]}.`});
      if(post) post();
      if(!st.calma){ const f0=num(F.fu); if(agit) F.fu=f0+1; if(cat===CN.cat) F.fu=num(F.fu)+(crit?2:1); else if((SOC_NEG[CN.cat]||[]).includes(cat)) F.fu=Math.max(0,num(F.fu)-1);
        if(num(F.fu)>=5){ add(k,5); gain+=5; F.fu=0; st.filled[k]=true; Lf.push({k:'ok',t:`Furor ${f0} → 5: ¡al máximo! +5 de Clamor (queda en ${C[k]}) y el Furor vuelve a 0.`}); }
        else if(num(F.fu)!==f0) Lf.push({k:'',t:`Furor ${f0} → ${num(F.fu)}${cat===CN.cat?` (${cat} es la categoría del Concurso)`:num(F.fu)<f0?` (${cat} le desagrada a este público)`:''}.`}); }
      else if(cat===CN.cat||agit) Lf.push({k:'',t:'Calma: el Furor no sube en esta ronda.'});
    }
    if(rep){ add(k,-rep); Lc.push({k:'wa',t:`Repite ${m[1]}: −${rep} de Clamor → queda en ${C[k]}.`}); }
    fl.lastMv=sel.mv; fl.lastEf=efN; fl.racha=gain>0?num(fl.racha)+1:0; st.gain[k]=gain; st.cat[k]=hit?cat:''; fin(); });
  const prev={}; act.forEach(k=>{ prev[k]=C[k]-start[k]; });
  F.prev=prev; F.next=nx; F.q={acts,i:0,start,end:C,fu0};
  cnWrite({f3:F}); renderSheet(); }
function cnCerrar3(){ if(!isMaster()||!CN.f3||!CN.f3.q) return; const F=structuredClone(CN.f3); F.cl={...F.cl,...F.q.end}; F.q=null; F.ronda=num(F.ronda)+1;
  if(F.ronda>num(F.n)){ F.fin=true; F.ini=[]; } else F.ini=cnOrden3(F); F.next=null; cnWrite({f3:F}); renderSheet(); }

/* ---- Fase 4 · Duelo: combate normal + Clamor invertido (cada movimiento baja el Clamor del rival) ---- */
const cnDuenoDe=x=>x.f.tipo==='E'?x.key:`${x.src}|${x.uid||''}|${x.f.entrenador||''}`;
function cnDuelo(x){ const F=CN.f4; if(CN.fase!==4||!F||F.res||!x) return null; const k=cnDuenoDe(x); if(!F.fin.includes(k)||F.fin.length<2) return null; return {F:structuredClone(F),k,rv:F.fin.find(z=>z!==k)}; }
function cnGuardar4(F,lines,quien,key){ F.log=[...(F.log||[]),{q:quien,r:num(CB.ronda),l:lines,...(key?{k:key}:{})}].slice(-12); cnWrite({f4:F}); if(S.view==='concurso') renderSheet(); }
/* Se llama al usar un movimiento en Combate: devuelve las líneas del efecto de Concurso */
/* Duelo de Gala: +3 a la Iniciativa de quien más Clamor le quitó al rival en la ronda anterior */
function cnIniBono(x){ const F=CN.f4; if(CN.fase!==4||!F||F.res) return 0; const k=cnDuenoDe(x); if(!F.fin.includes(k)) return 0; const ro=(F.ordR||{})[num(CB.ronda)]; if(ro&&(ro.first===k||ro.last===k)) return ro.first===k?100:-100; if(!F.armado||!F.rq) return 0;
  const q=F.rq[num(CB.ronda)-1]; if(!q) return 0; const rv=F.fin.find(z=>z!==k); return num(q[k])>num(q[rv])?3:0; }
/* Duelo: motivo por el que el atacante no puede actuar (Gran Final o Golpe de Escena) */
function cnBloqueo(x){ if(vengBloq(x)) return `${charName(x.f)} está en modo Venganza y no puede actuar en esta ronda.`; const D4=cnDuelo(x); if(!D4) return ''; const s=D4.F.st[D4.k]||{}; if(s.gf) return `${charName(x.f)} no puede volver a actuar en el Duelo (Gran Final).`; if(s.skip===num(CB.ronda)) return `${charName(x.f)} no actúa en esta ronda (Golpe de Escena).`; return ''; }
function cnDuelMove(x,m,mvId,r,ok,ts,hit,re){ const D4=cnDuelo(x); if(!D4||!m) return null; const {F,k,rv}=D4; const La=[], Le=[], Lc=[], Lf=[]; const s=(F.st[k] ||= {}), o=(F.st[rv] ||= {}); const ron=num(CB.ronda);
  F.undo={ts,cl:{...F.cl},fu:num(F.fu),st:structuredClone(F.st),fuAdd:{...(F.fuAdd||{})},rq:structuredClone(F.rq||{}),lg:[...(F.log||[])],act:structuredClone(F.act||{}),ordR:structuredClone(F.ordR||{})}; F.fuAdd ||= {}; F.rq ||= {}; F.act ||= {}; F.ordR ||= {}; const A=(F.act[ron] ||= []); const pos=A.length, firstR=pos===0, lastR=A.includes(rv); A.push(k); const c0=num(F.cl[rv]);
  const ef0=cefDe(mvId); let ef=ef0; if(ef0[0]==='Bis') ef=cefN(s.lastEf&&s.lastEf!=='Bis'?s.lastEf:'Gran Exhibición'); const efN=ef[0], cat=m[14];
  const sub=(t,v)=>{ F.cl[t]=Math.max(0,num(F.cl[t])-v); };
  delete s.conc;
  let rep=0; if(s.lastMv===mvId&&ef0[0]!=='Bis'&&ef0[0]!=='Incansable'){ s.rep=num(s.rep)+1; rep=3+2*(s.rep-1); } else s.rep=0;
  if(!ok) La.push({k:'',t:'El movimiento no se usa: sin Efecto Concurso.'});
  else { if(!hit) La.push({k:'wa',t:'El movimiento falla: el Clamor de su Efecto Concurso se reduce a la mitad.'}); let V=num(ef[2]), T=num(ef[3]), mult=1; const br=num(s.br), why=[];
    const soc=Math.min(100,num(((D.natSoc||{})[x.f.nat]||[])[CN_SOC.indexOf(cat)]||20)+10*br), crit=r<=10;
    La.push(crit?{k:'ok',t:`Afinidad con ${cat} (${soc}%): [${r}] es crítico de Clamor (10 o menos), el doble.`}
      :r>soc?{k:'wa',t:`Afinidad con ${cat} (${soc}%): [${r}] la supera, la mitad del Clamor.`}:{k:'ok',t:`Afinidad con ${cat} (${soc}%): [${r}] queda dentro, Clamor completo.`});
    if(s.dbl){ mult*=2; delete s.dbl; why.push('Preparación × 2'); }
    if(s.combo){ if(s.combo.t===m[2]||s.combo.c===cat){ mult*=2; why.push('Preludio: combo × 2'); } delete s.combo; }
    let agit=false, tnoAct=false;
    switch(efN){
      case 'Azar': { const z=d(4); V=[1,2,4,8][z-1]; why.push(`1d4 [${z}]`); } break;
      case 'Euforia': V=[1,1,3,4,6][Math.min(4,num(F.fu))]; break;
      case 'Clímax': V=1+Math.min(8,ron-1); break;
      case 'Primer Acto': V=ron<=2?6:1; break;
      case 'Gran Cierre': V=ron>=num(F.n)?8:3; break;
      case 'Racha': V=2+Math.min(4,num(s.racha)); break;
      case 'Lucimiento': V=[1,3,5,7][Math.min(3,br)]; break;
      case 'Brillo': s.br=Math.min(3,br+1); break;
      case 'Preparación': s.dbl=true; break;
      case 'Preludio': s.combo={t:m[2],c:cat}; break;
      case 'Guardia': s.g1=true; break;
      case 'Guardia Total': s.gAll=ron; break;
      case 'Concentración': s.conc=true; break;
      case 'Agitador': agit=true; break;
      case 'Calma': F.calma=ron; break;
      case 'Apagar': if(num(o.br)){ o.br=0; why.push('apaga el Brillo del rival'); } break;
      case 'Robar Foco': if(num(o.br)>0){ o.br=num(o.br)-1; s.br=Math.min(3,num(s.br)+1); why.push('le quita 1 Brillo'); } break;
      case 'Apertura': V=firstR?6:2; why.push(firstR?'actúa primero: +6':'no actúa primero: +2'); break;
      case 'Cierre': V=lastR?6:2; why.push(lastR?'actúa último: +6':'no actúa último: +2'); break;
      case 'Crescendo': V=pos===0?1:6; why.push(pos===0?'actúa primero: +1':'actúa último: +6'); break;
      case 'Adelantarse': F.ordR[ron+1]={first:k,last:rv}; why.push(`${cnNombre(k)} actúa primero en la ronda ${ron+1}`); break;
      case 'Retrasarse': F.ordR[ron+1]={first:rv,last:k}; why.push(`${cnNombre(k)} actúa último en la ronda ${ron+1}`); break;
      case 'Desorden': { const w=d(2)===1?k:rv; F.ordR[ron+1]={first:w,last:w===k?rv:k}; why.push(`se baraja: ${cnNombre(w)} actúa primero en la ronda ${ron+1}`); } break;
      case 'Arriesgado': s.rsk=ron; why.push('si lo hacen tropezar en esta ronda, pierde el doble'); break;
      case 'Gran Final': s.gf=true; why.push('no puede volver a actuar en el Duelo'); break;
      case 'Golpe de Escena': o.skip=ron+1; o.inm=ron+1; why.push(`${cnNombre(rv)} no actúa en la ronda ${ron+1} y no puede tropezar en ella`); break;
      case 'Tropiezo en cadena': if(!lastR){ T=0; tnoAct=true; } break;
      case 'Rivalidad': T=o.lastCat===cat?4:1; if(!lastR){ T=0; tnoAct=true; } break;
      case 'Remontada': V=num(F.cl[k])<num(F.cl[rv])?6:1; break;
      case 'Contraste': V=o.lastGain==null?3:num(o.lastGain)<=2?6:num(o.lastGain)===3?3:0; break;
      case 'Sintonía': V=o.lastCat===cat?6:2; break;
      case 'Eco': V=num(o.lastGain)+1; break;
      case 'Ovación Sostenida': V=o.filled?5:2; break;
    }
    V=V*mult+br; if(br) why.push(`Brillo +${br}`);
    if(crit) V*=2; else if(r>soc) V=Math.floor(V/2);
    let tnota='';
    if(tnoAct) why.push('el rival aún no ha actuado en la ronda: sin tropiezo');
    if(T){ if(o.inm===ron){ T=0; tnota=' (Golpe de Escena: no puede tropezar en esta ronda)'; } else if(o.gAll===ron||o.conc){ T=0; tnota=' (el rival está protegido del Tropiezo)'; } else if(o.g1){ o.g1=false; T=0; tnota=' (la Guardia del rival anula el Tropiezo)'; } else if(o.rsk===ron){ T*=2; tnota=' (el rival usó Arriesgado: pierde el doble)'; } }
    Le.push({k:'fx',t:`${ef0[0]==='Bis'?`Bis (repite ${efN})`:efN}: ${ef[4]}${why.length?' · '+why.join(' · '):''}`});
    if(efN==='Nervios'&&!re&&!A.includes(rv)){ if(o.conc) Le.push({k:'',t:`${cnNombre(rv)} está concentrado: no queda Aturdido.`}); else { const z=d(100), u=Math.min(95,50+10*num(o.br)); const rx=combatants().find(q=>cnDuenoDe(q)===rv); let res='';
      if(z>u&&rx) mutate(rx.key,f=>{ res=giveEstado(f,'Aturdido',{rank:x.f.rango||'Starter',by:x.key},false); });
      Le.push(z>u?{k:'ko',t:`Nervios: d100 [${z}] sobre ${u} → ${cnNombre(rv)}: ${res||'sin efecto'}.`}:{k:'',t:`Nervios: ${cnNombre(rv)} mantiene la calma: d100 [${z}] contra ${u}.`}); } }
    const tot=V+T, dec=hit?tot:Math.floor(tot/2); sub(rv,dec); s.lastGain=V; s.lastCat=cat; s.filled=false; if(cat===CN.cat) s.usoCat=true;
    Lc.push({k:'ok',t:`${cnNombre(rv)} pierde ${dec} de Clamor${!hit?' (la mitad, por fallar)':''}${T?` (${V} + ${T} de Tropiezo)`:''}${tnota} → queda en ${num(F.cl[rv])}.`});
    const f0=num(F.fu);
    if(F.calma!==ron){ if(agit) F.fu=f0+1; if(cat===CN.cat) F.fu=num(F.fu)+1; }
    else if(cat===CN.cat||agit) Lf.push({k:'',t:'Calma: el Furor no sube en esta ronda.'});
    if(num(F.fu)>f0) F.fuAdd[k]=num(F.fuAdd[k])+(num(F.fu)-f0);
    if(num(F.fu)>=5){ sub(rv,5); F.fu=0; s.filled=true; Lf.push({k:'ok',t:`Furor ${f0} → 5: ¡al máximo! ${cnNombre(rv)} pierde 5 de Clamor más (queda en ${num(F.cl[rv])}) y el Furor vuelve a 0.`}); }
    else if(num(F.fu)!==f0) Lf.push({k:'',t:`Furor ${f0} → ${num(F.fu)}.`});
    s.racha=hit?num(s.racha)+1:0; }
  if(!ok) s.racha=0;
  if(rep){ sub(k,rep); Lc.push({k:'wa',t:`Repite ${m[1]}: −${rep} de Clamor propio → queda en ${num(F.cl[k])}.`}); }
  s.lastMv=mvId; s.lastEf=efN;
  { const q=(F.rq[ron] ||= {}); q[k]=num(q[k])+Math.max(0,c0-num(F.cl[rv])); }
  if(num(F.cl[rv])<=0) Lc.push({k:'ko',t:`${cnNombre(rv)} llegó a 0 de Clamor: el Duelo termina.`});
  const L=[...La,...Le,...Lc,...Lf];
  cnGuardar4(F,L.map(l=>l.t),`${charName(x.f)} · ${m[1]}`,x.key); return L; }
/* Duelo: si el rival esquiva, el Efecto Concurso se reduce a la mitad: se deshace el ataque y se vuelve a aplicar como fallido */
function cnDuelEsquiva(L){ const x=combatant(L.byKey), m=atkById.get(L.mvId); if(!x||!m||!L.go) return []; const D4=cnDuelo(x); if(!D4) return []; const F=D4.F;
  if(!F.undo||F.undo.ts!==L.ts) return [];
  F.cl=F.undo.cl; F.fu=F.undo.fu; F.st=F.undo.st; F.fuAdd=F.undo.fuAdd||{}; F.rq=F.undo.rq||{}; F.log=F.undo.lg||F.log; F.act=F.undo.act||{}; F.ordR=F.undo.ordR||{}; F.undo=null; cnWrite({f4:F});
  const cl=cnDuelMove(x,m,L.mvId,L.d100,true,L.ts,false,true)||[];
  return [{k:'wa',t:'Esquivado: el Efecto Concurso se reduce a la mitad.'},...cl]; }
/* Colisión: se omiten los efectos de Concurso; el ganador gana 3 de Clamor (empate: 1 cada uno) y el Furor sube 1 */
function cnDuelCol(L,A,t,winKey){ const D4=cnDuelo(A); if(!D4||cnDuenoDe(t)!==D4.rv) return []; const {F,k,rv}=D4; const out=[];
  if(F.undo&&F.undo.ts===L.ts){ F.cl=F.undo.cl; F.fu=F.undo.fu; F.st=F.undo.st; F.fuAdd=F.undo.fuAdd||{}; F.rq=F.undo.rq||{}; F.act=F.undo.act||{}; F.ordR=F.undo.ordR||{}; F.undo=null; out.push({k:'',t:'Colisión: se omite el Efecto Concurso del movimiento.'}); }
  F.fuAdd ||= {};
  const w=winKey===A.key?k:winKey===t.key?rv:null;
  if(w){ F.cl[w]=num(F.cl[w])+3; F.fuAdd[w]=num(F.fuAdd[w])+1; out.push({k:'ok',t:`${cnNombre(w)} gana la Colisión: +3 de Clamor → queda en ${F.cl[w]}.`}); }
  else { F.fin.forEach(z=>{ F.cl[z]=num(F.cl[z])+1; }); out.push({k:'',t:'Empate en la Colisión: +1 de Clamor a cada uno.'}); }
  const f0=num(F.fu); F.fu=f0+1; out.push({k:'',t:`Furor ${f0} → ${Math.min(5,F.fu)}.`});
  if(F.fu>=5){ F.fu=0; if(w){ const l=w===k?rv:k; F.cl[l]=Math.max(0,num(F.cl[l])-5); out.push({k:'ok',t:`¡Furor al máximo! ${cnNombre(l)} pierde 5 de Clamor → ${F.cl[l]}.`}); } else out.push({k:'',t:'El Furor llega al máximo en un empate: vuelve a 0 sin efecto.'}); }
  cnGuardar4(F,out.map(l=>l.t),'Colisión'); return out; }
/* Cuando los dos finalistas eligieron su Pokémon, el Master (su app) arma un combate nuevo desde 0 con ellos */
const cnSel4=k=>{ const s=cnU(k).f4||{}; return {pk:s.pk||'',ok:!!s.ok}; };
function cnArmarDuelo(){ const F=CN.f4; if(!isMaster()||!S.canWrite||CN.fase!==4||!F||F.armado||F.res||F.fin.length<2) return;
  const keys=F.fin.map(k=>{ const s=cnSel4(k), [src,uid]=k.split('|'); return s.ok&&s.pk?`${src}|${uid||''}|${s.pk}`:''; }); if(keys.some(k=>!k||!combatantOrFicha(k))) return;
  const snaps={}; keys.forEach(k=>{ const x=combatantOrFicha(k); if(x.src==='master') snaps[k]=snapOf(x.f); });
  cbWrite({parts:keys,snaps,ties:{},last:null,lastFx:{},ronda:1,rondaLog:null,cond:{},voto:null,eq:{},acted:null,tn:null,react:{}},true); keys.forEach(k=>mutate(k,f=>{ f.entroR=1; }));
  const G=structuredClone(F); G.armado=true; cnWrite({f4:G}); logRoll('Concurso',`Duelo de Gala: ${keys.map(k=>charName(combatantOrFicha(k).f)).join(' contra ')}. Empieza el combate.`,null); render(); }
const combatantOrFicha=k=>refByKey(k);
function cnLado(k){ const xs=combatants().filter(c=>cnDuenoDe(c)===k); const cs=xs.map(x=>calc(x.f)); const ps=cs.reduce((a,c)=>a+c.ps,0), act=cs.reduce((a,c)=>a+Math.max(0,c.act),0);
  return {n:xs.length,frac:ps?act/ps:1,ko:xs.length>0&&cs.every(c=>c.act<=0),sinDano:xs.length>0&&xs.every(x=>num(x.f.dano)===0)}; }
const CN_RES={ko:'Debilitó al rival (Vida)',clamor:'Dejó al rival en 0 de Clamor',vida:'Fin de las rondas: más Vida',empate:'Empate'};
function cnAuto4(){ const F=CN.f4; const [a,b]=F.fin; const la=cnLado(a), lb=cnLado(b);
  if(num(F.cl[a])<=0||num(F.cl[b])<=0) return {tipo:'clamor',w:num(F.cl[a])<=0?b:a};
  if(la.ko!==lb.ko) return {tipo:'ko',w:la.ko?b:a};
  if(Math.abs(la.frac-lb.frac)<0.05) return {tipo:'empate',w:null};
  return {tipo:'vida',w:la.frac>lb.frac?a:b}; }
/* Bonos del resultado: empate +3 al de menor Clamor · más Vida +3 · debilitar por Vida +5 · sin recibir daño +3 · ganar antes del 20 % de las rondas −8 (+3 si usó la categoría del Concurso) · quien más Furor sumó +5 */
/* Al pulsar «Terminar combate» en Combate, el Duelo se cierra solo con el estado de Rondas, Vida y Clamor */
function cnFinCombate(){ if(isMaster()&&CN.fase===4&&CN.f4&&!CN.f4.res&&CN.f4.fin.length===2){ CNU.res=''; cnCerrar4(); } }
function cnCerrar4(){ if(!isMaster()||!CN.f4||CN.f4.fin.length<2) return; const F=structuredClone(CN.f4); const [a,b]=F.fin; const au=cnAuto4(); let tipo=au.tipo, w=au.w;
  const bon={[a]:0,[b]:0}, lines=[]; const ron=num(CB.ronda), lim=Math.max(1,Math.floor(num(F.n)*0.2));
  if(tipo==='empate'){ if(num(F.cl[a])!==num(F.cl[b])){ const l=num(F.cl[a])<num(F.cl[b])?a:b; bon[l]+=3; lines.push(`Empate: +3 a ${cnNombre(l)}, que tiene menos Clamor.`); } else lines.push('Empate con el mismo Clamor: sin bono.'); }
  else { if(tipo==='vida'){ bon[w]+=3; lines.push(`${cnNombre(w)} termina las rondas con más Vida: +3.`); }
    if(tipo==='ko'){ bon[w]+=5; lines.push(`${cnNombre(w)} debilita al rival: +5.`); }
    if(tipo==='clamor') lines.push(`${cnNombre(w)} deja al rival en 0 de Clamor (sin bono).`);
    if(cnLado(w).sinDano){ bon[w]+=3; lines.push('Gana sin recibir daño: +3.'); }
    if(tipo!=='vida'&&ron<=lim){ const c=((F.st[w]||{}).usoCat)?3:0; bon[w]+=c-8; lines.push(`Gana en la ronda ${ron} (antes del 20 % de las ${F.n} rondas): −8${c?', +3 por usar un movimiento de '+CN.cat:''}.`); } }
  { const fa=num((F.fuAdd||{})[a]), fb=num((F.fuAdd||{})[b]); if(fa!==fb){ const l=fa>fb?a:b; bon[l]+=5; lines.push(`${cnNombre(l)} fue quien más Furor sumó (${Math.max(fa,fb)} contra ${Math.min(fa,fb)}): +5.`); } }
  const tot={[a]:num(F.cl[a])+bon[a],[b]:num(F.cl[b])+bon[b]}; const la=cnLado(a), lb=cnLado(b);
  /* Empate en el total: desempatan, en orden, el Clamor de la Fase 3, de la Fase 2 y de la Fase 1 */
  let gan=tot[a]!==tot[b]?(tot[a]>tot[b]?a:b):'';
  if(!gan){ const cr=[['Fase 3',k=>num(((CN.f3||{}).cl||{})[k])],['Fase 2',k=>num(((cnU(k).f2||{}).r||{}).cl)],['Fase 1',k=>num(((cnU(k).f1||{}).r||{}).cl)]];
    for(const [n,fn] of cr){ if(fn(a)!==fn(b)){ gan=fn(a)>fn(b)?a:b; lines.push(`Empate en ${tot[a]}: desempata el Clamor de la ${n} (${cnNombre(a)} ${fn(a)} · ${cnNombre(b)} ${fn(b)}).`); break; } }
    if(!gan) lines.push(`Empate en ${tot[a]} y también en las fases anteriores: lo decide el Master.`); }
  F.res={tipo,w:w||null,bon,tot,lines,gan,ronda:ron}; cnWrite({f4:F}); logRoll('Concurso',`Duelo de Gala: ${cnNombre(a)} ${tot[a]} · ${cnNombre(b)} ${tot[b]} → ${gan?'gana '+cnNombre(gan):'empate total'}`,null); renderSheet(); }

/* Glosario de Concursos: Jueces (Fases 1 y 2) y Enfrentamiento (Fases 3 y 4) */
function cnGlos(){ const R6=['Starter','Beginner','Amateur','Elite','Master','Legend'];
  return [{id:'concurso-pres',t:'Jueces (Fases 1 y 2)',h:()=>`<p>Un Concurso tiene una <b>categoría</b> (Dureza, Estilo, Belleza, Dulzura o Astucia) y un <b>Rango</b>. Se inscribe al <b>Entrenador</b> con el lazo 🎀 y participa con todo su equipo; los NPC son Entrenadores del Master. Pasan a la fase siguiente los <b>8, 4 y 2</b> con más Clamor (el Master puede eliminar o reincorporar a mano), y un Concurso se puede jugar con menos participantes.</p>
<p><b>Clamor:</b> el ánimo del público con cada participante; es el puntaje del Concurso.</p>
${tbl(['Fase','Clamor al empezar','Se puede ganar'],[['1 · Exhibición','0','hasta 50'],['2 · Coordinación','lo ganado en la Fase 1','hasta 50 más (25 por Pokémon)'],['3 · Presentación','0 para todos','sube y baja (puede bajar de 0)'],['4 · Duelo','15 en Starter, +5 por Rango (40 en Legend)','solo baja; al final se suman los bonos']])}
<p><b>Jueces:</b> el panel tiene 3 jueces: 1 <b>Juez Principal</b>, afín a la categoría del Concurso, y 2 al azar. El sorteo es una tirada secreta del Master. Cada juez tiene una <b>afinidad</b> (40 % a 100 %) con cada categoría y un <b>Arte Afín</b>. Los jugadores solo ven de cada juez lo que descubren antes del Concurso; conocerlos no da puntos, solo ayuda a decidir qué presentar.</p>
<p><b>Nota de cada juez = (tirada − Exigencia) × su afinidad con la categoría.</b> La Exigencia depende del Rango del Concurso:</p>
${tbl(['Exigencia',...R6],[['Fase 1 (2 × bonus)','2','4','6','8','10','12'],['Fase 2 (3 × bonus)','3','6','9','12','15','18']])}
<p><b>Fase 1 · Exhibición Participantes.</b> El Entrenador describe su saludo al público y elige un Atributo y un Talento; el Master decide a qué categoría y a qué arte corresponde. <b>Tirada: 1d20 + Atributo + Talento</b> (+ bono por Vestimenta, Accesorios o Rasgos). Si el arte es el Arte Afín de un juez, su nota vale <b>× 1,5</b>. <b>Clamor = suma de las 3 notas × 0,75</b>, máximo 50. Un 1 natural da 0 y un 20 natural da 50.</p>
<p><b>Fase 2 · Coordinación Grupal.</b> El Entrenador lleva 2 Pokémon, cada uno con un movimiento, y aplica un Talento propio. Cada Pokémon tira <b>1d20 + Atributo del movimiento + Talento del Entrenador</b>, con <b>+3 de Sincronía</b> si los dos movimientos son de la misma categoría. Cada juez califica cada movimiento con su afinidad por la categoría de ese movimiento; el arte no aplica. <b>Cada Pokémon aporta suma × 0,45</b>, máximo 25. Un 1 natural no aporta y un 20 natural aporta 25.</p>
<p><b>Artes por categoría</b> (el color del Arte Afín indica la categoría favorita del juez):</p>
${tbl(['Categoría','Artes'],CN_SOC.map(c=>[socialChip(c),JUECES.filter(j=>juezCat(j)===c).map(j=>esc(j[0])).join(', ')]))}`},
  {id:'concurso-enf',t:'Enfrentamiento (Fases 3 y 4)',h:()=>`<p>En estas fases cada movimiento tiene un <b>Efecto Concurso</b> y una <b>categoría</b>, y parten con Clamor según la fase: <b>0</b> en la Fase 3 (puede bajar de 0) y <b>15 en Starter, +5 por Rango</b> en la Fase 4.</p>
${tbl(['Término','Qué es'],[['Afinidad','Lo que le gusta cada categoría al Pokémon, según su naturaleza: 90 % en su categoría y 50 % a 75 % en las demás (valores de las Fases 3 y 4, 2026-12-26). Cada Brillo suma 10.'],['Furor','Contador de 0 a 5 que comparten todos. Sube 1 con un movimiento de la categoría del Concurso (2 si es crítico de Clamor) y baja 1 con una categoría que le desagrada al público. Al llegar a 5 da <b>+5 de Clamor</b> a quien lo llenó y vuelve a 0. No cambia el orden de los turnos.'],['Tropiezo','Clamor que un efecto le quita a un rival.'],['Nervioso','Pierde su exhibición de la ronda. Se resiste con 1d100 ≤ 50 + 10 por Brillo.'],['Brillo','Hasta 3. Cada uno da +1 de Clamor en cada exhibición, +10 a la afinidad y ayuda contra los Nervios.'],['Guardia','Anula el próximo Tropiezo de la ronda. <b>Guardia Total</b> anula todos los de la ronda y <b>Concentración</b> protege de Tropiezos y Nervios hasta su próxima exhibición.']])}
<p><b>Tirada de afinidad (1d100):</b> si el resultado <b>supera la afinidad</b> del Pokémon con la categoría del movimiento, gana la <b>mitad</b> del Clamor (hacia abajo); si queda dentro, el Clamor completo. Con <b>10 o menos</b> es crítico de Clamor: el doble. En la <b>Fase 3</b> el movimiento siempre se realiza y solo se tira esto. En la <b>Fase 4</b> la tirada usa la misma d100 del ataque en combate; si el ataque falla, su Efecto Concurso se aplica igual.</p>
${tbl(['Categoría del Concurso','Le desagradan (Furor −1)'],CN_SOC.map(c=>[socialChip(c),SOC_NEG[c].map(socialChip).join(' ')]))}
<p><b>Repetición:</b> repetir el movimiento de la ronda anterior resta 3 de Clamor, y 2 más por cada ronda seguida extra (−3, −5, −7…). Incansable y Bis no penalizan.</p>
<p><b>Fase 3 · Presentaciones Paralelas.</b> Cada Entrenador presenta <b>1 Pokémon</b>, que elige en la Ronda 1 y vale para toda la fase. En cada ronda todos eligen su movimiento en secreto y luego las acciones se revelan una a una. <b>Iniciativa:</b> en la Ronda 1, por el Clamor de las Fases 1 y 2; después, por el Clamor ganado en la ronda anterior (los empates, con el criterio de la Ronda 1). Los efectos de orden (Adelantarse, Retrasarse) se aplican después de calcularla, y Desorden la baraja.</p>
${tbl(['Rondas',...R6],[['Fase 3',...CN_R3.map(String)],['Fase 4 (máximo)',...CN_R4.map(String)],['Fase 4: «ganar rápido» hasta la ronda',...CN_R4.map(n=>String(Math.max(1,Math.floor(n*0.2))))]])}
<p><b>Fase 4 · Duelo de Gala.</b> Cada finalista elige 1 Pokémon y empieza solo un combate nuevo entre los dos. Es un combate normal, y además cada movimiento <b>baja el Clamor del rival</b> en lo que marca su Efecto Concurso (su Clamor más su Tropiezo), aunque el ataque falle. La Guardia solo anula la parte de Tropiezo. Los efectos que dependen del orden de la ronda (Apertura, Cierre, Crescendo, Adelantarse, Retrasarse, Desorden) usan su valor base. Si el Furor se llena, el rival pierde 5 más. Quien más Clamor le quitó al rival en una ronda tiene <b>+3 a la Iniciativa</b> en la siguiente. Un KO o llegar a <b>0 de Clamor</b> termina el Duelo al instante.</p>
<p><b>Colisión:</b> se omite el Efecto Concurso de los movimientos. Quien gana la Colisión gana 3 de Clamor; en empate, 1 cada uno. El Furor sube 1 siempre.</p>
${tbl(['Al terminar el Duelo','Bono de Clamor'],[['Empate: al de menor Clamor','+3'],['Terminar las rondas con más Vida','+3'],['Debilitar al rival (por Vida)','+5'],['Ganar sin recibir daño (se suma)','+3'],['Ser quien más Furor sumó','+5'],['Ganar muy rápido (antes del 20 % de las rondas)','−8, o −5 si usó un movimiento de la categoría del Concurso']])}
<p>El Duelo se cierra con «Terminar combate» en la pestaña Combate. Gana el Concurso quien termina con más Clamor después de los bonos. Si empatan, desempata en orden el Clamor de la Fase 3, el de la Fase 2 y el de la Fase 1.</p>
<p><b>Efectos Concurso.</b> «Quien actuó justo antes» y «los que ya actuaron» se refieren a la ronda en curso.</p>
${tbl(['Familia','Efecto','Clamor','Tropiezo','Qué hace'],CEF.map(e=>[esc(e[1]),'<b>'+esc(e[0])+'</b>','+'+e[2],e[3]?'−'+e[3]:'—',esc(e[4])]))}`}]; }
/* ---- vistas ---- */
const cnBar=(v,max)=>`<div class="psbar cnbar"><i style="width:${clamp(v/max,0,1)*100}%"></i></div>`;
const cnFurorBox=n=>`<span class="furorbox"><b>Furor</b>${cnPips(n)}<span>${n}/5</span></span>`;
const cnPips=n=>`<span class="furor" title="Furor ${n} de 5" aria-label="Furor ${n} de 5">${[0,1,2,3,4].map(i=>`<i class="${i<n?'on':''}"></i>`).join('')}</span>`;
const cnOpt=(l,sel,ph)=>(ph?`<option value="">${esc(ph)}</option>`:'')+l.map(o=>{ const [v,t]=Array.isArray(o)?o:[o,o]; return `<option value="${esc(v)}"${String(v)===String(sel||'')?' selected':''}>${esc(t)}</option>`; }).join('');
const cnQuien=p=>p.src==='master'?'Master':(S.players[p.uid]?.alias||'');
const cnMovs=y=>(y.f.moves||[]).filter(Boolean).map(id=>atkById.get(id)).filter(Boolean);
const cnMovOpt=(y,sel)=>cnOpt(cnMovs(y).map(m=>[m[0],`${m[1]} · ${m[2]} · ${m[14]}`]),sel,'Movimiento…');
const cnSteps=L=>`<div class="steps-res">${L.map(l=>`<div class="${l.k||''}">${esc(l.t)}</div>`).join('')}</div>`;
function cnJuecesHTML(){ const M=isMaster(), op=M&&CNU.vopen, jug=dexPlayers();
  let h=`<div class="card"><h2><span>Jueces</span><span class="row">${M?`${CN.fase===0?'<button class="btn sm" data-cn="sortear">Sortear panel</button>':''}${CN.jz.length?`<button class="btn sm ${op?'pri':''}" data-cn="jvopen" aria-expanded="${!!op}">Visibilidad</button>`:''}`:''}</span></h2>`;
  if(!CN.jz.length) return h+`<p class="note">${M?'Aún no hay panel: se sortea al comenzar (1 Juez Principal afín a la categoría y 2 al azar), o ahora con «Sortear panel».':'El Master sortea el panel en secreto.'}</p></div>`;
  h+=`<div class="res">${CN.jz.map((ji,n)=>{ const j=JUECES[ji]; let ed='';
    if(op){ ed=`<div class="jvgrid">${CN_JITEMS.map(it=>{ const l=CN.jv[`${n}:${it}`]||[], all=l.includes('*');
        return `<div class="jvrow"><span class="note">${it==='nom'?'Nombre':it==='arte'?'Arte Afín':it}</span><button class="btn sm" data-cn="jv" data-k="${n}:${it}:*" aria-pressed="${all}">Todos</button>${jug.map(u=>`<button class="btn sm" data-cn="jv" data-k="${n}:${it}:${esc(u)}" aria-pressed="${all||l.includes(u)}"${all?' disabled':''}>${esc(S.players[u]?.alias||'Jugador')}</button>`).join('')}</div>`; }).join('')}
        <div class="jvrow"><span class="note">Todo el juez</span><button class="btn sm" data-cn="jvall" data-k="${n}:1">Mostrar todo a todos</button><button class="btn sm" data-cn="jvall" data-k="${n}:0">Ocultar todo</button></div></div>`; }
    return `<div class="r"><div style="min-width:0"><b>Juez ${n+1}${n===0?' · Principal':''}${cnVe(n,'nom')&&j[6]?' · '+esc(j[6]):''}</b> <span class="note">Arte Afín:</span> ${cnVe(n,'arte')?cnArteChip(j):'<span class="pill">?</span>'}
      <div class="row" style="margin-top:4px">${CN_SOC.map((c,i)=>`<span class="pill">${socialChip(c)} ${cnVe(n,c)?j[1+i]+'%':'?'}</span>`).join('')}</div>${M?`<label class="f" style="margin-top:6px">Cambiar juez ${n+1}<select data-cnf="jz" data-k="${n}">${cnOpt(JUECES.map((x,i)=>[i,`${x[0]} · ${juezCat(x)||'—'}`]).filter(([i])=>!CN.jz.includes(i)),'','Elegir otro…')}</select></label>`:''}${ed}</div></div>`; }).join('')}</div>`;
  return h+`<p class="note">${M?(op?'Marca quién ve cada dato de cada juez; «Todos» lo muestra a toda la mesa.'+(jug.length?'':' Aún no hay jugadores en esta mesa.'):'Solo tú ves el panel completo (tirada secreta). Con «Visibilidad» eliges qué descubre cada jugador de cada juez.'):'Los «?» son datos de los jueces que aún no descubres.'}</p></div>`; }
function cnCabeza(){ const f=CN.fase; const nAct=cnActivos().length; let h=`<div class="card"><h2><span>Concurso · Fase ${f} · ${CN_FASES[f]}</span><span class="row">${isMaster()&&CN.exists&&(CN.parts.length||f>0)?'<button class="btn sm danger" data-cn="end">Terminar Concurso</button>':''}</span></h2>`;
  if(isMaster()&&f===0) h+=`<div class="grid g3"><label class="f">Categoría del Concurso<select data-cnf="cat">${cnOpt(CN_SOC,CN.cat)}</select></label><label class="f">Rango del Concurso<select data-cnf="rango">${cnOpt(RANGOS,CN.rango)}</select></label><label class="f">Empezar en la fase<select data-cnf="ini">${cnOpt([1,2,3,4].map(n=>[n,`Fase ${n} · ${CN_FASES[n]}`]),cnIni())}</select></label></div>${cnIni()>1?'<p class="note">Las fases que se saltan no se juegan: su corte se resuelve con empate, así que pasan los primeros inscritos en orden de entrada. Las mecánicas que dependen de una fase previa asumen empate.</p>':''}`;
  else h+=`<p class="note">Categoría ${socialChip(CN.cat)} · Rango ${esc(CN.rango)} · ${nAct} participante${nAct===1?'':'s'} en carrera</p>`;
  if(CNU.conf==='end') h+=`<p class="row"><b>¿Terminar el Concurso y borrar su avance?</b> <button class="btn sm danger" data-cn="endYes">Sí, terminar</button><button class="btn sm" data-cn="no">No</button></p>`;
  if(isMaster()){ const sig=f===0?`Comenzar en la Fase ${cnIni()}`:f===1?`Pasar a la Fase 2 (pasan ${CN_PASAN[1]})`:f===2?`Pasar a la Fase 3 (pasan ${CN_PASAN[2]})`:f===3?`Pasar a la Fase 4 (pasan ${CN_PASAN[3]})`:'';
    const listo=f===0?CN.parts.length>0:f===1?cnActivos().every(p=>(cnU(p.key).f1||{}).r):f===2?cnActivos().every(p=>(cnU(p.key).f2||{}).r):f===3?!!(CN.f3&&CN.f3.fin):false;
    if(sig){ if(CNU.conf==='next') h+=`<p class="row"><b>${f===0?'¿Están todos los participantes?':'¿Cerrar esta fase?'}</b> <button class="btn sm pri" data-cn="nextYes">Sí, ${f===0?'comenzar':'pasar'}</button><button class="btn sm" data-cn="no">No</button></p>`;
      else h+=`<p class="row"><button class="btn pri" data-cn="next"${listo?'':' disabled'}>${sig}</button>${listo?'':`<span class="note">${f===0?'Envía Entrenadores con el lazo 🎀 junto a su nombre.':f===3?'Falta terminar las rondas.':'Faltan presentaciones.'}</span>`}</p>`; } }
  return h+`</div>`; }
function cnTablaHTML(){ const ps=cnParts(); if(!ps.length) return `<div class="card"><h2>Participantes</h2><p class="note">Nadie entró al Concurso todavía. Usa el lazo 🎀 junto a tu Entrenador (en Fichas o en Mesa): participa con todo su equipo.</p></div>`;
  const F3=CN.fase===3&&CN.f3&&!CN.f3.fin?CN.f3:null; const pos=k=>{ const i=F3?F3.ini.indexOf(k):-1; return i<0?99:i; };
  const ord=[...ps].filter(p=>!F3||(!CN.out[p.key]&&!cnFl(F3,p.key).fin)).sort((a,b)=>(!!CN.out[a.key])-(!!CN.out[b.key])||(F3?pos(a.key)-pos(b.key):0)||cnClamor(b.key)-cnClamor(a.key));
  return `<div class="card"><h2>${CN.fase===0?'Participantes y equipo inscrito':F3?`Clamor <span class="ronda">Ronda ${F3.ronda} de ${F3.n}</span>`:'Clamor'}</h2><div class="res">${ord.map((p,i)=>{ const out=!!CN.out[p.key], v=cnClamor(p.key), elg=CN.fase===3?cnSel3(p.key).pk:'';
    return `<div class="r cnrow${out?' acted':''}"${p.src==='jug'&&colorDe(p.uid)?` style="border-left:4px solid ${esc(colorDe(p.uid))}"`:''}><div style="min-width:0"><b>${CN.fase?`${i+1}. `:''}${esc(charName(p.f))}</b> <span class="note">${esc(cnQuien(p))}${out?' · eliminado':F3&&pos(p.key)===99?' · no actúa esta ronda':''}</span>
      ${CN.fase?cnBar(v,CN.fase===4?50:100):''}<div class="row" style="margin-top:4px">${p.team.map(y=>`<span class="pill${y.id===elg?' sel':''}" title="${esc((y.f.nat||'')+' · '+tiposDe(y.f).join(' / '))}">${esc(charName(y.f))}</span>`).join('')||'<span class="note">Sin Pokémon en el equipo.</span>'}</div></div>
      <div style="text-align:right">${CN.fase?`<span class="big">${v}</span>`:''}${isMaster()?`<div class="row" style="justify-content:flex-end">${CN.fase>0&&CN.fase<4?`<button class="btn sm" data-cn="elim" data-k="${esc(p.key)}">${out?'Reincorporar':'Eliminar'}</button>`:''}${CN.fase===0||out?`<button class="btn sm" data-ribbon="${esc(p.key)}">Quitar</button>`:''}</div>`:(CN.fase===0&&cnCan(p)?`<div><button class="btn sm" data-ribbon="${esc(p.key)}">Quitar</button></div>`:'')}</div></div>`; }).join('')}</div>
    ${isMaster()&&ps.some(p=>p.src==='master')&&CN.fase<3?'<p class="note"><button class="btn sm" data-cn="resnap">Actualizar copias de los NPC</button> Los jugadores ven una copia de los Entrenadores del Master y de su equipo.</p>':''}</div>`; }
function cnNotasHTML(notas,cat){ return `<div class="row" style="margin-top:4px">${notas.map((x,i)=>{ const det=[cnVe(i,cat)?x.af+'%':'',x.afin&&cnVe(i,'arte')?'Arte Afín × 1,5':''].filter(Boolean).join(' · '); return `<span class="pill">Juez ${i+1}: <b>${x.n}</b>${det?` <span class="note">(${det})</span>`:''}</span>`; }).join('')}</div>`; }
function cnFase1HTML(){ let h=`<div class="card"><h2>Exhibición Participantes</h2><p class="note">Cada Entrenador describe su saludo al público y elige Atributo y Talento. El Master define la categoría y el arte de la exhibición. «Presentar» tira 1d20 + Atributo + Talento (+ bono), resta la Exigencia (${2*rb(CN.rango)}) y calcula la nota de cada juez. Clamor = suma de las notas × 0,75 (máximo 50).</p><div class="res">`;
  for(const p of cnActivos()){ const k=p.key, s=cnU(k).f1||{}, mm=CN.m1[k]||{}, can=cnCan(p), r=s.r;
    h+=`<div class="r cnrow">${cnImg(p.f,!!r)}<div style="min-width:0"><b>${esc(charName(p.f))}</b> <span class="note">${esc(cnQuien(p))}</span>`;
    if(r) h+=cnSteps([{k:r.d===1?'ko':'ok',t:`d20 [${r.d}] + ${s.atr} ${r.A} + ${TAL_LABEL(s.tal)} ${r.T}${r.B?` + bono ${r.B}`:''}${r.R||''} = ${r.res} · Exigencia −${r.ex} · ${r.cat} · ${r.arte}${r.RF?` · ${r.RF}: falla automáticamente, sin Clamor`:r.d===1?' · 1 natural: sin Clamor':r.d===20?' · 20 natural: Clamor máximo':''}`}])+cnNotasHTML(r.notas,r.cat)+`<div class="note">Suma ${r.sum} × 0,75 → <b>Clamor ${r.cl}</b></div>`;
    else { h+=`<div class="grid g3" style="margin-top:6px"><label class="f">Atributo<select data-cnf="f1.atr" data-k="${esc(k)}"${can?'':' disabled'}>${cnOpt(ATTR.map(a=>[a,`${ATTR_FULL[a]} (${sg(calc(p.f).A[a])})`]),s.atr,'Elige…')}</select></label>
        <label class="f">Talento<select data-cnf="f1.tal" data-k="${esc(k)}"${can?'':' disabled'}>${cnOpt(ALL_TAL.map(t=>[t,`${TAL_LABEL(t)} (${sg(talBonus(p.f,t))})`]),s.tal,'Elige…')}</select></label>
        <label class="f">Bono (Vestimenta, Accesorios, Rasgos)<input type="number" data-cnf="f1.bono" data-k="${esc(k)}" value="${num(s.bono)}"${can?'':' disabled'}></label>
        <label class="f">Categoría (Master)<select data-cnf="m1.cat" data-k="${esc(k)}"${isMaster()?'':' disabled'}>${cnOpt(CN_SOC,mm.cat,'Elige…')}</select></label>
        <label class="f">Arte (Master)<select data-cnf="m1.arte" data-k="${esc(k)}"${isMaster()?'':' disabled'}>${cnOpt(JUECES.map(j=>j[0]).sort((a,b)=>a.localeCompare(b)),mm.arte,'Elige…')}</select></label></div>${s.atr&&s.tal?rasgoAskHTML(rasgoConsultas(p.f,s.atr,s.tal,'concurso'),s.rs,`data-cnf="f1.rs" data-k="${esc(k)}"`,!can):''}`;
      const listo=s.atr&&s.tal&&mm.cat&&mm.arte;
      h+=listo?(can?`<p class="row" style="margin-top:6px"><button class="btn pri" data-cn="pres1" data-k="${esc(k)}">Presentar</button></p>`:'<p class="note">Listo para presentar.</p>'):`<p class="note">Falta: ${[!s.atr&&'Atributo',!s.tal&&'Talento',!mm.cat&&'Categoría (Master)',!mm.arte&&'Arte (Master)'].filter(Boolean).join(', ')}.</p>`; }
    h+=`</div><div style="text-align:right">${r?`<span class="big">${r.cl}</span>${isMaster()?`<div><button class="btn sm" data-cn="redo1" data-k="${esc(k)}">Repetir</button></div>`:''}`:''}</div></div>`; }
  return h+`</div></div>`; }
function cnFase2HTML(){ let h=`<div class="card"><h2>Coordinación Grupal</h2><p class="note">Cada Entrenador lleva 2 Pokémon al escenario, cada uno con un movimiento, y aplica un Talento propio. Cada Pokémon tira 1d20 + Atributo del movimiento + Talento del Entrenador (+3 de Sincronía si los dos movimientos son de la misma categoría) y resta la Exigencia (${3*rb(CN.rango)}). Cada juez califica con su afinidad por la categoría de cada movimiento; el arte no aplica. Cada Pokémon aporta suma × 0,45 (máximo 25).</p><div class="res">`;
  for(const p of cnActivos()){ const k=p.key, s=cnU(k).f2||{}, can=cnCan(p), r=s.r;
    h+=`<div class="r cnrow">${cnImgs(p,s,!!r)}<div style="min-width:0"><b>${esc(charName(p.f))}</b> <span class="note">${esc(cnQuien(p))} · trae ${num(((cnU(k).f1||{}).r||{}).cl)} de Clamor</span>`;
    if(r){ h+=`<div class="note">${esc(TAL_LABEL(s.tal))} ${sg(r.T)}${r.R?` (incluye${esc(r.R)})`:''}${r.RF?` · ${esc(r.RF)}: falla automáticamente`:''}${r.sinc?' · Sincronía +3':''} · Exigencia −${r.ex}</div>`;
      r.ap.forEach(a=>{ h+=cnSteps([{k:a.d===1?'ko':'ok',t:`${a.n} con ${a.mv} (${a.cat}): d20 [${a.d}] + ${a.ak} ${a.A} + ${r.T}${r.sinc?' + 3':''} = ${a.tir}${a.d===1?' · 1 natural: sin aporte':a.d===20?' · 20 natural: aporte máximo':''} → aporta ${a.cl}`}])+cnNotasHTML(a.notas,a.cat); });
      h+=`<div class="note"><b>Clamor +${r.cl}</b></div>`; }
    else { const selP=n=>`<label class="f">Pokémon ${n}<select data-cnf="f2.p${n}" data-k="${esc(k)}"${can?'':' disabled'}>${cnOpt(p.team.filter(z=>z.id!==s['p'+(3-n)]).map(z=>[z.id,charName(z.f)]),s['p'+n],'Elige…')}</select></label>`;
      const selM=n=>{ const y=p.team.find(z=>z.id===s['p'+n]); return `<label class="f">Movimiento ${n}<select data-cnf="f2.m${n}" data-k="${esc(k)}"${can&&y?'':' disabled'}>${y?cnOpt(cnMovs(y).map(m=>[m[0],`${m[1]} · ${m[14]} · ${ATTR_FULL[short(m[4])]||m[4]}`]),s['m'+n],'Movimiento…'):'<option value="">—</option>'}</select></label>`; };
      h+=`<div class="grid g3" style="margin-top:6px"><div class="cncol">${selP(1)}${selP(2)}</div><div class="cncol">${selM(1)}${selM(2)}</div><div class="cncol"><label class="f">Talento del Entrenador<select data-cnf="f2.tal" data-k="${esc(k)}"${can?'':' disabled'}>${cnOpt(ALL_TAL.map(t=>[t,`${TAL_LABEL(t)} (${sg(talBonus(p.f,t))})`]),s.tal,'Elige…')}</select></label></div></div>${s.tal?rasgoAskHTML(rasgoConsultas(p.f,'',s.tal,'concurso'),s.rs,`data-cnf="f2.rs" data-k="${esc(k)}"`,!can):''}`;
      const cats=[s.m1,s.m2].map(id=>(atkById.get(id)||[])[14]).filter(Boolean); if(cats.length) h+=`<div class="row" style="margin-top:4px"><span class="note">Categoría de la presentación:</span> ${cats.map(socialChip).join(' ')}${cats.length===2&&cats[0]===cats[1]?' <span class="pill">Sincronía +3</span>':''}</div>`;
      const listo=s.p1&&s.p2&&s.m1&&s.m2&&s.tal;
      h+=listo?(can?`<p class="row" style="margin-top:6px"><button class="btn pri" data-cn="pres2" data-k="${esc(k)}">Presentar</button></p>`:'<p class="note">Listo para presentar.</p>'):`<p class="note">${p.team.length<2?'Necesita 2 Pokémon en su equipo.':'Falta elegir los 2 Pokémon, sus movimientos y el Talento.'}</p>`; }
    h+=`</div><div style="text-align:right">${r?`<span class="big">+${r.cl}</span>${isMaster()?`<div><button class="btn sm" data-cn="redo2" data-k="${esc(k)}">Repetir</button></div>`:''}`:''}</div></div>`; }
  return h+`</div></div>`; }
function cnFase3HTML(){ const F=CN.f3; if(!F) return ''; const q=F.q;
  let h=`<div class="card"><h2><span>Presentaciones Paralelas <span class="ronda">${F.fin?'Rondas terminadas':`Ronda ${F.ronda} de ${F.n}`}</span></span><span class="row">${cnFurorBox(cnFuror())}</span></h2>`;
  if(F.fin) return h+`<p class="note">Terminaron las ${F.n} rondas. Pasan al Duelo los 2 con más Clamor.</p></div>`;
  if(q&&num(q.i)>0){ const a=q.acts[num(q.i)-1], p=cnPart(a.k), y=p&&p.team.find(z=>z.id===a.pid); if(y) h+=`<div class="cnstage">${cnImg(y.f,true)}<div><b>${esc(charName(y.f))}</b> <span class="note">de ${esc(cnNombre(a.k))} · en escena</span></div></div>`; }
  h+=`<p class="note">Cada Entrenador presenta 1 Pokémon. En cada ronda todos eligen su movimiento en secreto; cuando están listos, el Master revela las acciones una a una en orden de iniciativa. El movimiento siempre se realiza: se tira 1d100 contra la afinidad del Pokémon con la categoría del movimiento. Si la supera, gana la mitad del Clamor; con 10 o menos, el doble.</p><div class="res">`;
  F.ini.forEach((k,i)=>{ const p=cnPart(k); if(!p) return; const can=cnCan(p), s=cnSel3(k), y=p.team.find(z=>z.id===s.pk), br=num(F.br[k]);
    const done=q&&q.acts.findIndex(a=>a.k===k)<num(q.i);
    h+=`<div class="r cnrow${done?' acted':''}"${p.src==='jug'&&colorDe(p.uid)?` style="border-left:4px solid ${esc(colorDe(p.uid))}"`:''}>${y?cnImg(y.f,false):''}<div style="min-width:0"><b>${i+1}. ${esc(charName(p.f))}</b> <span class="note">${esc(cnQuien(p))}</span> ${y?`<span class="pill sel">${esc(charName(y.f))}${y.f.nat?' · '+esc(y.f.nat):''}</span>`:''}${br?` <span class="pill" title="Brillo">${'★'.repeat(br)}</span>`:''}${cnBar(cnClamor(k),100)}`;
    if(!q){ if(can&&!s.ok){ const loc=CNU.sel[k]||s.mv;
          h+=`<div class="grid g3" style="margin-top:6px">${F.ronda===1||!y?`<label class="f">Pokémon<select data-cnf="f3.pk" data-k="${esc(k)}">${cnOpt(p.team.map(z=>[z.id,charName(z.f)]),s.pk,'Elige…')}</select></label>`:''}
            <label class="f">Movimiento (secreto)<select data-cnf="f3.mv" data-k="${esc(k)}"${y?'':' disabled'}${catSty(loc)}>${y?cnMovOpt(y,loc):'<option value="">—</option>'}</select></label></div>
            ${loc&&y?(cnFxHTML(loc)||`<div class="note">${esc(cefDe(loc)[0])}: ${esc(cefDe(loc)[4])}</div>`):''}<p class="row" style="margin-top:6px"><button class="btn pri" data-cn="pick3" data-k="${esc(k)}"${y&&loc?'':' disabled'}>Escoger</button></p>`; }
      else h+=`<div class="note">${s.ok?`✔ El entrenador ${esc(charName(p.f))} ha escogido su movimiento.`:'Aún no escoge su movimiento.'}${s.ok&&can?` <button class="btn sm" data-cn="unpick3" data-k="${esc(k)}">Cambiar</button>`:''}</div>`; }
    h+=`</div><div style="text-align:right"><span class="big">${cnClamor(k)}</span></div></div>`; });
  h+=`</div>`;
  const fuera=CN.parts.filter(k=>!CN.out[k]&&!F.ini.includes(k)); if(fuera.length) h+=`<p class="note">${fuera.map(k=>`${esc(cnNombre(k))} ${cnFl(F,k).fin?'ya dio su Gran Final y no vuelve a actuar':'descansa esta ronda (Golpe de Escena)'}`).join(' · ')}.</p>`;
  if(q){ const i=num(q.i); h+=`<h3 style="margin-top:12px">Acciones de la ronda ${F.ronda}</h3>`;
    q.acts.slice(0,i).forEach((a,n)=>{ h+=`<div class="fx-box" style="margin-top:8px"><b>${n+1}. ${esc(cnNombre(a.k))}</b>${cnSteps(a.L)}</div>`; });
    if(!i) h+=`<p class="note">Todos eligieron. ${isMaster()?'Revela la primera acción.':'El Master revelará las acciones una a una.'}</p>`;
    if(isMaster()) h+=`<p class="row" style="margin-top:8px">${i<q.acts.length?`<button class="btn pri" data-cn="sig3">${i?'Siguiente':'Revelar la primera acción'} (${i}/${q.acts.length})</button>`:`<button class="btn pri" data-cn="close3">${F.ronda>=F.n?'Cerrar la última ronda':'Cerrar la ronda y pasar a la '+(F.ronda+1)}</button>`}</p>`; }
  else if(isMaster()){ const falta=F.ini.filter(k=>!cnSel3(k).ok).length; h+=`<p class="row" style="margin-top:8px"><button class="btn pri" data-cn="resolve3"${falta||!F.ini.length?' disabled':''}>Resolver la ronda</button>${falta?`<span class="note">Falta${falta===1?'':'n'} ${falta} por escoger.</span>`:''}</p>`; }
  return h+`</div>`; }
function cnFase4HTML(){ const F=CN.f4; if(!F) return ''; const ron=num(CB.ronda);
  let h=`<div class="card"><h2><span>Duelo de Gala <span class="ronda">Ronda ${Math.min(ron,F.n)} de ${F.n}</span></span><span class="row">${cnFurorBox(num(F.fu))}</span></h2>`;
  if(F.fin.length<2) return h+`<p class="note">No hay 2 finalistas.</p></div>`;
  h+=`<p class="note">${F.armado?'El Duelo se juega en la pestaña <b>Combate</b> con las reglas de siempre. Además, cada movimiento aplica su Efecto Concurso y baja el Clamor del rival, aunque falle. Un KO o llegar a 0 de Clamor termina el Duelo; si no, termina al cerrar la ronda '+F.n+'. El Master lo cierra con «Terminar combate» en la pestaña Combate, y ahí se calculan los bonos.':'Cada finalista elige al Pokémon que llevará al Duelo. Cuando los dos hayan escogido, empieza solo un combate nuevo con ellos en la pestaña <b>Combate</b>.'}</p><div class="res">`;
  F.fin.forEach(k=>{ const p=cnPart(k); if(!p) return; const la=cnLado(k), s=F.st[k]||{}, e=cnSel4(k), can=cnCan(p), y=p.team.find(z=>z.id===e.pk), loc=CNU.sel['4'+k]||e.pk;
    h+=`<div class="r cnrow"${p.src==='jug'&&colorDe(p.uid)?` style="border-left:4px solid ${esc(colorDe(p.uid))}"`:''}>${cnImg(p.f,false)}${e.ok&&y?cnImg(y.f,false):''}<div style="min-width:0"><b>${esc(charName(p.f))}</b> <span class="note">${esc(cnQuien(p))}</span>${e.ok&&y?` <span class="pill sel">${esc(charName(y.f))}</span>`:''}${num(s.br)?` <span class="pill" title="Brillo">${'★'.repeat(num(s.br))}</span>`:''}${cnBar(num(F.cl[k]),50)}
      ${F.armado||F.res?`<div class="note">${la.n?`En combate: Vida ${pct(la.frac)}${la.ko?' · debilitado':''}`:F.res?'':'Fuera del combate.'}</div>`
        :e.ok?`<div class="note">✔ ${esc(charName(p.f))} ha escogido a su Pokémon.${can?` <button class="btn sm" data-cn="unpick4" data-k="${esc(k)}">Cambiar</button>`:''}</div>`
        :can?`<div class="grid g3" style="margin-top:6px"><label class="f">Pokémon para el Duelo<select data-cnf="f4.pk" data-k="${esc(k)}">${cnOpt(p.team.map(z=>[z.id,charName(z.f)]),loc,'Elige…')}</select></label></div><p class="row" style="margin-top:6px"><button class="btn pri" data-cn="pick4" data-k="${esc(k)}"${loc?'':' disabled'}>Escoger</button></p>`
        :'<div class="note">Aún no escoge a su Pokémon.</div>'}</div><div style="text-align:right"><span class="big">${num(F.cl[k])}</span></div></div>`; });
  h+=`</div>`;
  if(!F.armado&&!F.res&&F.fin.every(k=>cnSel4(k).ok)&&!isMaster()) h+=`<p class="note">Los dos escogieron: el combate empieza cuando el Master tenga la app abierta.</p>`;
  if((F.log||[]).length) h+=`<details class="rlog" open><summary>Efectos de Concurso</summary><div class="steps-res">${[...F.log].reverse().map(e=>`<div>${fotoDeKey(e.k)?`<img class="cn-foto" src="${esc(fotoDeKey(e.k))}" alt="">`:''}<b>R${e.r} · ${esc(e.q)}</b>${e.l.map(x=>`<div>${esc(x)}</div>`).join('')}</div>`).join('')}</div></details>`;
  if(F.res){ const R=F.res; h+=`<div class="fx-box" style="margin-top:10px"><b>Resultado: ${esc(CN_RES[R.tipo])}</b>${cnSteps(R.lines.map(t=>({k:'',t})))}<div class="row" style="margin-top:6px">${F.fin.map(k=>`<span class="pill">${esc(cnNombre(k))}: ${num(F.cl[k])} ${sg(R.bon[k])} = <b>${R.tot[k]}</b></span>`).join('')}</div><p style="margin:8px 0 0"><b>${R.gan?'🎀 Gana el Concurso: '+esc(cnNombre(R.gan)):'Empate total: lo decide el Master'}</b></p></div>`; }
  return h+`</div>`; }
function concursoHTML(){ let h=cnCabeza(); const f=CN.fase;
  if(f===1) h+=cnFase1HTML(); else if(f===2) h+=cnFase2HTML(); else if(f===3) return h+cnTablaHTML()+cnFase3HTML()+cnJuecesHTML(); else if(f===4) h+=cnFase4HTML();
  return h+cnTablaHTML()+cnJuecesHTML(); }
/* Aviso en Combate mientras se juega el Duelo */
function cnDueloAviso(){ const F=CN.f4; if(CN.fase!==4||!F||F.fin.length<2) return ''; return `<div class="fx-box cnaviso" style="margin-bottom:8px"><div class="row" style="justify-content:space-between"><span><b>Duelo de Gala</b> · <span class="ronda">Ronda ${num(CB.ronda)} de ${F.n} (máximo)</span></span>${cnFurorBox(num(F.fu))}</div><div class="row" style="margin-top:4px">${F.fin.map(k=>`<span class="pill">${esc(cnNombre(k))}: Clamor <b>${num(F.cl[k])}</b></span>`).join('')}${F.res&&F.res.gan?`<span class="pill">Gana ${esc(cnNombre(F.res.gan))}</span>`:''}</div></div>`; }
function cnClick(b){ const a=b.dataset.cn, k=b.dataset.k||'';
  if(a==='no'){ CNU.conf=''; }
  else if(a==='end'||a==='next'){ CNU.conf=a; }
  else if(a==='endYes'&&isMaster()){ CN.u={}; CNU.conf=''; CNU.sel={}; CNU.res=''; cnWrite(CN0(),true); render(); return; }
  else if(a==='nextYes'){ cnAvanzar(); return; }
  else if(a==='sortear'&&isMaster()){ cnWrite({jz:cnSortear(),jv:{}}); }
  else if(a==='jvopen'&&isMaster()){ CNU.vopen=!CNU.vopen; }
  else if(a==='jv'&&isMaster()){ const [n,it,...r]=k.split(':'), u=r.join(':'), key=`${n}:${it}`; let l=[...(CN.jv[key]||[])];
    if(u==='*') l=l.includes('*')?[]:['*']; else l=l.includes(u)?l.filter(z=>z!==u):[...l,u]; cnWrite({jv:{...CN.jv,[key]:l}}); }
  else if(a==='jvall'&&isMaster()){ const [n,on]=k.split(':'); const jv={...CN.jv}; CN_JITEMS.forEach(it=>{ jv[`${n}:${it}`]=on==='1'?['*']:[]; }); cnWrite({jv}); }
  else if(a==='resnap'&&isMaster()){ const snaps={}; CN.parts.forEach(z=>{ const [src,,id]=z.split('|'); if(src==='master'&&S.master[id]) snaps[z]=cnSnapDe({src,uid:null,id}); }); cnWrite({snaps}); }
  else if(a==='elim'&&isMaster()){ const out={...CN.out}; if(out[k]) delete out[k]; else out[k]=true; cnWrite({out}); }
  else if(a==='pres1'){ cnPresentar1(k); return; }
  else if(a==='pres2'){ cnPresentar2(k); return; }
  else if(a==='redo1'&&isMaster()){ cnWriteU(k,{f1:{r:null}}); }
  else if(a==='redo2'&&isMaster()){ cnWriteU(k,{f2:{r:null}}); }
  else if(a==='pick3'){ const p=cnPart(k), s=cnSel3(k), mv=CNU.sel[k]||s.mv; if(cnCan(p)&&s.pk&&mv&&CN.f3&&!CN.f3.q){ cnWriteU(k,{f3:{mv,ok:true,rd:num(CN.f3.ronda)}}); delete CNU.sel[k]; } }
  else if(a==='unpick3'){ if(cnCan(cnPart(k))&&CN.f3&&!CN.f3.q){ CNU.sel[k]=cnSel3(k).mv; cnWriteU(k,{f3:{ok:false}}); } }
  else if(a==='resolve3'){ cnResolver3(); return; }
  else if(a==='sig3'&&isMaster()&&CN.f3&&CN.f3.q){ const F=structuredClone(CN.f3); F.q.i=Math.min(F.q.acts.length,num(F.q.i)+1); cnWrite({f3:F}); }
  else if(a==='close3'){ cnCerrar3(); return; }
  else if(a==='pick4'){ const p=cnPart(k), pk=CNU.sel['4'+k]||cnSel4(k).pk; if(cnCan(p)&&pk&&CN.f4&&!CN.f4.armado){ cnWriteU(k,{f4:{pk,ok:true}}); delete CNU.sel['4'+k]; cnArmarDuelo(); } }
  else if(a==='unpick4'){ if(cnCan(cnPart(k))&&CN.f4&&!CN.f4.armado) cnWriteU(k,{f4:{ok:false}}); }
  renderSheet(); }
function cnChange(el){ const f=el.dataset.cnf, k=el.dataset.k||'', v=el.value; const p=k?cnPart(k):null;
  if(f==='cat'&&isMaster()){ cnWrite({cat:v,jz:[],jv:{}}); }
  else if(f==='ini'&&isMaster()){ cnWrite({ini:Number(v)||1}); }
  else if(f==='jz'&&isMaster()){ if(!v) return; const n=Number(el.dataset.k), jz=[...CN.jz]; jz[n]=Number(v); const jv={...CN.jv}; CN_JITEMS.forEach(it=>{ delete jv[`${n}:${it}`]; }); cnWrite({jz,jv}); }
  else if(f==='rango'&&isMaster()){ cnWrite({rango:v}); }
  else if(f.startsWith('m1.')&&isMaster()){ cnWrite({m1:{...CN.m1,[k]:{...(CN.m1[k]||{}),[f.slice(3)]:v}}}); }
  else if((f==='f1.rs'||f==='f2.rs')&&cnCan(p)){ cnWriteU(k,{[f.slice(0,2)]:{rs:{[el.dataset.rid]:el.checked}}}); return; }
  else if(f.startsWith('f1.')&&cnCan(p)){ const c=f.slice(3); cnWriteU(k,{f1:{[c]:c==='bono'?num(v):v}}); if(c==='bono') return; }
  else if(f.startsWith('f2.')&&cnCan(p)){ const c=f.slice(3); cnWriteU(k,{f2:{[c]:v,...(c==='p1'?{m1:''}:c==='p2'?{m2:''}:{})}}); }
  else if(f==='f3.pk'&&cnCan(p)){ delete CNU.sel[k]; cnWriteU(k,{f3:{pk:v,mv:'',ok:false}}); }
  else if(f==='f3.mv'&&cnCan(p)){ CNU.sel[k]=v; }
  else if(f==='f4.pk'&&cnCan(p)){ CNU.sel['4'+k]=v; }
  renderSheet(); }

function render(){
  /* Con una nota abierta, una actualización remota (latido, otro jugador) no debe devolver la página al inicio mientras se lee */
  const y=window.scrollY, keep=!!(S.open&&S.open.src!=='hist');
  document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===S.view)));
  $('#tabMaster').hidden=!isMaster();
  if(S.view==='master'&&!isMaster()) S.view='mis';
  renderList(); renderSheet(); renderRP(); cobrarBayas();
  if(keep&&window.scrollY!==y) window.scrollTo(0,y);
}
$('#tabs').addEventListener('click',e=>{const b=e.target.closest('button'); if(!b) return; S.view=b.dataset.v; S.open=null; S.cur=null; RP=null; try{localStorage.setItem('pkrpg.view',S.view)}catch(_){} render();});
document.addEventListener('change',e=>{
  if(e.target.dataset.dexall1){ setVis([e.target.dataset.dexall1],e.target.checked); return; }
  if(e.target.dataset.dexj){ setVis([e.target.dataset.id],e.target.checked,e.target.dataset.dexj); return; }
  if(e.target.id==='dexFor'){ T.dfor=e.target.value; return; }
  if(e.target.dataset.cbf){ cbChange(e.target); return; }
  if(e.target.dataset.cnf){ cnChange(e.target); return; }
  if('cmdt' in e.target.dataset){ CBU.cmdT=e.target.value; return; }
  if('cmdobj' in e.target.dataset){ CBU.objI=num(e.target.value); renderSheet(); return; }
  if('cmdobjt' in e.target.dataset){ CBU.objT=e.target.value; return; }
  if(e.target.dataset.cmdr!==undefined&&e.target.dataset.rid){ ((CBU.cmdR ||= {})[e.target.dataset.cmdr] ||= {})[e.target.dataset.rid]=e.target.checked; return; }
  if(e.target.dataset.cmda){ (CBU.cmdA ||= {})[e.target.dataset.cmda]=e.target.value; renderSheet(); return; }
  if(e.target.dataset.rs&&CBU.rs){ CBU.rs[e.target.dataset.rs]=e.target.value; CBU.rs.msg=''; return; }
  if(e.target.dataset.cbeq){ const k=e.target.dataset.cbeq; const c=combatant(k); if(c&&canGlove(c)){ const n=num(e.target.value); cbWrite({eq:{[k]:n||null}}); } renderSheet(); return; }
  if(e.target.dataset.cond&&isMaster()){ const cls=e.target.dataset.cond, n=e.target.value; setCond(cls,n,n?condDur(n):undefined,''); logRoll('Condición',n?`El Master define ${COND_CLS[cls].toLowerCase()}: ${n} (${condDur(n)} rondas).`:`El Master quita ${COND_CLS[cls].toLowerCase()==='clima'?'el clima':COND_CLS[cls].toLowerCase()==='campo'?'el campo':'el entorno'}.`,null); renderSheet(); return; }
  if(e.target.dataset.condr&&isMaster()){ const cls=e.target.dataset.condr; const c=(CB.cond||{})[cls]; if(c) cbWrite({cond:{[cls]:{...c,r:clamp(num(e.target.value),1,20)}}}); renderSheet(); return; }
  if(e.target.dataset.condby&&isMaster()){ const cls=e.target.dataset.condby; const c=(CB.cond||{})[cls]; if(c) cbWrite({cond:{[cls]:{...c,by:e.target.value}}}); renderSheet(); return; }
  if(e.target.dataset.clf){ clChange(e.target); return; }
  if(e.target.dataset.cbt){ const k=e.target.dataset.cbt; if(e.target.type==='radio') CBU.targets=[k]; else CBU.targets=e.target.checked?[...new Set([...CBU.targets,k])]:CBU.targets.filter(x=>x!==k); renderSheet(); return; }
  if(e.target.dataset.bfl){ const k=e.target.dataset.bfl; T.bfl[k]=e.target.value; if(k==='e') T.bfl.g=''; renderSheet(); return; }
  if(e.target.dataset.kit||e.target.dataset.kiti){ kitField(e.target); return; }
  if(e.target.dataset.kitto!==undefined){ const k=e.target.dataset.kitto; e.target.checked?T.kitTo.add(k):T.kitTo.delete(k); renderSheet(); return; }
  if(e.target.closest('#sheet') && e.target.dataset.f) onField(e);
  if(e.target.id==='alias'&&S.canWrite){ const a=e.target.value.trim()||'Jugador'; const dd={...(S.allPlayers[S.uid]||{creado:new Date().toISOString()}),alias:a}; S.allPlayers[S.uid]=dd; aplicarMiembros(); queueSave(`jug/${S.uid}`,dd); renderWho(); }
  if(e.target.id==='colorIn'&&S.canWrite){ guardarPerfil({color:e.target.value}); render(); }
  if(e.target.id==='temaSel'){ const v=e.target.value; try{ localStorage.setItem('pkrpg.tema',v); }catch(_){} if(S.canWrite) guardarPerfil({tema:v}); aplicarTema(); }
  if(e.target.id==='fotoIn'&&S.canWrite){ subirFoto(e.target.files&&e.target.files[0]); }
  if(e.target.id==='mesaSel'){ const v=num(e.target.value); if(v&&v!==MESA) cambiarMesa(v); }
  if(e.target.id==='mesaNom'&&S.owner){ const n=e.target.value.trim()||`RPG ${MESA}`; S.mesasDoc ||= {lista:[],miembros:{}}; S.mesasDoc.lista=mesaLista().map(x=>num(x.id)===MESA?{...x,nombre:n}:x); saveMesas(); }
  if(e.target.id==='buyWho'){ T.pbuyK=e.target.value; renderSheet(); }
  if(e.target.id==='buyN'){ T.pbuyN=Math.max(1,num(e.target.value)||1); renderSheet(); }
  if(e.target.id==='copyMesa'){ const v=num(e.target.value); e.target.value=''; if(v) copiarAMesa(v); }
  if(e.target.dataset&&e.target.dataset.mrole&&S.owner){ const u=e.target.dataset.mrole, v=e.target.value; S.mesasDoc ||= {lista:[],miembros:{}}; S.mesasDoc.miembros ||= {};
    let mm=miembrosDe(MESA); if(mm===null){ mm={}; Object.keys(S.allPlayers).forEach(k=>mm[k]=S.masters.includes(k)?'master':'jug'); } mm={...mm}; if(v) mm[u]=v; else delete mm[u]; S.mesasDoc.miembros[MESA]=mm;
    const ms=S.masters.filter(k=>k!==u); if(v==='master') ms.push(u); S.masters=ms; saveMasters(); saveMesas(); }});
document.addEventListener('toggle',e=>{ const k=e.target.dataset&&e.target.dataset.fold; if(k===undefined) return; S.folders[k]=e.target.open; try{localStorage.setItem('pkrpg.folders',JSON.stringify(S.folders))}catch(_){} },true);
document.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-dsel]')){ e.preventDefault(); e.target.click(); }});
document.addEventListener('click',async e=>{
  const gv=e.target.closest('[data-glove]'); if(gv){ toggleGlove(gv.dataset.glove); return; }
  const mt=e.target.closest('[data-mesa]'); if(mt){ toggleMesa(mt.dataset.mesa); return; }
  const rbn=e.target.closest('[data-ribbon]'); if(rbn){ cnToggle(rbn.dataset.ribbon); return; }
  const cnb=e.target.closest('[data-cn]'); if(cnb){ cnClick(cnb); return; }
  const vo=e.target.closest('[data-vopen]'); if(vo&&isMaster()){ const k=vo.dataset.vopen; T.vopen[k]=!T.vopen[k];
    /* la primera vez se activa el bloqueo con todo visible: los jugadores no notan nada hasta que el Master oculta algo */
    if(T.vopen[k]&&k!=='dex'&&!vistaOn(k)){ S.vistas[k].on=true; VSET[k]=new Set(k==='mov'?D.atk.map(a=>a[0]):k==='hab'?D.hab.map(h=>h[0]):(D.pre||[]).map(r=>r[3])); saveVistas(); return; }
    renderSheet(); return; }
  const vs=e.target.closest('[data-vista]'); if(vs&&isMaster()){ const k=vs.dataset.vista; S.vistas[k].on=!S.vistas[k].on; saveVistas(); return; }
  const ve=e.target.closest('[data-vista-evento]'); if(ve&&isMaster()){ const k=ve.dataset.vistaEvento; S.vistas[k].evento=!S.vistas[k].evento; saveVistas(); return; }
  const vb=e.target.closest('[data-vistabulk]'); if(vb&&isMaster()){ const [k,v]=vb.dataset.vistabulk.split('|'); for(const id of VLAST[k]) v==='1'?VSET[k].add(id):VSET[k].delete(id); saveVistas(); return; }
  const va=e.target.closest('[data-vistaall]'); if(va&&isMaster()){ const [k,v]=va.dataset.vistaall.split('|'); const all=k==='mov'?D.atk.map(a=>a[0]):k==='hab'?D.hab.map(h=>h[0]):(D.pre||[]).map(r=>r[3]); VSET[k]=v==='1'?new Set(all):new Set(); saveVistas(); return; }
  const pb=e.target.closest('[data-prebuy]'); if(pb){ const id=pb.dataset.prebuy; T.pbuy=T.pbuy===id?'':id; T.pbuyN=1; renderSheet(); return; }
  const mo=e.target.closest('[data-movopen]'); if(mo){ const id=mo.dataset.movopen; T.mopen=T.mopen===id?'':id; renderSheet(); return; }
  const pe=e.target.closest('[data-preopen]'); if(pe){ const id=pe.dataset.preopen; T.popen=T.popen===id?'':id; renderSheet(); return; }
  const vi=e.target.closest('[data-vistaid]'); if(vi&&isMaster()){ const i=vi.dataset.vistaid.indexOf('|'); const k=vi.dataset.vistaid.slice(0,i), id=vi.dataset.vistaid.slice(i+1); VSET[k].has(id)?VSET[k].delete(id):VSET[k].add(id); saveVistas(); return; }
  const lk=e.target.closest('[data-lock]'); if(lk){ const x=refByKey(lk.dataset.lock); if(x) setLock(x,!isLocked(x.f)); renderSheet(); return; }
  const la=e.target.closest('[data-lockall]'); if(la){ const on=la.dataset.v==='1'; poolOf('jug',la.dataset.lockall).forEach(x=>setLock(x,on)); renderSheet(); return; }
  const nt=e.target.closest('[data-notes]'); if(nt){ toggleNotes(nt.dataset.notes); return; }
  const no=e.target.closest('[data-nord]'); if(no){ const i=no.dataset.nord.lastIndexOf('|'); setNord(no.dataset.nord.slice(0,i),no.dataset.nord.slice(i+1)); return; }
  const tg=e.target.closest('[data-team]'); if(tg){ toggleTeam(tg.dataset.team); return; }
  const cb=e.target.closest('[data-cb]'); if(cb){ cbClick(cb); return; }
  const dpp=e.target.closest('[data-dexpop]'); if(dpp){ e.stopPropagation(); T.dpop=T.dpop===dpp.dataset.dexpop?'':dpp.dataset.dexpop; renderSheet(); return; }
  if(e.target.closest('.dexpop')){ e.stopPropagation(); return; }
  const da=e.target.closest('[data-dexall]'); if(da){ setVis(dexFiltered().map(r=>r[0]),da.dataset.dexall==='1',T.dfor||''); return; }
  const dsl=e.target.closest('[data-dsel]'); if(dsl){ T.dsel=dsl.dataset.dsel; renderSheet(); if(T.dsel) window.scrollTo({top:0}); return; }
  const dp=e.target.closest('[data-dpage]'); if(dp){ T.dpage+=num(dp.dataset.dpage); renderSheet(); return; }
  const o=e.target.closest('[data-open]'); if(o){ const [src,uid,id]=o.dataset.open.split('|'); RP=null; if(S.view==='combate') S.view=src==='master'?'master':'mesa'; openRef({src,uid:uid||null,id}); return; }
  const gl=e.target.closest('[data-glos]'); if(gl){ GLOS_OPEN=gl.dataset.glos; renderList(); renderSheet(); window.scrollTo({top:0}); return; }
  const gs=e.target.closest('details.glos>summary'); if(gs){ e.preventDefault(); const id=gs.parentElement.id.slice(2); GLOS_OPEN=GLOS_OPEN===id?'':id; renderList(); renderSheet(); return; }
  if(e.target.closest('[data-hist]')){ S.open={src:'hist'}; S.cur=null; render(); return; }
  const t=e.target.closest('[data-tool]'); if(t){ S.tool=t.dataset.tool; try{localStorage.setItem('pkrpg.tool',S.tool)}catch(_){} render(); return; }
  const ra=e.target.closest('[data-rollattr]'); if(ra){ openRP({kind:'attr',attr:ra.dataset.rollattr,tal:'',x:0}); return; }
  const rt=e.target.closest('[data-rolltal]'); if(rt){ openRP({kind:'tal',attr:'DES',tal:rt.dataset.rolltal,x:0}); return; }
  const rm2=e.target.closest('[data-rollmv]'); if(rm2){ openRP({kind:'move',i:num(rm2.dataset.rollmv)}); return; }
  const rm=e.target.closest('[data-rmmaster]'); if(rm){ S.masters=S.masters.filter(u=>u!==rm.dataset.rmmaster); saveMasters(); return; }
  const bs=e.target.closest('[data-bsort]'); if(bs){ const st=T.bsort, c=bs.dataset.bsort; if(String(st.col)!==c){ st.col=c; st.dir=1; } else st.dir=st.dir===1?-1:st.dir===-1?0:1; renderSheet(); return; }
  const a=e.target.closest('[data-act]'); if(!a) return; const act=a.dataset.act;
  if(act.startsWith('kit')&&kitAct(act,a)) return;
  if(a.closest('summary')) e.preventDefault();
  const folder=a.dataset.folder||'';
  if(act==='newE') createDoc('jug',newTrainer());
  else if(act==='newP') createDoc('jug',newPokemon());
  else if(act==='editores') openEditores();
  else if(act==='avisar') openAvisar();
  else if(act==='newNota') createDoc('nota',{vis:'priv',titulo:'Nueva nota',fecha:new Date().toISOString().slice(0,10),texto:'',creado:new Date().toISOString()});
  else if(act==='newBit') createDoc('bit',{autor:S.uid,vis:'masters',titulo:'Sesión',clase:'Sesión',fecha:new Date().toISOString().slice(0,10),texto:'',creado:new Date().toISOString()});
  else if(act==='newNpc') createDoc('master',newTrainer({nombre:'Nuevo NPC',cat:'npc',carpeta:folder}));
  else if(act==='newFolderNpc'){ const n=$('#newFolder').value.trim(); if(!n){ $('#newFolder').focus(); return; } createDoc('master',newTrainer({nombre:'Nuevo NPC',cat:'npc',carpeta:n})); }
  else if(act==='newWild') createDoc('master',newPokemon({cat:'salvaje',nat:pick(D.nat)[0],carpeta:folder}));
  else if(act==='addTeam'){ const team=teamOf(S.open).filter(p=>p.f.lugar!=='caja'); createDoc(S.open.src,newPokemon(Object.assign({entrenador:S.open.id,lugar:team.length>=6?'caja':''},S.open.src==='master'?{cat:'npc'}:{}))); }
  else if(act==='genSave'&&T.gen?.f){ const f=structuredClone(T.gen.f); T.gSave=false; T.gDest=''; if(a.dataset.to==='salvaje'){ f.cat='salvaje'; f.carpeta=''; S.view='master'; createDoc('master',f);} else { S.view='mis'; createDoc('jug',f);} }
  else if(act==='gOpen'&&T.gen?.f){ T.gSave=!T.gSave; T.gDest=''; renderSheet(); }
  else if(act==='gDest'&&T.gen?.f){ T.gDest=a.dataset.to; renderSheet(); }
  else if(act==='genAsig') genAsignar();
  else if(act==='geSave'&&T.genE?.f){ const f=structuredClone(T.genE.f); const to=a.dataset.to;
    if(to==='master'){ f.cat='npc'; f.carpeta=''; S.view='master'; createDoc('master',f); }
    else if(to==='jug'){ createForUser('jug',document.getElementById('ge-jug')?.value,f); }
    else { S.view='mis'; createDoc('jug',f); } }
  else if(act==='dexEvento'&&isMaster()&&S.canWrite){ S.evento=!S.evento; saveVis(); }
  else if(act==='rmImg'&&S.cur){ S.cur.img=''; delete S.cur.imgMini; commit(true); }
  else if(act==='gen'&&S.cur&&!S.ro){ const g=S.cur.genero||'M'; S.cur.genero=S.cur.tipo==='P'?(g==='M'?'F':g==='F'?'N':'M'):(g==='F'?'M':'F'); commit(true); }
  else if(act==='evolve'&&S.cur&&!S.ro){ if(!isLocked(S.cur)) evoAbrir(S.cur); }
  else if(act==='formas'&&S.cur&&!S.ro){ S.formOpen=!S.formOpen; renderSheet(); }
  else if(act==='setForma'&&S.cur&&!S.ro){ const f=S.cur, dx=dexById.get(f.especie); let id=a.dataset.id;
    if(id==='__nucleo'){ const ns=formasDe(dx).filter(r=>/N[uú]cleo/i.test(r[2])); if(!ns.length) return; id=pick(ns)[0]; }
    const nx=dexById.get(id); if(!nx) return; f.especie=id; S.formOpen=false; commit(true);
    logRoll(charName(f),`${f.habilidad}: cambia a ${nx[2]||nx[1]}`,null); }
  else if(act==='addMer'&&S.cur&&!S.ro){ const m=[...(S.cur.meritos||[])]; while(m.length<N_MER) m.push(''); m.push('','',''); S.cur.meritos=m; commit(true); }
  else if(act==='rmMer'&&S.cur&&!S.ro){ const m=[...(S.cur.meritos||[])]; if(m.length>N_MER&&m.slice(-3).every(x=>!x)) m.splice(-3,3); S.cur.meritos=m; commit(true); }
  else if(act==='addMove'&&S.cur&&!S.ro){ const mv=[...(S.cur.moves||[])]; while(mv.length<6) mv.push(''); mv.push(''); S.cur.moves=mv; commit(true); }
  else if(act==='rmMove'&&S.cur&&!S.ro){ S.cur.moves.splice(num(a.dataset.i),1); commit(true); }
  else if(act==='addEst'&&S.cur&&!S.ro&&!lockJug(S.cur)){ S.cur.estuche=[...(S.cur.estuche||[]),{c:'MT',n:0,m:''}]; commit(true); }
  else if(act==='rmEst'&&S.cur&&!S.ro&&!lockJug(S.cur)){ S.cur.estuche.splice(num(a.dataset.i),1); commit(true); }
  else if(act==='estDet'&&S.cur){ estDetModal(num(a.dataset.i)); }
  else if(act==='estEns'&&S.cur&&!S.ro){ estEnsModal(num(a.dataset.i)); }
  else if(act==='estUso'&&S.cur&&!S.ro){ estUsoModal(num(a.dataset.i)); }
  else if(act==='restore'&&S.cur&&!S.ro){ const c=$('#restoreConfirm'); if(c) c.innerHTML='<button class="btn sm pri" data-act="restoreYes">Sí, restaurar</button> <button class="btn sm" data-act="restoreNo">Cancelar</button>'; }
  else if(act==='restoreNo'){ const c=$('#restoreConfirm'); if(c) c.innerHTML=''; }
  else if(act==='restoreYes'&&S.cur&&!S.ro){ restoreAll(S.cur); commit(true); logRoll(charName(S.cur),'Restaurar Todo: daño, intentos, IC, bonos, estados y repeticiones a 0',null); }
  else if(act==='evade'&&S.cur&&!S.ro){ const L=CB.last; const ev=doEvade(S.open,S.cur,a.dataset.k,L?{d100:L.d100,mv:L.mv,by:L.by,rf:L.rf||''}:null); if(ev.crit){ const k=refKey(S.open); if(inCombat(k)) ev.txt+=' · '+esquivaCritica(k); } renderSheet(); openRP({kind:'res',title:a.dataset.k==='esq'?'Esquiva':'Temple',res:{v:ev.r,cls:ev.ok?'ok':'ko',html:esc(ev.txt)}}); }
  else if(act==='addItem'&&S.cur&&!S.ro&&!lockJug(S.cur)){ (S.cur.mochila ||= []).push({obj:'',eq:'',cant:1,peso:0,precio:0,efecto:''}); commit(true); }
  else if(act==='mochUso'&&S.cur&&!S.ro){ const i=num(a.dataset.i), on=!(S.cur.mochila[i]||{}).uso; (S.cur.mochila||[]).forEach((it,j)=>{ if(j===i&&on) it.uso=true; else delete it.uso; }); commit(true); }
  else if(act==='mochDet'){ const i=num(a.dataset.i); T.mdet=T.mdet===i?null:i; renderSheet(); }
  else if(act==='eqPan'){ const i=num(a.dataset.i); T.eqI=T.eqI===i?null:i; T.useI=null; renderSheet(); }
  else if(act==='eqTog'&&S.cur&&!S.ro){ const i=num(a.dataset.i), id=a.dataset.h, it=(S.cur.mochila||[])[i]; if(!it) return;
    if(eqHas(it,id)) eqQuita(it,id); else { const av=equipar(S.cur,eqPort(S.open,S.cur),i,id); if(av===null){ showBanner(`No quedan unidades libres de ${it.obj}. Quítaselo primero a alguien.`); return; } if(av) showBanner(av); }
    commit(true); }
  else if(act==='eqOpen'&&S.cur&&!S.ro){ T.eqP=T.eqP===S.open.id?null:S.open.id; fillComputed(); }
  else if(act==='eqPick'&&S.cur&&!S.ro){ const tr=trainerOf(S.cur); if(!tr) return; const yo=S.cur.tipo==='E', id=yo?'E':S.open.id, i=num(a.dataset.i), tf=yo?S.cur:structuredClone(tr.f); T.eqP=null;
    if(i<0) (tf.mochila||[]).forEach(x=>eqQuita(x,id));
    else { const x=(tf.mochila||[])[i], av=x&&x.obj===a.dataset.n?equipar(tf,eqPort(tr.ref,tf),i,id,a.dataset.de):null; if(av===null){ showBanner('La Mochila cambió. Elige de nuevo.'); fillComputed(); return; } if(av) showBanner(av); }
    if(yo) commit(true); else { saveFicha(tr.ref,tf); renderSheet(); } }
  else if(act==='rmItem'&&S.cur&&!S.ro){ T.eqI=T.useI=T.mdet=null; S.cur.mochila.splice(num(a.dataset.i),1); commit(true); }
  else if(act==='rmRoll'){ delRoll(a.dataset.u,num(a.dataset.ts)); }
  else if(act==='clearRolls'){ const c=$('#clrConfirm'); if(c) c.innerHTML='<button class="btn sm danger" data-act="clearYes">Sí, vaciar</button> <button class="btn sm" data-act="clearNo">Cancelar</button>'; }
  else if(act==='clearNo'){ const c=$('#clrConfirm'); if(c) c.innerHTML=''; }
  else if(act==='clearYes'){ clearRolls(); }
  else if(act==='mover'){ abrirMover(); }
  else if(act==='copyOpen'){ const c=$('#copyConfirm'); if(!c) return; const ms=misMesas().filter(x=>num(x.id)===MESA||S.open.src!=='master'||S.owner);
    c.innerHTML=`<select id="copyMesaSel" class="btn" aria-label="Campaña de destino">${ms.map(x=>`<option value="${num(x.id)}"${num(x.id)===MESA?' selected':''}>${esc(x.nombre)}${num(x.id)===MESA?' (esta mesa)':''}</option>`).join('')}</select><button class="btn pri" data-act="copyYes">Confirmar</button><button class="btn" data-act="copyNo">Cancelar</button>`; }
  else if(act==='buyYes'){ comprar(a.dataset.id); }
  else if(act==='openPack'&&S.cur&&!S.ro){ abrirPack(S.cur,num(a.dataset.i),1); commit(true); }
  else if(act==='ballOpen'&&S.cur&&!S.ro) ballModal(num(a.dataset.i));
  else if(act==='useOpen'){ const i=num(a.dataset.i); T.useI=T.useI===i?null:i; T.eqI=null; T.useM=''; renderSheet(); }
  else if(act==='useT'){ T.useT=a.dataset.t; T.useM=''; renderSheet(); }
  else if(act==='useNo'){ T.useI=null; renderSheet(); }
  else if(act==='useYes'){ const mvSel=$('#useM'); usarObjeto(num(a.dataset.i),T.useT,mvSel?mvSel.value:''); }
  else if(act==='buyNo'){ T.pbuy=''; renderSheet(); }
  else if(act==='mochLimpiar'){ Object.assign(T.bfl,{e:'',g:'',rar:'',gas:''}); renderSheet(); }
  else if(act==='mochFijarOrden'&&S.cur&&!S.ro){ const ids=[...document.querySelectorAll('tbody[data-scope="moch"] > tr.ditem')].map(x=>num(x.dataset.drag)); const rest=S.cur.mochila.map((_,i)=>i).filter(i=>!ids.includes(i)); S.cur.mochila=[...ids,...rest].map(i=>S.cur.mochila[i]); T.bsort={col:'',dir:0}; commit(true); }
  else if(act==='preLimpiar'){ T.pq=''; Object.assign(T.pfl,{min:'',max:'',rar:'',gas:'',ran:'',uso:''}); renderSheet(); }
  else if(act==='copyNo'){ const c=$('#copyConfirm'); if(c) c.innerHTML=''; }
  else if(act==='copyYes'){ const v=num(($('#copyMesaSel')||{}).value); const c=$('#copyConfirm'); if(c) c.innerHTML=''; if(v) copiarAMesa(v); }
  else if(act==='salir'){ if(window.__salir) window.__salir(); }
  else if(act==='fotoQuitar'){ const dd={...(S.allPlayers[S.uid]||{})}; delete dd.foto; S.allPlayers[S.uid]=dd; aplicarMiembros(); queueSave(`jug/${S.uid}`,dd,100); renderWho(); render(); }
  else if(act==='mesaNueva'&&S.owner){ const l=mesaLista(); const id=Math.max(...l.map(x=>num(x.id)))+1; S.mesasDoc ||= {lista:[],miembros:{}}; S.mesasDoc.lista=[...l,{id,nombre:`RPG ${id}`}]; S.mesasDoc.miembros={...(S.mesasDoc.miembros||{}),[id]:{[S.uid]:'master'}}; await saveMesas(); cambiarMesa(id); }
  else if(act==='del'){ const r=S.open, n=(r&&r.f&&r.f.tipo==='E')?teamOf(r).length:0;
    if(!n){ const c=$('#delConfirm'); c.innerHTML='<button class="btn danger" data-act="delYes">Sí, borrar para siempre</button> <button class="btn" data-act="delNo">Cancelar</button>'; }
    else { const m=modalOpen(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="md-t"><h3 id="md-t">¿Borrar también su equipo?</h3><p class="note">${esc(charName(r.f))} tiene ${n} Pokémon en su equipo. Si solo borras el Entrenador, sus Pokémon quedan sueltos en su carpeta.</p><div class="row modal-acts"><button class="btn" data-m="x">Cancelar</button><button class="btn" data-m="solo">Solo el Entrenador</button><button class="btn danger" data-m="todo">Borrar también el equipo (${n})</button></div></div>`);
      m.addEventListener('click',e=>{ const b2=e.target.closest('[data-m]'); if(!b2) return; const v=b2.dataset.m; m.remove(); if(v==='x') return; deleteRef(r,v==='todo'); }); } }
  else if(act==='delNo'){ $('#delConfirm').innerHTML=''; }
  else if(act==='delYes'){ deleteRef(S.open); }
  else if(act==='free'){ const c=$('#freeConfirm'); c.innerHTML='<span class="note">Pasará a los Salvajes del Master y saldrá de tus fichas.</span> <button class="btn pri" data-act="freeYes">Sí, liberar</button> <button class="btn" data-act="freeNo">Cancelar</button>'; }
  else if(act==='freeNo'){ $('#freeConfirm').innerHTML=''; }
  else if(act==='freeYes'){ releasePokemon(); }
  else if(act==='addMaster'){ const u=$('#addMasterSel').value; if(u&&!S.masters.includes(u)){ S.masters=[...S.masters,u]; saveMasters(); } }
});
async function moveDoc(from,to,f){
  await S.db.doc(pathOf(to)).set(f);
  putF(to,f);
  await S.db.doc(pathOf(from)).delete();
  delLocal(from);
}
async function capturePokemon(u,tid){
  if(!isMaster()||!S.canWrite||!S.cur) return;
  const from=S.open, f=structuredClone(S.cur);
  const tr=getF({src:'jug',uid:u,id:tid}); if(!tr) return;
  delete f.cat; delete f.carpeta;
  const team=teamOf({src:'jug',uid:u,id:tid}).filter(x=>x.f.lugar!=='caja');
  f.entrenador=tid; f.lugar=team.length>=6?'caja':'';
  const to={src:'jug',uid:u,id:from.id};
  setStatus('Guardando…');
  try{ await moveDoc(from,to,f); setStatus('Guardado');
    logRoll(tr.nombre||'Entrenador',`Capturó a ${charName(f)}${f.lugar==='caja'?' (va a la caja)':''}`,null);
    S.view='mesa'; openRef(to); }
  catch(e){ onWriteError(e); renderSheet(); }
}
/* Mover: cambia de dueño a un Entrenador (jugador o NPC del Master); su equipo se mueve con él */
function abrirMover(){ const r=S.open; if(!r||!S.cur||S.cur.tipo!=='E'||!isMaster()) return;
  const cur=r.src==='master'?'master':`jug|${r.uid}`;
  const dest=[{key:'master',label:'NPC del Master'},...Object.keys(S.players).map(u=>({key:`jug|${u}`,label:S.players[u].alias||'Jugador'}))].filter(o=>o.key!==cur);
  const n=teamOf(r).length;
  const m=modalOpen(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="md-t"><h3 id="md-t">Mover a ${esc(charName(S.cur))}</h3><p class="note">Cambia de dueño al Entrenador${n?` y sus ${n} Pokémon`:''}. Quedan con el mismo nombre y datos.</p><div class="row modal-acts" style="flex-wrap:wrap"><button class="btn" data-m="x">Cancelar</button>${dest.map((o,i)=>`<button class="btn pri" data-mv="${i}">${esc(o.label)}</button>`).join('')}</div></div>`);
  m.addEventListener('click',e=>{ const b=e.target.closest('[data-mv],[data-m]'); if(!b) return; m.remove(); if(b.dataset.m==='x'||b.dataset.mv===undefined) return; moverEntrenador(r,dest[+b.dataset.mv].key); });
}
async function moverEntrenador(r,key){ const f0=getF(r); if(!f0) return; const kids=teamOf(r);
  const to=key==='master'?{src:'master',uid:null}:{src:'jug',uid:key.slice(4)};
  const mudar=(f)=>{ const g=structuredClone(f); if(key==='master'){ if(g.cat!=='salvaje') g.cat='npc'; } else if(g.cat==='npc') delete g.cat; return g; };
  const grupo=[{from:r,f:mudar(f0)},...kids.map(k=>({from:k,f:mudar(k.f)}))];
  setStatus('Guardando…');
  try{
    for(const g of grupo) await S.db.doc(pathOf({...to,id:g.from.id})).set(g.f);
    for(const g of grupo) await S.db.doc(pathOf(g.from)).delete();
    for(const g of grupo){ delLocal(g.from); putF({...to,id:g.from.id},g.f); }
    S.open={...to,id:r.id}; S.cur=grupo[0].f;
    logRoll(charName(S.cur),`Movido a ${key==='master'?'NPC del Master':(S.players[to.uid]?.alias||'otro jugador')}${kids.length?` con ${kids.length} Pokémon`:''}`,null);
    setStatus('Guardado'); render();
  }catch(e){ onWriteError(e); showBanner('No se pudo mover el Entrenador. Revisa la conexión y prueba de nuevo.'); }
}
async function releasePokemon(){
  if(!S.cur||S.open.src!=='jug'||!canEditRef(S.open)) return;
  const from=S.open, f=structuredClone(S.cur), oldTr=f.entrenador;
  f.cat='salvaje'; f.entrenador=''; f.lugar=''; f.carpeta='Liberados';
  const to={src:'master',uid:null,id:from.id};
  setStatus('Guardando…');
  try{
    await S.db.doc(pathOf(to)).set(f);
    await S.db.doc(pathOf(from)).delete(); delLocal(from);
    if(isMaster()) putF(to,f);
    if(oldTr){ const tref={src:'jug',uid:from.uid,id:oldTr}; const tf=getF(tref);
      if(tf&&(tf.mochila||[]).some(it=>eqHas(it,from.id))){ const t2=structuredClone(tf); t2.mochila.forEach(it=>eqQuita(it,from.id)); putF(tref,t2); await S.db.doc(pathOf(tref)).set(t2); } }
    logRoll(charName(f),'Fue liberado',null);
    setStatus('Guardado'); S.open=null; S.cur=null; render();
  }catch(e){ onWriteError(e); showBanner('No se pudo liberar: solo quien tiene permiso de edición en la app puede pasar Pokémon a los Salvajes del Master.'); }
}
async function saveMasters(){ render(); try{ await S.db.doc('config/mesa').set({masters:S.masters}); setStatus('Guardado'); }catch(e){ onWriteError(e); } }

/* listas de autocompletado */
function mkDL(id,list){ let dl=document.getElementById(id); if(!dl){ dl=document.createElement('datalist'); dl.id=id; document.body.appendChild(dl);} dl.innerHTML=list.map(v=>`<option value="${esc(v)}">`).join(''); }
function buildDexList(){ mkDL('dl-dex',D.dex.filter(r=>speciesAllowed(r[0])).map(dexLabel)); }
function buildFolderList(){ mkDL('dl-fold',[...new Set(Object.values(S.master).map(f=>f.carpeta).filter(Boolean))].sort()); }
buildDexList(); mkDL('dl-atk',D.atk.map(a=>a[1])); mkDL('dl-hab',D.hab.map(h=>h[0])); mkDL('dl-def',(D.rasgos||[]).filter(r=>r[1]==='D').map(r=>r[0])); mkDL('dl-mer',(D.rasgos||[]).filter(r=>r[1]==='M').map(r=>r[0])); mkDL('dl-tipos',D.types);

/* ---------- conexión ---------- */
function busy(){ const a=document.activeElement; return !!(a&&a.closest&&a.closest('#sheet')&&(/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)||a.isContentEditable)); }
function safeSheet(){ if(!busy()) renderSheet(); }
function missingSpecies(){ const all=[...Object.values(S.fichas).flatMap(o=>Object.values(o)),...Object.values(S.master),...Object.values(CB.snaps||{}),...Object.values(CN.snaps||{}).flatMap(s=>Object.values((s||{}).team||{}))];
  return all.some(f=>f&&f.especie&&!(dexById.get(f.especie)||[])[1]); }
function onRemote(){
  if(DRAG){ DRAG.late=true; return; } /* no redibujar mientras se arrastra: se hace al soltar */
  if(missingSpecies()) reloadEspecies();
  if(S.view==='tools'||S.view==='glos'||S.view==='combate'||S.view==='concurso'){ renderList(); if(S.view==='combate'||S.view==='concurso'||S.view==='tools'&&S.tool!=='mov') safeSheet(); return; }
  if(S.open&&S.open.src!=='hist'){ const f=getF(S.open); const path=pathOf(S.open);
    if(!f){ S.open=null; S.cur=null; RP=null; }
    else if(!pend[path] && !inflight[path]){ const typing=document.activeElement && document.activeElement.closest && document.activeElement.closest('#sheet');
      S.cur=structuredClone(f); if(typing){ renderList(); fillComputed(); return; } } }
  render();
}
function keepPending(prefix,cur,next){ for(const [id,f] of Object.entries(cur||{})){ const p=prefix+id; if(pend[p]||inflight[p]) next[id]=f; } return next; }
function snapMap(snap){ const m={}; snap.docs.forEach(x=>{ if(x.exists) m[x.id]=x.data(); }); return m; }
function subFichasLazy(u){ if(S.subs['f'+u]) return;
  S.subs['f'+u]=S.db.collection(`jug/${u}/fichas`).onSnapshot(snap=>{ S.fichas[u]=keepPending(`jug/${u}/fichas/`,S.fichas[u],snapMap(snap)); onRemote(); },err=>console.warn(err)); }
document.addEventListener('toggle',e=>{ const u=e.target.dataset&&e.target.dataset.fold; if(!u||!u.startsWith('lazy|')||!e.target.open) return; subFichasLazy(u.slice(5)); },true);
function subMesaNpc(){ if(S.subs.__mv) return;
  S.subs.__mv=S.db.collection('master').onSnapshot(snap=>{ S.master=keepPending('master/',S.master,sinMesas(snapMap(snap))); onRemote(); },e=>console.warn(e)); }
function subPlayer(u){
  if(S.subs[u]) return;
  S.subs[u]=S.db.collection(`jug/${u}/fichas`).onSnapshot(snap=>{ S.fichas[u]=keepPending(`jug/${u}/fichas/`,S.fichas[u],snapMap(snap)); onRemote(); },err=>console.warn(err));
  S.subs['n'+u]=S.db.collection(`jug/${u}/notas`).onSnapshot(snap=>{ S.notas[u]=keepPending(`jug/${u}/notas/`,S.notas[u],snapMap(snap)); onRemote(); },err=>console.warn(err));
}
function subMaster(){ if(S.subs.__m) return;
  S.subs.__exp=S.db.doc('exp/actual').onSnapshot(s=>{ EXPD=expNorm(s.exists?s.data():null); onRemote(); },e=>console.warn(e));
  S.subs.__m=S.db.collection('master').onSnapshot(snap=>{ S.master=keepPending('master/',S.master,sinMesas(snapMap(snap))); buildFolderList(); onRemote(); },e=>console.warn(e));
}
async function boot(){
  render();
  const C=window.claude; const db=C&&C.use?await C.use('db'):null; const user=C&&C.use?await C.use('user'):null;
  if(!db){ setStatus('Sin conexión'); showBanner('No se pudo conectar con la base de datos. Recarga la página.'); return; }
  S.raw=db; S.db=scopeDb(db,MESA); S.user=user;
  if(user){ S.me=await user.me(); S.uid=S.me.id; S.owner=!!S.me.isOwner;
    let w=null; try{ w=await user.can('data.write'); }catch(_){}
    S.canWrite = !!S.uid && w!==false;
    renderWho(); }
  if(!S.uid) showBanner('Entra con tu cuenta de Google para crear fichas.');
  
  setStatus('Conectado');
  if(window.__PRUEBAS) showBannerFijo('Versión de pruebas en Claude: aquí se revisan los cambios antes de pasarlos a la app de la mesa. Las fichas de esta versión no son las de la web.');
  S.raw.doc('config/mesas').onSnapshot(s=>{ S.mesasDoc=s.exists?s.data():{lista:[],miembros:{}}; aplicarMiembros(); Object.keys(S.players).forEach(subPlayer);
    if(S.uid&&!S.owner&&!enMesa(S.uid)){ const otra=misMesas()[0]; if(otra&&num(otra.id)!==MESA) cambiarMesa(num(otra.id)); else showBanner('Aún no participas en ninguna mesa. Pide al Master que te agregue.'); }
    renderWho(); onRemote(); },e=>console.warn(e));
  S.db.doc('config/mesa').onSnapshot(s=>{ S.masters=(s.exists&&s.data().masters)||[]; aplicarMiembros(); buildDexList(); $('#tabMaster').hidden=!isMaster(); onRemote(); if(isMaster()) subMaster(); },e=>console.warn(e));
  S.db.doc('combate/actual').onSnapshot(s=>{ const dd=s.exists?s.data():{}; CB.exists=s.exists; CB.parts=dd.parts||[]; CB.snaps=dd.snaps||{}; CB.ties=dd.ties||{}; CB.last=dd.last||null; CB.lastFx=dd.lastFx||{}; CB.ronda=dd.ronda==null?(dd.parts&&dd.parts.length?1:0):num(dd.ronda); /* Ronda 0 = Fase 0 (2026-12-27) */ CB.undoStack=dd.undoStack||[]; /* el combate empieza en la Ronda 1 */ CB.rondaLog=dd.rondaLog||null; CB.cond=dd.cond||{}; CB.voto=dd.voto||null; CB.eq=dd.eq||{}; CB.acted=dd.acted||null; CB.tn=dd.tn||null; CB.react=(()=>{ try{ return typeof dd.react==='string'?(JSON.parse(dd.react)||{}):(dd.react||{}); }catch(_){ return {}; } })();
    if(missingSpecies()) reloadEspecies(); /* las copias de los Pokémon del Master traen especies que aún no se cargaron */
    if(S.view==='combate'){ renderList(); safeSheet(); } else if(S.view==='mesa'||S.view==='master') renderList(); },e=>console.warn(e));
  try{ S.db.doc('concurso/actual').onSnapshot(s=>{ CN.exists=s.exists; cnRemote(s.exists?s.data():{});
    if(S.view==='concurso'){ renderList(); safeSheet(); } else if(S.view==='combate') safeSheet(); else if(S.view==='mesa'||S.view==='master'||S.view==='mis') renderList(); },e=>console.warn(e)); }catch(e){ console.warn(e); }
  S.db.doc('config/kits').onSnapshot(s=>{ if(pend['config/kits']||inflight['config/kits']) return; S.kits=s.exists?s.data():null; if(S.view==='tools'&&S.tool==='kits') safeSheet(); },e=>console.warn(e));
  S.db.doc('config/vistas').onSnapshot(s=>{ if(pend['config/vistas']||inflight['config/vistas']) return; setVistas(s.exists?s.data():{}); if(S.view==='tools') safeSheet(); },e=>console.warn(e));
  S.db.doc('pokedex/visibles').onSnapshot(s=>{ if(pend['pokedex/visibles']||inflight['pokedex/visibles']) return; const dd=s.exists?s.data():{}; S.vis=new Set(dd.ids||[]); S.visJ={}; for(const [u,l] of Object.entries(dd.jug||{})) S.visJ[u]=new Set(l); S.evento=!!dd.evento; reloadEspecies(); buildDexList(); if(S.view==='tools') safeSheet(); },e=>console.warn(e));
  S.subs.__b=S.db.collection('bitacora').onSnapshot(snap=>{ S.bit=keepPending('bitacora/',S.bit,sinMesas(snapMap(snap))); if(S.view==='mesa') renderList(); onRemote(); },e=>console.warn(e));
  S.db.collection('lectura').onSnapshot(snap=>{ if(S.uid&&pend[`lectura/${S.uid}`]) return; S.lect=sinMesas(snapMap(snap)); if(S.view==='mesa') renderList(); },e=>console.warn(e));
  S.db.collection('tiradas').onSnapshot(snap=>{ const m=sinMesas(snapMap(snap)); if(S.uid&&(pend[`tiradas/${S.uid}`]||inflight[`tiradas/${S.uid}`])) m[S.uid]=S.tir[S.uid]; if(S.tir.__local) m.__local=S.tir.__local; S.tir=m;
    if(S.view==='mesa'&&(!S.open||S.open.src==='hist') || S.view==='tools'&&S.tool==='dados') safeSheet(); if(S.view==='mesa') renderList(); },e=>console.warn(e));
  S.raw.collection('jug').onSnapshot(snap=>{ const m=snapMap(snap);
    if(S.uid && S.allPlayers[S.uid] && !m[S.uid]) m[S.uid]=S.allPlayers[S.uid];
    S.allPlayers=m; aplicarMiembros(); Object.keys(S.players).forEach(subPlayer); if(!isMaster()) subMesaNpc(); renderWho(); aplicarTema(); if(S.uid) subPlayer(S.uid); onRemote(); },e=>console.warn(e));
  if(S.uid) subPlayer(S.uid);
  if(S.owner) subMaster();
  aplicarTema(); setTimeout(latido,4000); setInterval(latido,180000); /* cada 3 min: cada latido avisa a todos los conectados */
}
boot().then(loadEspecies);
