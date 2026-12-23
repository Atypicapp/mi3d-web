import asyncio,json,re,copy,datetime as D,sys
sys.argv=['x']; exec(open('comun.py').read())
class S2(S):
    def __init__(s): super().__init__(); s.lose=0; s.n=0
    def stamp(s): s.n+=1; return iso(D.datetime.now(D.timezone.utc)+D.timedelta(microseconds=s.n))
    async def h(s,r):
        u=urlparse(r.request.url); q=parse_qs(u.query); H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
        if s.off: return await r.abort()
        if r.request.method=='OPTIONS': return await r.fulfill(status=200,headers=H)
        if '/rest/v1/docs' not in u.path: return await r.fulfill(json={},headers=H)
        R=list(s.db.values())
        for k in('studio','kind','id'):
            if k in q: R=[x for x in R if x[k]==q[k][0][3:]]
        if 'updated_at' in q:
            for c in q['updated_at']: op,v=c.split('.',1); v=v.replace(' ','+'); R=[x for x in R if (x['updated_at']==v if op=='eq' else x['updated_at'][:23]>=v[:23])]
        m=r.request.method
        if m=='GET':
            R.sort(key=lambda x:(x['updated_at'],x['id']))
            if 'pgrst.object' in (r.request.headers.get('accept') or ''): return await (r.fulfill(json=R[0],headers=H) if R else r.fulfill(status=406,json={'code':'PGRST116','details':'0 rows','message':'x'},headers=H))
            return await r.fulfill(json=R,headers=H)
        b=r.request.post_data_json
        if s.reject and s.reject(b): return await r.fulfill(status=400,json={'code':'22P02','message':'dato no válido'},headers=H)
        if m=='PATCH': 
            for x in R: x.update(copy.deepcopy(b)); x['updated_at']=s.stamp()
            out=R
        else:
            b=b if isinstance(b,list) else [b]
            if 'resolution' not in (r.request.headers.get('prefer') or '') and any(x['id'] in s.db for x in b): return await r.fulfill(status=409,json={'code':'23505','message':'dup'},headers=H)
            out=[]
            for x in b: s.db[x['id']]={'deleted':False,**x,'updated_at':s.stamp()}; out.append(s.db[x['id']])
        if s.lose: s.lose-=1; return await r.abort()
        return await r.fulfill(json=copy.deepcopy(out),headers=H)
    def otro(s,id,**k): d=s.db[id]; d['data']={**d['data'],**k,'_w':'otro%d'%s.n}; d['updated_at']=s.stamp()
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,str(x)[:400] if not c else '')
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    async def ab(s,v): c,g=await ctx(b,s); g.on('dialog',lambda d:asyncio.ensure_future(d.accept())); await g.goto(B+'#/'+v); await g.wait_for_timeout(1200); return c,g
    tit=lambda g:g.locator('main .card.form input[type=text]').first
    gu=lambda g:g.get_by_role('button',name='Guardar',exact=True).first.click()
    on=lambda g:g.evaluate("dispatchEvent(new Event('online'))")
    # 1 sin conexión + el otro entrega
    s=S2(); c,g=await ab(s,'pedidos/o1'); s.off=True; await tit(g).fill('Título A'); await gu(g); await g.wait_for_timeout(500); s.otro('o1',notes='NOTA',status='delivered'); s.off=False; await on(g); await g.wait_for_timeout(1200); r=s.db['o1']['data']
    ok('sin conexión: se conservan los dos cambios',(r['title'],r['notes'],r['status'])==('Título A','NOTA','delivered'),r); await c.close()
    # 2 editor abierto mientras el otro guarda, y llega antes de guardar
    s=S2(); c,g=await ab(s,'pedidos/o1'); await tit(g).fill('Título B'); s.otro('o1',status='printed',notes='N2'); await on(g); await g.wait_for_timeout(700); await gu(g); await g.wait_for_timeout(700); r=s.db['o1']['data']
    ok('pantalla abierta: no pisa lo que llegó',(r['title'],r['notes'],r['status'])==('Título B','N2','printed'),r); await c.close()
    # 3 listas: cada uno añade un pago
    s=S2(); s.db['o1']['data']['payments']=[dict(id='p1',amount=1,date='2026-12-01T00:00:00Z',method='bizum',kind='deposit',note='')]; c,g=await ab(s,'pedidos/o1'); s.off=True; await g.get_by_role('button',name='Registrar pago').click(); await gu(g); await g.wait_for_timeout(400); s.otro('o1',payments=s.db['o1']['data']['payments']+[dict(id='p2',amount=2,date='2026-12-02T00:00:00Z',method='cash',kind='final',note='')]); s.off=False; await on(g); await g.wait_for_timeout(1000); ok('pagos de los dos',len(s.db['o1']['data']['payments'])==3,s.db['o1']['data']['payments']); await c.close()
    # 4 respuesta perdida
    s=S2(); c,g=await ab(s,'pedidos/o1'); s.lose=1; await tit(g).fill('Perdida'); await gu(g); await g.wait_for_timeout(500); await on(g); await g.wait_for_timeout(1000); ok('respuesta perdida: se reconoce el guardado',s.db['o1']['data']['title']=='Perdida' and await g.evaluate("new Promise(r=>{const q=indexedDB.open('mi3d');q.onsuccess=()=>{const z=q.result.transaction('queue').objectStore('queue').count();z.onsuccess=()=>r(z.result)}})")==0); await c.close()
    # 5 existencias (deltas) vía store expuesto por pantalla: dos descuentos
    s=S2(); s.db['j1']=dict(id='j1',studio='manono',kind='job',data=dict(id='j1',name='Cálculo',pieces=1,materials=[dict(id='m',filamentID='f0',grams=50)],supplies=[],extras=[]),deleted=False,updated_at=s.stamp()); s.db['o1']['data']['items']=[dict(id='i',kind='job',jobID='j1',title='x',quantity=1,unitPrice=1)]; s.db['o1']['data']['materialDeducted']=False
    c,g=await ab(s,'pedidos/o1'); s.off=True; a=s.db['f0']['data']['remainingWeight']; await g.locator('main .card.form select').nth(1).select_option('printed'); await gu(g); await g.wait_for_timeout(500); s.otro('f0',remainingWeight=a-100); s.off=False; await on(g); await g.wait_for_timeout(1500); ok('los dos gastan filamento: se suma',s.db['f0']['data']['remainingWeight']==a-150,(a,s.db['f0']['data'])); 
    # 5b después, en la misma pantalla de lista, otro descuento fresco
    await c.close()
    # 6 rechazo no bloquea a los demás
    s=S2(); s.reject=lambda x:'MALO' in json.dumps(x); c,g=await ab(s,'pedidos/o1'); await tit(g).fill('MALO'); await gu(g); await g.wait_for_timeout(500); await g.goto(B+'#/pedidos/o2'); await g.wait_for_timeout(500); await tit(g).fill('Bueno'); await gu(g); await g.wait_for_timeout(700); t=await g.inner_text('.sync'); ok('un rechazo se ve y no bloquea',s.db['o2']['data']['title']=='Bueno' and 'conexión' not in t,t); print('  aviso:',t); await c.close()
    # 7 numeración
    s=S2(); c,g=await ab(s,'pedidos/nuevo'); n=dict(copy.deepcopy(s.db['o1'])); n['id']='o8'; n['data'].update(id='o8',number=8,quoteDate=iso(now)); n['updated_at']=s.stamp(); s.db['o8']=n; s.otro('settings-manono',nextQuoteNumber=9); await tit(g).fill('Nuevo mío'); await gu(g); await g.wait_for_timeout(1000); m=[x for x in s.db.values() if x['data'].get('title')=='Nuevo mío']; ok('número siguiente al del otro',m and m[0]['data']['number']==9,m); ok('contador',s.db['settings-manono']['data']['nextQuoteNumber']==10,s.db['settings-manono']['data'].get('nextQuoteNumber')); await c.close()
    # 8 borrar / borrar editado por otro
    s=S2(); c,g=await ab(s,'pedidos/o1'); s.off=True; await g.get_by_role('button',name='Borrar').first.click(); await g.wait_for_timeout(400); s.otro('o1',notes='sigo con él'); s.off=False; await on(g); await g.wait_for_timeout(900); ok('borrado aquí, cambiado allí: se conserva',s.db['o1']['deleted']==False); await c.close()
    s=S2(); c,g=await ab(s,'pedidos/o1'); await g.get_by_role('button',name='Borrar').first.click(); await g.wait_for_timeout(700); ok('borrado normal',s.db['o1']['deleted']); await c.close()
    # 9 cola antigua (0.24)
    s=S2(); c,g=await ab(s,'inicio'); await g.evaluate("new Promise(r=>{const q=indexedDB.open('mi3d');q.onsuccess=()=>{const t=q.result.transaction('queue','readwrite');t.objectStore('queue').put({id:'zz',studio:'manono',kind:'client',data:{id:'zz',name:'Antiguo'},deleted:false,updated_at:'2026-01-01T00:00:00Z'});t.oncomplete=()=>r(1)}})"); await g.reload(); await g.wait_for_timeout(1500); ok('envía lo que quedó pendiente en la 0.24','zz' in s.db); await c.close()
    await b.close()
asyncio.run(main())
