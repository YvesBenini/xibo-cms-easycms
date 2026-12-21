/*
 * The brand wall: a shop's whole menu on one screen, as one widget.
 *
 * Every section of the menu ("Brand -- Section" categories, bigmenu.js
 * splitName) is drawn from ONE data request: Xibo's menu board products of
 * the whole menu, each carrying its section (menuCategoryId, menuCategory,
 * menuCategoryCode: xibo/patches/menu-sections.sh). The sections flow down N
 * columns of equal height, a brand per card; a card that does not fit the
 * rest of a column goes on in the next one under its brand's name, and when
 * the whole menu does not fit, every size shrinks together until it does.
 * Nothing is ever cut off, and products added later find their place.
 *
 * One drawing for both sides, so the preview is the screen:
 *   - Studio's preview imports it (previews.js brandwall);
 *   - the player runs it inside the menu board template
 *     easycms_studio_brand_wall (xibo/templates/easycms-studio-brand-wall.xml),
 *     which xibo/templates/build-brand-wall.mjs builds from this file.
 * So this file is plain ES5 (players' web views can be old: no grid, no flex
 * gap), with no imports and no style sheet (Studio's CSP allows element
 * styles only); its only export is the last line (the build drops it).
 *
 * A product's fields are Studio's (shop-menu.js readShop, which this
 * mirrors): sizes are plain options ("1 g" = 8), the rest one hidden option
 * "~shop:m=Qfarms&k=Dry%20Sift&s=hybrid&thc=22&out=5%20g", badges "~tags:new",
 * an offer "~promo:…" (menus.js isOn). Products typed before keep "1 g · Dry
 * Sift" in the description (bwSplitDesc).
 */

var BW_STRAINS = { indica: 'Indica', sativa: 'Sativa', hybrid: 'Hybrid' };
var BW_SPLIT = /\s+(?:--|–|—)\s+/;

function bwTrim(s) {
  return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
}

function bwNum(v) {
  var n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return isNaN(n) ? null : n;
}

function bwDecode(v) {
  try {
    return decodeURIComponent(v);
  } catch (e) {
    return v;
  }
}

/** "Brand -- Section": the brand and the section (bigmenu.js splitName). */
function bwSplitName(name) {
  var text = bwTrim(name);
  var m = BW_SPLIT.exec(text);
  if (!m) return { group: text, part: '' };
  return { group: bwTrim(text.slice(0, m.index)), part: bwTrim(text.slice(m.index + m[0].length)) };
}

/** "8 x 5 mg · Qfarms", "5 g - Merk: Fyta", "1 g" or free text: a size and a detail. */
function bwSplitDesc(raw) {
  raw = bwTrim(raw);
  if (!raw) return { pack: '', detail: '' };
  var m = raw.match(/^(.+?)\s*(?:[·•|–—]|\s-\s)\s*(?:Merk:\s*)?(.+)$/i) || raw.match(/^(.+?)\s*-\s*Merk:\s*(.+)$/i);
  if (m) return { pack: bwTrim(m[1]), detail: bwTrim(m[2]) };
  if (raw.length <= 12) return { pack: raw, detail: '' };
  return { pack: '', detail: raw };
}

/** "d=1,5&f=2026-12-01&t=2026-12-31&h=16:00-18:00" (menus.js decodeRule). */
function bwRule(text) {
  var rule = { extra: {} };
  var parts = String(text || '').split('&');
  for (var i = 0; i < parts.length; i++) {
    var at = parts[i].indexOf('=');
    if (at < 1) continue;
    var k = parts[i].slice(0, at);
    var v = bwDecode(parts[i].slice(at + 1));
    if (k === 'd') {
      rule.days = [];
      var ds = v.split(',');
      for (var j = 0; j < ds.length; j++) if (/^[0-6]$/.test(ds[j])) rule.days.push(Number(ds[j]));
    } else if (k === 'f') rule.from = v;
    else if (k === 't') rule.to = v;
    else if (k === 'h') rule.hours = v;
    else rule.extra[k] = v;
  }
  return rule;
}

/** Whether a rule is on now, on the screen's own clock (menus.js isOn). */
function bwIsOn(rule, now) {
  if (!rule) return false;
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var day = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  if (rule.from && day < rule.from) return false;
  if (rule.to && day > rule.to) return false;
  if (rule.days && rule.days.length) {
    var hit = false;
    for (var i = 0; i < rule.days.length; i++) if (rule.days[i] === now.getDay()) hit = true;
    if (!hit) return false;
  }
  var m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(rule.hours || '');
  if (m) {
    var t = now.getHours() * 60 + now.getMinutes();
    var a = Number(m[1]) * 60 + Number(m[2]);
    var b = Number(m[3]) * 60 + Number(m[4]);
    if (a <= b ? t < a || t >= b : t < a && t >= b) return false;
  }
  return true;
}

/**
 * A product as the wall reads it: { name, out, sizes: [{ label, price, out }],
 * shop (Studio's fields, or false), detail, tags: [], promo }.
 * Options come as { name, value } on the player and { option, value } in Studio.
 */
function bwProduct(product, decimal, now) {
  var opts = product.productOptions || [];
  var sizes = [];
  var info = null;
  var tags = [];
  var promo = null;
  var star = false;
  for (var i = 0; i < opts.length; i++) {
    var n = String(opts[i].name != null ? opts[i].name : opts[i].option != null ? opts[i].option : '');
    var v = bwNum(opts[i].value);
    if (n.indexOf('~shop:') === 0) {
      info = {};
      var q = n.slice(6).split('&');
      for (var j = 0; j < q.length; j++) {
        var at = q[j].indexOf('=');
        if (at > 0) info[q[j].slice(0, at)] = bwDecode(q[j].slice(at + 1));
      }
    } else if (n.indexOf('~tags:') === 0) {
      tags = n.slice(6).split(',');
    } else if (n.indexOf('~special') === 0) {
      star = bwIsOn(bwRule(n.slice(9)), now);
    } else if (n.indexOf('~promo') === 0) {
      promo = bwRule(n.slice(7));
      promo.price = promo.extra.np ? null : v;
      promo.label = promo.extra.l || '';
      if (!bwIsOn(promo, now)) promo = null;
    } else if (n.charAt(0) !== '~' && v !== null) {
      sizes.push({ label: n, price: v, out: false });
    }
  }
  var out = Number(product.availability) === 0;
  var shop = !!(info || sizes.length);
  var detail = [];
  if (info) {
    var gone = String(info.out || '').toLowerCase().split('|');
    for (var s = 0; s < sizes.length; s++) {
      for (var g = 0; g < gone.length; g++) if (gone[g] && gone[g] === sizes[s].label.toLowerCase()) sizes[s].out = true;
    }
    var dot = decimal === '.' ? '.' : ',';
    if (info.k) detail.push(info.k);
    if (info.m) detail.push(info.m);
    if (BW_STRAINS[info.s]) detail.push(BW_STRAINS[info.s]);
    if (info.thc) detail.push('THC ' + String(info.thc).replace('.', dot) + '%');
    if (info.cbd) detail.push('CBD ' + String(info.cbd).replace('.', dot) + '%');
  }
  sizes.sort(function (a, b) { return a.price - b.price; });
  var clean = [];
  for (var t = 0; t < tags.length; t++) if (bwTrim(tags[t])) clean.push(bwTrim(tags[t]));
  return { name: bwTrim(product.name), out: out, sizes: sizes, shop: shop, detail: detail.join(' · '), tags: clean, promo: promo, star: star, price: bwNum(product.price), description: product.description || '' };
}

