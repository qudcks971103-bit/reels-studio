/* =========================================================================
   몬스터 포획왕 V1.3.4 — 원작 5대 창 UI (STATUS · ITEM/NET · PARTY · 몬스터 관리소 · 배틀)
   사용자가 보낸 원작 iOS 캡처 5장 + 6번째 동영상 분석을 그대로 옮긴 모듈.
   · 6탭 창: STATUS / ITEM / PARTY / QUEST / NET / OPTION (원작 ui.webp 탭)
   · 아이템·몬스터볼 아이콘: APK ui_item.fbm · ui.uiart 원본 타일
   · 창 열기/닫기·탭 전환 모션, 관리소 마법진 회전·강화 별폭발
   · 배틀: 명령 크로스가 지금 차례인 아군 옆으로 붙고, 말풍선·감정표현·타격 이펙트
   ========================================================================= */
(function () {
  const A = window.MK130API;
  if (!A) return;
  const $ = A.$, el = A.el;
  const S = () => A.S;
  const K = A.EL_KR, GC = A.GRADE_COLOR;
  const ELK = ['water', 'fire', 'wood', 'wind'];
  const ELTINT = { water: '#4fb8f0', fire: '#ff6a4a', wood: '#57c86a', wind: '#ffd75e', light: '#fff1a8', dark: '#b06cff', earth: '#c9a86a' };
  const TABS = [['status', 'STATUS'], ['item', 'ITEM'], ['party', 'PARTY'], ['quest', 'QUEST'], ['net', 'NET'], ['option', 'OPTION']];
  const BALL_VER = '1.3.4';

  const UI_IMG = new Image();
  UI_IMG.src = 'assets/ui/ui.webp?v=' + BALL_VER;

  function UAR(k) { return A.UAR[k]; }
  function spr(k, scale, cls) {
    const r = UAR(k);
    const d = document.createElement('div');
    d.className = 'sp ' + (cls || '');
    if (r) {
      d.style.cssText = 'background-position:' + (-r[0]) + 'px ' + (-r[1]) + 'px;width:' + r[2] + 'px;height:' + r[3] + 'px;';
      if (scale && scale !== 1) { d.style.transform = 'scale(' + scale + ')'; d.style.transformOrigin = '50% 50%'; }
    }
    return d;
  }
  function stat() { const s = S(); if (!s.stat) s.stat = { combine: 0, plus: 0, catch: 0 }; return s.stat; }
  function all() { const s = S(); return (s.party || []).concat(s.box || []); }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function lead() { return S().party[0] || all()[0] || { no: 1, lv: 1, exp: 0, hp: 1, sp: 5 }; }
  const GRADE_KR = { common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE', special: 'SPECIAL', legend: 'LEGEND', god: 'GOD' };
  /* V1.4.9 — 등급 라벨은 글자가 아니라 원작 비트맵이다.
     ui_window.fbm 타일4(297×10)의 6단어를 잘라 ui.webp 에 gr_<등급> 으로 넣었다(등급색이 그림에 박혀 있음).
     원작 화면은 720 폭 게임을 854 로 보여 주므로 854/720 = 1.19배로 그린다(데미지 글리프와 같은 기준). */
  function gradeDiv(g, scale) {
    const key = 'gr_' + (g || 'common');
    const r = UAR(key);
    const d = document.createElement('div');
    d.className = 'pt-grade g-' + g + ' sp';
    d.setAttribute('data-grade', g || 'common');
    if (r) {
      d.style.backgroundPosition = (-r[0]) + 'px ' + (-r[1]) + 'px';
      d.style.width = r[2] + 'px';
      d.style.height = r[3] + 'px';
      d.style.transform = 'scale(' + (scale || 1.19) + ')';
    } else {
      d.textContent = GRADE_KR[g] || String(g).toUpperCase();
    }
    return d;
  }
  /* 원작 몬스터볼 — 속성색 광택 볼 (ui.uiart it_ball_normal 을 바탕으로 색만 입힌다) */
  function monsterBall(el2, size) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size * 2;
    cv.style.width = size + 'px'; cv.style.height = size + 'px';
    cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d');
    const W = cv.width, c = W / 2, R = W * 0.44;
    const col = ELTINT[el2] || '#ff6a4a';
    const dark = shade(col, -0.42), light = shade(col, 0.32);
    g.clearRect(0, 0, W, W);
    // 몸통
    const grd = g.createRadialGradient(c - R * 0.3, c - R * 0.42, R * 0.15, c, c, R);
    grd.addColorStop(0, light); grd.addColorStop(0.62, col); grd.addColorStop(1, dark);
    g.fillStyle = grd;
    g.beginPath(); g.arc(c, c, R, 0, 6.3); g.fill();
    // 검은 띠
    g.fillStyle = '#12161d';
    g.fillRect(c - R, c - R * 0.13, R * 2, R * 0.26);
    // 가운데 버튼
    g.fillStyle = '#e9eef6'; g.beginPath(); g.arc(c, c, R * 0.24, 0, 6.3); g.fill();
    g.fillStyle = '#12161d'; g.beginPath(); g.arc(c, c, R * 0.155, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(c - R * 0.05, c - R * 0.05, R * 0.06, 0, 6.3); g.fill();
    // 외곽선
    g.strokeStyle = '#0a0e14'; g.lineWidth = Math.max(1, W * 0.045);
    g.beginPath(); g.arc(c, c, R, 0, 6.3); g.stroke();
    // 광택
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath(); g.ellipse(c - R * 0.34, c - R * 0.46, R * 0.26, R * 0.16, -0.6, 0, 6.3); g.fill();
    return cv;
  }
  function shade(hex, k) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
    let r = (n >> 16) & 255, g2 = (n >> 8) & 255, b = n & 255;
    const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
    return 'rgb(' + f(r) + ',' + f(g2) + ',' + f(b) + ')';
  }

  function ballChip() {
    const r = UAR('it_ball_normal');
    const d = document.createElement('i');
    d.className = 'b';
    d.style.backgroundImage = 'url(assets/ui/ui.webp?v=' + BALL_VER + ')';
    d.style.backgroundRepeat = 'no-repeat';
    if (r) { d.style.backgroundPosition = (-r[0]) + 'px ' + (-r[1]) + 'px'; d.style.width = r[2] + 'px'; d.style.height = r[3] + 'px'; }
    d.style.marginRight = '4px';
    return d.outerHTML;
  }

  function slotFrame(el2, size, cls) {
    const r = UAR('slot_' + (el_ok(el2) ? el2 : 'white'));
    const d = document.createElement('div');
    d.className = 'fr ' + (cls || '');
    if (r) {
      d.style.backgroundPosition = (-r[0]) + 'px ' + (-r[1]) + 'px';
      d.style.backgroundSize = 'auto';
      const sc = size / Math.max(r[2], r[3]);
      d.style.transform = 'scale(' + sc.toFixed(3) + ')';
      d.style.transformOrigin = '0 0';
      d.style.width = r[2] + 'px'; d.style.height = r[3] + 'px';
      d.style.left = '0'; d.style.top = '0';
    }
    return d;
  }
  function el_ok(e) { return ['water', 'fire', 'wood', 'wind', 'light', 'dark'].indexOf(e) >= 0; }

  function heroPortrait(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const paint = () => {
      g.clearRect(0, 0, w, h);
      const r = UAR('face_hero');
      if (r && UI_IMG.complete) {
        const sc = Math.min(w / r[2], (h * 0.92) / r[3]);
        const dw = r[2] * sc, dh = r[3] * sc;
        g.imageSmoothingEnabled = false;
        g.drawImage(UI_IMG, r[0], r[1], r[2], r[3], (w - dw) / 2, h - dh * 0.94, dw, dh);
        return;
      }
      const fr = (A.AT.hero['0'] || {}).f;
      if (!fr || !A.IMG.art) return;
      const f = fr[0];
      const sc = 4.6;
      const dw = f[2] * sc, dh = f[3] * sc;
      g.drawImage(A.IMG.art, f[0], f[1], f[2], f[3], (w - dw) / 2, h - dh * 0.94, dw, dh);
    };
    paint();
    if (!UI_IMG.complete) UI_IMG.addEventListener('load', paint, { once: true });
    return cv;
  }

  /* ------------------------------------------------------------ 나레이션 */
  let narrTimer = null;
  function narr(t, keep) {
    const n = document.querySelector('#mkUI .mk-narr');
    if (!n) return;
    n.querySelector('span').textContent = t || '';
    n.classList.remove('hide');
    n.classList.remove('narr-in'); void n.offsetWidth; n.classList.add('narr-in');
    clearTimeout(narrTimer);
    if (!keep) narrTimer = setTimeout(() => { const u = $('#mkUI'); if (u && u.classList.contains('on')) narr(DEFAULT_NARR[UI130.cur] || ''); }, 3200);
  }
  const DEFAULT_NARR = {
    status: '오늘도 몬스터들과 함께 — 파티를 살펴보자',
    item: '가방을 정리했습니다. 쓸 아이템은 OK로 사용',
    party: '몬스터의 능력치와 스킬을 확인했습니다',
    quest: '의뢰 목록을 확인했습니다',
    net: '상점입니다. 골드로 물건을 살 수 있습니다',
    option: '환경설정',
  };

  /* ============================================================ UI130 */
  const UI130 = {
    cur: 'status', page: 0, sel: 0, tabIndex: 0, open_: false, ipage: 0, isel: 0,
    list: [], itemList: [], itemSel: 0, itemPage: 0,

    init() {
      this.build();
      this.rebindFieldKeys();
      this.patchPanels();
      this.patchBattle();
      window.addEventListener('resize', () => { if (this.open_) this.placeCross(); });
      document.addEventListener('keydown', (e) => {
        if (!this.open_) return;
        if (e.key === 'Escape') { this.clr(); }
        else if (e.key === 'Enter') { this.ok(); }
        else if (e.key === 'ArrowLeft') { this.left(); }
        else if (e.key === 'ArrowRight') { this.right(); }
      });
    },

    build() {
      const host = $('#app') || document.body;
      const box = el(`<div id="mkUI" class="hide">
        <div class="mk-scrim"></div>
        <div class="mk-win">
          <div class="mk-tabs"></div>
          <div class="mk-frame">
            <div class="mk-head"></div>
            <div class="mk-body"></div>
          </div>
        </div>
        <div id="mkMng"><div class="mng-win">
          <div class="mng-title">몬스터 관리소</div>
          <div class="mng-body"></div>
        </div></div>
        <button class="mk-arrow l" aria-label="이전">◀</button>
        <button class="mk-arrow r" aria-label="다음">▶</button>
        <button class="circ mk-key clr"><span class="sp" data-sp="key_clr"></span></button>
        <button class="circ ok mk-key ok"><span class="sp" data-sp="key_ok"></span></button>
        <div class="mk-narr"><span></span></div>
      </div>`);
      host.appendChild(box);
      this.$ui = box;
      // 탭
      const tb = box.querySelector('.mk-tabs');
      TABS.forEach(([k, lb], i) => {
        const b = document.createElement('button');
        b.className = 'mk-tab';
        b.dataset.k = k;
        const ic = document.createElement('div');
        ic.className = 'ic';
        const r = UAR('tab_' + k + '_off');
        if (r) { ic.style.backgroundPosition = (-r[0]) + 'px ' + (-r[1]) + 'px'; ic.style.width = r[2] + 'px'; ic.style.height = r[3] + 'px'; }
        ic.style.transform = 'scale(.84)';
        b.appendChild(ic);
        const l = document.createElement('div'); l.className = 'lb'; l.textContent = lb; b.appendChild(l);
        b.onclick = () => { A.Audio2.sfx('select'); this.open(k, true); };
        tb.appendChild(b);
      });
      this.refreshTabs();
      box.querySelector('.mk-scrim').onclick = () => { /* 창 밖 터치로 닫지 않는다 (원작은 CLR) */ };
      box.querySelector('.mk-key.clr').onclick = () => { A.Audio2.sfx('select'); this.clr(); };
      box.querySelector('.mk-key.ok').onclick = () => { A.Audio2.sfx('select'); this.ok(); };
      box.querySelector('.mk-arrow.l').onclick = () => { A.Audio2.sfx('select'); this.left(); };
      box.querySelector('.mk-arrow.r').onclick = () => { A.Audio2.sfx('select'); this.right(); };
      // CLR/OK 버튼 크기
      const clr = box.querySelector('.mk-key.clr'), ok = box.querySelector('.mk-key.ok');
      clr.style.width = clr.style.height = '48px';
      ok.style.width = ok.style.height = '54px';
      document.querySelectorAll('#mkUI .sp[data-sp]').forEach((n) => {
        const c = A.spCss(n.dataset.sp);
        if (c) n.style.cssText += ';' + c;
      });
    },

    /* 필드 MENU 키 → 원작 캐릭터 창(STATUS) */
    rebindFieldKeys() {
      const old = $('#btnMenu');
      if (!old) return;
      const btn = old.cloneNode(true);
      old.parentNode.replaceChild(btn, old);
      btn.onclick = () => { A.Audio2.sfx('select'); this.open('status'); };
      const paint = btn.querySelector('.sp');
      if (paint) { const c = A.spCss('key_menu'); if (c) paint.style.cssText += ';' + c; }
    },

    refreshTabs() {
      const box = this.$ui; if (!box) return;
      box.querySelectorAll('.mk-tab').forEach((b) => {
        const on = b.dataset.k === this.cur;
        b.classList.toggle('on', on);
        const ic = b.querySelector('.ic');
        const r = UAR('tab_' + b.dataset.k + (on ? '_on' : '_off'));
        if (r) { ic.style.backgroundPosition = (-r[0]) + 'px ' + (-r[1]) + 'px'; ic.style.width = r[2] + 'px'; ic.style.height = r[3] + 'px'; }
      });
    },

    /* ---------------------------------------------------------- 열기 / 닫기 */
    open(name, fromTab) {
      const prev = this.cur;
      const wasOpen = this.open_;
      this.cur = name;
      this.page = 0; this.itemPage = 0; this.itemSel = 0; this.sel = 0;
      $('#panel').classList.add('hide');
      $('#detail').classList.add('hide');
      $('#mkMng').classList.remove('on');
      this.$ui.classList.remove('hide');
      this.$ui.classList.add('on');
      this.open_ = true;
      if (!wasOpen) {
        this.$ui.classList.remove('closing');
        this.$ui.classList.add('opening');
        setTimeout(() => this.$ui.classList.remove('opening'), 210);
      }
      // 나레이션·화살표 표시
      this.$ui.querySelector('.mk-narr').classList.remove('hide');
      const hasPages = ['item', 'net', 'party'].indexOf(name) >= 0;
      this.$ui.querySelector('.mk-arrow.l').classList.toggle('hidearrow', !hasPages);
      this.$ui.querySelector('.mk-arrow.r').classList.toggle('hidearrow', !hasPages);
      this.refreshTabs();
      this.render();
      narr(DEFAULT_NARR[name] || '', true);
      // 탭 전환 모션 (좌우 슬라이드)
      if (fromTab && prev !== name) {
        const body = this.$ui.querySelector('.mk-body');
        const dir = TABS.findIndex((t) => t[0] === name) > TABS.findIndex((t) => t[0] === prev) ? 'slide-l' : 'slide-r';
        body.classList.remove('slide-l', 'slide-r'); void body.offsetWidth; body.classList.add(dir);
      }
    },

    close() {
      if (!this.open_) return;
      this.open_ = false;
      this.$ui.classList.add('closing');
      setTimeout(() => {
        this.$ui.classList.remove('on', 'closing');
        this.$ui.classList.add('hide');
      }, 130);
      $('#mkMng').classList.remove('on');
      A.Audio2.sfx('select');
    },

    clr() {
      if ($('#mkMng').classList.contains('on')) { MNG.back(); return; }
      this.close();
    },

    ok() {
      if ($('#mkMng').classList.contains('on')) { MNG.ok(); return; }
      const n = this.$ui.querySelector('.mk-key.ok');
      if (n) { n.style.transform = 'scale(.92)'; setTimeout(() => { n.style.transform = ''; }, 110); }
      if (this.cur === 'item' || this.cur === 'net') this.itemOk();
      else if (this.cur === 'party') this.partyOk();
      else if (this.cur === 'status') { narr('조합 · 강화는 아래 버튼에서 고를 수 있습니다'); }
      else narr('OK');
    },

    left() { if ($('#mkMng').classList.contains('on')) { MNG.page(-1); return; } this.pageBy(-1); },
    right() { if ($('#mkMng').classList.contains('on')) { MNG.page(1); return; } this.pageBy(1); },

    pageBy(d) {
      if (this.cur === 'item' || this.cur === 'net') {
        const maxP = Math.max(0, Math.ceil(this.itemList.length / 18) - 1);
        const np = A.clamp(this.itemPage + d, 0, maxP);
        if (np !== this.itemPage) { this.itemPage = np; this.itemSel = np * 18; this.render(true); }
        return;
      }
      if (this.cur === 'party') {
        const n = all().length;
        const maxP = Math.max(0, Math.ceil(n / 6) - 1);
        const np = A.clamp(this.page + d, 0, maxP);
        if (np !== this.page) { this.page = np; this.sel = Math.min(np * 6, n - 1); this.render(true, d); }
        return;
      }
      // 탭 이동
      const i = TABS.findIndex((t) => t[0] === this.cur);
      const ni = A.clamp(i + d, 0, TABS.length - 1);
      if (ni !== i) { A.Audio2.sfx('select'); this.open(TABS[ni][0], true); }
    },

    /* ---------------------------------------------------------- 렌더 */
    render(slide, dir) {
      const body = this.$ui.querySelector('.mk-body');
      const head = this.$ui.querySelector('.mk-head');
      head.innerHTML = '';
      body.innerHTML = '';
      head.style.display = this.cur === 'status' ? 'flex' : 'none';
      if (this.cur === 'status') { this.headStatus(head); this.bodyStatus(body); }
      else if (this.cur === 'item') this.bodyItem(body, false);
      else if (this.cur === 'net') this.bodyItem(body, true);
      else if (this.cur === 'party') this.bodyParty(body, slide, dir);
      else if (this.cur === 'quest') this.bodyQuest(body);
      else this.bodyOption(body);
    },

    headStatus(head) {
      const s = S();
      const ps = (s.party || []).slice(0, 4);
      for (let i = 0; i < 4; i++) {
        const d = document.createElement('div');
        d.className = 'hd-slot' + (ps[i] ? '' : ' empty');
        if (ps[i]) d.appendChild(A.monCanvas(ps[i].no, false, 28, 0, 0));
        head.appendChild(d);
      }
      const who = el('<div class="who"><b>' + (s.title || '수련생') + '</b><span>' + (s.name || '루엔') + '</span></div>');
      head.appendChild(who);
    },

    bodyStatus(body) {
      const s = S();
      const L = lead();
      const wrap = el('<div class="st-wrap"></div>');
      const hero = el('<div class="st-hero"></div>');
      hero.appendChild(heroPortrait(112, 236));
      const eic = el('<i class="el"></i>');
      eic.style.backgroundImage = 'url(assets/ui/apk_el_' + (A.monOf(L.no).element || 'fire') + '.png?v=' + BALL_VER + ')';
      hero.appendChild(eic);
      wrap.appendChild(hero);

      const right = el('<div class="st-right"></div>');
      const lvNeed = A.expNeed(s.lv || 1);
      const rows = el('<div class="st-rows">' +
        '<div class="st-row"><b>LEVEL</b><span>' + (s.lv || 1) + '</span></div>' +
        '<div class="st-row"><b>PARTY</b><span>' + (s.party.length) + '/11</span></div>' +
        '<div class="st-row"><b>RANK</b><span>' + (s.rank || 99) + '</span></div>' +
        '<div class="st-row"><b>EXP</b><span>' + fmt(s.exp || 0) + '/' + fmt(lvNeed) + '</span></div></div>');
      right.appendChild(rows);

      const st = stat();
      const caught = Object.values(s.dex || {}).filter((d) => d.caught).length;
      const cnt = el('<div class="st-cnt"></div>');
      const mk = (lb, n, fn) => {
        const b = el('<button class="st-btn">' + lb + '<i></i><em>' + n + '</em></button>');
        b.querySelector('i').style.setProperty('--w', '0');
        b.onclick = () => { A.Audio2.sfx('select'); fn(); };
        return b;
      };
      cnt.appendChild(mk('조합', st.combine || 0, () => this.openManage('combine')));
      cnt.appendChild(mk('강화', st.plus || 0, () => this.openManage('enhance')));
      cnt.appendChild(mk('포획', caught, () => narr('포획은 배틀에서 CAPTURE 키로!')));
      right.appendChild(cnt);

      const pt = el('<div class="st-point"><b>POINT</b><div class="bar"><i></i></div><span>' + (s.point || 12) + '</span></div>');
      const pct = A.clamp((s.point || 12) / 100 * 100, 0, 100);
      pt.querySelector('i').style.width = pct + '%';
      right.appendChild(pt);

      const elbox = el('<div class="st-el"></div>');
      ELK.forEach((k) => {
        const lv = 1 + ((s.boost && s.boost[k]) || 0);
        const row = el('<div class="st-elrow"><i class="ic"></i><div class="bar"><i></i></div><em>Lv. ' + lv + '</em></div>');
        const ic = row.querySelector('.ic');
        ic.style.backgroundImage = 'url(assets/ui/apk_el_' + k + '.png?v=' + BALL_VER + ')';
        row.querySelector('.bar i').style.width = A.clamp(lv * 18, 8, 100) + '%';
        elbox.appendChild(row);
      });
      right.appendChild(elbox);
      right.appendChild(el('<div class="st-fill"></div>'));
      wrap.appendChild(right);
      body.appendChild(wrap);
    },

    /* ---------------------------------------------------------- ITEM / NET */
    collectItems(shop) {
      const s = S();
      const list = (A.MKI.items || []).filter((it) => (shop ? it.price > 0 && it.cat !== 'quest' : (s.items[it.k] || 0) > 0));
      const ORDER = { hp: 0, sp: 1, full: 2, cure: 3, fullcure: 4, revive: 5, boost: 6, feed: 6, equip: 6, plus: 7, ball: 8, mat: 9, material: 10, quest: 11 };
      list.sort((a, b) => (ORDER[a.cat] || 9) - (ORDER[b.cat] || 9) || (a.icon || 0) - (b.icon || 0));
      return list;
    },

    bodyItem(body, shop) {
      const s = S();
      this.itemList = this.collectItems(shop);
      const maxP = Math.max(0, Math.ceil(this.itemList.length / 18) - 1);
      if (this.itemPage > maxP) this.itemPage = maxP;
      const start = this.itemPage * 18;
      const pageItems = this.itemList.slice(start, start + 18);
      if (this.itemSel < start || this.itemSel >= start + pageItems.length) this.itemSel = start;

      const wrap = el('<div class="it-wrap"></div>');
      const grid = el('<div class="it-grid"></div>');
      for (let i = 0; i < 18; i++) {
        const it = pageItems[i];
        const idx = start + i;
        const cell = el('<div class="it-slot' + (it ? '' : ' empty') + (idx === this.itemSel && it ? ' sel' : '') + '"></div>');
        if (it) {
          const ic = A.itmDiv(it.k);
          ic.style.transform = 'scale(2.15)'; ic.style.filter = 'brightness(1.12)';
          ic.style.margin = '0';
          cell.appendChild(ic);
          const n = shop ? it.price : (s.items[it.k] || 0);
          cell.appendChild(el('<span class="n">' + (shop ? fmt(n) : n) + '</span>'));
          if (shop) cell.appendChild(el('<span class="e">G</span>'));
          cell.onclick = () => {
            if (this.itemSel !== idx) { this.itemSel = idx; A.Audio2.sfx('select'); this.render(); }
            else this.itemOk();
          };
        }
        grid.appendChild(cell);
      }
      wrap.appendChild(grid);

      const side = el('<div class="it-side"><i class="ar up"></i><div class="trk"><i></i></div><i class="ar dn"></i></div>');
      const total = Math.max(1, Math.ceil(this.itemList.length / 18));
      const trk = side.querySelector('.trk i');
      trk.style.height = Math.max(18, 100 / total) + '%';
      trk.style.top = (this.itemPage / total * 100) + '%';
      side.querySelector('.ar.up').onclick = () => this.pageBy(-1);
      side.querySelector('.ar.dn').onclick = () => this.pageBy(1);
      grid.appendChild(side);

      const cnt = el('<div class="it-count"><div class="own">' + ballChip() + this.itemList.length + '/34</div>' +
        '<div class="gold"><i></i>' + fmt(s.gold) + '</div></div>');
      wrap.appendChild(cnt);

      const cur = this.itemList[this.itemSel] || null;
      this._curItem = cur;
      const desc = el('<div class="it-desc"></div>');
      if (cur) {
        const n = shop ? cur.price : (s.items[cur.k] || 0);
        desc.appendChild(el('<div class="t1">[ <b>' + cur.name + '</b> × ' + n + ' ]' + (shop ? ' <b>' + fmt(cur.price) + ' G</b>' : '') + '</div>'));
        const ef = A.itemEffectText(cur);
        desc.appendChild(el('<div class="t2">✦ ' + (ef || cur.desc || '설명 없음') + '</div>'));
      } else {
        desc.appendChild(el('<div class="t1">[ 비어 있음 ]</div><div class="t2 off">아이템을 고르면 설명이 표시됩니다</div>'));
      }
      wrap.appendChild(desc);
      body.appendChild(wrap);
    },

    itemOk() {
      const cur = this._curItem;
      if (!cur) return;
      const shop = this.cur === 'net';
      const s = S();
      if (shop) {
        if (s.gold < cur.price) return narr('골드가 부족합니다');
        s.gold -= cur.price;
        s.items[cur.k] = (s.items[cur.k] || 0) + 1;
        A.Audio2.sfx('select'); A.save(); A.UI.hud();
        narr(cur.name + '을(를) 샀습니다 · -' + fmt(cur.price) + ' G');
        this.render();
        return;
      }
      if (!cur.use) {
        if (cur.cat === 'equip') narr(cur.name + ' · 장비는 PARTY 창의 EQUIP 버튼에서 장착합니다');
        else narr(cur.name + ' · 지금은 쓸 수 없는 아이템입니다');
        return;
      }
      this.pickTarget(cur);
    },

    /* 아이템 사용 대상 고르기 (같은 창 안에 목록) */
    pickTarget(it) {
      const body = this.$ui.querySelector('.mk-body');
      const s = S();
      body.innerHTML = '';
      const wrap = el('<div class="it-wrap"></div>');
      const hd = el('<div class="it-desc" style="min-height:auto"><div class="t1">[ <b>' + it.name + '</b> × ' + (s.items[it.k] || 0) + ' ]</div>' +
        '<div class="t2">✦ ' + (A.itemEffectText(it) || it.desc) + ' · 사용할 몬스터를 고르세요</div></div>');
      wrap.appendChild(hd);
      const list = el('<div class="pt-list" style="flex:1;overflow:auto;display:flex;flex-direction:column;gap:3px"></div>');
      all().forEach((m, i) => {
        const mon = A.monOf(m.no);
        const mx = A.maxHp(m);
        const row = el('<div class="pt-row" style="display:flex;align-items:center;gap:5px;padding:2px;background:rgba(10,24,38,.8);box-shadow:inset 0 0 0 1px #2b4767"></div>');
        row.appendChild(A.monCanvas(m.no, false, 30, 0, 0));
        row.appendChild(el('<div style="flex:1"><div style="font-size:11px;color:#fff">' + A.monName(m) + ' <span style="color:#9fc4e8">Lv.' + m.lv + (i < s.party.length ? ' · 파티' : ' · 박스') + '</span></div>' +
          '<div style="font-size:10px;color:#9fc4e8">HP ' + m.hp + '/' + mx + ' · SP ' + (m.sp == null ? A.maxSp(m) : m.sp) + '/' + A.maxSp(m) + '</div></div>'));
        row.onclick = () => {
          if ((s.items[it.k] || 0) <= 0) return narr('아이템이 없습니다');
          const ok = A.applyItemToMon(it, it.k, m, null);
          if (!ok) return narr('지금은 효과가 없습니다');
          s.items[it.k] -= 1;
          A.Audio2.sfx('levelup'); A.save(); A.UI.hud();
          narr(it.name + ' 사용 · ' + A.monName(m));
          this.render();
        };
        list.appendChild(row);
      });
      wrap.appendChild(list);
      body.appendChild(wrap);
    },

    /* ---------------------------------------------------------- PARTY */
    bodyParty(body, slide, dir) {
      const s = S();
      const list = all();
      const maxP = Math.max(0, Math.ceil(list.length / 6) - 1);
      if (this.page > maxP) this.page = maxP;
      const start = this.page * 6;
      if (this.sel < start || this.sel >= start + 6) this.sel = start;
      const pageList = list.slice(start, start + 6);

      const wrap = el('<div class="pt-wrap"></div>');
      const balls = el('<div class="pt-balls' + (slide ? ' pt-slide' : '') + '"></div>');
      for (let i = 0; i < 6; i++) {
        const m = pageList[i];
        const idx = start + i;
        if (!m) { balls.appendChild(el('<div class="pt-ball empty"></div>')); continue; }
        const mon = A.monOf(m.no);
        const b = el('<div class="pt-ball' + (idx === this.sel ? ' on' : '') + (i < s.party.length ? ' used' : '') + '"></div>');
        /* V1.4.9 — 칸 테두리는 속성색이 아니라 **등급색**이다.
           원작 Menu_Party_DrawBall(0x74195) 이 Ball_stdGradeRGB(0x27d75) 색으로 30×30 둥근 사각 테두리를 그린다.
           → RARE 개체 칸은 주황(#fd7139) 링이 둘러 "주황 불"처럼 번진다(R3 캡처·EP2 5:44 대조). */
        b.style.setProperty('--fc', GC[mon.grade] || '#3c5166');
        if (m.plus) b.appendChild(el('<span class="plus">+</span>'));   /* 원작 Menu_winDrawIcon19(강화 +) */
        b.appendChild(monsterBall(mon.element, 30));
        b.onclick = () => {
          A.Audio2.sfx('select');
          if (this.sel === idx) this.partyOk(); else { this.sel = idx; this.render(); }
        };
        balls.appendChild(b);
      }
      const bar = el('<div class="it-side" style="position:static;height:52px;width:10px;margin-left:auto"><i class="ar up"></i><div class="trk"><i></i></div><i class="ar dn"></i></div>');
      bar.querySelector('.ar.up').onclick = () => this.pageBy(-1);
      bar.querySelector('.ar.dn').onclick = () => this.pageBy(1);
      const t2 = Math.max(1, Math.ceil(list.length / 6));
      bar.querySelector('.trk i').style.height = Math.max(20, 100 / t2) + '%';
      bar.querySelector('.trk i').style.top = (this.page / t2 * 100) + '%';
      balls.appendChild(bar);
      wrap.appendChild(balls);

      const cnt = el('<div class="pt-count">' + ballChip() + list.length + '/100' +
        '<div class="p"><b>PARTY</b>' + s.party.length + '/11</div></div>');
      wrap.appendChild(cnt);

      const m = list[this.sel];
      const det = el('<div class="pt-detail"></div>');
      if (!m) {
        det.appendChild(el('<div style="flex:1;display:flex;align-items:center;justify-content:center;color:#8fa4bb">보관한 몬스터가 없습니다</div>'));
      } else {
        const mon = A.monOf(m.no);
        const mx = A.maxHp(m);
        const left = el('<div class="pt-left"></div>');
        left.appendChild(el('<div class="aura"></div>'));
        left.appendChild(A.monCanvas(m.no, false, 88, 0, 0));
        const gs = el('<div class="pt-gauges"></div>');
        gs.appendChild(el('<div class="pt-g"><b>HP</b><div class="bar"><i style="width:' + Math.round(Math.max(0, m.hp) / mx * 100) + '%"></i></div><em>' + m.hp + '/' + mx + '</em></div>'));
        const spm = A.maxSp(m);
        const spv = m.sp == null ? spm : m.sp;
        gs.appendChild(el('<div class="pt-g sp"><b>SP</b><div class="bar"><i style="width:' + Math.round(spv / spm * 100) + '%"></i></div><em>' + spv + '/' + spm + '</em></div>'));
        left.appendChild(gs);
        det.appendChild(left);

        const right = el('<div class="pt-right"></div>');
        const top = el('<div class="pt-top"></div>');
        top.appendChild(gradeDiv(mon.grade));
        /* 원작 정보판 첫 줄: 왼쪽 = 등급 비트맵, 오른쪽 = "<지능> / <종족명>" 두 줄 오른쪽 정렬(R3·EP2 5:44) */
        const ab = A.abilOf(m);
        top.appendChild(el('<div class="pt-name">' + (ab ? '<i>' + ab + '</i>' : '') + '<b>' + A.monName(m) + '</b></div>'));
        right.appendChild(top);

        const stt = el('<div class="pt-stats">');
        const prow = (a, av, b, bv) => '<div class="pt-s"><b>' + a + '</b><span>' + av + '</span></div>' +
          '<div class="pt-s"><b>' + b + '</b><span>' + bv + '</span></div>';
        const need = A.expNeed(m.lv || 1);
        const partyIdx = s.party.indexOf(m) + 1;
        stt.innerHTML = prow('LEVEL', m.lv, 'BRAIN', (m.brain == null ? Math.min(25, (m.lv || 1) * 5) : m.brain) + '/25') +
          prow('PARTY', partyIdx > 0 ? partyIdx : '-', 'EXP', fmt(m.exp || 0) + '/' + fmt(need)) +
          prow('FOOD', (m.food == null ? 100 : m.food), 'FEEL', (m.feel || 0) + '/999');
        right.appendChild(stt);

        const st2 = el('<div class="pt-stats" style="margin-top:2px;border-top:1px solid #2b4767;padding-top:2px">');
        const plus = m.plus || 0;
        const S1 = (k) => A.statOf(mon, k, m.lv, plus, m.ab, m.sv, m);
        st2.innerHTML = prow('ATK', S1('atk'), 'DEF', S1('defense')) +
          prow('MATK', S1('matk'), 'MDEF', S1('mdef')) +
          prow('HP', mx, 'SPD', S1('spd'));
        right.appendChild(st2);

        const sk = el('<div class="pt-skills"></div>');
        const parts = (mon.skill || '').split('/');
        sk.appendChild(el('<div class="pt-sk"><b>ACTIVE SKILL</b><span>✦ ' + (parts[0] || '없음') + '</span></div>'));
        /* ⑬ 패시브 6슬롯 — 원작 개체 레코드 +0x09~+0x14 (`Ball_stdPassive` 0x281b8). 슬롯 0 은 종족 패시브. */
        const pslots = A.psOf(m) || [];
        const plist = [];
        pslots.forEach((p) => {
          const lv = p ? (p[1] | 0) : 0, id = p ? (p[0] | 0) : 0;
          const r = lv > 0 ? (A.PSK || [])[id] : null;
          if (r) plist.push('✦ ' + r.n + (lv > 1 ? ' Lv.' + lv : ''));
        });
        sk.appendChild(el('<div class="pt-sk ps"><b>PASSIVE SKILL</b><span>' + (plist.length ? plist.join(' / ') : '없음') + '</span></div>'));
        right.appendChild(sk);
        det.appendChild(right);
      }
      wrap.appendChild(det);

      /* ⑬ EQUIP — 원작 PARTY 창 아래 버튼(`msg.fxt` 173 장비장착). 누르면 장비 창이 열린다.
         착용 중인 장비 이름은 버튼 옆 빈 띠에 작게 적는다(원작 msg.fxt 149 `[ 장비없음 ]`). */
      const eq = el('<button class="pt-equip">EQUIP</button>');
      const curM = all()[this.sel];
      if (curM) {
        const eqt = A.equipOf(curM);
        const lb = el('<div>' + (eqt ? '장비 ' + eqt.n + ' (' + A.equipEffectText(curM.eq - 1) + ')' : '[ 장비없음 ]') + '</div>');
        lb.style.cssText = 'position:absolute;left:8px;bottom:4px;max-width:214px;font-size:10px;color:#dff2ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none';
        wrap.appendChild(lb);
      }
      eq.onclick = () => { if (curM) { A.Audio2.sfx('select'); this.equipWin(curM); } else this.partyOk(); };
      wrap.appendChild(eq);
      body.appendChild(wrap);
    },

    /* ---------------------------------------------------------- 장비 (V1.5.8 · ⑬)
       원작 PARTY 창 EQUIP 버튼 → 장비장착/장비해제 창(msg.fxt 167·168·173·174·149).
       장착하면 가방에서 1개 줄고(`Ball_stdEquipOn` 0x29e78 → Item_stdDel — 효과음 122),
       해제하면 가방으로 돌아온다(`Ball_stdEquipOff` 0x29e34 → Item_stdAdd). */
    equipWin(m) {
      const s = S();
      const body = this.$ui.querySelector('.mk-body');
      body.innerHTML = '';
      const wrap = el('<div class="it-wrap"></div>');
      const cur = A.equipOf(m);
      wrap.appendChild(el('<div class="it-desc" style="min-height:auto;flex:0 0 auto;height:auto;overflow:visible">' +
        '<div class="t1">[ <b>장비장착</b> ] ' + A.monName(m) + '</div>' +
        '<div class="t2">' + (cur ? '착용 중 · ' + cur.n + ' (' + A.equipEffectText(m.eq - 1) + ')' : '[ 장비없음 ]') + '</div></div>'));
      if (cur) {
        const off = el('<button class="mini-btn" style="height:24px;flex:0 0 auto">장비해제</button>');
        off.onclick = () => {
          A.equipOff(m); A.Audio2.sfx('select'); A.save(); A.UI.hud();
          narr('장비해제 · ' + cur.n + '을(를) 가방으로');
          this.render();
        };
        wrap.appendChild(off);
      }
      const list = el('<div style="flex:1;overflow:auto;display:flex;flex-direction:column;gap:2px"></div>');
      const owned = [];
      (A.MKI.equips || []).forEach((e, i) => { if ((s.items['e' + i] || 0) > 0) owned.push(i); });
      if (!owned.length) list.appendChild(el('<div class="it-desc" style="min-height:auto;flex:0 0 auto"><div class="t2 off">가방에 장비가 없습니다 · 상점에서 삽니다</div></div>'));
      owned.forEach((i) => {
        const e = A.MKI.equips[i];
        const row = el('<div class="pt-row" style="display:flex;align-items:center;gap:5px;padding:2px;background:rgba(10,24,38,.8);box-shadow:inset 0 0 0 1px #2b4767"></div>');
        const ic = A.itmDiv('e' + i); ic.style.transform = 'scale(1.35)'; ic.style.margin = '0'; row.appendChild(ic);
        row.appendChild(el('<div style="flex:1"><div style="font-size:11px;color:#fff">' + e.n + ' <span style="color:#9fc4e8">×' + (s.items['e' + i] || 0) + '</span></div>' +
          '<div style="font-size:10px;color:#9fc4e8">' + A.equipEffectText(i) + '</div></div>'));
        row.onclick = () => {
          if (m.eq === i + 1) return narr('이미 착용 중입니다');
          if (!A.equipOn(m, i)) return narr('지금은 장착할 수 없습니다');
          A.save(); A.UI.hud();
          narr('장비장착 · ' + e.n + ' → ' + A.monName(m));
          this.render();
        };
        list.appendChild(row);
      });
      wrap.appendChild(list);
      const back = el('<button class="mini-btn dark" style="height:22px;flex:0 0 auto">돌아가기</button>');
      back.onclick = () => this.render();
      wrap.appendChild(back);
      body.appendChild(wrap);
    },

    partyOk() {
      const s = S();
      const m = all()[this.sel];
      if (!m) return;
      const pi = s.party.indexOf(m);
      if (pi >= 0) {
        if (s.party.length <= 1) return narr('파티에는 최소 한 마리가 필요합니다');
        s.party.splice(pi, 1);
        s.box.push(m);
        narr(A.monName(m) + '을(를) 파티에서 빼 보관함으로');
      } else {
        if (s.party.length >= 3) return narr('파티는 3마리까지입니다 · 먼저 한 마리를 빼세요');
        const bi = s.box.indexOf(m);
        if (bi >= 0) s.box.splice(bi, 1);
        s.party.push(m);
        narr(A.monName(m) + '을(를) 파티에 넣었습니다');
      }
      A.Audio2.sfx('select'); A.save(); A.UI.hud();
      this.render();
    },

    /* ---------------------------------------------------------- QUEST */
    bodyQuest(body) {
      const s = S();
      const wrap = el('<div class="it-wrap"></div>');
      const chapters = (window.MK && window.MK.chapters) || (A.MKD && A.MKD.chapters) || [];
      const cur = chapters.find((c) => c.id === s.ch) || { id: s.ch, name: '진행 중', goal: '모험을 계속하자' };
      const box = el('<div style="flex:1;overflow:auto;display:flex;flex-direction:column;gap:3px"></div>');
      box.appendChild(el('<div class="it-desc" style="min-height:auto;flex:0 0 auto;height:auto;overflow:visible"><div class="t1">[ <b>CH.' + cur.id + ' ' + (cur.name || '') + '</b> ]</div><div class="t2">' + (cur.goal || '') + '</div></div>'));
      /* V1.4.2 — '지금 할 일': 어느 쪽으로 걸어 어디로 가고, 목표 지역에서 무엇을 하는지 */
      try {
        const gd = (A.QS && A.QS.goal) ? A.QS.goal() : null;
        if (gd && !gd.cleared) {
          let line = '';
          if (gd.here) {
            line = (gd.spot ? gd.spot.side : '북쪽') + '에서 ' + (gd.g ? gd.g.name : '수호자') +
              (gd.g ? ' (Lv.' + gd.g.level + ')' : '') + '에게 말을 걸면 결투가 시작됩니다.';
          } else if (gd.path.length > 1) {
            line = A.QS.arrowGlyph(gd.dir) + ' ' + A.QS.dirWord(gd.dir) + '으로 → ' + gd.nextName +
              (gd.steps > 1 ? ' · ' + gd.targetName + '까지 ' + gd.steps + '지역' : '');
            line += '<br>필드 가장자리 노란 화살표와 지도의 노란 테두리를 따라가세요.';
          }
          if (line) {
            const gb = el('<div class="it-desc" style="min-height:auto;flex:0 0 auto;height:auto;overflow:visible;background:rgba(20,44,68,.9);box-shadow:inset 0 0 0 1px #3f6b96">' +
              '<div class="t1" style="color:#ffd75e">[ <b>지금 할 일</b> ]</div><div class="t2">' + line + '</div></div>');
            box.appendChild(gb);
          }
          if (gd.path.length > 1) {
            const rt = el('<div style="display:flex;flex-wrap:wrap;gap:2px 4px;align-items:center;padding:2px 4px;font-size:11px;color:#9fc4e8"></div>');
            gd.path.forEach((a, i) => {
              if (i) rt.appendChild(el('<span style="color:#6d829a">▶</span>'));
              const nm = (window.MK && window.MK.maps && window.MK.maps[a]) ? window.MK.maps[a].name : ('#' + a);
              rt.appendChild(el('<span style="color:' + (i === gd.path.length - 1 ? '#ffd75e' : '#dbe9f8') + '">' + nm + '</span>'));
            });
            box.appendChild(rt);
          }
        }
      } catch (e) { }
      const q = (A.QS && A.QS.get) ? A.QS.get(s.track) : null;
      if (q) box.appendChild(el('<div class="it-desc" style="min-height:auto;flex:0 0 auto;height:auto;overflow:visible"><div class="t1">[ <b>추적 중</b> ]</div><div class="t2">' + (q.title || q.text || '') + '</div></div>'));
      chapters.slice(0, 6).forEach((c) => {
        const done = s.cleared && s.cleared[c.id];
        box.appendChild(el('<div style="display:flex;gap:5px;align-items:center;padding:2px 4px;background:rgba(10,24,38,.8);box-shadow:inset 0 0 0 1px #2b4767">' +
          '<b style="color:' + (done ? '#7fe0a8' : c.id === s.ch ? '#ffd75e' : '#6d829a') + ';font-size:11px;font-weight:400;min-width:34px">CH.' + c.id + '</b>' +
          '<span style="font-size:11px;color:#dbe9f8;flex:1">' + c.name + '</span>' +
          '<span style="font-size:10px;color:' + (done ? '#7fe0a8' : '#9fc4e8') + '">' + (done ? '완료' : c.id === s.ch ? '진행' : '잠김') + '</span></div>'));
      });
      wrap.appendChild(box);
      body.appendChild(wrap);
    },

    /* ---------------------------------------------------------- OPTION */
    bodyOption(body) {
      const s = S();
      const wrap = el('<div class="it-wrap"></div>');
      const box = el('<div style="flex:1;display:flex;flex-direction:column;gap:4px"></div>');
      const row = (lb, val, fn) => {
        const b = el('<button style="display:flex;align-items:center;height:30px;padding:0 8px;background:linear-gradient(#17324c,#0c2033);box-shadow:inset 0 0 0 1px #3f78ad;color:#dbe9f8;font-size:12px">' +
          '<span>' + lb + '</span><b style="margin-left:auto;color:#ffd75e;font-weight:400">' + val + '</b></button>');
        b.onclick = fn;
        return b;
      };
      const MODEN = ['모두', '효과음', '배경음'];
      box.appendChild(row('사운드', MODEN[A.Audio2.mode], () => {
        /* V1.5.0 — 원작 환경설정: 모두 / 효과음만 / 배경음만 3단계 */
        A.Audio2.mode = (A.Audio2.mode + 1) % 3;
        A.Audio2.store(); A.Audio2.apply();
        narr('사운드 ' + MODEN[A.Audio2.mode]);
        this.render();
      }));
      box.appendChild(row('볼륨', A.Audio2.vol + ' / 5', () => {
        /* 원작 볼륨은 0~5 6단계 — 0이면 모든 소리를 멈춘다 */
        A.Audio2.vol = (A.Audio2.vol + 1) % 6;
        A.Audio2.store(); A.Audio2.apply();
        if (A.Audio2.vol > 0) A.Audio2.sfx('select');
        narr('볼륨 ' + A.Audio2.vol + ' / 5');
        this.render();
      }));
      const VIBN = ['끔', '약', '강'];
      box.appendChild(row('진동', VIBN[A.Audio2.vib], () => {
        /* 원작 진동 3단계(MdaData[235]) — 기기 진동은 지원 기기에서만 */
        A.Audio2.vib = (A.Audio2.vib + 1) % 3;
        A.Audio2.store(); A.Audio2.vibrate(30);
        narr('진동 ' + VIBN[A.Audio2.vib]);
        this.render();
      }));
      box.appendChild(row('도감', 'BOOK', () => { this.close(); setTimeout(() => A.Panels.open('dex'), 160); }));
      box.appendChild(row('지도', 'MAP', () => { this.close(); setTimeout(() => A.Panels.open('world'), 160); }));
      box.appendChild(row('미지의 섬', 'WARP', () => { this.close(); setTimeout(() => A.Panels.open('island'), 160); }));
      box.appendChild(row('저장', 'SAVE', () => { A.save(); narr('저장했습니다'); }));
      box.appendChild(row('타이틀로', 'TITLE', () => {
        this.close(); A.save();
        setTimeout(() => { A.Audio2.play('title'); A.switchScreen('title'); }, 200);
      }));
      wrap.appendChild(box);
      const info = el('<div class="it-desc" style="min-height:40px"><div class="t1">[ <b>몬스터 포획왕 V1.5.0</b> ]</div><div class="t2 off">APK 배틀몬스터 리부트 UI 복원 · 개인 감상용</div></div>');
      wrap.appendChild(info);
      body.appendChild(wrap);
    },

    /* ============================================================ 몬스터 관리소 */
    openManage(mode) {
      this.open_ = true;
      this.$ui.classList.remove('hide'); this.$ui.classList.add('on');
      this.$ui.classList.remove('opening'); void this.$ui.offsetWidth; this.$ui.classList.add('opening');
      $('#panel').classList.add('hide');
      MNG.open(mode, this);
    },

    /* ============================================================ Battle 연결 */
    placeCross() {
      const wheel = document.querySelector('#battleScreen .b-wheel');
      const B = A.Battle;
      if (!wheel || !B || !B.on) return;
      const i = (B.lead == null ? 0 : B.lead);
      const node = document.querySelector('.b-allies .mon.ally[data-i="' + i + '"]');
      const scr = $('#battleScreen');
      if (!node || !scr) return;
      const r = node.getBoundingClientRect(), sr = scr.getBoundingClientRect();
      const x = r.left - sr.left + r.width * 0.5 - 96;
      const y = r.top - sr.top + r.height * 0.30 - 46;
      wheel.style.left = Math.round(A.clamp(x, 8, sr.width - 120)) + 'px';
      wheel.style.top = Math.round(A.clamp(y, 42, sr.height - 120)) + 'px';
    },

    patchBattle() {
      const B = A.Battle;
      if (!B) return;
      // 명령 크로스를 전투 화면 직속으로 옮겨 '아군 옆'에 자유롭게 붙인다
      const wheel = document.querySelector('#battleScreen .b-wheel');
      const scr = $('#battleScreen');
      if (wheel && scr && wheel.parentElement !== scr) scr.appendChild(wheel);

      const self = this;
      const _pos = B.posWheel.bind(B);
      B.posWheel = function () {
        _pos();
        const a = this.ally[this.lead];
        this.turnFlag && this.turnFlag(true, a ? A.monOf(a.no).name : '');
        self.placeCross();
      };
      const _open = B.openWheel.bind(B);
      B.openWheel = function () {
        const r = _open();
        self.placeCross();
        return r;
      };
      const _log = B.log.bind(B);
      B.log = function (t) { _log(t); try { self.battleTalk(t); } catch (e) {} };

      // 아군 카드 선택 등으로 위치가 바뀔 때마다 따라간다
      setInterval(() => {
        if (!B.on) return;
        const w = document.querySelector('#battleScreen .b-wheel');
        if (w && !w.classList.contains('hide')) self.placeCross();
      }, 400);
    },

    /* 전투 말풍선·감정표현 — 원작 f_emoticon.fbm */
    battleTalk(txt) {
      const B = A.Battle;
      if (!B || !B.on) return;
      const pickNode = (ally) => {
        const i = ally ? (B.lead || 0) : (B.sel || 0);
        const sel = ally ? '.b-allies .mon.ally[data-i="' + i + '"]' : '.b-enemies .mon.enemy[data-i="' + i + '"]';
        return document.querySelector(sel);
      };
      const bubble = (node, text, emo) => {
        if (!node) return;
        const scr = $('#battleScreen'), layer = scr;
        const r = node.getBoundingClientRect(), sr = scr.getBoundingClientRect();
        const b = el('<div class="b-bubble"><em>' + text + '</em></div>');
        b.style.left = Math.round(r.left - sr.left + r.width / 2) + 'px';
        b.style.top = Math.round(r.top - sr.top - 2) + 'px';
        layer.appendChild(b);
        if (emo) {
          const e = el('<div class="b-emo"></div>');
          const sheet = A.IMG.emo;
          const cells = { ex: 2, q: 26, sweat: 20, anger: 23, heart: 13, smile: 16, surprise: 10, sleep: 7 };
          const c = cells[emo] != null ? cells[emo] : 2;
          e.style.backgroundPosition = (-(c % 8) * 48) + 'px ' + (-Math.floor(c / 8) * 52) + 'px';
          e.style.left = Math.round(r.left - sr.left + r.width / 2 + 10) + 'px';
          e.style.top = Math.round(r.top - sr.top - 18) + 'px';
          layer.appendChild(e);
          setTimeout(() => e.remove(), 820);
        }
        setTimeout(() => { b.style.transition = 'opacity .2s'; b.style.opacity = '0'; }, 1150);
        setTimeout(() => b.remove(), 1400);
      };
      if (/쓰러졌|쓰러뜨렸/.test(txt)) {
        if (/잡았다|포획/.test(txt)) bubble(pickNode(true), '신난다!', 'heart');
        else if (/쓰러뜨렸/.test(txt)) bubble(pickNode(true), '한방이군!', 'smile');
        else bubble(pickNode(false), '…', 'sweat');
        return;
      }
      if (/상태가 되었다/.test(txt)) { bubble(pickNode(false), '!', 'surprise'); return; }
      if (/피했다/.test(txt)) { bubble(pickNode(false), '휙!', 'ex'); return; }
      if (/방어태세/.test(txt)) { bubble(pickNode(true), '막아 보자', 'anger'); return; }
      /* V1.4.7 — 피격 연출은 engine 의 knockL/knockR(원작 8→0px 5프레임)이 담당한다.
         여기서 붙이던 좌우 지터(.shake ±4px)는 원작에 없어 제거. */
      if (/피해/.test(txt)) { const n = pickNode(false); if (n) { n.classList.remove('shake'); } }
    },
  };

  /* ============================================================ MNG (몬스터 관리소) */
  const MNG = {
    open(mode, parent) {
      this.parent = parent;
      this.mode = mode || 'enhance';
      this.page = 0; this.sel = 0; this.mat = null; this.a = null; this.b = null; this.busy = false; this.modeChosen = false; this.banner = null; this.jewel = null;
      $('#mkMng').classList.add('on');
      this.render();
      narr(this.mode === 'combine' ? '두 마리를 골라 조합합니다' : '강화할 몬스터를 고르세요', true);
    },
    close() {
      $('#mkMng').classList.remove('on');
      this.parent.close();
    },
    back() {
      if (this.busy) return;
      A.Audio2.sfx('select');
      $('#mkMng').classList.remove('on');
      this.parent.cur = 'status';
      this.parent.render();
      this.parent.open_ = true;
      this.parent.$ui.classList.remove('hide'); this.parent.$ui.classList.add('on');
      narr('몬스터 관리소', true);
    },
    page(d) {
      const n = all().length;
      const maxP = Math.max(0, Math.ceil(n / 6) - 1);
      const np = A.clamp(this.page + d, 0, maxP);
      if (np !== this.page) { this.page = np; this.sel = np * 6; A.Audio2.sfx('select'); this.render(); }
    },
    ok() {
      if (this.busy) return;
      if (this.mode === 'enhance') this.pickPanel();
      else this.doCombine();
    },
    matItem() {
      const s = S();
      const owned = (A.MKI.items || []).filter((it) => it.cat === 'plus' && (s.items[it.k] || 0) > 0);
      return owned[0] || null;
    },

    render() {
      const s = S();
      const body = document.querySelector('#mkMng .mng-body');
      const list = all();
      const maxP = Math.max(0, Math.ceil(list.length / 6) - 1);
      if (this.page > maxP) this.page = maxP;
      const start = this.page * 6;
      const m = list[this.sel];

      const pick = $('#mkMng .mng-pick');
      if (pick) pick.remove();

      if (!this.modeChosen) {
        // 처음: [몬스터 조합] / [몬스터 강화] 선택 화면 (원작 그대로 두 줄)
        body.innerHTML = '<div class="mng-menu">' +
          '<button data-m="combine"' + (this.mode === 'combine' ? ' class="on"' : '') + '>몬스터 조합</button>' +
          '<button data-m="enhance"' + (this.mode === 'enhance' ? ' class="on"' : '') + '>몬스터 강화</button></div>';
        body.querySelectorAll('button').forEach((b) => {
          b.onclick = () => { A.Audio2.sfx('select'); this.mode = b.dataset.m; this.modeChosen = true; this.render(); };
        });
        return;
      }

      const head = this.mode === 'enhance' ? '[몬스터 강화]' : '[몬스터 조합]';
      const st = stat();
      const html = [];
      html.push('<div class="mng-head">' + head + '</div>');
      html.push('<div class="mng-balls"></div>');
      html.push('<div class="mng-count">' + ballChip() + list.length + '/100' +
        '<div class="g"><i></i>G ' + fmt(s.gold) + '</div></div>');
      const bnr = this.banner && this.banner.mode === this.mode ? this.banner : { txt: (this.mode === 'enhance' ? '몬스터 강화' : '몬스터 조합'), cls: '' };
      html.push('<div class="mng-banner ' + (bnr.cls || '') + '" id="mngBanner">' + bnr.txt + '</div>');
      html.push('<div class="mng-stage"><div class="mng-circle"><div class="ring"></div><div class="ring b"></div><div class="spark"></div></div>' +
        '<div class="mng-info" id="mngInfo"></div></div>');
      if (this.mode === 'enhance') {
        html.push('<div class="mng-cost"><span>강화확률 <b id="mngRate">80%</b></span><span>강화비용 <b id="mngCost">G 100</b></span></div>');
      } else {
        const jw = this.jewel && A.MIX_JEWEL[this.jewel] ? A.MIX_JEWEL[this.jewel] : null;
        html.push('<div class="mng-cost"><span>조합률 <b id="mngRate">-</b></span><span>조합비용 <b>G 200</b></span>' +
          '<span style="display:flex;align-items:center;gap:3px">조합석 <b id="mngJewel" style="color:' +
          (jw ? '#ffd75e' : '#6d829a') + '">' + (jw ? jw.name : '(없음)') + '</b>' +
          '<button data-j="pick" style="font-size:10px;padding:1px 6px;line-height:14px">선택</button></span></div>');
      }
      html.push('<div class="mng-foot"><button data-a="ok">OK</button><button data-a="back">BACK</button></div>');
      body.innerHTML = html.join('');

      // 마법진 이미지
      const ringA = UAR('magic0'), ringB = UAR('magic1');
      body.querySelectorAll('.mng-circle .ring').forEach((r, i) => {
        const src = i === 0 ? ringA : ringB;
        if (!src) return;
        r.style.backgroundPosition = (-src[0]) + 'px ' + (-src[1]) + 'px';
        r.style.width = src[2] + 'px'; r.style.height = src[3] + 'px';
        r.style.transform = i === 0 ? 'scale(1.82)' : 'scale(1.42)';
      });
      const spark = body.querySelector('.mng-circle .spark');
      const bs = UAR('fx_burst_10');
      if (spark && bs) {
        spark.style.backgroundImage = 'url(assets/ui/ui.webp?v=' + BALL_VER + ')';
        spark.style.backgroundPosition = (-bs[0]) + 'px ' + (-bs[1]) + 'px';
        spark.style.backgroundSize = 'auto';
        spark.style.left = '18px'; spark.style.top = '20px'; spark.style.width = bs[2] + 'px'; spark.style.height = bs[3] + 'px';
        spark.style.inset = 'auto';
      }

      // 볼 슬롯
      const balls = body.querySelector('.mng-balls');
      for (let i = 0; i < 6; i++) {
        const mm = list[start + i];
        const idx = start + i;
        if (!mm) { balls.appendChild(el('<div class="mng-ball" style="box-shadow:inset 0 0 0 1px #2b4767"></div>')); continue; }
        const mon = A.monOf(mm.no);
        const isA = this.mode === 'combine' && this.a === idx;
        const isB = this.mode === 'combine' && this.b === idx;
        const b = el('<div class="mng-ball' + (idx === this.sel || isA || isB ? ' on' : (i < s.party.length ? ' mid' : '')) + '"><span class="e">E</span></div>');
        b.style.setProperty('--fc', ELTINT[mon.element] || '#3c5166');
        b.appendChild(monsterBall(mon.element, 30));
        b.onclick = () => {
          if (this.busy) return;
          A.Audio2.sfx('select');
          if (this.mode === 'combine') {
            const gm = A.GRADE_ORDER.indexOf(mon.grade);
            /* 원작 Mix_mKeyPressed — 갓(등급5)은 슬롯에 못 올리고, 두 재료 등급이 같아야 한다 */
            if (gm === 5) { narr('갓 등급은 조합할 수 없습니다'); return; }
            if (this.a == null) { this.a = idx; this.sel = idx; }
            else if (idx === this.a) { this.a = null; this.sel = idx; }
            else if (this.b == null) {
              const ga = A.GRADE_ORDER.indexOf(A.monOf(list[this.a].no).grade);
              if (ga !== gm) { narr('동일한 등급만 조합 가능합니다'); return; }
              this.b = idx; this.sel = idx;
            } else { this.a = idx; this.b = null; this.sel = idx; }
          } else this.sel = idx;
          this.render();
        };
        balls.appendChild(b);
      }
      const sb = el('<div class="it-side" style="position:absolute;right:0;top:20px;height:46px;width:10px"><i class="ar up"></i><div class="trk"><i></i></div><i class="ar dn"></i></div>');
      sb.querySelector('.ar.up').onclick = () => this.page(-1);
      sb.querySelector('.ar.dn').onclick = () => this.page(1);
      const tot = Math.max(1, Math.ceil(list.length / 6));
      sb.querySelector('.trk i').style.height = Math.max(22, 100 / tot) + '%';
      sb.querySelector('.trk i').style.top = (this.page / tot * 100) + '%';
      body.appendChild(sb);

      // 중앙 몬스터
      const circle = body.querySelector('.mng-circle');
      if (this.mode === 'combine') {
        const A1 = this.a != null ? list[this.a] : null;
        const B1 = this.b != null ? list[this.b] : null;
        if (A1) { const c1 = A.monCanvas(A1.no, false, 52, 0, 0); c1.style.position = 'absolute'; c1.style.left = '16px'; c1.style.top = '50%'; c1.style.transform = 'translateY(-50%)'; circle.appendChild(c1); }
        if (B1) { const c2 = A.monCanvas(B1.no, false, 52, 0, 0); c2.style.position = 'absolute'; c2.style.right = '16px'; c2.style.top = '50%'; c2.style.transform = 'translateY(-50%)'; circle.appendChild(c2); }
        if (!A1) circle.appendChild(el('<div style="color:#6d829a;font-size:11px">첫 번째 몬스터</div>'));
        if (A1 && !B1) circle.appendChild(el('<div style="position:absolute;bottom:6px;left:0;right:0;text-align:center;color:#6d829a;font-size:10px">두 번째를 고르세요</div>'));
        else if (A1 && B1) circle.appendChild(el('<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#ffd75e;font-size:16px;z-index:3">+</div>'));
      } else if (m) {
        circle.appendChild(A.monCanvas(m.no, false, 72, 0, 0));
      } else {
        circle.appendChild(el('<div style="color:#6d829a;font-size:11px">비어 있음</div>'));
      }

      // 정보 패널
      const info = body.querySelector('#mngInfo');
      const target = this.mode === 'combine' && this.b != null ? null : m;
      if (target) {
        const mon = A.monOf(target.no);
        const plus = target.plus || 0;
        info.appendChild(el('<div class="mng-name">' + (target.nick && target.nick !== mon.name ? target.nick : mon.name) + '</div>'));
        const g = gradeDiv(mon.grade);
        g.style.marginLeft = 'auto';
        info.appendChild(g);
        info.appendChild(el('<div class="mng-stat"><b>LEVEL</b><span>' + target.lv + '</span></div>'));
        info.appendChild(el('<div class="mng-stat"><b>BRAIN</b><span>' + (target.brain == null ? Math.min(25, (target.lv || 1) * 5) : target.brain) + '/25</span></div>'));
        if (plus) info.appendChild(el('<div class="mng-stat"><b>강화</b><span>+' + plus + '</span></div>'));
        info.appendChild(el('<div class="mng-stat"><b>ATK</b><span>' + A.statOf(mon, 'atk', target.lv, plus, target.ab, target.sv, target) + '</span></div>'));
        info.appendChild(el('<div class="mng-stat"><b>HP</b><span>' + A.maxHp(target) + '</span></div>'));
      } else if (this.mode === 'combine') {
        const A1 = this.a != null ? list[this.a] : null, B1 = this.b != null ? list[this.b] : null;
        const row = el('<div style="display:flex;align-items:center;gap:4px"></div>');
        if (A1) row.appendChild(el('<span style="font-size:11px;color:#dff2ff">' + A.monName(A1) + ' <b style="color:#9fc4e8;font-weight:400">Lv.' + A1.lv + '</b></span>'));
        if (A1 && B1) row.appendChild(el('<span style="color:#ffd75e;font-size:11px">+</span>'));
        if (B1) row.appendChild(el('<span style="font-size:11px;color:#9fd0ff">' + A.monName(B1) + ' <b style="color:#9fc4e8;font-weight:400">Lv.' + B1.lv + '</b></span>'));
        info.appendChild(row);
        const same = A1 && B1 && A.monOf(A1.no).grade === A.monOf(B1.no).grade;
        if (A1 && B1 && !same) info.appendChild(el('<div style="font-size:10px;color:#ff9b8a">동일한 등급만 조합 가능합니다</div>'));
        if (same) {
          [['성공', true], ['실패', false]].forEach(([tag, ok]) => {
            const r = A.Panels.mixResult(A1, B1, ok);
            if (!r) return;
            const rr = el('<div style="display:flex;align-items:center;gap:5px;margin-top:2px"></div>');
            rr.appendChild(A.monCanvas(r.no, false, 34, 0, 0));
            rr.appendChild(el('<div><div style="font-size:10px;color:#9fc4e8">' + tag + ' 시</div>' +
              '<div style="font-size:11px;color:#ffe6a8">' + r.name + '</div>' +
              '<div style="font-size:10px;color:' + GC[r.grade] + '">' + (A.GRADE_WORD[r.grade] || r.gradeKr) + ' · ' + K[r.element] + '</div></div>'));
            info.appendChild(rr);
          });
        }
        info.appendChild(el('<div class="mng-stat"><b>조합</b><span>' + (A1 ? '1/2' : '0/2') + ' → ' + (B1 ? '2/2' : '1/2') + '</span></div>'));
      }

      // 재료 칸 (강화) — 이름/스탯 아래에 붙인다
      let mat = null;
      if (this.mode === 'enhance') {
        mat = el('<div class="mng-mat" id="mngMat"></div>');
        info.appendChild(mat);
      }
      if (mat) {
        const s2 = S();
        const mi = this.mat || this.matItem();
        this.mat = mi;
        if (mi) {
          const own = s2.items[mi.k] || 0;
          const row = el('<div class="row"></div>');
          const ic = A.itmDiv(mi.k); ic.style.transform = 'scale(1.4)'; ic.style.margin = '0 2px';
          row.appendChild(ic);
          row.appendChild(el('<div class="nm">' + mi.name + '<br><b style="color:#ffd75e">' + own + ' / 1</b></div>'));
          const selb = el('<button class="sel">선택</button>');
          selb.onclick = () => { if (this.busy) return; this.matPick(); };
          row.appendChild(selb);
          mat.appendChild(row);
        } else {
          mat.appendChild(el('<div class="none">(비어있음)</div>'));
        }
      }
      // 확률/비용 표시
      const rate = body.querySelector('#mngRate');
      if (rate) {
        if (this.mode === 'enhance') {
          const mi = this.mat;
          rate.textContent = (mi ? 100 : 80) + '%';
          const c = body.querySelector('#mngCost'); if (c) c.textContent = 'G ' + (100 + (m ? (m.plus || 0) * 20 : 0));
        } else {
          const A1 = this.a != null ? list[this.a] : null, B1 = this.b != null ? list[this.b] : null;
          if (A1 && B1 && A.monOf(A1.no).grade === A.monOf(B1.no).grade) {
            const ga = A.GRADE_ORDER.indexOf(A.monOf(A1.no).grade);
            rate.textContent = (ga === 5 ? '조합불가' : A.mixChancePct(ga, this.jewel) + '%');
          } else rate.textContent = '-';
        }
      }
      // 좌우 화살표
      const foot = body.querySelector('.mng-foot');
      foot.querySelector('[data-a="ok"]').onclick = () => this.ok();
      foot.querySelector('[data-a="back"]').onclick = () => this.back();
      const jbtn = body.querySelector('.mng-cost [data-j="pick"]');
      if (jbtn) jbtn.onclick = () => { if (this.busy) return; this.jewelPick(); };
    },

    /* 강화: OK → [강화를 선택 / 강화하기] 작은 판 (동영상 4:40 초) */
    pickPanel() {
      const body = document.querySelector('#mkMng .mng-body');
      if (body.querySelector('.mng-pick')) return;
      const s = S();
      const m = all()[this.sel];
      const panel = el('<div class="mng-pick on"></div>');
      const b1 = el('<button>강화를 선택</button>');
      const b2 = el('<button>강화하기</button>');
      const mi = this.mat;
      if (!mi) b2.disabled = true;
      b1.onclick = () => { A.Audio2.sfx('select'); this.matPick(panel); };
      b2.onclick = () => { if (b2.disabled) return; panel.remove(); this.doEnhance(); };
      const c = el('<button style="margin-top:2px">닫기</button>');
      c.onclick = () => panel.remove();
      panel.appendChild(b1); panel.appendChild(b2); panel.appendChild(c);
      body.appendChild(panel);
      Audio2select();
    },

    matPick(panel) {
      const s = S();
      const owned = (A.MKI.items || []).filter((it) => it.cat === 'plus' && (s.items[it.k] || 0) > 0);
      const box = panel || document.querySelector('#mkMng .mng-pick') || (() => {
        const p = el('<div class="mng-pick on"></div>');
        document.querySelector('#mkMng .mng-body').appendChild(p); return p;
      })();
      box.innerHTML = '<div class="hd">강화제를 고르세요</div>';
      if (!owned.length) {
        box.appendChild(el('<div class="hd" style="color:#ff9b8a">보유한 강화제가 없습니다<br>상점(NET)에서 살 수 있습니다</div>'));
        const c = el('<button style="margin-top:3px">닫기</button>'); c.onclick = () => box.remove(); box.appendChild(c);
        return;
      }
      const row = el('<div class="row"></div>');
      owned.forEach((it) => {
        const b = el('<button>' + it.name + ' ' + (s.items[it.k] || 0) + '</button>');
        b.onclick = () => { this.mat = it; A.Audio2.sfx('select'); box.remove(); this.render(); };
        row.appendChild(b);
      });
      box.appendChild(row);
      const c = el('<button style="margin-top:3px">닫기</button>'); c.onclick = () => box.remove(); box.appendChild(c);
    },

    doEnhance() {
      const s = S();
      const m = all()[this.sel];
      if (!m) return narr('강화할 몬스터가 없습니다');
      const plus = m.plus || 0;
      if (plus >= 20) { narr('강화는 20강까지만 할 수 있습니다'); return; }
      const mi = this.mat;
      const cost = 100 + plus * 20;
      if (s.gold < cost) { narr('골드가 부족합니다 · G ' + fmt(cost) + ' 필요'); return; }
      const rate = mi ? 100 : 80;
      this.busy = true;
      s.gold -= cost;
      if (mi) s.items[mi.k] = Math.max(0, (s.items[mi.k] || 0) - 1);
      const circle = document.querySelector('#mkMng .mng-circle');
      const banner = document.querySelector('#mngBanner');
      if (banner) { banner.className = 'mng-banner'; banner.textContent = '몬스터 강화중...'; }
      if (circle) { circle.classList.remove('burst'); void circle.offsetWidth; circle.classList.add('burst'); circle.querySelector('.ring').style.animationDuration = '0.5s'; }
      A.Audio2.sfx('catch');
      const ok = Math.random() * 100 < rate;
      setTimeout(() => {
        if (ok) {
          m.plus = plus + 1;
          const stt = stat(); stt.plus = (stt.plus || 0) + 1;
          this.banner = { mode: 'enhance', txt: '몬스터 강화 성공', cls: 'ok' };
          if (banner) { banner.className = 'mng-banner ok'; banner.textContent = '몬스터 강화 성공'; }
          A.Audio2.sfx('levelup');
          const fl = $('#bFlash');
          A.save(); A.UI.hud();
          narr(A.monName(m) + ' 강화 성공! +' + m.plus + '강');
        } else {
          this.banner = { mode: 'enhance', txt: '몬스터 강화 실패', cls: 'fail' };
          if (banner) { banner.className = 'mng-banner fail'; banner.textContent = '몬스터 강화 실패'; }
          A.Audio2.sfx('flee');
          narr('강화에 실패했습니다... 강화제가 사라졌습니다');
        }
        this.busy = false;
        this.render();
        if (circle) circle.querySelector('.ring').style.animationDuration = '';
      }, 1250);
    },

    /* 조합석(행운의보석·신의보석) 선택 — 원작 Mix_SetJewel */
    jewelPick() {
      const s = S();
      const body = document.querySelector('#mkMng .mng-body');
      if (body.querySelector('.mng-pick')) return;
      const panel = el('<div class="mng-pick on"></div>');
      panel.appendChild(el('<div class="hd">조합석을 고르세요</div>'));
      const row = el('<div class="row"></div>');
      const none = el('<button>사용 안 함</button>');
      none.onclick = () => { this.jewel = null; Audio2select(); panel.remove(); this.render(); };
      row.appendChild(none);
      Object.keys(A.MIX_JEWEL).forEach((k) => {
        const j = A.MIX_JEWEL[k];
        const own = s.items[k] || 0;
        const b = el('<button' + (own ? '' : ' disabled') + '>' + j.name + ' ×' + (j.mul / 100) + ' (' + own + ')</button>');
        if (own) b.onclick = () => { this.jewel = k; Audio2select(); panel.remove(); this.render(); };
        row.appendChild(b);
      });
      panel.appendChild(row);
      const c = el('<button style="margin-top:3px">닫기</button>');
      c.onclick = () => panel.remove();
      panel.appendChild(c);
      body.appendChild(panel);
      Audio2select();
    },

    doCombine() {
      const list = all();
      if (this.a == null || this.b == null) { narr('두 마리를 골라 주세요'); return; }
      if (this.a === this.b) { narr('서로 다른 몬스터를 골라 주세요'); return; }
      const s = S();
      const A1 = list[this.a], B1 = list[this.b];
      if (!A1 || !B1) { narr('두 마리를 골라 주세요'); return; }
      const gram = A.GRADE_ORDER.indexOf(A.monOf(A1.no).grade), grbm = A.GRADE_ORDER.indexOf(A.monOf(B1.no).grade);
      /* 원작: 두 재료 등급이 같아야 하고, 갓(등급5)은 조합 불가 */
      if (gram !== grbm) { narr('동일한 등급만 조합 가능합니다'); return; }
      if (gram === 5) { narr('갓 등급은 조합할 수 없습니다'); return; }
      if (s.gold < A.MIX_COST) { narr('골드가 부족합니다 · G ' + fmt(A.MIX_COST) + ' 필요'); return; }
      const jewel = this.jewel;
      const pct = A.mixChancePct(gram, jewel);
      /* Mix_Proc 0x5F4F4~0x5F57C: 판정 직전에 숨은 가산(ParamData+0xB0 블록)이 붙는다 — 표시 확률은 그대로 */
      const bonus = A.mixBonusPct(gram);
      s.gold -= A.MIX_COST;
      if (jewel && (s.items[jewel] || 0) > 0) s.items[jewel] = (s.items[jewel] || 0) - 1;   /* 조합석은 판정 전에 소모 */
      this.jewel = null;
      const resNo = A.mixResultNo(A1.no, B1.no, true);
      const failNo = A.mixResultNo(A1.no, B1.no, false);
      this.busy = true;
      const circle = document.querySelector('#mkMng .mng-circle');
      const banner = document.querySelector('#mngBanner');
      if (banner) { banner.className = 'mng-banner'; banner.textContent = '몬스터 조합중...'; }
      if (circle) { circle.classList.remove('burst'); void circle.offsetWidth; circle.classList.add('burst'); }
      A.Audio2.sfx('catch');
      const ok = Math.random() * 100 < (pct + bonus);
      const rm = (mm) => {
        const pi = s.party.indexOf(mm);
        if (pi >= 0) s.party.splice(pi, 1);
        else { const bi = s.box.indexOf(mm); if (bi >= 0) s.box.splice(bi, 1); }
      };
      setTimeout(() => {
        rm(A1); rm(B1);
        if (!s.party.length && s.box.length) s.party.push(s.box.shift());
        if (!s.party.length) s.party.push({ no: 1, lv: 1, hp: A.maxHp({ no: 1, lv: 1 }), exp: 0 });
        /* 성공·실패 모두 결과 몬스터가 나온다 (실패 = 한 등급 아래) */
        const res = A.monOf((ok ? resNo : failNo) || A1.no);
        const nm = A.mixMakeResult(A1, B1, ok ? resNo : failNo);   /* 강화/교감도 평균·특수변형·지능 계승 */
        const lv = nm.lv;
        s.box.push(nm);
        A.markDex(res.no, true);
        const stt = stat(); stt.combine = (stt.combine || 0) + 1;
        const txt = ok ? '상급 몬스터 조합 완료' : '하급 몬스터 조합 완료';
        this.banner = { mode: 'combine', txt: txt, cls: ok ? 'ok' : 'fail' };
        if (banner) { banner.className = 'mng-banner ' + (ok ? 'ok' : 'fail'); banner.textContent = txt; }
        if (ok) A.Audio2.sfx('levelup'); else A.Audio2.sfx('flee');
        narr(txt + ' · ' + res.name + ' Lv.' + lv + ' · ' + (A.GRADE_WORD[res.grade] || res.gradeKr) + ' · ' + K[res.element] +
          (bonus ? ' · 조합 확률 ' + bonus + '% 증가' : ''));
        this.busy = false;
        this.a = null; this.b = null; this.sel = 0;
        A.save(); A.UI.hud();
        this.render();
      }, 1300);
    },
  };
  function Audio2select() { try { A.Audio2.sfx('select'); } catch (e) {} }

  /* ============================================================ Panels 연결 */
  UI130.patchPanels = function () {
    const P = A.Panels;
    const _open = P.open.bind(P);
    P.open = function (name) {
      const alias = { bag: 'item', menu: 'option' };
      const k = alias[name] || name;
      if (['status', 'item', 'net', 'party', 'quest', 'option'].indexOf(k) >= 0) { UI130.open(k); return; }
      if (k === 'combine') { UI130.open_ = true; UI130.$ui.classList.remove('hide'); UI130.$ui.classList.add('on'); MNG.open('combine', UI130); return; }
      _open(name);
    };
  };

  window.MKUI130 = UI130;
  if (document.readyState !== 'loading') UI130.init();
  else document.addEventListener('DOMContentLoaded', () => UI130.init());
})();
