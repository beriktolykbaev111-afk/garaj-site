/* Garaj.kz — хранилище каталога, заказов и переписки.
   Два режима с одинаковыми функциями:
   - "db": база Supabase (рабочий режим на своём домене, например garaj.kz);
   - "local": данные в браузере, только для предпросмотра и проверки.
   Режим выбирается сам: на предпросмотре и localhost — local, на своём домене — db.
   ?db=1 в адресе включает базу принудительно, ?local=1 — тестовый режим. */
(function(){
"use strict";
const KEY="garej-orders-v1",SKEY="garej-suppliers-v1",PKEY="garej-sproducts-v1";
const STATUS=["new","await_pay","paid","picking","ready","sent","done","cancel"];
function read(){try{return JSON.parse(localStorage.getItem(KEY)||"[]");}catch(e){return [];}}
function write(list){try{localStorage.setItem(KEY,JSON.stringify(list));}catch(e){}}
function token(){const a=new Uint8Array(12);crypto.getRandomValues(a);return Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");}
function rd(k){try{return JSON.parse(localStorage.getItem(k)||"[]");}catch(e){return [];}}
function wr(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
function nextId(l,start){return l.reduce((m,x)=>Math.max(m,x.id),start)+1;}
function normOem(s){return String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"");}
function now(){return new Date().toISOString();}
function clean(o){const c=JSON.parse(JSON.stringify(o));delete c.token;return c;}

async function catalogFile(){const r=await fetch("catalog.json");if(!r.ok)throw new Error(r.status);return r.json();}
const local={
  async catalogCars(){return (await catalogFile()).cars||[];},
  async catalogStats(){const cat=await catalogFile(),sp=await local.publicProducts();const cars={};for(const c of cat.cars)cars[c.id]=c;
    const items=cat.items.concat(sp),byBrand={},byCat={},noPrice=items.filter(i=>!i.p);
    for(const it of items){const bs=new Set((it.fit||[]).map(id=>cars[id]&&cars[id].brand).filter(Boolean));for(const b of bs)byBrand[b]=(byBrand[b]||0)+1;const c=it.cat||"other";byCat[c]=(byCat[c]||0)+1;}
    return {items:items.length,fromSup:sp.length,noPrice:noPrice.length,noStock:items.filter(i=>i.s===0||i.q===0).length,withOem:items.filter(i=>(i.oem||[]).length).length,
      cars:cat.cars.length,models:new Set(cat.cars.map(c=>c.brand+" "+c.model)).size,carsWithItems:cat.cars.filter(c=>items.some(i=>(i.fit||[]).indexOf(c.id)>=0)).length,
      updated:cat.updated||"",byBrand,byCat,noPriceList:noPrice.slice(0,200).map(i=>({a:i.a,n:i.n,b:i.b}))};},
  mode:"local",
  /* покупатель */
  async createOrder(o){
    const list=read();
    const id=list.reduce((m,x)=>Math.max(m,x.id),1000)+1;
    const rec=Object.assign({},o,{id,token:token(),created:now(),updated:now(),messages:o.firstMessage?[{from:"client",text:o.firstMessage,at:now()}]:[]});
    delete rec.firstMessage;
    list.push(rec);write(list);
    return {id,token:rec.token};
  },
  async getOrder(id,tk){const o=read().find(x=>x.id===+id&&x.token===tk);return o?clean(o):null;},
  async addMessage(id,tk,text){
    const list=read(),o=list.find(x=>x.id===+id&&x.token===tk);if(!o)return false;
    o.messages.push({from:"client",text,at:now()});o.updated=now();o.unread=true;write(list);return true;
  },
  async markPaid(id,tk,method){
    const list=read(),o=list.find(x=>x.id===+id&&x.token===tk);if(!o)return false;
    o.status="paid";o.payment=Object.assign({},o.payment,{method,paidAt:now()});o.updated=now();write(list);return true;
  },
  /* бэк-офис */
  async adminSession(){return {email:"тестовый режим"};},
  async listOrders(){return read().map(clean).sort((a,b)=>b.id-a.id);},
  async updateOrder(id,patch){const list=read(),o=list.find(x=>x.id===+id);if(!o)return false;Object.assign(o,patch,{updated:now()});write(list);return true;},
  async adminMessage(id,text){const list=read(),o=list.find(x=>x.id===+id);if(!o)return false;o.messages.push({from:"shop",text,at:now()});o.updated=now();o.unread=false;write(list);return true;},
  async setSupplier(id,patch){const l=rd(SKEY),x=l.find(v=>v.id===+id);if(!x)return false;Object.assign(x,patch);wr(SKEY,l);return true;},
  /* поставщики */
  async registerSupplier(d){const l=rd(SKEY);const rec=Object.assign({},d,{id:nextId(l,0),status:"pending",created:now()});l.push(rec);wr(SKEY,l);return rec;},
  async listSuppliers(){return rd(SKEY);},
  async supplierSession(){const id=+(localStorage.getItem("garej-sup-session")||0);return rd(SKEY).find(x=>x.id===id)||null;},
  async supplierLogin(id){localStorage.setItem("garej-sup-session",String(id));return true;},
  async supplierLogout(){localStorage.removeItem("garej-sup-session");},
  async myProducts(supId){return rd(PKEY).filter(x=>x.sup===+supId);},
  async saveProduct(supId,d){const l=rd(PKEY);let x=d.id?l.find(v=>v.id===+d.id&&v.sup===+supId):null;
    if(x)Object.assign(x,d,{updated:now()});else{x=Object.assign({},d,{id:nextId(l,0),sup:+supId,status:d.status||"active",updated:now()});l.push(x);}wr(PKEY,l);return x;},
  async deleteProduct(supId,id){wr(PKEY,rd(PKEY).filter(v=>!(v.id===+id&&v.sup===+supId)));return true;},
  async supplierOrders(supId){return read().filter(o=>o.type==="order"&&["new","await_pay","cancel"].indexOf(o.status)<0&&(o.items||[]).some(i=>i.sup===+supId)).map(o=>({id:o.id,created:o.created,status:o.status,items:o.items.filter(i=>i.sup===+supId)})).sort((a,b)=>b.id-a.id);},
  /* OEM: какие машины уже привязаны к этому номеру у других товаров площадки */
  async oemLookup(oems){const want=new Set(oems.map(normOem).filter(Boolean));const fit=new Set();
    for(const p of rd(PKEY))if((p.oem||[]).some(o=>want.has(normOem(o))))for(const f of (p.fit||[]))fit.add(f);return [...fit];},
  /* витрина: товары одобренных поставщиков */
  async publicProducts(){const ok=new Set(rd(SKEY).filter(x=>x.status==="approved").map(x=>x.id));const names={};for(const x of rd(SKEY))names[x.id]=x.company;
    return rd(PKEY).filter(p=>ok.has(p.sup)&&p.status==="active"&&p.q>0).map(p=>Object.assign({},p,{supName:names[p.sup]}));},
  onChange(fn){window.addEventListener("storage",e=>{if(e.key===KEY||e.key===SKEY||e.key===PKEY)fn();});}
};

/* ================= режим базы (Supabase) ================= */
const DB={url:"https://xwizwzwsyqeagxeykwbf.supabase.co",
  key:"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh3aXp3endzeXFlYWd4ZXlrd2JmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxNzgxMzEsImV4cCI6MjExMjc1NDEzMX0.KDVcsdg-1M_lAuk62WDrELHKNnszE3tVBlEQ00LvYHA"};
const SESS="garej-auth-v1";
function sess(){try{return JSON.parse(localStorage.getItem(SESS)||"null");}catch(e){return null;}}
function setSess(x){try{if(x)localStorage.setItem(SESS,JSON.stringify(x));else localStorage.removeItem(SESS);}catch(e){}}
function keep(d){if(!d||!d.access_token)return null;const x={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:d.expires_at||Math.floor(Date.now()/1000)+(d.expires_in||3600),user:d.user};setSess(x);return x;}
async function authCall(path,body){const r=await fetch(DB.url+"/auth/v1/"+path,{method:"POST",headers:{apikey:DB.key,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.msg||d.error_description||d.message||("HTTP "+r.status));e.code=d.error_code||d.code||r.status;throw e;}return d;}
async function authToken(){let s=sess();if(!s)return null;
  if(s.expires_at-60<Date.now()/1000){try{s=keep(await authCall("token?grant_type=refresh_token",{refresh_token:s.refresh_token}));}catch(e){setSess(null);return null;}}
  return s.access_token;}
async function api(path,opt){opt=opt||{};const tk=await authToken();
  const h=Object.assign({apikey:DB.key,Authorization:"Bearer "+(tk||DB.key),"Content-Type":"application/json"},opt.headers||{});
  const r=await fetch(DB.url+"/rest/v1/"+path,{method:opt.method||"GET",headers:h,body:opt.body===undefined?undefined:JSON.stringify(opt.body)});
  const t=await r.text();let d=null;try{d=t?JSON.parse(t):null;}catch(e){d=t;}
  if(!r.ok){const e=new Error((d&&d.message)||("HTTP "+r.status));e.status=r.status;throw e;}return d;}
const rpc=(fn,args)=>api("rpc/"+fn,{method:"POST",body:args||{}});
const enc=encodeURIComponent;
const PCOLS="key,a,n,b,p,s,cat,e,fit,oem,oem_mid,fittext,cartext,sup,ecodes,img,beng,mkt,pos,unit,nb,descr,om,appl";
const SUPCACHE={};
async function supNames(){if(!SUPCACHE.list){try{SUPCACHE.list=await rpc("public_suppliers");}catch(e){SUPCACHE.list=[];}}const m={};for(const x of SUPCACHE.list)m[x.id]=x.name;return m;}
async function shopItems(rows){const need=rows.some(r=>r.sup);const names=need?await supNames():{};
  return rows.map(r=>Object.assign({},r,{b:(r.b||"")+(r.sup&&names[r.sup]?" · "+names[r.sup]:"")}));}
function msgs(l){return (l||[]).sort((a,b)=>a.at<b.at?-1:1).map(m=>({from:m.from_role||m.from,text:m.text,at:m.at}));}
function myProd(r){return {id:r.key,key:r.key,a:r.a,n:r.n,b:r.b,p:r.p,q:r.s,cat:r.cat,fit:r.fit||[],oem:r.oem||[],fittext:r.fittext||"",status:r.status,sup:r.sup};}

const db={
  mode:"db",
  /* витрина */
  async catalogCars(){return rpc("catalog_cars");},
  async carItems(id){return shopItems(await api("products?select="+PCOLS+"&fit=cs."+enc("{"+id+"}")+"&limit=3000"));},
  async searchItems(q){return shopItems(await rpc("search_products",{q}));},
  async itemsByKeys(keys){if(!keys.length)return [];return shopItems(await api("products?select="+PCOLS+"&key=in.("+keys.map(k=>enc('"'+k+'"')).join(",")+")"));},
  async publicProducts(){return [];},
  async meta(){try{const r=await api("site_meta?select=k,v");const o={};(r||[]).forEach(x=>o[x.k]=x.v);return o;}catch(e){return {};}},
  /* покупатель */
  async createOrder(o){const r=await rpc("create_order",{o});return {id:r.id,token:r.token};},
  async getOrder(id,tk){const o=await rpc("get_order",{oid:+id,tk});if(!o)return null;o.messages=msgs(o.messages);return o;},
  async addMessage(id,tk,text){return rpc("add_message",{oid:+id,tk,msg:text});},
  async markPaid(){return false;},
  /* вход */
  async signIn(email,password){keep(await authCall("token?grant_type=password",{email,password}));return true;},
  async signUp(email,password,meta){const d=await authCall("signup",{email,password,data:meta||{}});if(d.access_token)keep(d);return {confirm:!d.access_token};},
  async resetPassword(email){await authCall("recover",{email});return true;},
  async signOut(){const tk=await authToken();if(tk){try{await fetch(DB.url+"/auth/v1/logout",{method:"POST",headers:{apikey:DB.key,Authorization:"Bearer "+tk}});}catch(e){}}setSess(null);},
  /* бэк-офис */
  async adminSession(){const tk=await authToken();if(!tk)return null;let ok=false;try{ok=await rpc("is_admin");}catch(e){}const s=sess();return {email:s&&s.user&&s.user.email,admin:!!ok};},
  async listOrders(){const l=await api("orders?select=*,messages(from_role,text,at)&order=id.desc&limit=500");for(const o of l)o.messages=msgs(o.messages);return l;},
  async updateOrder(id,patch){patch=Object.assign({},patch,{updated:new Date().toISOString()});await api("orders?id=eq."+(+id),{method:"PATCH",body:patch,headers:{Prefer:"return=minimal"}});return true;},
  async adminMessage(id,text){await api("messages",{method:"POST",body:{order_id:+id,from_role:"shop",text},headers:{Prefer:"return=minimal"}});await db.updateOrder(id,{unread:false});return true;},
  async listSuppliers(){return api("suppliers?select=*&order=id.desc");},
  async setSupplier(id,patch){await api("suppliers?id=eq."+(+id),{method:"PATCH",body:patch,headers:{Prefer:"return=minimal"}});return true;},
  async catalogStats(){return rpc("catalog_stats");},
  /* поставщики */
  async registerSupplier(d,password){return db.signUp(d.email,password,{role:"supplier",company:d.company,bin:d.bin,city:d.city,name:d.name,phone:d.phone});},
  async supplierSession(){const tk=await authToken();if(!tk)return null;const s=sess();const l=await api("suppliers?select=*&user_id=eq."+enc(s.user.id));return l[0]||{none:true,email:s.user.email};},
  async supplierLogin(email,password){return db.signIn(email,password);},
  async supplierLogout(){return db.signOut();},
  async myProducts(supId){return (await api("products?select=*&sup=eq."+(+supId)+"&order=updated.desc&limit=5000")).map(myProd);},
  async saveProduct(supId,d){const row={sup:+supId,updated:new Date().toISOString()};
    for(const [k,v] of [["a","a"],["n","n"],["b","b"],["p","p"],["q","s"],["cat","cat"],["fit","fit"],["oem","oem"],["fittext","fittext"],["status","status"]])if(d[k]!==undefined)row[v]=d[k];
    if(d.id){await api("products?key=eq."+enc(d.id)+"&sup=eq."+(+supId),{method:"PATCH",body:row,headers:{Prefer:"return=minimal"}});return Object.assign({id:d.id},d);}
    row.key="s"+supId+"-"+Date.now().toString(36);row.status=row.status||"active";
    await api("products",{method:"POST",body:row,headers:{Prefer:"return=minimal"}});return myProd(row);},
  async deleteProduct(supId,id){await api("products?key=eq."+enc(id)+"&sup=eq."+(+supId),{method:"DELETE",headers:{Prefer:"return=minimal"}});return true;},
  async supplierOrders(){return rpc("supplier_orders");},
  async oemLookup(oems){return rpc("oem_lookup",{oems});},
  onChange(fn){setInterval(()=>{if(document.visibilityState==="visible")fn();},20000);}
};

function pickMode(){const q=new URLSearchParams(location.search);
  if(q.get("local")==="1")return "local";if(q.get("db")==="1")return "db";
  const h=location.hostname||"";if(!h||/(^|\.)(claude\.ai|claudeusercontent\.com|anthropic\.com)$|^localhost$|^127\.0\.0\.1$/.test(h)||location.protocol==="file:")return "local";
  return "db";}
window.GarejStore=pickMode()==="db"?db:local;
window.GAREJ_STATUS=STATUS;
window.normOem=normOem;
})();
