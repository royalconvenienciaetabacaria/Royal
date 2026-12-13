"use strict";
/* Royal Gestão: telas, ações e início. */

/* ---------- leitura de código (bipe) ---------- */
const scanCtx = () => view === "vender" || view === "compras" ? view : (view === "comandas" && S.cmdOpen ? "comanda" : "estoque");
function onScan(text, ctx) {
  text = String(text).trim(); if (!text) return;
  if (!S.ready) return toast("Aguarde os dados carregarem.");
  let p = byCode(text);
  if (!p && ctx !== "estoque") {
    const m = search(text), n = text.toLowerCase();
    p = m.length === 1 ? m[0] : m.find(x => x.nome.toLowerCase() === n) || (m.filter(x => x.nome.toLowerCase().startsWith(n)).length === 1 ? m.find(x => x.nome.toLowerCase().startsWith(n)) : null);
    if (!p && m.length > 1) return toast("Mais de um produto com esse nome. Toque no certo na lista.");
  }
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
// mostra uma quantidade de ingrediente na unidade certa: ml quando o produto tem volume, senão unidades
const qtdTxt = (ins, q) => ins && ins.volume_ml ? num(Math.round(q * ins.volume_ml * 10) / 10) + " ml" : num(r3(q)) + " un";
function fichaResumo(itens) {
  let custo = 0, faz = Infinity;
  for (const r of itens) { const ins = S.prods.get(r.insumo_id); custo += r.quantidade * custoDe(r.insumo_id); faz = Math.min(faz, ins ? Math.max(0, Math.floor(est(ins) / r.quantidade)) : 0); }
  return { custo: Math.round(custo), faz: itens.length ? faz : 0 };
}
function openProd(p, o = {}) {
  const novo = !p, d0 = dono();
  p = p || { codigo: o.codigo || "", nome: o.nome || "", categoria: "", preco: 0, estoque: 0, minimo: 0, descricao: "", destaque: false, ativo: true, foto_url: null, volume_ml: null, receita: false };
  const custo0 = novo ? 0 : (S.custos[p.id] || 0), F = { blob: null, url: p.foto_url || "", mudou: false };
  const R = { on: !!p.receita, itens: (S.receitas.get(p.id) || []).map(x => ({ ...x })) }, R0 = JSON.stringify(R.itens);
  const s = openModal(`<h3>${novo ? "Novo produto" : "Editar produto"}</h3>
  <form id="pf" novalidate>
    <div class="ph"><div id="f-ph"></div><div class="acts"><button type="button" class="btn" id="f-foto"></button><button type="button" class="btn link" id="f-semfoto">Remover foto</button></div></div>
    <label for="f-codigo">Código de barras (bipe aqui)<input id="f-codigo" inputmode="numeric" autocomplete="off" value="${esc(p.codigo || "")}" placeholder="Bipe ou digite. Pode ficar vazio"></label>
    <label for="f-nome">Nome do produto<input id="f-nome" autocomplete="off" maxlength="120" value="${esc(p.nome)}" placeholder="Ex.: Heineken long neck 330 ml"></label>
    <label for="f-desc">Descrição (aparece no site)<textarea id="f-desc" maxlength="400" placeholder="Ex.: Unidade, sempre gelada.">${esc(p.descricao || "")}</textarea></label>
    <label for="f-cat">Categoria<input id="f-cat" list="cats" autocomplete="off" value="${esc(p.categoria)}" placeholder="Escolha ou digite"><datalist id="cats">${[...new Set([...CATS, ...prods().map(x => x.categoria).filter(Boolean)])].map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
    <label class="chk" for="f-rec" ${d0 ? "" : "hidden"}><input type="checkbox" id="f-rec" ${R.on ? "checked" : ""}>Feito na hora com outros produtos (copão, dose, drink)</label>
    <div class="ficha" id="f-ficha" hidden>
      <h2>Ficha técnica: o que vai em 1 unidade</h2>
      <div id="f-ins"></div>
      <label for="f-busca">Adicionar ingrediente<input id="f-busca" autocomplete="off" placeholder="Busque: whisky, energético, copo, gelo…"></label>
      <div class="sug" id="f-sug"></div>
      <p class="small muted">Para usar ml, o ingrediente precisa ter o conteúdo da unidade em ml no cadastro dele (ex.: whisky 1 L = 1000). Sem isso, a quantidade é em unidades.</p>
    </div>
    <div class="two">
      <label for="f-preco">Preço de venda (R$)<input id="f-preco" inputmode="decimal" value="${p.preco ? moneyIn(p.preco) : ""}" placeholder="0,00"></label>
      <label for="f-custo" ${d0 ? "" : "hidden"} id="f-custo-l">Custo (R$)<input id="f-custo" inputmode="decimal" value="${custo0 ? moneyIn(custo0) : ""}" placeholder="0,00"></label>
    </div>
    <div class="sum num" id="f-conta" ${d0 ? "" : "hidden"}></div>
    <div class="two" id="f-estq">
      ${novo ? `<label for="f-est">Estoque inicial<input id="f-est" inputmode="decimal" placeholder="0"></label>` : `<label for="f-estv">Estoque atual<input id="f-estv" value="${num(est(p))}" disabled></label>`}
      <label for="f-min">Avisar quando chegar a<input id="f-min" inputmode="decimal" value="${p.minimo ? num(p.minimo) : ""}" placeholder="0"></label>
    </div>
    <label for="f-vol" id="f-vol-l">Conteúdo de cada unidade em ml (opcional, para usar em copão e dose)<input id="f-vol" inputmode="decimal" value="${p.volume_ml ? num(p.volume_ml) : ""}" placeholder="Ex.: 1000 para whisky de 1 litro"></label>
    ${!d0 && p.receita ? `<p class="small muted">Feito na hora: o estoque vem dos ingredientes (${(S.receitas.get(p.id) || []).map(r => esc(qtdTxt(S.prods.get(r.insumo_id), r.quantidade) + " " + ((S.prods.get(r.insumo_id) || {}).nome || "?"))).join(", ")}).</p>` : ""}
    <label class="chk" for="f-ativo"><input type="checkbox" id="f-ativo" ${p.ativo !== false ? "checked" : ""}>Mostrar no site quando tiver estoque</label>
    <label class="chk" for="f-dest"><input type="checkbox" id="f-dest" ${p.destaque ? "checked" : ""}>Aparecer em Destaques no site</label>
    <p class="err" id="f-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">${novo ? "Cadastrar" : "Salvar"}</button></div>
    ${novo ? "" : `<div class="actions">${p.receita ? "" : `<button type="button" class="btn" id="f-aj">Ajustar estoque</button>`}${d0 ? `<button type="button" class="btn danger" id="f-del">Excluir produto</button>` : ""}</div>`}
  </form>`);
  const g = id => $("#" + id, s);
  const fotoUI = () => {
    g("f-ph").outerHTML = F.url ? `<img class="big" id="f-ph" src="${esc(F.url)}" alt="Foto do produto">` : `<div class="big" id="f-ph">Sem foto</div>`;
    g("f-foto").textContent = F.url ? "Trocar foto" : "Adicionar foto"; g("f-semfoto").hidden = !F.url;
  };
  fotoUI();
  g("f-foto").onclick = () => { S.fotoCb = async f => { try { F.blob = await shrink(f); F.url = URL.createObjectURL(F.blob); F.mudou = true; fotoUI(); } catch (err) { g("f-err").textContent = "Não consegui abrir essa imagem. Tente outra foto."; } }; $("#pf-in").click(); };
  g("f-semfoto").onclick = () => { F.blob = null; F.url = ""; F.mudou = true; fotoUI(); };
  // conta do lucro: custo digitado ou, na receita, a soma dos ingredientes
  const conta = () => {
    const v = parseMoney(g("f-preco").value), rs = fichaResumo(R.itens), c = R.on ? rs.custo : parseMoney(g("f-custo").value);
    if (!d0) return;
    g("f-conta").innerHTML = (R.on ? `<div><span>Custo de 1 unidade (ingredientes)</span><b>${brl(c)}</b></div>` : "") +
      (v > 0 ? `<div class="sub"><span>Lucro por unidade</span><span class="${v - c < 0 ? "neg" : ""}">${brl(v - c)} · ${Math.round((v - c) / v * 100)}% do preço</span></div>` : "") +
      (R.on && R.itens.length ? `<div><span class="muted">Dá para fazer com o estoque de agora</span><b>${rs.faz}</b></div>` : "");
  };
  const fichaUI = () => {
    g("f-ficha").hidden = !R.on; g("f-custo-l").hidden = !d0 || R.on; g("f-estq").hidden = R.on; g("f-vol-l").hidden = R.on;
    g("f-ins").innerHTML = R.itens.length ? `<ul class="list">${R.itens.map((r, i) => { const ins = S.prods.get(r.insumo_id) || { nome: "?" }, ml = !!ins.volume_ml;
      return `<li class="cline"><div class="grow"><b>${esc(ins.nome)}</b><span class="num"><span id="fc-${i}">${brl(Math.round(r.quantidade * custoDe(r.insumo_id)))}</span> · tem ${num(est(ins))} no estoque</span></div>
      <label class="fld" for="fi-${i}"><input id="fi-${i}" class="num" data-fi="${i}" inputmode="decimal" value="${ml ? num(Math.round(r.quantidade * ins.volume_ml * 10) / 10) : num(r3(r.quantidade))}" aria-label="Quantidade de ${esc(ins.nome)} em ${ml ? "ml" : "unidades"}">${ml ? "ml" : "un"}</label>
      <button type="button" class="x" data-fx="${i}" aria-label="Tirar ${esc(ins.nome)}">×</button></li>`; }).join("")}</ul>`
      : `<p class="empty">Nenhum ingrediente ainda. Busque abaixo: whisky, energético, gelo, copo, tampa, canudo.</p>`;
    conta();
  };
  g("f-rec").onchange = e => { R.on = e.target.checked; fichaUI(); if (R.on) g("f-busca").focus(); };
  // atualiza só a linha e a conta, sem redesenhar a lista enquanto a pessoa digita
  g("f-ins").addEventListener("input", e => {
    const i = e.target.dataset.fi; if (i == null) return; const r = R.itens[+i], ins = S.prods.get(r.insumo_id) || {}, v = parseDec(e.target.value);
    if (v > 0) { r.quantidade = ins.volume_ml ? v / ins.volume_ml : v; g("fc-" + i).textContent = brl(Math.round(r.quantidade * custoDe(r.insumo_id))); conta(); }
  });
  g("f-ins").addEventListener("click", e => { const b = e.target.closest("[data-fx]"); if (!b) return; e.preventDefault(); R.itens.splice(+b.dataset.fx, 1); fichaUI(); });
  g("f-busca").addEventListener("input", () => {
    const v = g("f-busca").value.trim(), m = v.length >= 2 ? search(v).filter(x => !x.receita && x.id !== p.id && !R.itens.some(r => r.insumo_id === x.id)).slice(0, 6) : [];
    g("f-sug").innerHTML = m.map(x => `<button type="button" data-fadd="${esc(x.id)}" style="align-items:center">${thumb(x, 1)}<span style="flex:1">${esc(x.nome)}</span><span class="small muted">${x.volume_ml ? num(x.volume_ml) + " ml" : "unidade"}</span></button>`).join("");
  });
  g("f-sug").addEventListener("click", e => {
    const b = e.target.closest("[data-fadd]"); if (!b) return; e.preventDefault();
    const x = S.prods.get(b.dataset.fadd); R.itens.push({ insumo_id: x.id, quantidade: x.volume_ml ? Math.min(1, 100 / x.volume_ml) : 1 });
    g("f-busca").value = ""; g("f-sug").innerHTML = ""; fichaUI(); const inp = g("fi-" + (R.itens.length - 1)); if (inp) { inp.focus(); inp.select(); }
  });
  g("f-custo").oninput = g("f-preco").oninput = conta; fichaUI();
  g("f-codigo").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); g("f-nome").focus(); } });
  (p.codigo || !novo ? g("f-nome") : g("f-codigo")).focus();
  g("pf").addEventListener("submit", async e => {
    e.preventDefault();
    const d = { codigo: g("f-codigo").value.trim() || null, nome: g("f-nome").value.trim(), descricao: g("f-desc").value.trim().slice(0, 400), categoria: g("f-cat").value.trim() || "Outros",
      preco: parseMoney(g("f-preco").value), minimo: Math.max(0, parseDec(g("f-min").value)), ativo: g("f-ativo").checked, destaque: g("f-dest").checked };
    if (d0) { d.receita = R.on; const vol = parseDec(g("f-vol").value); d.volume_ml = !R.on && vol > 0 ? vol : null; }
    const dup = d.codigo && byCode(d.codigo);
    if (!d.nome) return g("f-err").textContent = "Digite o nome do produto.";
    if (!d.preco) return g("f-err").textContent = "Digite o preço de venda.";
    if (dup && dup.id !== p.id) return g("f-err").textContent = `Este código já é do produto "${dup.nome}".`;
    if (R.on && !R.itens.length) return g("f-err").textContent = "Adicione os ingredientes da ficha técnica.";
    if (novo && !R.on) d.estoque = Math.max(0, parseDec(g("f-est").value));
    const sb2 = s.querySelector("button[type=submit]"); sb2.disabled = true; sb2.textContent = "Salvando…";
    try {
      let prod = await op.salvarProduto(novo ? null : p.id, d);
      if (F.mudou) {
        const velha = p.foto_url; let url = null;
        if (F.blob) url = await op.foto(F.blob, prod.id);
        prod = await op.salvarProduto(prod.id, { foto_url: url });
        if (velha) op.apagarFoto(velha);
      }
      if (d0 && R.on && (novo || !p.receita || JSON.stringify(R.itens) !== R0)) await op.salvarReceita(prod.id, R.itens);
      if (d0 && !R.on && p.receita) await op.salvarReceita(prod.id, []);
      const custo = parseMoney(g("f-custo").value);
      if (d0 && !R.on && (novo || custo !== custo0)) await op.salvarCusto(prod.id, custo);
      const atual = await sb.from("produtos").select("*").eq("id", prod.id).maybeSingle(); if (atual.data) S.prods.set(prod.id, atual.data);
      closeModal(); toast(novo ? "Produto cadastrado." : "Produto salvo."); refresh();
      if (o.then) o.then(S.prods.get(prod.id) || prod); else focusScan();
    } catch (err) { sb2.disabled = false; sb2.textContent = novo ? "Cadastrar" : "Salvar"; g("f-err").textContent = msgErro(err); }
  });
  if (!novo) {
    if (g("f-aj")) g("f-aj").onclick = () => openAjuste(p);
    if (g("f-del")) g("f-del").onclick = async () => {
      const usado = [...S.receitas.entries()].filter(([, its]) => its.some(r => r.insumo_id === p.id)).map(([pid]) => (S.prods.get(pid) || {}).nome).filter(Boolean);
      if (usado.length) return g("f-err").textContent = `Este produto é ingrediente de: ${usado.join(", ")}. Tire ele dessas fichas antes de excluir.`;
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
  if (p.receita) return toast("Copão, dose e drink não entram em compras. Dê entrada nos ingredientes (whisky, energético, copo…).", true);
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

