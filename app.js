import { parseVideoLink, toParagraphs, toPlainText, formatTime, countWords, titleFromText } from "./lib.js";
import { requestTranscript, waitForJob, getCredits, getYouTubeTitle } from "./api.js";

const $ = (id) => document.getElementById(id);

// ---------- Memoria del telefono ----------
// Il prefisso serve perché gli altri siti sullo stesso github.io condividono questa memoria.
const store = {
  get(name, fallback = null) {
    try { return JSON.parse(localStorage.getItem(`steno:${name}`)) ?? fallback; } catch { return fallback; }
  },
  set(name, value) {
    try { localStorage.setItem(`steno:${name}`, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(name) { try { localStorage.removeItem(`steno:${name}`); } catch { /* memoria non disponibile */ } },
};

let history = store.get("history", []);
let controller = null;      // richiesta in corso
let afterKey = null;        // cosa fare appena la chiave è salvata

const entryId = (link) => `${link.platform === "instagram" ? "ig" : "yt"}-${link.id}`;
const findEntry = (id) => history.find((e) => e.id === id);

function saveEntry(entry) {
  history = [entry, ...history.filter((e) => e.id !== entry.id)];
  return store.set("history", history);
}

// ---------- Messaggi ----------
function showStatus(box, text, action) {
  box.replaceChildren();
  if (!text) return;
  const p = document.createElement("p");
  p.textContent = text;
  box.append(p);
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = action.label;
    button.addEventListener("click", action.run);
    box.append(button);
  }
}

// ---------- Pagina iniziale ----------
function updateGoButton() {
  $("go").textContent = $("link").value.trim() ? "Trascrivi" : "Incolla e trascrivi";
}

function renderHistory() {
  $("history").replaceChildren(...history.map((entry) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#${entry.id}`;
    const title = document.createElement("span");
    title.className = "item-title";
    title.textContent = entry.title;
    const meta = document.createElement("span");
    meta.className = "item-meta";
    const date = new Date(entry.at).toLocaleDateString("it-IT", { day: "numeric", month: "long" });
    meta.textContent = `${entry.link.label}, ${date}`;
    a.append(title, meta);
    li.append(a);
    return li;
  }));
  $("history-empty").hidden = history.length > 0;
}

$("link").addEventListener("input", () => { updateGoButton(); showStatus($("status"), ""); });

$("link-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (controller) return;
  const input = $("link");
  if (!input.value.trim()) {
    try { input.value = (await navigator.clipboard.readText()).trim(); } catch { /* permesso negato */ }
    updateGoButton();
    if (!input.value) {
      input.focus();
      showStatus($("status"), "Tieni premuto sul campo qui sopra e scegli «Incolla».");
      return;
    }
  }
  startFromText(input.value);
});

function startFromText(text) {
  const link = parseVideoLink(text);
  if (!link) {
    showStatus($("status"), "Non vedo un link a un video di YouTube o Instagram. Dall'app del video tocca Condividi, poi Copia link.");
    return;
  }
  $("link").value = link.url;
  updateGoButton();
  if (findEntry(entryId(link))) {
    finishInput();
    location.hash = entryId(link);
    return;
  }
  // Per i video normali si prova prima con i sottotitoli: l'audio di un video lungo può costare molti crediti.
  transcribe({ link, mode: link.platform === "youtube" ? "native" : "auto" });
}

function finishInput() {
  $("link").value = "";
  updateGoButton();
  showStatus($("status"), "");
}

function setWorking(on, text = "") {
  $("working").hidden = !on;
  $("working-text").textContent = text;
  $("go").disabled = on;
  $("link").readOnly = on;
}

