// SAP 자습 · 로그인 공통 (모든 페이지가 같이 씀)
// 페이지에 <button id="loginBtn"> 이 있으면 로그인 창을 붙인다.
(function(){
const SB_URL = 'https://kxejoncultswixtxhzxs.supabase.co', SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt4ZWpvbmN1bHRzd2l4dHhoenhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNTMwNDUsImV4cCI6MjEwODYyOTA0NX0.snHt5p5hV2TbRrzel5QfY_97W_gNvT4bbGnIAcZK3QU';
const ls = {
  get(k){try{return localStorage.getItem(k)}catch(e){return null}},
  set(k,v){try{localStorage.setItem(k,v)}catch(e){}},
  del(k){try{localStorage.removeItem(k)}catch(e){}}
};
const subs = [];
// 이 기기에 남은 진행 기록(풀었음·추리 선택·메모) 지우기 — 같은 PC를 여러 명이 써도 섞이지 않게
const PROG_KEYS = /^ss_(solved|pick|guess)_/;
function clearProgress(){
  try{ Object.keys(localStorage).filter(k=>PROG_KEYS.test(k)).forEach(k=>localStorage.removeItem(k)); }catch(e){}
}
const SS = window.SS = {
  token: ls.get('ss_token'), name: ls.get('ss_name'), loginId: ls.get('ss_login_id'),
  async rpc(fn, args, keepalive){
    const r = await fetch(SB_URL+'/rest/v1/rpc/'+fn, {method:'POST', keepalive:!!keepalive,
      headers:{apikey:SB_KEY, Authorization:'Bearer '+SB_KEY, 'Content-Type':'application/json'}, body:JSON.stringify(args)});
    const j = await r.json().catch(()=>null);
    if(!r.ok) throw new Error((j && j.message) || ('HTTP '+r.status));
    return j;
  },
  onChange(fn){ subs.push(fn); },            // 로그인·로그아웃·이름 바뀜 때 불림
  emit(){ subs.forEach(f=>{ try{ f(SS); }catch(e){ console.error(e); } }); paint(); },
  idLabel(id){ return (id||'').toUpperCase(); },
  login(r){
    // 이 기기 기록의 주인이 다른 사람이면 지운다. 주인이 없으면(로그인 전에 푼 기록) 내 기록으로 합친다
    const owner = ls.get('ss_owner');
    if(owner && owner !== r.login_id) clearProgress();
    ls.set('ss_owner', r.login_id);
    SS.token = r.token; SS.name = r.name; SS.loginId = r.login_id;
    ls.set('ss_token', r.token); ls.set('ss_name', r.name); ls.set('ss_login_id', r.login_id); ls.set('ss_last_id', SS.idLabel(r.login_id));
    // 아이디가 G04 같은 반 번호면 '내 번호'도 맞춰 둔다
    const m = /^g(\d{2})$/.exec(r.login_id || '');
    if(m){ ls.set('ss_num', m[1]); const n = document.getElementById('num'); if(n){ n.value = m[1]; n.dispatchEvent(new Event('input')); } }
    SS.emit();
  },
  logoutLocal(){
    SS.token = SS.name = SS.loginId = null;
    ls.del('ss_token'); ls.del('ss_name'); ls.del('ss_login_id'); ls.del('ss_sum_cache');
    clearProgress(); ls.del('ss_owner');   // 로그아웃하면 이 기기의 진행 기록도 지운다 (서버에는 남아 있음)
    SS.emit();
  },
  async setName(n){
    const name = await SS.rpc('ss_set_name', {p_token:SS.token, p_name:n});
    SS.name = name; ls.set('ss_name', name); SS.emit(); return name;
  },
  // 날짜별 진행 칸 (GitHub 잔디처럼). days: [{d:'2026-12-15', n:건드린 문제 수, s:푼 문제 수}]
  // mode: 'all'(홈·마이페이지: 버그 빨강, 요청 파랑, 둘 다 보라) | 'bug' | 'req'
  // 진하기는 점수: 풀었음 체크한 문제 2점, 추리·메모만 한 문제 1점
  heatmap(el, days, weeks, mode){
    weeks = weeks || 26; mode = mode || 'all';
    const map = {}; (days||[]).forEach(x=>{ map[x.d] = x; });
    const pad = n => String(n).padStart(2,'0');
    const key = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    const today = new Date(); today.setHours(0,0,0,0);
    const start = new Date(today); start.setDate(start.getDate() - (weeks*7 - 1) - today.getDay());
    const lv = n => !n ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4;
    const of = x => {   // 그날의 [버그 점수, 요청 점수, 버그 수, 요청 수]
      if(!x) return [0, 0, 0, 0];
      if(x.pb === undefined) return [x.n, 0, x.n, 0];   // 서버가 아직 옛 형식일 때
      return [x.pb, x.pr, x.nb, x.nr];
    };
    let cols = '', months = '', lastM = -1, total = 0, active = 0, streak = 0;
    const has = x => { const [pb, pr] = of(x); return mode === 'bug' ? pb > 0 : mode === 'req' ? pr > 0 : pb + pr > 0; };
    for(let w=0; w<weeks+1; w++){
      let col = '';
      for(let d=0; d<7; d++){
        const day = new Date(start); day.setDate(start.getDate() + w*7 + d);
        if(day > today){ col += '<i class="hm-x"></i>'; continue; }
        const x = map[key(day)], [pb, pr, nb, nr] = of(x);
        const pts = mode === 'bug' ? pb : mode === 'req' ? pr : pb + pr;
        const cnt = mode === 'bug' ? nb : mode === 'req' ? nr : nb + nr;
        const hue = mode === 'bug' ? 'b' : mode === 'req' ? 'r' : (pb && pr ? 'p' : pr ? 'r' : 'b');
        if(pts){ total += cnt; active++; }
        const tip = !pts ? '기록 없음' : mode === 'all' ? [nb ? '에러 수정 '+nb+'문제' : '', nr ? '추가 요청 '+nr+'개' : ''].filter(Boolean).join(', ') : cnt + (mode === 'req' ? '개' : '문제');
        col += `<i class="${pts ? 'hm-'+hue+lv(pts) : 'hm-0'}" title="${day.getMonth()+1}월 ${day.getDate()}일 · ${tip}"></i>`;
        if(d===0 && day.getMonth()!==lastM){ lastM = day.getMonth(); months += `<span style="grid-column:${w+1}">${lastM+1}월</span>`; }
      }
      cols += `<div class="hm-col">${col}</div>`;
    }
    const d0 = new Date(today); if(!has(map[key(d0)])) d0.setDate(d0.getDate()-1);   // 오늘 아직 안 했으면 어제부터 센다
    while(has(map[key(d0)])){ streak++; d0.setDate(d0.getDate()-1); }
    const unit = mode === 'req' ? '개' : '문제';
    const lg = mode === 'all'
      ? `<span class="hm-lg"><i class="hm-b2"></i> 에러 수정 <i class="hm-r2"></i> 추가 요청 <i class="hm-p2"></i> 둘 다</span>`
      : `<span class="hm-lg">적음 <i class="hm-0"></i>${[1,2,3,4].map(i=>`<i class="hm-${mode==='req'?'r':'b'}${i}"></i>`).join('')} 많음</span>`;
    el.innerHTML = `<div class="hm-wrap"><div class="hm-m" style="grid-template-columns:repeat(${weeks+1},13px)">${months}</div><div class="hm">${cols}</div></div>
      <div class="hm-foot"><span>최근 ${weeks}주 · ${active}일 · ${total}${unit}</span><span>연속 ${streak}일</span>${lg}</div>`;
  }
};

// 업데이트 전에 로그인해 둔 사람: 지금 기록의 주인을 그 사람으로 둔다
if(SS.token && SS.loginId && !ls.get('ss_owner')) ls.set('ss_owner', SS.loginId);

const css = `
.login{font:inherit;font-size:13px;border:1px solid var(--db-e3e6ee,#e3e6ee);background:var(--db-ffffff,#fff);border-radius:6px;padding:3px 10px;cursor:pointer;white-space:nowrap}
.login.on{background:var(--db-f1ecfa,#f1ecfa);color:var(--dt-6b4fa0,#6b4fa0);border-color:transparent;font-weight:600}
.login.lo{margin-left:4px;color:var(--dt-5f6878,#5f6878);font-weight:400}
.login.lo:hover{border-color:var(--db-c9cedb,#c9cedb);color:var(--dt-1f2430,#1f2430)}
.login[hidden]{display:none}
.sv{font-size:12px;color:var(--dt-6b7280,#6b7280);white-space:nowrap}.sv.err{color:var(--dt-c0392b,#c0392b)}
.lm{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center}
.lm[hidden],.lm-box [hidden]{display:none!important}
.lm-back{position:absolute;inset:0;background:rgba(15,18,25,.45)}
.lm-box{position:relative;background:var(--db-ffffff,#fff);color:var(--dt-1f2430,#1f2430);border-radius:10px;padding:18px 20px;width:min(360px,92vw);box-shadow:0 10px 30px rgba(0,0,0,.25);font-size:14px;line-height:1.5;word-break:keep-all}
.lm-box h3{margin:0 0 12px;font-size:17px}
.lm-box label{display:block;font-size:13px;margin-bottom:10px;color:var(--dt-6b7280,#6b7280)}
.lm-box input{display:block;width:100%;box-sizing:border-box;margin-top:4px;font:inherit;font-size:15px;padding:7px 9px;border:1px solid var(--db-e3e6ee,#e3e6ee);border-radius:6px;color:var(--dt-1f2430,#1f2430)}
.lm-msg{min-height:1.2em;margin:4px 0;font-size:13px;color:var(--dt-c0392b,#c0392b)}.lm-msg.ok{color:var(--dt-1e7d4f,#1e7d4f)}
.lm-note{font-size:12px;color:var(--dt-6b7280,#6b7280);margin:6px 0 0}
.lm-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap}
.lm-btns button,.lm-row button{font:inherit;font-size:14px;padding:6px 14px;border-radius:6px;border:1px solid var(--db-e3e6ee,#e3e6ee);background:var(--db-ffffff,#fff);cursor:pointer}
.lm-btns button.pri{background:var(--db-6b4fa0,#6b4fa0);border-color:var(--db-6b4fa0,#6b4fa0);color:var(--dt-ffffff,#fff)}
.lm-row{display:flex;gap:6px;align-items:flex-end}.lm-row label{flex:1;margin:0}
.lm-box a{color:var(--dt-6b4fa0,#6b4fa0)}
.hm-wrap{overflow-x:auto;padding-bottom:2px}
.hm-m{display:grid;gap:0;font-size:11px;color:var(--dt-6b7280,#6b7280);height:16px;margin-left:0}.hm-m span{white-space:nowrap}
.hm{display:flex;gap:3px}.hm-col{display:grid;grid-template-rows:repeat(7,10px);gap:3px}
.hm i,.hm-lg i{display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--db-ebedf0,#ebedf0)}
.hm .hm-x{background:transparent}
.hm-b1{background:var(--db-fbdcdb,#fbdcdb)!important}.hm-b2{background:var(--db-f3aeac,#f3aeac)!important}.hm-b3{background:var(--db-e7827e,#e7827e)!important}.hm-b4{background:var(--db-d35b57,#d35b57)!important}
.hm-r1{background:var(--db-dbe8fb,#dbe8fb)!important}.hm-r2{background:var(--db-adc9f2,#adc9f2)!important}.hm-r3{background:var(--db-7eaae9,#7eaae9)!important}.hm-r4{background:var(--db-5689d8,#5689d8)!important}
.hm-p1{background:var(--db-e6dcf6,#e6dcf6)!important}.hm-p2{background:var(--db-c9b5ea,#c9b5ea)!important}.hm-p3{background:var(--db-a98cdb,#a98cdb)!important}.hm-p4{background:var(--db-8966c8,#8966c8)!important}
.hm-foot{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--dt-6b7280,#6b7280);margin-top:6px}
.hm-lg{margin-left:auto;display:flex;align-items:center;gap:3px}.hm-lg i:not(:first-child){margin-left:2px}
`;

const html = `
<div class="lm" id="loginModal" hidden>
  <div class="lm-back" data-close></div>
  <form class="lm-box" id="loginForm" autocomplete="off">
    <h3 id="lmTitle">로그인</h3>
    <div id="lmIn">
      <label>아이디<input id="lmId" autocomplete="off" maxlength="20" placeholder="반 번호 (예: G##)"></label>
      <label>비밀번호<input id="lmPw" type="password" autocomplete="off" maxlength="50"></label>
      <label id="lmPw2Row" hidden>비밀번호 확인<input id="lmPw2" type="password" autocomplete="off" maxlength="50"></label>
      <p class="lm-msg" id="lmMsg"></p>
      <p class="lm-note">로그인하면 풀었음 체크, 추리해 보기, 메모가 서버에 저장돼서 다른 PC에서도 이어서 할 수 있어요. 진행 상황은 관리자가 볼 수 있어요. 본인 확인용이라 다른 곳에 쓰는 비밀번호는 쓰지 마세요.</p>
    </div>
    <div id="lmOut" hidden>
      <p style="margin:0 0 10px"><b id="lmIdShow"></b> 로 로그인되어 있어요.</p>
      <div class="lm-row"><label>이름 (진행 관리 화면에 보여요)<input id="lmName" maxlength="20"></label><button type="button" id="lmNameSave">저장</button></div>
      <p class="lm-msg" id="lmMsg2"></p>
      <p style="margin:4px 0 0"><a href="mypage.html">마이페이지에서 출석·진행률 보기</a></p>
    </div>
    <div class="lm-btns"><button type="button" data-close>닫기</button><button type="submit" class="pri" id="lmGo">로그인</button></div>
  </form>
</div>`;

function paint(){
  const b = document.getElementById('loginBtn'); if(!b) return;
  b.textContent = SS.token ? (SS.name + ' 님') : '로그인';
  b.classList.toggle('on', !!SS.token);
  const o = document.getElementById('logoutBtn'); if(o) o.hidden = !SS.token;
}
// 로그아웃 (저장 안 된 진행을 먼저 올리고 나간다)
SS.logout = async function(){
  const t = SS.token; if(!t) return;
  if(SS.beforeLogout) { try{ await SS.beforeLogout(); }catch(e){} }
  SS.logoutLocal();
  SS.rpc('ss_logout', {p_token:t}).catch(()=>{});
};

function setup(){
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const btn = document.getElementById('loginBtn'); if(!btn){ return; }
  document.body.insertAdjacentHTML('beforeend', html);
  const $ = id => document.getElementById(id);
  const m = $('loginModal'), f = $('loginForm');
  let mode = 'login';
  function setMode(md, msg, ok){
    mode = md;
    $('lmIn').hidden = md==='out'; $('lmOut').hidden = md!=='out';
    $('lmPw2Row').hidden = md!=='setpw'; $('lmId').readOnly = md==='setpw';
    $('lmTitle').textContent = md==='setpw' ? '비밀번호 정하기' : md==='out' ? '내 정보' : '로그인';
    $('lmGo').textContent = md==='setpw' ? '정하고 로그인' : md==='out' ? '로그아웃' : '로그인';
    $('lmPw').placeholder = md==='setpw' ? '4자 이상' : '';
    $('lmMsg').textContent = msg || ''; $('lmMsg').className = 'lm-msg' + (ok ? ' ok' : '');
    if(md==='out'){ $('lmIdShow').textContent = SS.idLabel(SS.loginId); $('lmName').value = SS.name || ''; $('lmMsg2').textContent = ''; }
  }
  function open(){
    setMode(SS.token ? 'out' : 'login'); $('lmPw').value = ''; $('lmPw2').value = '';
    if(!SS.token && !$('lmId').value) $('lmId').value = ls.get('ss_last_id') || '';
    m.hidden = false;
    if(!SS.token) setTimeout(()=>($('lmId').value ? $('lmPw') : $('lmId')).focus(), 0);
  }
  function close(){ m.hidden = true; }
  SS.openLogin = open;
  // 로그인한 뒤에 내 이름을 누르면 바로 마이페이지로 (마이페이지에서는 내 정보·로그아웃 창)
  // 이름 옆 로그아웃 버튼
  const lo = document.createElement('button');
  lo.type = 'button'; lo.id = 'logoutBtn'; lo.className = 'login lo'; lo.textContent = '로그아웃'; lo.hidden = !SS.token;
  btn.after(lo);
  lo.addEventListener('click', ()=>SS.logout());
  btn.addEventListener('click', ()=>{
    if(SS.token && !/mypage\.html$/.test(location.pathname)){ location.href = 'mypage.html'; return; }
    open();
  });
  m.querySelectorAll('[data-close]').forEach(x=>x.addEventListener('click', close));
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && !m.hidden) close(); });
  $('lmNameSave').addEventListener('click', async ()=>{
    const ms = $('lmMsg2'); const n = $('lmName').value.trim();
    if(!n){ ms.className='lm-msg'; ms.textContent='이름을 넣어 주세요.'; return; }
    try{ await SS.setName(n); ms.className='lm-msg ok'; ms.textContent='저장했어요.'; }
    catch(e){ ms.className='lm-msg'; ms.textContent = /NOT_LOGGED_IN/.test(e.message) ? '로그인이 풀렸어요. 다시 로그인해 주세요.' : '저장하지 못했어요.'; }
  });
  f.addEventListener('submit', async e=>{
    e.preventDefault();
    const id = $('lmId').value.trim(), pw = $('lmPw').value, msg = $('lmMsg');
    $('lmGo').disabled = true;
    try{
      if(mode==='out'){
        close(); await SS.logout();
        return;
      }
      if(!id){ msg.className='lm-msg'; msg.textContent='아이디를 넣어 주세요.'; return; }
      if(mode==='login'){
        const r = await SS.rpc('ss_login', {p_id:id, p_pw:pw});
        if(r.status==='ok'){ close(); SS.login(r); return; }
        if(r.status==='set_pw'){ setMode('setpw', '처음 로그인이에요. 다른 사이트에서 쓰는 비밀번호 말고, 여기서만 쓸 간단한 비밀번호를 정해 주세요. 잊어버렸을 땐 관리자에게 말해 주세요.', true); $('lmPw').value=''; $('lmPw').focus(); return; }
        msg.className='lm-msg';
        msg.textContent = r.status==='locked' ? '여러 번 틀려서 1분 동안 잠겼어요. 잠시 뒤에 다시 해 주세요.' : '아이디나 비밀번호가 맞지 않아요.';
      } else {
        msg.className='lm-msg';
        if(pw.length < 4){ msg.textContent='비밀번호는 4자 이상이에요.'; return; }
        if(pw !== $('lmPw2').value){ msg.textContent='두 비밀번호가 달라요.'; return; }
        const r = await SS.rpc('ss_set_password', {p_id:id, p_pw:pw});
        if(r.status==='ok'){ close(); SS.login(r); return; }
        setMode('login', '이미 비밀번호가 정해진 아이디예요. 로그인해 주세요.');
      }
    }catch(err){
      msg.className='lm-msg';
      msg.textContent = /Could not find the function|PGRST202|HTTP 404/.test(err.message)
        ? '서버에 아직 로그인 기능이 없어요. 관리자가 SQL을 실행해야 해요.'
        : /PW_LENGTH/.test(err.message) ? '비밀번호는 4자 이상이에요.'
        : '서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.';
      console.error(err);
    }
    finally{ $('lmGo').disabled = false; }
  });
  paint();
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();

