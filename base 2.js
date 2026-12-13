"use strict";
/* Royal Gestão: conexão com o Supabase, estado, dados, tempo real e utilidades. */
const SB_URL = "https://qayvfhxnuraoqfvmwmud.supabase.co";
const SB_KEY = "sb_publishable_ZY2vbiompXItmVR1S3Dv-Q_siLESr9y";
const DOMINIO = "equipe.royal.local";
const URL_SISTEMA = new URL("./", location.href).href.split("#")[0]; // endereço desta pasta, vale para qualquer nome
const URL_SITE = new URL("../", location.href).href.split("#")[0];
const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = c => ((c || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = n => (+n || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const r3 = n => Math.round(n * 1000) / 1000;
function parseDec(s) { s = String(s ?? "").trim().replace(/[^\d,.-]/g, ""); if (!s) return 0; if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); const n = parseFloat(s); return isFinite(n) ? n : 0; }
const parseMoney = s => Math.max(0, Math.round(parseDec(s) * 100));
const moneyIn = c => ((c || 0) / 100).toFixed(2).replace(".", ",");
const z2 = n => String(n).padStart(2, "0");
const dkey = (d = new Date()) => d.getFullYear() + "-" + z2(d.getMonth() + 1) + "-" + z2(d.getDate());
const kdate = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = kdate(k); d.setDate(d.getDate() + n); return dkey(d); };
const kbr = k => k.slice(8) + "/" + k.slice(5, 7);
const hhmm = t => { const d = new Date(t); return z2(d.getHours()) + ":" + z2(d.getMinutes()); };
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const normLogin = s => norm(s).trim().replace(/\s+/g, ".").replace(/[^a-z0-9._-]/g, "").slice(0, 30);
const ndias = (a, b) => Math.round((kdate(b) - kdate(a)) / 864e5) + 1;
const PG = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito" };
const CATS = ["Combos", "Cervejas", "Destilados", "Vinhos e drinks", "Refrigerantes e sucos", "Energéticos", "Água e gelo", "Essências", "Carvão", "Narguilés e acessórios", "Tabacaria", "Snacks e doces", "Outros"];
const DESP = ["Aluguel", "Energia e água", "Funcionários", "Motoboy", "Internet e telefone", "Impostos e taxas", "Manutenção", "Outros"];
const MOTIVO = { perda: "Perda ou quebra", consumo: "Consumo próprio", contagem: "Contagem" };
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

/* ---------- estado ---------- */
const hoje0 = new Date();
const LIVE = dkey(new Date(hoje0.getFullYear(), hoje0.getMonth() - 1, 1)); // janela acompanhada ao vivo
const S = {
  user: null, me: null, ready: false, online: true,
  prods: new Map(), custos: {}, receitas: new Map(), cfg: {}, perfis: new Map(), cmds: new Map(),
  win: { de: LIVE, vendas: [], compras: [], despesas: [], ajustes: [] }, extra: new Map(),
  cart: [], pg: "dinheiro", ent: false, cartCmd: null, compra: [], filtro: "todos",
  per: "hoje", ini: dkey(), fim: dkey(), histMax: 30, cmdOpen: null,
};
const dono = () => !!(S.me && S.me.papel === "dono");
const nomePessoa = id => (id && S.perfis.get(id) && S.perfis.get(id).nome) || "";

/* ---------- consultas ---------- */
const prods = () => [...S.prods.values()].sort((a, b) => norm(a.nome).localeCompare(norm(b.nome)));
const byCode = c => { c = String(c).trim(); if (!c) return null; for (const p of S.prods.values()) if (String(p.codigo || "") === c) return p; return null; };
function search(q) { q = norm(q.trim()); if (!q) return []; return prods().filter(p => norm(p.nome).includes(q) || String(p.codigo || "").startsWith(q)); }
const est = p => +p.estoque || 0;
const stState = p => est(p) <= 0 ? "zero" : (est(p) <= (+p.minimo || 0) ? "low" : "ok");
const stPill = p => p.receita ? `<span class="pill ${stState(p)} num">faz ${num(est(p))}</span>` : `<span class="pill ${stState(p)} num">${num(est(p))} un</span>`;
// custo: o que foi pago no produto ou, no copão e na dose, a soma dos ingredientes
function custoDe(pid, fundo = 0) {
  const p = S.prods.get(pid);
  if (p && p.receita && fundo < 3) return (S.receitas.get(pid) || []).reduce((s, r) => s + r.quantidade * custoDe(r.insumo_id, fundo + 1), 0);
  return S.custos[pid] || 0;
}
const iso0 = k => kdate(k).toISOString();

/* ---------- leitura em páginas (o Supabase devolve no máximo 1000 linhas por vez) ---------- */
async function todos(montar) {
  const out = []; let de = 0;
  for (;;) {
    const { data, error } = await montar().range(de, de + 999);
    if (error) throw error;
    out.push(...data); if (data.length < 1000) break; de += 1000;
  }
  return out;
}
const um = x => Array.isArray(x) ? x[0] : x;
function normVenda(v) {
  v.t = Date.parse(v.criado_em); v.d = dkey(new Date(v.t));
  v.itens = (v.venda_itens || []).map(i => ({ ...i, custo: um(i.venda_itens_custo) ? um(i.venda_itens_custo).custo : null }));
  delete v.venda_itens; return v;
}
async function carregarPeriodo(a, b) {
  const de = iso0(a), ate = iso0(addDays(b, 1)), d = dono();
  const [vendas, ajustes, compras, despesas] = await Promise.all([
    todos(() => sb.from("vendas").select(d ? "*, venda_itens(*, venda_itens_custo(custo))" : "*, venda_itens(*)").gte("criado_em", de).lt("criado_em", ate).order("criado_em", { ascending: false })),
    todos(() => sb.from("ajustes").select(d ? "*, ajuste_custos(custo)" : "*").gte("criado_em", de).lt("criado_em", ate).order("criado_em", { ascending: false })),
    d ? todos(() => sb.from("compras").select("*, compra_itens(*)").gte("criado_em", de).lt("criado_em", ate).order("criado_em", { ascending: false })) : [],
    d ? todos(() => sb.from("despesas").select("*").gte("data", a).lte("data", b).order("data", { ascending: false })) : [],
  ]);
  vendas.forEach(normVenda);
  ajustes.forEach(x => { x.t = Date.parse(x.criado_em); x.d = dkey(new Date(x.t)); x.custo = um(x.ajuste_custos) ? um(x.ajuste_custos).custo : custoDe(x.produto_id); });
  compras.forEach(x => { x.t = Date.parse(x.criado_em); x.d = dkey(new Date(x.t)); x.itens = x.compra_itens || []; });
  despesas.forEach(x => { x.d = x.data; x.t = Date.parse(x.criado_em); });
  return { vendas, ajustes, compras, despesas };
}
async function carregarJanela() {
  const r = await carregarPeriodo(LIVE, dkey());
  S.win = { de: LIVE, ...r }; S.extra.clear();
}
// dados de um período: da janela ao vivo, ou buscados e guardados
function dados(a, b) {
  const filtra = src => {
    const o = {}; for (const k of ["vendas", "compras", "despesas", "ajustes"]) o[k] = src[k].filter(x => x.d >= a && x.d <= b); return o;
  };
  if (a >= S.win.de) return filtra(S.win);
  const key = a + "|" + b;
  if (S.extra.has(key)) { const x = S.extra.get(key); return x.carregando ? { ...filtra(S.win), carregando: true } : filtra(x); }
  S.extra.set(key, { carregando: true });
  carregarPeriodo(a, b).then(r => { S.extra.set(key, r); refresh(); }).catch(e => { S.extra.delete(key); fail(e); });
  return { ...filtra(S.win), carregando: true };
}
// tempo real: busca só o registro que mudou e atualiza a janela
const SEL = () => ({ vendas: dono() ? "*, venda_itens(*, venda_itens_custo(custo))" : "*, venda_itens(*)", ajustes: dono() ? "*, ajuste_custos(custo)" : "*", compras: "*, compra_itens(*)", despesas: "*" });
async function atualizarRegistro(table, id) {
  const { data, error } = await sb.from(table).select(SEL()[table]).eq("id", id).maybeSingle();
  if (error) throw error;
  const arr = S.win[table], i = arr.findIndex(x => x.id === id);
  if (!data) { if (i >= 0) arr.splice(i, 1); return; }
  if (table === "vendas") normVenda(data);
  else if (table === "ajustes") { data.t = Date.parse(data.criado_em); data.d = dkey(new Date(data.t)); data.custo = um(data.ajuste_custos) ? um(data.ajuste_custos).custo : custoDe(data.produto_id); }
  else if (table === "compras") { data.t = Date.parse(data.criado_em); data.d = dkey(new Date(data.t)); data.itens = data.compra_itens || []; }
  else { data.d = data.data; data.t = Date.parse(data.criado_em); }
  if (data.d < S.win.de) return;
  if (i >= 0) arr[i] = data; else { arr.push(data); arr.sort((a, b) => b.t - a.t); }
  for (const [k, x] of S.extra) if (!x.carregando) { const a = k.split("|"); if (data.d >= a[0] && data.d <= a[1]) S.extra.delete(k); }
}
async function carregarComandas() {
  const { data, error } = await sb.from("comandas").select("*, comanda_itens(*)").eq("status", "aberta").order("aberta_em");
  if (error) throw error;
  S.cmds = new Map(data.map(c => [c.id, { ...c, itens: (c.comanda_itens || []).filter(i => +i.quantidade > 0).sort((a, b) => Date.parse(a.adicionado_em) - Date.parse(b.adicionado_em)) }]));
}
async function carregarPerfis() {
  const { data, error } = await sb.from("perfis").select("*").order("nome");
  if (error) throw error;
  S.perfis = new Map(data.map(p => [p.user_id, p]));
}
async function carregarReceitas() {
  const { data, error } = await sb.from("receita_itens").select("*");
  if (error) throw error;
  S.receitas = new Map(); for (const r of data) { if (!S.receitas.has(r.produto_id)) S.receitas.set(r.produto_id, []); S.receitas.get(r.produto_id).push({ insumo_id: r.insumo_id, quantidade: +r.quantidade }); }
}
async function carregarBase() {
  const [ps, cfg] = await Promise.all([
    todos(() => sb.from("produtos").select("*").order("nome")),
    sb.from("config").select("*").eq("id", 1).maybeSingle(),
  ]);
  S.prods = new Map(ps.map(p => [p.id, p]));
  if (cfg.data) S.cfg = cfg.data;
  await Promise.all([carregarPerfis(), carregarReceitas()]);
  if (dono()) { const c = await todos(() => sb.from("custos").select("*")); S.custos = Object.fromEntries(c.map(x => [x.produto_id, x.custo])); }
  await Promise.all([carregarComandas(), carregarJanela()]);
}

/* ---------- tempo real: o que muda em um aparelho aparece nos outros ---------- */
let canal = null;
const adiar = (() => { const t = {}; return (k, fn, ms = 400) => { clearTimeout(t[k]); t[k] = setTimeout(fn, ms); }; })();
function ligarTempoReal() {
  if (canal) sb.removeChannel(canal);
  const ch = sb.channel("royal-" + Math.random().toString(36).slice(2));
  const on = (table, fn) => ch.on("postgres_changes", { event: "*", schema: "public", table }, fn);
  on("produtos", p => { if (p.eventType === "DELETE") S.prods.delete(p.old.id); else S.prods.set(p.new.id, p.new); adiar("r", refresh, 80); });
  on("config", p => { if (p.new && p.new.id) S.cfg = p.new; adiar("r", refresh, 80); });
  on("perfis", () => adiar("perfis", async () => { await carregarPerfis(); const eu = S.perfis.get(S.user.id); if (!eu || !eu.ativo) return sair("Seu acesso foi desativado."); S.me = eu; refresh(); }));
  on("receita_itens", () => adiar("rec", () => carregarReceitas().then(refresh).catch(console.error)));
  on("comandas", () => adiar("cmd", () => carregarComandas().then(refresh).catch(console.error)));
  on("comanda_itens", () => adiar("cmd", () => carregarComandas().then(refresh).catch(console.error)));
  for (const t of ["vendas", "ajustes", "compras", "despesas"]) on(t, pl => { const id = (pl.new && pl.new.id) || (pl.old && pl.old.id); if (id) adiar(t + id, () => atualizarRegistro(t, id).then(refresh).catch(console.error), 150); });
  if (dono()) on("custos", p => { if (p.new && p.new.produto_id) S.custos[p.new.produto_id] = p.new.custo; adiar("r", refresh, 80); });
  ch.subscribe(st => { S.online = st === "SUBSCRIBED"; statusUI(); });
  canal = ch;
}
// ao voltar para a aba depois de um tempo, recarrega tudo (pode ter perdido avisos)
let saiuEm = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { saiuEm = Date.now(); return; }
  if (S.ready && Date.now() - saiuEm > 60000) carregarBase().then(refresh).catch(console.error);
});

