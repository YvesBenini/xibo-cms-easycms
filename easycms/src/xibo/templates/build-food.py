"""
Builds easycms-studio-food.xml: the menu designs per kind of food business
(photo cards, flavour wall, fine dining, hero dish, dish of the day,
promotion). The six templates share their properties, fonts and a script
kit (dish extras, prices, pages, fit), so they are generated from this file:

    python3 xibo/templates/build-food.py

Edit here, not in the XML. The dish rules mirror xibo/studio/menus.js
(readDish, isOn) and the previews in xibo/studio/previews.js.
"""
from pathlib import Path

FONTS = '''@font-face { font-family: "easyCMS Quicksand"; src: url("[[assetId=easycms-quicksand]]") format("truetype"); font-weight: 300 700; }
@font-face { font-family: "easyCMS Nunito Sans"; src: url("[[assetId=easycms-nunito-sans]]") format("truetype"); font-weight: 200 1000; }
@font-face { font-family: "easyCMS Playfair"; src: url("[[assetId=easycms-playfair]]") format("truetype"); font-weight: 400 900; }
@font-face { font-family: "easyCMS Oswald"; src: url("[[assetId=easycms-oswald]]") format("truetype"); font-weight: 200 700; }
@font-face { font-family: "easyCMS Caveat"; src: url("[[assetId=easycms-caveat]]") format("truetype"); font-weight: 400 700; }
:root { --s: 1; --display-font: "easyCMS Quicksand", "easyCMS Nunito Sans", sans-serif; }
body[data-font="nunito"] { --display-font: "easyCMS Nunito Sans", sans-serif; }
body[data-font="playfair"] { --display-font: "easyCMS Playfair", Georgia, serif; }
body[data-font="oswald"] { --display-font: "easyCMS Oswald", "Arial Narrow", sans-serif; }
body[data-font="caveat"] { --display-font: "easyCMS Caveat", cursive; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; }
.portrait, .portrait body { width: 1080px; height: 1920px; }
body { background: {{backgroundColor}}; color: {{textColor}}; font-family: "easyCMS Nunito Sans", "Helvetica Neue", Arial, sans-serif; -webkit-font-smoothing: antialiased; }
#content { display: none; }
.easycms-bg { position: fixed; inset: 0; background-size: cover; background-position: center; z-index: -2; }
.easycms-tint { position: fixed; inset: 0; background: {{backgroundColor}}; z-index: -1; }
.page { position: absolute; inset: 0; opacity: 0; transition: opacity .7s ease; }
.page.is-active { opacity: 1; }
.was { opacity: .55; text-decoration: line-through; font-weight: 600; margin-right: .35em; font-size: .8em; }
.x-tags { font-size: .72em; letter-spacing: .08em; vertical-align: middle; }
'''

FONT_ASSETS = '''        <assets>
            <asset id="easycms-quicksand" type="path" mimeType="font/ttf" autoInclude="false" path="/custom/modules/assets/easycms-quicksand.ttf"></asset>
            <asset id="easycms-nunito-sans" type="path" mimeType="font/ttf" autoInclude="false" path="/custom/modules/assets/easycms-nunito-sans.ttf"></asset>
            <asset id="easycms-playfair" type="path" mimeType="font/ttf" autoInclude="false" path="/custom/modules/assets/easycms-playfair.ttf"></asset>
            <asset id="easycms-oswald" type="path" mimeType="font/ttf" autoInclude="false" path="/custom/modules/assets/easycms-oswald.ttf"></asset>
            <asset id="easycms-caveat" type="path" mimeType="font/ttf" autoInclude="false" path="/custom/modules/assets/easycms-caveat.ttf"></asset>
        </assets>'''

def prop(id, type, title, default=None, help=None, options=None):
    out = f'            <property id="{id}" type="{type}"{" mode=\"single\"" if type == "dropdown" else ""}{" allowLibraryRefs=\"true\"" if id == "mediaRefs" else ""}>\n                <title>{title}</title>\n'
    if help:
        out += f'                <helpText>{help}</helpText>\n'
    if default is not None:
        out += f'                <default>{default}</default>\n'
    if options:
        out += '                <options>\n' + ''.join(f'                    <option name="{k}">{v}</option>\n' for k, v in options) + '                </options>\n'
    return out + '            </property>\n'

def common_props(heading, bg, fg, accent, extra=''):
    return (
        prop('mediaRefs', 'text', 'Linked media', '', 'Set by easyCMS Studio: every photo this design uses, as [mediaId], so players download them. Xibo 4.5 does not link the photo of a media selector by itself.')
        + prop('heading', 'text', 'Heading', heading)
        + extra
        + prop('showDescription', 'checkbox', 'Show descriptions', '1')
        + prop('currencySymbol', 'text', 'Currency symbol', '€')
        + prop('currencyPosition', 'dropdown', 'Symbol position', 'before', options=[('before', 'Before the amount (€14.50)'), ('after', 'After the amount (14.50 €)')])
        + prop('decimalSeparator', 'dropdown', 'Decimal separator', '.', options=[('.', 'Point (14.50)'), (',', 'Comma (14,50)')])
        + prop('soldOutText', 'text', 'Sold out label', 'Sold out')
        + prop('pageDuration', 'number', 'Seconds per page', '10', 'When everything does not fit on one screen, or between dishes.')
        + prop('displayFont', 'dropdown', 'Heading font', 'quicksand', options=[('quicksand', 'Quicksand (rounded, easyCMS)'), ('nunito', 'Nunito Sans (clean)'), ('playfair', 'Playfair Display (elegant serif)'), ('oswald', 'Oswald (bold, condensed)'), ('caveat', 'Caveat (handwritten)')])
        + prop('textScale', 'number', 'Text size (%)', '100', "100 is the design's size. Long text shrinks by itself to fit.")
        + prop('backgroundColor', 'color', 'Background colour', bg)
        + prop('textColor', 'color', 'Text colour', fg)
        + prop('accentColor', 'color', 'Accent colour', accent)
        + prop('backgroundImage', 'mediaSelector', 'Background photo', help='Optional. A photo behind everything, tinted with the background colour so the words stay readable.')
        + prop('overlay', 'number', 'Tint over the photo (%)', '60', 'How much of the background colour lies over the photo: 0 shows the photo as it is.')
    )