/** How much a size holds, for ordering size columns: "1 g" < "2,5 g" < "8 x 5 mg". */
function bwAmount(label) {
  var m = /(\d+(?:[.,]\d+)?)\s*[x×]?\s*(\d+(?:[.,]\d+)?)?/.exec(label);
  return m ? parseFloat(m[1].replace(',', '.')) * (m[2] ? parseFloat(m[2].replace(',', '.')) : 1) : 1e9;
}

/**
 * Sizes in columns when a section's products share 2 or 3 of them, every
 * product's sizes are among them and at least half have more than one
 * (shop-menu.js sectionLayout, "Auto"); else null: a row per size.
 */
function bwPriceColumns(products, mode) {
  if (mode === 'rows' || !products.length) return null;
  var labels = [];
  var multi = 0;
  for (var i = 0; i < products.length; i++) {
    var p = products[i];
    if (!p.shop || !p.sizes.length) return null;
    if (p.sizes.length > 1) multi++;
    for (var j = 0; j < p.sizes.length; j++) {
      var seen = false;
      for (var k = 0; k < labels.length; k++) if (labels[k].toLowerCase() === p.sizes[j].label.toLowerCase()) seen = true;
      if (!seen) labels.push(p.sizes[j].label);
    }
  }
  if (labels.length < 2 || labels.length > 3 || multi * 2 < products.length) return null;
  labels.sort(function (a, b) { return bwAmount(a) - bwAmount(b); });
  return labels;
}

/**
 * The menu's products as the wall's brands: [{ name, sections: [{ id, name,
 * label, columns, rows: [{ name, detail, pack, prices: [{ value, was, out }],
 * out, tags, promo }] }] }], in the menu's order (a section's code as a
 * number, as Studio sorts them, then its id). chosen: the section names to
 * show, every one when empty. Sections with nothing in them are left out.
 */
function bwBrands(items, cfg) {
  var now = cfg.now || new Date();
  var mode = cfg.descriptionMode || 'split';
  var byId = {};
  var order = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var id = it.menuCategoryId != null && it.menuCategoryId !== '' ? String(it.menuCategoryId) : '';
    var sec = byId[id];
    if (!sec) {
      var code = bwTrim(it.menuCategoryCode);
      sec = byId[id] = { id: id, name: it.menuCategory != null ? String(it.menuCategory) : '', code: /^\d+$/.test(code) ? Number(code) : Infinity, products: [] };
      order.push(sec);
    }
    sec.products.push(bwProduct(it, cfg.decimal, now));
  }
  order.sort(function (a, b) { return a.code - b.code || (Number(a.id) || 0) - (Number(b.id) || 0); });
  var chosen = cfg.sections && cfg.sections.length ? cfg.sections : null;
  var brands = [];
  var byBrand = {};
  for (var s = 0; s < order.length; s++) {
    var sc = order[s];
    if (chosen) {
      var want = false;
      for (var c = 0; c < chosen.length; c++) if (chosen[c] === sc.name) want = true;
      if (!want) continue;
    }
    if (!sc.products.length) continue;
    var parts = bwSplitName(sc.name);
    var key = parts.group.toLowerCase();
    var brand = byBrand[key];
    if (!brand) {
      brand = byBrand[key] = { name: parts.group, sections: [] };
      brands.push(brand);
    }
    var panels = cfg.look === 'panels';
    var columns = panels ? null : bwPriceColumns(sc.products, cfg.sizeLayout);
    var rows = [];
    for (var r = 0; r < sc.products.length; r++) {
      var p = sc.products[r];
      var promoPrice = p.promo && p.promo.price !== null && !isNaN(p.promo.price) ? p.promo.price : null;
      var base = { name: p.name, detail: '', pack: '', out: p.out, tags: p.tags, promo: p.promo ? p.promo.label : '', star: p.star };
      if (panels) {
        // The Big menu: one line per dish, its sizes after the name ("S €9.00 / L €12.00").
        base.prices = [];
        for (var ps = 0; ps < p.sizes.length; ps++) {
          var sp = bwOffer(p.sizes[ps].price, p.sizes[ps].out, promoPrice, ps === 0);
          sp.label = p.sizes[ps].label;
          base.prices.push(sp);
        }
        if (!base.prices.length) base.prices.push(bwOffer(p.price, false, promoPrice, true));
        rows.push(base);
      } else if (p.shop) {
        base.detail = mode === 'hide' ? '' : p.detail;
        if (columns) {
          var row = bwCopy(base);
          row.prices = [];
          for (var k2 = 0; k2 < columns.length; k2++) {
            var hit = null;
            for (var z = 0; z < p.sizes.length; z++) if (p.sizes[z].label.toLowerCase() === columns[k2].toLowerCase()) hit = p.sizes[z];
            row.prices.push(hit ? bwOffer(hit.price, hit.out, promoPrice, k2 === 0) : { value: null, was: null, out: false });
          }
          rows.push(row);
        } else if (p.sizes.length) {
          for (var v = 0; v < p.sizes.length; v++) {
            var one = bwCopy(base);
            one.pack = p.sizes[v].label;
            one.out = p.out || p.sizes[v].out;
            one.prices = [bwOffer(p.sizes[v].price, false, promoPrice, v === 0)];
            rows.push(one);
          }
        } else {
          base.prices = [bwOffer(p.price, false, promoPrice, true)];
          rows.push(base);
        }
      } else {
        if (mode === 'split') {
          var d = bwSplitDesc(p.description);
          base.pack = d.pack;
          base.detail = d.detail;
        } else if (mode === 'line') base.detail = bwTrim(p.description);
        base.prices = [bwOffer(p.price, false, promoPrice, true)];
        rows.push(base);
      }
    }
    brand.sections.push({ id: sc.id, name: sc.name, label: parts.part, columns: columns, rows: rows });
  }
  return brands;
}

function bwCopy(o) {
  var c = {};
  for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) c[k] = o[k];
  return c;
}

/** A price, with an offer on the first (smallest) one: the old price struck before it. */
function bwOffer(price, out, promo, first) {
  if (promo !== null && first && price !== null && promo !== price) return { value: promo, was: price, out: out };
  return { value: price, was: null, out: out };
}

/** A price written the way the shop writes it: "€12", "12,50 €", "12,-". */
function bwMoney(n, cfg) {
  if (n === null || isNaN(n)) return '–';
  var whole = Math.round(n * 100) % 100 === 0;
  var s = n.toFixed(2);
  if (whole && cfg.wholePrices === 'plain') s = String(Math.round(n));
  else if (whole && cfg.wholePrices === 'dash') s = Math.round(n) + '.-';
  if (cfg.decimal !== '.') s = s.replace('.', ',');
  var sym = cfg.currency || '';
  if (!sym) return s;
  return cfg.currencyAfter ? s + ' ' + sym : sym + s;
}

/* ------------------------------------------------------------------ */
/* Flowing the cards into columns                                      */
/* ------------------------------------------------------------------ */

