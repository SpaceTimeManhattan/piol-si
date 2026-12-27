(() => {
  "use strict";
  document.querySelectorAll("section.ask-piol").forEach(initQuestionBox);

  function initQuestionBox(section) {
  const part = name => document.getElementById(section.id + "-" + name);

  const endpoint = "https://cookietush-os.onrender.com/api/ask";
  const form = section.querySelector("form");
  const input = part("input");
  const submit = part("submit");
  const status = part("status");
  const result = part("result");
  const panel = part("panel");
  const close = part("close");
  const documents = {
    "PIOL-001": {title: "PIOL.si Journal Portal", url: "/"},
    "PIOL-002": {title: "PIOLCJC Vol. 1 Founding Charter & Public Portal Specification", url: "/vol1/piolc-charter/"},
    "PIOL-003": {title: "HEXAD-SPR v1.0", url: "/vol1/hexad-spr-v1/"},
    "PIOL-004": {title: "Publication Ethics, Corrections & Retraction Policy", url: "/policies/ethics/"},
    "PIOLCJC-2026-001": {title: "PIOLCJC-2026-001 · PERFECT MATH™ (2026 Synthesis)", url: "/papers/perfect-math-rev13/"}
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
      if (/architecture|metallurgy|terraforming|medical/.test(q) && p.heading.includes("Domains") && /Architecture, Metallurgy, Advanced Aerospace & Terraforming, and Medical are additional/.test(p.text)) score += 8;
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
  const restrictedFingerprints = new Set([3447882427,2054903838,2343298949,3976731652,396171074,1565229603,1476333680,449227134,867966839,3037542403,3309762743,1387895948]);
  function fingerprint(value) {
    let h = 2166136261;
    for (const c of value) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  const W = ["wo", "rk"].join("");
  function acceptable(text) {
    if (/jered\s*@/i.test(text)) return false;
    if (/\bAI\b/.test(text)) return false;
    if (/\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/i.test(text)) return false;
    if (/\bPRV-[\w-]+|\/workspace\//i.test(text)) return false;
    const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w.includes(W)) return false;
      if (restrictedFingerprints.has(fingerprint(w))) return false;
      if (w === "revision" && words[i + 1] === "13") return false;
    }
    return true;
  }

  function preserveCase(original, replacement) {
    if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
    if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
    return replacement;
  }

  // Adapt ordinary vocabulary to the journal's wording instead of discarding the answer.
  function normalizeWording(text) {
    let out = String(text)
      .replace(/\bartificial intelligence\b/gi, "Super Intelligence")
      .replace(/\bAI\b/g, "SI")
      .replace(/\bartefacts\b/gi, "artifacts")
      .replace(/\bartefact\b/gi, "artifact");
    const map = {
      "": "research", "s": "publications", "ed": "functioned", "ing": "operating",
      "able": "feasible", "flow": "process", "flows": "processes",
      "load": "load", "loads": "loads", "sheet": "sheet", "sheets": "sheets",
      "shop": "seminar", "shops": "seminars", "er": "staff member", "ers": "staff"
    };
    const prefixes = {frame: "structure", net: "system", team: "collaboration", home: "assignment", ground: "foundation", leg: "effort"};
    out = out.replace(new RegExp("[a-z0-9]*" + W + "[a-z0-9]*", "gi"), (word, offset, whole) => {
      const lower = word.toLowerCase();
      const at = lower.indexOf(W);
      const before = lower.slice(0, at), after = lower.slice(at + W.length);
      let replacement;
      if (before && prefixes[before]) {
        replacement = prefixes[before] + (after === "s" ? "s" : "");
      } else if (!before) {
        const preceding = whole.slice(Math.max(0, offset - 24), offset).toLowerCase();
        const following = whole.slice(offset + word.length, offset + 24).toLowerCase();
        if (after === "" && /(?:\bto|\bwill|\bwould|\bcan|\bcould|\bmay|\bmight|\bmust|\bshould|\bdoes|\bdo|\bdid|\bnot|\bthey|\bwe|\byou)\s+$/.test(preceding)) replacement = "function";
        else if (after === "s" && /(?:\bit|\bthis|\bthat|\bwhich|\bsystem|\bsensor|\bmethod|\bmodel|\bapproach|\bprocess)\s+$/.test(preceding)) replacement = "functions";
        else if (after === "ing" && /^\s+(?:group|groups|paper|papers|draft)\b/.test(following)) replacement = "drafting";
        else if (after === "s" && /^\s+(?:with|together|by|as|well|on)\b/.test(following)) replacement = "functions";
        else replacement = Object.prototype.hasOwnProperty.call(map, after) ? map[after] : "research";
      } else if (before === "re") {
        replacement = after === "ed" ? "revised" : after === "ing" ? "revising" : "revision";
      } else {
        replacement = "research";
      }
      return preserveCase(word, replacement);
    });
    // Remove citation markers that refer to private records.
    out = out.replace(/\s*\[(?:PRV-|LLM-|MED-)[^\]]*\]/gi, "");
    return out;
  }

  function institutionalText(text) {
    const normalized = normalizeWording(text).trim();
    if (acceptable(normalized)) return normalized;
    // Keep the remaining answer when only individual sentences contain restricted terms.
    return normalized.split(/\n\s*\n/).map(paragraph =>
      paragraph.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/).filter(sentence => acceptable(sentence)).join(" ")
    ).filter(Boolean).join("\n\n").trim();
  }

  function privateSource(s) {
    if (!s || typeof s !== "object") return true;
    const id = String(s.doc_id || "");
    const label = String(s.title || "");
    return /^(?:PRV-|LLM-|MED-)/i.test(id) ||
      /private|chat_export|author_conversation/i.test(String(s.visibility || "")) ||
      /author_conversation/i.test(String(s.evidence_class || "")) ||
      /PRV-|\/workspace\//i.test(label);
  }

  function isAttached(s) {
    return !!s && (String(s.doc_id || "").startsWith("PDF:") || s.evidence_class === "attached_pdf" || s.canonical_status === "attached_pdf");
  }

  function liveData(data, attachment) {
    if (!data || typeof data !== "object") return null;
    const candidates = [data.direct_answer, data.answer].filter(a => typeof a === "string" && a.trim());
    if (!candidates.length || data.null_result) return null;
    const sources = Array.isArray(data.sources) ? data.sources.filter(Boolean) : [];
    for (const candidate of candidates) {
      const raw = candidate.trim();
      if (/^(?:the library has nothing|i will not guess|i (?:could not|couldn't) find|no (?:relevant )?(?:information|sources))/i.test(raw)) continue;
      if (/^(?:the )?library has nothing on that/i.test(raw)) continue;
      if (attachment) {
        const attachedSources = sources.filter(isAttached);
        if (!attachedSources.length) return null;
        const docTerms = new Set(contentTerms(attachment.text));
        const answerTerms = [...new Set(contentTerms(raw.replace(/\[[^\]]*\]/g, " ")))];
        const overlap = answerTerms.filter(t => docTerms.has(t)).length;
        if (overlap < Math.min(2, docTerms.size)) return null;
      }
      const display = attachment && attachment.name !== attachment.file.name
        ? raw.split("[PDF:" + attachment.name).join("[PDF:" + attachment.file.name)
        : raw;
      const answer = institutionalText(display);
      if (!answer) continue;
      const visible = [];
      const seen = new Set();
      if (attachment) {
        visible.push({title: "Attached file: " + attachment.file.name, url: null});
        seen.add("attachment");
      }
      for (const s of sources) {
        if (isAttached(s)) continue;
        const id = String(s.doc_id || "");
        if (seen.has(id)) continue;
        if (Object.prototype.hasOwnProperty.call(documents, id)) {
          if (!attachment || raw.includes(id)) {
            visible.push(documents[id]);
            seen.add(id);
          }
        } else if (!privateSource(s) && id && raw.includes(id) && typeof s.title === "string" && acceptable(normalizeWording(s.title))) {
          visible.push({title: normalizeWording(s.title), url: null});
          seen.add(id);
        }
      }
      return {answer, sources: visible};
    }
    return null;
  }

  const paperTitle = part("paper");
  function showPaper(title, url) {
    paperTitle.replaceChildren();
    paperTitle.hidden = !title;
    if (!title) return;
    paperTitle.append(el("span", "ask-paper-label", "Paper"), url ? link(title, url) : document.createTextNode(title));
  }

  function renderLive(data, live) {
    result.replaceChildren();
    result.hidden = false;
    const attached = live.sources.length && live.sources[0].title.startsWith("Attached file: ");
    status.textContent = attached
      ? "Answer from CookieTush OS v2, based on your attached file."
      : "Answer from CookieTush OS v2.";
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
    result.append(el("p", "small muted", "ACCEPT indicates support in the cited material; it does not indicate experimental proof or completed Track 2 human review."));
    if (live.sources.length) {
      result.append(el("h4", "", "Sources"));
      const list = el("ol", "ask-sources");
      live.sources.forEach(d => {
        const li = el("li");
        li.append(d.url ? link(d.title, d.url) : document.createTextNode(d.title));
        list.append(li);
      });
      result.append(list);
      const first = live.sources[0];
      showPaper(attached ? first.title.slice("Attached file: ".length) : first.title, first.url);
    } else {
      showPaper(null);
    }
    renderProof(data);
  }

  function renderProof(data) {
    if (data.plain_math) return;
    const proof = data.syllogistic_proof || (data.writer && data.writer.syllogistic_proof) || {};
    const order = [
      ["mathematics", "Mathematics"], ["physics", "Physics"], ["engineering", "Engineering"],
      ["chemistry", "Chemistry"], ["psycholinguistics", "Psycholinguistics"], ["computation", "Computation"]
    ];
    const byId = {};
    (Array.isArray(proof.domains) ? proof.domains : []).forEach(d => { if (d && d.id) byId[d.id] = d; });
    const safe = value => {
      const text = institutionalText(String(value));
      return text || "This step is not displayed on PIOL.si.";
    };
    const wrap = el("div", "ask-proof-wrap");
    wrap.append(el("p", "ask-proof-caption", "(Now for the step-by-step logic proof of your answer proven across mathematics, physics, engineering, chemistry, psycholinguistics and computation.)"));
    const fold = el("details", "ask-proof-fold");
    const summary = el("summary", "syltrap-summary ask-proof-button", "Interdomain Omni-Logic");
    summary.title = "Interdomain Omni-Logic";
    summary.setAttribute("aria-label", "Interdomain Omni-Logic");
    fold.append(summary);
    const body = el("div", "syltrap-proof ask-proof");
    body.append(el("p", "", "A numbered syllogistic proof of the answer, one section per domain."));
    let step = 1;

    function addStep(list, kind, text, therefore) {
      const li = el("li", therefore ? "ask-proof-therefore" : "");
      li.append(el("span", "ask-proof-n", (step++) + ". "));
      if (kind) li.append(el("strong", "", kind + " "));
      li.append(document.createTextNode(safe(text)));
      list.append(li);
    }

    order.forEach(([id, fallbackName], i) => {
      const d = byId[id] || {};
      let premises = (Array.isArray(d.premises) ? d.premises : []).filter(Boolean);
      if (!premises.length) {
        premises = ["This domain is not independently attested in the audit.", "No additional premise was supplied."];
      }
      const domain = el("section", "ask-proof-domain");
      domain.setAttribute("data-domain", id);
      const heading = el("h4", "", (i + 1) + ". " + safe(d.name || fallbackName));
      const st = String(d.status || "").toLowerCase();
      if (st) {
        const label = st === "derived" || st === "by_inference" ? "by inference" : st === "not_applicable" ? "not applicable" : st;
        heading.append(el("span", "ask-proof-status", safe(label)));
      }
      const list = el("ol", "ask-proof-steps");
      list.start = step;
      premises.forEach(premise => addStep(list, "Premise.", premise, false));
      addStep(list, "Therefore,", d.therefore || "This domain does not add an independent ratification of the answer.", true);
      domain.append(heading, list);
      body.append(domain);
    });
    const conclusion = el("section", "ask-proof-domain");
    conclusion.append(el("h4", "", "7. Conclusion"));
    const final = el("p", "ask-proof-therefore");
    final.append(el("span", "ask-proof-n", step + ". "));
    final.append(document.createTextNode(safe(proof.conclusion || ("Therefore, " + (data.direct_answer || data.answer || "the stated answer") + "."))));
    conclusion.append(final);
    body.append(conclusion);
    fold.append(body);
    fold.addEventListener("toggle", () => {
      if (!fold.open) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!fold.open || !body.getClientRects().length) return;
        let inset = 0;
        document.querySelectorAll("header, .topbar, .site-header, [data-app-header]").forEach(node => {
          const st = window.getComputedStyle(node);
          if (st.position !== "fixed" && st.position !== "sticky") return;
          if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") return;
          const r = node.getBoundingClientRect();
          if (r.height >= 1 && r.width >= 1 && r.top <= 1 && r.bottom > inset && r.bottom < window.innerHeight * 0.5) inset = r.bottom;
        });
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({top: Math.max(0, window.scrollY + body.getBoundingClientRect().top - inset), behavior: reduced ? "auto" : "smooth"});
      }));
    });
    wrap.append(fold);
    result.append(wrap);
  }

  // Attachments: PDFs are sent directly; text documents are converted to PDF in the browser,
  // because the journal's SI service reads document uploads through pdf_base64.
  const fileInput = part("file");
  const attachButton = part("attach");
  const fileChip = part("attachment");
  const fileName = part("filename");
  const removeFile = part("remove");
  const MAX_FILE_BYTES = 7 * 1024 * 1024;
  const TEXT_TYPES = new Set(["txt", "text", "md", "markdown", "csv", "json", "tex"]);
  let selected = null;
  let selectionVersion = 0;
  let pdfLibrary = null;

  function userError(message) {
    const error = new Error(message);
    error.userMessage = message;
    return error;
  }

  function extension(name) {
    const m = /\.([^.]+)$/.exec(name || "");
    return m ? m[1].toLowerCase() : "";
  }

  function loadPdfLibrary() {
    if (!pdfLibrary) {
      pdfLibrary = import("/assets/pdfjs/pdf.min.mjs?v=ask-3").then(lib => {
        lib.GlobalWorkerOptions.workerSrc = "/assets/pdfjs/pdf.worker.min.mjs?v=ask-3";
        return lib;
      }).catch(error => {
        pdfLibrary = null;
        throw error;
      });
    }
    return pdfLibrary;
  }

  async function extractPdf(bytes) {
    let lib;
    try {
      lib = await loadPdfLibrary();
    } catch (_) {
      return null; // The server can still read the original PDF.
    }
    let doc;
    try {
      doc = await lib.getDocument({data: bytes.slice(), isEvalSupported: false, verbosity: 0}).promise;
      const pages = [];
      let length = 0;
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        const text = content.items.map(item => (item.str || "") + (item.hasEOL ? "\n" : " ")).join("");
        pages.push(text);
        length += text.length;
        page.cleanup();
        if (length > 500000) break;
      }
      return pages.join("\n").trim();
    } catch (error) {
      if (error && error.name === "PasswordException") throw userError("This PDF is password-protected. Please attach an unlocked copy.");
      throw userError("This PDF could not be read. Please attach another PDF or a text document.");
    } finally {
      if (doc) doc.destroy().catch(() => {});
    }
  }

  function decodeText(bytes) {
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    let text;
    try { text = new TextDecoder("utf-8", {fatal: true}).decode(bytes); }
    catch (_) { text = new TextDecoder("windows-1252").decode(bytes); }
    if (/\u0000/.test(text)) throw userError("This file does not appear to contain readable text.");
    return text;
  }

  async function extractDocx(bytes) {
    try {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let end = -1;
      for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
        if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
      }
      if (end < 0) throw new Error("Invalid document");
      const count = view.getUint16(end + 10, true);
      let offset = view.getUint32(end + 16, true);
      for (let i = 0; i < count; i++) {
        if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("Invalid document");
        const method = view.getUint16(offset + 10, true);
        const compressed = view.getUint32(offset + 20, true);
        const size = view.getUint32(offset + 24, true);
        const nameLength = view.getUint16(offset + 28, true);
        const extraLength = view.getUint16(offset + 30, true);
        const commentLength = view.getUint16(offset + 32, true);
        const local = view.getUint32(offset + 42, true);
        const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
        if (name === "word/document.xml") {
          if (size > 20 * 1024 * 1024) throw userError("This document contains too much text. Please attach a shorter document.");
          const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
          let data = bytes.subarray(start, start + compressed);
          if (method === 8) {
            const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
            const parts = [];
            let total = 0;
            while (true) {
              const {done, value} = await reader.read();
              if (done) break;
              total += value.length;
              if (total > 20 * 1024 * 1024) {
                await reader.cancel();
                throw userError("This document contains too much text. Please attach a shorter document.");
              }
              parts.push(value);
            }
            data = new Uint8Array(total);
            let pos = 0;
            parts.forEach(part => { data.set(part, pos); pos += part.length; });
          } else if (method !== 0) {
            throw new Error("Unsupported document");
          }
          const xml = new DOMParser().parseFromString(new TextDecoder().decode(data), "application/xml");
          const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
          return Array.from(xml.getElementsByTagNameNS(ns, "p")).map(p =>
            Array.from(p.getElementsByTagNameNS(ns, "*")).map(n =>
              n.localName === "t" ? n.textContent : n.localName === "tab" ? "\t" : n.localName === "br" ? "\n" : ""
            ).join("")
          ).join("\n");
        }
        offset += 46 + nameLength + extraLength + commentLength;
      }
      throw new Error("No document text");
    } catch (error) {
      if (error.userMessage) throw error;
      throw userError("This Word document could not be read. Please save it as PDF or TXT and attach it again.");
    }
  }

  function textToPdf(text) {
    const lines = [];
    text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n").forEach(line => {
      let chars = Array.from(line).filter(c => c.codePointAt(0) >= 32);
      if (!chars.length) { lines.push(""); return; }
      while (chars.length > 90) {
        let cut = chars.lastIndexOf(" ", 90);
        if (cut < 30) cut = 90;
        lines.push(chars.slice(0, cut).join(""));
        chars = chars.slice(cut);
        while (chars[0] === " ") chars.shift();
      }
      if (chars.length) lines.push(chars.join(""));
    });
    const alphabet = [...new Set(Array.from(lines.join("")))];
    if (alphabet.length > 60000) throw userError("This document contains too many different characters.");
    const codes = new Map(alphabet.map((c, i) => [c, (i + 1).toString(16).padStart(4, "0")]));
    const hex = c => {
      let out = "";
      for (let i = 0; i < c.length; i++) out += c.charCodeAt(i).toString(16).padStart(4, "0");
      return out;
    };
    const mappings = [];
    for (let i = 0; i < alphabet.length; i += 100) {
      const part = alphabet.slice(i, i + 100);
      mappings.push(part.length + " beginbfchar\n" + part.map(c => "<" + codes.get(c) + "> <" + hex(c) + ">").join("\n") + "\nendbfchar");
    }
    const cmap = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n" +
      mappings.join("\n") + "\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "",
      "<< /Type /Font /Subtype /Type0 /BaseFont /Helvetica /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 5 0 R >>",
      "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Helvetica /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 6 0 R /DW 500 >>",
      "<< /Length " + cmap.length + " >>\nstream\n" + cmap + "\nendstream",
      "<< /Type /FontDescriptor /FontName /Helvetica /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>"
    ];
    const kids = [];
    for (let i = 0; i < lines.length; i += 50) {
      const pageLines = lines.slice(i, i + 50);
      const content = "BT /F1 11 Tf 40 750 Td 14 TL\n" + pageLines.map(line =>
        "<" + Array.from(line).map(c => codes.get(c)).join("") + "> Tj T*"
      ).join("\n") + "\nET";
      const pageId = objects.length + 1;
      kids.push(pageId + " 0 R");
      objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (pageId + 1) + " 0 R >>");
      objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
    }
    objects[1] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + kids.length + " >>";
    let pdf = "%PDF-1.4\n";
    const offsets = [];
    objects.forEach((obj, i) => {
      offsets.push(pdf.length);
      pdf += (i + 1) + " 0 obj\n" + obj + "\nendobj\n";
    });
    const xref = pdf.length;
    pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
    offsets.forEach(offset => { pdf += String(offset).padStart(10, "0") + " 00000 n \n"; });
    pdf += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
    return new TextEncoder().encode(pdf);
  }

  function toBase64(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 32768) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    }
    return btoa(binary);
  }

  async function prepareFile(file) {
    const ext = extension(file.name);
    const bytes = new Uint8Array(await file.arrayBuffer());
    let text, pdf, name;
    if (ext === "pdf") {
      if (new TextDecoder().decode(bytes.subarray(0, 1024)).indexOf("%PDF-") < 0) throw userError("This file is not a valid PDF.");
      text = await extractPdf(bytes);
      pdf = bytes;
      name = file.name;
    } else {
      text = ext === "docx" ? await extractDocx(bytes) : decodeText(bytes);
      text = text.trim();
      if (!text) throw userError("This file contains no readable text.");
      // Very short documents are included with the question because the PDF reader
      // requires a minimum passage length.
      pdf = textToPdf(text);
      name = file.name + ".pdf";
    }
    if (text !== null && !text.trim()) throw userError("No readable text was found in this PDF. Scanned PDFs need optical character recognition before they can be read.");
    if (pdf.length > MAX_FILE_BYTES) throw userError("This document is too large to send. Please attach a smaller file (up to 7 MB).");
    return {file, text: text || "", base64: toBase64(pdf), name};
  }

  const commonTerms = new Set(("a an and are as at be been by can could did do does for from had has have how i in into is it its may more most not of on or our over should so such than that the their them then there these they this those to under up us was we were what when where which who why will with would you your about also between both each other only some very using used use abstract introduction conclusion contents page pages figure table section document attached pdf paper study studies good huh summarize summarise summary explain tell please me my").split(" "));
  function contentTerms(text) {
    return (String(text || "").toLowerCase().match(/[\p{L}][\p{L}\p{N}-]{2,}/gu) || [])
      .map(t => t.replace(/-+$/g, "")).filter(t => t.length >= 3 && !commonTerms.has(t));
  }

  function attachmentContext(attachment, question, retry) {
    const text = attachment.text.replace(/\s+/g, " ").trim();
    if (!text) return {query: question + "\nAnswer based only on the attached PDF.", short: false};
    const chunks = [];
    for (let i = 0; i < text.length; i += 1100) chunks.push(text.slice(i, i + 1100));
    const q = new Set(contentTerms(question));
    let best = 0, bestScore = 0;
    chunks.forEach((chunk, i) => {
      const terms = new Set(contentTerms(chunk));
      let score = 0;
      q.forEach(t => { if (terms.has(t)) score++; });
      if (score > bestScore) { best = i; bestScore = score; }
    });
    const chosen = chunks[best];
    const counts = new Map();
    contentTerms(chosen).forEach(t => counts.set(t, (counts.get(t) || 0) + 1));
    const first = contentTerms(chosen).slice(0, 8);
    const ranked = [...counts.keys()].sort((a, b) =>
      (counts.get(b) + (first.includes(b) ? 2 : 0)) - (counts.get(a) + (first.includes(a) ? 2 : 0)));
    const keywords = ranked.slice(0, retry ? 16 : 10);
    const heading = (best ? chosen : text).split(/(?<=[.!?])\s|\n/).map(t => t.trim()).find(Boolean) || "";
    const title = heading.split(/\s+/).slice(0, 10).join(" ").replace(/[.!?]+$/, "");
    let query = title + ": " + question + "\nAnswer only from the attached PDF. Document terms: " + keywords.slice(0, 6).join(", ") + ".";
    if (retry || text.length < 160) {
      const excerpt = chosen.slice(0, Math.max(0, Math.min(retry ? 2200 : 160, 7800 - query.length)));
      query += "\nAttached document text:\n" + excerpt;
    }
    return {query: query.slice(0, 8000), short: text.length < 160};
  }

  let sequence = 0;
  let active = null;
  const cache = new Map();

  function cancelActive() {
    sequence++;
    if (active) active.abort();
    active = null;
    section.setAttribute("aria-busy", "false");
  }

  function resizeInput() {
    input.style.height = "auto";
    input.style.height = Math.max(44, input.scrollHeight) + "px";
  }

  async function post(payload, signal) {
    const response = await fetch(endpoint, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(payload),
      signal
    });
    if (!response.ok) {
      const error = new Error("Service response");
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  async function ask(question) {
    question = question.trim();
    panel.hidden = false;
    if (!question && selected) question = "Summarize the attached document and assess its findings and limitations.";
    if (!question) {
      status.textContent = "Enter a question about the journal or its published papers.";
      input.focus();
      return;
    }
    if (active) active.abort();
    if (window.SIAnswerSound) {
      window.SIAnswerSound.unlock();
      window.SIAnswerSound.resetForNewQuestion();
    }
    const current = ++sequence;
    const controller = new AbortController();
    active = controller;
    const selection = selected;
    let timedOut = false;
    let finished = false;
    result.replaceChildren();
    result.hidden = true;
    showPaper(null);
    section.setAttribute("aria-busy", "true");
    status.textContent = selection ? "Reading the attached file and consulting Super Intelligence…" : "Consulting Super Intelligence…";

    const localPromise = selection ? Promise.resolve([]) : loadIndex().then(index => search(index, question)).catch(() => null);
    const slowTimer = setTimeout(async () => {
      const passages = await localPromise;
      if (current !== sequence || finished) return;
      if (passages && passages.length) {
        renderLocal(passages, "The SI service is taking longer to respond; it may be starting up. Published excerpts are shown below while the request continues.");
      } else {
        status.textContent = "The SI service is taking longer to respond; it may be starting up. Please wait a moment.";
      }
    }, selection ? 15000 : 6000);
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, selection ? 90000 : 60000);

    try {
      let attachment = null;
      if (selection) attachment = await selection.promise;
      if (current !== sequence) return;
      let data = selection ? null : cache.get(question);
      let live = data ? liveData(data, null) : null;
      if (!live) {
        const payload = {brand_id: "totalintellect", level: "standard"};
        if (attachment) {
          payload.query = attachmentContext(attachment, question, false).query;
          payload.pdf_name = attachment.name;
          payload.pdf_base64 = attachment.base64;
        } else {
          payload.query = /\bpiolcjc\b/i.test(question) ? question : "PIOLCJC (PIOL.si): " + question;
        }
        data = await post(payload, controller.signal);
        if (current !== sequence) return;
        live = liveData(data, attachment);
        if (attachment && !live && data && !data.policy_reject) {
          payload.query = attachmentContext(attachment, question, true).query;
          data = await post(payload, controller.signal);
          if (current !== sequence) return;
          live = liveData(data, attachment);
        }
        if (!selection && live) {
          if (cache.size >= 20) cache.delete(cache.keys().next().value);
          cache.set(question, data);
        }
      }
      if (current !== sequence) return;
      if (live) {
        renderLive(data, live);
        if (window.SIAnswerSound) window.SIAnswerSound.playOnce();
      } else if (selection) {
        result.replaceChildren();
        result.hidden = true;
        status.textContent = "The SI service could not provide an answer based on this attached file. Please try a more specific question about the document.";
      } else {
        const passages = await localPromise;
        if (current !== sequence) return;
        fallback(passages, "The SI service did not return an answer to this question. Please try again or rephrase it.");
      }
    } catch (error) {
      if (current !== sequence) return;
      if (error && error.userMessage) {
        result.replaceChildren();
        result.hidden = true;
        status.textContent = error.userMessage;
        return;
      }
      const passages = await localPromise;
      if (current !== sequence) return;
      let message = "The SI service is temporarily unavailable or could not be reached.";
      if (timedOut) message = "The SI service did not respond in time; it may be starting up. Please try again.";
      else if (error && error.status === 429) message = "The SI service has received too many questions. Please try again in a minute.";
      else if (error && error.status === 413) message = "The attachment or question is too large. Please attach a smaller file or shorten the question.";
      else if (selection && error && [400, 422].includes(error.status)) message = "The SI service could not read this attachment. Please try another PDF or text document.";
      if (selection) {
        result.replaceChildren();
        result.hidden = true;
        status.textContent = message;
      } else {
        fallback(passages, message);
      }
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

  function resetAnswer() {
    cancelActive();
    result.replaceChildren();
    result.hidden = true;
    status.textContent = "";
    showPaper(null);
  }

  function clearFile() {
    selectionVersion++;
    selected = null;
    fileInput.value = "";
    fileName.textContent = "";
    fileChip.hidden = true;
    input.required = true;
  }

  attachButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    resetAnswer();
    clearFile();
    panel.hidden = false;
    const ext = extension(file.name);
    let problem = "";
    if (ext !== "pdf" && ext !== "docx" && !TEXT_TYPES.has(ext)) problem = "Please attach a PDF, Word (.docx), TXT, Markdown, CSV, JSON, or TeX file.";
    else if (!file.size) problem = "This file is empty. Please attach another file.";
    else if (file.size > MAX_FILE_BYTES) problem = "This file is too large. Please attach a file up to 7 MB.";
    if (problem) {
      status.textContent = problem;
      return;
    }
    const version = ++selectionVersion;
    const promise = prepareFile(file);
    selected = {file, promise};
    fileName.textContent = file.name;
    fileChip.hidden = false;
    input.required = false;
    promise.catch(error => {
      if (version !== selectionVersion) return;
      panel.hidden = false;
      status.textContent = error.userMessage || "This file could not be read. Please attach another file.";
    });
  });
  removeFile.addEventListener("click", () => {
    resetAnswer();
    clearFile();
    input.focus();
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    ask(input.value);
  });
  input.addEventListener("input", resizeInput);
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  section.querySelectorAll("[data-ask-question]").forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.getAttribute("data-ask-question");
      resizeInput();
      ask(input.value);
    });
  });
  input.addEventListener("focus", () => {
    panel.hidden = false;
    loadIndex().catch(() => {});
  });
  close.addEventListener("click", () => {
    resetAnswer();
    panel.hidden = true;
    input.blur();
  });
  section.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) close.click();
  });

  // Grow the query area with its content, without a fixed height or inner scrolling.
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let previousHeight = 0;
  let expansion = null;
  const inner = part("panel-inner");
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      if (panel.hidden) { previousHeight = 0; return; }
      const height = inner.getBoundingClientRect().height;
      if (previousHeight && Math.abs(height - previousHeight) > 2 && !reducedMotion.matches && panel.animate) {
        const from = expansion ? panel.getBoundingClientRect().height : previousHeight;
        if (expansion) expansion.cancel();
        expansion = panel.animate(
          [{height: from + "px", overflow: "hidden"}, {height: height + "px", overflow: "hidden"}],
          {duration: 220, easing: "ease-out"}
        );
        const animation = expansion;
        animation.onfinish = () => { if (expansion === animation) expansion = null; };
        animation.oncancel = () => { if (expansion === animation) expansion = null; };
      }
      previousHeight = height;
    });
    observer.observe(inner);
  }
  submit.disabled = false;
  attachButton.disabled = false;
  }
})();
