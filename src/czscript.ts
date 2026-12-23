// Generado a partir de WebScript.swift (app I3D). La vista 3D es propia de la web (giro con imágenes).
export const CART_JS_FULL = String.raw`var cat=CFG.cat,cur=CFG.cur,phone=CFG.phone,ig=CFG.ig,mail=CFG.mail,tag=CFG.tag,CZ=CFG.cz||{},PH=CFG.ph||{};
var KEY='pedido:'+tag,WHO='pedido-nombre:'+tag,NOTES='pedido-notas:'+tag;
function $(id){return document.getElementById(id);}
function each(sel,fn,root){[].slice.call((root||document).querySelectorAll(sel)).forEach(fn);}
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){return {};}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(cart));}catch(e){}}
function getv(k){try{return localStorage.getItem(k)||'';}catch(e){return '';}}
function putv(k,v){try{localStorage.setItem(k,v);}catch(e){}}
var cart=load();
var items=[].slice.call(document.querySelectorAll('article[data-name]'));
var bar=$('bar'),panel=$('panel'),list=$('list'),who=$('who'),notes=$('notes'),msg=$('msg');
function fmt(v){try{return v.toLocaleString('es-ES',{style:'currency',currency:cur});}catch(e){return v.toFixed(2)+' '+cur;}}
function esc(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function pkey(e){return e.name+'|'+e.ref;}
/* Grupo de volumen: las unidades de productos del mismo grupo se suman para el precio */
function gkey(e){return e.vg?'g:'+e.vg:'p:'+pkey(e);}
function qtyBy(fn,k,skip){var q=0;Object.keys(cart).forEach(function(x){var e=cart[x];if(x!==skip&&e&&e.n>0&&fn(e)===k)q+=e.n;});return q;}
function unitFor(price,tiers,q){var u=price||0;(tiers||[]).forEach(function(t){if(q>=t[0])u=t[1];});return u;}
function unit(e){return unitFor(e.price,e.tiers,qtyBy(gkey,gkey(e)));}
function entries(){return Object.keys(cart).map(function(k){var e=cart[k];if(e)e.k=k;return e;}).filter(function(e){return e&&e.n>0;});}
function readCard(a){var t=[];try{t=JSON.parse(a.dataset.tiers||'[]');}catch(x){}var base=+a.dataset.price||0,o=a._offer;
  return {name:a.dataset.name,ref:a.dataset.ref,price:o?o.p:base,base:base,tiers:o?o.t:t,vg:a.dataset.vg||'',promo:o?o.n:''};}

/* ---------- Ofertas (la página decide según la fecha) ---------- */
var NOW=Date.now();
function liveOffer(a){var list=[],best=null;try{list=JSON.parse(a.dataset.offers||'[]');}catch(x){}
  list.forEach(function(o){if(NOW>=o.s&&(!o.e||NOW<o.e)&&(!best||o.p<best.p))best=o;});return best;}
function countdown(ms){var m=Math.max(0,Math.ceil(ms/60000)),d=Math.floor(m/1440),h=Math.floor(m%1440/60),mi=m%60;
  return d>0?d+' d '+h+' h':(h>0?h+' h '+mi+' min':mi+' min');}
var deals=0,first=false;
items.forEach(function(a){
  var o=liveOffer(a);a._offer=o;if(!o)return;
  deals++;if(o.f)first=true;a.classList.add('deal');
  var r=a.querySelector('.ribbon');if(r){r.textContent=o.b;r.style.background=o.bg;r.style.color=o.fg;r.hidden=false;}
  var base=+a.dataset.price||0,w=a.querySelector('.was'),n=a.querySelector('.now'),sv=a.querySelector('.save'),vt=a.querySelector('.vt');
  if(w&&base>0){w.textContent=fmt(base);w.hidden=false;}
  if(n)n.textContent=(n.dataset.from?'Desde ':'')+fmt(o.p);
  if(sv&&base>o.p){sv.textContent='Ahorras '+fmt(base-o.p);sv.hidden=false;}
  if(vt&&o.v)vt.textContent=o.v;
});
/* Los productos en oferta, primero */
if(first)each('.grid,.list',function(g){[].slice.call(g.children).filter(function(c){return c.classList.contains('deal');}).reverse().forEach(function(c){g.insertBefore(c,g.firstChild);});});
/* Secciones sin ofertas (para el filtro) */
each('h2.section',function(h){var g=h.nextElementSibling;if(g&&!g.querySelector('.deal')){h.classList.add('nodeals');g.classList.add('nodeals');}});
function onlyDeals(on){document.body.classList.toggle('only-deals',on);var c=document.querySelector('.chip-deal');if(c)c.setAttribute('aria-pressed',on);}
var chips=$('chips');
if(chips&&deals>0){
  var chip=document.createElement('a');chip.href='#';chip.className='chip-deal';chip.textContent='🔥 Ofertas ('+deals+')';chip.setAttribute('role','button');
  chip.onclick=function(ev){ev.preventDefault();onlyDeals(!document.body.classList.contains('only-deals'));};
  chips.insertBefore(chip,chips.firstChild);chips.hidden=false;
}
/* Banners: «Muy pronto», en oferta o fuera */
function paintPromos(){
  NOW=Date.now();
  each('.promo',function(b){
    var s=+b.dataset.s,e=+b.dataset.e||0,t=+b.dataset.t||s,state=NOW<s?(NOW>=t?'soon':''):(e&&NOW>=e?'':'live');
    if(b.dataset.state&&b.dataset.state!==state&&b.dataset.state!=='')location.reload();
    b.dataset.state=state;b.hidden=!state;b.classList.toggle('soon',state==='soon');
    var c=b.querySelector('.promo-c');
    if(c)c.textContent=!state||b.dataset.cd!=='1'||(state==='live'&&!e)?'':(state==='soon'?'⏳ Empieza en '+countdown(s-NOW):'⏳ Termina en '+countdown(e-NOW));
  });
}
paintPromos();setInterval(paintPromos,30000);
each('.promo-go',function(btn){btn.onclick=function(){
  var d=document.querySelector('article.deal');
  if(d){onlyDeals(true);d.scrollIntoView({behavior:'smooth',block:'center'});}
  else{var cats=document.querySelector('.cats');if(cats)cats.scrollIntoView({behavior:'smooth'});}
};});
/* Portada: catálogos con ofertas */
each('a.cat[data-promo]',function(a){var w=[];try{w=JSON.parse(a.dataset.promo||'[]');}catch(x){}
  if(w.some(function(x){return NOW>=x[0]&&(!x[1]||NOW<x[1]);})){var r=a.querySelector('.ribbon');if(r)r.hidden=false;}});

/* ---------- Galería de fotos reales ---------- */
var lb=$('lb');
function openLB(list,start){
  if(!lb||!list||!list.length)return;
  var st=$('lbs'),h='';
  list.forEach(function(src){h+='<img src="'+src+'" alt="">';});
  st.innerHTML=h;lb.hidden=false;document.body.classList.add('lock');
  var n=$('lbn');function count(){var i=Math.round(st.scrollLeft/Math.max(1,st.clientWidth));n.textContent=(i+1)+' / '+list.length;}
  st.onscroll=count;
  setTimeout(function(){st.scrollLeft=(start||0)*st.clientWidth;count();},20);
}
if(lb){
  $('lbx').onclick=function(){lb.hidden=true;if(!S)document.body.classList.remove('lock');};
  lb.onclick=function(ev){if(ev.target===lb){lb.hidden=true;if(!S)document.body.classList.remove('lock');}};
}
items.forEach(function(a){
  var ph=PH[a.dataset.pid],fr=a.querySelector('.frame');
  if(ph&&ph.length&&fr){fr.classList.add('zoom');fr.setAttribute('data-n',ph.length>1?ph.length+' fotos':'');fr.onclick=function(){openLB(ph,0);};}
});

/* ---------- Pedido ---------- */
function text(){
  var es=entries(),groups={},order=[],total=0,units=0,saved=0;
  es.forEach(function(e){units+=e.n;total+=e.n*unit(e);var g=e.cat||'';if(!groups[g]){groups[g]=[];order.push(g);}
    if(e.base>e.price)saved+=e.n*(e.base-e.price);
    var l='- '+e.n+' × '+e.name+e.ref+(e.promo&&e.base>e.price?' (oferta '+e.promo+')':'')+(e.opt?' — '+e.opt:'');
    (e.lines||[]).forEach(function(x){l+='\n   ↳ '+x;});
    if(e.notes)l+='\n   ↳ Notas: '+e.notes;
    (e.codes||[]).forEach(function(c){if(c)l+='\n   ↳ Código: '+c;});
    groups[g].push(l);});
  var t='¡Hola! Quiero hacer este pedido:';
  order.forEach(function(g){t+='\n'+(order.length>1&&g?'\nCatálogo «'+g+'»:\n':'\n')+groups[g].join('\n');});
  if(total>0)t+='\n\nTotal aproximado: '+fmt(total);
  if(saved>0.004)t+='\nAhorro con las ofertas: '+fmt(saved);
  var nt=notes?notes.value.trim():'';if(nt)t+='\nNotas del pedido: '+nt;
  var w=who?who.value.trim():'';if(w)t+='\nNombre: '+w;
  t+='\n'+tag;
  return {t:t,units:units,total:total,saved:saved};
}
function paintCards(){
  items.forEach(function(a){
    var info=readCard(a);
    if(a.querySelector('.cz-open')){
      var q=qtyBy(pkey,pkey(info)),b=a.querySelector('.incart');
      if(b){b.hidden=q===0;b.textContent=q+(q===1?' unidad en tu pedido':' unidades en tu pedido');}
      a.classList.toggle('on',q>0);return;
    }
    var nEl=a.querySelector('.n');if(!nEl)return;
    var e=cart[pkey(info)],n=e?e.n:0,opt=a.querySelector('.opt');
    nEl.textContent=n;
    if(opt){opt.hidden=n===0;if(e&&document.activeElement!==opt)opt.value=e.opt||'';}
    a.classList.toggle('on',n>0);
  });
}
function paintList(){
  var h='';
  entries().forEach(function(e){
    var u=unit(e);
    h+='<div class="row"><div class="rtxt"><b>'+e.n+' ×</b> '+esc(e.name)+(e.opt?' <i>('+esc(e.opt)+')</i>':'')+(e.cat&&e.cat!==cat?' <small>· '+esc(e.cat)+'</small>':'');
    if(u>0)h+='<span class="sub">'+fmt(u)+' c/u'+(u<e.price-0.001?' (precio por volumen'+(e.vg?' «'+esc(e.vg)+'»':'')+')':'')+'</span>';
    (e.lines||[]).forEach(function(x){h+='<span class="sub">'+esc(x)+'</span>';});
    if(e.notes)h+='<span class="sub">Notas: '+esc(e.notes)+'</span>';
    h+='</div><div class="racts">';
    if(e.pid&&CZ[e.pid]&&document.querySelector('article[data-pid="'+e.pid+'"]'))h+='<button type="button" data-e="'+esc(e.k)+'" aria-label="Cambiar">✎</button>';
    h+='<button type="button" data-k="'+esc(e.k)+'" aria-label="Quitar">✕</button></div></div>';
  });
  h+='<button type="button" id="clear" class="link">Vaciar el pedido</button>';
  list.innerHTML=h;
  each('button[data-k]',function(b){b.onclick=function(){delete cart[b.dataset.k];save();update();};},list);
  each('button[data-e]',function(b){b.onclick=function(){var e=cart[b.dataset.e];if(e)openCZ(e.pid,b.dataset.e);};},list);
  $('clear').onclick=function(){cart={};save();update();panel.hidden=true;};
}
function update(){
  if(!bar)return;
  var r=text();bar.hidden=r.units===0;
  $('units').textContent=r.units+(r.units===1?' pieza':' piezas');
  $('total').textContent=r.total>0?fmt(r.total):'';
  var sv=$('saved');if(sv){sv.textContent=r.saved>0.004?'Ahorras '+fmt(r.saved):'';}
  paintCards();if(!panel.hidden)paintList();
}
function change(a,delta){
  var info=readCard(a),k=pkey(info),e=cart[k]||{name:info.name,ref:info.ref,n:0,opt:''};
  e.price=info.price;e.base=info.base;e.promo=info.promo;e.tiers=info.tiers;e.vg=info.vg;e.cat=cat;e.n=Math.max(0,(e.n||0)+delta);
  var o=a.querySelector('.opt');e.opt=o?o.value.trim():'';
  if(e.n>0)cart[k]=e;else delete cart[k];save();update();
}
function toast(t){var el=$('toast');if(!el)return;el.textContent=t;el.hidden=false;el.classList.remove('show');void el.offsetWidth;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(function(){el.hidden=true;},2200);}
function copy(t){
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){msg.textContent='Pedido copiado: pégalo en el mensaje.';},function(){msg.textContent='No se pudo copiar.';});}
  else{msg.textContent='No se pudo copiar.';}}
if(bar){
  who.value=getv(WHO);notes.value=getv(NOTES);
  items.forEach(function(a){
    var p=a.querySelector('.plus'),m=a.querySelector('.minus'),o=a.querySelector('.opt'),c=a.querySelector('.cz-open');
    if(p)p.onclick=function(){change(a,1);};
    if(m)m.onclick=function(){change(a,-1);};
    if(o)o.oninput=function(){var e=cart[pkey(readCard(a))];if(e){e.opt=this.value.trim();save();}};
    if(c)c.onclick=function(){openCZ(a.dataset.pid,null);};
  });
  who.oninput=function(){putv(WHO,who.value);};
  notes.oninput=function(){putv(NOTES,notes.value);};
  $('toggle').onclick=function(){panel.hidden=!panel.hidden;if(!panel.hidden)paintList();};
  window.addEventListener('pageshow',function(){cart=load();update();});
  window.addEventListener('storage',function(){cart=load();update();});
  each('#bar .send button',function(b){
    b.onclick=function(){
      var t=text().t,to=b.dataset.to;
      if(to==='wa'){location.href='https://wa.me/'+phone+'?text='+encodeURIComponent(t);}
      else if(to==='ig'){copy(t);setTimeout(function(){location.href='https://ig.me/m/'+ig;},700);}
      else if(to==='mail'){location.href='mailto:'+mail+'?subject='+encodeURIComponent('Pedido')+'&body='+encodeURIComponent(t);}
      else{copy(t);}
    };
  });
}

/* ---------- Vista 3D (giro hecho con imágenes; ver src/spin.ts) ----------
   Cada hoja trae las vistas de una altura. Sus canales R, G y B son la luz de cada
   grupo de color: aquí se pinta cada uno con el filamento elegido. */
var V3={box:null,cv:null,ctx:null,model:null,img:{},f:0,e:0,raf:0,on:false,auto:true,last:0,drag:null,key:'',tmp:null};
function size3D(){V3.key='';}
function sheet3D(l,e,cb){
  var m=V3.model,u=m.hojas[l][e],x=V3.img[u];
  if(!x){x=V3.img[u]={im:new Image(),ok:false,bad:false,cb:[]};
    x.im.onload=function(){x.ok=true;x.cb.splice(0).forEach(function(f){f(true);});};
    x.im.onerror=function(){x.bad=true;delete V3.img[u];x.cb.splice(0).forEach(function(f){f(false);});};
    x.im.src=u;}
  if(cb){if(x.ok)cb(true);else x.cb.push(cb);}
  return x.ok?x.im:null;
}
function hexes3D(){
  var u=S.units[S.cur];
  return (V3.model.groups||[]).map(function(g){
    var hex=g.hex;
    if(g.slot){for(var j=0;j<S.cfg.slots.length;j++){var s=S.cfg.slots[j];if(s.id===g.slot){var hx=slotHex(S.cfg,u,s);if(hx)hex=hx;}}}
    return hex;
  });
}
function draw3D(){
  if(!S||!V3.model)return;
  var m=V3.model,n=m.n,f=((Math.round(V3.f)%n)+n)%n,e=V3.e,hx=hexes3D(),key=[f,e,hx.join()].join('|');
  if(key===V3.key)return;
  var ims=[];
  for(var l=0;l<m.hojas.length;l++){var im=sheet3D(l,e);if(!im){sheet3D(l,e,function(){V3.key='';});return;}ims.push(im);}
  V3.key=key;
  var z=m.px,sx=(f%m.cols)*z,sy=Math.floor(f/m.cols)*z,out=null,o=null,t=V3.tmp;
  for(l=0;l<ims.length;l++){
    t.clearRect(0,0,z,z);t.drawImage(ims[l],sx,sy,z,z,0,0,z,z);
    var im2=t.getImageData(0,0,z,z),d=im2.data,c=[0,1,2].map(function(k){return rgb(hx[l*3+k])||[0,0,0];});
    if(!out){out=V3.ctx.createImageData(z,z);o=out.data;}
    /* La hoja se guarda con la mitad de luz (2^(1/2,2) = 1,37); 1,29 deja la cara de arriba en el color real. */
    for(var p=0;p<d.length;p+=4){
      if(!d[p+3])continue;
      var r=d[p]*0.00505,g=d[p+1]*0.00505,b=d[p+2]*0.00505;
      o[p]+=c[0][0]*r+c[1][0]*g+c[2][0]*b;o[p+1]+=c[0][1]*r+c[1][1]*g+c[2][1]*b;o[p+2]+=c[0][2]*r+c[1][2]*g+c[2][2]*b;o[p+3]=d[p+3];
    }
  }
  V3.ctx.putImageData(out,0,0);
}
function loop3D(t){
  if(!V3.on)return;
  if(V3.auto&&V3.last)V3.f+=Math.min(100,t-V3.last)*V3.model.n/16000;
  V3.last=t;draw3D();V3.raf=requestAnimationFrame(loop3D);
}
function start3D(){if(V3.on||!V3.model)return;V3.on=true;V3.last=0;V3.raf=requestAnimationFrame(loop3D);}
function stop3D(){V3.on=false;cancelAnimationFrame(V3.raf);}
function color3D(){V3.key='';}
function setup3D(){
  if(V3.cv)return;
  var box=V3.box=$('cz3'),cv=V3.cv=document.createElement('canvas');box.appendChild(cv);
  cv.tabIndex=0;cv.setAttribute('role','img');cv.setAttribute('aria-label','Vista 3D. Gírala con las flechas.');
  V3.ctx=cv.getContext('2d');V3.tmp=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  cv.addEventListener('pointerdown',function(e){V3.auto=false;V3.drag={x:e.clientX,y:e.clientY,f:V3.f,e:V3.e};if(cv.setPointerCapture)cv.setPointerCapture(e.pointerId);});
  cv.addEventListener('pointermove',function(e){var g=V3.drag;if(!g)return;var w=box.clientWidth||300;
    V3.f=g.f-(e.clientX-g.x)/w*V3.model.n*0.75;
    V3.e=Math.max(0,Math.min(V3.model.hojas[0].length-1,g.e+Math.round((e.clientY-g.y)/70)));});
  function end(){V3.drag=null;}
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
  cv.addEventListener('keydown',function(e){var k=e.key,H=V3.model.hojas[0].length-1;
    if(k==='ArrowLeft')V3.f--;else if(k==='ArrowRight')V3.f++;else if(k==='ArrowUp')V3.e=Math.min(H,V3.e+1);else if(k==='ArrowDown')V3.e=Math.max(0,V3.e-1);else return;
    V3.auto=false;e.preventDefault();});
}
function show3D(cfg){
  var box=$('cz3'),model=cfg.model;
  if(!box||!model||!model.hojas)return false;
  setup3D();
  box.hidden=false;box.classList.add('loading');$('czh3').hidden=false;
  if(V3.model!==model){V3.model=model;V3.f=0;V3.e=model.ini;V3.img={};V3.cv.width=V3.cv.height=V3.tmp.canvas.width=V3.tmp.canvas.height=model.px;}
  V3.key='';V3.auto=!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
  var want=S,left=model.hojas.length,bad=false;
  model.hojas.forEach(function(_,l){sheet3D(l,model.ini,function(ok){
    if(!ok)bad=true;
    if(--left||S!==want)return;
    box.classList.remove('loading');
    if(bad){box.hidden=true;$('czh3').hidden=true;S.has3D=false;V3.model=null;show2D(true);return;}
    if(!S.ph&&!$('czpv').hidden)start3D();
  });});
  return true;
}

/* ---------- Personalización ---------- */
var cz=$('cz'),S=null,pv={base:null,ctx:null,mode:'',lab:null};
function rgb(h){h=String(h||'').replace('#','');if(h.length!==6)return null;var v=parseInt(h,16);if(isNaN(v))return null;return [v>>16&255,v>>8&255,v&255];}
function optOf(s,id){for(var i=0;i<s.options.length;i++)if(s.options[i].id===id)return s.options[i];return s.options[0];}
function comboOf(cfg,id){for(var i=0;i<cfg.combos.length;i++)if(cfg.combos[i].id===id)return cfg.combos[i];return null;}
function textOf(cfg,id){for(var i=0;i<cfg.texts.length;i++)if(cfg.texts[i].id===id)return cfg.texts[i];return null;}
function clone(x){return JSON.parse(JSON.stringify(x));}
function opts(cfg){return cfg.opts||[];}
function choiceOf(o,id){for(var i=0;i<o.choices.length;i++)if(o.choices[i].id===id)return o.choices[i];return o.choices[0];}
/* Código para el generador OpenSCAD (mismo formato que codigos.js del generador):
   MNO1:proyecto:var=valor;…:XX. Espacios como «+»; % ; : = + * _ ~ \` como %XX. */
var CKL='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function ck(t){var h=7;for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))%1024;return CKL.charAt(h>>5)+CKL.charAt(h&31);}
function cesc(v){return String(v==null?'':v).replace(/[%;:=+*_~\`]/g,function(c){return '%'+c.charCodeAt(0).toString(16).toUpperCase();}).replace(/\s+/g,'+');}
function unitCode(cfg,u){
  if(!cfg.scad)return '';
  var p=[];
  (cfg.scadFixed||[]).forEach(function(f){if(f&&f[0])p.push(f[0]+'='+cesc(f[1]));});
  opts(cfg).forEach(function(o){if(!o.scad)return;var ch=choiceOf(o,(u.o||{})[o.id]);if(ch)p.push(o.scad+'='+cesc(ch.val));});
  cfg.slots.forEach(function(s){if(!s.scad)return;var op=optOf(s,u.c[s.id]);if(op)p.push(s.scad+'='+cesc(op.name+' '+op.hex));});
  cfg.texts.forEach(function(t){if(!t.scad)return;p.push(t.scad+'='+cesc(String(u.t[t.id]||'').trim()));});
  var b='MNO1:'+cfg.scad+':'+p.join(';');
  return b+':'+ck(b);
}
/* Color de una pieza: el que pone la opción elegida (ej. paleta «Lavanda») o el de la pieza. */
function overHex(cfg,u,s){var h=null;opts(cfg).forEach(function(o){if(h)return;var ch=choiceOf(o,(u.o||{})[o.id]);if(ch&&ch.hex&&ch.hex[s.id])h=ch.hex[s.id];});return h;}
function slotHex(cfg,u,s){var h=overHex(cfg,u,s);if(h)return h;var o=optOf(s,u.c[s.id]);return o?o.hex:null;}
/* La opción elegida tiene foto (dibujo, forma…): se enseña la foto en vez del montaje 3D. */
function photoMode(){if(!S)return false;var u=S.units[S.cur],f=false;opts(S.cfg).forEach(function(o){var ch=choiceOf(o,(u.o||{})[o.id]);if(ch&&ch.img)f=true;});return f;}
function useCombo(u,cb){u.combo=cb.id;Object.keys(cb.colors).forEach(function(k){u.c[k]=cb.colors[k];});}
function newUnit(cfg){var u={c:{},combo:null,t:{},o:{}};cfg.slots.forEach(function(s){u.c[s.id]=s.def;});opts(cfg).forEach(function(o){u.o[o.id]=o.def;});if(cfg.mode==='combos'&&cfg.combos.length)useCombo(u,cfg.combos[0]);return u;}
function matchCombo(cfg,u){for(var i=0;i<cfg.combos.length;i++){var cb=cfg.combos[i],ok=true;Object.keys(cb.colors).forEach(function(k){if(u.c[k]!==cb.colors[k])ok=false;});if(ok)return cb.id;}return null;}
function hexOf(cfg,sid,oid){for(var i=0;i<cfg.slots.length;i++){var s=cfg.slots[i];if(s.id===sid){var o=optOf(s,oid);return o?o.hex:'#ccc';}}return '#ccc';}
function dots(cfg,u){var h='';cfg.slots.forEach(function(s){if(!s.fixed)h+='<i style="--c:'+hexOf(cfg,s.id,u.c[s.id])+'"></i>';});return h;}
function strip(cfg,cb){var h='';cfg.slots.forEach(function(s){h+='<i style="--c:'+hexOf(cfg,s.id,cb.colors[s.id]||s.def)+'"></i>';});return h;}
function unitLine(cfg,u){
  var p=[],cb=u.combo?comboOf(cfg,u.combo):null;
  opts(cfg).forEach(function(o){if(o.choices.length<2)return;var ch=choiceOf(o,(u.o||{})[o.id]);if(ch)p.push(o.label+': '+ch.name);});
  if(cb)p.push('Combinación «'+cb.name+'»');
  cfg.slots.forEach(function(s){if(s.fixed)return;var o=optOf(s,u.c[s.id]);if(o)p.push(s.name+': '+o.name);});
  var names={};cfg.slots.forEach(function(s){names[String(s.name).toLowerCase()]=1;});
  cfg.texts.forEach(function(t){var v=String(u.t[t.id]||'').trim();if(v)p.push(t.label+(names[String(t.label).toLowerCase()]?' (texto)':'')+': «'+v+'»');});
  return p.join(' · ');
}
function linesOf(cfg,units){
  var order=[],count={};
  units.forEach(function(u){var l=unitLine(cfg,u);if(!l)return;if(!count[l]){count[l]=0;order.push(l);}count[l]++;});
  return order.map(function(l){return (count[l]>1?count[l]+' × ':'')+l;});
}
/* Foto de la vista previa: la de la opción elegida (dibujo, forma…) o la del producto. */
function curPhoto(){
  if(!S)return {src:null,zone:null};
  var u=S.units[S.cur],src=null,zone=null;
  opts(S.cfg).forEach(function(o){if(src)return;var ch=choiceOf(o,(u.o||{})[o.id]);if(ch&&ch.img){src=ch.img;zone=ch.zone||null;}});
  return {src:src||S.cfg.preview||pv.card||null,zone:zone};
}
function curImg(){return curPhoto().src;}
/* Nombre escrito encima de la foto, en la zona que marca el generador, con la tipografía elegida. */
var FONTS={};
function fontName(v){return String(v||'').replace(/\s+gruesa$/i,'');}
function loadFont(f){
  if(!f||FONTS[f])return;FONTS[f]=1;
  var l=document.createElement('link');l.rel='stylesheet';
  l.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(f).replace(/%20/g,'+')+':wght@400;700&display=swap';
  document.head.appendChild(l);
  l.onload=function(){if(document.fonts&&document.fonts.load)document.fonts.load('48px "'+f+'"').then(function(){paint();},function(){});};
}
function drawName(u){
  var ov=S.cfg.ov;if(!ov||!pv.zone||!pv.ctx)return;
  var v=String(u.t[ov.t]||'').trim();if(!v)return;
  var fam='Fredoka',bold=false;
  if(ov.f){opts(S.cfg).forEach(function(o){if(o.id===ov.f){var ch=choiceOf(o,(u.o||{})[o.id]);if(ch){fam=fontName(ch.val);bold=/gruesa/i.test(ch.val);}}});}
  loadFont('Fredoka');loadFont(fam);
  var col='#333';if(ov.s)S.cfg.slots.forEach(function(s){if(s.id===ov.s)col=slotHex(S.cfg,u,s)||col;});
  var z=pv.zone,W=pv.base.width,H=pv.base.height,x=z[0]*W,y=z[1]*H,w=z[2]*W,h=z[3]*H,rot=z[4]||0,side=Math.abs(rot)%180===90;
  var along=side?h:w,thick=side?w:h,ctx=pv.ctx,stack='"'+fam+'","Fredoka",system-ui,sans-serif',wt=bold?'700 ':'600 ',fs=thick*1.15;
  ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(rot*Math.PI/180);
  ctx.font=wt+fs+'px '+stack;var m=ctx.measureText(v).width;if(m>along){fs=fs*along/m;ctx.font=wt+fs+'px '+stack;}
  ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(v,0,0);ctx.restore();
}
function loadBase(src,zone){
  var cv=$('czc');pv.src=src;pv.zone=zone||null;pv.base=null;pv.lab=null;pv.mode='canvas';
  var img=new Image();
  img.onload=function(){
    if(pv.src!==src)return;
    cv.width=img.naturalWidth;cv.height=img.naturalHeight;
    pv.ctx=cv.getContext('2d',{willReadFrequently:true});pv.ctx.clearRect(0,0,cv.width,cv.height);pv.ctx.drawImage(img,0,0);
    try{pv.base=pv.ctx.getImageData(0,0,cv.width,cv.height);}catch(x){pv.base=null;}
    if(S)show2D(!S.has3D||S.ph);
    paint();
  };
  img.src=src;
}
function setupPreview(cfg,a){
  var cv=$('czc'),im=$('czi'),fimg=a?a.querySelector('.frame img'):null;
  pv.card=fimg&&(opts(cfg).some(function(o){return o.choices.some(function(c){return !!c.img;});}))?fimg.src:null;
  var first=curImg();
  pv.base=null;pv.lab=null;pv.mode='';pv.src=null;cv.hidden=true;im.hidden=true;
  if(first){loadBase(first,curPhoto().zone);}
  else if(fimg){pv.mode='img';im.src=fimg.src;}
}
/* Asigna cada píxel a una pieza (una sola vez por producto): por color parecido y, si la
   miniatura tiene fondo transparente, las zonas muy iluminadas toman la pieza vecina. */
function labelize(cfg){
  var srcs=[];cfg.slots.forEach(function(s){var sr=rgb(s.src);if(sr)srcs.push({id:s.id,c:sr,ss:(sr[0]*sr[0]+sr[1]*sr[1]+sr[2]*sr[2])||1});});
  var d=pv.base.data,w=pv.base.width,h=pv.base.height,n=w*h,lab=new Int16Array(n),dir=new Uint8Array(n),Y=new Uint8Array(n),L=55*55,tr=0,i,j;
  for(i=0;i<n;i++){
    var p=i*4,r=d[p],g=d[p+1],b=d[p+2],al=d[p+3];
    Y[i]=0.299*r+0.587*g+0.114*b;
    if(al<8){lab[i]=-2;tr++;continue;}
    var best=-1,bd=1e12;
    for(j=0;j<srcs.length;j++){var s=srcs[j].c,k=(r*s[0]+g*s[1]+b*s[2])/srcs[j].ss;k=k<0.3?0.3:(k>1.25?1.25:k);
      var dr=r-k*s[0],dg=g-k*s[1],db=b-k*s[2],dd=dr*dr+dg*dg+db*db;if(dd<bd){bd=dd;best=j;}}
    if(best>=0&&bd<L){lab[i]=best;dir[i]=1;}else lab[i]=-1;
  }
  if(tr>n/20){
    var q=new Int32Array(n),qh=0,qt=0;
    for(i=0;i<n;i++)if(lab[i]>=0)q[qt++]=i;
    while(qh<qt){var c=q[qh++],x=c%w,y=(c/w)|0,nb=[x>0?c-1:-1,x<w-1?c+1:-1,y>0?c-w:-1,y<h-1?c+w:-1];
      for(j=0;j<4;j++){var t=nb[j];if(t>=0&&lab[t]===-1){lab[t]=lab[c];q[qt++]=t;}}}
  }
  var med=srcs.map(function(_,s){var hist=new Uint32Array(256),cnt=0;for(var i=0;i<n;i++)if(lab[i]===s){hist[Y[i]]++;cnt++;}
    var acc=0;for(var v=0;v<256;v++){acc+=hist[v];if(acc*2>=Math.max(1,cnt))return Math.max(1,v);}return 128;});
  return {lab:lab,dir:dir,Y:Y,med:med,srcs:srcs};
}
function show2D(on){$('czc').hidden=!(on&&pv.mode==='canvas');$('czi').hidden=!(on&&pv.mode==='img');}
function setView(v){
  var d=v!=='f';
  $('czpv').hidden=!d;$('czg').hidden=d;
  $('czvd').classList.toggle('on',d);$('czvf').classList.toggle('on',!d);
  if(d)start3D();else stop3D();
}
function paint(){
  color3D();
  if(S&&S.has3D){var ph=photoMode();if(ph!==S.ph){S.ph=ph;$('cz3').hidden=ph;$('czh3').hidden=ph;if(ph)stop3D();else start3D();show2D(ph);}}
  if(S&&(pv.mode==='canvas'||pv.card)){var cp=curPhoto();if(cp.src&&cp.src!==pv.src){loadBase(cp.src,cp.zone);return;}}
  if(!S||!pv.base)return;
  if(!pv.lab)pv.lab=labelize(S.cfg);
  var P=pv.lab,u=S.units[S.cur],dst=[],same=[];
  P.srcs.forEach(function(e,j){
    var s=null;for(var k=0;k<S.cfg.slots.length;k++)if(S.cfg.slots[k].id===e.id)s=S.cfg.slots[k];
    var d=rgb(s?slotHex(S.cfg,u,s):null)||e.c;
    dst[j]=d;same[j]=d[0]===e.c[0]&&d[1]===e.c[1]&&d[2]===e.c[2];
  });
  var src=pv.base.data,out=pv.ctx.createImageData(pv.base.width,pv.base.height),o=out.data,n=src.length/4;
  o.set(src);
  for(var i=0;i<n;i++){
    var l=P.lab[i];if(l<0)continue;
    if(same[l]&&P.dir[i])continue;
    var d=dst[l],m=P.med[l],y=P.Y[i],p=i*4;
    if(y<=m){var k=y/m;o[p]=d[0]*k;o[p+1]=d[1]*k;o[p+2]=d[2]*k;}
    else{var t=(y-m)/Math.max(1,255-m)*0.85;o[p]=d[0]+(255-d[0])*t;o[p+1]=d[1]+(255-d[1])*t;o[p+2]=d[2]+(255-d[2])*t;}
  }
  pv.ctx.putImageData(out,0,0);
  drawName(u);
}
function openCZ(pid,key){
  var cfg=CZ[pid];if(!cfg)return;
  var a=document.querySelector('article[data-pid="'+pid+'"]');if(!a)return;
  var info=readCard(a),e=key?cart[key]:null;
  S={pid:pid,cfg:cfg,info:info,key:key,units:e&&e.units?clone(e.units):[newUnit(cfg)],cur:0,bad:{},cat:e&&e.cat?e.cat:cat};
  S.units.forEach(function(x){if(!x.o)x.o={};opts(cfg).forEach(function(o){if(!x.o[o.id])x.o[o.id]=o.def;});});
  $('czt').textContent=info.name;$('czn').value=e&&e.notes?e.notes:'';$('cznl').hidden=!cfg.notes;
  $('czk').textContent=cfg.view?'Ver en 3D':'Personaliza';
  if(panel)panel.hidden=true;
  setupPreview(cfg,a);
  var has3D=show3D(cfg);
  S.has3D=has3D;S.ph=false;
  if(!has3D){$('cz3').hidden=true;$('czh3').hidden=true;}
  show2D(!has3D);
  if(has3D&&photoMode()){S.ph=true;$('cz3').hidden=true;$('czh3').hidden=true;show2D(true);}
  var hasDesign=has3D||pv.mode!=='';
  var ph=PH[pid]||[],gal=$('czg');
  gal.innerHTML=ph.map(function(src,i){return '<img src="'+src+'" alt="Foto '+(i+1)+'" data-i="'+i+'">';}).join('');
  each('img',function(im){im.onclick=function(){openLB(ph,+im.dataset.i);};},gal);
  $('czv').hidden=!(ph.length&&hasDesign);
  $('czvf').textContent='Fotos reales ('+ph.length+')';
  $('czp').hidden=!(hasDesign||ph.length);
  setView(hasDesign?'d':'f');
  each('#czv button',function(b){b.onclick=function(){setView(b.dataset.v);};});
  cz.hidden=false;document.body.classList.add('lock');$('czs').scrollTop=0;
  render();
  setTimeout(function(){cz.classList.add('open');size3D();},10);
}
function closeCZ(){stop3D();cz.classList.remove('open');document.body.classList.remove('lock');setTimeout(function(){if(!S)cz.hidden=true;},260);S=null;}
function render(){
  var cfg=S.cfg,u=S.units[S.cur],n=S.units.length,h='';
  var uh='<div class="cz-qty"><span>Cantidad</span><div class="qty"><button type="button" class="minus" id="czminus" aria-label="Quitar una">−</button><span class="n">'+n+'</span><button type="button" class="plus" id="czplus" aria-label="Añadir otra">+</button></div></div>';
  var custom=cfg.slots.some(function(s){return !s.fixed;})||cfg.texts.length>0||opts(cfg).some(function(o){return o.choices.length>1;});
  if(n>1&&custom){
    uh+='<div class="cz-tabs" role="tablist">';
    S.units.forEach(function(x,i){uh+='<button type="button" role="tab" aria-selected="'+(i===S.cur)+'" class="cz-tab'+(i===S.cur?' on':'')+(S.bad[i]?' bad':'')+'" data-u="'+i+'">'+(i+1)+' '+dots(cfg,x)+'</button>';});
    uh+='</div>';
    if(cfg.slots.some(function(s){return !s.fixed;}))uh+='<button type="button" class="link cz-copy" id="czcopy">Poner los colores de la '+(S.cur+1)+' en todas</button>';
  }
  $('czu').innerHTML=uh;
  var showCombos=cfg.combos.length>0&&cfg.mode!=='free',canPick=cfg.mode!=='combos';
  if(n>1&&custom)h+='<p class="cz-unit">Unidad '+(S.cur+1)+' de '+n+'</p>';
  opts(cfg).forEach(function(o){
    if(o.choices.length<2)return;
    var cur=choiceOf(o,u.o[o.id]);
    h+='<h4>'+esc(o.label)+'<span class="cz-on">'+esc(cur?cur.name:'')+'</span></h4><div class="cz-opts" role="radiogroup" aria-label="'+esc(o.label)+'">';
    o.choices.forEach(function(ch){var on=!!cur&&ch.id===cur.id;h+='<button type="button" role="radio" aria-checked="'+on+'" class="cz-opt'+(on?' on':'')+(ch.img?' img':'')+'" data-op="'+o.id+'" data-ch="'+ch.id+'">'+(ch.img?'<img src="'+ch.img+'" alt="" loading="lazy">':'')+'<span>'+esc(ch.name)+'</span></button>';});
    h+='</div>';
  });
  if(showCombos){
    h+='<h4>'+(cfg.mode==='combos'?'Elige una combinación':'Combinaciones')+'</h4><div class="cz-combos">';
    cfg.combos.forEach(function(cb){h+='<button type="button" class="cz-combo'+(u.combo===cb.id?' on':'')+'" data-cb="'+cb.id+'" aria-pressed="'+(u.combo===cb.id)+'"><span class="strip">'+strip(cfg,cb)+'</span><span>'+esc(cb.name)+'</span></button>';});
    h+='</div>';
    if(cfg.mode==='both')h+='<p class="cz-hint">'+(u.combo?'O cambia cada pieza a tu gusto:':'Combinación a tu gusto:')+'</p>';
  }
  cfg.slots.forEach(function(s){
    if(s.fixed&&overHex(cfg,u,s))return;
    var o=optOf(s,u.c[s.id]),pick=!s.fixed&&canPick;
    h+='<div class="cz-slot"><div class="cz-top">'+(s.img?'<img class="cz-pimg" src="'+s.img+'" alt="">':'');
    if(!pick)h+='<span class="dot on fixed" style="--c:'+(o?o.hex:'#ccc')+'"></span>';
    h+='<div class="cz-sh"><b>'+esc(s.name)+'</b><span>'+esc(o?o.name:'')+(s.fixed?' · color fijo':'')+'</span></div></div>';
    if(pick){
      h+='<div class="sw" role="radiogroup" aria-label="'+esc(s.name)+'">';
      s.options.forEach(function(op){var on=op.id===u.c[s.id];h+='<button type="button" role="radio" aria-checked="'+on+'" class="dot'+(on?' on':'')+'" style="--c:'+op.hex+'" data-s="'+s.id+'" data-o="'+op.id+'" title="'+esc(op.name)+'" aria-label="'+esc(op.name)+'"></button>';});
      h+='</div>';
    }
    h+='</div>';
  });
  cfg.texts.forEach(function(t){
    var v=String(u.t[t.id]||''),bad=S.bad[S.cur]&&t.req&&!v.trim();
    h+='<label class="cz-l">'+esc(t.label)+(t.req?' <em>*</em>':' <span>(opcional)</span>')+'<input type="text" '+(t.kind==='number'?'inputmode="numeric" ':'')+'maxlength="'+t.max+'" data-t="'+t.id+'" value="'+esc(v)+'" placeholder="'+esc(t.ph)+'"'+(bad?' class="bad"':'')+' autocomplete="off"><small>'+v.length+'/'+t.max+'</small></label>';
  });
  $('czb').innerHTML=h;
  wire();paint();foot();
}
function wire(){
  var cfg=S.cfg;
  each('#czu .cz-tab',function(b){b.onclick=function(){S.cur=+b.dataset.u;render();};});
  $('czminus').onclick=function(){if(S.units.length>1){S.units.pop();if(S.cur>=S.units.length)S.cur=S.units.length-1;render();}};
  $('czplus').onclick=function(){var last=clone(S.units[S.units.length-1]);last.t={};S.units.push(last);S.cur=S.units.length-1;render();};
  var cp=$('czcopy');if(cp)cp.onclick=function(){var src=S.units[S.cur];S.units=S.units.map(function(x,i){if(i===S.cur)return x;var c=clone(src);c.t=x.t;return c;});toast('Mismos colores en todas');render();};
  each('#czb .cz-opt',function(b){b.onclick=function(){S.units[S.cur].o[b.dataset.op]=b.dataset.ch;render();};});
  each('#czb .cz-combo',function(b){b.onclick=function(){var cb=comboOf(cfg,b.dataset.cb);if(cb)useCombo(S.units[S.cur],cb);render();};});
  each('#czb .dot[data-o]',function(b){b.onclick=function(){var u=S.units[S.cur];u.c[b.dataset.s]=b.dataset.o;u.combo=matchCombo(cfg,u);render();};});
  each('#czb input[data-t]',function(inp){inp.oninput=function(){
    var t=textOf(cfg,inp.dataset.t),v=inp.value;
    if(t&&t.kind==='number'){v=v.replace(/[^0-9]/g,'');if(v!==inp.value)inp.value=v;}
    S.units[S.cur].t[inp.dataset.t]=v;
    var sm=inp.nextElementSibling;if(sm)sm.textContent=v.length+'/'+inp.maxLength;
    inp.classList.remove('bad');
    if(cfg.ov&&cfg.ov.t===inp.dataset.t)paint();
  };});
}
function foot(){
  var n=S.units.length,q=n+qtyBy(gkey,gkey(S.info),S.key),u=unitFor(S.info.price,S.info.tiers,q),m='';
  if(S.info.price>0){
    m=n+' × '+fmt(u)+' = <b>'+fmt(u*n)+'</b>';
    if(S.info.base>S.info.price)m+='<span class="sv">'+esc(S.info.promo)+': antes '+fmt(S.info.base*n)+' · ahorras '+fmt(Math.max(0,S.info.base*n-u*n))+'</span>';
    if(q>n)m+='<span class="up">Precio de '+q+' uds sumando lo que ya tienes'+(S.info.vg?' de «'+esc(S.info.vg)+'»':'')+'</span>';
    var next=null;(S.info.tiers||[]).forEach(function(t){if(t[0]>q&&(!next||t[0]<next[0]))next=t;});
    if(next&&next[1]<u)m+='<span class="up">Añade '+(next[0]-q)+' más'+(S.info.vg?' (puede ser otro modelo «'+esc(S.info.vg)+'»)':'')+' y cada una sale a '+fmt(next[1])+'</span>';
  }
  $('czm').innerHTML=m;
  $('cza').textContent=(S.key?'Guardar cambios':'Añadir '+(n>1?n+' ':'')+'al pedido')+(S.info.price>0?' · '+fmt(u*n):'');
}
if(cz){
  $('czx').onclick=closeCZ;$('czbg').onclick=closeCZ;
  document.addEventListener('keydown',function(ev){if(ev.key==='Escape'){if(lb&&!lb.hidden){lb.hidden=true;}else if(S)closeCZ();}});
  $('cza').onclick=function(){
    var cfg=S.cfg,bad={},first=-1;
    S.units.forEach(function(u,i){cfg.texts.forEach(function(t){if(t.req&&!String(u.t[t.id]||'').trim()){bad[i]=true;if(first<0)first=i;}});});
    S.bad=bad;
    if(first>=0){
      S.cur=first;render();
      var b=$('czb').querySelector('input.bad');if(b)b.focus();
      $('czm').innerHTML='<span class="err">'+(S.units.length>1?'Falta rellenar la unidad '+(first+1):'Falta rellenar el texto')+'</span>';
      return;
    }
    var k=S.key||('c:'+Date.now().toString(36)+Math.random().toString(36).slice(2,6));
    cart[k]={name:S.info.name,ref:S.info.ref,price:S.info.price,base:S.info.base,promo:S.info.promo,tiers:S.info.tiers,vg:S.info.vg,cat:S.cat,n:S.units.length,pid:S.pid,units:S.units,lines:linesOf(cfg,S.units),notes:$('czn').value.trim(),codes:cfg.scad?S.units.map(function(u){return unitCode(cfg,u);}):null};
    var edited=!!S.key;
    save();closeCZ();update();toast(edited?'Pedido actualizado':'Añadido al pedido ✓');
  };
}
update();`;
export const EXTRA_CSS = String.raw`.badge{display:inline-block;font-size:.7rem;font-weight:700;color:var(--a);background:var(--a-soft);padding:3px 8px;border-radius:999px;margin-top:6px;align-self:flex-start}
.badge.low{color:#9a3412;background:#ffedd5}
.mini{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin-bottom:8px;min-height:14px}
.mini i{width:14px;height:14px;border-radius:50%;background:var(--c);display:inline-block;box-shadow:0 0 0 1px rgba(0,0,0,.15)}
.mini b{font-size:.72rem;color:var(--muted);font-weight:600;margin-left:2px}
.cz-open{width:100%}
.incart{margin:6px 0 0;font-size:.78rem;color:var(--a);font-weight:700;text-align:center}
.chips{position:sticky;top:0;z-index:5;display:flex;gap:8px;overflow-x:auto;padding:10px 2px;margin:0 -2px;scrollbar-width:none;
  background:color-mix(in srgb,var(--bg) 82%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.chips::-webkit-scrollbar,.cz-tabs::-webkit-scrollbar{display:none}
.chips a{flex:none;text-decoration:none;color:var(--fg);background:var(--card);border:1px solid var(--line);padding:7px 14px;border-radius:999px;font-weight:600;font-size:.85rem}
h2.section{scroll-margin-top:64px}
#panel[hidden]{display:none}
#notes{width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit;font-size:16px;margin:0 0 10px;resize:vertical}
#list .row{align-items:flex-start}
#list .rtxt{min-width:0}
#list .sub{display:block;color:var(--muted);font-size:.8rem;line-height:1.35;margin-top:2px}
#list .racts{display:flex;gap:6px;flex:none}
body.lock{overflow:hidden}
.cz{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;justify-content:center}
.cz[hidden]{display:none}
.cz-bg{position:absolute;inset:0;background:rgba(0,0,0,.4);opacity:0;transition:opacity .2s}
.cz.open .cz-bg{opacity:1}
.cz-panel{position:relative;width:min(560px,100%);max-height:94vh;max-height:94dvh;background:var(--card);border-radius:24px 24px 0 0;display:flex;flex-direction:column;
  transform:translateY(100%);transition:transform .26s cubic-bezier(.2,.8,.2,1);box-shadow:0 -10px 40px rgba(0,0,0,.25);padding-bottom:env(safe-area-inset-bottom)}
.cz.open .cz-panel{transform:none}
@media (min-width:700px){.cz{align-items:center}.cz-panel{border-radius:24px;max-height:90vh}}
.cz-head{display:flex;justify-content:space-between;align-items:flex-start;padding:16px 18px 10px;gap:12px}
.cz-kicker{margin:0;color:var(--a);font-size:.72rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.cz-head h2{margin:2px 0 0;font-size:1.25rem;line-height:1.2}
.cz-x{border:0;background:var(--bg);color:var(--fg);width:34px;height:34px;border-radius:50%;font-size:.9rem;flex:none;cursor:pointer}
.cz-scroll{overflow:auto;padding:0 18px 14px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}
.cz-pw{position:sticky;top:0;z-index:2;background:var(--card);margin:0 -18px;padding:0 18px 12px}
.cz-pw[hidden]{display:none}
.cz-prev{background:var(--frame);border-radius:18px;display:flex;position:relative;justify-content:center;align-items:center;height:min(28vh,260px);overflow:hidden}
.cz-prev canvas,.cz-prev img{max-width:92%;max-height:92%;object-fit:contain;display:block}
.cz-prev canvas[hidden],.cz-prev img[hidden]{display:none}
.cz-qty{display:flex;align-items:center;justify-content:space-between;margin:2px 0 10px;font-weight:650}
.cz-qty .qty{width:144px}
.cz-tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;scrollbar-width:none}
.cz-tab{flex:none;display:flex;align-items:center;gap:5px;border:1.5px solid var(--line);background:var(--bg);color:var(--fg);border-radius:999px;padding:6px 11px;font:inherit;font-weight:700;font-size:.85rem;cursor:pointer}
.cz-tab.on{border-color:var(--a);background:var(--a-soft);color:var(--a)}
.cz-tab.bad{border-color:#e5484d;color:#e5484d}
.cz-tab i{width:10px;height:10px;border-radius:50%;background:var(--c);display:inline-block;box-shadow:0 0 0 1px rgba(0,0,0,.15)}
.cz-copy{color:var(--a);font-size:.85rem;font-weight:600;margin:0 0 4px}
.cz-unit{font-size:.74rem;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);margin:12px 0 2px;font-weight:700}
#czb h4{margin:14px 0 8px;font-size:.95rem}
.cz-combos{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px}
.cz-combo{display:flex;flex-direction:column;gap:7px;align-items:stretch;border:1.5px solid var(--line);background:var(--bg);color:var(--fg);border-radius:14px;padding:8px;font:inherit;font-weight:650;font-size:.85rem;text-align:left;cursor:pointer}
.cz-combo.on{border-color:var(--a);box-shadow:0 0 0 1.5px var(--a)}
.cz-on{font-weight:500;color:var(--muted);font-size:.85rem;margin-left:4px}
.cz-opts{display:flex;flex-wrap:wrap;gap:8px}
.cz-opt{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border:1.5px solid var(--line);background:var(--bg);color:var(--fg);border-radius:12px;padding:7px 12px;font:inherit;font-weight:650;font-size:.85rem;cursor:pointer}
.cz-opt.img{width:84px;padding:6px}
.cz-opt img{width:68px;height:68px;object-fit:contain;display:block}
.cz-opt.on{border-color:var(--a);box-shadow:0 0 0 1.5px var(--a)}
.strip{display:flex;height:22px;border-radius:8px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
.strip i{flex:1;background:var(--c)}
.cz-hint{font-size:.82rem;color:var(--muted);margin:12px 0 0}
.cz-slot{padding:12px 0;border-bottom:1px solid var(--line)}
.cz-top{display:flex;align-items:center;gap:10px}
.cz-pimg{width:46px;height:46px;border-radius:10px;object-fit:cover;background:var(--frame);flex:none}
.cz-sh{display:flex;flex-direction:column;min-width:0}
.cz-sh b{font-size:.98rem}
.cz-sh span{color:var(--muted);font-size:.85rem}
.sw{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}
.dot{width:38px;height:38px;border-radius:50%;background:var(--c);border:3px solid var(--card);box-shadow:0 0 0 1px var(--line);padding:0;cursor:pointer;flex:none}
.dot.on{box-shadow:0 0 0 2.5px var(--a)}
.dot.fixed{cursor:default;width:26px;height:26px;border-width:2px}
.cz-l{display:block;margin:14px 0 0;font-weight:650;font-size:.92rem;position:relative}
.cz-l[hidden]{display:none}
.cz-l span{color:var(--muted);font-weight:400}
.cz-l em{color:#e5484d;font-style:normal}
.cz-l input,.cz-l textarea{display:block;width:100%;margin-top:6px;padding:11px 54px 11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit;font-size:16px;font-weight:400;resize:vertical}
.cz-l textarea{padding-right:12px}
.cz-l input.bad{border-color:#e5484d;box-shadow:0 0 0 1px #e5484d}
.cz-l small{position:absolute;right:12px;bottom:13px;color:var(--muted);font-size:.72rem;font-weight:400}
.cz-foot{padding:10px 18px 14px;border-top:1px solid var(--line)}
.cz-m{margin:0 0 8px;font-size:.9rem;color:var(--muted);text-align:center}
.cz-m:empty{display:none}
.cz-m b{color:var(--fg)}
.cz-m .up{display:block;color:var(--a);font-weight:700;margin-top:2px}
.cz-m .err{color:#e5484d;font-weight:700}
.cz-add{width:100%;padding:14px;font-size:1rem}
.cz3{position:absolute;inset:0}
.cz3[hidden]{display:none}
.cz3 canvas{width:100%!important;height:100%!important;max-width:none;max-height:none;object-fit:contain;touch-action:none;cursor:grab;display:block}
.cz3.loading::after{content:"Cargando 3D…";position:absolute;inset:auto 0 12px;text-align:center;color:var(--muted);font-size:.8rem}
.cz-prev{position:relative}
.cz-prev[hidden]{display:none}
.cz-h3{position:absolute;left:0;right:0;bottom:8px;margin:0;text-align:center;font-size:.72rem;color:#6e6e73;pointer-events:none}
.cz-h3[hidden]{display:none}
.cz-view{display:flex;gap:4px;background:var(--bg);border-radius:12px;padding:3px;margin:0 0 8px}
.cz-view[hidden]{display:none}
.cz-view button{flex:1;border:0;background:transparent;color:var(--fg);font:inherit;font-weight:650;font-size:.85rem;padding:7px;border-radius:9px;cursor:pointer}
.cz-view button.on{background:var(--card);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.cz-gal{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;height:min(28vh,260px);scrollbar-width:none}
.cz-gal[hidden]{display:none}
.cz-gal::-webkit-scrollbar{display:none}
.cz-gal img{height:100%;max-width:86%;flex:none;object-fit:cover;border-radius:14px;scroll-snap-align:center;cursor:zoom-in;background:var(--frame)}
.frame.zoom{cursor:zoom-in;position:relative}
.frame.zoom::after{content:attr(data-n);position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.55);color:#fff;font-size:.7rem;font-weight:700;padding:2px 7px;border-radius:999px}
.frame.zoom[data-n=""]::after{display:none}
.lb{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.92);display:flex;flex-direction:column;justify-content:center}
.lb[hidden]{display:none}
.lb-strip{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;height:82vh;scrollbar-width:none}
.lb-strip::-webkit-scrollbar{display:none}
.lb-strip img{flex:none;width:100%;height:100%;object-fit:contain;scroll-snap-align:center}
.lb-x{position:absolute;top:max(14px,env(safe-area-inset-top));right:14px;z-index:2;border:0;background:rgba(255,255,255,.15);color:#fff;width:38px;height:38px;border-radius:50%;font-size:1rem;cursor:pointer}
.lb-n{color:#ddd;text-align:center;font-size:.85rem;margin:10px 0 0}
.promo{position:relative;border-radius:22px;overflow:hidden;margin:0 0 18px;background:var(--pbg);color:var(--pfg);box-shadow:var(--shadow);min-height:180px;display:flex;align-items:center}
.promo[hidden]{display:none}
.promo-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.promo-img+.promo-in{background:linear-gradient(90deg,color-mix(in srgb,var(--pbg) 92%,transparent) 35%,color-mix(in srgb,var(--pbg) 20%,transparent))}
.promo-e{position:absolute;right:12px;top:50%;transform:translateY(-50%);font-size:120px;opacity:.2;line-height:1;pointer-events:none}
.promo-in{position:relative;padding:22px 22px 20px;width:100%}
.promo-k{margin:0;color:var(--pacc);font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-size:.78rem}
.promo-soon{display:none;margin-left:8px;background:var(--pacc);color:var(--pbg);padding:2px 7px;border-radius:6px;letter-spacing:.06em}
.promo.soon .promo-soon{display:inline-block}
.promo-b{margin:4px 0 0;font-size:clamp(2.6rem,13vw,3.8rem);font-weight:900;line-height:.95;letter-spacing:-.03em}
.promo-h{margin:8px 0 0;font-weight:650;opacity:.92;max-width:30ch;line-height:1.3}
.promo-c{display:inline-block;margin:14px 8px 0 0;padding:7px 12px;border-radius:999px;background:color-mix(in srgb,var(--pfg) 15%,transparent);font-weight:750;font-size:.86rem;font-variant-numeric:tabular-nums}
.promo-c:empty{display:none}
.promo-go{display:inline-block;margin:14px 0 0;padding:9px 18px;border:0;border-radius:999px;background:var(--pacc);color:var(--pbg);font:inherit;font-weight:800;font-size:.92rem;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.promo.soon .promo-go{display:none}
.promo-d{margin:12px 0 0;font-size:.72rem;opacity:.75}
.promo-d:empty{display:none}
.frame{position:relative}
.ribbon{position:absolute;left:8px;top:8px;z-index:1;background:#E5484D;color:#fff;font-weight:900;font-size:.8rem;padding:4px 9px;border-radius:9px;box-shadow:0 4px 12px rgba(0,0,0,.25);letter-spacing:.01em}
.ribbon[hidden]{display:none}
.was{color:var(--muted);font-weight:500;font-size:.82em;margin-right:6px}
.was[hidden]{display:none}
.card.deal .now{color:#E5484D}
@media (prefers-color-scheme:dark){.card.deal .now{color:#FF6B6F}}
.save{margin:2px 0 0;font-size:.76rem;font-weight:750;color:#1F9D55}
@media (prefers-color-scheme:dark){.save,#saved,.cz-m .sv{color:#3DD68C}}
.save[hidden]{display:none}
.chips[hidden]{display:none}
.chips a.chip-deal{background:#E5484D;color:#fff;border-color:#E5484D}
body.only-deals .chips a.chip-deal{box-shadow:0 0 0 2px var(--bg),0 0 0 4px #E5484D}
body.only-deals article.card:not(.deal),body.only-deals .nodeals{display:none}
#saved{display:block;font-size:.76rem;color:#1F9D55;font-weight:750;text-align:right}
#saved:empty{display:none}
.cz-m .sv{display:block;color:#1F9D55;font-weight:700;margin-top:2px}
.toast{position:fixed;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);background:var(--fg);color:var(--bg);padding:10px 18px;border-radius:999px;font-weight:650;font-size:.9rem;z-index:40;box-shadow:0 8px 24px rgba(0,0,0,.22)}
.toast[hidden]{display:none}
.toast.show{animation:pop .25s ease-out}
@keyframes pop{from{opacity:0;transform:translate(-50%,-8px)}to{opacity:1;transform:translate(-50%,0)}}`;
export const SHEET_HTML = String.raw`<div id="cz" class="cz" hidden role="dialog" aria-modal="true" aria-labelledby="czt">
  <div class="cz-bg" id="czbg"></div>
  <div class="cz-panel">
    <div class="cz-head"><div><p class="cz-kicker" id="czk">Personaliza</p><h2 id="czt"></h2></div><button type="button" class="cz-x" id="czx" aria-label="Cerrar">✕</button></div>
    <div class="cz-scroll" id="czs">
      <div class="cz-pw" id="czp">
        <div class="cz-view" id="czv" hidden role="tablist"><button type="button" role="tab" data-v="d" class="on" id="czvd">Diseño</button><button type="button" role="tab" data-v="f" id="czvf">Fotos reales</button></div>
        <div class="cz-prev" id="czpv"><div class="cz3" id="cz3" hidden></div><canvas id="czc"></canvas><img id="czi" alt="" hidden><p class="cz-h3" id="czh3" hidden>Arrastra para girar</p></div>
        <div class="cz-gal" id="czg" hidden></div>
      </div>
      <div id="czu"></div>
      <div id="czb"></div>
      <label class="cz-l" id="cznl">Notas para el estudio <span>(opcional)</span><textarea id="czn" rows="2" placeholder="Algo que debamos saber: dedicatoria, fecha, detalles…"></textarea></label>
    </div>
    <div class="cz-foot"><p id="czm" class="cz-m"></p><button type="button" class="btn cz-add" id="cza">Añadir al pedido</button></div>
  </div>
</div>`;
export const LIGHTBOX_HTML = String.raw`<div id="lb" class="lb" hidden role="dialog" aria-modal="true" aria-label="Fotos"><button type="button" class="lb-x" id="lbx" aria-label="Cerrar">✕</button><div class="lb-strip" id="lbs"></div><p class="lb-n" id="lbn"></p></div>`;
