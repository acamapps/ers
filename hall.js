/* Hall of fame: talks to the Google Apps Script set up by the site owner (see config.js). */
const Fame = (() => {
  const url = () => (window.HALL_URL||'').trim();
  const ready = () => !!url();
  const validName = n => /^[\p{L}\p{N}][\p{L}\p{N} &!?.'’\-]{0,29}$/u.test(n);
  async function submit(game, team, seconds, hints){
    // text/plain keeps this a "simple" request, which Apps Script can accept
    const r = await fetch(url(), {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify({game, team, seconds, hints})});
    const j = await r.json(); if(!j.ok) throw new Error(j.error);
  }
  async function show(box, game){
    const say = t => { box.innerHTML=''; const p=document.createElement('p'); p.className='card'; p.textContent=t; box.append(p); };
    if(!ready()) return say('The hall of fame is not open yet. Check back soon!');
    say('Loading…');
    try {
      const rows = (await (await fetch(url()+'?game='+encodeURIComponent(game))).json()).rows;
      if(!rows.length) return say('No teams yet. Be the first!');
      box.innerHTML='<table class="board"><thead><tr><th>#</th><th>Team</th><th>Time</th><th>Hints</th><th>Date</th></tr></thead><tbody></tbody></table>';
      rows.forEach((row,i)=>{ const tr=box.querySelector('tbody').insertRow();
        [['🥇','🥈','🥉'][i]||i+1, row.team, `${Math.floor(row.seconds/60)}:${String(row.seconds%60).padStart(2,'0')}`, row.hints ?? '–', row.date]
          .forEach(v=>tr.insertCell().textContent=v); });   // textContent: names are never read as code
    } catch(e){ say('Could not load the hall of fame just now.'); }
  }
  return {ready, validName, submit, show};
})();
