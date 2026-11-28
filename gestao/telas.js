"use strict";
/* Royal Gestão: telas, ações e início. */

/* ---------- leitura de código (bipe) ---------- */
const scanCtx = () => view === "vender" || view === "compras" ? view : (view === "comandas" && S.cmdOpen ? "comanda" : "estoque");
function onScan(text, ctx) {
  text = String(text).trim(); if (!text) return;
  if (!S.ready) return toast("Aguarde os dados carregarem.");
  let p = byCode(text);
  if (!p && ctx !== "estoque") { const m = search(text); if (m.length === 1) p = m[0]; }
  if (p) return picked(p, ctx);
  const isCode = /^\d{4,}$/.test(text);
  if (ctx === "estoque") { if (isCode) openProd(null, { codigo: text }); return; }
  if (ctx === "compras" && !dono()) return;
  ask("Produto não cadastrado", isCode ? `O código ${text} ainda não está no estoque.` : `Não encontrei "${text}" no estoque.`, "Cadastrar agora").then(sim => {
    if (sim) openProd(null, { codigo: isCode ? text : "", nome: isCode ? "" : text, then: np => picked(np, ctx) }); else focusScan();
  });
}
function picked(p, ctx) {
  const inp = $("[data-scan]"); if (inp) { inp.value = ""; inp.classList.remove("flash"); void inp.offsetWidth; inp.classList.add("flash"); }
  const sug = $("#sug"); if (sug) sug.innerHTML = "";
  if (ctx === "vender") addCart(p); else if (ctx === "compras") addCompra(p); else if (ctx === "comanda") addCmdItem(p); else openProd(p);
  if (ctx !== "estoque") focusScan();
}
function scanBox(label, ph) {
  const foto = "BarcodeDetector" in window ? `<button type="button" class="btn" data-act="foto">Ler por foto</button>` : "";
  return `<div class="scan"><label for="scan-in">${label}<div class="scanrow"><input id="scan-in" data-scan autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="${ph}">${foto}</div></label></div><div class="sug" id="sug"></div>`;
}
function wireScan(ctx) {
  const inp = $("[data-scan]"), sug = $("#sug");
  inp.addEventListener("input", () => {
    if (ctx === "estoque") { refresh(); return; }
    const v = inp.value.trim(), m = v.length >= 2 && !/^\d{6,}$/.test(v) ? search(v).slice(0, 6) : [];
    sug.innerHTML = m.map(p => `<button type="button" data-act="pick" data-id="${esc(p.id)}" style="align-items:center">${thumb(p, 1)}<span style="flex:1">${esc(p.nome)}</span><span class="num">${ctx === "compras" ? stPill(p) : brl(p.preco)}</span></button>`).join("");
  });
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); onScan(inp.value, ctx); } });
  focusScan();
}
// leitor USB/Bluetooth digitando sem nenhum campo selecionado
let buf = "", bufT = 0;
document.addEventListener("keydown", e => {
  if (!S.ready || modalOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
  const n = Date.now(); if (n - bufT > 300) buf = ""; bufT = n;
  if (e.key === "Enter") { if (buf.length >= 4) { const c = buf; buf = ""; onScan(c, scanCtx()); } buf = ""; }
  else if (e.key.length === 1) buf += e.key;
});
$("#foto-in").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const r = await new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"] }).detect(bmp);
    if (r.length) onScan(r[0].rawValue, scanCtx()); else toast("Não consegui ler o código na foto. Tente mais perto e com boa luz.", true);
  } catch (err) { toast("Este aparelho não lê código por foto. Use o leitor ou digite o código.", true); }
});
$("#pf-in").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f && S.fotoCb) S.fotoCb(f); });

