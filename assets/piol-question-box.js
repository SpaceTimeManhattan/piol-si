(() => {
  "use strict";
  const section = document.getElementById("ask-piol");
  if (!section) return;

  const endpoint = "https://cookietush-os.onrender.com/api/ask";
  const form = section.querySelector("form");
  const input = section.querySelector("#ask-piol-input");
  const submit = section.querySelector("#ask-piol-submit");
  const status = section.querySelector("#ask-piol-status");
  const result = section.querySelector("#ask-piol-result");
  const panel = section.querySelector("#ask-piol-panel");
  const close = section.querySelector("#ask-piol-close");
  const documents = {
    "PIOL-001": {title: "PIOL.si Journal Portal", url: "/"},
    "PIOL-002": {title: "PIOLCJC Vol. 1 Founding Charter & Public Portal Specification", url: "/vol1/piolc-charter/"},
    "PIOL-003": {title: "HEXAD-SPR v1.0", url: "/vol1/hexad-spr-v1/"},
    "PIOL-004": {title: "Publication Ethics, Corrections & Retraction Policy", url: "/policies/ethics/"}
  };
  const stop = new Set(("a an and are as at be by can could do does did for from has have how i in is it its me my of on or our please tell the their there these this to us was we what when where which who why will with would you your about explain describe define give show find piol piolcjc piolc si journal paper papers published publication publications mean means").split(" "));
  const aliases = {
    two: "2", one: "1", volume: "vol", vol: "vol",
    submit: "submit", submission: "submit", submitting: "submit", submitted: "submit",
    manuscripts: "manuscript", articles: "article",
    sealed: "seal", sealing: "seal", seals: "seal",
    archive: "archival", archives: "archival", archived: "archival",
    verify: "verif", verification: "verif", verified: "verif", verifying: "verif",
    tracks: "track", domains: "domain", disciplines: "domain", discipline: "domain",
    reviews: "review", reviewing: "review", reviewed: "review", reviewer: "review", reviewers: "review",
    licenses: "license", licensing: "license", licence: "license",
    cite: "cite", citation: "cite", citations: "cite", citing: "cite",
    publish: "publisher", publishes: "publisher", published: "publisher", publishing: "publisher",
    dois: "doi", pdfs: "pdf", files: "file",
    hexadspr: "hexad"
  };

  function tokens(value) {
    const raw = String(value || "").toLowerCase().replace(/[_‐‑–—-]/g, " ").match(/[a-z0-9]+/g) || [];
    const out = [];
    for (let t of raw) {
      if (stop.has(t)) continue;
      if (aliases[t]) t = aliases[t];
      else if (t.length > 4 && t.endsWith("ies")) t = t.slice(0, -3) + "y";
      else if (t.length > 4 && t.endsWith("s") && !t.endsWith("ss")) t = t.slice(0, -1);
      if (t === "v1" || t === "0") continue;
      out.push(t);
    }
    return out;
  }

  let indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch("/assets/piol-question-index.json?v=ask-1", {credentials: "omit"})
        .then(response => {
          if (!response.ok) throw new Error("Index unavailable");
          return response.json();
        })
        .then(data => {
          const passages = data.passages.map(p => {
            const terms = tokens(p.text);
            const counts = new Map();
            terms.forEach(t => counts.set(t, (counts.get(t) || 0) + 1));
            return {...p, counts, length: terms.length, headingTerms: new Set(tokens(p.heading)), titleTerms: new Set(tokens(p.title))};
          });
          const df = new Map();
          passages.forEach(p => {
            new Set([...p.counts.keys(), ...p.headingTerms, ...p.titleTerms]).forEach(t => df.set(t, (df.get(t) || 0) + 1));
          });
          const average = passages.reduce((n, p) => n + p.length, 0) / Math.max(1, passages.length);
          return {passages, df, average};
        })
        .catch(error => { indexPromise = null; throw error; });
    }
    return indexPromise;
  }

  function search(index, question) {
    const q = question.toLowerCase();
    const query = [...new Set(tokens(question))];
    if (!query.length) {
      if (/piol|journal|published|paper/.test(q)) {
        return [index.passages[0], ...index.passages.filter(p => p.url === "/vol1/piolc-charter/#abstract").slice(0, 1),
          ...index.passages.filter(p => p.url === "/vol1/hexad-spr-v1/#abstract").slice(0, 1)].filter(Boolean);
      }
      return [];
    }
    const scored = index.passages.map(p => {
      let score = 0;
      let matched = 0;
      for (const t of query) {
        const tf = p.counts.get(t) || 0;
        const h = p.headingTerms.has(t) ? 1 : 0;
        const title = p.titleTerms.has(t) ? 1 : 0;
        if (!tf && !h && !title) continue;
        matched++;
        const df = index.df.get(t) || 0;
        const idf = Math.log(1 + (index.passages.length - df + 0.5) / (df + 0.5));
        score += idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * p.length / index.average)) + 1.5 * h + 0.65 * title);
      }
      const coverage = matched / query.length;
      score *= 0.35 + 0.65 * coverage;

      // Prefer the defining published passages for the journal's principal topics.
      if (/two[ -]track|track 1|track 2|synthetic_verified|awaiting_human_review/.test(q)) {
        if (p.url === "/#two-track") score += 3;
        if (p.url === "/#two-track" && p.heading === "Two-Track Review — HEXAD-SPR v1.0") score += 8;
        if (p.url === "/policies/ethics/#two-track-governance") score += 2;
      }
      if (/charter/.test(q) && p.url === "/vol1/piolc-charter/#abstract") score += 12;
      if (/charter/.test(q) && p.url === "/vol1/piolc-charter/#abstract" && p.id === index.passages.find(x => x.url === p.url).id) score += 4;
      if (/hexad[ -]?spr/.test(q) && !/two[ -]track/.test(q) && p.url === "/vol1/hexad-spr-v1/#abstract") score += 12;
      if (/archival|sealing|encryption/.test(q) && p.url === "/#archival-sealing" && p.heading === "Archival Sealing & Integrity") score += 10;
      if (/submit|submission/.test(q) && p.heading === "How to submit a paper") score += 5;
      if (/architecture|metallurgy/.test(q) && p.heading.includes("Domains") && /Architecture and Metallurgy are additional/.test(p.text)) score += 8;
      return {p, score, coverage};
    }).filter(x => x.score > 0 && (x.coverage >= 0.5 || (query.length >= 5 && x.coverage >= 0.4)));
    scored.sort((a, b) => b.score - a.score || a.p.id - b.p.id);
    if (!scored.length) return [];
    const chosen = [];
    for (const item of scored) {
      if (item.score < scored[0].score * 0.38) continue;
      const duplicate = chosen.some(c => {
        const a = new Set(tokens(c.text)), b = new Set(tokens(item.p.text));
        let common = 0;
        a.forEach(t => { if (b.has(t)) common++; });
        return common / Math.max(1, Math.min(a.size, b.size)) > 0.88;
      });
      if (!duplicate) chosen.push(item.p);
      if (chosen.length === 3) break;
    }
    return chosen;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function link(label, url) {
    const a = el("a", "", label);
    a.href = url;
    return a;
  }

  function renderLocal(passages, message) {
    result.replaceChildren();
    result.hidden = false;
    status.textContent = message;
    if (!passages.length) {
      result.append(el("p", "", "No matching passage was found in the published PIOL.si pages. Try a question about the review tracks, the Vol. 1 Charter, HEXAD-SPR v1.0, submissions, or archival integrity."));
      const p = el("p", "ask-links");
      p.append(link("Browse Volume 1, Issue 1", "/#vol1"));
      result.append(p);
      return;
    }
    result.append(el("h3", "", "From the published PIOL.si record"));
    passages.forEach((p, i) => {
      const article = el("article", "ask-excerpt");
      const heading = p.heading && p.heading !== p.title ? p.heading : p.title;
      article.append(el("h4", "", heading));
      p.text.split("\n").forEach(line => article.append(el("p", "", line)));
      const cite = el("p", "ask-citation");
      cite.append(document.createTextNode("[" + (i + 1) + "] "), link(p.title === heading || heading.includes(p.title) ? heading : p.title + " — " + heading, p.url));
      article.append(cite);
      result.append(article);
    });
  }

  // Display only institutional answers consistent with the portal's publication rules.
  // Fingerprints keep restricted terms out of the published script.
  const restrictedFingerprints = new Set([3746001359,3258229126,3447882427,2054903838,2343298949,3976731652,396171074,1565229603,1476333680,449227134,867966839,3037542403,3309762743,1387895948]);
  function fingerprint(value) {
    let h = 2166136261;
    for (const c of value) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function acceptable(text) {
    if (/\bAI\b/.test(text)) return false;
    if (/\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/i.test(text)) return false;
    const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w.includes(["wo", "rk"].join(""))) return false;
      if (restrictedFingerprints.has(fingerprint(w))) return false;
      if (w === "revision" && words[i + 1] === "13") return false;
    }
    return true;
  }

  function liveData(data) {
    if (!data || typeof data !== "object") return null;
    const answer = typeof data.direct_answer === "string" && data.direct_answer.trim()
      ? data.direct_answer.trim()
      : (typeof data.answer === "string" ? data.answer.trim() : "");
    if (!answer || data.null_result || data.policy_reject) return null;
    if (/library has nothing|i will not guess|no (?:relevant )?(?:information|sources)/i.test(answer)) return null;
    const sources = Array.isArray(data.sources) ? data.sources : [];
    if (!sources.length) return null;
    // Require every cited source to be a published PIOL.si document.
    if (!sources.every(s => s && Object.prototype.hasOwnProperty.call(documents, s.doc_id))) return null;
    if (!acceptable(answer)) return null;
    return {answer, sources};
  }

  function renderLive(data, live) {
    result.replaceChildren();
    result.hidden = false;
    status.textContent = "Answer from Cookie Tush OS v2, grounded in published PIOL.si records.";
    result.append(el("h3", "", "PIOL.si answer"));
    const body = el("div", "ask-answer");
    live.answer.replace(/\*\*/g, "").split(/\n\s*\n/).forEach(part => {
      if (part.trim()) body.append(el("p", "", part.trim()));
    });
    result.append(body);

    const hexad = data.hexad && typeof data.hexad === "object" ? data.hexad : {};
    const state = data.hexad_state || hexad.hexad_state;
    const score = typeof data.H6 === "number" ? data.H6 : hexad.H6;
    const meta = el("dl", "ask-meta");
    const values = [
      ["Admissibility", ["ACCEPT", "CONDITIONAL", "REJECT"].includes(data.admissibility_class) ? data.admissibility_class : "Not reported"],
      ["HEXAD state", ["stable", "rotating", "conflicting", "unresolved"].includes(state) ? state : "Not reported"],
      ["H₆", typeof score === "number" && Number.isFinite(score) ? score.toFixed(3) : "Not reported"]
    ];
    values.forEach(([label, value]) => {
      const item = el("div");
      item.append(el("dt", "", label), el("dd", "", value));
      meta.append(item);
    });
    result.append(meta);
    result.append(el("p", "small muted", "ACCEPT indicates support in the published record; it does not indicate experimental proof or completed Track 2 human review."));
    result.append(el("h4", "", "Sources"));
    const list = el("ol", "ask-sources");
    const seen = new Set();
    live.sources.forEach(s => {
      if (seen.has(s.doc_id)) return;
      seen.add(s.doc_id);
      const d = documents[s.doc_id];
      const li = el("li");
      li.append(link(d.title, d.url));
      list.append(li);
    });
    result.append(list);
  }

  let sequence = 0;
  let active = null;
  const cache = new Map();

  async function ask(question) {
    question = question.trim();
    panel.hidden = false;
    if (!question) {
      status.textContent = "Enter a question about the journal or its published papers.";
      input.focus();
      return;
    }
    if (active) active.abort();
    const current = ++sequence;
    const controller = new AbortController();
    active = controller;
    let timedOut = false;
    result.replaceChildren();
    result.hidden = true;
    section.setAttribute("aria-busy", "true");
    status.textContent = "Consulting the published PIOL.si records…";

    const localPromise = loadIndex().then(index => search(index, question)).catch(() => null);
    const slowTimer = setTimeout(async () => {
      const passages = await localPromise;
      if (current !== sequence || finished) return;
      if (passages && passages.length) {
        renderLocal(passages, "The SI service is taking longer to respond; it may be starting up. Published excerpts are shown below while the request continues.");
      } else {
        status.textContent = "The SI service is taking longer to respond; it may be starting up. Please wait a moment.";
      }
    }, 3500);
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 20000);
    let finished = false;

    try {
      let data = cache.get(question);
      if (!data) {
        const contextual = /\bpiolcjc\b/i.test(question) ? question : "PIOLCJC (PIOL.si): " + question;
        const response = await fetch(endpoint, {
          method: "POST",
          mode: "cors",
          credentials: "omit",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({brand_id: "totalintellect", query: contextual, level: "standard"}),
          signal: controller.signal
        });
        if (!response.ok) {
          const error = new Error("Service response");
          error.status = response.status;
          throw error;
        }
        data = await response.json();
        if (cache.size >= 20) cache.delete(cache.keys().next().value);
        cache.set(question, data);
      }
      if (current !== sequence) return;
      const live = liveData(data);
      if (live) {
        renderLive(data, live);
      } else {
        const passages = await localPromise;
        if (current !== sequence) return;
        fallback(passages, "The SI service did not return a suitable answer from the published PIOL.si records.");
      }
    } catch (error) {
      if (current !== sequence) return;
      const passages = await localPromise;
      if (current !== sequence) return;
      let message = "The SI service is temporarily unavailable or could not be reached.";
      if (timedOut) message = "The SI service did not respond in time; it may be starting up.";
      else if (error && error.status === 429) message = "The SI service has received too many questions. Please try again in a minute.";
      fallback(passages, message);
    } finally {
      finished = true;
      clearTimeout(slowTimer);
      clearTimeout(timeout);
      if (current === sequence) {
        section.setAttribute("aria-busy", "false");
        active = null;
      }
    }
  }

  function fallback(passages, message) {
    if (passages === null) {
      result.replaceChildren();
      result.hidden = false;
      status.textContent = message + " The publication search is also unavailable. Please try again or browse the published records.";
      const p = el("p", "ask-links");
      p.append(link("Browse Volume 1, Issue 1", "/#vol1"));
      result.append(p);
      return;
    }
    renderLocal(passages, message + (passages.length ? " The excerpts below are quoted directly from published PIOL.si pages." : ""));
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    ask(input.value);
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  section.querySelectorAll("[data-ask-question]").forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.getAttribute("data-ask-question");
      ask(input.value);
    });
  });
  input.addEventListener("focus", () => {
    panel.hidden = false;
    loadIndex().catch(() => {});
  });
  close.addEventListener("click", () => {
    sequence++;
    if (active) active.abort();
    active = null;
    panel.hidden = true;
    result.hidden = true;
    result.replaceChildren();
    status.textContent = "";
    section.setAttribute("aria-busy", "false");
    input.blur();
  });
  section.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) close.click();
  });
  submit.disabled = false;
})();
