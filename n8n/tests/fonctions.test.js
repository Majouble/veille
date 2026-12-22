const fs=require('fs');
const { fonction } = require('./bac.js');
const T=fonction([],fs.readFileSync('../code/outils.js','utf8')+fs.readFileSync('../code/lecture.js','utf8')+fs.readFileSync('../code/extraction.js','utf8')+';return {lireFlux,lirePlan,lirePage,extrairePage,robotsAutorise,proximite,normaliserLien,texteBrut,lireDate,jourParis}')();
const {lireFlux,lirePlan,lirePage,extrairePage,robotsAutorise,proximite,normaliserLien,jourParis}=T;
let ok=0,ko=0; const eq=(a,b,m)=>{const s=JSON.stringify(a)===JSON.stringify(b); s?ok++:ko++; if(!s) console.log('ÉCHEC',m,'\n  obtenu',JSON.stringify(a),'\n  attendu',JSON.stringify(b));};
const rss=`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Site</title><link>https://www.exemple.fr</link><atom:link href="https://www.exemple.fr/feed" rel="self"/>
<item><title><![CDATA[Crues : les écoles de la Somme fermées]]></title><link>https://www.exemple.fr/actu/crues?xtor=RSS-1</link><guid isPermaLink="false">art-123</guid><pubDate>Tue, 15 Dec 2026 08:30:00 +0100</pubDate><description>&lt;p&gt;Les &lt;b&gt;écoles&lt;/b&gt; ferment &amp;amp; rouvrent.&lt;/p&gt;</description><content:encoded><![CDATA[<p>Texte complet <a href="#">lien</a></p>]]></content:encoded></item>
<item><title>Deuxième &#233;l&eacute;ment</title><link>/actu/deux</link><pubDate>Mon, 01 Jan 2035 00:00:00 GMT</pubDate></item>
</channel></rss>`;
const f=lireFlux(rss,'https://www.exemple.fr/feed');
eq(f.length,2,'2 items'); eq(f[0].titre,'Crues : les écoles de la Somme fermées','titre CDATA'); eq(f[0].lien,'https://www.exemple.fr/actu/crues?xtor=RSS-1','lien'); eq(f[0].guid,'art-123','guid');
eq(f[0].date,Math.floor(Date.parse('2026-12-15T07:30:00Z')/1000),'date'); eq(f[0].extrait,'Les écoles ferment & rouvrent.','extrait décodé'); eq(f[0].contenu,'Texte complet lien','contenu');
eq(f[1].titre,'Deuxième élément','entités'); eq(f[1].lien,'https://www.exemple.fr/actu/deux','lien relatif'); eq(f[1].date,null,'date future');
const atom=`<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Note &amp; analyse</title><link rel="self" href="https://ex.org/api/1"/><link rel="alternate" type="text/html" href="https://ex.org/notes/1"/><id>urn:uuid:1</id><updated>2026-12-10T10:00:00Z</updated><summary>Résumé</summary></entry></feed>`;
const a=lireFlux(atom,'https://ex.org/atom.xml'); eq([a[0].titre,a[0].lien,a[0].guid,a[0].extrait],['Note & analyse','https://ex.org/notes/1','urn:uuid:1','Résumé'],'atom');
const plan=`<urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>https://ex.org/a/1</loc><lastmod>2026-12-14</lastmod><news:news><news:title>Titre news</news:title></news:news></url><url><loc>https://ex.org/a/2</loc></url></urlset>`;
const p=lirePlan(plan,'https://ex.org/sitemap.xml'); eq(p.estIndex,false,'urlset'); eq(p.entrees.map(e=>[e.lien,e.titre]),[['https://ex.org/a/1','Titre news'],['https://ex.org/a/2','']],'plan');
const idx=lirePlan(`<sitemapindex><sitemap><loc>https://ex.org/s1.xml</loc><lastmod>2026-11-01</lastmod></sitemap><sitemap><loc>https://ex.org/s2.xml</loc><lastmod>2026-12-01</lastmod></sitemap></sitemapindex>`,'https://ex.org/');
eq(idx.estIndex,true,'index'); eq(idx.entrees.length,2,'index entrees');
const page=`<html><body><nav><a href="/actualites/">Toutes les actualités du ministère</a></nav><ul><li><a href="/actualites/2026/12/plan-grand-froid">Plan grand froid : consignes pour les établissements</a></li><li><a href="https://www.ex.org/actualites/2026/12/exercice">Exercice de sûreté &amp; consignes</a></li><li><a href="https://autre.fr/actualites/2026/x">Lien externe avec un long titre ici</a></li><li><a href="/actualites/2026/12/plan-grand-froid#haut">Plan grand froid : consignes pour les établissements</a></li></ul></body></html>`;
const l=lirePage(page,'https://ex.org/actualites/','/actualites/2026/'); eq(l.map(x=>x.lien),['https://ex.org/actualites/2026/12/plan-grand-froid','https://www.ex.org/actualites/2026/12/exercice'],'page web motif');
eq(l[1].titre,'Exercice de sûreté & consignes','titre lien');
const art=`<html><head><title>Titre HTML | Site</title><meta content="Titre OG" property="og:title"><meta property="article:published_time" content="2026-12-12T09:00:00+01:00"><link rel="canonical" href="/actu/vrai-lien"></head><body><header>Menu</header><nav>Navigation</nav><main><article><h1>Titre</h1><p>Premier paragraphe ${'texte '.repeat(60)}</p><p>Second paragraphe.</p><div class="share">Partager</div></article></main><footer>Pied</footer></body></html>`;
const e=extrairePage(art,'https://ex.org/actu/x?utm_source=a',500);
eq(e.titre,'Titre OG','titre og'); eq(e.date,Math.floor(Date.parse('2026-12-12T08:00:00Z')/1000),'date og'); eq(e.canonique,'https://ex.org/actu/vrai-lien','canonique');
eq(e.texte.startsWith('Titre\nPremier paragraphe texte'),true,'texte article'); eq(/Menu|Navigation|Pied|Partager/.test(e.texte),false,'sans menus'); eq(e.payant,false,'non payant');
const ld=`<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"X"},{"@type":["NewsArticle"],"headline":"Titre LD","datePublished":"2026-12-11T10:00:00Z","articleBody":"${'Corps complet. '.repeat(50)}"}]}</script></head><body><p>court</p></body></html>`;
const e2=extrairePage(ld,'https://ex.org/a',500); eq([e2.titre,e2.date],['Titre LD',Math.floor(Date.parse('2026-12-11T10:00:00Z')/1000)],'json-ld'); eq(e2.texte.length>500,true,'corps ld');
const pay=`<html><body><article><p>Début de l'article.</p><p>Cet article est réservé aux abonnés.</p></article></body></html>`;
eq(extrairePage(pay,'https://ex.org/p',500).payant,true,'payant');
const robots=`User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /prive/\nAllow: /prive/public/\nDisallow: /*.pdf$\n`;
eq([robotsAutorise(robots,'/actu/a','feed-reader/1.0'),robotsAutorise(robots,'/prive/x','feed-reader/1.0'),robotsAutorise(robots,'/prive/public/x','feed-reader/1.0'),robotsAutorise(robots,'/doc/r.pdf','feed-reader/1.0'),robotsAutorise(robots,'/doc/r.pdf?x=1','feed-reader/1.0'),robotsAutorise('','/x','feed-reader')],[true,false,true,false,true,true],'robots');
eq(robotsAutorise('User-agent: *\nDisallow:\n','/x','feed-reader'),true,'disallow vide');
eq(proximite('Rapport annuel 2025','Rapport annuel 2026'),0.94,'proximité');
eq(normaliserLien('https://www.Exemple.fr/actualites/article-123?UTM_Source=lettre',["utm_","xtor","at_","fbclid","gclid"]),'https://exemple.fr/actualites/article-123','normalisation');
eq(jourParis(Math.floor(Date.parse('2026-12-15T23:30:00Z')/1000)),Date.UTC(2026,11,16)/1000,'jour Paris');
console.log(ok,'réussis,',ko,'échecs');