/* ---------- produto: cadastro e ajuste ---------- */
function openProd(p, o = {}) {
  const novo = !p, d0 = dono();
  p = p || { codigo: o.codigo || "", nome: o.nome || "", categoria: "", preco: 0, estoque: 0, minimo: 0, descricao: "", destaque: false, ativo: true, foto_url: null };
  const custo0 = novo ? 0 : custoDe(p.id), F = { blob: null, url: p.foto_url || "", mudou: false };
  const s = openModal(`<h3>${novo ? "Novo produto" : "Editar produto"}</h3>
  <form id="pf" novalidate>
    <div class="ph"><div id="f-ph"></div><div class="acts"><button type="button" class="btn" id="f-foto"></button><button type="button" class="btn link" id="f-semfoto">Remover foto</button></div></div>
    <label for="f-codigo">Código de barras (bipe aqui)<input id="f-codigo" inputmode="numeric" autocomplete="off" value="${esc(p.codigo || "")}" placeholder="Bipe ou digite. Pode ficar vazio"></label>
    <label for="f-nome">Nome do produto<input id="f-nome" autocomplete="off" maxlength="120" value="${esc(p.nome)}" placeholder="Ex.: Heineken long neck 330 ml"></label>
    <label for="f-desc">Descrição (aparece no site)<textarea id="f-desc" maxlength="400" placeholder="Ex.: Unidade, sempre gelada.">${esc(p.descricao || "")}</textarea></label>
    <label for="f-cat">Categoria<input id="f-cat" list="cats" autocomplete="off" value="${esc(p.categoria)}" placeholder="Escolha ou digite"><datalist id="cats">${[...new Set([...CATS, ...prods().map(x => x.categoria).filter(Boolean)])].map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
    <div class="two">
      <label for="f-preco">Preço de venda (R$)<input id="f-preco" inputmode="decimal" value="${p.preco ? moneyIn(p.preco) : ""}" placeholder="0,00"></label>
      <label for="f-custo" ${d0 ? "" : "hidden"}>Custo (R$)<input id="f-custo" inputmode="decimal" value="${custo0 ? moneyIn(custo0) : ""}" placeholder="0,00"></label>
    </div>
    <p class="small muted" id="f-margem" ${d0 ? "" : "hidden"}></p>
    <div class="two">
      ${novo ? `<label for="f-est">Estoque inicial<input id="f-est" inputmode="decimal" placeholder="0"></label>` : `<label for="f-estv">Estoque atual<input id="f-estv" value="${num(est(p))}" disabled></label>`}
      <label for="f-min">Avisar quando chegar a<input id="f-min" inputmode="decimal" value="${p.minimo ? num(p.minimo) : ""}" placeholder="0"></label>
    </div>
    <label class="chk" for="f-ativo"><input type="checkbox" id="f-ativo" ${p.ativo !== false ? "checked" : ""}>Mostrar no site quando tiver estoque</label>
    <label class="chk" for="f-dest"><input type="checkbox" id="f-dest" ${p.destaque ? "checked" : ""}>Aparecer em Destaques no site</label>
    <p class="err" id="f-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">${novo ? "Cadastrar" : "Salvar"}</button></div>
    ${novo ? "" : `<div class="actions"><button type="button" class="btn" id="f-aj">Ajustar estoque</button>${d0 ? `<button type="button" class="btn danger" id="f-del">Excluir produto</button>` : ""}</div>`}
  </form>`);
  const g = id => $("#" + id, s);
  const fotoUI = () => {
    g("f-ph").outerHTML = F.url ? `<img class="big" id="f-ph" src="${esc(F.url)}" alt="Foto do produto">` : `<div class="big" id="f-ph">Sem foto</div>`;
    g("f-foto").textContent = F.url ? "Trocar foto" : "Adicionar foto"; g("f-semfoto").hidden = !F.url;
  };
  fotoUI();
  g("f-foto").onclick = () => { S.fotoCb = async f => { try { F.blob = await shrink(f); F.url = URL.createObjectURL(F.blob); F.mudou = true; fotoUI(); } catch (err) { g("f-err").textContent = "Não consegui abrir essa imagem. Tente outra foto."; } }; $("#pf-in").click(); };
  g("f-semfoto").onclick = () => { F.blob = null; F.url = ""; F.mudou = true; fotoUI(); };
  const margem = () => { const c = parseMoney(g("f-custo").value), v = parseMoney(g("f-preco").value); g("f-margem").textContent = v > 0 ? `Lucro por unidade: ${brl(v - c)} (${Math.round((v - c) / v * 100)}% do preço)` : ""; };
  g("f-custo").oninput = g("f-preco").oninput = margem; margem();
  g("f-codigo").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); g("f-nome").focus(); } });
  (p.codigo || !novo ? g("f-nome") : g("f-codigo")).focus();
  g("pf").addEventListener("submit", async e => {
    e.preventDefault();
    const d = { codigo: g("f-codigo").value.trim() || null, nome: g("f-nome").value.trim(), descricao: g("f-desc").value.trim().slice(0, 400), categoria: g("f-cat").value.trim() || "Outros",
      preco: parseMoney(g("f-preco").value), minimo: Math.max(0, parseDec(g("f-min").value)), ativo: g("f-ativo").checked, destaque: g("f-dest").checked };
    const dup = d.codigo && byCode(d.codigo);
    if (!d.nome) return g("f-err").textContent = "Digite o nome do produto.";
    if (!d.preco) return g("f-err").textContent = "Digite o preço de venda.";
    if (dup && dup.id !== p.id) return g("f-err").textContent = `Este código já é do produto "${dup.nome}".`;
    if (novo) d.estoque = Math.max(0, parseDec(g("f-est").value));
    const sb2 = s.querySelector("button[type=submit]"); sb2.disabled = true; sb2.textContent = "Salvando…";
    try {
      let prod = await op.salvarProduto(novo ? null : p.id, d);
      if (F.mudou) {
        const velha = p.foto_url; let url = null;
        if (F.blob) url = await op.foto(F.blob, prod.id);
        prod = await op.salvarProduto(prod.id, { foto_url: url });
        if (velha) op.apagarFoto(velha);
      }
      const custo = parseMoney(g("f-custo").value);
      if (d0 && (novo || custo !== custo0)) await op.salvarCusto(prod.id, custo);
      closeModal(); toast(novo ? "Produto cadastrado." : "Produto salvo."); refresh();
      if (o.then) o.then(prod); else focusScan();
    } catch (err) { sb2.disabled = false; sb2.textContent = novo ? "Cadastrar" : "Salvar"; g("f-err").textContent = msgErro(err); }
  });
  if (!novo) {
    g("f-aj").onclick = () => openAjuste(p);
    if (g("f-del")) g("f-del").onclick = async () => {
      if (!await ask("Excluir produto", `"${p.nome}" sai do estoque e do site. As vendas antigas continuam no histórico.`, "Excluir", true)) return;
      try { await op.excluirProduto(p.id); if (p.foto_url) op.apagarFoto(p.foto_url); toast("Produto excluído."); refresh(); } catch (err) { fail(err); }
    };
  }
}
function openAjuste(p) {
  const s = openModal(`<h3>Ajustar estoque</h3><p><b>${esc(p.nome)}</b><br><span class="muted">Estoque atual: ${num(est(S.prods.get(p.id) || p))}</span></p>
  <form id="af" novalidate>
    <label for="a-mot">Motivo<select id="a-mot"><option value="perda">Perda ou quebra (retirar)</option><option value="consumo">Consumo próprio (retirar)</option><option value="contagem">Contagem: informar a quantidade real</option></select></label>
    <label for="a-q"><span id="a-ql">Quantidade a retirar</span><input id="a-q" inputmode="decimal" placeholder="0"></label>
    <p class="err" id="a-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">Confirmar ajuste</button></div>
  </form>`);
  $("#a-mot", s).onchange = e => $("#a-ql", s).textContent = e.target.value === "contagem" ? "Quantidade real na prateleira" : "Quantidade a retirar";
  $("#a-q", s).focus();
  $("#af", s).addEventListener("submit", async e => {
    e.preventDefault();
    const m = $("#a-mot", s).value, raw = $("#a-q", s).value.trim(), q = parseDec(raw);
    if (raw === "" || q < 0 || (m !== "contagem" && q === 0)) return $("#a-err", s).textContent = "Digite a quantidade.";
    try { await op.ajustar(p.id, m, q); closeModal(); toast("Estoque ajustado."); } catch (err) { $("#a-err", s).textContent = msgErro(err); }
  });
}

