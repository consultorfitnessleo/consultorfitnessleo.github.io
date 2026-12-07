/* =========================================================
   SimMov v2 — Lógica do aplicativo
   ========================================================= */
(function () {
  'use strict';

  var fmt = SimPDF.fmt;
  var PRAZOS = Object.keys(COEFICIENTES).map(Number).sort(function (a, b) { return a - b; });
  var K_STATE = 'simmov2_estado', K_HIST = 'simmov2_historico', K_SEQ = 'simmov2_sequencia', K_RAPIDO = 'simmov2_rapido_ids';

  /* ---------- índice do catálogo ---------- */
  var PROD = {};
  CATEGORIAS.forEach(function (c, ci) {
    c.itens.forEach(function (it) { it.cat = ci; PROD[it.id] = it; });
  });

  /* ---------- utilidades ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Não foi possível salvar no aparelho.'); } }
  function plural(n, s, p) { return n + ' ' + (n === 1 ? s : p); }
  function dataCurta(iso) { var d = new Date(iso); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function dataHora(iso) { var d = new Date(iso); return dataCurta(iso) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function realce(nome, q) {
    if (!q) return esc(nome);
    var n = norm(nome), i = n.indexOf(q);
    if (i < 0) return esc(nome);
    return esc(nome.slice(0, i)) + '<mark>' + esc(nome.slice(i, i + q.length)) + '</mark>' + esc(nome.slice(i + q.length));
  }

  /* ---------- fotos ---------- */
  function fotoUrl(id) { return (window.IMAGENS && IMAGENS[id]) ? 'img/equip/' + IMAGENS[id] + '.webp' : ''; }
  function thumb(id, chave, ctx, cls) {
    var u = fotoUrl(id);
    return '<button class="thumb' + (cls ? ' ' + cls : '') + '" data-action="ver-foto" data-id="' + id + '" data-proj="' + chave + '" data-ctx="' + ctx + '" aria-label="Ver foto">' +
      (u ? '<img loading="lazy" decoding="async" src="' + u + '" alt="">' : '<span class="thumb-vazio"><img src="marca/simbolo-preto.svg" alt=""><small>sem foto</small></span>') + '</button>';
  }

  var toastTimer;
  function toast(html, ms) {
    var t = $('toast');
    t.innerHTML = html;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  /* ---------- estado ---------- */
  function novoProjeto() {
    return { cart: {}, prazo: 72, aptos: '', cliente: '', vendedor: '', aq: true, loc: true, todosPrazos: false };
  }
  var estado = load(K_STATE, null) || {};
  estado.completo = Object.assign(novoProjeto(), estado.completo || {});
  estado.rapido = Object.assign(novoProjeto(), estado.rapido || {});
  estado.editandoId = estado.editandoId || null;
  // remove do carrinho itens que não existem mais no catálogo
  ['completo', 'rapido'].forEach(function (k) {
    Object.keys(estado[k].cart).forEach(function (id) { if (!PROD[id] || !(estado[k].cart[id] > 0)) delete estado[k].cart[id]; });
    if (!COEFICIENTES[estado[k].prazo]) estado[k].prazo = PRAZOS[PRAZOS.length - 1];
  });
  if (estado.ultimoVendedor === undefined) estado.ultimoVendedor = '';
  var rapidoIds = (load(K_RAPIDO, []) || []).filter(function (id) { return PROD[id]; });

  function persistir() { save(K_STATE, estado); }

  function totais(proj) {
    var total = 0, unidades = 0, modelos = 0;
    Object.keys(proj.cart).forEach(function (id) {
      var q = proj.cart[id];
      if (q > 0 && PROD[id]) { total += PROD[id].preco * q; unidades += q; modelos++; }
    });
    return { total: total, unidades: unidades, modelos: modelos };
  }

  /* ---------- navegação ---------- */
  var telaAtual = 'home', origemOrcamento = 'completo';
  function ir(tela) {
    if (tela === 'completo') renderCompleto();
    if (tela === 'rapido') renderRapido();
    if (tela === 'historico') renderHistorico();
    if (tela === 'home') renderHome();
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + tela); });
    var nav = tela === 'orcamento' ? (origemOrcamento === 'historico' ? 'historico' : origemOrcamento) : tela;
    document.querySelectorAll('.nav-item').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-nav') === nav); });
    telaAtual = tela;
    window.scrollTo(0, 0);
    atualizarSticky();
    if (history.replaceState) history.replaceState(null, '', '#' + tela);
  }

  /* =========================================================
     PAINEL DE PROJETO (compartilhado pelos dois simuladores)
     ========================================================= */
  function renderPainel(chave) {
    var proj = estado[chave];
    var t = totais(proj);
    var el = $(chave === 'completo' ? 'painel-completo' : 'painel-rapido');
    var html = '';

    html += '<div class="total-card"><div class="total-label">Investimento total</div>' +
      '<div class="total-value">' + fmt(t.total) + '</div>' +
      '<div class="total-sub">' + (t.unidades ? plural(t.unidades, 'equipamento', 'equipamentos') + ' · ' + plural(t.modelos, 'modelo', 'modelos') : 'Nenhum equipamento adicionado') + '</div></div>';

    if (chave === 'rapido' && t.unidades) {
      html += '<button class="btn btn-outline" style="width:100%;margin-bottom:12px" data-action="galeria" data-proj="rapido">📷 Ver fotos dos equipamentos escolhidos</button>';
    }

    if (chave === 'completo') {
      html += '<div class="card"><div class="card-title">Itens do projeto' + (t.unidades ? '<button class="link-btn" data-action="galeria" data-proj="completo">📷 Ver fotos</button>' : '') + '</div>';
      if (!t.unidades) html += '<div class="empty">Toque em <b>+ Adicionar</b> no catálogo para montar o projeto.</div>';
      else {
        html += '<div class="cart-list">';
        CATEGORIAS.forEach(function (c) {
          c.itens.forEach(function (it) {
            var q = proj.cart[it.id];
            if (!q) return;
            html += '<div class="cart-row">' + thumb(it.id, chave, 'proj', 'thumb-sm') + '<div class="item-info"><div class="item-name">' + esc(it.nome) + '</div>' +
              '<div class="item-price">' + fmt(it.preco) + ' · <span class="item-sub">' + fmt(it.preco * q) + '</span></div></div>' +
              stepper(chave, it.id, q) + '</div>';
          });
        });
        html += '</div>';
      }
      html += '</div>';
    }

    html += '<div class="card"><div class="card-title">Locação operacional</div>';
    if (!t.total) html += '<div class="empty" style="padding:12px">Adicione equipamentos para ver as parcelas.</div>';
    else {
      html += '<div class="prazos">';
      PRAZOS.forEach(function (m) {
        html += '<button class="prazo' + (m === proj.prazo ? ' active' : '') + '" data-action="prazo" data-proj="' + chave + '" data-meses="' + m + '">' +
          '<span class="prazo-meses">' + m + 'x mensais</span><span class="prazo-valor">' + fmt(t.total * COEFICIENTES[m]) + '</span></button>';
      });
      html += '</div>';
    }
    var aptos = parseInt(proj.aptos, 10);
    var porApto = (t.total && aptos > 0) ? t.total * COEFICIENTES[proj.prazo] / aptos : 0;
    html += '<label class="field-label" for="aptos-' + chave + '">Nº de apartamentos</label>' +
      '<div class="apto-box"><input class="input" type="number" inputmode="numeric" min="1" id="aptos-' + chave + '" data-proj="' + chave + '" data-campo="aptos" value="' + esc(proj.aptos) + '" placeholder="0">' +
      '<div class="apto-result"><span class="apto-result-label">Por apartamento / mês</span><span class="apto-result-value" id="porapto-' + chave + '">' + (porApto ? fmt(porApto) : '—') + '</span></div></div>';
    html += '</div>';

    html += '<div class="card"><div class="card-title">Gerar orçamento</div>' +
      '<label class="field-label" for="cli-' + chave + '">Cliente</label>' +
      '<input class="input" id="cli-' + chave + '" data-proj="' + chave + '" data-campo="cliente" value="' + esc(proj.cliente) + '" placeholder="Ex.: Condomínio Jardim Icaraí" autocomplete="off">' +
      '<label class="field-label" for="vend-' + chave + '">Vendedor(a)</label>' +
      '<input class="input" id="vend-' + chave + '" data-proj="' + chave + '" data-campo="vendedor" value="' + esc(proj.vendedor || estado.ultimoVendedor) + '" placeholder="Seu nome" autocomplete="off">' +
      '<label class="field-label">Condições no documento</label><div class="checks">' +
      '<label class="check"><input type="checkbox" data-proj="' + chave + '" data-campo="aq"' + (proj.aq ? ' checked' : '') + '><span>Aquisição direta<small>' + esc(TEXTO_AQUISICAO) + '</small></span></label>' +
      '<label class="check"><input type="checkbox" data-proj="' + chave + '" data-campo="loc"' + (proj.loc ? ' checked' : '') + '><span>Locação operacional<small>Parcela no prazo escolhido e valor por apartamento</small></span></label>' +
      '<label class="check"><input type="checkbox" data-proj="' + chave + '" data-campo="todosPrazos"' + (proj.todosPrazos ? ' checked' : '') + (proj.loc ? '' : ' disabled') + '><span>Mostrar todos os prazos<small>Inclui a tabela 24x a 72x no PDF</small></span></label>' +
      '</div>' +
      '<button class="btn btn-green btn-lg" style="width:100%;margin-top:14px" data-action="gerar" data-proj="' + chave + '"' + (t.unidades ? '' : ' disabled') + '>' +
      (estado.editandoId && chave === 'completo' ? 'Atualizar orçamento →' : 'Gerar orçamento em PDF →') + '</button></div>';

    el.innerHTML = html;
  }

  function stepper(chave, id, q) {
    return '<div class="stepper"><button data-action="qtd" data-proj="' + chave + '" data-id="' + id + '" data-d="-1" aria-label="Diminuir">−</button>' +
      '<span class="qty">' + q + '</span><button data-action="qtd" data-proj="' + chave + '" data-id="' + id + '" data-d="1" aria-label="Aumentar">+</button></div>';
  }

  function atualizarPorApto(chave) {
    var proj = estado[chave], t = totais(proj), aptos = parseInt(proj.aptos, 10);
    var el = $('porapto-' + chave);
    if (el) el.textContent = (t.total && aptos > 0) ? fmt(t.total * COEFICIENTES[proj.prazo] / aptos) : '—';
  }

  /* =========================================================
     SIMULADOR COMPLETO
     ========================================================= */
  var catAbertas = {}, filtroCat = -1;

  function renderCompleto() {
    var q = norm($('busca-completo').value.trim());
    var proj = estado.completo;

    // chips
    var chips = '<button class="chip' + (filtroCat === -1 ? ' active' : '') + '" data-action="chip" data-cat="-1">Todas</button>';
    CATEGORIAS.forEach(function (c, i) {
      chips += '<button class="chip' + (filtroCat === i ? ' active' : '') + '" data-action="chip" data-cat="' + i + '">' + esc(c.titulo.replace(/^(Cardio|Musculação) — /, '')) + '</button>';
    });
    $('chips-completo').innerHTML = chips;

    var html = '', achados = 0;
    CATEGORIAS.forEach(function (c, ci) {
      if (filtroCat !== -1 && filtroCat !== ci) return;
      var itens = c.itens.filter(function (it) { return !q || norm(it.nome).indexOf(q) >= 0 || norm(c.titulo).indexOf(q) >= 0; });
      if (!itens.length) return;
      achados += itens.length;
      var noCarrinho = c.itens.reduce(function (s, it) { return s + (proj.cart[it.id] || 0); }, 0);
      var aberta = q || filtroCat === ci || catAbertas[ci];
      html += '<div class="cat-group' + (aberta ? ' open' : '') + '" data-cat="' + ci + '">' +
        '<button class="cat-head" data-action="toggle-cat" data-cat="' + ci + '"><span><span class="cat-head-title">' + esc(c.titulo) + '</span>' +
        '<span class="cat-head-sub">' + esc(c.sub) + '</span></span><span class="cat-head-meta">' +
        '<span class="cat-count' + (noCarrinho ? ' has' : '') + '">' + (noCarrinho ? noCarrinho + ' no projeto' : itens.length + ' itens') + '</span><span class="cat-chevron">▾</span></span></button>' +
        '<div class="cat-body">';
      itens.forEach(function (it) {
        var qt = proj.cart[it.id] || 0;
        html += '<div class="item-row' + (qt ? ' in-cart' : '') + '">' + thumb(it.id, 'completo', 'cat:' + ci) + '<div class="item-info"><div class="item-name">' + realce(it.nome, q) + '</div>' +
          '<div class="item-price">' + fmt(it.preco) + (qt ? ' · <span class="item-sub">Sub ' + fmt(it.preco * qt) + '</span>' : '') + '</div></div>' +
          (qt ? stepper('completo', it.id, qt) : '<button class="btn-add" data-action="qtd" data-proj="completo" data-id="' + it.id + '" data-d="1">+ Adicionar</button>') +
          '</div>';
      });
      html += '</div></div>';
    });
    if (!achados) html = '<div class="card empty">Nenhum equipamento encontrado para “' + esc($('busca-completo').value) + '”.</div>';
    $('catalogo-completo').innerHTML = html;

    var b = $('edit-banner');
    var hist = estado.editandoId ? buscarHist(estado.editandoId) : null;
    if (hist) {
      b.hidden = false;
      b.innerHTML = '<span>Editando o orçamento <b>Nº ' + esc(hist.numero) + '</b> · ' + esc(hist.cliente) + '</span><button class="btn btn-sm btn-green" data-action="sair-edicao">Novo projeto</button>';
    } else { b.hidden = true; estado.editandoId = null; }

    renderPainel('completo');
    atualizarSticky();
  }

  var painelVisivel = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      painelVisivel = en[0].isIntersecting && window.innerWidth < 900;
      atualizarSticky();
    }, { threshold: 0 }).observe(document.getElementById('painel-completo'));
  }
  function atualizarSticky() {
    var t = totais(estado.completo);
    var bar = $('sticky-completo');
    bar.classList.toggle('show', telaAtual === 'completo' && t.unidades > 0 && !painelVisivel);
    $('sticky-completo-count').textContent = plural(t.unidades, 'equipamento', 'equipamentos');
    $('sticky-completo-total').textContent = fmt(t.total);
  }

  /* =========================================================
     SIMULADOR CUSTOMIZÁVEL
     ========================================================= */
  function renderRapido() {
    var proj = estado.rapido, html = '';
    if (!rapidoIds.length) {
      html = '<div class="card empty"><p style="margin-bottom:12px">Nenhum equipamento escolhido ainda.</p>' +
        '<button class="btn btn-dark" data-action="config-rapido">⚙ Escolher equipamentos</button></div>';
    } else {
      CATEGORIAS.forEach(function (c) {
        var itens = c.itens.filter(function (it) { return rapidoIds.indexOf(it.id) >= 0; });
        if (!itens.length) return;
        html += '<div class="rap-group-title">' + esc(c.titulo) + '</div><div class="rap-grid">';
        itens.forEach(function (it) {
          var q = proj.cart[it.id] || 0;
          html += '<div class="rap-card' + (q ? ' on' : '') + '">' + thumb(it.id, 'rapido', 'rap', 'thumb-card') + '<div class="item-name">' + esc(it.nome) + '</div>' +
            '<div class="rap-card-foot"><span class="item-price">' + fmt(it.preco) + '</span>' + stepper('rapido', it.id, q) + '</div></div>';
        });
        html += '</div>';
      });
    }
    $('lista-rapido').innerHTML = html;
    renderPainel('rapido');
  }

  function abrirConfigRapido() {
    var sel = {};
    rapidoIds.forEach(function (id) { sel[id] = true; });
    var body = '<div class="search-box"><svg viewBox="0 0 24 24" class="search-ico"><path d="M10 3a7 7 0 015.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1110 3zm0 2a5 5 0 100 10 5 5 0 000-10z"/></svg>' +
      '<input type="search" id="cfg-busca" placeholder="Buscar no catálogo"></div><div id="cfg-lista"></div>';
    abrirModal('Equipamentos do simulador', body,
      '<button class="btn btn-ghost" data-action="cfg-limpar">Desmarcar todos</button><button class="btn btn-green" data-action="cfg-salvar"><span>Salvar (<span id="cfg-n">0</span>)</span></button>');
    function desenhar() {
      var q = norm($('cfg-busca').value.trim()), h = '';
      CATEGORIAS.forEach(function (c, ci) {
        var itens = c.itens.filter(function (it) { return !q || norm(it.nome).indexOf(q) >= 0; });
        if (!itens.length) return;
        h += '<div class="cfg-cat"><span>' + esc(c.titulo) + '</span><button data-cfg-all="' + ci + '">marcar todos</button></div>';
        itens.forEach(function (it) {
          h += '<label class="cfg-item"><input type="checkbox" data-cfg="' + it.id + '"' + (sel[it.id] ? ' checked' : '') + '><span>' + realce(it.nome, q) + '</span><small>' + fmt(it.preco) + '</small></label>';
        });
      });
      $('cfg-lista').innerHTML = h || '<div class="empty">Nada encontrado.</div>';
      contar();
    }
    function contar() { $('cfg-n').textContent = Object.keys(sel).filter(function (k) { return sel[k]; }).length; }
    $('cfg-busca').addEventListener('input', desenhar);
    $('cfg-lista').addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-cfg');
      if (id) { sel[id] = e.target.checked; contar(); }
    });
    $('cfg-lista').addEventListener('click', function (e) {
      var ci = e.target.getAttribute('data-cfg-all');
      if (ci === null) return;
      e.preventDefault();
      CATEGORIAS[+ci].itens.forEach(function (it) { sel[it.id] = true; });
      desenhar();
    });
    modalHandlers['cfg-limpar'] = function () { sel = {}; desenhar(); };
    modalHandlers['cfg-salvar'] = function () {
      rapidoIds = [];
      CATEGORIAS.forEach(function (c) { c.itens.forEach(function (it) { if (sel[it.id]) rapidoIds.push(it.id); }); });
      save(K_RAPIDO, rapidoIds);
      Object.keys(estado.rapido.cart).forEach(function (id) { if (rapidoIds.indexOf(id) < 0) delete estado.rapido.cart[id]; });
      persistir(); fecharModal(); renderRapido();
      toast('Simulador atualizado com <b>' + rapidoIds.length + '</b> equipamentos.');
    };
    desenhar();
  }

  /* =========================================================
     ORÇAMENTO
     ========================================================= */
  var orcAtual = null, paginasAtuais = [], pdfAtual = null;

  function montarOrcamento(proj, origem, base) {
    var itens = [];
    CATEGORIAS.forEach(function (c) {
      c.itens.forEach(function (it) {
        var q = proj.cart[it.id];
        if (q > 0) itens.push({ id: it.id, nome: it.nome, preco: it.preco, qty: q });
      });
    });
    var agora = new Date().toISOString();
    var o = {
      id: base ? base.id : 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      numero: base ? base.numero : proximoNumero(),
      criadoEm: base ? base.criadoEm : agora,
      atualizadoEm: agora,
      origem: origem,
      cliente: (proj.cliente || '').trim() || 'Condomínio',
      vendedor: (proj.vendedor || estado.ultimoVendedor || '').trim() || 'Movement Niterói',
      aptos: parseInt(proj.aptos, 10) > 0 ? parseInt(proj.aptos, 10) : 0,
      prazo: proj.prazo,
      aq: !!proj.aq, loc: !!proj.loc, todosPrazos: !!(proj.loc && proj.todosPrazos),
      tabela: TABELA.numero,
      itens: itens
    };
    return completarCalculos(o);
  }

  function completarCalculos(o) {
    o.total = 0; o.unidades = 0;
    o.itens.forEach(function (it) { o.total += it.preco * it.qty; o.unidades += it.qty; });
    var coef = COEFICIENTES[o.prazo] || COEFICIENTES[72];
    o.parcela = o.total * coef;
    o.porApto = o.aptos > 0 ? o.parcela / o.aptos : 0;
    o.tabelaPrazos = PRAZOS.map(function (m) {
      var p = o.total * COEFICIENTES[m];
      return { meses: m, parcela: p, porApto: o.aptos > 0 ? p / o.aptos : 0 };
    });
    o.textoAquisicao = TEXTO_AQUISICAO;
    o.dataTexto = dataCurta(o.atualizadoEm || o.criadoEm);
    return o;
  }

  function proximoNumero() {
    var ano = new Date().getFullYear();
    var seq = load(K_SEQ, { ano: ano, n: 0 });
    if (seq.ano !== ano) seq = { ano: ano, n: 0 };
    seq.n++;
    save(K_SEQ, seq);
    return ano + '-' + ('000' + seq.n).slice(-4);
  }

  function nomeArquivo(o) {
    var cli = o.cliente.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    return 'Orçamento Movement ' + o.numero + ' - ' + cli;
  }

  function gerar(chave) {
    var proj = estado[chave];
    if (!totais(proj).unidades) return toast('Adicione ao menos um equipamento.');
    if (!proj.aq && !proj.loc) proj.loc = true;
    if (proj.vendedor) estado.ultimoVendedor = proj.vendedor;
    var base = (chave === 'completo' && estado.editandoId) ? buscarHist(estado.editandoId) : null;
    var o = montarOrcamento(proj, chave, base);
    salvarHist(o);
    persistir();
    abrirOrcamento(o, chave, base ? 'Orçamento <b>Nº ' + o.numero + '</b> atualizado no histórico.' : 'Salvo no histórico como <b>Nº ' + o.numero + '</b>.');
  }

  var tipoDoc = 'lista';   // 'lista' | 'fotos'
  var renderId = 0;

  function nomeArquivoTipo(o, tipo) {
    return nomeArquivo(o) + (tipo === 'fotos' ? ' (com fotos)' : '');
  }

  function abrirOrcamento(o, origem, msg) {
    orcAtual = completarCalculos(o);
    origemOrcamento = origem;
    $('orc-titulo').textContent = o.cliente;
    $('orc-kicker').textContent = 'Orçamento Nº ' + o.numero;
    $('orc-nome-arquivo').value = nomeArquivoTipo(o, tipoDoc);
    $('orc-salvo-info').innerHTML = 'Nº ' + esc(o.numero) + ' · criado em ' + dataHora(o.criadoEm) + (o.atualizadoEm !== o.criadoEm ? ' · atualizado em ' + dataHora(o.atualizadoEm) : '') + ' · tabela ' + esc(o.tabela);
    ir('orcamento');
    if (msg) toast(msg);
    renderPreview();
  }

  function renderPreview() {
    var meu = ++renderId;
    pdfAtual = null; paginasAtuais = [];
    document.querySelectorAll('.tipo-doc .prazo').forEach(function (b) {
      var on = b.getAttribute('data-tipo') === tipoDoc;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    $('orc-preview').innerHTML = '<div class="loading">Gerando documento…</div>';
    var fotos = tipoDoc === 'fotos';
    SimPDF.preparar(orcAtual, fotos).then(function () {
      if (meu !== renderId) return;
      paginasAtuais = SimPDF.renderizar(orcAtual, { fotos: fotos });
      var h = '';
      paginasAtuais.forEach(function (c, i) {
        h += '<img src="' + c.toDataURL('image/jpeg', 0.82) + '" alt="Página ' + (i + 1) + ' do orçamento">';
      });
      $('orc-preview').innerHTML = h;
    });
  }

  function mudarTipoDoc(tipo) {
    if (tipo === tipoDoc || !orcAtual) return;
    var campo = $('orc-nome-arquivo');
    // só troca o nome do arquivo se ele não foi editado à mão
    if (campo.value.trim() === nomeArquivoTipo(orcAtual, tipoDoc)) campo.value = nomeArquivoTipo(orcAtual, tipo);
    tipoDoc = tipo;
    renderPreview();
  }

  function obterPdf() {
    if (pdfAtual) return Promise.resolve(pdfAtual);
    var fotos = tipoDoc === 'fotos';
    return SimPDF.preparar(orcAtual, fotos).then(function () {
      if (!paginasAtuais.length) paginasAtuais = SimPDF.renderizar(orcAtual, { fotos: fotos });
      var nome = ($('orc-nome-arquivo').value.trim() || nomeArquivoTipo(orcAtual, tipoDoc)).replace(/\.pdf$/i, '');
      var blob = SimPDF.montarPdf(paginasAtuais, nome);
      pdfAtual = { blob: blob, nome: nome + '.pdf' };
      return pdfAtual;
    });
  }

  function baixar(blob, nome) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = nome; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
  }

  function compartilharArquivos(files, titulo, fallback) {
    var podeArquivo = false;
    try { podeArquivo = !!(navigator.canShare && navigator.canShare({ files: files })); } catch (e) {}
    if (navigator.share && podeArquivo) {
      return navigator.share({ files: files, title: titulo }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        fallback();
      });
    }
    fallback();
  }

  function compartilharPdf() {
    obterPdf().then(function (p) {
      var file = new File([p.blob], p.nome, { type: 'application/pdf' });
      compartilharArquivos([file], p.nome, function () {
        baixar(p.blob, p.nome);
        toast('Este aparelho não permite enviar direto. O PDF foi <b>salvo em Downloads</b>: é só anexar no WhatsApp.', 4500);
      });
    });
  }

  /* =========================================================
     HISTÓRICO
     ========================================================= */
  function listaHist() { return load(K_HIST, []) || []; }
  function buscarHist(id) { return listaHist().filter(function (h) { return h.id === id; })[0] || null; }
  function salvarHist(o) {
    var reg = {
      id: o.id, numero: o.numero, criadoEm: o.criadoEm, atualizadoEm: o.atualizadoEm, origem: o.origem,
      cliente: o.cliente, vendedor: o.vendedor, aptos: o.aptos, prazo: o.prazo, aq: o.aq, loc: o.loc,
      todosPrazos: o.todosPrazos, tabela: o.tabela, itens: o.itens, total: o.total
    };
    var l = listaHist().filter(function (h) { return h.id !== o.id; });
    l.unshift(reg);
    save(K_HIST, l);
    atualizarBadge();
  }
  function atualizarBadge() {
    var n = listaHist().length, b = $('nav-hist-badge');
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  }

  function cardHist(h) {
    var o = completarCalculos(JSON.parse(JSON.stringify(h)));
    var antiga = h.tabela !== TABELA.numero;
    return '<div class="hist-item"><div class="hist-top"><div><div class="hist-cliente">' + esc(h.cliente) + '</div>' +
      '<div class="hist-meta"><span class="hist-num">' + esc(h.numero) + '</span>' + dataHora(h.atualizadoEm) + ' · ' + esc(h.vendedor) +
      (antiga ? '<span class="hist-old">tabela ' + esc(h.tabela) + '</span>' : '') + '</div>' +
      '<div class="hist-meta">' + plural(o.unidades, 'equipamento', 'equipamentos') + (h.aptos ? ' · ' + h.aptos + ' aptos' : '') + '</div></div>' +
      '<div><div class="hist-total">' + fmt(o.total) + '</div>' + (h.loc ? '<div class="hist-loc">' + h.prazo + 'x ' + fmt(o.parcela) + '</div>' : '') + '</div></div>' +
      '<div class="hist-actions">' +
      '<button class="btn btn-dark" data-action="hist-abrir" data-id="' + h.id + '">Abrir / Enviar</button>' +
      '<button class="btn btn-outline" data-action="hist-editar" data-id="' + h.id + '">Editar</button>' +
      '<button class="btn btn-outline" data-action="hist-duplicar" data-id="' + h.id + '">Duplicar</button>' +
      '<button class="btn btn-ghost" data-action="hist-excluir" data-id="' + h.id + '">Excluir</button>' +
      '</div></div>';
  }

  function renderHistorico() {
    var q = norm($('busca-historico').value.trim());
    var l = listaHist().filter(function (h) { return !q || norm(h.cliente + ' ' + h.vendedor + ' ' + h.numero).indexOf(q) >= 0; });
    $('lista-historico').innerHTML = l.length ? l.map(cardHist).join('') :
      '<div class="card empty">' + (q ? 'Nenhum orçamento encontrado.' : 'Os orçamentos gerados ficam salvos aqui automaticamente.') + '</div>';
  }

  function carregarNoCompleto(h, manterId) {
    var p = novoProjeto();
    var mudou = [], removidos = [];
    h.itens.forEach(function (it) {
      if (!PROD[it.id]) { removidos.push(it.nome); return; }
      p.cart[it.id] = it.qty;
      if (PROD[it.id].preco !== it.preco) mudou.push(it.nome);
    });
    p.prazo = COEFICIENTES[h.prazo] ? h.prazo : 72;
    p.aptos = h.aptos ? String(h.aptos) : '';
    p.cliente = manterId ? h.cliente : h.cliente + ' (cópia)';
    p.vendedor = h.vendedor;
    p.aq = h.aq; p.loc = h.loc; p.todosPrazos = !!h.todosPrazos;
    estado.completo = p;
    estado.editandoId = manterId ? h.id : null;
    persistir();
    ir('completo');
    var avisos = [];
    if (mudou.length) avisos.push(plural(mudou.length, 'preço atualizado', 'preços atualizados') + ' para a tabela ' + TABELA.numero);
    if (removidos.length) avisos.push(plural(removidos.length, 'item fora de linha removido', 'itens fora de linha removidos'));
    if (avisos.length) toast(avisos.join(' · '), 4500);
  }

  function menuBackup() {
    var n = listaHist().length;
    abrirModal('Backup do histórico',
      '<p class="hint" style="margin:0 0 8px">O histórico fica salvo só neste aparelho. Faça um backup de vez em quando ou para passar para outro celular.</p>' +
      '<button class="modal-list-btn" data-action="backup-exportar">⤓ Exportar backup<small>' + plural(n, 'orçamento', 'orçamentos') + ' em um arquivo .json</small></button>' +
      '<button class="modal-list-btn" data-action="backup-importar">⤒ Importar backup<small>Junta os orçamentos do arquivo com os atuais</small></button>', '');
  }

  function exportarBackup() {
    var dados = { app: 'SimMov', versao: 2, exportadoEm: new Date().toISOString(), historico: listaHist(), sequencia: load(K_SEQ, null), rapido: rapidoIds };
    var d = new Date();
    var nome = 'SimMov-backup-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.json';
    var blob = new Blob([JSON.stringify(dados, null, 1)], { type: 'application/json' });
    var file = new File([blob], nome, { type: 'application/json' });
    compartilharArquivos([file], nome, function () { baixar(blob, nome); toast('Backup baixado.'); });
  }

  function importarBackup(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.historico)) throw new Error('formato');
        var atual = listaHist(), ids = {};
        atual.forEach(function (h) { ids[h.id] = true; });
        var novos = d.historico.filter(function (h) { return h && h.id && !ids[h.id] && Array.isArray(h.itens); });
        var l = atual.concat(novos).sort(function (a, b) { return (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''); });
        save(K_HIST, l);
        if (d.sequencia && d.sequencia.ano) {
          var s = load(K_SEQ, { ano: d.sequencia.ano, n: 0 });
          if (s.ano === d.sequencia.ano && d.sequencia.n > s.n) save(K_SEQ, d.sequencia);
        }
        fecharModal(); atualizarBadge(); renderHistorico();
        toast('<b>' + novos.length + '</b> ' + (novos.length === 1 ? 'orçamento importado.' : 'orçamentos importados.'));
      } catch (e) { toast('Arquivo de backup inválido.'); }
    };
    r.readAsText(file);
  }

  /* =========================================================
     INÍCIO
     ========================================================= */
  function renderHome() {
    var l = listaHist();
    $('home-hist-resumo').textContent = l.length ? plural(l.length, 'orçamento salvo', 'orçamentos salvos') + ' neste aparelho. Abra, edite ou reenvie.' : 'Nenhum orçamento salvo ainda.';
    $('home-recentes').innerHTML = l.length ? '<h3>Últimos orçamentos</h3>' + l.slice(0, 3).map(cardHist).join('') : '';
  }

  /* =========================================================
     MODAL
     ========================================================= */
  var modalHandlers = {};
  function abrirModal(titulo, body, foot, classe) {
    modalHandlers = {};
    document.querySelector('#modal .modal').className = 'modal' + (classe ? ' ' + classe : '');
    $('modal-title').textContent = titulo;
    $('modal-body').innerHTML = body;
    $('modal-foot').innerHTML = foot || '';
    $('modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function fecharModal() { $('modal').hidden = true; document.body.style.overflow = ''; fotoCtx = null; }

  /* =========================================================
     FOTOS: visualizador e galeria do projeto
     ========================================================= */
  var fotoCtx = null;
  function idsProjeto(chave) {
    var ids = [], cart = estado[chave].cart;
    CATEGORIAS.forEach(function (c) { c.itens.forEach(function (it) { if (cart[it.id] > 0) ids.push(it.id); }); });
    return ids;
  }
  function idsContexto(ctx, chave) {
    if (ctx === 'proj') return idsProjeto(chave);
    if (ctx === 'rap') return rapidoIds.slice();
    if (ctx && ctx.indexOf('cat:') === 0) return CATEGORIAS[+ctx.slice(4)].itens.map(function (it) { return it.id; });
    return [];
  }
  function abrirFoto(id, chave, ctx, deGaleria) {
    var ids = idsContexto(ctx, chave);
    if (ids.indexOf(id) < 0) ids = [id];
    fotoCtx = { ids: ids, idx: ids.indexOf(id), chave: chave, ctx: ctx, deGaleria: !!deGaleria };
    desenharFoto();
  }
  function desenharFoto() {
    if (!fotoCtx) return;
    if (fotoCtx.ctx === 'proj') {
      var atual = fotoCtx.ids[fotoCtx.idx];
      fotoCtx.ids = idsProjeto(fotoCtx.chave);
      if (!fotoCtx.ids.length) { fecharModal(); return; }
      var ni = fotoCtx.ids.indexOf(atual);
      fotoCtx.idx = ni >= 0 ? ni : Math.min(fotoCtx.idx, fotoCtx.ids.length - 1);
    }
    var c = fotoCtx, id = c.ids[c.idx], it = PROD[id], q = estado[c.chave].cart[id] || 0, u = fotoUrl(id), n = c.ids.length;
    var body = '<div class="lb"><div class="lb-img" id="lb-img">' +
      (u ? '<img src="' + u + '" alt="' + esc(it.nome) + '">' : '<div class="lb-vazio"><img src="marca/simbolo-preto.svg" alt=""><span>Sem foto no catálogo</span></div>') +
      (n > 1 ? '<button class="lb-seta lb-ant" data-action="foto-ant" aria-label="Anterior">‹</button><button class="lb-seta lb-prox" data-action="foto-prox" aria-label="Próxima">›</button>' : '') +
      '</div><div class="lb-info"><div><div class="lb-cat">' + esc(CATEGORIAS[it.cat].titulo) + (n > 1 ? ' · ' + (c.idx + 1) + ' de ' + n : '') + '</div>' +
      '<div class="lb-nome">' + esc(it.nome) + '</div><div class="lb-preco">' + fmt(it.preco) + (q ? ' · <span class="item-sub">' + q + ' no projeto · ' + fmt(it.preco * q) + '</span>' : '') + '</div></div>' +
      (q ? stepper(c.chave, id, q) : '') + '</div></div>';
    var foot = (c.deGaleria ? '<button class="btn btn-ghost" data-action="galeria" data-proj="' + c.chave + '">← Todas as fotos</button>' : '') +
      (q ? '<button class="btn btn-dark" data-action="fechar-modal">Fechar</button>'
         : '<button class="btn btn-green" data-action="qtd" data-proj="' + c.chave + '" data-id="' + id + '" data-d="1">+ Adicionar ao projeto</button>');
    abrirModal(c.chave === 'rapido' ? 'Simulador Customizável' : 'Catálogo Movement', body, foot, 'modal-foto');
    fotoCtx = c;
    modalHandlers['foto-ant'] = function () { c.idx = (c.idx - 1 + n) % n; desenharFoto(); };
    modalHandlers['foto-prox'] = function () { c.idx = (c.idx + 1) % n; desenharFoto(); };
    var area = $('lb-img'), x0 = null;
    area.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    area.addEventListener('touchend', function (e) {
      if (x0 === null || n < 2) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 45) (dx < 0 ? modalHandlers['foto-prox'] : modalHandlers['foto-ant'])();
    });
  }
  function abrirGaleria(chave) {
    var ids = idsProjeto(chave), t = totais(estado[chave]);
    if (!ids.length) { fecharModal(); return; }
    var h = '<p class="hint" style="margin:0 0 12px">' + plural(t.unidades, 'equipamento', 'equipamentos') + ' · ' + fmt(t.total) + '</p><div class="galeria">';
    ids.forEach(function (id) {
      var it = PROD[id], q = estado[chave].cart[id], u = fotoUrl(id);
      h += '<button class="gal-item" data-action="gal-abrir" data-id="' + id + '"><span class="gal-img">' +
        (u ? '<img loading="lazy" src="' + u + '" alt="">' : '<span class="thumb-vazio"><img src="marca/simbolo-preto.svg" alt=""><small>sem foto</small></span>') +
        '<span class="gal-qtd">' + q + 'x</span></span><span class="gal-nome">' + esc(it.nome) + '</span><span class="gal-sub">' + fmt(it.preco * q) + '</span></button>';
    });
    h += '</div>';
    abrirModal('Fotos do projeto', h, '', 'modal-wide');
    modalHandlers['gal-abrir'] = function (el) { abrirFoto(el.getAttribute('data-id'), chave, 'proj', true); };
  }
  function confirmar(titulo, texto, rotulo, cb) {
    abrirModal(titulo, '<p style="margin:4px 0 8px">' + texto + '</p>',
      '<button class="btn btn-ghost" data-action="fechar-modal">Cancelar</button><button class="btn btn-danger" data-action="confirmar-ok">' + rotulo + '</button>');
    modalHandlers['confirmar-ok'] = function () { fecharModal(); cb(); };
  }

  /* =========================================================
     EVENTOS
     ========================================================= */
  document.addEventListener('click', function (e) {
    var go = e.target.closest('[data-go]');
    if (go) { ir(go.getAttribute('data-go')); return; }
    var el = e.target.closest('[data-action]');
    if (!el) {
      if (e.target.id === 'modal') fecharModal();
      return;
    }
    var a = el.getAttribute('data-action');
    var chave = el.getAttribute('data-proj');
    var id = el.getAttribute('data-id');

    if (modalHandlers[a]) { modalHandlers[a](el); return; }

    switch (a) {
      case 'qtd': {
        var proj = estado[chave];
        var q = (proj.cart[id] || 0) + parseInt(el.getAttribute('data-d'), 10);
        if (q <= 0) delete proj.cart[id]; else proj.cart[id] = Math.min(q, 999);
        persistir();
        if (chave === 'completo') { var sy = window.scrollY; renderCompleto(); window.scrollTo(0, sy); }
        else renderRapido();
        if (fotoCtx && !$('modal').hidden) desenharFoto();
        break;
      }
      case 'ver-foto': abrirFoto(id, chave, el.getAttribute('data-ctx')); break;
      case 'galeria': abrirGaleria(chave); break;
      case 'prazo':
        estado[chave].prazo = parseInt(el.getAttribute('data-meses'), 10);
        persistir(); renderPainel(chave); break;
      case 'toggle-cat': {
        var ci = el.getAttribute('data-cat');
        var g = el.parentNode;
        var abrir = !g.classList.contains('open');
        g.classList.toggle('open', abrir);
        catAbertas[ci] = abrir;
        break;
      }
      case 'chip':
        filtroCat = parseInt(el.getAttribute('data-cat'), 10);
        renderCompleto(); break;
      case 'ver-projeto':
        $('painel-completo').scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
      case 'limpar-completo':
        if (!totais(estado.completo).unidades && !estado.editandoId) return toast('O projeto já está vazio.');
        confirmar('Limpar projeto', 'Remover todos os equipamentos e dados do Simulador Completo?', 'Limpar', function () {
          var vend = estado.completo.vendedor;
          estado.completo = novoProjeto(); estado.completo.vendedor = vend; estado.editandoId = null;
          persistir(); renderCompleto();
        });
        break;
      case 'sair-edicao':
        estado.editandoId = null;
        var v2 = estado.completo.vendedor;
        estado.completo = novoProjeto(); estado.completo.vendedor = v2;
        persistir(); renderCompleto(); break;
      case 'gerar': gerar(chave); break;
      case 'config-rapido': abrirConfigRapido(); break;
      case 'voltar-orcamento': ir(origemOrcamento); break;
      case 'compartilhar-pdf': compartilharPdf(); break;
      case 'tipo-doc': mudarTipoDoc(el.getAttribute('data-tipo')); break;
      case 'verificar-atualizacao': verificarAtualizacao(true); break;
      case 'aplicar-atualizacao': aplicarAtualizacao(); break;
      case 'fechar-atualizacao': $('update-bar').hidden = true; break;
      case 'baixar-pdf':
        obterPdf().then(function (p) { baixar(p.blob, p.nome); toast('PDF salvo em <b>Downloads</b>.'); }); break;
      case 'hist-abrir': { var h = buscarHist(id); if (h) abrirOrcamento(JSON.parse(JSON.stringify(h)), 'historico'); break; }
      case 'hist-editar': { var he = buscarHist(id); if (he) carregarNoCompleto(he, true); break; }
      case 'hist-duplicar': { var hd = buscarHist(id); if (hd) carregarNoCompleto(hd, false); break; }
      case 'hist-excluir': {
        var hx = buscarHist(id);
        if (!hx) break;
        confirmar('Excluir orçamento', 'Excluir o orçamento <b>Nº ' + esc(hx.numero) + '</b> (' + esc(hx.cliente) + ') do histórico deste aparelho?', 'Excluir', function () {
          save(K_HIST, listaHist().filter(function (x) { return x.id !== id; }));
          if (estado.editandoId === id) { estado.editandoId = null; persistir(); }
          atualizarBadge();
          if (telaAtual === 'home') renderHome(); else renderHistorico();
          toast('Orçamento excluído.');
        });
        break;
      }
      case 'menu-backup': menuBackup(); break;
      case 'backup-exportar': exportarBackup(); break;
      case 'backup-importar': $('input-backup').click(); break;
      case 'fechar-modal': fecharModal(); break;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target, campo = t.getAttribute('data-campo'), chave = t.getAttribute('data-proj');
    if (campo && chave && t.type !== 'checkbox') {
      estado[chave][campo] = t.value;
      if (campo === 'vendedor') estado.ultimoVendedor = t.value;
      persistir();
      if (campo === 'aptos') atualizarPorApto(chave);
      return;
    }
    if (t.id === 'busca-completo') { var sy = window.scrollY; renderCompleto(); window.scrollTo(0, sy); }
    if (t.id === 'busca-historico') renderHistorico();
    if (t.id === 'orc-nome-arquivo') pdfAtual = null;
  });

  document.addEventListener('change', function (e) {
    var t = e.target, campo = t.getAttribute('data-campo'), chave = t.getAttribute('data-proj');
    if (t.type === 'checkbox' && campo && chave) {
      var p = estado[chave];
      p[campo] = t.checked;
      if (!p.aq && !p.loc) { p[campo] = true; t.checked = true; toast('Mantenha ao menos uma condição de pagamento.'); }
      persistir(); renderPainel(chave);
    }
    if (t.id === 'input-backup' && t.files && t.files[0]) { importarBackup(t.files[0]); t.value = ''; }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('modal').hidden) fecharModal();
    if (fotoCtx && !$('modal').hidden && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) modalHandlers[e.key === 'ArrowRight' ? 'foto-prox' : 'foto-ant']();
    if (e.key === 'Enter' && e.target.matches && e.target.matches('input.input')) e.target.blur();
  });

  // Botão "voltar" do Android: volta para a tela anterior lógica
  window.addEventListener('popstate', function () {});

  /* ---------- início ---------- */
  $('topbar-tabela').textContent = 'Tabela ' + TABELA.numero;
  atualizarBadge();
  var inicial = (location.hash || '').replace('#', '');
  ir(['completo', 'rapido', 'historico'].indexOf(inicial) >= 0 ? inicial : 'home');

  /* =========================================================
     ATUALIZAÇÃO DO APP
     Compara js/versao.js do site com a versão em uso.
     ========================================================= */
  var swReg = null, versaoNova = null, atualizando = false;
  var K_ATUALIZADO = 'simmov2_atualizado_de';

  function cmpVersao(a, b) {
    var x = String(a).split('.'), y = String(b).split('.');
    for (var i = 0; i < Math.max(x.length, y.length); i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d;
    }
    return 0;
  }

  function lerVersaoDoSite() {
    return fetch('js/versao.js?v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
      .then(function (t) {
        var v = (t.match(/APP_VERSAO\s*=\s*['"]([^'"]+)/) || [])[1];
        var n = (t.match(/APP_NOVIDADES\s*=\s*['"]([^'"]*)/) || [])[1] || '';
        if (!v) throw new Error('sem versão');
        return { versao: v, novidades: n };
      });
  }

  function verificarAtualizacao(manual) {
    if (manual) $('versao-btn').textContent = 'Verificando…';
    return lerVersaoDoSite().then(function (site) {
      mostrarVersao();
      if (cmpVersao(site.versao, APP_VERSAO) > 0) {
        versaoNova = site;
        $('update-info').textContent = 'Versão ' + site.versao + (site.novidades ? ' · ' + site.novidades : '');
        $('update-bar').hidden = false;
        if (swReg) swReg.update().catch(function () {});   // já vai baixando em segundo plano
      } else if (manual) {
        toast('Você já está na versão mais recente (<b>' + esc(APP_VERSAO) + '</b>).');
      }
    }).catch(function () {
      mostrarVersao();
      if (manual) toast('Sem internet agora. Tente de novo quando estiver conectado.');
    });
  }

  function aplicarAtualizacao() {
    if (atualizando) return;
    atualizando = true;
    var btn = document.querySelector('[data-action="aplicar-atualizacao"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Atualizando…'; }
    try { localStorage.setItem(K_ATUALIZADO, APP_VERSAO); } catch (e) {}
    var recarregar = function () { location.reload(); };
    if (!swReg) return recarregar();
    // baixa a versão nova e recarrega quando ela assumir (com limite de tempo)
    var feito = false;
    var fim = function () { if (!feito) { feito = true; recarregar(); } };
    navigator.serviceWorker.addEventListener('controllerchange', fim);
    swReg.update().catch(function () {}).then(function () {
      if (!swReg.installing && !swReg.waiting) setTimeout(fim, 600);
    });
    setTimeout(fim, 15000);
  }

  function mostrarVersao() {
    $('versao-btn').textContent = 'Versão ' + APP_VERSAO + ' · Verificar atualização';
  }

  function avisarSeAtualizou() {
    var de = null;
    try { de = localStorage.getItem(K_ATUALIZADO); localStorage.removeItem(K_ATUALIZADO); } catch (e) {}
    if (de && de !== APP_VERSAO) {
      toast('App atualizado para a versão <b>' + esc(APP_VERSAO) + '</b>.' + (APP_NOVIDADES ? '<br>' + esc(APP_NOVIDADES) : ''), 5000);
    }
  }

  mostrarVersao();
  avisarSeAtualizou();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // updateViaCache 'none': ao procurar versão nova, ignora o cache do navegador
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { swReg = r; }).catch(function () {});
  }
  verificarAtualizacao(false);
  // confere de novo quando o app volta para a frente (ex.: ficou aberto em segundo plano)
  var ultimaVerif = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - ultimaVerif > 60000) {
      ultimaVerif = Date.now();
      verificarAtualizacao(false);
    }
  });
})();