async function transcribe({ link, mode, jobId }) {
  const key = store.get("key");
  if (!key) {
    afterKey = () => transcribe({ link, mode, jobId });
    openSettings();
    return;
  }
  controller = new AbortController();
  const { signal } = controller;
  const wakeLock = await keepScreenOn();
  showStatus($("status"), "");
  setWorking(true, mode === "native" ? "Leggo i sottotitoli…" : "Ascolto il video… può volerci un minuto o due. Tieni aperta l'app.");
  try {
    const titlePromise = link.platform === "instagram" ? null : getYouTubeTitle(link.url);
    let result = jobId ? { jobId } : await requestTranscript({ url: link.url, mode, key, signal });
    if (result.jobId) {
      store.set("pending", { link, mode, jobId: result.jobId });
      $("working-text").textContent = "Il video è lungo: ci vuole qualche minuto. Se chiudi l'app, riprendo quando la riapri.";
      result = await waitForJob({ jobId: result.jobId, key, signal });
    }
    const paragraphs = toParagraphs(result.content);
    store.remove("pending");
    if (!paragraphs.length) {
      showStatus($("status"), "In questo video non ci sono parole da trascrivere.");
      return;
    }
    const info = await titlePromise;
    const entry = {
      id: entryId(link), link, paragraphs, mode,
      title: info?.title || titleFromText(paragraphs),
      author: info?.author ?? null,
      lang: result.lang ?? null,
      langs: result.availableLangs ?? [],
      at: Date.now(),
    };
    const saved = saveEntry(entry);
    renderHistory();
    finishInput();
    location.hash = entry.id;
    if (!saved) {
      // La pagina di lettura si apre con l'evento hashchange: il messaggio va messo dopo.
      setTimeout(() => showStatus($("reader-status"), "La memoria è piena: copia il testo ora, non resterà salvato. Per fare spazio elimina qualche trascrizione."), 100);
    }
  } catch (error) {
    if (error.name === "AbortError") { store.remove("pending"); return; }
    if (!["network", "limit-exceeded", "unauthorized"].includes(error.code)) store.remove("pending");
    showError(error, { link, mode, jobId: store.get("pending")?.jobId });
  } finally {
    wakeLock?.release().catch(() => {});
    controller = null;
    setWorking(false);
  }
}

function showError(error, request) {
  const box = $("status");
  if (!error.code) console.error(error);
  if (error.code === "transcript-unavailable" && request.mode === "native") {
    showStatus(box, "Questo video non ha sottotitoli. Posso ricavare le parole dall'audio: costa 2 crediti per ogni minuto di video.", {
      label: "Trascrivi dall'audio", run: () => transcribe({ link: request.link, mode: "generate" }),
    });
  } else if (error.code === "unauthorized") {
    showStatus(box, error.message, { label: "Apri le impostazioni", run: () => { afterKey = () => transcribe(request); openSettings(); } });
  } else if (["network", "limit-exceeded", "upstream-error", "internal-error"].includes(error.code)) {
    showStatus(box, error.message, { label: "Riprova", run: () => transcribe(request) });
  } else {
    showStatus(box, error.code ? error.message : "Qualcosa è andato storto. Riprova.");
  }
}

async function keepScreenOn() {
  try { return await navigator.wakeLock.request("screen"); } catch { return null; }
}

$("cancel").addEventListener("click", () => controller?.abort());

// ---------- Lettura ----------
let openEntry = null;

function renderReader(entry) {
  openEntry = entry;
  $("reader-title").textContent = entry.title;
  $("reader-meta").textContent = [entry.author, entry.link.label, `${countWords(entry.paragraphs).toLocaleString("it-IT")} parole`].filter(Boolean).join(", ");
  $("reader-source").href = entry.link.url;
  showStatus($("reader-status"), "");

  const langs = [...new Set([entry.lang, ...entry.langs].filter(Boolean))];
  $("language-box").hidden = langs.length < 2;
  $("language").replaceChildren(...langs.map((code) => new Option(languageName(code), code, false, code === entry.lang)));

  const showTimes = store.get("times", false);
  $("times").checked = showTimes;
  $("transcript").classList.toggle("with-times", showTimes);
  $("transcript").lang = entry.lang ?? "";
  $("transcript").replaceChildren(...entry.paragraphs.map(({ t, text }) => {
    const row = document.createElement("p");
    const canJump = entry.link.platform !== "instagram";
    const time = document.createElement(canJump ? "a" : "span");
    time.className = "time";
    time.textContent = formatTime(t);
    if (canJump) {
      time.href = `https://www.youtube.com/watch?v=${entry.link.id}&t=${t}s`;
      time.target = "_blank";
      time.rel = "noopener";
      time.setAttribute("aria-label", `Apri il video al minuto ${formatTime(t)}`);
    }
    const words = document.createElement("span");
    words.textContent = text;
    row.append(time, words);
    return row;
  }));
  $("copy").textContent = "Copia il testo";
}

function languageName(code) {
  try {
    const name = new Intl.DisplayNames(["it"], { type: "language" }).of(code);
    return name[0].toUpperCase() + name.slice(1);
  } catch { return code; }
}

$("times").addEventListener("change", (event) => {
  store.set("times", event.target.checked);
  $("transcript").classList.toggle("with-times", event.target.checked);
});

