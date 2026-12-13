"use strict";
/* Royal Gestão: páginas, navegação, ações e sessão. */

/* ---------- telas ---------- */
const loading = () => `<p class="empty">Carregando dados…</p>`;
const perBar = () => `<div class="chips" role="group" aria-label="Período">${[["hoje", "Hoje"], ["7d", "7 dias"], ["mes", "Este mês"], ["mesant", "Mês passado"], ["custom", "Outro período"]].map(([k, l]) => `<button type="button" class="chip" data-act="per" data-per="${k}" aria-pressed="false">${l}</button>`).join("")}</div>
  <div class="two" id="fin-datas" hidden><label for="fin-ini">De<input type="date" id="fin-ini" value="${S.ini}"></label><label for="fin-fim">Até<input type="date" id="fin-fim" value="${S.fim}"></label></div>`;
function perAfter() { const ch = () => { S.ini = $("#fin-ini").value || dkey(); S.fim = $("#fin-fim").value || dkey(); refresh(); }; $("#fin-ini").onchange = $("#fin-fim").onchange = ch; }
function perRefresh(carregando) {
  document.querySelectorAll("[data-per]").forEach(c => c.setAttribute("aria-pressed", c.dataset.per === S.per));
  $("#fin-datas").hidden = S.per !== "custom";
  $("#notices").innerHTML = carregando ? `<div class="notice info">Buscando os dados desse período…</div>` : "";
}
const cmdCard = () => { const cs = [...S.cmds.values()]; if (!cs.length) return `<p class="empty">Nenhuma comanda aberta.</p>`; return `<p class="num"><b>${cs.length}</b> ${cs.length === 1 ? "comanda aberta" : "comandas abertas"} · ${brl(cs.reduce((s, c) => s + cmdTotal(c), 0))} a receber</p>`; };
const lowList = n => { const low = prods().filter(p => p.ativo !== false && stState(p) !== "ok").sort((a, b) => est(a) - est(b)).slice(0, n); return low.length ? `<ul class="list">${low.map(p => `<li>${thumb(p, 1)}<div class="grow"><b>${esc(p.nome)}</b><span>${esc(p.categoria || "")}</span></div>${stPill(p)}</li>`).join("")}</ul>` : `<p class="empty">Nenhum produto em falta.</p>`; };

const V = {};
V.espera = { mount: () => `<p class="empty">Carregando…</p>`, refresh() {} };
V.login = {
  mount: () => `<div class="loginbox"><section class="card">
    <div class="logo"><img src="${SB_URL}/storage/v1/object/public/site/logo.webp" alt="Royal" width="120" height="161"><b>ROYAL</b><span class="small muted">Sistema da loja</span></div>
    <form id="lg-f" novalidate>
      <label for="lg-u">Usuário<input id="lg-u" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      <label for="lg-s">Senha<input id="lg-s" type="password" autocomplete="current-password"></label>
      <p class="err" id="lg-err">${esc(S.msgLogin || "")}</p><button class="btn gold big" type="submit">Entrar</button></form>
    <p class="small muted" style="text-align:center">Quem cria os acessos é o dono da loja. Peça seu usuário e senha a ele.</p></section></div>`,
  after() {
    $("#lg-u").focus();
    $("#lg-f").addEventListener("submit", async e => {
      e.preventDefault();
      const err = $("#lg-err"), b = e.target.querySelector("button"), login = normLogin($("#lg-u").value), senha = $("#lg-s").value;
      if (!login || !senha) return err.textContent = "Digite usuário e senha.";
      b.disabled = true; b.textContent = "Entrando…"; S.msgLogin = "";
      const { error } = await sb.auth.signInWithPassword({ email: login + "@" + DOMINIO, password: senha });
      b.disabled = false; b.textContent = "Entrar";
      if (error) { $("#lg-s").value = ""; err.textContent = /banned/i.test(error.message) ? "Este acesso está desativado. Fale com o dono." : /Invalid login/i.test(error.message) ? "Usuário ou senha incorretos." : msgErro(error); return; }
      await iniciarSessao();
    });
  },
  refresh() {}
};
V.setup = {
  mount: () => `<div class="loginbox"><section class="card">
    <div class="logo"><img src="${SB_URL}/storage/v1/object/public/site/logo.webp" alt="Royal" width="120" height="161"><b>ROYAL</b><span class="small muted">Primeira configuração</span></div>
    <p class="small muted">Crie a conta do dono. Use o código de configuração que você recebeu. Ele só funciona uma vez.</p>
    <form id="su-f" novalidate>
      <label for="su-c">Código de configuração<input id="su-c" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
      <label for="su-n">Seu nome<input id="su-n" autocomplete="name" maxlength="40"></label>
      <label for="su-u">Usuário para entrar<input id="su-u" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Ex.: vitor"></label>
      <label for="su-s">Senha (mínimo 6 caracteres)<input id="su-s" type="password" autocomplete="new-password"></label>
      <label for="su-s2">Repita a senha<input id="su-s2" type="password" autocomplete="new-password"></label>
      <p class="err" id="su-err"></p><button class="btn gold big" type="submit">Criar conta do dono</button></form></section></div>`,
  after() {
    $("#su-c").focus();
    $("#su-n").addEventListener("input", () => { const u = $("#su-u"); if (!u.dataset.mexeu) u.value = normLogin($("#su-n").value.split(" ")[0]); });
    $("#su-u").addEventListener("input", e => e.target.dataset.mexeu = "1");
    $("#su-f").addEventListener("submit", async e => {
      e.preventDefault();
      const err = $("#su-err"), b = e.target.querySelector("button[type=submit]");
      const codigo = $("#su-c").value.trim(), nome = $("#su-n").value.trim(), login = normLogin($("#su-u").value), senha = $("#su-s").value;
      if (!codigo) return err.textContent = "Digite o código de configuração.";
      if (!nome) return err.textContent = "Digite seu nome.";
      if (login.length < 2) return err.textContent = "Digite um usuário com pelo menos 2 letras.";
      if (senha.length < 6) return err.textContent = "A senha precisa ter pelo menos 6 caracteres.";
      if (senha !== $("#su-s2").value) return err.textContent = "As duas senhas estão diferentes.";
      b.disabled = true; b.textContent = "Criando…";
      try {
        await op.equipe("setup", { codigo, nome, login, senha });
        const { error } = await sb.auth.signInWithPassword({ email: login + "@" + DOMINIO, password: senha });
        if (error) throw error;
        await iniciarSessao(); toast("Conta do dono criada. Bem-vindo, " + nome.split(" ")[0] + ".");
      } catch (x) { b.disabled = false; b.textContent = "Criar conta do dono"; err.textContent = msgErro(x); }
    });
  },
  refresh() {}
};