/* ---------- vender ---------- */
function addCart(p) {
  const l = S.cart.find(c => c.pid === p.id);
  if (l) l.q = r3(l.q + 1); else S.cart.push({ pid: p.id, nome: p.nome, preco: p.preco, q: 1 });
  saveDraft(); renderCart();
}
function saveDraft() { if (!S.cart.length) S.cartCmd = null; lsSet("royal-cart", { cart: S.cart, cmd: S.cartCmd }); }
function loadDraft() { const d = lsGet("royal-cart"); if (d && Array.isArray(d.cart)) { S.cart = d.cart.filter(l => l && S.prods.has(l.pid) && l.q > 0); S.cartCmd = S.cart.length ? d.cmd : null; } }
const cartSub = () => S.cart.reduce((s, l) => s + Math.round(l.q * l.preco), 0);
function renderCart() {
  const el = $("#cart"); if (!el) return;
  el.innerHTML = S.cart.length ? `<ul class="list">${S.cart.map((l, i) => { const p = S.prods.get(l.pid); const falta = p && l.q > est(p);
    return `<li class="cline">${thumb(p || l, 1)}<div class="grow"><b>${esc(l.nome)}</b><span class="num">${brl(l.preco)} cada${falta ? ` · <span style="color:var(--warn)">só ${num(est(p))} no estoque</span>` : ""}</span></div>
    <div class="step"><button type="button" data-act="c-dec" data-i="${i}" aria-label="Diminuir">−</button><input id="cq-${i}" class="num" data-ch="c-q" data-i="${i}" inputmode="decimal" value="${num(l.q)}" aria-label="Quantidade de ${esc(l.nome)}"><button type="button" data-act="c-inc" data-i="${i}" aria-label="Aumentar">+</button></div>
    <div class="right num"><b id="ct-${i}">${brl(Math.round(l.q * l.preco))}</b></div><button class="x" data-act="c-del" data-i="${i}" aria-label="Remover ${esc(l.nome)}">×</button></li>`; }).join("")}</ul>`
    : `<p class="empty">Carrinho vazio. Bipe um produto para começar a venda.</p>`;
  renderPay();
}
function renderPay() {
  if (!$("#pay")) return;
  const cb = $("#cmd-bar"), cc = S.cartCmd && S.cmds.get(S.cartCmd); cb.hidden = !S.cartCmd;
  if (S.cartCmd) $("#cmd-bar-t").textContent = "Cobrando a comanda " + (cc ? cc.nome : "");
  const sub = cartSub(), desc = Math.min(parseMoney($("#v-desc").value), sub), tEnt = S.ent ? parseMoney($("#e-taxa").value) : 0, total = sub - desc + tEnt;
  $("#p-sub").textContent = brl(sub); $("#p-total").textContent = brl(total);
  $("#ent-f").hidden = !S.ent; $("#ent-t").setAttribute("aria-pressed", S.ent); $("#p-ent").hidden = !S.ent; $("#p-entv").textContent = brl(tEnt);
  $("#p-rec").hidden = S.pg !== "dinheiro";
  const rec = parseMoney($("#v-rec").value);
  $("#p-troco").textContent = rec > total ? "Troco: " + brl(rec - total) : (rec && rec < total ? "Faltam " + brl(total - rec) : "");
  const pct = +({ debito: S.cfg.taxa_debito, credito: S.cfg.taxa_credito, pix: S.cfg.taxa_pix }[S.pg] || 0), taxa = Math.round(total * pct / 100);
  $("#p-taxa").textContent = taxa && dono() ? `Taxa da maquininha: ${brl(taxa)}. Você recebe ${brl(total - taxa)}.` : "";
  const b = $("#v-fim"); b.disabled = !S.cart.length || S.vendendo; b.textContent = S.vendendo ? "Salvando…" : S.cart.length ? `Finalizar venda · ${brl(total)}` : "Finalizar venda";
  document.querySelectorAll("[data-pg]").forEach(c => c.setAttribute("aria-pressed", c.dataset.pg === S.pg));
}
async function finalizar() {
  if (!S.cart.length || !S.ready || S.vendendo) return;
  if (S.cartCmd && !S.cmds.has(S.cartCmd)) { S.cartCmd = null; saveDraft(); renderPay(); return toast("Essa comanda já foi fechada ou cancelada por outra pessoa. Confira o carrinho e finalize como venda normal.", true); }
  const sub = cartSub(), desc = Math.min(parseMoney($("#v-desc").value), sub), tEnt = S.ent ? parseMoney($("#e-taxa").value) : 0;
  const p = { pagamento: S.pg, desconto: desc, taxa_entrega: tEnt, comanda_id: S.cartCmd || null, itens: S.cart.map(l => ({ produto_id: l.pid, nome: l.nome, quantidade: l.q, preco: l.preco })) };
  if (S.ent) {
    const g = id => $("#" + id).value.trim(), rec = parseMoney($("#v-rec").value), total = sub - desc + tEnt;
    if (!g("e-end")) { toast("Digite o endereço da entrega.", true); $("#e-end").focus(); return; }
    p.entrega = { nome: g("e-nome"), tel: g("e-tel"), end: g("e-end"), ref: g("e-ref"), obs: g("e-obs"), pago: $("#e-pago").checked, troco: S.pg === "dinheiro" && rec > total ? rec : 0 };
  }
  const itens = S.cart.slice(); S.vendendo = true; renderPay();
  try {
    const r = await op.venda(p);
    atualizarRegistro("vendas", r.id).then(refresh).catch(console.error);
    sb.from("produtos").select("*").in("id", itens.map(l => l.pid).filter(Boolean)).then(({ data }) => { (data || []).forEach(x => S.prods.set(x.id, x)); refresh(); });
    if (S.cartCmd) S.cmds.delete(S.cartCmd);
    S.cart = []; S.cartCmd = null; saveDraft(); $("#v-desc").value = ""; $("#v-rec").value = "";
    if (S.ent) { for (const k of ["e-nome", "e-tel", "e-end", "e-ref", "e-obs", "e-taxa"]) $("#" + k).value = ""; $("#e-pago").checked = false; S.ent = false; }
    S.vendendo = false; renderCart(); toast(`Venda nº ${r.numero} de ${brl(r.total)} registrada.`);
    if (p.entrega) {
      const v = { ...p, id: r.id, numero: r.numero, total: r.total, t: Date.parse(r.criado_em), d: dkey(new Date(r.criado_em)), comanda_nome: null,
        itens: p.itens.map(i => ({ nome: i.nome, quantidade: i.quantidade, preco: i.preco })) };
      openNota(v);
    } else focusScan();
  } catch (err) { S.vendendo = false; renderPay(); fail(err); if (/comanda/.test(String(err.message))) { S.cartCmd = null; saveDraft(); renderPay(); } }
}

