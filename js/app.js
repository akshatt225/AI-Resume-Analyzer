(function () {
  const GEMINI_API_KEY = APP_CONFIG.GEMINI_API_KEY;
  const GEMINI_MODEL = APP_CONFIG.GEMINI_MODEL || "gemini-2.5-flash";
  const KEY_PLACEHOLDER = "YOUR_GEMINI_API_KEY_HERE";

  if (!GEMINI_API_KEY || GEMINI_API_KEY === KEY_PLACEHOLDER) {
    document.getElementById("setup-note").hidden = false;
  }

  let fileData = null;
  let fileType = null;

  const loadMsgs = [
    "Reading the file...",
    "Analyzing resume content...",
    "Checking ATS compatibility...",
    "Scanning for grammar & phrasing...",
    "Comparing against the job description...",
    "Generating feedback..."
  ];

  /* ---------------- Drag & drop / file handling ---------------- */

  const dz = document.getElementById("drop-zone");
  dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("drag"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("drag"));
  dz.addEventListener("drop", e => {
    e.preventDefault();
    dz.classList.remove("drag");
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  });

  window.handleFile = function (file) {
    if (!file) return;
    const isPdf = file.type === "application/pdf";
    const isImage = file.type.startsWith("image/");
    if (!isPdf && !isImage) return showErr("Only PDF or image files are allowed (JPG, PNG, WEBP).");
    if (file.size > 5 * 1024 * 1024) return showErr("File is larger than 5MB. Please try a smaller file.");
    hideErr();

    const reader = new FileReader();
    reader.onload = e => {
      fileData = e.target.result.split(",")[1];
      fileType = file.type;
      document.getElementById("file-name").textContent = file.name;
      document.getElementById("file-size").textContent = (file.size / 1024).toFixed(0) + " KB";
      document.getElementById("file-icon").textContent = isImage ? "🖼️" : "📄";
      document.getElementById("file-preview").style.display = "flex";
      document.getElementById("drop-zone").style.display = "none";
      document.getElementById("resume-text").value = "";
      document.getElementById("resume-text").disabled = true;
    };
    reader.readAsDataURL(file);
  };

  window.removeFile = function () {
    fileData = null; fileType = null;
    document.getElementById("file-preview").style.display = "none";
    document.getElementById("drop-zone").style.display = "block";
    document.getElementById("file-input").value = "";
    document.getElementById("resume-text").disabled = false;
  };

  function showErr(msg) {
    const b = document.getElementById("err-box");
    b.textContent = msg;
    b.style.display = "block";
  }
  function hideErr() { document.getElementById("err-box").style.display = "none"; }

  /* ---------------- Score helpers ---------------- */

  function scClass(s) { return s >= 75 ? "sg" : s >= 50 ? "sm" : "sl"; }
  function barColor(s) { return s >= 75 ? "var(--good)" : s >= 50 ? "var(--warn)" : "var(--bad)"; }

  /* ---------------- Prompt building ---------------- */

  function buildPrompt({ role, jd, isFile, isPdf, wantGrammar, wantSections }) {
    const text = document.getElementById("resume-text").value.trim();

    return `You are ResumeIQ, a meticulous AI resume editor. Analyze the resume ${isFile ? (isPdf ? "in the attached PDF" : "in the attached image") : "text below"} and return ONLY valid JSON — no markdown, no code fences, no commentary, just the raw JSON object described below.

${!isFile ? `Resume text:\n"""\n${text}\n"""\n` : ""}
${role ? `Target role: ${role}` : "No specific target role given — assess generally."}
${jd ? `Target job description:\n"""\n${jd}\n"""\nScore how well the resume matches THIS job description specifically (skills, seniority, keywords, responsibilities overlap).` : "No job description provided — omit the job_match field entirely (set it to null)."}

Grammar check requested: ${wantGrammar ? "YES — find real grammatical, tense, or phrasing issues; quote the exact offending snippet (under 12 words) and a corrected version. If there are none, return an empty array." : "NO — return an empty array for grammar_issues."}
Missing-section check requested: ${wantSections ? "YES — identify standard resume sections that are absent or very weak (e.g. Summary, Skills, Certifications, Projects) and give one concrete, actionable suggestion for each." : "NO — return an empty array for missing_sections."}

Also weigh ATS (Applicant Tracking System) parseability as one factor inside the single overall_score — standard section headers, no tables/columns/graphics/images that break parsing, consistent date formats, parseable structure, keyword density, and absence of headers/footers that get dropped by parsers. Do NOT produce a separate ATS score — it should already be reflected in overall_score.

Be strict, literal, and evidence-based in every score — base each number only on what is explicitly present or absent in the resume text/file, not on impression or tone. Do not hedge or round scores toward the middle; if the same resume were analyzed again, an identical, deterministic score should result.

Return exactly this JSON structure and nothing else:
{
  "overall_score": <integer 0-100, factoring in BOTH content quality AND ATS parseability>,
  "verdict": "<3-5 word verdict>",
  "summary": "<2-3 sentence assessment>",
  "ats_summary": "<1 short sentence specifically about ATS/parser-readability — call out concrete parsing risks like tables, columns, images, unusual headers, or confirm it's clean and parseable>",
  "section_scores": [
    {"name": "Contact & formatting", "score": <0-100>},
    {"name": "Work experience", "score": <0-100>},
    {"name": "Skills section", "score": <0-100>},
    {"name": "Education", "score": <0-100>},
    {"name": "Impact & metrics", "score": <0-100>}
  ],
  "strengths": ["<strength1>", "<strength2>", "<strength3>"],
  "gaps": ["<gap1>", "<gap2>", "<gap3>"],
  "missing_keywords": ["<ats keyword1>", "<ats keyword2>", "<ats keyword3>"],
  "grammar_issues": [
    {"original": "<short exact snippet>", "suggestion": "<corrected version>"}
  ],
  "missing_sections": [
    {"section": "<section name>", "suggestion": "<what to add and why>"}
  ],
  "job_match": ${jd ? `{
    "score": <0-100 match against the job description>,
    "matched_keywords": ["<keyword1>", "<keyword2>"],
    "missing_keywords": ["<keyword from JD not evidenced in resume>"],
    "summary": "<1-2 sentence fit assessment against this specific role>"
  }` : "null"},
  "tips": [
    {"type": "good", "text": "<tip>"},
    {"type": "bad", "text": "<tip>"},
    {"type": "warning", "text": "<tip>"}
  ]
}`;
  }

  /* ---------------- Analyze ---------------- */

  window.analyzeResume = async function () {
    hideErr();

    if (!GEMINI_API_KEY || GEMINI_API_KEY === KEY_PLACEHOLDER) {
      showErr("Add your free Gemini API key in js/config.js first — see the setup note above.");
      return;
    }

    const role = document.getElementById("job-role").value.trim();
    const jd = document.getElementById("job-desc").value.trim();
    const text = document.getElementById("resume-text").value.trim();
    const isFile = !!fileData;
    const wantGrammar = document.getElementById("check-grammar").checked;
    const wantSections = document.getElementById("check-sections").checked;

    if (!isFile && text.length < 100) {
      showErr("Please upload a resume file or paste at least 100 characters of text.");
      return;
    }

    document.getElementById("input-sec").style.display = "none";
    document.getElementById("loading").style.display = "flex";

    let i = 0;
    const lt = document.getElementById("load-txt");
    const timer = setInterval(() => { i = (i + 1) % loadMsgs.length; lt.textContent = loadMsgs[i]; }, 1600);

    const isPdf = fileType === "application/pdf";
    const prompt = buildPrompt({ role, jd, isFile, isPdf, wantGrammar, wantSections });

    const parts = [{ text: prompt }];
    if (isFile) parts.unshift({ inline_data: { mime_type: fileType, data: fileData } });

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.15, topP: 0.8 }
          })
        }
      );

      clearInterval(timer);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || ("API error: " + res.status));
      }
      const data = await res.json();
      const raw = data.candidates[0].content.parts[0].text.trim().replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(raw);
      document.getElementById("loading").style.display = "none";
      renderResults(parsed);
    } catch (e) {
      clearInterval(timer);
      document.getElementById("loading").style.display = "none";
      document.getElementById("input-sec").style.display = "block";

      const isNetworkError = !navigator.onLine || e instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(e.message || "");

      if (isNetworkError) {
        showErr("No internet connection — please check your network and try again.");
      } else {
        showErr("Error: " + e.message);
      }
    }
  };

  /* ---------------- Render ---------------- */

  function renderResults(d) {
    const c = document.getElementById("results");

    const secs = d.section_scores.map(s => `
      <div class="pb-wrap">
        <div class="pb-label"><span>${s.name}</span><span>${Math.round(s.score)}/100</span></div>
        <div class="pb-track"><div class="pb-fill" style="width:0%;background:${barColor(s.score)}" data-t="${Math.round(s.score)}"></div></div>
      </div>`).join("");

    const str = (d.strengths || []).map(x => `<span class="tag tg">${escapeHtml(x)}</span>`).join("");
    const gps = (d.gaps || []).map(x => `<span class="tag tr">${escapeHtml(x)}</span>`).join("");
    const kws = (d.missing_keywords || []).map(x => `<span class="tag ty">${escapeHtml(x)}</span>`).join("");

    const tips = (d.tips || []).map(t => {
      const icon = t.type === "good" ? "✓" : t.type === "bad" ? "✕" : "!";
      const cls = t.type === "good" ? "ic-good" : t.type === "bad" ? "ic-bad" : "ic-warn";
      return `<li><span class="icon ${cls}">${icon}</span><span>${escapeHtml(t.text)}</span></li>`;
    }).join("");

    const grammar = (d.grammar_issues || []).map(g => `
      <div class="grammar-item">
        <span class="grammar-original">${escapeHtml(g.original)}</span>
        <span class="grammar-arrow">→</span>
        <span class="grammar-fix">${escapeHtml(g.suggestion)}</span>
      </div>`).join("");

    const missingSections = (d.missing_sections || []).map(m => `
      <div class="ms-item">
        <div class="ms-name">${escapeHtml(m.section)}</div>
        <div class="ms-suggestion">${escapeHtml(m.suggestion)}</div>
      </div>`).join("");

    const atsNote = d.ats_summary ? `<p class="ats-note"><span class="ats-note-label">ATS:</span> ${escapeHtml(d.ats_summary)}</p>` : "";

    let jobMatchHtml = "";
    if (d.job_match) {
      const jm = d.job_match;
      const matched = (jm.matched_keywords || []).map(x => `<span class="tag tg">${escapeHtml(x)}</span>`).join("");
      const missing = (jm.missing_keywords || []).map(x => `<span class="tag tr">${escapeHtml(x)}</span>`).join("");
      jobMatchHtml = `
        <div class="sec-card jd-card">
          <h3><span class="num">JD</span> Job match</h3>
          <div class="jd-score-row">
            <div class="score-circle sm-circle ${scClass(jm.score)}">
              <span class="num-lg">${Math.round(jm.score)}</span><span class="lbl">/100</span>
            </div>
            <p class="jd-summary">${escapeHtml(jm.summary || "")}</p>
          </div>
          ${matched ? `<div class="jd-sub"><span class="jd-sub-label">Matched</span><div class="tags">${matched}</div></div>` : ""}
          ${missing ? `<div class="jd-sub"><span class="jd-sub-label">Missing from resume</span><div class="tags">${missing}</div></div>` : ""}
        </div>`;
    }

    c.innerHTML = `
      <div class="score-card">
        <div class="score-circle ${scClass(d.overall_score)}">
          <span class="num-lg">${Math.round(d.overall_score)}</span>
          <span class="lbl">/100</span>
        </div>
        <div class="score-info">
          <span class="score-kind">Overall score</span>
          <h3>${escapeHtml(d.verdict)}</h3>
          <p>${escapeHtml(d.summary)}</p>
          ${atsNote}
        </div>
      </div>

      ${jobMatchHtml}

      <div class="sec-card"><h3><span class="num">01</span> Section-wise score</h3>${secs}</div>

      <div class="sec-card"><h3><span class="num">02</span> Strengths</h3><div class="tags">${str || emptyTag("No notable strengths found.")}</div></div>

      <div class="sec-card"><h3><span class="num">03</span> Gaps &amp; improvements</h3><div class="tags">${gps || emptyTag("No major gaps found.")}</div></div>

      ${kws ? `<div class="sec-card"><h3><span class="num">04</span> Missing ATS keywords</h3><div class="tags">${kws}</div></div>` : ""}

      ${grammar ? `<div class="sec-card"><h3><span class="num">05</span> Grammar &amp; phrasing</h3><div class="grammar-list">${grammar}</div></div>` : ""}

      ${missingSections ? `<div class="sec-card"><h3><span class="num">06</span> Missing sections</h3><div class="ms-list">${missingSections}</div></div>` : ""}

      <div class="sec-card"><h3><span class="num">07</span> Action items</h3><ul class="tips">${tips}</ul></div>
    `;

    document.getElementById("results").style.display = "flex";
    document.getElementById("reset-btn").hidden = false;
    document.getElementById("download-btn").hidden = false;

    setTimeout(() => {
      document.querySelectorAll(".pb-fill").forEach(b => { b.style.width = b.dataset.t + "%"; });
    }, 100);
  }

  function emptyTag(msg) { return `<span class="empty-msg">${msg}</span>`; }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
  }

  window.downloadPDF = function () { window.print(); };

  window.resetAll = function () {
    removeFile();
    document.getElementById("resume-text").value = "";
    document.getElementById("job-role").value = "";
    document.getElementById("job-desc").value = "";
    document.getElementById("results").style.display = "none";
    document.getElementById("reset-btn").hidden = true;
    document.getElementById("download-btn").hidden = true;
    document.getElementById("input-sec").style.display = "block";
    hideErr();
  };
})();