V.inicioF = {
  mount: () => `<section class="card"><div class="head"><h2>Seu caixa de hoje</h2><a class="btn gold" href="#vender">Vender</a></div><div id="fx"></div></section>
    <section class="card"><div class="head"><h2>Comandas</h2><a class="btn link" href="#comandas">Abrir comandas</a></div><div id="fc"></div></section>
    <section class="card"><div class="head"><h2>Entregas a fazer</h2><a class="btn link" href="#vender">Ver no caixa</a></div><div id="fe"></div></section>
    <section class="card"><div class="head"><h2>Repor estoque</h2><a class="btn link" href="#estoque">Ver estoque</a></div><div id="low"></div></section>`,
  refresh() {
    if (!S.ready) { $("#fx").innerHTML = loading(); return; }
    const t = dkey(), vs = dados(t, t).vendas.filter(v => !v.cancelada && v.vendedor_id === S.user.id), tot = vs.reduce((s, v) => s + (v.total || 0), 0), pg = {};
    for (const v of vs) pg[v.pagamento] = (pg[v.pagamento] || 0) + (v.total || 0);
    $("#fx").innerHTML = vs.length ? `<div class="tiles"><div class="tile hero"><small>Você vendeu</small><b class="num">${brl(tot)}</b><em>${vs.length} ${vs.length === 1 ? "venda" : "vendas"}</em></div>
      <div class="tile"><small>Dinheiro no caixa</small><b class="num">${brl(pg.dinheiro || 0)}</b><em>das suas vendas</em></div></div>
      <ul class="list num">${Object.keys(PG).map(k => `<li><div class="grow"><b>${PG[k]}</b></div><div class="right"><b>${brl(pg[k] || 0)}</b></div></li>`).join("")}</ul>
      <p class="small muted">Use para conferir o caixa no fim do turno.</p>` : `<p class="empty">Você ainda não vendeu hoje.</p>`;
    $("#fc").innerHTML = cmdCard();
    $("#fe").innerHTML = entregasLista(true);
    $("#low").innerHTML = lowList(10);
  }
};
function entregasLista(soPend) {
  const t = dkey(), es = dados(addDays(t, -1), t).vendas.filter(v => v.entrega && !v.cancelada && (!soPend || v.entrega_status !== "entregue"));
  return es.length ? `<ul class="list">${es.map(v => `<li class="cline"><div class="grow"><b>${esc(v.entrega.end)}</b><span class="num">${kbr(v.d)} às ${hhmm(v.t)}${v.entrega.nome ? " · " + esc(v.entrega.nome) : ""} · ${brl(v.total)}${nomePessoa(v.vendedor_id) ? " · " + esc(nomePessoa(v.vendedor_id)) : ""}</span></div>
    <span class="pill ${v.entrega_status === "entregue" ? "ok" : "low"}">${v.entrega_status === "entregue" ? "Entregue" : "A entregar"}</span>
    <button class="btn" data-act="nota-v" data-id="${esc(v.id)}">Nota</button>${v.entrega_status === "entregue" ? "" : `<button class="btn" data-act="entregue" data-id="${esc(v.id)}">Marcar entregue</button>`}</li>`).join("")}</ul>`
    : `<p class="empty">${soPend ? "Nenhuma entrega pendente." : "Nenhuma entrega. Marque \"Venda para entrega\" no pagamento para gerar a nota do motoboy."}</p>`;
}
V.inicio = {
  mount: () => `<div class="tiles" id="tiles"></div>
    <section class="card"><div class="head"><h2>Comandas</h2><a class="btn link" href="#comandas">Abrir comandas</a></div><div id="fc"></div></section>
    <div class="grid2"><section class="card"><div class="head"><h2>Vendas dos últimos 14 dias</h2><a class="btn link" href="#analise">Análise completa</a></div><span class="small muted num" id="ch-max"></span><div id="chart"></div></section>
    <section class="card"><div class="head"><h2>Repor estoque</h2><a class="btn link" href="#estoque">Ver estoque</a></div><div id="low"></div></section></div>
    <section class="card"><h2>Mais vendidos em 30 dias</h2><div id="top"></div></section>`,
  refresh() {
    if (!S.ready) { $("#tiles").innerHTML = ""; $("#chart").innerHTML = loading(); return; }
    const t = dkey(), h = resumo(t, t), m = resumo(t.slice(0, 8) + "01", t);
    $("#tiles").innerHTML = `
      <div class="tile hero"><small>Vendido hoje (bruto)</small><b class="num">${brl(h.bruto)}</b><em>${h.n} ${h.n === 1 ? "venda" : "vendas"}${h.n ? " · média " + brl(Math.round(h.receita / h.n)) : ""}</em></div>
      <div class="tile"><small>Líquido hoje</small><b class="num ${h.liquido < 0 ? "neg" : ""}">${brl(h.liquido)}</b><em>depois de custos e taxas</em></div>
      <div class="tile"><small>Bruto do mês</small><b class="num">${brl(m.bruto)}</b><em>${m.n} ${m.n === 1 ? "venda" : "vendas"}</em></div>
      <div class="tile"><small>Líquido do mês</small><b class="num ${m.liquido < 0 ? "neg" : ""}">${brl(m.liquido)}</b><em>despesas: ${brl(m.desp)}</em></div>`;
    $("#fc").innerHTML = cmdCard();
    const days = []; for (let i = 13; i >= 0; i--) { const k = addDays(t, -i); days.push({ k, v: resumo(k, k).receita }); }
    const max = Math.max(...days.map(d => d.v), 1);
    $("#ch-max").textContent = max > 1 ? "Melhor dia: " + brl(max) : "";
    $("#chart").innerHTML = barChart(days.map(d => ({ l: d.k.slice(8), v: d.v, tip: `${kbr(d.k)}: ${brl(d.v)}`, hi: d.k === t })), "Vendas por dia nos últimos 14 dias");
    $("#low").innerHTML = lowList(8);
    const tp = new Map();
    for (const v of dados(addDays(t, -29), t).vendas) { if (v.cancelada) continue; for (const i of v.itens) { const o = tp.get(i.produto_id || i.nome) || { n: i.nome, q: 0, r: 0 }; o.q += +i.quantidade; o.r += Math.round(i.quantidade * i.preco); tp.set(i.produto_id || i.nome, o); } }
    const top = [...tp.values()].sort((a, b) => b.r - a.r).slice(0, 6);
    $("#top").innerHTML = top.length ? `<ul class="list">${top.map(o => `<li><div class="grow"><b>${esc(o.n)}</b><span class="num">${num(r3(o.q))} vendidos</span></div><div class="right num"><b>${brl(o.r)}</b></div></li>`).join("")}</ul>` : `<p class="empty">As vendas aparecem aqui assim que você registrar a primeira.</p>`;
  }
};
V.vender = {
  mount: () => `<div class="cmdbar" id="cmd-bar" hidden><span id="cmd-bar-t"></span><button type="button" class="btn" data-act="cmd-solta">Voltar sem cobrar</button></div><div class="grid2">
    <section class="card">${scanBox("Bipe o código de barras ou digite o nome", "Código ou nome do produto")}<div id="cart"></div></section>
    <section class="card" id="pay"><h2>Pagamento</h2>
      <div class="sum"><div><span class="muted">Subtotal</span><span class="num" id="p-sub"></span></div>
      <div class="inline"><label for="v-desc" style="flex-direction:row;align-items:center">Desconto (R$)</label><input id="v-desc" inputmode="decimal" placeholder="0,00"></div>
      <div id="p-ent"><span class="muted">Taxa de entrega</span><span class="num" id="p-entv"></span></div>
      <div class="total"><span>Total</span><span class="num" id="p-total"></span></div></div>
      <button type="button" class="chip" id="ent-t" data-act="ent" aria-pressed="false" style="align-self:flex-start">Venda para entrega (motoboy)</button>
      <div class="ent-f" id="ent-f" hidden>
        <label for="e-end">Endereço<input id="e-end" autocomplete="off" placeholder="Rua, número e bairro"></label>
        <label for="e-ref">Ponto de referência<input id="e-ref" autocomplete="off" placeholder="Opcional"></label>
        <div class="two"><label for="e-nome">Cliente<input id="e-nome" autocomplete="off"></label><label for="e-tel">Telefone<input id="e-tel" inputmode="tel" autocomplete="off"></label></div>
        <div class="two"><label for="e-taxa">Taxa de entrega (R$)<input id="e-taxa" inputmode="decimal" placeholder="0,00"></label><label for="e-obs">Observação<input id="e-obs" autocomplete="off" placeholder="Opcional"></label></div>
        <label class="chk" for="e-pago"><input type="checkbox" id="e-pago">Já está pago (motoboy não cobra)</label>
      </div>
      <div class="chips" role="group" aria-label="Forma de pagamento">${Object.keys(PG).map(k => `<button type="button" class="chip" data-act="pg" data-pg="${k}" aria-pressed="false">${PG[k]}</button>`).join("")}</div>
      <div id="p-rec"><div class="inline"><label for="v-rec" style="flex-direction:row;align-items:center">Valor recebido (R$)</label><input id="v-rec" inputmode="decimal" placeholder="0,00"></div></div>
      <p class="num" id="p-troco" style="font-weight:800;font-size:17px"></p><p class="small muted num" id="p-taxa"></p>
      <button class="btn gold big" id="v-fim" data-act="finalizar"></button>
    </section></div>
    <section class="card"><h2>Entregas de hoje e de ontem</h2><div id="ent-list"></div></section>`,
  after() { wireScan("vender"); $("#v-desc").oninput = $("#v-rec").oninput = $("#e-taxa").oninput = renderPay; renderCart(); },
  refresh() { renderPay(); $("#ent-list").innerHTML = S.ready ? entregasLista(false) : loading(); }
};
V.comandas = {
  mount() {
    if (S.cmdOpen && S.cmds.has(S.cmdOpen)) return `<section class="card">
      <div class="head"><button type="button" class="btn link" data-act="cmd-voltar">← Todas as comandas</button><span class="small muted" id="cd-info"></span></div>
      <div class="head"><h3 id="cd-nome" style="font:700 22px/1.2 var(--display);color:var(--yellow)"></h3><b class="num" id="cd-tot" style="font-size:24px"></b></div>
      ${scanBox("Bipe ou busque para adicionar à comanda", "Código ou nome do produto")}
      <div id="cd-itens"></div>
      <button type="button" class="btn gold big" data-act="cmd-fechar">Fechar e cobrar</button>
      <button type="button" class="btn danger" data-act="cmd-cancelar" style="align-self:flex-start">Cancelar comanda</button></section>`;
    S.cmdOpen = null;
    return `<section class="card"><div class="head"><h2>Comandas abertas</h2><button type="button" class="btn gold" data-act="cmd-nova">Nova comanda</button></div><div id="cmd-lista"></div></section>`;
  },
  after() { if (S.cmdOpen) wireScan("comanda"); },
  refresh() {
    if (!S.ready) { const l = $("#cmd-lista") || $("#cd-itens"); if (l) l.innerHTML = loading(); return; }
    if (S.cmdOpen) {
      const c = S.cmds.get(S.cmdOpen); if (!c) { S.cmdOpen = null; toast("Essa comanda foi fechada ou cancelada."); go(); return; }
      $("#cd-nome").textContent = c.nome; $("#cd-tot").textContent = brl(cmdTotal(c));
      $("#cd-info").textContent = `aberta há ${desde(c.aberta_em)}${nomePessoa(c.aberta_por) ? " por " + nomePessoa(c.aberta_por) : ""}${c.obs ? " · " + c.obs : ""}`;
      $("#cd-itens").innerHTML = c.itens.length ? `<ul class="list">${c.itens.map(x => `<li class="cline">${thumb(S.prods.get(x.produto_id) || { nome: x.nome }, 1)}<div class="grow"><b>${esc(x.nome)}</b><span class="num">${brl(x.preco)} cada · ${hhmm(x.adicionado_em)}${nomePessoa(x.adicionado_por) ? " · " + esc(nomePessoa(x.adicionado_por)) : ""}</span></div>
        <div class="step"><button type="button" data-act="ci-dec" data-id="${esc(x.id)}" aria-label="Diminuir">−</button><span class="num" style="min-width:34px;text-align:center;font-weight:800">${num(x.quantidade)}</span><button type="button" data-act="ci-inc" data-id="${esc(x.id)}" aria-label="Aumentar">+</button></div>
        <div class="right num"><b>${brl(Math.round(x.quantidade * x.preco))}</b></div><button class="x" data-act="ci-del" data-id="${esc(x.id)}" aria-label="Tirar ${esc(x.nome)}">×</button></li>`).join("")}</ul>`
        : `<p class="empty">Comanda vazia. Bipe ou busque um produto para adicionar.</p>`;
      return;
    }
    const cs = [...S.cmds.values()].sort((a, b) => Date.parse(a.aberta_em) - Date.parse(b.aberta_em));
    $("#cmd-lista").innerHTML = cs.length ? `<div class="cmds">${cs.map(c => `<button type="button" class="cmd" data-act="cmd-abrir" data-id="${esc(c.id)}"><b>${esc(c.nome)}</b><span class="num">há ${desde(c.aberta_em)} · ${c.itens.length} ${c.itens.length === 1 ? "item" : "itens"}</span><strong class="num">${brl(cmdTotal(c))}</strong></button>`).join("")}</div>`
      : `<p class="empty">Nenhuma comanda aberta. Toque em Nova comanda para abrir uma.</p>`;
  }
};
V.estoque = {
  mount: () => `<section class="card">
    <div class="head"><h2>Estoque</h2><button class="btn gold" data-act="novo">Novo produto</button></div>
    ${scanBox("Bipe para cadastrar ou abrir um produto", "Bipe o código ou busque pelo nome")}
    <div class="chips" role="group" aria-label="Filtro">${[["todos", "Todos"], ["low", "Estoque baixo"], ["zero", "Zerados"], ["receita", "Copões e doses"], ["fora", "Fora do site"]].map(([k, l]) => `<button type="button" class="chip" data-act="filtro" data-f="${k}" aria-pressed="false">${l}</button>`).join("")}</div>
    <p class="small muted num" id="est-sum"></p><div id="est-list"></div></section>`,
  after() { wireScan("estoque"); },
  refresh() {
    document.querySelectorAll("[data-f]").forEach(c => c.setAttribute("aria-pressed", c.dataset.f === S.filtro));
    if (!S.ready) { $("#est-list").innerHTML = loading(); return; }
    const all = prods(), q = $("[data-scan]").value.trim();
    let l = q ? search(q) : all;
    if (S.filtro === "low") l = l.filter(p => stState(p) === "low"); if (S.filtro === "zero") l = l.filter(p => stState(p) === "zero"); if (S.filtro === "fora") l = l.filter(p => p.ativo === false); if (S.filtro === "receita") l = l.filter(p => p.receita);
    $("#est-sum").textContent = !all.length ? "" : !dono() ? `${all.length} produtos` : `${all.length} produtos · estoque vale ${brl(all.filter(p => !p.receita).reduce((s, p) => s + Math.round(Math.max(0, est(p)) * custoDe(p.id)), 0))} a preço de custo e ${brl(all.filter(p => !p.receita).reduce((s, p) => s + Math.round(Math.max(0, est(p)) * (p.preco || 0)), 0))} a preço de venda`;
    $("#est-list").innerHTML = l.length ? `<ul class="list">${l.map(p => `<li><button class="row-btn" data-act="edit" data-id="${esc(p.id)}">${thumb(p)}<div class="grow"><b>${esc(p.nome)}</b><span class="num">${esc(p.categoria || "")}${p.codigo ? " · " + esc(p.codigo) : " · sem código"}${p.ativo === false ? " · fora do site" : ""}${p.receita ? " · ficha técnica" : ""}</span></div><div class="right num"><b>${brl(p.preco)}</b>${dono() ? `<span class="small muted">custo ${brl(Math.round(custoDe(p.id)))}</span>` : ""}</div>${stPill(p)}</button></li>`).join("")}</ul>`
      : `<p class="empty">${all.length ? "Nenhum produto neste filtro." : "Nenhum produto ainda. Bipe o primeiro código de barras ou toque em Novo produto."}</p>`;
  }
};
V.compras = {
  dono: true,
  mount: () => `<div class="grid2"><section class="card"><h2>Entrada de mercadoria</h2>
    ${scanBox("Bipe o que chegou do fornecedor", "Código ou nome do produto")}<div id="cp"></div>
    <label for="cp-forn">Fornecedor (opcional)<input id="cp-forn" autocomplete="off" placeholder="Ex.: Distribuidora"></label>
    <button class="btn gold big" id="cp-fim" data-act="fechar-compra"></button>
    <p class="small muted">A entrada soma no estoque e atualiza o custo médio do produto.</p></section>
    <section class="card"><h2>Últimas compras</h2><div id="cp-hist"></div></section></div>`,
  after() { wireScan("compras"); renderCompra(); },
  refresh() {
    if (!S.ready) { $("#cp-hist").innerHTML = loading(); return; }
    const c = S.win.compras.slice(0, 20);
    $("#cp-hist").innerHTML = c.length ? c.map(x => `<details class="sale"><summary><div class="grow ${x.cancelada ? "cancelled" : ""}"><b>${esc(x.fornecedor || "Compra")}</b><span class="num">${kbr(x.d)} · ${x.itens.length} ${x.itens.length === 1 ? "item" : "itens"}${nomePessoa(x.por) ? " · " + esc(nomePessoa(x.por)) : ""}</span></div><div class="right num ${x.cancelada ? "cancelled" : ""}"><b>${brl(x.total)}</b></div></summary>
      <div class="body num">${x.itens.map(i => `<span>${num(i.quantidade)} × ${esc(i.nome)} a ${brl(i.custo)}</span>`).join("")}${x.cancelada ? "<span>Cancelada</span>" : `<button class="btn danger" data-act="x-compra" data-id="${esc(x.id)}">Cancelar compra</button>`}</div></details>`).join("") : `<p class="empty">Nenhuma compra registrada.</p>`;
  }
};
V.financeiro = {
  dono: true,
  mount: () => `<div id="notices"></div>${perBar()}
    <div class="grid2"><section class="card"><h2>Resultado do período</h2><div id="fin-dre"></div></section>
    <div style="display:flex;flex-direction:column;gap:16px"><section class="card"><h2>Recebido por forma de pagamento</h2><div id="fin-pg"></div></section>
    <section class="card"><h2>Movimento de caixa</h2><div id="fin-cx"></div></section></div></div>
    <section class="card"><div class="head"><h2>Despesas</h2><button class="btn gold" data-act="despesa">Lançar despesa</button></div><div id="fin-desp"></div></section>
    <section class="card"><div class="head"><h2>Vendas do período</h2><button class="btn" data-act="csv-vendas">Baixar planilha</button></div><div id="fin-hist"></div></section>`,
  after: perAfter,
  refresh() {
    if (!S.ready) { $("#fin-dre").innerHTML = loading(); return; }
    const [a, b] = periodo(), r = resumo(a, b); perRefresh(r.E.carregando);
    const semTaxa = !(+S.cfg.taxa_debito || +S.cfg.taxa_credito || +S.cfg.taxa_pix);
    $("#fin-dre").innerHTML = `<div class="sum num">
      <div><span>Valor bruto (vendas)</span><b>${brl(r.bruto)}</b></div>
      <div class="minus"><span>Descontos dados</span><span>${brl(r.desc)}</span></div>
      ${r.entrega ? `<div><span>+ Taxas de entrega cobradas</span><span>${brl(r.entrega)}</span></div>` : ""}
      <div class="minus"><span>Taxas de cartão e Pix</span><span>${brl(r.taxas)}</span></div>
      <div class="minus"><span>Custo dos produtos vendidos</span><span>${brl(r.cmv)}</span></div>
      <div class="sub"><span>Lucro das vendas</span><span>${brl(r.lucroBruto)}</span></div>
      <div class="minus"><span>Despesas</span><span>${brl(r.desp)}</span></div>
      <div class="minus"><span>Perdas e consumo próprio</span><span>${brl(r.perdas)}</span></div>
      <div class="net"><span>Valor líquido</span><span class="${r.liquido < 0 ? "neg" : ""}" style="color:var(--yellow)">${brl(r.liquido)}</span></div></div>
      <p class="small muted">${r.n} ${r.n === 1 ? "venda" : "vendas"}${r.n ? " · média de " + brl(Math.round(r.receita / r.n)) + " por venda" : ""}${r.receita > 0 ? " · margem líquida de " + Math.round(r.liquido / r.receita * 100) + "%" : ""}</p>
      ${semTaxa ? `<p class="small muted">As taxas da maquininha estão em 0%. <a href="#ajustes" style="color:var(--yellow)">Informar taxas</a></p>` : ""}`;
    $("#fin-pg").innerHTML = `<ul class="list num">${Object.keys(PG).map(k => `<li><div class="grow"><b>${PG[k]}</b></div><div class="right"><b>${brl(r.pg[k])}</b></div></li>`).join("")}</ul>`;
    $("#fin-cx").innerHTML = `<div class="sum num"><div><span>Entrou (vendas menos taxas)</span><span>${brl(r.receita - r.taxas)}</span></div><div class="minus"><span>Compras de mercadoria</span><span>${brl(r.compras)}</span></div><div class="minus"><span>Despesas</span><span>${brl(r.desp)}</span></div><div class="sub"><span>Saldo do período</span><span class="${r.caixa < 0 ? "neg" : ""}">${brl(r.caixa)}</span></div></div><p class="small muted">O caixa conta o que você pagou em compras. O valor líquido conta só o custo do que foi vendido.</p>`;
    const de = r.E.despesas.filter(e => !e.cancelada);
    $("#fin-desp").innerHTML = de.length ? `<ul class="list">${de.map(e => `<li><div class="grow"><b>${esc(e.descricao)}</b><span class="num">${kbr(e.d)} · ${esc(e.categoria || "")}</span></div><div class="right num"><b>${brl(e.valor)}</b></div><button class="x" data-act="x-desp" data-id="${esc(e.id)}" aria-label="Apagar despesa ${esc(e.descricao)}">×</button></li>`).join("")}</ul>` : `<p class="empty">Nenhuma despesa neste período. Lance aluguel, luz, funcionários e outras contas.</p>`;
    const vs = r.E.vendas;
    $("#fin-hist").innerHTML = vs.length ? vs.slice(0, S.histMax).map(v => `<details class="sale"><summary><div class="grow ${v.cancelada ? "cancelled" : ""}"><b class="num">Nº ${notaNum(v)} · ${kbr(v.d)} às ${hhmm(v.t)}</b><span>${PG[v.pagamento] || esc(v.pagamento)} · ${v.itens.length} ${v.itens.length === 1 ? "item" : "itens"}${v.comanda_nome ? " · comanda " + esc(v.comanda_nome) : ""}${nomePessoa(v.vendedor_id) ? ` · <span class="who">${esc(nomePessoa(v.vendedor_id))}</span>` : ""}</span></div><div class="right num ${v.cancelada ? "cancelled" : ""}"><b>${brl(v.total)}</b></div></summary>
      <div class="body num">${v.itens.map(i => `<span>${num(i.quantidade)} × ${esc(i.nome)} a ${brl(i.preco)}</span>`).join("")}${v.desconto ? `<span>Desconto: ${brl(v.desconto)}</span>` : ""}${v.entrega ? `<span>Entrega: ${esc(v.entrega.end)}${v.taxa_entrega ? " · taxa " + brl(v.taxa_entrega) : ""}</span>` : ""}
      ${v.cancelada ? `<span>Venda cancelada${nomePessoa(v.cancelada_por) ? " por " + esc(nomePessoa(v.cancelada_por)) : ""}</span>` : `<div class="actions"><button class="btn" data-act="nota-v" data-id="${esc(v.id)}">Nota de venda</button><button class="btn danger" data-act="x-venda" data-id="${esc(v.id)}">Cancelar venda</button></div>`}</div></details>`).join("") + (vs.length > S.histMax ? `<button class="btn" data-act="mais">Mostrar mais vendas</button>` : "") : `<p class="empty">Nenhuma venda neste período.</p>`;
  }
};
V.analise = {
  dono: true,
  mount: () => `<div id="notices"></div>${perBar()}<p class="small muted num" id="an-per"></p><div class="tiles six" id="an-k"></div>
    <div class="mason">${[["Vendas por dia", "an-dia"], ["Horários de pico", "an-hora"], ["Categorias", "an-cat"], ["Dias da semana (média por dia)", "an-sem"], ["Produtos que mais dão lucro", "an-top"], ["Formas de pagamento", "an-pg"], ["Estoque que vai acabar", "an-fim"], ["Produtos parados", "an-par"], ["Copões, doses e drinks: custo e ganho", "an-fic"], ["Vendas por pessoa", "an-pes"], ["Entregas e comandas", "an-ent"], ["Despesas por tipo", "an-desp"]].map(([t, i]) => `<section class="card"><h2>${t}</h2><div id="${i}"></div></section>`).join("")}</div>`,
  after: perAfter,
  refresh() {
    if (!S.ready) { $("#an-k").innerHTML = ""; $("#an-dia").innerHTML = loading(); return; }
    const [a, b] = periodo(), nd = ndias(a, b), r = resumo(a, b), [pa, pb] = anterior(a, b), p = resumo(pa, pb), vs = r.E.vendas.filter(v => !v.cancelada);
    perRefresh(r.E.carregando || p.E.carregando);
    $("#an-per").textContent = `${kbr(a)} a ${kbr(b)} (${nd} ${nd === 1 ? "dia" : "dias"}), comparado com ${kbr(pa)} a ${kbr(pb)}`;
    const dlt = (x, y, pp) => { if (!y) return `<span class="delta flat">sem período anterior para comparar</span>`;
      const d = pp ? Math.round(x - y) : Math.round((x - y) / Math.abs(y) * 100); if (!d) return `<span class="delta flat">igual ao período anterior</span>`;
      return `<span class="delta ${d > 0 ? "up" : "down"}">${d > 0 ? "▲ subiu" : "▼ caiu"} ${Math.abs(d)}${pp ? " pontos" : "%"}</span>`; };
    const tk = x => x.n ? Math.round(x.receita / x.n) : 0, mg = x => x.receita > 0 ? x.liquido / x.receita * 100 : 0, ipv = x => x.n ? x.itens / x.n : 0;
    $("#an-k").innerHTML = `
      <div class="tile hero"><small>Valor bruto</small><b class="num">${brl(r.bruto)}</b>${dlt(r.bruto, p.bruto)}</div>
      <div class="tile"><small>Valor líquido</small><b class="num ${r.liquido < 0 ? "neg" : ""}">${brl(r.liquido)}</b>${dlt(r.liquido, p.liquido)}</div>
      <div class="tile"><small>Margem líquida</small><b class="num">${Math.round(mg(r))}%</b>${dlt(mg(r), p.receita > 0 ? mg(p) || 0.0001 : 0, true)}</div>
      <div class="tile"><small>Vendas</small><b class="num">${r.n}</b>${dlt(r.n, p.n)}</div>
      <div class="tile"><small>Média por venda</small><b class="num">${brl(tk(r))}</b>${dlt(tk(r), tk(p))}</div>
      <div class="tile"><small>Itens por venda</small><b class="num">${num(Math.round(ipv(r) * 10) / 10)}</b>${dlt(ipv(r), ipv(p))}</div>`;
    const t = dkey(), dias = [];
    for (let k = a; k <= b && dias.length < 93; k = addDays(k, 1)) { const x = resumo(k, k); dias.push({ l: k.slice(8), v: x.receita, tip: `${kbr(k)}: ${brl(x.receita)} em ${x.n} ${x.n === 1 ? "venda" : "vendas"}, líquido ${brl(x.liquido)}`, hi: k === t }); }
    $("#an-dia").innerHTML = nd > 1 ? barChart(dias, "Vendas por dia no período") + `<p class="small muted num">Melhor dia: ${brl(Math.max(...dias.map(d => d.v)))} · média de ${brl(Math.round(r.receita / nd))} por dia. Toque numa barra para ver o dia.</p>` : `<p class="empty">Escolha um período maior para comparar os dias.</p>`;
    const hs = Array.from({ length: 24 }, (_, i) => ({ l: z2(i) + "h", v: 0, n: 0 }));
    for (const v of vs) { const hh = new Date(v.t).getHours(); hs[hh].v += v.total || 0; hs[hh].n++; }
    let h0 = hs.findIndex(x => x.n), h1 = 23; while (h1 > 0 && !hs[h1].n) h1--;
    const hsel = h0 < 0 ? [] : hs.slice(Math.max(0, h0 - 1), Math.min(24, h1 + 2)), pico = hsel.reduce((m, x) => x.v > m.v ? x : m, { v: 0 });
    $("#an-hora").innerHTML = hsel.length ? barChart(hsel.map(x => ({ l: x.l, v: x.v, tip: `${x.l}: ${brl(x.v)} em ${x.n} ${x.n === 1 ? "venda" : "vendas"}`, hi: x === pico })), "Vendas por hora do dia") + `<p class="small muted num">Hora mais forte: ${pico.l}, com ${brl(pico.v)}.</p>` : `<p class="empty">Sem vendas no período.</p>`;
    const nomes = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"], sem = nomes.map(l => ({ l, s: 0, c: 0 }));
    for (let k = a, i = 0; k <= b && i < 400; k = addDays(k, 1), i++) { const w = kdate(k).getDay(); sem[w].c++; sem[w].s += resumo(k, k).receita; }
    $("#an-sem").innerHTML = nd >= 7 ? hbars(sem.map(x => ({ l: x.l, v: x.c ? x.s / x.c : 0, r: brl(x.c ? Math.round(x.s / x.c) : 0) })), "") : `<p class="empty">Escolha pelo menos 7 dias.</p>`;
    const cat = new Map(), pr = new Map();
    for (const v of vs) for (const i of v.itens) {
      const P = S.prods.get(i.produto_id), c = (P && P.categoria) || "Sem categoria", rec = Math.round(i.quantidade * i.preco), luc = rec - Math.round(i.quantidade * icusto(i));
      const oc = cat.get(c) || { r: 0, l: 0 }; oc.r += rec; oc.l += luc; cat.set(c, oc);
      const k = i.produto_id || i.nome, op2 = pr.get(k) || { n: i.nome, q: 0, r: 0, l: 0 }; op2.q += +i.quantidade; op2.r += rec; op2.l += luc; pr.set(k, op2);
    }
    $("#an-cat").innerHTML = hbars([...cat].sort((x, y) => y[1].r - x[1].r).map(([l, o]) => ({ l, v: o.r, r: `${brl(o.r)} · lucro ${brl(o.l)} (${o.r ? Math.round(o.l / o.r * 100) : 0}%)` })), "Sem vendas no período.");
    const top = [...pr.values()].sort((x, y) => y.l - x.l).slice(0, 10);
    $("#an-top").innerHTML = top.length ? `<ul class="list">${top.map(o => `<li><div class="grow"><b>${esc(o.n)}</b><span class="num">${num(r3(o.q))} un · ${brl(o.r)} em vendas</span></div><div class="right num"><b>${brl(o.l)}</b><span class="small muted">lucro</span></div></li>`).join("")}</ul><p class="small muted">Lucro aqui é o preço menos o custo do produto, antes de taxas e despesas.</p>` : `<p class="empty">Sem vendas no período.</p>`;
    $("#an-pg").innerHTML = r.n ? hbars(Object.keys(PG).map(k => ({ l: PG[k], v: r.pg[k], r: `${brl(r.pg[k])} · ${r.receita ? Math.round(r.pg[k] / r.receita * 100) : 0}%` })), "") : `<p class="empty">Sem vendas no período.</p>`;
    const consumo = new Map(); for (const [k, o] of pr) { const P = S.prods.get(k); if (P && P.receita) for (const r of S.receitas.get(k) || []) consumo.set(r.insumo_id, (consumo.get(r.insumo_id) || 0) + o.q * r.quantidade); else consumo.set(k, (consumo.get(k) || 0) + o.q); }
    const fichas = prods().filter(P => P.receita);
    $("#an-fic").innerHTML = fichas.length ? `<ul class="list">${fichas.map(P => { const c = Math.round(custoDe(P.id)), luc = (P.preco || 0) - c, o = pr.get(P.id);
      const ing = (S.receitas.get(P.id) || []).map(r => { const I = S.prods.get(r.insumo_id) || { nome: "?" }; return `${qtdTxt(I, r.quantidade)} ${I.nome} (${brl(Math.round(r.quantidade * custoDe(r.insumo_id)))})`; }).join(" · ");
      return `<li class="cline"><div class="grow"><b>${esc(P.nome)}</b><span class="num">Vende a ${brl(P.preco)} · custa ${brl(c)} · ganha <b style="display:inline;color:${luc < 0 ? "var(--bad)" : "var(--ok)"}">${brl(luc)}</b> por unidade (${P.preco ? Math.round(luc / P.preco * 100) : 0}%)</span><span class="small">${esc(ing)}</span></div>
        <div class="right num"><b>${o ? num(r3(o.q)) : 0} vendidos</b><span class="small muted">ganho ${brl(o ? o.l : 0)}</span></div></li>`; }).join("")}</ul><p class="small muted">Custo e ganho por unidade usam o custo atual dos ingredientes. Os vendidos e o ganho do período usam o custo do dia de cada venda.</p>`
      : `<p class="empty">Nenhuma ficha técnica ainda. Em Estoque, abra Novo produto e marque "Feito na hora com outros produtos".</p>`;
    const fim = prods().filter(P => !P.receita).map(P => { const qc = consumo.get(P.id) || 0, ritmo = qc / nd; return { P, ritmo, dias: ritmo > 0 ? est(P) / ritmo : Infinity }; }).filter(x => x.ritmo > 0 && x.dias <= 14).sort((x, y) => x.dias - y.dias).slice(0, 10);
    $("#an-fim").innerHTML = fim.length ? `<ul class="list">${fim.map(x => `<li><div class="grow"><b>${esc(x.P.nome)}</b><span class="num">sai ${num(Math.round(x.ritmo * 10) / 10)} por dia · tem ${num(est(x.P))}</span></div><span class="pill ${x.dias <= 3 ? "zero" : "low"} num">${est(x.P) <= 0 ? "acabou" : "dura " + Math.max(1, Math.round(x.dias)) + (Math.round(x.dias) <= 1 ? " dia" : " dias")}</span></li>`).join("")}</ul>` : `<p class="empty">${r.n ? "Nenhum produto vendido acaba nos próximos 14 dias neste ritmo." : "Sem vendas no período para calcular."}</p>`;
    const par = prods().filter(P => !P.receita && est(P) > 0 && !consumo.has(P.id)).map(P => ({ P, v: Math.round(est(P) * custoDe(P.id)) })).sort((x, y) => y.v - x.v);
    $("#an-par").innerHTML = par.length ? `<p class="small muted num">${par.length} ${par.length === 1 ? "produto" : "produtos"} com estoque e sem venda no período: ${brl(par.reduce((s, x) => s + x.v, 0))} parados a preço de custo.</p><ul class="list">${par.slice(0, 10).map(x => `<li><div class="grow"><b>${esc(x.P.nome)}</b><span class="num">${num(est(x.P))} no estoque</span></div><div class="right num"><b>${brl(x.v)}</b></div></li>`).join("")}</ul>` : `<p class="empty">Todos os produtos com estoque venderam no período.</p>`;
    const pes = new Map(); for (const v of vs) { const k = v.vendedor_id || "?"; const o = pes.get(k) || { l: nomePessoa(v.vendedor_id) || "Sem nome", v: 0, n: 0 }; o.v += v.total || 0; o.n++; pes.set(k, o); }
    $("#an-pes").innerHTML = hbars([...pes.values()].sort((x, y) => y.v - x.v).map(o => ({ l: o.l, v: o.v, r: `${brl(o.v)} · ${o.n} ${o.n === 1 ? "venda" : "vendas"}` })), "Sem vendas no período.");
    const ent = vs.filter(v => v.entrega), cmd = vs.filter(v => v.comanda_nome);
    $("#an-ent").innerHTML = `<ul class="list num"><li><div class="grow"><b>Entregas feitas</b><span>${r.receita ? Math.round(ent.reduce((s, v) => s + v.total, 0) / r.receita * 100) : 0}% das vendas</span></div><div class="right"><b>${ent.length} · ${brl(ent.reduce((s, v) => s + v.total, 0))}</b></div></li><li><div class="grow"><b>Taxas de entrega cobradas</b></div><div class="right"><b>${brl(r.entrega)}</b></div></li><li><div class="grow"><b>Comandas fechadas</b><span>média de ${brl(cmd.length ? Math.round(cmd.reduce((s, v) => s + v.total, 0) / cmd.length) : 0)} por comanda</span></div><div class="right"><b>${cmd.length} · ${brl(cmd.reduce((s, v) => s + v.total, 0))}</b></div></li></ul>`;
    const dc = new Map(); for (const e of r.E.despesas) if (!e.cancelada) dc.set(e.categoria || "Outros", (dc.get(e.categoria || "Outros") || 0) + e.valor);
    $("#an-desp").innerHTML = hbars([...dc].sort((x, y) => y[1] - x[1]).map(([l, v]) => ({ l, v, r: brl(v) })), "Nenhuma despesa lançada no período.");
  }
};
V.ajustes = {
  mount: () => `<section class="card"><h2>Minha conta</h2><div id="aj-eu"></div>
      <div class="actions"><button type="button" class="btn" data-act="minha-senha">Trocar minha senha</button><button type="button" class="btn" data-act="sair">Sair</button></div></section>
    ${dono() ? `<section class="card"><div class="head"><h2>Funcionários e senhas</h2><button type="button" class="btn gold" data-act="func-novo">Novo funcionário</button></div><div id="fu-lista"></div>
      <p class="small muted">Só você cria, troca e desativa acessos. Funcionário entra na tela de funcionário: vende, abre comandas, cuida do estoque e das entregas. Não vê Finanças, Análise, Compras, custos nem lucro, e não cancela vendas.</p></section>
    <section class="card"><h2>Taxas da maquininha</h2><p class="small muted">O percentual que a maquininha cobra. O sistema desconta em cada venda para calcular o valor líquido.</p>
      <form id="tx" novalidate><div class="two"><label for="t-debito">Débito (%)<input id="t-debito" inputmode="decimal"></label><label for="t-credito">Crédito (%)<input id="t-credito" inputmode="decimal"></label></div>
      <label for="t-pix">Pix (%)<input id="t-pix" inputmode="decimal"></label><button class="btn gold" type="submit">Salvar taxas</button></form></section>
    <section class="card"><h2>Dados da loja na nota de venda</h2>
      <form id="lj" novalidate><label for="l-telefone">Telefone ou WhatsApp<input id="l-telefone" autocomplete="off"></label>
      <label for="l-endereco">Endereço da loja<input id="l-endereco" autocomplete="off"></label><label for="l-chave_pix">Chave Pix (aparece na nota quando o pagamento é Pix)<input id="l-chave_pix" autocomplete="off"></label>
      <button class="btn gold" type="submit">Salvar dados da loja</button></form></section>
    <section class="card"><h2>Site de pedidos</h2><p class="small muted">O site mostra os produtos marcados para aparecer no site e com estoque. Cada venda no balcão desconta o estoque e o site atualiza na hora.</p><a class="btn" href="${URL_SITE}" target="_blank" rel="noopener" style="align-self:flex-start">Abrir o site</a></section>
    <section class="card"><h2>Cópia dos dados</h2><p class="small muted">Baixe uma planilha para guardar ou enviar ao contador.</p><div class="actions"><button class="btn" data-act="csv-prod">Baixar produtos</button><a class="btn" href="#financeiro">Vendas: em Finanças</a></div></section>` : ""}
    <section class="card"><h2>Leitor de código de barras</h2><p class="small muted">Qualquer leitor USB ou Bluetooth funciona: ele digita o código e aperta Enter sozinho. Abra a aba e bipe. No celular Android também dá para ler tirando uma foto do código.</p></section>`,
  after() {
    if (!dono()) return;
    $("#tx").addEventListener("submit", async e => { e.preventDefault(); const g = k => Math.min(100, Math.max(0, parseDec($("#t-" + k).value)));
      try { await op.salvarConfig({ taxa_debito: g("debito"), taxa_credito: g("credito"), taxa_pix: g("pix") }); toast("Taxas salvas."); } catch (err) { fail(err); } });
    $("#lj").addEventListener("submit", async e => { e.preventDefault();
      try { await op.salvarConfig({ telefone: $("#l-telefone").value.trim(), endereco: $("#l-endereco").value.trim(), chave_pix: $("#l-chave_pix").value.trim() }); toast("Dados da loja salvos."); } catch (err) { fail(err); } });
  },
  refresh() {
    $("#aj-eu").innerHTML = S.me ? `<p><b>${esc(S.me.nome)}</b> <span class="pill ${dono() ? "ok" : "low"}">${dono() ? "Dono" : "Funcionário"}</span></p><p class="small muted">Usuário: ${esc(S.me.login)}</p>` : "";
    if (!dono()) return;
    for (const k of ["debito", "credito", "pix"]) { const i = $("#t-" + k); if (i && document.activeElement !== i) i.value = String(S.cfg["taxa_" + k] || 0).replace(".", ","); }
    for (const k of ["telefone", "endereco", "chave_pix"]) { const i = $("#l-" + k); if (i && document.activeElement !== i) i.value = S.cfg[k] || ""; }
    const us = [...S.perfis.values()].filter(u => u.papel !== "dono").sort((x, y) => norm(x.nome).localeCompare(norm(y.nome)));
    $("#fu-lista").innerHTML = us.length ? `<ul class="list">${us.map(u => `<li class="cline"><div class="grow"><b>${esc(u.nome)}</b><span>usuário: ${esc(u.login)}</span></div><span class="pill ${u.ativo ? "ok" : "zero"}">${u.ativo ? "Ativo" : "Desativado"}</span>
      <button class="btn" data-act="func-senha" data-id="${esc(u.user_id)}">Trocar senha</button><button class="btn" data-act="func-ativo" data-id="${esc(u.user_id)}">${u.ativo ? "Desativar" : "Ativar"}</button><button class="btn danger" data-act="func-del" data-id="${esc(u.user_id)}">Remover</button></li>`).join("")}</ul>`
      : `<p class="empty">Nenhum funcionário ainda. Toque em Novo funcionário.</p>`;
  }
};
function formFunc(id) {
  const u = id ? S.perfis.get(id) : null;
  const s = openModal(`<h3>${u ? "Trocar senha de " + esc(u.nome) : "Novo funcionário"}</h3><form id="nf-f" novalidate>
    ${u ? "" : `<label for="nf-nome">Nome<input id="nf-nome" autocomplete="off" maxlength="40" placeholder="Ex.: Ana Souza"></label>
    <label for="nf-login">Usuário para entrar<input id="nf-login" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Ex.: ana"></label>`}
    <label for="nf-senha">${u ? "Nova senha" : "Senha"} (mínimo 6 caracteres)<input id="nf-senha" autocomplete="new-password" autocapitalize="off" spellcheck="false"></label>
    <p class="err" id="nf-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">${u ? "Salvar senha" : "Criar acesso"}</button></div></form>`);
  (u ? $("#nf-senha", s) : $("#nf-nome", s)).focus();
  if (!u) { $("#nf-nome", s).addEventListener("input", () => { const l = $("#nf-login", s); if (!l.dataset.mexeu) l.value = normLogin($("#nf-nome", s).value.split(" ")[0]); }); $("#nf-login", s).addEventListener("input", e => e.target.dataset.mexeu = "1"); }
  $("#nf-f", s).addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("#nf-err", s), b = e.target.querySelector("button[type=submit]"), senha = $("#nf-senha", s).value;
    const nome = u ? u.nome : $("#nf-nome", s).value.trim(), login = u ? u.login : normLogin($("#nf-login", s).value);
    if (!nome) return err.textContent = "Digite o nome.";
    if (login.length < 2) return err.textContent = "Digite um usuário com pelo menos 2 letras ou números.";
    if (senha.length < 6) return err.textContent = "A senha precisa ter pelo menos 6 caracteres.";
    b.disabled = true; b.textContent = "Salvando…";
    try {
      const r = u ? await op.equipe("senha", { user_id: u.user_id, senha }) : await op.equipe("criar", { nome, login, senha });
      await carregarPerfis(); refresh();
      const txt = `Acesso ao sistema da Royal\nAbra: ${URL_SISTEMA}\nUsuário: ${r.login || login}\nSenha: ${senha}`; S.convite = txt;
      openModal(`<h3>${u ? "Senha trocada" : "Acesso criado"}</h3><p>Envie para ${esc(nome)}:</p><div class="nota" style="white-space:pre-wrap">${esc(txt)}</div>
        <p class="small muted">${u ? "A senha antiga deixa de funcionar." : "Com isso a pessoa já consegue entrar, em qualquer celular ou computador."} Esta é a única vez que a senha aparece.</p>
        <div class="actions"><button type="button" class="btn gold" data-act="convite-copiar">Copiar mensagem</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">Enviar no WhatsApp</a></div>
        <div class="actions"><button type="button" class="btn" data-act="close">Fechar</button></div>`);
    } catch (x) { b.disabled = false; b.textContent = u ? "Salvar senha" : "Criar acesso"; err.textContent = msgErro(x); }
  });
}
function minhaSenha() {
  const s = openModal(`<h3>Trocar minha senha</h3><form id="ms-f" novalidate><label for="ms-s">Nova senha (mínimo 6 caracteres)<input id="ms-s" type="password" autocomplete="new-password"></label>
    <label for="ms-s2">Repita a senha<input id="ms-s2" type="password" autocomplete="new-password"></label><p class="err" id="ms-err"></p>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn gold" type="submit">Salvar</button></div></form>`);
  $("#ms-s", s).focus();
  $("#ms-f", s).addEventListener("submit", async e => {
    e.preventDefault(); const a = $("#ms-s", s).value, err = $("#ms-err", s);
    if (a.length < 6) return err.textContent = "A senha precisa ter pelo menos 6 caracteres.";
    if (a !== $("#ms-s2", s).value) return err.textContent = "As duas senhas estão diferentes.";
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) return err.textContent = /different from the old/i.test(error.message) ? "A nova senha precisa ser diferente da atual." : msgErro(error);
    closeModal(); toast("Senha trocada.");
  });
}

