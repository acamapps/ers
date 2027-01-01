/* Draws the certificate on a canvas and wraps it in a one-page A4 PDF. No libraries needed. */
const Certificate = (() => {
  async function draw({team, mission, time, hints, date}){
    try { await Promise.all([document.fonts.load('700 80px "Cormorant Garamond"'), document.fonts.load('400 40px Inter')]); } catch(e){}
    const c=document.createElement('canvas'); c.width=1754; c.height=1240;
    const x=c.getContext('2d'), mid=877;
    const g=x.createRadialGradient(mid,0,50,mid,300,1300); g.addColorStop(0,'#17386c'); g.addColorStop(1,'#08162e');
    x.fillStyle=g; x.fillRect(0,0,1754,1240);
    x.strokeStyle='#d8c08a'; x.lineWidth=10; x.strokeRect(50,50,1654,1140); x.lineWidth=2; x.strokeRect(76,76,1602,1088);
    x.textAlign='center';
    const line=(text,y,size,colour,head)=>{ const font=()=>`${head?700:400} ${size}px ${head?'"Cormorant Garamond", Georgia, serif':'Inter, system-ui, sans-serif'}`;
      x.font=font(); while(x.measureText(text).width>1450 && size>20){ size-=2; x.font=font(); }
      x.fillStyle=colour; x.fillText(text,mid,y); };
    // gold star medal
    x.fillStyle='#d8c08a'; x.beginPath();
    for(let i=0;i<10;i++){ const a=i*Math.PI/5-Math.PI/2, r=i%2?34:78; x.lineTo(mid+r*Math.cos(a), 215+r*Math.sin(a)); }
    x.fill();
    line('Certificate of Escape',400,100,'#f1f5fc',true);
    line('This certifies that the team',500,38,'#9dc2ff');
    line(team,625,110,'#d8c08a',true);
    x.fillStyle='#d8c08a'; x.fillRect(mid-200,665,400,3);
    line('completed the mission',750,38,'#9dc2ff');
    line(mission,850,72,'#f1f5fc',true);
    line(`Time: ${time}  ·  Hints used: ${hints}`,950,48,'#f1f5fc');
    line(date,1060,34,'#9dc2ff');
    line('Escape Rooms · acamapps',1115,28,'#9dc2ff');
    return c;
  }
  function toPdf(canvas){
    const jpg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.92).split(',')[1]), ch=>ch.charCodeAt(0));
    const enc=new TextEncoder(), parts=[], offsets=[]; let len=0;
    const add=d=>{ const b=typeof d==='string'?enc.encode(d):d; parts.push(b); len+=b.length; };
    const obj=(n,body,stream)=>{ offsets[n]=len; add(`${n} 0 obj\n${body}\n`); if(stream){ add('stream\n'); add(stream); add('\nendstream\n'); } add('endobj\n'); };
    const draw='q 842 0 0 595 0 0 cm /Im0 Do Q';
    add('%PDF-1.4\n');
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
    obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    obj(4,`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
    obj(5,`<< /Length ${draw.length} >>`, draw);
    const xref=len;
    add('xref\n0 6\n0000000000 65535 f \n'+[1,2,3,4,5].map(n=>String(offsets[n]).padStart(10,'0')+' 00000 n \n').join(''));
    add(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts,{type:'application/pdf'});
  }
  async function download(info){
    const a=document.createElement('a'); a.href=URL.createObjectURL(toPdf(await draw(info))); a.download=info.file;
    document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  }
  return {download};
})();
