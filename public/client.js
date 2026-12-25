import * as Y from 'yjs';
const $=s=>document.querySelector(s),cv=$('canvas'),g=cv.getContext('2d'),nav=$('nav');
const h=new URLSearchParams(location.hash.slice(1)),board=h.get('board'),token=h.get('token');
const api=(path,body,tk=token)=>fetch(path,{method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+tk},body:body&&JSON.stringify(body)}).then(r=>{if(!r.ok)throw alert('Error '+r.status);return r.json()});
const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;nav.append(b)};
const open=(b,t)=>{location.hash=`board=${b}&token=${t}`;location.reload()};
if(!board){
  const start=async mode=>{const name=prompt('Name'),password=prompt('Password');const {token:t}=await api('/api/auth/'+mode,{name,password});const r=await api('/api/boards',{},t);open(r.board_id,r.token)};
  button('Register + new board',()=>start('register'));button('Log in + new board',()=>start('login'));
}else main();
function main(){
  const doc=new Y.Doc(),map=doc.getMap('objects'),key='mirro:'+board,LOCAL='local';
  const saved=localStorage.getItem(key);if(saved)Y.applyUpdate(doc,Uint8Array.from(atob(saved),c=>c.charCodeAt(0)),'load');
  const undo=new Y.UndoManager(map,{trackedOrigins:new Set([LOCAL])});
  let ws,role='viewer',view={x:0,y:0,k:1},sel=new Set(),drag,cursors={},queued;
  const can=()=>role=='editor'||role=='owner';
  const draw=()=>queued||(queued=requestAnimationFrame(render));
  function connect(){
    ws=new WebSocket(`${location.protocol=='https:'?'wss':'ws'}://${location.host}/?board=${board}&token=${token}`);ws.binaryType='arraybuffer';
    ws.onmessage=e=>{
      if(typeof e.data!='string'){Y.applyUpdate(doc,new Uint8Array(e.data),'remote');return}
      const m=JSON.parse(e.data);
      if(m.role){role=m.role;if(can())ws.send(Y.encodeStateAsUpdate(doc))}
      if(m.cursor)cursors[m.cursor.id]=m.cursor;if(m.gone)delete cursors[m.gone];
      if(m.comment)alert(`${m.comment.by}: ${m.comment.text}`);draw();
    };
    ws.onclose=e=>{if(e.code!=4001)setTimeout(connect,1500)};
  }
  doc.on('update',(u,origin)=>{
    if(origin!='remote'&&origin!='load'&&ws?.readyState==1)ws.send(u);
    clearTimeout(doc.t);doc.t=setTimeout(()=>{let s='';for(const c of Y.encodeStateAsUpdate(doc))s+=String.fromCharCode(c);try{localStorage.setItem(key,btoa(s))}catch{}},500);draw();
  });
  const edit=fn=>can()&&doc.transact(fn,LOCAL);
  const add=type=>edit(()=>{
    const m=new Y.Map(),ends=[...sel];
    const o={type,x:(innerWidth/2-view.x)/view.k,y:(innerHeight/2-view.y)/view.k,w:type=='frame'?400:140,h:type=='frame'?300:90,text:type=='connector'?'':type};
    if(type=='connector'&&ends.length==2){o.from=ends[0];o.to=ends[1]}
    for(const k in o)m.set(k,o[k]);map.set(crypto.randomUUID(),m);
  });
  const box=m=>{const o=m.toJSON(),a=map.get(o.from),b=map.get(o.to);if(a&&b){o.x=a.get('x')+a.get('w')/2;o.y=a.get('y')+a.get('h')/2;o.w=b.get('x')+b.get('w')/2-o.x;o.h=b.get('y')+b.get('h')/2-o.y}return o};
  function render(){
    queued=0;cv.width=innerWidth;cv.height=innerHeight;g.setTransform(view.k,0,0,view.k,view.x,view.y);
    for(const [i,m] of map){
      const o=box(m),sx=o.x*view.k+view.x,sy=o.y*view.k+view.y;
      if(o.type!='connector'&&(sx>cv.width||sy>cv.height||sx+o.w*view.k<0||sy+o.h*view.k<0))continue;
      g.strokeStyle=sel.has(i)?'#06f':'#444';g.lineWidth=sel.has(i)?3:1;g.beginPath();
      if(o.type=='connector'){g.moveTo(o.x,o.y);g.lineTo(o.x+o.w,o.y+o.h)}
      else if(o.type=='ellipse')g.ellipse(o.x+o.w/2,o.y+o.h/2,Math.abs(o.w/2),Math.abs(o.h/2),0,0,7);
      else if(o.type!='text')g.rect(o.x,o.y,o.w,o.h);
      if(o.type=='sticky'){g.fillStyle='#ffe66d';g.fill()}
      g.stroke();g.fillStyle='#111';g.font='14px system-ui';
      String(o.text||'').split('\n').forEach((l,n)=>g.fillText(l,o.x+8,o.y+20+n*18));
    }
    for(const c of Object.values(cursors)){g.fillStyle='#d33';g.fillRect(c.x,c.y,6,6);g.fillText(c.name,c.x+8,c.y)}
  }
  const world=e=>({x:(e.clientX-view.x)/view.k,y:(e.clientY-view.y)/view.k});
  cv.onpointerdown=e=>{
    const p=world(e),hit=[...map].reverse().find(([,m])=>{const o=box(m);return p.x>=Math.min(o.x,o.x+o.w)&&p.x<=Math.max(o.x,o.x+o.w)&&p.y>=Math.min(o.y,o.y+o.h)&&p.y<=Math.max(o.y,o.y+o.h)});
    if(!e.shiftKey&&!(hit&&sel.has(hit[0])))sel.clear();
    if(hit){sel.add(hit[0]);const o=hit[1].toJSON();drag={p,id:hit[0],o,resize:p.x>o.x+o.w-14&&p.y>o.y+o.h-14}}else drag={pan:{x:e.clientX-view.x,y:e.clientY-view.y}};
    undo.stopCapturing();cv.setPointerCapture(e.pointerId);draw();
  };
  cv.onpointermove=e=>{
    const p=world(e);if(ws.readyState==1)ws.send(JSON.stringify({cursor:p}));
    if(!drag)return;
    if(drag.pan){view.x=e.clientX-drag.pan.x;view.y=e.clientY-drag.pan.y;return draw()}
    edit(()=>{const m=map.get(drag.id),o=drag.o,dx=p.x-drag.p.x,dy=p.y-drag.p.y;if(!m)return;
      if(drag.resize){m.set('w',Math.max(30,o.w+dx));m.set('h',Math.max(30,o.h+dy))}else{m.set('x',o.x+dx);m.set('y',o.y+dy)}});
  };
  cv.onpointerup=()=>drag=null;
  cv.ondblclick=()=>{const i=[...sel][0],m=map.get(i);if(!m)return;const t=prompt('Text',m.get('text'));if(t!==null)edit(()=>m.set('text',t))};
  cv.onwheel=e=>{e.preventDefault();const p=world(e);view.k=Math.min(4,Math.max(.1,view.k*(e.deltaY<0?1.1:.9)));view.x=e.clientX-p.x*view.k;view.y=e.clientY-p.y*view.k;draw()};
  for(const t of ['sticky','rect','ellipse','text','connector','frame'])button(t,()=>add(t));
  button('delete',()=>edit(()=>sel.forEach(i=>map.delete(i))));button('undo',()=>undo.undo());button('redo',()=>undo.redo());
  const base='/api/boards/'+board;
  const ai=kind=>async()=>{
    const {job}=await api(`${base}/ai/${kind}`,{ids:kind=='cluster'?[...sel]:[],prompt:kind=='diagram'?prompt('Describe the diagram'):''});
    const poll=async()=>{const s=await api(`${base}/jobs/${job}`);if(s.status=='running')return setTimeout(poll,1000);
      if(s.status=='error')return alert(s.error);button('undo AI',()=>api(`${base}/jobs/${job}/undo`,{}))};poll();
  };
  for(const k of ['cluster','diagram','summary'])button('AI '+k,ai(k));
  button('comment',()=>{const text=prompt('Comment (use @name to mention)');if(text)api(base+'/comments',{object:[...sel][0],text})});
  button('comments',async()=>alert((await api(base+'/comments')).map(c=>c.by+': '+c.text).join('\n')||'None'));
  button('save version',()=>api(base+'/versions',{}));
  button('restore',async()=>{const v=await api(base+'/versions');const pick=prompt('Versions: '+v.join(', '));if(pick)api(`${base}/restore/${Number(pick)}`,{})});
  button('share',async()=>{const {token:t}=await api(base+'/share',{role:prompt('viewer, commenter or editor')});prompt('Share link',`${location.origin}/#board=${board}&token=${t}`)});
  onresize=draw;connect();draw();
}
