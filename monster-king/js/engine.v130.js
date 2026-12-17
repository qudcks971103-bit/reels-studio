/* =============================================================
   몬스터 포획왕 — engine
   원작 배틀몬스터 리부트 APK에서 복원한 리소스만 사용한다.
   ============================================================= */
'use strict';
(function () {
const MK = window.MK;
const MKD = window.MKD || {};
/* V1.2.6 — 전투에서 적·아군이 서로를 마주 보게(옆모습 슬롯2, 적은 좌우 반전) · 반쪽 몸통 13종
   이음새 근본 복원 · 모든 이미지/CSS/JS 에 ?v=1.3.4 캐시 버스팅
   V1.2.4 — 필드 몬스터 그림 깨짐(옆모습 슬롯) 수정 · NPC 이름/스프라이트/초상화를 원작 npc.nm 기준으로 통일
   · 전투 진영 원작대로 되돌림(적 왼쪽 / 아군 오른쪽) · 대화 화자 ID 정정 · 빛속성 신급 1회 지급 */
/* V1.2.2 — 몬스터 그래픽을 '번호(no)'가 아니라 '고유 ID'로 연결, 포획/파티 편성 분리, 전투 UI 재배치 */
/* V1.2.1 — 화면별 타일셋 목록 대응(지도 타일 깨짐 수정). 위: V1.2.0 — 원작 APK item_basic.dat / item_food.dat 에서 뽑은 아이템 카탈로그 + ui_item.fbm 아이콘 */
const MKI = window.MKI || { items: [], icons: {} };
const ITEM = {};
(MKI.items || []).forEach((it) => { ITEM[it.k] = it; });
/* ---------------------------------------------------------- ⑬ 장비 72종 (V1.5.8)
   원작 `item_basic.dat` 그룹2 72레코드. 개체 레코드 +0x08 에 **장비 인덱스+1** 이 들어가고
   (`Ball_stdEquip` 0x29e10: `strb r3,[r0,#8]`), 장착하면 가방에서 1개를 지우고(`Item_stdDel`)
   해제하면 가방으로 돌려준다(`Item_stdAdd`). 효과는 `Ball_stdBasic` 0x2985c asm 0x29b54~0x29b98 그대로
     +0x58 ATK% += detail[10] · +0x5c DEF% += detail[11] · +0x60 MATK% += detail[12] · +0x64 MDEF% += detail[13]
     +0x44 SPD   = (SPD×detail[5]+99)/100 + SPD · +0x50 HP% += detail[8]
   최대HP·최대SP 재계산은 그 뒤에 돈다. */
const EQUIPS = MKI.equips || [];
EQUIPS.forEach((e, i) => {
  ITEM['e' + i] = { k: 'e' + i, name: e.n, cat: 'equip', eq: i, grade: e.g, price: e.p, icon: e.ic, group: 'equip', use: false, desc: '' };
});
const AT = MK.atlas;
/* V1.4.0 — 원작 .mif 필드 데이터(오브젝트 7,816개·히든상자 68개·포털 783개·스폰 451개)와
   주인공 걷기/대시 슬롯(3~8)은 data.items.v120.js 끝에 붙은 window.MKF 가 싣는다.
   data.v110.js 의 아틀라스에는 정지 슬롯(0·1·2)만 있어서, 걷기 슬롯을 여기서 합쳐 준다. */
const MKF = window.MKF || { area: {}, obj: {}, hero: {} };
(function mergeHeroSlots() {
  const H = MKF.hero || {};
  ['3', '4', '5', '6', '7', '8'].forEach((k) => {
    const h = H[k];
    /* 걷기·대시 프레임은 새 아틀라스(field_v140.webp = IMG.obj)에 있다 — sheet 표시로 구분한다 */
    if (h && Array.isArray(h.f)) AT.hero[k] = { f: h.f, w: h.w, h: h.h, sheet: 'obj' };
  });
})();
const UAR = MK.uiart || {};
const FXF = MK.fx || {};
const FXO = MK.fxo || {};   /* V1.4.8 — 잘라 붙인 이펙트 프레임의 원본 캔버스 안 위치 [ox,oy,W0,H0] */

/* ---------------------------------------------------------- 몬스터 그래픽 인덱스 (V1.2.2)
   MK.atlas.front / batf 는 APK 몬스터 인덱스 0..131 로 저장돼 있는데 게임의 몬스터 번호는 1..132다.
   예전 코드는 AT.front[no] 로 바로 찾아서 no=1(터틀)이 2번 스프라이트(아이스볼)로, no=132(제왕바알)가
   빈 그림으로 그려졌다 — 이미지와 이름이 한 칸씩 밀린 원인. 이제 몬스터 고유 번호로만 찾고,
   그림이 없는 번호는 null 을 돌려주어 다른 몬스터 그림이 대신 그려지지 않게 한다. */
const SPR = (function buildSpriteIndex() {
  const FRONT = (AT && AT.front) || {};
  const BATF = (AT && AT.batf) || {};
  const nos = (MK.monsters || []).map((m) => m.no).filter((n) => typeof n === 'number' && n > 0);
  const hasKey = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));
  /* 아틀라스가 0부터 시작하는지(APK 인덱스) 1부터 시작하는지 스스로 판별한다 */
  let direct = 0, zeroBased = 0;
  nos.forEach((no) => { if (hasKey(FRONT, no)) direct++; if (hasKey(FRONT, no - 1)) zeroBased++; });
  const off = zeroBased >= direct ? 1 : 0;
  const out = {};
  nos.forEach((no) => {
    const key = String(no - off);
    out[no] = { key: hasKey(FRONT, key) ? key : null, front: FRONT[key] || null, batf: BATF[key] || null };
  });
  try {
    const miss = nos.filter((no) => !out[no].front).length;
    if (miss) console.warn('[monster-king] 그림이 없는 몬스터 ' + miss + '종');
  } catch (e) { }
  return out;
})();
function sprInfo(no) { return SPR[no] || null; }
function sprFront(no) { const s = SPR[no]; return s ? s.front : null; }
function sprBat(no) { const s = SPR[no]; return s ? s.batf : null; }
/* 그림이 없을 때: 다른 몬스터 그림을 빌려오지 않고 '?' 자리표시자를 그린다 */
function drawNoArt(g, size, x, y, w, h) {
  const pad = Math.max(2, Math.round(Math.min(w, h) * 0.06));
  g.save();
  g.fillStyle = 'rgba(10,18,30,.85)';
  g.fillRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
  g.strokeStyle = 'rgba(140,180,220,.75)';
  g.lineWidth = Math.max(1, Math.round(Math.min(w, h) * 0.02));
  g.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
  g.fillStyle = '#bcd4ea';
  g.font = Math.round(Math.min(w, h) * 0.5) + 'px Gul08, monospace';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', x + w / 2, y + h / 2);
  g.restore();
}
const SAVE_KEY = 'mk_save_v2';

/* ---------------------------------------------------------- 무대(Stage) 스케일러 (V1.2.5 → V1.4.1)
   원작은 854×414 가로 게임이다. 게임 화면(#app)을 854×414 로 고정하고
   뷰포트에 맞춰 통째로 확대/축소한다.
     · 가로로 열면: 화면 가운데에 비율 그대로 맞춘다(남는 곳은 레터박스)
     · 세로로 열면: 무대를 90° 돌려 화면에 맞추고 '가로로 돌려 주세요' 안내를 띄운다

   V1.4.1 — 아이폰 세로·인앱브라우저에서 화면이 잘리던 문제 수정
     (1) 기준을 window.innerWidth/Height 가 아니라 '실제로 보이는 사각형'(visualViewport)
         으로 잡는다. 인앱브라우저는 주소창·툴바가 접히고 펴지는 동안 innerHeight 를
         실제보다 크게 돌려주고 resize 도 늦게 보내서 무대가 화면 밖으로 넘쳤다.
     (2) 세로(무대를 돌린 상태)에서는 화면 좌우 안전영역을 쓰지 않는다. iOS 가 가로에서
         잰 좌우 인셋(노치 47~59px)을 세로에서도 돌려주면 무대가 한쪽으로 밀리고
         반대쪽에 검은 띠가 남았다.
     (3) transform 을 적용한 뒤 실제 사각형을 다시 재서, 넘친 만큼 줄이고 가운데로
         다시 놓는다(소수점·늦은 레이아웃까지 스스로 보정).
     (4) resize·orientationchange·visualViewport(resize/scroll)·pageshow·
         visibilitychange·ResizeObserver 에 즉시 반응하고, 첫 몇 초는 0.2초 간격으로
         한 번 더 확인한다(아이폰이 화면 크기를 늦게 확정하는 경우). */
const Stage = {
  W: 854, H: 414, scale: 1, rot: 0,
  _probe: null, _raf: 0, _w: 0,

  /* 지금 실제로 보이는 화면 사각형(CSS px) */
  viewRect() {
    const de = document.documentElement;
    const vv = window.visualViewport;
    const list = [];
    if (vv && vv.width > 0 && vv.height > 0) {
      list.push({ l: vv.offsetLeft || 0, t: vv.offsetTop || 0, w: vv.width, h: vv.height });
    }
    if (window.innerWidth > 0 && window.innerHeight > 0) {
      list.push({ l: 0, t: 0, w: window.innerWidth, h: window.innerHeight });
    }
    if (de && de.clientWidth > 0 && de.clientHeight > 0) {
      list.push({ l: 0, t: 0, w: de.clientWidth, h: de.clientHeight });
    }
    if (!list.length) return { l: 0, t: 0, w: this.W, h: this.H };
    /* 여러 값이 있으면 가장 작은(= 가장 보수적인) 사각형을 쓴다 */
    let r = list[0];
    for (let i = 1; i < list.length; i++) if (list[i].w * list[i].h < r.w * r.h) r = list[i];
    return r;
  },

  insets(portrait) {
    if (!this._probe) {
      const d = document.createElement('div');
      d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
      document.body.appendChild(d);
      this._probe = d;
    }
    const cs = getComputedStyle(this._probe);
    const raw = [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingRight) || 0,
      parseFloat(cs.paddingBottom) || 0, parseFloat(cs.paddingLeft) || 0];
    const r = this._vr || this.viewRect();
    /* 비정상적으로 큰 값(화면의 1/3 이상)은 브라우저가 잘못 준 값으로 보고 버린다 */
    const sane = (v, total) => (v > 0 && v < total * 0.34 ? v : 0);
    if (portrait) {
      /* 세로 — 위/아래(상태바·홈 인디케이터)만 반영, 좌우 인셋은 무시 */
      return [sane(raw[0], r.h), 0, sane(raw[2], r.h), 0];
    }
    return [sane(raw[0], r.h), sane(raw[1], r.w), sane(raw[2], r.h), sane(raw[3], r.w)];
  },

  apply(app, tx, ty, s) {
    const t = this.rot
      ? `translate(${tx.toFixed(3)}px,${ty.toFixed(3)}px) rotate(90deg) scale(${s.toFixed(5)})`
      : `translate(${tx.toFixed(3)}px,${ty.toFixed(3)}px) scale(${s.toFixed(5)})`;
    if (app.style.transform !== t) app.style.transform = t;
  },

  fit() {
    const app = $('#app');
    if (!app) return;
    const rect = this.viewRect();
    this._vr = rect;
    const portrait = rect.h > rect.w * 1.02;
    const [st, sr, sb, sl] = this.insets(portrait);
    const al = rect.l + sl, at = rect.t + st;
    const aw = Math.max(1, rect.w - sl - sr), ah = Math.max(1, rect.h - st - sb);
    this.rot = portrait ? 90 : 0;
    const place = (s) => (portrait
      ? [al + (aw + this.H * s) / 2, at + (ah - this.W * s) / 2]   /* 세로: 회전 후 폭 414s·높이 854s */
      : [al + (aw - this.W * s) / 2, at + (ah - this.H * s) / 2]);  /* 가로: 854×414 그대로 */
    let s = portrait ? Math.min(aw / this.H, ah / this.W) : Math.min(aw / this.W, ah / this.H);
    /* 적용해 보고, 보이는 사각형을 넘치면 넘친 비율만큼 줄여 다시 놓는다 */
    let [tx, ty] = place(s);
    this.apply(app, tx, ty, s);
    for (let i = 0; i < 3; i++) {
      const r = app.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) break;
      const k = Math.min((rect.w - 0.75) / r.width, (rect.h - 0.75) / r.height);
      if (k > 0.9999) break;
      s *= k;
      [tx, ty] = place(s);
      this.apply(app, tx, ty, s);
    }
    this.scale = +s.toFixed(5);
    document.documentElement.classList.toggle('portrait', portrait);
    /* 세로일 때만 회전 안내 — 잠시 보였다가 사라진다 */
    const hint = $('#rotHint');
    if (hint) {
      if (portrait) {
        hint.classList.remove('off');
        clearTimeout(this._ht);
        this._ht = setTimeout(() => hint.classList.add('off'), 4200);
      } else hint.classList.add('off');
    }
    /* V1.4.1 — 필드 캔버스가 무대(854×414)와 다른 크기로 잡혀 있으면(창 크기로 잘못
       잡히면 무대의 일부만 그려져 화면이 잘린 것처럼 보인다) 여기서 바로 고친다. */
    try {
      const F = (window.MK_DEBUG && window.MK_DEBUG.Field) || null;
      if (F && F.cv && $('#fieldScreen') && $('#fieldScreen').classList.contains('on')
        && (F.W !== this.W || F.H !== this.H)) F.resize();
    } catch (e) { }
  },

  fitSoon() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.fit(); });
  },

  /* 첫 몇 초는 브라우저가 화면 크기를 늦게 확정하는 경우를 위해 계속 확인한다 */
  watch(ms) {
    clearInterval(this._w);
    const t0 = Date.now();
    this._w = setInterval(() => {
      this.fit();
      if (Date.now() - t0 >= ms) { clearInterval(this._w); this._w = 0; }
    }, 200);
  },
  /* 뷰포트 좌표(px) → 무대 좌표(px) — 데미지 숫자·이펙트 위치 계산용 */
  pt(clientX, clientY) {
    const app = $('#app').getBoundingClientRect();
    const s = this.scale || 1;
    if (this.rot) return { x: (clientY - app.top) / s, y: (app.right - clientX) / s };
    return { x: (clientX - app.left) / s, y: (clientY - app.top) / s };
  },
  rect(r) {
    const a = this.pt(r.left, r.top), b = this.pt(r.right, r.bottom);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  },
  init() {
    this.fit();
    const soon = () => this.fitSoon();
    window.addEventListener('resize', soon);
    window.addEventListener('orientationchange', () => {
      this.fit();
      setTimeout(soon, 80); setTimeout(soon, 240); setTimeout(soon, 600);
    });
    window.addEventListener('pageshow', soon);
    window.addEventListener('load', soon);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { soon(); setTimeout(soon, 160); }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', soon);
      window.visualViewport.addEventListener('scroll', soon);
    }
    if (window.ResizeObserver) {
      try { new ResizeObserver(soon).observe(document.documentElement); } catch (e) { }
    }
    this.watch(5200);
  },
};

/* ---------------------------------------------------------- assets */
const IMG = { mon: null, art: null, maps: {}, tiles: {}, bt: {}, bx: {}, bg: {}, fg: {}, emo: null, touch: null, itm: null, obj: null };
/* 이미지 캐시 버스팅 — V1.2.6. 아이폰 사파리·미니앱 웹뷰는 같은 이름의 webp 를 오래 물고 있으므로
   모든 에셋 URL 에 버전 쿼리를 붙인다. (이미 쿼리가 있으면 &v=) */
const ASSET_V = '1.6.1';
function assetUrl(u) {
  if (!u) return u;
  if (u.indexOf('?v=') >= 0) return u;
  return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'v=' + ASSET_V;
}
function loadImg(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null);
    im.src = assetUrl(src);
  });
}
const READY = (async () => {
  const jobs = [loadImg('assets/atlas/monsters.webp'), loadImg('assets/ui/ui.webp'), loadImg('assets/ui/emo.webp'), loadImg('assets/ui/touch.webp'), loadImg(MKI.iconSheet || 'assets/ui/items.webp')];
  const tileJobs = Object.keys(MKD.tiles || {}).map((g) => loadImg(MKD.tiles[g].img).then((im) => { IMG.tiles[g] = im; }));
  const btJobs = ['field', 'temple', 'cave', 'desert', 'air'].map((k) => loadImg('assets/bg/bt_' + k + '.webp').then((im) => { IMG.bt[k] = im; }));
  /* V1.2.5 — 원작 .ani 로 다시 조립한 가로용 전투 배경(404×196, 화면비 2.06) */
  const bxJobs = ['field', 'temple', 'cave', 'desert', 'air'].map((k) => loadImg('assets/bg/bx_' + k + '.webp').then((im) => { IMG.bx[k] = im; }));
  const bgJobs = [];
  for (let ch = 1; ch <= 6; ch++) {
    bgJobs.push(loadImg('assets/bg/ch' + ch + '.webp').then((im) => { IMG.bg[ch] = im; }));
    if (ch <= 2) bgJobs.push(loadImg('assets/bg/ch' + ch + '_fg.webp').then((im) => { IMG.fg[ch] = im; }));
  }
  const [m, ui, emo, touch, itm, objsheet] = await Promise.all(jobs.concat([loadImg(MKF.sheet || 'assets/atlas/field_v140.webp')]));
  IMG.mon = m; IMG.art = m; IMG.ui = ui; IMG.emo = emo; IMG.touch = touch; IMG.itm = itm; IMG.obj = objsheet;   // 몬스터·주인공·초상화·아이콘 + 이모션 + 터치 이펙트 + 필드 오브젝트
  await Promise.all(tileJobs.concat(bgJobs, btJobs, bxJobs));
})();

/* ---------------------------------------------------------- helpers */
const $ = (s) => document.querySelector(s);
const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
/* ---- 원작 UI 아틀라스(ui.webp) 스프라이트 ---- */
function spCss(key) { const r = UAR[key]; return r ? ('background-position:' + (-r[0]) + 'px ' + (-r[1]) + 'px;width:' + r[2] + 'px;height:' + r[3] + 'px') : ''; }
function spDiv(key, cls) { const d = document.createElement('div'); d.className = 'sp ' + (cls || ''); const c = spCss(key); if (c) d.style.cssText = c; return d; }
/* ---- 원작 ui_item.fbm 아이콘 (assets/ui/items.webp, 166타일 1:1 픽셀) ---- */
function itemOf(k) { return ITEM[k] || null; }
function itemName(k) { const it = ITEM[k]; return it ? it.name : k; }
function itmCss(k) {
  const it = ITEM[k], r = it && (MKI.icons || {})[String(it.icon)];
  if (!r) return '';
  return 'background-image:url(' + (MKI.iconSheet || 'assets/ui/items.webp') + ');background-position:' +
    (-r[0]) + 'px ' + (-r[1]) + 'px;width:' + r[2] + 'px;height:' + r[3] + 'px;' +
    'background-repeat:no-repeat;image-rendering:pixelated';
}
function itmDiv(k, cls) {
  const d = document.createElement('div');
  d.className = 'itm ' + (cls || '');
  const c = itmCss(k);
  if (c) d.style.cssText = c;
  return d;
}
function itemEffectText(it) {
  if (!it) return '';
  const e = it.eff;
  if (it.cat === 'hp') return e >= 100 ? 'HP 가득 회복' : '최대 HP의 ' + e + '% 회복';
  if (it.cat === 'sp') return e >= 10 ? 'SP 가득 회복' : 'SP ' + e + ' 회복';
  if (it.cat === 'full') return 'HP·SP 가득 회복';
  if (it.cat === 'fullcure') return 'HP 가득 · 상태이상 치료';
  if (it.cat === 'cure') return e === 'all' ? '모든 상태이상 치료' : ({ poison: '독', stone: '석화', charm: '유혹', confuse: '혼란', sleep: '수면', stun: '스턴', silence: '침묵' }[e] || e) + ' 치료';
  if (it.cat === 'revive') return e >= 100 ? '기절 → HP 가득 부활' : '기절 → HP ' + e + '% 부활';
  if (it.cat === 'boost') return (EL_KR[e] || e) + ' 속성 스킬 피해 +5% (영구)';
  if (it.cat === 'plus') return '강화 단계 +1';
  if (it.cat === 'mat') return '합성 재료';
  if (it.cat === 'equip') return equipEffectText(it.eq);
  if (it.cat === 'feed') return e === 'all' ? '허기를 가득 채운다' : (EL_KR[e] || e) + ' 속성 몬스터에게 급식';
  /* V1.4.8 — 원작 msg.fxt 438·439·445: 포획률 숫자·배율을 화면에 쓰지 않는다 */
  if (it.cat === 'ball') {
    if (it.k === 'normal') return '몬스터를 포획할때 사용';
    if (it.eff && it.eff !== 'all') return '속성 몬스터 포획시 확률 증가';
    return '몬스터 속성 관계없이 사용하고 포획 성공 확률 상승 효과';
  }
  return '';
}
function ownedItems(cat) {
  return (MKI.items || []).filter((it) => (!cat || it.cat === cat || (cat === 'heal' && ['hp', 'sp', 'full', 'cure', 'fullcure', 'revive'].indexOf(it.cat) >= 0)) && (S.items[it.k] || 0) > 0);
}
function paintSprites(root) {
  (root || document).querySelectorAll('[data-sp]').forEach((n) => { const c = spCss(n.dataset.sp); if (c) n.style.cssText += ';' + c; });
}

/* ---------------------------------------------------------- 롱프레스(꾹 누르기) 복사 방지 */
/* iOS 사파리/웹뷰: 텍스트 선택·콜아웃·이미지 드래그·컨텍스트 메뉴를 모두 막는다 */
['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'gesturechange'].forEach((ev) => {
  document.addEventListener(ev, (e) => { if (ev === 'selectstart' && e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; e.preventDefault(); }, { passive: false });
});
document.addEventListener('copy', (e) => { const a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName)) return; e.preventDefault(); });

/* 원작 f_emoticon.fbm 타일(32개) — 21×23 셀, 2× 아틀라스(48×52) */
const EMO = { ex: 2, exS: 25, q: 26, qS: 30, dots: 4, sweat: 20, anger: 23, heart: 13, smile: 16, surprise: 10, sleep: 7, puff: 21, run: 19, ellip: 1 };
function drawEmo(ctx, key, x, y, scale, alpha) {
  if (!IMG.emo) return;
  const t = EMO[key] != null ? EMO[key] : key;
  const w = 16 * (scale || 1), h = 18 * (scale || 1);
  const sx = (t % 8) * 48, sy = Math.floor(t / 8) * 52;
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(IMG.emo, sx, sy, 48, 52, x - w / 2, y - h, w, h);
  ctx.restore();
}
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rnd(arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EL_KR = { water: '물', fire: '불', wood: '풀', wind: '바람', light: '빛', dark: '어둠' };
/* 원작 ui_battle.fbm 속성 아이콘(33×30)을 개별 PNG로 뽑아 둔 것 — CSS 도형 대신 원본 비트맵 */
const EL_ICON = {
  water: 'assets/ui/apk_el_water.png?v=1.3.4', fire: 'assets/ui/apk_el_fire.png?v=1.3.4',
  wood: 'assets/ui/apk_el_wood.png?v=1.3.4', wind: 'assets/ui/apk_el_wind.png?v=1.3.4',
  light: 'assets/ui/apk_el_light.png?v=1.3.4', dark: 'assets/ui/apk_el_dark.png?v=1.3.4',
};
/* 원작 속성 상성 — item_attr.dat 는 속성을 수(water)·화(fire)·목(wood)·풍(wind)·광(light)·악(dark) 순으로 싣고,
   libjccvt.so Param_attrStrength(0x35d40) 는 (공격속성+1)%6 == 수비속성이면 '강함(+1)', (공격+5)%6 == 수비속성이면 '약함(-1)',
   그 밖은 sign()으로 갈라 ±1/0 을 돌려준다. 즉 6속성 순환 한 바퀴 상성이다. */
const ELCYCLE = ['water', 'fire', 'wood', 'wind', 'light', 'dark'];
const STRONG = ELCYCLE.reduce((o, el, i) => { o[el] = ELCYCLE[(i + 1) % ELCYCLE.length]; return o; }, {});
const GRADE_ORDER = ['common', 'uncommon', 'rare', 'special', 'legend', 'god'];
/* V1.5.3 (⑧ 포획 확률식) — 원작 볼 판정표.
   `Battle_Capture_Action_IsCapture`(0x469fac) 는 던진 아이템 레코드의 **type(+4)·sub(+6)** 만 본다.
   이 둘은 item_basic.dat 의 그룹 번호·서브 번호 그대로이고(type 5 = 그룹5 몬스터볼, type 7 = 그룹7 캐시아이템),
   속성 비교에는 같은 레코드의 속성 바이트(+0x86)를 쓴다. 배율이 붙는 볼은 아래 9종이 전부다:
     · 그룹5 #1~6 화·수·목·악·광·풍속성몬스터볼 — 대상 속성과 같을 때만 ×150/100
     · 그룹5 #0 기본몬스터볼 — 속성 코드 9 라 어느 몬스터(0~5)와도 다르다 → 배율 없음
     · 그룹7 #6 고급몬스터볼 ×220/100 · #7 특급몬스터볼 ×280/100
   그룹7 의 그 밖 서브(랜덤볼 4종·오브 등)는 배율 없이 ParamData+0x50=1(탈출 판정 생략)만 세운다.
   (공식에 등장하지 않는 볼: 그룹7 #9~12 랜덤볼 4종, 그룹8 포획된몬스터볼 6종) */
const BALL_SPEC = {
  normal: { t: 5, sub: 0, attr: 'all' },       /* 기본몬스터볼 — 속성 9 */
  ball_fire: { t: 5, sub: 1, attr: 'fire' },
  ball_water: { t: 5, sub: 2, attr: 'water' },
  ball_wood: { t: 5, sub: 3, attr: 'wood' },
  ball_dark: { t: 5, sub: 4, attr: 'dark' },
  ball_light: { t: 5, sub: 5, attr: 'light' },
  ball_wind: { t: 5, sub: 6, attr: 'wind' },
  super: { t: 7, sub: 6, attr: 'all' },        /* 고급몬스터볼 ×2.2 */
  hyper: { t: 7, sub: 7, attr: 'all' },        /* 특급몬스터볼 ×2.8 */
};
/* IsCapture 의 등급 기본치표 — .rodata 0x7fc58 int32 [90,80,50,30,7,5], 코드에서 −30 */
const CAP_GRADE = [90, 80, 50, 30, 7, 5];
/* 같은 표 바로 뒤 0x7fc70 — 보너스 8행×6열. 행 = 티어(ParamData+0xb2), 열 = 등급 */
const CAP_BONUS = [
  [5, 4, 3, 2, 1, 1], [6, 5, 4, 3, 1, 1], [7, 6, 5, 4, 2, 2], [8, 7, 6, 5, 2, 2],
  [9, 8, 7, 6, 3, 3], [10, 9, 8, 7, 3, 3], [11, 10, 9, 8, 4, 4], [12, 11, 10, 9, 4, 4],
];
/* ParamData+0x8 의 std 레벨 — Param_stdInit(0x394a4) 이 Lv.1 로 시작하고, IsCapture 가 floor(레벨/40) 을 더한다.
   이 값을 올리는 경로는 아직 확인하지 못했다(새 게임 값 1 → 0). ⑩ 경험치 단계에서 다시 본다. */
const CAP_STD_LV = 1;
/* V1.4.9 — 원작 등급색 1:1. libjccvt.so Ball_stdGradeRGB(0x27d75) → CSWTCH.135(0x7c2d4) 6색.
   ui_window.fbm 타일4 등급 라벨 스트립에 실제로 박혀 있는 색과 같은 값이다(픽셀 실측 일치).
   순서 = common(수) uncommon rare special legend god */
const GRADE_COLOR = { common: '#20c0b2', uncommon: '#226bff', rare: '#fd7139', special: '#b85ef3', legend: '#60a22a', god: '#fccf45' };
const GRADE_WORD = { common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE', special: 'SPECIAL', legend: 'LEGEND', god: 'GOD' };
/* V1.4.9 — 원작 별명능력(지능, 몬스터 레코드 +0x2e, 0~6). msg.fxt 472~477 그대로.
   libjccvt.so Ball_stdNickText(0x28551) 가 JC_fxt2Return(472..477) 을 돌려준다.
   원작 표시 규칙: 이름 앞에 "<지능> <종족명>" (Ball_stdNickText + 종족명 순서 — Game_Monster_DrawInfo1·
   Menu_Monster_Draw1/2/3·Battle_Target_mPaint). Battle_stdAddEx 는 "<등급><지능> <종족명> 획득". */
const ABIL_TXT = ['', '힘좋은', '듬직한', '화려한', '똑똑한', '날렵한', '끈질긴'];
function abilOf(m) {
  if (!m) return '';
  if (m.ab == null) m.ab = 1 + rnd(6);   /* 옛 세이브 개체 — 처음 한 번만 정해 저장된다 */
  return ABIL_TXT[m.ab] || '';
}
/* 원작 이름줄 = "<지능> <종족명>" */
function monFullName(m) { const a = abilOf(m); return a ? a + ' ' + monName(m) : monName(m); }
/* 원작 item_basic.dat / item_food.dat 의 실제 아이템 이름 — 카탈로그에서 그대로 가져온다 */
const ITEM_NM = {}; Object.keys(ITEM).forEach((k) => { ITEM_NM[k] = ITEM[k].name; });
const ITEM_TX = {}; Object.keys(ITEM).forEach((k) => { ITEM_TX[k] = ITEM[k].desc; });
/* 세이브 호환: 예전 potion 키 = 포션(c0) */
ITEM_NM.potion = ITEM_NM.potion || '포션';
/* 지도 이웃 링크 정리 — 원작 mini.mmi 는 이웃이 양방향이지만 디코딩본에 자기 자신을 가리키는
   값(예: 엠페론신전2.w = 40)이 섞여 있어 BFS 길찾기가 끊긴다. 자기 링크를 지우고 역방향을 채운다. */
(function fixMapLinks() {
  const M = MK.maps || {};
  /* 서쪽 이웃은 'ww' 키다('w' 는 지도 폭). 예전 코드가 'w' 를 서쪽으로 착각해 폭을 null 로 지웠다. */
  const INV = { n: 's', s: 'n', e: 'ww', ww: 'e' };
  const DIRS = ['n', 'e', 's', 'ww'];
  Object.keys(M).forEach((k) => {
    const m = M[k];
    DIRS.forEach((d) => { if (m[d] != null && String(m[d]) === String(k)) m[d] = null; });
  });
  Object.keys(M).forEach((k) => {
    const m = M[k];
    DIRS.forEach((d) => {
      const v = m[d];
      if (v == null) return;
      const o = M[v];
      if (!o) { m[d] = null; return; }
      if (o[INV[d]] == null) o[INV[d]] = +k;
    });
  });
})();
const MON = MK.monsters;
/* 몬스터 데이터도 배열 순서(index)가 아니라 고유 번호(no)로 찾는다.
   예전 monOf(no) = MON[no-1] 은 배열 순서가 한 번만 어긋나도 이름·속성·등급이 통째로 밀리는 구조였다. */
const MON_BY_NO = (function () {
  const m = {};
  MON.forEach((x) => { if (x && x.no != null) m[x.no] = x; });
  return m;
})();
const monOf = (no) => MON_BY_NO[no] || MON[no - 1] || MON[0];
function withWa(name) {
  const c = name.charCodeAt(name.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return name + '와';
  return name + ((c - 0xac00) % 28 ? '과' : '와');
}
/* 받침에 맞는 조사를 붙인다: josa('립플라워','을') → '립플라워를' */
function josa(name, kind) {
  const c = name.charCodeAt(name.length - 1);
  const has = (c >= 0xac00 && c <= 0xd7a3) ? (c - 0xac00) % 28 !== 0 : true;
  const table = { '을': ['을', '를'], '이': ['이', '가'], '은': ['은', '는'], '과': ['과', '와'], '으로': ['으로', '로'] };
  const p = table[kind] || [kind, kind];
  return name + (has ? p[0] : p[1]);
}

/* ---------------------------------------------------------- state */
function newState() {
  const st = {
    v: 2, name: '루엔', lv: 1, exp: 0, gold: 300, q: {}, qp: {}, track: null,
    area: 0, x: 0, y: 0, dir: 'down',
    /* V1.5.4 — 시작 몬스터 HP 는 `Ball_stdHPS` 최대HP 로 채운다(아래에서 계산) */
    party: [{ no: 1, lv: 5, hp: 0, exp: 0, nick: '루엔', plus: 0, sp: 5, ab: 1 }],
    box: [],
    dex: {}, items: { normal: 8, super: 2, hyper: 0, c0: 3, c1: 1, ball_fire: 1, m0: 1, m1: 1 },
    boost: {}, ver: 3,
    boxes: {},   /* V1.4.0 — 연 히든 상자(지역 번호 = 1). 원작 Map_boxSetExist 비트필드와 같은 역할 */
    ch: 1, cleared: {}, steps: 0, isl: { lv: 1, exp: 0, cleared: {}, unlocked: false }, st: 0, stp: 0,
    /* V1.5.3 — 행운 번호(ParamData+0xac). 원작 Param_stdInit(0x394a4) 이 새 게임에서 rand()%6 으로 정한다.
       쓰임 ① IsCapture: 대상 속성과 같으면 포획 확률 +2 ② Param_expINIT(0x36208): 그 번호 파티 슬롯의
       레벨업 필요EXP 를 ×120 (다른 슬롯 ×130) — ②는 ⑩ 경험치 단계에서 붙인다. */
    luck: rnd(6),
    /* V1.5.4 — HP 스케일 플래그. 1이면 HP 가 원작(Ball_stdHPS) 스케일이라 migrateSave 가 환산하지 않는다 */
    hps: 1,
    time: Date.now(),
  };
  return st;
}
let S = newState();
let dirty = false;
/* V1.6.1 — 이번 로드에서 파티에 동료를 채웠는지(토스트 안내용) */
let MIG_PARTY_ADDED = 0;

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { }
}
/* ---------------------------------------------------------- 세이브 마이그레이션 (V1.2.2)
   원칙: 기존 저장값은 절대 지우지 않는다.
     · 모르는 키·값은 그대로 보존한다 (Object.assign 으로 d 를 덮어쓰는 방식)
     · 새로 생긴 필드만 기본값으로 채운다 (non-destructive)
     · v1(가장 오래된 포맷) ~ v3 까지 모두 읽는다
     · 읽기에 실패하면 원본을 'mk_save_v2_backup' 에 남겨 두고 아무것도 지우지 않는다 */
const SAVE_BACKUP = SAVE_KEY + '_backup';
function migrateSave(d) {
  const base = newState();
  const hadHps = (+d.hps) === 1;                   /* V1.5.4 — 원본에 플래그가 있어야만 '이미 원작 스케일' */
  const out = Object.assign({}, base, d);          /* d 의 값이 우선, 없는 키만 기본값 */
  const merge = (a, b) => Object.assign({}, a || {}, b || {});
  out.items = merge(base.items, d.items);
  out.boost = merge(base.boost, d.boost);
  out.isl = merge(base.isl, d.isl);
  out.dex = merge({}, d.dex);
  /* V1.4.0 — 아주 옛 저장값에는 도감 값이 1 같은 숫자로 들어 있다. 그대로 두면 markDex 가 던진다. */
  Object.keys(out.dex).forEach((k) => {
    const v = out.dex[k];
    if (!v || typeof v !== 'object') out.dex[k] = { seen: 1 };
  });
  out.q = merge({}, d.q);
  out.qp = merge({}, d.qp);
  out.cleared = merge({}, d.cleared);
  out.boxes = merge({}, d.boxes);   /* V1.4.0 — 예전 세이브에는 없는 키라 빈 객체로 시작(진행 중이던 상자는 다시 닫혀 있다) */
  if (!out.isl.cleared) out.isl.cleared = {};
  if (typeof out.isl.lv !== 'number' || out.isl.lv < 1) out.isl.lv = 1;
  if (typeof out.isl.exp !== 'number') out.isl.exp = 0;
  if (typeof out.isl.unlocked !== 'boolean') out.isl.unlocked = false;
  if (typeof out.luck !== 'number' || out.luck < 0 || out.luck > 5) out.luck = Math.floor(Math.random() * 6);
  if (!Array.isArray(out.box)) out.box = [];
  out.party = (Array.isArray(d.party) ? d.party : []).filter((m) => m && m.no).map((m) => Object.assign({}, m));
  out.box = out.box.filter((m) => m && m.no).map((m) => Object.assign({}, m));
  /* v1 → v2/v3 아이템 키 (예전 'potion' → 새 'c0'). 다른 아이템 값은 그대로 둔다 */
  if (out.items.potion != null) { out.items.c0 = (out.items.c0 || 0) + (out.items.potion || 0); delete out.items.potion; }
  /* 개별 몬스터에 새로 생긴 필드만 보충 */
  out.party.concat(out.box).forEach((m) => {
    if (m.sp == null) m.sp = maxSp(m);
    if (!m.st || typeof m.st !== 'object') m.st = {};
    /* V1.5.9 (⑭) — 옛 저장값의 상태 키 'freeze'(빙) → 'stun'(스턴) 이름 변경. 독은 pz 가 없으면 옛 8% 규칙으로 돈다. */
    if (m.st.freeze > 0) { m.st.stun = Math.max(m.st.stun || 0, m.st.freeze); delete m.st.freeze; }
    if (m.pz === undefined) m.pz = null;
    if (m.plus == null) m.plus = 0;
    if (m.exp == null) m.exp = 0;
    if (m.lv == null) m.lv = 1;
    /* ⑪ 교감도(+0x28)·특수변형(+0x2a) — 옛 세이브에는 없다(0 으로 시작) */
    if (typeof m.feel !== 'number' || m.feel < 0 || m.feel > 999) m.feel = 0;
    if (m.sv == null) m.sv = 0;
    /* V1.4.9 — 별명능력(지능) +0x2e. 옛 세이브 개체에는 1~6 중 하나를 처음 한 번만 정해 둔다
       (원작에 지능 0 인 개체는 표시상 나오지 않는다 — 영상 속 모든 개체가 능력 단어를 달고 있다). */
    if (m.ab == null) m.ab = 1 + Math.floor(Math.random() * 6);
    /* V1.5.8 (⑬) — 장비(+0x08)와 패시브 6슬롯(+0x09). 옛 세이브에는 없으므로 안전한 기본값을 넣는다:
       장비 0(없음), 슬롯 0 = 종족 패시브 1레벨, 나머지 빈 슬롯. */
    if (m.eq == null || m.eq < 0 || m.eq > EQUIPS.length) m.eq = 0;
    if (!Array.isArray(m.ps) || m.ps.length !== PS_SLOTS) m.ps = psDefault(m.no);
  });
  /* V1.5.4 — 최대HP 를 원작 `Ball_stdHPS` 스케일로 옮겼다. 옛 저장값의 HP 는 옛 스케일이므로
     지금 HP 비율(현재HP/옛최대HP)을 그대로 유지한 채 새 스케일로 1회 환산한다.
     (세이브 키·구조는 그대로: mk_save_v2/v3 · v 3 유지, hps 플래그만 추가) */
  if (!hadHps) {
    out.party.concat(out.box).forEach((m) => {
      const nm = maxHp(m);
      if (typeof m.hp === 'number' && m.hp > 0) {
        const om = maxHpLegacy(m);
        m.hp = clamp(Math.round((m.hp / om) * nm), 1, nm);
      } else {
        m.hp = nm;
      }
    });
    out.hps = 1;
  }
  /* V1.6.1 — 파티가 3마리보다 적은 세이브는 **한 번만** 동료를 채운다.
     원작은 필드(3마리 따라오기)·전투(아군 카드 3칸, 적 1~3마리) 모두 3마리 파티를 전제로 한다.
     1마리로는 같은 레벨 야생 1마리와도 승률이 반반이고 첫 수호자는 이길 수 없었다(엔진 전투 20회 시뮬 0/20).
     세이브의 다른 값·보관함·아이템은 건드리지 않고 비어 있는 파티 칸만 채운다. */
  if (!out.pfix) {
    out.pfix = 1;
    if (Array.isArray(out.party) && out.party.length && out.party.length < 3) {
      const before = out.party.length;
      const added = fillParty(out.party, out.el || monOf(out.party[0].no).element);
      MIG_PARTY_ADDED = Math.max(0, out.party.length - before) || added;
      out.party.slice(before).forEach((m) => {
        if (m.ab == null) m.ab = 1 + Math.floor(Math.random() * 6);
        if (!Array.isArray(m.ps) || m.ps.length !== PS_SLOTS) m.ps = psDefault(m.no);
        m.st = {}; m.pz = null; m.feel = 0; m.sv = 0; m.eq = 0; m.plus = 0; m.exp = 0; m.sp = maxSp(m);
        if (m.hp == null || m.hp <= 0) m.hp = maxHp(m);
      });
    }
  }
  out.v = 3;
  return out;
}
/* V1.6.1 — 빈 파티 칸을 같은 속성 커먼 → 다른 커먼 → 아무 종족 순으로 채운다.
   (원작도 야생을 잡아 3마리 파티를 만든다. 여기서는 시작·복구 시점에 같은 역할을 해 준다.) */
function fillParty(party, el) {
  if (!Array.isArray(party)) return 0;
  const before = party.length;
  const have = new Set(party.map((m) => m.no));
  const pool = MON.filter((m) => m.grade === 'common' && m.element === el)
    .concat(MON.filter((m) => m.grade === 'common'))
    .concat(MON);
  for (const sp of pool) {
    if (party.length >= 3) break;
    if (have.has(sp.no)) continue;
    have.add(sp.no);
    /* 장비·패시브까지 확정한 뒤 최대HP 를 계산한다(패시브 HP% 가 반영되게) */
    const m = { no: sp.no, lv: 5, hp: 0, exp: 0, ab: 1 + Math.floor(Math.random() * 6), eq: 0, ps: psDefault(sp.no) };
    m.hp = maxHp(m);
    party.push(m);
  }
  return party.length - before;
}
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
    const ver = d.v == null ? 1 : +d.v;
    if (!(ver >= 1 && ver <= 3)) return false;               /* 미래 포맷이면 건드리지 않는다 */
    if (!MK.maps[d.area] || !Array.isArray(d.party) || !d.party.length) return false;
    S = migrateSave(d);
    revokeLightGodGift();                                    /* V1.3.4: 지급했던 호라이 회수 */
    /* V1.1.1: HP 곡선이 낮아졌으므로 예전 저장값의 HP를 새 최대치로 맞춘다 */
    try { S.party.forEach((m) => { m.hp = Math.max(1, Math.min(maxHp(m), m.hp || maxHp(m))); }); } catch (e) { }
    try { S.box.forEach((m) => { if (m.hp == null) m.hp = maxHp(m); }); } catch (e) { }
    return true;
  } catch (e) {
    /* 읽기 실패 — 원본을 백업해 두고 저장값은 지우지 않는다 */
    try { if (raw && !localStorage.getItem(SAVE_BACKUP)) localStorage.setItem(SAVE_BACKUP, raw); } catch (e2) { }
    try { console.warn('[monster-king] 세이브 읽기 실패 — 원본 백업:', e && e.message); } catch (e3) { }
    return false;
  }
}

/* ---------------------------------------------------------- V1.3.4 선물 회수
   V1.2.4 에서 보관함에 지급했던 66 호라이를 회수한다(사용자 요청 — 직접 구하겠다고 함).
   · 지급 표시(m.gift === 'light_god_v124')가 붙은 개체만 파티·보관함에서 제거한다.
     사용자가 직접 잡은 호라이는 gift 표시가 없으므로 건드리지 않는다.
   · 시작 몬스터·다른 몬스터·아이템·골드는 그대로 둔다.
   · localStorage['mk_gift_light_god_v124']='revoked' 로 다시 지급되지 않게 한다. */
const GIFT_LIGHT_GOD_KEY = 'mk_gift_light_god_v124';
const GIFT_LIGHT_GOD_NO = 66;               /* 호라이 — 빛속성 · 신급 */
const GIFT_REVOKED = 'revoked';
function revokeLightGodGift() {
  try { if (localStorage.getItem(GIFT_LIGHT_GOD_KEY) === GIFT_REVOKED) return false; } catch (e) { }
  if (!S) return false;
  let removed = 0;
  const isGift = (m) => !!(m && m.gift === 'light_god_v124');
  if (Array.isArray(S.party)) {
    const before = S.party.length;
    S.party = S.party.filter((m) => !isGift(m));
    removed += before - S.party.length;
  }
  if (Array.isArray(S.box)) {
    const before = S.box.length;
    S.box = S.box.filter((m) => !isGift(m));
    removed += before - S.box.length;
  }
  /* 파티가 비면 시작 몬스터를 되살린다(사용자가 플레이하던 몬스터는 위에서 지우지 않았다) */
  if (Array.isArray(S.party) && !S.party.length) {
    const st = monOf(starterOf(S.el).no);
    S.party = [{ no: st.no, lv: 5, hp: maxHp({ no: st.no, lv: 5 }), exp: 0 }];
  }
  try { localStorage.setItem(GIFT_LIGHT_GOD_KEY, GIFT_REVOKED); } catch (e) { }
  if (removed) save();
  return removed > 0;
}
/* V1.3.4 — 신급 선물 지급은 중단(회수 요청). 호출부는 그대로 두고 null 만 돌려준다. */
function grantLightGodGift() {
  return null;
}

/* V1.3.3 — 조합석 체험 지급(계정당 1회). 원작에서 캐시아이템이라 상점에 없는 아이템.
   행운의보석 ×2, 신의보석 ×1 을 가방에 넣는다. 기존 세이브의 다른 아이템은 그대로. */
const GIFT_JEWEL_KEY = 'mk_gift_jewel_v131';
function grantJewelGift() {
  try { if (localStorage.getItem(GIFT_JEWEL_KEY)) return null; } catch (e) { }
  if (!S) return null;
  if (!S.items) S.items = {};
  S.items.j0 = (S.items.j0 || 0) + 2;
  S.items.j1 = (S.items.j1 || 0) + 1;
  try { localStorage.setItem(GIFT_JEWEL_KEY, '1'); } catch (e) { }
  save();
  return true;
}

/* ---------------------------------------------------------- monster stats
   V1.5.4 (⑨ 스탯·성장) — 표시 스탯도 원작 `Ball_stdBasic`(0x2985c) 6스탯 산식 그대로.
   이전 `statOf()` 는 종족 공통치 × 10.5%/Lv 였고 MATK/MDEF 가 없었다. */
function statOf(mon, key, lv, plus, ab, sv, m) {
  const o = oStat(mon, lv || 1, plus || 0, ab, sv, m);
  if (key === 'hp') return o.hp;
  if (key === 'defense' || key === 'def') return o.def;
  const v = o[key];
  return v == null ? o.atk : v;
}
/* ------------------------------------------------ ⑬ 장비·패시브 (V1.5.8)
   장비: 개체 레코드 +0x08 = 장비 인덱스+1 (0 이면 없음). 효과는 `Ball_stdBasic` asm 그대로다.
   패시브: 개체 레코드 +0x09 부터 6슬롯 × 2바이트 {레벨(int8), id(byte)} — `Ball_stdPassive` 0x281b8.
     `Param_passiveSet` 0x36ff4 가 out[rec[0]] = rec[+0x86] + (레벨−1)×rec[+0x87] 로 합산하고,
     `Ball_stdBasic` 이 out[0x14] 를 +0x50(HP%), out[0x16] 를 +0x54(SP%) 에 더한다.
     out[0x17] = 자신 경험치 %, out[0x3d] = 골드 % (`Battle_Win_SetResult` 슬롯 루프의 +0x1eb·+0x211). */
const PSK = MKI.passives || [];
const PSK0 = MKI.psk0 || {};
const PS_SLOTS = 6;
function psDefault(no) {
  const s = [];
  for (let i = 0; i < PS_SLOTS; i++) s.push([0, 0]);
  const id = PSK0[no | 0];
  if (id != null && PSK[id]) s[0] = [id | 0, 1];
  return s;
}
function psOf(m) {
  if (!m) return null;
  if (!Array.isArray(m.ps) || m.ps.length !== PS_SLOTS) m.ps = psDefault(m.no);
  return m.ps;
}
function psSig(m) {
  const ps = m && m.ps; if (!ps) return 0;
  let s = 0;
  for (let i = 0; i < PS_SLOTS; i++) { const p = ps[i] || [0, 0]; s = (s * 131 + ((p[0] | 0) * 16 + (p[1] | 0))) | 0; }
  return s;
}
const PA_CACHE = new WeakMap();
function pAgg(m) {
  const out = new Array(0x42).fill(0);
  if (!m) return out;
  const sig = psSig(m);
  const c = PA_CACHE.get(m);
  if (c && c.sig === sig && c.no === (m.no | 0)) return c.out;
  const ps = m.ps || [];
  for (let i = 0; i < PS_SLOTS; i++) {
    const p = ps[i]; if (!p) continue;
    const id = p[0] | 0, lv = p[1] | 0;
    if (lv <= 0) continue;
    const r = PSK[id]; if (!r) continue;
    let v = r.v + (lv - 1) * r.s;
    v = (v << 24) >> 24;                       /* 원작 strb — 8비트 부호 */
    if (r.t >= 0 && r.t < 0x42) out[r.t] = v;
  }
  PA_CACHE.set(m, { sig, no: m.no | 0, out });
  return out;
}
function pVal(m, idx) { return pAgg(m)[idx] | 0; }
function equipOf(m) { const i = (m && m.eq) | 0; return i > 0 ? (EQUIPS[i - 1] || null) : null; }
function eqPct(m, k) { const e = equipOf(m); return e && e.e ? (e.e[k] | 0) : 0; }
function equipEffectText(i) {
  const e = EQUIPS[i | 0]; if (!e) return '';
  const T = [['atk', 'ATK'], ['def', 'DEF'], ['matk', 'MATK'], ['mdef', 'MDEF'], ['hp', '최대HP'], ['spd', 'SPD']];
  const parts = [];
  T.forEach((t) => { const v = e.e[t[0]] | 0; if (v) parts.push(t[1] + ' ' + (v > 0 ? '+' : '') + v + '%'); });
  return parts.join(' · ') || '효과 없음';
}
function dropItem(k, n) {
  if (!S.items[k]) S.items[k] = 0;
  S.items[k] = Math.max(0, (S.items[k] | 0) - (n || 1));
  if (!S.items[k]) delete S.items[k];
}
function equipOn(m, idx) {          /* Ball_stdEquipOn 0x29e78 */
  if (!m) return false;
  const k = 'e' + (idx | 0);
  if (!ITEM[k] || !(S.items[k] > 0)) return false;
  Audio2.sfx('select');            /* 122 — EFC_mdaPlayEFFECT(0x7a) */
  m.eq = (idx | 0) + 1;            /* Ball_stdEquip: +0x08 = 인덱스+1 */
  dropItem(k, 1);                  /* Item_stdDel */
  retouch(m);
  return true;
}
function equipOff(m) {             /* Ball_stdEquipOff 0x29e34 */
  if (!m) return false;
  const e = equipOf(m); if (!e) return false;
  const k = 'e' + (m.eq - 1);
  if (ITEM[k]) S.items[k] = (S.items[k] | 0) + 1;   /* Item_stdAdd — 가방으로 돌려준다 */
  m.eq = 0;                        /* Ball_stdEquip(ball, -1) */
  retouch(m);
  return true;
}
/* Ball_stdBasic 재계산 + 현재 HP/SP 를 새 최대치로 자른다(장비·패시브 변화) */
function retouch(m) {
  if (!m) return;
  PA_CACHE.delete(m);
  const mx = maxHp(m), ms = maxSp(m);
  if (m.hp == null || m.hp > mx) m.hp = mx;
  if (m.sp == null || m.sp > ms) m.sp = ms;
}
/* ---- 원작 item_skill.dat 패시브 스킬 ---- */
const SKD = MKD.skmap || {};
function passivesOf(no) { return SKD[no] || []; }
function psum(no, effs) {
  let v = 0;
  passivesOf(no).forEach((p) => { if (effs.indexOf(p.eff) >= 0) v += p.val || 0; });
  return v;
}
function statPlus(m) { return m.plus || 0; }
/* ------------------------------------------------ ⑨ 원작 최대HP·최대SP (V1.5.4)
   · 최대HP = `Ball_stdHPS` 0x4282e4 asm 그대로:
       B = HP성장(+0x40) + 30 + na4×(HP성장/20)
       최대HP(+0x48) = B + (HP%×B + 99)/100        ← HP%는 +0x50 (장비 detail[8]·패시브 합산)
     `hpUnitOf()` 의 환산 계수가 1이 되어(⑦ 열린 항목 1번) 화면 피해 숫자가 원작 단위(148·177…)가 된다.
   · 최대SP = `Ball_stdSPS` 0x428234 asm 그대로: +0x54 + 5 (특수변형 +0x2a==3 이면 +0x54 + 10).
     +0x54 는 장비·패시브의 SP% 합산 → 지금은 0 이므로 5. 영상 R5 전투에서 아군 카드가 10/10 인 것은
     그 개체들이 특수변형(+0x2a==3)이기 때문이고, R3 파티창·P 45s 전투는 5/5 다.
   · HP% (+0x50)는 장비(⑬ 단계)와 패시브가 채우는 값이라 지금은 0 → 최대HP = B.
     옛 세이브(V1.5.3 이하)는 HP 가 옛 스케일이므로 `migrateSave()` 에서 같은 비율로 옮긴다. */
const SP_MAX = 5;                     /* +0x54(0) + 5 */
const SP_MAX_SV = 10;                 /* 특수변형 +0x54(0) + 10 */
function hpPctOf(m) { return ((m && m.hpPct) | 0) + eqPct(m, 'hp') + pVal(m, 0x14); }   /* +0x50 — 장비 HP% + 패시브 무할의기쁨 */
function spPctOf(m) { return ((m && m.spPct) | 0) + pVal(m, 0x16); }                      /* +0x54 — 패시브 무할의기운 */
function maxHp(m) {
  const B = oStat(monOf(m.no), m.lv || 1, m.plus || 0, m.ab, m.sv).hp;
  return Math.max(1, B + Math.trunc((hpPctOf(m) * B + 99) / 100));
}
function maxSp(m) {
  const base = (m && m.sv) ? SP_MAX_SV : SP_MAX;
  return base + spPctOf(m);
}
/* V1.5.3 이하 세이브의 최대HP(옛 스케일) — 로드 시 같은 HP 비율로 환산하기 위한 것뿐이다 */
function maxHpLegacy(m) {
  const mon = monOf(m.no);
  const p = 1 + 0.045 * (m.plus || 0);
  return Math.max(8, Math.round(mon.hp * (1 + 0.105 * ((m.lv || 1) - 1)) * p * 0.62) + 4);
}
/* ------------------------------------------------ ⑩ 원작 레벨업 필요 EXP 곡선
   · `Ball_stdEXPS` 0x42827c: 몬스터 레코드 +0x24(레벨업 필요 EXP) = lv²×65. `Ball_stdBasic` 끝에서 매번 다시 계산한다.
   · `Param_expINIT` 0x436208: 슬롯 6(주인공)은 ParamData+0x60 레벨로 +0x5c = lv²×65 (asm 0x36238~0x3624a).
   · 영상 실측 2건이 같은 곡선 — R1 STATUS 히어로 Lv.5 `EXP 754/1625`(5²×65), EP2 5:44 에그몽 Lv.9 `EXP 202/5265`(9²×65).
   · (참고) 같은 함수의 파티 슬롯 0~5 레코드(ParamData+0x64+12i)는 lv²×130, 행운 번호(+0xac) 슬롯만 lv²×120 이지만,
     화면에 뜨는 EXP·레벨(파티창 `Menu_detailDrawAbil1` +0x20/+0x24)과 실제 레벨업(`Ball_stdEXP` +0x24)은 모두 lv²×65 다.
     V1.5.4 이하는 `round(24·lv^1.42)` 라는 임의 곡선이었다. */
const EXP_RATE = 65;                    /* lv²×65 */
const LV_MAX = 99;                      /* Ball_stdEXP: 98 < lv 이면 더 올리지 않는다 */
function expNeed(lv) { return (lv | 0) * (lv | 0) * EXP_RATE; }
function expToNext(m) { return Math.max(0, expNeed(m.lv) - (m.exp || 0)); }
/* 레벨업 처리 — 원작 `Ball_stdEXP` 0x429d7c / `Param_expSET` 0x436264 그대로
   while (exp >= need) { exp -= need; lv++; Ball_stdBasic; HP·SP 100% 회복; need 재계산 }
   Lv 99 상한(만렙이면 경험치는 0으로 남는다 — asm 0x29dc6~0x29dd2 클램프) */
function applyExp(m, gain) {
  if (!m) return false;
  /* ⑩·⑬ `Battle_Win_SetResult` 슬롯 루프 — 개체 패시브 out[0x17](+0x1eb) 이 있으면
     exp += (v×exp+99)/100 (그 개체 자신의 경험치 획득량 상승). */
  let g = Math.max(0, gain | 0);
  const pe = pVal(m, 0x17);
  if (pe > 0) g = g + idiv(pe * g + 99, 100);
  m.exp = (m.exp || 0) + g;
  m.lv = m.lv || 1;
  let up = false;
  while (m.lv < LV_MAX && m.exp >= expNeed(m.lv)) { m.exp -= expNeed(m.lv); m.lv++; up = true; }
  if (up) { m.hp = maxHp(m); m.sp = maxSp(m); }   /* Ball_stdHP(m,0,100)·Ball_stdSP(m,0,100) */
  if (m.lv >= LV_MAX) m.exp = 0;
  return up;
}
function applyHeroExp(gain) {
  S.exp += Math.max(0, gain | 0);
  let up = false;
  while (S.lv < LV_MAX && S.exp >= expNeed(S.lv)) { S.exp -= expNeed(S.lv); S.lv++; up = true; }
  if (S.lv >= LV_MAX) S.exp = 0;
  return up;
}
/* 전투 획득 경험치 — `Battle_Win_SetResult` 0x4694dc
   Σ(적 lv×80, 특수변형 +0x2a==3 이면 lv×160) ÷ 3 (정수 나눗셈).
   그 뒤 배율항 `exp = v39 + floor(v39×iter/100)` 의 iter 는 ParamData+0x24(경험치 부스터)일 때만 100,
   BattleData+0x49==1 이면 −40 이다. 미니앱에는 두 상태가 없어 기본값 iter=0(=v39 그대로)이다. */
function battleExpOf(enemies) {
  let sum = 0;
  (enemies || []).forEach((m) => { sum += (m.lv || 1) * (m.sv ? 160 : 80); });
  return Math.floor(sum / 3);
}
/* 골드 — 적 1마리당 `rand()%100 <= 29` 이면 50+적lv (asm 0x469xxx·decomp field_f4 루프).
   원작은 여기에 슬롯 패시브 +0x211(골드 %)를 더하지만 미니앱에는 그 필드가 없다. */
function battleGoldOf(enemies) {
  let g = 0;
  (enemies || []).forEach((m) => { if (rnd(100) <= 29) g += 50 + (m.lv || 1); });
  return g;
}
/* ------------------------------------------------ ⑪ 원작 진화 — 교감도(FEEL +0x28)
   · `Ball_stdFeel` 0x429cd4 asm 그대로:
       feel += x ; feel < 0 → 0 ; 999 이상 → 999 로 두고 **각성** 판정
       각성(특수변형 +0x2a 가 0 일 때만): +0x2a = 3, feel = 0, 종족번호(+0x06) = 종족%1000 + 1000,
         패시브 슬롯 2~5 비움, `Game_Evolve_Set`(연출 큐 + 효과음 119), `Ball_stdBasic`, HP·SP 100%
       이미 각성한 개체는 feel 만 999 로 두고 아무 것도 하지 않는다(진화는 한 번만).
   · 진화표(종족→종족)는 원작에 없다 — `Game_Evolve_*` 는 연출(큐·창)뿐이다.
   · 승리 시 증가식 `Battle_Win_SetResult` 0x4694dc asm(0x6954c~0x697ac):
       d = 적 평균레벨(살아있는 적 lv 합 ÷ 마리수) − 파티 평균레벨(살아있는 슬롯 합 ÷ 수)
       d > 4 → +1 · d == 4 → +2 · −3 ≤ d ≤ 3 → +2 · d < −3 → +3
       여기에 **주인공 속성**(ParamData+0xac, 새 게임에서 rand()%6) 과 그 몬스터의 속성이 같으면 +1 더
       (asm 0x69792: ldrb [ParamData+0xac] ↔ dat copy +0x86 이 같으면 feel = v6+1).
       각성한 개체(+0x2a==3)는 이 호출 자체를 건너뛴다.
   · 영상 대조(V6 59~63s): 드라이픽시 RARE Lv.5 — 진화 직전 FEEL 840/999, 진화 뒤 FEEL 0/999,
     ATK 224→248 · DEF 86→98 · MDEF 80→92 가 P=3 의 +8P / +4P / +4P 와 정확히 맞는다. */
const FEEL_MAX = 999;
function heroAttr() { return (((S.luck | 0) % 6) + 6) % 6; }
function battleFeelOf(enemies, party) {
  const es = (enemies || []).filter((m) => m && (m.lv | 0) > 0);
  const ps = (party || []).filter((m) => m && (m.hp | 0) > 0 && m.no);
  if (!es.length || !ps.length) return 0;
  const avg = (arr) => Math.trunc(arr.reduce((s, m) => s + (m.lv || 1), 0) / arr.length);
  const d = avg(es) - avg(ps);
  if (d > 4) return 1;
  if (d === 4) return 2;
  if (d >= -3) return 2;
  return 3;
}
function applyFeel(m, gain) {            /* Ball_stdFeel 0x429cd4 */
  if (!m) return false;
  let v = (m.feel || 0) + (gain | 0);
  if (v < 0) v = 0;
  if (v > FEEL_MAX) v = FEEL_MAX;
  m.feel = v;
  if (v !== FEEL_MAX) return false;
  if (m.sv) return false;                /* 이미 각성(+0x2a==3) → feel 999 만 두고 진화하지 않는다(asm 0x29cfe) */
  m.sv = 3; m.feel = 0;                  /* +0x2a=3 · 교감도 0 · 종족+1000(외형은 %1000 그대로) */
  /* ⑪·⑬ 각성하면 패시브 슬롯 2~5 를 비운다(`Ball_stdFeel` 0x429cd4 asm 0x29d2a — 원작 슬롯 2~5 는 -1 로 둔다) */
  const ps = psOf(m);
  for (let i = 2; i < PS_SLOTS; i++) ps[i] = [0, 0];
  PA_CACHE.delete(m);
  m.hp = maxHp(m); m.sp = maxSp(m);      /* Ball_stdHP(m,0,100) · Ball_stdSP(m,0,100) */
  return true;
}
function mkWild(no, lv) {
  const mon = monOf(no);
  /* V1.4.9 — 야생 개체도 별명능력(지능)을 달고 나온다. 포획하면 이 값이 그대로 보관함으로 간다 */
  /* V1.5.8 — 패시브 슬롯 0 = 종족 패시브 1레벨(나머지 빈 슬롯). `Ball_stdSet` 0x2a0f0 이
     슬롯 0 을 책 아이템 id 로 채우고 2~5 를 -1 로 두는 구조를 그대로 따랐다. */
  const m = { no, lv, hp: 0, exp: 0, wild: true, ab: 1 + rnd(6), eq: 0, ps: psDefault(no) };
  m.hp = maxHp(m);
  return m;
}

/* ------------------------------------------------ ⑦ 원작 전투 데미지 공식 (V1.5.1)
   근거 = libjccvt.so(배틀몬스터 리부트 v1.0.4, work/bm7/apk/lib/armeabi-v7a)
   · 스탯 `Ball_stdBasic` 0x2985c — 종족 기본치 item_stts.dat[S0..S5] + 속성×등급 보정 item_attr.dat[A0..A5]
       ATK  = 2×(S0/2 + 2×(A0 + 2×(na0+P) + lv + Q))
       DEF  = 2×(S1/4 + A1 + lv + Q + 2×(na1+P))
       MATK = 2×(S2/2 + 2×(A2 + 2×(na2+P) + lv + Q))
       MDEF = 2×(S3/4 + A3 + lv + Q + 2×(na3+P))
       HP성장 = ((na4+P+5×A4+lv+Q)×4 + S4/2)×3/2, 최대HP = HP성장 + 30 + na4×(HP성장/20)
       SPD = na5×(na5+lv+(S5+A5)/2+Q+2P)/2 + ((S5+A5)/2+lv+Q+na5+2P)×10
       (na = 별명능력 ±1 표 0x7c324 · P = 특수변형 +0x2a, 미구현=0 · Q = 강화단계 +0x2b)
   · 명중 `Param_dmgIsRATE` 0x36e90 — 레벨차 d = 공격−수비: d>10 100%, −9≤d≤10 95%, −19≤d≤−10 90%, d<−19 85%
       (SPD·회피 스탯은 쓰지 않는다. 대상이 특정 조건이면 무조건 명중)
   · 물리 `Param_dmg1BASIC` 0x37e94 — 피해 = max(0, ⌊atk%×atkStat/100⌋ − max(0, ⌊def%×defStat/100⌋)) · 속성 상성 없음
       `Param_atk1DAMAGE` 0x36fb4 — atkStat = (ATK%×ATK+99)/100 + ATK + ATK×(rand()%3)/100 + na0×ATK/20
       `Param_def1DAMAGE` 0x36f80 — defStat = (DEF%×DEF+99)/100 + DEF + na1×DEF/20
       atk%/def% = ACTIVE(기본 100 + 버프) + PASSIVE
   · 마법 `Param_dmg2BASIC` 0x3764c — 같은 식을 MATK/MDEF 로(atk2/def2 DAMAGE 0x36f40·0x36f0c). 속성 상성만 배율:
       `Param_attrStrength` 0x35d40 +1(유리) 이면 +40%(×1.4), −1(불리) 이면 −60%(×0.4)
   · 크리 `Param_atk1CRITICAL` 0x37c3c · `Param_atk2CRITICAL` 0x373d4 — 확률% = 레벨차>5 ? 30 : (≥−2 ? 20 : (≥−8 ? 5 : 1))
       + 유리상성 10 + 패시브, 피해 +50%. 원작은 이 판정을 스킬(dmg1/2SKILL) 경로에서만 부른다.
   미니앱 HP 는 아직 원작 스케일이 아니라(원작 Lv1 커먼 HP 247 ↔ 미니앱 46) 원작 단위로 계산한 피해를
   그 개체의 HP 비율(미니앱 최대HP ÷ 원작 최대HP)로 환산한다 — 처치까지 걸리는 타격 수는 원작과 같다.
   (⑨ 스탯·성장 단계에서 HP 를 원작 값으로 옮기면 계수는 1이 된다) */
const NICK_AB = [[0, 0, 0, 0, 0, 0], [1, -1, 0, 0, 0, 0], [-1, 1, 0, 0, 0, 0],
  [0, 0, 1, -1, 0, 0], [0, 0, -1, 1, 0, 0], [0, 0, 0, 0, -1, 1], [0, 0, 0, 0, 1, -1]];
const elIdx = (el) => { const i = ELCYCLE.indexOf(el); return i < 0 ? 0 : i; };
const grIdx = (g) => { const i = GRADE_ORDER.indexOf(g); return i < 0 ? 0 : i; };
function idiv(a, b) { return Math.trunc(a / b); }
function naOf(ab, k) { const r = NICK_AB[clamp(ab | 0, 0, 6)] || NICK_AB[0]; return r[k] | 0; }
function oStat(mon, lv, plus, ab, sv, m) {
  const S = (MK.spc && MK.spc[(mon.no || 1) - 1]) || [2, 6, 5, 4, 3, 3];
  const g = MK.aga && MK.aga[elIdx(mon.element)];
  const AT = (g && g[grIdx(mon.grade)]) || [0, 0, 0, 0, 0, 0];
  /* ⑪ P = 특수변형(+0x2a). 원작 `Ball_stdBasic` 0x2985c asm 은 이 값을 ATK 쪽 항에 ×4,
     DEF 쪽 항에 ×4, HP성장 항에 ×4×(3/2), SPD 항에 (na5+20) 만큼 더한다 — 각성 개체는 +3. */
  const Q = plus | 0, P = sv ? 3 : 0, L = lv | 0;
  const n = [0, 1, 2, 3, 4, 5].map((k) => naOf(ab, k));
  const h = idiv(S[5] + AT[5], 2);
  const hpb = idiv(((n[4] + P + 5 * AT[4] + L + Q) * 4 + idiv(S[4], 2)) * 3, 2);
  /* ⑬ 장비 SPD%(detail[5]) — `Ball_stdBasic` asm 0x29b80: +0x44 = (+0x44×d5+99)/100 + +0x44 */
  let spd = idiv(n[5] * (n[5] + L + h + Q + 2 * P), 2) + (h + L + Q + n[5] + 2 * P) * 10;
  const sp = m ? eqPct(m, 'spd') : 0;
  if (sp) spd = idiv(spd * sp + 99, 100) + spd;
  return {
    atk: 2 * (idiv(S[0], 2) + 2 * (AT[0] + 2 * (n[0] + P) + L + Q)),
    def: 2 * (idiv(S[1], 4) + AT[1] + L + Q + 2 * (n[1] + P)),
    matk: 2 * (idiv(S[2], 2) + 2 * (AT[2] + 2 * (n[2] + P) + L + Q)),
    mdef: 2 * (idiv(S[3], 4) + AT[3] + L + Q + 2 * (n[3] + P)),
    hpb,
    hp: hpb + 30 + n[4] * idiv(hpb, 20),
    spd,
  };
}
/* 원작 속성 상성 — 수(0)→화(1)→목(2)→풍(3)→광(4)→악(5)→수 로 한 바퀴 */
function attrStrength(a, b) {
  const i = elIdx(a), j = elIdx(b);
  if ((i + 1) % 6 === j) return 1;
  if ((i + 5) % 6 === j) return -1;
  return 0;
}
/* 명중 — 레벨차만 쓴다(Param_dmgIsRATE 0x36e90: 1000/950/900/850 ‰) */
function hitRate(aLv, dLv) {
  const d = (aLv | 0) - (dLv | 0);
  if (d > 10) return 1;
  if (d >= -9) return 0.95;
  if (d >= -19) return 0.9;
  return 0.85;
}
/* 크리 확률% — Param_atk1/2CRITICAL */
function critRate(att, def, lowHp) {
  const d = (att.lv | 0) - (def.lv | 0);
  const s = attrStrength(monOf(att.no).element, monOf(def.no).element);
  let c = d > 5 ? 30 : (d >= -2 ? 20 : (d >= -8 ? 5 : 1));
  if (s > 0) c += 10;
  c += psum(att.no, ['critM', 'critH', 'critS']);
  if (lowHp) c += psum(att.no, ['critLow']);
  return clamp(c, 0, 100);
}
/* 미니앱 HP → 원작 HP 단위 환산 계수 */
function hpUnitOf(m) {
  const o = oStat(monOf(m.no), m.lv || 1, m.plus, m.ab, m.sv);
  return clamp((m.max || maxHp(m)) / Math.max(1, o.hp), 0.02, 1);
}
/* 원작 피해 계산 — magic=false 칼(물리·Param_dmg1BASIC) / true 결계(마법·Param_dmg2BASIC) */
function calcDamage(att, def, magic, atkPct, defPct, lowHp) {
  const am = monOf(att.no), dm = monOf(def.no);
  const A = oStat(am, att.lv, att.plus, att.ab, att.sv);
  const D = oStat(dm, def.lv, def.plus, def.ab, def.sv);
  const r = rnd(3);
  const aBase = magic ? A.matk : A.atk;
  const dBase = magic ? D.mdef : D.def;
  /* ⑬ 장비 % — `Param_atk1DAMAGE` 0x36fb4 / `Param_def1DAMAGE` 0x36f80 은
     (ATK%×ATK+99)/100 을 ATK 앞에 더한다(ATK%=+0x58, DEF%=+0x5c, MATK%=+0x60, MDEF%=+0x64). */
  const aEq = eqPct(att, magic ? 'matk' : 'atk'), dEq = eqPct(def, magic ? 'mdef' : 'def');
  const aStat = idiv(aEq * aBase + 99, 100) + aBase + idiv(aBase * r, 100) + idiv(aBase * naOf(att.ab, magic ? 2 : 0), 20);
  const dStat = idiv(dEq * dBase + 99, 100) + dBase + idiv(dBase * naOf(def.ab, magic ? 3 : 1), 20);
  let raw = idiv(atkPct * aStat, 100) - Math.max(0, idiv(defPct * dStat, 100));
  raw = Math.max(0, raw);
  let em = 1;
  if (magic) {
    const s = attrStrength(am.element, dm.element);
    if (s > 0) { raw += idiv(raw * 40, 100); em = 1.4; }
    else if (s < 0) { raw -= idiv(raw * 60, 100); em = 0.4; }
  }
  const dmg = Math.max(0, Math.round(raw * hpUnitOf(def)));
  return { dmg, em, crit: critRate(att, def, lowHp) };
}

/* ---------------------------------------------------------- 상태이상 (⑭ V1.5.9 — 원작 APK 대조)
   원작 상태 이름은 msg.fxt 417~425 그대로 **7종** — 독·석화·유혹·혼란·수면·스턴·침묵 (+변신 상태).
   이전(≤V1.5.8)은 독·잠·빙·혼·침 5종의 임의 이름이었고, 스킬 이름 문자열(SKST)을 훑어 상태를 골랐다.
   원작은 **종족마다 `Battle_Monster_XXXX_procSkill` 이 스킬 종류(kind)를 돌려주고**,
   `Param_dmg2SKILL` 0x38700 의 switch 가 kind 별로 active 슬롯(rec+0x3c+12×kind)에
   `Param_activeSet(slot, id, a2, power)` 로 상태를 넣는다 — 지속 턴 = a2+1.
     kind 1        카오스   → 슬롯 1,   a2 12 → 13턴, 혼란
     kind 2~5      프리즈   → 슬롯 2~5, a2 3  → 4턴,  스턴
     kind 6        체인지락 → 슬롯 6,   a2 7  → 8턴,  석화
     kind 7        사일런트 → 슬롯 7,   a2 32 → 33턴, 침묵
     kind 8        템테이션 → 슬롯 8,   a2 19 → 20턴, 유혹
     kind 9~11     딥슬립   → 슬롯 9~11,a2 14 → 15턴, 수면
     kind 27~29    포이즌   → 슬롯 27~29,a2 10 → 11턴, 독 (power = 그 타격의 피해)
   id = 상성 유리(Param_attrStrength>0)면 +3 · 아니면 −3 — 독 틱 수가 이 부호로 갈린다(+3: 3틱, −3: 2틱).
   반사: kind 마다 `rand()%100 < defRec[0x202 등]`(passive out[] t = 46·48·50·52·53·54) 이면
   방어자 대신 **공격자 자신**에게 붙는다(혼란반사·중독반사·슬립반사·석화반사·침묵반사·유혹반사·변신반사).
   독 피해: `Param_dmgPOISON` 0x4384c4 — 슬롯 27/28/29 표(0x7d43a) × power × 중첩 /100. */
const STATUS = {
  poison:  { kr: '독',   color: '#b06cff', fx: 'poison' },
  stone:   { kr: '석화', color: '#b9a98a', fx: 'rock' },
  charm:   { kr: '유혹', color: '#ff7cc0', fx: 'curse' },
  confuse: { kr: '혼란', color: '#ffb43a', fx: 'curse' },
  sleep:   { kr: '수면', color: '#8fb6e8', fx: 'sleep' },
  stun:    { kr: '스턴', color: '#6fd6ff', fx: 'ice' },
  silence: { kr: '침묵', color: '#c9c9c9', fx: 'mute' },
};
/* 종족 번호 → 스킬 종류(a2). APK `Battle_Monster_XXXX_procSkill` (0x445ec 디스패치 테이블) 실측.
   0/없음 = 특수 효과 없는 일반 스킬(75종). */
const SKILL_KIND = {3:1,4:2,5:35,8:3,11:35,13:1,16:4,17:1,20:5,25:21,29:22,31:45,33:12,34:46,36:23,38:47,41:13,44:48,46:36,47:18,51:27,53:36,54:19,57:28,60:36,61:20,62:29,66:37,69:38,73:39,74:30,75:9,78:31,79:10,82:40,83:11,85:32,90:14,91:6,93:7,95:6,98:15,99:7,102:16,104:6,108:7,109:17,111:8,112:24,116:8,118:41,120:42,123:25,124:43,127:8,130:26,131:44};
/* 스킬 종류 → [상태 키, 지속 턴(a2+1)]. `Param_dmg2SKILL` 0x38700 switch 그대로. */
const KIND_ST = {
  1: ['confuse', 13],
  2: ['stun', 4], 3: ['stun', 4], 4: ['stun', 4], 5: ['stun', 4],
  6: ['stone', 8], 7: ['silence', 33], 8: ['charm', 20],
  9: ['sleep', 15], 10: ['sleep', 15], 11: ['sleep', 15],
  27: ['poison', 11], 28: ['poison', 11], 29: ['poison', 11],
};
/* 반사 패시브 (out[] t) — `Param_dmg2SKILL` 의 `rand()%100 < defRec[0x202·0x206·0x208·0x209·0x20a·0x204·0x207·0x205]` */
const KIND_REFLECT = { 1: 46, 6: 52, 7: 53, 8: 54, 9: 50, 10: 50, 11: 50, 24: 51, 25: 51, 26: 51, 27: 48, 28: 48, 29: 48, 38: 49, 39: 49, 40: 49 };
/* 독 틱 % — `Param_dmgPOISON` 0x4384c4 가 읽는 표 0x7d43a. [|v|=3, |v|=2, |v|=1] */
const POISON_TBL = { 27: [6, 50, 30], 28: [10, 60, 40], 29: [20, 70, 40] };
function skillKindOf(no) { const k = SKILL_KIND[no | 0]; return k == null ? 0 : (k | 0); }
function skillStatus(mon) {
  const kind = skillKindOf(mon && mon.no);
  const t = KIND_ST[kind];
  return t ? { k: t[0], n: t[1], kind } : null;
}
function attrAdvantageOf(att, tgt) {
  try { return attrStrength(monOf(att.no).element, monOf(tgt.no).element) > 0; } catch (e) { return false; }
}
function stOf(m) { if (!m.st) m.st = {}; return m.st; }
function hasSt(m, k) { return !!(m.st && m.st[k] > 0); }
function addSt(m, k, n) { const s = stOf(m); s[k] = Math.max(s[k] || 0, n); }
function cureSt(m, k) {
  if (!m.st) return;
  if (k === 'all') { m.st = {}; m.pz = null; } else { delete m.st[k]; if (k === 'poison') m.pz = null; }
}
function stText(m) {
  if (!m || !m.st) return '';
  return Object.keys(STATUS).filter((k) => m.st[k] > 0).map((k) => STATUS[k].kr).join(' ');
}
/* 스킬 종류가 건 상태이상을 실제로 넣는다 — 반사 패시브·상성 부호·독 중첩까지. */
function applySkillStatus(src, tgt, kind, power) {
  const t = KIND_ST[kind | 0];
  if (!t) return null;
  const k = t[0];
  let real = tgt, reflected = false;
  const rt = KIND_REFLECT[kind | 0];
  if (rt != null) {
    const ch = pVal(tgt, rt);
    if (ch > 0 && rnd(100) < ch) { real = src; reflected = true; }
  }
  if (!real || real.hp <= 0) return null;
  if (k === 'poison') {
    /* activeSet(slot, id, a2, power): 같은 슬롯에 다시 걸면 중첩[+2]++ · power[+8] = max(기존, 이번 피해) */
    const v = attrAdvantageOf(src, tgt) ? 3 : -3;
    const cur = real.pz;
    real.pz = cur ? { kind: kind | 0, v: cur.v, cnt: (cur.cnt | 0) + 1, pw: Math.max(cur.pw | 0, power | 0) }
      : { kind: kind | 0, v, cnt: 1, pw: power | 0 };
    if (!cur) real.pz.v = v;
    real.st.poison = Math.abs(real.pz.v);
  } else addSt(real, k, t[1]);
  return { k, n: t[1], reflected, real };
}
/* 독 한 틱 — `Param_dmgPOISON`: 표% × power × 중첩 /100, 처리 뒤 값 3→2→1(사라짐) · −3→−2(사라짐).
   돌려주는 값 = 이번 틱 피해(0 이면 없음). */
function poisonTick(m) {
  const pz = m && m.pz;
  if (!pz) return 0;
  const tb = POISON_TBL[pz.kind];
  if (!tb) return 0;
  const a = Math.abs(pz.v | 0);
  const pct = a === 3 ? tb[0] : a === 2 ? tb[1] : a === 1 ? tb[2] : 0;
  const d = Math.max(0, Math.floor(pct * (pz.pw | 0) * (pz.cnt | 0) / 100));
  if (pz.v === -3) pz.v = -2; else if (pz.v < 0) pz.v = 0; else pz.v = (pz.v | 0) - 1;
  if (pz.v === 0) { m.pz = null; if (m.st) m.st.poison = 0; }
  else if (m.st) m.st.poison = Math.abs(pz.v);
  return d;
}

/* ---------------------------------------------------------- audio
   V1.5.0 — 원작 `EFC_mda*` 재생 규칙 그대로 (APK libjccvt.so)
   · `EFC_mdaPlayBACK` 0x1d149 / `EFC_mdaSetBACK` 0x1d0d5 : BGM 1채널, 같은 곡이면 다시 걸지 않는다
   · `EFC_mdaPlayEFFECT` 0x1d0b1 : 효과음은 겹쳐 재생(채널 4개)
   · `EFC_mdaPlayEFFECT2` 0x1d6e5 : StopALL 뒤 하나만 — 전투 시작(124)·승리(115)·포획 시작(116)·진화(119)
   · `Param_setupSET` 0x36579 : 사운드 모드(MdaData[232]) · 볼륨 0~5(MdaData[233], 0이면 StopALL) · 진동(MdaData[235])
     setup.dat(44B)에 세이브와 따로 저장된다 → 여기서는 localStorage `mk_opt_v1` 로 같은 항목만 보관 */
const AUDIO_OPT_KEY = 'mk_opt_v1';
const Audio2 = {
  bgm: null, cur: '', last: 'field',
  mode: 0,          /* 0 모두 · 1 효과음만 · 2 배경음만  (원작 MdaData[232]) */
  vol: 5,           /* 0~5 6단계 (원작 MdaData[233]) — 0이면 모든 소리를 멈춘다 */
  vib: 2,           /* 0 끔 · 1 약 · 2 강 (원작 MdaData[235]) */
  playing: [],
  get on() { return this.vol > 0; },          /* 하위 호환 */
  get bgmOn() { return this.vol > 0 && this.mode !== 1; },
  get sfxOn() { return this.vol > 0 && this.mode !== 2; },
  get gain() { return this.vol / 5; },
  load() {
    try {
      const o = JSON.parse(localStorage.getItem(AUDIO_OPT_KEY) || '{}') || {};
      if (o.mode != null) this.mode = clamp(o.mode | 0, 0, 2);
      if (o.vol != null) this.vol = clamp(o.vol | 0, 0, 5);
      if (o.vib != null) this.vib = clamp(o.vib | 0, 0, 2);
    } catch (e) { }
  },
  store() {
    try { localStorage.setItem(AUDIO_OPT_KEY, JSON.stringify({ mode: this.mode, vol: this.vol, vib: this.vib })); } catch (e) { }
  },
  init() { this.load(); },
  /* 설정을 바꾼 뒤 즉시 반영 — 원작은 Param_setupSET→EFC_mdaVOLUME(0) */
  apply() {
    if (!this.bgmOn) this.stop();
    if (!this.sfxOn) this.stopSfx();
    else if (this.bgm && this.bgm.volume != null) this.bgm.volume = 0.55 * this.gain;
    if (this.bgmOn && !this.bgm && this.last) this.play(this.last);
  },
  play(name, loop = true) {
    this.last = name;
    if (!this.bgmOn) { this.stop(); return; }
    if (this.cur === name) return;
    this.stop();
    const a = new Audio('assets/audio/' + name + '.mp3');
    a.loop = loop; a.volume = 0.55 * this.gain;
    const p = a.play();
    if (p && p.catch) p.catch(() => { });
    this.bgm = a; this.cur = name;
  },
  stop() { if (this.bgm) { try { this.bgm.pause(); } catch (e) { } this.bgm = null; this.cur = ''; } },
  sfx(name) {
    if (!this.sfxOn) return;
    try {
      const a = new Audio('assets/audio/' + name + '.mp3');
      a.volume = 0.7 * this.gain;
      a.play().catch(() => { });
      this.playing = this.playing.filter((x) => !x.paused);
      this.playing.push(a);
      a.addEventListener('ended', () => { this.playing = this.playing.filter((x) => x !== a); });
    } catch (e) { }
  },
  /* 원작 EFC_mdaPlayEFFECT2 — 진행 중인 효과음을 모두 멈추고 하나만 재생 */
  sfx2(name) { this.stopSfx(); this.sfx(name); },
  stopSfx() { this.playing.forEach((a) => { try { a.pause(); } catch (e) { } }); this.playing = []; },
  /* 원작 EFC_mdaVIBRATE — 진동은 화면 흔들림이 아니라 기기 진동 */
  vibrate(ms) {
    if (!this.vib || !navigator.vibrate) return;
    try { navigator.vibrate(this.vib === 2 ? ms : Math.max(8, Math.round(ms / 2))); } catch (e) { }
  },
};

/* 원작 `GameCanvas_mdaPlay` 0x60a91 — 화면 상태(GameData.field_4)와 맵 속성으로 BGM을 고른다.
   필드(1·15·17~20)는 `.mif` mapType(=MK.maps[a].g) 하나로 결정되고,
   레인타운(6)·에디스타운(36)·가리프타운(66)만 따로 02_town, 나머지는 mapType 순서대로다.
     0 → 04_forest · 1·4(사막·던전) → 06_cave · 2 → 07_temple · 3 → 05_beach · 5 → 03_inside · 6/기타 → 11_air2 */
const BGM_TOWN_AREAS = [6, 36, 66];function bgmForArea(area) {
  if (BGM_TOWN_AREAS.indexOf(area) >= 0) return 'town';
  const g = ((MK.maps || {})[area] || {}).g;
  if (g === 0) return 'field';
  if (g === 1 || g === 4) return 'cave';
  if (g === 2) return 'temple';
  if (g === 3) return 'beach';
  if (g === 5) return 'inside';
  return 'air2';
}

/* 원작 환경설정(msg.fxt 203 사운드 · 204 볼륨 · 205 진동)의 세 줄 — 값은 오른쪽 버튼을 눌러 단계적으로 바뀐다 */
function audioOptionRows(body) {
  const MODE = ['모두', '효과음', '배경음'];
  const VIB = ['끔', '약', '강'];
  const cyc = (label, valFn, nextFn, sub) => {
    const r = el('<div class="row"><div class="grow"><div class="t1">' + label + '</div>' + (sub ? '<div class="t2">' + sub + '</div>' : '') + '</div></div>');
    const b = el('<button class="btn small">' + valFn() + '</button>');
    b.onclick = () => {
      nextFn();
      Audio2.store(); Audio2.apply();
      b.textContent = valFn();
    };
    r.appendChild(b); body.appendChild(r);
  };
  cyc('사운드', () => MODE[Audio2.mode], () => {
    Audio2.mode = (Audio2.mode + 1) % 3;
    UI.topToast('사운드 ' + MODE[Audio2.mode]);
  }, '모두 · 효과음만 · 배경음만 (원작 사운드)');
  cyc('볼륨', () => Audio2.vol + ' / 5', () => {
    Audio2.vol = (Audio2.vol + 1) % 6;
    if (Audio2.vol > 0) setTimeout(() => Audio2.sfx('select'), 40);   /* 원작은 볼륨 변경 때 123(23_effe9)을 들려준다 */
  }, '0~5 단계 · 0이면 모든 소리를 멈춤 (원작 볼륨)');
  cyc('진동', () => VIB[Audio2.vib], () => {
    Audio2.vib = (Audio2.vib + 1) % 3;
    Audio2.vibrate(30);
  }, '기기 진동 (원작 진동 설정)');
}

/* ---------------------------------------------------------- sprite draw */
function spriteRect(rec) { return rec; }
function drawArt(ctx, rect, x, y, w, h) {
  if (!rect || !IMG.art) return;
  ctx.drawImage(IMG.art, rect[0], rect[1], rect[2], rect[3], x, y, w, h);
}
function drawMonFrame(ctx, no, back, slot, fi, x, y, w, h) {
  const rec = sprFront(no);
  if (!rec) return false;
  let s = null;
  s = rec.slots[slot] || rec.slots[rec.pose - 1] || rec.slots.find(Boolean);
  if (!s || !s.f.length) return false;
  const r = s.f[fi % s.f.length];
  ctx.drawImage(IMG.mon, r[0], r[1], r[2], r[3], x, y, w, h);
  return true;
}
function monCanvas(no, back, size, slot, fi) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const rec = sprFront(no);
  if (!rec || !IMG.mon) { drawNoArt(c, size, 0, 0, size, size); return cv; }
  /* V1.2.6 — slot 0(정면)을 넘긴 호출도 '그 몬스터의 기본 자세(pose)'를 따른다.
     반쪽 몸통 13종은 pose=3(옆모습)이라 도감·파티·보관함 어디서도 반쪽 그림이 나오지 않는다. */
  const si = (slot == null || slot === 0) ? ((rec.pose || 1) - 1) : slot;
  let s = (rec.slots[si] || rec.slots[0]);
  if (!s) { drawNoArt(c, size, 0, 0, size, size); return cv; }
  const r = s.f[(fi || 0) % s.f.length];
  const sc = Math.min((size - 4) / r[2], (size - 4) / r[3]);
  const w = Math.round(r[2] * sc), h = Math.round(r[3] * sc);
  /* V1.3.4 — 원작 창처럼 확대해서 보여 줄 때는 부드럽게 늘린다.
     24px 스프라이트를 정수배가 아닌 크기(37px 등)로 픽셀 확대하면 한 열만 두 배가 되어
     가운데 이음새가 더 도드라져 '반으로 잘린' 것처럼 보였다. 1:1 이하일 때는 그대로 둔다. */
  if (sc > 1.8) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; }
  c.drawImage(IMG.mon, r[0], r[1], r[2], r[3], (size - w) / 2, size - h - 2, w, h);
  return cv;
}

/* 원작 전투결과 창의 주인공 행(수련생 루엔) 초상 — 필드 아틀라스의 주인공 정면 1프레임 */
function heroFaceCanvas(size) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const sl = (AT && AT.hero) ? (AT.hero['0'] || AT.hero['2'] || AT.hero['1']) : null;
  const r0 = sl && sl.f && sl.f[0];
  const src = sl && sl.sheet === 'obj' && IMG.obj ? IMG.obj : IMG.art;
  if (!r0 || !src) { drawNoArt(c, size, 0, 0, size, size); return cv; }
  const sc = Math.min((size - 4) / r0[2], (size - 4) / r0[3]);
  const w = Math.round(r0[2] * sc), h = Math.round(r0[3] * sc);
  if (sc > 1.8) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; }
  try { c.drawImage(src, r0[0], r0[1], r0[2], r0[3], (size - w) / 2, size - h - 2, w, h); } catch (e) { drawNoArt(c, size, 0, 0, size, size); }
  return cv;
}

/* ---------------------------------------------------------- 도감 상세용 또렷한 스프라이트 (V1.4.4)
   monCanvas 는 주어진 칸(size)에 맞추느라 소수 배율로 늘리고, 1.8배를 넘으면 부드럽게(blur)
   그려서 상세 창의 썸네일·애니메이션이 뭉개져 보였다(사용자 신고 "그림 깨져있고").
   여기서는 원본 픽셀을 정수 배율(k)로만 키워 비트맵을 만들고, 그 비트맵을 1:1 로 보여 준다. */
function monSlotFrames(no) {
  const rec = sprFront(no);
  if (!rec || !rec.slots) return null;
  /* 반쪽 몸통 13종은 pose=3(옆모습)이라 monCanvas 와 같은 자세를 쓴다 */
  const si = (rec.pose || 1) - 1;
  const sl = rec.slots[si] || rec.slots[0] || rec.slots.find(Boolean);
  return (sl && sl.f && sl.f.length) ? sl.f : null;
}
function monCrispScale(no, maxW, maxH) {
  const fl = monSlotFrames(no);
  if (!fl) return { k: 1, w: 40, h: 40 };
  const w = fl[0][2] || 40, h = fl[0][3] || 40;
  let k = Math.floor(Math.min(maxW / w, maxH / h));
  if (!(k >= 1)) k = 1;
  if (k > 6) k = 6;
  return { k, w, h };
}
function monCrisp(no, maxW, maxH) {
  const sc = monCrispScale(no, maxW, maxH);
  const fl = monSlotFrames(no);
  const cv = document.createElement('canvas');
  if (!fl) { cv.width = 40; cv.height = 40; drawNoArt(cv.getContext('2d'), 40, 0, 0, 40, 40); return cv; }
  cv.width = sc.w * sc.k; cv.height = sc.h * sc.k;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const r = fl[0];
  c.drawImage(IMG.mon, r[0], r[1], r[2], r[3], 0, 0, cv.width, cv.height);
  return cv;
}

/* ---------------------------------------------------------- field */
const TILE = 16;          // 한 타일 = 16px
/* V1.4.0 — 원작 이동 속도로 맞춤
   원작 Field_Hero_procMOVE 는 걷기 6px/게임틱·20fps = 120px/s → 16px 타일 한 칸 = 133ms.
   V1.3.x 는 170ms(94px/s)로 원작보다 1.28배 느렸다(사용자가 "원작이 1.25배 빨랐다"고 한 그 차이). */
const TILE_MS = 133;      // 한 타일을 걷는 시간(ms) — 보간 이동
/* 원작 걷기 8프레임 × 50ms = 400ms = 48px = 3타일 (Field_Hero_procAction 슬롯 3·4·5) */
const WALK_FRAME_MS = 50; // 걷기 애니메이션 프레임 간격(ms)
/* 주인공은 2탭 정지/걷기 슬롯의 셀 높이가 38~42px 로 달라서, 42px 고정으로 늘리면
   걷기 시작할 때 몸이 커졌다 작아졌다 한다. 원작처럼 '픽셀 고정 배율'로 그린다. */
const HERO_K = 42 / 39;

/* ---------------- 야생 조우 빈도 (V1.1.0) ----------------
   이전: 9~18걸음마다 62% 판정 → 걷는 내내 전투가 끊이지 않았다.
   지금: 34~59걸음마다 35% 판정 + 전투·지역이동 직후 16걸음 안전 쿨다운.
   → 조우 1회당 평균 70~80걸음(약 13초 걸음)으로 체감 4~5배 줄어든다. */
const ENC_STEPS_MIN = 34;   // 조우 판정까지 최소 걸음
const ENC_STEPS_VAR = 26;   // 추가로 0~25걸음
const ENC_RATE = 0.35;      // 판정 한 번의 조우 확률
const ENC_SAFE_STEPS = 16;  // 전투·지역이동 직후 안전 걸음(이 동안 조우 없음)

/* ---------------------------------------------------------- V1.1.2 지도 보정
   .mdt 오른쪽 끝 5칸은 지도 편집기 버퍼의 잔여 데이터다. 모든 화면에서 접합선이 정확히 w-5 칸에서
   나타나고, 그 5칸을 그리면 지형이 세로로 어긋나 보인다(원작 지도 데이터 자체의 흠).
   아래 목록은 149개 화면을 실제로 렌더해 접합선 점수가 중앙값의 2.2배를 넘은 화면들이다. */
const MAP_MARGIN = new Set([2,5,6,7,8,9,10,11,12,13,15,16,17,18,19,20,21,27,28,30,31,32,33,34,35,36,43,44,45,46,47,52,53,54,55,56,57,59,62,63,64,65,66,67,68,70,71,72,73,76,77,81,97,98,99,103,107,110,114,121]);
/* V1.4.3 — 모든 .mdt 평면의 오른쪽 끝 MAP_XCROP(5)칸은 지도 편집기 버퍼 잔여 데이터다.
   V1.1.2 에서는 접합선이 보이는 58개 화면만 잘랐는데, .mif 의 포털·스폰·상자·오브젝트 좌표를
   평면과 대조해 보니 **모든 화면이 5칸 어긋나** 있었다(포털 착지 249건이 벽, 스폰 106건이 벽).
   즉 평면의 마지막 5칸은 화면 밖이고, .mif 좌표는 평면 열보다 5가 크다. 두 가지를 함께 맞춘다. */
const MAP_XCROP = 5;
function isRoomMap(w, h) { return w <= 12 && h <= 12; }
function vwOf(m) {
  if (!m) return 0;
  return Math.max(1, m.w - (isRoomMap(m.w, m.h) ? 0 : MAP_XCROP));
}
/* 지형 레이어 순서 — .mdt plane3(바탕) → plane1(지형/오브젝트) → plane0(지형 디테일) → plane2(상층).
   야외 화면은 plane1 이 절벽·물가 조각이라 디테일 아래에 깔아야 하고,
   신전·던전·마을은 plane1 이 건물·울타리라 위에 올려야 한다. */
function isOutdoorMap(m) { return !!m && (m.t === 0 || m.t === 1 || m.t === 3 || m.t === 6); }
/* V1.5.2 — 원작 `Map_Proc`(L154) 배경색: 맵 타입 2(신전) RGB(2303024)=0x232730,
   4(던전) RGB(664624)=0x0A2430, 그 외(숲·사막·해변·실내) RGB(0)=검정.
   맵이 화면보다 좁아 생기는 바깥 영역을 이 색으로 칠한다(이전에는 바탕 타일 평균색을 어둡게 칠했다). */
function mapBgOf(m) { const t = m && m.t; return t === 2 ? '#232730' : t === 4 ? '#0a2430' : '#000000'; }

/* ---------------------------------------------------------- V1.4.4 '걸어서 닿는 길' 네트워크
   사용자가 라덴던전 우측 위 바위 틈에서 나오지 못했다(IMG_9985). 원인은 두 가지다.
     ① 세이브에 저장된 좌표가 (V1.4.3 좌표 5칸 보정 전의) 벽 속/고립 칸 → 그 자리에서 사방이 막힘
     ② 바깥 테두리에서 한 칸 들어간 '주머니'(사방이 바위, 포털과 이어지지 않는 통행 칸)
   그래서 맵마다 [포털 타일 + 맵 가장자리] 에서 4방향 BFS 를 돌린 '닿는 칸' 집합을 만든다.
   · bake 단계: 여기에 없는 통행 칸은 벽으로 메운다(주머니에 아예 들어갈 수 없게)
   · 세이브 로드: 그 집합 밖 좌표면 가장 가까운 '닿는 칸'으로 구출한다 */
function reachNet(VW, H, walk, portals) {
  const seen = new Uint8Array(VW * H);
  const free = (x, y) => {
    if (x < 0 || y < 0 || x >= VW || y >= H) return false;
    /* blockedIn 과 같은 규칙 — 맵 가장자리 한 줄은 언제나 걸을 수 있다 */
    if (walk && x !== 0 && y !== 0 && x !== VW - 1 && y !== H - 1 && walk[y * VW + x] === 1) return false;
    return true;
  };
  const q = [];
  const seed = (x, y) => {
    if (x < 0 || y < 0 || x >= VW || y >= H) return;
    const i = y * VW + x;
    if (seen[i] || !free(x, y)) return;
    seen[i] = 1; q.push(i);
  };
  for (const p of (portals || [])) seed(p.x, p.y);
  for (let x = 0; x < VW; x++) { seed(x, 0); seed(x, H - 1); }
  for (let y = 0; y < H; y++) { seed(0, y); seed(VW - 1, y); }
  while (q.length) {
    const i = q.pop(), x = i % VW, y = (i / VW) | 0;
    if (x > 0 && !seen[i - 1] && free(x - 1, y)) { seen[i - 1] = 1; q.push(i - 1); }
    if (x < VW - 1 && !seen[i + 1] && free(x + 1, y)) { seen[i + 1] = 1; q.push(i + 1); }
    if (y > 0 && !seen[i - VW] && free(x, y - 1)) { seen[i - VW] = 1; q.push(i - VW); }
    if (y < H - 1 && !seen[i + VW] && free(x, y + 1)) { seen[i + VW] = 1; q.push(i + VW); }
  }
  return seen;
}

const Field = {
  cv: null, ctx: null, scale: 2, camX: 0, camY: 0,
  mv: { up: 0, down: 0, left: 0, right: 0 },
  t: 0, anim: 0, moving: false, hold: null,
  lastStep: 0, nextEnc: ENC_STEPS_MIN, encSafe: ENC_SAFE_STEPS,
  px: 0, py: 0,             // 보간 중인 픽셀 좌표(타일 단위 실수)
  step: null,               // 진행 중인 타일 이동 {fx,fy,tx,ty,t}
  walkT: 0,                 // 걷기 애니메이션 누적 시간
  lastT: 0, dt: 16.7,
  npcs: [], near: null, queue: 0, lastDir: 'down',

  init() {
    this.cv = $('#field'); this.ctx = this.cv.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindPad();
    document.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k === 'ArrowUp' || k === 'w') this.mv.up = 1;
      if (k === 'ArrowDown' || k === 's') this.mv.down = 1;
      if (k === 'ArrowLeft' || k === 'a') this.mv.left = 1;
      if (k === 'ArrowRight' || k === 'd') this.mv.right = 1;
      if (k === 'Enter' || k === ' ') act();
    });
    document.addEventListener('keyup', (e) => {
      const k = e.key;
      if (k === 'ArrowUp' || k === 'w') this.mv.up = 0;
      if (k === 'ArrowDown' || k === 's') this.mv.down = 0;
      if (k === 'ArrowLeft' || k === 'a') this.mv.left = 0;
      if (k === 'ArrowRight' || k === 'd') this.mv.right = 0;
    });
    let sx = 0, sy = 0, sw = 0, moved = false, swipeDir = null;
    const clearDir = () => {
      this.mv.up = this.mv.down = this.mv.left = this.mv.right = 0;
      swipeDir = null;
    };
    this.cv.addEventListener('touchstart', (e) => {
      const t = e.touches[0]; sx = t.clientX; sy = t.clientY; sw = 0; moved = false; swipeDir = null;
    }, { passive: true });
    /* 손가락을 대고 있는 동안 계속 걷는다 — 방향을 바꾸면 그 자리에서 방향 전환 */
    this.cv.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.hypot(dx, dy) < 18 && !moved) return;
      moved = true;
      const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      if (d !== swipeDir) {
        this.mv.up = this.mv.down = this.mv.left = this.mv.right = 0;
        this.mv[d] = 1; swipeDir = d;
      }
    }, { passive: true });
    this.cv.addEventListener('touchend', () => { const tap = !moved; clearDir(); if (tap) act(); }, { passive: true });
    this.cv.addEventListener('touchcancel', clearDir, { passive: true });
    requestAnimationFrame(() => this.loop());
  },

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    /* V1.2.2 — window 기준이 아니라 '게임 화면(#app)' 기준 크기로 캔버스를 잡는다.
       PC처럼 화면이 넓어 #app 이 가운데로 좁혀질 때 window 폭으로 잡으면 그림이 가로로 눌린다.
       V1.4.1 — 숨김 화면이면 host.clientWidth 가 0 이라 예전에는 window 크기로 떨어졌고,
       그 상태로 필드에 들어오면 390×844 캔버스를 854×414 무대에 그려 화면 절반이 잘렸다.
       이제는 언제나 무대(#app) 크기를 쓰고, 그래도 0 이면 무대 상수로 간다. */
    const host = this.cv.parentElement || document.getElementById('app');
    const app = document.getElementById('app');
    const hw = Math.round((host && host.clientWidth) || 0);
    const hh = Math.round((host && host.clientHeight) || 0);
    const aw = Math.round((app && app.clientWidth) || 0) || Stage.W;
    const ah = Math.round((app && app.clientHeight) || 0) || Stage.H;
    this.W = Math.max(1, hw > 0 ? Math.min(hw, aw) : aw);
    this.H = Math.max(1, hh > 0 ? Math.min(hh, ah) : ah);
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this.cv.style.width = this.W + 'px'; this.cv.style.height = this.H + 'px';
    this.dpr = dpr;
    /* V1.4.0 — 사용자가 요청한 0.6배 시야. 원작 16px 타일을 그대로 두고 화면 배율만 낮춰
       나무·던전·배회 몬스터·상자까지 한눈에 들어오게 한다(기존 2 → 1.2). */
    this.scale = 1.2;
  },

  /* 원작 D-pad: 버튼을 꾹 누르면 계속 걷고, 손가락을 떼지 않고 다른 방향으로 밀면 그 방향으로 꺾인다.
     입력은 버튼 하나하나가 아니라 '패드 전체'에서 받는다. 현재 손가락 좌표에서 가장 가까운 버튼을
     매 순간 다시 계산하므로 왼쪽→위→오른쪽→아래로 둥글게 쓸어도 끊김 없이 방향이 바뀐다.
     iOS는 터치를 스크롤 제스처가 가로채면 pointercancel을 보내므로 touch 이벤트를 1순위로 쓰고,
     마우스/펜은 pointer 이벤트로 처리한다. (CSS .pad{touch-action:none}과 함께 동작) */
  bindPad() {
    const pad = $('#pad');
    if (!pad) return;
    const btns = Array.from(pad.querySelectorAll('.pbtn'));
    const TOUCH_OK = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
    let active = null, mode = null;

    const setDir = (d) => {
      const same = this.mv.up === (d === 'up' ? 1 : 0) && this.mv.down === (d === 'down' ? 1 : 0)
        && this.mv.left === (d === 'left' ? 1 : 0) && this.mv.right === (d === 'right' ? 1 : 0);
      if (same) return;
      this.mv.up = this.mv.down = this.mv.left = this.mv.right = 0;
      if (d) this.mv[d] = 1;
      btns.forEach((b) => b.classList.toggle('held', b.dataset.dir === d));
    };
    /* 버튼 사각형을 12px 넓힌 영역 중 가장 가까운 버튼을 현재 방향으로 본다.
       → 버튼 사이 빈 곳/다른 버튼으로 미끄러져도 방향이 즉시 이어지고, '위' 버튼 오른쪽 끝을
         눌러도 '오른쪽'으로 새지 않는다. */
    const dirAt = (x, y) => {
      let best = null, bestKey = null;
      for (const b of btns) {
        const r = b.getBoundingClientRect();
        if (!r.width) continue;
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const d = Math.hypot(dx, dy);
        const c = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        const key = [d === 0 ? 0 : 1, d, c];   // 1) 버튼 안쪽 2) 테두리 거리 3) 중심 거리
        if (!bestKey || key[0] < bestKey[0] || (key[0] === bestKey[0] &&
            (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])))) { best = b; bestKey = key; }
      }
      if (!best || (bestKey[0] === 1 && bestKey[1] > 34)) return null;   // 패드 밖으로 한참 나가면 멈춘다
      return best.dataset.dir;
    };
    const begin = (id, x, y, m) => {
      if (active != null) return;
      active = id; mode = m;
      const d0 = dirAt(x, y);
      if (d0) { this.queue = Math.min(4, (this.queue || 0) + 1); this.lastDir = d0; }
      setDir(d0);
    };
    const moveTo = (id, x, y) => { if (active === id) setDir(dirAt(x, y)); };
    const finish = (id) => {
      if (active !== id) return;
      active = null; mode = null;
      setDir(null);
    };

    /* ---- 터치 (iOS 1순위) ---- */
    if (TOUCH_OK) {
      pad.addEventListener('touchstart', (e) => {
        if (mode === 'pointer') return;
        const t = e.changedTouches[0];
        if (!t) return;
        e.preventDefault();
        begin('t' + t.identifier, t.clientX, t.clientY, 'touch');
      }, { passive: false });
      pad.addEventListener('touchmove', (e) => {
        if (mode !== 'touch' || active == null) return;
        const t = Array.from(e.changedTouches).find((x) => 't' + x.identifier === active);
        if (!t) return;
        e.preventDefault();
        moveTo(active, t.clientX, t.clientY);
      }, { passive: false });
      const tEnd = (e) => {
        if (mode !== 'touch' || active == null) return;
        for (const t of Array.from(e.changedTouches || [])) if ('t' + t.identifier === active) finish(active);
      };
      pad.addEventListener('touchend', tEnd, { passive: true });
      pad.addEventListener('touchcancel', tEnd, { passive: true });
    }

    /* ---- 마우스 / 펜 (그리고 터치 이벤트가 없는 환경의 포인터 터치) ---- */
    pad.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && TOUCH_OK) return;    // 터치는 위 touch 핸들러가 담당
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { pad.setPointerCapture(e.pointerId); } catch (err) { }
      begin(e.pointerId, e.clientX, e.clientY, 'pointer');
    }, { passive: false });
    pad.addEventListener('pointermove', (e) => {
      if (mode !== 'pointer') return;
      if (active !== e.pointerId) return;
      e.preventDefault();
      moveTo(e.pointerId, e.clientX, e.clientY);
    }, { passive: false });
    const pEnd = (e) => { if (mode === 'pointer') finish(e.pointerId); };
    pad.addEventListener('pointerup', pEnd);
    pad.addEventListener('pointercancel', pEnd);
    /* 캡처를 잃어도(elderly WebKit 등) 손가락이 붙어 있는 동안은 입력을 유지한다 */
    pad.addEventListener('lostpointercapture', (e) => {
      if (mode === 'pointer' && active === e.pointerId && !e.buttons && e.pointerType === 'mouse') finish(e.pointerId);
    });
    /* 화면 밖에서 손을 떼는 경우 안전망 */
    document.addEventListener('touchend', (e) => {
      if (mode !== 'touch' || active == null) return;
      for (const t of Array.from(e.changedTouches || [])) if ('t' + t.identifier === active) finish(active);
    }, { passive: true });
    document.addEventListener('touchcancel', () => { if (mode === 'touch') finish(active); }, { passive: true });
    window.addEventListener('blur', () => { active = null; mode = null; setDir(null); });
  },

  area() { return MK.maps[S.area]; },

  /* 원작 .mdt 3개 레이어(바닥/오브젝트/위층)를 타일셋으로 구워 캔버스 2장으로 만든다 */
  bake(area) {
    const a = MK.maps[area];
    if (!a || !a.f) return null;
    const set = (MKD.tiles || {})[a.g];
    const img = IMG.tiles[a.g];
    if (!set || !img || !img.width) return null;      // 아틀라스가 아직 로드되지 않았으면 다음 프레임에
    /* V1.2.1 — 이 화면이 쓰는 타일셋 목록(a.ts) 순서로 이어 붙인 인덱스 공간을 아틀라스로 옮긴다 */
    const lut = this.tileLUT(area);
    const nLoc = lut ? lut.length : set.n;
    const at = (v) => (lut ? lut[v] : v);
    const VW = vwOf(a);
    /* V1.5.2 — 그리는 가로 칸 수는 VW(= w - MAP_XCROP) 그대로. */
    const NX = VW;
    const W = NX * 16, H = a.h * 16;
    /* V1.6.1 — 맵이 화면보다 좁은 135개 화면에서 좌우(위아래)에 검은 띠가 남았다(실기기 제보 "화면은 왼쪽까지 다 채워저").
       V1.5.2 는 그 띠를 지형으로 덮던 '여백 미러 복사'를 없앴는데(맵 가장자리 3칸을 되풀이해 고헨숲2 왼쪽에 빗살 줄무늬가 생겼다),
       그 결과 띠가 그대로 드러났다. 이번에는 **띠 폭만큼만 맵 안쪽을 한 번 접어(반사)** 채운다:
         · 같은 열을 되풀이하지 않으므로 빗살 줄무늬가 생기지 않는다
         · 여백에는 그 지역의 바닥·오브젝트 타일이 이어져 화면이 지형으로 가득 찬다(원작 화면도 가장자리까지 지형이다)
         · 11×10 실내 방은 원작도 주변을 어둡게 두므로 채우지 않는다(apronOf). */
    const ap0 = this.apronOf(a);
    const EX = ap0.ex, EY = ap0.ey;
    const CW = (NX + EX * 2) * 16, CH = (a.h + EY * 2) * 16;
    const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    const ov = document.createElement('canvas'); ov.width = CW; ov.height = CH;
    const c = cv.getContext('2d'), oc = ov.getContext('2d');
    c.imageSmoothingEnabled = false; oc.imageSmoothingEnabled = false;
    const cols = set.cols;
    const floor = atob(a.f);
    const info = this.tileInfo(a.g);
    if (!info) return null;
    const empty = info.hole;
    /* 원작 .mdt 바닥면의 255는 '타일 없음' 표식. 투명 타일도 같이 빈칸으로 본다. */
    const isHole = (v) => v === 255 || v >= nLoc || empty.has(at(v));
    const cnt = {};
    let holes = 0;
    for (let y = 0; y < a.h; y++) for (let x = 0; x < NX; x++) {
      const v = floor.charCodeAt(y * a.w + x);
      cnt[v] = (cnt[v] || 0) + 1;
      if (isHole(v)) holes++;
    }
    /* 빈칸이 맵의 1/4을 넘는 화면(비공정 등)은 '구멍'이 원래 배경(하늘)이다 */
    const skyMode = holes > NX * a.h * 0.25;
    let base = 0, best = -1;
    Object.keys(cnt).forEach((k) => { const v = +k; if (!isHole(v) && cnt[k] > best) { best = cnt[k]; base = v; } });
    if (base >= nLoc) base = 0;
    /* 타일 (x,y) 는 맵 좌표. 캔버스에는 EX/EY 만큼 밀려서 그려진다 */
    const blit = (g, v, x, y) => {
      if (v == null || v === 255 || v >= nLoc) return;
      const t = at(v);
      g.drawImage(img, (t % cols) * 16, ((t / cols) | 0) * 16, 16, 16, (x + EX) * 16, (y + EY) * 16, 16, 16);
    };
    /* V1.6.1 — 여백은 맵 안쪽을 한 번 접은 반사다: x=-1 은 맵 x=0, x=-2 는 x=1 … */
    const mirX = (x) => (x < 0 ? Math.min(NX - 1, -x - 1) : x >= NX ? Math.max(0, 2 * NX - 1 - x) : x);
    const mirY = (y) => (y < 0 ? Math.min(a.h - 1, -y - 1) : y >= a.h ? Math.max(0, 2 * a.h - 1 - y) : y);

    /* 1) 바탕(plane3 은 데이터에 없으므로 대표 바닥 타일로 깐다) */
    if (skyMode) {
      const sk = c.createLinearGradient(0, 0, 0, CH);
      sk.addColorStop(0, '#8ecbee'); sk.addColorStop(.55, '#5aa3d6'); sk.addColorStop(1, '#2f6f9e');
      c.fillStyle = sk; c.fillRect(0, 0, CW, CH);
    } else {
      /* V1.5.2 — 맵 바깥과 같은 배경색(원작 Map_Proc)을 깐 뒤 바탕 타일을 채운다.
         V1.4.3 의 '여백에 가장자리 타일 미러 복사 + 그라데이션'은 맵 밖을 지형으로 채우려던 것이라 없앴다. */
      c.fillStyle = mapBgOf(a); c.fillRect(0, 0, CW, CH);
      /* V1.6.1 — 여백(EX/EY)까지 대표 바닥 타일로 깐다 */
      for (let y = -EY; y < a.h + EY; y++) for (let x = -EX; x < NX + EX; x++) blit(c, base, x, y);
    }
    /* 2) 오브젝트(plane1) — 야외는 지형 디테일 아래, 실내·마을은 위 */
    const ob = atob(a.o || '');
    const outdoor = isOutdoorMap(a);
    const objs = [];
    const objAt = new Map();
    for (let i = 0; i + 3 < ob.length; i += 4) {
      const idx = ob.charCodeAt(i) | (ob.charCodeAt(i + 1) << 8);
      const v = ob.charCodeAt(i + 2), flag = ob.charCodeAt(i + 3);
      const x = idx % a.w, y = (idx / a.w) | 0;
      if (x >= NX) continue;                       // 잘라낸 잔여 열은 그리지 않는다
      const o = [x, y, v, flag];
      objs.push(o);
      if (!objAt.has(idx)) objAt.set(idx, o);
    }
    const drawObjs = (g, onlyFlag) => {
      for (const o of objs) {
        if (onlyFlag != null && o[3] !== onlyFlag) continue;
        if (onlyFlag == null && o[3] === 1) continue;
        blit(g, o[2], o[0], o[1]);
      }
    };
    if (outdoor) drawObjs(c, null);
    /* 3) 지형 디테일(plane0) — 맵 안쪽과 여백(반사) 모두 */
    for (let y = -EY; y < a.h + EY; y++) {
      for (let x = -EX; x < NX + EX; x++) {
        const v = floor.charCodeAt(mirY(y) * a.w + mirX(x));
        if (isHole(v)) continue;
        blit(c, v, x, y);
      }
    }
    if (!outdoor) drawObjs(c, null);
    /* 4) 플레이어 위로 그리는 오브젝트(plane2 == 1) */
    drawObjs(oc, 1);
    /* V1.6.1 — 여백 끝은 살짝 어둡게(비네트). 반사로 이어 붙인 지형이 끝나는 경계선을 부드럽게 만든다 */
    if (EX || EY) {
      const W3 = Math.max(1, Math.min(EX, 3) * 16), H3 = Math.max(1, Math.min(EY, 3) * 16);
      [c, oc].forEach((g) => {
        let lg;
        if (EX) {
          lg = g.createLinearGradient(0, 0, W3, 0);
          lg.addColorStop(0, 'rgba(0,0,0,.40)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = lg; g.fillRect(0, 0, W3, CH);
          lg = g.createLinearGradient(CW, 0, CW - W3, 0);
          lg.addColorStop(0, 'rgba(0,0,0,.40)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = lg; g.fillRect(CW - W3, 0, W3, CH);
        }
        if (EY) {
          lg = g.createLinearGradient(0, 0, 0, H3);
          lg.addColorStop(0, 'rgba(0,0,0,.40)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = lg; g.fillRect(0, 0, CW, H3);
          lg = g.createLinearGradient(0, CH, 0, CH - H3);
          lg.addColorStop(0, 'rgba(0,0,0,.40)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = lg; g.fillRect(0, CH - H3, CW, H3);
        }
      });
    }
    /* 5) 통행 판정 — 바닥·오브젝트 타일 그림으로 물/절벽/암벽을 막는다 */    const walk = new Uint8Array(NX * a.h);
    const colBit = this.colBits(a);
    /* 야외 타일셋(0·1·3·6)은 타일 그림으로 통행을 판정하고,
       신전·던전·실내 타일셋(2·4·5)은 바닥이 어두워 색 판정이 안 되므로 기존 .mdt 충돌 비트를 쓴다 */
    const colorWalk = a.g === 0 || a.g === 1 || a.g === 3 || a.g === 6;
    for (let y = 0; y < a.h; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * a.w + x;
        let b = 0;
        if (colorWalk) {
          const fv = floor.charCodeAt(i);
          if (fv !== 255 && fv < nLoc) {
            const t = at(fv);
            const cl = info.cls[t];
            if (cl === 2 || (cl === 4 && info.lum[t] < 130)) b = 1;
          }
          if (!b) {
            const o = objAt.get(i);
            if (o) {
              const ov2 = o[2];
              if (ov2 < nLoc) {
                const t = at(ov2);
                const cl = info.cls[t];
                if (cl === 2 || (info.cov[t] > 0.6 && cl === 4 && info.lum[t] < 150)) b = 1;
              }
            }
          }
        } else {
          b = colBit(i) ? 1 : 0;                   // 신전·던전·실내는 기존 .mdt 충돌 비트 유지
        }
        walk[y * NX + x] = b;
      }
    }
    /* V1.4.3 — 포털(계단·던전 입구·마을 문) 타일은 어떤 판정에서도 밟을 수 있어야 한다.
       783개 포털 중 464개가 타일 그림/충돌 비트 때문에 '벽'으로 판정돼, 계단 앞에서 멈추고
       던전 입구로 들어가지 못하던 원인. */
    const fdP = this.fieldData(area);
    if (fdP && fdP.portals) {
      for (const q of fdP.portals) {
        if (q.x >= 0 && q.y >= 0 && q.x < NX && q.y < a.h) walk[q.y * NX + q.x] = 0;
      }
    }
    /* V1.4.3 — 집·상점 안(11×10 한 화면 실내)은 방 안이 모두 걸을 수 있어야 한다.
       실내 .mdt 는 방 그림을 조각으로 나눠 저장한 것이라 충돌 비트가 의미를 갖지 않고,
       그대로 쓰면 방 안이 거의 전부 '벽'으로 판정돼 문 앞에서 몸이 서지 못했다(내부10·18 등). */
    if (NX <= 16 && a.h <= 16) walk.fill(0);
    /* V1.4.4 — 포털·가장자리에서 걸어서 닿지 않는 통행 칸(고립 주머니)은 벽으로 메운다.
       149개 화면 중 60개에 그런 칸이 있었고(라덴던전 (30,2)·(19,32)·(20,32) 등 6칸),
       포털 착지나 옛 세이브 좌표가 그 안으로 들어가면 나올 수 없었다. */
    if (!(NX <= 16 && a.h <= 16)) {
      const netR = reachNet(NX, a.h, walk, (fdP && fdP.portals) || []);
      for (let i2 = 0; i2 < walk.length; i2++) {
        if (walk[i2] === 1 || netR[i2]) continue;
        const x2 = i2 % NX, y2 = (i2 / NX) | 0;
        if (x2 === 0 || y2 === 0 || x2 === NX - 1 || y2 === a.h - 1) continue;  // 가장자리는 그대로
        walk[i2] = 1;
      }
    }
    const out = { cv, ov, walk, vw: NX, ex: EX * 16, ey: EY * 16, exT: EX, eyT: EY, bg: mapBgOf(a) };
    return out;
  },
  /* V1.4.3 — 맵 밖으로 삐져나오는 오브젝트(나무·던전 입구·바위)의 여백 필요량(px).
     V1.5.2 — 베이크 여백(EX/EY)을 없앴으므로 지금은 쓰지 않는다. */
  objPad(area, NX, h) {
    this._pad = this._pad || {};
    const k = String(area);
    if (this._pad[k]) return this._pad[k];
    const fd = this.fieldData(area);
    const out = { l: 0, r: 0, t: 0, b: 0 };
    if (fd) {
      const list = (fd.objs || []).slice();
      for (const b of (fd.boxes || [])) list.push({ x: b.x, y: b.y, fr: 176 });
      for (const o of list) {
        const r = this.objRect(o.fr, fd.t);
        if (!r) continue;
        const left = o.x * 16 + 8 - r[2] / 2, top = o.y * 16 + 16 - r[3];
        if (left < 0 && -left > out.l) out.l = -left;
        if (left + r[2] > NX * 16 && left + r[2] - NX * 16 > out.r) out.r = left + r[2] - NX * 16;
        if (top < 0 && -top > out.t) out.t = -top;
        if (o.y * 16 + 16 > h * 16 && o.y * 16 + 16 - h * 16 > out.b) out.b = o.y * 16 + 16 - h * 16;
      }
    }
    this._pad[k] = out;
    return out;
  },
  /* 색을 k배로 어둡게 — 가장자리 여백 바탕 */
  darkOf(rgb, k) {
    const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(rgb || '');
    if (!m) return 'rgba(4,10,8,1)';
    const f = (v) => Math.round(v * k);
    return 'rgb(' + f(+m[1]) + ',' + f(+m[2]) + ',' + f(+m[3]) + ')';
  },
  /* 대표 바닥 타일의 평균색 — 캔버스 바탕색(검은 여백 대신) */
  tileAvg(g, t) {
    this._avg = this._avg || {};
    const k = g + ':' + t;
    if (this._avg[k]) return this._avg[k];
    const img = IMG.tiles[g];
    let col = '#0b1a10';
    if (img && img.width) {
      try {
        const set = (MKD.tiles || {})[g], cols = (set && set.cols) || 32;
        const c1 = document.createElement('canvas'); c1.width = 1; c1.height = 1;
        const g1 = c1.getContext('2d');
        g1.imageSmoothingEnabled = true;
        g1.drawImage(img, (t % cols) * 16, ((t / cols) | 0) * 16, 16, 16, 0, 0, 1, 1);
        const d = g1.getImageData(0, 0, 1, 1).data;
        if (d[3] > 0) col = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
      } catch (e) { }
    }
    this._avg[k] = col;
    return col;
  },
  /* V1.5.2 — 카메라는 맵 안만 움직인다(원작 `Map_posCENTER` L 규칙).
     맵이 화면보다 좁으면 가운데 고정(맵 밖은 배경색), 넓으면 [0, 맵크기-화면] 클램프.
     V1.4.2~1.5.1 은 여백(EX/EY)까지 드나들 수 있게 해 맵 밖으로 나간 빗살 줄무늬가 화면에 들어왔다. */
  camLimits(area) {
    const m = MK.maps[area];
    if (!m) return { x0: 0, x1: 0, y0: 0, y1: 0 };
    const mw = vwOf(m) * 16, mh = m.h * 16;
    const vw = this.W / this.scale, vh = this.H / this.scale;
    const cx = (mw - vw) / 2, cy = (mh - vh) / 2;
    return mw <= vw
      ? { x0: cx, x1: cx, y0: cy, y1: cy }
      : { x0: 0, x1: mw - vw, y0: 0, y1: Math.max(0, mh - vh) };
  },
  colBits(a) {
    if (this._cbFor !== a) { this._cb = atob(a.col || ''); this._cbFor = a; }
    return (i) => (this._cb.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
  },
  /* 이 화면의 타일 인덱스 공간(.mdt 헤더가 나열한 타일셋들을 그 순서로 이어 붙인 것)을
     그룹 아틀라스 인덱스로 옮기는 LUT. 같은 그룹이라도 화면마다 조합·순서가 다르다. */
  tileLUT(area) {
    this._lut = this._lut || {};
    if (this._lut[area] !== undefined) return this._lut[area];
    const a = MK.maps[area];
    const set = (MKD.tiles || {})[a && a.g];
    let lut = null;
    if (a && set && set.files && a.ts && a.ts.length) {
      const idx = new Map();
      set.files.forEach((f, i) => idx.set(f[0], i));
      let total = 0;
      for (const fid of a.ts) { const i = idx.get(fid); if (i != null) total += set.files[i][1]; }
      lut = new Uint16Array(total);
      let loc = 0;
      for (const fid of a.ts) {
        const i = idx.get(fid);
        if (i == null) continue;
        const cnt = set.files[i][1], off = set.off[i];
        for (let k = 0; k < cnt; k++) lut[loc++] = off + k;
      }
    }
    this._lut[area] = lut;
    return lut;
  },
  /* 타일셋 한 벌을 훑어 타일별 성질(투명/물/풀/모래/암벽, 알파 비율, 밝기)을 한 번만 계산한다 */
  tileInfo(g) {
    this._ti = this._ti || {};
    if (this._ti[g]) return this._ti[g];
    const set = (MKD.tiles || {})[g], img = IMG.tiles[g];
    if (!set || !img || !img.width) return null;
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0);
    const cols = set.cols, n = set.n;
    const cls = new Uint8Array(n), cov = new Float32Array(n), lum = new Float32Array(n);
    const hole = new Set(set.empty || []);
    for (let i = 0; i < n; i++) {
      const x = (i % cols) * 16, y = ((i / cols) | 0) * 16;
      let d;
      try { d = c.getImageData(x, y, 16, 16).data; } catch (e) { break; }
      let op = 0, blue = 0, green = 0, sum = 0;
      for (let k = 0; k < d.length; k += 4) {
        if (d[k + 3] === 0) continue;
        op++;
        const r = d[k], g2 = d[k + 1], b = d[k + 2];
        if (b > r + 25 && b > g2 + 10) blue++;
        if (g2 > r + 15 && g2 > b + 10) green++;
        sum += r * 0.3 + g2 * 0.55 + b * 0.15;
      }
      cov[i] = op / 256;
      lum[i] = op ? sum / op : 0;
      if (op < 26) hole.add(i);
      /* 0=빈타일 1=풀 2=물 3=모래 4=암벽 */
      cls[i] = !op ? 0 : (blue / 256 > 0.30) ? 2 : (green / 256 > 0.42) ? 1 : (lum[i] > 150 ? 3 : 4);
    }
    const out = { cls, cov, lum, hole };
    this._ti[g] = out;
    return out;
  },
  /* 타일셋별 '투명 타일' 집합 — tileInfo 결과를 그대로 쓴다 */
  tileMask(g) {
    const info = this.tileInfo(g);
    return info ? info.hole : new Set();
  },
  baked(area) {
    this._bk = this._bk || {};
    /* V1.6.1 — 여백(반사) 폭은 화면 크기에 따라 달라진다. 지금 화면에 모자라면 다시 급는다 */
    const r0 = this._bk[area];
    const ne = this.apronOf(MK.maps[area]);
    if (r0 && ((r0.exT | 0) < ne.ex || (r0.eyT | 0) < ne.ey)) delete this._bk[area];
    if (!this._bk[area]) {
      const r = this.bake(area);
      if (r) this._bk[area] = r;        // 아틀라스 로드 전 실패는 캐시하지 않는다
    }
    return this._bk[area] || null;
  },

  /* V1.6.1 — 맵 밖 여백(검은 띠)을 지형으로 채우는 데 필요한 칸 수.
     맵이 화면(뷰)보다 좁을 때만 생기고, 카메라가 맵을 가운데 두므로 좌우 각 (뷰-맵)/2 만큼 필요하다.
     11×10 실내 방은 원작도 주변을 어둡게 두므로(어두운 배경) 채우지 않는다. */
  apronOf(m) {
    if (!m || !m.f || isRoomMap(m.w, m.h)) return { ex: 0, ey: 0 };
    const sc = this.scale || 1.2;
    const vwPx = (this.W || Stage.W) / sc, vhPx = (this.H || Stage.H) / sc;
    const mwPx = vwOf(m) * 16, mhPx = m.h * 16;
    const ex = mwPx < vwPx ? Math.min(24, Math.ceil((vwPx - mwPx) / 32) + 1) : 0;
    const ey = mhPx < vhPx ? Math.min(24, Math.ceil((vhPx - mhPx) / 32) + 1) : 0;
    return { ex, ey };
  },

  blocked(tx, ty) {
    return this.blockedIn(S.area, tx, ty);
  },
  /* V1.4.3 — 지역을 지정하는 통행 판정(착지 보정 등 다른 지역을 볼 때) */
  blockedIn(area, tx, ty) {
    const m = MK.maps[area];
    if (!m) return true;
    const VW = vwOf(m);
    if (tx < 0 || ty < 0 || tx >= VW || ty >= m.h) return true;
    if (tx === 0 || ty === 0 || tx === VW - 1 || ty === m.h - 1) return false;
    const bk = this.baked(area);
    if (bk && bk.walk) return bk.walk[ty * VW + tx] === 1;
    const i = ty * m.w + tx;
    const b = atob(m.col || '');
    return (b.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
  },

  /* 필드 화면이 켜지기 전 캔버스가 0×0 이면(숨김 상태에서 초기화된 경우) 크기를 다시 잡는다 */
  ensure() {
    const cv = this.cv || $('#field');
    if (!cv) return;
    this.cv = cv;
    if (!this.ctx) this.ctx = cv.getContext('2d');
    const host = cv.parentElement || document.getElementById('app');
    const app = document.getElementById('app');
    const w = Math.round((host && host.clientWidth) || (app && app.clientWidth) || 0) || Stage.W;
    const h = Math.round((host && host.clientHeight) || (app && app.clientHeight) || 0) || Stage.H;
    if (!cv.width || !cv.height || !this.W || !this.H || this.W !== w || this.H !== h) this.resize();
  },

  enter(area, x, y) {
    if (!MK.maps[area]) area = (MK.chapters[0] || { start: 0 }).start;
    S.area = area;
    const m = MK.maps[area];
    this.ensure();
    const VW = vwOf(m);
    S.x = x != null ? Math.min(x, VW - 2) : Math.floor(VW / 2);
    S.y = y != null ? Math.min(y, m.h - 2) : Math.floor(m.h / 2);
    S.x = Math.max(0, S.x); S.y = Math.max(0, S.y);
    /* V1.4.3 — 착지 좌표가 막힌 칸이거나 잘려난 5칸 바깥이면 안전 착지로 바로잡는다
       V1.4.4 — 걸을 수 있어도 포털과 이어지지 않은 고립 주머니면 가장 가까운 안전 통로로 구출하고,
       옮겨진 사실을 rescueInfo 에 남겨 화면에 알린다. */
    {
      const reqX = S.x, reqY = S.y;
      const L = this.landing(area, S.x, S.y);
      S.x = L.x; S.y = L.y;
      this.rescueInfo = (L.x !== reqX || L.y !== reqY) ? { area, from: [reqX, reqY], to: [L.x, L.y] } : null;
    }
    this.px = S.x; this.py = S.y;
    this._arrive = area + ':' + S.x + ',' + S.y;   /* V1.4.0 — 포털 도착 지점에서 즉시 재워프 금지 */
    this.step = null; this.walkT = 0; this.moving = false;
    this.trail = [];
    this.placeNpcs();
    this.placeRoamers();
    this.resetEnc(true);
    /* V1.4.2 — 카메라 한계는 맵 + 가장자리 여백(camLimits) */
    const L = this.camLimits(area);
    this.camX = clamp(S.x * 16 - this.W / 2 / this.scale, L.x0, L.x1);
    this.camY = clamp(S.y * 16 - this.H / 2 / this.scale, L.y0, L.y1);
    UI.hud();
    Mini.refresh(true);
    // 원작처럼 화면에 들어오면 지역 이름이 상단 중앙에 떴다가 사라진다
    const plate = $('#areaPlate');
    if (plate) {
      /* V1.4.2 — 지역 이름 아래에 '지금 어느 쪽으로 가야 하는지' 한 줄을 같이 띄운다 */
      let hint = '';
      try {
        const gd = QS.goal();
        if (gd && !gd.cleared) {
          if (gd.here) {
            hint = (gd.spot ? gd.spot.side : '북쪽') + '에서 ' + (gd.g ? gd.g.name : '수호자') +
              (gd.g ? ' (Lv.' + gd.g.level + ')' : '') + '와 대화';
          } else if (gd.next != null && gd.dir) {
            hint = QS.arrowGlyph(gd.dir) + ' ' + QS.dirWord(gd.dir) + '으로 → ' + gd.nextName;
          }
        }
      } catch (e) { }
      plate.innerHTML = (m ? m.name : '') + (hint ? '<small>' + hint + '</small>' : '');
      plate.classList.add('on');
      clearTimeout(this._plateT);
      this._plateT = setTimeout(() => plate.classList.remove('on'), hint ? 3200 : 2200);
    }
    const ch = MK.chapters.find((c) => c.id === S.ch);
    /* V1.5.0 — 원작 GameCanvas_mdaPlay: 맵 속성(.mif mapType)으로 BGM 결정 */
    Audio2.play(bgmForArea(area));
    save();
    /* V1.4.2 — 첫 필드 진입 때 한 번, 어디로 가고 무엇을 하는지 대사로 안내
       (프롤로그·이벤트 대사가 떠 있으면 건너뛰고 다음 진입에서 다시 시도한다) */
    if (!S.guideSeen) {
      setTimeout(() => { try { this.firstGuide(); } catch (e) { } }, 1100);
      setTimeout(() => { try { this.firstGuide(); } catch (e) { } }, 4200);
    }
  },

  /* 처음 숲에 들어왔을 때의 안내 — 지금은 어느 방향으로 걸어야 하는지 */
  firstGuide() {
    if (S.guideSeen) return;
    if (!fieldActive() || !$('#dialog').classList.contains('hide')) return;
    if (Battle && Battle.on) return;
    S.guideSeen = 1; save();
    let gd = null;
    try { gd = QS.goal(); } catch (e) { }
    const L = [{ who: '루엔', portrait: 0, text: '레아의 흔적은 고헨숲 북쪽에 있다고 했어. 먼저 숲을 지나야 해.' }];
    if (gd && gd.steps > 0 && gd.dir) {
      L.push({ who: '루엔', portrait: 0, text: QS.dirWord(gd.dir) + '으로 걸어 ' + gd.nextName + '로 가자. ' + gd.targetName + '까지 ' + gd.steps + '지역 남았어.' });
      L.push({ who: '', text: '화면 가장자리의 노란 화살표와 오른쪽 아래 지도의 노란 테두리가 가는 쪽을 가리킵니다. 왼쪽 위 퀘스트 창에도 다음 행동이 적혀 있어요.' });
    }
    L.push({ who: '', text: '사람이나 몬스터 바로 앞에서 OK(또는 화면을 톡)를 누르면 말을 걸 수 있습니다.' });
    Dlg.open(L);
  },

  /* V1.4.0 — 원작 .mif 지역 데이터(오브젝트·상자·포털·스폰·출현종)를 한 번만 풀어 캐시한다 */
  fieldData(area) {
    this._fd = this._fd || {};
    const k = String(area);
    if (this._fd[k] !== undefined) return this._fd[k];
    const src = (MKF.area || {})[k];
    let out = null;
    if (src) {
      const nums = (s) => (s ? String(s).split(';').filter(Boolean).map((v) => v.split(',').map(Number)) : []);
      /* V1.4.3 — .mif 좌표는 .mdt 평면보다 열이 5 크다(위 MAP_XCROP 설명). x 좌표만 5를 뺐다 */
      const SX = isRoomMap(src.w, src.h) ? 0 : MAP_XCROP;
      out = {
        name: src.name, t: src.t, w: src.w, h: src.h,
        objs: nums(src.o).map((p) => ({ x: p[0] - SX, y: p[1], fr: p[2] })),
        boxes: nums(src.b).map((p) => ({ x: p[0] - SX, y: p[1] })),
        portals: nums(src.p).map((p) => ({ x: (p[0] - SX < 0 ? -1 : p[0] - SX), y: p[1], ox: p[0] - SX, dest: p[2], flag: p[3], dx: Math.max(0, p[4] - SX), dy: p[5] })),
        spawns: nums(src.s).map((p) => ({ x: p[0] - SX, y: p[1] })),
        mons: nums(src.m).map((p) => ({ no: p[0], w: p[1] })),
      };
    }
    this._fd[k] = out;
    return out;
  },

  /* 오브젝트 프레임 → 아틀라스 rect. 100 이상은 obj_f_99(프레임 = 슬롯+100),
     0~99 는 지역 타일셋의 obj_f_0{type+1} 시트. 이 APK 에 없는 시트(obj_f_06)는 그리지 않는다. */
  objSheetKey(fr, t) {
    if (fr >= 100) return '99';
    const k = '0' + (t + 1);
    return (MKF.obj || {})[k] ? k : null;
  },
  objRect(fr, t) {
    const key = this.objSheetKey(fr, t);
    if (!key) return null;
    const arr = (MKF.obj || {})[key];
    const r = arr && arr[fr >= 100 ? fr - 100 : fr];
    return (r && r.length === 4) ? r : null;
  },

  /* 이 지역에서 그려야 할 오브젝트(상자 176/177 은 상태를 따로 그리므로 뺀다) */
  areaObjs(area) {
    this._ao = this._ao || {};
    const k = String(area);
    if (this._ao[k]) return this._ao[k];
    const fd = this.fieldData(area);
    const m = MK.maps[area];
    const list = [];
    if (fd && m) {
      const VW = vwOf(m);
      for (const o of fd.objs) {
        /* V1.5.2 — 맵 왼쪽 밖(음수 열)의 경계 나무·오브젝트를 되살린다. .mif x 0~4 = 평면 열 -5~-1.
           전 맵 1,268개(오브젝트 7,816개의 16.2%)가 여기 있었고, 원작은 경계 검사 없이 전부 그린다. */
        if (o.y < 0 || o.y >= m.h || o.x >= VW || o.x < -MAP_XCROP) continue;
        if (o.fr === 176 || o.fr === 177) continue;       /* 상자는 boxes/세이브 상태로 그린다 */
        const r = this.objRect(o.fr, fd.t);
        if (!r) continue;
        list.push({ x: o.x, y: o.y, fr: o.fr, r });
      }
      /* 상자 — 닫힘(176) / 열림(177) */
      for (const b of fd.boxes) {
        const open = !!(S.boxes && S.boxes[k]);
        const fr = open ? 177 : 176;
        const r = this.objRect(fr, fd.t);
        if (!r) continue;
        list.push({ x: b.x, y: b.y, fr, r, box: true });
      }
    }
    this._ao[k] = list;
    return list;
  },
  /* 상자를 열었으므로 그 지역 오브젝트 캐시를 버린다(닫힘 → 열림 그림 교체) */
  invalidateObjs(area) { if (this._ao) delete this._ao[String(area)]; },

  /* 히든 상자 — 원작 Field_Box_mKeyPressed 처럼 가까이서 OK */
  boxNear() {
    if (!fieldActive()) return null;
    const fd = this.fieldData(S.area);
    if (!fd || !fd.boxes.length || !S.boxes || S.boxes[String(S.area)]) return null;
    const px = S.x * 16 + 8, py = S.y * 16 + 16;
    let best = null, bd = 1e9;
    for (const b of fd.boxes) {
      const d = Math.hypot((b.x * 16 + 8) - px, (b.y * 16 + 16) - py);
      if (d <= 30 && d < bd) { bd = d; best = b; }
    }
    return best;
  },
  openBox(b) {
    if (!b) return;
    S.boxes = S.boxes || {};
    S.boxes[String(S.area)] = 1;
    this.invalidateObjs(S.area);
    Audio2.sfx('select');
    /* 원작 Battle_Drop_BOX() — 골드 / 회복약 / 몬스터볼 */
    const roll = Math.random();
    if (roll < 0.45) {
      const g = 40 + rnd(8) * 20;
      S.gold = (S.gold || 0) + g;
      Acq.add(null, '골드 +' + g + ' (보물상자)');
      UI.topToast('보물상자 · 골드 +' + g);
    } else if (roll < 0.75) {
      Acq.item('c0', 1 + rnd(2), '보물상자에서 획득');
    } else if (roll < 0.95) {
      Acq.item('normal', 1 + rnd(2), '보물상자에서 획득');
    } else {
      Acq.item('super', 1, '보물상자에서 획득');
    }
    save(); UI.hud();
  },

  placeRoamers() {
    const m = this.area();
    this.roam = [];
    if (!m) return;
    const fd = this.fieldData(S.area);
    const px = S.x * 16 + 8, py = S.y * 16 + 8;
    if (fd && fd.spawns.length) {
      /* 원작 .mif 스폰 지점 — 홈 좌표 = 스폰 좌표, 출현종은 mini.mmi 가중치 추첨 */
      for (const sp of fd.spawns) {
        const wx = sp.x * 16 + 8, wy = sp.y * 16 + 8;
        if (wx < 0 || wy < 0) continue;
        if (Math.hypot(wx - px, wy - py) < 56) continue;    /* 화면 들어오자마자 닿지 않도록 */
        this.roam.push(this.makeRoamer(this.pickSpawnNo(fd.mons), wx, wy));
      }
      return;
    }
    if (fd) return;                                   /* 마을·내부(스폰 0)에는 배회 몬스터가 없다 */
    /* .mif 데이터가 없는 화면은 예전처럼 —— 지금은 149개 전 지역 데이터가 있어 사실상 쓰이지 않는다 */
    if (m.t > 3) return;
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      let tx = 0, ty = 0, tries = 0;
      do { tx = 2 + rnd(Math.max(1, vwOf(m) - 4)); ty = 2 + rnd(Math.max(1, m.h - 4)); tries++; }
      while ((this.blocked(tx, ty) || (Math.abs(tx - S.x) < 7 && Math.abs(ty - S.y) < 7)) && tries < 60);
      if (tries >= 60) continue;
      this.roam.push(this.makeRoamer(pick(poolFor(S.ch)), tx * 16 + 8, ty * 16 + 8));
    }
  },

  makeRoamer(no, wx, wy) {
    /* V1.4.2 — 그림이 없는 번호(0 등)가 들어오면 그림자만 그려졌다. 반드시 그림이 있는 번호로 만든다. */
    if (!sprFront(no)) no = pick(poolFor(S.ch));
    return {
      no, hx: wx, hy: wy, x: wx, y: wy, tx: wx, ty: wy, dir: 'down',
      state: 0, wait: 300 + rnd(1200), emo: 0, emoT0: 0, hop: rnd(10), moveT: 0,
    };
  },
  /* V1.4.2 — mini.mmi 의 '종' 은 APK 몬스터 인덱스(0부터 시작: m_f_00·front[0])다.
     게임의 몬스터 번호는 1부터(1=터틀)라 그대로 쓰면 no=0 이 되어 그림이 없고,
     배회 몬스터가 그림자(타원)만 남았다 — 사용자가 본 '그림자만 보임'의 원인. */
  spawnMonNo(v) {
    const n = (v | 0) + 1;
    if (n < 1 || n > ((MK.monsters || []).length || 132)) return 0;
    return sprFront(n) ? n : 0;
  },
  pickSpawnNo(mons) {
    if (!mons || !mons.length) return pick(poolFor(S.ch));
    const ok = mons.filter((m) => this.spawnMonNo(m.no));
    const list = ok.length ? ok : mons;
    const tot = list.reduce((a, b) => a + (b.w || 0), 0) || 1;
    let r = Math.random() * tot;
    for (const m of list) { r -= (m.w || 0); if (r <= 0) return this.spawnMonNo(m.no) || pick(poolFor(S.ch)); }
    return this.spawnMonNo(list[0].no) || pick(poolFor(S.ch));
  },
  /* 스폰 지점 ±40px(±2.5타일) 안의 막히지 않은 점을 새 배회 목표로 */
  pickWander(r) {
    const m = this.area();
    if (!m) return;
    const VW = vwOf(m) * 16, HH = m.h * 16;
    for (let i = 0; i < 14; i++) {
      const tx = clamp(r.hx + (Math.random() * 80 - 40), 8, VW - 8);
      const ty = clamp(r.hy + (Math.random() * 80 - 40), 8, HH - 8);
      if (!this.blocked(Math.floor(tx / 16), Math.floor(ty / 16))) { r.tx = tx; r.ty = ty; return; }
    }
    r.tx = r.hx; r.ty = r.hy;
  },

  placeNpcs() {
    const defs = NPCS[S.area] || [];
    const m = this.area();
    /* V1.6.0 — .mif 좌표(d.x)가 있으면 그 자리에 그대로 세운다(원작 Map_npcCREATE).
       좌표가 없는 스토리 예외(촌장·수호자)만 예전처럼 fx/fy 비율로 놓는다. */
    const SX = isRoomMap(m.w, m.h) ? 0 : MAP_XCROP;
    this.npcs = defs.map((d) => {
      const base = makeNpc(d);
      const VWn = vwOf(m);
      const tx = (d.x != null) ? clamp(d.x - SX, 0, VWn - 1)
        : clamp(Math.round((base.fx || 0.5) * VWn), 2, VWn - 3);
      const ty = (d.y != null) ? clamp(d.y, 0, m.h - 1)
        : clamp(Math.round((base.fy || 0.5) * m.h), 2, m.h - 3);
      let x = tx, y = ty;
      /* 원작 좌표는 옮기지 않는다 — 여관 카운터 뒤처럼 막힌 칸에 서 있는 NPC 가 실제로 있다 */
      if (d.x == null && this.blocked(x, y)) {
        outer: for (let r = 1; r < 10; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (!this.blocked(tx + dx, ty + dy)) { x = tx + dx; y = ty + dy; break outer; }
          }
        }
      }
      return Object.assign({}, base, { x, y, t: rnd(100) });
    });
  },

  loop(ts) {
    if (ts == null) ts = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let dt = this.lastT ? ts - this.lastT : 16.7;
    this.lastT = ts;
    if (!(dt > 0)) dt = 16.7;
    if (dt > 120) dt = 120;   // 탭 복귀 등으로 크게 튀면 잘라 준다
    this.dt = dt;
    this.t += dt;
    this.update(dt);
    this.draw(dt);
    requestAnimationFrame((t) => this.loop(t));
  },

  /* V1.4.2 — 목표 지역으로 가는 방향 표시: 화면 가장자리에서 깜박이는 화살표.
     퀘스트 글자를 읽지 않아도 어느 쪽으로 걷지 알 수 있게 한다(가로·세로 모두 월드 방향 그대로). */
  guideArrow(c, vw, vh) {
    if (typeof QS === 'undefined' || !QS.goal) return;
    let gd = null;
    try { gd = QS.goal(); } catch (e) { return; }
    if (!gd || gd.cleared || gd.here || !gd.dir) return;
    const v = { n: [0, -1], e: [1, 0], s: [0, 1], ww: [-1, 0], w: [-1, 0] }[gd.dir];
    if (!v) return;
    /* 캔버스 변환은 scale 만 적용돼 있으므로 화면 기준 좌표(뷰 중심)로 그린다 */
    const bx = vw / 2 + v[0] * (vw / 2 - 30);
    const by = vh / 2 + v[1] * (vh / 2 - 26);
    const k = 0.55 + 0.45 * Math.sin(this.t / 210);
    c.save();
    c.globalAlpha = 0.30 + 0.60 * k;
    c.translate(bx, by);
    c.rotate(Math.atan2(v[1], v[0]) + Math.PI / 2);
    c.beginPath();
    c.moveTo(0, -14); c.lineTo(12, 4); c.lineTo(0, -2); c.lineTo(-12, 4);
    c.closePath();
    c.fillStyle = '#ffe27a'; c.strokeStyle = 'rgba(56,28,0,.9)'; c.lineWidth = 2.5;
    c.fill(); c.stroke();
    c.restore();
  },

  /* 현재 그려야 할 픽셀 좌표(타일 단위 실수) — 타일 사이를 부드럽게 보간 */
  pos() {
    const st = this.step;
    if (!st) return { x: this.px, y: this.py };
    const k = clamp(st.t / TILE_MS, 0, 1);
    return { x: st.fx + (st.tx - st.fx) * k, y: st.fy + (st.ty - st.fy) * k };
  },

  update(dt) {
    if (!fieldActive()) { this.moving = false; return; }
    const m = this.area();
    let dx = (this.mv.right ? 1 : 0) - (this.mv.left ? 1 : 0);
    let dy = (this.mv.down ? 1 : 0) - (this.mv.up ? 1 : 0);
    if (dx && dy) dy = 0;
    const want = dx ? (dx > 0 ? 'right' : 'left') : dy ? (dy > 0 ? 'down' : 'up') : null;

    // 1) 진행 중인 타일 이동을 이어서 보간
    if (this.step) {
      const st = this.step;
      st.t += dt;
      if (st.t >= TILE_MS) {
        this.step = null;
        this.px = st.tx; this.py = st.ty;
        this.trail = this.trail || [];
        this.trail.unshift({ x: st.tx, y: st.ty, dir: S.dir });
        if (this.trail.length > 22) this.trail.pop();
        S.x = st.tx; S.y = st.ty;
        S.steps = (S.steps || 0) + 1;
        /* 원작 .mif 포털(783개) — 던전·지역 입구 타일을 밟으면 도착 좌표로 이동 */
        if (this.stepPortal()) { this.moving = false; return; }
        this._arrive = null;          /* V1.6.0 — 한 칸 더 걸었으면 도착 가드는 무효 */
        this.stepCheck();
        if (!fieldActive()) { this.moving = false; return; }
      }
    }

    // 2) 다음 타일 시작 (입력이 이어져 있으면 끊김 없이 계속)
    //    짧게 톡톡 눌러도 이동이 유실되지 않도록 누른 횟수를 큐에 쌓아 둔다.
    let dirNow = want;
    if (!dirNow && !this.step && this.queue > 0) { dirNow = this.lastDir || 'down'; this.queue -= 1; }
    else if (dirNow) { this.queue = 0; }
    if (dirNow) this.lastDir = dirNow;
    if (!this.step && dirNow) {
      S.dir = dirNow;
      dx = dirNow === 'right' ? 1 : dirNow === 'left' ? -1 : 0;
      dy = dirNow === 'down' ? 1 : dirNow === 'up' ? -1 : 0;
      for (let guard = 0; guard < 3 && !this.step && fieldActive(); guard++) {
        const nx = S.x + dx, ny = S.y + dy;
        // 맵 경계 → 이웃 화면으로 이동 (원작: 검은 화면으로 전환)
        const VWm = vwOf(m);
        if (nx < 0 || ny < 0 || nx >= VWm || ny >= m.h) {
          /* V1.6.0 — .mif 포털 x 가 0~4(= 평면 왼쪽 밖)인 123개는 원작에서도 벽 속 표식이라
             밟을 수 없다. 그중 출구가 그것뿐인 던전(바얀던전2 area 57 · 무크던전2 area 73)은
             원작에서 왼쪽 벽으로 밀어 들어가면 전환된다 — 벽을 밀면 그 포털로 이동한다. */
          const ep = this.portalAt(nx, ny);
          if (ep && this.usePortal(ep)) { this.moving = false; return; }
          const k2 = nx < 0 ? 'w' : nx >= VWm ? 'e' : ny < 0 ? 'n' : 's';
          const dest = m[k2 === 'w' ? 'ww' : k2];
          if (dest && MK.maps[dest]) {
            const ex = nx < 0 ? vwOf(MK.maps[dest]) - 2 : nx >= VWm ? 1 : S.x;
            const ey = ny < 0 ? MK.maps[dest].h - 2 : ny >= m.h ? 1 : S.y;
            this.travel(dest, ex, ey);
          }
          break;
        }
        if (this.blocked(nx, ny)) {
          /* V1.4.3 — 계단/문 타일이 벽으로 판정된 맵에서도 '밑어서' 들어가진다 */
          const bp = this.portalAt(nx, ny);
          if (bp && this.usePortal(bp)) { this.moving = false; return; }
          break;
        }
        this.step = { fx: S.x, fy: S.y, tx: nx, ty: ny, t: 0 };
      }
    }
    this.moving = !!this.step;
    this.walkT = this.step ? this.walkT + dt : 0;
    this.anim = this.walkT;

    // NPC proximity — 보간 좌표 기준
    const pp = this.pos();
    const pxi = Math.round(pp.x), pyi = Math.round(pp.y);
    this.near = null;
    for (const n of this.npcs) {
      if (Math.abs(n.x - pxi) <= 1 && Math.abs(n.y - pyi) <= 1) { this.near = n; break; }
    }
    $('#npcTip').classList.toggle('hide', !this.near || !fieldActive());
    if (this.near) {
      $('#npcTipText').textContent = withWa(this.near.name) + ' 대화';
      // 말풍선을 NPC 머리 위로 (카메라 좌표 → 화면 좌표)
      const sc = this.scale;
      const nx = (this.near.x * 16 + 8 - this.camX) * sc;
      const ny = (this.near.y * 16 + 2 - this.camY) * sc - sc * 26 - 4;
      const tip = $('#npcTip');
      tip.style.left = Math.round(nx) + 'px';
      tip.style.bottom = 'auto';
      tip.style.top = Math.round(ny) + 'px';
      tip.style.transform = 'translate(-50%,-100%)';
    }
    /* 히든 상자 — 가까이 서면 '보물상자 조사' 안내(OK 를 누르면 열린다) */
    this.nearBox = this.boxNear();
    if (!this.near && this.nearBox && fieldActive()) {
      const b = this.nearBox;
      const tip = $('#npcTip');
      tip.classList.remove('hide');
      $('#npcTipText').textContent = '보물상자 조사';
      const sc2 = this.scale;
      tip.style.left = Math.round((b.x * 16 + 8 - this.camX) * sc2) + 'px';
      tip.style.bottom = 'auto';
      tip.style.top = Math.round((b.y * 16 + 2 - this.camY) * sc2 - sc2 * 24 - 4) + 'px';
      tip.style.transform = 'translate(-50%,-100%)';
    }

    /* 필드를 돌아다니는 야생 몬스터 — 닿으면 조우 */
    this.updateRoamers(dt, pp);
  },

  /* V1.4.0 — 원작 Field_procCurr 배회 AI (Field_Monster_procCurr → Field_procCurr(obj, 4, 4000))
     · 이동 4px/게임틱(20fps) = 80px/s — 주인공 걷기 120px/s 의 0.67배
     · 스폰 지점 ±40px 배회 / 63px(4타일) 안에 들어오면 '!' 후 추적 (4000 = 63²)
     · 126px(8타일) 밖으로 나가면 '?' 후 스폰 자리로 복귀 (16000 = 126²)
     · 24px(1.5타일) 접촉하면 전투 (원작은 랜덤 인카운터가 아니라 필드 접촉) */
  updateRoamers(dt, pp) {
    if (!this.roam || !this.roam.length) return;
    const SPD = 80, DET = 63, REL = 126, TOUCH = 24;
    const hx = pp.x * 16 + 8, hy = pp.y * 16 + 8;
    for (const r of this.roam) {
      const dx = hx - r.x, dy = hy - r.y;
      const dist = Math.hypot(dx, dy);
      if (r.state === 1) {                                   /* 추적 */
        if (dist > REL) { r.state = 2; r.emo = 2; r.emoT0 = this.t; r.tx = r.hx; r.ty = r.hy; }
        else { r.tx = hx; r.ty = hy; }
      } else if (r.state === 0) {                            /* 배회 */
        if (dist < DET) { r.state = 1; r.emo = 1; r.emoT0 = this.t; r.tx = hx; r.ty = hy; }
        else {
          r.wait -= dt;
          if (Math.hypot(r.tx - r.x, r.ty - r.y) < 2) {
            r.moveT = 0;
            if (r.wait <= 0) { this.pickWander(r); r.wait = 500 + rnd(1500); }
          }
        }
      } else if (r.state === 2) {                            /* 복귀 */
        if (Math.hypot(r.hx - r.x, r.hy - r.y) < 2) {
          r.state = 0; r.hx = r.x; r.hy = r.y; r.wait = 400 + rnd(1200); r.moveT = 0;
        } else { r.tx = r.hx; r.ty = r.hy; }
      }
      /* 이동 — 목표 방향으로 80px/s, 벽에 막히면 축별로 미끄러진다 */
      const tdx = r.tx - r.x, tdy = r.ty - r.y;
      const td = Math.hypot(tdx, tdy);
      if (td > 1) {
        const step = Math.min(td, SPD * dt / 1000);
        let nx = r.x + (tdx / td) * step, ny = r.y + (tdy / td) * step;
        if (this.blocked(Math.floor(nx / 16), Math.floor(ny / 16))) {
          const ax = r.x + (tdx / td) * step, ay = r.y;
          const bx2 = r.x, by2 = r.y + (tdy / td) * step;
          if (!this.blocked(Math.floor(ax / 16), Math.floor(ay / 16))) { nx = ax; ny = ay; }
          else if (!this.blocked(Math.floor(bx2 / 16), Math.floor(by2 / 16))) { nx = bx2; ny = by2; }
          else { nx = r.x; ny = r.y; if (r.state === 0) this.pickWander(r); }
        }
        if (nx !== r.x || ny !== r.y) {
          if (Math.abs(nx - r.x) > Math.abs(ny - r.y)) r.dir = nx > r.x ? 'right' : 'left';
          else r.dir = ny > r.y ? 'down' : 'up';
          r.moveT += dt;
        } else r.moveT = 0;
        r.x = nx; r.y = ny;
      } else r.moveT = 0;

      /* 접촉 → 전투 */
      if (dist < TOUCH && fieldActive() && !this._encBusy) {
        this._encBusy = true;
        const no = r.no;
        this.roam = this.roam.filter((o) => o !== r);
        startWild(no);
        setTimeout(() => { this._encBusy = false; }, 1400);
        return;
      }
    }
  },

  /* 몬스터 필드 스프라이트 (V1.2.4)
     원작 APK m_f .ani 슬롯은 '정면(0) / 위에서 본 모습(1) / 옆모습(2)' 인데,
     슬롯2(옆모습)는 일부 몬스터(예: 8 카카계열·49·50·51)에서 몸통 파츠가 빠진 채 저장돼 있어
     그대로 그리면 오른쪽이 잘린 그림이 나온다 — 사용자가 본 깨진 그림의 원인.
     원작 필드(영상 속 실제 필드)도 몬스터를 정면·뒷모습으로만 보여 주므로
     위로 걸을 때만 슬롯1(뒷모습), 나머지는 슬롯0(정면)을 쓴다. 그림이 항상 온전하다. */
  monFieldFrame(no, dir, fi) {
    const rec = sprFront(no);
    if (!rec) return null;
    const si = (rec.pose || 1) - 1;
    /* V1.2.6 — 반쪽 몸통 13종은 옆모습(pose=3)을 쓴다. 옆모습은 왼쪽을 향해 그려져 있으므로
       오른쪽으로 걸을 때만 좌우 반전해 진행 방향을 바라보게 한다. */
    if (si > 0) {
      const sl = rec.slots[si] || rec.slots[0] || rec.slots.find(Boolean);
      if (!sl || !sl.f.length) return null;
      return { f: sl.f[fi % sl.f.length], flip: dir === 'right' };
    }
    const back = (dir === 'up') && rec.slots[1] && rec.slots[1].f && rec.slots[1].f.length;
    const sl = back ? rec.slots[1] : (rec.slots[0] || rec.slots.find(Boolean));
    if (!sl || !sl.f.length) return null;
    return { f: sl.f[fi % sl.f.length], flip: false };
  },

  /* 방향별 스프라이트: 0=아래(앞), 1=위(뒤), 2=왼쪽(오른쪽은 좌우반전) — 정지
     V1.4.0 — 이동 중에는 원작 걷기 슬롯 3(아래)·4(위)·5(옆)을 쓴다. 슬롯 6·7·8 은 대시 전용. */
  heroSlot() {
    const mv = !!this.moving;
    if (S.dir === 'up') return AT.hero[mv ? '4' : '1'] || AT.hero['1'] || AT.hero['0'];
    if (S.dir === 'left' || S.dir === 'right') return AT.hero[mv ? '5' : '2'] || AT.hero['2'] || AT.hero['0'];
    return AT.hero[mv ? '3' : '0'] || AT.hero['0'];
  },

  /* 원작 .mif 포털 — 밟은 타일이 포털이면 도착 지역/좌표로 이동 */
  stepPortal() {
    const p = this.portalAt(S.x, S.y);
    if (!p) return false;
    return this.usePortal(p);
  },
  /* 어떤 타일의 포털 */
  portalAt(x, y) {
    const fd = this.fieldData(S.area);
    if (!fd || !fd.portals || !fd.portals.length) return null;
    for (const q of fd.portals) if (q.x === x && q.y === y) return q;
    return null;
  },
  /* V1.4.3 — 포털 실행. 방금 도착한 타일은 다시 통과하지 않는다(무한 왕복 방지).
     같은 지역으로 이어지는 계단(엠페론신전1 등 3개)도 이동한다(예전에는 무시됐다). */
  usePortal(p) {
    if (!p) return false;
    const key = S.area + ':' + S.x + ',' + S.y;
    /* V1.6.0 — 지도 밖(x<0) 포털은 '밟는' 것이 아니라 '벽을 미는' 것이라 도착 가드가 필요 없다 */
    if (p.x >= 0 && key === this._arrive) return false;
    const dest = p.dest;
    if (dest == null || !MK.maps[dest]) return false;
    if (String(dest) === String(S.area)) {
      const L = this.landing(dest, p.dx, p.dy);
      this._arrive = dest + ':' + L.x + ',' + L.y;
      S.x = L.x; S.y = L.y; this.px = L.x; this.py = L.y;
      this.step = null; this.trail = []; this.moving = false;
      Audio2.sfx('flee'); UI.hud(); Mini.refresh(true);
      const L2 = this.camLimits(dest);
      this.camX = clamp(S.x * 16 - this.W / 2 / this.scale, L2.x0, L2.x1);
      this.camY = clamp(S.y * 16 - this.H / 2 / this.scale, L2.y0, L2.y1);
      save();
      return true;
    }
    this.travel(dest, p.dx, p.dy);
    return true;
  },
  /* V1.4.4 — 그 지역에서 '포털·가장자리와 이어진' 통행 칸 집합(세이브 구출·착지 판정용) */
  net(area) {
    this._net = this._net || {};
    const k = String(area);
    if (this._net[k]) return this._net[k];
    const m = MK.maps[area];
    if (!m) return null;
    const VW = vwOf(m);
    const bk = this.baked(area);
    if (!bk || !bk.walk) return null;
    const fd = this.fieldData(area);
    const seen = reachNet(VW, m.h, bk.walk, (fd && fd.portals) || []);
    this._net[k] = seen;
    return seen;
  },
  /* 이 좌표에 '서 있을 수 있고, 포털·맵 밖으로 나갈 길과 이어져 있는가' */
  inNet(area, x, y) {
    const m = MK.maps[area];
    if (!m) return false;
    const VW = vwOf(m);
    if (x < 0 || y < 0 || x >= VW || y >= m.h) return false;
    if (this.blockedIn(area, x, y)) return false;
    const net = this.net(area);
    return net ? net[y * VW + x] === 1 : true;
  },
  /* V1.4.4 — 세이브에 갇힌 좌표로 저장된 플레이어를 가장 가까운 안전 통로로 구출.
     세이브의 다른 값(몬스터·아이템·스토리·골드)은 그대로 둔다. */
  rescue(area, x, y) {
    const L = this.landing(area, x, y);
    return (L.x !== x || L.y !== y) ? L : null;
  },
  /* V1.4.3 — 안전 착지: 막힌 칸이면 4방향 BFS로 '가장 가까운 설 수 있는 칸'을 찾아 옮긴다.
     사방이 트인 칸(이웃 3개 이상)을 우선해 막다른 골목·벽 속에 서지 않게 한다.
     V1.4.4 — 걸을 수 있어도 포털과 이어지지 않은 고립 주머니는 고르지 않는다. */
  landing(area, x, y) {
    const m = MK.maps[area];
    if (!m) return { x: 0, y: 0 };
    const VW = vwOf(m);
    const cx = Math.max(0, Math.min(VW - 1, Math.round(x || 0)));
    const cy = Math.max(0, Math.min(m.h - 1, Math.round(y || 0)));
    const net = this.net(area);
    const free = (X, Y) => !this.blockedIn(area, X, Y)
      && (!net || net[Y * VW + X] === 1);
    if (free(cx, cy)) return { x: cx, y: cy };
    const seen = new Set([cy * 4096 + cx]);
    let q = [[cx, cy]];
    let best = null, bestScore = -1e9, bestD = 999;
    const isEdge = (X, Y) => (X === 0 || Y === 0 || X === VW - 1 || Y === m.h - 1);
    for (let d = 1; d <= 8 && q.length; d++) {
      const nq = [];
      for (const [ox, oy] of q) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = ox + dx, ny = oy + dy, k = ny * 4096 + nx;
          if (nx < 0 || ny < 0 || nx >= VW || ny >= m.h || seen.has(k)) continue;
          seen.add(k); nq.push([nx, ny]);
          if (!free(nx, ny)) continue;
          let open = 0;
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(nx + ax, ny + ay)) open++;
          if (open === 0) continue;                     // 고립된 한 칸 — 갇히는 자리
          /* V1.4.4 — 맵 가장자리 한 줄은 늘 걸을 수 있지만 바다 건너기·지역 넘김 판정이 붙는 자리라
             가능하면 안쪽 통로를 고른다 */
          const score = open * 10 - (isEdge(nx, ny) ? 45 : 0) - d * 2;
          if (score > bestScore) { best = [nx, ny]; bestScore = score; bestD = d; }
        }
      }
      /* 안쪽에 열린 칸을 찾았으면 거기서 멈춘다(가장자리 칸만 있으면 한 층 더 찾아본다) */
      if (best && !isEdge(best[0], best[1]) && bestScore >= 10) break;
      if (best && d >= 4) break;
      q = nq;
    }
    return best ? { x: best[0], y: best[1] } : { x: cx, y: cy };
  },

  travel(area, x, y) {
    const f = $('#fade'); f.style.transition = 'opacity .34s'; f.style.opacity = 1;
    Audio2.sfx('flee');
    setTimeout(() => {
      this.enter(area, x, y);
      setTimeout(() => { f.style.opacity = 0; }, 180);
      save();
    }, 380);
  },

  stepCheck() {
    const m = this.area();
    if (!m) return;
    /* V1.4.0 — .mif 스폰이 있는 화면은 원작처럼 '필드 접촉'으로만 전투한다(랜덤 인카운터 없음).
       스폰 데이터가 아예 없는 야외 화면만 엊쟎전 방식(걸음 수 판정)을 남겨 둔다. */
    const fd = this.fieldData(S.area);
    /* V1.4.6 — 원작은 .mif 데이터가 있는 모든 맵에서 필드 접촉(Field_Basic_mRun: Object_objNEAR(2,…,600))으로만
       전투한다. 스폰이 0인 맵(미지의신전5·미지의섬1·최후의신전1~3)에서도 걸음 수 랜덤 조우는 없다. */
    if (fd) return;
    if (!(m.t <= 3)) return;
    /* 안전 걸음 쿨다운 — 전투·지역이동 직후에는 이만큼은 절대 조우하지 않는다 */
    if (this.encSafe > 0) { this.encSafe -= 1; return; }
    this.nextEnc -= 1;
    if (this.nextEnc > 0) return;
    if (Math.random() < ENC_RATE) { this.resetEnc(true); startWild(); return; }
    this.nextEnc = 6 + rnd(6);   // 빗나가면 조금만 더 걷고 다시 판정
  },

  /* 조우 카운터 초기화 — after=true 면 안전 걸음 쿨다운까지 함께 준다 */
  resetEnc(after) {
    this.nextEnc = ENC_STEPS_MIN + rnd(ENC_STEPS_VAR);
    this.encSafe = after ? ENC_SAFE_STEPS : 0;
  },

  draw(dt) {
    const c = this.ctx, m = this.area();
    if (!m || !IMG.art || !IMG.mon) return;
    if (dt == null) dt = this.dt || 16.7;
    const S2 = this.scale;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    const vw = this.W / S2, vh = this.H / S2;
    const pp = this.pos();
    // camera — 보간 좌표를 부드럽게 따라간다 (프레임률과 무관하게)
    const camK = 1 - Math.pow(0.78, dt / 16.67);
    let tx = pp.x * 16 + 8 - vw / 2, ty = pp.y * 16 + 12 - vh / 2;
    const CL = this.camLimits(S.area);
    this.camX += (clamp(tx, CL.x0, CL.x1) - this.camX) * camK;
    this.camY += (clamp(ty, CL.y0, CL.y1) - this.camY) * camK;
    const ox = Math.round(-this.camX), oy = Math.round(-this.camY);
    const bk0 = this.baked(S.area);
    c.fillStyle = (bk0 && bk0.bg) || mapBgOf(m); c.fillRect(0, 0, this.W, this.H);
    c.save();
    try {
    c.scale(S2, S2);
    const bk = this.baked(S.area);
    if (bk && bk.cv) c.drawImage(bk.cv, ox - (bk.ex || 0), oy - (bk.ey || 0));
    /* V1.4.0 — 원작 Map_Draw() 는 plane2(수관·지붕 타일)까지 지형으로 먼저 그리고 그 위에
       캐릭터를 그린다(Field_Basic_mPaint). 예전에는 plane2 를 액터 뒤에 얹어 캐릭터가 수관에 가렸다. */
    if (bk && bk.ov) c.drawImage(bk.ov, ox - (bk.ex || 0), oy - (bk.ey || 0));

    const heroPX = pp.x * 16 + 8, heroPY = pp.y * 16 + 16;
    const heroBox = { x: heroPX + ox - 11, y: heroPY + oy - 36, w: 22, h: 36 };
    /* V1.4.0 — 나무가 반투명해졌을 때도 잎이 캐릭터를 덮어 위치가 흐려지므로,
       가린 오브젝트를 다 그린 뒤 주인공을 한 번 더 얹어(85%) 실루엣이 비치게 한다. */
    let fadeOverHero = false;
    const hfNow = this.heroSlot();
    const heroDraw = (alphaV) => {
      if (!hfNow) return;
      /* 이동 중 = 걷기 8프레임(50ms) / 정지 = 원작처럼 정지 12프레임을 천천히 순환 */
      /* V1.4.6 — 원작 Object_procCURR 는 게임틱(20fps=50ms)마다 1프레임 진행한다: 정지 12프레임=600ms, 걷기 8프레임=400ms */
      const fi = this.moving ? Math.floor(this.walkT / WALK_FRAME_MS) % hfNow.f.length
        : Math.floor(this.t / 50) % hfNow.f.length;
      const r = hfNow.f[fi];
      const h = Math.round(r[3] * HERO_K), w = Math.round(r[2] * HERO_K);
      const px = pp.x * 16 + 8 + ox, py = pp.y * 16 + oy;
      c.save();
      if (alphaV < 1) c.globalAlpha = alphaV;
      c.fillStyle = 'rgba(0,0,0,.38)';
      c.beginPath(); c.ellipse(px, py + 4, 8, 4, 0, 0, 6.3); c.fill();
      if (S.dir === 'right') { c.translate(px, 0); c.scale(-1, 1); c.translate(-px, 0); }
      const src = (hfNow.sheet === 'obj' && IMG.obj) ? IMG.obj : IMG.art;
      c.drawImage(src, r[0], r[1], r[2], r[3], px - w / 2, py - h + 3, w, h);
      c.restore();
    };
    const inView = (x, y, w, h2) => !(x > this.camX + vw + 200 || x + w < this.camX - 200 ||
      y > this.camY + vh + 60 || y + h2 < this.camY - 60);

    // depth-sorted actors
    const actors = [];
    for (const n of this.npcs) actors.push({ y: n.y * 16 + 16, npc: n });
    for (const r of (this.roam || [])) actors.push({ y: r.y + 8, roam: r });
    /* .mif 오브젝트(나무·바위·결정·상자) — 바닥 y 로 액터와 함께 정렬한다 */
    if (IMG.obj) {
      for (const o of this.areaObjs(S.area)) {
        const r = o.r, ax = o.x * 16 + 8, ay = o.y * 16 + 16;
        if (!inView(ax - r[2] / 2, ay - r[3], r[2], r[3])) continue;
        actors.push({ y: ay, obj: o, ax, ay });
      }
    }
    // 파티원이 뒤따라온다 (원작처럼 줄지어 걷는다)
    /* V1.4.6 — 원작 영상(17.0s·82.0s·86.4s)은 주인공 뒤에 파티 몬스터 3마리가 1타일 간격으로 줄지어 따라온다.
       이전에는 파티[1]·파티[2] 두 마리만 1타일·3타일 간격으로 그렸다. */
    const trail = this.trail || [];
    const follow = S.party.slice(0, 3);
    follow.forEach((m, i) => {
      const tr = trail[i + 1];
      if (!tr) return;
      actors.push({ y: tr.y * 16 + 16, follower: { mon: m, x: tr.x, y: tr.y, dir: tr.dir, idx: i } });
    });
    actors.push({ y: pp.y * 16 + 16, player: true });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      if (a.npc) {
        const n = a.npc;
        /* V1.2.4 — 수호자는 NPC 그림이 아니라 그 지역 수호자 '몬스터' 그림으로 세운다 */
        let rec = AT.npc[n.sprite] || null, ffMon = null;
        if (n.mon) ffMon = this.monFieldFrame(n.mon, 'down', Math.floor(this.t / 50));
        const h = n.mon ? 38 : 36, w = rec ? Math.round(rec.w * h / rec.h) : 26;
        const px = n.x * 16 + 8 + ox, py = n.y * 16 + oy;
        c.fillStyle = 'rgba(0,0,0,.35)';
        c.beginPath(); c.ellipse(px, py + 3, n.mon ? 11 : 9, 4, 0, 0, 6.3); c.fill();
        if (ffMon) {
          const fr = ffMon.f;
          const mh = 30, mw = Math.round(fr[2] * mh / fr[3]);
          c.drawImage(IMG.mon, fr[0], fr[1], fr[2], fr[3], px - mw / 2, py - mh + 2, mw, mh);
        } else if (rec || !n.mon) {
          if (rec) drawArt(c, rec.rect, px - w / 2, py - h + 2, w, h);
          else drawNoArt(c, 20, px - 10, py - 26, 20, 26);
        }
        if (this.near === n) drawEmo(c, 'ex', px, py - h - 1, 1.05, 0.95 * (0.7 + 0.3 * Math.sin(this.t / 180)));
        /* V1.4.2 — 이번 챕터의 수호자는 멀리서도 보이게 '!' 를 띄운다(어디로 가야 하는지 바로 보이도록) */
        else if (n.role === 'guardian') {
          let gd = null; try { gd = QS.goal(); } catch (e) { }
          if (gd && gd.here && !gd.cleared) {
            drawEmo(c, 'ex', px, py - h - 3 - Math.abs(Math.sin(this.t / 320)) * 4, 1.15, 0.95);
          }
        }
      } else if (a.obj) {
        /* V1.4.0 — 나무·오브젝트 뒤로 주인공이 지나가면 그 오브젝트를 반투명(40%)으로 낮춰
           캐릭터 위치가 보이게 한다(원작 Object_procDRAW 의 알파 40~60% 단계, 사용자 요청 0.35~0.45). */
        const r = a.obj.r;
        const left = a.ax + ox - r[2] / 2, top = a.ay + oy - r[3];
        const hit = a.y > heroPY - 3 &&
          left < heroBox.x + heroBox.w && left + r[2] > heroBox.x &&
          top < heroBox.y + heroBox.h && top + r[3] > heroBox.y;
        if (hit) { c.globalAlpha = 0.4; fadeOverHero = true; }
        c.drawImage(IMG.obj, r[0], r[1], r[2], r[3], left, top, r[2], r[3]);
        if (hit) c.globalAlpha = 1;
      } else if (a.roam) {
        const r = a.roam;
        const px = r.x + ox, py = (r.y + 8) + oy;   /* V1.4.2 — 발밑 기준(주인공·NPC 와 같은 높이) */
        c.fillStyle = 'rgba(0,0,0,.32)';
        c.beginPath(); c.ellipse(px, py + 2, 8, 4, 0, 0, 6.3); c.fill();
        {
          const ff = this.monFieldFrame(r.no, r.dir, Math.floor(this.t / 50 + r.hop));
          if (ff) {
            const fr = ff.f;
            const h = 30, w = Math.max(8, Math.round(fr[2] * h / Math.max(1, fr[3])));
            c.save();
            if (ff.flip) { c.translate(px, 0); c.scale(-1, 1); c.translate(-px, 0); }
            c.drawImage(IMG.mon, fr[0], fr[1], fr[2], fr[3], px - w / 2, py - h + 2, w, h);
            c.restore();
          } else if (IMG.mon) {
            /* 그림을 찾지 못해도 그림자만 남기지 않는다 — 자리표시자를 그린다 */
            drawNoArt(c, 20, px - 10, py - 22, 20, 22);
          }
        }
        /* V1.4.6 — 원작 Field_Emoticon_procSet(obj, 7/6, 1) 은 슬롯 7(!)·6(?) 애니메이션을 1회(11프레임×50ms=550ms)만 그리고 지운다 */
        if (r.emo && this.t - (r.emoT0 || 0) < 550) {
          const ea = 1 - Math.max(0, (this.t - (r.emoT0 || 0)) - 400) / 150;
          drawEmo(c, r.emo === 1 ? 'exS' : 'q', px, py - 36, 1, Math.max(0, Math.min(1, ea)));
        }
      } else if (a.follower) {
        /* V1.4.6 — 파티 몬스터도 야생 몬스터와 같은 m_f 스프라이트(높이 30)·같은 발밑 기준·같은 50ms 프레임으로 그린다 */
        const f = a.follower;
        const px = f.x * 16 + 8 + ox, py = f.y * 16 + 16 + oy;
        c.fillStyle = 'rgba(0,0,0,.30)';
        c.beginPath(); c.ellipse(px, py + 2, 8, 4, 0, 0, 6.3); c.fill();
        {
          const ff = this.monFieldFrame(f.mon.no, f.dir, Math.floor(this.t / 50 + (f.idx || 0) * 2));
          if (ff) {
            const fr = ff.f;
            const h = 30, w = Math.max(8, Math.round(fr[2] * h / Math.max(1, fr[3])));
            c.save();
            if (ff.flip) { c.translate(px, 0); c.scale(-1, 1); c.translate(-px, 0); }
            c.drawImage(IMG.mon, fr[0], fr[1], fr[2], fr[3], px - w / 2, py - h + 2, w, h);
            c.restore();
          }
        }
      } else if (hfNow) {
        /* V1.4.0 — 슬롯마다 셀 높이가 달라도 캐릭터 크기가 튀지 않게 픽셀 고정 배율로 그린다 */
        heroDraw(1);
      }
    }
    if (fadeOverHero) heroDraw(0.85);
    /* V1.4.2 — 목표 지역으로 가는 방향을 필드 가장자리에 화살표로 표시 */
    this.guideArrow(c, vw, vh);
    } finally { c.restore(); }
    Mini.refresh();
  },
};

/* ---------------------------------------------------------- NPC / story data */
/* ---------------------------------------------------------- 원작 .cht 대본 */
const ST = MKD.story || {};
const EVT = MKD.evt || {};          /* evt#### .qst 명령 + .cht 레코드 묶음 */
const CHAIN = MKD.events || [];     /* evtlist.fxt 원작 62개 스토리 이벤트 */
const NPCHT = MKD.npcht || {};
const NPCN = MKD.npcs || [];
function speaker(spk) { return NPCN[spk] || ''; }
/* 한 이벤트(evt####)의 대사 큐를 만든다.
   .cht = 레코드(한 장면) 묶음이고, .qst = 그 레코드를 어떤 순서로 언제 띄울지 정하는 명령열이다.
   libjccvt.so Evt_stdPROC 점프테이블(0x3d730)에서 확인한 값:
     op 0x14 = 레코드 표시(a=레코드 번호), op 0x0f = a프레임 대기, op 0x18 = BGM 변경.
   그래서 레코드 순서·간격은 .qst를 따르고, 대사 자체는 .cht 원문을 쓴다. */
function storyOf(key) {
  const raw = ST[key] || [];
  if (!raw.length) return [];
  /* .cht 페이지 레코드 (원작 파일 실측)
       u16 화자ID | u8 상대ID | u8 면 | u8 플래그 | u16 예약 | u16 길이 | 텍스트
     V1.2.4 — 화자 ID 는 앞의 u16 이다. V1.2.2 까지는 뒤의 u8(대화 상대)을 화자로 써서
     두 사람이 주고받는 장면마다 이름과 초상화가 서로 바뀌었다 (원작 evt0001: u16=2 레아 '루디님?').
     화자 ID 로 이름(NPCN)과 초상화(fc<ID>)를 함께 고르므로 둘이 어긋날 수 없다. */
  const mk = (i, pause) => {
    const rec = raw[i];
    const spk = rec.length > 2 ? rec[0] : 0;
    const text = rec.length > 2 ? rec[2] : rec[1];
    const nm = (typeof spk === 'number' && spk >= 0 && spk < NPCN.length) ? (NPCN[spk] || '') : '';
    const portrait = (AT.portrait && AT.portrait[spk] != null) ? spk : null;
    return { who: nm, text, portrait, side: spk === 0 ? 'left' : 'right', pause: pause || 0 };
  };
  const ev = EVT[key];
  const g = (ev && ev.g) ? ev.g.slice() : null;
  const total = g ? g.reduce((a, b) => a + b, 0) : 0;
  if (!g || !g.length || total !== raw.length) return raw.map((_, i) => mk(i, 0));
  const starts = []; let acc = 0;
  g.forEach((n) => { starts.push(acc); acc += n; });
  const waits = {}; const order = [];
  let w = 0;
  (ev.q || []).forEach((c) => {
    if (c[0] === 0x0f) w += (c[1] || 0);
    else if (c[0] === 0x14) {
      const r = c[1];
      if (r >= 0 && r < g.length && order.indexOf(r) < 0) { order.push(r); waits[r] = w; }
      w = 0;
    }
  });
  if (!order.length) for (let r = 0; r < g.length; r++) order.push(r);
  const out = [];
  order.forEach((r) => {
    for (let k = 0; k < g[r]; k++) {
      out.push(mk(starts[r] + k, k === 0 ? Math.min(1000, (waits[r] || 0) * 16) : 0));
    }
  });
  return out;
}
function storyScene(keys, done) {
  let q = [];
  keys.forEach((k) => { q = q.concat(storyOf(k)); });
  if (!q.length) { done && done(); return; }
  Dlg.open(q, done);
}
/* 원작 npc####.cht 대사 — NPC 번호(ID)로 바로 찾는다 (예전에는 이름 문자열로 찾아 오매칭됐다) */
function npcScript(n) {
  const id = (n && typeof n === 'object') ? n.nid : n;
  if (id == null) return null;
  const k = 'npc' + String(id).padStart(4, '0');
  const lines = NPCHT[k];
  if (!lines || !lines.length) return null;
  return lines.map((l) => ({
    who: (NPCN[l[0]] || ''),
    portrait: (AT.portrait && AT.portrait[l[0]] != null) ? l[0] : null,
    side: 'right', text: l[2],
  }));
}

/* ---------------------------------------------------------- 원작 NPC (V1.2.4)
   근거 — APK assets/npc.nm : 52레코드 × 21바이트
     [0] 플래그 | [1..14] 이름(EUC-KR) | [17] 필드 스프라이트 n_f_XX | [18] 스프라이트 변형 | [19] 상점/기능 코드
   · 필드 그림 = n_f_<17>.fbm → 아틀라스 atlas.npc[17]
   · 초상화   = fc<ID>.fbm   → 아틀라스 atlas.portrait[ID]  (fc00~06·08·09·46~49 = 13명만 있음)
   · 이름     = npc.nm 의 이름  (MKD.npcs = data.v110.js 에 이미 들어 있음)
   V1.2.2 까지는 이름·스프라이트·초상화를 손으로 따로 적어 두어서
   '상인 벨라'가 파란 몬스터 그림 + 붉은 머리 남자 초상화, '마을 아이'가 로브 마법사 + 핑크머리 초상화로 나왔다.
   이제 세 값 모두 NPC 번호 하나에서 나오므로 서로 어긋날 수 없다. */
const NPC_SPR = {
  0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11,
  12: 2, 13: 13, 14: 14, 15: 15, 16: 16, 17: 16, 18: 13, 19: 13, 20: 20, 21: 7,
  22: 20, 23: 23, 24: 11, 25: 15, 26: 7, 27: 27, 28: 28, 29: 23, 30: 30, 31: 15,
  32: 32, 33: 27, 34: 10, 35: 20, 36: 36, 37: 37, 38: 7, 39: 27, 40: 36, 41: 30,
  42: 10, 43: 32, 44: 28, 45: 15, 46: 46, 47: 47, 48: 48, 49: 49, 50: 14, 51: 14,
};
function npcInfo(nid) {
  const sp = NPC_SPR[nid] != null ? NPC_SPR[nid] : nid;
  return {
    nid,
    name: NPCN[nid] || '',
    sprite: AT.npc[sp] ? sp : null,
    portrait: (AT.portrait && AT.portrait[nid] != null) ? nid : null,
  };
}
/* V1.6.0 — 지역별 배치를 **원작 .mif NPC 표**에서 그대로 가져온다.
   근거: `Map_mifLOAD`(0x32259) 가 지역마다 nNpc 뒤에 5바이트 레코드 {x, y, u16 npcId, dir} 를 읽고
   `Map_npcCREATE` 가 그 자리에 NPC 오브젝트를 세운다(전 149지역 36개·13지역).
   역할은 `npc.nm` 52레코드의 [19] 기능코드다 — 1 길드마스터 · 2 몬스터관리인(관리소) ·
   3 장비상인 · 4 포탈관리인 · 5 여관주인(회복) · 6 아이템상인 · 0 그 밖(대화).
   이전(V1.5.9 까지)은 지역마다 fx/fy 비율로 손으로 23지역 29개를 흩어 놓아 좌표·번호가 원작과 달랐다. */
const NPC_FN_ROLE = { 1: 'guild', 2: 'manage', 3: 'equip', 4: 'warp', 5: 'heal', 6: 'shop' };
const NPC_FN = { 46: 1, 50: 2, 48: 3, 51: 4, 49: 5, 47: 6 };   /* npc.nm [19] 실측값 */
const NPCS = {};
(function buildNpcs() {
  Object.keys(MKF.area || {}).forEach((k) => {
    const raw = (MKF.area[k] || {}).npc || '';
    if (!raw) return;
    NPCS[k] = raw.split(';').filter(Boolean).map((t) => {
      const v = t.split(',').map(Number);
      return { nid: v[2], role: NPC_FN_ROLE[NPC_FN[v[2]]] || 'hint', x: v[0], y: v[1], dir: v[3] };
    });
  });
  /* 스토리용 예외 2가지 — 원작 .mif NPC 표에 없는 배치라 좌표 근거가 없다.
     ① 촌장(11): 새 게임 첫 대사가 "먼저 촌장님을 봐야겠어" 이고 시작 볼 5개를 준다.
        원작에서 촌장은 이벤트(evt) 연출로만 등장한다.
     ② 수호자: 원작 진행도 이벤트로 보스전이 열리지만, 우리 엔진은 필드 NPC → 대화 → 결투로 처리한다. */
  NPCS[0] = (NPCS[0] || []).concat([{ nid: 11, role: 'chief', fx: 0.5, fy: 0.35 }]);
  (MK.chapters || []).forEach((c) => {
    if (!c.guardian || !MK.maps[c.guardian.area]) return;
    const a = String(c.guardian.area);
    NPCS[a] = (NPCS[a] || []).concat([{ nid: 0, role: 'guardian', fx: 0.5, fy: 0.28 }]);
  });
})();
/* 배치된 NPC 하나를 완성한다 — 번호에서 이름·필드 그림·초상화를, 수호자면 그 지역 수호자 몬스터를 채운다 */
function makeNpc(d) {
  if (d.role === 'guardian') {
    const ch = (MK.chapters || []).find((c) => c.guardian && c.guardian.area === S.area) ||
      (MK.chapters || []).find((c) => c.id === S.ch && c.guardian);
    const g = (ch && ch.guardian) || null;
    return Object.assign({}, d, {
      nid: null, id: 'guard' + S.area, name: g ? g.name : '수호자',
      mon: g ? g.no : null, sprite: null, portrait: null,
    });
  }
  const info = npcInfo(d.nid);
  return Object.assign({}, d, { id: 'npc' + d.nid, name: info.name, sprite: info.sprite, portrait: info.portrait });
}

/* ---------------------------------------------------------- encounter tables */
const ENC = {
  1: [1, 2, 4, 7, 8, 46, 47, 49, 50, 51],
  2: [48, 50, 51, 52, 53, 54, 114],
  3: [12, 24, 32, 67, 70, 71, 72, 77, 80],
  4: [14, 15, 16, 20, 26, 27, 112, 113],
  5: [40, 41, 42, 43, 44, 45, 60, 108, 109],
  6: [105, 106, 107, 109, 110, 112, 114, 117, 118, 121, 124, 125, 126, 127, 128, 129],
};
function poolFor(chapter) { return ENC[clamp(chapter, 1, 6)]; }

/* ---------------------------------------------------------- UI */
const UI = {
  hud() {
    const m = MK.maps[S.area];
    const lead = S.party[0];
    if (lead) {
      const mx = maxHp(lead);
      $('#hudLv').textContent = lead.lv;
      $('#hudName').textContent = (lead.nick && lead.nick !== monOf(lead.no).name ? lead.nick : monOf(lead.no).name);
      if (lead.hp > mx) lead.hp = mx;
      $('#hudHp').style.width = Math.round(lead.hp / mx * 100) + '%';
      $('#hudHpTxt').textContent = lead.hp + '/' + mx;
      const spmax = maxSp(lead);
      const sp = lead.sp == null ? spmax : lead.sp;
      $('#hudSpTxt').textContent = sp + '/' + spmax;
      const spb = document.querySelector('.f-bar.sp i');
      if (spb) spb.style.width = Math.round(sp / spmax * 100) + '%';
      const need = expNeed(lead.lv);
      $('#hudExpTxt').textContent = 'EXP ' + (lead.exp || 0) + ' / ' + need;
    } else {
      $('#hudLv').textContent = S.lv;
      const need = expNeed(S.lv);
      $('#hudExpTxt').textContent = 'EXP ' + S.exp + ' / ' + need;
    }
    const ch = MK.chapters.find((c) => c.id === S.ch) || MK.chapters[0];
    try { QS.chip(ch); } catch (e) {}
  },
  toast(msg) {
    const w = $('#toasts');
    const d = el('<div class="toast">' + msg + '</div>');
    w.appendChild(d);
    setTimeout(() => d.remove(), 2200);
  },
  topToast(msg) {
    const w = $('#toastTop');
    const d = el('<div class="toast">' + msg + '</div>');
    w.appendChild(d);
    setTimeout(() => d.remove(), 2000);
  },
};

/* ---------------------------------------------------------- 미니맵 */
/* 원작 mini.mmi : 149개 구역의 이름 + 상하좌우 이웃 그래프 (build_game.py가 MK.maps에 넣음)
   오른쪽 하단에 현재 맵 전체를 축소해 보여 주고, 플레이어·NPC·이웃 구역 방향을 표시한다. */
const MINI_DIRS = [['n', 0, -1, '북'], ['e', 1, 0, '동'], ['s', 0, 1, '남'], ['ww', -1, 0, '서']];
const Mini = {
  cv: null, ctx: null, last: 0, tag: '',
  init() {
    this.cv = $('#miniCv');
    this.ctx = this.cv ? this.cv.getContext('2d') : null;
  },
  refresh(force) {
    const m = MK.maps[S.area];
    if (!m || !this.ctx) return;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!force && now - this.last < 150) return;
    this.last = now;
    const cv = this.cv, c = this.ctx, W = cv.width, H = cv.height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#0a1220'; c.fillRect(0, 0, W, H);
    const bk = Field.baked(S.area);
    const im = bk && bk.cv;
    const mw = vwOf(m) * 16, mh = m.h * 16;
    const sc = Math.min((W - 4) / mw, (H - 4) / mh);
    const dw = Math.max(1, Math.round(mw * sc)), dh = Math.max(1, Math.round(mh * sc));
    const ox = Math.round((W - dw) / 2), oy = Math.round((H - dh) / 2);
    if (im) c.drawImage(im, bk.ex || 0, bk.ey || 0, mw, mh, ox, oy, dw, dh);
    c.fillStyle = 'rgba(4,8,16,.22)'; c.fillRect(ox, oy, dw, dh);
    c.strokeStyle = 'rgba(143,182,230,.55)'; c.lineWidth = 1;
    c.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);
    // NPC — 원작 Map_miniDRAW: NPC(type 3)는 상태에 따라 노란(0xffff00)/회색 점
    for (const n of Field.npcs) {
      c.fillStyle = '#ffff00';
      c.fillRect(Math.round(ox + n.x / vwOf(m) * dw) - 1, Math.round(oy + n.y / m.h * dh) - 1, 3, 3);
    }
    // 필드 몬스터 — 원작 Map_miniDRAW: type 2 는 빨간 사각 점(0xff0000) + 검은 테두리
    for (const r of (Field.roam || [])) {
      const rx = Math.round(ox + (r.x / 16) / vwOf(m) * dw), ry = Math.round(oy + (r.y / 16) / m.h * dh);
      c.fillStyle = '#ff0000';
      c.fillRect(rx - 3, ry - 3, 6, 6);
      c.strokeStyle = '#000000'; c.lineWidth = 1;
      c.strokeRect(rx - 3.5, ry - 3.5, 7, 7);
    }
    // 이웃 구역 방향 표시
    for (const [k, dx, dy] of MINI_DIRS) {
      if (m[k] == null || !MK.maps[m[k]]) continue;
      const cx = ox + dw / 2 + dx * (dw / 2 - 3), cy = oy + dh / 2 + dy * (dh / 2 - 3);
      c.fillStyle = k === 'n' ? '#ffe38f' : k === 's' ? '#9ff0c8' : k === 'e' ? '#ffb1b1' : '#b9c9ff';
      c.beginPath();
      if (k === 'n') { c.moveTo(cx, cy - 4); c.lineTo(cx - 4, cy + 3); c.lineTo(cx + 4, cy + 3); }
      else if (k === 's') { c.moveTo(cx, cy + 4); c.lineTo(cx - 4, cy - 3); c.lineTo(cx + 4, cy - 3); }
      else if (k === 'e') { c.moveTo(cx + 4, cy); c.lineTo(cx - 3, cy - 4); c.lineTo(cx - 3, cy + 4); }
      else { c.moveTo(cx - 4, cy); c.lineTo(cx + 3, cy - 4); c.lineTo(cx + 3, cy + 4); }
      c.closePath(); c.fill();
    }
    /* V1.4.2 — 지금 가야 할 출구를 깜박이는 고리로 표시(글자를 읽지 않아도 방향이 보이게) */
    let gd = null; try { gd = QS.goal(); } catch (e) { }
    if (gd && !gd.cleared && !gd.here && gd.dir && m[gd.dir] != null) {
      const dd = MINI_DIRS.find(([k]) => k === gd.dir);
      if (dd) {
        const gx = ox + dw / 2 + dd[1] * (dw / 2 - 3), gy = oy + dh / 2 + dd[2] * (dh / 2 - 3);
        const bl = 0.45 + 0.55 * Math.sin(now / 260);
        c.strokeStyle = 'rgba(255,226,122,' + (0.45 + 0.55 * bl).toFixed(2) + ')';
        c.lineWidth = 1.6;
        c.beginPath(); c.arc(gx, gy, 6 + bl * 1.6, 0, 6.3); c.stroke();
      }
    }
    // 플레이어 — 원작 Map_miniDRAW: 초록(0x00ff00) 채움 + 검은 테두리, 깜빡임 없음
    const pp = Field.pos();
    const px = ox + (pp.x + 0.5) / vwOf(m) * dw, py = oy + (pp.y + 0.5) / m.h * dh;
    c.fillStyle = '#000000';
    c.beginPath(); c.arc(px, py, 8.2, 0, 6.3); c.fill();
    c.fillStyle = '#00ff00';
    c.beginPath(); c.arc(px, py, 6.0, 0, 6.3); c.fill();
    // 텍스트/이웃 칩은 구역이 바뀔 때만
    const tag = String(S.area);
    if (this.tag !== tag) {
      this.tag = tag;
      const nm = $('#miniName');
      if (nm) nm.textContent = m.name;
    }
  },
};

/* ---------------------------------------------------------- 월드맵 (원작 mini.mmi 그래프) */
/* 각 구역을 상/하/좌/우 이웃 관계 그대로 격자에 배치해 원작 지도처럼 보여 준다. */
const WorldMap = {
  pos: null, W: 0, H: 0, cell: [64, 46], pan: { x: 0, y: 0 }, drag: null, cv: null, host: null,

  build() {
    if (this.pos && this.posFor === S.area) return this.pos;
    const maps = MK.maps;
    const pos = {};
    const start = String(S.area);
    pos[start] = { x: 0, y: 0 };
    const q = [start];
    const dirs = [['n', 0, -1], ['e', 1, 0], ['s', 0, 1], ['ww', -1, 0]];
    const taken = (x, y) => Object.keys(pos).some((k) => pos[k].x === x && pos[k].y === y);
    while (q.length) {
      const u = q.shift();
      const m = maps[u];
      if (!m) continue;
      for (const [k, dx, dy] of dirs) {
        const v = m[k];
        if (v == null || !maps[v]) continue;
        const key = String(v);
        if (pos[key]) continue;
        let nx = pos[u].x + dx, ny = pos[u].y + dy, tries = 0;
        while (taken(nx, ny) && tries < 12) { nx += dx; ny += dy; tries++; }
        pos[key] = { x: nx, y: ny };
        q.push(key);
      }
    }
    // 그래프에서 끊긴 구역(섬 등)은 아래 줄에 따로 놓는다
    let below = 0;
    Object.values(pos).forEach((p) => { below = Math.max(below, p.y); });
    below += 2;
    let cx0 = 0;
    Object.keys(maps).forEach((id) => {
      if (pos[id]) return;
      while (taken(cx0, below)) cx0++;
      pos[id] = { x: cx0, y: below };
      cx0++;
    });
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    Object.values(pos).forEach((p) => { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y); });
    Object.keys(pos).forEach((k) => { pos[k].x -= minx; pos[k].y -= miny; });
    this.pos = pos; this.posFor = S.area;
    this.W = maxx - minx + 1; this.H = maxy - miny + 1;
    return pos;
  },

  mount(host) {
    this.host = host;
    const pos = this.build();
    const cv = document.createElement('canvas');
    cv.className = 'world-cv';
    host.appendChild(cv);
    this.cv = cv;
    const info = el('<div class="wm-info" id="wmInfo">현재 위치 · ' + (MK.maps[S.area] ? MK.maps[S.area].name : '-') + ' · 초록 = 지금, 노랑 = 퀘스트 목표</div>');
    host.appendChild(info);
    this.resize();
    cv.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY, px: this.pan.x, py: this.pan.y, moved: false };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      if (Math.hypot(dx, dy) > 4) this.drag.moved = true;
      this.pan.x = this.drag.px + dx; this.pan.y = this.drag.py + dy;
      this.clampPan();
      this.draw();
    });
    const end = (e) => {
      if (!this.drag) return;
      const moved = this.drag.moved;
      this.drag = null;
      if (!moved) this.tap(e.clientX, e.clientY);
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', () => { this.drag = null; });
    window.addEventListener('resize', () => { if (this.cv) { this.resize(); this.draw(); } });
    this.centerOn(S.area);
    this.draw();
  },

  resize() {
    const cv = this.cv;
    if (!cv) return;
    /* V1.2.3 — host(#pBody)의 clientWidth는 padding까지 포함하므로 안쪽 여백을 빼야
       지도가 창 밖으로 12px 삐져나와 가로 스크롤·잘림이 생기지 않는다. */
    const cs = getComputedStyle(this.host);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const w = Math.max(180, (this.host.clientWidth || 640) - padX);
    /* V1.2.5 — 가로 무대(414px) 기준 높이. 창(window)이 아니라 무대 높이에서 뽑는다 */
    const hostH = (this.host.clientHeight || 320) - ((parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0));
    const h = Math.max(150, Math.min(300, Math.round(hostH * 0.86)));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    this.dpr = dpr; this.vw = w; this.vh = h;
  },

  centerOn(id) {
    const pos = this.pos && this.pos[String(id)];
    if (!pos || !this.vw) return;
    this.pan.x = this.vw / 2 - (pos.x + 0.5) * this.cell[0];
    this.pan.y = this.vh / 2 - (pos.y + 0.5) * this.cell[1];
    this.clampPan();
  },

  clampPan() {
    const totalW = (this.W + 1) * this.cell[0], totalH = (this.H + 1) * this.cell[1];
    const maxX = 30, minX = Math.min(maxX, this.vw - totalW - 30);
    const maxY = 30, minY = Math.min(maxY, this.vh - totalH - 30);
    this.pan.x = Math.max(minX, Math.min(maxX, this.pan.x));
    this.pan.y = Math.max(minY, Math.min(maxY, this.pan.y));
  },

  nodeAt(cx, cy) {
    const r = this.cv.getBoundingClientRect();
    const x = cx - r.left - this.pan.x, y = cy - r.top - this.pan.y;
    const gx = Math.floor(x / this.cell[0]), gy = Math.floor(y / this.cell[1]);
    let found = null;
    Object.keys(this.pos).forEach((id) => { if (this.pos[id].x === gx && this.pos[id].y === gy) found = id; });
    return found;
  },

  tap(cx, cy) {
    const id = this.nodeAt(cx, cy);
    const info = $('#wmInfo');
    if (!id || !info) return;
    const m = MK.maps[id];
    const path = QS.route(Number(id));
    const nxt = path.length > 1 ? MK.maps[path[1]] : null;
    info.textContent = m.name + ' · ' + (Number(id) === S.area ? '현재 위치' : (path.length ? '여기까지 ' + (path.length - 1) + '구역' + (nxt ? ' · 다음 ' + nxt.name : '') : '길이 막혀 있다'));
    Audio2.sfx('select');
    this.selId = Number(id);
    this.draw();
  },

  draw() {
    const cv = this.cv, c = cv && cv.getContext('2d');
    if (!c) return;
    const [cw, ch] = this.cell;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#07111e'; c.fillRect(0, 0, this.vw, this.vh);
    // 배경 격자
    c.strokeStyle = 'rgba(70,110,150,.13)'; c.lineWidth = 1;
    for (let x = 0; x < this.vw; x += cw) { c.beginPath(); c.moveTo(x + .5, 0); c.lineTo(x + .5, this.vh); c.stroke(); }
    for (let y = 0; y < this.vh; y += ch) { c.beginPath(); c.moveTo(0, y + .5); c.lineTo(this.vw, y + .5); c.stroke(); }
    const q = S.track != null ? QS.get(S.track) : null;
    const path = q ? QS.route(q.restored) : [];
    const px = (id) => this.pan.x + (this.pos[id].x + 0.5) * cw;
    const py = (id) => this.pan.y + (this.pos[id].y + 0.5) * ch;
    // 연결선
    c.strokeStyle = 'rgba(120,170,220,.55)'; c.lineWidth = 2;
    Object.keys(this.pos).forEach((id) => {
      const m = MK.maps[id];
      if (!m) return;
      [['e', m.e], ['s', m.s]].forEach(([, v]) => {
        if (v == null || !this.pos[String(v)] || !MK.maps[v]) return;
        c.beginPath(); c.moveTo(px(id), py(id)); c.lineTo(px(String(v)), py(String(v))); c.stroke();
      });
    });
    // 구역 칸
    Object.keys(this.pos).forEach((id) => {
      const m = MK.maps[id];
      if (!m) return;
      const x = this.pan.x + this.pos[id].x * cw, y = this.pan.y + this.pos[id].y * ch;
      const cur = Number(id) === S.area;
      const isQ = q && Number(id) === q.restored;
      const onPath = path.indexOf(Number(id)) >= 0;
      const sel = this.selId === Number(id);
      const w = cw - 4, h = ch - 4;
      c.fillStyle = cur ? 'rgba(30,110,70,.95)' : isQ ? 'rgba(140,100,20,.9)' : onPath ? 'rgba(24,52,84,.92)' : 'rgba(14,30,48,.9)';
      c.fillRect(x + 2, y + 2, w, h);
      c.strokeStyle = cur ? '#6ff0a0' : isQ ? '#ffd23e' : onPath ? '#6ba6dd' : '#2c4a68';
      c.lineWidth = sel ? 2 : 1;
      c.strokeRect(x + 2.5, y + 2.5, w, h);
      c.fillStyle = cur ? '#eafff2' : '#cfe0f0';
      c.font = '10px Gul08, monospace';
      c.textAlign = 'center';
      const nm = m.name.length > 6 ? m.name.slice(0, 6) : m.name;
      c.fillText(nm, x + cw / 2, y + ch / 2 + 1);
      if (cur) {
        c.fillStyle = '#ffe27a';
        c.beginPath(); c.arc(x + cw - 9, y + 10, 3, 0, 6.3); c.fill();
      }
    });
    // 안내 점선 (현재 → 목표)
    if (path.length > 1) {
      c.strokeStyle = 'rgba(255,210,62,.85)'; c.lineWidth = 2; c.setLineDash([4, 3]);
      c.beginPath();
      path.forEach((id, i) => {
        if (!this.pos[String(id)]) return;
        if (i === 0) c.moveTo(px(String(id)), py(String(id)));
        else c.lineTo(px(String(id)), py(String(id)));
      });
      c.stroke(); c.setLineDash([]);
    }
  },
};

/* ---------------------------------------------------------- dialogue */
/* 원작 대화창: 아래 검은 창 + 흰 테두리 · 초상화는 화면 밖에서 밀려 들어와 하단에서 잘린다
   · 이름표는 초상화 반대편에 붙고, 좌상단 SKIP · 우상단 OK 원형 키. */
let DlgSkipShown = false;
const Dlg = {
  q: [], onEnd: null, onSkip: null, typing: false, full: '', idx: 0, side: '',
  open(lines, onEnd, onSkip) {
    this.q = lines.slice(); this.onEnd = onEnd || null; this.onSkip = onSkip || null;
    $('#npcTip').classList.add('hide');
    $('#dialog').classList.remove('hide');
    document.body.classList.add('talking');
    DlgSkipShown = true;
    this.next();
  },
  next() {
    if (this.typing) { this.finishTyping(); return; }
    if (!this.q.length) { this.close(); return; }
    /* .qst 대기(0x0f)만큼 다음 대사를 늦춰 띄운다 (연출 간격) */
    const head = this.q[0];
    if (head && head.pause && !head._p) {
      head._p = 1;
      clearTimeout(this._pt);
      this._pt = setTimeout(() => this.next(), Math.min(1000, head.pause));
      return;
    }
    const l = this.q.shift();
    const nameEl = $('#dlgName');
    nameEl.textContent = l.who || '';
    nameEl.classList.toggle('hide', !l.who);
    const side = l.side || (l.who === '루엔' ? 'left' : 'right');
    nameEl.style.left = side === 'right' ? '10px' : 'auto';
    nameEl.style.right = side === 'right' ? 'auto' : '10px';
    this.setPortrait(l.portrait, side);
    $('#dlgChoices').classList.add('hide');
    this.full = l.text;
    /* V1.6.0 — 선택지는 '타이핑이 끝났을 때'가 아니라 그 줄이 완성되면(탭으로 건너뛰어도) 뜬다 */
    this.curChoices = l.choices || null;
    this.typeText(l.text, null);
  },
  setPortrait(idx, side) {
    const box = $('#dlgPortrait'), cv = $('#dlgCanvas');
    if (idx == null || !AT.portrait[idx]) { box.classList.add('hide'); return; }
    const rec = AT.portrait[idx];
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.imageSmoothingEnabled = false;
    const sc = Math.min((cv.width - 4) / rec.w, (cv.height - 2) / rec.h);
    const w = Math.round(rec.w * sc), h = Math.round(rec.h * sc);
    g.drawImage(IMG.art, rec.rect[0], rec.rect[1], rec.rect[2], rec.rect[3],
      Math.round((cv.width - w) / 2), cv.height - h, w, h);
    box.classList.remove('hide');
    box.classList.toggle('left', side === 'left');
    this.side = side;
    box.classList.add('enter');
    void box.offsetWidth;
    box.classList.remove('enter');
  },
  typeText(txt, cb) {
    const box = $('#dlgText');
    box.textContent = '';
    this.typing = true;
    $('#dlgMore').style.visibility = 'hidden';
    let i = 0;
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      i += 1;
      box.textContent = txt.slice(0, i);
      if (i >= txt.length) { this.finishTyping(); cb && cb(); }
    }, 22);
  },
  finishTyping() {
    clearInterval(this.timer);
    this.typing = false;
    $('#dlgText').textContent = this.full;
    $('#dlgMore').style.visibility = '';
    if (this.curChoices) { const c = this.curChoices; this.curChoices = null; this.choices(c); }
  },
  choices(list) {
    const box = $('#dlgChoices');
    box.innerHTML = '';
    box.classList.remove('hide');
    list.forEach((c) => {
      const b = el('<button>' + c.label + '</button>');
      b.onclick = (e) => { e.stopPropagation(); box.classList.add('hide'); Audio2.sfx('select'); c.act(); };
      box.appendChild(b);
    });
  },
  _hide() {
    clearInterval(this.timer);
    this.typing = false;
    this.curChoices = null;
    $('#dialog').classList.add('hide');
    document.body.classList.remove('talking');
    $('#dlgPortrait').classList.add('hide');
    const cb = $('#dlgChoices'); if (cb) { cb.innerHTML = ''; cb.classList.add('hide'); }
    this.side = '';
  },
  close() {
    this._hide();
    const cb = this.onEnd; this.onEnd = null; this.onSkip = null;
    this.q = [];
    if (cb) cb();
  },
  /* SKIP — 대기 중인 대사는 버리고, 이 연출 전체를 건너뛸 때의 콜백(onSkip)이 있으면 그것을 부른다 */
  skip() {
    if (!this.onSkip) { this.close(); return; }
    const f = this.onSkip;
    this.onSkip = null; this.onEnd = null; this.q = [];
    this._hide();
    f();
  },
  /* 남아 있는 대화 예약을 전부 버린다 (새 게임 시작 등 흐름을 갈아엎을 때) */
  reset() {
    this.onEnd = null; this.onSkip = null; this.q = [];
    this._hide();
  },
};

function dlgNext() { Dlg.next(); }

/* ---------------------------------------------------------- battle */
/* ---------------------------------------------------------- 원작 이펙트 재생 */
/* b_effect.ani 슬롯을 그대로 재생한다: 명중 별무리 · 화염 · 물보라 · 독 · 어둠 · 연기 */
const FX = {
  /* b_effect.ani 42슬롯에서 뽑은 실제 프레임을 재생한다 (MK.fx = 슬롯별 프레임 사각형 목록) */
  _start(x, y, kind, size) {
    const frames = FXF[kind] || FXF.hit || [];
    const scr = document.getElementById('battleScreen');
    if (!frames.length || !scr || !IMG.ui) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.className = 'fxcv';
    cv.style.left = (x - size / 2) + 'px';
    cv.style.top = (y - size / 2) + 'px';
    scr.appendChild(cv);
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    let i = 0;
    /* 원작 Object_procCURR 는 게임틱(20fps=50ms)마다 1프레임 진행한다 — 48ms → 50ms */
    const step = () => {
      const keyNow = frames[i % frames.length];
      const f = UAR[keyNow];
      g.clearRect(0, 0, size, size);
      if (f) {
        const of = FXO[keyNow];
        if (of) {
          /* V1.4.8 — 알파 여백을 잘라낸 프레임을 원작 공통 캔버스(W0×H0) 기준 위치에 같은 배율로 그린다 */
          const sc = Math.min(size / of[2], size / of[3]);
          g.drawImage(IMG.ui, f[0], f[1], f[2], f[3],
            (size - of[2] * sc) / 2 + of[0] * sc, (size - of[3] * sc) / 2 + of[1] * sc,
            f[2] * sc, f[3] * sc);
        } else {
          const sc = Math.min(size / f[2], size / f[3]);
          g.drawImage(IMG.ui, f[0], f[1], f[2], f[3],
            (size - f[2] * sc) / 2, (size - f[3] * sc) / 2, f[2] * sc, f[3] * sc);
        }
      }
      i += 1;
      if (i < frames.length) setTimeout(step, 50);
      else setTimeout(() => cv.remove(), 90);
    };
    step();
    return cv;
  },
  play(sel, kind, opt) {
    const host = document.querySelector(sel);
    const scr = document.getElementById('battleScreen');
    if (!host || !scr) return;
    const r = host.getBoundingClientRect(), pr = scr.getBoundingClientRect();
    this._start(r.left - pr.left + r.width / 2, r.top - pr.top + r.height * 0.42,
      kind, (opt && opt.size) || 130);
  },
  playAt(x, y, kind, size) { this._start(x, y, kind, size || 130); },
};

const Battle = {
  on: false, enemy: [], ally: [], lead: 0, sel: 0, turn: 0, busy: false,
  boss: null, island: null, auto: false, wheelOn: false,
  /* V1.1.1 턴제 — 원작 "SPD가 높은 몬스터가 공격권을 가진다"(msg.fxt 조작법):
     라운드마다 살아있는 아군·적을 SPD 순으로 줄 세우고(order), 차례가 온 아군만
     명령을 받는다. 아군 2~3마리를 모두 조작할 수 있게 된 핵심. */
  round: 0, order: [], ti: -1, guards: {},

  start(opts) {
    $('#dialog').classList.add('hide');
    $('#panel').classList.add('hide');
    $('#detail').classList.add('hide');
    this.on = true; this.busy = true; this.turn = 0; this.auto = false;
    this.enemy = opts.enemy;
    this.ally = S.party.slice(0, 3).map((m) => Object.assign({}, m, { max: maxHp(m) }));
    this.lead = 0; this.sel = 0; this.anim = { enemy: {}, ally: {} };
    this.round = 0; this.order = []; this.ti = -1; this.guards = {};
    this.ally.forEach((m) => { if (m.sp == null) m.sp = maxSp(m); m.st = {}; m.pz = null; if (!m.max) m.max = maxHp(m); });
    this.boss = opts.boss || null;
    this.guardian = opts.guardian || null;
    this.island = opts.island || null;
    switchScreen('battle');
    document.body.classList.add('battling');
    /* V1.4.7 — 이전 전투가 카메라 팬 도중 끝났어도 화면이 밀린 채로 시작하지 않게 초기화 */
    { const s0 = $('#battleScreen'); if (s0) { clearTimeout(this._panT); s0.style.transition = ''; s0.style.transform = ''; } }
    { const al = $('#acqLog'); if (al) al.innerHTML = ''; }   /* 필드에서 남은 획득 알림 정리 */
    Audio2.play(this.boss ? 'rank' : 'battle');   /* 원작 08_battle · 이벤트/보스 전투는 09_rank */
    /* 원작 Game_Ready_Battle_mPaint → EFC_mdaPlayEFFECT2(124) : 진행 중 소리를 끊고 전투 시작음 */
    Audio2.sfx2('bstart');
    Audio2.vibrate(40);
    this.drawBg();
    this.render(true);
    $('#btnAuto').classList.remove('on');
    this.entrySeq().then(() => {
      this.busy = false;
      document.querySelectorAll('.mon.enemy').forEach((n, i) => {
        n.classList.add('enter');
        setTimeout(() => n.classList.remove('enter'), 520 + i * 90);
      });
      this.log(opts.boss ? (opts.bossName || '수호자') + '가 길을 막아섰다!' : josa(monOf(this.enemy[0].no).name, '이') + ' 나타났다!');
      this.beginRound();
    });
  },

  /* 원작 전투 진입 연출 (P 17.5~20.0s 10fps 프레임 실측, 854×414)
     · t0.00~0.20 필드가 가운데로 오므라든다 (18.9~19.1s)
     · t0.14 흰 플래시 1프레임 (19.0s 화면 전체 흰색)
     · t0.25~0.45 검은 화면 위로 BATTLE(왼쪽)→ / MONSTER(오른쪽)← 두 조각이 밀려 들어와
                    한 로고로 겹친다 (19.2s: BATTLE 왼쪽 끝, MONSTER 오른쪽 끝 → 19.4s 완성)
     · t0.45~0.70 로고 + 우하단 주인공 초상 + LOADING … (19.3~19.7s)
     · t0.70~1.00 검은 배경이 걷히며 전투 화면(HP판·카드·배경)이 드러나고, 로고는 작아지며 사라진다
                    (19.8s: HUD만 보이고 배경은 아직 검정 + 로고 축소 / 19.9~20.0s 전투 화면)
     전체 1.0초 — 이전 구현은 1.74초였고 로고가 한 장으로 확대되기만 했다. */
  entrySeq() {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const entry = $('#bEntry');
    const src = $('#field');
    entry.classList.remove('hide', 'out', 'on', 'reveal', 'zz');
    /* 우하단 주인공 초상 — 필드 주인공의 정지 1프레임을 그대로 그린다 */
    const hc = $('#entryHero');
    if (hc && IMG.obj && AT && AT.hero) {
      const sl = AT.hero['0'] || AT.hero['2'] || AT.hero['1'];
      const r0 = sl && sl.f && sl.f[0];
      if (r0) {
        const g = hc.getContext('2d');
        g.clearRect(0, 0, hc.width, hc.height);
        g.imageSmoothingEnabled = false;
        const isrc = (sl.sheet === 'obj' && IMG.obj) ? IMG.obj : IMG.art;
        const s = Math.min((hc.width - 6) / r0[2], (hc.height - 4) / r0[3]);
        try {
          g.drawImage(isrc, r0[0], r0[1], r0[2], r0[3],
            (hc.width - r0[2] * s) / 2, hc.height - r0[3] * s, r0[2] * s, r0[3] * s);
        } catch (e) { /* 아틀라스 로드 전이면 빈 채로 둔다 */ }
      }
    }
    let snap = null;
    if (src && src.width) {
      snap = document.createElement('canvas');
      snap.className = 'entry-snap';
      const ratio = src.height / src.width;
      snap.width = 90; snap.height = Math.max(44, Math.round(90 * ratio));
      try { snap.getContext('2d').drawImage(src, 0, 0, snap.width, snap.height); } catch (e) { snap = null; }
      if (snap) entry.appendChild(snap);
    }
    const flash = $('#bFlash');
    return wait(40).then(() => {
      if (snap) { snap.style.transform = 'translate(-50%,-50%) scale(.34)'; snap.style.opacity = '.18'; }
      return wait(170);
    }).then(() => {
      if (flash) { flash.style.transition = 'opacity .05s'; flash.style.opacity = '.95'; }
      return wait(75);
    }).then(() => {
      if (flash) { flash.style.transition = 'opacity .12s'; flash.style.opacity = '0'; }
      return wait(50);
    }).then(() => {
      if (snap) snap.remove();
      entry.classList.add('on');            /* 로고 두 조각이 좌우에서 밀려 들어온다 */
      return wait(380);
    }).then(() => {
      entry.classList.add('reveal');        /* 검은 배경이 걷히며 전투 화면이 드러난다 */
      entry.classList.add('zz');            /* 로고는 작아지며 사라진다 */
      return wait(230);
    }).then(() => {
      entry.classList.add('hide');
      entry.classList.remove('on', 'reveal', 'zz');
    });
  },

  /* V1.4.7 — 타격 순간의 카메라 이동.
     원작은 화면을 흔드는 게 아니라 `Battle_Attack_mRun`/`Battle_Skill_mRun`이 매 프레임
     `Battle_mapCAMERA((공격자x+대상x)/2, 대상y, 0)`를 호출해 **카메라가 두 몬스터의 중간으로 간다.**
     영상 P 46.0~46.6s 실측: HUD까지 화면 전체가 아래로 5px(x 0), 46.33~46.47s에는 9px 이동 후 복귀.
     (이전 구현은 좌우 ±7px 무작위 흔들림 .28s 였다 — 원작과 다름) */
  camPan(aSel, bSel, ms) {
    const scr = $('#battleScreen');
    const a = document.querySelector(aSel), b = document.querySelector(bSel);
    if (!scr || !a || !b) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), rs = scr.getBoundingClientRect();
    const mx = ((ra.left + ra.width / 2) + (rb.left + rb.width / 2)) / 2;
    const my = ((ra.top + ra.height / 2) + (rb.top + rb.height / 2)) / 2;
    const dx = clamp((mx - (rs.left + rs.width / 2)) * 0.35, -7, 7);
    const dy = clamp((my - (rs.top + rs.height / 2)) * 0.35, -7, 7);
    scr.style.transition = 'transform .18s ease-out';
    scr.style.transform = 'translate(' + (-dx).toFixed(1) + 'px,' + (-dy).toFixed(1) + 'px)';
    clearTimeout(this._panT);
    this._panT = setTimeout(() => {
      const s2 = $('#battleScreen');
      if (!s2) return;
      s2.style.transition = 'transform .22s ease-out';
      s2.style.transform = '';
    }, ms || 560);
  },

  /* 전투 배경 = APK 원작 배틀맵(mapN_a/b/c 레이어 조립) — 지역 성격별로 고른다 */
  bgKind() {
    const a = MK.maps[S.area] || {};
    const t = a.t;
    if (t === 2) return 'temple';        // 신전
    if (t === 4) return 'cave';          // 던전
    if (t === 1) return 'desert';        // 사막
    if (t === 3) return 'air';           // 해변(하늘 배경)
    return 'field';                      // 숲·습지·비공정
  },
  /* V1.2.5 — 전투 배경.
     원작 APK 배틀맵(mapN_a/b/c)을 .ani 조립 규칙대로 다시 합성해 만든
     assets/bg/bx_*.webp (404×196 = 원작 화면비 2.06) 를 쓴다.
     · 위쪽에 빈 하늘 띠를 덧대지 않는다 (V1.2.4 의 '나무 잘림' 원인)
     · 장면을 화면에 꽉 채우고(cover) 아래변을 화면 아래에 맞춘다 → 넘치는 위쪽만 잘린다
     · 픽셀 확대는 nearest(픽셀아트) */
  drawBg() {
    const cv = $('#battleBg');
    if (!cv) return;
    const scr = $('#battleScreen');
    const vw = Math.round((scr && scr.clientWidth) || Stage.W);
    const vh = Math.round((scr && scr.clientHeight) || Stage.H);
    if (cv.width !== vw || cv.height !== vh) { cv.width = vw; cv.height = vh; }
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#05080e'; c.fillRect(0, 0, vw, vh);
    const kind = this.bgKind();
    const im = IMG.bx && IMG.bx[kind];
    if (im && im.width && im.height) {
      /* 원작 캡처처럼 배경을 조금 더 당겨 보여 준다(1.22배) — 가운데 빛과 길이 커진다 */
      const s = Math.max(vw / im.width, vh / im.height) * (this.BG_ZOOM || 1.22);
      const dw = Math.round(im.width * s), dh = Math.round(im.height * s);
      const dx = Math.round((vw - dw) / 2), dy = Math.round(vh - dh);
      c.drawImage(im, dx, dy, dw, dh);
    } else if (IMG.bt && IMG.bt[kind]) {
      /* 예비: 새 배경을 못 읽었을 때 옛 합성본이라도 채운다 */
      const im2 = IMG.bt[kind];
      const s = Math.max(vw / im2.width, vh / im2.height);
      const dw = Math.round(im2.width * s), dh = Math.round(im2.height * s);
      c.drawImage(im2, Math.round((vw - dw) / 2), Math.round(vh - dh), dw, dh);
    }
    /* 무대 아래쪽 = 지면선 — 몬스터가 이 선 위에 선다 */
    const stage = document.querySelector('.b-stage');
    let groundY = vh * 0.74;
    if (stage && scr) {
      const sr = scr.getBoundingClientRect(), tr = stage.getBoundingClientRect();
      groundY = Math.min(vh, tr.bottom - sr.top);
    }
    this._groundY = Math.round(groundY);
    this._band = { top: 0, bottom: this._groundY };
  },

  /* 원작 진영 배치 (V1.2.5 — 원작 배틀 캡처 IMG_9910 기준)
     · 적은 왼쪽 한 줄(세로 열), 아군은 오른쪽 한 줄(세로 열)로 계단식으로 선다
     · x = 화면 가로 %, y = 무대 위 발 위치(0=무대 위쪽, 1=무대 아래쪽)
     · 뒤에 선 몬스터일수록 조금 작게(s) 그려 원근을 준다 */
  FORM: {
    enemy: {
      1: [{ x: 29, y: 0.78, s: 1 }],
      2: [{ x: 29, y: 0.58, s: .92 }, { x: 29, y: 0.86, s: 1 }],
      3: [{ x: 29, y: 0.42, s: .84 }, { x: 29, y: 0.68, s: .92 }, { x: 29, y: 0.94, s: 1 }],
    },
    ally: {
      1: [{ x: 69, y: 0.76, s: 1 }],
      2: [{ x: 69, y: 0.54, s: .92 }, { x: 69, y: 0.82, s: 1 }],
      3: [{ x: 69, y: 0.38, s: .84 }, { x: 69, y: 0.64, s: .92 }, { x: 69, y: 0.90, s: 1 }],
    },
  },

  /* 무대 크기에 맞춰 몬스터 크기·위치를 다시 잡는다.
     원작 캡처처럼 몬스터는 화면 높이의 1/5 안팎, 세로 열로 계단식 배치. */
  layout() {
    const stage = document.querySelector('.b-stage');
    const sh = stage ? Math.max(120, stage.clientHeight) : 288;
    const sw = stage ? Math.max(200, stage.clientWidth) : 854;
    const base = Math.round(clamp(Math.min(sh * 0.235, sw * 0.088), 46, 96));
    const put = (sel, arr) => {
      document.querySelectorAll(sel).forEach((n, i) => {
        const f = (arr[Math.min(i, arr.length - 1)] || arr[0]);
        const px = Math.round(base * (f.s || 1));
        const cv = n.querySelector('canvas');
        if (cv) { cv.style.width = px + 'px'; cv.style.height = px + 'px'; }
        n.style.width = px + 'px';
        n.style.height = Math.round(px * 1.02) + 'px';
        n.style.left = f.x + '%';
        n.style.bottom = Math.round((1 - (f.y == null ? 0.8 : f.y)) * sh) + 'px';
        n.style.marginLeft = (-px / 2) + 'px';
        n.dataset.scale = f.s;
      });
    };
    put('.b-enemies .mon.enemy', this.FORM.enemy[Math.min(this.enemy.length, 3)] || this.FORM.enemy[1]);
    put('.b-allies .mon.ally', this.FORM.ally[Math.min(this.ally.length, 3)] || this.FORM.ally[1]);
  },

  render(full) {
    if (full) {
      const box = $('#enemies');
      box.innerHTML = '';
      this.enemy.forEach((m, i) => {
        const d = el('<div class="mon enemy" data-i="' + i + '"><div class="shadow"></div><canvas width="200" height="200"></canvas></div>');
        d.onclick = () => { if (this.busy || !this.on) return; this.sel = i; Audio2.sfx('select'); this.openWheel(); };
        box.appendChild(d);
      });
      const ab = $('#allies');
      ab.innerHTML = '';
      this.ally.forEach((m, i) => {
        ab.appendChild(el('<div class="mon ally" data-i="' + i + '"><div class="shadow"></div><span class="ko"></span><canvas width="160" height="160"></canvas></div>'));
      });
      const pb = $('#partyBar');
      pb.innerHTML = '';
      this.ally.forEach((m, i) => {
        const mon = monOf(m.no);
        const card = el('<div class="pc" data-i="' + i + '"><div class="face"><canvas width="76" height="76"></canvas></div>' +
          '<i class="attr"></i><div class="stbadges"></div><div class="lines">' +
          '<div class="gl"><b>HP</b><em class="hpv"></em></div><div class="gb"><i class="hpb"></i></div>' +
          '<div class="gl spb"><b>SP</b><em>' + ((m.sp == null ? maxSp(m) : m.sp) + '/' + maxSp(m)) + '</em></div><div class="gb spb"><i style="width:' + Math.round(((m.sp == null ? maxSp(m) : m.sp) / maxSp(m)) * 100) + '%"></i></div></div>' +
          '<div class="exp"><i></i></div></div>');
        card.onclick = () => { if (this.on && !this.busy && i !== this.lead) this.switchTo(i); };
        pb.appendChild(card);
        const at = card.querySelector('.attr');
        if (EL_ICON[mon.element]) at.style.backgroundImage = 'url(' + EL_ICON[mon.element] + ')';
        /* 원작 캡처처럼 카드 썸네일 뒤를 몬스터 속성색으로 물들인다 */
        const faceEl = card.querySelector('.face');
        const TINT = { water: '#123a63', fire: '#5a1a10', wind: '#1b4a2c', dark: '#2a1b3a', light: '#4a3a14', earth: '#3a2c16' };
        faceEl.style.background = 'linear-gradient(' + (TINT[mon.element] || '#12202e') + ',#0a1420)';
        const cv = card.querySelector('.face canvas'), g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        const rec = sprFront(m.no);
        if (rec && IMG.mon) {
          const sl = rec.slots[rec.pose - 1] || rec.slots[0];
          if (sl && sl.f.length) {
            const fr = sl.f[0];
            const sc = Math.min(cv.width / fr[2], cv.height / fr[3]);
            g.drawImage(IMG.mon, fr[0], fr[1], fr[2], fr[3],
              (cv.width - fr[2] * sc) / 2, cv.height - fr[3] * sc, fr[2] * sc, fr[3] * sc);
          }
        }
      });
    }

    // 상단 적 HP/SP 판 — 판을 새로 만들지 않고 값만 갱신해야 게이지가 부드럽게 줄어든다
    const g = $('#enemyHud');
    if (g.children.length !== this.enemy.length) {
      g.innerHTML = '';
      this.enemy.forEach((m, i) => {
        const mon = monOf(m.no);
        const p = el('<div class="ep" data-i="' + i + '">' +
          '<i class="attr"></i><div class="stbadges"></div><div class="lines">' +
          '<div class="gl"><b>HP</b><em class="hpv"></em></div>' +
          '<div class="gb"><i class="hpb" style="width:0%"></i></div>' +
          '<div class="gl spb"><b>SP</b><em></em></div><div class="gb spb"><i style="width:0%"></i></div>' +
          '</div></div>');
        p.onclick = () => { if (this.busy || !this.on || m.hp <= 0) return; this.sel = i; Audio2.sfx('select'); this.openWheel(); };
        const at = p.querySelector('.attr');
        if (EL_ICON[mon.element]) at.style.backgroundImage = 'url(' + EL_ICON[mon.element] + ')';
        g.appendChild(p);
      });
    }
    this.enemy.forEach((m, i) => {
      const p = g.children[i];
      if (!p) return;
      const mx = maxHp(m);
      const spv = m.sp == null ? maxSp(m) : m.sp;
      p.classList.toggle('dead', m.hp <= 0);
      const hv = p.querySelector('.hpv'); if (hv) hv.textContent = Math.max(0, m.hp);
      const hb = p.querySelector('.hpb'); if (hb) hb.style.width = Math.max(0, Math.round(m.hp / mx * 100)) + '%';
      const spe = p.querySelector('.gl.spb em'); if (spe) spe.textContent = spv + '/' + maxSp(m);
      const spb2 = p.querySelector('.gb.spb i'); if (spb2) spb2.style.width = Math.round(spv / maxSp(m) * 100) + '%';
      const sb = p.querySelector('.stbadges');
      if (sb) sb.innerHTML = Object.keys(STATUS).filter((k) => m.st && m.st[k] > 0).map((k) => '<i>' + STATUS[k].kr + '</i>').join('');
    });

    // 하단 아군 카드 갱신
    this.ally.forEach((m, i) => {
      const card = document.querySelector('.pc[data-i="' + i + '"]');
      if (!card) return;
      card.querySelector('.hpv').textContent = Math.max(0, m.hp);
      card.querySelector('.hpb').style.width = Math.max(0, Math.round(m.hp / m.max * 100)) + '%';
      const real = S.party[i] && S.party[i].no === m.no ? S.party[i] : S.party.find((p) => p.no === m.no);
      const need = expNeed(m.lv || 1);
      const pc = real ? Math.min(99, Math.round((real.exp || 0) / need * 100)) : 0;
      const ex = card.querySelector('.exp i');
      if (ex) ex.style.width = pc + '%';
      card.classList.toggle('dead', m.hp <= 0);
      card.classList.toggle('lead', i === this.lead);
      const sb = card.querySelector('.stbadges');
      if (sb) sb.innerHTML = Object.keys(STATUS).filter((k) => m.st && m.st[k] > 0).map((k) => '<i>' + STATUS[k].kr + '</i>').join('');
      const spe = card.querySelector('.gl.spb em');
      const spv = m.sp == null ? maxSp(m) : m.sp;
      if (spe) spe.textContent = spv + '/' + maxSp(m);
      const spbar = card.querySelector('.gb.spb i');
      if (spbar) spbar.style.width = Math.round(spv / maxSp(m) * 100) + '%';
      const node = document.querySelector('.mon.ally[data-i="' + i + '"]');
      if (node) node.classList.toggle('dead', m.hp <= 0);
    });
    this.layout();
    const tgt = this.enemy[this.sel];
    const tn = $('#targetName');
    if (tgt && tgt.hp > 0) {
      const tm2 = monOf(tgt.no);
      tn.innerHTML = '';
      const eb = document.createElement('i');
      eb.className = 'elbig';
      const r2 = UAR['el_b_' + tm2.element];
      if (r2) eb.style.cssText = spCss('el_b_' + tm2.element);
      tn.appendChild(eb);
      tn.appendChild(document.createTextNode('Lv.' + tgt.lv + ' ' + monFullName(tgt)));
      /* ⑤·⑪ 원작 `Battle_Target_mPaint` 0x6b941 — 특수변형(+0x2a==3, 각성) 이면 이름이 노랑 */
      tn.style.color = tgt.sv ? '#ffff00' : '';
      tn.classList.remove('hide');
    }
    else tn.classList.add('hide');
  },

  /* 전투 스프라이트 (V1.2.6) — 원작 배틀 캡처(IMG_9910)처럼 적과 아군이 서로를 마주 본다.
     APK m_f_* 슬롯2(옆모습)는 전 종이 왼쪽을 향해 그려져 있다(132종 렌더 확인).
       · 아군(오른쪽 진영) = 슬롯2 그대로 → 왼쪽(적 쪽)을 바라본다
       · 적(왼쪽 진영)    = 슬롯2 좌우 반전 → 오른쪽(아군 쪽)을 바라본다
     슬롯2가 없는 종만 정면 슬롯으로 대체한다.
     (V1.2.4~5 처럼 정면 슬롯0을 쓰면 13종은 반쪽 몸통 이음새가 보이고, 무엇보다
      양쪽이 카메라만 바라봐 사용자가 지적한 '서로 마주보기'가 되지 않는다.) */
  drawBattle(g, no, kind, fi, size, ally) {
    if (!IMG.mon) return;
    const rec = sprFront(no);
    /* rec.bat = 전투에 쓸 슬롯 번호(기본 2=옆모습). 옆모습이 두 동강으로 저장된
       23(이그니스)·51(만드라고라)은 0(정면)으로 지정해 잘린 그림이 나오지 않게 한다. */
    const bi = (rec && rec.bat != null) ? rec.bat : 2;
    const side = rec && rec.slots && rec.slots[bi];
    const sl = (side && side.f && side.f.length) ? side
      : (rec && (rec.slots[rec.pose - 1] || rec.slots[0]));
    if (!sl || !sl.f.length) { drawNoArt(g, size, 0, 0, size, size); return; }
    const r = sl.f[fi % sl.f.length];
    const sc = Math.min((size - 6) / r[2], (size - 6) / r[3]);
    const w = r[2] * sc, h = r[3] * sc;
    /* 공격 순간 상대 쪽으로 몸을 날린다: 적 → 오른쪽(+), 아군 → 왼쪽(-) */
    const lunge = kind === 'atk' ? (ally ? -1 : 1) * size * 0.11 : 0;
    const x = (size - w) / 2 + lunge, dy = size - h - 3;
    if (ally) {
      g.drawImage(IMG.mon, r[0], r[1], r[2], r[3], x, dy, w, h);
    } else {
      /* 적은 좌우 반전해 아군 쪽(오른쪽)을 바라보게 한다 */
      g.save();
      g.translate(size, 0);
      g.scale(-1, 1);
      g.drawImage(IMG.mon, r[0], r[1], r[2], r[3], size - x - w, dy, w, h);
      g.restore();
    }
  },

  /* 전투 스프라이트: 원작 m_f 슬롯0(정면) 프레임을 그대로 재생한다.
     원작 전투 화면(APK 10_battle3)도 적·아군 모두 정면 모습이다.
     m_b_* 는 누운 자세로 저장돼 있어 전투에 쓰면 옆으로 쓰러진 것처럼 보인다. */
  drawBat(g, no, kind, fi, size, back = false, smooth = false) {
    if (!IMG.mon) return;
    /* V1.3.3 — 창(도감 상세 애니메이션)은 항상 정면(슬롯0)을 보여 준다.
       (배틀 연출은 drawBattle 이 슬롯2 옆모습을 쓴다) */
    try { g.imageSmoothingEnabled = !!smooth; g.imageSmoothingQuality = 'high'; } catch (e) { }
    const front = sprFront(no);
    const sl = (front && (front.slots[0] || front.slots.find(Boolean))) || null;
    const fl = (sl && sl.f) || null;
    if (fl && fl.length) {
      const r = fl[fi % fl.length];
      const sc = Math.min((size - 8) / r[2], (size - 8) / r[3]);
      const w = r[2] * sc, h = r[3] * sc;
      /* 원작 정면 스프라이트에는 공격 모션이 없어, 공격 순간에는 상대 쪽으로 몸을 날린다 */
      const lunge = kind === 'atk' ? (back ? -1 : 1) * size * 0.07 : 0;
      const jog = kind === 'atk' ? -size * 0.02 : 0;
      g.drawImage(IMG.mon, r[0], r[1], r[2], r[3], (size - w) / 2 + lunge, size - h - 6 + jog, w, h);
      return;
    }
    /* 그림이 없는 몬스터 — 다른 몬스터 그림을 대신 그리지 않는다 */
    drawNoArt(g, size, 0, 0, size, size);
  },

  /* 도감 상세의 애니메이션 미리보기 — 원작 정면(또는 뒷면) 대기 프레임을 그린다 */
  drawIn(g, no, back, slot, fi, size) {
    /* V1.3.4 — 미리보기는 크게 확대되므로 원작 창처럼 부드럽게 그린다 */
    this.drawBat(g, no, 'idle', fi, size, !!back, true);
  },

  drawGrave(g, fi, size) {
    const gr = AT.grave;
    if (!gr || !IMG.mon) return;
    const r = gr.frames[fi % gr.frames.length];
    /* 묘비는 몬스터보다 작게 (원작에서도 무덤 표식은 절반 남짓) */
    /* 원작처럼 기절한 자리에 십자가 묘비가 또렷하게 서도록 크게 (m_b_999_1.ani 원본) */
    const sc = Math.min((size * 0.92) / r[3], (size * 0.78) / r[2]);
    const w = r[2] * sc, h = r[3] * sc;
    g.drawImage(IMG.mon, r[0], r[1], r[2], r[3], (size - w) / 2, size - h - 4, w, h);
  },

  /* 한 마리의 연출 상태 (atk/hit) 를 ms 동안 재생 */
  setAct(side, idx, kind, ms) {
    this.anim = this.anim || { enemy: {}, ally: {} };
    (this.anim[side] = this.anim[side] || {})[idx] = { kind, t0: performance.now(), dur: ms };
  },
  actOf(side, idx, t) {
    const a = ((this.anim || {})[side] || {})[idx];
    if (!a) return null;
    if (t - a.t0 > a.dur) { delete this.anim[side][idx]; return null; }
    return a;
  },

  animLoop() {
    if (!this.on) { this._raf = null; return; }
    const t = performance.now();
    document.querySelectorAll('.mon.enemy canvas').forEach((cv, i) => {
      const m = this.enemy[i];
      if (!m) return;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      g.imageSmoothingEnabled = false;
      /* V1.4.8 — 포획된 몬스터는 원작 Object_objRemove 로 제거된다(무덤을 세우지 않는다) */
      if (m.caught || m.fled) return;
      if (m.hp <= 0) { this.drawGrave(g, Math.floor(t / 160) + i, cv.width); return; }
      const a = this.actOf('enemy', i, t);
      if (a && a.kind === 'atk') {
        const n = 8;
        const fi = Math.min(n - 1, Math.floor((t - a.t0) / Math.max(45, a.dur / n)));
        this.drawBattle(g, m.no, 'atk', fi, cv.width, false);
      } else if (a && a.kind === 'hit') {
        this.drawBattle(g, m.no, 'hit', 0, cv.width, false);
      } else {
        this.drawBattle(g, m.no, 'idle', Math.floor(t / 155 + i * 2), cv.width, false);
      }
    });
    document.querySelectorAll('.mon.ally canvas').forEach((cv, i) => {
      const m = this.ally[i];
      if (!m) return;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      g.imageSmoothingEnabled = false;
      if (m.hp <= 0) { this.drawGrave(g, Math.floor(t / 160) + i, cv.width); return; }
      const a = this.actOf('ally', i, t);
      if (a && a.kind === 'atk') {
        const n = 8;
        const fi = Math.min(n - 1, Math.floor((t - a.t0) / Math.max(45, a.dur / n)));
        this.drawBattle(g, m.no, 'atk', fi, cv.width, true);
      } else if (a && a.kind === 'hit') {
        this.drawBattle(g, m.no, 'hit', 0, cv.width, true);
      } else {
        this.drawBattle(g, m.no, 'idle', Math.floor(t / 155 + i), cv.width, true);
      }
    });
    this._raf = requestAnimationFrame(() => this.animLoop());
  },

  log(t) { const n = $('#battleLog'); if (!n) return; n.textContent = t; n.style.visibility = ''; },

  leadAlly() { return this.ally[this.lead]; },

  /* ================================================= 원작 배틀 조작계 (V1.1.1)
     근거 — APK `msg.fxt` 조작법: "칼 아이콘:물리 공격, 상성 무시 / 결계 아이콘:스킬 공격,
     상성 적용 / 방패 아이콘:방어력 증가 / 주머니 아이콘:아이템 사용 / 신발 아이콘:도망 /
     INFO:몬스터 정보 / AUTO:자동 전투 / CAPTURE:몬스터 포획",
     "전투중 공격권 결정 — 각 몬스터가 가진 SPD가 높은 몬스터가 공격권을 가진다",
     "액티브 스킬은 각 몬스터마다 한가지씩 존재".
     아이콘 = APK `b_icon.fbm` 15×15 원본(assets/ui/bt_sheet.png), 창 = 원작 남색 창 + 흰 테두리. */
  WD: 132, BTN: 44,

  /* ⑨ 원작 SPD `Ball_stdSPEED` 0x4281dc — 행동 순서는 +0x44(SPD) 내림차순(Battle_Basic_mRun) */
  spdOf(m) { return oStat(monOf(m.no), m.lv || 1, m.plus || 0, m.ab, m.sv, m).spd; },

  turnFlag(on, name) {
    const t = $('#turnFlag');
    if (!t) return;
    if (!on) { t.classList.add('hide'); return; }
    t.innerHTML = '<b>' + name + '</b> 명령';
    t.classList.remove('hide');
  },

  markTarget() {
    document.querySelectorAll('.mon.enemy').forEach((n) => n.classList.toggle('sel', +n.dataset.i === this.sel));
    document.querySelectorAll('.ep').forEach((n) => n.classList.toggle('sel', +n.dataset.i === this.sel));
    this.posCursor();
  },

  /* 원작 대상 커서(b_icon 타일13 다이아몬드)를 대상 머리 위에 띄운다 */
  posCursor() {
    const c = $('#tgtCursor');
    const host = c && c.parentElement;
    if (!c || !host) return;
    const node = document.querySelector('.mon.enemy[data-i="' + this.sel + '"]');
    if (!node || !this.on || this.wheelOn) { c.classList.add('hide'); return; }
    /* 커서는 무대(.b-stage) 안에 있으므로 무대 좌표로 계산한다 */
    const r = node.getBoundingClientRect(), pr = host.getBoundingClientRect();
    c.style.left = Math.round(r.left - pr.left + r.width * 0.5 - 17) + 'px';
    c.style.top = Math.max(0, Math.round(r.top - pr.top - 26)) + 'px';
    c.classList.remove('hide');
  },

  markLead() {
    document.querySelectorAll('.pc').forEach((n) => n.classList.toggle('acting', this.on && !this.busy && +n.dataset.i === this.lead));
    const bar = $('#partyBar');
    if (bar) bar.classList.toggle('turn', this.on && !this.busy);
  },

  /* 원작처럼 명령 크로스를 '대상 몬스터 위'에 겹쳐 띄운다 */
  /* 명령 크로스는 하단 조작 구역에 '고정'한다 (V1.2.2).
     예전에는 대상 몬스터 위로 따라다녀서 대상이 바뀔 때마다 UI가 튀고 몬스터를 가렸다. */
  posWheel() {
    const wheel = $('#cmdWheel');
    if (!wheel) return;
    const a = this.ally[this.lead];
    this.turnFlag(true, a ? monOf(a.no).name : '');
  },

  openWheel() {
    const wheel = $('#cmdWheel');
    if (!wheel || !this.on) return;
    let idx = this.sel;
    if (!this.enemy[idx] || this.enemy[idx].hp <= 0) idx = this.enemy.findIndex((m) => m.hp > 0);
    if (idx < 0) { wheel.classList.add('hide'); this.wheelOn = false; return; }
    this.sel = idx;
    $('#battleSub').classList.add('hide');
    this.wheelOn = true;
    wheel.classList.remove('hide');
    this.markTarget();
    this.posWheel();
    const a = this.ally[this.lead];
    this.turnFlag(true, a ? monOf(a.no).name : '');
    this.markLead();
  },

  closeCmd() {
    const cur = $('#tgtCursor'); if (cur) cur.classList.add('hide');
    $('#cmdWheel').classList.add('hide');
    $('#battleSub').classList.add('hide');
    $('#turnFlag').classList.add('hide');
    this.wheelOn = false;
    this.markLead();
  },

  act(kind) {
    if (this.busy || !this.on) return;
    const a = this.ally[this.lead];
    if (!a || a.hp <= 0) return this.nextActor();
    if (kind === 'fight') return this.attack(1, false);
    if (kind === 'power') return this.attack(1.55, false);
    if (kind === 'skill') return this.skillWin();
    if (kind === 'ball') return this.captureWin();
    if (kind === 'item') return this.itemWin();
    if (kind === 'def') return this.guardAct();
    if (kind === 'run') return this.flee();
    if (kind === 'info') return this.infoWin();
  },

  /* ---------- 원작 창(남색 + 흰 테두리) ---------- */
  win(head, label) {
    const box = $('#battleSub');
    box.classList.remove('hide');
    $('#cmdWheel').classList.add('hide');
    this.wheelOn = false;
    box.innerHTML = '';
    box.appendChild(el('<div class="sh"><b>' + head + '</b>' + (label ? '<span>' + label + '</span>' : '') + '</div>'));
    this.posCursor();
    return box;
  },
  row(box, main, sub) {
    const b = el('<button class="sitem">' + main + (sub ? '<small>' + sub + '</small>' : '') + '</button>');
    box.appendChild(b);
    return b;
  },
  desc(box, mark, txt, cls) {
    box.appendChild(el('<div class="sdesc ' + (cls || '') + '"><i>' + mark + '</i>' + txt + '</div>'));
  },

  /* ---------- 스킬 선택창 (원작: SKILL <이름> / ◆ <효과>) ---------- */
  skillWin() {
    const a = this.ally[this.lead], mon = monOf(a.no);
    const parts = (mon.skill || '').split('/');
    const nm = parts[0] || '몸통 박치기';
    const desc = parts[1] || '강한 일격을 날린다';
    const box = this.win('SKILL', nm);
    this.desc(box, '◆', desc);
    this.desc(box, '◇', 'SP ' + (a.sp === undefined ? maxSp(a) : a.sp) + ' / ' + maxSp(a) + ' · 상성 적용 · 1 소모', 'sp2');
    /* ⑭ 침묵 — 『사일런트/적 스킬 사용 불가』(item_mon) · 원작 active 슬롯 7 */
    const mute = hasSt(a, 'silence');
    if (mute) this.desc(box, '!', '침묵 상태라 스킬을 쓸 수 없다', 'warn');
    const use = this.row(box, '사용하기', 'OK');
    use.onclick = () => {
      if (mute) { UI.topToast('침묵 상태라 스킬을 쓸 수 없다'); return; }
      if ((a.sp === undefined ? maxSp(a) : a.sp) <= 0) { UI.topToast('SP가 부족합니다'); return; }
      box.classList.add('hide'); this.attack(1.55, true);
    };
    const back = this.row(box, '돌아가기', 'CLR');
    back.onclick = () => { box.classList.add('hide'); this.openWheel(); };
    box.appendChild(el('<div class="wshint">OK 사용 · CLR 취소</div>'));
  },

  /* ---------- 포획 (원작 CAPTURE 키) ---------- */
  captureWin() {
    /* V1.4.8 — 원작 `Battle_Capture_Item_mPaint` → `Field_Item_DrawList(4,…)` 은
       제목 "아이템" 인 원작 아이템 창에 몬스터볼만 보여 준다. 포획률 %/숫자는 어디에도 표시하지 않는다. */
    const box = this.win('아이템', '');
    let any = false;
    ownedItems('ball').forEach((it) => {
      const k = it.k;
      any = true;
      const b = this.row(box, it.name + ' ×' + S.items[k], itemEffectText(it));
      b.onclick = () => { box.classList.add('hide'); this.throwBall(k); };
    });
    if (!any) this.desc(box, '!', '몬스터볼이 없습니다', 'warn');
    const c = this.row(box, '돌아가기', 'CLR');
    c.onclick = () => { box.classList.add('hide'); this.openWheel(); };
  },

  /* ---------- 아이템 ---------- */
  itemWin() {
    const box = this.win('ITEM', '가방');
    let any = false;
    ownedItems('heal').forEach((it) => {
      const b = this.row(box, it.name + ' ×' + S.items[it.k], itemEffectText(it));
      b.onclick = () => { box.classList.add('hide'); this.useBattleItem(it.k); };
      any = true;
    });
    if (!any) this.desc(box, '!', '사용할 아이템이 없습니다', 'warn');
    const c = this.row(box, '돌아가기', 'CLR');
    c.onclick = () => { box.classList.add('hide'); this.openWheel(); };
  },

  /* ---------------------------------------------------------- 아이템 사용 (배틀)
     회복·치료·부활·강화 아이템을 아군 한 마리에게 쓴다. 대상은 살아있는 선두부터. */
  useBattleItem(k) {
    const it = ITEM[k]; if (!it) return;
    if (!S.items[k]) return UI.topToast('아이템이 없다');
    if (!this.ally.length) return this.openWheel();
    const box = this.bar('ITEM', it.name + ' ×' + S.items[k]);
    let targets = this.ally;
    if (it.cat === 'revive') targets = this.ally.filter((m) => m.hp <= 0);
    if (!targets.length) {
      this.desc(box, '!', it.cat === 'revive' ? '기절한 몬스터가 없습니다' : '사용할 몬스터가 없습니다', 'warn');
    } else {
      targets.forEach((m) => {
        const i = this.ally.indexOf(m);
        const row = this.row(box, monOf(m.no).name + '  HP ' + Math.max(0, m.hp) + '/' + m.max + ' · SP ' + (m.sp == null ? maxSp(m) : m.sp) + '/' + maxSp(m), itemEffectText(it));
        row.onclick = () => { box.classList.add('hide'); this.applyBattleItem(k, i); };
      });
    }
    const c = this.row(box, '돌아가기', 'CLR');
    c.onclick = () => { box.classList.add('hide'); this.itemWin(); };
  },

  applyBattleItem(k, i) {
    const it = ITEM[k]; if (!it) return;
    if (!S.items[k]) return UI.topToast('아이템이 없다');
    const m = this.ally[i];
    if (!m || !applyItemToMon(it, k, m, this)) { UI.topToast('지금은 효과가 없다'); this.itemWin(); return; }
    S.items[k] -= 1;
    Audio2.sfx('levelup');   /* Ball_stdUseEx → EFC_mdaPlayEFFECT(128) — 회복·아이템 사용음 */
    this.log(itemName(k) + ' 사용! ' + monOf(m.no).name + ' · ' + itemEffectText(it));
    this.render(false);
    this.finish(560);
  },

  /* ---------- 몬스터 정보 (원작 MON INFO) ---------- */
  infoWin() {
    const tgt = this.enemy[this.sel];
    if (!tgt) return this.openWheel();
    const mon = monOf(tgt.no), mx = maxHp(tgt);
    const box = this.win('MON INFO', 'Lv.' + tgt.lv + ' ' + mon.name);
    this.desc(box, '◆', mon.gradeKr + ' · ' + EL_KR[mon.element] + ' 속성');
    this.desc(box, '◇', 'HP ' + Math.max(0, tgt.hp) + ' / ' + mx + ' · 공격 ' + statOf(mon, 'atk', tgt.lv, tgt.plus, tgt.ab, tgt.sv, tgt) + ' · 방어 ' + statOf(mon, 'defense', tgt.lv, tgt.plus, tgt.ab, tgt.sv, tgt) + ' · 속도 ' + statOf(mon, 'spd', tgt.lv, tgt.plus, tgt.ab, tgt.sv, tgt), 'sp2');
    this.desc(box, '✦', (mon.skill || '').split('/')[0] || '없음', 'sk');
    box.appendChild(el('<div class="wshint">CLR 닫기</div>'));
  },

  /* ---------- 방패 = 방어력 증가(원작) ---------- */
  guardAct() {
    const a = this.ally[this.lead];
    this.guards[this.lead] = 1;
    this.closeCmd();
    this.log(josa(monOf(a.no).name, '이') + ' 방어태세를 갖췄다! 방어력 상승');
    Audio2.sfx('select');
    this.finish(300);
  },

  bar(title, label) {
    const box = $('#battleSub');
    box.classList.remove('hide');
    $('#cmdWheel').classList.add('hide');
    this.wheelOn = false;
    box.innerHTML = '';
    box.appendChild(el('<div class="sh"><b>' + title + '</b><span>' + (label || '') + '</span></div>'));
    return box;
  },

  usePotion() {
    const a = this.ally[this.lead];
    if (!S.items.potion) { UI.topToast('포션이 없다'); return this.openWheel(); }
    S.items.potion--;
    a.hp = Math.min(a.max, a.hp + 40);
    Audio2.sfx('levelup');   /* Ball_stdUseEx → EFC_mdaPlayEFFECT(128) — 회복·아이템 사용음 */
    this.popText('.mon.ally[data-i="' + this.lead + '"]', '+40', 'heal');
    this.log('포션을 사용했다. ' + monOf(a.no).name + '의 HP가 회복됐다!');
    this.render(false);
    this.finish(520);
  },

  /* 원작 하단 파티 상태창 — 다른 파티원을 누르면 그 몬스터로 교체 (턴 1회) */
  switchTo(i) {
    if (!this.on || this.busy || i === this.lead) return;
    const a = this.ally[this.lead], b = this.ally[i];
    if (!a || !b || b.hp <= 0 || a.hp <= 0) { UI.topToast('기절한 몬스터와는 바꿀 수 없다'); return; }
    this.busy = true; this.closeCmd();
    const nmA = monOf(a.no).name, nmB = monOf(b.no).name;
    this.ally[this.lead] = b; this.ally[i] = a;
    if (S.party[this.lead] && S.party[i]) { const t = S.party[this.lead]; S.party[this.lead] = S.party[i]; S.party[i] = t; }
    Audio2.sfx('select');
    this.log(nmA + ', 돌아와! 가라, ' + nmB + '!');
    this.render(true);
    this.finish(620);
  },

  /* ---------- 턴 진행 (SPD 순) ---------- */
  beginRound() {
    if (!this.on) return;
    this.round += 1;
    this.guards = {};
    /* 상태이상 — 턴 시작 시 독 피해, 지속 턴 감소 (⑭ V1.5.9: 원작 7종 — 독·석화·유혹·혼란·수면·스턴·침묵)
       독은 `Param_dmgPOISON` 0x4384c4 그대로: 표% × power × 중첩 /100, 값 3→2→1 또는 −3→−2 로 줄다 사라진다. */
    [['enemy', this.enemy], ['ally', this.ally]].forEach(([side, arr]) => {
      arr.forEach((m, i) => {
        if (!m || !m.st || m.hp <= 0) return;
        if (m.st.poison > 0) {
          let d = 0;
          if (m.pz) d = poisonTick(m);
          else { d = Math.max(1, Math.round(maxHp(m) * 0.08)); m.st.poison -= 1; }   /* 옛 세이브(pz 없음) 호환 */
          if (d > 0) {
            m.hp = Math.max(0, m.hp - d);
            this.popText('.mon.' + side + '[data-i="' + i + '"]', '-' + d, 'poison');
            FX.play('.mon.' + side + '[data-i="' + i + '"]', 'poison', { size: 100 });
            this.log(monOf(m.no).name + '은(는) 독으로 ' + d + ' 피해를 입었다!');
          }
        }
        ['sleep', 'stun', 'confuse', 'silence', 'charm', 'stone'].forEach((k) => { if (m.st[k] > 0) m.st[k] -= 1; });
      });
    });
    if (!this.enemy.some((m) => m.hp > 0)) return this.end(true);
    if (!this.ally.some((m) => m.hp > 0)) return this.end(false);
    const list = [];
    this.ally.forEach((m, i) => { if (m.hp > 0) list.push({ side: 'ally', i, spd: this.spdOf(m) }); });
    this.enemy.forEach((m, i) => { if (m.hp > 0) list.push({ side: 'enemy', i, spd: this.spdOf(m) }); });
    /* SPD 내림차순 — 같은 속도면 파티 순서(아군 1→2→3) 유지(안정 정렬) */
    list.sort((p, q) => q.spd - p.spd);
    this.order = list;
    this.ti = -1;
    this.nextActor();
  },

  nextActor() {
    if (!this.on) return;
    if (!this.enemy.some((m) => m.hp > 0)) return this.end(true);
    if (!this.ally.some((m) => m.hp > 0)) return this.end(false);
    for (;;) {
      this.ti += 1;
      if (this.ti >= this.order.length) { this.beginRound(); return; }
      const slot = this.order[this.ti];
      const m = (slot.side === 'ally' ? this.ally : this.enemy)[slot.i];
      if (!m || m.hp <= 0) continue;
      if (hasSt(m, 'sleep') || hasSt(m, 'stun')) {
        const why = hasSt(m, 'sleep') ? '잠들어 움직이지 못한다!' : '스턴 상태로 움직이지 못한다!';
        this.log(monOf(m.no).name + '은(는) ' + why);
        if (slot.side === 'enemy') { this.render(false); continue; }
        this.busy = true; this.closeCmd();
        setTimeout(() => { if (!this.on) return; this.busy = false; this.nextActor(); }, 560);
        return;
      }
      if (slot.side === 'ally') {
        this.lead = slot.i;
        this.busy = false;
        this.render(false);
        this.log(josa(monOf(m.no).name, '이') + ' 차례!');
        this.openWheel();
        if (this.auto) this.autoAct();
        return;
      }
      this.closeCmd();
      this.render(false);
      this.busy = true;
      this.enemyAct(slot.i);
      return;
    }
  },

  finish(ms) {
    this.busy = false;
    this.render(false);
    setTimeout(() => { if (this.on) this.nextActor(); }, ms == null ? 420 : ms);
  },

  autoAct() {
    if (!this.auto || !this.on) return;
    setTimeout(() => {
      if (!this.auto || !this.on || this.busy || !this.wheelOn) return;
      const a = this.ally[this.lead];
      if (!a || a.hp <= 0) return;
      if (S.items.potion && a.hp < a.max * 0.32 && Math.random() < 0.5) return this.usePotion();
      if (!hasSt(a, 'silence') && (a.sp || 0) > 0 && Math.random() < 0.4) return this.attack(1.55, true);
      this.attack(1, false);
    }, 700);
  },

  /* 적 1마리의 공격 (라운드 안에서 한 번)
     ⑭ 상태이상 — 유혹(템테이션: 적이 자기편 공격)·혼란(카오스)이면 공격 대상이 바뀐다. */
  enemyAct(ei) {
    const src = this.enemy[ei];
    if (!src || src.hp <= 0) return this.finish(0);
    const pool = [];
    if (hasSt(src, 'charm')) {
      this.enemy.forEach((m, i) => { if (i !== ei && m.hp > 0) pool.push(['enemy', i]); });
    } else if (hasSt(src, 'confuse')) {
      this.ally.forEach((m, i) => { if (m.hp > 0) pool.push(['ally', i]); });
      this.enemy.forEach((m, i) => { if (i !== ei && m.hp > 0) pool.push(['enemy', i]); });
    }
    if (!pool.length) this.ally.forEach((m, i) => { if (m.hp > 0) pool.push(['ally', i]); });
    if (!pool.length) return this.end(false);
    const pk = pick(pool);
    const tside = pk[0], ai = pk[1];
    const a = (tside === 'ally' ? this.ally : this.enemy)[ai];
    const tsel = '.mon.' + tside + '[data-i="' + ai + '"]';
    const tgtMon = monOf(src.no), tmon = monOf(a.no);
    const srcNode = document.querySelector('.mon.enemy[data-i="' + ei + '"]');
    const node = document.querySelector(tsel);
    const odd = tside === 'enemy';
    this.setAct('enemy', ei, 'atk', 560);
    /* V1.4.7 — 원작은 제자리 공격 모션(몬스터 자기 ani 3번 6프레임=300ms / 4번 16프레임=800ms)이고
       화면은 공격자·대상 중간으로 카메라가 이동한다. 38px 전진 러시(lungeB)는 제거. */
    if (srcNode) { srcNode.classList.add('atkIn'); setTimeout(() => srcNode.classList.remove('atkIn'), 400); }
    this.camPan('.mon.enemy[data-i="' + ei + '"]', tsel, 560);
    setTimeout(() => {
      if (!this.on) return;
      Audio2.sfx('hit');
      /* V1.5.1 — 명중은 레벨차만(원작 `Param_dmgIsRATE` 0x36e90). SPD 차이 보정은 원작에 없다 */
      if (Math.random() > hitRate(src.lv, a.lv)) {
        this.showMiss(tsel);
        this.log(tgtMon.name + '의 공격! 하지만 ' + tmon.name + '은(는) 피했다!');
        Audio2.sfx('flee');
        return this.finish(460);
      }
      this.setAct(tside, ai, 'hit', 320);
      /* V1.4.7 — 피격 리액션 = 원작 `Battle_Monster_procCurr` 상태 12: 공격자 반대쪽으로 8→6→4→2→0px
         (5프레임×50ms=250ms) 밀렸다 돌아온다. 흰 플래시·좌우 지터는 원작에 없다. */
      if (node) { node.classList.add(odd ? 'knockL' : 'knockR'); setTimeout(() => node.classList.remove(odd ? 'knockL' : 'knockR'), 260); }
      FX.play(tsel, 'hit', { size: 130 });   /* V1.5.2 — 적 일반 공격도 아군과 같은 물리 기본 이펙트(슬롯 0) */
      /* V1.5.1 — 적의 칼 공격은 원작 물리식(Param_dmg1BASIC). 속성 상성 배율은 물리에 없다.
         ⑭ 석화: 상대가 돌이면 피해 1 (`Param_dmg1BASIC` — defRec+0x84 가 0이 아니면 v27=1). */
      const atkPct = 100 + psum(src.no, ['atkM', 'atkH']);
      const defPct = 100 + psum(a.no, ['defM', 'defH', 'defS', 'defLow']);
      const cd = calcDamage(src, a, false, atkPct, defPct, false);
      let dmg = hasSt(a, 'stone') ? 1 : cd.dmg;
      if (!odd && this.guards[ai]) dmg = Math.round(dmg * 0.45);
      a.hp = Math.max(0, a.hp - dmg);
      this.popText(tsel, '-' + dmg, '');
      let extra = '';
      /* ⑭ 스킬 종류(kind) 기반 — `Param_dmg2SKILL` 0x38700. 반사 패시브·상성 부호는 applySkillStatus 안에서. */
      const st = skillStatus(tgtMon);
      if (st && a.hp > 0) {
        const ap = applySkillStatus(src, a, st.kind, dmg);
        if (ap) {
          FX.play((ap.real === src ? '.mon.enemy[data-i="' + ei + '"]' : tsel), STATUS[ap.k].fx, { size: 110 });
          extra = ' · ' + STATUS[ap.k].kr + (ap.reflected ? ' 반사!' : ' 상태!');
        }
      }
      if (/언더테이커/.test((tgtMon.skill || '')) && a.hp > 0 && Math.random() < 0.05) {
        a.hp = 0; extra = ' · 즉사!'; FX.play(tsel, 'dark', { size: 150 });
      }
      this.log(tgtMon.name + '의 공격! ' + tmon.name + '에게 ' + dmg + ' 피해' + (this.guards[ai] && !odd ? ' (방어)' : '') + extra);
      this.render(false);
      if (a.hp <= 0) this.log(josa(tmon.name, '이') + ' 쓰러졌다...');
      this.finish(460);
    }, 220);
  },

  /* 아군 공격 — 칼(물리)은 상성 무시, 결계(스킬)는 상성 적용 (원작 조작법) */
  attack(mult, isSkill, tgtIdx) {
    const a = this.ally[this.lead];
    if (!a || a.hp <= 0) return this.finish(0);
    let ti = (tgtIdx == null) ? this.sel : tgtIdx;
    let tgt = this.enemy[ti];
    if (!tgt || tgt.hp <= 0) { ti = this.enemy.findIndex((m) => m.hp > 0); tgt = this.enemy[ti]; }
    if (!tgt) return this.end(true);
    this.sel = ti;
    this.busy = true;
    this.closeCmd();
    const mon = monOf(a.no), tm = monOf(tgt.no);
    const mine = document.querySelector('.mon.ally[data-i="' + this.lead + '"]');
    const atkMs = 620;
    this.setAct('ally', this.lead, 'atk', atkMs);
    /* V1.4.7 — 원작 공격 모션은 제자리(자기 ani 3번 6프레임/4번 16프레임) + 카메라 이동.
       대상이 정해지기 전이라 여기서는 공격자만 제자리 모션, 대상 확정 뒤 camPan 을 건다. */
    if (mine) { mine.classList.add('atkIn'); setTimeout(() => mine.classList.remove('atkIn'), 400); }
    this.camPan('.mon.ally[data-i="' + this.lead + '"]', '.mon.enemy[data-i="' + ti + '"]', 620);
    const skillName = (mon.skill || '').split('/')[0] || '스킬';
    setTimeout(() => {
      if (!this.on) return;
      Audio2.sfx(isSkill ? 'skill' : 'hit');   /* 원작 Battle_dmg1SKILL/dmg2SKILL → EFC_mdaPlayEFFECT(138). 물리는 종별 공격음(근사치) */
      /* 명중 판정 — V1.5.1 원작 `Param_dmgIsRATE`(0x36e90): 레벨차 100/95/90/85%. SPD 회피 보정은 원작에 없다.
         빗나가면 원작 b_number 의 'M i S' 글리프를 띄운다. */
      if (Math.random() > hitRate(a.lv, tgt.lv)) {
        this.showMiss('.mon.enemy[data-i="' + ti + '"]');
        this.log(mon.name + '의 ' + (isSkill ? skillName : '공격') + '! 하지만 ' + tm.name + '에게 맞지 않았다!');
        Audio2.sfx('flee');
        return this.finish(520);
      }
      /* V1.5.1 — 원작 데미지식. 칼 = 물리(Param_dmg1BASIC, 상성·크리 없음),
         결계 = 마법(Param_dmg2BASIC, MATK/MDEF + 상성 ×1.4/×0.4 + 크리).
         atk% = 액티브·패시브 버프(기본 100), 속성 강화(S.boost)는 결계에만 %p 로 더한다. */
      const lowHp = a.hp / (a.max || maxHp(a)) <= 0.3;
      const atkPct = 100 + psum(a.no, ['atkM', 'atkH', 'atkStack']) + (lowHp ? psum(a.no, ['atkLow']) : 0)
        + (isSkill ? 5 * (S.boost[mon.element] || 0) : 0);
      const defPct = 100 + psum(tgt.no, ['defM', 'defH', 'defS']);
      const cd = calcDamage(a, tgt, !!isSkill, atkPct, defPct, lowHp);
      const em = cd.em;
      let dmg = cd.dmg;
      /* 크리 — 원작 Param_atk1/2CRITICAL 확률표 + 50% 증폭 */
      const crit = isSkill && Math.random() * 100 < cd.crit;
      if (crit) dmg += idiv(dmg * 50, 100);
      /* ⑭ 석화 — `Param_dmg1BASIC`(칼) · `Param_dmg2BASIC` kind 0 은 수비자 rec+0x84(석화 슬롯)가 0이 아니면 피해 1 */
      if (hasSt(tgt, 'stone') && (!isSkill || skillKindOf(mon.no) === 0)) dmg = 1;
      if (isSkill) { a.sp = Math.max(0, (a.sp === undefined ? maxSp(a) : a.sp) - 1); }
      const pNull = psum(tgt.no, ['nullM', 'nullH']);
      if (pNull && Math.random() < pNull / 300) {
        FX.play('.mon.enemy[data-i="' + ti + '"]', 'mute', { size: 120 });
        this.log(tm.name + '의 패시브 <' + (passivesOf(tgt.no).find((p) => p.eff.indexOf('null') === 0) || {}).name + '>! 공격이 통하지 않았다!');
        return this.finish(420);
      }
      tgt.hp = Math.max(0, tgt.hp - dmg);
      /* V1.4.7 — 타격 순간 이펙트: 원작 `Param_dmgBASIC` 0x38662/0x386d2 는 크리티컬이면
         `b_effect` 슬롯 1, 아니면 슬롯 0(별무리)을 대상 위치에 만든다. 속성 이펙트는 스킬에만. */
      const fxKey = isSkill ? this.elemFx(mon.element) : 'hit';
      FX.play('.mon.enemy[data-i="' + ti + '"]', crit ? 'crit' : fxKey, { size: crit ? 170 : 140 });
      this.setAct('enemy', ti, 'hit', 320);
      const node = document.querySelector('.mon.enemy[data-i="' + ti + '"]');
      if (node) { node.classList.add('knockL'); setTimeout(() => node.classList.remove('knockL'), 260); }
      this.popText('.mon.enemy[data-i="' + ti + '"]', String(dmg), crit ? 'crit' : '');
      const eff = em > 1 ? ' 효과가 굉장했다!' : em < 1 ? ' 효과가 별로였다...' : '';
      this.log(mon.name + '의 ' + (isSkill ? skillName : '공격') + '! ' + tm.name + '에게 ' + dmg + ' 피해' + eff);
      if (isSkill && tgt.hp > 0) {
        const st = skillStatus(mon);
        if (st) {
          const ap = applySkillStatus(a, tgt, st.kind, dmg);
          if (ap) {
            FX.play(ap.real === a ? '.mon.ally[data-i="' + this.lead + '"]' : '.mon.enemy[data-i="' + ti + '"]', STATUS[ap.k].fx, { size: 120 });
            this.log((ap.real === a ? mon.name : tm.name) + '은(는) ' + STATUS[ap.k].kr + (ap.reflected ? ' 상태가 반사되었다!' : ' 상태가 되었다!'));
          }
        }
        if (/블러드/.test(skillName)) {
          const h = Math.max(1, Math.round(dmg / 2));
          a.hp = Math.min(a.max, a.hp + h);
          this.popText('.mon.ally[data-i="' + this.lead + '"]', '+' + h, 'heal');
          this.log(mon.name + '은(는) 상대의 생기를 빨아들였다!');
        }
      }
      this.render(false);
      if (tgt.hp <= 0) { Audio2.sfx('flee'); this.log(josa(tm.name, '을') + ' 쓰러뜨렸다!'); }
      this.finish(560);
    }, 250);
  },

  /* V1.5.2 — 3회차 미확정 슬롯 매핑에서 바람만 `b_effect` 슬롯 23('burst')에 임의 배정돼 있었다.
     슬롯 23 은 빨간 공 → 대각선 칼자국 → 붉은 원호의 '베기' 계열이라 스킬 이팩트로 쓰면
     전투 중 칼을 베는 것처럼 보인다(실기기 제보). 132종 procCurr 해독 전까지 슬롯 23 은 쓰지 않고,
     바람은 확정된 기본 타격 이펙트(슬롯 0)로 돌린다. */
  elemFx(el) {
    return ({ fire: 'fire', water: 'water', wood: 'poison', wind: 'hit', light: 'spark', dark: 'dark' })[el] || 'hit';
  },

  /* V1.5.3 — 원작 `Battle_Capture_Action_IsCapture`(0x469fac) 1:1. 돌려주는 값은 **퍼센트 정수**이고,
     판정은 원작과 같이 `rand()%1000 < 확률×10` (captureSeq 에서 Math.floor(Math.random()*1000)).
     상한·하한 클램프는 원작에 없다 — 확률이 100% 를 넘으면 반드시 성공, 0 아래면 반드시 실패다.
       ch  = {90,80,50,30,7,5}[등급] − 30                        (커먼 60 … 갓 −25)
           + 보너스표[(티어−1)×6+등급]  (rand()%100 < 티어×10 일 때)  ParamData+0xb2
           + floor(std레벨/40)  + (행운번호 == 대상속성이면 2)        ParamData+8 · +0xac
           + HP 10% 구간당 3 (현재HP 90% 이하부터, 최대 +27)
           → 볼 배율(속성볼 ×1.5 · 고급 ×2.2 · 특급 ×2.8)  → 특수변형 ÷8  (모두 C 정수 나눗셈)
     상태이상(수면·마비 등)에 따른 보정은 원작에 없다(전체 확인). 레벨 자체도 직접 보정하지 않는다. */
  catchChance(tgt, ballKey) {
    const tm = monOf(tgt.no);
    const spec = BALL_SPEC[ballKey] || BALL_SPEC.normal;
    const idiv = (a, b) => Math.trunc(a / b);          /* __aeabi_idiv — 0 방향 절단 */
    const gi = Math.max(0, Math.min(5, GRADE_ORDER.indexOf(tm.grade)));
    let ch = CAP_GRADE[gi] - 30;
    /* 보너스 티어 — ParamData+0xb2 가 0 이면(새 게임값, Param_stdInit) 티어1·10% */
    const tier = 1;
    if (Math.floor(Math.random() * 100) < tier * 10) ch += CAP_BONUS[tier - 1][gi];
    ch += Math.floor(CAP_STD_LV / 40);
    if ((S.luck | 0) === ELCYCLE.indexOf(tm.element)) ch += 2;
    /* HP 보정 — 100×현재HP/최대HP 가 90 이하일 때 80·70…0 과 비교하며 3씩 (최대 9회 = +27) */
    const hpPct = idiv(100 * Math.max(0, tgt.hp), Math.max(1, maxHp(tgt)));
    if (hpPct <= 90) { let t = 80; do { ch += 3; t -= 10; } while (hpPct <= t); }
    if (spec.t === 5) {
      if (spec.attr !== 'all' && spec.attr === tm.element) ch = idiv(150 * ch, 100);
    } else if (spec.t === 7 && spec.sub === 6) ch = idiv(220 * ch, 100);
    else if (spec.t === 7 && spec.sub === 7) ch = idiv(280 * ch, 100);
    /* 특수변형(+0x2a == 3) ÷8 — 미니앱에는 이 필드가 없어 수호자(보스) 전투를 그 자리에 둔다(열린 항목) */
    if (this.boss) ch = idiv(ch, 8);
    return ch;
  },

  /* ================================================= 원작 포획 연출 (V1.4.8)
     근거 — libjccvt.so `Battle_Capture_Hide_init/mRun`(0x667c9/0x6c67d),
     `Battle_Capture_Action_init/mRun/mPaint`(0x69ecd/0x6c41d/0x6b2d9),
     `Battle_Hero_procNext`(0x3ec8d), `Battle_Capture_Action_IsCapture`(0x469fac),
     `Battle_Hero_resLOAD`(h_b_01), `b_effect.ani` 슬롯37/38, msg.fxt 11/12/10.
       · Capture_Hide(6틱=300ms): 다른 몬스터 +0x217=1 페이드아웃, 모두 바깥으로 5px×6틱(30px)
       · Capture_Action_init: 대상(left) · 주인공 h_b_01(right) 등장, 효과음 116(16_effe2)
       · 6틱(300ms) 뒤 주인공 투척 애니(h_b_01 슬롯1, 16프레임×50ms=800ms): 빨간 볼이 프레임6~12에
         날아가 13~14에 터진다 → 애니 종료 순간 `Battle_Hero_procNext` 가 IsCapture 로 판정(볼 1개 소모)
       · 성공: b_effect 37(31프레임) → 21틱(1.05s)째 큰 섬광과 함께 몬스터 제거·보관함 추가·저장·117(17_effe3)
               → 31틱(1.55s)째 `포획 성공` 창(확인)
       · 실패: b_effect 38(28프레임) → 21틱째 몬스터 숨김 → 27틱째 118(18_effe4) + 탈출 판정(탈출 아니면 재등장)
               → 28틱(1.4s)째 `포획 실패` 창(확인)
     원작에는 바닥에 떨어지는 볼·3회 흔들림·`…` 말풍선·`GET!` 문구·마법진이 없다. */
  throwBall(kind) {
    if (!S.items[kind]) { UI.topToast('볼이 없다'); return; }
    if (this.busy || !this.on) return;
    let tgt = this.enemy[this.sel];
    if (!tgt || tgt.hp <= 0) tgt = this.enemy.find((m) => m.hp > 0);
    if (!tgt) return;
    const ti = this.enemy.indexOf(tgt);
    this.sel = ti;
    this.busy = true;
    $('#battleSub').classList.add('hide');
    this.closeCmd();
    this.captureSeq(kind, ti);
  },

  /* 원작 탈출 확률 — Battle_Capture_Action_mRun 0x6c5d0:
     시도 카운터(+0x21a)를 1 늘린 뒤 (카운터 + 1 − {8,7,6,5,4,3}[등급]) × 30%, 89 초과면 100%.
     다만 같은 함수 0x6c5fe 에서 **ParamData+0x50 == 1 이면 탈출 판정을 통째로 건너뛴다** — 이 값은
     IsCapture 가 item type 7(그룹7 캐시아이템)을 던졌을 때 세우는 플래그다(0x6a1e2/0x6a1fa).
     즉 고급·특급몬스터볼로 실패하면 몬스터가 도망가지 않는다. 카운터 증가 자체는 그대로 일어난다. */
  catchEscapeChance(tgt, noEscape) {
    const gi = Math.max(0, GRADE_ORDER.indexOf(monOf(tgt.no).grade));
    const thr = [8, 7, 6, 5, 4, 3][gi] || 8;
    tgt.tries = (tgt.tries || 0) + 1;
    if (noEscape) return 0;
    let p = (tgt.tries + 1 - thr) * 30;
    if (p > 89) p = 100;
    return Math.max(0, Math.min(100, p));
  },

  capMsg(text, onOk) {
    const p = $('#popup');
    Pop.open('', '<div class="cap-res-txt">' + text + '</div>', () => {
      const w = p && p.querySelector('.pop-win'); if (w) w.classList.remove('capmsg');
      if (onOk) onOk();
    }, '확인');
    const w = p && p.querySelector('.pop-win');
    if (w) { w.classList.add('capmsg'); const t = $('#popTitle'); if (t) t.textContent = ''; }
  },

  capCleanup(hero, ball) {
    if (hero && hero.parentNode) hero.remove();
    if (ball && ball.parentNode) ball.remove();
    document.querySelectorAll('.cap-out-l,.cap-out-r,.cap-slide-l,.cap-target').forEach((n) => {
      n.classList.remove('cap-out-l', 'cap-out-r', 'cap-slide-l', 'cap-target');
    });
    const w = document.querySelector('#popup .pop-win'); if (w) w.classList.remove('capmsg');
  },

  async captureSeq(kind, ti) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const tgt = this.enemy[ti];
    const scr = $('#battleScreen');
    const node = document.querySelector('.mon.enemy[data-i="' + ti + '"]');
    if (!tgt || !node || !scr) { this.busy = false; return; }
    const others = Array.from(document.querySelectorAll('.mon.enemy')).filter((n) => +n.dataset.i !== ti);
    const allies = Array.from(document.querySelectorAll('.mon.ally'));
    /* V1.6.2 — 위치는 **연출을 걸기 전에** 잰다. Capture_Hide 가 대상은 −30px, 아군은 +30px 로
       옴기는 0.3s 트랜지션을 걸기 때문에, 그 뒤에 재면 좌표가 최대 30px 어긋난다(효과가 적 왼쪽에
       붙어 보이던 원인). */
    const sr = scr.getBoundingClientRect();
    const hrRaw = node.getBoundingClientRect();
    const allyNodes = Array.from(document.querySelectorAll('.b-allies .mon.ally'));
    const frontA = allyNodes.length ? allyNodes[allyNodes.length - 1] : null;
    const arRaw = frontA ? frontA.getBoundingClientRect() : null;
    const hr = { left: hrRaw.left - sr.left, top: hrRaw.top - sr.top, width: hrRaw.width, height: hrRaw.height, bottom: hrRaw.bottom - sr.top };
    const ar = arRaw ? { left: arRaw.left - sr.left, top: arRaw.top - sr.top, width: arRaw.width, height: arRaw.height, bottom: arRaw.bottom - sr.top } : null;

    /* 1) Capture_Hide (state 23) — 다른 몬스터 페이드아웃, 모두 바깥으로 30px (5px×6틱) */
    others.forEach((n) => n.classList.add('cap-out-l'));
    allies.forEach((n) => n.classList.add('cap-out-r'));
    node.classList.add('cap-slide-l');   /* 대상(v12)은 숨기지 않고 왼쪽으로 30px만 밀린다 (Hide_init 이 v12 제외) */
    await wait(300);
    node.classList.remove('cap-slide-l');

    /* 2) Capture_Action_init — 대상은 왼쪽, 주인공 h_b_01 은 **아군 진영(오른쪽)**, 효과음 116 (16_effe2)
       V1.6.2 — 제보 "포획 던질 때 상대편쪽에서 던지고 모션·그래픽이 이상하다" 수정
         (a) V1.6.1 까지는 투척 프레임의 '볼 도착점(캔버스 x≈15)'을 적 중심에 맞춰 캔버스를 놓았다. 그래서 주인공이
             적 바로 옆(화면 한가운데 48%)에 서서 적 쪽에서 던지는 것처럼 보였다. 원작 Battle_Capture_Action_init 은
             주인공을 자기 슬롯(`Battle_objGetPosition(7)`)에 세우므로, 이제 아군 열(오른쪽)에 세운다.
         (b) 볼은 프레임에 박힌 것을 쓰지 않고(클립 x≥130) 손에서 떼어 적 몸통까지 날린다 — 짧은 제자리 투척이 아니라
             아군 진영 → 적으로 건너가는 투척이 된다.
         (c) 스프라이트를 1.38 같은 소수 배율로 그려 픽셀이 뭉개졌다. 기기 픽셀과 1:1 이 되는 **정수 배율**로 그린다. */
    node.classList.add('cap-target');
    Audio2.sfx2('capstart');   /* 원작 Battle_Capture_Action_init → EFC_mdaPlayEFFECT2(116) */
    const tcx = hr.left + hr.width / 2;
    const tcy = hr.top + hr.height * 0.46;
    const HC = MK.hero || {};
    const idleF = ((HC.idle && HC.idle.frames) || []);
    const throwF = ((HC.throw && HC.throw.frames) || []);
    /* (c) 정수 배율 — 백킹 캔버스를 '기기 픽셀 ÷ 원본 픽셀' 이 정수가 되게 그린다.
       #app 은 화면에 맞춰 CSS transform 으로 축소되므로(예: 0.94) devicePixelRatio 만으로는
       실제 기기 픽셀 비율이 나오지 않는다 — appScale 을 곱한 eff 로 계산한다. */
    const appEl = document.getElementById('app');
    /* V1.6.3 — 세로(회전) 화면에서는 rect.width/offsetWidth 가 0.46 으로 나와 배율이 틀렸다. Stage.scale 을 우선한다 */
    const appScale = (Stage && Stage.scale) ? Stage.scale
      : ((appEl && appEl.offsetWidth) ? (appEl.getBoundingClientRect().width / appEl.offsetWidth) : 1);
    const eff = Math.max(1, (window.devicePixelRatio || 1) * (appScale || 1));
    const SS0 = Math.max(1.12, Math.min(2.2, (hr.height * 1.26) / 63));
    const K = Math.max(1, Math.round(SS0 * eff));
    const SS = K / eff;
    /* (a) 주인공 자리 = 아군 열(오른쪽). 발끝은 아군 맨 앞 몬스터의 바닥선에 맞춘다 */
    const hcx = ar ? (ar.left + ar.width / 2) : (sr.width * 0.69);
    const hby = ar ? ar.bottom : hr.bottom;
    const HERO_CX = 167, HERO_FOOT = 58;       /* 204×63 캔버스 안 주인공 몸통 중심·발끝 */
    const heroLeft = Math.round(hcx - HERO_CX * SS);
    const heroTop = Math.round(hby - HERO_FOOT * SS);
    const hero = document.createElement('canvas');
    hero.className = 'caphero';
    hero.width = 204 * K; hero.height = 63 * K;
    hero.style.width = (204 * K / eff) + 'px'; hero.style.height = (63 * K / eff) + 'px';
    hero.style.left = heroLeft + 'px';
    hero.style.top = heroTop + 'px';
    scr.appendChild(hero);
    const hg = hero.getContext('2d');
    hg.imageSmoothingEnabled = false;
    /* 투척 프레임 6~15 에는 빨간 볼이 캔버스 x 1~128 에 박혀 있다 — 주인공만 남기고 잘라낸다 */
    const drawHero = (fr, clipBall) => {
      if (!fr) return;
      const r = UAR[fr[0]];
      if (!r || !IMG.ui) return;
      hg.clearRect(0, 0, hero.width, hero.height);
      hg.save();
      if (clipBall) { hg.beginPath(); hg.rect(130 * K, 0, 74 * K, hero.height); hg.clip(); }
      hg.drawImage(IMG.ui, r[0], r[1], r[2], r[3], fr[1] * K, fr[2] * K, fr[3] * K, fr[4] * K);
      hg.restore();
    };
    /* (b) 볼 — 투척 프레임 6 의 볼(ui.webp 702,3402,15×15)을 떼어 따로 날린다 */
    const BR = [702, 3402, 15, 15];
    const BK = Math.max(1, Math.round(SS0 * eff * 1.2));
    const bw = 15 * BK / eff, bh = 15 * BK / eff;
    const ball = document.createElement('canvas');
    ball.className = 'capball';
    ball.width = 15 * BK; ball.height = 15 * BK;
    ball.style.width = bw + 'px'; ball.style.height = bh + 'px';
    ball.style.display = 'none';
    scr.appendChild(ball);
    const bg2 = ball.getContext('2d');
    bg2.imageSmoothingEnabled = false;
    bg2.drawImage(IMG.ui, BR[0], BR[1], BR[2], BR[3], 0, 0, 15 * BK, 15 * BK);
    const putBall = (x, y, a) => {
      ball.style.display = a > 0.02 ? 'block' : 'none';
      ball.style.opacity = a;
      if (a <= 0.02) return;
      ball.style.left = Math.round(x - bw / 2) + 'px';
      ball.style.top = Math.round(y - bh / 2) + 'px';
    };

    /* 등장 직후 6틱(300ms) 대기 = 주인공 대기 동작(h_b_01 슬롯0, 8프레임) */
    for (let k = 0; k < 6; k++) {
      drawHero(idleF[k % Math.max(1, idleF.length)], false);
      await wait(50);
    }
    /* 3) 주인공 투척 애니 = h_b_01 슬롯1 16프레임 × 50ms. 6~15 프레임(500ms)에 볼이 손 → 적 몸통까지 날아간다 */
    const nF = Math.max(1, throwF.length);
    const relX = heroLeft + 121 * SS;          /* 프레임 6 의 볼 자리 = 손에서 떠나는 지점 */
    const relY = heroTop + 14 * SS;
    const dist = Math.hypot(tcx - relX, tcy - relY);
    const arcH = Math.min(46, Math.max(14, dist * 0.12));
    for (let k = 0; k < nF; k++) {
      drawHero(throwF[k], k >= 6);
      if (k >= 6) {
        const u = Math.min(1, (k - 6) / Math.max(1, nF - 7));    /* 6 → 0, 마지막 → 1 */
        const t = 1 - Math.pow(1 - u, 1.6);                       /* 손에서 빠르게, 끝에서 살짝 감속 */
        putBall(relX + (tcx - relX) * t, relY + (tcy - relY) * t - arcH * 4 * t * (1 - t), 1);
      }
      await wait(50);
    }
    putBall(0, 0, 0);

    /* 4) Battle_Hero_procNext → Battle_Capture_Action_IsCapture : 볼 1개 소모 + 성공/실패 판정 */
    if (S.items[kind] > 0) S.items[kind]--;
    const ch = this.catchChance(tgt, kind);          /* 원작: 확률 % (정수) */
    const success = Math.floor(Math.random() * 1000) < ch * 10;   /* rand()%1000 < 확률×10 */

    /* Param_atkEFFECT(target.x, target.y, 방향 1, 슬롯 37/38) — 효과는 **대상 몸통 중심**에 붙인다.
       V1.6.2 — V1.6.1 은 대상의 오른쪽(+34%)·아래에 붙여 효과가 적 몸통을 벗어나 있었고,
       크기 172 를 고정해 무대 아래(메시지 창)에서 잘려 보였다. 몸통 중심에 놓고 무대 안에 들어가는 크기로 줄인다. */
    const fxX = Math.round(tcx);
    const fxY = Math.round(hr.top + hr.height * 0.46);
    const stEl = document.querySelector('.b-stage');
    const room = stEl ? (stEl.getBoundingClientRect().bottom - sr.top - fxY - 3) : 90;
    const fsz = Math.round(Math.max(118, Math.min(172, room * 2)));

    if (success) {
      FX.playAt(fxX, fxY, 'capok', fsz);          // b_effect 슬롯37 (31프레임)
      await wait(21 * 50);                        // 프레임21(1.05s) = 큰 섬광
      Audio2.sfx('catch');                        // 117 = 17_effe3.ogg (새 catch.mp3)
      /* ⑨ 원작 `Ball_stdInit(ball, -1, 100, 100, 100, 100)` → 잡힌 개체는 HP·SP 가 100% 회복된 상태로 들어온다 */
      const caught = { no: tgt.no, lv: tgt.lv, hp: 0, exp: 0, plus: 0, nick: nickname(tgt.no), sp: null, st: {}, ab: tgt.ab != null ? tgt.ab : 1 + rnd(6), sv: tgt.sv ? 1 : 0, eq: 0, ps: psDefault(tgt.no) };
      caught.hp = maxHp(caught);
      caught.sp = maxSp(caught);
      tgt.hp = 0; tgt.caught = 1;
      if (node) { node.style.visibility = 'hidden'; node.classList.remove('sel'); }
      addToBox(caught, true);                     // 보관함 등록 (파티는 절대 건드리지 않는다) — 원작처럼 별도 토스트 없음
      markDex(tgt.no, true);
      QS.onCatch(tgt.no);
      save();                                     // 원작도 프레임21에서 즉시 저장 (Game_saveSAVE)
      this.render(false);
      await wait((31 - 21) * 50);                 // 프레임31 = 1.55s
      this.capMsg('포획 성공', () => {
        this.capCleanup(hero, ball);
        this.finish(0);                           // 다음 턴 — 남은 적이 없으면 end(true)
      });
    } else {
      FX.playAt(fxX, fxY, 'capfail', fsz);        // b_effect 슬롯38 (28프레임)
      await wait(21 * 50);                        // 프레임21 — 대상 숨김 (+0x216=0, +0x217=5)
      let tnode = document.querySelector('.mon.enemy[data-i="' + ti + '"]');
      if (tnode) tnode.style.visibility = 'hidden';
      await wait((27 - 21) * 50);                 // 프레임27 — 실패 효과음 118 + 탈출 판정
      Audio2.sfx('capfail');                      // 118 = 18_effe4.ogg (새 capfail.mp3)
      /* 고급·특급몬스터볼(type 7)은 ParamData+0x50=1 → 탈출 판정을 건너뛴다 */
      const esc = this.catchEscapeChance(tgt, (BALL_SPEC[kind] || {}).t === 7);
      const escaped = esc > 0 && (Math.random() * 100) < esc;
      if (escaped) {
        tgt.hp = 0; tgt.fled = 1;
        this.capMsg('몬스터가 포획중 도망갔습니다', () => {
          this.capCleanup(hero, ball);
          this.finish(0);
        });
        return;
      }
      tnode = document.querySelector('.mon.enemy[data-i="' + ti + '"]');
      if (tnode) tnode.style.visibility = '';     // +0x216=5 로 재등장
      await wait(50);                             // 프레임28
      this.capMsg('포획 실패', () => {
        this.capCleanup(hero, ball);
        this.finish(0);
      });
    }
  },

  showMiss(sel) {
    const node = document.querySelector(sel);
    const layer = $('#dmgLayer');
    if (!node || !layer) return;
    const r = Stage.rect(node.getBoundingClientRect());
    const d = el('<div class="dmg miss"></div>');
    ['miss0', 'miss1', 'miss2'].forEach((k) => d.appendChild(spDiv(k)));
    const awayM = /\.mon\.enemy/.test(sel) ? -43 : 43;
    d.style.left = (r.x + r.w / 2 + awayM) + 'px';
    d.style.top = (r.y + r.h * 0.32) + 'px';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 900);
  },

  popText(sel, txt, cls) {
    const node = document.querySelector(sel);
    const layer = $('#dmgLayer');
    const r = node ? Stage.rect(node.getBoundingClientRect()) : { x: Stage.W / 2, y: Stage.H / 2, w: 0, h: 0 };
    const d = el('<div class="dmg ' + (cls || '') + '">' + txt + '</div>');
    const nums = /^[-+]?\d+$/.test(txt);
    if (nums && UAR['dmg0']) {
      d.textContent = '';
      /* V1.4.7 — 원작 `b_number.fbm` 피해 숫자는 큰 주황 글리프(타일 10~19, 23×26)를 쓰고 부호가 없다.
         P 46.0s 프레임의 '5' 실측 높이 ≈35px(854 기준) = 원작 26px × 1.19 → 큰 글리프. 회복은 녹색(20~29). */
      const set = cls === 'heal' ? 'heal' : 'dmB';
      String(txt).replace(/^[-+]/, '').split('').forEach((ch) => {
        d.appendChild(spDiv(set + ch));
      });
    }
    /* 원작 `Param_atkEFFECT` 0x38394 — 이펙트/숫자를 몬스터 중심에서 x ±36px(게임 px) 옮겨 그린다.
       36×1.19 ≈ 43px. 공격자 반대쪽(바깥)으로 띄워 숫자가 몬스터 그림을 가리지 않게 한다. */
    const away = /\.mon\.enemy/.test(sel) ? -43 : 43;
    d.style.left = (r.x + r.w / 2 + away) + 'px';
    d.style.top = (r.y + r.h * 0.42) + 'px';
    layer.appendChild(d);
    setTimeout(() => d.remove(), 780);
  },

  autoLoop() { if (this.auto && this.on) this.autoAct(); },

  flee() {
    const a = this.ally[this.lead];
    this.busy = true;
    this.closeCmd();
    if (this.boss) {
      this.log('수호자는 도망칠 수 없다!');
      return this.finish(600);
    }
    if (Math.random() < 0.85) {
      Audio2.sfx('flee');
      this.log(josa(monOf(a.no).name, '은') + ' 무사히 도망쳤다!');
      setTimeout(() => this.end('flee'), 520);
    } else {
      this.log('도망치지 못했다!');
      this.finish(520);
    }
  },

  end(result) {
    this.on = false;
    document.body.classList.remove('battling');
    if (this._raf) cancelAnimationFrame(this._raf);
    { const s0 = $('#battleScreen'); if (s0) { clearTimeout(this._panT); s0.style.transition = ''; s0.style.transform = ''; } }
    this.closeCmd();
    this.auto = false;
    const btnAuto = $('#btnAuto'); if (btnAuto) btnAuto.classList.remove('on');
    const win = result === true;
    if (win) { Audio2.sfx2('victory'); Audio2.vibrate(30); }   /* 원작 Battle_Win_init → EFC_mdaPlayEFFECT2(115) */
    this.ally = this.ally || [];
    this.enemy = this.enemy || [];
    if (win) {
      /* ⑩ 원작 `Battle_Win_SetResult` 0x4694dc — 획득 EXP = Σ(적 lv×80, 특수변형 ×160) ÷ 3, 골드는 적마다 30% 확률로 50+lv */
      const totalExp = battleExpOf(this.enemy);
      const gold = battleGoldOf(this.enemy);
      let goldBoost = 0;
      const rows = [];
      /* 원작 결과 창은 주인공 행이 맨 위에 온다(주인공도 같은 EXP 를 받는다 — Param_expSET(6, …)) */
      const heroUp = applyHeroExp(totalExp);
      rows.push({ no: -1, hero: true, name: '수련생 ' + (S.name || '루엔'), gain: totalExp,
        lv: S.lv, pct: Math.min(99, Math.round((S.exp || 0) / expNeed(S.lv) * 100)), up: heroUp });
      this.ally.forEach((a, ai) => {
        const real = S.party[ai] && S.party[ai].no === a.no ? S.party[ai] : S.party.find((p) => p.no === a.no);
        /* 원작은 살아있는 슬롯에만 같은 값을 준다(쓰러진 슬롯 field_1a==0 은 호출 자체가 없다)
           ⑫·⑬ 개체 패시브 out[0x17](+0x1eb 경험치 %)·out[0x3d](+0x211 골드 %)는 슬롯마다 자기 몫에 적용된다. */
        const gain = a.hp > 0 ? totalExp : 0;
        if (real) {
          if (a.hp > 0) {
            const pg = pVal(real, 0x17);
            if (pg > 0) goldBoost += idiv(pg * gold + 99, 100);
          }
          const up = a.hp > 0 ? applyExp(real, gain) : false;
          const shown = a.hp > 0 ? (gain + (pVal(real, 0x17) > 0 ? idiv(pVal(real, 0x17) * gain + 99, 100) : 0)) : 0;
          if (up) Audio2.sfx('levelup');   /* 원작 Battle_Win_mRun → EFC_mdaPlayEFFECT(128) */
          a.leveUp = up;
          rows.push({ no: real.no, name: monOf(real.no).name, gain: shown, lv: real.lv, pct: Math.min(99, Math.round((real.exp || 0) / expNeed(real.lv) * 100)), up });
        } else {
          rows.push({ no: a.no, name: monOf(a.no).name, gain, lv: a.lv, pct: 0, up: false });
        }
      });
      S.gold += gold + goldBoost;
      /* 드롭 — APK item_food.dat(소비형 38종)·item_basic.dat 재료 30종에서 고른다.
         잡은 몬스터의 속성 재료가 우선 나오고, 가끔 볼/포션이 섞인다. */
      const drops = [];
      const el0 = monOf(this.enemy[0].no).element;
      const matPool = {
        water: ['m0', 'm6', 'm7', 'm20'], fire: ['m13', 'm14', 'm25'], wood: ['m2', 'm14', 'm15', 'm28'],
        wind: ['m16', 'm3', 'm29'], light: ['m22', 'm23', 'm24'], dark: ['m11', 'm23', 'm18', 'm19'],
      }[el0] || ['m0', 'm2', 'm6'];
      const nDrop = 1 + (Math.random() < 0.55 ? 1 : 0);
      for (let i = 0; i < nDrop; i++) {
        const r = Math.random();
        let k, n;
        if (r < 0.42) { k = pick(matPool); n = 1 + rnd(2); }
        else if (r < 0.63) { k = pick(['c0', 'c0', 'c1', 'c2', 'c5', 'c8', 'c9']); n = 1; }
        else if (r < 0.86) { k = pick(['normal', 'normal', 'super', 'ball_fire', 'ball_water', 'ball_wood']); n = 1; }
        else { k = pick(['c0', 'c1', 'c5', 'c16', 'c17']); n = 1 + rnd(2); }
        if (!ITEM[k]) continue;
        Acq.item(k, n, '전투 보상');
        drops.push({ k, name: ITEM[k].name, n });
      }
      /* 아군 HP/SP/상태이상을 실제 파티 데이터에 반영 — 레벨업한 개체는 HP·SP 100% 그대로 둔다 */
      this.ally.forEach((a, ai) => {
        const real = S.party[ai] && S.party[ai].no === a.no ? S.party[ai] : S.party.find((p) => p.no === a.no);
        if (real) {
          const mx = maxHp(real);
          real.hp = a.leveUp ? mx : Math.max(0, Math.min(mx, a.hp));
          real.sp = a.leveUp ? maxSp(real) : (a.sp == null ? maxSp(real) : a.sp);
          real.st = {};
        }
      });
      /* 승리 포즈 — 남아 있는 아군이 한 번 크게 튄다 */
      document.querySelectorAll('.mon.ally').forEach((n, i) => {
        if (this.ally[i] && this.ally[i].hp > 0) { n.classList.add('win'); setTimeout(() => n.classList.remove('win'), 900); }
      });
      this.enemy.forEach((m) => QS.onKill(m.no));
      STORY.onWin();
      /* ⑪ 교감도(FEEL) — `Battle_Win_SetResult` 0x4694dc 의 해출부(0x696c0~0x697ac).
         살아있는 파티 슬롯에만 적용하고, 각성한 개체(+0x2a==3)는 건너뛴다.
         999 에 닿으면 그 자리에서 각성하고 연출 큐에 들어간다. */
      const feelBase = battleFeelOf(this.enemy, this.ally);
      const evolved = [];
      this.ally.forEach((a, ai) => {
        const real = S.party[ai] && S.party[ai].no === a.no ? S.party[ai] : S.party.find((p) => p.no === a.no);
        if (!real || a.hp <= 0) return;
        const bonus = elIdx(monOf(real.no).element) === heroAttr() ? 1 : 0;
        if (applyFeel(real, feelBase + bonus)) evolved.push(real);
      });
      save(); UI.hud();
      const afterWin = () => {
        if (this.guardian) this.winBoss();
        if (this.island) {
          S.isl.exp += 8; S.gold += 260;
          while (S.isl.exp >= S.isl.lv * 30) { S.isl.exp -= S.isl.lv * 30; S.isl.lv++; UI.topToast('미지의 섬 Lv.' + S.isl.lv); }
        }
        switchScreen('field');
        Field.enter(S.area, S.x, S.y);
        UI.hud(); save();
      };
      /* 원작은 진화 큐가 있으면 결과 창보다 먼저 진화 창을 띄운다(GameCanvas_mPaint 가 화면을 대체) */
      const showResult = () => ResultWin.show({ rows, gold, items: drops }, afterWin);
      if (evolved.length) EvoWin.show(evolved, showResult); else showResult();
      return;
    }
    if (result === false) {
      S.gold = Math.max(0, S.gold - 20);
      this.ally.forEach((a, ai) => {
        const real = S.party[ai] && S.party[ai].no === a.no ? S.party[ai] : S.party.find((p) => p.no === a.no);
        if (real) { real.hp = Math.max(1, Math.round(a.max * 0.4)); real.sp = a.sp == null ? maxSp(real) : a.sp; real.st = {}; }
      });
      Dlg.open([{ who: '', text: '눈앞이 깜깜해졌다... 정신을 차려보니 마을 앞이다.' }], () => {
        switchScreen('field'); Field.enter(MK.chapters.find((c) => c.id === S.ch).start, null, null);
      });
      return;
    }
    save();
    UI.hud();
    setTimeout(() => {
      switchScreen('field');
      Field.enter(S.area, S.x, S.y);
      UI.hud();
    }, 420);
  },

  winBoss() {
    const ch = MK.chapters.find((c) => c.id === S.ch);
    if (!ch) return;
    S.cleared[S.ch] = 1;
    if (S.ch >= 6 && !S.isl.unlocked) {
      S.isl.unlocked = true;
      setTimeout(() => {
        Dlg.open([{ who: '레아', portrait: 2, text: '오빠... 여기까지 왔구나. 봉인이 풀렸어.' },
        { who: '루엔', portrait: 0, text: '레아! 다친 데는 없어? 사일러는...?' },
        { who: '레아', portrait: 2, text: '도망쳤어. 하지만 이제 미지의 섬이 열렸어. 진짜 모험은 여기서부터야.' }], () => {
          UI.topToast('미지의 섬이 열렸다!');
          save();
        });
      }, 700);
    } else if (S.ch < 6) {
      const next = S.ch + 1;
      setTimeout(() => {
        const nch = MK.chapters.find((c) => c.id === next);
        Dlg.open([{ who: '', text: ch.name + '의 수호자가 쓰러졌다.\n' + nch.intro },
        { who: '루엔', portrait: 0, text: nch.goal }], () => {
          S.ch = next;
          const f = $('#fade');
          f.style.opacity = 1;
          setTimeout(() => {
            Field.enter(nch.start, null, null);
            UI.toast('CH.' + next + ' · ' + nch.name);
            f.style.opacity = 0; save();
          }, 320);
        });
      }, 600);
    }
  },
};

function switchScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('on'));
  $('#' + (name === 'title' ? 'titleScreen' : name === 'field' ? 'fieldScreen' : 'battleScreen')).classList.add('on');
  /* 화면이 실제로 켜진 뒤에 캔버스 크기를 확정한다 (숨김 상태 0×0 방지) */
  if (name === 'field') Field.ensure();
  if (name === 'battle' && !Battle._raf) Battle.animLoop();
  if (name !== 'battle' && Battle._raf) { cancelAnimationFrame(Battle._raf); Battle._raf = null; }
}
function fieldActive() {
  return $('#fieldScreen').classList.contains('on') && $('#dialog').classList.contains('hide')
    && $('#panel').classList.contains('hide') && $('#detail').classList.contains('hide');
}

function levelUpParty() {
  /* 원작은 파티원마다 개별 레벨·경험치를 가진다 — 일괄 동기화하지 않는다 */
  const lead = S.party[0];
  /* V1.5.4 — HP 스케일이 5배로 커져 고정 +6 은 의미가 없어졌다. 이전 비율(6/46 ≈ 13%)을 유지한다 */
  if (lead) lead.hp = Math.min(maxHp(lead), lead.hp + Math.max(1, Math.round(maxHp(lead) * 0.13)));
}
function markDex(no, caught) {
  const d = (S.dex[no] && typeof S.dex[no] === 'object') ? S.dex[no] : {};
  d.seen = 1;
  if (caught) d.caught = 1;
  S.dex[no] = d;
}
/* 원작 전투결과 창의 파티원처럼 별명이 붙는다 ("쑥쑥한 고스트" 등) */
const NICK_A = ['비기너', '쑥쑥한', '움직한', '새끼', '든든한', '날쌘', '용감한', '조용한', '거침없는', '반짝이는'];
const NICK_B = ['패둥', '뚱이', '몽실', '콩이', '보라', '별이', '까망', '하양', '초록', '노랑'];
function nickname(no) {
  const n = monOf(no).name;
  if (Math.random() < 0.45) return pick(NICK_A) + ' ' + n;
  return pick(NICK_B) + ' ' + n;
}
/* V1.2.2 — 포획·조합으로 얻은 몬스터는 '보유 목록(보관함)'에만 등록한다.
   파티 편성은 사용자가 [메뉴 → 몬스터 리스트]에서 직접 편성/교체할 때만 바뀐다.
   (예전에는 포획 즉시 파티가 3마리 미만이면 자동으로 파티에 들어갔다) */
function addToBox(m, quiet) {
  if (!Array.isArray(S.box)) S.box = [];
  if (S.box.length >= 60) { UI.topToast('보관함이 가득 찼습니다'); return { ok: false, full: true, index: -1 }; }
  S.box.push(m);
  save();
  if (!quiet) UI.topToast(josa(monOf(m.no).name, '이') + ' 보관함에 등록되었습니다 · 파티는 그대로입니다');
  return { ok: true, full: false, index: S.box.length - 1 };
}

/* ---------------------------------------------------------- 화면 터치 반짝임 (ui_touch.fbm) */
/* 원작 ui_touch.ani: 마법진 링 3프레임 + 별 2종. 탭할 때마다 그 자리에서 짧게 빛난다. */
const TOUCHR = { ring: [[4, 4, 92, 90], [100, 4, 92, 90], [196, 4, 76, 72]], star: [276, 4, 88, 94], starS: [368, 4, 40, 40] };
const TouchFx = {
  cv: null, ctx: null, items: [], t: 0,
  init() {
    this.cv = $('#touchFx');
    if (!this.cv) return;
    this.ctx = this.cv.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('.hide')) return;
      this.spawn(e.clientX, e.clientY);
    }, { passive: true });
    const loop = () => { this.draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  },
  resize() {
    if (!this.cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.dpr = dpr;
    const host = this.cv.parentElement || document.getElementById('app');
    this.W = (host && host.clientWidth) || window.innerWidth;
    this.H = (host && host.clientHeight) || window.innerHeight;
    this.cv.width = Math.round(this.W * dpr);
    this.cv.height = Math.round(this.H * dpr);
  },
  spawn(x, y) {
    /* V1.2.5 — 무대가 확대/회전되어 있으므로 화면 좌표를 무대 좌표로 변환한다 */
    const p = Stage.pt(x, y);
    this.items.push({ x: p.x, y: p.y, t0: performance.now(), dur: 400, tiny: Math.random() < 0.45 });
    if (this.items.length > 6) this.items.shift();
  },
  draw() {
    if (!this.ctx || !IMG.touch) return;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.W || window.innerWidth, this.H || window.innerHeight);
    if (!this.items.length) return;
    const now = performance.now();
    this.items = this.items.filter((it) => now - (it.t0 || now) < it.dur);
    c.imageSmoothingEnabled = false;
    this.items.forEach((it) => {
      const k = Math.min(1, (now - it.t0) / it.dur);
      const a = Math.pow(1 - k, 1.4);
      c.globalAlpha = a * 0.85;
      // 마법진 링: 확산하며 사라짐
      const fr = TOUCHR.ring[Math.min(2, Math.floor(k * 3))];
      const s = (it.tiny ? 0.3 : 0.5) * (0.5 + k * 0.75);
      const w = fr[2] * s, h = fr[3] * s;
      c.drawImage(IMG.touch, fr[0], fr[1], fr[2], fr[3], it.x - w / 2, it.y - h / 2, w, h);
      // 별 반짝: 가운데서 톡 튀어나옴
      const st = TOUCHR.star;
      const ss = (it.tiny ? 0.32 : 0.62) * (0.25 + Math.sin(Math.min(1, k * 1.5) * Math.PI) * 0.9);
      const sw = st[2] * ss, sh = st[3] * ss;
      c.globalAlpha = a;
      c.drawImage(IMG.touch, st[0], st[1], st[2], st[3], it.x - sw / 2, it.y - sh / 2, sw, sh);
      const sm = TOUCHR.starS;
      const s2 = 0.5 + k * 0.9;
      c.globalAlpha = a * 0.9;
      c.drawImage(IMG.touch, sm[0], sm[1], sm[2], sm[3], it.x - sm[2] * s2 / 2, it.y - sm[3] * s2 / 2, sm[2] * s2, sm[3] * s2);
    });
    c.globalAlpha = 1;
  },
};

/* ---------------------------------------------------------- 원작 팝업 창 (포획 성공 / 조합 완료 / 안내) */
const Pop = {
  onOk: null,
  open(title, html, onOk, okLabel) {
    const p = $('#popup');
    if (!p) return;
    $('#popTitle').textContent = title;
    $('#popBody').innerHTML = html || '';
    $('#popOk').textContent = okLabel || '확인';
    this.onOk = onOk || null;
    p.classList.remove('hide');
    Audio2.sfx('select');
  },
  close() {
    const p = $('#popup');
    if (!p) return;
    p.classList.add('hide');
    const cb = this.onOk; this.onOk = null;
    if (cb) cb();
  },
};

/* ---------------------------------------------------------- 아이템 획득 로그 (원작 하단 좌측) */
const Acq = {
  /* 기존 호출 호환 — UI 아틀라스 스프라이트 + 문구 */
  add(iconKey, text, cls) {
    const box = $('#acqLog');
    if (!box) return;
    box.classList.remove('hide');
    const row = el('<div class="acq-row ' + (cls || '') + '"></div>');
    if (iconKey) { const s = spDiv(iconKey); s.style.transform = 'scale(1.05)'; row.appendChild(s); }
    row.appendChild(el('<span>' + text + '</span>'));
    box.appendChild(row);
    while (box.children.length > 5) this.drop(box.firstElementChild);
    row._t = setTimeout(() => this.drop(row), 4600);
  },
  /* 원작 아이템 획득 알림 — 아이콘 + 이름 + 수량 + 획득 경로.
     같은 아이템을 연속으로 얻으면 마지막 줄의 수량만 늘리고 다시 튀어 오른다. */
  item(k, n, how, opts) {
    opts = opts || {};
    const box = $('#acqLog');
    const it = ITEM[k];
    if (!box || !it) return;
    box.classList.remove('hide');
    n = n == null ? 1 : n;
    if (!opts.keep) S.items[k] = (S.items[k] || 0) + n;
    const last = box.lastElementChild;
    if (last && last.dataset.k === k && !opts.keep) {
      const cnt = (+last.dataset.n || 1) + n;
      last.dataset.n = cnt;
      const q = last.querySelector('.n'); if (q) q.textContent = '× ' + cnt;
      last.classList.remove('pop'); void last.offsetWidth; last.classList.add('pop');
      clearTimeout(last._t); last._t = setTimeout(() => this.drop(last), 4600);
      Audio2.sfx('select');
      return;
    }
    const row = el('<div class="acq-row item ' + (opts.cls || '') + '" data-k="' + k + '" data-n="' + n + '"></div>');
    const ic = itmDiv(k, 'ai-ic');
    row.appendChild(ic);
    const body = el('<div class="ai-body"></div>');
    body.appendChild(el('<b>' + it.name + (opts.keep ? '' : ' <span class="n">× ' + n + '</span>') + '</b>'));
    body.appendChild(el('<small>' + (how || '아이템을 획득했습니다!') + '</small>'));
    row.appendChild(body);
    box.appendChild(row);
    Audio2.sfx('select');
    while (box.children.length > 5) this.drop(box.firstElementChild);
    row._t = setTimeout(() => this.drop(row), 4600);
  },
  drop(row) {
    if (!row || !row.parentNode) return;
    row.classList.add('out');
    setTimeout(() => { row.remove(); const b = $('#acqLog'); if (b && !b.children.length) b.classList.add('hide'); }, 260);
  },
  clear() { const b = $('#acqLog'); if (b) { b.innerHTML = ''; b.classList.add('hide'); } },
};

/* ---------------------------------------------------------- 속성결정 (원작 프롤로그 첫 화면) */
const ELEMENTS = ['water', 'fire', 'wood', 'wind', 'light', 'dark'];
function starterOf(el) {
  return MON.find((m) => m.element === el && m.grade === 'common') || MON.find((m) => m.element === el) || MON[0];
}
const Attr = {
  sel: 0, cb: null,
  open(cb) {
    this.cb = cb; this.sel = 0;
    const box = $('#atCells');
    box.innerHTML = '';
    ELEMENTS.forEach((el2, i) => {
      const mon = starterOf(el2);
      const cell = el('<div class="at-cell" data-i="' + i + '"></div>');
      cell.appendChild(monCanvas(mon.no, false, 74, 0, 0));
      const ic = el('<i class="el"></i>');
      const r = UAR['el_s_' + el2];
      if (r) {
        ic.style.backgroundImage = 'url(assets/ui/ui.webp?v=1.3.4)';
        ic.style.backgroundRepeat = 'no-repeat';
        ic.style.backgroundPosition = (-r[0] * 2) + 'px ' + (-r[1] * 2) + 'px';
        ic.style.backgroundSize = (IMG.ui ? IMG.ui.width * 2 : 2048) + 'px auto';
        // 배경을 2배(2x 스프라이트)로 그리므로 박스도 2배 — 원본 픽셀이 1:1로 또렷하게 보인다
        ic.style.width = r[2] * 2 + 'px'; ic.style.height = r[3] * 2 + 'px';
      }
      const icBox = el('<span class="elbox"></span>');
      icBox.style.height = (r ? r[3] * 2 + 4 : 12) + 'px';
      icBox.appendChild(ic);
      cell.appendChild(icBox);
      cell.appendChild(el('<b>' + EL_KR[el2] + ' · ' + mon.name + '</b>'));
      cell.onclick = () => { this.pick(i); };
      box.appendChild(cell);
    });
    $('#attrPanel').classList.remove('hide');
    $('#attrPanel').classList.add('on');
    this.pick(0);
    Audio2.play('title');
  },
  pick(i) {
    this.sel = i;
    document.querySelectorAll('#atCells .at-cell').forEach((c, k) => c.classList.toggle('on', k === i));
    const mon = starterOf(ELEMENTS[i]);
    $('#atNote').textContent = EL_KR[ELEMENTS[i]] + ' 속성 · ' + mon.name;
    Audio2.sfx('select');
  },
  ok() {
    const el2 = ELEMENTS[this.sel], mon = starterOf(el2);
    const box = $('#confirmDlg');
    $('#cfText').textContent = EL_KR[el2] + ' 속성(' + mon.name + ')으로 결정하시겠습니까?';
    box.classList.remove('hide');
  },
  accept() {
    $('#confirmDlg').classList.add('hide');
    $('#attrPanel').classList.add('hide');
    const el2 = ELEMENTS[this.sel], mon = starterOf(el2);
    Audio2.sfx('levelup');
    const cb = this.cb; this.cb = null;
    if (cb) cb(el2, mon.no);
  },
  cancel() { $('#confirmDlg').classList.add('hide'); },
};

/* ---------------------------------------------------------- 전투결과 (경험치·골드·아이템) */
const ResultWin = {
  done: null,
  show(data, done) {
    this.done = done || null;
    const body = $('#rsBody');
    body.innerHTML = '';
    data.rows.forEach((r) => {
      const row = el('<div class="rs-row" data-no="' + r.no + '"' + (r.hero ? ' data-hero="1"' : '') + '></div>');
      const face = el('<div class="face"></div>');
      face.appendChild(r.hero ? heroFaceCanvas(40) : monCanvas(r.no, false, 40, 0, 0));
      row.appendChild(face);
      row.appendChild(el('<span class="nm">' + r.name + (r.up ? ' ▲' : '') + '</span>'));
      const bar = el('<div class="expbar"><i></i></div>');
      row.appendChild(bar);
      row.appendChild(el('<span class="lv">' + r.pct + '% Lv.' + r.lv + '</span>'));
      body.appendChild(row);
    });
    const gold = el('<div class="rs-gold"></div>');
    gold.appendChild(el('<i class="gcoin">G</i>'));
    gold.appendChild(el('<span>골드 ' + data.gold + ' 획득</span>'));
    body.appendChild(gold);
    if (data.items && data.items.length) {
      const box = el('<div class="rs-items"></div>');
      data.items.forEach((it) => {
        const row = el('<div class="rs-item"></div>');
        row.appendChild(itmDiv(it.k, 'rs-ic'));
        row.appendChild(el('<span>' + it.name + ' X ' + it.n + ' 획득</span>'));
        box.appendChild(row);
      });
      body.appendChild(box);
    }
    $('#resultWin').classList.remove('hide');
    Audio2.sfx('levelup');
    // 경험치 바가 차오르는 연출
    setTimeout(() => {
      document.querySelectorAll('#rsBody .rs-row').forEach((row, i) => {
        const r = data.rows[i];
        if (!r) return;
        const bar = row.querySelector('.expbar i');
        if (bar) bar.style.width = r.pct + '%';
      });
    }, 120);
    if (data.rows.some((r) => r.up)) {
      setTimeout(() => {
        const lv = el('<div class="lvup"><div class="t">LEVEL UP!</div><div class="s">' +
          data.rows.filter((r) => r.up).map((r) => r.name + ' → Lv.' + r.lv).join(' · ') + '</div></div>');
        $('#battleScreen').appendChild(lv);
        Audio2.sfx('levelup');
        setTimeout(() => lv.remove(), 1700);
      }, 700);
    }
  },
  close() {
    $('#resultWin').classList.add('hide');
    const cb = this.done; this.done = null;
    if (cb) cb();
  },
};
/* ------------------------------------------------ ⑪ 진화 연출 창 (원작 `Game_Evolve_mPaint` 0x45b9a4)
   원작은 `GameCanvas_mPaint` 0x6149e 가 매 프레임 이 함수를 먼저 부르고, 진화 큐
   (ItemData[3929..3931] · 개수 3932 · 카운터 3933, 최대 3마리)가 비어 있지 않으면
   **화면 전체 대신 이 창 하나만** 그린다(그 동안 키 입력은 0x7fff 로 막힌다).
   창 = 200×200 · 흰 테두리 · 흰 제목 띠(msg.fxt 132 "몬 스 터   진 화") · 검정 안쪽.
   안쪽에는 마법진(`ui_eff` 슬롯0 88×88 6프레임)과 별, 몬스터 정면, 아래 검은 띠에
   "<지능> <종족명>"(각성 개체는 노랑 0xffff00 — asm 0x5bc26).
   진행: 카운터가 50을 넘으면 큐에서 하나 빼고 닫는다 → 51프레임 ≈ 2.5초(20fps).
   그 안에서 T≤19 는 옛 모습(종족%1000), T≥20 은 각성 모습(1000+종족%1000)을 그린다. */
const EvoWin = {
  q: [], done: null, raf: 0, root: null, cv: null,
  build() {
    if (this.root) return this.root;
    const r = el('<div id="evoWin" class="hide"><div class="evo-win"><div class="evo-hd">몬 스 터   진 화</div>' +
      '<div class="evo-stage"><canvas class="evo-fx" width="176" height="176"></canvas>' +
      '<div class="evo-mon"></div><div class="evo-name"></div></div></div></div>');
    $('#app').appendChild(r);
    this.root = r; this.cv = r.querySelector('canvas.evo-fx');
    return r;
  },
  show(list, done) {
    this.build();
    this.q = (list || []).slice();
    this.done = done || null;
    this.next();
  },
  next() {
    const m = this.q.shift();
    if (!m) { this.finish(); return; }
    this.run(m);
  },
  finish() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (this.root) this.root.classList.add('hide');
    const d = this.done; this.done = null;
    if (d) d();
  },
  run(m) {
    const root = this.root, cv = this.cv, c = cv.getContext('2d');
    root.classList.remove('hide');
    const nameEl = root.querySelector('.evo-name');
    const monBox = root.querySelector('.evo-mon');
    const mons = monOf(m.no);
    const nm = ((abilOf(m) || '') + ' ' + mons.name).trim();
    nameEl.textContent = nm;
    nameEl.className = 'evo-name';
    monBox.innerHTML = '';
    monBox.appendChild(monCanvas(m.no, false, 96, 0, 0));
    nameEl.style.opacity = '0';
    /* 별 — 원작은 마법진 둘레에 흰 별이 흩어진다(영상 V6 60~62s). 좌표·위상 고정 */
    const stars = [[46, 40, 7, 0], [127, 36, 6, 1.7], [88, 26, 5, 3.1], [32, 92, 5, 4.2],
      [143, 90, 6, 2.2], [62, 132, 5, 5.1], [114, 126, 5, 0.9], [90, 168, 4, 3.8]];
    const TOTAL = 2500, AWAKEN = 1000;      /* 51프레임×50ms ≈ 2.5초 · T20(=1.0s)에서 각성 모습 */
    const t0 = performance.now();
    Audio2.sfx2('levelup');                 /* 원작 Game_Evolve_Set → EFC_mdaPlayEFFECT2(119)
                                               (미니앱은 파일 한도로 119 대신 levelup(128) 소리를 쓴다) */
    let awakened = false;
    const tick = (now) => {
      const t = now - t0;
      const k = Math.min(1, t / TOTAL);
      c.clearRect(0, 0, 176, 176);
      /* 마법진 — 앞 420ms 동안 1.62배에서 제자리로 줄면서 밝아지고, 그 뒤로는 6프레임 회전 */
      const grow = t < 420 ? 1.62 - 0.62 * (t / 420) : 1;
      const fi = Math.floor(t / 90) % 6;
      const rec = UAR['evo_c' + fi];
      const SZ = 124 * grow;
      if (IMG.ui && rec) {
        c.globalAlpha = Math.min(1, 0.25 + t / 380);
        c.imageSmoothingEnabled = false;
        c.drawImage(IMG.ui, rec[0], rec[1], rec[2], rec[3], 88 - SZ / 2, 94 - SZ / 2, SZ, SZ);
        c.globalAlpha = 1;
      }
      /* 별 — 500ms 에 떠올라 진화 순간에 가장 밝고, 끝날 때 사라진다 */
      const sa = t < 500 ? 0 : (t < 1900 ? 1 : Math.max(0, 1 - (t - 1900) / 400));
      stars.forEach((s, i) => {
        const tw = 0.55 + 0.45 * Math.sin(now / 170 + s[3] * 2);
        const sz = s[2] * (awakened ? 1.15 : 1);
        c.globalAlpha = sa * tw;
        c.fillStyle = i % 3 === 0 ? '#bfe6ff' : '#ffffff';
        c.beginPath();
        c.moveTo(s[0], s[1] - sz); c.lineTo(s[0] + sz * 0.34, s[1] - sz * 0.34); c.lineTo(s[0] + sz, s[1]);
        c.lineTo(s[0] + sz * 0.34, s[1] + sz * 0.34); c.lineTo(s[0], s[1] + sz); c.lineTo(s[0] - sz * 0.34, s[1] + sz * 0.34);
        c.lineTo(s[0] - sz, s[1]); c.lineTo(s[0] - sz * 0.34, s[1] - sz * 0.34); c.closePath(); c.fill();
      });
      c.globalAlpha = 1;
      /* 몬스터 — 앞 420ms 에 위에서 내려오고(원작 -max(0,100-T²)), 마지막 400ms 에 살짝 뜬다 */
      let dy = t < 420 ? -(1 - t / 420) * 90 : 0;
      if (t > TOTAL - 400) dy -= (t - (TOTAL - 400)) * 0.12;
      monBox.style.transform = 'translateX(-50%) translateY(' + dy.toFixed(1) + 'px)';
      monBox.style.filter = awakened ? 'drop-shadow(0 0 6px #ffe066) brightness(1.08)' : 'drop-shadow(0 3px 4px rgba(0,0,0,.7))';
      if (!awakened && t >= AWAKEN) { awakened = true; nameEl.classList.add('sv'); }
      if (t >= 620) nameEl.style.opacity = String(Math.min(1, (t - 620) / 260));
      if (k < 1) this.raf = requestAnimationFrame(tick);
      else { this.root.classList.add('hide'); setTimeout(() => this.next(), 60); }
    };
    this.raf = requestAnimationFrame(tick);
  },
};
/* V1.6.0 — 야생 레벨의 원작 근거: `Map_worldLEVEL`(0x433241)
     · 지역 97~121(미지의 섬)은 ParamData+0x60 = 섬 진행 레벨
     · 그 밖은 mini.mmi 레코드 byte[1] (MKF.area[k].lv) — 고헨숲1=1 … 론도사막1=56 · 쿠레오숲3=61
   마릿수·레벨: `Game_Ready_Battle_init`(0x45e605) → `Game_Ready_monSetData`(0x45e3a5)
     · 마릿수 = (rand(레벨) & 1) + 1, 레벨 > 9 면 +1  → 1~2 / 2~3
     · 마리별 레벨 = 레벨 − 2 + rand()%4  (1 미만은 1)
     · 첫 마리는 부딪힌 필드 몬스터의 종족, 나머지는 지역 가중치 추첨(`Map_monKIND`)
   이전 값(장 기준 3+ch*3, 18% 확률 2마리, 퀘스트 목표 55% 편향)은 원작에 없는 규칙이었다. */
function wildLvOf(area) {
  if (area >= 97 && area <= 121) return clamp((S.isl && S.isl.lv) || 1, 1, 99);
  const rec = (MKF.area || {})[String(area)] || {};
  return clamp(rec.lv || 0, 0, 99);
}
function startWild(forceNo) {
  const base = wildLvOf(S.area);
  const fd = Field.fieldData(S.area);
  const mons = (fd && fd.mons) || [];
  /* V1.6.1 — 원작 `Game_Ready_Battle_init` 의 마릿수(1~2, 레벨>9면 2~3)는 **3마리 파티**를 전제로 한 값이다.
     파티가 1~2마리일 때 그대로 2~3마리를 붙이면 무조건 지는 전투가 된다(시뮬: 1마리 Lv.5 vs 야생 2마리 0/20).
     살아있는 파티 수를 넘지 않게 제한한다(1마리면 1:1, 3마리면 원작 그대로 1~3). */
  const alive = (S.party || []).filter((m) => m && (m.hp | 0) > 0).length || 1;
  const n = clamp(1 + (rnd(Math.max(1, base)) & 1) + (base > 9 ? 1 : 0), 1, Math.max(1, alive));
  const enemy = [];
  for (let i = 0; i < n; i++) {
    const no = (i === 0 && forceNo) ? forceNo : Field.pickSpawnNo(mons);
    const lv = clamp(base - 2 + rnd(4), 1, 99);
    enemy.push(mkWild(no, lv));
    markDex(no, false);
  }
  const fl = $('#encFlash');
  if (fl) { fl.style.opacity = '.9'; setTimeout(() => { fl.style.opacity = '0'; }, 110); }
  setTimeout(() => Battle.start({ enemy }), 180);
}
/* V1.6.1 — 수호자 전투
   ⓐ 원작의 수호자는 진행 이벤트 보스전이고, V1.4~V1.6.0 이 끼워 넣은 두 번째 몬스터(같은 지역 종 · g.level-2)는
      근거 없는 창작이었다. 그 한 마리 때문에 CH.1 수호자 승률이 100% → 35% 로 떨어졌다(엔진 자체 전투로 20회).
   ⓑ 수호자 레벨(8·14·20·26·32·40)도 APK 에 근거가 없는 우리 값이므로, 파티 최고 레벨+2 를 넘지 않게 한다
     (레벌이 3~4 높아도 스탯 차이가 작아 전투가 불가능해지는 일은 없지만, 얕은 진행에서 보스가 너무 앞서지 않게 한다). */
function startBoss(ch) {
  const g = ch.guardian;
  const top = (S.party || []).reduce((v, m) => Math.max(v, (m && m.lv) | 0), 1);
  const lv = clamp(Math.min(g.level | 0, top + 2), 1, LV_MAX);
  const enemy = [mkWild(g.no, lv)];
  markDex(g.no, false);
  Battle.start({ enemy, boss: true, guardian: true, bossName: g.name });
}

/* ---------------------------------------------------------- interaction */
function act() {
  if (!fieldActive() || !$('#fieldScreen').classList.contains('on')) {
    if (!$('#dialog').classList.contains('hide')) { dlgNext(); }
    return;
  }
  if (Battle.on) return;
  /* V1.4.0 — 히든 상자: 가까이서 OK 를 누르면 열린다(원작 Field_Box_mRun) */
  const bx = Field.boxNear();
  if (bx) { Field.openBox(bx); return; }
  const n = Field.near;
  if (!n) {
    // check guardian area trigger
    return;
  }
  Audio2.sfx('select');
  talk(n);
}

/* CLR — 원작의 취소/뒤로 키 */
function back() {
  if (!$('#detail').classList.contains('hide')) { $('#detail').classList.add('hide'); return; }
  if (!$('#panel').classList.contains('hide')) { $('#panel').classList.add('hide'); return; }
  if (!$('#dialog').classList.contains('hide')) { Audio2.sfx('select'); Dlg.close(); return; }
  if ($('#battleScreen').classList.contains('on')) {
    const sub = $('#battleSub');
    if (sub && !sub.classList.contains('hide') && !Battle.busy) {
      sub.classList.add('hide');
      $('#battleLog').style.visibility = '';
      Battle.openWheel();
    }
    return;
  }
  Panels.open('menu');
}

function talk(n) {
  const ch = MK.chapters.find((c) => c.id === S.ch);
  if (n.role === 'guardian') {
    /* 수호자 — 필드에 몬스터 그림으로 서 있고, 말을 걸면 그 몬스터와의 결투로 이어진다 */
    Dlg.open([
      { who: n.name, portrait: null, text: '…돌아가라. 아직 네가 올 곳이 아니다.' },
    ], () => {
      Dlg.open([{ who: '루엔', portrait: 0, text: '레아를 찾으러 왔다. 비켜.' }], () => {
        startBoss(ch);
      });
    });
    return;
  }
  if (n.role === 'shop' || n.role === 'equip') {
    /* 원작 상점 창 = NET(상점) 탭 (`Menu_Item_*` + 가격·골드 표시). UI130 이 그 창이다 */
    Dlg.open([{ who: n.name, portrait: n.portrait, text: '볼에 물약. 싸게는 안 준다.' }], () => {
      if (window.MKUI130 && window.MKUI130.open) window.MKUI130.open('net');
      else openShop(n.role === 'equip' ? 'equip' : 'item');
    });
    return;
  }
  /* V1.6.0 — 원작 npc.nm 기능코드 2(몬스터관리인=관리소)·4(포탈관리인)·1(길드마스터) */
  if (n.role === 'manage') {
    const lines = npcScript(n) || [{ who: n.name, portrait: n.portrait, text: '이곳은 몬스터를 조합하거나 강화시키는 곳입니다.' }];
    Dlg.open(lines, () => {
      if (window.MKUI130 && window.MKUI130.openManage) window.MKUI130.openManage('enhance');
    });
    return;
  }
  if (n.role === 'warp') {
    /* npc0051 「최신형 포탈로 … 빠르고 안전하게 원하는 마을로 이동시켜 드립니다」
       원작은 비공정(area 148) 안에서 `Field_Warp2_mKeyPressed` 의 4항목 메뉴로 목적지를 고른다.
       마을 목록 4곳은 .mif/문자열로 확정하지 못해 마을 3곳 + 미지의섬1 로 두었다(열린 항목). */
    const lines = (npcScript(n) || [{ who: n.name, portrait: n.portrait, text: '최신형 포탈로 당신을 안전하게 이동시켜 드립니다.' }]).slice();
    const towns = [[6, 9, 21, '레인타운'], [36, 25, 18, '에디스타운'], [66, 12, 9, '가리프타운'], [97, 12, 14, '미지의섬1']];
    lines[lines.length - 1] = Object.assign({}, lines[lines.length - 1], {
      choices: towns.filter((t) => MK.maps[t[0]]).map((t) => ({
        label: t[3], act: () => { Dlg.close(); $('#panel').classList.add('hide'); Field.travel(t[0], t[1], t[2]); },
      })),
    });
    Dlg.open(lines);
    return;
  }
  if (n.role === 'heal') {
    Dlg.open([{ who: n.name, portrait: n.portrait, text: '다친 몬스터는 내게 맡겨. 잠깐이면 돼.' }], () => {
      S.party.forEach((m) => { m.hp = maxHp(m); });
      UI.hud(); save(); UI.topToast('파티를 회복했다');
      Audio2.sfx('levelup');   /* Ball_stdUseEx → EFC_mdaPlayEFFECT(128) — 회복·아이템 사용음 */
    });
    return;
  }
  if (n.role === 'chief' && S.ch === 1) {
    Dlg.open([
      { who: n.name, portrait: n.portrait, text: '루엔, 왔구나. 레아가 사라진 뒤로 이 숲이 어두워졌어. 이 볼을 가져가.' },
      { who: n.name, portrait: n.portrait, text: '수풀에서 몬스터가 나온다. 약하게 만든 뒤에 던져. 그래야 잡힌다.' },
    ], () => {
      S.items.normal += 5; S.gold += 200; markDex(1, true); save();
      UI.topToast('몬스터볼 5개, 200G를 받았다');
    });
    return;
  }
  const aut = npcScript(n);                 // 원작 npc####.cht 대사 (NPC 번호로 찾는다)
  if (aut) { Dlg.open(aut); return; }
  const lines = NPCS_LINES[n.nid] || NPCS_LINES[n.role] || ['...'];
  Dlg.open(lines.map((t, i) => ({ who: i === 0 ? n.name : '', portrait: i === 0 ? n.portrait : null, text: t })));
}

/* 원작 대화가 없는 경우의 대체 대사 — 예전 id가 아니라 NPC 번호/역할로 찾는다 */
const NPCS_LINES = {
  11: ['이 숲은 예전엔 이렇게 어둡지 않았는데…', '레아가 사라진 뒤로 몬스터들이 흉포해졌어.'],
  32: ['몬스터 속성마다 특징이 있다는건 누구나 다 알죠.', '수풀에서 몬스터가 튀어나와요. 약하게 만들면 잡기 쉬워요.'],
  49: ['어서 오세요. 당신의 몬스터를 안전하게 치료해드립니다.'],
};
/* ---------------------------------------------------------- shop */
/* V1.6.0 — npc.nm 기능코드 6(아이템상인)=볼·회복·먹이, 3(장비상인)=장비 72종 */
function openShop(kind) {
  /* 원작 item_basic.dat / item_food.dat 가격을 그대로 쓴다 (가격 0인 항목은 기본값) */
  const stock = (kind === 'equip')
    ? EQUIPS.map((e, i) => 'e' + i)
    : ['normal', 'super', 'hyper', 'ball_fire', 'ball_water', 'ball_wood', 'ball_wind',
      'c0', 'c1', 'c2', 'c3', 'c5', 'c6', 'c8', 'c9', 'c10', 'c11', 'c12', 'c13', 'c14', 'c15', 'c16', 'c17', 'c18'];
  const body = $('#pBody');
  $('#pTitle').textContent = kind === 'equip' ? '장비상점' : '상점';
  $('#pSub').textContent = '보유 골드 ' + S.gold + 'G';
  body.innerHTML = '';
  stock.forEach((k) => {
    const it = ITEM[k]; if (!it) return;
    const price = it.price > 0 ? it.price : 60;
    const row = el('<div class="row"></div>');
    row.appendChild(itmDiv(k, 'shop-ic'));
    row.appendChild(el('<div class="grow"><div class="t1">' + it.name + ' <small>보유 ' + (S.items[k] || 0) + '</small></div>' +
      '<div class="t2">' + itemEffectText(it) + ' · ' + price + 'G</div></div>'));
    const b = el('<button class="btn small">구매</button>');
    b.onclick = () => {
      if (S.gold < price) return UI.topToast('골드가 부족합니다');
      S.gold -= price; S.items[k] = (S.items[k] || 0) + 1;
      Acq.item(k, 0, '상점에서 구입', { keep: true });
      save(); openShop(kind); UI.hud(); Audio2.sfx('select');
    };
    row.appendChild(b);
    body.appendChild(row);
  });
  body.appendChild(el('<div class="t2" style="color:#93b0cc;line-height:1.6;margin-top:4px">재료·퀘스트 아이템은 가방(ITEM)에서 팔 수 있습니다.</div>'));
  $('#panel').classList.remove('hide');
}

/* ---------------------------------------------------------- 퀘스트 */
/* qstlist.fxt(55개 원작 퀘스트) + qstlist.sub(골드/EXP) + mini.mmi(지역 그래프) 로 만든 안내 시스템 */
const QS = {
  all() { return MK.quests || []; },
  get(id) { return (MK.quests || []).find((q) => q.id === id) || null; },
  st(id) { return (S.q && S.q[id]) || 0; },              // 0 미수락 1 진행 2 완료 3 수령
  set(id, v) { S.q = S.q || {}; S.q[id] = v; },
  prog(id) { return (S.qp && S.qp[id]) || 0; },
  kind(q) { return /포획/.test(q.objective) ? 'catch' : 'kill'; },
  monNo(name) {
    if (!name) return 0;
    const m = MON.find((x) => x.name === name) || MON.find((x) => name.indexOf(x.name) >= 0) || MON.find((x) => x.name.indexOf(name) >= 0);
    return m ? m.no : 0;
  },
  avail(q) { return q.chapter <= S.ch || this.st(q.id) > 0; },
  accept(id) {
    if (this.st(id)) return false;
    this.set(id, 1); S.qp = S.qp || {}; S.qp[id] = S.qp[id] || 0;
    if (S.track == null) S.track = id;
    save(); Audio2.sfx('select'); UI.topToast('퀘스트 수락 · ' + this.get(id).title);
    return true;
  },
  addProg(id, n) {
    const q = this.get(id); if (!q || this.st(id) !== 1) return;
    S.qp = S.qp || {};
    const v = Math.min(q.count, (S.qp[id] || 0) + n);
    S.qp[id] = v;
    if (v >= q.count) { this.set(id, 2); UI.topToast('목표 달성! ' + q.title); Audio2.sfx('levelup'); }
    save(); UI.hud();
  },
  onKill(no) { this.all().forEach((q) => { if (this.kind(q) === 'kill' && this.st(q.id) === 1 && this.monNo(q.monster) === no) this.addProg(q.id, 1); }); },
  onCatch(no) { this.all().forEach((q) => { if (this.kind(q) === 'catch' && this.st(q.id) === 1 && this.monNo(q.monster) === no) this.addProg(q.id, 1); }); },
  claim(id) {
    const q = this.get(id);
    if (!q || this.st(id) !== 2) return;
    this.set(id, 3);
    S.gold += q.gold;
    if (applyHeroExp(q.exp)) levelUpParty();
    if (S.track === id) S.track = this.activeId();
    save(); UI.hud(); Audio2.sfx('levelup');
    UI.topToast('보상 획득 · ' + q.gold + 'G · EXP ' + q.exp);
  },
  activeId() {
    const a = this.all().filter((q) => this.st(q.id) === 1);
    return a.length ? a[0].id : null;
  },
  route(to) {
    const maps = MK.maps;
    if (to == null || !maps[to] || !maps[S.area]) return [];
    const q = [S.area], prev = { [S.area]: null };
    while (q.length) {
      const u = q.shift();
      if (u === to) { const p = []; let x = u; while (x != null) { p.push(x); x = prev[x]; } return p.reverse(); }
      const m = maps[u]; if (!m) continue;
      [['n', m.n], ['e', m.e], ['s', m.s], ['ww', m.ww]].forEach(([, v]) => {
        if (v != null && maps[v] && !(v in prev)) { prev[v] = u; q.push(v); }
      });
    }
    return [];
  },
  dirWord(d) { return ({ n: '북쪽', e: '동쪽', s: '남쪽', ww: '서쪽', w: '서쪽' }[d] || ''); },
  arrowGlyph(d) { return ({ n: '↑', e: '→', s: '↓', ww: '←', w: '←' }[d] || '·'); },
  /* ── V1.4.2 스토리 안내 ────────────────────────────────────────────────
     예전에는 상단 퀘스트 창이 챕터 문구 한 줄("고헨숲3 북쪽, 숲의 수호자를 넘어라")만 보여
     어느 방향으로 걷고 누구에게 말을 걸어야 하는지 알 수 없었다.
     이제 챕터 목표(수호자)의 지역까지 지도 그래프로 길을 찾아
       · 지금 걸어야 할 방향·다음 지역·남은 지역 수
       · 목표 지역에서 할 일(수호자 위치·대화)
     를 함께 보여 주고, 미니맵·필드에 방향 표시를 그린다. */
  goalArea(chIn) {
    const ch = chIn || MK.chapters.find((c) => c.id === S.ch) || MK.chapters[0];
    if (!ch) return null;
    if (ch.guardian && MK.maps[ch.guardian.area]) return ch.guardian.area;
    const a = (ch.areas || []).filter((v) => MK.maps[v]);
    return a.length ? a[a.length - 1] : null;
  },
  /* 수호자가 서 있는 자리(지역별 NPC 배치의 fy) — '북쪽/남쪽' 안내에 쓴다 */
  guardianSpot(chIn) {
    const ch = chIn || MK.chapters.find((c) => c.id === S.ch) || MK.chapters[0];
    const g = ch && ch.guardian;
    if (!g) return null;
    const list = NPCS[g.area] || [];
    const d = list.find((n) => n.role === 'guardian');
    const fy = d ? (d.fy == null ? 0.3 : d.fy) : 0.3;
    return { fy, side: fy < 0.45 ? '북쪽' : fy > 0.55 ? '남쪽' : '가운데' };
  },
  goal(chIn) {
    const ch = chIn || MK.chapters.find((c) => c.id === S.ch) || MK.chapters[0];
    if (!ch) return null;
    /* 매 프레임 호출되므로 지역·챕터·클리어 상태 기준으로 캐시한다 */
    const key = S.area + '|' + ch.id + '|' + (S.cleared && S.cleared[ch.id] ? 1 : 0);
    if (this._gk === key && this._gv) return this._gv;
    const target = this.goalArea(ch);
    const path = target != null ? this.route(target) : [];
    const next = path.length > 1 ? path[1] : null;
    const m = MK.maps[S.area] || {};
    const dirs = [['n', m.n], ['e', m.e], ['s', m.s], ['ww', m.ww]];
    const dir = next != null ? ((dirs.find(([, v]) => v === next) || [])[0] || null) : null;
    this._gk = key;
    this._gv = {
      ch, target, path, steps: Math.max(0, path.length - 1), next, dir,
      g: ch.guardian || null, spot: this.guardianSpot(ch),
      nextName: next != null && MK.maps[next] ? MK.maps[next].name : '',
      targetName: target != null && MK.maps[target] ? MK.maps[target].name : '',
      here: target != null && S.area === target,
      cleared: !!(S.cleared && S.cleared[ch.id]),
    };
    return this._gv;
  },
  chip(ch) {
    const box = $('#questChip'), txt = $('#questText'), bar = $('#questBar');
    if (!box || !txt) return;
    const todo = $('#questTodo');
    const gd = this.goal(ch);
    const setTodo = (html) => { if (todo) { todo.innerHTML = html || ''; todo.style.display = html ? 'block' : 'none'; } };
    const q = S.track != null ? this.get(S.track) : null;
    if (!q) {
      /* 수주한 퀘스트가 없을 때 — 챕터 목표를 '지금 할 일'까지 붙여 보여 준다 */
      if (!gd) { txt.textContent = ch ? ch.goal : '자유롭게 모험하세요'; setTodo(''); if (bar) bar.classList.add('hide'); return; }
      $('#questCh').textContent = 'CH.' + gd.ch.id + ' · ' + gd.ch.name;
      txt.textContent = gd.ch.goal;
      if (bar) bar.classList.add('hide');
      if (gd.cleared) setTodo('');
      else if (gd.here) {
        const side = gd.spot ? gd.spot.side : '북쪽';
        const lv = gd.g ? ' (Lv.' + gd.g.level + ')' : '';
        setTodo('<b>' + side + '</b>의 ' + (gd.g ? gd.g.name : '수호자') + lv + '에게 말 걸기');
      } else if (gd.next != null) {
        setTodo('<b>' + this.arrowGlyph(gd.dir) + ' ' + this.dirWord(gd.dir) + '</b>으로 · ' + gd.nextName +
          (gd.steps > 1 ? ' → ' + gd.targetName + ' (' + gd.steps + '지역)' : ''));
      } else setTodo('');
      /* 챕터 목표는 '지금 할 일' 한 줄로 이미 방향을 보여 주므로 화살표 줄은 감춘다 */
      const ar0 = $('#questArrow'); if (ar0) ar0.classList.add('hide');
      return;
    }
    const p = this.prog(q.id), done = this.st(q.id) >= 2;
    let line = q.objective.replace(/ 0\/\d+/, '').replace(/ (포획|퇴치)$/, '') + ' ' + p + '/' + q.count;
    if (done) line = q.title + ' · 완료! 퀘스트창에서 보상';
    $('#questCh').textContent = (q.type === 'main' ? 'MAIN' : q.type === 'guild' ? 'GUILD' : 'SUB') + ' · CH.' + q.chapter;
    txt.textContent = line;
    /* 퀘스트 목적지가 다른 지역이면 가는 방향도 함께 */
    let extra = '';
    if (!done) {
      const path = this.route(q.restored);
      if (path.length > 1) {
        const m = MK.maps[S.area] || {};
        const d = [['n', m.n], ['e', m.e], ['s', m.s], ['ww', m.ww]].find(([, v]) => v === path[1]);
        const nn = MK.maps[path[1]] ? MK.maps[path[1]].name : '';
        if (d) extra = '<b>' + this.arrowGlyph(d[0]) + ' ' + this.dirWord(d[0]) + '</b> · ' + nn + ' 방면';
      } else if (q.restored === S.area) extra = '이 지역에서 목표를 찾으세요';
    }
    setTodo(extra);
    const stp = done ? null : this.nextStep(q);
    const ar = $('#questArrow'), ai = ar ? ar.querySelector('i') : null;
    if (ar && ai) {
      if (stp) {
        const rot = { n: 0, e: 90, s: 180, ww: 270, w: 270 }[stp.dir] || 0;
        const rr = UAR.dpad_u || [0, 0, 21, 14];
        ai.style.backgroundPosition = (-rr[0]) + 'px ' + (-rr[1]) + 'px';
        ai.style.width = rr[2] + 'px'; ai.style.height = rr[3] + 'px';
        ai.style.transform = 'rotate(' + rot + 'deg)';
        $('#questArrowTxt').textContent = this.dirWord(stp.dir) + ' ' + stp.name;
        ar.classList.remove('hide');
      } else ar.classList.add('hide');
    }
    if (bar) { bar.classList.remove('hide'); bar.querySelector('i').style.width = Math.min(100, Math.round(p / q.count * 100)) + '%'; }
  },
  /* 챕터 목표 방향 화살표(퀘스트 창 아래) */
  arrowUI(gd) {
    const ar = $('#questArrow'), ai = ar ? ar.querySelector('i') : null;
    if (!ar || !ai) return;
    if (!gd || gd.cleared || gd.here || !gd.dir) { ar.classList.add('hide'); return; }
    const rot = { n: 0, e: 90, s: 180, ww: 270, w: 270 }[gd.dir] || 0;
    const rr = UAR.dpad_u || [0, 0, 21, 14];
    ai.style.backgroundPosition = (-rr[0]) + 'px ' + (-rr[1]) + 'px';
    ai.style.width = rr[2] + 'px'; ai.style.height = rr[3] + 'px';
    ai.style.transform = 'rotate(' + rot + 'deg)';
    $('#questArrowTxt').textContent = this.dirWord(gd.dir) + ' · ' + gd.nextName + (gd.steps > 1 ? ' (' + gd.steps + '지역)' : '');
    ar.classList.remove('hide');
  },
  nextStep(q) {
    const path = this.route(q.restored);
    if (!path.length) return null;
    if (path.length === 1) return null;
    const m = MK.maps[S.area];
    const d = [['n', m && m.n], ['e', m && m.e], ['s', m && m.s], ['ww', m && m.ww]].find(([, v]) => v === path[1]);
    return d ? { dir: d[0], to: path[1], name: MK.maps[path[1]] ? MK.maps[path[1]].name : '' } : null;
  },
};

/* ---------------------------------------------------------- panels */
/* ---------------------------------------------------------- 원작 스토리 여정
   evtlist.fxt = 원작 62개 스토리 이벤트(제목 / 설명 / 목표 / 목적지 지역). 진행도는 S.st(현재 이벤트)·S.stp(목표 카운트)에 저장된다.
   목적지 지역에서 목표 수만큼 몬스터를 쓰러뜨리거나 포획하면 다음 이벤트로 넘어간다. */
const STORY = {
  all() { return CHAIN; },
  cur() { const i = Math.max(0, Math.min(CHAIN.length - 1, S.st | 0)); return CHAIN[i] ? { i, e: CHAIN[i] } : null; },
  areas(i) {
    const e = CHAIN[i]; if (!e) return [];
    return String(e[3] || '').split(',').map((v) => parseInt(v, 10)).filter((v) => v >= 0);
  },
  where(i) {
    const a = this.areas(i);
    if (!a.length) return '미지의 섬';
    return a.map((x) => (MK.maps[x] ? MK.maps[x].name : '#' + x)).join(' / ');
  },
  need(i) {
    const e = CHAIN[i]; if (!e) return 1;
    const m = /0\s*\/\s*(\d+)/.exec(String(e[2] || ''));
    return m ? Math.max(1, parseInt(m[1], 10)) : 1;
  },
  progress(i) { return (S.st | 0) === i ? Math.max(0, S.stp | 0) : ((S.st | 0) > i ? this.need(i) : 0); },
  advance() {
    if ((S.st | 0) >= CHAIN.length - 1) return false;
    S.st = (S.st | 0) + 1; S.stp = 0; save();
    const c = this.cur();
    if (c) UI.topToast('스토리 진행 · ' + c.e[0]);
    return true;
  },
  /* 전투 승리 시: 지금 이벤트의 목적지에서 목표 수만큼 처치하면 다음으로 */
  onWin() {
    const c = this.cur(); if (!c) return;
    const a = this.areas(c.i);
    if (!a.length || a.indexOf(S.area) < 0) return;
    S.stp = (S.stp | 0) + 1;
    if (S.stp >= this.need(c.i)) { this.advance(); UI.hud(); }
    else save();
  },
};

const TABS = [['status', 'STATUS'], ['item', 'ITEM'], ['party', 'PARTY'], ['quest', 'QUEST'], ['net', 'NET'], ['option', 'OPTION']];

/* ---------------------------------------------------------- 필드 회복 (V1.1.0)
   배틀 밖에서도 가방·파티에서 포션을 써서 원하는 아군 몬스터의 HP를 바로 회복한다.
   · 사용할 때 포션 수량이 1 줄어들고 S.items.potion 에 저장된다.
   · 체력이 가득 찬 몬스터는 포션을 낭비하지 않도록 사용하지 않고 안내만 띄운다.
   · 기절(HP 0)한 몬스터도 회복되어 다시 싸울 수 있다. */
const POTION_HEAL = 40;          // 포션 1개 회복량 (배틀 usePotion 과 동일)
function monName(m) { return m.nick || monOf(m.no).name; }
function fieldHealLocked() {
  return !!(Battle.on && $('#battleScreen').classList.contains('on'));
}
/* 아이템 효과를 한 마리에게 적용한다. (필드·배틀 공용)
   반환 false = 대상이 맞지 않음 */
function applyItemToMon(it, k, m, battle) {
  if (!it || !m) return false;
  const mx = battle ? (m.max || maxHp(m)) : maxHp(m);
  const pop = (txt, cls) => { if (battle) battle.popText('.mon.' + (battle.ally.indexOf(m) >= 0 ? 'ally' : 'enemy') + '[data-i="' + (battle.ally.indexOf(m) >= 0 ? battle.ally.indexOf(m) : battle.enemy.indexOf(m)) + '"]', txt, cls); };
  switch (it.cat) {
    case 'hp':
      /* V1.5.4 — 원작 item_basic 그룹1 의 detail[8] 은 **최대HP 대비 %** 다(포션 30·라이트 50·하이 70·엑스 90·메가 100).
         `Ball_stdHP(ball, add, pct)` 의 pct 경로. 이전에는 20·40·70·120 을 절대값으로 썼다. */
      if (m.hp <= 0 || m.hp >= mx) return false;
      { const before = m.hp; const heal = it.eff >= 100 ? mx : Math.max(1, Math.round(mx * it.eff / 100));
        m.hp = Math.min(mx, m.hp + heal); pop('+' + (m.hp - before), 'heal'); }
      break;
    case 'sp':
      if (m.hp <= 0) return false;
      /* V1.5.4 — 원작 item_basic 그룹1 detail[7] = SP 절대 회복(에텔 5 · 에텔터보 10) */
      { const spm = maxSp(m); const before = m.sp == null ? spm : m.sp; m.sp = Math.min(spm, before + it.eff); pop('+' + (m.sp - before), 'heal'); if (m.sp === before) return false; }
      break;
    case 'full':
      if (m.hp <= 0) return false;
      m.hp = mx; m.sp = maxSp(m); pop('+' + mx, 'heal');
      break;
    case 'fullcure':
      if (m.hp <= 0) return false;
      m.hp = mx; m.sp = maxSp(m); m.st = {}; pop('+' + mx, 'heal');
      break;
    case 'cure':
      if (m.hp <= 0) return false;
      if (!m.st || (it.eff === 'all' ? !Object.keys(m.st).length : !(m.st[it.eff] > 0))) return false;
      cureSt(m, it.eff);
      break;
    case 'revive':
      if (m.hp > 0) return false;
      m.hp = Math.max(1, Math.round(mx * (it.eff >= 100 ? 1 : it.eff / 100)));
      m.st = {};
      pop('+' + m.hp, 'heal');
      break;
    case 'boost':
      /* ⑬ 원작 `Ball_stdUse` 0x2a732 (type 1 sub 19~24 속성 스킬업카드):
         몬스터 속성이 카드 속성과 같을 때만, 레벨 1~8 인 패시브 슬롯을 +1 (상한 9 — `Ball_stdPassivePlus` 0x29dd8). */
      if (!m || m.hp <= 0) return false;
      if (monOf(m.no).element !== it.eff) return false;
      {
        const ps = psOf(m);
        let any = false;
        for (let i = 0; i < PS_SLOTS; i++) {
          const p = ps[i]; const lv = p ? (p[1] | 0) : 0;
          if (lv <= 0 || lv > 8) continue;
          ps[i] = [p[0] | 0, lv + 1]; any = true;
        }
        if (!any) return false;
        PA_CACHE.delete(m); retouch(m);
      }
      break;
    case 'feed':
      /* ⑬ 먹이(급식) — `Ball_stdUse` 0x2a75c·0x2a8fa·0x2a9f2 (속성 마블) / 0x2a6ba·0x2a9e2 (마블크리스탈)
         · 속성 마블은 **몬스터 속성과 같을 때만** 쓸 수 있고, 허기가 30 이하면 교감도 +30 · 아니면 +10,
              그 뒤 허기를 100 으로 채운다(`Ball_stdFood(ball,100)`).
         · 마블크리스탈은 속성 관계없이 허기만 100 으로 채우고, 이미 99 를 넘었으면 실패(msg 495 「허기도가 최대입니다」).
         교감도가 999 에 닿으면 그 자리에서 각성한다(`Ball_stdFeel`). */
      if (!m || m.hp <= 0) return false;
      {
        const food = m.food == null ? 100 : (m.food | 0);
        if (it.eff === 'all') {
          if (food > 99) return false;
          m.food = 100;
          UI.topToast(itemName(k) + ' · 허기를 채웠습니다');
          break;
        }
        if (it.eff !== monOf(m.no).element) return false;
        const gain = food <= 30 ? 30 : 10;
        const up = applyFeel(m, gain);
        m.food = 100;
        UI.topToast(itemName(k) + ' · 교감도 +' + gain + ' (' + (m.feel || 0) + '/999)' + (up ? ' · 각성!' : ''));
      }
      break;
    case 'plus':
      if ((m.plus || 0) >= 9) return false;
      m.plus = (m.plus || 0) + 1;
      if (m.hp > maxHp(m)) m.hp = maxHp(m);
      break;
    default:
      return false;
  }
  return true;
}

function usePotionOn(m) {
  if (!m) return false;
  if (fieldHealLocked()) { UI.topToast('전투 중에는 전투 명령의 [도구]에서 쓰세요'); return false; }
  const nm = monName(m);
  const k = (S.items.c0 || 0) > 0 ? 'c0' : ((S.items.potion || 0) > 0 ? 'potion' : null);
  if (!k) { UI.topToast('포션이 없다'); return false; }
  const it = ITEM[k] || { cat: 'hp', eff: 20, name: '포션' };
  const mx = maxHp(m);
  if (m.hp >= mx) { UI.topToast(josa(nm, '은') + ' HP가 이미 가득 찼다'); return false; }
  const before = m.hp;
  if (!applyItemToMon(it, k, m, null)) return false;
  S.items[k] -= 1;
  Audio2.sfx('levelup');   /* Ball_stdUseEx → EFC_mdaPlayEFFECT(128) — 회복·아이템 사용음 */
  save(); UI.hud();
  Acq.item(k, 0, nm + ' HP +' + (m.hp - before), { keep: true });
  UI.topToast(josa(nm, '이') + ' HP +' + (m.hp - before) + ' · ' + it.name + ' ' + S.items[k] + '개 남음');
  return true;
}

const PTITLE = { status: '상태', item: '아이템', party: '몬스터 리스트', quest: '퀘스트', net: '상점', option: '옵션', dex: '도감', island: '미지의 섬', world: '지도', combine: '몬스터 합성' };


/* ============================================================ 원작 몬스터 조합 규칙
   docs/apk-combine-formula.md · work/apk_re/combine.py (libjccvt.so Game_Monster_Mix_*)
   · 두 재료는 같은 등급이어야 하고 갓(등급5)은 조합 불가
   · 성공 → 등급+1, 실패 → 등급-1 (0/5 클램프, 실패해도 하급 몬스터가 나온다)
   · 결과 속성 = TYPE_SUM[tA+tB], 결과 종족 = (결과등급·결과속성) 후보 중 '순번합' 선택표
   · 비용 200 G, 성공률 = 등급별 기본(100/90/80/15/10) × 조합석 배율(1.7 / 2.2), 최대 100   */
const MIX_EL = ['water', 'fire', 'wood', 'wind', 'light', 'dark'];   // 0수 1화 2목 3풍 4광 5악
const MIX_TYPE_SUM = [3, 3, 4, 1, 5, 2, 0, 3, 4, 5, 1];
const MIX_BASE_PCT = [100, 90, 80, 15, 10, 0];
const MIX_JEWEL = { j0: { name: '행운의보석', mul: 170 }, j1: { name: '신의보석', mul: 220 } };
const MIX_COST = 200;
/* V1.5.7 — Mix_Proc 의 숨은 가산 블록(0x5F4F4~0x5F57C). `ParamData+0xB0`(1바이트) = C 일 때
   tier = (C==0) ? 1 : (C-1)/30+1, 먼저 `rand()%100 < tier*10` 이면 표 0x7F074(8행×6열, 등급 열)에서
   `bonus = table[(tier-1)*6 + A등급]` 을 조합 확률에 **더하고** msg.fxt 557(`조합 확률 %d%% 증가`) 창을 띄운다.
   Param_stdInit(0x394a4)이 +0xb0(u16)=0 으로 시작하고 이 값을 올리는 코드는 바이너리에 없다 → 실제로는 tier1·10%.
   그래서 표시 확률(=`Game_Monster_Mix_Percent`, 가산 없음)과 실제 판정 확률이 10% 확률로 이만큼 달라진다. */
const MIX_BONUS = [
  [5, 4, 3, 2, 1, 1], [6, 5, 4, 3, 1, 1], [7, 6, 5, 4, 2, 2], [8, 7, 6, 5, 2, 2],
  [9, 8, 7, 6, 3, 3], [10, 9, 8, 7, 3, 3], [11, 10, 9, 8, 4, 4], [12, 11, 10, 9, 4, 4],
];
const MIX_BONUS_C = 0;          /* ParamData+0xB0 — set 하는 코드 없음(새 게임 0) */

const MIX_GROUPS = (() => {
  const g = {};
  MON.forEach((m) => {
    const k = GRADE_ORDER.indexOf(m.grade) + ':' + MIX_EL.indexOf(m.element);
    (g[k] = g[k] || []).push(m.no);
  });
  Object.keys(g).forEach((k) => g[k].sort((a, b) => a - b));
  return g;
})();

/* 선택표 (7-4). cand = 후보 수, gsz = 재료 (등급,속성) 그룹 크기, s = rankA+rankB */
const MIX_T = {
  c3g3: [0, 0, 1, 2, 2],
  c4g3: [0, 0, 1, 2, 3],
  c5g3: [0, 1, 2, 3, 4],
  c4g4: [3, 0, 0, 1, 2, 3, 3],
  c5g4: [0, 0, 1, 2, 3, 4, 4],
  c4g5: [0, 0, 0, 1, 2, 1, 3, 3, 3],
  /* 0x7EDF8 점프테이블 실측 = [0,1,0,1,2,3,4,4,3] (V1.5.7 에서 정정 — 아래 세 칸이 3,3,3 이었다).
     이 칸은 후보 5·재료 그룹 5, 즉 (등급5=갓) 재료라 실제 조합에서는 닿지 않는다(갓은 조합 불가). */
  c5g5: [0, 1, 0, 1, 2, 3, 4, 4, 3],
};
function mixPick(cand, gsz, s) {
  if (cand === 3) {
    if (gsz === 3) return s <= 4 ? MIX_T.c3g3[s] : null;
    if (gsz === 4) return s > 6 ? null : (s === 0 || s === 5 || s === 6 ? 2 : (s === 3 || s === 4 ? 1 : 0));
    if (gsz === 5) return [0, 0, 0, 1, 1, 2, 2, 2, 0][s] != null && s <= 8 ? [0, 0, 0, 1, 1, 2, 2, 2, 0][s] : null;
    if (gsz === 2) return s <= 2 ? Math.min(s, 1) : null;
  } else if (cand === 2) {
    if (gsz === 2) return s <= 2 ? (s <= 1 ? 0 : 1) : null;
    if (gsz === 3) return [0, 1, 0, 1, 1][s] != null && s <= 4 ? [0, 1, 0, 1, 1][s] : null;
    if (gsz === 4) return s <= 6 ? [1, 0, 0, 0, 1, 1, 1][s] : null;
    if (gsz === 5) return s <= 8 ? [0, 0, 0, 0, 1, 1, 1, 1, 0][s] : null;
  } else if (cand === 4) {
    if (gsz === 3) return s <= 4 ? MIX_T.c4g3[s] : null;
    if (gsz === 4) return s <= 6 ? MIX_T.c4g4[s] : null;
    if (gsz === 5) return s <= 8 ? MIX_T.c4g5[s] : null;
    if (gsz === 2) return s <= 2 ? Math.min(s, 2) : null;
  } else if (cand === 5) {
    if (gsz === 3) return s <= 4 ? MIX_T.c5g3[s] : null;
    if (gsz === 4) return s <= 6 ? MIX_T.c5g4[s] : null;
    if (gsz === 5) return s <= 8 ? MIX_T.c5g5[s] : null;
    if (gsz === 2) return s <= 2 ? Math.min(s, 2) : null;
  }
  return null;
}

function mixGradeOf(no) { return GRADE_ORDER.indexOf(monOf(no).grade); }
function mixElemOf(no) { return MIX_EL.indexOf(monOf(no).element); }

/* 성공/실패 결과 몬스터 번호. 규칙상 항상 정해진다(1,536쌍 × 성공/실패 검증 완료). */
function mixResultNo(noA, noB, success) {
  const gA = mixGradeOf(noA), tA = mixElemOf(noA), tB = mixElemOf(noB);
  if (gA < 0 || tA < 0 || tB < 0) return null;
  const gt = success ? Math.min(5, gA + 1) : Math.max(0, gA - 1);
  const tt = MIX_TYPE_SUM[tA + tB];
  const cand = MIX_GROUPS[gt + ':' + tt] || [];
  const ga = MIX_GROUPS[gA + ':' + tA] || [];
  const gb = MIX_GROUPS[gA + ':' + tB] || [];
  if (!cand.length || !ga.length || !gb.length) return null;
  const s = Math.max(0, ga.indexOf(noA)) + Math.max(0, gb.indexOf(noB));
  const k = mixPick(cand.length, ga.length, s);
  if (k == null || k >= cand.length) return null;
  return cand[k];
}

/* 표시 확률 (%) — `Game_Monster_Mix_Percent` 0x45a680: 등급별 기본 × 조합석 배율(정수 나눗셈), 100 클램프.
   조합석은 아이템 type 7 · sub 4(행운의보석)=×170/100, sub 5(신의보석)=×220/100 일 때만 붙는다(asm 0x5a6xx). */
function mixChancePct(gradeIdx, jewelKey) {
  const base = MIX_BASE_PCT[gradeIdx] || 0;
  const mul = (jewelKey && MIX_JEWEL[jewelKey]) ? MIX_JEWEL[jewelKey].mul : 100;
  return Math.min(100, Math.trunc((base * mul) / 100));
}
/* 판정용 확률 — Mix_Percent() + 숨은 가산(위 MIX_BONUS). 가산이 붙으면 msg.fxt 557 문구를 돌려준다. */
function mixBonusPct(gradeIdx) {
  const C = MIX_BONUS_C | 0;
  const tier = C ? Math.trunc((C - 1) / 30) + 1 : 1;
  if (Math.floor(Math.random() * 100) < tier * 10) {
    const row = MIX_BONUS[Math.min(tier, 8) - 1] || MIX_BONUS[0];
    return row[clamp(gradeIdx | 0, 0, 5)] | 0;
  }
  return 0;
}
/* `Ball_stdSet` 로 넘기는 지능(+0x2e) — asm 0x5f464~0x5f6d6:
   두 재료 모두 0 보다 크면 **둘 중 하나를 무작위로**, 한쪽만 크면 **큰 쪽**, 둘 다 0 이면 0(넘기지 않음). */
function mixAbOf(a, b) {
  const x = (a && a.ab > 0) ? (a.ab | 0) : 0;
  const y = (b && b.ab > 0) ? (b.ab | 0) : 0;
  if (x > 0 && y > 0) return Math.random() < 0.5 ? x : y;
  return Math.max(x, y);
}
/* 조합 결과 개체 — `Ball_stdSet`(0x2a0f0) 스택인자로 재료의 +0x2b(강화)·+0x28(교감도)·+0x2a(특수변형)·+0x2e(지능)를
   물려받고, 이어지는 `Ball_stdInit(-1,100,100,100,100)` 이 허기 100·HP·SP 100% 로 채운다(asm 0x5f77c~0x5f7d2).
   · 강화 = 두 재료 평균(내림, 0x2b)             · 교감도 = 두 재료 평균(내림, 0x28)
   · 특수변형 = **A(첫 칸)** 가 각성이면 3(0x2a)   · 지능 = mixAbOf()
   이전 구현은 강화 max·지능 무작위·feel 0 이었다. */
function mixMakeResult(A1, B1, resNo) {
  const resMon = monOf(resNo || A1.no);
  const lv = Math.max(1, Math.floor(((A1.lv || 1) + (B1.lv || 1)) / 2));
  const plus = Math.floor(((A1.plus | 0) + (B1.plus | 0)) / 2);
  const feel = Math.floor(((A1.feel | 0) + (B1.feel | 0)) / 2);
  const sv = A1.sv ? 3 : 0;
  const ab = mixAbOf(A1, B1);
  const nm = { no: resMon.no, lv, hp: 0, exp: 0, plus, nick: nickname(resMon.no), ab, feel, sv, sp: null, st: {}, eq: 0, ps: mixPassive(A1, B1, resMon.no) };
  nm.hp = maxHp(nm); nm.sp = maxSp(nm);
  return nm;
}
/* ⑫·⑬ 조합 패시브 계승 — `Game_Monster_Mix_Passive_Proc` 0x5ce1c + `_Sort` 0x5cd4c
   두 재료의 6+6 슬롯을 병합해 **상위 2개**만 넘긴다.
     · 같은 종류(레코드 rec[0] = 패시브 종류 id)면 레벨이 높은 쪽을 남긴다(asm 0x5cf34 비교)
     · 다른 종류면 item_skill 레코드의 등급(+0x84)이 높은 순, 등급이 같으면 레벨이 높은 순(asm 0x5cfa4~0x5cf42)
   결과 개체의 슬롯 0·1 에 그 두 개가 들어가고 나머지는 비어 있다. */
function mixPassive(A1, B1, no) {
  const merged = {};
  [A1, B1].forEach((src) => {
    const ps = src && Array.isArray(src.ps) ? src.ps : psDefault(src && src.no);
    for (let i = 0; i < PS_SLOTS; i++) {
      const p = ps[i]; if (!p) continue;
      const id = p[0] | 0, lv = p[1] | 0;
      if (lv <= 0 || !PSK[id]) continue;
      const t = PSK[id].t;
      if (!merged[t] || merged[t].lv < lv) merged[t] = { id, lv, t, g: PSK[id].g | 0 };
    }
  });
  const list = Object.keys(merged).map((k) => merged[k]);
  list.sort((a, b) => (b.g - a.g) || (b.lv - a.lv) || (a.t - b.t));
  const out = [];
  for (let i = 0; i < PS_SLOTS; i++) out.push([0, 0]);
  list.slice(0, 2).forEach((e, i) => { out[i] = [e.id, e.lv]; });
  return out;
}

/* ================================================= 도감 칸 등급 배지 (V1.6.3)
   제보: "또 갓은 반이 잘려있네" — 실기기(iPhone) 스크린샷 픽셀 측정으로 원인을 확정했다.
     · 배지는 `<span class="g">갓</span>` 한 글자였고, 상자 크기를 CSS `line-height:normal` 에 맡겼다.
     · 이 픽셀폰트(Gul08)의 세로 메트릭은 브라우저마다 다르다 — 크롬은 줄높이 16.9px 라 상자 안에
       글자가 다 들어갔지만, **사파리는 줄높이 11px** 로 잡혔다(제보 스크린샷: 검은 배지 상자 높이 20px,
       글자 잉크는 302~319px = 17px). 그래서 받침(갓의 ㅅ·언의 ㄴ·스의 ㅡ)이 상자 **아래로 삐져나왔고**,
       상자 밖으로 나간 아래쪽 획은 칸 배경(어두운 남색)과 겹쳐 사라져 글자가 반쯤 잘린 것처럼 보였다.
       → 등급 중 '갓'만 유난히 심했던 이유: 받침 ㅅ 이 글자 격자의 맨 아래 3줄을 차지한다.
     · 겹쳐서, 앱이 0.94 같은 **소수 배율**로 축소되므로 12px 글자의 1px 획이 기기 픽셀 사이로 떨어져
       얇은 획(ㅅ 오른쪽)이 더 흐려졌다(V1.6.2 포획 스프라이트와 같은 문제).
   수정: 상자 크기와 글자 위치를 폰트 메트릭에서 떼어낸다.
     ① 배지 상자는 CSS 로 14×16 고정(칸 테두리에서 3px 안쪽) — 브라우저가 줄높이를 어떻게 잡든 변하지 않는다.
     ② 글자는 **10×13 픽셀 격자에 캔버스로 직접** 그린다. 기준선을 격자 y=11 로 고정하므로 잉크는 항상
        상자 안(위 1px·아래 2px 여유)에 들어온다. 기기 픽셀 정수 배율(K = round(dpr×appScale))로 그려
        1px 획이 사라지지 않는다(monCrisp 과 같은 방식).
   ============================================================================ */
function gradeChip(mon) {
  const GW = 10, GH = 13, BASE = 11;          /* Gul08 12px 한글: 잉크 10×10, 기준선 y=11 */
  /* 앱 배율은 Stage.scale 을 쓴다. 세로(회전) 화면에서는 #app 의 getBoundingClientRect().width 가
     회전한 바깥 사각형(414s)이라 offsetWidth(854) 로 나누면 0.46 같은 엉뚝한 값이 나온다(→ 배지가 0.7배로 줄어듦). */
  const appEl = document.getElementById('app');
  const appScale = (Stage && Stage.scale) ? Stage.scale
    : ((appEl && appEl.offsetWidth) ? (appEl.getBoundingClientRect().width / appEl.offsetWidth) : 1);
  const eff = Math.max(1, (window.devicePixelRatio || 1) * (appScale || 1));
  const K = Math.max(1, Math.round(eff));
  const box = el('<span class="g"></span>');
  box.setAttribute('data-grade', mon.grade || 'common');
  const cv = document.createElement('canvas');
  cv.className = 'gcv';
  cv.width = GW * K; cv.height = GH * K;
  cv.style.width = (GW * K / eff) + 'px';
  cv.style.height = (GH * K / eff) + 'px';
  box.appendChild(cv);
  const draw = () => {
    const g = cv.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    g.font = (12 * K) + 'px Gul08, ui-monospace, monospace';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.fillStyle = GRADE_COLOR[mon.grade] || '#cfe6ff';
    g.fillText(String(mon.gradeKr || '?').charAt(0), 0, BASE * K);
  };
  draw();
  /* 웹폰트가 아직 안 붙었으면 자리표시 글꼴로 그려지므로, 폰트 준비 뒤 한 번 더 그린다 */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  return box;
}

const Panels = {
  open(name) {
    $('#panel').classList.remove('hide');
    $('#pBody').innerHTML = '';
    Audio2.sfx('select');
    const alias = { bag: 'item', menu: 'option', net: 'net' };
    this.cur = alias[name] || name;
    this.tabbar();
    if (PTITLE[this.cur]) $('#pTitle').textContent = PTITLE[this.cur];
    const fn = this[this.cur];
    if (fn) fn.call(this);
    else this.option();
    $('#pBody').scrollTop = 0;
  },

  tabbar() {
    const tb = $('#tabbar');
    if (!tb) return;
    tb.innerHTML = '';
    TABS.forEach(([k, lb]) => {
      const on = this.cur === k;
      const b = document.createElement('button');
      b.dataset.tab = k;
      b.appendChild(spDiv('tab_' + k + (on ? '_on' : '_off')));
      const l = document.createElement('span'); l.className = 'lb'; l.textContent = lb;
      b.appendChild(l);
      if (on) b.classList.add('on');
      b.onclick = () => { Audio2.sfx('select'); this.open(k); };
      tb.appendChild(b);
    });
  },

  dex() {
    $('#pTitle').textContent = '도감';
    const caught = Object.values(S.dex).filter((d) => d.caught).length;
    const seen = Object.values(S.dex).filter((d) => d.seen).length;
    $('#pSub').textContent = '발견 ' + seen + ' · 포획 ' + caught + ' / 132';
    const body = $('#pBody');
    const f = el('<div class="dex-filter">' + ['all', 'caught', 'seen', 'water', 'fire', 'wood', 'wind', 'light', 'dark']
      .map((k) => '<button data-k="' + k + '"' + (k === 'all' ? ' class="on"' : '') + '>' + (EL_KR[k] || { all: '전체', caught: '포획', seen: '발견' }[k]) + '</button>').join('') + '</div>');
    const grid = el('<div class="dex-grid"></div>');
    const draw = (k) => {
      grid.innerHTML = '';
      MON.forEach((mon) => {
        const d = S.dex[mon.no] || {};
        if (k === 'caught' && !d.caught) return;
        if (k === 'seen' && !d.seen) return;
        if (EL_KR[k] && mon.element !== k) return;
        const cell = el('<div class="dex-cell' + (d.seen ? '' : ' locked') + '"></div>');
        cell.appendChild(monCanvas(mon.no, false, 52, 0, 0));
        cell.appendChild(el('<span>No.' + String(mon.no).padStart(3, '0') + '</span>'));
        cell.appendChild(el('<b>' + (d.seen ? mon.name : '???') + '</b>'));
        cell.appendChild(gradeChip(mon));   /* V1.6.3 — 글자 대신 캔버스(폰트 메트릭과 무관) */
        cell.onclick = () => { if (d.seen) this.detail(mon.no); };
        grid.appendChild(cell);
      });
    };
    draw('all');
    f.querySelectorAll('button').forEach((b) => {
      b.onclick = () => { f.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); draw(b.dataset.k); };
    });
    body.appendChild(f); body.appendChild(grid);
  },

  detail(no) {
    const mon = monOf(no);
    const d = S.dex[no] || {};
    $('#detail').classList.remove('hide');
    const box = $('#detailBody');
    box.innerHTML = '';
    const cv = monCrisp(no, 92, 96);   /* V1.4.4 — 정수 배율, 흐림 없음 */
    const head = el('<div class="d-hero"></div>');
    head.appendChild(cv);
    head.appendChild(el('<div><h3>' + mon.name + ' <span class="tag el-' + mon.element + '">' + EL_KR[mon.element] + '</span></h3>' +
      '<p>No.' + String(no).padStart(3, '0') + ' · <b style="color:' + GRADE_COLOR[mon.grade] + '">' + (GRADE_WORD[mon.grade] || mon.gradeKr) + '</b>' +
      (d.caught ? ' · 포획 완료' : d.seen ? ' · 목격' : ' · 미발견') + '</p>' +
      '<p>전용 기술 · ' + (mon.skill || '없음') + '</p></div>'));
    box.appendChild(head);
    const dl = el('<dl class="d-grid">' +
      '<dt>HP</dt><dd>' + mon.hp + '</dd><dt>공격</dt><dd>' + mon.atk + '</dd>' +
      '<dt>방어</dt><dd>' + mon.defense + '</dd><dt>스피드</dt><dd>' + mon.spd + '</dd></dl>');
    box.appendChild(dl);
    // animation preview
    /* V1.4.4 — 160×120 고정 캔버스에 소수 배율 + 고품질 보간으로 그리던 것을 바꿨다.
       (21×31 스프라이트를 3.6배로 늘려 blur → 사용자가 본 "깨진 그림")
       이제 스프라이트 원본 크기의 정수 배율 비트맵을 만들어 1:1 로 보여 준다. */
    const sec = el('<div class="d-sec"><h4>원작 애니메이션</h4></div>');
    const animBox = el('<div class="d-anim"></div>');
    const ac = document.createElement('canvas');
    const acs = monCrispScale(no, 196, 132);
    ac.width = acs.w * acs.k; ac.height = acs.h * acs.k;
    animBox.appendChild(ac);
    sec.appendChild(animBox);
    box.appendChild(sec);
    if (this._detailTimer) { clearInterval(this._detailTimer); this._detailTimer = 0; }
    {
      const fl = monSlotFrames(no);
      const g = ac.getContext('2d');
      let fi = 0;
      const draw = () => {
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, ac.width, ac.height);
        if (!fl) { drawNoArt(g, ac.width, 0, 0, ac.width, ac.height); return; }
        const f = fl[fi % fl.length];
        g.drawImage(IMG.mon, f[0], f[1], f[2], f[3], 0, 0, ac.width, ac.height);
      };
      draw();
      this._detailTimer = setInterval(() => {
        if ($('#detail').classList.contains('hide')) {
          clearInterval(this._detailTimer); this._detailTimer = 0; return;
        }
        fi++; draw();
      }, 140);
    }
    const close = el('<button class="d-close">닫기</button>');
    close.onclick = () => {
      $('#detail').classList.add('hide');
      if (this._detailTimer) { clearInterval(this._detailTimer); this._detailTimer = 0; }
    };
    box.appendChild(close);
  },

  /* ================================================================
     몬스터 리스트 — 파티 편성 (V1.2.2)
     포획은 보관함에만 넣고, 파티는 여기서 사용자가 직접 [편성]/[교체]를 눌러야 바뀐다.
       ① 위: 파티 3칸 (탭하면 '편성할 자리'로 선택)
       ② 아래: 보관함 목록 — [편성] 을 누르면 선택한 자리(없으면 첫 빈 자리)에 들어간다.
          파티가 꽉 차 있으면 '어느 몬스터와 교체할지'를 물어본 뒤에만 바꾼다.
     ================================================================ */
  party() {
    if (!Array.isArray(S.box)) S.box = [];
    const ps = S.party, bx = S.box;
    if (this._pslot != null && this._pslot > 2) this._pslot = null;
    $('#pTitle').textContent = '몬스터 리스트';
    $('#pSub').textContent = '파티 ' + ps.length + '/3 · 보유 ' + (ps.length + bx.length) + '/63';
    const body = $('#pBody');
    body.innerHTML = '';

    const act = el('<div style="display:flex;gap:4px;margin-bottom:5px"></div>');
    const cb = el('<button class="mini-btn dark" style="flex:1;height:24px">몬스터 조합</button>');
    cb.onclick = () => { Audio2.sfx('select'); this.open('combine'); };
    act.appendChild(cb);
    const db = el('<button class="mini-btn" style="flex:1;height:24px">도감</button>');
    db.onclick = () => this.open('dex');
    act.appendChild(db);
    body.appendChild(act);

    /* ---------- ① 파티 3칸 ---------- */
    body.appendChild(el('<div class="sect-t">파티 — 전투에 나설 3마리 <small style="color:#7f9daa">(칸을 누르면 편성할 자리로 선택)</small></div>'));
    const slots = el('<div class="pt-slots"></div>');
    for (let i = 0; i < 3; i++) {
      const m = ps[i];
      const card = el('<button class="pt-slot' + (m ? '' : ' empty') + (this._pslot === i ? ' sel' : '') + '"></button>');
      if (m) {
        card.appendChild(monCanvas(m.no, false, 56, 0, 0));
        card.appendChild(el('<div class="pt-nm">' + monOf(m.no).name + (i === 0 ? ' <b>선두</b>' : '') + '</div>'));
        card.appendChild(el('<div class="pt-sub">Lv.' + m.lv + ' · HP ' + Math.max(0, m.hp) + '/' + maxHp(m) + '</div>'));
      } else {
        card.appendChild(el('<div class="pt-empty">빈 자리<br><small>아래 목록에서 편성</small></div>'));
      }
      card.onclick = () => {
        Audio2.sfx('select');
        this._pslot = (this._pslot === i) ? null : i;
        this.party();
      };
      slots.appendChild(card);
    }
    body.appendChild(slots);

    /* 파티원 조작 (선두 / 빼기) */
    if (ps.length) {
      const pr = el('<div class="pt-acts"></div>');
      ps.forEach((m, i) => {
        const row = el('<div class="pt-act"></div>');
        row.appendChild(el('<span class="pt-act-nm">' + (i === 0 ? '★ ' : '') + monOf(m.no).name + '</span>'));
        const lead = el('<button class="mini-btn dark" style="height:22px">선두로</button>');
        lead.disabled = i === 0;
        lead.style.opacity = i === 0 ? .45 : 1;
        lead.onclick = () => {
          if (i === 0) return;
          Audio2.sfx('select');
          const [x] = ps.splice(i, 1); ps.unshift(x);
          save(); this.party(); UI.hud();
        };
        row.appendChild(lead);
        const out = el('<button class="mini-btn dark" style="height:22px">빼기</button>');
        out.onclick = () => {
          if (ps.length <= 1) return UI.topToast('파티에는 최소 1마리가 있어야 합니다');
          if (bx.length >= 60) return UI.topToast('보관함이 가득 찼습니다');
          Audio2.sfx('select');
          const [x] = ps.splice(i, 1);
          bx.push(x);
          if (this._pslot === i) this._pslot = null;
          save(); this.party(); UI.hud();
        };
        row.appendChild(out);
        pr.appendChild(row);
      });
      body.appendChild(pr);
    }

    /* ---------- 교체 대상 선택 (파티가 꽉 찼을 때만) ---------- */
    if (this._swapTarget != null && bx[this._swapTarget]) {
      const tm = bx[this._swapTarget];
      const box = el('<div class="pt-swap"></div>');
      box.appendChild(el('<div class="pt-swap-h">' + monOf(tm.no).name + ' — 어느 몬스터와 교체할까요?</div>'));
      ps.forEach((m, i) => {
        const b = el('<button class="mini-btn" style="width:100%;height:26px;margin-top:3px">' + monOf(m.no).name + ' (Lv.' + m.lv + ') 와 교체</button>');
        b.onclick = () => {
          Audio2.sfx('select');
          this.swapInto(this._swapTarget, i);
        };
        box.appendChild(b);
      });
      const cancel = el('<button class="mini-btn dark" style="width:100%;height:24px;margin-top:4px">취소</button>');
      cancel.onclick = () => { this._swapTarget = null; Audio2.sfx('select'); this.party(); };
      box.appendChild(cancel);
      body.appendChild(box);
    }

    /* ---------- ② 보관함 ---------- */
    body.appendChild(el('<div class="sect-t">보관함 — 포획한 몬스터 <small style="color:#7f9daa">' + bx.length + '마리</small></div>'));
    if (!bx.length) {
      body.appendChild(el('<div class="t2" style="color:#66789b;font-size:12px;line-height:1.6">보관함이 비어 있습니다. 상점에서 몬스터볼을 사서 야생 몬스터를 잡아보세요.<br>포획한 몬스터는 이 목록에만 들어가고, 파티는 [편성]을 눌렀을 때만 바뀝니다.</div>'));
    }
    bx.forEach((m, bi) => {
      const mon = monOf(m.no);
      const row = el('<div class="row"></div>');
      row.appendChild(monCanvas(m.no, false, 46, 0, 0));
      const g2 = el('<div class="grow"><div class="t1">' + mon.name + ' <small>Lv.' + m.lv + '</small>' +
        '<span class="tag el-' + mon.element + '">' + EL_KR[mon.element] + '</span>' +
        (m.hp <= 0 ? '<span class="tag" style="color:#ff8f8f">기절</span>' : '') + '</div>' +
        '<div class="t2">HP ' + Math.max(0, m.hp) + '/' + maxHp(m) + '</div>' +
        '<div class="mini-bar"><i class="hp-fill" style="width:' + Math.round(Math.max(0, m.hp) / maxHp(m) * 100) + '%"></i></div></div>');
      row.appendChild(g2);
      const put = el('<button class="btn small">편성</button>');
      put.onclick = () => { Audio2.sfx('select'); this.placeFromBox(bi); };
      row.appendChild(put);
      const det = el('<button class="btn small">상세</button>');
      det.onclick = () => { Audio2.sfx('select'); this.monDetail(ps.length + bi); };
      row.appendChild(det);
      body.appendChild(row);
    });
  },

  /* 보관함 bi번 몬스터를 파티에 편성한다 — 사용자가 버튼을 눌렀을 때만 호출된다 */
  placeFromBox(bi) {
    const bx = S.box, ps = S.party;
    const mon = bx[bi];
    if (!mon) return;
    let slot = this._pslot;
    if (slot == null) slot = [0, 1, 2].find((i) => !ps[i]);
    if (slot == null) {
      /* 파티가 꽉 참 → 교체할 파티원을 반드시 고르게 한다 */
      this._swapTarget = bi;
      this.party();
      return;
    }
    this._swapTarget = null;
    const i = bx.indexOf(mon);
    if (i >= 0) bx.splice(i, 1);
    if (slot >= ps.length) {
      ps.push(mon);
    } else {
      const old = ps[slot];
      ps[slot] = mon;
      if (old) bx.push(old);
    }
    this._pslot = null;
    save(); this.party(); UI.hud();
    UI.topToast(josa(monOf(mon.no).name, '이') + ' 파티 ' + (slot + 1) + '번 자리에 편성되었습니다');
  },

  /* 보관함 _swapTarget 몬스터와 파티 slot번 몬스터를 교체 */
  swapInto(bi, slot) {
    const bx = S.box, ps = S.party;
    const mon = bx[bi], old = ps[slot];
    if (!mon || slot == null || slot >= ps.length) { this._swapTarget = null; this.party(); return; }
    bx.splice(bi, 1);
    ps[slot] = mon;
    if (old) bx.push(old);
    this._swapTarget = null; this._pslot = null;
    save(); this.party(); UI.hud();
    UI.topToast(josa(monOf(mon.no).name, '을') + ' 파티 ' + (slot + 1) + '번 자리에 교체했습니다');
  },

  bag() {
    $('#pTitle').textContent = '가방';
    $('#pSub').textContent = S.gold + 'G';
    const body = $('#pBody');
    body.innerHTML = '';
    const names = ITEM_NM;
    Object.keys(names).forEach((k) => {
      body.appendChild(el('<div class="row"><div class="grow"><div class="t1">' + names[k] + '</div><div class="t2">보유 ' + (S.items[k] || 0) + '개</div></div></div>'));
    });
    body.appendChild(el('<div class="sect-t">기록</div>'));
    body.appendChild(el('<div class="row"><div class="grow"><div class="t1">걸음 수</div><div class="t2">' + (S.steps || 0) + ' 걸음</div></div></div>'));
    body.appendChild(el('<div class="row"><div class="grow"><div class="t1">진행</div><div class="t2">CH.' + S.ch + ' · 클리어 ' + Object.keys(S.cleared).length + '/6</div></div></div>'));
  },

  quest() {
    $('#pTitle').textContent = '퀘스트';
    const all = QS.all();
    const active = all.filter((q) => QS.st(q.id) === 1).length;
    $('#pSub').textContent = '진행 ' + active + ' · 완료 ' + all.filter((q) => QS.st(q.id) >= 2).length + ' / 전체 ' + all.length;
    const body = $('#pBody');
    body.innerHTML = '';
    /* V1.4.2 — 창 맨 위에 '지금 할 일' 카드: 이번 챕터에서 어디로 가서 무엇을 하는지 */
    try {
      const gd = QS.goal();
      if (gd && !gd.cleared) {
        const card = el('<div class="q-guide"></div>');
        card.appendChild(el('<div class="qg-h">지금 할 일 · CH.' + gd.ch.id + ' ' + gd.ch.name + '</div>'));
        card.appendChild(el('<div class="qg-b">' + gd.ch.goal + '</div>'));
        let line = '';
        if (gd.here) {
          line = (gd.spot ? gd.spot.side : '북쪽') + '에서 ' + (gd.g ? gd.g.name : '수호자') +
            (gd.g ? ' Lv.' + gd.g.level : '') + '에게 말을 걸면 결투가 시작됩니다.';
        } else if (gd.path.length > 1) {
          line = QS.arrowGlyph(gd.dir) + ' ' + QS.dirWord(gd.dir) + '으로 → ' + gd.nextName +
            (gd.steps > 1 ? ' · ' + gd.targetName + '까지 ' + gd.steps + '지역' : '');
          line += '<br>필드 가장자리 노란 화살표와 지도의 노란 테두리를 따라가면 됩니다.';
        }
        if (line) card.appendChild(el('<div class="qg-s">' + line + '</div>'));
        if (gd.path.length > 1) {
          const rt = el('<div class="route"></div>');
          gd.path.forEach((a, i) => {
            if (i) rt.appendChild(el('<em>▶</em>'));
            rt.appendChild(el('<span class="' + (i === gd.path.length - 1 ? 'go' : '') + '">' + (MK.maps[a] ? MK.maps[a].name : ('#' + a)) + '</span>'));
          });
          card.appendChild(rt);
        }
        body.appendChild(card);
      }
    } catch (e) { }
    if (!this._qt) this._qt = (QS.activeId() != null ? QS.get(QS.activeId()).type : 'main');
    const tabs = el('<div class="q-tabs"></div>');
    [['main', 'MAIN', '메인 퀘스트'], ['guild', 'GUILD', '길드 퀘스트'], ['sub', 'SUB', '서브 퀘스트'], ['story', 'STORY', '스토리 여정']].forEach(([k, lb, kr]) => {
      const b = el('<button class="sitem">' + kr + '</button>');
      if (this._qt === k) b.classList.add('on');
      b.onclick = () => { this._qt = k; this._qsel = null; this.quest(); };
      tabs.appendChild(b);
    });
    body.appendChild(tabs);
    if (this._qt === 'story') { this.storyList(body); return; }

    const listBox = el('<div style="max-height:36vh;overflow:auto;margin-bottom:4px"></div>');
    body.appendChild(listBox);
    if (this._qsel == null) {
      const auto = all.find((x) => QS.st(x.id) === 1) || all.find((x) => x.type === this._qt && QS.avail(x));
      this._qsel = auto ? auto.id : null;
    }
    const list = all.filter((q) => q.type === this._qt);
    list.forEach((q, i) => {
      const st = QS.st(q.id), p = QS.prog(q.id), ok = QS.avail(q);
      const row = el('<div class="q-item' + (this._qsel === q.id ? ' on' : '') + (st >= 2 ? ' done' : '') + '"></div>');
      row.appendChild(spDiv('qic' + (i % 6) + (st === 1 ? '_on' : ok ? '_on' : '_off'), 'qi-icon'));
      const main = el('<div class="qi-main"></div>');
      main.appendChild(el('<div class="qi-t"><b>' + q.title + '</b><i>' + (st >= 2 ? '완료' : st === 1 ? p + '/' + q.count : ok ? '수주 가능' : 'CH.' + q.chapter) + '</i></div>'));
      main.appendChild(el('<div class="qi-s"><span>' + (q.place || '미지의 섬') + ' · ' + q.monster + '</span><span>' + (q.monster && QS.kind(q) === 'catch' ? '포획' : '퇴치') + '</span></div>'));
      if (st === 1) {
        const pr = el('<div class="qi-prog"><i style="width:' + Math.min(100, Math.round(p / q.count * 100)) + '%"></i></div>');
        main.appendChild(pr);
      }
      row.appendChild(main);
      row.onclick = () => { Audio2.sfx('select'); this._qsel = q.id; this.quest(); };
      listBox.appendChild(row);
    });

    const q = this._qsel != null ? QS.get(this._qsel) : (QS.all().find((x) => QS.st(x.id) === 1 && x.type === this._qt) || null);
    if (q) body.appendChild(this.qdetail(q));
  },

  /* 원작 62개 스토리 이벤트 목록 — 지금 할 일과 목적지, 진행 카운트 */
  storyList(body) {
    const c = STORY.cur();
    if (c) {
      const box = el('<div class="q-detail" style="margin-bottom:6px"></div>');
      box.appendChild(el('<h3><span>' + (c.i + 1) + '. ' + c.e[0] + '</span><span style="font-size:12px;color:#ffd23e">진행 중</span></h3>'));
      box.appendChild(el('<div class="qd-desc">' + (c.e[1] || '') + '</div>'));
      box.appendChild(el('<div class="qd-sec">목표</div>'));
      const p = STORY.progress(c.i), n = STORY.need(c.i);
      box.appendChild(el('<div class="qd-line"><b>' + String(c.e[2] || '목적지에서 몬스터 처치').split(' 0/')[0] + '</b><span style="color:#8fd6ff">' + p + ' / ' + n + '</span></div>'));
      box.appendChild(el('<div class="qd-sec">목적지</div>'));
      box.appendChild(el('<div class="qd-line">' + STORY.where(c.i) + '</div>'));
      const go = el('<button class="sitem" style="margin-top:6px;width:100%">이 목적지로 길 안내</button>');
      go.onclick = () => {
        const a = STORY.areas(c.i);
        if (!a.length) { UI.topToast('이 이벤트는 목적지가 따로 없다'); return; }
        S.gq = a[0]; save();
        const path = QS.route(a[0]);
        if (!path.length) { UI.topToast('목적지 · ' + STORY.where(c.i) + ' (다른 지역이라 지도에서 확인)'); return; }
        if (path.length === 1) { UI.topToast('지금 여기가 목적지다 · ' + STORY.where(c.i)); return; }
        const nxt = path[1], cur = MK.maps[S.area], nm = MK.maps[nxt];
        let d = '';
        if (cur) {
          if (cur.n === nxt) d = '북쪽'; else if (cur.s === nxt) d = '남쪽';
          else if (cur.e === nxt) d = '동쪽'; else if (cur.w === nxt) d = '서쪽';
        }
        UI.topToast('목적지까지 ' + (path.length - 1) + '칸 · ' + (d ? d + ' ' : '') + (nm ? nm.name : '') + ' 방면');
      };
      box.appendChild(go);
      body.appendChild(box);
    }
    const listBox = el('<div style="max-height:32vh;overflow:auto"></div>');
    CHAIN.forEach((e, i) => {
      const st = (S.st | 0) > i ? 2 : (S.st | 0) === i ? 1 : 0;
      const row = el('<div class="q-item' + (st === 1 ? ' on' : '') + (st === 2 ? ' done' : '') + '"></div>');
      const main = el('<div class="qi-main"></div>');
      main.appendChild(el('<div class="qi-t"><b>' + (i + 1) + '. ' + e[0] + '</b><i>' + (st === 2 ? '완료' : st === 1 ? '진행 중' : '잠김') + '</i></div>'));
      main.appendChild(el('<div class="qi-s"><span>' + (e[2] || e[1] || '').slice(0, 28) + '</span><span>' + STORY.where(i) + '</span></div>'));
      row.appendChild(main);
      listBox.appendChild(row);
    });
    body.appendChild(listBox);
  },

  qdetail(q) {
    const st = QS.st(q.id), p = QS.prog(q.id);
    const d = el('<div class="q-detail"></div>');
    d.appendChild(el('<h3><span>' + q.title + '</span><span style="font-size:12px;color:' + (st >= 2 ? '#7ff0a8' : '#ffd23e') + '">' + (st === 3 ? '보상 완료' : st === 2 ? '달성' : st === 1 ? '진행 중' : '미수락') + '</span></h3>'));
    d.appendChild(el('<div class="qd-desc">' + (q.desc || '') + '</div>'));
    d.appendChild(el('<div class="qd-sec">목표</div>'));
    d.appendChild(el('<div class="qd-line"><b>' + q.objective.replace(/ 0\/\d+/, '') + '</b><span style="color:#8fd6ff">' + p + ' / ' + q.count + '</span></div>'));
    d.appendChild(el('<div class="qd-sec">위치</div>'));
    const where = MK.maps[q.restored] ? MK.maps[q.restored].name : '-';
    d.appendChild(el('<div class="qd-line">원작 <b>' + (q.place || '미지의 섬') + '</b> · 이 게임 <b>' + where + '</b> (CH.' + q.chapter + ')</div>'));
    const path = QS.route(q.restored);
    if (path.length) {
      const rt = el('<div class="route"></div>');
      path.forEach((a, i) => {
        if (i) rt.appendChild(el('<em>▶</em>'));
        const nm = MK.maps[a] ? MK.maps[a].name : ('#' + a);
        rt.appendChild(el('<span class="' + (i === path.length - 1 ? 'go' : '') + '">' + nm + '</span>'));
      });
      d.appendChild(rt);
      const stp = QS.nextStep(q);
      d.appendChild(el('<div class="qd-line" style="margin-top:3px;color:#9fc7e8">' + (stp ? '지금은 ' + QS.dirWord(stp.dir) + ' · ' + stp.name + '으로' : '현재 위치가 목표 지역입니다') + '</div>'));
    }
    d.appendChild(el('<div class="qd-sec">보상</div>'));
    d.appendChild(el('<div class="qd-line"><b>' + q.gold + ' G</b><span>·</span><b>EXP ' + q.exp + '</b></div>'));
    const act = el('<div class="qd-act"></div>');
    if (st === 0) {
      const b = el('<button class="mini-btn dark">' + (QS.avail(q) ? '수락하기' : 'CH.' + q.chapter + ' 해금 후') + '</button>');
      b.onclick = () => { if (!QS.avail(q)) return UI.topToast('CH.' + q.chapter + '에 해금됩니다'); QS.accept(q.id); this.quest(); UI.hud(); };
      act.appendChild(b);
    } else if (st === 1) {
      const b = el('<button class="mini-btn dark">안내 시작</button>');
      b.onclick = () => { S.track = q.id; S.qp = S.qp || {}; save(); UI.hud(); this.quest(); UI.topToast('안내를 켰습니다 · 필드에 방향 표시'); };
      act.appendChild(b);
      const c = el('<button class="mini-btn">지도 보기</button>');
      c.onclick = () => this.open('world');
      act.appendChild(c);
    } else if (st === 2) {
      const b = el('<button class="mini-btn dark">보상 받기</button>');
      b.onclick = () => { QS.claim(q.id); this.quest(); };
      act.appendChild(b);
    } else {
      act.appendChild(el('<button class="mini-btn" disabled>완료</button>'));
    }
    d.appendChild(act);
    return d;
  },

  status() {
    const body = $('#pBody');
    const lead = S.party[0];
    $('#pSub').textContent = 'CH.' + S.ch + ' · ' + (MK.chapters.find((c) => c.id === S.ch) || {}).name;
    body.appendChild(el('<div class="sect-t">리더</div>'));
    if (lead) {
      const mon = monOf(lead.no);
      const row = el('<div class="row"></div>');
      row.appendChild(monCanvas(lead.no, false, 52, 0, 0));
      row.appendChild(el('<div class="grow"><div class="t1">' + mon.name + ' <small>Lv.' + lead.lv + '</small></div>' +
        '<div class="t2">HP ' + lead.hp + '/' + maxHp(lead) + ' · ' + EL_KR[mon.element] + ' · ' + mon.gradeKr + '</div>' +
        '<div class="t2">' + (mon.skill || '') + '</div></div>'));
      body.appendChild(row);
      /* ⑨ 6스탯을 원작 `Ball_stdBasic` 값으로 (HP = 최대HP `Ball_stdHPS`) */
      const st = (k) => statOf(mon, k, lead.lv, lead.plus, lead.ab, lead.sv, lead);
      const dl = el('<div class="d-grid"><dt>HP</dt><dd>' + maxHp(lead) + '</dd><dt>ATK</dt><dd>' + st('atk') + '</dd>' +
        '<dt>DEF</dt><dd>' + st('defense') + '</dd><dt>MATK</dt><dd>' + st('matk') + '</dd>' +
        '<dt>MDEF</dt><dd>' + st('mdef') + '</dd><dt>SPD</dt><dd>' + st('spd') + '</dd></dl>');
      body.appendChild(dl);
    }
    body.appendChild(el('<div class="sect-t">진행</div>'));
    body.appendChild(el('<div class="row"><div class="grow"><div class="t1">경험치</div><div class="t2">' + S.exp + ' / ' + expNeed(S.lv) + '</div></div></div>'));
    body.appendChild(el('<div class="row"><div class="grow"><div class="t1">걸음 수</div><div class="t2">' + (S.steps || 0) + ' 걸음</div></div></div>'));
    body.appendChild(el('<div class="row"><div class="grow"><div class="t1">도감</div><div class="t2">발견 ' + Object.values(S.dex).filter((d) => d.seen).length + ' · 포획 ' + Object.values(S.dex).filter((d) => d.caught).length + ' / 132</div></div></div>'));
    MK.chapters.forEach((c) => {
      body.appendChild(el('<div class="row" style="opacity:' + (S.cleared[c.id] || c.id === S.ch ? 1 : .55) + '"><div class="grow">' +
        '<div class="t1">CH.' + c.id + ' ' + c.name + ' <small>' + (S.cleared[c.id] ? '완료' : c.id === S.ch ? '진행 중' : '잠김') + '</small></div>' +
        '<div class="t2">' + c.goal + '</div></div></div>'));
    });
  },

  item() {
    const body = $('#pBody');
    body.innerHTML = '';
    $('#pTitle').textContent = '아이템';
    if (!this._icat) this._icat = 'all';
    const cats = [['all', '전체'], ['heal', '회복'], ['ball', '포획'], ['material', '재료'], ['quest', '퀘스트']];
    const tabs = el('<div class="it-tabs"></div>');
    cats.forEach(([k, lb]) => {
      const b = el('<button>' + lb + '</button>');
      if (this._icat === k) b.classList.add('on');
      b.onclick = () => { this._icat = k; this._isel = 0; Audio2.sfx('select'); this.item(); };
      tabs.appendChild(b);
    });
    body.appendChild(tabs);
    const healCats = ['hp', 'sp', 'full', 'cure', 'fullcure', 'revive', 'boost', 'plus'];
    const list = (MKI.items || []).filter((it) => {
      const n = S.items[it.k] || 0;
      if (this._icat === 'all') return n > 0;
      if (n <= 0 && !(this._icat === 'material')) return false;
      return this._icat === 'heal' ? healCats.indexOf(it.cat) >= 0 : it.cat === this._icat;
    });
    $('#pSub').textContent = '가방 ' + list.length + '종 · ' + S.gold + ' G';
    this._ilist = list;
    const grid = el('<div class="it-grid"></div>');
    list.forEach((it, i) => {
      const n = S.items[it.k] || 0;
      const cell = el('<div class="it-slot' + (n ? '' : ' empty') + (i === (this._isel || 0) ? ' on' : '') + '"></div>');
      cell.appendChild(itmDiv(it.k, 'slot-ic'));
      cell.appendChild(el('<b>×' + n + '</b>'));
      cell.appendChild(el('<em>' + it.name + '</em>'));
      cell.onclick = () => { this._isel = i; Audio2.sfx('select'); this.item(); };
      grid.appendChild(cell);
    });
    if (!list.length) grid.appendChild(el('<div class="it-none">이 분류의 아이템이 없습니다.<br>상점(NET)에서 사거나 야생 몬스터를 잡아 얻으세요.</div>'));
    body.appendChild(grid);

    const cur = list[Math.min(this._isel || 0, Math.max(0, list.length - 1))];
    if (cur) {
      const d = el('<div class="it-desc"></div>');
      const nm = el('<div class="nm"></div>');
      nm.appendChild(itmDiv(cur.k, 'big'));
      nm.appendChild(el('<span>' + cur.name + ' × ' + (S.items[cur.k] || 0) + '</span>'));
      d.appendChild(nm);
      d.appendChild(el('<div class="tx">' + cur.desc + '</div>'));
      d.appendChild(el('<div class="ef">◆ ' + itemEffectText(cur) + '</div>'));
      body.appendChild(d);
      if (cur.use) {
        const use = el('<button class="mini-btn" style="margin-top:5px;width:100%;height:30px;background:linear-gradient(#ffe6a8,#d8a94a);color:#3a2408;border-color:#8c6a22;font-weight:bold">' + cur.name + ' 사용</button>');
        use.onclick = () => { if (!S.items[cur.k]) { UI.topToast('아이템이 없다'); return; } Audio2.sfx('select'); this.usePick(cur.k); };
        body.appendChild(use);
      }
      if (cur.cat === 'material' || cur.cat === 'quest') {
        const sell = el('<button class="mini-btn dark" style="margin-top:5px;width:100%;height:26px">상점에 팔기 · ' + cur.price + ' G</button>');
        sell.onclick = () => {
          if (!S.items[cur.k]) { UI.topToast('아이템이 없다'); return; }
          S.items[cur.k] -= 1; S.gold += cur.price;
          Acq.add('gold', '+ ' + cur.price + ' G (판매)', 'gold');
          Audio2.sfx('select'); save(); UI.hud(); this.item();
        };
        body.appendChild(sell);
      }
    }
    body.appendChild(el('<div class="it-gold"><span>골드</span><b>' + S.gold + '</b></div>'));
  },

  /* 아이템 사용 — 대상 몬스터 고르기 */
  usePick(k) {
    const it = ITEM[k];
    if (!it) return;
    const body = $('#pBody');
    body.innerHTML = '';
    $('#pTitle').textContent = it.name + ' 사용';
    $('#pSub').textContent = (S.items[k] || 0) + '개 · ' + itemEffectText(it);
    const list = S.party.concat(S.box);
    if (!list.length) { body.appendChild(el('<div class="it-none">사용할 몬스터가 없습니다.</div>')); return; }
    list.forEach((m, i) => {
      const mx = maxHp(m);
      const ok = it.cat === 'revive' ? m.hp <= 0 : m.hp > 0;
      const row = el('<div class="row"></div>');
      row.appendChild(monCanvas(m.no, false, 46, 0, 0));
      const g2 = el('<div class="grow"></div>');
      g2.appendChild(el('<div class="t1">' + monName(m) + ' <small>Lv.' + m.lv + '</small>' +
        (i >= S.party.length ? '<span class="tag" style="color:#7f8aa6">박스</span>' : '') +
        (m.hp <= 0 ? '<span class="tag" style="color:#ff8f8f">기절</span>' : '') + '</div>'));
      g2.appendChild(el('<div class="t2">HP ' + m.hp + ' / ' + mx + ' · SP ' + (m.sp == null ? maxSp(m) : m.sp) + ' / ' + maxSp(m) + '</div>'));
      g2.appendChild(el('<div class="mini-bar"><i style="width:' + Math.round(Math.max(0, m.hp) / mx * 100) + '%"></i></div>'));
      row.appendChild(g2);
      const b = el('<button class="btn small' + (ok ? '' : ' dim') + '">' + (ok ? '사용' : '대상 아님') + '</button>');
      b.onclick = () => {
        if (!ok) { UI.topToast(it.cat === 'revive' ? '기절한 몬스터에게만 쓸 수 있다' : '기절한 몬스터에게는 쓸 수 없다'); return; }
        if (!(S.items[k] > 0)) { UI.topToast('아이템이 없다'); return; }
        if (!applyItemToMon(it, k, m, null)) { UI.topToast('지금은 효과가 없다'); return; }
        S.items[k] -= 1;
        Audio2.sfx('levelup');   /* Ball_stdUseEx → EFC_mdaPlayEFFECT(128) — 회복·아이템 사용음 */
        UI.toast(it.name + ' 사용 · ' + monName(m) + ' ' + itemEffectText(it));
        save(); UI.hud();
        if ((S.items[k] || 0) > 0) this.usePick(k); else this.item();
      };
      row.appendChild(b);
      body.appendChild(row);
    });
    const back = el('<button class="mini-btn dark" style="margin-top:6px;width:100%;height:26px">가방으로 돌아가기</button>');
    back.onclick = () => this.item();
    body.appendChild(back);
  },

  /* 예전 진입점(포션 전용) 호환 */
  healPick() {
    if ((S.items.c0 || 0) > 0) return this.usePick('c0');
    return this.item();
  },

  itemDetail(i) {
    const it = (this._items || [])[i];
    if (!it) return;
    Pop.open('아이템 설명',
      '<div style="display:flex;gap:8px;align-items:center">' +
      '<span class="bigsp" data-sp2="' + it.ic + '"></span>' +
      '<div><div style="color:#ffe6a8;font-size:12px">' + it.nm + ' X ' + (S.items[it.k] || 0) + '</div>' +
      '<div style="color:#dbe9f8;font-size:12px;margin-top:2px">' + it.tx + '</div>' +
      '<div style="color:#8fe3ff;font-size:12px;margin-top:2px">◆ ' + it.ef + '</div></div></div>');
    const sp = document.querySelector('#popBody .bigsp');
    if (sp) {
      const c = spCss(it.ic);
      sp.style.cssText += ';display:inline-block;background-image:url(assets/ui/ui.webp?v=1.3.4);background-repeat:no-repeat;image-rendering:pixelated;' + c;
      sp.style.transform = 'scale(2.6)'; sp.style.transformOrigin = 'left top';
      sp.style.margin = '10px 26px 24px 8px';
    }
  },

  net() {
    $('#pSub').textContent = '보유 ' + S.gold + ' G';
    const body = $('#pBody');
    [['normal', ITEM_NM.normal, 60, 'ball_normal'], ['super', ITEM_NM.super, 150, 'ball_super'], ['hyper', ITEM_NM.hyper, 380, 'ball_hyper'], ['potion', ITEM_NM.potion, 80, 'potion']].forEach(([k, nm, price, ic]) => {
      const row = el('<div class="row"></div>');
      row.appendChild(spDiv('it_' + ic));
      row.appendChild(el('<div class="grow"><div class="t1">' + nm + '</div><div class="t2">보유 ' + (S.items[k] || 0) + ' · ' + price + 'G</div></div>'));
      const b = el('<button class="btn small">구매</button>');
      b.onclick = () => {
        if (S.gold < price) return UI.topToast('골드가 부족합니다');
        S.gold -= price; S.items[k] = (S.items[k] || 0) + 1; save(); UI.hud(); this.open('net'); Audio2.sfx('select');
      };
      row.appendChild(b);
      body.appendChild(row);
    });
  },

  info(title, html) {
    $('#pTitle').textContent = title;
    $('#pSub').textContent = '배틀몬스터 리부트 · 팬게임';
    $('#pBody').innerHTML = '<div style="padding:2px 2px 8px;line-height:1.9;font-size:12px;color:#25303d">' + html + '</div>';
  },

  option() {
    $('#pSub').textContent = '자동 저장 켜짐';
    const body = $('#pBody');
    /* V1.1.0 — 필드 메뉴에서 바로 가방·파티로 들어가 포션을 쓸 수 있게 */
    const nav = el('<div style="display:flex;gap:4px;margin:0 0 5px"></div>');
    const nb = el('<button class="mini-btn" style="flex:1;height:26px;background:linear-gradient(#ffe6a8,#d8a94a);color:#3a2408;border-color:#8c6a22">가방 · 포션</button>');
    nb.onclick = () => this.open('item');
    const np = el('<button class="mini-btn" style="flex:1;height:26px">파티 · 회복</button>');
    np.onclick = () => this.open('party');
    nav.appendChild(nb); nav.appendChild(np);
    body.appendChild(nav);
    const mk = (label, fn, sub) => {
      const r = el('<div class="row"><div class="grow"><div class="t1">' + label + '</div>' + (sub ? '<div class="t2">' + sub + '</div>' : '') + '</div></div>');
      const b = el('<button class="btn small">실행</button>');
      b.onclick = fn; r.appendChild(b); body.appendChild(r);
    };
    mk('저장', () => { save(); UI.topToast('저장했다'); }, '진행 상황을 저장합니다');
    audioOptionRows(body);
    mk('월드맵', () => this.open('world'), '지역과 퀘스트 위치');
    mk('원작 이벤트', () => this.events(), 'evtlist.fxt 62개 스토리 진행표');
    mk('미지의 섬', () => this.open('island'), 'CH.6 이후 해금');
    mk('타이틀로', () => { $('#panel').classList.add('hide'); Audio2.play('title'); switchScreen('title'); refreshTitle(); }, '저장 후 타이틀 화면으로');
    body.appendChild(el('<div class="t2" style="margin-top:10px;color:#5c6472;line-height:1.7">원작 배틀몬스터 리부트 APK의 그래픽·사운드 리소스를 개인 감상용으로 복원한 팬게임입니다. 공유·배포를 전제하지 않습니다.</div>'));
  },

  /* 몬스터 조합(합성) — 원작 EP 화면: 두 마리를 원 안에 놓고 조합률/비용을 보고 실행 */
  combine() {
    const body = $('#pBody');
    body.innerHTML = '';
    $('#pTitle').textContent = '몬스터 합성';
    $('#pSub').textContent = '[몬스터 조합] · 두 마리를 고르세요';
    if (!this._cs) this._cs = { a: null, b: null, pick: 'a' };
    const cs = this._cs;
    const list = S.party.concat(S.box);
    const wrap = el('<div class="cb-wrap"></div>');
    const slots = el('<div class="cb-slots"></div>');
    const mk = (which) => {
      const idx = cs[which];
      const d = el('<div class="cb-slot' + (idx == null ? ' empty' : '') + '" data-w="' + which + '"></div>');
      if (idx != null && list[idx]) d.appendChild(monCanvas(list[idx].no, false, 76, 0, 0));
      d.onclick = () => { cs.pick = which; this.combine(); };
      return d;
    };
    slots.appendChild(mk('a'));
    slots.appendChild(el('<span class="cb-plus">+</span>'));
    slots.appendChild(mk('b'));
    wrap.appendChild(slots);
    const same = cs.a != null && cs.b != null && list[cs.a] && list[cs.b]
      && monOf(list[cs.a].no).grade === monOf(list[cs.b].no).grade;
    const gA = cs.a != null && list[cs.a] ? GRADE_ORDER.indexOf(monOf(list[cs.a].no).grade) : -1;
    const gB = cs.b != null && list[cs.b] ? GRADE_ORDER.indexOf(monOf(list[cs.b].no).grade) : -1;
    const rate = (same && gA >= 0 && gA < 5) ? mixChancePct(gA, this._jewel) : 0;
    /* 조합석 슬롯 — 원작 `Game_Monster_Mix_SetJewel` 은 가방의 조합석(행운의보석·신의보석)만 목록에 올리고,
       시도할 때 슬롯의 조합석을 소모한다(Mix_Proc 0x5F586~). ×1.7 / ×2.2 는 `Mix_Percent` 0x5a6xx. */
    const jl = el('<div class="cb-jew"></div>');
    const mkJ = (key, label) => {
      const n = key ? (S.items[key] || 0) : 0;
      const b = el('<button class="mini-btn' + (this._jewel === key ? ' dark' : '') + '">' + label + (key ? ' ×' + n : '') + '</button>');
      if (key && !n) b.setAttribute('disabled', 'disabled');
      b.onclick = () => { this._jewel = key; Audio2.sfx('select'); this.combine(); };
      return b;
    };
    jl.appendChild(el('<span class="lb">조합석</span>'));
    jl.appendChild(mkJ(null, '없음'));
    jl.appendChild(mkJ('j0', '행운의보석'));
    jl.appendChild(mkJ('j1', '신의보석'));
    wrap.appendChild(jl);
    wrap.appendChild(el('<div class="cb-info"><span>조합률 <b>' + (rate ? rate + '%' : '-') + '</b></span><span>조합비용 <b>' + MIX_COST + ' G</b></span></div>'));
    if (cs.a != null && cs.b != null && !same) wrap.appendChild(el('<div class="t2" style="color:#ff9b8a">동일한 등급만 조합 가능합니다</div>'));
    if (cs.a != null && cs.b != null && same && gA === 5) wrap.appendChild(el('<div class="t2" style="color:#ff9b8a">갓 등급은 조합할 수 없습니다</div>'));
    if (same && gA >= 0 && gA < 5) {
      const okR = this.mixResult(list[cs.a], list[cs.b], true);
      const ngR = this.mixResult(list[cs.a], list[cs.b], false);
      [['상급', okR], ['하급', ngR]].forEach(([tag, r]) => {
        if (!r) return;
        const pv = el('<div class="cb-preview"></div>');
        pv.appendChild(monCanvas(r.no, false, 44, 0, 0));
        pv.appendChild(el('<div class="g"><div class="t1">' + tag + ' 결과 · ' + r.name + '</div>' +
          '<div class="t2">' + r.gradeKr + ' · ' + EL_KR[r.element] + '</div></div>'));
        wrap.appendChild(pv);
      });
    }
    const pickRow = el('<div class="t2" style="margin:2px 0 3px;color:#9fd0ff">지금 고르는 칸 · ' + (cs.pick === 'a' ? '첫 번째' : '두 번째') + '</div>');
    wrap.appendChild(pickRow);
    const lb = el('<div class="cb-list"></div>');
    list.forEach((m, i) => {
      const mon = monOf(m.no);
      const row = el('<div class="cb-mon" data-i="' + i + '"></div>');
      row.appendChild(monCanvas(m.no, false, 34, 0, 0));
      row.appendChild(el('<div class="g">' + mon.name + ' <small>Lv.' + m.lv + ' · ' + mon.gradeKr + ' · ' + EL_KR[mon.element] + '</small></div>'));
      if (i === cs.a || i === cs.b) row.classList.add('on');
      row.onclick = () => {
        const w = cs.pick;
        if (w === 'a') { cs.a = i; cs.pick = 'b'; } else { cs.b = i; cs.pick = 'a'; }
        Audio2.sfx('select');
        this.combine();
      };
      lb.appendChild(row);
    });
    wrap.appendChild(lb);
    const btns = el('<div class="cb-act"></div>');
    const go = el('<button class="mini-btn dark">조합하기</button>');
    go.onclick = () => this.doCombine(rate, this._jewel);
    const cl = el('<button class="mini-btn">초기화</button>');
    cl.onclick = () => { this._cs = { a: null, b: null, pick: 'a' }; this.combine(); };
    btns.appendChild(go); btns.appendChild(cl);
    wrap.appendChild(btns);
    body.appendChild(wrap);
  },

  /* ── 원작 조합 규칙 (docs/apk-combine-formula.md) ──────────────────────
     mixResult(A, B, success=true) → 결과 종족(MON 원소). success=false 면 하급 결과. */
  mixResult(A, B, success) {
    if (!A || !B) return null;
    const no = mixResultNo(A.no, B.no, success !== false);
    return no ? monOf(no) : null;
  },
  /* 표시 확률 — 재료 등급 + 조합석 */
  mixChance(A, jewelKey) {
    if (!A) return 0;
    return mixChancePct(mixGradeOf(A.no), jewelKey);
  },
  mixCost: MIX_COST,
  mixJewel: MIX_JEWEL,

  doCombine(rate, jewelKey) {
    const cs = this._cs || {};
    const list = S.party.concat(S.box);
    if (cs.a == null || cs.b == null) { UI.topToast('두 마리를 골라 주세요'); return; }
    if (cs.a === cs.b) { UI.topToast('서로 다른 몬스터를 골라 주세요'); return; }
    const A1 = list[cs.a], B1 = list[cs.b];
    const monA = monOf(A1.no), monB = monOf(B1.no);
    const gA = GRADE_ORDER.indexOf(monA.grade), gB = GRADE_ORDER.indexOf(monB.grade);
    if (gA !== gB) { UI.topToast('동일한 등급만 조합 가능합니다'); return; }
    if (gA === 5) { UI.topToast('갓 등급은 조합할 수 없습니다'); return; }
    if (S.gold < MIX_COST) { UI.topToast('골드가 부족합니다 (200 G)'); return; }
    const want = jewelKey || this._jewel || null;
    const jewel = (want && (S.items[want] || 0) > 0) ? want : null;   /* 원작도 가방에 있는 조합석만 슬롯에 올린다 */
    const pctBase = mixChancePct(gA, jewel);      /* 표시 확률 — Game_Monster_Mix_Percent (숨은 가산 없음) */
    S.gold -= MIX_COST;                            /* 원작은 성공·실패 모두 200 G 를 먼저 깎는다(asm 0x5f770) */
    if (jewel) S.items[jewel] = S.items[jewel] - 1;   /* 조합석도 판정 전에 소모(0x5f586) */
    this._jewel = null;
    const rem = (m) => {
      const pi = S.party.indexOf(m);
      if (pi >= 0) S.party.splice(pi, 1); else { const bi = S.box.indexOf(m); if (bi >= 0) S.box.splice(bi, 1); }
    };
    rem(A1); rem(B1);
    if (!S.party.length && S.box.length) S.party.push(S.box.shift());
    if (!S.party.length) S.party.push({ no: 1, lv: 1, hp: maxHp({ no: 1, lv: 1 }), exp: 0 });
    /* Mix_Proc 0x5F4F4~0x5F57C: 숨은 가산(ParamData+0xB0) → 성공 판정 `rand()%100 < 확률` */
    const bonus = mixBonusPct(gA);
    const pct = pctBase + bonus;
    const ok = Math.floor(Math.random() * 100) < pct;
    const resNo = mixResultNo(A1.no, B1.no, ok);
    const resMon = monOf(resNo || A1.no);
    const nm = mixMakeResult(A1, B1, resNo);
    const lv = nm.lv, plus = nm.plus, sv = nm.sv;
    addToBox(nm);
    markDex(resMon.no, true);
    save(); UI.hud();
    this._cs = { a: null, b: null, pick: 'a' };
    const tail = (bonus ? '<div style="text-align:center;font-size:11px;color:#ffd76a">조합 확률 ' + bonus + '% 증가</div>' : '') +
      '<div style="text-align:center;font-size:12px;color:#8fd6ff">' + resMon.gradeKr + ' · ' + EL_KR[resMon.element] + ' · Lv.' + lv +
      (plus ? ' · +' + plus : '') + (sv ? ' · 각성' : '') + '</div>';
    if (ok) {
      Audio2.sfx('levelup');
      Pop.open('상급 몬스터 조합 완료', '<div style="text-align:center;color:#ffe6a8;font-size:12px">' + resMon.name + ' 탄생!</div>' + tail, () => this.combine());
    } else {
      Audio2.sfx('flee');
      Pop.open('하급 몬스터 조합 완료', '<div style="text-align:center;color:#ffd0a0;font-size:12px">조합은 실패했지만 ' + resMon.name + '이(가) 탄생했다</div>' + tail, () => this.combine());
    }
  },

  /* 원작 evtlist.fxt — 62개 이벤트(스토리 진행표) */
  events() {
    $('#pTitle').textContent = '원작 이벤트';
    const list = MKD.events || [];
    $('#pSub').textContent = 'evtlist.fxt · ' + list.length + '개';
    const body = $('#pBody');
    body.innerHTML = '';
    const box = el('<div style="max-height:52vh;overflow:auto"></div>');
    list.forEach((e, i) => {
      box.appendChild(el('<div class="row"><div class="grow"><div class="t1">' + (i + 1) + '. ' + (e[0] || '') + '</div>' +
        '<div class="t2">' + (e[1] || '') + '</div></div></div>'));
    });
    body.appendChild(box);
  },

  world() {
    const body = $('#pBody');
    body.innerHTML = '';
    $('#pTitle').textContent = '지도';
    $('#pSub').textContent = '현재 ' + (MK.maps[S.area] ? MK.maps[S.area].name : '-') + ' · 끌어서 이동 · 칸을 누르면 안내';
    WorldMap.mount(body);
  },

  island() {
    $('#pTitle').textContent = '미지의 섬';
    $('#islandReady') ;
    const body = $('#pBody');
    if (!S.isl.unlocked) {
      $('#pSub').textContent = '잠김';
      body.innerHTML = '<div class="row"><div class="grow"><div class="t1">아직 열리지 않았다</div><div class="t2">CH.6 봉인의 여왕을 넘어서면 미지의 섬이 열립니다.</div></div></div>';
      return;
    }
    $('#pSub').textContent = '섬 Lv.' + S.isl.lv;
    const perks = [[10, '포획률 +2%'], [20, '등급 상향'], [30, '골드 +10%'], [40, '희귀 출현 +'], [60, '전 종 출현'], [80, '전설 출현 +'], [99, '갓 등급']];
    body.innerHTML = '';
    body.appendChild(el('<div class="isl-head"><div class="isl-lv"><b>Lv.' + S.isl.lv + '</b><span>ISLAND</span></div>' +
      '<div class="isl-prog"><div class="t2" style="font-size:12px;color:#93a4c4;margin-bottom:4px">섬 경험 ' + S.isl.exp + ' / ' + (S.isl.lv * 30) + '</div>' +
      '<div class="mini-bar"><i style="width:' + Math.round(Math.min(1, S.isl.exp / (S.isl.lv * 30)) * 100) + '%"></i></div></div></div>'));
    body.appendChild(el('<div class="sect-t">원작 특전</div>'));
    perks.forEach(([lv, txt]) => {
      body.appendChild(el('<div class="perk' + (S.isl.lv >= lv ? ' on' : '') + '"><b>Lv.' + lv + '</b><span>' + txt + '</span>' + (S.isl.lv >= lv ? '<i>ON</i>' : '') + '</div>'));
    });
    body.appendChild(el('<div class="sect-t">신전</div>'));
    ISLAND_DG.forEach((d) => {
      const rec = el('<div class="dg"><div class="dg-h"><b>' + d.name + '</b><span>3:3 결전</span></div><p>' + d.desc + '</p>' +
        '<button class="btn small primary">입장</button></div>');
      rec.querySelector('button').onclick = () => {
        $('#panel').classList.add('hide');
        Field.travel(d.area, null, null);
        setTimeout(() => startIsland(d), 700);
      };
      body.appendChild(rec);
    });
    const go = el('<button class="btn small" style="margin-top:10px">섬으로 이동</button>');
    go.onclick = () => { $('#panel').classList.add('hide'); Field.travel(97, null, null); };
    body.appendChild(go);
  },

  menu() {
    $('#pTitle').textContent = '메뉴';
    $('#pSub').textContent = '자동 저장 켜짐';
    const body = $('#pBody');
    body.innerHTML = '';
    const mk = (label, fn, sub) => {
      const r = el('<div class="row"><div class="grow"><div class="t1">' + label + '</div>' + (sub ? '<div class="t2">' + sub + '</div>' : '') + '</div></div>');
      const b = el('<button class="btn small">' + (fn.label || '실행') + '</button>');
      b.onclick = fn;
      r.appendChild(b); body.appendChild(r);
    };
    mk('저장', () => { save(); UI.topToast('저장했다'); }, '진행 상황을 저장합니다');
    audioOptionRows(body);
    mk('타이틀로', () => { $('#panel').classList.add('hide'); Audio2.play('title'); switchScreen('title'); refreshTitle(); }, '저장 후 타이틀 화면으로');
    body.appendChild(el('<div class="t2" style="color:#5f7295;font-size:12px;margin-top:12px;line-height:1.7">원작 배틀몬스터 리부트 APK의 그래픽·사운드 리소스를 개인 감상용으로 복원한 팬게임입니다.</div>'));
  },
};

/* ---------------------------------------------------------- 개별 레벨 · 강화
   ⑪ — 원작에 '진화 메뉴'는 없다. 관리소(`Game_Monster_Enchant_*`)에는 강화·조합만 있고,
   진화는 교감도(FEEL) 999 에서 **자동**으로 일어난다(`Ball_stdFeel` 0x429cd4).
   그래서 Lv.30·3000G·같은 등급+속성 풀에서 고르기라는 임의 규칙(EVO_LV·EVO_COST·evolveTarget)은 지우고,
   정보판에 FEEL/각성 상태를 보여 준다. */
function enhanceCost(m) { return 150 + 120 * (m.plus || 0); }
function enhanceCap(m) { return 9; }

Panels.monDetail = function (i) {
  const list = S.party.concat(S.box);
  const m = list[i];
  if (!m) return;
  const mon = monOf(m.no);
  const box = $('#detail');
  const body = $('#detailBody');
  box.classList.remove('hide');
  body.innerHTML = '';
  const head = el('<div class="d-hero"></div>');
  head.appendChild(monCanvas(m.no, false, 96, 0, 0));
  const eb = document.createElement('i');
  eb.className = 'elbig';
  const ebRec = UAR['el_b_' + mon.element];
  if (ebRec) eb.style.cssText = spCss('el_b_' + mon.element);
  head.appendChild(el('<div><h3>' + monFullName(m) + '</h3>' +
    '<p>No.' + String(m.no).padStart(3, '0') + ' · <b style="color:' + GRADE_COLOR[mon.grade] + '">' + (GRADE_WORD[mon.grade] || mon.gradeKr) + '</b> · ' + EL_KR[mon.element] + '</p>' +
    '<p>LEVEL <b>' + m.lv + '</b>' + (m.plus ? ' · 강화 +' + m.plus : '') + '</p>' +
    '<p>EXP ' + (m.exp || 0) + ' / ' + expNeed(m.lv) + '</p>' +
    '<p>HP ' + m.hp + ' / ' + maxHp(m) + '</p></div>'));
  body.appendChild(head);
  const st = (k) => statOf(mon, k, m.lv, m.plus, m.ab, m.sv, m);
  body.appendChild(el('<dl class="d-grid">' +
    '<dt>ATK</dt><dd>' + st('atk') + '</dd><dt>DEF</dt><dd>' + st('defense') + '</dd>' +
    '<dt>MATK</dt><dd>' + st('matk') + '</dd><dt>MDEF</dt><dd>' + st('mdef') + '</dd>' +
    '<dt>HP</dt><dd>' + maxHp(m) + '</dd><dt>SPD</dt><dd>' + st('spd') + '</dd></dl>'));
  const ps = passivesOf(m.no);
  body.appendChild(el('<div class="d-sec"><h4>PASSIVE SKILL</h4></div>'));
  if (!ps.length) body.appendChild(el('<div class="pskill"><b>없음</b><span>이 몬스터는 패시브 스킬이 없습니다.</span></div>'));
  ps.forEach((p) => body.appendChild(el('<div class="pskill"><b>★ ' + p.name + ' <i>+' + p.val + '%</i></b><span>' + (p.desc || '') + '</span></div>')));
  body.appendChild(el('<div class="d-sec"><h4>ACTIVE SKILL</h4></div>'));
  body.appendChild(el('<div class="pskill"><b>' + (mon.skill || '없음') + '</b><span>전용 기술 · 전투 스킬 목록에 표시됩니다.</span></div>'));
  // 강화 / 진화
  const act = el('<div class="d-act"></div>');
  const up = el('<button class="mini-btn">강화 +' + ((m.plus || 0) + 1) + ' · ' + enhanceCost(m) + 'G</button>');
  up.onclick = () => {
    if ((m.plus || 0) >= enhanceCap(m)) return UI.topToast('강화 최대 단계입니다');
    if (S.gold < enhanceCost(m)) return UI.topToast('골드가 부족합니다');
    S.gold -= enhanceCost(m); m.plus = (m.plus || 0) + 1;
    m.hp = Math.min(maxHp(m), m.hp + Math.max(1, Math.round(maxHp(m) * 0.09)));   /* 이전 4/46 ≈ 9% */
    Audio2.sfx('levelup'); save(); UI.hud(); Panels.monDetail(i);
    UI.topToast('강화 성공! +' + m.plus);
  };
  act.appendChild(up);
  /* ⑪ 진화 상태 — 원작에서는 메뉴가 아니라 교감도 999 도달로 자동 진화한다 */
  act.appendChild(el('<div class="mini-btn dark" style="display:flex;align-items:center;justify-content:center;font-size:11px">' +
    (m.sv ? '<b style="color:#ffff00">각성 완료</b>' : 'FEEL ' + (m.feel || 0) + ' / 999') + '</div>'));
  body.appendChild(act);
  const close = el('<button class="d-close">닫기</button>');
  close.onclick = () => box.classList.add('hide');
  body.appendChild(close);
};

const ISLAND_DG = [
  { name: '미지의 신전', area: 103, desc: '에픽 등급이 지키는 3:3 결전. 클리어하면 미지의 인장을 얻는다.', tier: 4 },
  { name: '최후의 신전', area: 121, desc: '레전드 등급 파티와의 결전. 가장 강한 시련.', tier: 5 },
  { name: '레어 신전', area: 104, desc: '갓 등급만 모인 심연. 전 종 출현의 끝.', tier: 6 },
];
function startIsland(d) {
  const pool = ENC[6];
  const n = 3;
  const enemy = [];
  const base = 30 + d.tier * 4;
  for (let i = 0; i < n; i++) {
    const no = pick(MON.filter((m) => GRADE_ORDER.indexOf(m.grade) >= d.tier - 2 && GRADE_ORDER.indexOf(m.grade) <= d.tier).map((m) => m.no));
    enemy.push(mkWild(no, clamp(base + rnd(4), 5, 99)));
  }
  Battle.start({ enemy, boss: true, island: true, bossName: d.name });
}

/* ---------------------------------------------------------- title */
const PROLOGUE = [
  '먼 옛날, 신은 인간을 만들어 이 세계를 맡겼다.',
  '인간은 신의 축복을 받아 다른 생명을 다스릴 힘을 얻었다.',
  '그 힘은 인간의 욕망을 부풀렸고, 세계는 점점 갈라졌다.',
  '오래된 봉인이 풀리자 다시 몬스터들이 숲으로 돌아왔다.',
  '그리고 조용하던 고헨숲에서, 한 소년이 길을 나선다.',
];
let pgIdx = 0, pgTimer = null, pgOnDone = null, pgTyping = false;

function refreshTitle() {
  const has = !!localStorage.getItem(SAVE_KEY);
  const meta = $('#titleMeta');
  if (meta) {
    meta.textContent = has
      ? 'SLOT.1 · ' + (MK.maps[S.area] ? MK.maps[S.area].name : '') + ' · Lv.' + S.lv
      : '';
  }
  const sm = $('#slot1Mode');
  if (sm) sm.textContent = has ? 'CONTINUE' : 'NEW GAME';
  const tf = $('#slot1 .s-face');
  if (tf) tf.style.display = '';
}

/* 게임하기 눌렀을 때의 연출 (흰 바 + 보라 구슬 → 로고 플래시 → 슬롯 창) */
function titlePress(done) {
  const p = $('#ttPress');
  p.classList.add('on');
  $('#titleScreen').classList.add('pressing');
  Audio2.sfx('select');
  $('#pressBar').textContent = '게임하기';
  setTimeout(() => { const f = $('#pressFlash'); if (f) f.classList.add('on'); Audio2.sfx('catch'); }, 520);
  setTimeout(() => {
    const f = $('#pressFlash'); if (f) f.classList.remove('on');
    p.classList.remove('on');
    $('#titleScreen').classList.remove('pressing');
    done && done();
  }, 720);
}

function openSlots() {
  refreshTitle();
  $('#slotPanel').classList.remove('hide');
}

/* 프롤로그 — 검은 화면 + 한 줄씩 타이핑 (원작 프롤로그 연출) */
function playPrologue(done) {
  pgIdx = 0; pgOnDone = done;
  $('#prologue').classList.remove('hide');
  switchScreen('title');
  pgLine();
}
function pgLine() {
  const t = $('#pgText');
  if (pgIdx >= PROLOGUE.length) { pgFinish(); return; }
  const text = PROLOGUE[pgIdx];
  t.textContent = '';
  pgTyping = true;
  let i = 0;
  clearInterval(pgTimer);
  pgTimer = setInterval(() => {
    i += 1;
    t.textContent = text.slice(0, i);
    if (i >= text.length) { clearInterval(pgTimer); pgTyping = false; }
  }, 42);
}
function pgNext() {
  if (pgTyping) { clearInterval(pgTimer); $('#pgText').textContent = PROLOGUE[pgIdx]; pgTyping = false; return; }
  pgIdx += 1;
  pgLine();
}
function pgFinish() {
  clearInterval(pgTimer);
  $('#prologue').classList.add('hide');
  Audio2.sfx('select');
  const cb = pgOnDone; pgOnDone = null;
  if (cb) cb();
}

/* 속성결정 → 새 모험 시작 (원작: 프롤로그 → 속성 결정 → 필드) */
/* 원작 초반 스토리(evt0001 레아 구출 → evt0002 삐에로 → evt0003 카카)를 끊김 없이 재생한 뒤
   반드시 속성결정(Attr.open) → 새 모험(필드)으로 이어진다.
   대화창의 OK·화면 탭·SKIP, 중간 안내가 있더라도 어떤 버튼으로 닫든 다음 단계로 진행하며,
   화면에 아무것도 뜨지 않은 채 남으면 watchdog이 속성결정으로 되돌린다. */
const PrologueFlow = {
  on: false, timer: null,
  begin() {
    this.on = true;
    Dlg.reset();
    $("#panel").classList.add("hide");
    $("#confirmDlg").classList.add("hide");
    switchScreen("title");
    $("#titleScreen").classList.add("on");
    Audio2.play("title");
    this.watch();
    this.play("evt0001", () => this.play("evt0002", () => this.bridge()));
  },
  /* 스토리 한 장면: 끝까지 보거나 OK/탭으로 끊으면 next, SKIP 이면 바로 속성결정 */
  play(key, next) {
    if (!this.on) return;
    const q = storyOf(key);
    if (!q.length) { next(); return; }
    Dlg.open(q, () => { if (this.on) next(); }, () => this.toAttr());
  },
  /* evt0002 와 evt0003 사이의 원작 안내 (예전에는 이 팝업이 흐름을 끊어 먹었다) */
  bridge() {
    if (!this.on) return;
    Dlg.open([{ who: "", text: "삐에로가 사라진 뒤, 던전 입구에서 카카를 붙잡았다.\n카카는 사일러의 행방을 알고 있는 것 같다." }],
      () => this.play("evt0003", () => this.toAttr()), () => this.toAttr());
  },
  toAttr() {
    if (!this.on) return;
    this.on = false;
    this.unwatch();
    Dlg.reset();
    $("#panel").classList.add("hide");
    $("#confirmDlg").classList.add("hide");
    Attr.open((el2, no) => startNewGame(el2, no));
  },
  watch() {
    this.unwatch();
    this.timer = setInterval(() => {
      if (!this.on) return;
      if ($("#fieldScreen").classList.contains("on")) { this.on = false; this.unwatch(); return; }
      const busy = ["#prologue", "#slotPanel", "#dialog", "#panel", "#attrPanel", "#confirmDlg", "#popup"].some((s) => {
        const n = $(s); return n && !n.classList.contains("hide");
      });
      if (!busy) this.toAttr();
    }, 450);
  },
  unwatch() { if (this.timer) { clearInterval(this.timer); this.timer = null; } },
};

function startAttrSelect() {
  PrologueFlow.begin();
}

/* 새 모험 시작 */
function startNewGame(el2, no) {
  PrologueFlow.on = false;
  PrologueFlow.unwatch();
  Dlg.reset();
  $("#panel").classList.add("hide");
  $("#attrPanel").classList.add("hide");
  $("#confirmDlg").classList.add("hide");
  $("#slotPanel").classList.add("hide");
  $("#prologue").classList.add("hide");
  S = newState();
  const ch = MK.chapters[0];
  const m = MK.maps[ch.start] || MK.maps[Object.keys(MK.maps)[0]] || { w: 1, h: 1 };
  const startArea = MK.maps[ch.start] ? ch.start : Number(Object.keys(MK.maps)[0] || 0);
  S.el = el2 || 'water';
  const starter = monOf(no || starterOf(S.el).no);
  /* V1.6.1 — 원작처럼 3마리 파티로 시작한다(필드 3마리 따라오기·전투 아군 카드 3칸,
     적은 1~3마리). 한 마리로는 같은 레벨 야생 1마리와도 승률이 반반이고 첫 수호자는 0/20 이었다. */
  const lead0 = { no: starter.no, lv: 5, hp: 0, exp: 0 };
  lead0.hp = maxHp(lead0);
  S.party = [lead0];
  fillParty(S.party, S.el);
  S.dex = {};
  S.party.forEach((m) => markDex(m.no, true));
  switchScreen('field');
  Field.enter(startArea, Math.floor(m.w / 2), Math.floor(m.h * 0.72));
  Audio2.play(bgmForArea(S.area));
  save(); refreshTitle();
  UI.hud();
  const giftNew = grantLightGodGift();            /* V1.2.4 선물 — 새 게임에서도 1회 */
  grantJewelGift();                               /* V1.3.3 선물 — 조합석 체험분 */
  setTimeout(() => {
    Dlg.open([
      { who: '카카', portrait: 8, side: 'right', text: '사일러는 어디있지? 사실대로 말하는 게 좋을 거야.' },
      { who: '루엔', portrait: 0, side: 'left', text: '사일러!! 그 녀석을 반드시 찾아야 해.' },
      { who: '루엔', portrait: 0, side: 'left', text: '형은 쓰러졌다. 레아는 사라졌다. 삐에로 짓이 틀림없어.' },
      { who: '', text: josa(starter.name, '이') + ' 손 안에 들어왔다. ' + EL_KR[starter.element] + ' 속성의 힘이 느껴진다.' },
      { who: '', text: '함께 길을 나설 동료 ' + Math.max(0, S.party.length - 1) + '마리도 파티에 합류했다. 몬스터 리스트에서 바꿀 수 있다.' },
      { who: '루엔', portrait: 0, side: 'left', text: '먼저 촌장님을 봐야겠어. 고헨숲 수호자가 길을 막고 있대.' },
    ], () => {
      Acq.add('it_ball_normal', '모험의 시작 · ' + starter.name, '');
      UI.toast('방향키를 꾹 누르면 계속 걷습니다');
      if (giftNew) UI.topToast('신급 「' + giftNew.name + '」를 보관함에 받았습니다');
    });
  }, 700);
}

/* ---------------------------------------------------------- boot */
function boot() {
  /* V1.5.4 — 새 게임 시작 몬스터 HP 를 원작 최대HP(`Ball_stdHPS`)로 채운다.
     newState() 는 모듈 초기화 시점(oStat 준비 전)이라 여기서 한 번 채운다. */
  if (S && Array.isArray(S.party)) S.party.forEach((m) => { if (!(m.hp > 0)) m.hp = Math.max(1, maxHp(m)); });
  Object.keys(MK.maps || {}).forEach((k) => { if (MK.maps[k] && MK.maps[k]._id == null) MK.maps[k]._id = +k; });
  Field.init();
  Mini.init();
  paintSprites(document);
  const wire = (sel, fn) => { const n = $(sel); if (n) n.onclick = fn; };
  wire('#btnSave', () => { save(); UI.toast('저장했다'); Audio2.sfx('select'); });
  wire('#btnBook', () => Panels.open('dex'));
  wire('#btnMap', () => Panels.open('world'));
  wire('#btnWarp', () => Panels.open('island'));
  wire('#btnMenu', () => Panels.open('option'));
  wire('#pClose', () => $('#panel').classList.add('hide'));
  wire('#popOk', () => Pop.close());
  wire('#rsOk', () => ResultWin.close());
  wire('#atOk', () => Attr.ok());
  wire('#cfYes', () => Attr.accept());
  wire('#cfNo', () => Attr.cancel());
  wire('#pClr', () => $('#panel').classList.add('hide'));
  wire('#pOk', () => { if (!$('#detail').classList.contains('hide')) { $('#detail').classList.add('hide'); return; } $('#panel').classList.add('hide'); });
  wire('#btnAct', act);
  wire('#btnBattleClr', () => {
    if (!Battle.on) return back();
    Audio2.sfx('select');
    /* CLR = 취소: 열린 창을 닫고 명령 크로스로 돌아간다 */
    if (!$('#battleSub').classList.contains('hide')) { $('#battleSub').classList.add('hide'); Battle.openWheel(); return; }
    Battle.openWheel();
  });
  wire('#btnOk', () => { if (Battle.on) { Audio2.sfx('select'); Battle.act('fight'); } });
  wire('#btnCapture', () => { if (Battle.on) { Audio2.sfx('select'); Battle.act('ball'); } });
  wire('#btnMonInfo', () => { if (Battle.on) { Audio2.sfx('select'); Battle.act('info'); } });
  wire('#btnAuto', () => {
    if (!Battle.on) return;
    Battle.auto = !Battle.auto;
    $('#btnAuto').classList.toggle('on', Battle.auto);
    if (Battle.auto) Battle.autoAct();
  });

  /* 명령 휠 */
  document.querySelectorAll('#cmdWheel .wb').forEach((b) => {
    b.onclick = () => { Audio2.sfx('select'); Battle.act(b.dataset.act); };
  });

  $('#dialog').addEventListener('click', (e) => {
    if (e.target.closest('.dlg-choices')) return;
    if (e.target.closest('.dlg-skip')) { Dlg.skip(); return; }
    dlgNext();
  });
  const dsk = $('#dlgSkip'); if (dsk) dsk.onclick = (e) => { e.stopPropagation(); Dlg.skip(); };
  const dok = $('#dlgOk'); if (dok) dok.onclick = (e) => { e.stopPropagation(); dlgNext(); };

  $('#questChip').onclick = () => Panels.open('quest');

  /* 타이틀 메뉴 */
  const menu = $('#titleMenu');
  const acts = {
    game: () => titlePress(openSlots),
    opt: () => Panels.open('option'),
    help: () => { $('#panel').classList.remove('hide'); Panels.tabbar(); Panels.info('도움말 · 원작 조작법',
      (MKD.man || []).slice(0, 8).map((t) => '<div style="margin-bottom:7px">' + t.replace(/\r?\n/g, '<br>') + '</div>').join('') +
      '<hr style="border:0;border-top:1px solid #345;margin:6px 0">'), 'more'; } ,
    help2: () => { $('#panel').classList.remove('hide'); Panels.tabbar(); Panels.info('도움말',
      '<b>이동</b> — 화면 왼쪽 방향키 또는 화면을 밀어서 걷습니다.<br>' +
      '<b>조사·대화</b> — 캐릭터 옆에서 OK(오른쪽 아래 원형 키) 또는 화면을 톡 누릅니다.<br>' +
      '<b>전투</b> — 몬스터를 톡 누르면 그 주위에 명령 바퀴가 열립니다. 가운데 검=공격, 위=강공격, 왼쪽=스킬, 오른쪽=포획, 아래=도구.<br>' +
      '<b>포획</b> — HP를 깎을수록 포획률이 올라갑니다. 볼은 상점에서 삽니다.<br>' +
      '<b>교체</b> — 전투 중 아래 파티 카드를 누르면 그 몬스터로 바꿔 내보냅니다.<br>' +
      '<b>수풀</b> — 수풀을 걷다 보면 야생 몬스터가 나타납니다.'); },
    ask: () => { $('#panel').classList.remove('hide'); Panels.tabbar(); Panels.info('게임문의',
      '이 게임은 원작 <b>배틀몬스터 리부트</b>(2011, Ensony)의 리소스를 개인 감상용으로 복원한 팬게임입니다.<br><br>' +
      '문의·버그 신고는 맹고에게 말씀해 주세요.<br>원작 이미지·사운드의 권리는 원저작자에게 있습니다.'); },
    data: () => { $('#panel').classList.remove('hide'); Panels.tabbar(); Panels.info('네트워크',
      '진행 상황은 이 기기 브라우저에 자동 저장됩니다.<br><br>' +
      '<button class="mini-btn dark" id="dataDel" style="height:26px">저장 데이터 삭제</button>');
      const d = $('#dataDel');
      if (d) d.onclick = () => { localStorage.removeItem(SAVE_KEY); S = newState(); refreshTitle(); UI.toast('저장 데이터를 지웠다'); $('#panel').classList.add('hide'); };
    },
  };
  menu.querySelectorAll('.tt-btn').forEach((b) => {
    b.onclick = () => {
      if (!b.classList.contains('on')) {
        menu.querySelectorAll('.tt-btn').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        Audio2.sfx('select');
        return;
      }
      Audio2.sfx('select');
      const f = acts[b.dataset.act];
      if (f) f();
    };
  });

  /* 슬롯 창 */
  const slotPick = (n) => {
    const s1 = $('#slot1'), s2 = $('#slot2');
    s1.classList.toggle('on', n === 1);
    s2.classList.toggle('on', n === 2);
    Audio2.sfx('select');
  };
  $('#slot1').onclick = () => slotPick(1);
  $('#slot2').onclick = () => slotPick(2);
  $('#slotBack').onclick = () => { $('#slotPanel').classList.add('hide'); Audio2.sfx('select'); };
  $('#slotOk').onclick = () => {
    const n = $('#slot2').classList.contains('on') ? 2 : 1;
    $('#slotPanel').classList.add('hide');
    Audio2.sfx('levelup');
    if (n === 1 && localStorage.getItem(SAVE_KEY)) {
      if (!load()) { playPrologue(startAttrSelect); return; }
      switchScreen('field');
      Field.enter(S.area, S.x, S.y);
      Audio2.play(bgmForArea(S.area));
      UI.hud();
      UI.toast('이어서 모험을 시작한다');
      /* V1.4.4 — 세이브가 벽 속/고립 주머니에 저장돼 있었으면 바로 알린다 */
      if (Field.rescueInfo) {
        setTimeout(() => UI.topToast('갇혔던 자리에서 안전한 길로 옮겼습니다'), 700);
        Field.rescueInfo = null;
      }
      const gift = grantLightGodGift();            /* V1.2.4 선물 — 계정(기기)당 1회 */
      grantJewelGift();                            /* V1.3.3 선물 — 조합석 체험분 */
      if (gift) setTimeout(() => UI.topToast('신급 「' + gift.name + '」를 보관함에 받았습니다'), 900);
      /* V1.6.1 — 파티가 1~2마리였던 세이브에 동료를 채웠다면 한 번 안내한다 */
      if (MIG_PARTY_ADDED > 0) {
        const nAdd = MIG_PARTY_ADDED;
        MIG_PARTY_ADDED = 0;
        setTimeout(() => UI.topToast('동료 ' + nAdd + '마리가 파티에 합류했습니다 · 이제 ' + S.party.length + '마리'), 1200);
      }
    } else {
      playPrologue(startAttrSelect);
    }
  };
  $('#pgSkip').onclick = (e) => { e.stopPropagation(); pgFinish(); };
  $('#pgOk').onclick = (e) => { e.stopPropagation(); pgNext(); };
  $('#prologue').addEventListener('click', () => pgNext());

  Stage.init();
  TouchFx.init();
  /* 화면 회전·창 크기 변경: 전투 중이면 배경·배치·커서를 다시 계산한다 */
  window.addEventListener('resize', () => {
    if (!Battle.on) return;
    try { Battle.drawBg(); Battle.layout(); Battle.posCursor(); } catch (e) { }
  });

  READY.then(() => {
    refreshTitle();
    UI.hud();
    paintSprites(document);
  });
  /* V1.5.0 — 원작 setup.dat 처럼 사운드 설정(모드·볼륨·진동)을 먼저 읽는다 */
  Audio2.init();
  // first touch unlock audio
  const unlock = () => { document.removeEventListener('pointerdown', unlock); if (Audio2.bgmOn) Audio2.play((S && S.area != null && $('#fieldScreen') && $('#fieldScreen').classList.contains('on')) ? bgmForArea(S.area) : 'title'); };
  document.addEventListener('pointerdown', unlock);
}

window.MK_DEBUG = { get S() { return S; }, IMG, Stage, Dlg, Field, Battle, Panels, FX, startWild, startBoss, save, load, newState, NPCS, Pop, Attr, ResultWin, WorldMap, TouchFx, Acq, STORY, QS, maxHp, maxSp, maxHpLegacy, hpPctOf, spPctOf, monOf, statOf,
  /* V1.5.1 — ⑦ 원작 데미지 공식 검증용 */
  oStat, attrStrength, hitRate, critRate, hpUnitOf, calcDamage,
  /* V1.5.3 — ⑧ 포획 확률식 검증용 */
  catchChance: (tgt, ball) => Battle.catchChance(tgt, ball), catchEscapeChance: (tgt, noEsc) => Battle.catchEscapeChance(tgt, noEsc),
  BALL_SPEC, CAP_GRADE, CAP_BONUS,
  testBattleEx(n, lv, no) { const arr = []; for (let i = 0; i < (n || 1); i++) arr.push(mkWild((no || 1) + i, lv || 5)); Battle.start({ enemy: arr }); },
  spriteIndex() { return SPR; }, sprFront, sprBat, migrateSave,
  /* V1.5.5 — ⑩ 경험치·레벨업 곡선 검증용 */
  /* V1.5.6 — ⑪ 진화(교감도 999) 검증용 */
  FEEL_MAX, heroAttr, applyFeel, battleFeelOf, EvoWin,
  expNeed, applyExp, applyHeroExp, battleExpOf, battleGoldOf, EXP_RATE, LV_MAX,
  /* V1.5.8 — ⑬ 장비 72종·패시브 슬롯 검증용 */
  EQUIPS, PSK, PSK0, psDefault, psOf, pAgg, pVal, equipOf, eqPct, equipOn, equipOff, equipEffectText, mixPassive, PS_SLOTS,
  testBattle(n, lv) { const pool = poolFor(S.ch); const arr = []; for (let i = 0; i < (n || 1); i++) arr.push(mkWild(pool[i % pool.length], lv || 5)); Battle.start({ enemy: arr }); } };

/* V1.3.3 — 5대 창(STATUS·ITEM·PARTY·몬스터 관리소·배틀) UI 모듈이 쓰는 내부 API.
   엔진을 다시 쓰지 않고도 원작 창을 그릴 수 있도록 필요한 심볼만 노출한다. */
window.MK130API = {
  get S() { return S; },
  MON, ITEM, MKD, MKI, AT, UAR, SPR, IMG, Stage, Audio2, UI, Field, Battle, Panels, Dlg, FX, Pop, Acq, QS,
  $, el, spCss, spDiv, itmDiv, itemOf, monCanvas, drawMonFrame, drawArt, sprFront, sprBat, monOf,
  statOf, maxHp, maxSp, maxHpLegacy, hpPctOf, spPctOf, SP_MAX_SV, expNeed, expToNext, applyExp, applyHeroExp, battleExpOf, EXP_RATE, LV_MAX, statPlus, passivesOf, psum, nickname, addToBox, save, markDex, cureSt, stText,
  oStat, attrStrength, hitRate, critRate, hpUnitOf, calcDamage,
  EL_KR, EL_ICON, GRADE_ORDER, GRADE_COLOR, GRADE_WORD, ABIL_TXT, abilOf, monFullName, EMO, drawEmo, clamp, rnd, pick, josa, SP_MAX, SAVE_KEY,
  newState, load, switchScreen, levelUpParty, fieldActive, assetUrl, ASSET_V, bgmForArea, audioOptionRows,
  mixResultNo, mixChancePct, mixGradeOf, MIX_JEWEL, MIX_COST, MIX_BASE_PCT, mixBonusPct, mixAbOf, mixMakeResult, MIX_BONUS, MIX_T,
  applyItemToMon, itemEffectText, monName, ownedItems, itmCss, MKI, PTL: (typeof PTITLE !== 'undefined' ? PTITLE : null),
  FEEL_MAX, heroAttr, applyFeel, battleFeelOf, EvoWin,
  EQUIPS, PSK, PSK0, psDefault, psOf, pAgg, pVal, equipOf, eqPct, equipOn, equipOff, equipEffectText, mixPassive, PS_SLOTS,
  STATUS, SKILL_KIND, KIND_ST, KIND_REFLECT, POISON_TBL, skillKindOf, skillStatus, applySkillStatus, poisonTick, attrAdvantageOf, addSt, hasSt,
};
boot();
})();