$("language").addEventListener("change", async (event) => {
  const entry = openEntry;
  const lang = event.target.value;
  event.target.disabled = true;
  showStatus($("reader-status"), "Cambio lingua…");
  try {
    let result = await requestTranscript({ url: entry.link.url, mode: "native", lang, key: store.get("key") });
    if (result.jobId) result = await waitForJob({ jobId: result.jobId, key: store.get("key") });
    const paragraphs = toParagraphs(result.content);
    if (!paragraphs.length) throw new Error("Trascrizione vuota");
    const updated = { ...entry, paragraphs, lang: result.lang ?? lang };
    saveEntry(updated);
    renderHistory();
    if (openEntry === entry) renderReader(updated);
  } catch (error) {
    if (openEntry === entry) {
      event.target.value = entry.lang;
      showStatus($("reader-status"), error.code ? error.message : "Non sono riuscito a cambiare lingua. Riprova.");
    }
  } finally {
    event.target.disabled = false;
  }
});

const currentText = () => toPlainText(openEntry.paragraphs, $("times").checked);

$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(currentText());
    $("copy").textContent = "Copiato";
    setTimeout(() => { $("copy").textContent = "Copia il testo"; }, 2000);
  } catch {
    getSelection().selectAllChildren($("transcript"));
    showStatus($("reader-status"), "Il telefono ha bloccato la copia. Ho selezionato il testo: tieni premuto e scegli «Copia».");
  }
});

$("share").hidden = !navigator.share;
$("share").addEventListener("click", async () => {
  try {
    await navigator.share({ title: openEntry.title, text: `${openEntry.title}\n${openEntry.link.url}\n\n${currentText()}` });
  } catch (error) {
    if (error.name !== "AbortError") showStatus($("reader-status"), "Condivisione non riuscita. Usa «Copia il testo».");
  }
});

$("delete").addEventListener("click", () => {
  if (!confirm("Eliminare questa trascrizione dal telefono?")) return;
  history = history.filter((e) => e.id !== openEntry.id);
  store.set("history", history);
  renderHistory();
  location.hash = "";
});

// ---------- Navigazione: il tasto indietro del telefono funziona ----------
function route() {
  const entry = findEntry(decodeURIComponent(location.hash.slice(1)));
  $("home").hidden = Boolean(entry);
  $("reader").hidden = !entry;
  if (entry) {
    renderReader(entry);
    $("reader-title").focus({ preventScroll: true });
  } else {
    openEntry = null;
  }
  document.title = entry ? `${entry.title} | Steno` : "Steno";
  scrollTo(0, 0);
}
addEventListener("hashchange", route);

// ---------- Impostazioni ----------
async function openSettings() {
  $("key").value = store.get("key", "");
  $("key-status").textContent = "";
  $("settings").showModal();
  if (!store.get("key")) return;
  $("key-status").textContent = "Controllo i crediti…";
  try {
    const { left, max } = await getCredits(store.get("key"));
    $("key-status").textContent = `Ti restano ${left.toLocaleString("it-IT")} crediti su ${max.toLocaleString("it-IT")}.`;
  } catch (error) {
    $("key-status").textContent = error.message;
  }
}

$("open-settings").addEventListener("click", () => { afterKey = null; openSettings(); });
$("close-settings").addEventListener("click", () => $("settings").close());
$("settings").addEventListener("close", () => { afterKey = null; });

$("key-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const key = $("key").value.trim();
  if (!key) { $("key-status").textContent = "Incolla prima la chiave."; $("key").focus(); return; }
  $("save-key").disabled = true;
  $("key-status").textContent = "Controllo la chiave…";
  try {
    await getCredits(key);
    if (!store.set("key", key)) throw new Error("Il telefono non permette di salvare la chiave. Esci dalla navigazione privata.");
    const next = afterKey;
    $("settings").close();
    if (next) next();
  } catch (error) {
    $("key-status").textContent = error.message;
  } finally {
    $("save-key").disabled = false;
  }
});

// ---------- Avvio ----------
renderHistory();
route();

const shared = new URLSearchParams(location.search);
const sharedText = ["url", "text", "title"].map((name) => shared.get(name)).filter(Boolean).join(" ");
const pending = store.get("pending");
if (sharedText) {
  // Link arrivato da "Condividi" su Android. Si pulisce l'indirizzo per non ripartire a ogni ricarica.
  window.history.replaceState(null, "", location.pathname);
  $("link").value = sharedText;
  route();
  startFromText(sharedText);
} else if (pending) {
  $("link").value = pending.link.url;
  updateGoButton();
  transcribe(pending);
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