# Every product, with its extras in data attributes; the script builds the screen from them.
HBS = '''<div class="item" data-name="{{name}}" data-price="{{price}}" data-desc="{{description}}" data-img="{{image}}" data-avail="{{availability}}">{{#each productOptions}}<i data-n="{{name}}" data-v="{{value}}"></i>{{/each}}</div>'''

KIT = r'''
// ---- easyCMS food kit (generated by xibo/templates/build-food.py) ----
var P = properties, $t = $(target);
var EZ = {};
EZ.esc = function (s) { return $('<span>').text(s == null ? '' : String(s)).html(); };
EZ.flag = function (v) { return v === 1 || v === '1' || v === true; };
EZ.ymd = function (d) { var z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
// Same rules as xibo/studio/menus.js isOn(): days, first and last day (included), hours past midnight.
EZ.rule = function (text) {
  var r = { extra: {} };
  String(text || '').split('&').forEach(function (part) {
    var at = part.indexOf('='); if (at < 1) return;
    var k = part.slice(0, at), v = part.slice(at + 1);
    try { v = decodeURIComponent(v); } catch (e) {}
    if (k === 'd') r.days = v.split(',').map(Number); else if (k === 'f') r.from = v; else if (k === 't') r.to = v; else if (k === 'h') r.hours = v; else r.extra[k] = v;
  });
  return r;
};
EZ.isOn = function (r, now) {
  if (!r) return false;
  now = now || new Date();
  var day = EZ.ymd(now);
  if (r.from && day < r.from) return false;
  if (r.to && day > r.to) return false;
  if (r.days && r.days.length && r.days.indexOf(now.getDay()) < 0) return false;
  var m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(r.hours || '');
  if (m) {
    var t = now.getHours() * 60 + now.getMinutes(), a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    if (a <= b ? (t < a || t >= b) : (t < a && t >= b)) return false;
  }
  return true;
};
EZ.ICONS = { 'new': '✨', house: '\uD83D\uDC68\u200D\uD83C\uDF73', veg: '🌱', vegan: '🌿', spicy: '🌶️', glutenfree: 'GF', halal: '☪️' };
EZ.icons = function (tags) { return (tags || []).map(function (t) { return EZ.ICONS[t] || ''; }).join(' ').trim(); };
EZ.money = function (raw) {
  var n = parseFloat(String(raw).replace(',', '.'));
  if (isNaN(n)) return EZ.esc(raw);
  var s = n.toFixed(2);
  if (P.decimalSeparator === ',') s = s.replace('.', ',');
  var sym = P.currencySymbol || '';
  return sym ? (P.currencyPosition === 'after' ? s + ' ' + EZ.esc(sym) : EZ.esc(sym) + s) : s;
};
// Every product as a dish: name, price, photo, sold out, sizes, labels, dish of the day, promotion.
EZ.dishes = function () {
  var now = new Date(), out = [];
  $t.find('#content .item').each(function () {
    var $i = $(this), d = { name: $i.attr('data-name') || '', desc: $i.attr('data-desc') || '', img: $i.attr('data-img') || '', price: parseFloat($i.attr('data-price')), out: !EZ.flag($i.attr('data-avail')), sizes: [], tags: [], special: null, promo: null };
    $i.find('i').each(function () {
      var n = $(this).attr('data-n') || '', v = parseFloat($(this).attr('data-v'));
      if (n.charAt(0) !== '~') d.sizes.push({ l: n, p: v });
      else if (n.indexOf('~tags:') === 0) d.tags = n.slice(6).split(',');
      else if (n.indexOf('~special') === 0) d.special = EZ.rule(n.slice(9));
      else if (n.indexOf('~promo') === 0) { d.promo = EZ.rule(n.slice(7)); d.promo.price = d.promo.extra.np ? null : v; d.promo.label = d.promo.extra.l || ''; }
    });
    d.sizes.sort(function (a, b) { return a.p - b.p; });
    d.today = EZ.isOn(d.special, now);
    d.promoOn = EZ.isOn(d.promo, now);
    d.now = d.promoOn && d.promo.price !== null && !isNaN(d.promo.price) ? d.promo.price : d.price;
    out.push(d);
  });
  return out;
};
// The price as shown: the promotion's with the old one crossed out, or nothing when only sizes have prices.
EZ.price = function (d) {
  if (d.sizes.length && !(d.promoOn && d.now !== d.price)) return '';
  var was = d.promoOn && d.now !== d.price && d.price ? '<span class="was">' + EZ.money(d.price) + '</span>' : '';
  return was + '<span class="now">' + EZ.money(d.now) + '</span>';
};
EZ.sizes = function (d, sep) { return d.sizes.map(function (s) { return '<span class="sz"><span class="sz-l">' + EZ.esc(s.l) + '</span> <b>' + EZ.money(s.p) + '</b></span>'; }).join(sep || ''); };
// A dark background colour (relative luminance at most 0.4, as Studio's textOn()): #rgb, #rrggbb(aa) or rgb().
EZ.dark = function (c) {
  c = String(c || '').trim();
  var m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c), v;
  if (m) v = [m[1] + m[1], m[2] + m[2], m[3] + m[3]].map(function (h) { return parseInt(h, 16); });
  else if ((m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(c))) v = [m[1], m[2], m[3]].map(function (h) { return parseInt(h, 16); });
  else if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c))) v = [+m[1], +m[2], +m[3]];
  else return false;
  var l = v.map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] <= 0.4;
};
EZ.portrait = function () { return document.documentElement.classList.contains('portrait'); };
// Pages that take turns every pageDuration seconds.
EZ.rotate = function ($pages) {
  var pages = $pages.children();
  pages.removeClass('is-active').first().addClass('is-active');
  if (window.easycmsFoodTimer) clearInterval(window.easycmsFoodTimer);
  if (pages.length < 2) return;
  var i = 0;
  window.easycmsFoodTimer = setInterval(function () { i = (i + 1) % pages.length; pages.removeClass('is-active').eq(i).addClass('is-active'); }, (parseInt(P.pageDuration, 10) || 10) * 1000);
};
// Text that is too wide for its box shrinks until it fits.
// Single lines (white-space: nowrap) only by width; text that wraps also by
// height, allowing for letters that reach below the line box.
EZ.fit = function (sel) {
  $t.find(sel).each(function () {
    var el = this, n = 0;
    el.style.fontSize = '';
    var size = parseFloat(window.getComputedStyle(el).fontSize);
    var wraps = window.getComputedStyle(el).whiteSpace !== 'nowrap';
    var over = function () { return el.scrollWidth > el.clientWidth + 2 || (wraps && el.scrollHeight > el.clientHeight + size * 0.3); };
    while (over() && size > 12 && n++ < 60) { size *= 0.94; el.style.fontSize = size + 'px'; }
  });
};
EZ.setup = function () {
  if ($(window).height() > $(window).width()) document.documentElement.classList.add('portrait');
  document.body.setAttribute('data-font', P.displayFont || 'quicksand');
  document.body.classList.toggle('is-dark', EZ.dark(P.backgroundColor));
  document.body.style.setProperty('--s', (parseFloat(P.textScale) || 100) / 100);
  // Descriptions show unless switched off (a property not sent counts as on).
  $t.find('.board').toggleClass('hide-desc', P.showDescription === 0 || P.showDescription === '0');
  $('.easycms-bg, .easycms-tint').remove();
  if (P.backgroundImage) {
    var tint = parseFloat(P.overlay); tint = isNaN(tint) ? 60 : Math.min(95, Math.max(0, tint));
    $('<div class="easycms-tint">').css('opacity', tint / 100).prependTo('body');
    $('<div class="easycms-bg">').css('background-image', 'url("' + P.backgroundImage + '")').prependTo('body');
  }
};
EZ.scale = function () {
  if (EZ.portrait()) { P.widgetDesignWidth = 1080; P.widgetDesignHeight = 1920; }
  $t.xiboLayoutScaler(P);
};
// A soft colour from a name, for a dish without a photo.
EZ.COLOURS = ['#F4A6B8', '#F7C873', '#9ED9A7', '#8CC8E8', '#C7A6E8', '#F29E7C', '#E8D9B0', '#7FD1C7', '#E89AC7', '#B5D67A'];
EZ.colour = function (s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return EZ.COLOURS[h % EZ.COLOURS.length]; };
EZ.pic = function (d, cls) {
  if (d.img) return '<div class="' + cls + '" style="background-image:url(&quot;' + d.img + '&quot;)"></div>';
  return '<div class="' + cls + ' is-empty" style="background:' + EZ.colour(d.name) + '"><span class="ini">' + EZ.esc(d.name.charAt(0).toUpperCase()) + '</span></div>';
};
// ---- end of kit ----
'''

