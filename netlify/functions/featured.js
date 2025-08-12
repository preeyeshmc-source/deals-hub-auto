// netlify/functions/featured.js
// Returns fresh deals from Flipkart Offers API and (optionally) Amazon PA-API.
// Requires env vars: FLIPKART_AFFILIATE_ID, FLIPKART_AFFILIATE_TOKEN
const fetch = global.fetch;

const AFFIDS = {
  flipkart: process.env.FLIPKART_AFFILIATE_ID || "preeyeshm",
  amazonTag: process.env.AMAZON_PARTNER_TAG || "dealshubstore-21",
};

function n(v){ const x = Number(String(v).replace(/[^\d.]/g,'')); return isNaN(x)?null:x; }
function score(item){ const d=item.discountPct||0, p=item.price||999999; return d*10 - p/10000; }

async function getFlipkart() {
  const id = process.env.FLIPKART_AFFILIATE_ID;
  const token = process.env.FLIPKART_AFFILIATE_TOKEN;
  if (!id || !token) return [];
  const url = "https://affiliate-api.flipkart.net/affiliate/offers/v1/all/json";
  const res = await fetch(url, { headers: { "Fk-Affiliate-Id": id, "Fk-Affiliate-Token": token } });
  if (!res.ok) throw new Error("flipkart api " + res.status);
  const data = await res.json();
  const list = (data.allOffersList || []).slice(0, 200);
  return list.map(o => {
    const title = o.title || o.productTitle || "";
    const img = (o.imageUrls && (o.imageUrls["400x400"] || o.imageUrls["200x200"])) || o.imageUrl;
    const price = n(o.offerPrice || o.offerPriceValue || o.offerPriceString);
    const mrp = n(o.mrp || o.mrpValue || o.mrpString);
    const discPct = (mrp && price) ? Math.round(((mrp - price) / mrp) * 100) : (o.discountPercentage || 0);
    const base = (o.url || o.productUrl || "").split("?")[0];
    const url = base ? (base + (base.includes("?") ? "&" : "?") + `affid=${AFFIDS.flipkart}`) : "";
    return { store:"flipkart", title, url, img, price, mrp, discountPct:discPct, badge: discPct?`${discPct}% OFF`:"Deal" };
  }).filter(x=>x.title && x.url && x.img);
}

// Minimal PA-API is optional; skip if no keys
const crypto = require("crypto");
function signPAAPI(host, region, path, payload) {
  const access = process.env.AMAZON_ACCESS_KEY;
  const secret = process.env.AMAZON_SECRET_KEY;
  if (!access || !secret) return null;
  const service = "ProductAdvertisingAPI";
  const now = new Date();
  const amzdate = now.toISOString().replace(/[:-]|\.\d{3}/g,"")+"Z";
  const datestamp = amzdate.substring(0,8);
  const canonical_uri = path;
  const canonical_querystring = "";
  const contentType = "application/json; charset=utf-8";
  const headers = `content-type:${contentType}\nhost:${host}\nx-amz-date:${amzdate}\n`;
  const signed_headers = "content-type;host;x-amz-date";
  const payloadHash = crypto.createHash("sha256").update(payload).digest("hex");
  const canonical_request = ["POST", canonical_uri, canonical_querystring, headers, signed_headers, payloadHash].join("\n");
  const algorithm = "AWS4-HMAC-SHA256";
  const credential_scope = `${datestamp}/${region}/${service}/aws4_request`;
  const string_to_sign = [algorithm, amzdate, credential_scope, crypto.createHash("sha256").update(canonical_request).digest("hex")].join("\n");
  function hmac(key,str){return crypto.createHmac("sha256",key).update(str).digest();}
  const kDate=hmac("AWS4"+secret,datestamp);
  const kRegion=hmac(kDate,region);
  const kService=hmac(kRegion,service);
  const kSigning=hmac(kService,"aws4_request");
  const signature=crypto.createHmac("sha256",kSigning).update(string_to_sign).digest("hex");
  const auth=`${algorithm} Credential=${access}/${credential_scope}, SignedHeaders=${signed_headers}, Signature=${signature}`;
  return { amzdate, auth, contentType };
}
async function getAmazon(){
  const access = process.env.AMAZON_ACCESS_KEY, secret = process.env.AMAZON_SECRET_KEY;
  if (!access || !secret) return [];
  const tag = process.env.AMAZON_PARTNER_TAG || AFFIDS.amazonTag;
  const region = (process.env.AMAZON_REGION || "IN").toLowerCase();
  const host = `webservices.amazon.${region === "in" ? "in" : "com"}`;
  const path = "/paapi5/searchitems";
  const payload = JSON.stringify({
    PartnerTag: tag, PartnerType:"Associates",
    Marketplace: region==="in" ? "www.amazon.in" : "www.amazon.com",
    Keywords: "best sellers electronics",
    ItemCount: 20,
    Resources: ["Images.Primary.Large","ItemInfo.Title","Offers.Listings.Price","Offers.Listings.SavingBasis"]
  });
  const sig = signPAAPI(host, region, path, payload); if (!sig) return [];
  const res = await fetch(`https://${host}${path}`, { method:"POST", headers: {
    "content-type": sig.contentType, "x-amz-date": sig.amzdate, "Authorization": sig.auth, "host": host }, body: payload });
  if (!res.ok) return [];
  const data = await res.json();
  const items = (data.SearchResult && data.SearchResult.Items) || [];
  return items.map(it=>{
    const title = it.ItemInfo?.Title?.DisplayValue || "";
    const img = it.Images?.Primary?.Large?.URL;
    const offer = it.Offers?.Listings?.[0]?.Price;
    const price = n(offer?.Amount);
    const mrp = n(it.Offers?.Listings?.[0]?.SavingBasis?.Amount);
    const url = (it.DetailPageURL || "") + (it.DetailPageURL?.includes("?")?"&":"?") + `tag=${AFFIDS.amazonTag}`;
    const discPct = (mrp && price) ? Math.round(((mrp - price)/mrp)*100) : 0;
    return { store:"amazon", title, url, img, price, mrp, discountPct:discPct, badge: discPct?`${discPct}% OFF`:"Deal" };
  }).filter(x=>x.title && x.url && x.img);
}

exports.handler = async () => {
  try {
    const [flip, amaz] = await Promise.all([getFlipkart().catch(()=>[]), getAmazon().catch(()=>[])]);
    const merged = [...flip, ...amaz].filter(i=>i.img).sort((a,b)=>score(b)-score(a)).slice(0,20);
    return { statusCode: 200, headers: { "content-type": "application/json", "cache-control":"public, max-age=900" }, body: JSON.stringify(merged) };
  } catch (e) {
    return { statusCode: 500, body: e.message };
  }
};
