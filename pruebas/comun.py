import asyncio,json,re,datetime as D
from urllib.parse import urlparse,parse_qs
from playwright.async_api import async_playwright
B='http://127.0.0.1:8131/mi3d-web/'
now=D.datetime.now(D.timezone.utc); iso=lambda d:d.strftime('%Y-%m-%dT%H:%M:%S.%f')+'+00:00'
def seed():
    L=[]
    def a(id,kind,data,m=60): L.append(dict(id=id,studio='manono',kind=kind,data={**data,'id':id},deleted=False,updated_at=iso(now-D.timedelta(minutes=m))))
    a('settings-manono','settings',dict(studioName='Estudio de prueba',nextQuoteNumber=8,quotePrefix='P',tintHex='#F28C28'))
    for i,(n,c,w) in enumerate([('Blanco','#F4F4F4',820),('Rosa','#F2A7C3',90),('Verde salvia','#9DB59A',640),('Azul','#3D6FD6',310)]): a(f'f{i}','filament',dict(brand='Marca',material='PLA',colorName=c and n,colorHex=c,remainingWeight=w,spoolWeight=1000,price=18,spoolsInStock=1,lowStockThreshold=200))
    for i,n in enumerate(['Ana Prueba','Luis Ejemplo','Marta Demo']): a(f'c{i}','client',dict(name=n,phone='600000000'))
    for i in range(7):
        st=['quote','accepted','printed','delivered'][i%4]
        a(f'o{i}','order',dict(number=i+1,title=['Letras para puerta','Bola con nombre','Llavero','Puzzle nombre'][i%4],clientID=f'c{i%3}',status=st,quoteDate=iso(now-D.timedelta(days=9-i)),acceptedDate=iso(now-D.timedelta(days=8-i)) if st!='quote' else None,dueDate=iso(now+D.timedelta(days=i-1)),items=[dict(id=f'i{i}',kind='custom',name='Pieza',quantity=2,unitPrice=9.5+i)]))
    a('p0','product',dict(name='Llavero nombre',price=6,stock=4)); a('p1','product',dict(name='Bola de Navidad',price=8,stock=0))
    return L
class S:
    def __init__(s): s.db={r['id']:r for r in seed()}; s.off=False; s.reject=False
    async def h(s,r):
        u=urlparse(r.request.url); q=parse_qs(u.query)
        if s.off: return await r.abort()
        H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}
        if r.request.method=='OPTIONS': return await r.fulfill(status=200,headers=H)
        if '/rest/v1/docs' in u.path:
            if r.request.method=='GET':
                R=list(s.db.values())
                for k in('studio','kind','id'):
                    if k in q: R=[x for x in R if x[k]==q[k][0][3:]]
                if 'updated_at' in q: R=[x for x in R if x['updated_at']>=q['updated_at'][0][4:]]
                R.sort(key=lambda x:(x['updated_at'],x['id'])); return await r.fulfill(json=R,headers=H)
            if s.reject: return await r.fulfill(status=400,json={'message':'dato no válido'},headers=H)
            b=r.request.post_data_json; b=b if isinstance(b,list) else [b]
            for x in b: s.db[x['id']]={**x,'updated_at':iso(D.datetime.now(D.timezone.utc))}
            return await r.fulfill(status=201,json=b,headers=H)
        return await r.fulfill(json={},headers=H)
async def ctx(b,s,w=390,h=844,dark=False,**k):
    c=await b.new_context(viewport={'width':w,'height':h},service_workers='block',locale='es-ES',color_scheme='dark' if dark else 'light',has_touch=w<1000,is_mobile=w<1000,**k)
    x=int((now+D.timedelta(days=1)).timestamp()); import base64
    j=lambda o:base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    tok=dict(access_token=j({'alg':'HS256'})+'.'+j({'exp':x,'sub':'u'})+'.x',refresh_token='r',expires_at=x,expires_in=86400,token_type='bearer',user=dict(id='u',email='prueba@ejemplo.com'))
    await c.add_init_script("localStorage.setItem('mi3d-auth',%s)"%json.dumps(json.dumps(tok)))
    await c.route('**/*.supabase.co/**',s.h); 
    await c.route_web_socket(re.compile('supabase'),lambda ws:None)
    g=await c.new_page(); g.on('pageerror',lambda e:print('ERR',e)); return c,g
GET="async id=>{const d=await new Promise(r=>{const q=indexedDB.open('mi3d');q.onsuccess=()=>r(q.result)});return await new Promise(r=>{const q=d.transaction('docs').objectStore('docs').get(id);q.onsuccess=()=>r(q.result)})}"