def template(id, title, props, twig, style, script):
    return f'''    <template>
        <id>{id}</id>
        <type>static</type>
        <dataType>product</dataType>
        <title>{title}</title>
        <properties>
{props}        </properties>
        <stencil>
            <width id="width">1920</width>
            <height id="height">1080</height>
            <hbs><![CDATA[
{HBS}
            ]]></hbs>
            <twig><![CDATA[
{twig}
            ]]></twig>
            <style><![CDATA[
{FONTS}{style}
            ]]></style>
        </stencil>
        <onTemplateRender><![CDATA[
{KIT}{script}
        ]]></onTemplateRender>
{FONT_ASSETS}
    </template>
'''

HEAD_CSS = '''.board { position: absolute; inset: 0; padding: 80px 110px 70px; display: flex; flex-direction: column; }
.heading { font-family: var(--display-font); font-weight: 700; font-size: calc(104px * var(--s)); line-height: 1; white-space: nowrap; overflow: hidden; }
.rule { width: 210px; height: 8px; border-radius: 8px; background: {{accentColor}}; margin: 26px 0 36px; }
.pages { flex: 1; min-height: 0; position: relative; }
.portrait .board { padding: 110px 70px 80px; }
.portrait .heading { font-size: calc(96px * var(--s)); }
'''

