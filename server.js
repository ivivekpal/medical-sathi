// MEDICAL SATHI server. Needs Node.js 18+ and no packages.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),readline=require('readline');
const PORT=process.env.PORT||3000, DATA=path.join(__dirname,'data');
const file=n=>path.join(DATA,n+'.json');
const read=(n,d)=>fs.existsSync(file(n))?JSON.parse(fs.readFileSync(file(n),'utf8')):d;
const write=(n,v)=>{fs.writeFileSync(file(n)+'.tmp',JSON.stringify(v,null,1));fs.renameSync(file(n)+'.tmp',file(n))};
const hash=(p,salt)=>crypto.scryptSync(p,salt,64);
const sessions=new Map(), hits=new Map();
function limited(key,max){const now=Date.now(),a=(hits.get(key)||[]).filter(t=>now-t<9e5);a.push(now);hits.set(key,a);return a.length>max}
const send=(res,code,obj,headers={})=>{res.writeHead(code,{'Content-Type':'application/json',...headers});res.end(JSON.stringify(obj))};
const body=req=>new Promise((ok,no)=>{let s='';req.on('data',c=>{s+=c;if(s.length>5e5){no(Error('Too large'));req.destroy()}});req.on('end',()=>{try{ok(JSON.parse(s||'{}'))}catch(e){no(e)}})});
const token=req=>(/sid=([a-f0-9]+)/.exec(req.headers.cookie||'')||[])[1];
const isAdmin=req=>sessions.get(token(req))>Date.now();

async function handle(req,res){
  const url=req.url.split('?')[0], m=req.method, ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim();
  if(m=='GET'&&url=='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(path.join(__dirname,'public','index.html')))}
  if(m=='GET'&&url=='/api/doctors')return send(res,200,read('doctors',[]));
  if(m=='GET'&&url=='/api/me')return send(res,200,{admin:!!isAdmin(req)});
  if(m!='GET'&&!String(req.headers['content-type']).startsWith('application/json'))return send(res,415,{error:'JSON only'});
  if(m=='POST'&&url=='/api/login'){
    if(limited('login'+ip,8))return send(res,429,{error:'Too many tries. Wait 15 minutes.'});
    const {email,password}=await body(req), a=read('admin');
    const ok=crypto.timingSafeEqual(hash(String(password),a.salt),Buffer.from(a.hash,'hex'));
    if(!ok||String(email).trim().toLowerCase()!==a.email)return send(res,401,{error:'Wrong email or password'});
    const t=crypto.randomBytes(32).toString('hex');sessions.set(t,Date.now()+288e5);
    return send(res,200,{ok:true},{'Set-Cookie':`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`});
  }
  if(m=='POST'&&url=='/api/logout'){sessions.delete(token(req));return send(res,200,{ok:true})}
  if(m=='POST'&&url=='/api/requests'){
    if(limited('req'+ip,20))return send(res,429,{error:'Too many requests. Please call us.'});
    const x=await body(req), clip=v=>String(v||'').slice(0,300);
    const r={ref:'MS'+crypto.randomBytes(4).toString('hex'),at:new Date().toISOString(),title:clip(x.title),patient:clip(x.patient),phone:clip(x.phone),details:clip(x.details)};
    if(!r.patient||!r.phone)return send(res,400,{error:'Name and phone are required'});
    write('requests - server.js:35',[r,...read('requests',[])]);console.log('NEW REQUEST',r.title,r.patient,r.phone);
    return send(res,200,{ref:r.ref});
  }
  if(!isAdmin(req))return send(res,401,{error:'Please log in again'});
  if(m=='PUT'&&url=='/api/doctors'){
    const {list}=await body(req);
    if(!Array.isArray(list)||!list.every(d=>d&&/^\w+$/.test(d.id)&&d.name&&d.spec&&Array.isArray(d.days)))return send(res,400,{error:'Invalid list'});
    write('doctors',list);return send(res,200,{ok:true});
  }
  if(m=='GET'&&url=='/api/requests')return send(res,200,read('requests',[]));
  if(m=='DELETE'&&url.startsWith('/api/requests/')){write('requests',read('requests',[]).filter(r=>r.ref!=url.split('/').pop()));return send(res,200,{ok:true})}
  send(res,404,{error:'Not found'});
}
const start=()=>http.createServer((q,s)=>handle(q,s).catch(e=>{console.error(e.message);if(!s.headersSent)send(s,400,{error:'Bad request - server.js:48'})}))
  .listen(PORT,()=>console.log('MEDICAL SATHI running at http://localhost: - server.js:49'+PORT));
function setup(){
  const rl=readline.createInterface({input:process.stdin,output:process.stdout}), lines=rl[Symbol.asyncIterator]();
  const ask=async q=>{process.stdout.write(q);const n=await lines.next();if(n.done)process.exit(1);return n.value.trim()};
  (async()=>{
    let email,password;
    do email=(await ask('Admin email: ')).toLowerCase(); while(!/^\S+@\S+\.\S+$/.test(email));
    do password=await ask('Admin password (10+ characters): '); while(password.length<10);
    const salt=crypto.randomBytes(16).toString('hex');
    write('admin',{email,salt,hash:hash(password,salt).toString('hex')});rl.close();start();
  })();
}
fs.mkdirSync(DATA,{recursive:true});
const {ADMIN_EMAIL,ADMIN_PASSWORD}=process.env;
if(ADMIN_EMAIL&&ADMIN_PASSWORD){
  if(ADMIN_PASSWORD.length<10){console.error('ADMIN_PASSWORD needs 10+ characters - server.js:64');process.exit(1)}
  const salt=crypto.randomBytes(16).toString('hex');
  write('admin',{email:ADMIN_EMAIL.trim().toLowerCase(),salt,hash:hash(ADMIN_PASSWORD,salt).toString('hex')});start();
}else if(read('admin',{}).email)start();
else if(process.env.RENDER){console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in Render - server.js:68');process.exit(1)}
else setup();

