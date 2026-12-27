/* os-pages.js: the Writing tab. Open pages with a real rich-text editor, paste from any AI (Markdown, tables, headings),
   topics with a topic rail, search, export, and Pro-only AI formatting. Pages are stored as sanitised HTML; every load and paste goes through clean(). */
(function () {
  'use strict';
  var OS = window.OS, U = OS.u, h = U.h, doc = document;
  var MAXH = 200000;
  var q = '', topic = '', sort = 'recent', pending = null, aiBusy = false;

  function S() { return OS.S; }
  function N(n) { return OS.i18n.num(n); }
  function pages() { return S().pages || (S().pages = []); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  function pro() { return !OS.pro || OS.pro.is(); }

  /* ================= sanitiser ================= */
  var DROP = { script: 1, style: 1, iframe: 1, object: 1, embed: 1, link: 1, meta: 1, svg: 1, math: 1, img: 1, picture: 1, video: 1, audio: 1, canvas: 1, form: 0, button: 1, select: 1, textarea: 1, head: 1, title: 1, noscript: 1, template: 1, base: 1, frame: 1, frameset: 1 };
  var CONTAINER = { div: 1, section: 1, article: 1, main: 1, header: 1, footer: 1, aside: 1, nav: 1, figure: 1, figcaption: 1, details: 1, summary: 1, center: 1, form: 1, address: 1, dl: 1, dt: 1, dd: 1, fieldset: 1, body: 1, html: 1 };
  var BLOCKTAGS = { p: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, ul: 1, ol: 1, li: 1, table: 1, pre: 1, blockquote: 1, hr: 1, div: 1, section: 1, article: 1, main: 1, header: 1, footer: 1, aside: 1, nav: 1, figure: 1, details: 1, summary: 1, center: 1, form: 1, dl: 1, dt: 1, dd: 1, fieldset: 1, address: 1, thead: 1, tbody: 1, tr: 1 };
  var OUTBLOCK = { P: 1, H1: 1, H2: 1, H3: 1, UL: 1, OL: 1, LI: 1, TABLE: 1, PRE: 1, BLOCKQUOTE: 1, HR: 1 };
  var FONTS = [['sans', 'Cairo, system-ui, sans-serif', 'pg.f.sans'], ['serif', "'Noto Naskh Arabic', Georgia, 'Times New Roman', serif", 'pg.f.serif'], ['mono', "ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace", 'pg.f.mono'], ['display', "'Bricolage Grotesque', Cairo, sans-serif", 'pg.f.display']];
  var COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%\/]+\)|[a-z]{3,20})$/i;
  var BADCOLOR = /^(transparent|initial|unset|currentcolor|windowtext|window|canvas|canvastext|highlight|highlighttext)$/i;

  function colorOk(v, bg) {
    v = String(v || '').trim(); if (!v) return '';
    if (/^inherit$/i.test(v)) return 'inherit';
    if (/^transparent$/i.test(v)) return bg ? 'transparent' : '';
    if (BADCOLOR.test(v) || !COLOR_RE.test(v)) return '';
    return v;
  }
  function sizeOk(v) {
    var m = /^([\d.]+)(px|pt|em|rem)$/.exec(String(v || '').trim()); if (!m) return 0;
    var n = parseFloat(m[1]), px = m[2] === 'px' ? n : m[2] === 'pt' ? n * 4 / 3 : n * 16;
    if (!(px >= 10 && px <= 72)) return 0; return Math.round(px);
  }
  function fontOk(v) {
    var f = String(v || '').toLowerCase(); if (!f) return '';
    if (/mono|courier|consolas|menlo/.test(f)) return FONTS[2][1];
    if (/serif|georgia|times|naskh|amiri|garamond/.test(f) && !/sans-serif/.test(f.split(',')[0])) return FONTS[1][1];
    if (/bricolage/.test(f)) return FONTS[3][1];
    if (/cairo/.test(f)) return FONTS[0][1];
    return '';
  }
  function hasBlock(n) {
    for (var c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && BLOCKTAGS[c.tagName.toLowerCase()]) return true;
    return false;
  }
  function blockAttrs(el, n) {
    var d = (n.getAttribute && n.getAttribute('dir') || '').toLowerCase(); if (d === 'rtl' || d === 'ltr') el.setAttribute('dir', d);
    var a = n.style && n.style.textAlign; if (a === 'left' || a === 'right' || a === 'center' || a === 'justify') el.style.textAlign = a;
    else { var al = (n.getAttribute && n.getAttribute('align') || '').toLowerCase(); if (al === 'left' || al === 'right' || al === 'center' || al === 'justify') el.style.textAlign = al; }
  }
  function mk(t) { return doc.createElement(t); }
  function unwrapSingleP(el) {
    var k = el.children; if (k.length === 1 && k[0].tagName === 'P' && !k[0].getAttribute('dir') && !k[0].style.textAlign) { var p = k[0]; while (p.firstChild) el.insertBefore(p.firstChild, p); p.remove(); }
  }
  function walk(n, out, c) {
    if (n.nodeType === 3) {
      var v = c.pre ? n.nodeValue : n.nodeValue.replace(/[ \t\r\n\f]+/g, ' ');
      if (v) out.appendChild(doc.createTextNode(v));
      return;
    }
    if (n.nodeType !== 1) return;
    var t = n.tagName.toLowerCase();
    if (DROP[t]) return;
    var e, i;
    if (t === 'br') { out.appendChild(mk('br')); return; }
    if (t === 'hr') { out.appendChild(mk('hr')); return; }
    if (/^h[1-6]$/.test(t)) { e = mk('h' + Math.min(3, +t[1])); blockAttrs(e, n); kids(n, e, c); if (e.textContent.trim()) out.appendChild(e); return; }
    if (t === 'p') { e = mk('p'); blockAttrs(e, n); kids(n, e, c); out.appendChild(e); return; }
    if (CONTAINER[t]) {
      if (hasBlock(n)) { kids(n, out, c); }
      else { e = mk('p'); blockAttrs(e, n); kids(n, e, c); if (e.textContent.trim() || e.querySelector('br')) out.appendChild(e); }
      return;
    }
    if (t === 'blockquote') { e = mk('blockquote'); blockAttrs(e, n); kids(n, e, c); fixTop(e, c.own); if (e.textContent.trim()) out.appendChild(e); return; }
    if (t === 'pre') {
      e = mk('pre'); blockAttrs(e, n); e.textContent = String(n.textContent || '').replace(/\n+$/, ''); if (e.textContent.trim()) out.appendChild(e); return;
    }
    if (t === 'ul' || t === 'ol') {
      e = mk(t); var chk = n.classList && n.classList.contains('todo');
      for (var li = n.firstChild; li; li = li.nextSibling) { if (li.nodeType === 1 && li.tagName.toLowerCase() === 'li' && li.querySelector(':scope > input[type=checkbox], :scope > p > input[type=checkbox]')) chk = true; }
      if (chk && t === 'ul') e.className = 'todo';
      blockAttrs(e, n);
      for (i = n.firstChild; i; i = i.nextSibling) {
        if (i.nodeType === 1 && i.tagName.toLowerCase() === 'li') walk(i, e, c);
        else if (i.nodeType === 1 && (i.tagName.toLowerCase() === 'ul' || i.tagName.toLowerCase() === 'ol')) { var last = e.lastElementChild; if (last) walk(i, last, c); }
        else if (i.nodeType === 3 && i.nodeValue.trim()) { var l2 = mk('li'); l2.textContent = i.nodeValue.trim(); e.appendChild(l2); }
      }
      if (e.children.length) out.appendChild(e); return;
    }
    if (t === 'li') {
      e = mk('li'); blockAttrs(e, n);
      var cb = n.querySelector('input[type=checkbox]'); if (cb && cb.hasAttribute('checked') || n.getAttribute('data-done') === '1') e.setAttribute('data-done', '1');
      kids(n, e, c); fixTop(e, c.own, true); unwrapSingleP(e); out.appendChild(e); return;
    }
    if (t === 'table') {
      e = mk('table'); var body = mk('tbody'), head = null;
      (function rows(node) {
        for (var r = node.firstChild; r; r = r.nextSibling) {
          if (r.nodeType !== 1) continue; var rt = r.tagName.toLowerCase();
          if (rt === 'thead' || rt === 'tbody' || rt === 'tfoot') { rows(r); continue; }
          if (rt !== 'tr') continue;
          var tr = mk('tr'), isHead = false;
          for (var d = r.firstChild; d; d = d.nextSibling) {
            if (d.nodeType !== 1) continue; var dt = d.tagName.toLowerCase(); if (dt !== 'td' && dt !== 'th') continue;
            var cell = mk(dt); blockAttrs(cell, d); var cs = parseInt(d.getAttribute('colspan'), 10), rs = parseInt(d.getAttribute('rowspan'), 10);
            if (cs > 1 && cs < 20) cell.setAttribute('colspan', cs); if (rs > 1 && rs < 50) cell.setAttribute('rowspan', rs);
            kids(d, cell, c); fixTop(cell, c.own, true); unwrapSingleP(cell); if (dt === 'th') isHead = true; tr.appendChild(cell);
          }
          if (!tr.children.length) continue;
          if (isHead && !head && !body.children.length) { head = mk('thead'); head.appendChild(tr); } else body.appendChild(tr);
        }
      })(n);
      if (head) e.appendChild(head); if (body.children.length) e.appendChild(body);
      if (e.querySelector('tr')) out.appendChild(e); return;
    }
    /* inline: build wrappers from the tag and (for spans) from styles */
    var wraps = [], st = n.style || {}, own = c.own;
    function add(tag, css) { var w = mk(tag); if (css) Object.keys(css).forEach(function (k) { w.style[k] = css[k]; }); wraps.push(w); }
    if (t === 'b' || t === 'strong') { var fw = st.fontWeight; if (!(fw === 'normal' || fw === '400')) add('strong'); }
    else if (t === 'i' || t === 'em') add('em');
    else if (t === 'u' || t === 'ins') add('u');
    else if (t === 's' || t === 'strike' || t === 'del') add('s');
    else if (t === 'mark') add('mark');
    else if (t === 'sub') add('sub'); else if (t === 'sup') add('sup');
    else if (t === 'code' || t === 'kbd' || t === 'samp' || t === 'tt') add('code');
    else if (t === 'a') {
      var href = String(n.getAttribute('href') || '').trim();
      if (/^(https?:\/\/|mailto:)/i.test(href)) { var a = mk('a'); a.setAttribute('href', href.slice(0, 2000)); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); wraps.push(a); }
    }
    if (t === 'span' || t === 'font' || t === 'a' || t === 'b' || t === 'i' || t === 'em' || t === 'strong' || t === 'u' || t === 'mark' || t === 'p') {
      if (st.fontWeight === 'bold' || st.fontWeight === 'bolder' || +st.fontWeight >= 600) { if (t !== 'b' && t !== 'strong') add('strong'); }
      if (st.fontStyle === 'italic' && t !== 'i' && t !== 'em') add('em');
      var td = String(st.textDecorationLine || st.textDecoration || '');
      if (/underline/.test(td) && t !== 'u' && t !== 'a') add('u'); if (/line-through/.test(td) && t !== 's') add('s');
      if (st.verticalAlign === 'sub') add('sub'); else if (st.verticalAlign === 'super') add('sup');
      if (own) {
        var css = {}, col = colorOk(st.color, false), bg = colorOk(st.backgroundColor, true), sz = sizeOk(st.fontSize), ff = fontOk(st.fontFamily);
        if (col) css.color = col; if (bg) css.backgroundColor = bg; if (sz) css.fontSize = sz + 'px'; if (ff) css.fontFamily = ff;
        if (Object.keys(css).length) add('span', css);
      }
    }
    var inner = out;
    if (wraps.length) { for (i = 0; i < wraps.length; i++) { inner.appendChild(wraps[i]); inner = wraps[i]; } }
    if (!(t in { span: 1, font: 1, a: 1, b: 1, i: 1, em: 1, strong: 1, u: 1, s: 1, strike: 1, del: 1, ins: 1, mark: 1, sub: 1, sup: 1, code: 1, kbd: 1, samp: 1, tt: 1, small: 1, big: 1, abbr: 1, cite: 1, q: 1, label: 1, time: 1, var: 1, dfn: 1, bdi: 1, bdo: 1, data: 1, wbr: 1, tbody: 1, thead: 1, tfoot: 1, tr: 1, td: 1, th: 1, caption: 1, colgroup: 1, col: 1, input: 1, option: 1, optgroup: 1, ruby: 1, rt: 1, rp: 1, output: 1, legend: 1, menu: 1, dir: 1 })) { /* unknown element: keep the text only */ }
    if (t === 'input') return;
    kids(n, inner, c);
    if (wraps.length && !wraps[0].childNodes.length) wraps[0].remove();
  }
  function kids(n, out, c) { for (var k = n.firstChild; k; k = k.nextSibling) walk(k, out, c); }
  /* wrap stray inline nodes into paragraphs, drop empty ones */
  function fixTop(box, own, soft) {
    var run = [], list = Array.prototype.slice.call(box.childNodes);
    function flush(before) {
      if (!run.length) return; var txt = run.map(function (x) { return x.textContent; }).join('');
      var onlyBr = run.every(function (x) { return x.nodeType === 1 && x.tagName === 'BR'; });
      if (txt.trim() || (own && onlyBr && !soft)) { var p = mk('p'); box.insertBefore(p, before || null); run.forEach(function (x) { p.appendChild(x); }); }
      else run.forEach(function (x) { x.remove(); });
      run = [];
    }
    list.forEach(function (x) {
      var blk = x.nodeType === 1 && OUTBLOCK[x.tagName];
      if (blk) { flush(x); } else run.push(x);
    });
    if (soft) {
      /* li and td keep inline content as is when there is no block child */
      if (!box.querySelector(':scope > p, :scope > blockquote, :scope > pre, :scope > table, :scope > h1, :scope > h2, :scope > h3')) { run = []; return; }
    }
    flush(null);
  }
  function clean(html, own) {
    html = String(html || ''); if (html.length > 1500000) html = html.slice(0, 1500000);
    var d; try { d = new DOMParser().parseFromString('<!doctype html><body>' + html, 'text/html'); } catch (e) { return ''; }
    var out = mk('div'); kids(d.body, out, { own: !!own, pre: false });
    fixTop(out, own, false);
    Array.prototype.slice.call(out.querySelectorAll('span')).forEach(function (s) { if (!s.getAttribute('style') && !s.getAttribute('class')) { while (s.firstChild) s.parentNode.insertBefore(s.firstChild, s); s.remove(); } });
    Array.prototype.slice.call(out.querySelectorAll('p')).forEach(function (p) { if (!p.textContent.trim() && !p.querySelector('br') && !p.querySelector('hr')) p.remove(); });
    if (!own) Array.prototype.slice.call(out.querySelectorAll('p')).forEach(function (p) { if (!p.textContent.trim()) p.remove(); });
    return out.innerHTML;
  }

  /* ================= markdown -> html ================= */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function inl(s) {
    s = esc(s); var codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, c) { codes.push(c); return '\u0001' + (codes.length - 1) + '\u0002'; });
    s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2">$1</a>');
    s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\*)/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\s][^_\n]*?)_(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~\n]+)~~/g, '<s>$1</s>').replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
    return s.replace(/\u0001(\d+)\u0002/g, function (_, i) { return '<code>' + codes[i] + '</code>'; });
  }
  var LI_RE = /^(\s*)([-*+\u2022]|\d+[.)])\s+(.*)$/;
  function sepRow(l) { return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.indexOf('-') > -1; }
  function cells(l) { l = l.trim().replace(/^\|/, '').replace(/\|$/, ''); return l.split(/(?<!\\)\|/).map(function (x) { return x.trim().replace(/\\\|/g, '|'); }); }
  function isTable(L, i) { return i + 1 < L.length && L[i].indexOf('|') > -1 && sepRow(L[i + 1]) && cells(L[i]).length > 1; }
  function startsBlock(l, L, i) {
    return /^\s*```/.test(l) || /^#{1,6}\s/.test(l) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(l) || /^\s*>/.test(l) || LI_RE.test(l) || isTable(L, i);
  }
  function renderList(items) {
    var html = '', stack = [];
    items.forEach(function (it) {
      while (stack.length && it.ind < stack[stack.length - 1].ind) html += '</li></' + stack.pop().tag + '>';
      var top = stack[stack.length - 1];
      if (top && it.ind === top.ind) html += '</li>';
      else if (!top || it.ind > top.ind) { var tag = it.ord ? 'ol' : 'ul'; html += '<' + tag + (it.chk !== null ? ' class="todo"' : '') + '>'; stack.push({ ind: it.ind, tag: tag }); }
      html += '<li' + (it.chk ? ' data-done="1"' : '') + '>' + inl(it.text);
    });
    while (stack.length) html += '</li></' + stack.pop().tag + '>';
    return html;
  }
  function md2html(src) {
    var L = String(src).replace(/\r\n?/g, '\n').split('\n'), out = [], i = 0, m;
    while (i < L.length) {
      var ln = L[i];
      if (/^\s*```/.test(ln)) { var buf = []; i++; while (i < L.length && !/^\s*```/.test(L[i])) { buf.push(L[i]); i++; } i++; out.push('<pre>' + esc(buf.join('\n')) + '</pre>'); continue; }
      if (!ln.trim()) { i++; continue; }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(ln))) { var lv = Math.min(3, m[1].length); out.push('<h' + lv + '>' + inl(m[2]) + '</h' + lv + '>'); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(ln)) { out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(ln)) { var qb = []; while (i < L.length && /^\s*>/.test(L[i])) { qb.push(L[i].replace(/^\s*>\s?/, '')); i++; } out.push('<blockquote>' + md2html(qb.join('\n')) + '</blockquote>'); continue; }
      if (isTable(L, i)) {
        var head = cells(L[i]); i += 2; var rows = [];
        while (i < L.length && L[i].trim() && L[i].indexOf('|') > -1) { rows.push(cells(L[i])); i++; }
        var th = '<table><thead><tr>' + head.map(function (x) { return '<th>' + inl(x) + '</th>'; }).join('') + '</tr></thead><tbody>';
        rows.forEach(function (r) { th += '<tr>'; for (var k = 0; k < head.length; k++) th += '<td>' + inl(r[k] || '') + '</td>'; th += '</tr>'; });
        out.push(th + '</tbody></table>'); continue;
      }
      if (LI_RE.test(ln)) {
        var items = [];
        while (i < L.length) {
          var lm = LI_RE.exec(L[i]);
          if (lm) { var tx = lm[3], chk = null, cm = /^\[( |x|X)\]\s+(.*)$/.exec(tx); if (cm) { chk = cm[1] !== ' '; tx = cm[2]; }
            if (items.length && lm[1].replace(/\t/g, '    ').length <= items[0].ind && (/\d/.test(lm[2]) !== items[0].ord || (chk !== null) !== (items[0].chk !== null))) break;
            items.push({ ind: lm[1].replace(/\t/g, '    ').length, ord: /\d/.test(lm[2]), text: tx, chk: chk }); i++; continue; }
          if (!L[i].trim() && i + 1 < L.length && LI_RE.test(L[i + 1])) { var nx = LI_RE.exec(L[i + 1]), nc = /^\[( |x|X)\]\s/.test(nx[3]); if (nx[1].replace(/\t/g, '    ').length <= items[0].ind && (/\d/.test(nx[2]) !== items[0].ord || nc !== (items[0].chk !== null))) break; i++; continue; }
          if (/^\s+\S/.test(L[i]) && items.length && !startsBlock(L[i], L, i)) { items[items.length - 1].text += ' ' + L[i].trim(); i++; continue; }
          break;
        }
        out.push(renderList(items)); continue;
      }
      var para = [ln]; i++;
      while (i < L.length && L[i].trim() && !startsBlock(L[i], L, i)) { para.push(L[i]); i++; }
      out.push('<p>' + para.map(function (x) { return inl(x.trim()); }).join('<br>') + '</p>');
    }
    return out.join('');
  }
  function looksMd(t) {
    t = String(t); var s = 0;
    if (/^#{1,6}\s+\S/m.test(t)) s += 2;
    if (/^\s*\|.*\|\s*\n\s*\|?\s*:?-{2,}/m.test(t)) s += 2;
    if (/^```/m.test(t)) s += 2;
    if ((t.match(/\*\*[^*\n]+\*\*/g) || []).length >= 2) s += 1;
    if ((t.match(/^\s*([-*+]|\d+[.)])\s+\S/gm) || []).length >= 2) s += 1;
    if (/^>\s+\S/m.test(t)) s += 1;
    if (/^\s*[-*_]{3,}\s*$/m.test(t)) s += 1;
    return s >= 2;
  }
  /* a pasted block counts as structured text when it has Markdown marks, or is mostly a list */
  function pasteMd(t) {
    if (looksMd(t)) return true;
    var L = String(t).split('\n').filter(function (x) { return x.trim(); });
    return L.length >= 2 && L.filter(function (x) { return /^\s*([-*+]|\d+[.)])\s+\S/.test(x); }).length >= Math.ceil(L.length * 0.6);
  }
  function plainToHtml(t) {
    t = String(t).replace(/\r\n?/g, '\n').replace(/^[ \t]*[\u2022\u25CF\u25AA]\s+/gm, '- '); if (pasteMd(t)) return md2html(t);
    return t.split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return '<p>' + inl(l.trim()) + '</p>'; }).join('');
  }

  /* ================= html -> markdown ================= */
  function inlineMd(n) {
    var s = '';
    for (var c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { s += c.nodeValue; continue; } if (c.nodeType !== 1) continue;
      var t = c.tagName.toLowerCase(), v;
      if (t === 'br') { s += '  \n'; continue; }
      if (t === 'ul' || t === 'ol' || t === 'table' || t === 'blockquote' || t === 'pre') continue;
      v = inlineMd(c);
      if (!v.trim()) { s += v; continue; }
      if (t === 'strong') s += '**' + v.trim() + '**'; else if (t === 'em') s += '*' + v.trim() + '*'; else if (t === 's') s += '~~' + v.trim() + '~~';
      else if (t === 'mark') s += '==' + v.trim() + '=='; else if (t === 'code') s += '`' + v.trim() + '`';
      else if (t === 'a') s += '[' + v.trim() + '](' + (c.getAttribute('href') || '') + ')'; else s += v;
    }
    return s;
  }
  function listMd(el, depth, out) {
    var ord = el.tagName === 'OL', chk = el.classList.contains('todo'), n = 0;
    Array.prototype.forEach.call(el.children, function (li) {
      if (li.tagName !== 'LI') return; n++;
      var pre = new Array(depth + 1).join('   '), mark = ord ? n + '. ' : '- ';
      if (chk) mark += li.getAttribute('data-done') === '1' ? '[x] ' : '[ ] ';
      var tmp = li.cloneNode(true); Array.prototype.slice.call(tmp.querySelectorAll('ul,ol')).forEach(function (x) { x.remove(); });
      out.push(pre + mark + inlineMd(tmp).replace(/\n+/g, ' ').trim());
      Array.prototype.forEach.call(li.children, function (k) { if (k.tagName === 'UL' || k.tagName === 'OL') listMd(k, depth + 1, out); });
    });
  }
  function html2md(root) {
    var out = [];
    Array.prototype.forEach.call(root.children, function (e) {
      var t = e.tagName.toLowerCase();
      if (/^h[1-3]$/.test(t)) out.push(new Array(+t[1] + 1).join('#') + ' ' + inlineMd(e).trim());
      else if (t === 'p') { var v = inlineMd(e).replace(/ +\n/g, '\n').trim(); if (v) out.push(v); }
      else if (t === 'blockquote') out.push(html2md(e).split('\n').map(function (l) { return '> ' + l; }).join('\n'));
      else if (t === 'pre') out.push('```\n' + e.textContent + '\n```');
      else if (t === 'hr') out.push('---');
      else if (t === 'ul' || t === 'ol') { var L = []; listMd(e, 0, L); out.push(L.join('\n')); }
      else if (t === 'table') {
        var rows = Array.prototype.map.call(e.querySelectorAll('tr'), function (r) { return Array.prototype.map.call(r.children, function (c) { return inlineMd(c).replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim(); }); });
        if (rows.length) { var w = Math.max.apply(null, rows.map(function (r) { return r.length; })); rows = rows.map(function (r) { while (r.length < w) r.push(''); return '| ' + r.join(' | ') + ' |'; }); rows.splice(1, 0, '|' + new Array(w + 1).join(' --- |')); out.push(rows.join('\n')); }
      }
    });
    return out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function stripFence(t) { t = String(t || '').trim(); var m = /^```(?:markdown|md|html)?\s*\n([\s\S]*?)\n```$/.exec(t); return m ? m[1].trim() : t; }

  /* ================= data helpers ================= */
  var TXT = {};
  function plain(p) {
    var c = TXT[p.id]; if (c && c.u === p.upd && c.l === (p.html || '').length) return c.t;
    var t = ''; try { var d = new DOMParser().parseFromString('<!doctype html><body>' + String(p.html || '').replace(/<\/(p|h[1-6]|li|td|th|tr|blockquote|pre|div)>|<br\s*\/?>/gi, ' '), 'text/html'); t = (d.body.textContent || '').replace(/\s+/g, ' ').trim(); } catch (e) { /* ignore */ }
    TXT[p.id] = { u: p.upd, l: (p.html || '').length, t: t }; return t;
  }
  function words(t) { t = String(t || '').trim(); return t ? t.split(/\s+/).length : 0; }
  function normTopic(t) { return String(t || '').replace(/[#\s]+/g, ' ').trim().slice(0, 40); }
  function topicKey(t) { return t.toLowerCase(); }
  function allTopics() {
    var map = {};
    pages().forEach(function (p) { (p.topics || []).forEach(function (t) { var k = topicKey(t); if (!map[k]) map[k] = { name: t, n: 0 }; map[k].n++; }); });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); });
  }
  function hasTopic(p, t) { return (p.topics || []).some(function (x) { return topicKey(x) === topicKey(t); }); }
  function addTopic(p, t) { t = normTopic(t); if (!t || hasTopic(p, t) || (p.topics || []).length >= 8) return false; p.topics = (p.topics || []).concat([t]); return true; }
  function byId(id) { return U.byId(pages(), id); }
  function fmtDate(ms) { try { return OS.i18n.date ? OS.i18n.date(new Date(ms), { day: 'numeric', month: 'short' }) : new Date(ms).toLocaleDateString(OS.i18n.lang); } catch (e) { return ''; } }
  function title(p) { return p.title || _t('pg.untitled'); }
  function newPage(init) {
    if (OS.pro && !OS.pro.gate('page')) return null;
    var p = { id: U.uid(), title: '', icon: '', html: '', topics: topic && pro() ? [topic] : [], pin: false, at: Date.now(), upd: Date.now() };
    if (init) Object.keys(init).forEach(function (k) { p[k] = init[k]; });
    pages().unshift(p); OS.save(); return p;
  }

  /* ================= local safety net: version history and recently deleted (this device only, not synced) ================= */
  var HK = 'ya-pg-hist', TK = 'ya-pg-trash', TPLS = [['meeting', '📝'], ['week', '🗓'], ['journal', '📔'], ['study', '🎓'], ['brief', '🧭'], ['article', '✍️']];
  function lj(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function sj(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function histOf(id) { return (lj(HK, {})[id] || []); }
  function trimHist(H) {
    var live = {}; pages().forEach(function (x) { live[x.id] = 1; });
    Object.keys(H).forEach(function (k) { if (!live[k]) delete H[k]; });
    var n = 8; while (JSON.stringify(H).length > 1200000 && n > 1) { n--; Object.keys(H).forEach(function (k) { H[k] = H[k].slice(0, n); }); }
  }
  /* keep the text as it was before this edit, at most once every 10 minutes (or when forced) */
  function snap(id, html, force) {
    if (!html || html.length < 40) return;
    var H = lj(HK, {}), a = H[id] || [], last = a[0];
    if (last && last.h === html) return;
    if (!force && last && Date.now() - last.at < 600000) return;
    a.unshift({ at: Date.now(), h: html }); H[id] = a.slice(0, 8); trimHist(H); sj(HK, H);
  }
  function trashList() { var t = lj(TK, []), cut = Date.now() - 30 * 864e5; return t.filter(function (x) { return x.at > cut; }); }
  function toTrash(p) {
    var t = trashList(); t.unshift({ at: Date.now(), p: p });
    while (t.length > 1 && JSON.stringify(t).length > 1500000) t.pop();
    t = t.slice(0, 20); sj(TK, t);
  }
  function plainOf(html) { var d = doc.createElement('div'); d.innerHTML = clean(html || '', true); return (d.textContent || '').replace(/\s+/g, ' ').trim(); }
  function stamp(ms) { try { return OS.i18n.date(new Date(ms), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return new Date(ms).toLocaleString(); } }

  function tplHtml(id) { return clean(md2html(_t('pg.tpl.' + id + '.b')).replace(/<li><\/li>/g, '<li><br></li>'), true); }
  function tplDialog() {
    var grid = h('div', { class: 'pg-tpl' }), dlg, isPro = !OS.pro || OS.pro.is();
    function pick(init) { var p = newPage(init); if (p) { if (dlg) dlg.close(); OS.go('pages/' + p.id); } }
    grid.append(h('button', { type: 'button', class: 'pg-tpl-b', onclick: function () { pick(); } }, h('span', { 'aria-hidden': 'true', text: '＋' }), h('b', { text: _t('pg.blank') })));
    TPLS.forEach(function (t) { grid.append(h('button', { type: 'button', class: 'pg-tpl-b' + (isPro ? '' : ' lock'), onclick: function () { if (!isPro) { if (dlg) dlg.close(); OS.pro.gate('tpl'); return; } pick({ title: _t('pg.tpl.' + t[0] + '.n'), icon: t[1], html: tplHtml(t[0]) }); } }, h('span', { 'aria-hidden': 'true', text: t[1] }), h('b', { text: _t('pg.tpl.' + t[0] + '.n') }), isPro ? null : h('span', { class: 'pro-b', text: 'PRO' }))); });
    dlg = U.modal(_t('pg.tplTitle'), grid, [], { wide: false });
  }
  function trashDialog() {
    var box = h('div', { class: 'pg-trash' }), dlg;
    function paint() {
      box.innerHTML = ''; var t = trashList();
      box.append(h('p', { class: 'muted', text: _t('pg.trashNote') }));
      if (!t.length) return;
      t.forEach(function (x) {
        box.append(h('div', { class: 'pg-trow' }, h('div', null, h('b', { text: (x.p.icon ? x.p.icon + ' ' : '') + (x.p.title || _t('pg.untitled')) }), h('small', { class: 'muted', text: stamp(x.at) })),
          h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: function () {
            if (OS.pro && !OS.pro.gate('page')) return;
            var all = trashList().filter(function (y) { return y.p.id !== x.p.id; }); sj(TK, all);
            var p = x.p; p.upd = Date.now(); pages().unshift(p); OS.save(); if (dlg) dlg.close(); OS.go('pages/' + p.id);
          } }, _t('pg.restore')), h('button', { type: 'button', class: 'btn', onclick: function () { sj(TK, trashList().filter(function (y) { return y.p.id !== x.p.id; })); paint(); } }, _t('pg.forever')))));
      });
    }
    paint(); dlg = U.modal(_t('pg.trash'), box, [], { wide: false });
  }
  function btn(label, fn, cls, extra) { return h('button', Object.assign({ type: 'button', class: 'btn ' + (cls || ''), onclick: fn }, extra || {}), label); }
  function copyText(t) {
    function fb() { var ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = t; doc.body.append(ta); ta.select(); try { doc.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); U.toast(_t('pg.copied')); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { U.toast(_t('pg.copied')); }, fb); else fb();
  }
  function safeName(t) { return String(t || 'page').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) || 'page'; }
  function flush() { if (pending) { var f = pending; pending = null; f(); } }

  /* ================= list view ================= */
  function listView(root) {
    var all = pages(), isPro = pro();
    var free = OS.pro ? OS.pro.config.free.pages : 999;
    var actions = [btn('+ ' + _t('pg.new'), function () { var p = newPage(); if (p) OS.go('pages/' + p.id); }, 'primary'), btn('▤ ' + _t('pg.fromTpl'), tplDialog)];
    if (trashList().length) actions.push(btn('🗑 ' + _t('pg.trash'), trashDialog));
    root.append(OS.ui.head(_t('nav.pages'), _t('pg.sub'), actions));
    var wrap = h('div', { class: 'pg-wrap' }), rail = h('aside', { class: 'pg-rail', 'aria-label': _t('pg.topics') }), main = h('div', { class: 'pg-main' });
    /* rail */
    var tps = allTopics();
    function railItem(label, n, key, extra) {
      var on = topic === key && isPro;
      return h('button', { type: 'button', class: 'pg-rt' + (on ? ' on' : '') + (!isPro && key ? ' lock' : ''), onclick: function () { if (key && !isPro) { OS.pro.gate('topics'); return; } topic = key; again(); } },
        h('span', { class: 'pg-rl', text: label }), extra || null, h('small', { text: N(n) }));
    }
    rail.append(h('div', { class: 'pg-rh' }, h('b', { text: _t('pg.topics') }), isPro ? null : OS.pro.badge()));
    rail.append(railItem(_t('pg.all'), all.length, ''));
    tps.forEach(function (t) { rail.append(railItem('# ' + t.name, t.n, t.name)); });
    var untagged = all.filter(function (p) { return !(p.topics || []).length; }).length;
    if (tps.length && untagged) rail.append(railItem(_t('pg.untagged'), untagged, '\u0000'));
    if (!tps.length) rail.append(h('p', { class: 'muted pg-hint', text: _t('pg.topicHint') }));
    if (!isPro && OS.pro) rail.append(h('p', { class: 'muted pg-hint', text: _t('pg.topicPro') }));
    /* toolbar */
    var qi = h('input', { type: 'search', class: 'pg-q', dir: 'auto', value: q, placeholder: _t('pg.search'), 'aria-label': _t('pg.search') });
    var ss = h('select', { class: 'pg-sort', 'aria-label': _t('pg.sort') }); [['recent', _t('pg.s.recent')], ['created', _t('pg.s.created')], ['title', _t('pg.s.title')]].forEach(function (o) { ss.append(h('option', { value: o[0], text: o[1], selected: sort === o[0] })); });
    ss.addEventListener('change', function () { sort = ss.value; drawList(); });
    var bar = h('div', { class: 'pg-bar' }, qi, ss);
    if (!isPro && OS.pro) bar.append(h('span', { class: 'tag', text: _t('pg.usePages', { n: N(all.length), max: N(free) }) }));
    var listBox = h('div', { class: 'pg-list' });
    function filtered() {
      var needle = q.trim().toLowerCase(), r = all.filter(function (p) {
        if (topic && isPro) { if (topic === '\u0000') { if ((p.topics || []).length) return false; } else if (!hasTopic(p, topic)) return false; }
        if (!needle) return true;
        return (p.title || '').toLowerCase().indexOf(needle) > -1 || plain(p).toLowerCase().indexOf(needle) > -1 || (p.topics || []).some(function (t) { return t.toLowerCase().indexOf(needle) > -1; });
      });
      r.sort(function (a, b) {
        if (!!a.pin !== !!b.pin) return a.pin ? -1 : 1;
        if (sort === 'title') return title(a).localeCompare(title(b), OS.i18n.lang);
        if (sort === 'created') return b.at - a.at; return (b.upd || b.at) - (a.upd || a.at);
      });
      return r;
    }
    function snippet(p, needle) {
      var t = plain(p); if (!t) return '';
      if (needle) { var i = t.toLowerCase().indexOf(needle); if (i > 60) return '… ' + t.slice(i - 50, i + 120); }
      return t.slice(0, 150);
    }
    function drawList() {
      listBox.textContent = ''; var r = filtered(), needle = q.trim().toLowerCase();
      if (!r.length) {
        listBox.append(h('div', { class: 'empty pg-empty' }, h('p', { text: all.length ? _t('pg.noMatch') : _t('pg.empty') }), all.length ? null : h('div', { class: 'row' }, btn('+ ' + _t('pg.new'), function () { var p = newPage(); if (p) OS.go('pages/' + p.id); }, 'primary'), btn('▤ ' + _t('pg.fromTpl'), tplDialog))));
        return;
      }
      r.forEach(function (p) {
        var chips = h('span', { class: 'pg-chips' }); (p.topics || []).forEach(function (t) { chips.append(h('span', { class: 'pg-chip', text: '# ' + t })); });
        var pinb = h('button', { type: 'button', class: 'pg-pin' + (p.pin ? ' on' : ''), 'aria-label': _t('pg.pin'), 'aria-pressed': p.pin ? 'true' : 'false', onclick: function (e) { e.stopPropagation(); p.pin = !p.pin; OS.save(); drawList(); } }, '★');
        var card = h('a', { class: 'pg-card', href: '#pages/' + p.id },
          h('span', { class: 'pg-ci' + (p.icon ? '' : ' none'), text: p.icon || '¶' }),
          h('span', { class: 'pg-cb' }, h('b', { class: 'pg-ct', dir: 'auto', text: title(p) }), h('span', { class: 'pg-cx', dir: 'auto', text: snippet(p, needle) }), chips,
            h('small', { class: 'muted', text: fmtDate(p.upd || p.at) + ' · ' + _t('pg.words', { n: N(words(plain(p))) }) })), pinb);
        listBox.append(card);
      });
    }
    qi.addEventListener('input', function () { q = qi.value; drawList(); });
    main.append(bar, listBox); wrap.append(rail, main); root.append(wrap); drawList();
  }
  function again() { OS.render(); }

  /* ================= editor ================= */
  var ICONS = {
    l: 'M4 6h16M4 10h10M4 14h16M4 18h10', c: 'M4 6h16M7 10h10M4 14h16M7 18h10', r: 'M4 6h16M10 10h10M4 14h16M10 18h10', j: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14M15 5v14'
  };
  function ico(k) { return U.svg('svg', { viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, U.svg('path', { d: ICONS[k] })); }
  var PALETTE = ['#1f2933', '#6b7280', '#c0392b', '#e67e22', '#d4a017', '#2e9e6b', '#0e8c8c', '#2f6fdf', '#7a4fd0', '#d0488f'];
  var HILITE = ['rgba(255,214,10,.40)', 'rgba(255,149,0,.36)', 'rgba(255,69,58,.30)', 'rgba(48,209,88,.34)', 'rgba(10,189,227,.34)', 'rgba(124,92,255,.30)', 'rgba(255,105,180,.32)'];
  var SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];

  function editorView(root, p) {
    flush();
    var ed, saved = null, timer = null, state = h('span', { class: 'pg-state', 'aria-live': 'polite', text: _t('pg.saved') }), stats = h('span', { class: 'pg-stats muted' });
    var pxPending = 0, lastBefore = null;
    var tools = h('div', { class: 'pg-tools', role: 'toolbar', 'aria-label': _t('pg.toolbar') });
    var sheet = h('div', { class: 'pg-sheet' });

    function dirty() { state.textContent = _t('pg.saving'); state.classList.add('busy'); clearTimeout(timer); timer = setTimeout(commit, 500); pending = commit; }
    function commit() {
      clearTimeout(timer); timer = null; if (pending === commit) pending = null;
      if (!ed.isConnected && !ed.dataset.keep) { /* view already gone: still save what we have */ }
      fixFonts();
      var out = clean(ed.innerHTML, true);
      if (out.length > MAXH) { U.toast(_t('pg.tooBig')); state.textContent = _t('pg.tooBigS'); return; }
      if (p.html !== out) snap(p.id, p.html);
      p.html = out; p.upd = Date.now(); OS.save();
      state.textContent = _t('pg.saved'); state.classList.remove('busy'); paintStats();
    }
    function paintStats() { var w = words(ed.textContent || ''); stats.textContent = _t('pg.words', { n: N(w) }) + ' · ' + _t('pg.read', { n: N(Math.max(1, Math.round(w / 200))) }); }
    function onSel() {
      if (!ed.isConnected) { doc.removeEventListener('selectionchange', onSel); return; }
      if (doc.activeElement !== ed) return;
      var s = window.getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) { saved = s.getRangeAt(0).cloneRange(); paintTools(); }
    }
    function restore() { ed.focus(); if (saved) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved); } }
    function cmd(c, v, css) {
      restore(); try { doc.execCommand('styleWithCSS', false, !!css); } catch (e) { /* ignore */ }
      try { doc.execCommand(c, false, v == null ? null : v); } catch (e) { /* ignore */ }
      fixFonts(); dirty(); paintTools();
    }
    function tidy() {
      var s = window.getSelection(), an = s.anchorNode, ao = s.anchorOffset, fn = s.focusNode, fo = s.focusOffset, had = s.rangeCount && an && ed.contains(an), moved = false;
      Array.prototype.slice.call(ed.querySelectorAll('p')).forEach(function (p) {
        if (!p.querySelector(':scope > ul, :scope > ol, :scope > table, :scope > pre, :scope > blockquote, :scope > h1, :scope > h2, :scope > h3, :scope > hr, :scope > p')) return;
        var par = p.parentNode; while (p.firstChild) par.insertBefore(p.firstChild, p); p.remove(); moved = true;
      });
      if (moved && had && ed.contains(an) && ed.contains(fn)) { try { s.setBaseAndExtent(an, ao, fn, fo); saved = s.getRangeAt(0).cloneRange(); } catch (e) { /* ignore */ } }
    }
    function fixFonts() {
      tidy();
      Array.prototype.slice.call(ed.querySelectorAll('font')).forEach(function (f) {
        var sp = mk('span'); if (f.getAttribute('size') && pxPending) sp.style.fontSize = pxPending + 'px';
        if (sp.style.fontSize) Array.prototype.slice.call(f.querySelectorAll('[style*="font-size"]')).forEach(function (x) { x.style.fontSize = ''; });
        while (f.firstChild) sp.appendChild(f.firstChild); f.replaceWith(sp);
      });
    }
    function styleSel(prop, val) {
      restore(); var s = window.getSelection(); if (!s.rangeCount) return; var r = s.getRangeAt(0); if (r.collapsed || !ed.contains(r.commonAncestorContainer)) return;
      var sc = r.startContainer, so = r.startOffset, ec = r.endContainer, eo = r.endOffset;
      if (ec.nodeType === 3 && eo < ec.nodeValue.length) ec.splitText(eo);
      if (sc.nodeType === 3 && so > 0) { var tail = sc.splitText(so); if (sc === ec) ec = tail; sc = tail; }
      var nr = doc.createRange();
      if (sc.nodeType === 3) nr.setStartBefore(sc); else nr.setStart(sc, so);
      if (ec.nodeType === 3) nr.setEndAfter(ec); else nr.setEnd(ec, eo);
      var root = nr.commonAncestorContainer.nodeType === 3 ? nr.commonAncestorContainer.parentNode : nr.commonAncestorContainer, nodes = [];
      var tw = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      while (tw.nextNode()) { var n = tw.currentNode; if (n.nodeValue && nr.intersectsNode(n) && ed.contains(n) && !n.parentElement.closest('pre')) nodes.push(n); }
      var first = null, last = null;
      nodes.forEach(function (n) {
        var par = n.parentNode, sp;
        if (par.tagName === 'SPAN' && par.childNodes.length === 1) sp = par; else { sp = mk('span'); par.replaceChild(sp, n); sp.appendChild(n); }
        sp.style[prop] = val; first = first || sp; last = sp;
      });
      if (first) { var r2 = doc.createRange(); r2.setStartBefore(first); r2.setEndAfter(last); s.removeAllRanges(); s.addRange(r2); saved = r2.cloneRange(); }
      dirty(); paintTools();
    }
    function setSize(px) { styleSel('fontSize', px + 'px'); }
    function blocksIn() {
      var s = window.getSelection(); if (!s.rangeCount) return []; var r = s.getRangeAt(0);
      var c = Array.prototype.slice.call(ed.querySelectorAll('p,h1,h2,h3,li,pre,td,th,blockquote'));
      return c.filter(function (el) { try { return r.intersectsNode(el); } catch (e) { return false; } }).filter(function (el) { return !el.querySelector('p,h1,h2,h3,li,pre,td,th,blockquote'); });
    }
    function setDir(d) {
      restore(); var bl = blocksIn(); if (!bl.length) return;
      var all = bl.every(function (b) { return b.getAttribute('dir') === d; });
      bl.forEach(function (b) { if (all) b.removeAttribute('dir'); else b.setAttribute('dir', d); }); dirty(); paintTools();
    }
    function inTag(sel) { var s = window.getSelection(); if (!s.anchorNode) return null; var n = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement; var e = n && n.closest(sel); return e && ed.contains(e) ? e : null; }
    function toggleChk() {
      restore(); var ul = inTag('ul.todo');
      if (ul) { ul.classList.remove('todo'); Array.prototype.forEach.call(ul.children, function (li) { li.removeAttribute('data-done'); }); dirty(); paintTools(); return; }
      var any = inTag('ul'); if (!any) doc.execCommand('insertUnorderedList', false, null);
      var u2 = inTag('ul'); if (u2) u2.classList.add('todo'); dirty(); paintTools();
    }
    /* pasting a block of another kind at the end of a list item must not be swallowed by that list */
    function leaveList(html) {
      var s = window.getSelection(); if (!s.rangeCount || !s.isCollapsed) return;
      var m = /^<(ul|ol|h[1-6]|table|pre|blockquote|hr)\b/i.exec(html);
      var n = s.anchorNode; n = n && n.nodeType === 1 ? n : n && n.parentElement;
      if (n === ed) { var pv = ed.childNodes[s.anchorOffset - 1]; if (pv && /^(UL|OL)$/.test(pv.tagName) && (!m || m[1].toLowerCase() !== pv.tagName.toLowerCase())) { var q = mk('p'); q.innerHTML = '<br>'; pv.after(q); var r3 = doc.createRange(); r3.setStart(q, 0); r3.collapse(true); s.removeAllRanges(); s.addRange(r3); saved = r3.cloneRange(); } return; }
      if (!m) return;
      var li = n && n.closest ? n.closest('li') : null;
      if (!li || !ed.contains(li) || li.nextElementSibling) return;
      var list = li.parentElement; if (!list || m[1].toLowerCase() === list.tagName.toLowerCase()) return;
      var r = s.getRangeAt(0), tail = doc.createRange(); tail.selectNodeContents(li); tail.setStart(r.endContainer, r.endOffset); if (tail.toString().trim()) return;
      var outer = list; while (outer.parentElement && outer.parentElement !== ed) outer = outer.parentElement;
      var np = mk('p'); np.innerHTML = '<br>'; outer.after(np);
      var r2 = doc.createRange(); r2.setStart(np, 0); r2.collapse(true); s.removeAllRanges(); s.addRange(r2); saved = r2.cloneRange();
    }
    function insertHTML(html) {
      restore(); leaveList(html); var ok = false; try { ok = doc.execCommand('insertHTML', false, html); } catch (e) { ok = false; }
      if (!ok) { ed.insertAdjacentHTML('beforeend', html); }
      fixFonts(); dirty(); paintStats();
    }
    /* ---- tables ---- */
    function cellAt() { return inTag('td,th'); }
    function tableOp(op) {
      var cell = cellAt(); if (!cell) return; var tr = cell.parentElement, tb = tr.closest('table'), idx = Array.prototype.indexOf.call(tr.children, cell);
      var rows = tb.querySelectorAll('tr');
      if (op === 'row+') { var nr = tr.cloneNode(true); Array.prototype.forEach.call(nr.children, function (c) { c.innerHTML = '<br>'; if (c.tagName === 'TH' && tr.parentElement.tagName !== 'THEAD') c.outerHTML = '<td><br></td>'; }); if (tr.parentElement.tagName === 'THEAD') { var bd = tb.querySelector('tbody') || tb.appendChild(mk('tbody')); Array.prototype.forEach.call(nr.querySelectorAll('th'), function (c) { var d = mk('td'); d.innerHTML = '<br>'; c.replaceWith(d); }); bd.insertBefore(nr, bd.firstChild); } else tr.after(nr); }
      else if (op === 'col+') { rows.forEach(function (r) { var ref = r.children[idx]; if (!ref) return; var c = mk(ref.tagName.toLowerCase()); c.innerHTML = '<br>'; ref.after(c); }); }
      else if (op === 'row-') { if (rows.length > 1) tr.remove(); else tb.remove(); }
      else if (op === 'col-') { if (tr.children.length > 1) rows.forEach(function (r) { if (r.children[idx]) r.children[idx].remove(); }); else tb.remove(); }
      else if (op === 'del') tb.remove();
      if (!ed.querySelector('p,h1,h2,h3,ul,ol,table,pre,blockquote')) ed.innerHTML = '<p><br></p>';
      dirty(); paintTools();
    }
    var tblBar = h('div', { class: 'pg-tbl', hidden: true });
    [['row+', '＋ ' + _t('pg.row')], ['col+', '＋ ' + _t('pg.col')], ['row-', '－ ' + _t('pg.row')], ['col-', '－ ' + _t('pg.col')], ['del', '🗑 ' + _t('pg.table')]].forEach(function (o) { tblBar.append(h('button', { type: 'button', class: 'pg-tb', onmousedown: function (e) { e.preventDefault(); }, onclick: function () { tableOp(o[0]); } }, o[1])); });

    /* ---- toolbar ---- */
    var btns = {};
    function tbtn(key, label, aria, fn, html) {
      var b = h('button', { type: 'button', class: 'pg-b ' + (key || ''), 'aria-label': aria, title: aria, onmousedown: function (e) { e.preventDefault(); }, onpointerdown: function (e) { e.preventDefault(); }, onclick: fn }, html || label);
      if (key) btns[key] = b; return b;
    }
    function sep() { return h('span', { class: 'pg-sp', 'aria-hidden': 'true' }); }
    var popClose = null, popAnchor = null;
    function popup(anchor, content) {
      if (popClose) { var same = popAnchor === anchor; popClose(); if (same) return; }
      var box = content.classList && content.classList.contains('pg-menu') ? content : h('div', { class: 'pg-pop' }, content);
      doc.body.append(box);
      var ar = anchor.getBoundingClientRect(), vw = window.innerWidth, bw = box.offsetWidth, bh = box.offsetHeight;
      if (vw <= 860 && box.classList.contains('pg-menu')) { box.classList.add('sheet'); }
      else {
        var left = doc.documentElement.dir === 'rtl' ? ar.right - bw : ar.left; box.style.left = Math.max(8, Math.min(left, vw - bw - 8)) + 'px';
        var top = ar.bottom + 6; if (top + bh > window.innerHeight - 8 && ar.top - bh - 6 > 8) top = ar.top - bh - 6; box.style.top = top + 'px';
      }
      function off(e) { if (!box.contains(e.target) && !anchor.contains(e.target)) close(); }
      function close() { box.remove(); doc.removeEventListener('mousedown', off, true); doc.removeEventListener('touchstart', off, true); window.removeEventListener('scroll', close, true); popClose = null; popAnchor = null; }
      setTimeout(function () { doc.addEventListener('mousedown', off, true); doc.addEventListener('touchstart', off, true); window.addEventListener('scroll', close, true); }, 0); popClose = close; popAnchor = anchor; return close;
    }
    function swatches(list, apply, none) {
      var g = h('div', { class: 'pg-sw' });
      list.forEach(function (c) { g.append(h('button', { type: 'button', class: 'pg-swc', style: { background: c }, 'aria-label': c, onmousedown: function (e) { e.preventDefault(); }, onclick: function () { apply(c); if (popClose) popClose(); } })); });
      g.append(h('button', { type: 'button', class: 'pg-swc none', 'aria-label': none, title: none, onmousedown: function (e) { e.preventDefault(); }, onclick: function () { apply(null); if (popClose) popClose(); } }, '∅'));
      return g;
    }
    var blockSel = h('select', { class: 'pg-sel', 'aria-label': _t('pg.style') });
    [['p', _t('pg.b.p')], ['h1', _t('pg.b.h1')], ['h2', _t('pg.b.h2')], ['h3', _t('pg.b.h3')], ['blockquote', _t('pg.b.q')], ['pre', _t('pg.b.code')]].forEach(function (o) { blockSel.append(h('option', { value: o[0], text: o[1] })); });
    blockSel.addEventListener('change', function () { cmd('formatBlock', '<' + blockSel.value + '>', false); });
    var fontSel = h('select', { class: 'pg-sel', 'aria-label': _t('pg.font') }); fontSel.append(h('option', { value: '', text: _t('pg.font') }));
    FONTS.forEach(function (f) { fontSel.append(h('option', { value: f[1], text: _t(f[2]) })); });
    fontSel.addEventListener('change', function () { if (fontSel.value) cmd('fontName', fontSel.value, true); fontSel.value = ''; });
    var sizeSel = h('select', { class: 'pg-sel narrow', 'aria-label': _t('pg.size') }); sizeSel.append(h('option', { value: '', text: _t('pg.size') }));
    SIZES.forEach(function (s) { sizeSel.append(h('option', { value: s, text: N(s) })); });
    sizeSel.addEventListener('change', function () { if (sizeSel.value) setSize(+sizeSel.value); sizeSel.value = ''; });

    function colorBtn(key, label, glyph, list, cmdName, none, bg) {
      var b = tbtn(key, '', label, function () {
        popup(b, swatches(list, function (c) {
          if (cmdName === 'hiliteColor') styleSel('backgroundColor', c || 'transparent'); else styleSel('color', c || 'inherit');
        }, none));
      }, glyph); b.classList.add(bg ? 'hl' : 'fc'); return b;
    }
    tools.append(
      tbtn('undo', '↶', _t('pg.undo'), function () { cmd('undo'); }), tbtn('redo', '↷', _t('pg.redo'), function () { cmd('redo'); }), sep(),
      blockSel, fontSel, sizeSel, sep(),
      tbtn('bold', 'B', _t('pg.bold'), function () { cmd('bold'); }), tbtn('italic', 'I', _t('pg.italic'), function () { cmd('italic'); }), tbtn('underline', 'U', _t('pg.underline'), function () { cmd('underline'); }), tbtn('strike', 'S', _t('pg.strike'), function () { cmd('strikeThrough'); }),
      colorBtn('color', _t('pg.color'), 'A', PALETTE, 'foreColor', _t('pg.noColor'), false), colorBtn('hilite', _t('pg.hilite'), '▰', HILITE, 'hiliteColor', _t('pg.noColor'), true),
      tbtn('clear', '', _t('pg.clear'), function () { cmd('removeFormat'); }, 'Tx'), sep(),
      tbtn('left', '', _t('pg.alignL'), function () { cmd('justifyLeft', null, true); }, ico('l')), tbtn('center', '', _t('pg.alignC'), function () { cmd('justifyCenter', null, true); }, ico('c')), tbtn('right', '', _t('pg.alignR'), function () { cmd('justifyRight', null, true); }, ico('r')), tbtn('full', '', _t('pg.alignJ'), function () { cmd('justifyFull', null, true); }, ico('j')),
      tbtn('rtl', 'RTL', _t('pg.rtl'), function () { setDir('rtl'); }), tbtn('ltr', 'LTR', _t('pg.ltr'), function () { setDir('ltr'); }), sep(),
      tbtn('ul', '•', _t('pg.ul'), function () { cmd('insertUnorderedList'); }), tbtn('ol', '1.', _t('pg.ol'), function () { cmd('insertOrderedList'); }), tbtn('todo', '☑', _t('pg.chk'), toggleChk),
      tbtn('out', '⇤', _t('pg.outdent'), function () { if (inTag('li')) cmd('outdent'); }), tbtn('in', '⇥', _t('pg.indent'), function () { if (inTag('li')) cmd('indent'); }), sep(),
      tbtn('link', '', _t('pg.link'), linkDlg, ico('link')), tbtn('tbl', '', _t('pg.table'), tableDlg, ico('table')), tbtn('hr', '―', _t('pg.hr'), function () { insertHTML('<hr><p><br></p>'); }), tbtn('emoji', '☺', _t('pg.emoji'), function () { restore(); OS.emojiPicker(function (e) { insertHTML(esc(e)); }); })
    );
    function paintTools() {
      var q1 = function (c) { try { return doc.queryCommandState(c); } catch (e) { return false; } };
      [['bold', 'bold'], ['italic', 'italic'], ['underline', 'underline'], ['strike', 'strikeThrough'], ['left', 'justifyLeft'], ['center', 'justifyCenter'], ['right', 'justifyRight'], ['full', 'justifyFull']].forEach(function (x) { if (btns[x[0]]) btns[x[0]].classList.toggle('on', q1(x[1])); });
      btns.ul.classList.toggle('on', !!inTag('ul:not(.todo)')); btns.ol.classList.toggle('on', !!inTag('ol')); btns.todo.classList.toggle('on', !!inTag('ul.todo'));
      var bl = blocksIn(); btns.rtl.classList.toggle('on', bl.length > 0 && bl.every(function (b) { return b.getAttribute('dir') === 'rtl'; })); btns.ltr.classList.toggle('on', bl.length > 0 && bl.every(function (b) { return b.getAttribute('dir') === 'ltr'; }));
      var fb = ''; try { fb = String(doc.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, ''); } catch (e) { /* ignore */ }
      blockSel.value = ['h1', 'h2', 'h3', 'blockquote', 'pre'].indexOf(fb) > -1 ? fb : 'p';
      tblBar.hidden = !cellAt();
    }
    function linkDlg() {
      restore(); var sel = window.getSelection(), has = sel.rangeCount && !sel.isCollapsed, keep = saved && saved.cloneRange();
      var url = h('input', { type: 'url', dir: 'ltr', placeholder: 'https://', 'aria-label': _t('pg.link') }), tx = h('input', { type: 'text', dir: 'auto', placeholder: _t('pg.linkText') });
      var body = h('div', { class: 'pg-dlg' }, h('label', null, h('span', { text: 'URL' }), url), has ? null : h('label', null, h('span', { text: _t('pg.linkText') }), tx));
      U.modal(_t('pg.link'), body, [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('pg.insert'), cls: 'primary', fn: function () {
        var u = url.value.trim(); if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
        if (!/^(https?:\/\/|mailto:)/i.test(u)) { U.toast(_t('pg.badUrl')); return false; }
        saved = keep; if (has) cmd('createLink', u, false); else insertHTML('<a href="' + esc(u) + '">' + esc(tx.value.trim() || u) + '</a>&nbsp;'); return true;
      } }]);
    }
    function tableDlg() {
      restore(); var keep = saved && saved.cloneRange();
      var r = h('input', { type: 'number', min: '1', max: '20', value: '3', inputmode: 'numeric' }), c = h('input', { type: 'number', min: '1', max: '10', value: '3', inputmode: 'numeric' }), hd = h('input', { type: 'checkbox', checked: true });
      var body = h('div', { class: 'pg-dlg' }, h('label', null, h('span', { text: _t('pg.rows') }), r), h('label', null, h('span', { text: _t('pg.cols') }), c), h('label', { class: 'pg-chk' }, hd, h('span', { text: _t('pg.header') })));
      U.modal(_t('pg.table'), body, [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('pg.insert'), cls: 'primary', fn: function () {
        var nr = Math.max(1, Math.min(20, +r.value || 3)), nc = Math.max(1, Math.min(10, +c.value || 3)), t = '<table>';
        for (var i = 0; i < nr; i++) { t += '<tr>'; for (var j = 0; j < nc; j++) t += (hd.checked && i === 0 ? '<th>' : '<td>') + '<br>' + (hd.checked && i === 0 ? '</th>' : '</td>'); t += '</tr>'; }
        saved = keep; insertHTML(t + '</table><p><br></p>'); return true;
      } }]);
    }

    /* ---- header: icon, title, topics, actions ---- */
    var iconB = h('button', { type: 'button', class: 'pg-icon' + (p.icon ? '' : ' none'), 'aria-label': _t('pp.icon'), onclick: function () { OS.emojiPicker(function (e) { p.icon = e; OS.save(); iconB.textContent = e || '¶'; iconB.classList.toggle('none', !e); }, { clearable: true }); } }, p.icon || '¶');
    var ti = h('input', { type: 'text', class: 'pg-title', dir: 'auto', value: p.title, placeholder: _t('pg.titlePh'), 'aria-label': _t('pg.titlePh'), maxlength: '200' });
    ti.addEventListener('input', function () { p.title = ti.value.slice(0, 200); dirty(); });
    ti.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ed.focus(); } });
    var chipsBox = h('div', { class: 'pg-tp' });
    function paintChips() {
      chipsBox.textContent = '';
      (p.topics || []).forEach(function (t) { chipsBox.append(h('span', { class: 'pg-chip' }, '# ' + t, h('button', { type: 'button', 'aria-label': _t('pg.removeTopic', { t: t }), onclick: function () { p.topics = p.topics.filter(function (x) { return x !== t; }); OS.save(); paintChips(); } }, '×'))); });
      var dl = h('datalist', { id: 'pg-dl' }); allTopics().forEach(function (t) { if (!hasTopic(p, t.name)) dl.append(h('option', { value: t.name })); });
      var inp = h('input', { type: 'text', class: 'pg-tin', dir: 'auto', list: 'pg-dl', placeholder: (p.topics || []).length ? '+' : _t('pg.addTopic'), 'aria-label': _t('pg.addTopic'), maxlength: '40' });
      function take() { var v = inp.value.replace(/,/g, ' '); if (v.trim()) { if (addTopic(p, v)) { OS.save(); paintChips(); var n = chipsBox.querySelector('.pg-tin'); if (n) n.focus(); } else inp.value = ''; } }
      inp.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ',' || e.key === '،') && !e.isComposing) { e.preventDefault(); take(); } else if (e.key === 'Backspace' && !inp.value && p.topics.length) { p.topics.pop(); OS.save(); paintChips(); } });
      inp.addEventListener('change', take); inp.addEventListener('blur', take);
      chipsBox.append(dl, inp);
    }
    paintChips();

    var menuHost = h('div', { class: 'pg-act' });
    function menu(anchorLabel, glyph, items) {
      var holder = h('span', { class: 'pg-mh' }), b = h('button', { type: 'button', class: 'btn', 'aria-haspopup': 'true', onclick: function () {
        var list = h('div', { class: 'pg-menu', role: 'menu' });
        items.forEach(function (it) {
          if (it === '-') { list.append(h('hr')); return; }
          if (it.show && !it.show()) return;
          list.append(h('button', { type: 'button', role: 'menuitem', class: 'pg-mi', onclick: function () { if (popClose) popClose(); it.fn(); } }, h('span', { text: it.label }), it.pro && !pro() ? OS.pro.badge() : null));
        });
        popup(b, list);
      } }, glyph + ' ' + anchorLabel);
      holder.append(b); return holder;
    }
    var aiItems = [
      { label: '✦ ' + _t('pg.ai.format'), pro: true, fn: function () { aiRun('format'); } },
      { label: _t('pg.ai.improve'), fn: function () { aiRun('improve'); } },
      { label: _t('pg.ai.summary'), fn: function () { aiRun('summary'); } },
      { label: _t('pg.ai.expand'), pro: true, fn: function () { aiRun('expand'); } },
      { label: _t('pg.ai.translate'), fn: translateDlg },
      { label: _t('pg.ai.tasks'), pro: true, fn: function () { aiRun('tasks'); } },
      { label: _t('pg.ai.topics'), pro: true, fn: function () { aiRun('topics'); } },
      { label: _t('pg.ai.mind'), pro: true, fn: function () { if (!OS.pro.gate('mind')) return; var t = html2md(ed); if (!t.trim()) { U.toast(_t('pg.empty2')); return; } OS.mind.open({ text: t }); } },
      '-', { label: '↶ ' + _t('pg.ai.undo'), show: function () { return !!lastBefore; }, fn: function () { if (lastBefore != null) { ed.innerHTML = lastBefore || '<p><br></p>'; lastBefore = null; dirty(); } } }
    ];
    var expItems = [
      { label: _t('pg.ex.copyMd'), fn: function () { copyText(html2md(clean(ed.innerHTML, true) && ed)); } },
      { label: _t('pg.ex.md'), pro: true, fn: function () { if (OS.pro && !OS.pro.gate('export')) return; commit(); U.download(safeName(p.title) + '.md', (p.title ? '# ' + p.title + '\n\n' : '') + html2md(ed) + '\n', 'text/markdown'); } },
      { label: _t('pg.ex.html'), pro: true, fn: function () { if (OS.pro && !OS.pro.gate('export')) return; commit(); U.download(safeName(p.title) + '.html', fullHtml(p), 'text/html'); } },
      { label: _t('pg.ex.print'), pro: true, fn: function () { if (OS.pro && !OS.pro.gate('export')) return; commit(); doc.body.classList.add('pg-printing'); var done = function () { doc.body.classList.remove('pg-printing'); window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done); setTimeout(function () { window.print(); }, 50); } }
    ];
    function histDialog() {
      var box = h('div', { class: 'pg-hist' }), a = histOf(p.id), dlg;
      if (!a.length) box.append(h('p', { class: 'muted', text: _t('pg.histEmpty') }));
      a.forEach(function (v) {
        var pv = h('div', { class: 'pg-hprev', hidden: true }); pv.innerHTML = clean(v.h, false);
        box.append(h('div', { class: 'pg-trow' }, h('div', { class: 'grow' }, h('b', { text: stamp(v.at) }), h('small', { class: 'muted', text: ' · ' + _t('pg.words', { n: N(words(plainOf(v.h))) }) }), pv),
          h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: function () { pv.hidden = !pv.hidden; } }, _t('pg.preview2')), h('button', { type: 'button', class: 'btn primary', onclick: function () {
            snap(p.id, p.html, true); lastBefore = ed.innerHTML; ed.innerHTML = clean(v.h, true); commit(); if (dlg) dlg.close(); U.toast(_t('pg.restored'));
          } }, _t('pg.restore')))));
      });
      dlg = U.modal(_t('pg.hist'), box, [], { wide: true });
    }
    var moreItems = [
      { label: p.pin ? _t('pg.unpin') : _t('pg.pin'), fn: function () { p.pin = !p.pin; OS.save(); U.toast(p.pin ? _t('pg.pinned') : _t('pg.unpinned')); } },
      { label: '🕘 ' + _t('pg.hist'), fn: function () { commit(); histDialog(); } },
      { label: _t('pg.dup'), fn: function () { commit(); var c = newPage({ title: p.title ? p.title + ' (2)' : '', icon: p.icon, html: p.html, topics: (p.topics || []).slice() }); if (c) { OS.go('pages/' + c.id); } } },
      { label: '🗑 ' + _t('pg.delete'), fn: function () { U.confirmBox(_t('pg.confirmDel'), function () { pending = null; clearTimeout(timer); toTrash(p); S().pages = pages().filter(function (x) { return x.id !== p.id; }); OS.save(); OS.go('pages'); U.toast(_t('pg.deletedToast')); }); } }
    ];
    menuHost.append(menu(_t('pg.ai'), '✦', aiItems), menu(_t('pg.export'), '⇩', expItems), menu('', '⋯', moreItems));
    menuHost.firstChild.firstChild.classList.add('pg-ai'); if (!pro()) menuHost.firstChild.firstChild.append(' ', OS.pro.badge());

    var top = h('div', { class: 'pg-top' }, h('a', { class: 'btn ghost pg-back', href: '#pages', 'aria-label': _t('pg.back') }, (doc.documentElement.dir === 'rtl' ? '→ ' : '← ') + _t('nav.pages')), state, menuHost);
    ed = h('div', { class: 'pg-ed', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': _t('pg.body'), spellcheck: 'true', 'data-ph': _t('pg.bodyPh') });
    ed.innerHTML = clean(p.html, true) || '<p><br></p>';
    sheet.append(h('div', { class: 'pg-hd' }, iconB, ti), chipsBox, tools, tblBar, ed, h('div', { class: 'pg-foot' }, stats));
    root.append(top, sheet);
    try { doc.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* ignore */ }
    paintStats();

    /* ---- editor events ---- */
    doc.addEventListener('selectionchange', onSel);
    ed.addEventListener('input', function (e) {
      if (e.inputType === 'insertParagraph') { var li = inTag('ul.todo > li'); if (li && !li.textContent.trim()) li.removeAttribute('data-done'); }
      if (!ed.firstChild || !ed.querySelector('p,h1,h2,h3,ul,ol,table,pre,blockquote,hr')) { ed.innerHTML = '<p><br></p>'; var r = doc.createRange(); r.setStart(ed.firstChild, 0); r.collapse(true); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
      fixFonts(); dirty(); paintStats();
    });
    function grab() { var s = window.getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) { saved = s.getRangeAt(0).cloneRange(); } }
    ['mouseup', 'keyup', 'touchend', 'pointerup'].forEach(function (ev) { ed.addEventListener(ev, function () { grab(); paintTools(); }); });
    ed.addEventListener('blur', function () { grab(); if (timer) commit(); });
    ed.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (mdShortcut()) e.preventDefault(); }
      else if (e.key === 'Tab' && inTag('li')) { e.preventDefault(); cmd(e.shiftKey ? 'outdent' : 'indent'); }
    });
    function mdShortcut() {
      var s = window.getSelection(); if (!s.rangeCount || !s.isCollapsed) return false;
      var r = s.getRangeAt(0), n = r.startContainer; if (n.nodeType !== 3) return false;
      var blk = n.parentElement && n.parentElement.closest('p,h1,h2,h3,li,blockquote'); if (!blk || !ed.contains(blk) || blk.closest('pre,td,th')) return false;
      var rg = doc.createRange(); rg.selectNodeContents(blk); rg.setEnd(r.startContainer, r.startOffset);
      var pre = rg.toString(), MAP = { '#': 'h1', '##': 'h2', '###': 'h3', '>': 'blockquote', '-': 'ul', '*': 'ul', '1.': 'ol', '[]': 'todo', '[ ]': 'todo', '```': 'pre' };
      var kind = MAP[pre]; if (!kind) return false;
      if (blk.tagName === 'LI' && kind !== 'h1' && kind !== 'h2' && kind !== 'h3') return false;
      rg.deleteContents(); if (!blk.firstChild || (blk.childNodes.length === 1 && blk.firstChild.nodeType === 3 && !blk.firstChild.nodeValue)) { blk.innerHTML = '<br>'; }
      var r2 = doc.createRange(); r2.setStart(blk, 0); r2.collapse(true); s.removeAllRanges(); s.addRange(r2); saved = r2.cloneRange();
      if (kind === 'ul') cmd('insertUnorderedList'); else if (kind === 'ol') cmd('insertOrderedList'); else if (kind === 'todo') toggleChk();
      else cmd('formatBlock', '<' + kind + '>');
      return true;
    }
    ed.addEventListener('click', function (e) {
      var li = e.target.closest && e.target.closest('ul.todo > li'); if (!li || e.target !== li && !(e.target.nodeType === 1 && e.target.parentElement === li && false)) { if (!li || e.target !== li) return; }
      var rc = li.getBoundingClientRect(), rtl = getComputedStyle(li).direction === 'rtl', x = rtl ? rc.right - e.clientX : e.clientX - rc.left;
      if (x >= 0 && x < 30) { if (li.getAttribute('data-done') === '1') li.removeAttribute('data-done'); else li.setAttribute('data-done', '1'); dirty(); }
    });
    /* one paste path for everything: AI answers, web pages, notes apps, plain text. No separate "paste from AI" step. */
    function pasteOut(hh, tt) {
      var out = '', tmp = mk('div');
      if (hh && hh.trim()) {
        out = clean(hh, false); tmp.innerHTML = out;
        if (tmp.children.length === 1 && tmp.firstChild.tagName === 'PRE' && pasteMd(tmp.textContent)) out = clean(plainToHtml(tmp.textContent), false);
        else if (tt && !tmp.querySelector('h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,pre,hr') && pasteMd(tt)) out = clean(plainToHtml(tt), false);
        else if (!tmp.textContent.trim() && !tmp.querySelector('table,hr') && tt) out = clean(plainToHtml(tt), false);
      } else out = clean(plainToHtml(tt || ''), false);
      tmp.innerHTML = out;
      /* a single line or paragraph goes into the sentence being typed instead of splitting it */
      if (tmp.children.length === 1 && tmp.firstChild.tagName === 'P') out = tmp.firstChild.innerHTML;
      return out;
    }
    ed.addEventListener('paste', function (e) {
      var cd = e.clipboardData; if (!cd) return;
      var out = pasteOut(cd.getData('text/html'), cd.getData('text/plain'));
      if (!out) return; e.preventDefault(); if (out.length > 600000) { U.toast(_t('pg.tooBig')); return; }
      insertHTML(out);
    });
    /* some phone keyboards insert the clipboard as typed text: treat long multi-line text the same way */
    ed.addEventListener('beforeinput', function (e) {
      if (e.inputType !== 'insertText' || !e.data || e.data.length < 30 || e.data.indexOf('\n') < 0) return;
      var out = pasteOut('', e.data); if (!out) return; e.preventDefault(); insertHTML(out);
    });
    ed.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files; if (f && f.length) e.preventDefault(); });
    window.addEventListener('pagehide', function () { if (timer) commit(); });
    doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden' && timer) commit(); });

    /* ---- AI (Pro) ---- */
    var PROMPTS = {
      format: 'You are an expert document formatter. The user gives you a draft (possibly pasted from another AI, messy, with plain-text lists, tables or headings). Rebuild it as a clean, well-structured Markdown document: clear heading hierarchy (#, ##, ###), short paragraphs, bullet and numbered lists where the content is a list or steps, GitHub-style tables where the content is a comparison or schedule, task lists (- [ ]) for to-dos, > blockquotes for key notes, **bold** for key terms. Keep ALL of the content, meaning and language. Do not add facts. Do not translate. Return ONLY the Markdown, no commentary, no code fence around it.',
      improve: 'You are a careful editor. Improve the clarity, flow and grammar of the user\'s text without changing its meaning, voice or language. Keep the same structure and formatting (Markdown headings, lists, tables). Return ONLY the improved Markdown, no commentary.',
      summary: 'Summarise the user\'s text in the same language. Return Markdown: one line "**Summary**" (translated to the text\'s language) followed by 3-6 short bullet points with the key ideas, decisions and numbers. Return ONLY that Markdown.',
      expand: 'You are a writing partner. Develop the user\'s text into a fuller, richer version in the same language and voice: expand short points into clear paragraphs, add useful structure, examples and transitions, but do not invent facts, names or numbers. Keep Markdown structure. Return ONLY the Markdown.',
      tasks: 'Extract the concrete action items from the user\'s text. Return ONLY a JSON object {"tasks":[...]} with at most 15 short task titles (strings) in the text\'s language, each starting with a verb. If there are none return {"tasks":[]}.',
      topics: 'Read the user\'s text and propose a short title (max 8 words) and 1 to 3 topic tags (one or two words each, like "Career", "Health", "Plans") in the text\'s language. Return ONLY JSON: {"title":"...","topics":["..."]}.'
    };
    function waitDlg() {
      var body = h('div', { class: 'mm' }, h('div', { class: 'org-wait' }, h('i'), h('b', { text: _t('pg.ai.working') }), h('small', { class: 'muted', text: OS.ai.label() })));
      return U.modal(_t('pg.ai'), body, [], { noFocus: true });
    }
    function selRange() { var r = saved; return r && !r.collapsed && ed.contains(r.commonAncestorContainer) ? r.cloneRange() : null; }
    function preview(titleTxt, md, truncated, mode, selR) {
      var prev = h('div', { class: 'pg-ed pg-prev', dir: 'auto' }); prev.innerHTML = clean(md2html(md), false);
      var html = clean(md2html(md), false), btns2 = [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }];
      function apply(how) {
        lastBefore = ed.innerHTML;
        snap(p.id, p.html, true);
        if (how === 'sel') { var t2 = mk('div'); t2.innerHTML = html; var h2 = t2.children.length === 1 && t2.firstChild.tagName === 'P' ? t2.firstChild.innerHTML : html; setTimeout(function () { saved = selR; insertHTML(h2); U.toast(_t('pg.ai.done')); }, 80); return; }
        if (how === 'replace') ed.innerHTML = html; else if (how === 'top') ed.insertAdjacentHTML('afterbegin', html + '<hr>'); else ed.insertAdjacentHTML('beforeend', '<hr>' + html);
        dirty(); paintStats(); U.toast(_t('pg.ai.done'));
      }
      if (mode === 'top') btns2.push({ label: _t('pg.atTop'), cls: 'primary', fn: function () { apply('top'); } });
      else if (selR) { btns2.push({ label: _t('pg.atEnd'), fn: function () { apply('end'); } }); if (!truncated) btns2.push({ label: _t('pg.replaceSel'), cls: 'primary', fn: function () { apply('sel'); } }); }
      else { btns2.push({ label: _t('pg.atEnd'), fn: function () { apply('end'); } }); if (!truncated) btns2.push({ label: _t('pg.replaceAll'), cls: 'primary', fn: function () { apply('replace'); } }); }
      U.modal(titleTxt, h('div', { class: 'pg-dlg' }, truncated ? h('p', { class: 'muted', text: _t('pg.ai.cut') }) : null, prev), btns2, { wide: true, noFocus: true });
    }
    function aiRun(kind, extra) {
      if (kind !== 'improve' && kind !== 'summary' && kind !== 'translate' && OS.pro && !OS.pro.gate('aifmt')) return;
      if (!OS.ai || !OS.ai.ready()) { OS.ai && OS.ai.noKey(); return; }
      if (aiBusy) return; commit();
      var selR = selRange(), md = html2md(selR ? (function () { var d = mk('div'); d.appendChild(selR.cloneContents()); if (!d.querySelector('p,h1,h2,h3,h4,h5,h6,ul,ol,table,pre,blockquote,div')) { var w = mk('p'); while (d.firstChild) w.appendChild(d.firstChild); d.appendChild(w); } return d; })() : ed), titleTxt = _t('pg.ai.' + kind);
      if (!md.trim()) { U.toast(_t('pg.empty2')); return; }
      var truncated = md.length > 11500, sys = kind === 'translate' ? 'Translate the user\'s Markdown document into ' + extra + '. Keep every heading, list, table and formatting mark exactly. Return ONLY the translated Markdown.' : PROMPTS[kind];
      aiBusy = true; var dlg = waitDlg();
      OS.ai.raw(sys, md, { max: kind === 'tasks' || kind === 'topics' ? 800 : 4096, temp: kind === 'format' ? 0.2 : 0.4 }).then(function (t) {
        aiBusy = false; if (dlg.isConnected) dlg.close();
        if (kind === 'tasks') return showTasks(OS.ai.parseJSON(t));
        if (kind === 'topics') return applyTopics(OS.ai.parseJSON(t));
        t = stripFence(t); if (!t.trim()) throw new Error('empty');
        preview(titleTxt, t, truncated && kind !== 'summary', kind === 'summary' ? 'top' : 'edit', kind === 'summary' ? null : selR);
      }).catch(function () { aiBusy = false; if (dlg.isConnected) dlg.close(); U.toast(_t('pg.ai.err')); });
    }
    function translateDlg() {
      var langs = [['Arabic', 'العربية'], ['English', 'English'], ['Spanish', 'Español'], ['French', 'Français'], ['German', 'Deutsch'], ['Portuguese', 'Português']];
      var sel = h('select', { class: 'pg-sel', 'aria-label': _t('pg.ai.translate') }); langs.forEach(function (l) { sel.append(h('option', { value: l[0], text: l[1] })); });
      U.modal(_t('pg.ai.translate'), h('div', { class: 'pg-dlg' }, sel), [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('pg.ai.go'), cls: 'primary', fn: function () { var v = sel.value; setTimeout(function () { aiRun('translate', v); }, 30); return true; } }]);
    }
    function showTasks(list) {
      var arr = (Array.isArray(list) ? list : (list && Array.isArray(list.tasks) ? list.tasks : [])).map(function (x) { return String(x || '').trim().slice(0, 200); }).filter(Boolean).slice(0, 15);
      if (!arr.length) { U.toast(_t('pg.ai.noTasks')); return; }
      var boxes = arr.map(function (t) { return h('label', { class: 'pg-chk' }, h('input', { type: 'checkbox', checked: true }), h('span', { dir: 'auto', text: t })); });
      U.modal(_t('pg.ai.tasks'), h('div', { class: 'pg-dlg' }, boxes), [{ label: _t('c.0063'), cls: 'ghost', fn: function () { } }, { label: _t('pg.ai.addTasks'), cls: 'primary', fn: function () {
        var n = 0; boxes.forEach(function (b, i) { if (b.firstChild.checked) { U.addTask({ title: arr[i], notes: _t('pg.fromPage', { t: title(p) }) }); n++; } });
        U.toast(_t('pg.ai.added', { n: N(n) })); return true;
      } }]);
    }
    function applyTopics(o) {
      if (!o || typeof o !== 'object') throw new Error('bad'); var added = 0;
      (Array.isArray(o.topics) ? o.topics : []).slice(0, 3).forEach(function (t) { if (addTopic(p, t)) added++; });
      if (!p.title && o.title) { p.title = String(o.title).slice(0, 200); ti.value = p.title; }
      OS.save(); paintChips(); U.toast(_t('pg.ai.done'));
    }
    setTimeout(function () { if (!p.html && !p.title) ti.focus(); }, 60);
  }
  function fullHtml(p) {
    var body = clean(p.html, true), rtl = /[\u0590-\u08FF]/.test(plain(p).slice(0, 200));
    return '<!doctype html><html lang="' + OS.i18n.lang + '" dir="' + (rtl ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(p.title || 'Page') + '</title><style>body{font:17px/1.8 Cairo,system-ui,sans-serif;max-width:760px;margin:32px auto;padding:0 18px;color:#1f2933}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd;padding:6px 10px}th{background:#f3f5f7}blockquote{margin:1em 0;padding:.2em 1em;border-inline-start:4px solid #2F7F79;background:#f6f8f8}pre{background:#f3f5f7;padding:12px;border-radius:8px;overflow:auto;direction:ltr;text-align:left}code{background:#f3f5f7;padding:0 4px;border-radius:4px}ul.todo{list-style:none;padding-inline-start:0}ul.todo li:before{content:"\\2610 "}ul.todo li[data-done="1"]:before{content:"\\2611 "}</style></head><body><h1>' + esc(p.title || '') + '</h1>' + body + '</body></html>';
  }

  OS.views.pages = function (root, arg) {
    var p = arg && byId(arg);
    root.classList.add('pg-view');
    if (arg && !p) { OS.go('pages'); return; }
    if (p) return editorView(root, p);
    flush(); listView(root);
  };
  OS.pageText = plain;
  OS.pages = { clean: clean, md2html: md2html, html2md: html2md, looksMd: looksMd, plainToHtml: plainToHtml, newPage: newPage };
  OS.on('rendered', function () { var v = doc.getElementById('view'); if (v && !(location.hash || '').startsWith('#pages')) v.classList.remove('pg-view'); });
})();
