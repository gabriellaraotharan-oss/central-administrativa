const crypto = require("crypto");

const T = {
  cadastro:    { t: "🪪 Cadastro de administrador", c: 0xffc94d, w: "main" },
  servico:     { t: "🛠️ Serviço prestado", c: 0xffc94d, w: "main" },
  advertencia: { t: "⚠️ Advertência de administrador", c: 0xff7a6e, w: "priv" },
  promocao:    { t: "📈 Promoção ou rebaixamento", c: 0x7be0a3, w: "priv" },
  escala:      { t: "🗓️ Escala de serviço", c: 0xffc94d, w: "main" },
  afastamento: { t: "🏖️ Afastamento ou férias", c: 0xffc94d, w: "main" },
  plantao:     { t: "📋 Relatório de plantão", c: 0xffc94d, w: "main" },
  reclamacao:  { t: "🚨 Reclamação contra administrador", c: 0xff7a6e, w: "priv" }
};

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function who(key) {
  if (!key) return null;
  const list = (process.env.ADMIN_KEYS || "").split(",").map(s => s.trim()).filter(Boolean);
  for (const item of list) {
    const i = item.indexOf(":");
    if (i < 1) continue;
    if (same(key, item.slice(i + 1))) return item.slice(0, i).slice(0, 40);
  }
  if (process.env.ADMIN_KEY && same(key, process.env.ADMIN_KEY)) return "Admin";
  return null;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const MAIN = process.env.DISCORD_WEBHOOK_URL;
  const PRIV = process.env.DISCORD_WEBHOOK_STAFF || MAIN;

  if (req.method === "GET") return res.status(200).json({ ok: true, webhook: !!MAIN });
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  try {
    const o = req.headers.origin;
    if (o && new URL(o).host !== req.headers.host) return res.status(403).json({ ok: false });
  } catch (e) { return res.status(403).json({ ok: false }); }

  const b = req.body || {};

  if (b.type === "auth") {
    const name = who(b.key);
    return name ? res.status(200).json({ ok: true, name }) : res.status(401).json({ ok: false });
  }

  const t = T[b.type];
  if (!t) return res.status(400).json({ ok: false });
  const name = who(req.headers["x-admin-key"]);
  if (!name) return res.status(401).json({ ok: false });

  const url = t.w === "priv" ? PRIV : MAIN;
  if (!url) return res.status(500).json({ ok: false });

  const img = typeof b.image === "string" ? b.image : "";
  const PRE = "data:image/jpeg;base64,";
  if (!img.startsWith(PRE) || img.length > 4000000) return res.status(400).json({ ok: false });
  const buf = Buffer.from(img.slice(PRE.length), "base64");
  if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return res.status(400).json({ ok: false });

  const fd = new FormData();
  fd.append("payload_json", JSON.stringify({
    allowed_mentions: { parse: [] },
    embeds: [{
      title: t.t, color: t.c,
      image: { url: "attachment://ficha.jpg" },
      footer: { text: "Enviado por " + name + " · Metropolitana RP" },
      timestamp: new Date().toISOString()
    }]
  }));
  fd.append("files[0]", new Blob([buf], { type: "image/jpeg" }), "ficha.jpg");
  const r = await fetch(url, { method: "POST", body: fd });
  return res.status(r.ok ? 200 : 502).json({ ok: r.ok });
};