/* ---------- compras ---------- */
function addCompra(p) {
  const l = S.compra.find(c => c.pid === p.id);
  if (l) l.q = r3(l.q + 1); else S.compra.push({ pid: p.id, nome: p.nome, q: 1, custo: custoDe(p.id) });
  renderCompra();
}
const compraTot = () => S.compra.reduce((s, l) => s + Math.round(l.q * l.custo), 0);
function renderCompra() {
  const el = $("#cp"); if (!el) return;
  el.innerHTML = S.compra.length ? `<ul class="list">${S.compra.map((l, i) => `<li class="cline"><div class="grow"><b>${esc(l.nome)}</b></div>
    <label class="fld" for="pq-${i}">Quantidade<input id="pq-${i}" class="num" data-ch="p-q" data-i="${i}" inputmode="decimal" value="${num(l.q)}"></label>
    <label class="fld" for="pc-${i}">Custo unit. (R$)<input id="pc-${i}" class="num" data-ch="p-c" data-i="${i}" inputmode="decimal" value="${moneyIn(l.custo)}"></label>
    <div class="right num"><b id="pt-${i}">${brl(Math.round(l.q * l.custo))}</b></div><button class="x" data-act="p-del" data-i="${i}" aria-label="Remover ${esc(l.nome)}">×</button></li>`).join("")}</ul>`
    : `<p class="empty">Bipe os produtos que chegaram para dar entrada no estoque.</p>`;
  compraSum();
}
function compraSum() { const b = $("#cp-fim"); if (!b) return; b.disabled = !S.compra.length; b.textContent = S.compra.length ? `Registrar entrada · ${brl(compraTot())}` : "Registrar entrada"; }
async function fecharCompra() {
  if (!S.compra.length) return;
  const b = $("#cp-fim"); b.disabled = true; b.textContent = "Salvando…";
  try {
    await op.compra({ fornecedor: $("#cp-forn").value.trim(), itens: S.compra.map(l => ({ produto_id: l.pid, nome: l.nome, quantidade: l.q, custo: l.custo })) });
    S.compra = []; $("#cp-forn").value = ""; renderCompra(); toast("Entrada registrada. Estoque e custo atualizados.");
    carregarJanela().then(refresh).catch(console.error);
  } catch (err) { fail(err); compraSum(); }
}

