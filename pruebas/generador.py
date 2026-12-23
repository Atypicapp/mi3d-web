"""Abre el generador de verdad dentro de Mi3D, genera una pieza y la guarda en un pedido.
Necesita el repositorio del generador (GENERADOR=/ruta) y los paquetes three, jszip y openscad-wasm-prebuilt
descomprimidos en CDN=/ruta (npm pack). GitHub y Supabase son de mentira; el motor 3D es el real."""
import os; os.environ['PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS']='1'; os.makedirs('cap',exist_ok=True)
import subprocess,mimetypes,time,zipfile,io,glob
exec(open('sync.py').read().split('ok=lambda')[0])  # el simulador de Supabase
GEN=os.environ['GENERADOR']; CDN=os.environ['CDN']
git=lambda *a:subprocess.run(['git','-C',GEN,*a],capture_output=True,check=True).stdout
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,x)
class G(S2):
    def __init__(s):
        super().__init__(); s.arch={}; s.pet=[]; s.bytes=0; s.uso=61*1024*1024; s.gh=True; s.estado=200
        d=s.db['o1']['data']; d['number']=2; d['items']=[dict(id='i1',kind='custom',title='Bola',details='',quantity=1,unitPrice=8,unitCost=0,discountPercent=0)]
        s.db['secret-web']=dict(id='secret-web',studio='manono',kind='secret',data=dict(id='secret-web',token='',generatorToken='LLAVE'),deleted=False,updated_at=iso(now))
        s.db['settings-manono']['data']['generatorRepo']='prueba/generador'
        s.tree=git('rev-parse','HEAD^{tree}').decode().strip()
        s.lista=[dict(zip(('mode','type','sha','path'),l.replace('\t',' ',1).split(' ',3))) for l in git('-c','core.quotepath=off','ls-tree','-r','HEAD').decode().splitlines()]
    async def github(s,r):
        H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
        if r.request.method=='OPTIONS': return await r.fulfill(status=204,headers=H)
        if not s.gh: return await r.abort()
        if s.estado!=200 or r.request.headers.get('authorization')!='Bearer LLAVE': return await r.fulfill(status=s.estado if s.estado!=200 else 401,json={},headers=H)
        p=urlparse(r.request.url).path; s.pet.append(p)
        if '/git/trees/' in p: return await r.fulfill(json=dict(sha=s.tree,truncated=False,tree=s.lista),headers=H)
        b=git('cat-file','blob',p.split('/')[-1]); s.bytes+=len(b); await r.fulfill(body=b,headers=H)
    async def cdn(s,r):
        m=re.match(r'/npm/([\w.-]+)@([\d.]+)/(.*)',urlparse(r.request.url).path); n,v,f=m.groups()
        if f=='+esm': f='dist/jszip.min.js'; b=open(f'{CDN}/{n}-{v}/package/{f}','rb').read(); b=b'const module={exports:{}};const exports=module.exports;(function(module,exports){'+b+b'}).call(globalThis,module,exports);export default module.exports;'
        else: b=open(f'{CDN}/{n}-{v}/package/{f}','rb').read()
        s.pet.append('cdn '+n); await r.fulfill(body=b,headers={'access-control-allow-origin':'*','content-type':'text/javascript' if f.endswith(('js','mjs')) else 'application/wasm' if f.endswith('wasm') else 'text/plain'})
    async def h(s,r):
        u=urlparse(r.request.url); H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
        if r.request.method!='OPTIONS':
            if 'uso_espacio' in u.path: return await r.fulfill(json=dict(archivos=s.uso+sum(map(len,s.arch.values())),base=21*1024*1024),headers=H)
            if '/storage/v1/object/' in u.path:
                k=u.path.split('/archivos')[-1].strip('/')
                if r.request.method in('POST','PUT'):
                    b=r.request.post_data_buffer; i=b.find(b'PK\x03\x04'); j=b.rfind(b'PK\x05\x06'); s.arch[k]=b[i:j+22] if i>=0 else b; return await r.fulfill(json=dict(Key='archivos/'+k,Id='1'),headers=H)
                if r.request.method=='DELETE':
                    for x in r.request.post_data_json['prefixes']: s.arch.pop(x,None)
                    return await r.fulfill(json=[],headers=H)
                return await r.fulfill(body=s.arch.get(k,b''),headers=H)
        return await S2.h(s,r)