# ---------------- Photo cards ----------------
CARDS = template('easycms_studio_menu_cards', 'easyCMS Studio: Photo cards',
    common_props('Smoothies', '#FFF8EE', '#2B1D14', '#FF6B4A',
        prop('cardLayout', 'dropdown', 'Layout', 'top', 'Where the photo sits on each card. Every photo has the same size and shape (4:3).', options=[('top', 'Picture on top'), ('left', 'Picture left, text right'), ('right', 'Text left, picture right')])),
    '<div class="board"><div class="heading">{{heading}}</div><div class="rule"></div><div class="pages"></div></div>',
    HEAD_CSS + '''.page { display: grid; grid-template-columns: repeat(var(--cols), 1fr); grid-template-rows: repeat(var(--rows), 1fr); gap: 34px; }
.lay-top .page { grid-template-rows: repeat(var(--rows), minmax(0, max-content)); align-content: center; }
.card { --t: 1; position: relative; display: flex; flex-direction: column; align-items: center; min-height: 0; min-width: 0; padding: 14px; border-radius: 28px; overflow: hidden; background: rgba(255,255,255,.55); box-shadow: 0 14px 40px rgba(0,0,0,.12); }
.lay-left .card { flex-direction: row; }
.lay-right .card { flex-direction: row-reverse; }
.pic { flex: none; width: var(--pw); height: var(--ph); border-radius: 18px; overflow: hidden; background-size: cover; background-position: center; position: relative; }
.pic.is-empty { display: flex; align-items: center; justify-content: center; }
.pic.is-empty .ini { font-family: var(--display-font); font-size: calc(var(--ph) * .45); font-weight: 700; color: rgba(255,255,255,.85); }
.marks { --m: 1; position: absolute; top: 14px; left: 14px; right: 14px; display: flex; flex-direction: row-reverse; flex-wrap: wrap; align-items: flex-start; gap: 10px; }
.badge { background: {{accentColor}}; color: #fff; font-weight: 900; font-size: calc(44px * var(--s) * var(--m)); padding: .23em .55em; border-radius: 999px; white-space: nowrap; box-shadow: 0 8px 20px rgba(0,0,0,.2); }
.badge .was { color: #fff; }
.label { margin-right: auto; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: {{textColor}}; color: {{backgroundColor}}; font-weight: 900; font-size: calc(26px * var(--s) * var(--m)); letter-spacing: .06em; text-transform: uppercase; padding: .31em .69em; border-radius: 999px; box-shadow: 0 8px 20px rgba(0,0,0,.2); }
.info { flex: 1; align-self: stretch; min-width: 0; min-height: 0; overflow: hidden; padding: 16px 12px 6px; }
.lay-left .info, .lay-right .info { display: flex; flex-direction: column; justify-content: center; padding: 6px 22px; }
.info > * { flex-shrink: 0; }
.info .marks { position: static; flex-direction: row; align-items: center; margin-top: 12px; }
.info .marks:empty { display: none; }
.info .badge { font-size: calc(36px * var(--s) * var(--t)); box-shadow: none; }
.info .label { margin-right: 0; font-size: calc(22px * var(--s) * var(--t)); box-shadow: none; }
.name { font-family: var(--display-font); font-weight: 700; font-size: calc(46px * var(--s) * var(--t)); line-height: 1.1; white-space: nowrap; overflow: hidden; }
.desc { margin-top: 6px; font-size: calc(27px * var(--s) * var(--t)); opacity: .75; line-height: 1.25; max-height: 2.5em; overflow: hidden; }
.hide-desc .desc { display: none; }
.sizes { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 4px 22px; font-size: calc(30px * var(--s) * var(--t)); }
.sz-l { opacity: .7; }
.sizes b { color: {{accentColor}}; }
.card.is-out .pic, .card.is-out .info { opacity: .4; }
.out { position: absolute; left: 0; right: 0; bottom: 0; text-align: center; background: rgba(0,0,0,.65); color: #fff; font-weight: 900; text-transform: uppercase; letter-spacing: .1em; font-size: 30px; padding: 10px; }
.card.is-today { box-shadow: 0 0 0 6px {{accentColor}}, 0 14px 40px rgba(0,0,0,.12); }
.is-dark .card { background: rgba(255,255,255,.09); box-shadow: 0 14px 40px rgba(0,0,0,.35); }
.is-dark .card.is-today { box-shadow: 0 0 0 6px {{accentColor}}, 0 14px 40px rgba(0,0,0,.35); }
.portrait .page { gap: 30px; }
''',
    r'''
// Layouts: picture on top, picture left or picture right. Every photo is a
// 4:3 box of one size per screen (cropped to fill it); the grid is chosen so
// that box leaves room for the words, and words that still do not fit shrink.
var LAY = P.cardLayout === 'left' || P.cardLayout === 'right' ? P.cardLayout : 'top';
var grid = function (n, port) {
  n = Math.max(n, 1);
  if (LAY === 'top') return port ? (n <= 1 ? [1, 1] : n <= 2 ? [1, 2] : n <= 4 ? [2, 2] : [2, 3]) : (n <= 3 ? [n, 1] : n <= 6 ? [3, 1] : [4, 1]);
  return port ? [1, Math.min(n, 5)] : (n <= 2 ? [1, n] : n <= 4 ? [2, 2] : [2, 3]);
};
var draw = function () {
  EZ.setup();
  var list = EZ.dishes(), n = list.length, port = EZ.portrait();
  var g = grid(n, port);
  $t.find('.board').removeClass('lay-top lay-left lay-right').addClass('lay-' + LAY);
  var per = g[0] * g[1], $pages = $t.find('.pages').empty();
  for (var i = 0; i < Math.max(n, 1); i += per) {
    var $pg = $('<div class="page">').css({ '--cols': g[0], '--rows': g[1] }).appendTo($pages);
    list.slice(i, i + per).forEach(function (d) {
      var price = EZ.price(d);
      // Price badge and label: on the photo when it is on top, under the words beside a photo.
      var marks = '<div class="marks">' + (price ? '<span class="badge">' + price + '</span>' : '') + (d.promoOn && d.promo.label ? '<span class="label">' + EZ.esc(d.promo.label) + '</span>' : d.today ? '<span class="label">★</span>' : '') + '</div>';
      $pg.append('<div class="card' + (d.out ? ' is-out' : '') + (d.today ? ' is-today' : '') + '">' +
        EZ.pic(d, 'pic').replace('</div>', (LAY === 'top' ? marks : '') + (d.out ? '<span class="out">' + EZ.esc(P.soldOutText || 'Sold out') + '</span>' : '') + '</div>') +
        '<div class="info"><div class="name">' + EZ.esc(d.name) + (EZ.icons(d.tags) ? ' <span class="x-tags">' + EZ.icons(d.tags) + '</span>' : '') + '</div>' +
        (d.desc ? '<div class="desc">' + EZ.esc(d.desc) + '</div>' : '') +
        (d.sizes.length ? '<div class="sizes">' + EZ.sizes(d) + '</div>' : '') + (LAY === 'top' ? '' : marks) + '</div></div>');
    });
  }
  sizePics(g[1]);
  EZ.rotate($pages);
  fitAll();
};
// The photo box, the same on every card: on top, the card's width (at most
// 60% of a row's height); at the side, the card's height (at most half its width).
var sizePics = function (rows) {
  $t.find('.page').each(function () {
    var card = $(this).children('.card')[0];
    if (!card) return;
    var cs = window.getComputedStyle(card), padX = parseFloat(cs.paddingLeft) * 2, padY = parseFloat(cs.paddingTop) * 2;
    var R = 0.75, cw = card.clientWidth - padX, pw, ph;
    if (LAY === 'top') {
      var cap = ((this.clientHeight - (parseFloat(window.getComputedStyle(this).rowGap) || 0) * (rows - 1)) / rows - padY) * 0.6;
      pw = cw; ph = pw * R;
      if (ph > cap) { ph = cap; pw = ph / R; }
    } else {
      ph = card.clientHeight - padY; pw = ph / R;
      if (pw > cw * 0.5) { pw = cw * 0.5; ph = pw * R; }
    }
    this.style.setProperty('--pw', Math.floor(pw) + 'px');
    this.style.setProperty('--ph', Math.floor(ph) + 'px');
  });
};
// Words that do not fit beside or under the photo shrink together.
var fitText = function () {
  $t.find('.info').each(function () {
    var info = this, card = info.parentNode, k = 1;
    card.style.setProperty('--t', 1);
    while (info.scrollHeight > info.clientHeight + 2 && k > 0.6) { k *= 0.94; card.style.setProperty('--t', k); }
  });
};
// Price badge and promotion label stay inside the photo: on a small photo they
// shrink together (and then fit side by side) rather than leave it. Still too
// big: the label gives way, then the crossed-out old price.
var fitMarks = function () {
  $t.find('.pic .marks').each(function () {
    var m = this, room = m.parentNode.clientHeight - 2 * m.offsetTop;
    // (Overflow to the left of a row-reverse row does not count in scrollWidth: measure each mark.)
    var over = function () { return m.offsetHeight > room || $(m).children(':visible').filter(function () { return this.offsetWidth > m.clientWidth + 1 || this.scrollWidth > this.clientWidth + 1; }).length > 0; };
    var shrink = function () { var k = 1; m.style.setProperty('--m', 1); while (over() && k > 0.55) { k *= 0.94; m.style.setProperty('--m', k); } };
    $(m).find('.label, .was').show();
    shrink();
    if (over() && $(m).find('.label').length) { $(m).find('.label').hide(); shrink(); }
    if (over()) { $(m).find('.was').hide(); shrink(); }
  });
};
var fitAll = function () { fitText(); EZ.fit('.heading, .name'); fitMarks(); };
draw();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
EZ.scale();
''')