// ---- 사이드바 너비를 마우스로 조절 (넓은 화면만, 고른 너비는 기억) ----
// 사이드바를 넓혀도 본문 폭(880px)은 그대로 두고, 본문 양옆 빈 공간이 줄어든다.
// 빈 공간이 다 떨어지면 본문이 MAIN_MIN 아래로 줄지 않도록 사이드바 쪽을 멈춘다. 경계를 더블클릭하면 처음 너비로
const SIDE_DEF = 232, SIDE_MIN = 180, SIDE_MAX = 420, MAIN_MIN = 640;
function sideMax(){
  // 화면 폭 - 오른쪽 칸(넓은 화면에서만) - 여백 - 본문 최소 폭
  const rail = innerWidth >= 1480 ? 260 + 32 : 0;
  return Math.max(SIDE_MIN, Math.min(SIDE_MAX, innerWidth - rail - 72 - MAIN_MIN));
}
function applySide(w){
  w = Math.round(Math.min(sideMax(), Math.max(SIDE_MIN, w)));
  document.documentElement.style.setProperty('--side-w', w + 'px');
  return w;
}
const savedSide = +ls.get('ss_side_w');
if(savedSide >= SIDE_MIN && savedSide <= SIDE_MAX) applySide(savedSide);
// 창 크기가 바뀌면 고른 너비를 다시 맞춘다 (본문이 너무 좁아지지 않게)
addEventListener('resize', ()=>{ const w = +ls.get('ss_side_w'); if(w) applySide(w); });
function setupGrip(){
  const side = document.getElementById('side');
  if(!side || side.querySelector('.side-grip')) return;
  const st = document.createElement('style');
  st.textContent = `.side-grip{position:absolute;top:0;bottom:0;right:-4px;width:8px;z-index:4;cursor:col-resize;touch-action:none}
.side-grip::after{content:"";position:absolute;top:0;bottom:0;left:3px;width:2px;background:transparent;transition:background .15s}
.side-grip:hover::after,body.side-drag .side-grip::after{background:#b9a6dc}
body.side-drag{cursor:col-resize;user-select:none}
body.side-drag .side{transition:none!important}
body.side-hide .side-grip{display:none}
@media (max-width:899px){.side-grip{display:none}}`;
  document.head.append(st);
  if(getComputedStyle(side).position === 'static') side.style.position = 'relative';
  const g = document.createElement('div');
  g.className = 'side-grip'; g.title = '끌어서 목차 너비 조절 · 더블클릭하면 처음 너비로';
  side.append(g);
  let x0 = 0, w0 = 0;
  const move = e => { applySide(w0 + e.clientX - x0); };
  const up = () => {
    document.body.classList.remove('side-drag');
    removeEventListener('pointermove', move); removeEventListener('pointerup', up);
    ls.set('ss_side_w', String(Math.round(side.getBoundingClientRect().width)));
  };
  g.addEventListener('pointerdown', e => {
    if(e.button !== 0) return;
    e.preventDefault();
    x0 = e.clientX; w0 = side.getBoundingClientRect().width;
    document.body.classList.add('side-drag');
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  g.addEventListener('dblclick', () => { applySide(SIDE_DEF); ls.del('ss_side_w'); });
}
// ---- 마우스가 사이드바 위에 있으면 사이드바만 스크롤 (끝에 닿아도 본문은 안 움직임) ----
function setupSideWheel(){
  const side = document.getElementById('side');
  if(!side || side._wheel) return;
  side._wheel = true;
  side.addEventListener('wheel', e => {
    if(e.ctrlKey) return;                                   // Ctrl+휠 확대/축소는 그대로
    const box = side.querySelector('.side-in') || side;
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.clientHeight : 1;
    box.scrollTop += e.deltaY * k;
  }, {passive:false});
}
function setupSide(){ setupGrip(); setupSideWheel(); }
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupSide); else setupSide();
})();
