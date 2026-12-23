"""Publica un catálogo con montaje 3D en un GitHub de mentira y abre la página como un cliente.
Usa cap/pieza.3mf (la deja generador.py) o PIEZA=/ruta.3mf."""
import os; os.makedirs('cap',exist_ok=True)
import base64,mimetypes
src=open('generador.py').read().split('async def nuevo')[0].replace("GEN=os.environ['GENERADOR']; CDN=os.environ['CDN']",'').replace("s.tree=git","return\n        s.tree=git"); exec(src)
PIEZA=os.environ.get('PIEZA','cap/pieza.3mf')
class W(G):
    def __init__(s):
        super().__init__(); s.web={'assets/0123456789abcdef0123.i3dm':b'viejo'}; m=60
        def a(id,kind,data): s.db[id]=dict(id=id,studio='manono',kind=kind,data={**data,'id':id},deleted=False,updated_at=iso(now-D.timedelta(minutes=m)))
        s.db['settings-manono']['data'].update(webOwner='prueba',webRepo='web',instagram='estudio'); s.db['secret-web']['data']['token']='LLAVE'
        a('j0','job',dict(name='Bola',printMinutes=60,materials=[dict(id='m%d'%i,filamentID='f%d'%i,grams=9,colorHex=h,part='') for i,h in enumerate(['#F3EEE2','#3B2A20','#6B7A45','#C0392B'])],extras=[],supplies=[]))
        s.db['p1']['data'].update(jobID='j0',category='Navidad',customization=dict(enabled=True,slots=[dict(id='S1',name='Base',mode='choice',paletteIDs=[],previewHex='#F3EEE2',scadVar='',materialKey='m0',defaultFilamentID='f0',filamentIDs=['f0','f1','f2','f3']),dict(id='S2',name='Nombre',mode='choice',paletteIDs=[],previewHex='#3B2A20',scadVar='',materialKey='m1',defaultFilamentID='f3',filamentIDs=['f0','f1','f2','f3'])],combos=[],comboMode='free',texts=[],livePreview=False,askNotes=True,options=[]))
        a('k0','catalog',dict(title='Navidad',productIDs=['p1'],showPrices=True,orderForm=True,layout='grid',qrLink='page',webSlug='navidad',publishedURL='https://prueba.github.io/web/navidad/',createdAt='2026-12-01T10:00:00Z',sortIndex=0,archived=False,descriptions={}))
    async def github(s,r):
        H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}; m=r.request.method; p=urlparse(r.request.url).path
        if m=='OPTIONS': return await r.fulfill(status=204,headers=H)
        if '/git/trees/' in p: return await r.fulfill(json=dict(tree=[dict(path=k) for k in s.web]),headers=H)
        if '/contents/' not in p: return await r.fulfill(json=dict(permissions=dict(push=True)),headers=H)
        f=p.split('/contents/')[1]
        if m=='PUT': s.web[f]=base64.b64decode(r.request.post_data_json['content']); return await r.fulfill(status=201,json={},headers=H)
        if m=='DELETE': s.web.pop(f,None); return await r.fulfill(json={},headers=H)
        return await (r.fulfill(json=dict(sha='x'),headers=H) if f in s.web else r.fulfill(status=404,json={},headers=H))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); s=W(); c,g=await ctx(b,s,1280,900); await c.route('https://api.github.com/**',s.github); g.on('dialog',lambda d:asyncio.ensure_future(d.accept()))
        # la subida del montaje llega como formulario: se guarda el archivo tal cual
        async def sube(r):
            if r.request.method in('POST','PUT') and '/object/archivos/' in r.request.url:
                d=r.request.post_data_buffer; i=d.find(b'I3DM'); j=d.rfind(b'\r\n------'); s.arch[r.request.url.split('/archivos/')[1]]=d[i:j] if j>i else d[i:]; return await r.fulfill(json=dict(Key='x',Id='1'),headers={'access-control-allow-origin':'*'})
            await r.fallback()
        await c.route('**/storage/v1/object/**',sube)
        await g.goto(B+'#/inventario/productos/p1'); await g.wait_for_timeout(2500); await g.locator('input[accept=".3mf"]').set_input_files(PIEZA); await g.locator('.asm-box canvas').wait_for(timeout=60000); await g.wait_for_timeout(1500); await g.locator('.asm-box').screenshot(path='cap/giro-visor.png'); await g.get_by_role('button',name='Guardar',exact=True).first.click(); await g.wait_for_timeout(1500)
        await g.goto(B+'#/mas/web'); t=time.time(); await g.get_by_role('button',name='Actualizar toda la web').click(); await g.get_by_text('Listo: 1 catálogos').wait_for(timeout=120000); print('  publicado en',round(time.time()-t,1),'s')
        hojas={k:len(v) for k,v in s.web.items() if k.endswith('.png')}; print('  hojas:',[f'{v/1024:.0f} KB' for v in hojas.values()],'· modelo:',[f'{len(v)/1024:.0f} KB' for v in s.arch.values()])
        ok('se suben las imágenes del giro',len(hojas)%4==0 and hojas,hojas); ok('no se publica ningún modelo',not [k for k in s.web if k.endswith(('i3dm','3mf','stl'))],list(s.web)); h=s.web['navidad/index.html'].decode(); ok('la página no menciona el modelo ni carga Three.js','i3dm' not in h and 'jsdelivr' not in h)
        # el cliente (V3 y draw3D se sacan fuera solo para poder mirarlos)
        assert 'var V3=' in h; s.web['navidad/index.html']=h.replace('var V3=','var V3=window.V3=').replace('function show3D(cfg){','window.draw3D=draw3D;function show3D(cfg){').encode()
        pc=await b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2); er=[]
        async def web(r):
            f=urlparse(r.request.url).path.replace('/web/','',1); f=f+'index.html' if f.endswith('/') or f=='' else f
            await (r.fulfill(body=s.web[f],content_type=mimetypes.guess_type(f)[0]) if f in s.web else r.fulfill(status=404))
        await pc.route('https://prueba.github.io/**',web); v=await pc.new_page(); v.on('pageerror',lambda e:er.append(str(e)))
        await v.goto('https://prueba.github.io/web/navidad/'); await v.locator('.cz-open').first.click(); await v.wait_for_function("window.V3&&V3.on&&V3.key!==''",timeout=20000); await v.evaluate("V3.auto=false;V3.f=0"); await v.wait_for_timeout(300); await v.screenshot(path='cap/giro1.png')
        await v.evaluate("V3.f=4;V3.e=0"); await v.wait_for_timeout(1200); await v.screenshot(path='cap/giro2.png')
        k=await v.evaluate("V3.key"); await v.locator('#czb [data-s], #czo button, .cz-sw, .cz button[data-o]').nth(1).click() if await v.locator('.cz button[data-o]').count()>1 else None; await v.wait_for_timeout(500); await v.screenshot(path='cap/giro3.png'); ok('al elegir color se repinta',k!=await v.evaluate("V3.key"),k)
        await v.evaluate("V3.model.groups=['#F3EEE2','#3B2A20','#6B7A45','#C0392B'].map(h=>({hex:h,slot:''}));V3.f=0;V3.key=''"); await v.wait_for_timeout(500); await v.screenshot(path='cap/giro4.png')
        bx=await v.locator('#cz3 canvas').bounding_box(); f0=await v.evaluate("V3.f"); await v.mouse.move(bx['x']+60,bx['y']+60); await v.mouse.down(); await v.mouse.move(bx['x']+160,bx['y']+60,steps=5); await v.mouse.up(); ok('se gira al arrastrar',await v.evaluate("V3.f")!=f0)
        t=await v.evaluate("(()=>{const a=performance.now();for(let i=0;i<30;i++){V3.f=i;draw3D()}return (performance.now()-a)/30})()"); ok('cada vista se pinta rápido',t<16,f'{t:.1f} ms'); ok('sin errores',not er,er); await b.close()
asyncio.run(main())