# ---------------- Flavour wall ----------------
FLAV = template('easycms_studio_flavours', 'easyCMS Studio: Flavour wall',
    common_props('Our flavours', '#FFF1F5', '#4A2333', '#E8457A',
        prop('sizesLine', 'text', 'Prices line', '', 'Optional, e.g. "1 scoop 2.50 · 2 scoops 4.50". Empty: the sizes most flavours share.')),
    '<div class="board"><div class="top"><div class="heading">{{heading}}</div><div class="strip"></div></div><div class="pages"></div></div>',
    HEAD_CSS + '''.top { display: flex; align-items: center; justify-content: space-between; gap: 40px; margin-bottom: 46px; }
.top .heading { flex: 1; min-width: 0; }
.strip { display: flex; gap: 14px; flex-wrap: wrap; justify-content: flex-end; }
.strip .sz { background: {{accentColor}}; color: #fff; border-radius: 999px; padding: 12px 28px; font-size: calc(36px * var(--s)); font-weight: 800; white-space: nowrap; }
.strip .sz-l { opacity: .85; font-weight: 700; }
.strip-text { font-size: calc(38px * var(--s)); font-weight: 800; color: {{accentColor}}; }
.page { display: grid; grid-template-columns: repeat(var(--cols), 1fr); grid-template-rows: repeat(var(--rows), 1fr); gap: 26px 30px; }
.flav { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding-top: 10px; min-height: 0; text-align: center; }
.ball { width: var(--ball); height: var(--ball); border-radius: 50%; background-size: cover; background-position: center; box-shadow: 0 12px 28px rgba(0,0,0,.15), inset 0 -10px 24px rgba(0,0,0,.08); border: 6px solid rgba(255,255,255,.8); display: flex; align-items: center; justify-content: center; position: relative; }
.ball.is-empty .ini { font-family: var(--display-font); font-weight: 700; font-size: calc(var(--ball) * .42); color: rgba(255,255,255,.9); }
.fname { margin-top: 14px; font-family: var(--display-font); font-weight: 700; font-size: calc(38px * var(--s)); line-height: 1.1; max-width: 100%; white-space: nowrap; overflow: hidden; }
.fsub { font-size: calc(26px * var(--s)); opacity: .8; margin-top: 4px; white-space: nowrap; }
.fsub .now { font-weight: 800; color: {{accentColor}}; }
.flav.is-out { opacity: .4; }
.flav .out { position: absolute; bottom: -8px; background: {{textColor}}; color: {{backgroundColor}}; font-size: 20px; font-weight: 900; text-transform: uppercase; letter-spacing: .08em; padding: 4px 12px; border-radius: 999px; }
.flav.is-today .ball { border-color: {{accentColor}}; }
.portrait .top { flex-direction: column; align-items: flex-start; gap: 24px; }
.portrait .strip { justify-content: flex-start; }
''',
    r'''
var draw = function () {
  EZ.setup();
  var list = EZ.dishes(), n = list.length, port = EZ.portrait();
  // The prices line: the customer's own, else the sizes most flavours share.
  var sig = function (d) { return d.sizes.map(function (s) { return s.l + '=' + s.p; }).join('|'); };
  var counts = {}, best = '', bestN = 0;
  list.forEach(function (d) { var k = sig(d); if (!k) return; counts[k] = (counts[k] || 0) + 1; if (counts[k] > bestN) { best = k; bestN = counts[k]; } });
  var shared = list.filter(function (d) { return sig(d) === best; })[0];
  $t.find('.strip').html(P.sizesLine ? '<span class="strip-text">' + EZ.esc(P.sizesLine) + '</span>' : shared ? EZ.sizes(shared) : '');
  var g = port ? (n <= 3 ? [Math.max(n, 1), 1] : n <= 6 ? [3, 2] : n <= 9 ? [3, 3] : n <= 12 ? [4, 3] : [4, 5]) : (n <= 4 ? [Math.max(n, 1), 1] : n <= 8 ? [4, 2] : n <= 12 ? [6, 2] : [6, 3]);
  var per = g[0] * g[1];
  var ball = Math.round(Math.min((port ? 940 : 1700) / g[0] * 0.72, (port ? 1300 : 760) / g[1] * 0.62));
  var $pages = $t.find('.pages').empty();
  for (var i = 0; i < Math.max(n, 1); i += per) {
    var $pg = $('<div class="page">').css({ '--cols': g[0], '--rows': g[1], '--ball': ball + 'px' }).appendTo($pages);
    list.slice(i, i + per).forEach(function (d) {
      var own = sig(d) && sig(d) !== best && !P.sizesLine ? EZ.sizes(d, ' · ') : (!d.sizes.length || d.promoOn ? EZ.price(d) : '');
      var sub = [EZ.icons(d.tags), own, d.promoOn && d.promo.label ? EZ.esc(d.promo.label) : ''].filter(Boolean).join(' · ');
      $pg.append('<div class="flav' + (d.out ? ' is-out' : '') + (d.today ? ' is-today' : '') + '">' + EZ.pic(d, 'ball').replace('</div>', (d.out ? '<span class="out">' + EZ.esc(P.soldOutText || 'Sold out') + '</span>' : '') + '</div>') +
        '<div class="fname">' + (d.today ? '★ ' : '') + EZ.esc(d.name) + '</div>' + (sub ? '<div class="fsub">' + sub + '</div>' : '') + '</div>');
    });
  }
  EZ.rotate($pages);
  EZ.fit('.heading, .fname');
};
draw();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { EZ.fit('.heading, .fname'); });
EZ.scale();
''')

