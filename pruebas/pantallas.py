import asyncio,json
from playwright.async_api import async_playwright
B='http://127.0.0.1:8140/index.html#/'
R='inicio pedidos pedidos/nuevo pedidos/o1 calcular calcular/nuevo calcular/j0 inventario/filamentos inventario/productos inventario/suministros inventario/productos/p0 mas mas/resumen mas/cobros mas/gastos mas/cola mas/impresoras mas/clientes mas/clientes/c0 mas/catalogos mas/ofertas mas/generador mas/web mas/publicaciones mas/mensajes mas/estudios mas/ajustes'.split()
CON=r"""()=>{const cv=document.createElement('canvas');cv.width=cv.height=1;const x=cv.getContext('2d',{willReadFrequently:true});
const P=c=>{x.clearRect(0,0,1,1);x.fillStyle=c;x.fillRect(0,0,1,1);const d=x.getImageData(0,0,1,1).data;return[d[0],d[1],d[2],d[3]/255]};
const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);const L=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
const root=getComputedStyle(document.documentElement);const dark=document.documentElement.dataset.tema=='oscuro',cr=document.documentElement.dataset.estilo=='cristal';
const bases=cr?(dark?['#0f0f14','#53331a','#1a2341','#361b2f']:['#f1eff0','#f1ceac','#d1d8ec','#ebdce7']):[root.getPropertyValue('--bg').trim()];const bad={};
for(const e of document.querySelectorAll('body *')){if(![...e.childNodes].some(n=>n.nodeType==3&&n.data.trim())&&!['INPUT','SELECT'].includes(e.tagName))continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const s=getComputedStyle(e);if(s.visibility=='hidden'||e.closest('[disabled],.look-prev,.doc,.cp-sheet,svg'))continue;
let m=99;for(const b0 of bases){let ch=[],n=e,o=1;while(n&&n!==document.documentElement){const c=getComputedStyle(n);ch.push(P(c.backgroundColor));o*=+c.opacity;n=n.parentElement}let bg=P(b0);for(const c of ch.reverse())bg=over(c,bg);const f=P(s.color);f[3]*=o;const fg=over(f,bg);const a=L(fg),b=L(bg);m=Math.min(m,(Math.max(a,b)+.05)/(Math.min(a,b)+.05))}
const big=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.6&&+s.fontWeight>=700);if(m<(big?3:4.5)){bad[(e.className||e.tagName)+'|'+(e.textContent||'').trim().slice(0,24)]=+m.toFixed(2)}}
return bad}"""
import os; os.makedirs("cap",exist_ok=True)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    async def new(w,h,e,t,co=False):
      c=await b.new_context(viewport={'width':w,'height':h},locale='es-ES',has_touch=w<1100,is_mobile=w<1100,service_workers='block')
      await c.add_init_script("if(!localStorage.getItem('mi3d-apariencia'))localStorage.setItem('mi3d-apariencia',%s)"%json.dumps(json.dumps(dict(estilo=e,tema=t,contraer=co))))
      g=await c.new_page(); g.on('pageerror',lambda x:print('ERR',x)); await g.goto(B+'inicio'); await g.wait_for_timeout(1300); return c,g
    for e in('cristal','normal'):
      for t in('claro','oscuro'):
        c,g=await new(390,844,e,t); al={}
        for v in R:
          await g.evaluate("v=>location.hash='#/'+v",v); await g.wait_for_timeout(250); al.update(await g.evaluate(CON))
        print(e,t,'contraste insuficiente:',al or 'ninguno'); await c.close()
    for w,h in((320,640),(390,844),(768,1024),(1024,768),(1180,820),(1440,900)):
      c,g=await new(w,h,'cristal','claro'); bad=[]
      for v in R:
        await g.evaluate("v=>location.hash='#/'+v",v); await g.wait_for_timeout(150)
        ov=await g.evaluate("document.documentElement.scrollWidth-innerWidth")
        if ov>0: bad.append((v,ov))
        if await g.locator('main').count() and len((await g.locator('main').inner_text()).strip())<5: bad.append((v,'vacía'))
      print(w,'desborda:',bad or 'nada'); await c.close()
    ok=lambda n,x:print('✓' if x else '✗ FALLO',n)
    c,g=await new(390,844,'cristal','claro',True)
    await g.evaluate("scrollTo(0,300)"); await g.wait_for_timeout(500); ok('barra se contrae',await g.locator('.tabbar.compacta').count()==1); await g.screenshot(path='cap/compacta.png')
    await g.evaluate("scrollTo(0,200)"); await g.wait_for_timeout(400); ok('barra se extiende',await g.locator('.tabbar.compacta').count()==0)
    await g.goto(B+'pedidos/o6'); await g.wait_for_timeout(900); await g.get_by_role('button',name='Borrar',exact=True).click(); await g.wait_for_timeout(600)
    ok('borrado',await g.get_by_text('Letras MATEO').count()==0); await g.screenshot(path='cap/deshacer.png'); await g.get_by_role('button',name='Deshacer').click(); await g.wait_for_timeout(700); ok('deshacer',await g.get_by_text('Letras MATEO').count()>0)
    await g.evaluate("location.hash='#/mas/ajustes'"); await g.wait_for_timeout(400); await g.get_by_role('radio',name='Oscuro').click(); await g.locator('input[value=normal]').check(force=True)
    ok('cambia al momento',await g.evaluate("[document.documentElement.dataset.tema,document.documentElement.dataset.estilo].join()")=='oscuro,normal'); await g.reload(); await g.wait_for_timeout(900); ok('se recuerda',await g.evaluate("[document.documentElement.dataset.tema,document.documentElement.dataset.estilo].join()")=='oscuro,normal')
    await b.close()
asyncio.run(main())