/* ---------- navegação ---------- */
let view = "inicio";
const DONO_SO = ["compras", "financeiro", "analise"];
function curV() {
  if (S.tela) return V[S.tela];
  if (!S.ready) return V.espera;
  return view === "inicio" && !dono() ? V.inicioF : V[view];
}
function go() {
  const h = location.hash.slice(1); view = V[h] && !["login", "setup", "espera", "inicioF"].includes(h) ? h : "inicio";
  if (!dono() && DONO_SO.includes(view)) { view = "inicio"; history.replaceState(null, "", "#inicio"); }
  if (view !== "comandas") S.cmdOpen = null;
  document.body.classList.toggle("func", !dono());
  document.body.classList.toggle("login", !!S.tela);
  document.querySelectorAll("[data-tab]").forEach(a => a.dataset.tab === view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const vw = curV(); S.mounted = vw; $("#view").innerHTML = vw.mount(); if (vw.after) vw.after(); refresh(); scrollTo(0, 0);
}
function refresh() {
  if (S.mounted !== curV()) return go();
  statusUI();
  const me = $("#me"); me.hidden = !S.me; if (S.me) { $("#me-nm").textContent = S.me.nome.split(" ")[0]; $("#me-i").textContent = S.me.nome.trim().charAt(0).toUpperCase(); }
  if (S.mounted && $("#view").firstChild) S.mounted.refresh();
}
const A = {
  close: closeModal,
  foto: () => $("#foto-in").click(),
  pick: el => { const p = S.prods.get(el.dataset.id); if (p) picked(p, scanCtx()); },
  novo: () => openProd(null),
  edit: el => { const p = S.prods.get(el.dataset.id); if (p) openProd(p); },
  filtro: el => { S.filtro = el.dataset.f; refresh(); },
  pg: el => { S.pg = el.dataset.pg; renderPay(); },
  ent: () => { S.ent = !S.ent; renderPay(); if (S.ent) $("#e-end").focus(); },
  "c-inc": el => { S.cart[+el.dataset.i].q = r3(S.cart[+el.dataset.i].q + 1); saveDraft(); renderCart(); },
  "c-dec": el => { const l = S.cart[+el.dataset.i]; l.q = r3(l.q - 1); if (l.q <= 0) S.cart.splice(+el.dataset.i, 1); saveDraft(); renderCart(); },
  "c-del": el => { S.cart.splice(+el.dataset.i, 1); saveDraft(); renderCart(); },
  finalizar,
  "p-del": el => { S.compra.splice(+el.dataset.i, 1); renderCompra(); },
  "fechar-compra": fecharCompra,
  despesa: openDespesa,
  per: el => { S.per = el.dataset.per; S.histMax = 30; refresh(); },
  mais: () => { S.histMax += 50; refresh(); },
  "nota-v": el => { const v = S.win.vendas.find(x => x.id === el.dataset.id) || [...S.extra.values()].flatMap(x => x.vendas || []).find(x => x.id === el.dataset.id); if (v) openNota(v); },
  "nota-copy": async () => { try { await navigator.clipboard.writeText(S.notaTxt || ""); toast("Texto copiado."); } catch (e) { toast("Não consegui copiar. Use o botão do WhatsApp.", true); } },
  "nota-print": () => { document.body.classList.add("imprimindo"); setTimeout(() => { print(); document.body.classList.remove("imprimindo"); }, 50); },
  entregue: async el => { try { await op.entregue(el.dataset.id); const v = S.win.vendas.find(x => x.id === el.dataset.id); if (v) v.entrega_status = "entregue"; refresh(); toast("Entrega concluída."); } catch (err) { fail(err); } },
  "x-venda": async el => {
    const v = S.win.vendas.find(x => x.id === el.dataset.id) || [...S.extra.values()].flatMap(x => x.vendas || []).find(x => x.id === el.dataset.id); if (!v || v.cancelada) return;
    if (!await ask("Cancelar venda", `A venda nº ${notaNum(v)} de ${brl(v.total)} sai das contas e os produtos voltam ao estoque.`, "Cancelar venda", true)) return;
    try { await op.cancelarVenda(v.id); v.cancelada = true; refresh(); toast("Venda cancelada."); } catch (err) { fail(err); }
  },
  "x-compra": async el => {
    const c = S.win.compras.find(x => x.id === el.dataset.id); if (!c || c.cancelada) return;
    if (!await ask("Cancelar compra", `A compra de ${brl(c.total)} sai das contas e as quantidades saem do estoque.`, "Cancelar compra", true)) return;
    try { await op.cancelarCompra(c.id); c.cancelada = true; refresh(); toast("Compra cancelada."); } catch (err) { fail(err); }
  },
  "x-desp": async el => { if (!await ask("Apagar despesa", "Ela deixa de entrar nas contas.", "Apagar", true)) return; try { await op.apagarDespesa(el.dataset.id); toast("Despesa apagada."); } catch (err) { fail(err); } },
  "csv-vendas": () => { const [a, b] = periodo(), E = dados(a, b);
    baixar(`royal-vendas-${a}-a-${b}.csv`, csv([["Nº", "Data", "Hora", "Vendedor", "Pagamento", "Itens", "Bruto", "Desconto", "Entrega", "Taxa cartão", "Total", "Custo", "Comanda", "Situação"],
      ...E.vendas.map(v => [v.numero, kbr(v.d) + "/" + v.d.slice(0, 4), hhmm(v.t), nomePessoa(v.vendedor_id), PG[v.pagamento] || v.pagamento, v.itens.map(i => num(i.quantidade) + "x " + i.nome).join(", "), moneyIn(v.subtotal), moneyIn(v.desconto), moneyIn(v.taxa_entrega), moneyIn(v.taxa_cartao), moneyIn(v.total), moneyIn(v.itens.reduce((s, i) => s + Math.round(i.quantidade * icusto(i)), 0)), v.comanda_nome || "", v.cancelada ? "Cancelada" : "Válida"])])); },
  "csv-prod": () => baixar("royal-produtos.csv", csv([["Código", "Nome", "Categoria", "Descrição", "Custo", "Preço", "Estoque", "Mínimo", "No site"], ...prods().map(p => [p.codigo || "", p.nome, p.categoria, p.descricao, moneyIn(custoDe(p.id)), moneyIn(p.preco), num(est(p)), num(p.minimo), p.ativo === false ? "Não" : "Sim"])])),
  "cmd-nova": novaCmd,
  "cmd-abrir": el => abrirCmd(el.dataset.id),
  "cmd-voltar": () => { S.cmdOpen = null; go(); },
  "ci-inc": el => { const x = (S.cmds.get(S.cmdOpen) || { itens: [] }).itens.find(i => i.id === el.dataset.id); if (x) op.qtdItemComanda(x.id, +x.quantidade + 1).then(refresh).catch(fail); },
  "ci-dec": el => { const x = (S.cmds.get(S.cmdOpen) || { itens: [] }).itens.find(i => i.id === el.dataset.id); if (x) op.qtdItemComanda(x.id, +x.quantidade - 1).then(refresh).catch(fail); },
  "ci-del": el => op.qtdItemComanda(el.dataset.id, 0).then(refresh).catch(fail),
  "cmd-cancelar": async () => {
    const c = S.cmds.get(S.cmdOpen); if (!c) return;
    if (c.itens.length && !dono()) return toast("Só o dono cancela comanda com itens. Tire os itens ou chame o dono.", true);
    if (!await ask("Cancelar comanda", `A comanda ${c.nome} será apagada${c.itens.length ? " com todos os itens" : ""}. O estoque não muda.`, "Cancelar comanda", true)) return;
    try { await op.cancelarComanda(c.id); S.cmds.delete(c.id); S.cmdOpen = null; toast("Comanda cancelada."); go(); } catch (err) { fail(err); }
  },
  "cmd-fechar": async () => {
    const id = S.cmdOpen, c = S.cmds.get(id); if (!c) return; if (!c.itens.length) return toast("A comanda está vazia.", true);
    if (S.cart.length && S.cartCmd !== id && !await ask("Carrinho com itens", "O caixa já tem outra venda em andamento. Substituir pelos itens da comanda?", "Substituir", true)) return;
    const ag = new Map(); for (const x of c.itens) { const k = (x.produto_id || x.nome) + "|" + x.preco, o = ag.get(k) || { pid: x.produto_id, nome: x.nome, preco: x.preco, q: 0 }; o.q = r3(o.q + +x.quantidade); ag.set(k, o); }
    S.cart = [...ag.values()]; S.cartCmd = id; S.cmdOpen = null; saveDraft(); location.hash = "#vender";
  },
  "cmd-solta": () => { const id = S.cartCmd; S.cart = []; S.cartCmd = null; saveDraft(); renderCart(); if (id && S.cmds.has(id)) { S.cmdOpen = id; location.hash = "#comandas"; } },
  "func-novo": () => formFunc(null),
  "func-senha": el => formFunc(el.dataset.id),
  "func-ativo": async el => { const u = S.perfis.get(el.dataset.id); if (!u) return;
    try { await op.equipe("ativo", { user_id: u.user_id, ativo: !u.ativo }); await carregarPerfis(); refresh(); toast(u.ativo ? "Acesso desativado. A pessoa sai do sistema." : "Acesso ativado."); } catch (err) { fail(err); } },
  "func-del": async el => { const u = S.perfis.get(el.dataset.id); if (!u) return;
    if (!await ask("Remover funcionário", `${u.nome} perde o acesso. As vendas que fez continuam no histórico.`, "Remover", true)) return;
    try { await op.equipe("remover", { user_id: u.user_id }); await carregarPerfis(); refresh(); toast("Funcionário removido."); } catch (err) { fail(err); } },
  "convite-copiar": async () => { try { await navigator.clipboard.writeText(S.convite || ""); toast("Mensagem copiada."); } catch (e) { toast("Não consegui copiar. Use o WhatsApp.", true); } },
  "minha-senha": minhaSenha,
  sair: () => sair(),
};
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (el && A[el.dataset.act]) { e.preventDefault(); A[el.dataset.act](el); }
  else if (e.target.id === "modal") closeModal();
});
document.addEventListener("change", e => {
  const el = e.target, ch = el.dataset && el.dataset.ch; if (!ch) return; const i = +el.dataset.i;
  if (ch === "c-q") { const l = S.cart[i]; if (!l) return; const q = r3(parseDec(el.value)); if (q <= 0) { S.cart.splice(i, 1); saveDraft(); renderCart(); return; }
    l.q = q; el.value = num(q); $("#ct-" + i).textContent = brl(Math.round(q * l.preco)); saveDraft(); renderPay(); }
  if (ch === "p-q" || ch === "p-c") { const l = S.compra[i]; if (!l) return;
    if (ch === "p-q") { l.q = Math.max(0, r3(parseDec(el.value))) || 1; el.value = num(l.q); } else { l.custo = parseMoney(el.value); el.value = moneyIn(l.custo); }
    $("#pt-" + i).textContent = brl(Math.round(l.q * l.custo)); compraSum(); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && modalOpen()) closeModal(); });
