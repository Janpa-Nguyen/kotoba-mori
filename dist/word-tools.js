/* Pronounce and write each lexical item without changing any card or progress. */
const kmWordTools = (() => {
  "use strict";
  const ja = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const hasKanaOnly = /^[\p{Script=Hiragana}\p{Script=Katakana}\p{M}ー・\s]+$/u;
  const normal = value => typeof value === "string" ? value.normalize("NFC").trim() : "";
  function isWord(card) {
    return card && card.deck !== "grammar-basic" && !card.prompt &&
      ja.test(normal(card.jp)) && !/[。！？!?]/u.test(normal(card.jp));
  }
  // Display-only fallback for the two unchanged legacy stock cards: no progress writes.
  function stockExample(card) {
    if (card?.deck !== "n5" || normal(card.example) || typeof starterDecks === "undefined") return "";
    const match=/^n5-(28|29)$/.exec(card.id);
    const row=match && starterDecks.find(deck=>deck.id==="n5")?.entries[Number(match[1])];
    return row && row[0]===card.jp && row[1]===card.reading && row[2]===card.vi ? normal(row[3]) : "";
  }
  function example(card) {
    // Starters store a Japanese sentence followed by — and its Vietnamese translation.
    const raw = normal(card?.example) || stockExample(card);
    const head = raw.split(/[—–\r\n]|\s-\s/,1)[0].trim();
    return ja.test(head) && !/^\p{Script=Latin}/u.test(head) ? head : "";
  }
  function controls(card, withExample = true, hasSeparateExample = false) {
    const word = isWord(card);
    const sentence = withExample && example(card);
    if (!word && !sentence) return "";
    const key = escapeText(card.id);
    const legacyLine=withExample && !hasSeparateExample ? stockExample(card) : "";
    const term=normal(card.jp), display=escapeText(term), reading=normal(card.reading)||term;
    const clip=word?wordRecording(term,reading):null;
    const choice=window.KM_AUDIO?.resolveVoice(window.KM_AUDIO.wordKey(term,reading),clip);
    const source=choice?.anchor?'<a class="km-word-credit" href="n4-audio-credits.html#'+choice.anchor+'" target="_blank" rel="noopener">'+escapeText(choice.label)+'</a>':clip&&/^[a-f0-9]{64}$/.test(clip.sha256)?'<a class="km-word-credit" href="n4-audio-credits.html#n5-'+clip.sha256.slice(0,12)+'" target="_blank" rel="noopener">Nguồn bản thu</a>':'';
    return (legacyLine ? '<p class="example">'+escapeText(legacyLine)+'</p>' : '')+'<div class="km-word-tools" data-km-word-card="'+key+'">'+
      (word ? '<button type="button" class="quiet" data-km-word-play="word" aria-pressed="false" aria-label="Nghe từ '+display+'">Nghe từ</button>'+
        '<button type="button" class="quiet" data-km-word-write aria-haspopup="dialog" aria-label="Cách viết '+display+'">Cách viết</button>' : '')+
      (sentence ? '<button type="button" class="quiet" data-km-word-play="example" aria-pressed="false" aria-label="Nghe câu ví dụ">Nghe câu</button>' : '')+
      '<button type="button" class="quiet" data-km-audio-stop hidden>Dừng âm thanh</button>'+source+
      '<p class="km-word-audio-status" role="status" aria-live="polite" aria-atomic="true"></p></div>';
  }
  function wordRecording(term,reading) {
    const index=window.KM_WORD_AUDIO, key=term+'|'+reading;
    const clip=index&&Object.hasOwn(index,key)?index[key]:null;
    return clip&&normal(clip.text)===term&&normal(clip.reading)===reading?clip:null;
  }
  function playCard(card, kind, source) {
    if (!card || !window.KM_AUDIO) return;
    const term = normal(card.jp);
    const reading = normal(card.reading) || term;
    const group = source?.closest("[data-km-word-card]");
    const inline = group?.querySelector(".km-word-audio-status");
    const status = inline || document.getElementById("notice");
    if (!inline && status) status.hidden = false;
    if (kind === "example") {
      const sentence = example(card);
      if (!sentence) return;
      const index=window.KM_EXAMPLE_AUDIO;
      const clip=index&&Object.hasOwn(index,sentence)&&index[sentence]?.text===sentence?index[sentence]:null;
      window.KM_AUDIO.play({text:sentence,record:clip,button:source,status,stopButton:group?.querySelector("[data-km-audio-stop]"),rate:.9});
      return;
    }
    if (!isWord(card)) return;
    const record=wordRecording(term,reading);
    window.KM_AUDIO.play({text:hasKanaOnly.test(reading) ? reading : term,key:window.KM_AUDIO.wordKey(term,reading),record,button:source,status,
      stopButton:group?.querySelector("[data-km-audio-stop]")});
  }
  document.addEventListener("click", event => {
    const source = event.target.closest?.("[data-km-word-play],[data-km-word-write]");
    if (!source) return;
    const group = source.closest("[data-km-word-card]");
    if (!group) return;
    const card = data.cards.find(c => c.id === group.dataset.kmWordCard);
    if (!card) return;
    if (source.hasAttribute("data-km-word-write")) {
      if (isWord(card)) openStrokeGuide(card.jp,{ordered:true, opener:source});
      return;
    }
    playCard(card,source.dataset.kmWordPlay,source);
  });
  return Object.freeze({controls,playCard,stockExample});
})();