# ---------------- Fine dining ----------------
FINE = template('easycms_studio_fine', 'easyCMS Studio: Fine dining',
    common_props('Menu', '#14110F', '#F3EBDD', '#C9A45C',
        prop('footerText', 'text', 'Footer line', '')),
    '<div class="board"><div class="heading"><span class="orn"></span><span class="ht">{{heading}}</span><span class="orn"></span></div><div class="pages"></div>{% if footerText %}<div class="foot">{{footerText}}</div>{% endif %}</div>',
    '''.board { position: absolute; inset: 0; padding: 80px 220px 60px; display: flex; flex-direction: column; text-align: center; }
.heading { display: flex; align-items: center; gap: 40px; font-family: var(--display-font); font-size: calc(84px * var(--s)); font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: {{accentColor}}; margin-bottom: 50px; }
.ht { white-space: nowrap; overflow: hidden; max-width: 70%; }
.orn { flex: 1; height: 2px; background: {{accentColor}}; opacity: .6; }
.pages { flex: 1; min-height: 0; position: relative; }
.page { display: flex; flex-direction: column; justify-content: space-evenly; }
.fd { padding: 6px 0; }
.fn { font-family: var(--display-font); font-size: calc(46px * var(--s)); letter-spacing: .08em; text-transform: uppercase; }
.fp { color: {{accentColor}}; font-family: "easyCMS Nunito Sans", sans-serif; letter-spacing: 0; font-size: .75em; margin-left: .7em; font-weight: 600; }
.fp .was { color: {{textColor}}; }
.fdsc { font-family: "easyCMS Playfair", Georgia, serif; font-style: italic; font-size: calc(30px * var(--s)); opacity: .75; margin-top: 6px; }
.hide-desc .fdsc { display: none; }
.fsz { margin-top: 6px; font-size: calc(28px * var(--s)); opacity: .85; display: flex; justify-content: center; gap: 30px; }
.fsz b { color: {{accentColor}}; font-weight: 600; }
.fd.is-out { opacity: .4; }
.fd.is-out .fn::after { content: attr(data-out); margin-left: .8em; font-size: .5em; letter-spacing: .14em; border: 1px solid currentColor; padding: 2px 10px; vertical-align: middle; }
.flab { display: inline-block; margin-left: .8em; font-size: .45em; letter-spacing: .14em; color: {{backgroundColor}}; background: {{accentColor}}; padding: 3px 12px; vertical-align: middle; }
.foot { font-size: calc(28px * var(--s)); opacity: .6; letter-spacing: .06em; padding-top: 20px; }
.portrait .board { padding: 120px 80px 80px; }
.portrait .heading { gap: 24px; font-size: calc(72px * var(--s)); }
''',
    r'''
var draw = function () {
  EZ.setup();
  var list = EZ.dishes(), $pages = $t.find('.pages').empty();
  var max = $pages[0].clientHeight, $pg = $('<div class="page">').appendTo($pages), h = 0;
  list.forEach(function (d) {
    var price = EZ.price(d);
    var $d = $('<div class="fd' + (d.out ? ' is-out' : '') + '"><div class="fn" data-out="' + EZ.esc(P.soldOutText || 'Sold out') + '">' + (d.today ? '★ ' : '') + EZ.esc(d.name) + (price ? '<span class="fp">' + price + '</span>' : '') + (d.promoOn && d.promo.label ? '<span class="flab">' + EZ.esc(d.promo.label) + '</span>' : '') + (EZ.icons(d.tags) ? ' <span class="x-tags">' + EZ.icons(d.tags) + '</span>' : '') + '</div>' +
      (d.desc ? '<div class="fdsc">' + EZ.esc(d.desc) + '</div>' : '') + (d.sizes.length ? '<div class="fsz">' + EZ.sizes(d) + '</div>' : '') + '</div>');
    $pg.append($d);
    // Fill by height: a dish that does not fit starts the next page.
    $pg.addClass('is-active');
    var used = $pg[0].scrollHeight;
    if (used > max + 2 && $pg.children().length > 1) { $d.detach(); $pg.removeClass('is-active'); $pg = $('<div class="page">').appendTo($pages); $pg.append($d); }
    $pg.removeClass('is-active');
  });
  EZ.rotate($pages);
  EZ.fit('.ht');
};
draw();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
EZ.scale();
''')

