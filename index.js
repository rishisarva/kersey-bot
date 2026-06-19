// ============================================================
// Telegram Jersey Bot — Render free web service version
// Trigger a post by visiting:  https://YOUR-APP.onrender.com/run?key=YOUR_RUN_KEY
// Secrets come from environment variables (set them in Render).
// ============================================================

const http = require("http");

const CSV_URL =
  process.env.CSV_URL ||
  "https://visionsjersey.com/wp-content/uploads/telegram_stock.csv";

const BOT_TOKEN = process.env.BOT_TOKEN; // set in Render
const CHAT_ID = process.env.CHAT_ID;     // set in Render
const RUN_KEY = process.env.RUN_KEY || "changeme"; // protects the /run URL
const HOW_MANY = parseInt(process.env.HOW_MANY || "15", 10);

const PORT = process.env.PORT || 3000;

// =======================
// HELPERS
// =======================
function random(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
function log(msg) {
  console.log(msg);
}

// =======================
// CORE: download, pick, send
// =======================
async function runBot() {
  if (!BOT_TOKEN || !CHAT_ID) {
    return "ERROR: BOT_TOKEN or CHAT_ID env var not set.";
  }

  log("Downloading latest CSV...");
  let csv;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetch(CSV_URL, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          Accept: "*/*",
        },
      });
      if (response.ok) {
        csv = await response.text();
        log("CSV downloaded on attempt " + attempt);
        break;
      }
      log("CSV attempt " + attempt + " failed: " + response.status);
    } catch (err) {
      log("CSV attempt " + attempt + " error: " + err.message);
    }
    if (attempt < 5) await sleep(3000);
  }

  if (!csv || csv.length < 10) {
    return "CSV download failed after retries.";
  }

  const rows = csv.split("\n");
  log("Rows Found: " + rows.length);

  const products = [];
  const usedTitles = {};
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i].trim();
    if (!row) continue;
    const cols = row.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
    if (cols.length < 7) continue;
    const title = clean(cols[0]);
    const sizes = clean(cols[3]);
    const image = clean(cols[5]);
    const link = clean(cols[6]);
    if (!title || !image || !link) continue;
    if (usedTitles[title]) continue;
    usedTitles[title] = true;
    products.push({ title, sizes, image, link });
  }

  log("Valid Products: " + products.length);
  if (products.length < 1) return "No valid products found.";

  shuffle(products);
  const selected = products.slice(0, HOW_MANY);
  log("Selected " + selected.length + " jerseys");

  const ctas = [
    "🔥 Limited stock available",
    "⚡ Selling fast right now",
    "💥 Fan favourite jersey",
    "⚽ Matchday essential",
    "🔥 One of our top picks",
    "👀 Football fans are loving this",
    "🚨 Trending jersey right now",
    "🏆 Must-have for football fans",
    "⚡ Grab yours before it sells out",
  ];

  const captionStyles = [
    (p, cta, s) =>
      "👕 " + p.title + "\n\nAvailable Sizes:\n" + s + "\n\n" + cta + "\n\n👉 " + p.link,
    (p, cta, s) =>
      "🔥 Fan Favourite Jersey\n\n" + p.title + "\n\nSizes:\n" + s + "\n\n" + cta + "\n\nShop Now 👇\n" + p.link,
    (p, cta, s) =>
      "⚽ " + p.title + "\n\nAvailable Now:\n" + s + "\n\n" + cta + "\n\n🔗 " + p.link,
    (p, cta, s) =>
      "🏆 Football Collection\n\n👕 " + p.title + "\n\nSizes Available:\n" + s + "\n\n" + cta + "\n\n" + p.link,
  ];

  let sent = 0;
  for (const p of selected) {
    const cta = ctas[random(0, ctas.length - 1)];
    const sizeText = formatSizes(p.sizes);
    const style = captionStyles[random(0, captionStyles.length - 1)];
    const caption = style(p, cta, sizeText);
    log("Sending: " + p.title);
    const ok = await sendTelegram(p.image, caption);
    if (ok) sent++;
    await sleep(random(3000, 7000));
  }

  return "Done. Sent " + sent + " of " + selected.length + " jerseys.";
}

async function sendTelegram(image, caption) {
  try {
    const res = await fetch(
      "https://api.telegram.org/bot" + BOT_TOKEN + "/sendPhoto",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: CHAT_ID, photo: image, caption }),
      }
    );
    const data = await res.json();
    log(JSON.stringify(data));
    return data.ok === true;
  } catch (err) {
    log("Telegram Error: " + err.message);
    return false;
  }
}

function formatSizes(sizes) {
  if (!sizes) return "S • M • L • XL • XXL";
  return sizes.split("|").map((s) => s.trim().toUpperCase()).filter(Boolean).join(" • ");
}
function clean(str) {
  if (!str) return "";
  return str.replace(/^"/, "").replace(/"$/, "").replace(/""/g, '"').trim();
}
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

// =======================
// WEB SERVER
// =======================
let running = false;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("Jersey bot is alive. Trigger with /run?key=YOUR_RUN_KEY");
    return;
  }

  if (url.pathname === "/run") {
    if (url.searchParams.get("key") !== RUN_KEY) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden: wrong or missing key.");
      return;
    }
    if (running) {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("Already running, please wait.");
      return;
    }
    running = true;
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("Started posting jerseys! Check Telegram in ~1-2 minutes.");
    try {
      const result = await runBot();
      log("RESULT: " + result);
    } catch (e) {
      log("Run error: " + e.message);
    } finally {
      running = false;
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, () => log("Server listening on port " + PORT));
