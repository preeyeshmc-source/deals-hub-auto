// --- Core config helpers ---
function swRegister() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js");
  }
}
function installPrompt() {
  let deferredPrompt;
  const btn = document.getElementById("installBtn");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btn.hidden = false;
  });
  btn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    btn.hidden = true;
  });
}

// ---- OneSignal Push (optional) ----
function initPushIfConfigured(){
  const appId = (window.APP_CONFIG && window.APP_CONFIG.onesignalAppId) || "";
  if (!appId) return; // skip if not configured
  window.OneSignal = window.OneSignal || [];
  OneSignal.push(function() {
    OneSignal.init({ appId, notifyButton: { enable: false } });
  });
}
function askPushPermission(){
  const appId = (window.APP_CONFIG && window.APP_CONFIG.onesignalAppId) || "";
  if (!appId) { alert("Push not configured yet. Add your OneSignal App ID in index.html."); return; }
  window.OneSignal = window.OneSignal || [];
  OneSignal.push(function() {
    OneSignal.isPushNotificationsEnabled().then(enabled => {
      if (!enabled) OneSignal.showNativePrompt();
      else alert("Notifications already enabled 👍");
    });
  });
}
(function injectOneSignalSDK(){
  const s = document.createElement('script');
  s.src = "https://cdn.onesignal.com/sdks/OneSignalSDK.js";
  s.async = true;
  s.onload = initPushIfConfigured;
  document.head.appendChild(s);
})();

// --- Search / results / filters ---
const CATEGORIES = ["wireless earbuds","smartwatch","power bank","mobile under 10000","mixer grinder","ceiling fan","school bag","luggage trolley","gaming laptop","router","air fryer","trimmer","sneakers","saree","baby diapers"];
const sortMapAmazon = {"price-asc":"price-asc-rank","price-desc":"price-desc-rank","new":"date-desc-rank"};
const sortMapFlipkart = {"price-asc":"price_asc","price-desc":"price_desc","new":"recency_desc","discount":"discount"};

function buildAmazonURL(q, dealsOnly, primeOnly, sort) {
  const params = new URLSearchParams();
  params.set("k", q);
  if (dealsOnly) params.append("rh", "p_n_deal_type:26921224031");
  if (primeOnly) params.append("rh", "p_85:10440599031");
  if (sort && sortMapAmazon[sort]) params.set("s", sortMapAmazon[sort]);
  params.set("tag", window.APP_CONFIG.amazonTag || "");
  return `https://www.amazon.in/s?${params.toString()}`;
}
function buildFlipkartURL(q, dealsOnly, assuredOnly, sort) {
  const params = new URLSearchParams();
  params.set("q", q);
  if (sort && sortMapFlipkart[sort]) params.set("sort", sortMapFlipkart[sort]);
  let base = `https://www.flipkart.com/search?${params.toString()}`;
  const aff = window.APP_CONFIG.flipkartId || "";
  if (aff) base += `&affid=${encodeURIComponent(aff)}`;
  if (dealsOnly) base += "&p%5B%5D=facets.deal_type%255B%255D%3DOn%2BOffer";
  if (assuredOnly) base += "&p%5B%5D=facets.fulfilled_by%255B%255D%3DFlipkart%2BAssured";
  return base;
}
function renderChips() {
  const chips = document.getElementById("chips");
  chips.innerHTML = CATEGORIES.map(c => `<span class="chip" data-q="${c}">${c}</span>`).join("");
}
function renderResults(q) {
  const dealsOnly = document.getElementById("dealsOnly").checked;
  const primeOnly = document.getElementById("primeOnly").checked;
  const sort = document.getElementById("sort").value;
  const intents = [q, `${q} under 1000`, `${q} best`, `${q} latest`].filter(Boolean);
  const grid = document.getElementById("results");
  grid.innerHTML = intents.map(title => {
    const aUrl = buildAmazonURL(title, dealsOnly, primeOnly, sort);
    const fUrl = buildFlipkartURL(title, dealsOnly, primeOnly, sort);
    return `<div class="cardlet">
      <h3>${title}</h3>
      <div class="shoplinks">
        <a class="linkbtn" href="${aUrl}" target="_blank" data-store="amazon" data-title="${title}">Amazon</a>
        <a class="linkbtn" href="${fUrl}" target="_blank" data-store="flipkart" data-title="${title}">Flipkart</a>
      </div>
    </div>`;
  }).join("");
  grid.querySelectorAll("a.linkbtn").forEach(a => {
    a.addEventListener("click", () => {
      const item = { title: a.dataset.title, store: a.dataset.store, url: a.href, ts: Date.now() };
      const hist = JSON.parse(localStorage.getItem("hist") || "[]");
      hist.unshift(item); localStorage.setItem("hist", JSON.stringify(hist.slice(0, 20))); renderHistory();
    });
  });
}
function renderHistory() {
  const hist = JSON.parse(localStorage.getItem("hist") || "[]");
  const ul = document.getElementById("history");
  ul.innerHTML = hist.map(h => `<li><a href="${h.url}" target="_blank">[${h.store}] ${h.title}</a> — <small>${new Date(h.ts).toLocaleString()}</small></li>`).join("");
}
function initTabs() {
  document.querySelectorAll(".tab[data-store]").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab[data-store]").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      const q = document.getElementById("q").value.trim() || "wireless earbuds";
      renderResults(q);
    });
  });
}
function initChips() {
  document.getElementById("chips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip"); if (!chip) return;
    const q = chip.dataset.q; document.getElementById("q").value = q; renderResults(q);
  });
}
function initSearch() {
  const go = () => { const q = document.getElementById("q").value.trim() || "wireless earbuds"; renderResults(q); };
  document.getElementById("searchBtn").addEventListener("click", go);
  document.getElementById("q").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
}
document.getElementById("clearHistory").addEventListener("click", (e) => { e.preventDefault(); localStorage.removeItem("hist"); renderHistory(); });

