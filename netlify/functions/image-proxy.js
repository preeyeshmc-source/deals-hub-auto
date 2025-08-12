
// netlify/functions/image-proxy.js
const fetch = global.fetch;

exports.handler = async (event) => {
  try {
    const raw = (event.queryStringParameters && event.queryStringParameters.url) || "";
    if (!raw) return { statusCode: 400, body: "Missing url" };

    const url = decodeURIComponent(raw);
    const u = new URL(url);
    // Pick sensible referer for CDNs
    let referer = "https://www.amazon.in/";
    if (u.hostname.includes("flipkart") || u.hostname.includes("rukminim2")) referer = "https://www.flipkart.com/";

    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "Referer": referer
      }
    });

    if (!res.ok) {
      return { statusCode: res.status, body: `fetch failed: ${res.status}` };
    }

    const ab = await res.arrayBuffer();
    const contentType = res.headers.get("content-type") || "image/jpeg";

    return {
      statusCode: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*"
      },
      body: Buffer.from(ab).toString("base64"),
      isBase64Encoded: true
    };
  } catch (e) {
    return { statusCode: 500, body: "proxy error: " + e.message };
  }
};
