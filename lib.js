// Funzioni pure: niente pagina, niente rete. Provate in test/lib.test.js.

const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const IG_HOSTS = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);
const YT_ID = /^[\w-]{11}$/;

/** Trova il primo link YouTube o Instagram in un testo qualsiasi e lo ripulisce. */
export function parseVideoLink(text) {
  const words = String(text ?? "").split(/[\s<>"']+/);
  for (const word of words) {
    const raw = word.replace(/[),.;!?\]]+$/, "");
    if (!/^(https?:\/\/)?([\w-]+\.)*(youtube\.com|youtube-nocookie\.com|youtu\.be|instagram\.com)\//i.test(raw)) continue;
    let url;
    try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { continue; }
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split("/").filter(Boolean);

    if (host === "youtu.be" || host === "www.youtu.be") {
      if (YT_ID.test(parts[0] ?? "")) return youtube(parts[0], false);
    } else if (YT_HOSTS.has(host)) {
      if (parts[0] === "watch" && YT_ID.test(url.searchParams.get("v") ?? "")) return youtube(url.searchParams.get("v"), false);
      if (["shorts", "live", "embed", "v"].includes(parts[0]) && YT_ID.test(parts[1] ?? "")) return youtube(parts[1], parts[0] === "shorts");
    } else if (IG_HOSTS.has(host)) {
      // Link "condividi" senza ID: lo passiamo com'è.
      if (parts[0] === "share" && parts.length > 1) {
        return { platform: "instagram", label: "Instagram", id: parts.at(-1), url: `https://www.instagram.com${url.pathname}` };
      }
      // /reel/ID, /reels/ID, /p/ID, /tv/ID, /nomeutente/reel/ID
      const i = parts.findIndex((p) => ["reel", "reels", "p", "tv"].includes(p));
      const id = parts[i + 1];
      if (i >= 0 && i <= 1 && /^[\w-]{5,}$/.test(id ?? "")) {
        const kind = parts[i] === "p" || parts[i] === "tv" ? parts[i] : "reel";
        return { platform: "instagram", label: "Instagram", id, url: `https://www.instagram.com/${kind}/${id}/` };
      }
    }
  }
  return null;
}

function youtube(id, short) {
  return {
    platform: short ? "short" : "youtube",
    label: short ? "YouTube Short" : "YouTube",
    id,
    url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
  };
}

const NOISE = /[[(](musica|music|música|musique|musik|applausi|applause|risate|laughter)[\])]|[♪♫]/gi;
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

export function cleanText(text) {
  return String(text ?? "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTITIES[e])
    .replace(NOISE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Unisce i pezzetti dei sottotitoli in paragrafi leggibili: [{ t: secondi, text }]. */
export function toParagraphs(content) {
  const chunks = Array.isArray(content) ? content : [{ text: content, offset: 0, duration: 0 }];
  const out = [];
  let current = null;
  let lastEnd = 0;
  for (const chunk of chunks) {
    const text = cleanText(chunk.text);
    if (!text) continue;
    const start = Number(chunk.offset) || 0;
    const sentenceDone = current && /[.!?…]["»”]?$/.test(current.text);
    const pause = current && start - lastEnd > 2500;
    if (!current || pause || (sentenceDone && current.text.length >= 180) || current.text.length >= 420) {
      current = { t: Math.floor(start / 1000), text };
      out.push(current);
    } else {
      current.text += ` ${text}`;
    }
    lastEnd = start + (Number(chunk.duration) || 0);
  }
  return out;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function toPlainText(paragraphs, withTimes = false) {
  return paragraphs.map((p) => (withTimes ? `${formatTime(p.t)}  ${p.text}` : p.text)).join("\n\n");
}

export function countWords(paragraphs) {
  return paragraphs.reduce((n, p) => n + p.text.split(/\s+/).filter(Boolean).length, 0);
}

export function titleFromText(paragraphs) {
  const text = paragraphs[0]?.text ?? "";
  if (text.length <= 64) return text;
  return `${text.slice(0, 64).replace(/\s+\S*$/, "")}…`;
}