/* ---------- despesas ---------- */
function openDespesa() {
  const s = openModal(`<h3>Lançar despesa</h3><form id="df" novalidate>
    <label for="d-desc">Descrição<input id="d-desc" autocomplete="off" placeholder="Ex.: Conta de luz de novembro"></label>
    <div class="two"><label for="d-cat">Tipo<select id="d-cat">${DESP.map(c => `<option>${c}</option>`).join("")}</select></label>
    <label for="d-val">Valor (R$)<input id="d-val" inputmode="decimal" placeholder="0,00"></label></div>
    <label for="d-data">Data<input id="d-data" type="date" value="${dkey()}" max="${dkey()}"></label>
    <p class="err" id="d-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">Lançar</button></div></form>`);
  $("#d-desc", s).focus();
  $("#df", s).addEventListener("submit", async e => {
    e.preventDefault();
    const valor = parseMoney($("#d-val", s).value), descricao = $("#d-desc", s).value.trim(), categoria = $("#d-cat", s).value, data = $("#d-data", s).value || dkey();
    if (!valor) return $("#d-err", s).textContent = "Digite o valor.";
    try { await op.despesa({ data, descricao: descricao || categoria, categoria, valor }); closeModal(); toast("Despesa lançada."); carregarJanela().then(refresh).catch(console.error); } catch (err) { $("#d-err", s).textContent = msgErro(err); }
  });
}