// --- Image proxy helper (Netlify Functions) ---
function imgProxy(url){
  try{
    if(!url) return 'icon-512.png';
    const noProto = url.replace(/^https?:\/\//i, '');
    return 'https://images.weserv.nl/?url=' + encodeURIComponent(noProto) + '&q=85';
  }catch(e){ return 'icon-512.png'; }
}catch(e){ return 'icon-512.png'; }
}catch(e){ return 'icon-512.png'; }
}catch(e){ return 'icon-512.png'; }
}
// --- Featured Deals (from JSON) ---

async function fetchFeatured() {
  const target = document.getElementById('featured');
  target.innerHTML = '<div class="cardlet">Loading latest deals…</div>';
  try {
    const res = await fetch('/.netlify/functions/featured?ts=' + Date.now());
    if (!res.ok) throw new Error('featured function failed');
    const list = await res.json();
    renderFeatured(list);
  } catch (e) {
    // Fallback to local file if function not available
    try{
      const res = await fetch('featured-deals.json?_=' + Date.now());
      const list = await res.json();
      renderFeatured(list);
    }catch(err){
      target.innerHTML = '<div class="cardlet">No deals available right now.</div>';
    }
  }
}

// --- Top Deals (rotates daily) ---
const TOP_DEALS = {
  smartwatches: [
    {title:"Best Smartwatches – Deals", img:"https://m.media-amazon.com/images/I/61q-l8iq5-L._SX679_.jpg", amazon:"smartwatch deals", flipkart:"smartwatch deals", off:40},
    {title:"AMOLED Smartwatches", img:"https://m.media-amazon.com/images/I/61p1cfrcCPL._SX679_.jpg", amazon:"amoled smartwatch", flipkart:"amoled smartwatch", off:35},
    {title:"Calling Smartwatches", img:"https://m.media-amazon.com/images/I/61xgkWfq7CL._SX679_.jpg", amazon:"bluetooth calling smartwatch", flipkart:"calling smartwatch", off:30}
  ],
  earbuds: [
    {title:"Earbuds under ₹1000", img:"https://m.media-amazon.com/images/I/61nZrHceSuL._SX679_.jpg", amazon:"wireless earbuds under 1000", flipkart:"earbuds under 1000", off:55},
    {title:"ANC Earbuds – Budget", img:"https://m.media-amazon.com/images/I/61l6NBkJ5mL._SX679_.jpg", amazon:"ANC earbuds under 3000", flipkart:"ANC earbuds under 3000", off:45},
    {title:"Gaming Earbuds Low Latency", img:"https://m.media-amazon.com/images/I/61-4w1QqUuL._SX679_.jpg", amazon:"gaming earbuds low latency", flipkart:"gaming earbuds", off:40}
  ],
  laptops: [
    {title:"Gaming Laptops – Deals Today", img:"https://m.media-amazon.com/images/I/81HkO8XqJvL._SX679_.jpg", amazon:"gaming laptop deals", flipkart:"gaming laptop deals", off:25},
    {title:"i5 12th Gen Laptops", img:"https://m.media-amazon.com/images/I/71wMYF39XHL._SX679_.jpg", amazon:"i5 12th gen laptop", flipkart:"i5 12th gen laptop", off:20},
    {title:"Student Laptops under 40k", img:"https://m.media-amazon.com/images/I/61pBiYUhRNL._SX679_.jpg", amazon:"laptop under 40000", flipkart:"laptop under 40000", off:22}
  ],
  mobiles_under_10k: [
    {title:"Mobiles under ₹10,000 – Top", img:"https://m.media-amazon.com/images/I/81LR0Yr-mRL._SX679_.jpg", amazon:"mobile under 10000", flipkart:"mobile under 10000", off:18},
    {title:"Best Camera Phones < ₹10k", img:"https://m.media-amazon.com/images/I/71d1ytcCntL._SX679_.jpg", amazon:"best camera phone under 10000", flipkart:"best camera phone under 10000", off:20},
    {title:"Big Battery Phones < ₹10k", img:"https://m.media-amazon.com/images/I/61G9+Jj3aML._SX679_.jpg", amazon:"6000mah phone under 10000", flipkart:"6000mah phone under 10000", off:15}
  ],
  home_kitchen: [
    {title:"Mixer Grinder 750W – Value", img:"https://m.media-amazon.com/images/I/61o7Qf7oQCL._SX679_.jpg", amazon:"750w mixer grinder deals", flipkart:"mixer grinder 750w", off:35},
    {title:"Air Fryers – Best Offers", img:"https://m.media-amazon.com/images/I/61Qzayq7V+L._SX679_.jpg", amazon:"air fryer deals", flipkart:"air fryer deals", off:30},
    {title:"Vacuum Cleaner – Budget", img:"https://m.media-amazon.com/images/I/71Av2G9eJwL._SX679_.jpg", amazon:"vacuum cleaner under 5000", flipkart:"vacuum cleaner under 5000", off:28}
  ]
};
function rotIndex(len){ const d=new Date(); return (d.getFullYear()*372+(d.getMonth()+1)*31+d.getDate())%len; }
function buildAmazonSearch(q){ const p=new URLSearchParams(); p.set('k',q); p.set('tag',window.APP_CONFIG.amazonTag||''); return `https://www.amazon.in/s?${p.toString()}`; }
function buildFlipkartSearch(q){ const p=new URLSearchParams(); p.set('q',q); let url=`https://www.flipkart.com/search?${p.toString()}`; const aff=window.APP_CONFIG.flipkartId||''; if(aff) url+=`&affid=${encodeURIComponent(aff)}`; return url; }
function renderTopDeals(cat='smartwatches'){
  const arr = TOP_DEALS[cat] || []; const start = rotIndex(arr.length);
  const view = [...arr.slice(start), ...arr.slice(0,start)];
  const grid = document.getElementById('topGrid');
  grid.innerHTML = view.map(item => {
    const aUrl = buildAmazonSearch(item.amazon);
    const fUrl = buildFlipkartSearch(item.flipkart);
    const wa = `https://wa.me/?text=${encodeURIComponent(item.title + ' — ' + aUrl)}`;
    const tg = `https://t.me/share/url?url=${encodeURIComponent(aUrl)}&text=${encodeURIComponent(item.title)}`;
    return `<div class="cardlet">
      <img loading="lazy" loading="lazy" src="${imgProxy(item.img)}" alt="${item.title}" style="width:100%;border-radius:10px;aspect-ratio:4/3;object-fit:cover" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='icon-512.png';this.style.objectFit='contain'" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='icon-512.png';this.style.objectFit='contain'" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='icon-512.png';this.style.objectFit='contain'">
      <h3>${item.title}</h3>
      <div class="meta"><span class="badge">${item.off}% OFF</span><span></span></div>
      <div class="shoplinks">
        <a class="linkbtn" href="${aUrl}" target="_blank" data-store="amazon" data-title="${item.title}">Amazon</a>
        <a class="linkbtn" href="${fUrl}" target="_blank" data-store="flipkart" data-title="${item.title}">Flipkart</a>
      </div>
      <div class="share">
        <a class="sharebtn" href="${wa}" target="_blank">Share WhatsApp</a>
        <a class="sharebtn" href="${tg}" target="_blank">Share Telegram</a>
      </div>
    </div>`;
  }).join("");
  grid.querySelectorAll("a.linkbtn").forEach(a => {
    a.addEventListener("click", () => {
      const item = { title: a.dataset.title, store: a.dataset.store, url: a.href, ts: Date.now() };
      const hist = JSON.parse(localStorage.getItem("hist") || "[]");
      hist.unshift(item); localStorage.setItem("hist", JSON.stringify(hist.slice(0, 20))); renderHistory();
    });
  });
}
function initTopDealsTabs(){
  const container = document.getElementById('topdeals');
  if (!container) return;
  container.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      container.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active'); renderTopDeals(tab.dataset.cat);
    });
  });
  renderTopDeals('smartwatches');
}

