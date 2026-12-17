// Dialogo con Supadata (trascrizioni) e con YouTube (solo il titolo del video).

const BASE = "https://api.supadata.ai/v1";

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const MESSAGES = {
  "unauthorized": "La chiave non è valida. Controllala nelle impostazioni.",
  "limit-exceeded": "Troppe richieste insieme. Aspetta qualche secondo e riprova.",
  "no-credits": "Hai finito i crediti di questo mese.",
  "upgrade-required": "Il tuo piano Supadata non permette questa richiesta.",
  "payment-failed": "Il pagamento del piano Supadata non è andato a buon fine.",
  "forbidden": "Il video è privato o riservato a chi ha fatto l'accesso, quindi non si può trascrivere.",
  "not-found": "Video non trovato: potrebbe essere privato o cancellato. Controlla il link.",
  "invalid-request": "Questo link non viene accettato. Copialo di nuovo dal video.",
  "transcript-unavailable": "Questo video non ha sottotitoli.",
  "upstream-error": "YouTube o Instagram non hanno risposto. Riprova tra un minuto.",
  "internal-error": "Il servizio di trascrizione ha avuto un problema. Riprova tra un minuto.",
  "network": "Connessione assente o interrotta. Controlla la rete e riprova.",
  "expired": "La trascrizione in sospeso è scaduta. Avviala di nuovo.",
};

function fail(code) {
  return new ApiError(code, MESSAGES[code] ?? MESSAGES["internal-error"]);
}

async function call(path, key, signal) {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, { headers: { "x-api-key": key }, signal, cache: "no-store" });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw fail("network");
  }
  const body = await response.json().catch(() => ({}));
  // 206 vuol dire "nessun sottotitolo": per il browser sarebbe una risposta riuscita.
  if (response.status === 206) throw fail("transcript-unavailable");
  if (!response.ok) {
    if (response.status === 429) throw fail(body.upgradeUrl ? "no-credits" : "limit-exceeded");
    const byStatus = { 400: "invalid-request", 401: "unauthorized", 402: "upgrade-required", 403: "forbidden", 404: "not-found", 502: "upstream-error" };
    throw fail(MESSAGES[body.error] ? body.error : byStatus[response.status] ?? "internal-error");
  }
  return { status: response.status, body };
}

/** Restituisce { content, lang, availableLangs } oppure { jobId } se il video è lungo. */
export async function requestTranscript({ url, mode, lang, key, signal }) {
  const query = new URLSearchParams({ url, mode });
  if (lang) query.set("lang", lang);
  const { body } = await call(`/transcript?${query}`, key, signal);
  return body;
}

export async function waitForJob({ jobId, key, signal }) {
  let networkErrors = 0;
  for (;;) {
    let body;
    try {
      ({ body } = await call(`/transcript/${encodeURIComponent(jobId)}`, key, signal));
      networkErrors = 0;
    } catch (error) {
      if (error.code === "not-found") throw fail("expired");
      const temporary = ["network", "limit-exceeded", "upstream-error", "internal-error"].includes(error.code);
      if (!temporary || ++networkErrors > 5) throw error;
      body = {};
    }
    if (body.status === "completed") return body.result ?? body;
    if (body.status === "failed") throw fail(body.error?.error ?? body.error);
    await pause(2500, signal);
  }
}

export async function getCredits(key, signal) {
  const { body } = await call("/me", key, signal);
  return { left: Math.max(0, body.maxCredits - body.usedCredits), max: body.maxCredits };
}

/** Il titolo è un di più: se YouTube non risponde si va avanti senza. */
export async function getYouTubeTitle(url) {
  try {
    const response = await fetch(`https://www.youtube.com/oembed?${new URLSearchParams({ format: "json", url })}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const { title, author_name: author } = await response.json();
    return { title, author };
  } catch {
    return null;
  }
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException("Annullato", "AbortError")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}