/* ---------- operações (todas no servidor) ---------- */
function msgErro(e) {
  const m = String((e && (e.message || e.erro || e.error_description)) || e || "");
  if (/comanda_fechada/.test(m)) return "Essa comanda já foi fechada ou cancelada por outra pessoa.";
  if (/so_dono_cancela/.test(m)) return "Só o dono cancela comanda com itens. Tire os itens ou chame o dono.";
  if (/sem_permissao|permission denied|row-level security/i.test(m)) return "Você não tem permissão para isso.";
  if (/produtos_codigo_key|duplicate key.*codigo/i.test(m)) return "Esse código de barras já é de outro produto.";
  if (/produto_de_receita/.test(m)) return "Copão, dose e drink não têm estoque próprio: o estoque vem dos ingredientes.";
  if (/receita_itens_insumo_id_fkey|violates foreign key.*receita/i.test(m)) return "Este produto é ingrediente de um copão ou dose. Tire ele da ficha antes de excluir.";
  if (/comandas_nome_aberta/i.test(m)) return "Já existe uma comanda aberta com esse nome.";
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "Sem conexão com a internet. Confira e tente de novo.";
  if (/JWT|session|token/i.test(m)) return "Sua sessão expirou. Entre de novo.";
  return m || "Algo deu errado. Tente de novo.";
}
function fail(e) { console.error(e); toast(msgErro(e), true); }
const ok = ({ data, error }) => { if (error) throw error; return data; };
const op = {
  venda: p => sb.rpc("registrar_venda", { p }).then(ok),
  cancelarVenda: id => sb.rpc("cancelar_venda", { p_id: id }).then(ok),
  entregue: id => sb.rpc("marcar_entregue", { p_id: id }).then(ok),
  compra: p => sb.rpc("registrar_compra", { p }).then(ok),
  cancelarCompra: id => sb.rpc("cancelar_compra", { p_id: id }).then(ok),
  ajustar: (id, motivo, q) => sb.rpc("ajustar_estoque", { p_produto: id, p_motivo: motivo, p_quantidade: q }).then(ok),
  cancelarComanda: id => sb.rpc("cancelar_comanda", { p_id: id }).then(ok),
  async salvarProduto(id, d) {
    const r = id ? await sb.from("produtos").update(d).eq("id", id).select().single() : await sb.from("produtos").insert(d).select().single();
    const p = ok(r); S.prods.set(p.id, p); return p;
  },
  excluirProduto: id => sb.from("produtos").delete().eq("id", id).then(ok).then(() => S.prods.delete(id)),
  async salvarReceita(pid, itens) {
    ok(await sb.from("receita_itens").delete().eq("produto_id", pid));
    if (itens.length) ok(await sb.from("receita_itens").insert(itens.map(r => ({ produto_id: pid, insumo_id: r.insumo_id, quantidade: Math.round(r.quantidade * 100000) / 100000 }))));
    await carregarReceitas();
  },
  salvarCusto: (id, c) => sb.from("custos").upsert({ produto_id: id, custo: c }).then(ok).then(() => { S.custos[id] = c; }),
  async novaComanda(nome, obs) { const c = ok(await sb.from("comandas").insert({ nome, obs }).select().single()); S.cmds.set(c.id, { ...c, itens: [] }); return c; },
  async addItemComanda(cid, p) {
    const c = S.cmds.get(cid); const ex = c && c.itens.find(i => i.produto_id === p.id && i.preco === p.preco);
    if (ex) ok(await sb.from("comanda_itens").update({ quantidade: r3(+ex.quantidade + 1) }).eq("id", ex.id));
    else ok(await sb.from("comanda_itens").insert({ comanda_id: cid, produto_id: p.id, nome: p.nome, preco: p.preco, quantidade: 1 }));
    await carregarComandas();
  },
  async qtdItemComanda(itemId, q) { ok(await sb.from("comanda_itens").update({ quantidade: Math.max(0, r3(q)) }).eq("id", itemId)); await carregarComandas(); },
  despesa: d => sb.from("despesas").insert(d).then(ok),
  apagarDespesa: id => sb.from("despesas").update({ cancelada: true }).eq("id", id).then(ok),
  salvarConfig: d => sb.from("config").update(d).eq("id", 1).select().single().then(ok).then(c => { S.cfg = c; }),
  async foto(blob, pid) {
    const path = pid + "/" + Date.now() + ".jpg";
    ok(await sb.storage.from("produtos").upload(path, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" }));
    return sb.storage.from("produtos").getPublicUrl(path).data.publicUrl;
  },
  apagarFoto(url) {
    const m = String(url || "").match(/\/object\/public\/produtos\/(.+)$/); if (!m) return Promise.resolve();
    return sb.storage.from("produtos").remove([decodeURIComponent(m[1])]).catch(() => {});
  },
  async equipe(acao, dados = {}) {
    const { data: s } = await sb.auth.getSession();
    const h = { "Content-Type": "application/json", apikey: SB_KEY };
    if (s.session) h.Authorization = "Bearer " + s.session.access_token;
    const r = await fetch(SB_URL + "/functions/v1/equipe", { method: "POST", headers: h, body: JSON.stringify({ acao, ...dados }) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || j.erro) throw new Error(j.erro || "Não foi possível falar com o servidor.");
    return j;
  },
};

/* ---------- interface: avisos, janelas, foto, gráficos ---------- */
let toastT;
function toast(msg, bad) { const t = $("#toast"); t.innerHTML = `<div class="${bad ? "bad" : ""}">${esc(msg)}</div>`; clearTimeout(toastT); toastT = setTimeout(() => t.innerHTML = "", bad ? 5000 : 2600); }
function openModal(html, wide) { const m = $("#modal"); m.innerHTML = `<div class="sheet${wide ? " wide" : ""}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; return m.firstElementChild; }
function closeModal() { const m = $("#modal"); m.hidden = true; m.innerHTML = ""; }
const modalOpen = () => !$("#modal").hidden;
function ask(title, msg, okLabel, danger) {
  return new Promise(res => {
    const s = openModal(`<h3>${esc(title)}</h3><p>${esc(msg)}</p><div class="actions"><button class="btn" id="ask-no">Voltar</button><button class="btn ${danger ? "danger" : "gold"}" id="ask-ok">${esc(okLabel)}</button></div>`);
    $("#ask-no", s).onclick = () => { closeModal(); res(false); };
    $("#ask-ok", s).onclick = () => { closeModal(); res(true); };
    $("#ask-ok", s).focus();
  });
}
const fine = matchMedia("(pointer:fine)").matches;
function focusScan() { if (fine && !modalOpen()) { const i = $("[data-scan]"); if (i) i.focus(); } }
const thumb = (p, sm) => p && p.foto_url
  ? `<img class="th${sm ? " sm" : ""}" src="${esc(p.foto_url)}" alt="" loading="lazy" data-i="${esc((p.nome || "?").trim().charAt(0).toUpperCase())}">`
  : `<span class="th${sm ? " sm" : ""}" aria-hidden="true">${esc(((p && p.nome) || "?").trim().charAt(0).toUpperCase())}</span>`;
document.addEventListener("error", e => { const t = e.target; if (t && t.tagName === "IMG" && t.classList.contains("th")) { const s = document.createElement("span"); s.className = t.className; s.textContent = t.dataset.i || "?"; t.replaceWith(s); } }, true);
async function shrink(file, max = 900) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("foto")), "image/jpeg", .82));
}
function barChart(items, label) {
  const max = Math.max(...items.map(d => d.v), 1), passo = Math.ceil(items.length / 12);
  return `<div class="chart" role="img" aria-label="${esc(label)}">${items.map(d => `<div class="${d.hi ? "today" : ""}" style="height:${Math.max(1.5, d.v / max * 100)}%" data-tip="${esc(d.tip)}"></div>`).join("")}</div><div class="chartx num">${items.map((d, i) => `<span>${i % passo === 0 ? esc(d.l) : ""}</span>`).join("")}</div>`;
}
function hbars(items, vazio) {
  const max = Math.max(...items.map(d => d.v), 1);
  return items.length ? `<div class="hb num">${items.map(d => `<div><b>${esc(d.l)}</b><span>${d.r}</span><i><u style="width:${Math.max(0, d.v) / max * 100}%"></u></i></div>`).join("")}</div>` : `<p class="empty">${vazio}</p>`;
}
const tipEl = document.createElement("div"); tipEl.id = "tip"; tipEl.hidden = true; document.body.append(tipEl);
document.addEventListener("pointerover", e => {
  const el = e.target.closest && e.target.closest("[data-tip]"); if (!el) { tipEl.hidden = true; return; }
  tipEl.textContent = el.dataset.tip; tipEl.hidden = false;
  const r = el.getBoundingClientRect(), w = tipEl.offsetWidth;
  tipEl.style.left = Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)) + "px";
  tipEl.style.top = Math.max(8, r.top - tipEl.offsetHeight - 6) + "px";
});
addEventListener("scroll", () => { tipEl.hidden = true; }, { passive: true });
function baixar(nome, texto, tipo = "text/csv;charset=utf-8") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nome;
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csv = linhas => "\ufeff" + linhas.map(l => l.map(c => { c = String(c ?? ""); return /[;"\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(";")).join("\r\n");
function statusUI() { const st = $("#status"); if (!st) return; st.className = "status " + (S.ready && S.online ? "on" : ""); st.lastElementChild.textContent = !S.ready ? "Conectando" : S.online ? "Ao vivo" : "Reconectando"; }

/* ---------- resumo financeiro de um período ---------- */
const icusto = i => i.custo != null ? i.custo : custoDe(i.produto_id);
function resumo(a, b) {
  const E = dados(a, b);
  const r = { n: 0, bruto: 0, desc: 0, taxas: 0, cmv: 0, desp: 0, perdas: 0, compras: 0, entrega: 0, nEnt: 0, itens: 0, pg: { dinheiro: 0, pix: 0, debito: 0, credito: 0 }, E };
  for (const v of E.vendas) {
    if (v.cancelada) continue; r.n++;
    for (const i of v.itens) { r.bruto += Math.round(i.quantidade * i.preco); r.cmv += Math.round(i.quantidade * icusto(i)); r.itens += +i.quantidade; }
    r.desc += v.desconto || 0; r.taxas += v.taxa_cartao || 0; r.pg[v.pagamento] = (r.pg[v.pagamento] || 0) + (v.total || 0);
    if (v.entrega) { r.nEnt++; r.entrega += v.taxa_entrega || 0; }
  }
  for (const e of E.despesas) if (!e.cancelada) r.desp += e.valor || 0;
  for (const c of E.compras) if (!c.cancelada) r.compras += c.total || 0;
  for (const x of E.ajustes) if (x.quantidade < 0) r.perdas += Math.round(-x.quantidade * (x.custo || 0));
  r.receita = r.bruto - r.desc + r.entrega; r.lucroBruto = r.receita - r.taxas - r.cmv; r.liquido = r.lucroBruto - r.desp - r.perdas;
  r.caixa = r.receita - r.taxas - r.compras - r.desp;
  return r;
}
function periodo() {
  const t = dkey(), d = new Date();
  if (S.per === "hoje") return [t, t];
  if (S.per === "7d") return [addDays(t, -6), t];
  if (S.per === "mes") return [t.slice(0, 8) + "01", t];
  if (S.per === "mesant") return [dkey(new Date(d.getFullYear(), d.getMonth() - 1, 1)), dkey(new Date(d.getFullYear(), d.getMonth(), 0))];
  return S.ini <= S.fim ? [S.ini, S.fim] : [S.fim, S.ini];
}
const anterior = (a, b) => [addDays(a, -ndias(a, b)), addDays(a, -1)];

/* ---------- nota de venda ---------- */
const notaNum = v => String(v.numero || "").padStart(5, "0");
function notaLinhas(v) {
  const L = [], e = v.entrega, sub = v.itens.reduce((s, i) => s + Math.round(i.quantidade * i.preco), 0);
  L.push({ t: "ROYAL CONVENIÊNCIA E TABACARIA", b: 1, c: 1, lg: 1 });
  if (S.cfg.telefone) L.push({ t: S.cfg.telefone, c: 1 }); if (S.cfg.endereco) L.push({ t: S.cfg.endereco, c: 1 });
  L.push({ hr: 1 }, { t: (e ? "NOTA DE ENTREGA Nº " : "NOTA DE VENDA Nº ") + notaNum(v), b: 1, c: 1 }, { t: `${kbr(v.d)}/${v.d.slice(0, 4)} às ${hhmm(v.t)}`, c: 1 });
  if (v.comanda_nome) L.push({ t: "Comanda: " + v.comanda_nome, c: 1 });
  if (e) {
    L.push({ hr: 1 }, { t: "ENTREGAR EM", b: 1 }, { t: e.end, b: 1, lg: 1 });
    if (e.ref) L.push({ t: "Referência: " + e.ref }); if (e.nome) L.push({ t: "Cliente: " + e.nome }); if (e.tel) L.push({ t: "Telefone: " + e.tel }); if (e.obs) L.push({ t: "Obs.: " + e.obs });
  }
  L.push({ hr: 1 });
  for (const i of v.itens) L.push({ t: `${num(i.quantidade)} x ${i.nome}`, r: brl(Math.round(i.quantidade * i.preco)) });
  L.push({ hr: 1 }, { t: "Subtotal", r: brl(sub) });
  if (v.desconto) L.push({ t: "Desconto", r: "- " + brl(v.desconto) });
  if (v.taxa_entrega) L.push({ t: "Taxa de entrega", r: brl(v.taxa_entrega) });
  L.push({ t: "TOTAL", r: brl(v.total), b: 1, lg: 1 }, { hr: 1 });
  if (e && !e.pago) {
    L.push({ t: "COBRAR NA ENTREGA: " + brl(v.total), b: 1 }, { t: "Pagamento: " + (PG[v.pagamento] || v.pagamento) });
    if (v.pagamento === "dinheiro" && e.troco > v.total) L.push({ t: `Cliente paga com ${brl(e.troco)}. Levar troco de ${brl(e.troco - v.total)}.`, b: 1 });
    if (v.pagamento === "pix" && S.cfg.chave_pix) L.push({ t: "Chave Pix: " + S.cfg.chave_pix });
    if (v.pagamento === "debito" || v.pagamento === "credito") L.push({ t: "Levar a maquininha." });
  } else L.push({ t: e ? "JÁ ESTÁ PAGO (" + (PG[v.pagamento] || v.pagamento) + "). Não cobrar." : "Pago em " + (PG[v.pagamento] || v.pagamento), b: 1 });
  if (v.cancelada) L.push({ t: "VENDA CANCELADA", b: 1, c: 1 });
  L.push({ hr: 1 }, { t: "Documento sem valor fiscal", c: 1 }, { t: "Obrigado pela preferência!", c: 1 });
  return L;
}
const notaTexto = L => L.map(l => l.hr ? "------------------------------" : (l.b ? "*" + l.t + "*" : l.t) + (l.r ? "  " + l.r : "")).join("\n");
function openNota(v) {
  const L = notaLinhas(v); S.notaTxt = notaTexto(L);
  openModal(`<h3>${v.entrega ? "Nota para o motoboy" : "Nota de venda"}</h3>
    <div class="nota num" id="nota-print">${L.map(l => l.hr ? "<hr>" : l.r ? `<div class="lr ${l.b ? "b" : ""} ${l.lg ? "lg" : ""}"><span>${esc(l.t)}</span><span>${esc(l.r)}</span></div>` : `<div class="${l.c ? "c" : ""} ${l.b ? "b" : ""} ${l.lg ? "lg" : ""}">${esc(l.t)}</div>`).join("")}</div>
    <div class="actions"><a class="btn gold" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(S.notaTxt)}">Enviar no WhatsApp</a></div>
    <div class="actions"><button class="btn" data-act="nota-copy">Copiar texto</button><button class="btn" data-act="nota-print">Imprimir</button><button class="btn" data-act="close">Fechar</button></div>`);
}