# ---------------- Spotlight: hero dish, dish of the day, promotion ----------------
SPOT_TWIG = '<div class="board"><div class="slides"></div><div class="empty"><div class="eyebrow">{{heading}}</div><div class="empty-text">{{fallbackText}}</div></div></div>'
SPOT_CSS = '''.board { position: absolute; inset: 0; }
.slides { position: absolute; inset: 0; }
.slide { position: absolute; inset: 0; opacity: 0; transition: opacity .8s ease; }
.slide.is-active { opacity: 1; }
.sp-pic { position: absolute; top: 0; right: 0; bottom: 0; width: 58%; background-size: cover; background-position: center; }
.sp-pic.is-empty { display: flex; align-items: center; justify-content: center; }
.sp-pic.is-empty .ini { font-family: var(--display-font); font-size: 360px; font-weight: 700; color: rgba(255,255,255,.8); }
.sp-pic::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 40%; background: linear-gradient(90deg, {{backgroundColor}}, transparent); }
.sp-text { position: absolute; top: 0; bottom: 0; left: 0; width: 50%; padding: 110px 40px 110px 110px; display: flex; flex-direction: column; justify-content: center; gap: 26px; }
.eyebrow { font-weight: 900; font-size: calc(36px * var(--s)); letter-spacing: .14em; text-transform: uppercase; color: {{accentColor}}; }
.sp-name { font-family: var(--display-font); font-weight: 700; font-size: calc(120px * var(--s)); line-height: 1.02; max-height: 3.2em; overflow: hidden; }
.sp-name .x-tags { font-size: .4em; }
.sp-desc { font-size: calc(40px * var(--s)); line-height: 1.3; opacity: .8; max-height: 4em; overflow: hidden; }
.hide-desc .sp-desc { display: none; }
.sp-sizes { display: flex; flex-wrap: wrap; gap: 10px 34px; font-size: calc(44px * var(--s)); }
.sp-sizes .sz-l { opacity: .7; }
.sp-sizes b { color: {{accentColor}}; }
.burst { position: absolute; left: 44%; bottom: 90px; width: 330px; height: 330px; border-radius: 50%; background: {{accentColor}}; color: {{backgroundColor}}; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; font-weight: 900; font-size: calc(84px * var(--s)); line-height: 1; transform: rotate(-8deg); box-shadow: 0 20px 50px rgba(0,0,0,.3); z-index: 2; padding: 20px; }
.burst .was { font-size: .42em; color: {{backgroundColor}}; margin: 0 0 8px; }
.burst .now { white-space: nowrap; }
.sp-label { align-self: flex-start; background: {{accentColor}}; color: {{backgroundColor}}; font-weight: 900; font-size: calc(40px * var(--s)); letter-spacing: .06em; text-transform: uppercase; padding: 12px 30px; border-radius: 999px; }
.dots { position: absolute; left: 110px; bottom: 60px; display: flex; gap: 12px; }
.dots i { width: 14px; height: 14px; border-radius: 50%; background: {{textColor}}; opacity: .3; }
.dots i.on { opacity: 1; }
.empty { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 30px; text-align: center; padding: 120px; }
.board.is-empty .empty { display: flex; }
.empty-text { font-family: var(--display-font); font-weight: 700; font-size: calc(96px * var(--s)); line-height: 1.1; }
.portrait .sp-pic { width: 100%; height: 52%; bottom: auto; }
.portrait .sp-pic::before { inset: auto 0 0 0; width: auto; height: 40%; background: linear-gradient(0deg, {{backgroundColor}}, transparent); }
.portrait .sp-text { top: 50%; width: 100%; padding: 40px 80px 120px; justify-content: flex-start; }
.portrait .burst { left: auto; right: 70px; bottom: auto; top: calc(52% - 230px); width: 290px; height: 290px; }
.portrait .dots { left: 80px; }
'''

