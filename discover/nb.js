'use strict';

(() => {
  const select = document.querySelector('select');
  const catalog = JSON.parse(document.querySelector('#labels').textContent);
  const has = key => Object.prototype.hasOwnProperty.call(catalog, key);
  const aliases = {iw:'he',in:'id',ji:'yi',no:'nb',tl:'fil',cmn:'zh',jw:'jv'};
  function choose(locales) {
    for (const raw of locales) {
      if (!raw || typeof raw !== 'string') continue;
      if (has(raw)) return raw;
      const parts = raw.replaceAll('_','-').toLowerCase().split(/-[a-z0-9]-/)[0].split('-');
      const base = parts.shift();
      const code = Object.prototype.hasOwnProperty.call(aliases,base) ? aliases[base] : base;
      const region = parts.find(p => p.length===2 || /^\d{3}$/.test(p));
      const script = parts.find(p=>p.length===4);
      const scripts = {pa:'guru',uz:'latn',sd:'arab',az:'latn',mn:'cyrl',ku:'latn',ha:'latn',ug:'arab',kk:'cyrl',tg:'cyrl'};
      if (script && scripts[code] && script !== scripts[code]) continue;
      if (!script && ['pa-pk','sd-in','az-ir','mn-cn','uz-af'].includes([code,region].join('-'))) continue;
      if (code==='sr' && script && !['cyrl','latn'].includes(script)) continue;
      let tag = code;
      if (code==='zh' || code==='yue') {
        tag = (script==='hant' || (script!=='hans' && (code==='yue' || ['tw','hk','mo'].includes(region)))) ? 'zh-Hant' : 'zh-Hans';
      } else if (code==='pt') tag = (!region || region==='br') ? 'pt-BR' : 'pt-PT';
      else if (code==='fr' && region==='ca') tag='fr-CA';
      else if (code==='es' && region && !['es','gq'].includes(region)) tag='es-MX';
      else if (code==='sr' && (script==='latn' || (!script && region==='me'))) tag='sr-Latn';
      if (has(tag)) return tag;
      if (has(code)) return code;
    }
    return 'en';
  }
  const requested = new URLSearchParams(location.search).get('lang');
  const locale = choose([requested, ...(navigator.languages || [navigator.language])]);
  const data = catalog[locale];
  const rtl = /^(ar|fa|he|ur|ps|sd|yi|ug)$/.test(locale);
  document.documentElement.lang=locale;
  document.documentElement.dir=rtl?'rtl':'ltr';
  const page=document.body.dataset.page;
  document.title=page==='home'?'NBrowser':data[page]+' · NBrowser';
  for(const node of document.querySelectorAll('[data-text]')) node.textContent=data[node.dataset.text];
  for(const icon of document.querySelectorAll('.arrow')) icon.textContent=rtl?'←':'→';
  for(const a of document.querySelectorAll('a[data-lang]')) {
    const target=new URL(a.href);
    target.searchParams.set('lang', locale);
    a.href=target.href;
  }
  for(const [code,labels] of Object.entries(catalog)) {
    const option = new Option(labels.name,code,false,code===locale);
    option.lang=code;
    option.dir='auto';
    select.add(option);
  }
  select.setAttribute('aria-label',data.language);
  select.addEventListener('change',()=>{
    const url=new URL(location.href);
    url.searchParams.set('lang',select.value);
    url.hash='';
    location.assign(url.href);
  });
  select.closest('label').hidden=false;
  const articles = document.querySelectorAll('article[lang]');
  if (articles.length) {
    const showArticle=()=>{
      const lang=['#ko','#en'].includes(location.hash)?location.hash.slice(1):(locale==='ko'?'ko':'en');
      for(const item of articles) item.hidden=item.lang!==lang;
      for(const link of document.querySelectorAll('.choice a')) link.setAttribute('aria-current',String(link.hash==='#'+lang));
    };
    showArticle();
    window.addEventListener('hashchange',showArticle);
    for(const link of document.querySelectorAll('.choice a')) link.addEventListener('click',e=>{
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      history.pushState(null,'',link.hash);
      showArticle();
      document.getElementById(link.hash.slice(1)).focus();
    });
    window.addEventListener('popstate',showArticle);
  }
})();