/**
 * Places atoms (pieces that stay together: a brand's header with its first
 * rows, a section's title with its first rows, one row, the last two rows)
 * into at most n columns no taller than height. An atom { h, start (opens a
 * brand's card), cont (the height of the brand and section titles repeated
 * when it opens a column in the middle of a card) }. m: { padTop,
 * padBottom, gap } around and between cards.
 * Returns { cols: the column of each atom, opens: whether it opens a card
 * piece, heights: each column's height } or null when it does not fit.
 */
function bwPlace(atoms, n, height, m) {
  var cols = [];
  var opens = [];
  var heights = [];
  var c = 0;
  var y = 0;
  var open = false;
  var eps = 0.01;
  for (var i = 0; i < atoms.length; i++) {
    var a = atoms[i];
    var add;
    var yy = y;
    if (a.start) {
      if (open) yy += m.padBottom;
      add = (yy > 0 ? m.gap : 0) + m.padTop + a.h;
    } else add = a.h;
    if (yy + add + m.padBottom <= height + eps) {
      y = yy + add;
      cols.push(c);
      opens.push(a.start);
      open = true;
      continue;
    }
    // On to the next column.
    if (y === 0) return null;
    heights.push(y + (open ? m.padBottom : 0));
    c++;
    if (c >= n) return null;
    add = m.padTop + (a.start ? 0 : a.cont) + a.h;
    if (add + m.padBottom > height + eps) return null;
    y = add;
    open = true;
    cols.push(c);
    opens.push(true);
  }
  heights.push(y + (open ? m.padBottom : 0));
  return { cols: cols, opens: opens, heights: heights };
}

