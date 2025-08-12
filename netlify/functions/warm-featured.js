// netlify/functions/warm-featured.js
exports.config = { schedule: "@hourly" };
exports.handler = async () => {
  try {
    await fetch(process.env.URL + "/.netlify/functions/featured?warm=1");
    return { statusCode: 200, body: "warmed" };
  } catch (e) {
    return { statusCode: 200, body: "skip" };
  }
};