async def nuevo(b,s,w,h):
    c,g=await ctx(b,s,w,h); await c.close()
    c=await b.new_context(viewport={'width':w,'height':h},locale='es-ES',has_touch=w<1000,is_mobile=w<1000,accept_downloads=True)
    import base64; x=int(time.time())+86400; j=lambda o:base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    tok=dict(access_token=j({'alg':'HS256'})+'.'+j({'exp':x,'sub':'u'})+'.x',refresh_token='r',expires_at=x,expires_in=86400,token_type='bearer',user=dict(id='u',email='prueba@ejemplo.com'))
    await c.add_init_script("if(self===top)localStorage.setItem('mi3d-auth',%s)"%json.dumps(json.dumps(tok)))
    await c.route('**/*.supabase.co/**',s.h); await c.route('https://api.github.com/**',s.github); await c.route('https://cdn.jsdelivr.net/**',s.cdn); await c.route_web_socket(re.compile('supabase'),lambda ws:None)
    g=await c.new_page(); g.on('pageerror',lambda e:print('ERR',e)); g.on('dialog',lambda d:asyncio.ensure_future(d.accept())); return c,g
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); s=G(); c,g=await nuevo(b,s,390,844)
        await g.goto(B+'#/pedidos/o1'); await g.get_by_role('button',name='Guardar y abrir el generador').click()
        f=g.frame_locator('.gen iframe'); await f.locator('.tarjeta').first.wait_for(timeout=40000)
        n=await f.locator('.tarjeta').count(); ok('portada con todos los productos',n==len(json.loads(git('show','HEAD:proyectos.json'))),n); await g.screenshot(path='cap/gen1.png')
        await f.locator('.tarjeta[data-id=navidad]').click(); bt=f.get_by_role('button',name=re.compile('3MF')); 
        t=time.time(); await bt.first.wait_for(timeout=60000)
        gr=f.get_by_role('button',name=re.compile('Generar|Actualizar')).first
        if await gr.count(): await gr.click()
        await g.wait_for_function("(()=>{const d=document.querySelector('.gen iframe').contentDocument;return [...d.querySelectorAll('button')].some(b=>/3MF/.test(b.textContent)&&!b.disabled)})()",timeout=180000); print('  pieza calculada en',round(time.time()-t,1),'s')
        await g.wait_for_timeout(1500); await g.screenshot(path='cap/gen2.png'); await bt.first.click(); await g.locator('.gen-file').wait_for(timeout=60000); await g.wait_for_timeout(300); await g.screenshot(path='cap/gen3.png')
        await g.get_by_role('button',name='Guardar en el pedido').click(); await g.get_by_text('Archivo guardado en el pedido').wait_for(timeout=15000); await g.wait_for_timeout(800)
        k,a=next(iter(s.arch.items())); open('cap/pieza.3mf','wb').write(a); z=zipfile.ZipFile(io.BytesIO(a)); ok('3MF guardado y válido','3D/3dmodel.model' in z.namelist(),f'{len(a)/1024:.0f} KB'); ok('anotado en el pedido',len(s.db['o1']['data'].get('generatedFiles',[]))==1)
        blobs=[x for x in s.pet if '/blobs/' in x]; print(f'  descargado de GitHub: {len(blobs)} archivos, {s.bytes/1e6:.1f} MB'); ok('ningún archivo dos veces',len(blobs)==len(set(blobs))); ok('la llave no está en la caché',not await g.evaluate("(async()=>{for(const n of await caches.keys()){const c=await caches.open(n);for(const r of await c.keys()){if((await(await c.match(r)).clone().text()).includes('LLAVE')||r.url.includes('LLAVE'))return true}}return false})()"))
        await g.get_by_role('link',name='‹ Pedido').click(); await g.get_by_role('button',name='Abrir',exact=True).wait_for(); await g.get_by_role('button',name='Abrir',exact=True).scroll_into_view_if_needed(); await g.screenshot(path='cap/gen4.png'); 
        await g.locator('.file-acts .danger').click(); await g.wait_for_timeout(900); ok('borrar quita el archivo de Supabase',not s.arch and s.db['o1']['data']['generatedFiles']==[])
        # segunda vez: nada se vuelve a descargar; y sin conexión con GitHub sigue abriendo
        s.pet.clear(); await g.goto(B+'#/mas/generador'); await g.reload(); await f.locator('.tarjeta').first.wait_for(timeout=30000); ok('la segunda vez no descarga nada',not [x for x in s.pet if '/blobs/' in x or 'cdn' in x],s.pet)
        s.gh=False; await g.reload(); await f.locator('.tarjeta').first.wait_for(timeout=30000); ok('sin GitHub abre lo descargado',True)
        # códigos de un pedido
        s.gh=True
        mal=[]
        for x in json.loads(git('show','HEAD:proyectos.json')):
            await g.evaluate("u=>{document.querySelector('.gen iframe').contentWindow.location.href=u}",f"{B}generador/proyectos/{x['id']}/"); await g.wait_for_timeout(1200)
            for _ in range(20):
                t=await g.evaluate("document.querySelector('.gen iframe').contentDocument?.body?.innerText??''")
                if len(t)>150: break
                await g.wait_for_timeout(400)
            if len(t)<150 or re.search('No se pudo cargar|No existe en el generador|No se ha podido descargar',t): mal.append((x['id'],t[:80]))
        ok('se abren todos los productos',not mal,mal); print(f'  con todos abiertos: {s.bytes/1e6:.1f} MB descargados de GitHub, en total')
        cods=await g.evaluate("(async()=>{const m=await import('./generador/assets/js/codigos.js');try{return m.crearCodigo('navidad',{modelo:'lisa'})}catch(e){return m.crearCodigo('navidad',[['modelo','lisa']])}})()"); s.otro('o1',notes='Código: '+cods); s.db['o1']['data']['items'][0]['details']=cods
        await g.goto(B+'#/pedidos'); await g.reload(); await g.wait_for_timeout(1200); await g.goto(B+'#/pedidos/o1'); await g.get_by_role('button',name='Guardar y generar aquí').click(); await g.wait_for_timeout(4000); ok('el código del pedido abre su producto','/proyectos/navidad/' in await g.evaluate("document.querySelector('.gen iframe').contentWindow.location.href"),cods)
        s.uso=int(0.96*1024**3); e=await g.evaluate("document.querySelector('.gen iframe').contentWindow.eval(\"const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['x'.repeat(5000)]));a.download='x.stl';a.click()\")"); await g.get_by_role('button',name='Guardar en el pedido').click(); await g.get_by_text('No queda espacio en Supabase').wait_for(timeout=8000); ok('sin espacio no guarda y lo explica',not s.arch)
        # límite de Supabase y llave mala
        s.uso=int(0.96*1024**3); await g.goto(B+'#/mas/web'); await g.get_by_text('Archivos: ').wait_for(); ok('avisa del espacio','98' in (t:=await g.get_by_text('Archivos: ').inner_text()) or '96' in t,t)
        await c.close(); s2=G(); s2.estado=401; c,g=await nuevo(b,s2,1440,900); await g.goto(B+'#/mas/generador'); await g.get_by_text('no vale o ha caducado').wait_for(timeout=30000); ok('llave mala: lo explica',True); s2.estado=200; await g.get_by_role('button',name='Reintentar').click(); f=g.frame_locator('.gen iframe'); await f.locator('.tarjeta').first.wait_for(timeout=40000); await g.wait_for_timeout(500); await g.screenshot(path='cap/gen5.png'); await b.close()
asyncio.run(main())