addEventListener("hashchange", go);
addEventListener("afterprint", () => document.body.classList.remove("imprimindo"));

/* ---------- sessão ---------- */
async function sair(msg) {
  if (canal) { sb.removeChannel(canal); canal = null; }
  await sb.auth.signOut().catch(() => {});
  S.user = S.me = null; S.ready = false; S.cart = []; S.cartCmd = null; S.custos = {}; S.win = { de: LIVE, vendas: [], compras: [], despesas: [], ajustes: [] }; S.extra.clear();
  lsSet("royal-cart", null); S.msgLogin = msg || ""; S.tela = "login"; location.hash = "#inicio"; go();
}
async function iniciarSessao() {
  const { data } = await sb.auth.getSession(); const s = data.session;
  if (!s) { S.tela = "login"; go(); return; }
  S.user = s.user; S.tela = null; S.ready = false; go();
  const { data: eu, error } = await sb.from("perfis").select("*").eq("user_id", s.user.id).maybeSingle();
  if (error || !eu || !eu.ativo) return sair(error ? msgErro(error) : "Este acesso está desativado. Fale com o dono.");
  S.me = eu;
  try { await carregarBase(); } catch (e) { fail(e); }
  S.ready = true; loadDraft(); ligarTempoReal(); go();
}
async function boot() {
  const { data } = await sb.auth.getSession();
  if (data.session) return iniciarSessao();
  try { const r = await op.equipe("estado"); S.tela = r.temDono ? "login" : "setup"; } catch (e) { S.tela = "login"; S.msgLogin = "Sem conexão com o servidor. Confira a internet."; }
  go();
}
sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT" && S.me) { S.me = null; S.tela = "login"; go(); } });
boot();
