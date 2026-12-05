// A közös főoldal indexelhető marad; a belső hash-nézetek külön noindexet kapnak.
(function () {
  const robots = document.querySelector('meta[name="robots"]');
  if (!robots) return;
  const publicRobots = robots.content;
  const privateRoutes = new Set(['#admin', '#auth', '#feltoltes', '#profil', '#profilom', '#uzenetek']);
  const snapshots=typeof document.querySelectorAll==='function'?[...document.querySelectorAll('meta[name=description],meta[property="og:title"],meta[property="og:description"],meta[property="og:url"],meta[name="twitter:title"],meta[name="twitter:description"],link[rel=canonical],link[rel=alternate]')].map(node=>({node,attr:node.tagName==='LINK'?'href':'content',value:node.getAttribute(node.tagName==='LINK'?'href':'content')})):[];
  const originalTitle=document.title;
  function update() {
    const hash = window.location.hash.split('?')[0].toLowerCase();
    robots.content = privateRoutes.has(hash) ? 'noindex,nofollow' : publicRobots;
    if(snapshots.length){
      const lang=document.documentElement?.lang==='en'?'en':'hu',about=hash==='#rolunk'?window.SP360_ABOUT?.seo[lang]:null;
      document.title=about?about.title:originalTitle;
      for(const saved of snapshots){let value=saved.value;const node=saved.node,key=node.getAttribute('name')||node.getAttribute('property');
        if(about){if(node.tagName==='LINK'){value='https://szakipiac-2025.hu'+(node.rel==='canonical'?about.path:node.hreflang==='en'?'/En/about.html':'/rolunk.html')}else value=key?.includes('title')?about.title:key==='og:url'?'https://szakipiac-2025.hu'+about.path:about.description;}
        node.setAttribute(saved.attr,value);
      }
    }
    const links = document.getElementById('seo-service-links');
    if (links) links.hidden = !!hash && hash !== '#home';
  }
  update();
  window.addEventListener('hashchange', update);
})();