// Init
renderChips(); initChips(); initSearch(); initTabs(); renderResults("wireless earbuds"); renderHistory(); swRegister(); installPrompt(); fetchFeatured(); initTopDealsTabs();

// --- UTM helper ---
function withUTM(url, campaign='today_topdeals'){
  try{
    const u = new URL(url);
    const params = u.searchParams;
    if (!params.has('utm_source')) params.set('utm_source','dealshub');
    if (!params.has('utm_medium')) params.set('utm_medium','app');
    if (!params.has('utm_campaign')) params.set('utm_campaign',campaign);
    u.search = params.toString();
    return u.toString();
  }catch(e){ return url; }
}
// Patch link builders to include UTM
const _buildAmazonURL = buildAmazonURL;
buildAmazonURL = function(q,d,p,s){ return withUTM(_buildAmazonURL(q,d,p,s)); };
const _buildFlipkartURL = buildFlipkartURL;
buildFlipkartURL = function(q,d,p,s){ return withUTM(_buildFlipkartURL(q,d,p,s)); };
const _buildAmazonSearch = buildAmazonSearch;
buildAmazonSearch = function(q){ return withUTM(_buildAmazonSearch(q)); };
const _buildFlipkartSearch = buildFlipkartSearch;
buildFlipkartSearch = function(q){ return withUTM(_buildFlipkartSearch(q)); };