/* ---------- comandas ---------- */
const cmdTotal = c => c.itens.reduce((s, x) => s + Math.round(x.quantidade * x.preco), 0);
const desde = t => { const m = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 60000)); return m < 60 ? m + " min" : Math.floor(m / 60) + "h" + (m % 60 ? z2(m % 60) : ""); };
function abrirCmd(id) { S.cmdOpen = id; if (view === "comandas") go(); else location.hash = "#comandas"; }
function novaCmd() {
  const s = openModal(`<h3>Nova comanda</h3><form id="nc-f" novalidate>
    <label for="nc-nome">Nome ou mesa<input id="nc-nome" autocomplete="off" maxlength="40" placeholder="Ex.: Mesa 3 ou João"></label>
    <label for="nc-obs">Observação<input id="nc-obs" autocomplete="off" maxlength="80" placeholder="Opcional"></label><p class="err" id="nc-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">Abrir comanda</button></div></form>`);
  $("#nc-nome", s).focus();
  $("#nc-f", s).addEventListener("submit", async e => {
    e.preventDefault();
    const nome = $("#nc-nome", s).value.trim(); if (!nome) return $("#nc-err", s).textContent = "Dê um nome à comanda.";
    try { const c = await op.novaComanda(nome, $("#nc-obs", s).value.trim()); closeModal(); abrirCmd(c.id); } catch (err) { $("#nc-err", s).textContent = msgErro(err); }
  });
}
async function addCmdItem(p) {
  if (!S.cmds.has(S.cmdOpen)) return;
  try { await op.addItemComanda(S.cmdOpen, p); toast("+1 " + p.nome); refresh(); } catch (err) { fail(err); }
}

