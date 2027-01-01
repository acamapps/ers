/* Shared game engine for every mission. Each game page calls Game.start({...}). */
const Game = (() => {
  const $ = id => document.getElementById(id);
  const norm = t => t.toUpperCase().replace(/[^A-Z0-9]/g,'');
  // answers are scrambled so a quick peek at the code doesn't spoil them
  const hash = t => [...t].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0, 7);
  const dec = t => decodeURIComponent(escape(atob(t)));
  let G, s, KEY, LIMIT, SEG, app, ui = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} };

  /* ---------- sound (made in the browser, no audio files) ---------- */
  let ctx, muted = false;
  try { muted = localStorage.getItem('er-muted') === '1'; } catch(e){}
  function tone(freq, start=0, len=.12, type='sine', vol=.12){
    if(muted) return;
    try {
      ctx = ctx || new (window.AudioContext||window.webkitAudioContext)();
      if(ctx.state==='suspended') ctx.resume();
      const o=ctx.createOscillator(), g=ctx.createGain(), t=ctx.currentTime+start;
      o.type=type; o.frequency.value=freq; g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+len);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t+len);
    } catch(e){}
  }
  const sfx = {
    click: () => tone(520,0,.06,'triangle'),
    wrong: () => { tone(160,0,.25,'sawtooth'); tone(110,.18,.35,'sawtooth'); },
    right: () => [523,659,784,1047].forEach((f,i)=>tone(f,i*.09,.22,'triangle')),
    hint:  () => { tone(880,0,.15); tone(660,.12,.2); },
    win:   () => [523,523,523,659,784,659,784,1047].forEach((f,i)=>tone(f,i*.14,.3,'triangle',.16)),
    tick:  () => tone(1200,0,.04,'square',.05),
    key:   n => { const p={1:[697,1209],2:[697,1336],3:[697,1477],4:[770,1209],5:[770,1336],6:[770,1477],7:[852,1209],8:[852,1336],9:[852,1477],'*':[941,1209],0:[941,1336],'#':[941,1477]}[n]; p.forEach(f=>tone(f,0,.15,'sine',.08)); }
  };

  /* ---------- clock and countdown ring ---------- */
  const timeLeft = () => s.end ? s.end-Date.now() : LIMIT;
  function buildRing(){
    const R=26, C=32, gap=.05;
    const pt = a => `${(C+R*Math.sin(a)).toFixed(2)} ${(C-R*Math.cos(a)).toFixed(2)}`;
    let p='';
    for(let i=0;i<SEG;i++){
      const a=i/SEG*2*Math.PI+gap/2, b=(i+1)/SEG*2*Math.PI-gap/2, f=i/SEG;
      const col = f<.25?'#ff5c6c':f<.5?'#ff9d4d':f<.75?'#ffd55c':'#5ee08f';
      p+=`<path class="track" d="M${pt(a)}A${R} ${R} 0 0 1 ${pt(b)}"/><path class="seg" stroke="${col}" d="M${pt(a)}A${R} ${R} 0 0 1 ${pt(b)}"/>`;
    }
    $('ring').innerHTML=p;
  }
  let lastSecond = null;
  function tick(){
    const left = s.done ? LIMIT-s.took : timeLeft();
    const units = Math.max(0,left)/LIMIT*SEG;           // one segment per minute
    document.querySelectorAll('#ring .seg').forEach((p,i)=>p.style.opacity = Math.max(0,Math.min(1,units-i)));
    const t=Math.max(0,Math.ceil(left/1000));
    $('time').textContent = left<=0 ? "TIME'S UP" : `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
    $('clock').classList.toggle('low', !s.done && s.end>0 && t<=60);
    if(s.done || !s.end) return;
    if(t>0 && t<=10 && t!==lastSecond) sfx.tick();
    lastSecond=t;
    if(left<=0 && !s.late){ s.late=true; save(); sfx.wrong(); toast(G.lateText, 7000); }
  }
  function toast(text, ms=2200){
    const d=document.createElement('div'); d.className='toast'; d.setAttribute('role','status'); d.textContent=text;
    document.body.append(d); setTimeout(()=>d.remove(), ms);
  }
  function penalty(){
    s.end-=60000; save(); tick();
    $('clock').classList.remove('hit'); void $('clock').offsetWidth; $('clock').classList.add('hit');
  }

  /* ---------- moving through the game ---------- */
  function feedback(text){ const f=$('feedback'); if(f) f.textContent=text; }
  function wrong(text='Access denied. Try again.'){
    penalty(); sfx.wrong(); feedback(`${text} −1 minute.`); toast('−1 minute');
    app.classList.remove('shake'); void app.offsetWidth; app.classList.add('shake');
  }
  let moving=false;
  function solve(){
    if(moving) return; moving=true;
    sfx.right();
    const o=document.createElement('div'); o.className='unlocked';
    o.innerHTML='<div><span>🔓</span><b>Unlocked!</b></div>'; document.body.append(o);
    setTimeout(()=>{ o.remove(); moving=false; s.room++; ui={}; s.stage={};
      if(s.room>=G.rooms.length){ s.done=true; s.took=LIMIT-(s.end-Date.now()); sfx.win(); confetti(); }
      save(); render(); scrollTo(0,0); }, 1100);
  }
  function confetti(){
    for(let i=0;i<90;i++){ const c=document.createElement('i'); c.className='confetti';
      c.style.cssText=`left:${Math.random()*100}vw;background:${['#d8c08a','#9dc2ff','#5ee08f','#ff8b98','#fff'][i%5]};animation-delay:${Math.random()}s;animation-duration:${2+Math.random()*2}s`;
      document.body.append(c); setTimeout(()=>c.remove(),5000); }
  }

  /* ---------- switch grid puzzle (floodlights, lasers, seals) ---------- */
  function flipPuzzle(box, f){
    const start = () => { ui.on=Array(9).fill(false); f.start.forEach(flip); };
    function flip(i){ const r=Math.floor(i/3), c=i%3;
      [[r,c],[r-1,c],[r+1,c],[r,c-1],[r,c+1]].forEach(([y,x])=>{ if(y>=0&&y<3&&x>=0&&x<3) ui.on[y*3+x]=!ui.on[y*3+x]; }); }
    if(!ui.on) start();
    box.innerHTML='<div class="grid switches"></div><p><button class="alt" type="button">Reset</button></p>';
    const grid=box.firstChild;
    const draw=()=>{ grid.innerHTML=ui.on.map((on,i)=>`<button type="button" class="${on?'on':'alt'}" data-i="${i}" aria-label="Switch ${i+1}: ${on?f.bad:f.good}">${f.icon(on)}<small>${on?f.bad:f.good}</small></button>`).join('');
      grid.querySelectorAll('button').forEach(b=>b.onclick=()=>{ if(moving) return; sfx.click(); flip(+b.dataset.i); draw(); if(!ui.on.some(x=>x)) solve(); }); };
    box.querySelector('p button').onclick=()=>{ sfx.click(); start(); draw(); };
    draw();
  }

  /* ---------- screens ---------- */
  function render(){
    $('where').textContent = s.done?'Escaped':s.room<0?'Briefing':`Room ${s.room+1} of ${G.rooms.length}`;
    app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
    if(s.done) return finish();
    if(s.room<0){
      app.innerHTML=`<h1>${G.title}</h1>${G.cover}<p>${G.intro}</p>
      <p class="card">You have <b>${G.minutes} minutes</b>. Each room has 3 hints, and the last hint gives the answer. Share one screen and work as a team.</p>
      <p class="card">📜 <b>Escape within ${G.minutes} minutes</b> to earn a certificate and a place in the hall of fame. If time runs out you can still finish, just for fun.</p>
      <p class="card penalty">➖ <b>Every hint costs 1 minute, and so does every wrong answer.</b> Think before you press Enter!</p>
      <p class="card warn">⏱️ <b>Once the clock starts, it cannot be paused.</b> It keeps running if you go back to All games, or close the page and return later. Make sure your team is ready before you start.</p>
      ${G.players?'<p class="card"><label>How many players? <select id="np">'+[2,3,4,5,6].map(n=>`<option ${n===3?'selected':''}>${n}</option>`).join('')+'</select></label></p>':''}
      <button id="go">Start the clock</button> <a class="fame-link" href="halloffame.html#${G.id}">🏆 Hall of fame</a>`;
      $('go').onclick=()=>{ sfx.right(); s.end=Date.now()+LIMIT; s.room=0; if(G.players) s.players=+$('np').value; ui={}; save(); render(); tick(); };
      return;
    }
    const r=G.rooms[s.room];
    const msg = x => `<p class="card msg">📻 <b>${G.guide}:</b> ${x}</p>`;
    const found=G.rooms.slice(0,s.room).filter(x=>x.evidence).map(x=>`<li>${x.evidence}</li>`).join('');
    app.innerHTML=`<h2>${r.name}</h2>${found?`<details class="card casefile"><summary>🗂️ Case file: evidence so far</summary><ul>${found}</ul></details>`:''}${r.art||''}${r.msg?msg(r.msg):''}${r.body||''}<div id="puzzle"></div>`+
      (r.ask?`<form id="f"><label>${r.ask}<input id="in" autocomplete="off"></label><button>Enter</button></form>`:'')+
      `<p id="feedback" role="status"></p><div id="hints"></div><p><button type="button" class="alt" id="hint"></button></p>`+
      `<details><summary>Radio message log</summary>${G.rooms.slice(0,s.room+1).filter(x=>x.msg).map(x=>`<p class="card msg">${x.msg}</p>`).join('')}</details>`;
    // hints are added in place so a half-finished puzzle is not reset
    const drawHints=()=>{ const used=s.hints[s.room]||0;
      $('hints').innerHTML=r.hints.slice(0,used).map((t,i)=>`<p class="card">💡 Hint ${i+1}: ${dec(t)}</p>`).join('');
      if(used>=3) $('hint').parentNode.hidden=true; else $('hint').textContent=`Get hint ${used+1} (−1 minute)`; };
    drawHints();
    $('hint').onclick=()=>{ s.hints[s.room]=(s.hints[s.room]||0)+1; penalty(); sfx.hint(); drawHints(); };
    if(r.flip) flipPuzzle($('puzzle'), r.flip);
    if(r.mount) r.mount($('puzzle'), {ui, sfx, solve, wrong, note:feedback, tone, save, state:s.stage||(s.stage={}), room:s.room, players:s.players||3});
    const f=$('f');
    if(f) f.onsubmit=e=>{ e.preventDefault(); if(moving) return;
      const v=norm($('in').value); if(!v) return feedback('Type an answer first.');
      if([].concat(r.a).includes(hash(v))) return solve();
      if(r.nudge && r.nudge[hash(v)]) return feedback(r.nudge[hash(v)]);
      wrong(); $('in').select(); };
  }

  function finish(){
    const secs=Math.round(s.took/1000), m=Math.floor(secs/60), sec=secs%60;
    const over=s.took>LIMIT;
    const timeText=`${m} min ${sec} sec`;
    const hints=Object.values(s.hints).reduce((a,b)=>a+b,0);
    app.innerHTML=`<h1>${G.winTitle}</h1>${G.winArt}<p>${G.winText}</p>
      <p class="card">Your time, including penalties: <b>${timeText}</b>${''}<br>Hints used: <b>${hints}</b></p>
      ${over?`<p class="card warn">⏱️ You made it out, but after the ${G.minutes} minutes were up, so there's no certificate or hall of fame entry this time. Play again and beat the clock!</p>`:`
      <section class="card"><h2>📜 Certificate &amp; hall of fame</h2>
        <label>Team name<input id="team" class="asis" maxlength="30" autocomplete="off"></label>
        <p><small>Use a made-up team name, not anyone's full name.</small></p>
        <button id="cert" type="button">Download certificate (PDF)</button>
        <button id="send" type="button" class="alt">Add to hall of fame</button>
        <p id="feedback" role="status"></p></section>`}
      <h2>🏆 Hall of fame</h2><div id="board"></div>
      <p><button class="alt" id="again">Play again</button></p><p><a href="index.html">← All escape rooms</a></p>`;
    if(!over) claim(secs,timeText,hints);
    Fame.show($('board'), G.id);
    $('again').onclick=restart;
  }
  function claim(secs,timeText,hints){
    const team=$('team'); team.value=s.team||'';
    const name=()=>{ const n=team.value.trim().replace(/\s+/g,' ');
      if(!Fame.validName(n)){ feedback("Enter a team name: letters, numbers, spaces and & ! ? . ' - only."); team.focus(); return null; }
      s.team=n; save(); return n; };
    $('cert').onclick=async()=>{ const n=name(); if(!n) return;
      if(!s.date){ s.date=new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}); save(); }
      await Certificate.download({team:n, mission:G.title, time:timeText, hints, date:s.date, file:`${G.id}-certificate.pdf`}); };
    const send=$('send');
    const sent=()=>{ send.disabled=true; send.textContent='Sent for approval ✓'; };
    if(!Fame.ready()){ send.disabled=true; send.textContent='Hall of fame coming soon'; }
    else if(s.submitted) sent();
    send.onclick=async()=>{ const n=name(); if(!n) return;
      send.disabled=true; feedback('Sending…');
      try { await Fame.submit(G.id, n, secs, hints); s.submitted=true; save(); sent(); feedback('Nice one! Your team will appear once the name has been approved.'); }
      catch(e){ send.disabled=false; feedback('Could not send just now. Check your connection and try again.'); } };
  }
  function restart(){ try{localStorage.removeItem(KEY)}catch(e){} location.reload(); }

  function start(config){
    G=config; KEY=G.key; LIMIT=G.minutes*60000; SEG=G.minutes; app=$('app');
    s={room:-1, end:0, hints:{}, done:false, took:0, late:false};
    try { s=Object.assign(s, JSON.parse(localStorage.getItem(KEY))||{}); } catch(e){}
    const head=document.querySelector('header');
    head.innerHTML=`<a class="back" href="index.html" aria-label="All games">←<span> All games</span></a><span id="where"></span>
      <div class="right"><button type="button" id="mute"></button><div id="clock"><svg id="ring" viewBox="0 0 64 64" aria-hidden="true"></svg><span id="time"></span></div></div>`;
    const m=$('mute'), drawMute=()=>{ m.textContent=muted?'🔇':'🔊'; m.setAttribute('aria-label',muted?'Turn sound on':'Turn sound off'); };
    m.onclick=()=>{ muted=!muted; try{localStorage.setItem('er-muted',muted?'1':'0')}catch(e){} drawMute(); sfx.click(); };
    drawMute(); buildRing(); render(); tick(); setInterval(tick,250);
    head.ondblclick=e=>{ if(!e.target.closest('a,button') && confirm('Restart the whole game?')) restart(); };
  }

  /* ---------- drawing helper for room pictures ---------- */
  const scene = (label, inner, c1='#0d2348', c2='#050e1f') => `<svg class="scene" viewBox="0 0 600 170" role="img" aria-label="${label}"><rect width="600" height="170" fill="${c2}"/><rect width="600" height="125" fill="${c1}"/>${inner}</svg>`;
  return {start, scene};
})();