// --- Local analytics store ---
function logClick(title, store, url){
  const hist = JSON.parse(localStorage.getItem("hist") || "[]");
  hist.unshift({ title, store, url, ts: Date.now() });
  localStorage.setItem("hist", JSON.stringify(hist.slice(0, 200)));

  const stats = JSON.parse(localStorage.getItem("stats") || "{}");
  const key = `[${store}] ${title}`;
  stats[key] = (stats[key] || 0) + 1;
  localStorage.setItem("stats", JSON.stringify(stats));

  window.__track && window.__track('deal_click', {deal_title:title, store, campaign:'today_topdeals'});
}

// Hook all existing click bindings to use logClick
function bindClickTracking(scope=document){
  scope.querySelectorAll("a.linkbtn").forEach(a => {
    a.addEventListener("click", () => logClick(a.dataset.title || a.textContent.trim(), a.dataset.store || 'unknown', a.href), { once:false });
  });
}

// Re-bind after featured and top deals render
const _fetchFeatured = fetchFeatured;
fetchFeatured = async function(){ await _fetchFeatured(); bindClickTracking(document.getElementById('featured')); };
const _renderTopDeals = renderTopDeals;
renderTopDeals = function(cat){ _renderTopDeals(cat); bindClickTracking(document.getElementById('topdeals')); };

// Initial bind for search cards after rendered
const _renderResults = renderResults;
renderResults = function(q){ _renderResults(q); bindClickTracking(document.getElementById('results')); };

// --- Analytics Panel ---
function renderAnalyticsPanel(){
  if (!location.search.includes('admin')) return; // only show in ?admin mode
  const panel = document.getElementById('analyticsPanel');
  panel.style.display = '';
  const stats = JSON.parse(localStorage.getItem("stats") || "{}");
  const rows = Object.entries(stats).sort((a,b)=>b[1]-a[1]).slice(0,50);
  const grid = document.getElementById('statsTable');
  grid.innerHTML = rows.map(([k,v]) => `<div class="cardlet"><div class="row"><span>${k}</span><span>${v} clicks</span></div></div>`).join("");
  document.getElementById('resetStats').onclick = ()=>{ localStorage.removeItem('stats'); renderAnalyticsPanel(); };
  document.getElementById('exportCSV').onclick = ()=>{
    const csv = 'title,count\n' + rows.map(([k,v])=>`${JSON.stringify(k)},${v}`).join('\n');
    const blob = new Blob([csv], {type:'text/csv'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'deal-clicks.csv'; a.click();
  };
}

// --- Share Pack generator (top 5 featured) ---
async function initSharePack(){
  try{
    const res = await fetch('featured-deals.json?_=' + Date.now());
    const list = (await res.json()).slice(0,5);
    const lines = list.map(item => `• ${item.title} – ${(item.amazon||item.flipkart||'').slice(0,200)}`);
    const msg = encodeURIComponent(`🔥 Today’s handpicked deals:\n` + lines.join('\n'));
    // Add a floating button only in ?admin mode for creators
    if (location.search.includes('admin')){
      const btn = document.createElement('button');
      btn.textContent = 'Copy Share Pack';
      btn.className = 'btn';
      btn.style.position='fixed'; btn.style.left='16px'; btn.style.bottom='16px'; btn.style.zIndex='9';
      btn.onclick = async ()=>{
        await navigator.clipboard.writeText(decodeURIComponent(msg));
        alert('Copied 5-deal share pack. Paste into WhatsApp/Telegram groups.');
      };
      document.body.appendChild(btn);
    }
  }catch(e){}
}

// Call panel and share pack on load
window.addEventListener('load', ()=>{ renderAnalyticsPanel(); initSharePack(); });