def spot(id, title, heading, bg, fg, accent, filt, extra_props='', note=''):
    return template(id, title,
        common_props(heading, bg, fg, accent, extra_props),
        SPOT_TWIG, SPOT_CSS,
        r'''
// %s
var FILTER = '%s';
var timer = null, shownKey = '';
var draw = function () {
  EZ.setup();
  var all = EZ.dishes(), list;
  if (FILTER === 'today') list = all.filter(function (d) { return d.today && !d.out; });
  else if (FILTER === 'promo') list = all.filter(function (d) { return d.promoOn && !d.out; });
  else { list = all.filter(function (d) { return !d.out; }); if (!list.length) list = all; }
  var key = list.map(function (d) { return d.name + d.now; }).join('|');
  if (key === shownKey && timer) return; // nothing changed since the last minute
  shownKey = key;
  var $b = $t.find('.board').toggleClass('is-empty', !list.length), $s = $t.find('.slides').empty();
  list.forEach(function (d, i) {
    var price = EZ.price(d);
    var eyebrow = P.heading || '';
    $s.append('<div class="slide">' + EZ.pic(d, 'sp-pic') + '<div class="sp-text">' + (eyebrow ? '<div class="eyebrow">' + EZ.esc(eyebrow) + '</div>' : '') +
      (d.promoOn && d.promo.label ? '<div class="sp-label">' + EZ.esc(d.promo.label) + '</div>' : '') +
      '<div class="sp-name">' + EZ.esc(d.name) + (EZ.icons(d.tags) ? ' <span class="x-tags">' + EZ.icons(d.tags) + '</span>' : '') + '</div>' +
      (d.desc ? '<div class="sp-desc">' + EZ.esc(d.desc) + '</div>' : '') + (d.sizes.length ? '<div class="sp-sizes">' + EZ.sizes(d) + '</div>' : '') + '</div>' +
      (price ? '<div class="burst">' + price + '</div>' : '') +
      (list.length > 1 ? '<div class="dots">' + list.map(function (x, j) { return '<i' + (j === i ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' : '') + '</div>');
  });
  if (timer) clearInterval(timer);
  var slides = $s.children(), at = 0;
  slides.first().addClass('is-active');
  timer = slides.length > 1 ? setInterval(function () { at = (at + 1) %% slides.length; slides.removeClass('is-active').eq(at).addClass('is-active'); }, (parseInt(P.pageDuration, 10) || 10) * 1000) : 1;
  EZ.fit('.sp-name, .empty-text');
};
draw();
// Dish of the day and promotions follow the clock: look again every minute.
if (window.easycmsFoodClock) clearInterval(window.easycmsFoodClock);
if (FILTER !== 'all') window.easycmsFoodClock = setInterval(draw, 60000);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { EZ.fit('.sp-name, .empty-text'); });
EZ.scale();
''' % (note, filt))

HERO = spot('easycms_studio_hero', 'easyCMS Studio: Hero dish', 'Our burgers', '#B3133A', '#FFFFFF', '#FFD166', 'all',
    prop('fallbackText', 'text', 'When there is nothing to show', ''), 'Hero dish: one dish at a time, large, each for pageDuration seconds.')
DAY = spot('easycms_studio_dish_day', "easyCMS Studio: Dish of the day", "Today's special", '#12382C', '#FFFFFF', '#F2C14E', 'today',
    prop('fallbackText', 'text', 'When no dish is marked for today', 'Ask us about today’s specials'), 'Dish of the day: the dishes marked for today in the whole menu (the widget has no category).')
PROMO = spot('easycms_studio_promos', 'easyCMS Studio: Promotion', 'Special offer', '#C4308F', '#FFFFFF', '#FFD166', 'promo',
    prop('fallbackText', 'text', 'When no promotion is on', 'Ask us about our offers'), 'Promotion: the dishes whose promotion is on now in the whole menu.')

HEADER = '''<!--
  easyCMS Studio menu designs per kind of food business, for the
  "Menu Board: Products" widget. GENERATED by build-food.py: edit that file.

    easycms_studio_menu_cards  Photo cards: a grid of dish photos with prices (smoothies, bakery, fast food)
    easycms_studio_flavours    Flavour wall: round photos, the shared sizes priced once (ice cream, bubble tea)
    easycms_studio_fine        Fine dining: centred, letter-spaced, quiet prices
    easycms_studio_hero        Hero dish: one dish at a time, large, with a price burst
    easycms_studio_dish_day    Dish of the day: the dishes marked for today (whole menu)
    easycms_studio_promos      Promotion: the dishes on promotion now (whole menu)

  Dish extras ride in product options (xibo/studio/menus.js): sizes as they
  are, "~tags:", "~special:", "~promo:" settings read on the screen's clock.
  Deploy to custom/modules/templates/ (xibo/README.md). 1920 x 1080, or
  1080 x 1920 in portrait; scaled to the region.
-->
<templates>
'''

out = HEADER + CARDS + FLAV + FINE + HERO + DAY + PROMO + '</templates>\n'
Path(__file__).with_name('easycms-studio-food.xml').write_text(out)
print('wrote easycms-studio-food.xml', len(out))
