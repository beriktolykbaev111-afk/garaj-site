/* Контролёр каталога Garaj.kz: самопроверка по PRAVILA.md перед каждой выкладкой.
   Запуск: открыть живой сайт, выполнить этот файл в консоли страницы (await kontrol()).
   Проходит по всем кузовам и двигателям, рисует каждую подгруппу настоящей функцией сайта
   и считает нарушения. Возвращает сводку по правилам и примеры. */
async function kontrol(opts){
  const {S,CAR_BY_ID,ITEMS}=window.__G();
  opts=opts||{};const lim=opts.cars||1e9;
  const R={screens:0,cards:0,dupNoDiff:0,priceNoUnit:0,posMissing:0,badPlural:0,sameText:0,engNoCode:0,noPhotoNoStub:0,blindEngine:0,ex:{dupNoDiff:[],posMissing:[],badPlural:[]}};
  const push=(k,v)=>{if(R.ex[k]&&R.ex[k].length<15)R.ex[k].push(v);};
  const cars=Object.values(CAR_BY_ID).filter(c=>c.n>0).slice(0,lim);
  const keepS=JSON.stringify({car:S.car,cat:S.cat,sub:S.sub,q:S.q,shown:S.shown,view:S.view});
  for(const c of cars){
    {const pr=lazy("car:"+c.id,()=>GarejStore.carItems(c.id));if(pr){await pr;pr.done=true;}}
    const engs=(c.engs&&c.engs.length)?c.engs.map(e=>e.c):[""];
    for(const e of engs){
      S.car={id:c.id,brand:c.brand,model:c.model,gen:c.gen,years:c.a+"–"+c.b,eng:e};S.q="";S.view="parts";S.shown=100000;S.allItems=false;
      const all=results();const subsBy={};for(const it of all){(subsBy[catOf(it)]=subsBy[catOf(it)]||new Set()).add(subOf(it));}
      for(const cat in subsBy)for(const sub of subsBy[cat]){
        S.cat=cat;S.sub=sub;renderParts();R.screens++;
        const arts=[...document.querySelectorAll("#parts-list article.item")];R.cards+=arts.length;
        const seen={};
        for(const a of arts){
          const h=a.querySelector("h3").textContent.trim();const hasDiff=!!a.querySelector(".diff")&&!/Поставщик пишет одинаково/.test(a.querySelector(".diff").textContent);if(a.querySelector(".diff")&&/Поставщик пишет одинаково/.test(a.querySelector(".diff").textContent))R.sameText++;const fl=a.querySelector(".fit");if(fl&&/Для двигателя|двигателю/.test(fl.textContent)&&!/\(/.test(fl.textContent))R.engNoCode++;
          (seen[h]=seen[h]||[]).push(hasDiff);
          if(a.querySelector(".price")&&!a.querySelector(".pimg"))R.noPhotoNoStub++;
          if(/(^|[^0-9])(1|[2-4]) брендов|(^|[^1])1 бренда|(^|[^1])[2-4] бренд(?![а-я])/.test(a.textContent)){R.badPlural++;push("badPlural",h);}
        }
        for(const h in seen)if(seen[h].length>1&&seen[h].some(x=>!x)){R.dupNoDiff++;R.byCat=R.byCat||{};R.byCat[cat]=(R.byCat[cat]||0)+1;push("dupNoDiff",c.id+" "+e+" · "+h);}
      }
    }
  }
  /* положение: у деталей, где оно бывает, а в названии нет */
  const POSN=/амортиз|наконечник|стойка стабил|сайлентблок|шаров|опора двиг|подушк|рычаг|ступиц|шрус|привод|колодк/i;
  for(const it of ITEMS){if(POSN.test(it.n||"")&&!/сальник|натяжител|подшипник/i.test(it.n||"")&&!it.pos&&!/(передн|задн|лев|прав|верхн|нижн|наруж|внутрен)/i.test(it.n||"")){R.posMissing++;push("posMissing",it.a+" "+it.n);}
    if(price(it)&&!it.unit)R.priceNoUnit++;}
  const k=JSON.parse(keepS);Object.assign(S,k);
  return R;
}