/** The lowest column height at which the atoms fit n columns: the columns come out even. */
function bwBalance(atoms, n, m) {
  var total = 0;
  var tallest = 0;
  for (var i = 0; i < atoms.length; i++) {
    total += atoms[i].h + (atoms[i].start ? m.padTop + m.padBottom + m.gap : 0);
    tallest = Math.max(tallest, m.padTop + atoms[i].h + (atoms[i].start ? 0 : atoms[i].cont) + m.padBottom);
  }
  var hi = total + m.padTop + m.padBottom;
  var lo = Math.max(tallest, total / n) - 1;
  if (!bwPlace(atoms, n, hi, m)) return hi;
  for (var step = 0; step < 30 && hi - lo > 0.5; step++) {
    var mid = (lo + hi) / 2;
    if (bwPlace(atoms, n, mid, m)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

function bwEl(tag, css, text) {
  var e = document.createElement(tag);
  if (css) bwCss(e, css);
  if (text != null) e.textContent = text;
  return e;
}

function bwCss(e, css) {
  for (var k in css) if (Object.prototype.hasOwnProperty.call(css, k)) e.style[k] = css[k];
  return e;
}

function bwFlex(e, align) {
  e.style.display = '-webkit-box';
  e.style.display = '-webkit-flex';
  e.style.display = 'flex';
  if (align) {
    e.style.webkitAlignItems = align;
    e.style.alignItems = align;
  }
  return e;
}

function bwGrow(e, grow, shrink, basis) {
  var v = grow + ' ' + shrink + ' ' + basis;
  e.style.webkitFlex = v;
  e.style.flex = v;
  return e;
}

/** A colour with alpha, for fine rules (no color-mix on older players). */
function bwRgba(hex, a) {
  var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
  return m ? 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + a + ')' : 'rgba(0,0,0,' + a + ')';
}

/**
 * Draws the wall into root at W × H (layout pixels).
 * cfg: {
 *   W, H, items, sections: [names] (empty: all), columns: n (1-8),
 *   look: 'studio' (cards) | 'classic' (bars and a price strip) | 'panels'
 *     (the Big menu: a panel per group under a coloured bar, a line per dish),
 *   colors: { panel, text, muted, price, brand, brandText, section, sectionText, strip },
 *   sizes: { name, brand, heading, pack, detail, priceWidth } (at scale 1),
 *   fonts: { body, display, heading }, gap (between cards and columns),
 *   currency, currencyAfter, decimal, wholePrices, sizeLayout, descriptionMode,
 *   unavailableStyle ('strike' | 'dim' | 'soldout'), soldOutText,
 *   tagLabels: { new: 'New', … }, logo: function (brandName) → url or '',
 *   maxScale (1.25), now (a Date, for offers)
 * }
 * Returns { scale, columns, height, fits }.
 */
function brandWall(root, cfg) {
  var W = cfg.W;
  var H = cfg.H;
  var n = Math.max(1, Math.min(8, Math.round(Number(cfg.columns) || 1)));
  var gap = cfg.gap == null ? Math.round(Math.min(W, H) * 0.022) : cfg.gap;
  var panels = cfg.look === 'panels';
  var studio = !panels && cfg.look !== 'classic';
  var col = cfg.colors || {};
  var sz = cfg.sizes || {};
  var fonts = cfg.fonts || {};
  var line = bwRgba(col.text, 0.13);
  var brands = bwBrands(cfg.items || [], cfg);
  var colW = (W - gap * (n - 1)) / n;
  var maxScale = cfg.maxScale || 1.25;

  while (root.firstChild) root.removeChild(root.firstChild);
  bwCss(root, { position: 'relative', width: W + 'px', height: H + 'px', overflow: 'hidden' });
  if (!brands.length) return { scale: 1, columns: n, height: 0, fits: true };

  // Every piece, built once at scale 1; sizes are set again at each scale.
  var built = panels ? bwBuildPanels(brands, cfg) : bwBuild(brands, cfg, studio);
  var stage = bwEl('div', { position: 'absolute', left: '0', top: '0', width: colW + 'px', visibility: 'hidden' });
  root.appendChild(stage);

  var metrics = function (k) {
    bwSize(built, cfg, studio, k, line);
    // Lay every card out in one column of the final width and read each piece's height.
    while (stage.firstChild) stage.removeChild(stage.firstChild);
    for (var b = 0; b < built.length; b++) {
      var card = bwCard(cfg, studio, k);
      card.appendChild(built[b].head);
      card.appendChild(built[b].cont);
      for (var s = 0; s < built[b].sections.length; s++) {
        var sec = built[b].sections[s];
        if (sec.title) card.appendChild(sec.title);
        if (sec.sizeHead) card.appendChild(sec.sizeHead);
        for (var r = 0; r < sec.rows.length; r++) card.appendChild(sec.rows[r]);
      }
      stage.appendChild(card);
    }
    if (studio) for (var b2 = 0; b2 < built.length; b2++) for (var s2 = 0; s2 < built[b2].sections.length; s2++) bwInline(built[b2].sections[s2].rows);
    var pad = bwPads(cfg, studio, k);
    var m = { padTop: pad.top, padBottom: pad.bottom, gap: gap };
    // Three ways to cut the menu into atoms (pieces that stay in one column):
    // whole cards, whole sections, or a few rows at a time. Each atom lists
    // its parts: { s (section), from, to (rows) }.
    var rows = [];
    var sections = [];
    var cards = [];
    for (var i = 0; i < built.length; i++) {
      var B = built[i];
      var contH = B.cont.offsetHeight;
      var headH = B.head.offsetHeight;
      var whole0 = { h: headH, start: true, cont: 0, b: i, parts: [] };
      for (var j = 0; j < B.sections.length; j++) {
        var S = B.sections[j];
        var titleH = (S.title ? S.title.offsetHeight : 0) + (S.sizeHead ? S.sizeHead.offsetHeight : 0);
        var hs = [];
        var secH = titleH;
        for (var q = 0; q < S.rows.length; q++) {
          hs.push(S.rows[q].offsetHeight);
          secH += hs[q];
        }
        var whole = [{ s: j, from: 0, to: hs.length }];
        sections.push(j === 0 ? { h: headH + secH, start: true, cont: 0, b: i, parts: whole } : { h: secH, start: false, cont: contH, b: i, parts: whole });
        whole0.h += secH;
        whole0.parts.push(whole[0]);
        // The title with its first rows (a short section stays whole), then a row at a time, the last two together.
        var first = hs.length <= 4 ? hs.length : 2;
        var h0 = titleH;
        for (var q2 = 0; q2 < first; q2++) h0 += hs[q2];
        if (j === 0) rows.push({ h: headH + h0, start: true, cont: 0, b: i, parts: [{ s: j, from: 0, to: first }] });
        else rows.push({ h: h0, start: false, cont: contH, b: i, parts: [{ s: j, from: 0, to: first }] });
        var q3 = first;
        while (q3 < hs.length) {
          var take = hs.length - q3 === 2 ? 2 : 1;
          rows.push({ h: hs[q3] + (take === 2 ? hs[q3 + 1] : 0), start: false, cont: contH + titleH, b: i, parts: [{ s: j, from: q3, to: q3 + take }] });
          q3 += take;
        }
      }
      cards.push(whole0);
    }
    // The coarsest cut that is nearly as low as the finest, or that fits once
    // the text is as large as it may be: a card or a section is cut across
    // columns only when that lets the text be larger.
    var best = { atoms: rows, m: m, height: bwBalance(rows, n, m) };
    var tries = [cards, sections];
    for (var t = 0; t < tries.length; t++) {
      var h = bwBalance(tries[t], n, m);
      if (h <= best.height * 1.06 || (k >= maxScale - 0.001 && h <= H)) return { atoms: tries[t], m: m, height: h };
    }
    return best;
  };

  // The largest scale at which the menu fits, up to maxScale: heights grow
  // about as the scale does, so each try aims at the height left (a few tries).
  var k = 1;
  var got = metrics(k);
  var lo = null; // the largest scale tried that fits, { k, got }
  var hiK = Infinity; // the smallest that does not
  for (var tries = 0; tries < 9; tries++) {
    if (got.height <= H) lo = { k: k, got: got };
    else hiK = Math.min(hiK, k);
    var aim = k * (H / got.height) * (got.height <= H ? 0.998 : 0.99);
    var next;
    if (!lo) next = Math.max(0.05, Math.min(aim, k * 0.97));
    else if (hiK === Infinity) {
      if (lo.k >= maxScale) break;
      next = Math.min(maxScale, Math.max(aim, lo.k * 1.02));
    } else {
      if (hiK - lo.k < 0.012) break;
      next = Math.max(lo.k + (hiK - lo.k) * 0.15, Math.min(hiK - (hiK - lo.k) * 0.15, aim));
    }
    k = next;
    got = metrics(k);
  }
  if (got.height <= H && (!lo || k > lo.k)) lo = { k: k, got: got };
  if (!lo) lo = { k: k, got: got };
  if (lo.k !== k) got = metrics(lo.k);
  k = lo.k;
  root.removeChild(stage);

  // Into the columns, the block centred top to bottom.
  var placed = bwPlace(got.atoms, n, got.height, got.m) || bwPlace(got.atoms, n, 1e9, got.m);
  var used = 0;
  for (var h = 0; h < placed.heights.length; h++) used = Math.max(used, placed.heights[h]);
  var top = Math.max(0, Math.floor((H - used) / 2));
  var columns = [];
  for (var c = 0; c < n; c++) {
    var colEl = bwEl('div', { position: 'absolute', left: Math.round(c * (colW + gap)) + 'px', top: top + 'px', width: Math.round(colW) + 'px' });
    root.appendChild(colEl);
    columns.push(colEl);
  }
  var card = null;
  for (var a = 0; a < got.atoms.length; a++) {
    var at = got.atoms[a];
    var Bt = built[at.b];
    var P0 = at.parts[0];
    if (placed.opens[a]) {
      card = bwCard(cfg, studio, k);
      if (columns[placed.cols[a]].firstChild) card.style.marginTop = gap + 'px';
      columns[placed.cols[a]].appendChild(card);
      if (at.start) card.appendChild(Bt.head);
      else {
        // Going on from the column before: the brand again, and the section when it is cut.
        card.appendChild(Bt.cont.cloneNode(true));
        if (P0.from > 0) {
          var Sc = Bt.sections[P0.s];
          if (Sc.title) card.appendChild(Sc.title.cloneNode(true));
          if (Sc.sizeHead) card.appendChild(Sc.sizeHead.cloneNode(true));
        }
      }
    }
    for (var pi = 0; pi < at.parts.length; pi++) {
      var part = at.parts[pi];
      var St = Bt.sections[part.s];
      if (part.from === 0) {
        if (St.title) card.appendChild(St.title);
        if (St.sizeHead) card.appendChild(St.sizeHead);
      }
      for (var rr = part.from; rr < part.to; rr++) card.appendChild(St.rows[rr]);
    }
  }
  return { scale: k, columns: n, height: used, fits: used <= H + 0.5 };
}

/** Card paddings at scale k. */
function bwPads(cfg, studio, k) {
  var N = (Number((cfg.sizes || {}).name) || 23) * k;
  if (cfg.look === 'panels') return { top: 0, bottom: Math.round(N * 0.7 * 10) / 10, side: 0 };
  if (studio) return { top: Math.round(N * 0.8 * 10) / 10, bottom: Math.round(N * 0.7 * 10) / 10, side: Math.round(N * 0.85 * 10) / 10 };
  return { top: 0, bottom: Math.round(N * 0.3 * 10) / 10, side: 0 };
}

function bwCard(cfg, studio, k) {
  var col = cfg.colors || {};
  var pad = bwPads(cfg, studio, k);
  var N = (Number((cfg.sizes || {}).name) || 23) * k;
  var panels = cfg.look === 'panels';
  return bwEl('div', {
    position: 'relative',
    boxSizing: 'border-box',
    background: col.panel || '#1D2520',
    boxShadow: panels && col.edge ? col.edge : 'none',
    padding: pad.top + 'px ' + pad.side + 'px ' + pad.bottom + 'px',
    // The Big menu's panels: a third of a row (a row is the name's size / 0.56).
    borderRadius: panels ? Math.round(N * 0.625) + 'px' : studio ? Math.round(N * 0.42) + 'px' : '0',
    overflow: 'hidden'
  });
}

/**
 * Every element of the wall, without sizes: per brand { head, cont, sections:
 * [{ title, sizeHead, rows, columns }] }. Sizes are set by bwSize.
 */
function bwBuild(brands, cfg, studio) {
  var col = cfg.colors || {};
  var fonts = cfg.fonts || {};
  var out = [];
  var labels = cfg.tagLabels || {};
  for (var b = 0; b < brands.length; b++) {
    var br = brands[b];
    var logo = cfg.logo ? cfg.logo(br.name) : '';
    // The brand: its name in the display font (and logo), over a fine rule.
    var head = bwEl('div', { position: 'relative' });
    head.setAttribute('data-bw', 'head');
    var inner = bwFlex(bwEl('div', {}), 'center');
    if (logo) {
      var img = bwEl('img', { display: 'block', width: 'auto' });
      img.alt = '';
      img.src = logo;
      img.setAttribute('data-bw', 'logo');
      inner.appendChild(img);
    }
    var name = bwEl('div', { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: '0', fontFamily: studio ? fonts.display : fonts.heading || fonts.display, fontWeight: studio ? '700' : 'normal', color: studio ? col.brand : col.brandText }, br.name);
    name.setAttribute('data-bw', 'brand');
    bwGrow(name, 1, 1, 'auto');
    inner.appendChild(name);
    inner.setAttribute('data-bw', 'brandbar');
    if (!studio) bwCss(inner, { background: col.brand });
    head.appendChild(inner);
    // Products without their section (a CMS without xibo/patches/menu-sections.sh): one card, no title.
    if (!br.name) head.style.display = 'none';
    // The same brand, smaller, where its card goes on in the next column.
    var cont = bwEl('div', { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: studio ? fonts.display : fonts.heading || fonts.display, fontWeight: studio ? '700' : 'normal', color: studio ? col.brand : col.brandText, opacity: studio ? '0.8' : '1', background: studio ? 'none' : col.brand }, br.name);
    cont.setAttribute('data-bw', 'cont');
    if (!br.name) cont.style.display = 'none';
    var secs = [];
    for (var s = 0; s < br.sections.length; s++) {
      var sc = br.sections[s];
      var title = null;
      if (sc.label) {
        title = bwEl('div', {});
        title.setAttribute('data-bw', s === 0 ? 'title' : 'title2');
        var tt = bwFlex(bwEl('div', { whiteSpace: 'nowrap', overflow: 'hidden', color: col.sectionText, fontWeight: studio ? '800' : '600', letterSpacing: studio ? '0.06em' : '0', background: studio ? 'none' : col.section, fontFamily: fonts.body }), 'center');
        tt.setAttribute('data-bw', 'titletext');
        tt.appendChild(bwEl('span', {}, sc.label));
        if (studio) {
          var rule = bwGrow(bwEl('div', { height: '1px', background: bwRgba(col.text, 0.13) }), 1, 1, 'auto');
          rule.setAttribute('data-bw', 'rule');
          tt.appendChild(rule);
        }
        title.appendChild(tt);
      }
      var sizeHead = null;
      if (sc.columns) {
        sizeHead = bwFlex(bwEl('div', {}), 'baseline');
        sizeHead.setAttribute('data-bw', 'sizehead');
        sizeHead.appendChild(bwGrow(bwEl('div', {}), 1, 1, 'auto'));
        for (var c = 0; c < sc.columns.length; c++) {
          var lab = bwEl('div', { textAlign: 'right', whiteSpace: 'nowrap', color: col.muted, fontWeight: '600', fontFamily: fonts.body }, sc.columns[c]);
          lab.setAttribute('data-bw', 'price');
          bwGrow(lab, 0, 0, 'auto');
          sizeHead.appendChild(lab);
        }
      }
      var rows = [];
      for (var r = 0; r < sc.rows.length; r++) rows.push(bwRow(sc.rows[r], r, cfg, studio, labels));
      secs.push({ title: title, sizeHead: sizeHead, rows: rows, columns: sc.columns });
    }
    out.push({ head: head, cont: cont, sections: secs });
  }
  return out;
}

/** One line of the menu: the name (badges, the detail after it when it fits), the size, the prices. */
function bwRow(row, index, cfg, studio, labels) {
  var col = cfg.colors || {};
  var fonts = cfg.fonts || {};
  var dim = row.out ? '0.42' : '1';
  var el = bwEl('div', { position: 'relative', fontFamily: fonts.body, color: col.text });
  el.setAttribute('data-bw', index === 0 ? 'row' : 'row2');
  var lineEl = bwFlex(bwEl('div', {}), 'baseline');
  var name = bwEl('div', { fontWeight: studio ? '700' : '500', minWidth: '0', opacity: dim }, row.name);
  name.setAttribute('data-bw', 'name');
  bwGrow(name, studio ? 0 : 1, 1, 'auto');
  lineEl.appendChild(name);
  for (var t = 0; t < row.tags.length; t++) {
    var tagText = labels[row.tags[t]];
    if (!tagText) continue;
    var tag = bwEl('span', { display: 'inline-block', whiteSpace: 'nowrap', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', background: col.brand, color: col.panel, borderRadius: '999px', verticalAlign: 'middle' }, tagText);
    tag.setAttribute('data-bw', 'tag');
    name.appendChild(document.createTextNode(' '));
    name.appendChild(tag);
  }
  if (row.promo) {
    var pr = bwEl('span', { display: 'inline-block', whiteSpace: 'nowrap', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', background: col.brand, color: col.panel, borderRadius: '999px', verticalAlign: 'middle' }, row.promo);
    pr.setAttribute('data-bw', 'tag');
    name.appendChild(document.createTextNode(' '));
    name.appendChild(pr);
  }
  var detail = bwEl('div', { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: col.muted, fontWeight: '600', minWidth: '0', opacity: dim }, row.detail);
  detail.setAttribute('data-bw', 'detail');
  bwGrow(detail, 1, 1, '0');
  if (studio && row.detail) lineEl.appendChild(detail);
  else if (studio) lineEl.appendChild(bwGrow(bwEl('div', {}), 1, 1, '0'));
  if (row.pack) {
    var pack = bwEl('div', { whiteSpace: 'nowrap', textAlign: 'right', fontWeight: '600', color: studio ? col.muted : col.text, opacity: dim }, row.pack);
    pack.setAttribute('data-bw', 'pack');
    bwGrow(pack, 0, 0, 'auto');
    lineEl.appendChild(pack);
  }
  for (var p = 0; p < row.prices.length; p++) {
    var pc = row.prices[p];
    var gone = row.out || pc.out;
    var text = gone && cfg.unavailableStyle === 'soldout' && pc.value !== null ? cfg.soldOutText || '' : bwMoney(pc.value, cfg);
    var price = bwEl('div', { whiteSpace: 'nowrap', textAlign: 'right', fontWeight: studio ? '800' : '600', color: col.price, background: studio ? 'none' : col.strip, opacity: gone ? '0.42' : '1', textDecoration: gone && (cfg.unavailableStyle || 'strike') === 'strike' && pc.value !== null ? 'line-through' : 'none' });
    price.setAttribute('data-bw', 'price');
    if (pc.was !== null && pc.was !== undefined && !gone) {
      var was = bwEl('span', { textDecoration: 'line-through', opacity: '0.55', fontWeight: '600' }, bwMoney(pc.was, cfg));
      was.setAttribute('data-bw', 'was');
      price.appendChild(was);
      price.appendChild(document.createTextNode(' '));
    }
    price.appendChild(document.createTextNode(text));
    bwGrow(price, 0, 0, 'auto');
    lineEl.appendChild(price);
  }
  el.appendChild(lineEl);
  // The detail on a line of its own (classic look, or when it does not fit after the name).
  var under = bwEl('div', { display: 'none', color: col.muted, fontWeight: '600', opacity: dim });
  under.setAttribute('data-bw', 'under');
  if (!studio && row.detail) {
    under.textContent = row.detail;
    under.style.display = 'block';
  }
  el.appendChild(under);
  el.bwDetail = studio && row.detail ? detail : null;
  el.bwLine = lineEl;
  el.bwUnder = under;
  return el;
}

/** Studio look: the detail stays after the name when both fit on the line, else it goes under it. */
function bwInline(rows) {
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var d = r.bwDetail;
    if (!d) continue;
    if (d.parentNode !== r.bwLine) {
      r.bwLine.insertBefore(d, r.bwLine.childNodes[1] || null);
      r.bwUnder.style.display = 'none';
    }
    var nm = r.bwLine.firstChild;
    nm.style.whiteSpace = 'nowrap';
    nm.style.overflow = 'hidden';
    var fits = nm.scrollWidth <= nm.clientWidth + 1 && d.scrollWidth <= d.clientWidth + 1 && d.clientWidth > 0;
    nm.style.whiteSpace = '';
    nm.style.overflow = '';
    if (!fits) {
      r.bwLine.replaceChild(bwGrow(bwEl('div', {}), 1, 1, '0'), d);
      d.style.whiteSpace = 'normal';
      r.bwUnder.appendChild(d);
      r.bwUnder.style.display = 'block';
    } else {
      d.style.whiteSpace = 'nowrap';
      // The spacer a previous scale left, if any.
      for (var c = r.bwLine.childNodes.length - 1; c >= 0; c--) {
        var x = r.bwLine.childNodes[c];
        if (x !== d && x !== nm && !x.getAttribute('data-bw')) r.bwLine.removeChild(x);
      }
    }
  }
}

/** Font sizes, paddings and rules at scale k. */
function bwSize(built, cfg, studio, k, line) {
  if (cfg.look === 'panels') return bwSizePanels(built, cfg, k);
  var sz = cfg.sizes || {};
  var r1 = function (v) { return Math.round(v * 10) / 10 + 'px'; };
  var N = (Number(sz.name) || 23) * k;
  var Bs = (Number(sz.brand) || 30) * k;
  var Hd = (Number(sz.heading) || 26) * k;
  var P = (Number(sz.pack) || 18) * k;
  var D = (Number(sz.detail) || 16) * k;
  var PW = (Number(sz.priceWidth) || 64) * k;
  var style = function (e) {
    var kind = e.getAttribute && e.getAttribute('data-bw');
    if (!kind) return;
    var st = e.style;
    if (kind === 'head') {
      st.paddingBottom = r1(studio ? N * 0.55 : N * 0.25);
    } else if (kind === 'brandbar') {
      if (studio) {
        st.paddingBottom = r1(N * 0.45);
        st.borderBottom = Math.max(1, Math.round(N / 16)) + 'px solid ' + line;
      } else {
        st.padding = r1(N * 0.25) + ' ' + r1(N * 0.35);
      }
    } else if (kind === 'logo') {
      st.height = r1(Bs * 1.15);
      st.marginRight = r1(N * 0.45);
    } else if (kind === 'brand') {
      st.fontSize = r1(Bs);
      st.lineHeight = '1.1';
    } else if (kind === 'cont') {
      st.fontSize = r1(Bs * 0.62);
      st.lineHeight = '1.2';
      st.padding = studio ? '0 0 ' + r1(N * 0.35) : r1(N * 0.15) + ' ' + r1(N * 0.35);
      if (!studio) st.marginBottom = r1(N * 0.25);
    } else if (kind === 'title' || kind === 'title2') {
      st.padding = (kind === 'title2' ? r1(studio ? N * 0.6 : N * 0.35) : '0') + ' 0 ' + r1(N * 0.2);
    } else if (kind === 'titletext') {
      st.fontSize = r1(Hd);
      st.lineHeight = '1.3';
      if (!studio) st.padding = '0 ' + r1(N * 0.35);
    } else if (kind === 'rule') {
      st.marginLeft = r1(N * 0.5);
    } else if (kind === 'sizehead') {
      st.fontSize = r1(P);
      st.lineHeight = '1.2';
      st.padding = '0 ' + (studio ? '0' : r1(N * 0.35)) + ' ' + r1(N * 0.1);
    } else if (kind === 'row' || kind === 'row2') {
      st.padding = studio ? r1(N * 0.3) + ' 0' : '0 0 0 ' + r1(N * 0.35);
      st.borderTop = studio && kind === 'row2' ? '1px solid ' + line : '0';
    } else if (kind === 'name') {
      st.fontSize = r1(N);
      st.lineHeight = '1.2';
    } else if (kind === 'tag') {
      st.fontSize = r1(D * 0.8);
      st.lineHeight = '1.3';
      st.padding = '0 ' + r1(D * 0.5);
    } else if (kind === 'detail') {
      st.fontSize = r1(D);
      st.paddingLeft = r1(N * 0.45);
    } else if (kind === 'under') {
      st.fontSize = r1(D);
      st.lineHeight = '1.25';
      st.marginTop = r1(N * 0.04);
      st.marginRight = r1(PW);
    } else if (kind === 'pack') {
      st.fontSize = r1(P);
      st.lineHeight = '1.2';
      st.padding = '0 ' + r1(N * 0.45);
    } else if (kind === 'price') {
      st.fontSize = e.parentNode && e.parentNode.getAttribute('data-bw') === 'sizehead' ? r1(P) : r1(N);
      st.lineHeight = '1.2';
      st.minWidth = r1(PW);
      st.paddingLeft = r1(N * 0.3);
      if (!studio) {
        st.paddingTop = r1(N * 0.08);
        st.paddingBottom = r1(N * 0.08);
        st.paddingRight = r1(N * 0.2);
      }
    } else if (kind === 'was') {
      st.fontSize = r1(N * 0.72);
    }
  };
  var walk = function (e) {
    style(e);
    for (var c = e.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) walk(c);
  };
  for (var b = 0; b < built.length; b++) {
    walk(built[b].head);
    walk(built[b].cont);
    for (var s = 0; s < built[b].sections.length; s++) {
      var S = built[b].sections[s];
      if (S.title) walk(S.title);
      if (S.sizeHead) walk(S.sizeHead);
      for (var r = 0; r < S.rows.length; r++) walk(S.rows[r]);
    }
  }
}

/* ------------------------------------------------------------------ */
/* The Big menu look: panels with a coloured bar                       */
/* ------------------------------------------------------------------ */

/** Dish labels as the Big menu shows them (menus.js, the menu templates' EASYCMS_TAGS). */
var BW_ICONS = { 'new': '✨', house: '👨‍🍳', veg: '🌱', vegan: '🌿', spicy: '🌶️', glutenfree: 'GF', halal: '☪️' };

/** A group's panel: its bar (name, logo), the parts' labels, a line per dish. Same shape as bwBuild's. */
function bwBuildPanels(brands, cfg) {
  var col = cfg.colors || {};
  var fonts = cfg.fonts || {};
  var out = [];
  var bar = function (name, kind) {
    var e = bwFlex(bwEl('div', { background: col.brand, color: col.brandText }), 'center');
    e.setAttribute('data-bw', kind);
    var logo = kind === 'pbar' && cfg.logo ? cfg.logo(name) : '';
    if (logo) {
      var img = bwEl('img', { display: 'block', width: 'auto', maxWidth: '40%', objectFit: 'contain' });
      img.alt = '';
      img.src = logo;
      img.setAttribute('data-bw', 'plogo');
      bwGrow(img, 0, 0, 'auto');
      e.appendChild(img);
    }
    var t = bwEl('div', { minWidth: '0', fontFamily: fonts.display, fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.03em' }, name);
    t.setAttribute('data-bw', kind === 'pbar' ? 'pbrand' : 'pcontname');
    bwGrow(t, 1, 1, 'auto');
    e.appendChild(t);
    return e;
  };
  for (var b = 0; b < brands.length; b++) {
    var br = brands[b];
    var head = bwEl('div', {});
    head.setAttribute('data-bw', 'phead');
    head.appendChild(bar(br.name, 'pbar'));
    var cont = bar(br.name, 'pcont');
    // Products without their section (no menu-sections.sh): one panel, no bar.
    if (!br.name) {
      head.firstChild.style.display = 'none';
      cont.style.display = 'none';
    }
    var secs = [];
    for (var s = 0; s < br.sections.length; s++) {
      var sc = br.sections[s];
      var title = null;
      if (sc.label) {
        title = bwEl('div', { color: col.text, fontFamily: fonts.body, fontWeight: '800', letterSpacing: '0.14em', textTransform: 'uppercase', opacity: '0.78' }, sc.label);
        title.setAttribute('data-bw', s === 0 ? 'ptitle' : 'ptitle2');
      }
      var rows = [];
      for (var r = 0; r < sc.rows.length; r++) rows.push(bwRowPanels(sc.rows[r], r, cfg));
      secs.push({ title: title, sizeHead: null, rows: rows, columns: null });
    }
    out.push({ head: head, cont: cont, sections: secs });
  }
  return out;
}

/** A dish on one line: ★ for the dish of the day, its name and labels, an offer's label, its price or sizes. */
function bwRowPanels(row, index, cfg) {
  var col = cfg.colors || {};
  var fonts = cfg.fonts || {};
  var dim = row.out ? '0.45' : '1';
  var el = bwFlex(bwEl('div', { fontFamily: fonts.body, color: col.text }), 'baseline');
  // The prices go on a line of their own, at the right, when they would leave the name less than 40 %.
  el.style.webkitFlexWrap = 'wrap';
  el.style.flexWrap = 'wrap';
  el.setAttribute('data-bw', index === 0 ? 'prow' : 'prow2');
  var name = bwEl('div', { opacity: dim });
  name.setAttribute('data-bw', 'pname');
  bwGrow(name, 1, 1, '40%');
  if (row.star) name.appendChild(bwEl('span', { color: col.brand }, '★ '));
  name.appendChild(document.createTextNode(row.name));
  var icons = [];
  for (var t = 0; t < row.tags.length; t++) if (BW_ICONS[row.tags[t]]) icons.push(BW_ICONS[row.tags[t]]);
  if (icons.length) {
    var ic = bwEl('span', { whiteSpace: 'nowrap' }, ' ' + icons.join(' '));
    ic.setAttribute('data-bw', 'picons');
    name.appendChild(ic);
  }
  if (row.promo) {
    var pill = bwEl('span', { display: 'inline-block', whiteSpace: 'nowrap', fontWeight: '800', letterSpacing: '0.06em', textTransform: 'uppercase', background: col.brand, color: col.brandText, borderRadius: '999px', verticalAlign: 'middle' }, row.promo);
    pill.setAttribute('data-bw', 'ppill');
    name.appendChild(document.createTextNode(' '));
    name.appendChild(pill);
  }
  el.appendChild(name);
  var prices = bwEl('div', { whiteSpace: 'nowrap', textAlign: 'right', marginLeft: 'auto', color: col.price || col.text });
  prices.setAttribute('data-bw', 'pprices');
  bwGrow(prices, 0, 0, 'auto');
  for (var p = 0; p < row.prices.length; p++) {
    var pc = row.prices[p];
    var gone = row.out || pc.out;
    if (p > 0) prices.appendChild(document.createTextNode(' / '));
    if (pc.label) {
      var lab = bwEl('span', { opacity: gone ? '0.45' : '0.75' }, pc.label + ' ');
      lab.setAttribute('data-bw', 'plabel');
      prices.appendChild(lab);
    }
    if (pc.was !== null && pc.was !== undefined && !gone) {
      var was = bwEl('span', { textDecoration: 'line-through', opacity: '0.55', fontWeight: '600' }, bwMoney(pc.was, cfg));
      was.setAttribute('data-bw', 'pwas');
      prices.appendChild(was);
    }
    var text = gone && cfg.unavailableStyle === 'soldout' && pc.value !== null ? cfg.soldOutText || '' : bwMoney(pc.value, cfg);
    var price = bwEl('span', { fontWeight: '800', opacity: gone ? '0.45' : '1', textDecoration: gone && (cfg.unavailableStyle || 'strike') === 'strike' && pc.value !== null ? 'line-through' : 'none' }, text);
    prices.appendChild(price);
  }
  el.appendChild(prices);
  return el;
}

/** The Big menu look's sizes at scale k: a row is the name's size / 0.56, as in the Big menu list template. */
function bwSizePanels(built, cfg, k) {
  var sz = cfg.sizes || {};
  var col = cfg.colors || {};
  var r1 = function (v) { return Math.round(v * 10) / 10 + 'px'; };
  var N = (Number(sz.name) || 23) * k;
  var Bs = (Number(sz.brand) || 34) * k;
  var Hd = (Number(sz.heading) || 21) * k;
  var side = r1(N * 0.9);
  var line = '1px solid ' + bwRgba(col.text, 0.14);
  var style = function (e) {
    var kind = e.getAttribute && e.getAttribute('data-bw');
    if (!kind) return;
    var st = e.style;
    if (kind === 'phead') st.paddingBottom = r1(N * 0.75);
    else if (kind === 'pbar') st.padding = r1(N * 0.55) + ' ' + side;
    else if (kind === 'pcont') {
      st.padding = r1(N * 0.3) + ' ' + side;
      st.marginBottom = r1(N * 0.45);
    } else if (kind === 'plogo') {
      st.height = r1(Bs * 1.5);
      st.marginRight = r1(N * 0.7);
    } else if (kind === 'pbrand') {
      st.fontSize = r1(Bs);
      st.lineHeight = '1.1';
    } else if (kind === 'pcontname') {
      st.fontSize = r1(Bs * 0.7);
      st.lineHeight = '1.1';
    } else if (kind === 'ptitle' || kind === 'ptitle2') {
      st.fontSize = r1(Hd);
      st.lineHeight = '1.3';
      st.padding = (kind === 'ptitle2' ? r1(N * 0.6) : '0') + ' ' + side + ' ' + r1(N * 0.15);
    } else if (kind === 'prow' || kind === 'prow2') {
      // The rules between dishes stop at the list's edges, as on the Big menu's panels.
      st.padding = r1(N * 0.32) + ' 0';
      st.margin = '0 ' + side;
      st.borderTop = kind === 'prow2' ? line : '0';
      st.fontSize = r1(N);
      st.lineHeight = '1.2';
    } else if (kind === 'picons') st.fontSize = r1(N * 0.7);
    else if (kind === 'ppill') {
      st.fontSize = r1(N * 0.5);
      st.lineHeight = '1.3';
      st.padding = r1(N * 0.1) + ' ' + r1(N * 0.35);
    } else if (kind === 'pprices') st.paddingLeft = r1(N * 0.7);
    else if (kind === 'plabel') st.fontSize = r1(N * 0.8);
    else if (kind === 'pwas') st.marginRight = r1(N * 0.3);
  };
  var walk = function (e) {
    style(e);
    for (var c = e.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) walk(c);
  };
  for (var b = 0; b < built.length; b++) {
    walk(built[b].head);
    walk(built[b].cont);
    for (var s = 0; s < built[b].sections.length; s++) {
      var S = built[b].sections[s];
      if (S.title) walk(S.title);
      for (var r = 0; r < S.rows.length; r++) walk(S.rows[r]);
    }
  }
}

/** a mixed into b: t of b (for the Big menu's solid panels, without color-mix on older players). */
function bwMix(a, b, t) {
  var x = /^#?([0-9a-f]{6})$/i.exec(String(a || ''));
  var y = /^#?([0-9a-f]{6})$/i.exec(String(b || ''));
  if (!x || !y) return a || '#333333';
  var A = parseInt(x[1], 16);
  var B = parseInt(y[1], 16);
  var out = '#';
  for (var sh = 16; sh >= 0; sh -= 8) {
    var v = Math.round(((A >> sh) & 255) * (1 - t) + ((B >> sh) & 255) * t);
    out += (v < 16 ? '0' : '') + v.toString(16);
  }
  return out;
}

/** Text on a coloured bar: dark on a light bar, white on a dark one (as easycms-menuwall). */
function bwOnBar(hex) {
  var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return '#1A1033';
  var n = parseInt(m[1], 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? '#1A1033' : '#FFFFFF';
}

/* ------------------------------------------------------------------ */
/* The widget's properties                                             */
/* ------------------------------------------------------------------ */

var BW_DISPLAY = {
  playfair: '"easyCMS Playfair", "Playfair Display", Georgia, serif',
  oswald: '"easyCMS Oswald", Oswald, "Arial Narrow", sans-serif',
  nunito: '"easyCMS Nunito Sans", "Nunito Sans", Arial, sans-serif',
  quicksand: '"easyCMS Quicksand", Quicksand, Arial, sans-serif',
  caveat: '"easyCMS Caveat", Caveat, cursive'
};
var BW_BARLOW = '"barlow semibold regular", Barlow, Arial, sans-serif';
var BW_BARLOW_CONDENSED = '"barlow condensed semibold regular", "Barlow Condensed", "Arial Narrow", sans-serif';

/**
 * brandWall()'s settings from the template's properties (as the widget has
 * them: strings and numbers), the same on the screen and in Studio's preview.
 * logoOf(n): the URL of property logo<n>.
 */
function bwConfig(p, W, H, items, logoOf, now) {
  var num = function (v, d) {
    var n = parseFloat(v);
    return isNaN(n) ? d : n;
  };
  var json = function (v, d) {
    if (v && typeof v === 'object') return v;
    try {
      var x = JSON.parse(v);
      return x == null ? d : x;
    } catch (e) {
      return d;
    }
  };
  var panels = p.look === 'panels';
  var studio = !panels && p.look !== 'classic';
  var logoNames = json(p.logoNames, []);
  var font = function (f) { return '"' + f + '", sans-serif'; };
  return {
    W: W,
    H: H,
    items: items || [],
    sections: json(p.sections, []),
    columns: num(p.columns, 6),
    look: panels ? 'panels' : studio ? 'studio' : 'classic',
    colors: panels
      ? {
          // The Big menu: see-through, solid or no panels on the screen's background, a bar in the accent.
          panel: p.panelStyle === 'none' ? 'transparent' : p.panelStyle === 'solid' ? bwMix(p.backgroundColor, p.textColor, 0.18) : bwRgba(p.textColor, 0.09),
          edge: p.panelStyle === 'glass' || !p.panelStyle ? 'inset 0 0 0 1px ' + bwRgba(p.textColor, 0.16) : '',
          text: p.textColor,
          price: p.textColor,
          brand: p.brandColor,
          brandText: bwOnBar(p.brandColor)
        }
      : { panel: p.panelColor, text: p.textColor, muted: p.mutedColor, price: p.priceColor, brand: p.brandColor, brandText: p.brandTextColor, section: p.sectionColor, sectionText: p.sectionTextColor, strip: p.stripColor },
    sizes: { name: num(p.nameSize, 16), brand: num(p.brandSize, 25), heading: num(p.headingSize, 12), pack: num(p.packSize, 13), detail: num(p.detailSize, 11), priceWidth: num(p.priceWidth, 51) },
    fonts: {
      body: p.textFont ? font(p.textFont) : studio || panels ? BW_DISPLAY.nunito : BW_BARLOW,
      display: panels ? BW_DISPLAY[p.displayFont] || BW_DISPLAY.oswald : studio ? BW_DISPLAY[p.displayFont] || BW_DISPLAY.playfair : p.headingFont ? font(p.headingFont) : BW_BARLOW_CONDENSED,
      heading: p.headingFont ? font(p.headingFont) : BW_BARLOW_CONDENSED
    },
    gap: num(p.gap, 24),
    maxScale: num(p.maxScale, 125) / 100,
    currency: p.currencySymbol || '',
    currencyAfter: p.currencyPosition === 'after',
    decimal: p.decimalSeparator === '.' ? '.' : ',',
    wholePrices: p.wholePrices || 'plain',
    sizeLayout: p.sizeLayout || 'auto',
    descriptionMode: p.descriptionMode || 'split',
    unavailableStyle: p.unavailableStyle || 'strike',
    soldOutText: p.soldOutText == null ? '' : p.soldOutText,
    tagLabels: json(p.tagLabels, {}),
    logo: function (name) {
      for (var i = 0; i < logoNames.length; i++) if (String(logoNames[i]).toLowerCase() === String(name).toLowerCase()) return logoOf ? logoOf(i + 1) || '' : '';
      return '';
    },
    now: now || new Date()
  };
}

/** A key that changes when an offer starts or ends on the screen's clock: the wall is drawn again then. */
function bwOffersKey(items, now) {
  var key = '';
  for (var i = 0; i < (items || []).length; i++) {
    var o = items[i].productOptions || [];
    for (var j = 0; j < o.length; j++) {
      var n = String(o[j].name != null ? o[j].name : o[j].option || '');
      if (n.indexOf('~promo') === 0) key += bwIsOn(bwRule(n.slice(7)), now) ? '1' : '0';
    }
  }
  return key;
}

export { brandWall, bwConfig, bwOffersKey, bwBrands, bwPlace, bwBalance, bwPriceColumns, bwProduct, bwSplitName, bwMoney };
