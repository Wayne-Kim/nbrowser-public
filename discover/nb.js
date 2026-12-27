'use strict';

(() => {
  const select = document.querySelector('select');
  const catalog = JSON.parse(document.querySelector('#labels').textContent);
  function choose(preferences) {
    const aliases = {in:'id', tl:'fil', tgl:'fil', cmn:'zh', arb:'ar', pes:'fa', swh:'sw', pnb:'pa-Arab', lah:'pa-Arab'};
    const scripts = {
      ar:'arab', arz:'arab', fa:'arab', ur:'arab', 'pa-Arab':'arab',
      bn:'beng', hi:'deva', mr:'deva', ta:'taml', te:'telu', ru:'cyrl',
      ha:'latn', pcm:'latn', fil:'latn',
    };
    for (const raw of preferences) {
      if (!raw || typeof raw !== 'string') continue;
      const [first, ...parts] = raw.trim().toLowerCase().replaceAll('_','-').split(/-[a-z0-9]-/)[0].split('-');
      let code = Object.hasOwn(aliases, first) ? aliases[first] : first;
      const script = parts.find(p => /^[a-z]{4}$/.test(p));
      const region = parts.find(p => p.length === 2 || /^[0-9]{3}$/.test(p));
      if (script && scripts[code] && scripts[code] !== script) continue;
      if (code === 'pa') {
        if (script !== 'arab' && (script || region !== 'pk')) continue;
        code = 'pa-Arab';
      } else if (['zh','yue','wuu'].includes(code)) {
        if (script && !['hans','hant'].includes(script)) continue;
        if (code === 'zh' || (code === 'yue' && script === 'hans') || (code === 'wuu' && script === 'hant')) {
          const traditional = script === 'hant' || (!script && ['tw','hk','mo'].includes(region));
          code = traditional ? 'zh-Hant' : 'zh-Hans';
        }
      }
      if (code === 'pt') code = !region || region === 'br' ? 'pt-BR' : 'pt-PT';
      if (code === 'fr' && region === 'ca') code = 'fr-CA';
      if (code === 'es' && region && !['es','gq'].includes(region)) code = 'es-MX';
      if (Object.hasOwn(catalog, code)) return code;
    }
    return 'en';
  }
  const requested = new URLSearchParams(location.search).get('lang');
  const locale = choose([requested, ...(navigator.languages || [navigator.language])]);
  const data = catalog[locale];
  const rtl = /^(ar|arz|fa|pa-Arab|ur)$/.test(locale);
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
  function addSupportArticle(answer) {
    const article=document.createElement('article');
    article.id=article.lang=locale;
    article.dir=document.documentElement.dir;
    article.tabIndex=-1;

    function path(parent, parts) {
      parts.forEach((label,i)=>{
        if (i) {
          const arrow=document.createElement('span');
          arrow.setAttribute('aria-hidden','true');
          arrow.textContent=rtl?'←':'→';
          // Leave a word boundary when assistive technology skips the arrow.
          parent.append(' ',arrow,' ');
        }
        const name=document.createElement('bdi');
        name.textContent=label;
        parent.append(name);
      });
    }
    function heading(...parts) {
      const h=document.createElement('h3');
      path(h,parts);
      article.append(h);
    }
    function paragraph(...lines) {
      for (const line of lines) {
        const p=document.createElement('p');
        p.textContent=line;
        article.append(p);
      }
    }
    const title=document.createElement('h2');
    title.textContent='NBrowser · '+data.support;
    article.append(title);

    heading(data.more,data.language);
    paragraph(answer.language);
    heading(data.more,data.tutorial);
    paragraph(answer.practice);
    heading('Android 5.2',data.more,data.testFeatures);
    paragraph(data.testAccess+' '+answer.test);
    const banner=document.createElement('p');
    path(banner,[data.removeAds,data.adToggle]);
    article.append(banner);
    heading(data.more,data.products,data.restore);
    paragraph(answer.purchases,answer.adsScope,data.restoreHint);
    heading(data.filters,data.image,data.blurPeople);
    paragraph(data.peopleDevice,...data.faceRegistration.split(/\n+/),answer.faceWarning);
    const faces=document.createElement('p');
    path(faces,[data.blurPeople,answer.deleteEveryone]);
    article.append(faces);
    heading('Solo Way · '+data.support);
    paragraph(answer.contact);
    article.append(document.querySelector('#en .mail').parentElement.cloneNode(true));
    document.getElementById('ko').before(article);

    const link=document.createElement('a');
    link.href='#'+locale;
    link.lang=locale;
    link.dir='auto';
    link.textContent=data.name;
    document.querySelector('.choice').prepend(link);
  }

  const answers=document.getElementById('answers');
  if (page==='support' && answers && !['ko','en'].includes(locale)) {
    const answer=JSON.parse(answers.textContent)[locale];
    if (answer) addSupportArticle(answer);
  }
  const articles = document.querySelectorAll('article[lang]');
  const available=new Set(Array.from(articles,article=>article.lang));
  if (articles.length) {
    const showArticle=()=>{
      const hash=location.hash.slice(1);
      const lang=available.has(hash)?hash:(available.has(locale)?locale:'en');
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
