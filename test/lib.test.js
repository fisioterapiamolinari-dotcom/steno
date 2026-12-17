import test from "node:test";
import assert from "node:assert/strict";
import { parseVideoLink, toParagraphs, toPlainText, formatTime, cleanText, titleFromText } from "../lib.js";

test("riconosce i link di YouTube", () => {
  for (const link of [
    "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    "https://youtu.be/jNQXAC9IVRw?si=AbCdEf",
    "https://m.youtube.com/watch?app=desktop&v=jNQXAC9IVRw&t=3s",
    "youtube.com/watch?v=jNQXAC9IVRw",
    "Guarda questo! https://youtu.be/jNQXAC9IVRw.",
  ]) {
    const found = parseVideoLink(link);
    assert.equal(found?.platform, "youtube", link);
    assert.equal(found.url, "https://www.youtube.com/watch?v=jNQXAC9IVRw");
  }
});

test("riconosce gli Short", () => {
  const found = parseVideoLink("https://youtube.com/shorts/jNQXAC9IVRw?feature=share");
  assert.equal(found.platform, "short");
  assert.equal(found.url, "https://www.youtube.com/shorts/jNQXAC9IVRw");
});

test("riconosce i link di Instagram", () => {
  assert.equal(parseVideoLink("https://www.instagram.com/reel/C1234567890/?igsh=abc==").url, "https://www.instagram.com/reel/C1234567890/");
  assert.equal(parseVideoLink("https://www.instagram.com/reels/C1234567890/").url, "https://www.instagram.com/reel/C1234567890/");
  assert.equal(parseVideoLink("https://www.instagram.com/p/C1234567890/").url, "https://www.instagram.com/p/C1234567890/");
  assert.equal(parseVideoLink("https://www.instagram.com/fisioexpert/reel/C1234567890/").url, "https://www.instagram.com/reel/C1234567890/");
  assert.equal(parseVideoLink("https://www.instagram.com/share/reel/BAxyz_123").url, "https://www.instagram.com/share/reel/BAxyz_123");
});

test("rifiuta tutto il resto", () => {
  for (const text of ["", null, "ciao", "https://www.youtube.com/@canale", "https://www.instagram.com/fisioexpert/", "https://vimeo.com/123", "https://evil.com/youtube.com/watch?v=jNQXAC9IVRw", "https://fakeyoutube.com/watch?v=jNQXAC9IVRw"]) {
    assert.equal(parseVideoLink(text), null, String(text));
  }
});

test("unisce i pezzetti in paragrafi", () => {
  const p = toParagraphs([
    { text: "Ciao a tutti", offset: 0, duration: 1500 },
    { text: "[Musica]", offset: 1500, duration: 500 },
    { text: "oggi parliamo&#39;", offset: 2000, duration: 1000 },
    { text: "dopo una pausa", offset: 9000, duration: 1000 },
  ]);
  assert.deepEqual(p, [{ t: 0, text: "Ciao a tutti oggi parliamo'" }, { t: 9, text: "dopo una pausa" }]);
  assert.equal(toPlainText(p, true), "0:00  Ciao a tutti oggi parliamo'\n\n0:09  dopo una pausa");
});

test("spezza anche i testi senza punteggiatura e non perde parole", () => {
  const chunks = Array.from({ length: 400 }, (_, i) => ({ text: `parola${i}`, offset: i * 300, duration: 300 }));
  const p = toParagraphs(chunks);
  assert.ok(p.length > 5);
  assert.equal(p.map((x) => x.text).join(" "), chunks.map((c) => c.text).join(" "));
});

test("accetta testo semplice, vuoto o assente", () => {
  assert.deepEqual(toParagraphs("Solo testo"), [{ t: 0, text: "Solo testo" }]);
  assert.deepEqual(toParagraphs([]), []);
  assert.deepEqual(toParagraphs(undefined), []);
});

test("tempi, pulizia e titolo", () => {
  assert.equal(formatTime(65), "1:05");
  assert.equal(formatTime(3725), "1:02:05");
  assert.equal(cleanText("♪ ciao  [Applausi] &amp; via"), "ciao & via");
  assert.ok(titleFromText([{ text: "parola ".repeat(30) }]).length <= 65);
});
