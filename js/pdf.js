/* =========================================================
   SimMov v2 — Documento de orçamento (A4) e gerador de PDF
   Desenha cada página num canvas (150 dpi) e monta um PDF
   com as páginas como imagem JPEG — sem bibliotecas externas.
   ========================================================= */
(function () {
  'use strict';

  var W = 1240, H = 1754;           // A4 a 150 dpi
  var M = 84;                       // margem lateral
  var GREEN = '#a6f861', BLACK = '#000000', GRAY = '#ebeef1', TEXT = '#111111', MUTED = '#5d6670';
  var DISPLAY = '"Archivo", "Arial Black", Arial, sans-serif';
  var BODY = '"Inter", Arial, sans-serif';
  var FOOTER_TOP = H - 132;

  var imgs = {};
  function loadImg(key, src) {
    return new Promise(function (res) {
      if (imgs[key]) return res(imgs[key]);
      var im = new Image();
      im.onload = function () { imgs[key] = im; res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }

  function fotoSrc(id) {
    return (window.IMAGENS && IMAGENS[id]) ? 'img/equip/' + IMAGENS[id] + '.webp' : '';
  }

  // orc + fotos=true: carrega também as fotos dos itens do orçamento
  function prepararRecursos(orc, fotos) {
    var extras = [];
    if (orc && fotos) {
      orc.itens.forEach(function (it) {
        var src = fotoSrc(it.id);
        if (src) extras.push(loadImg('f:' + it.id, src));
      });
    }
    return prepararBase().then(function () { return Promise.all(extras); }).catch(function () {});
  }

  function prepararBase() {
    var fontes = [];
    if (document.fonts && document.fonts.load) {
      fontes = [
        document.fonts.load('800 40px "Archivo"'),
        document.fonts.load('700 40px "Archivo"'),
        document.fonts.load('400 20px "Inter"'),
        document.fonts.load('600 20px "Inter"'),
        document.fonts.load('700 20px "Inter"'),
        document.fonts.load('800 20px "Inter"')
      ];
    }
    return Promise.all(fontes.concat([
      loadImg('logoBranco', 'marca/movement-branco.svg'),
      loadImg('simboloVerde', 'marca/simbolo-verde.svg'),
      loadImg('simboloPreto', 'marca/simbolo-preto.svg')
    ])).catch(function () {});
  }

  function fmt(v) {
    var neg = v < 0; v = Math.abs(v);
    var p = v.toFixed(2).split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + 'R$ ' + p[0] + ',' + p[1];
  }

  /* ---------- helpers de desenho ---------- */
  function font(ctx, weight, size, display) {
    ctx.font = weight + ' ' + size + 'px ' + (display ? DISPLAY : BODY);
    if ('fontStretch' in ctx) ctx.fontStretch = display ? 'semi-expanded' : 'normal';
  }
  function txt(ctx, s, x, y, color, align) {
    ctx.fillStyle = color || TEXT;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(s, x, y);
  }
  function spaced(ctx, s, x, y, color, spacing, align) {
    if ('letterSpacing' in ctx) {
      ctx.letterSpacing = spacing + 'px';
      txt(ctx, s, x, y, color, align);
      ctx.letterSpacing = '0px';
    } else {
      txt(ctx, s, x, y, color, align);
    }
  }
  function wrap(ctx, s, maxW) {
    var words = String(s).split(/\s+/), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = words[i]; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r, fill) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  /* Barras inclinadas — elemento de identidade Movement */
  function stripes(ctx, xRight, y, h, n, color) {
    ctx.fillStyle = color;
    var x = xRight;
    for (var i = n; i >= 1; i--) {
      var w = 4 + i * 2.6;
      var skew = h * 0.28;
      x -= w;
      ctx.beginPath();
      ctx.moveTo(x + skew, y);
      ctx.lineTo(x + w + skew, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
      x -= 10;
    }
  }
  function drawImgW(ctx, im, x, y, w) {
    if (!im) return 0;
    var h = w * (im.naturalHeight || im.height) / (im.naturalWidth || im.width);
    ctx.drawImage(im, x, y, w, h);
    return h;
  }

  /* ---------- cabeçalho / rodapé ---------- */
  function header(ctx, orc, first) {
    var hh = first ? 272 : 150;
    ctx.fillStyle = BLACK;
    ctx.fillRect(0, 0, W, hh);

    // símbolo grande, sutil (recortado dentro do cabeçalho)
    if (imgs.simboloVerde) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, hh); ctx.clip();
      ctx.globalAlpha = 0.10;
      ctx.drawImage(imgs.simboloVerde, W - 330, -120, 420, 420);
      ctx.restore();
    }

    var logoW = first ? 360 : 250;
    var y0 = first ? 80 : 50;
    if (imgs.logoBranco) {
      var lh = drawImgW(ctx, imgs.logoBranco, M, y0, logoW);
      font(ctx, '700', first ? 22 : 17, true);
      spaced(ctx, 'NITERÓI', M, y0 + lh + (first ? 40 : 32), GREEN, 5);
    } else {
      font(ctx, '800', first ? 54 : 38, true);
      txt(ctx, 'MOVEMENT', M, y0 + 46, '#fff');
    }

    font(ctx, '800', first ? 44 : 30, true);
    txt(ctx, 'ORÇAMENTO', W - M, y0 + (first ? 40 : 30), '#fff', 'right');
    font(ctx, '700', first ? 24 : 19, false);
    txt(ctx, 'Nº ' + orc.numero, W - M, y0 + (first ? 82 : 62), GREEN, 'right');
    if (first) {
      font(ctx, '500', 21, false);
      txt(ctx, 'Emitido em ' + orc.dataTexto, W - M, y0 + 118, '#b8bfc7', 'right');
    }

    if (first) stripes(ctx, W - M + 6, hh - 44, 20, 13, GREEN);
    return hh;
  }

  function footer(ctx, pagina, total) {
    var y = FOOTER_TOP;
    ctx.fillStyle = GRAY;
    ctx.fillRect(M, y, W - 2 * M, 2);
    if (imgs.simboloPreto) ctx.drawImage(imgs.simboloPreto, M, y + 30, 54, 54);
    font(ctx, '800', 21, true);
    txt(ctx, 'Movement Niterói', M + 72, y + 54, TEXT);
    font(ctx, '500', 17, false);
    txt(ctx, 'Life is motion.', M + 72, y + 80, MUTED);

    font(ctx, '500', 14.5, false);
    txt(ctx, 'Não é documento fiscal · Não é válido como recibo e como garantia', W - M, y + 50, MUTED, 'right');
    txt(ctx, 'de mercadoria · Não comprova pagamento', W - M, y + 70, MUTED, 'right');
    font(ctx, '700', 15, false);
    txt(ctx, 'Página ' + pagina + ' de ' + total, W - M, y + 98, TEXT, 'right');
  }

  /* ---------- blocos ---------- */
  function infoBlock(ctx, orc, y) {
    var colW = (W - 2 * M) / 2;
    var campos = [
      ['CLIENTE', orc.cliente],
      ['VENDEDOR(A)', orc.vendedor]
    ];
    var direita = [
      ['APARTAMENTOS', orc.aptos > 0 ? String(orc.aptos) : '—'],
      ['TABELA DE REFERÊNCIA', 'Movement nº ' + orc.tabela]
    ];
    function col(lista, x) {
      var yy = y;
      for (var i = 0; i < lista.length; i++) {
        font(ctx, '700', 15, false);
        spaced(ctx, lista[i][0], x, yy, MUTED, 2);
        font(ctx, '700', 27, false);
        var linhas = wrap(ctx, lista[i][1], colW - 30);
        txt(ctx, linhas[0] + (linhas.length > 1 ? '…' : ''), x, yy + 36, TEXT);
        yy += 76;
      }
    }
    col(campos, M);
    col(direita, M + colW + 20);
    return y + 76 * 2 - 10;
  }

  var COLS = { nome: M + 22, qtd: 700, unit: 935, total: W - M - 22 };
  var NOME_MAX = 560;

  function tableHeader(ctx, y) {
    roundRect(ctx, M, y, W - 2 * M, 54, 10, BLACK);
    font(ctx, '700', 15.5, false);
    var ty = y + 34;
    spaced(ctx, 'EQUIPAMENTO', COLS.nome, ty, '#fff', 2);
    spaced(ctx, 'QTD.', COLS.qtd, ty, GREEN, 2, 'center');
    spaced(ctx, 'UNITÁRIO', COLS.unit, ty, '#fff', 2, 'right');
    spaced(ctx, 'TOTAL', COLS.total, ty, '#fff', 2, 'right');
    return y + 54;
  }

  function rowHeight(ctx, item) {
    font(ctx, '600', 22, false);
    var lines = wrap(ctx, item.nome, NOME_MAX);
    return { lines: lines, h: 26 + lines.length * 29 };
  }

  function drawRow(ctx, item, y, layout, zebra) {
    if (zebra) { ctx.fillStyle = '#f5f7f9'; ctx.fillRect(M, y, W - 2 * M, layout.h); }
    font(ctx, '600', 22, false);
    var ly = y + 13 + 22;
    for (var i = 0; i < layout.lines.length; i++) {
      txt(ctx, layout.lines[i], COLS.nome, ly + i * 29, TEXT);
    }
    var cy = y + layout.h / 2 + 8;
    font(ctx, '800', 22, false);
    txt(ctx, (item.qty < 10 ? '0' : '') + item.qty, COLS.qtd, cy, TEXT, 'center');
    font(ctx, '500', 20, false);
    txt(ctx, fmt(item.preco), COLS.unit, cy, MUTED, 'right');
    font(ctx, '700', 21, false);
    txt(ctx, fmt(item.preco * item.qty), COLS.total, cy, TEXT, 'right');
    ctx.fillStyle = GRAY;
    ctx.fillRect(M, y + layout.h - 1, W - 2 * M, 1);
    return y + layout.h;
  }

  function totalsBlock(ctx, orc, y) {
    var h = 128;
    var boxW = 520;
    var x = W - M - boxW;
    roundRect(ctx, x, y, boxW, h, 18, BLACK);
    stripes(ctx, x + boxW - 26, y + 30, 12, 7, GREEN);
    font(ctx, '700', 15, false);
    spaced(ctx, 'INVESTIMENTO TOTAL', x + 30, y + 42, GREEN, 2.5);
    font(ctx, '800', 44, true);
    txt(ctx, fmt(orc.total), x + 30, y + 98, '#fff');

    font(ctx, '700', 15, false);
    spaced(ctx, 'RESUMO', M, y + 42, MUTED, 2.5);
    font(ctx, '700', 25, false);
    txt(ctx, orc.unidades + (orc.unidades === 1 ? ' unidade' : ' unidades'), M, y + 80, TEXT);
    font(ctx, '500', 20, false);
    txt(ctx, orc.itens.length + (orc.itens.length === 1 ? ' modelo de equipamento' : ' modelos de equipamentos'), M, y + 110, MUTED);
    return y + h;
  }

  function sectionTitle(ctx, t, y) {
    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.moveTo(M + 6, y - 22); ctx.lineTo(M + 24, y - 22); ctx.lineTo(M + 18, y); ctx.lineTo(M, y); ctx.closePath(); ctx.fill();
    font(ctx, '800', 24, true);
    txt(ctx, t, M + 38, y, TEXT);
    return y + 26;
  }

  function aquisicaoHeight(ctx, orc) {
    font(ctx, '500', 21, false);
    return 62 + wrap(ctx, orc.textoAquisicao, W - 2 * M - 60).length * 30;
  }
  function aquisicaoBlock(ctx, orc, y) {
    var h = aquisicaoHeight(ctx, orc);
    roundRect(ctx, M, y, W - 2 * M, h, 16, GRAY);
    font(ctx, '700', 15, false);
    spaced(ctx, 'AQUISIÇÃO DIRETA', M + 30, y + 36, MUTED, 2.5);
    font(ctx, '500', 21, false);
    var l = wrap(ctx, orc.textoAquisicao, W - 2 * M - 60);
    for (var i = 0; i < l.length; i++) txt(ctx, l[i], M + 30, y + 68 + i * 30, TEXT);
    return y + h;
  }

  var ROW_P = 46;
  function locacaoHeight(orc) {
    var h = 196;
    if (orc.todosPrazos) h += 14 + 60 + ROW_P * orc.tabelaPrazos.length + 14;
    return h;
  }
  function locacaoBlock(ctx, orc, y) {
    var h = locacaoHeight(orc);
    roundRect(ctx, M, y, W - 2 * M, h, 18, BLACK);
    font(ctx, '700', 15, false);
    spaced(ctx, 'LOCAÇÃO OPERACIONAL', M + 32, y + 44, GREEN, 2.5);

    font(ctx, '800', 50, true);
    txt(ctx, fmt(orc.parcela), M + 32, y + 112, '#fff');
    var pw = ctx.measureText(fmt(orc.parcela)).width;
    font(ctx, '600', 22, false);
    txt(ctx, '/mês', M + 42 + pw, y + 112, '#b8bfc7');
    font(ctx, '500', 21, false);
    txt(ctx, 'em ' + orc.prazo + ' parcelas mensais', M + 32, y + 150, '#b8bfc7');

    if (orc.aptos > 0) {
      var bx = W - M - 400, bw = 368;
      roundRect(ctx, bx, y + 34, bw, 132, 14, GREEN);
      font(ctx, '700', 14.5, false);
      spaced(ctx, 'POR APARTAMENTO', bx + 24, y + 70, BLACK, 2);
      font(ctx, '800', 36, true);
      txt(ctx, fmt(orc.porApto), bx + 24, y + 118, BLACK);
      font(ctx, '600', 17, false);
      txt(ctx, 'por mês · ' + orc.aptos + ' aptos', bx + 24, y + 148, BLACK);
    }

    if (orc.todosPrazos) {
      var ty = y + 196 + 14 - 10;
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(M + 32, ty, W - 2 * M - 64, 1);
      font(ctx, '700', 14.5, false);
      spaced(ctx, 'PRAZO', M + 32, ty + 40, '#9aa3ad', 2);
      spaced(ctx, 'PARCELA MENSAL', 760, ty + 40, '#9aa3ad', 2, 'right');
      if (orc.aptos > 0) spaced(ctx, 'POR APARTAMENTO', W - M - 32, ty + 40, '#9aa3ad', 2, 'right');
      for (var i = 0; i < orc.tabelaPrazos.length; i++) {
        var p = orc.tabelaPrazos[i];
        var ry = ty + 60 + i * ROW_P;
        var sel = p.meses === orc.prazo;
        if (sel) roundRect(ctx, M + 18, ry, W - 2 * M - 36, ROW_P - 4, 10, '#1d1d1d');
        font(ctx, sel ? '800' : '600', 21, false);
        txt(ctx, p.meses + ' meses', M + 32, ry + 29, sel ? GREEN : '#fff');
        txt(ctx, fmt(p.parcela) + '/mês', 760, ry + 29, '#fff', 'right');
        if (orc.aptos > 0) txt(ctx, fmt(p.porApto) + '/mês', W - M - 32, ry + 29, sel ? GREEN : '#fff', 'right');
      }
    }
    return y + h;
  }

  /* ---------- versão com fotos: cartões em 2 colunas ---------- */
  var CARD_GAP = 24, CARD_W = (W - 2 * M - CARD_GAP) / 2, FOTO_H = 290;

  function cardLayout(ctx, item) {
    font(ctx, '700', 23, false);
    var lines = wrap(ctx, item.nome, CARD_W - 48);
    if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] += '…'; }
    return { lines: lines, h: FOTO_H + 40 + (lines.length - 1) * 30 + 62 };
  }

  // cor média dos 4 cantos da foto (o fundo dela)
  var coresFundo = {};
  function corFundo(id, im) {
    if (coresFundo[id]) return coresFundo[id];
    var cor = GRAY;
    try {
      var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      var c = document.createElement('canvas');
      c.width = iw; c.height = ih;
      var cx = c.getContext('2d');
      cx.drawImage(im, 0, 0);
      var r = 0, g = 0, b = 0, pts = [[2, 2], [iw - 3, 2], [2, ih - 3], [iw - 3, ih - 3]];
      pts.forEach(function (p) {
        var d = cx.getImageData(p[0], p[1], 1, 1).data;
        r += d[0]; g += d[1]; b += d[2];
      });
      cor = 'rgb(' + Math.round(r / 4) + ',' + Math.round(g / 4) + ',' + Math.round(b / 4) + ')';
    } catch (e) {}
    coresFundo[id] = cor;
    return cor;
  }

  function drawCard(ctx, item, x, y, h, lay) {
    roundRect(ctx, x, y, CARD_W, h, 18, GRAY);

    // foto (contida na área de cima, sobre um painel na cor do fundo da própria foto)
    var im = imgs['f:' + item.id];
    var bx = x + 24, by = y + 18, bw = CARD_W - 48, bh = FOTO_H - 30;
    if (im) {
      roundRect(ctx, x + 12, y + 12, CARD_W - 24, FOTO_H - 12, 12, corFundo(item.id, im));
      var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      var s = Math.min(bw / iw, bh / ih);
      var dw = iw * s, dh = ih * s;
      ctx.drawImage(im, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
    } else {
      if (imgs.simboloPreto) {
        ctx.save(); ctx.globalAlpha = 0.12;
        ctx.drawImage(imgs.simboloPreto, x + CARD_W / 2 - 50, by + bh / 2 - 70, 100, 100);
        ctx.restore();
      }
      font(ctx, '600', 17, false);
      txt(ctx, 'Foto indisponível', x + CARD_W / 2, by + bh / 2 + 66, MUTED, 'center');
    }

    // quantidade em destaque
    var q = (item.qty < 10 ? '0' : '') + item.qty + (item.qty === 1 ? ' unidade' : ' unidades');
    font(ctx, '800', 17, false);
    var qw = ctx.measureText(q).width + 32;
    roundRect(ctx, x + 18, y + 18, qw, 38, 19, BLACK);
    txt(ctx, q, x + 18 + qw / 2, y + 43, GREEN, 'center');

    // nome
    font(ctx, '700', 23, false);
    var ny = y + FOTO_H + 40;
    for (var i = 0; i < lay.lines.length; i++) txt(ctx, lay.lines[i], x + 24, ny + i * 30, TEXT);

    // valores
    var vy = y + h - 26;
    font(ctx, '500', 18, false);
    txt(ctx, fmt(item.preco) + ' un.', x + 24, vy, MUTED);
    font(ctx, '800', 22, false);
    txt(ctx, fmt(item.preco * item.qty), x + CARD_W - 24, vy, TEXT, 'right');
  }

  /* ---------- montagem das páginas ---------- */
  function renderizarPaginas(orc, opts) {
    opts = opts || {};
    var paginas = [];
    var ctx, y;
    var LIMITE = FOOTER_TOP - 30;

    function novaPagina(first) {
      var c = document.createElement('canvas');
      c.width = W; c.height = H;
      ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      paginas.push(c);
      y = header(ctx, orc, first) + (first ? 56 : 50);
    }

    novaPagina(true);
    y = infoBlock(ctx, orc, y + 6) + 22;
    y = sectionTitle(ctx, 'Relação de equipamentos', y) + 16;

    if (opts.fotos) {
      y += 6;
      for (var c = 0; c < orc.itens.length; c += 2) {
        var a = orc.itens[c], b = orc.itens[c + 1];
        var la = cardLayout(ctx, a), lb = b ? cardLayout(ctx, b) : null;
        var hRow = Math.max(la.h, lb ? lb.h : 0);
        if (y + hRow > LIMITE) novaPagina(false);
        drawCard(ctx, a, M, y, hRow, la);
        if (b) drawCard(ctx, b, M + CARD_W + CARD_GAP, y, hRow, lb);
        y += hRow + CARD_GAP;
      }
      y -= CARD_GAP;
    } else {
      y = tableHeader(ctx, y);
      for (var i = 0; i < orc.itens.length; i++) {
        var lay = rowHeight(ctx, orc.itens[i]);
        if (y + lay.h > LIMITE) {
          novaPagina(false);
          y = tableHeader(ctx, y);
        }
        y = drawRow(ctx, orc.itens[i], y, lay, i % 2 === 1);
      }
    }

    // Totais
    y += 22;
    if (y + 128 > LIMITE) { novaPagina(false); }
    y = totalsBlock(ctx, orc, y) + 30;

    // Condições
    var blocos = [];
    if (orc.aq) blocos.push({ h: aquisicaoHeight(ctx, orc), fn: aquisicaoBlock });
    if (orc.loc) blocos.push({ h: locacaoHeight(orc), fn: locacaoBlock });
    if (blocos.length) {
      if (y + 50 + blocos[0].h > LIMITE) novaPagina(false);
      y = sectionTitle(ctx, 'Condições de pagamento', y + 20) + 18;
      for (var b = 0; b < blocos.length; b++) {
        if (y + blocos[b].h > LIMITE) { novaPagina(false); }
        y = blocos[b].fn(ctx, orc, y) + 14;
      }
    }

    for (var p = 0; p < paginas.length; p++) {
      footer(paginas[p].getContext('2d'), p + 1, paginas.length);
    }
    return paginas;
  }

  /* ---------- PDF (imagens JPEG por página) ---------- */
  function dataUrlToBytes(dataUrl) {
    var b64 = dataUrl.split(',')[1];
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pdfString(s) {
    // texto ASCII seguro para metadados
    return '(' + String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '').replace(/([\\()])/g, '\\$1') + ')';
  }

  function montarPdf(canvases, titulo) {
    var enc = new TextEncoder();
    var parts = [], offsets = [], size = 0;
    function push(x) {
      var b = typeof x === 'string' ? enc.encode(x) : x;
      parts.push(b); size += b.length;
    }
    var n = canvases.length;
    // objetos: 1 catálogo, 2 páginas, 3 info, depois 3 por página (page, content, image)
    var total = 3 + n * 3;
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    function obj(id, body) {
      offsets[id] = size;
      push(id + ' 0 obj\n');
      if (Array.isArray(body)) body.forEach(push); else push(body);
      push('\nendobj\n');
    }

    var kids = [];
    for (var i = 0; i < n; i++) kids.push((4 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
    obj(3, '<< /Title ' + pdfString(titulo) + ' /Producer (SimMov - Movement Niteroi) /Creator (SimMov) >>');

    var PW = 595.28, PH = 841.89;
    for (var p = 0; p < n; p++) {
      var pageId = 4 + p * 3, contId = pageId + 1, imgId = pageId + 2;
      var jpg = dataUrlToBytes(canvases[p].toDataURL('image/jpeg', 0.9));
      obj(pageId, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im' + p + ' ' + imgId + ' 0 R >> >> /Contents ' + contId + ' 0 R >>');
      var stream = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im' + p + ' Do Q';
      obj(contId, '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      obj(imgId, ['<< /Type /XObject /Subtype /Image /Width ' + canvases[p].width + ' /Height ' + canvases[p].height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n', jpg, '\nendstream']);
    }

    var xref = size;
    var x = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (var k = 1; k <= total; k++) x += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
    push(x);
    push('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function canvasToBlob(c, type, q) {
    return new Promise(function (res) {
      if (c.toBlob) c.toBlob(function (b) { res(b); }, type, q);
      else res(new Blob([dataUrlToBytes(c.toDataURL(type, q))], { type: type }));
    });
  }

  window.SimPDF = {
    preparar: prepararRecursos,
    renderizar: renderizarPaginas,
    montarPdf: montarPdf,
    canvasToBlob: canvasToBlob,
    fmt: fmt
  };
})();
