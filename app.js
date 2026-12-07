(function () {
  'use strict';


  /* ================= 数据与常量 ================= */

  var LS_ITEMS = 'lb.items.v1';
  var LS_THEME = 'lb.theme.v1';
  var LS_MANUAL = 'lb.themeManual.v1';

  var CATS = [
    { k: 'todo', name: '待办', color: '#4F6A55', tint: 'rgba(79,106,85,.12)' },
    { k: 'buy', name: '待买', color: '#A08060', tint: 'rgba(160,128,96,.12)' },
    { k: 'idea', name: '想法', color: '#7E97A3', tint: 'rgba(126,151,163,.12)' },
    { k: 'test', name: '待测试', color: '#9AA36E', tint: 'rgba(154,163,110,.12)' }
  ];

  /* 日常任务：不参与 CATS 循环（渲染/手势都不同），但复用 catOf 取色 */
  var ROUTINE = { k: 'routine', name: '日常', color: '#BF8A5E', tint: 'rgba(191,138,94,.12)' };

  var THEMES = [
    { id: 't1', name: '青绿远山', base: '#F5F5EF' },
    { id: 't2', name: '山门竹', base: '#F2F4EF' },
    { id: 't3', name: '暗玫玫瑰', base: '#F6F3F0' },
    { id: 't4', name: '牛奶面包', base: '#F8F3E8' },
    { id: 't5', name: '旧木沙漏', base: '#F6F1E6' },
    { id: 't6', name: '灰青海', base: '#F1F5F6' },
    { id: 't7', name: '旧书药瓶', base: '#F4F3EE' },
    { id: 't8', name: '冷灰青星轨', base: '#F2F5F6' }
  ];

  var S = { items: [], cat: 'todo', theme: 0, manual: false, view: 'list', sortMode: false };

  var QUADS = [
    { q: 1, name: '重要 · 紧急', cls: 'c1' },
    { q: 2, name: '重要 · 不紧急', cls: 'c2' },
    { q: 3, name: '紧急 · 不重要', cls: 'c3' },
    { q: 4, name: '不重要 · 不紧急', cls: 'c4' }
  ];

  /* 展开状态只记在内存里，重开 App 恢复收起 */
  var openMap = {};

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    base: $('base'), hero: $('hero'), layer0: $('layer0'), layer1: $('layer1'),
    date: $('dateText'), pct: $('pctText'), themeBtn: $('themeBtn'),
    searchBtn: $('searchBtn'), sheetSearch: $('sheetSearch'),
    searchInput: $('searchInput'), searchResults: $('searchResults'),
    tabs: $('tabs'), list: $('list'), quad: $('quad'), panel: $('panel'),
    pill: $('pill'), input: $('input'), send: $('send'), cdot: $('cdot'),
    scrim: $('scrim'), toast: $('toast'), toastText: $('toastText'), toastAction: $('toastAction'),
    alarm: $('alarm'), alarmTime: $('alarmTime'), alarmCat: $('alarmCat'), alarmTitle: $('alarmTitle')
  };

  /* ================= 存储 ================= */

  function load() {
    try {
      var raw = localStorage.getItem(LS_ITEMS);
      if (raw) S.items = JSON.parse(raw) || [];
      S.items.forEach(function (it) { if (!it.q) it.q = 4; });
      var t = localStorage.getItem(LS_THEME);
      if (t !== null) S.theme = parseInt(t, 10) || 0;
      S.manual = localStorage.getItem(LS_MANUAL) === '1';
    } catch (e) { S.items = []; }
    if (S.theme < 0 || S.theme >= THEMES.length) S.theme = 0;
  }

  function save() {
    try { localStorage.setItem(LS_ITEMS, JSON.stringify(S.items)); } catch (e) {}
  }

  function saveTheme() {
    try {
      localStorage.setItem(LS_THEME, String(S.theme));
      localStorage.setItem(LS_MANUAL, S.manual ? '1' : '0');
    } catch (e) {}
  }

  /* ================= 小工具 ================= */

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function dateLabel() {
    var d = new Date();
    var wd = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
    return pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + wd;
  }

  function fmtHM(ts) {
    var d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  /* 卡片上显示提醒时间：不是今天就把日期也带上 */
  function fmtRemind(ts) {
    var d = new Date(ts);
    var hm = fmtHM(ts);
    if (d.toDateString() === new Date().toDateString()) return hm;
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
  }

  function catOf(k) {
    if (k === 'routine') return ROUTINE;
    for (var i = 0; i < CATS.length; i++) if (CATS[i].k === k) return CATS[i];
    return CATS[0];
  }

  function findItem(id) {
    for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i];
    return null;
  }

  function uid() {
    return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* 原生桥（网页预览时不存在，静默降级） */
  function native(name) {
    var b = window.NativeBridge;
    if (!b || typeof b[name] !== 'function') return null;
    try {
      return b[name].apply(b, Array.prototype.slice.call(arguments, 1));
    } catch (e) { return null; }
  }

  function haptic(kind) { native('vibrate', kind || 'light'); }

  /* ================= 主题 ================= */

  var layerIdx = 0;

  function pickAutoTheme() {
    var h = new Date().getHours();
    var pool;
    if (h >= 6 && h < 17) pool = [0, 3, 5];
    else if (h >= 17 && h < 22) pool = [1, 2];
    else pool = [4, 6];
    return pool[new Date().getDate() % pool.length];
  }

  function applyTheme(i, animate) {
    var t = THEMES[i];
    var cur = layerIdx === 0 ? el.layer0 : el.layer1;
    var next = layerIdx === 0 ? el.layer1 : el.layer0;

    next.style.backgroundImage = 'url("img/' + t.id + '.webp")';

    if (!animate) {
      next.classList.add('on');
      cur.classList.remove('on');
    } else {
      next.style.transition = 'none';
      next.style.transform = 'translateY(8px)';
      next.classList.add('on');
      // 强制回流，让上移 8px → 0 的过渡真的跑起来
      void next.offsetWidth;
      next.style.transition = '';
      next.style.transform = '';
      cur.classList.remove('on');
    }
    layerIdx = 1 - layerIdx;

    document.documentElement.style.setProperty('--paper', t.base);
    el.base.style.backgroundColor = t.base;

    var dots = el.themeBtn.children;
    for (var k = 0; k < dots.length; k++) {
      dots[k].className = (k === i) ? 'on' : '';
    }
  }

  function setTheme(i, animate, byUser) {
    S.theme = i;
    if (byUser) { S.manual = true; saveTheme(); }
    applyTheme(i, animate);
  }

  function buildThemeDots() {
    el.themeBtn.innerHTML = '';
    for (var i = 0; i < THEMES.length; i++) {
      var d = document.createElement('i');
      el.themeBtn.appendChild(d);
    }
  }

  function buildThemeGrid() {
    var grid = $('themeGrid');
    grid.innerHTML = '';
    THEMES.forEach(function (t, i) {
      var b = document.createElement('button');
      b.className = 'theme-item' + (i === S.theme ? ' on' : '');
      b.innerHTML = '<span class="thumb"></span><span class="nm">' + t.name + '</span>';
      b.querySelector('.thumb').style.backgroundImage = 'url("img/' + t.id + '.webp")';
      b.addEventListener('click', function () {
        setTheme(i, true, true);
        haptic('light');
        Array.prototype.forEach.call(grid.children, function (c, k) {
          c.className = 'theme-item' + (k === i ? ' on' : '');
        });
      });
      grid.appendChild(b);
    });
  }

  /* ================= 渲染 ================= */

  function currentList() {
    return S.items.filter(function (it) { return it.cat === S.cat; });
  }

  function renderDate() { el.date.textContent = dateLabel(); }

  function renderPct() {
    if (S.view === 'list' && S.cat === 'routine') {
      var rl = currentList();
      el.pct.textContent = rl.length ? rl.length + ' 项' : '—';
      return;
    }
    var list = S.view === 'quad' ? S.items : currentList();
    if (!list.length) { el.pct.textContent = '—'; return; }
    var done = list.filter(function (i) { return i.done; }).length;
    el.pct.textContent = Math.round(done / list.length * 100) + '%';
  }

  function syncView() {
    var q = S.view === 'quad';
    el.panel.classList.toggle('quadview', q);
    el.quad.classList.toggle('on', q);
  }

  function syncSortBtn() {
    var b = $('sortBtn');
    if (!b) return;
    b.textContent = S.sortMode ? '完成' : '拖动';
    b.classList.toggle('on', S.sortMode);
  }

  function renderTabs() {
    el.tabs.innerHTML = '';
    CATS.forEach(function (c) {
      var n = S.items.filter(function (it) { return it.cat === c.k && !it.done; }).length;
      var b = document.createElement('button');
      b.className = 'tab' + (S.view === 'list' && S.cat === c.k ? ' on' : '');
      b.dataset.cat = c.k;
      if (S.view === 'list' && S.cat === c.k) b.style.backgroundColor = c.tint;
      b.innerHTML = '<span class="d"></span><span>' + c.name + '</span><span class="n">' + n + '</span>';
      b.querySelector('.d').style.backgroundColor = c.color;
      b.addEventListener('click', function () {
        if (S.view === 'list' && S.cat === c.k) return;
        S.cat = c.k;
        S.view = 'list';
        haptic('light');
        renderTabs();
        renderPct();
        syncView();
        renderList(null, true);
        syncComposerDot();
      });
      el.tabs.appendChild(b);
    });

    /* 日常任务：放在象限前面（挨着象限和待测试） */
    var rn = S.items.filter(function (it) { return it.cat === 'routine'; }).length;
    var rOn = (S.view === 'list' && S.cat === 'routine');
    var rb = document.createElement('button');
    rb.className = 'tab' + (rOn ? ' on' : '');
    rb.dataset.cat = 'routine';
    if (rOn) {
      rb.style.backgroundColor = ROUTINE.tint;
      rb.style.color = ROUTINE.color;
    }
    rb.innerHTML = '<span class="d"></span><span>' + ROUTINE.name + '</span><span class="n">' + rn + '</span>';
    rb.querySelector('.d').style.backgroundColor = ROUTINE.color;
    rb.addEventListener('click', function () {
      if (S.view === 'list' && S.cat === 'routine') return;
      S.cat = 'routine';
      S.view = 'list';
      haptic('light');
      renderTabs();
      renderPct();
      syncView();
      renderList(null, true);
      syncComposerDot();
    });
    el.tabs.appendChild(rb);

    /* 象限入口：数字是「重要且紧急」里还没完成的条数 */
    var qn = S.items.filter(function (it) { return !it.done && (it.q || 4) === 1; }).length;
    var qb = document.createElement('button');
    qb.className = 'tab' + (S.view === 'quad' ? ' on' : '');
    if (S.view === 'quad') qb.style.backgroundColor = 'rgba(79,106,85,.12)';
    qb.innerHTML = '<span class="d" style="background:#4F6A55"></span><span>象限</span><span class="n">' + qn + '</span>';
    qb.addEventListener('click', function () {
      if (S.view === 'quad') return;
      S.view = 'quad';
      haptic('light');
      renderTabs();
      renderPct();
      syncView();
      renderQuad();
      syncComposerDot();
    });
    el.tabs.appendChild(qb);

    var more = document.createElement('button');
    more.className = 'more';
    more.textContent = '···';
    more.setAttribute('aria-label', '设置');
    more.addEventListener('click', openSettings);
    el.tabs.appendChild(more);
  }

  var lastNewId = null;

  function renderList(newId, switching) {
    if (S.cat === 'routine') { renderRoutineList(newId, switching); return; }
    var savedTop = el.list.scrollTop;
    el.list.innerHTML = '';
    if (switching) {
      el.list.classList.add('switching');
      setTimeout(function () { el.list.classList.remove('switching'); }, 260);
    }

    var list = currentList();

    if (!list.length) {
      var e = document.createElement('div');
      e.className = 'empty';
      e.innerHTML = '<p>这里还是空的。</p><p>在下面那条输入框里写一句。</p>';
      el.list.appendChild(e);
    } else {
      list.forEach(function (it) {
        var card = buildCard(it, it.id === newId);
        el.list.appendChild(card);
        setupExpand(card, it);
      });
    }

    var doneList = list.filter(function (i) { return i.done; });

    if (list.length && doneList.length === list.length) {
      var f2 = document.createElement('div');
      f2.className = 'done-note';
      f2.textContent = '今天清完了。';
      el.list.appendChild(f2);
    }

    if (doneList.length) {
      var f = document.createElement('div');
      f.className = 'foot-row';
      var btn = document.createElement('button');
      btn.className = 'foot-btn';
      btn.textContent = '清掉已完成的 ' + doneList.length + ' 条';
      btn.addEventListener('click', function () { askClearDone(false); });
      f.appendChild(btn);
      el.list.appendChild(f);
    }
    el.list.scrollTop = savedTop;
  }
  function setupExpand(card, it) {
    var txt = card.querySelector('.txt');
    var truncated = txt.scrollWidth > txt.clientWidth + 1;
    if (!truncated && !openMap[it.id]) return;

    var btn = document.createElement('button');
    btn.className = 'expbtn';
    btn.setAttribute('aria-label', '展开或收起');
    btn.textContent = '⌄';
    card.appendChild(btn);
    if (openMap[it.id]) card.classList.add('open');

    /* 阻止冒泡，免得触发卡片本身的点按完成 / 长按菜单 */
    ['touchstart', 'touchend', 'touchmove'].forEach(function (evt) {
      btn.addEventListener(evt, function (e) { e.stopPropagation(); }, { passive: true });
    });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (openMap[it.id]) delete openMap[it.id];
      else openMap[it.id] = 1;
      card.classList.toggle('open');
      haptic('light');
    });
  }

  function buildCard(it, isNew) {
    var c = catOf(it.cat);
    var card = document.createElement('div');
    card.className = 'card' + (it.done ? ' done' : '') + (it.pinned ? ' pinned' : '') + (isNew ? ' enter' : '');
    card.dataset.id = it.id;

    var dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.backgroundColor = c.color;

    var txt = document.createElement('span');
    txt.className = 'txt';
    var inner = document.createElement('span');
    inner.className = 't';
    inner.textContent = it.text;
    txt.appendChild(inner);

    card.appendChild(dot);
    card.appendChild(txt);

    if (it.cat === 'routine') {
      card.classList.add('routine');
      var tag = document.createElement('span');
      tag.className = 'rep-tag' + (it.repeat ? '' : ' empty');
      tag.textContent = it.repeat ? repeatSummary(it) : '没设提醒';
      card.appendChild(tag);
    }

    if (it.remindAt) {
      var tm = document.createElement('span');
      tm.className = 'time';
      tm.textContent = fmtRemind(it.remindAt);
      card.appendChild(tm);
      card.classList.add('reminded');
    }

    var hint = document.createElement('span');
    hint.className = 'hint';
    hint.textContent = '松开删除';
    card.appendChild(hint);

    bindCardGestures(card, it);
    return card;
  }

  /* ================= 四象限视图 ================= */

  function renderQuad() {
    el.quad.innerHTML = '';
    QUADS.forEach(function (Q) {
      var cell = document.createElement('div');
      cell.className = 'qcell ' + Q.cls;
      cell.dataset.q = Q.q;
      var group = S.items.filter(function (it) { return (it.q || 4) === Q.q; });
      var undone = group.filter(function (it) { return !it.done; }).length;

      var h = document.createElement('div');
      h.className = 'qh';
      h.innerHTML = '<span class="sq"></span><span>' + Q.name + '</span><span class="qn">' + undone + '</span>';
      cell.appendChild(h);

      if (!group.length) {
        var emp = document.createElement('div');
        emp.className = 'emp';
        emp.textContent = '长按一条事，归到这里';
        cell.appendChild(emp);
      }

      group.forEach(function (it) {
        var m = document.createElement('div');
        m.className = 'mini' + (it.done ? ' done' : '');
        m.dataset.id = it.id;
        var md = document.createElement('span');
        md.className = 'md';
        md.style.backgroundColor = catOf(it.cat).color;
        m.appendChild(md);
        m.appendChild(document.createTextNode(it.text.length > 60 ? it.text.slice(0, 60) + '…' : it.text));
        m.addEventListener('click', function () {
          if (Date.now() - lastDragEnd < 350) return;
          openQuadPicker(it.id);
        });
        bindMiniDrag(m, it, cell);
        cell.appendChild(m);
      });

      el.quad.appendChild(cell);
    });
  }

  /* ================= 归类选择板 ================= */

  var quadId = null;

  function openQuadPicker(id) {
    var it = findItem(id);
    if (!it) return;
    quadId = id;
    $('quadSub').textContent = it.text.length > 24 ? it.text.slice(0, 24) + '…' : it.text;
    var cur = it.q || 4;
    Array.prototype.forEach.call(document.querySelectorAll('#sheetQuad .qp'), function (b) {
      b.classList.toggle('cur', parseInt(b.dataset.q, 10) === cur);
    });
    openSheet($('sheetQuad'));
  }

  function pickQuad(q) {
    var it = findItem(quadId);
    if (it) {
      it.q = q;
      save();
      haptic('light');
      showToast('已归入「' + QUADS[q - 1].name + '」', '', null);
    }
    quadId = null;
    closeSheet();
    renderAll();
  }

  function renderAll(newId) {
    renderDate();
    renderTabs();
    renderPct();
    syncView();
    if (S.view === 'quad') renderQuad();
    else renderList(newId || lastNewId, false);
    syncComposerDot();
    lastNewId = null;
  }

  /* ================= 拖动排序 ================= */

  var drag = null;
  var lastDragEnd = 0;

  /* FLIP：先在旧位置画住，再让它滑到新位置，避免生硬跳动 */
  function flipMove(root, mutate) {
    var kids = Array.prototype.slice.call(root.querySelectorAll('.card,.mini')).filter(function (c) {
      return !c.classList.contains('dragging');
    });
    var before = {};
    kids.forEach(function (c) {
      var r = c.getBoundingClientRect();
      before[c.dataset.id] = { t: r.top, l: r.left };
    });
    mutate();
    kids.forEach(function (c) {
      var b = before[c.dataset.id];
      if (!b) return;
      var r = c.getBoundingClientRect();
      var dx = b.l - r.left, dy = b.t - r.top;
      if (!dx && !dy) return;
      c.style.transition = 'none';
      c.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      requestAnimationFrame(function () {
        c.style.transition = 'transform 200ms cubic-bezier(.4,0,.2,1)';
        c.style.transform = '';
      });
    });
  }

  /* 手指往上拖到分类栏时，判断横向对着哪个分类 */
  function catAt(x, y) {
    var t = el.tabs.getBoundingClientRect();
    if (y > t.bottom + 18) return null;
    var btns = el.tabs.querySelectorAll('.tab');
    for (var i = 0; i < btns.length; i++) {
      if (!btns[i].dataset.cat) continue;
      var r = btns[i].getBoundingClientRect();
      if (x >= r.left - 4 && x <= r.right + 4) return btns[i].dataset.cat;
    }
    return null;
  }

  function markCatHover(cat) {
    Array.prototype.forEach.call(el.tabs.querySelectorAll('.tab'), function (b) {
      b.classList.toggle('drop-hover', !!cat && b.dataset.cat === cat);
    });
  }

  function startDrag(node, item, kind, container, cell, x, y) {
    var r = node.getBoundingClientRect();
    var ph = document.createElement('div');
    ph.className = 'drag-ph' + (kind === 'mini' ? ' mini-ph' : '');
    ph.style.height = r.height + 'px';
    ph.style.marginBottom = (kind === 'mini' ? 6 : 10) + 'px';
    if (kind === 'mini') ph.style.width = r.width + 'px';
    node.parentNode.insertBefore(ph, node);

    node.classList.add('dragging');
    node.style.position = 'fixed';
    node.style.left = r.left + 'px';
    node.style.top = r.top + 'px';
    node.style.width = r.width + 'px';
    node.style.height = r.height + 'px';
    node.style.margin = '0';
    node.style.zIndex = '200';

    drag = {
      el: node, ph: ph, item: item, kind: kind,
      container: container, cell: cell,
      baseTop: r.top, baseLeft: r.left,
      startX: x, startY: y,
      dropCat: null,
      moved: false
    };

    if (kind === 'mini') {
      Array.prototype.forEach.call(el.quad.querySelectorAll('.emp'), function (e) {
        e.style.display = 'none';
      });
    }
    haptic('warning');
  }

  function dragMove(x, y) {
    var d = drag;
    if (!d) return;
    if (Math.abs(x - d.startX) > 6 || Math.abs(y - d.startY) > 6) d.moved = true;

    d.el.style.top = (d.baseTop + y - d.startY) + 'px';
    d.el.style.left = (d.baseLeft + x - d.startX) + 'px';

    if (d.kind === 'list') {
      /* 往上拖到分类栏：横向对着哪个分类，就准备换成那个分类 */
      var cat = catAt(x, y);
      if (cat !== d.dropCat) {
        d.dropCat = cat;
        markCatHover(cat);
      }
      if (cat) return;   /* 悬在分类上时，不再重排列表占位 */

      var cards = Array.prototype.filter.call(d.container.children, function (c) {
        return c.dataset && c.dataset.id && c !== d.el;
      });
      var anchor = null;
      for (var i = 0; i < cards.length; i++) {
        var r = cards[i].getBoundingClientRect();
        if (y < r.top + r.height / 2) { anchor = cards[i]; break; }
      }
      flipMove(d.container, function () {
        if (anchor) {
          d.container.insertBefore(d.ph, anchor);
        } else {
          var last = null;
          Array.prototype.forEach.call(d.container.children, function (c) {
            if (c.dataset && c.dataset.id && c !== d.el) last = c;
          });
          if (last) d.container.insertBefore(d.ph, last.nextSibling);
          else d.container.insertBefore(d.ph, d.container.firstChild);
        }
      });
    } else {
      var under = document.elementFromPoint(x, y);
      var cell2 = under && under.closest ? under.closest('.qcell') : null;
      if (cell2) d.cell = cell2;
      var cont = d.cell;
      if (!cont) return;

      var mins = Array.prototype.slice.call(cont.querySelectorAll('.mini')).filter(function (m) {
        return m !== d.el;
      });
      var anchor2 = null;
      for (var j = 0; j < mins.length; j++) {
        var rr = mins[j].getBoundingClientRect();
        if (y < rr.top + rr.height / 2) { anchor2 = mins[j]; break; }
      }
      flipMove(el.quad, function () {
        if (anchor2) cont.insertBefore(d.ph, anchor2);
        else cont.appendChild(d.ph);
      });
    }
  }

  function endDrag() {
    var d = drag;
    if (!d) return;
    drag = null;
    lastDragEnd = Date.now();

    if (!d.moved) {
      releaseDrag(d);
      if (S.sortMode) return;           /* 排序模式里没挪动就松手，不弹菜单 */
      if (d.kind === 'list') {
        if (d.item.cat === 'routine') openRoutineMenu(d.item.id);
        else openCardMenu(d.item.id);
      } else openQuadPicker(d.item.id);
      return;
    }

    /* 先平滑落到占位处，再真正改数据 */
    var pr = d.ph.getBoundingClientRect();
    d.el.style.transition = 'top 180ms cubic-bezier(.4,0,.2,1),left 180ms cubic-bezier(.4,0,.2,1),width 180ms cubic-bezier(.4,0,.2,1),transform 180ms cubic-bezier(.4,0,.2,1)';
    d.el.style.top = pr.top + 'px';
    d.el.style.left = pr.left + 'px';
    d.el.style.width = pr.width + 'px';
    d.el.style.transform = 'scale(1)';

    setTimeout(function () { applyDrop(d); }, 180);
  }

  function applyDrop(d) {
    /* 落在分类栏上：换类别（拖回自己那一类就只还原） */
    if (d.dropCat) {
      var cat = d.dropCat;
      releaseDrag(d);
      if (cat !== d.item.cat) {
        moveToCat(d.item.id, cat);
        S.cat = cat;
        S.view = 'list';
        save();
        renderAll();
        haptic('light');
        showToast('已移到「' + catOf(cat).name + '」', '', null);
      } else {
        renderAll();
      }
      return;
    }

    if (d.kind === 'list') {
      /* 占位在 DOM 里的位置就是落点；先按它读出顺序，再拆掉占位 */
      var ids = [];
      Array.prototype.forEach.call(d.container.children, function (c) {
        if (c === d.ph) ids.push(d.item.id);
        else if (c !== d.el && c.dataset && c.dataset.id) ids.push(c.dataset.id);
      });
      releaseDrag(d);
      reorderCat(d.item.cat, ids);
    } else {
      var q = d.cell ? parseInt(d.cell.dataset.q, 10) : (d.item.q || 4);
      releaseDrag(d);
      moveToQuad(d.item.id, q);
    }
    save();
    renderAll();
    haptic('light');
  }

  function releaseDrag(d) {
    d.el.classList.remove('dragging');
    d.el.style.cssText = '';
    if (d.ph.parentNode) d.ph.parentNode.removeChild(d.ph);
    markCatHover(null);
    Array.prototype.forEach.call(el.quad.querySelectorAll('.emp'), function (e) {
      e.style.display = '';
    });
  }

  /* 拖到别的分类：改 cat，并插到目标分类最前 */
  function moveToCat(id, cat) {
    var it = findItem(id);
    if (!it) return;
    var wasRoutine = it.cat === 'routine';
    var toRoutine = cat === 'routine';
    it.cat = cat;
    it.pinned = false;
    /* 跨「日常」边界：清掉提醒相关字段，避免残留闹钟或脏数据 */
    if (wasRoutine !== toRoutine) {
      it.repeat = null;
      it.rHour = undefined; it.rMin = undefined;
      it.rWeekday = undefined; it.rDay = undefined; it.rMonth = undefined;
      it.remindAt = null;
      native('cancelAlarm', id);
    }
    var idx = S.items.indexOf(it);
    if (idx >= 0) S.items.splice(idx, 1);
    insertNewItem(it);
  }

  /* 把某分类的数组顺序按拖后的视觉顺序重排 */
  function reorderCat(cat, order) {
    var slots = [];
    S.items.forEach(function (it, i) { if (it.cat === cat) slots.push(i); });
    var map = {};
    S.items.forEach(function (it) { map[it.id] = it; });
    var ordered = [];
    order.forEach(function (id) {
      if (map[id]) { ordered.push(map[id]); map[id] = null; }
    });
    S.items.forEach(function (it) {
      if (it.cat === cat && map[it.id]) ordered.push(it);
    });
    slots.forEach(function (si, k) { if (ordered[k]) S.items[si] = ordered[k]; });
  }

  /* 拖到别的象限：改 q，并挪到那一格的末尾 */
  function moveToQuad(id, q) {
    var it = findItem(id);
    if (!it) return;
    it.q = q;
    var idx = S.items.indexOf(it);
    if (idx >= 0) S.items.splice(idx, 1);
    var last = -1;
    S.items.forEach(function (x, i) { if ((x.q || 4) === q) last = i; });
    S.items.splice(last + 1, 0, it);
  }

  /* ================= 卡片手势 ================= */

  function bindCardGestures(card, it) {
    var sx = 0, sy = 0, dx = 0, axis = null, moved = false, lp = null, st = 0;

    function pickUp() {
      if (drag) return;
      if (lp) { clearTimeout(lp); lp = null; }
      card.classList.remove('press');
      card.style.transform = '';
      startDrag(card, it, 'list', el.list, null, sx, sy);
    }

    card.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY; dx = 0; axis = null; moved = false; st = Date.now();
      card.classList.add('press');

      if (S.sortMode) {
        /* 拖动模式：按住准备拖，手指一移动就拿起 */
        lp = setTimeout(function () {
          lp = null;
          if (moved) return;
          pickUp();
        }, 380);
      } else {
        /* 平常模式：按够 460ms 给个提示，松手时弹菜单 */
        lp = setTimeout(function () {
          lp = null;
          if (moved) return;
          card.classList.add('ready');
        }, 460);
      }
    }, { passive: true });

    card.addEventListener('touchmove', function (e) {
      var t = e.touches[0];

      if (drag && drag.el === card) {
        e.preventDefault();
        dragMove(t.clientX, t.clientY);
        return;
      }

      var ddx = t.clientX - sx;
      var ddy = t.clientY - sy;

      if (S.sortMode) {
        if (Math.abs(ddx) > 6 || Math.abs(ddy) > 6) {
          moved = true;
          pickUp();
          e.preventDefault();
          dragMove(t.clientX, t.clientY);
        }
        return;
      }

      if (axis === null) {
        if (Math.abs(ddx) > 6 || Math.abs(ddy) > 6) {
          axis = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y';
          moved = true;                       /* 只要有明显滑动，就不算"长按不动" */
          if (lp) { clearTimeout(lp); lp = null; }
          card.classList.remove('ready');
        }
      }
      if (axis === 'x') {
        moved = true;
        card.classList.add('swiping');
        dx = Math.min(0, ddx);
        card.style.transition = 'none';
        card.style.transform = 'translateX(' + dx + 'px)';
      }
    }, { passive: false });

    function finish() {
      card.classList.remove('press');
      card.classList.remove('ready');
      card.classList.remove('swiping');
      if (lp) { clearTimeout(lp); lp = null; }
      card.style.transition = '';

      if (drag && drag.el === card) {
        endDrag();
        return;
      }
      if (S.sortMode) { axis = null; return; }  /* 拖动模式下点一下不标记完成 */

      var dt = Date.now() - st;
      if (axis === 'x') {
        if (dx < -56) {
          removeItem(it.id);
        } else {
          card.style.transform = '';
        }
      } else if (!moved) {
        if (dt >= 460) {
          if (it.cat === 'routine') openRoutineMenu(it.id);
          else openCardMenu(it.id);
          haptic('warning');
        } else {
          if (it.cat === 'routine') openRoutineSheet(it.id, null);
          else toggleDone(it.id);
        }
      }
      axis = null;
    }

    card.addEventListener('touchend', finish);
    card.addEventListener('touchcancel', function () {
      card.classList.remove('press');
      card.classList.remove('ready');
      card.classList.remove('swiping');
      if (lp) { clearTimeout(lp); lp = null; }
      card.style.transition = '';
      card.style.transform = '';
      if (drag && drag.el === card) {
        drag.moved = true;
        endDrag();
      }
      axis = null;
    });
  }

  /* 象限里的小卡片：长按拖动换格，短按归类 */
  function bindMiniDrag(m, it, cell) {
    var sx = 0, sy = 0, lp = null, moved = false;

    m.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY; moved = false;
      lp = setTimeout(function () {
        lp = null;
        if (moved) return;
        startDrag(m, it, 'mini', el.quad, cell, sx, sy);
      }, 460);
    }, { passive: true });

    m.addEventListener('touchmove', function (e) {
      var t = e.touches[0];
      if (drag && drag.el === m) {
        e.preventDefault();
        dragMove(t.clientX, t.clientY);
        return;
      }
      if (Math.abs(t.clientX - sx) > 6 || Math.abs(t.clientY - sy) > 6) {
        moved = true;
        if (lp) { clearTimeout(lp); lp = null; }
      }
    }, { passive: false });

    m.addEventListener('touchend', function () {
      if (lp) { clearTimeout(lp); lp = null; }
      if (drag && drag.el === m) endDrag();
    });

    m.addEventListener('touchcancel', function () {
      if (lp) { clearTimeout(lp); lp = null; }
      if (drag && drag.el === m) {
        drag.moved = true;
        endDrag();
      }
    });
  }

  /* ================= 增删改 ================= */

  function toggleDone(id) {
    var it = findItem(id);
    if (!it) return;
    /* 完成时先播「划线扫过」，再落到最终态 */
    if (!it.done && S.view === 'list') {
      var node = el.list.querySelector('.card[data-id="' + id + '"]');
      if (node && !node.classList.contains('sweeping')) {
        node.classList.add('sweeping');
        haptic('light');
        setTimeout(function () { finishToggle(it); }, 320);
        return;
      }
    }
    finishToggle(it);
  }

  function finishToggle(it) {
    if (!it) return;
    it.done = !it.done;
    if (it.done && it.remindAt) {
      it.remindAt = null;
      native('cancelAlarm', it.id);
    }
    haptic('light');
    save();
    renderAll();
  }

  var pendingUndo = null;

  function removeItem(id) {
    var it = findItem(id);
    if (!it) return;
    var node = el.list.querySelector('.card[data-id="' + id + '"]');
    if (node && !node.classList.contains('leaving')) {
      node.classList.add('leaving');
      setTimeout(function () { doRemove(it); }, 240);
    } else {
      doRemove(it);
    }
  }

  function doRemove(it) {
    if (!it) return;
    var idx = S.items.indexOf(it);
    if (idx < 0) return;
    S.items.splice(idx, 1);
    native('cancelAlarm', it.id);
    save();
    renderAll();

    pendingUndo = { item: it, index: idx };
    showToast('已移除', '撤回', function () {
      if (!pendingUndo) return;
      var back = pendingUndo.item;
      S.items.splice(Math.min(pendingUndo.index, S.items.length), 0, back);
      pendingUndo = null;
      save();
      renderAll();
      if (back.repeat && back.repeat !== 'once' && back.remindAt) {
        native('setRepeatAlarm', back.id, back.text, back.remindAt, buildRule(back));
      } else if (back.remindAt) {
        native('setAlarm', back.id, back.text, back.remindAt);
      }
    });
    haptic('warning');
  }

  /* ---------- 一键清除已完成：先确认，再湮灭 ---------- */

  var clearTargets = null;

  function askClearDone(all) {
    var targets = S.items.filter(function (it) {
      return it.done && (all || it.cat === S.cat);
    });
    if (!targets.length) return;
    clearTargets = targets;
    $('clearSub').textContent = '已完成的 ' + targets.length + ' 条会彻底删掉，找不回来。';
    openSheet($('sheetClear'));
  }

  function confirmClear() {
    closeSheet();
    if (!clearTargets || !clearTargets.length) return;
    var ids = {};
    clearTargets.forEach(function (it) { ids[it.id] = 1; });
    var count = clearTargets.length;

    var nodes = [];
    Array.prototype.forEach.call(el.list.querySelectorAll('.card'), function (c) {
      if (ids[c.dataset.id]) nodes.push(c);
    });
    Array.prototype.forEach.call(el.quad.querySelectorAll('.mini'), function (m) {
      if (ids[m.dataset.id]) nodes.push(m);
    });

    haptic('warning');
    vanish(nodes, function () {
      S.items = S.items.filter(function (it) { return !ids[it.id]; });
      clearTargets.forEach(function (it) { native('cancelAlarm', it.id); });
      clearTargets = null;
      save();
      renderAll();
      showToast('清掉了 ' + count + ' 条', '', null);
    });
  }

  /* 湮灭：卡片跳一下，四角冒泡，然后缩没 */
  function vanish(nodes, cb) {
    if (!nodes.length) { cb(); return; }
    var colors = ['#4F6A55', '#A9853F', '#A9553F', '#8A938E'];
    var corners = [[0, 0], [100, 0], [0, 100], [100, 100]];
    nodes.forEach(function (n, idx) {
      var delay = Math.min(idx * 50, 250);
      n.classList.add('vanish');
      n.style.animationDelay = delay + 'ms';
      corners.forEach(function (corner, ci) {
        for (var k = 0; k < 2; k++) {
          var b = document.createElement('span');
          b.className = 'bubble';
          b.style.left = 'calc(' + corner[0] + '% - 3px)';
          b.style.top = 'calc(' + corner[1] + '% - 3px)';
          var ang = Math.atan2(corner[1] - 50, corner[0] - 50) + (Math.random() - .5) * .9;
          var dist = 24 + Math.random() * 24;
          b.style.setProperty('--dx', (Math.cos(ang) * dist) + 'px');
          b.style.setProperty('--dy', (Math.sin(ang) * dist) + 'px');
          b.style.background = colors[(ci + k) % colors.length];
          b.style.animationDelay = (delay + 90 + Math.random() * 60) + 'ms';
          n.appendChild(b);
        }
      });
    });
    setTimeout(cb, 480 + Math.min(nodes.length * 50, 250) + 120);
  }

  /* 新记录插在该分类置顶项之后；没有置顶就排最前 */
  function insertNewItem(it) {
    var lastPinned = -1, first = -1;
    S.items.forEach(function (x, i) {
      if (x.cat !== it.cat) return;
      if (x.pinned) lastPinned = i;
      if (first < 0) first = i;
    });
    if (lastPinned >= 0) S.items.splice(lastPinned + 1, 0, it);
    else if (first >= 0) S.items.splice(first, 0, it);
    else S.items.unshift(it);
  }

  function addItem(text, remindAt) {
    var it = {
      id: uid(),
      cat: S.cat,
      text: text,
      done: false,
      createdAt: Date.now(),
      remindAt: remindAt || null,
      q: 4
    };
    insertNewItem(it);
    save();
    lastNewId = it.id;
    if (it.remindAt) native('setAlarm', it.id, it.text, it.remindAt);
    renderAll(it.id);
    return it;
  }

  /* ================= 输入 ================= */

  function syncComposerDot() {
    var c = catOf(S.cat);
    el.cdot.style.backgroundColor = c.color;
  }

  function submit() {
    var v = el.input.value.trim();
    if (!v) { el.input.focus(); return; }
    var it = addItem(v, null);
    el.input.value = '';
    el.send.classList.add('idle');
    haptic('light');
    el.list.scrollTop = 0;
    /* 日常任务：加完立刻弹「设个重复提醒」，引导设周期 */
    if (S.cat === 'routine') {
      setTimeout(function () { openRoutineSheet(it.id, null); }, 120);
    }
  }

  function updateSendState() {
    el.send.classList.toggle('idle', el.input.value.trim().length === 0);
  }

  /* ================= toast ================= */

  var toastTimer = null;

  function showToast(text, actionLabel, cb) {
    el.toastText.textContent = text;
    if (actionLabel) {
      el.toastAction.textContent = actionLabel;
      el.toastAction.style.display = '';
      el.toastAction.onclick = function () {
        hideToast();
        if (cb) cb();
      };
    } else {
      el.toastAction.style.display = 'none';
      el.toastAction.onclick = null;
    }
    el.toast.classList.add('on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      hideToast();
      pendingUndo = null;
    }, 4200);
  }

  function hideToast() {
    el.toast.classList.remove('on');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  }

  /* ================= sheet 管理 ================= */

  var openSheetEl = null;

  function openSheet(sheet) {
    if (openSheetEl) openSheetEl.classList.remove('on');
    openSheetEl = sheet;
    el.scrim.classList.add('on');
    sheet.classList.add('on');
    native('setBackHandled', true);
  }

  function closeSheet() {
    if (openSheetEl) openSheetEl.classList.remove('on');
    openSheetEl = null;
    el.scrim.classList.remove('on');
    native('setBackHandled', false);
  }

  window.__back = function () {
    if (el.alarm.classList.contains('on')) {
      native('stopAlarm');
      el.alarm.classList.remove('on');
      native('setBackHandled', false);
      return true;
    }
    if (openSheetEl) { closeSheet(); return true; }
    return false;
  };

  /* ================= 提醒面板 ================= */

  var RM = { id: null, newText: null, h: 20, m: 0, date: null, routine: false, mode: 'daily', repDate: null };

  var hourRuler = $('hourRuler');
  var minRuler = $('minRuler');
  var ITEM_W = 40;

  function buildRulers() {
    var i;
    for (i = 0; i < 24; i++) hourRuler.appendChild(numCell(i, i));
    for (i = 0; i < 60; i++) minRuler.appendChild(numCell(i, i));
    bindRulerScroll(hourRuler, true);
    bindRulerScroll(minRuler, false);
  }

  /* 两侧留白 = 半个可视宽度 - 半个刻度，让选中项正好落在中间 */
  function padRulers() {
    [hourRuler, minRuler].forEach(function (r) {
      var p = Math.max(0, r.clientWidth / 2 - ITEM_W / 2);
      r.style.paddingLeft = p + 'px';
      r.style.paddingRight = p + 'px';
    });
  }

  function numCell(value, idx) {
    var n = document.createElement('div');
    n.className = 'n';
    n.textContent = pad(value);
    n.dataset.idx = idx;
    return n;
  }

  function bindRulerScroll(ruler, isHour) {
    ruler.addEventListener('scroll', function () {
      var idx = Math.round(ruler.scrollLeft / ITEM_W);
      if (isHour) RM.h = idx; else RM.m = idx;
      markRuler(ruler, idx);
      updateRemindSub();
    });
  }

  function markRuler(ruler, idx) {
    for (var i = 0; i < ruler.children.length; i++) {
      ruler.children[i].className = 'n' + (i === idx ? ' on' : '');
    }
  }

  function scrollRuler(ruler, idx) {
    ruler.scrollLeft = idx * ITEM_W;
    markRuler(ruler, idx);
  }

  function today0() {
    var n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }

  function dateKey(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* 日期行：今天/明天/后天高亮，其他日期显示成「X月X日」 */
  function syncRemindDays() {
    var diff = Math.round((RM.date.getTime() - today0().getTime()) / 86400000);
    var box = $('remindDays');
    Array.prototype.forEach.call(box.querySelectorAll('button.chip'), function (c) {
      c.className = 'chip' + (parseInt(c.dataset.day, 10) === diff ? ' on' : '');
    });
    var pick = $('dayPick');
    if (diff < 0 || diff > 2) {
      pick.className = 'chip on';
      $('dayPickText').textContent = (RM.date.getMonth() + 1) + '月' + RM.date.getDate() + '日';
    } else {
      pick.className = 'chip';
      $('dayPickText').textContent = '选日期';
    }
    var input = $('remindDate');
    input.min = dateKey(today0());
    input.value = dateKey(RM.date);
  }

  function updateRemindSub() {
    if (RM.routine) { updateRoutineSub(); return; }
    var d = pickedDate();
    var today = new Date();
    var sameDay = d.toDateString() === today.toDateString();
    var tomorrow = new Date(today.getTime() + 86400000).toDateString() === d.toDateString();
    var dayWord = sameDay ? '今天' : (tomorrow ? '明天' : (d.getMonth() + 1) + '月' + d.getDate() + '日');
    var past = d.getTime() <= Date.now() + 30000;
    $('remindSub').textContent = dayWord + ' · ' + pad(RM.h) + ':' + pad(RM.m) +
      (past ? ' 已经过了，换个时间。' : '，到点会响。');
    $('remindClear').style.display = (RM.id && findItem(RM.id) && findItem(RM.id).remindAt) ? '' : 'none';
  }

  function pickedDate() {
    var base = RM.date || today0();
    return new Date(base.getFullYear(), base.getMonth(), base.getDate(), RM.h, RM.m, 0, 0);
  }

  function openRemind(id, newText) {
    RM.routine = false;
    RM.id = id || null;
    RM.newText = newText || null;
    $('remindTitle').textContent = '定个提醒';
    $('sheetRemind').classList.remove('routine-mode');

    var base = null;
    if (id) {
      var it = findItem(id);
      if (it && it.remindAt) base = new Date(it.remindAt);
    }
    if (!base) base = new Date(Date.now() + 30 * 60000);

    RM.date = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    var total = base.getHours() * 60 + base.getMinutes();
    RM.h = Math.floor(total / 60) % 24;
    RM.m = total % 60;

    openSheet($('sheetRemind'));

    requestAnimationFrame(function () {
      setTimeout(function () {
        padRulers();
        scrollRuler(hourRuler, RM.h);
        scrollRuler(minRuler, RM.m);
        syncRemindDays();
        updateRemindSub();
      }, 60);
    });
  }

  function confirmRemind() {
    var d = pickedDate();
    var ts = d.getTime();

    if (ts <= Date.now() + 30000) {
      showToast('这个时间已经过了，改一下日期或时间', '', null);
      haptic('warning');
      return;
    }

    if (RM.id) {
      var it = findItem(RM.id);
      if (!it) { closeSheet(); return; }
      it.remindAt = ts;
      save();
      native('setAlarm', it.id, it.text, ts);
      renderAll();
    } else if (RM.newText) {
      addItem(RM.newText, ts);
      el.input.value = '';
      updateSendState();
    }
    closeSheet();
    haptic('light');

    var st = {};
    try { st = JSON.parse(native('getStatus') || '{}'); } catch (e) {}
    if (!st.notif) {
      showToast('提醒设好了，但通知权限没开，到点不会响', '去开', function () { native('requestNotif'); });
    } else if (!st.exact) {
      showToast('提醒设好了，但精确闹钟没允许，可能晚响', '去开', function () { native('openExactSettings'); });
    } else {
      showToast('会提醒你', '', null);
    }
  }

  function clearRemind() {
    if (!RM.id) { closeSheet(); return; }
    var it = findItem(RM.id);
    if (!it) { closeSheet(); return; }
    it.remindAt = null;
    save();
    native('cancelAlarm', it.id);
    renderAll();
    closeSheet();
    showToast('这条不提醒了', '', null);
  }

  /* ================= 日常任务：重复提醒 ================= */

  var REP_NAMES = { daily: '每天', weekly: '每周', monthly: '每月', yearly: '每年', once: '选日期' };
  var WEEK_NAMES = ['日', '一', '二', '三', '四', '五', '六'];

  function repeatSummary(it) {
    if (!it || !it.repeat) return '';
    var hm = pad(it.rHour) + ':' + pad(it.rMin);
    if (it.repeat === 'daily') return '每天 ' + hm;
    if (it.repeat === 'weekly') {
      var wd = it.rWeekday;
      if ((wd == null || wd === '') && it.remindAt) wd = new Date(it.remindAt).getDay();
      return '每周' + (WEEK_NAMES[wd] || '') + ' ' + hm;
    }
    if (it.repeat === 'monthly') return '每月' + (it.rDay || 1) + '日 ' + hm;
    if (it.repeat === 'yearly') return '每年' + (it.rMonth || 1) + '月' + (it.rDay || 1) + '日 ' + hm;
    if (it.repeat === 'once') return hm + ' 一次';
    return '';
  }

  /* 算第一个严格大于 now 的触发时刻（与 Java computeNext 同口径） */
  function nextOccur(rep, h, m, arg, now) {
    now = now || (Date.now() + 1000);
    var d = new Date();
    d.setSeconds(0, 0);
    if (rep === 'daily') {
      d.setHours(h, m, 0, 0);
      while (d.getTime() <= now) d.setDate(d.getDate() + 1);
      return d.getTime();
    }
    if (rep === 'weekly') {
      var want = parseInt(arg, 10);
      d.setHours(h, m, 0, 0);
      if (!isNaN(want)) {
        var diff = (want - d.getDay() + 7) % 7;
        d.setDate(d.getDate() + diff);
      }
      while (d.getTime() <= now) d.setDate(d.getDate() + 7);
      return d.getTime();
    }
    if (rep === 'monthly') {
      var dom = parseInt(arg, 10) || 1;
      d.setDate(1);
      d.setHours(h, m, 0, 0);
      for (var i = 0; i < 24; i++) {
        var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        var cand = new Date(d.getFullYear(), d.getMonth(), Math.min(dom, last), h, m, 0, 0);
        if (cand.getTime() > now) return cand.getTime();
        d.setMonth(d.getMonth() + 1);
      }
      return 0;
    }
    if (rep === 'yearly') {
      var p = (arg || '').split('-');
      var mo = parseInt(p[0], 10) || 1, dy = parseInt(p[1], 10) || 1;
      var y0 = d.getFullYear();
      for (var j = 0; j < 10; j++) {
        var last2 = new Date(y0 + j, mo, 0).getDate();
        var cand2 = new Date(y0 + j, mo - 1, Math.min(dy, last2), h, m, 0, 0);
        if (cand2.getTime() > now) return cand2.getTime();
      }
      return 0;
    }
    return 0;
  }

  /* 生成给 Java 的 rule 字符串：type|h|m|arg（once 返回 'once'） */
  function buildRule(it) {
    if (!it || !it.repeat || it.repeat === 'once') return 'once';
    var arg = '';
    if (it.repeat === 'weekly') {
      var wd = it.rWeekday;
      if ((wd == null || wd === '') && it.remindAt) wd = new Date(it.remindAt).getDay();
      if (wd == null || wd === '') wd = new Date().getDay();
      arg = String(wd + 1);  /* JS getDay 0-6 → Calendar 1-7 */
    } else if (it.repeat === 'monthly') {
      arg = String(it.rDay || 1);
    } else if (it.repeat === 'yearly') {
      arg = (it.rMonth || 1) + '-' + (it.rDay || 1);
    }
    return it.repeat + '|' + it.rHour + '|' + it.rMin + '|' + arg;
  }

  function openRoutineSheet(id, newText) {
    RM.routine = true;
    RM.id = id || null;
    RM.newText = newText || null;

    var it = id ? findItem(id) : null;
    if (it && it.repeat) {
      RM.mode = it.repeat;
      RM.h = it.rHour != null ? it.rHour : 8;
      RM.m = it.rMin != null ? it.rMin : 0;
      if (it.repeat === 'once' && it.remindAt) {
        RM.repDate = new Date(it.remindAt);
      } else if (it.repeat === 'monthly') {
        var d = today0();
        var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        RM.repDate = new Date(d.getFullYear(), d.getMonth(), Math.min(it.rDay || 1, last));
      } else if (it.repeat === 'yearly') {
        var dd = today0();
        var last2 = new Date(dd.getFullYear(), it.rMonth || 1, 0).getDate();
        RM.repDate = new Date(dd.getFullYear(), (it.rMonth || 1) - 1, Math.min(it.rDay || 1, last2));
      } else {
        RM.repDate = today0();
      }
    } else {
      RM.mode = 'daily';
      var nh = new Date(Date.now() + 30 * 60000);
      RM.h = nh.getHours();
      RM.m = nh.getMinutes();
      RM.repDate = today0();
    }

    $('remindTitle').textContent = '设个重复提醒';
    $('sheetRemind').classList.add('routine-mode');

    openSheet($('sheetRemind'));

    requestAnimationFrame(function () {
      setTimeout(function () {
        padRulers();
        scrollRuler(hourRuler, RM.h);
        scrollRuler(minRuler, RM.m);
        syncRepeatChips();
        updateRoutineSub();
      }, 60);
    });
  }

  function syncRepeatChips() {
    Array.prototype.forEach.call(document.querySelectorAll('#repeatRow button.chip[data-rep]'), function (b) {
      b.className = 'chip' + (b.dataset.rep === RM.mode ? ' on' : '');
    });
    var showDate = (RM.mode === 'once' || RM.mode === 'monthly' || RM.mode === 'yearly');
    $('repDatePick').style.display = showDate ? '' : 'none';
    if (showDate && RM.repDate) {
      if (RM.mode === 'monthly') $('repDateText').textContent = RM.repDate.getDate() + '日';
      else $('repDateText').textContent = (RM.repDate.getMonth() + 1) + '月' + RM.repDate.getDate() + '日';
    }
  }

  function updateRoutineSub() {
    var at = routinePickedAt();
    var past = at > 0 && at <= Date.now() + 30000;
    var line;
    if (RM.mode === 'once') {
      line = fmtRemind(at) + ' 响一次，响过就不再提醒';
    } else {
      var rd = RM.repDate || today0();
      var extra = '';
      if (RM.mode === 'monthly') extra = '（' + rd.getDate() + '号）';
      else if (RM.mode === 'yearly') extra = '（' + (rd.getMonth() + 1) + '月' + rd.getDate() + '日）';
      line = REP_NAMES[RM.mode] + extra + ' ' + pad(RM.h) + ':' + pad(RM.m) +
        '，到点会响，之后每个周期都会响';
    }
    $('remindSub').textContent = line + (past ? '（这个时间已经过了，换一个）' : '');
    var it = RM.id ? findItem(RM.id) : null;
    $('remindClear').style.display = (it && it.repeat) ? '' : 'none';
    $('remindClear').textContent = '不要提醒';
  }

  function routinePickedAt() {
    var rd = RM.repDate || today0();
    if (RM.mode === 'once') {
      return new Date(rd.getFullYear(), rd.getMonth(), rd.getDate(), RM.h, RM.m, 0, 0).getTime();
    }
    var arg = '';
    if (RM.mode === 'monthly') arg = String(rd.getDate());
    else if (RM.mode === 'yearly') arg = (rd.getMonth() + 1) + '-' + rd.getDate();
    /* weekly 留空：取最近一个将来时刻作锚点，星期几由它定 */
    return nextOccur(RM.mode, RM.h, RM.m, arg);
  }

  function confirmRoutine() {
    var at = routinePickedAt();
    if (!at || at <= Date.now() + 30000) {
      showToast('这个时间已经过了，改一下', '', null);
      haptic('warning');
      return;
    }
    var it = RM.id ? findItem(RM.id) : null;
    if (!it) { closeSheet(); return; }

    it.repeat = RM.mode;
    it.rHour = RM.h;
    it.rMin = RM.m;
    it.rWeekday = undefined;
    it.rDay = undefined;
    it.rMonth = undefined;
    var rd = RM.repDate || today0();
    if (RM.mode === 'weekly') it.rWeekday = new Date(at).getDay();
    else if (RM.mode === 'monthly') it.rDay = rd.getDate();
    else if (RM.mode === 'yearly') { it.rMonth = rd.getMonth() + 1; it.rDay = rd.getDate(); }
    it.remindAt = at;
    save();
    native('setRepeatAlarm', it.id, it.text, at, buildRule(it));
    renderAll();
    closeSheet();
    haptic('light');

    var st = {};
    try { st = JSON.parse(native('getStatus') || '{}'); } catch (e) {}
    if (!st.notif) {
      showToast('提醒设好了，但通知没开，到点不会响', '去开', function () { native('requestNotif'); });
    } else if (!st.exact) {
      showToast('提醒设好了，但精确闹钟没允许，可能晚响', '去开', function () { native('openExactSettings'); });
    } else {
      showToast(it.repeat === 'once' ? '会提醒你一次' : '会一直提醒你，到点就响', '', null);
    }
  }

  function clearRoutine() {
    var it = RM.id ? findItem(RM.id) : null;
    if (!it) { closeSheet(); return; }
    it.repeat = null;
    it.rHour = undefined; it.rMin = undefined;
    it.rWeekday = undefined; it.rDay = undefined; it.rMonth = undefined;
    it.remindAt = null;
    save();
    native('cancelAlarm', it.id);
    renderAll();
    closeSheet();
    showToast('这条不提醒了', '', null);
  }

  function renderRoutineList(newId, switching) {
    var savedTop = el.list.scrollTop;
    el.list.innerHTML = '';
    if (switching) {
      el.list.classList.add('switching');
      setTimeout(function () { el.list.classList.remove('switching'); }, 260);
    }
    var list = currentList();
    if (!list.length) {
      var e = document.createElement('div');
      e.className = 'empty';
      e.innerHTML = '<p>这里还是空的。</p><p>写下一件每天或每周要做的事，它会一直提醒你。</p>';
      el.list.appendChild(e);
      return;
    }
    list.forEach(function (it) {
      var card = buildCard(it, it.id === newId);
      el.list.appendChild(card);
      setupExpand(card, it);
    });
    el.list.scrollTop = savedTop;
  }

  /* 恢复/重排时用本地规则算下一次（与 routinePickedAt 同口径，但参数来自 item） */
  function routinePickedAtForItem(it) {
    if (!it.repeat || it.repeat === 'once') return 0;
    var arg = '';
    if (it.repeat === 'weekly') arg = String(it.rWeekday == null ? new Date().getDay() : it.rWeekday);
    else if (it.repeat === 'monthly') arg = String(it.rDay || 1);
    else if (it.repeat === 'yearly') arg = (it.rMonth || 1) + '-' + (it.rDay || 1);
    return nextOccur(it.repeat, it.rHour, it.rMin, arg);
  }

  /* 用 Java 端的排程记录校准网页显示：杀进程/重启/错过后保持一致 */
  function syncRoutineFromNative() {
    var changed = false;
    S.items.forEach(function (it) {
      if (it.cat !== 'routine') return;
      var at = 0;
      try { at = native('getAlarmAt', it.id) || 0; } catch (e) { at = 0; }
      if (at > 0) {
        if (it.remindAt !== at) { it.remindAt = at; changed = true; }
      } else if (it.repeat && it.repeat !== 'once') {
        var next = routinePickedAtForItem(it);
        if (next > 0) {
          it.remindAt = next;
          native('setRepeatAlarm', it.id, it.text, next, buildRule(it));
          changed = true;
        }
      } else if (it.remindAt) {
        it.remindAt = null;
        changed = true;
      }
    });
    if (changed) {
      save();
      if (S.view === 'list' && S.cat === 'routine') renderList(null, false);
    }
  }

  /* 日常任务的长按菜单：复用卡片菜单，openCardMenu 内部已隐藏置顶/象限 */
  function openRoutineMenu(id) { openCardMenu(id); }

  /* ================= 卡片菜单 ================= */

  var menuId = null;

  function openCardMenu(id) {
    var it = findItem(id);
    if (!it) return;
    menuId = id;
    var isR = it.cat === 'routine';
    $('cardTitle').textContent = it.text.length > 14 ? it.text.slice(0, 14) + '…' : it.text;
    $('cardPin').style.display = isR ? 'none' : '';
    $('cardQuadrant').style.display = isR ? 'none' : '';
    $('cardPin').textContent = it.pinned ? '取消置顶' : '置顶';
    openSheet($('sheetCard'));
  }

  function togglePin() {
    var it = findItem(menuId);
    if (!it) return;
    closeSheet();

    if (it.pinned) {
      it.pinned = false;
      save();
      renderAll();
      haptic('light');
      showToast('已取消置顶', '', null);
      return;
    }

    it.pinned = true;
    var idx = S.items.indexOf(it);
    if (idx >= 0) S.items.splice(idx, 1);

    var first = -1, lastPinned = -1;
    S.items.forEach(function (x, i) {
      if (x.cat !== it.cat) return;
      if (x.pinned) lastPinned = i;
      if (first < 0) first = i;
    });
    if (lastPinned >= 0) S.items.splice(lastPinned + 1, 0, it);
    else if (first >= 0) S.items.splice(first, 0, it);
    else S.items.unshift(it);

    save();
    renderAll();
    haptic('light');
    showToast('已置顶，新记录不会插到它上面', '', null);
  }

  function cardCopy() {
    var it = findItem(menuId);
    if (!it) return;
    var ok = false;
    var b = window.NativeBridge;
    if (b && typeof b.copyText === 'function') {
      try { b.copyText(it.text); ok = true; } catch (e) { ok = false; }
    }
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      try { navigator.clipboard.writeText(it.text); ok = true; } catch (e) {}
    }
    closeSheet();
    haptic('light');
    showToast(ok ? '已复制' : '复制失败', '', null);
  }

  function cardDelete() {
    if (!menuId) return;
    closeSheet();
    removeItem(menuId);
    menuId = null;
  }

  /* 编辑已发出去的文字 */
  var editId = null;

  function cardEdit() {
    var it = findItem(menuId);
    if (!it) return;
    editId = menuId;
    $('editInput').value = it.text;
    openSheet($('sheetEdit'));
    setTimeout(function () { $('editInput').focus(); }, 300);
  }

  function editSave() {
    var it = findItem(editId);
    if (!it) { closeSheet(); return; }
    var v = $('editInput').value.trim();
    if (!v) { showToast('不能空着', '', null); return; }
    if (v === it.text) { closeSheet(); return; }

    it.text = v;
    save();

    /* 已经排了提醒的，把新的文字同步给系统闹钟，免得响的时候还是旧标题 */
    if (it.remindAt) {
      if (it.repeat) native('setRepeatAlarm', it.id, it.text, it.remindAt, buildRule(it));
      else native('setAlarm', it.id, it.text, it.remindAt);
    }

    closeSheet();
    renderAll();
    haptic('light');
    showToast('改好了', '', null);
  }

  /* ================= 设置 ================= */

  function openSettings() {
    var st = native('getStatus');
    var data = {};
    try { data = st ? JSON.parse(st) : {}; } catch (e) {}

    $('stNotif').textContent = data.notif ? '已开启' : '没开，闹钟不会弹';
    $('stNotif').style.color = data.notif ? 'var(--ink-2)' : 'var(--ink)';
    $('stExact').textContent = data.exact ? '已允许' : '未允许，可能晚几分钟';
    $('stExact').style.color = data.exact ? 'var(--ink-2)' : 'var(--ink)';
    $('stBattery').textContent = data.battery ? '不受限制' : '可能被系统限制';
    $('stBattery').style.color = data.battery ? 'var(--ink-2)' : 'var(--ink)';

    openSheet($('sheetSettings'));
  }

  /* 让用户不用等到真的到点，也能知道通知这条路通不通 */
  function testAlarm() {
    var st = {};
    try { st = JSON.parse(native('getStatus') || '{}'); } catch (e) {}
    native('setAlarm', '__test', '测试提醒：到点会响', Date.now() + 10000);
    closeSheet();
    haptic('light');
    if (!st.notif) {
      showToast('通知权限没开，测试提醒不会出现', '去开', function () { native('requestNotif'); });
    } else {
      showToast('10 秒后开始提醒，一直震到按「停止」', '', null);
    }
  }

  /* ================= 到点提醒 ================= */

  var alarmItem = null;

  function showAlarm(id) {
    var it = findItem(id);
    if (!it) {
      native('stopAlarm');
      return;
    }
    alarmItem = it;
    el.alarmTime.textContent = pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
    el.alarmCat.textContent = catOf(it.cat).name;
    el.alarmTitle.textContent = it.text;
    var isR = it.cat === 'routine';
    $('alarmLater').style.display = isR ? 'none' : '';
    $('alarmDone').textContent = isR ? '知道了' : '完成了';
    el.alarm.classList.add('on');
    native('setBackHandled', true);
  }

  function dismissAlarm(done) {
    if (alarmItem && alarmItem.cat === 'routine') {
      /* 日常任务：只停这一次响铃，下一次 Java 已排好，任务保留 */
      alarmItem = null;
      el.alarm.classList.remove('on');
      native('stopAlarm');
      native('setBackHandled', false);
      syncRoutineFromNative();
      renderAll();
      haptic('light');
      return;
    }
    if (alarmItem) {
      if (done) {
        alarmItem.done = true;
        alarmItem.remindAt = null;
        native('cancelAlarm', alarmItem.id);
        save();
        renderAll();
      } else {
        var at = Date.now() + 10 * 60000;
        alarmItem.remindAt = at;
        save();
        native('setAlarm', alarmItem.id, alarmItem.text, at);
        renderAll();
      }
    }
    alarmItem = null;
    el.alarm.classList.remove('on');
    native('stopAlarm');
    native('setBackHandled', false);
    haptic('light');
  }

  function pollNativeAlarm() {
    var id = native('takeAlarm');
    if (id) showAlarm(id);
  }

  window.__nativeAlarm = showAlarm;

  /* ================= 事件绑定 ================= */

  function bindEvents() {
    el.send.addEventListener('click', submit);
    el.input.addEventListener('input', updateSendState);
    el.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); el.input.blur(); }
    });
    el.input.addEventListener('focus', function () { el.pill.classList.add('focus'); });
    el.input.addEventListener('blur', function () { el.pill.classList.remove('focus'); });

    el.scrim.addEventListener('click', closeSheet);

    $('sortBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      S.sortMode = !S.sortMode;
      syncSortBtn();
      haptic('light');
      if (S.sortMode) showToast('按住卡片：上下调顺序，拖到上方分类可换类别', '', null);
    });

    $('themeBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      buildThemeGrid();
      openSheet($('sheetTheme'));
    });
    el.hero.addEventListener('click', function (e) {
      if (e.target.closest('.theme-dots')) return;
      if (e.target.closest('.search-btn')) return;
      if (e.target.closest('.sort-btn')) return;
      buildThemeGrid();
      openSheet($('sheetTheme'));
    });
    $('themeClose').addEventListener('click', closeSheet);

    /* 搜索 */
    el.searchBtn.addEventListener('click', openSearch);
    $('searchClose').addEventListener('click', closeSheet);
    el.searchInput.addEventListener('input', function () {
      renderSearchResults(el.searchInput.value);
    });
    el.searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeSheet(); }
    });

    $('remindCancel').addEventListener('click', closeSheet);
    $('remindOk').addEventListener('click', function () {
      if (RM.routine) confirmRoutine(); else confirmRemind();
    });
    $('remindClear').addEventListener('click', function () {
      if (RM.routine) clearRoutine(); else clearRemind();
    });

    /* 日常任务：周期选择行（选日期/每天/每周/每月/每年） */
    Array.prototype.forEach.call(document.querySelectorAll('#repeatRow button.chip[data-rep]'), function (chip) {
      chip.addEventListener('click', function () {
        RM.mode = chip.dataset.rep;
        syncRepeatChips();
        updateRoutineSub();
        haptic('light');
      });
    });
    $('repDatePick').addEventListener('click', function () {
      var b = window.NativeBridge;
      if (b && typeof b.pickDate === 'function') {
        native('pickDate', (RM.repDate || today0()).getTime());
        return;
      }
      var input = $('repDate');
      if (input.showPicker) { try { input.showPicker(); return; } catch (e) {} }
      input.click();
    });
    $('repDate').addEventListener('change', function () {
      if (!this.value) return;
      var p = this.value.split('-');
      if (p.length !== 3) return;
      var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
      if (isNaN(d.getTime())) return;
      var today = today0();
      if (d.getTime() < today.getTime()) d = today;
      RM.repDate = d;
      syncRepeatChips();
      updateRoutineSub();
    });

    Array.prototype.forEach.call($('remindDays').querySelectorAll('button.chip'), function (chip) {
      chip.addEventListener('click', function () {
        var d = today0();
        d.setDate(d.getDate() + parseInt(chip.dataset.day, 10));
        RM.date = d;
        syncRemindDays();
        updateRemindSub();
      });
    });

    /* 选日期：手机上用原生日期对话框；浏览器里退回 date 输入框 */
    $('dayPick').addEventListener('click', function () {
      var b = window.NativeBridge;
      if (b && typeof b.pickDate === 'function') {
        native('pickDate', RM.date.getTime());
        return;
      }
      var input = $('remindDate');
      if (input.showPicker) { try { input.showPicker(); return; } catch (e) {} }
      input.click();
    });

    window.__datePicked = function (ms) {
      var d = new Date(ms);
      var today = today0();
      if (d.getTime() < today.getTime()) d = today;
      var picked = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      if (RM.routine) {
        RM.repDate = picked;
        syncRepeatChips();
        updateRoutineSub();
      } else {
        RM.date = picked;
        syncRemindDays();
        updateRemindSub();
      }
    };

    $('remindDate').addEventListener('change', function () {
      if (!this.value) return;
      var p = this.value.split('-');
      if (p.length !== 3) return;
      var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
      if (isNaN(d.getTime())) return;
      var today = today0();
      if (d.getTime() < today.getTime()) d = today;
      RM.date = d;
      syncRemindDays();
      updateRemindSub();
    });

    Array.prototype.forEach.call($('remindChips').children, function (chip) {
      chip.addEventListener('click', function () {
        Array.prototype.forEach.call($('remindChips').children, function (c) { c.className = 'chip'; });
        chip.className = 'chip on';
        if (chip.dataset.m) {
          var t = new Date(Date.now() + parseInt(chip.dataset.m, 10) * 60000);
          var total = t.getHours() * 60 + t.getMinutes();
          RM.date = new Date(t.getFullYear(), t.getMonth(), t.getDate());
          RM.h = Math.floor(total / 60) % 24;
          RM.m = total % 60;
        } else {
          var d = today0();
          RM.h = parseInt(chip.dataset.t, 10);
          RM.m = 0;
          if (RM.h === 9) d.setDate(d.getDate() + 1);
          RM.date = d;
        }
        syncRemindDays();
        scrollRuler(hourRuler, RM.h);
        scrollRuler(minRuler, RM.m);
        updateRemindSub();
      });
    });

    $('cardPin').addEventListener('click', togglePin);
    $('cardCopy').addEventListener('click', cardCopy);
    $('cardEdit').addEventListener('click', cardEdit);
    $('cardQuadrant').addEventListener('click', function () {
      var id = menuId;
      closeSheet();
      if (id) openQuadPicker(id);
    });
    $('cardRemind').addEventListener('click', function () {
      var id = menuId;
      closeSheet();
      if (!id) return;
      var it = findItem(id);
      if (it && it.cat === 'routine') openRoutineSheet(id, null);
      else openRemind(id, null);
    });
    $('cardDelete').addEventListener('click', cardDelete);
    $('cardCancel').addEventListener('click', closeSheet);

    $('editCancel').addEventListener('click', closeSheet);
    $('editSave').addEventListener('click', editSave);

    $('quadCancel').addEventListener('click', closeSheet);
    Array.prototype.forEach.call(document.querySelectorAll('#sheetQuad .qp'), function (b) {
      b.addEventListener('click', function () { pickQuad(parseInt(b.dataset.q, 10)); });
    });

    $('clearOk').addEventListener('click', confirmClear);
    $('clearCancel').addEventListener('click', function () { clearTargets = null; closeSheet(); });

    $('settingsClose').addEventListener('click', closeSheet);
    $('stOpenNotif').addEventListener('click', function () { native('openNotifSettings'); });
    $('stOpenExact').addEventListener('click', function () { native('openExactSettings'); });
    $('stOpenBattery').addEventListener('click', function () { native('openBatterySettings'); });
    $('stTestAlarm').addEventListener('click', testAlarm);
    $('stClear').addEventListener('click', function () { askClearDone(true); });

    $('alarmDone').addEventListener('click', function () { dismissAlarm(true); });
    $('alarmLater').addEventListener('click', function () { dismissAlarm(false); });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { pollNativeAlarm(); syncRoutineFromNative(); }
    });

    // 长按提交键 = 带闹钟录入
    var lp2 = null;
    el.send.addEventListener('touchstart', function () {
      lp2 = setTimeout(function () {
        lp2 = null;
        var v = el.input.value.trim();
        if (!v) { showToast('先写一句，再长按 ↑', '', null); haptic('warning'); return; }
        haptic('warning');
        if (S.cat === 'routine') {
          var it = addItem(v, null);
          el.input.value = '';
          updateSendState();
          openRoutineSheet(it.id, null);
        } else {
          openRemind(null, v);
        }
      }, 460);
    }, { passive: true });
    ['touchend', 'touchcancel', 'touchmove'].forEach(function (evt) {
      el.send.addEventListener(evt, function () {
        if (lp2) { clearTimeout(lp2); lp2 = null; }
      }, { passive: true });
    });

    window.addEventListener('resize', function () {
      padRulers();
    });

    /* 拖动时禁止列表跟着滚动 */
    document.addEventListener('touchmove', function (e) {
      if (drag) e.preventDefault();
    }, { passive: false });
  }

  /* ================= 搜索 ================= */

  function openSearch() {
    el.searchInput.value = '';
    renderSearchResults('');
    openSheet(el.sheetSearch);
    setTimeout(function () { el.searchInput.focus(); }, 260);
  }

  function renderSearchResults(q) {
    var box = el.searchResults;
    box.innerHTML = '';
    q = (q || '').trim();

    if (!q) {
      var emp = document.createElement('div');
      emp.className = 'search-empty';
      emp.textContent = '还没输入关键词';
      box.appendChild(emp);
      return;
    }

    var kw = q.toLowerCase();
    var matches = S.items.filter(function (it) {
      return it.text.toLowerCase().indexOf(kw) >= 0;
    });

    if (!matches.length) {
      var ne = document.createElement('div');
      ne.className = 'search-empty';
      ne.textContent = '没找到匹配的';
      box.appendChild(ne);
      return;
    }

    matches.forEach(function (it) {
      var c = catOf(it.cat);
      var row = document.createElement('div');
      row.className = 'search-item' + (it.done ? ' done' : '');
      row.dataset.id = it.id;

      var dot = document.createElement('span');
      dot.className = 'sdot';
      dot.style.backgroundColor = c.color;

      var txt = document.createElement('span');
      txt.className = 'stxt';
      txt.innerHTML = highlightText(it.text, kw);

      var catLabel = document.createElement('span');
      catLabel.className = 'scat';
      catLabel.textContent = c.name;

      row.appendChild(dot);
      row.appendChild(txt);
      row.appendChild(catLabel);

      row.addEventListener('click', function () { jumpToItem(it.id); });
      box.appendChild(row);
    });
  }

  function escapeHtml(s) {
    return s.replace(/[<>&"']/g, function (c) {
      return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function highlightText(text, kw) {
    var lower = text.toLowerCase();
    var k = kw.toLowerCase();
    var idx = lower.indexOf(k);
    if (idx < 0) return escapeHtml(text);
    var result = [];
    var last = 0;
    while (idx >= 0) {
      if (idx > last) result.push(escapeHtml(text.slice(last, idx)));
      result.push('<mark>' + escapeHtml(text.slice(idx, idx + k.length)) + '</mark>');
      last = idx + k.length;
      idx = lower.indexOf(k, last);
    }
    if (last < text.length) result.push(escapeHtml(text.slice(last)));
    return result.join('');
  }

  function jumpToItem(id) {
    var it = findItem(id);
    if (!it) { closeSheet(); return; }

    closeSheet();

    // 切到正确的 tab
    if (it.cat !== S.cat || S.view !== 'list') {
      S.cat = it.cat;
      S.view = 'list';
      renderTabs();
      renderPct();
      syncView();
      renderList(null, true);
      syncComposerDot();
    }

    // 等 DOM 更新后滚动定位
    setTimeout(function () {
      var card = el.list.querySelector('.card[data-id="' + id + '"]');
      if (!card) return;
      var listRect = el.list.getBoundingClientRect();
      var cardRect = card.getBoundingClientRect();
      var offset = cardRect.top - listRect.top - listRect.height / 3;
      el.list.scrollBy({ top: offset, behavior: 'smooth' });
      card.classList.add('flash');
      setTimeout(function () { card.classList.remove('flash'); }, 650);
    }, 100);
  }

  /* ================= 启动 ================= */

  function boot() {
    load();
    if (!S.manual) S.theme = pickAutoTheme();
    buildThemeDots();
    buildRulers();
    padRulers();
    bindEvents();
    applyTheme(S.theme, false);
    renderAll();
    syncRoutineFromNative();
    syncSortBtn();
    updateSendState();
    el.send.classList.add('idle');
    pollNativeAlarm();
    setTimeout(pollNativeAlarm, 600);
    askNotifyOnce();
    hintOnce();
  }

  /* 第一次用的时候，提示一次"长按"这个隐藏动作 */
  function hintOnce() {
    try {
      if (localStorage.getItem('lb.hintLongPress')) return;
      localStorage.setItem('lb.hintLongPress', '1');
      setTimeout(function () { showToast('长按卡片可拖动排序、可置顶', '', null); }, 2400);
      setTimeout(function () { showToast('长按 ↑ 可以带闹钟', '', null); }, 5600);
    } catch (e) {}
  }

  /* 第一次打开时顺手把通知权限要下来 */
  function askNotifyOnce() {
    try {
      var raw = native('getStatus');
      if (!raw) return;
      var st = JSON.parse(raw);
      if (!st.notif && !localStorage.getItem('lb.askedNotif')) {
        localStorage.setItem('lb.askedNotif', '1');
        setTimeout(function () { native('requestNotif'); }, 1400);
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
