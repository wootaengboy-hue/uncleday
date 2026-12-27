/* 📄 계약서: 엉클데이 공통 양식 + 업체별 정보 → PDF → 잘로·메일로 보내기
   - 양식은 settings 표의 "contract_tpl"에 저장 (관리자만 읽기)
   - 업체별 정보·보낸 기록은 shop_private.contract 안에 저장
   - PDF는 비공개 저장소(files)에 올리고 14일짜리 임시 링크로 보내요 */
const CT_VARS = [
  ["회사명", "엉클데이 회사명 (첫 등장 · 병기)"], ["회사명_표기", "엉클데이 회사명 (본문)"], ["회사_대표자", "엉클데이 대표자"], ["회사_연락처", "엉클데이 연락처"], ["회사_계좌", "엉클데이 수취 계좌"], ["회사_송금연락처", "송금 확인 연락처"],
  ["업체명", "업체 정식 상호"], ["업체_세금번호", "업체 세금번호(MST)"], ["업체_주소", "업체 사업장 주소"], ["업체_대표자", "업체 대표자"],
  ["업체_담당자", "업체 담당자"], ["업체_연락처", "업체 연락처"], ["수수료율", "수수료율(%)"], ["계약일", "계약일"]];
const CT_LANGS = [["ko", "한국어"], ["vi", "베트남어"], ["en", "영어"]];
const CT_COMPANY = [["name", "회사명", "한국어 계약서용 · 비우면 '엉클데이'로 나와요", "회사명 (한국어 계약서)"], ["nameVi", "회사명_표기", "베트남어 · 영어 계약서용 · 비우면 'Uncle Day'로 나와요 (한글을 섞지 않아요)", "회사명 (베트남어 · 영어 계약서)"], ["ceo", "회사_대표자", "대표자 이름"], ["contact", "회사_연락처", "전화번호 두 개는 ' / ' 로 나눠 적어요"]];
// 엉클데이가 송금받을 계좌 — 값은 화면에서만 입력해요 (settings.contract_tpl · 관리자만 읽기). 계약마다 덮어쓰려면 '계약서 보내기' 창의 💳 칸
const CT_BANK = [["bankName", "은행 이름", ""], ["bankBranch", "지점 (선택)", ""], ["bankHolder", "예금주", ""], ["bankNo", "계좌번호", ""], ["bankCur", "통화", ["VND", "KRW", "USD"]], ["bankPhone", "송금 확인 연락처 (전화번호)", ""]];
// 회사명은 번역하지 않는 고유값: 설정 값이 있으면 그대로, 없으면 한국어 '엉클데이' · 베트남어 'Uncle Day' (첫 등장 한 곳만 병기)
const CT_LINK_DAYS = 14;
// 계약서 언어 조합: 두 언어는 PDF 한 파일에 앞뒤로 묶어요 (두 번째 언어는 새 쪽에서 시작)
const CT_COMBOS = [["ko+vi", "한국어 + 베트남어 (함께)"], ["ko+en", "한국어 + 영어 (함께)"], ["ko", "한국어만"], ["vi", "베트남어만"], ["en", "영어만"]];
const ctHas = (ct, combo) => combo.split("+").every(k => ct[k]);
let CT = null;

async function loadCt(force) {
  if (CT && !force) return CT;
  const r = await sb.from("settings").select("value").eq("key", "contract_tpl").maybeSingle();
  const v = (r.data && r.data.value) || {};
  const fix = (h, l) => typeof ctArt5Fix === "function" ? ctArt5Fix(h, l) : h;
  CT = { company: v.company || {}, ko: fix(v.ko, "ko") || CONTRACT_DEFAULT_KO, vi: fix(v.vi, "vi") || (typeof CONTRACT_DEFAULT_VI === "string" ? CONTRACT_DEFAULT_VI : ""), en: fix(v.en, "en") || "", ver: v.ver || "초안 v2", updated_at: v.updated_at || null, by: v.by || "" };
  return CT;
}
// 소개 용역형: 미리보기 · PDF 맨 위 '검토용 초안' 띠와 범례 (본문 밖이라 계약 내용 · 해시에 안 들어가요)
function ctIntroBar(review, hl) {
  const U = CT_INTRO_UI;
  return `<div class="ct-rvbar">${review ? `<div class="ct-rvban">${esc(U.review)}</div>` : ""}<div class="ct-lgd">${hl ? `<span class="lg-y">노란색 = 새로 바뀐 내용</span> <span class="lg-d">취소선 = 삭제된 내용</span>` : ""}<span class="lg-o">주황 = 업체가 직접 서명·입력할 곳</span></div></div>`;
}
const ctToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const ctDate = (d, lang) => { if (!d) return ""; const [y, m, dd] = d.split("-"); return lang === "ko" ? `${y}년 ${+m}월 ${+dd}일` : lang === "vi" ? `ngày ${dd} tháng ${m} năm ${y}` : `${y}-${m}-${dd}`; };

// {{변수}} 채우기. 비어도 되는 칸(CT_OPT)은 그 항목(줄 또는 " · 라벨: 값" 토막)을 통째로 숨기고,
// 꼭 필요한 칸(계좌 · 수수료율 등)이 비면 노란 '⚠ 입력 필요'로 눈에 띄게 보여요 (미리보기 · 보내기 전 경고에 세요)
const CT_OPT = ["회사_사업자번호", "회사_주소", "회사_대표자", "회사_연락처", "업체_세금번호", "업체_주소", "업체_대표자", "업체_담당자", "업체_연락처"];
function ctFill(html, vals) {
  let miss = 0, hidden = 0;
  const has = k => String(vals[k] == null ? "" : vals[k]).trim() !== "";
  let h = html;
  if (!has("업체_대표자")) {   // 소개 용역형 서명 표: '국적 · 대표자' 제목에서 대표자만 빼고 칸은 비움
    h = h.replace(/(<th>[^<]*?)\s*·\s*(?:대표자|Đại diện|Representative)(<\/th>)/g, "$1$2")
      .replace(/<td>[^<{]*\{\{\s*업체_대표자\s*\}\}<\/td>/g, () => { hidden++; return "<td></td>"; });
  }
  for (const k of CT_OPT) {
    if (has(k)) continue;
    const v = `\\{\\{\\s*${k}\\s*\\}\\}`, hit = () => { hidden++; return ""; };
    h = h.replace(new RegExp(`\\s*·\\s*[^·<>{}]*${v}`, "g"), hit)                                   // " · 세금번호(MST): {{…}}"
      .replace(new RegExp(`\\s*/\\s*${v}`, "g"), hit).replace(new RegExp(`${v}\\s*/\\s*`, "g"), hit)   // "{{담당자}} / {{연락처}}" 중 빈 쪽
      .replace(new RegExp(`<li>(?:(?!</li>)[\\s\\S])*?${v}(?:(?!</li>)[\\s\\S])*?</li>\\s*`, "g"), hit);  // 남은 줄 통째로
  }
  const out = h.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k) => { if (!has(k)) { miss++; return `<mark class="ct-miss">⚠ 입력 필요</mark>`; } return esc(vals[k]); });
  const t = document.createElement("div"); t.innerHTML = out;
  const brackets = (t.textContent.match(/\[[^\[\]]{0,40}\]/g) || []).length;
  return { html: out, miss, brackets, hidden };
}
// 수취 계좌: 계약에 적은 값이 있으면 그것, 없으면 양식 설정(회사 정보)의 값
function ctBank(c, co) {
  const g = k => String((c && c[k]) || (co && co[k]) || "").trim();
  const acct = [[g("bankName"), g("bankBranch")].filter(Boolean).join(" "), g("bankHolder"), g("bankNo")].filter(Boolean).join(" / ");
  return { 회사_계좌: acct && g("bankCur") ? `${acct} (${g("bankCur")})` : acct, 회사_송금연락처: g("bankPhone") };
}
function ctVals(s, c, rate, lang, company) {
  const cn = String((lang === "ko" ? company.name : company.nameVi) || "").trim();
  const nm = s ? (s.name[lang] || s.name.vi || s.name.en || s.name.ko) : "";
  const ad = s && s.address ? (s.address[lang] || s.address.vi || s.address.en || s.address.ko || "") : "";
  return {
    회사명: cn || (lang === "ko" ? "엉클데이 (Uncle Day)" : "Uncle Day (엉클데이)"), 회사명_표기: cn || (lang === "ko" ? "엉클데이" : "Uncle Day"), 회사_사업자번호: company.bizno, 회사_주소: company.addr, 회사_대표자: company.ceo, 회사_연락처: company.contact,
    업체명: c.legalName || nm, 업체_세금번호: c.taxId, 업체_주소: c.legalAddr || ad, 업체_대표자: c.rep,
    업체_담당자: c.person, 업체_연락처: [c.phone, c.zalo ? "Zalo " + c.zalo : "", c.email].filter(Boolean).join(" / "),
    수수료율: rate ? String(+rate) : "", 계약일: ctDate(c.date, lang),
    ...ctBank(c, company)
  };
}

/* ---------- 양식 고치기 (모든 업체 공통) ---------- */
async function openContractTpl() {
  let ct; try { ct = await loadCt(true); } catch (e) { dbErr(e, "양식 불러오기"); return; }
  const draft = { ko: ct.ko, vi: ct.vi, en: ct.en }; let lang = "ko";
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 70;
  d.innerHTML = `<div class="modal task-modal" style="width:min(1040px,calc(100% - 24px))"><h2>📄 계약서 양식 <small class="hint">모든 업체에 똑같이 쓰는 원본이에요</small></h2>
    <p class="hint" style="margin:6px 0 12px">업체마다 달라지는 칸은 <b>{{업체명}}</b>처럼 중괄호 두 개로 적어요. 보낼 때 업체 정보로 자동으로 바뀌어요. 아직 정하지 않은 칸은 [대괄호]로 남겨 두면 보내기 전에 알려 줘요.</p>
    <div class="box"><h3>엉클데이 정보 <small>계약서의 {{회사명}} · {{회사_연락처}} 에 들어가요</small></h3>
      <div class="ct-grid">${CT_COMPANY.map(([k, v, ph, lb]) => `<label class="f"><span>${lb ? esc(lb) : `${esc(v.replace(/^회사_?/, ""))} <code>{{${v}}}</code>`}</span><input data-co="${k}" value="${esc(ct.company[k] || "")}" placeholder="${esc(ph)}"></label>`).join("")}
      <label class="f"><span>양식 버전</span><input id="ctVer" value="${esc(ct.ver)}" placeholder="예: 확정 v1"></label></div></div>
    <div class="box"><h3>💳 엉클데이 수취 계좌 <small>별첨 1 '엉클데이 수취 계좌 · 송금 확인 연락처'에 들어가요 · 관리자만 볼 수 있는 곳에 저장돼요</small></h3>
      <div class="ct-grid">${CT_BANK.map(([k, n, ph]) => Array.isArray(ph) ? `<label class="f"><span>${esc(n)}</span><select data-co="${k}"><option value="">선택</option>${ph.map(o => `<option ${ct.company[k] === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>` : `<label class="f"><span>${esc(n)}</span><input data-co="${k}" value="${esc(ct.company[k] || "")}" placeholder="${esc(ph)}" autocomplete="off"></label>`).join("")}</div>
      <p class="hint">비어 있으면 계약서에 노란 '⚠ 입력 필요'가 보여요. 이 계약만 다른 계좌로 받으려면 '계약서 보내기' 창의 💳 칸에 적어요.</p></div>
    <div class="ct-tabs">${CT_LANGS.map(([k, n]) => `<button type="button" class="btn sm" data-lang="${k}">${n}${draft[k] ? "" : " (비어 있음)"}</button>`).join("")}</div>
    <div class="ct-chips"><span class="hint">눌러서 넣기:</span>${CT_VARS.map(([k, n]) => `<button type="button" class="chip" data-v="${k}" title="${esc(n)}">{{${k}}}</button>`).join("")}</div>
    <div id="ctViDef" hidden style="margin:6px 0"><button type="button" class="btn sm" data-videf>🇻🇳 기본 베트남어 양식 넣기</button> <span class="hint">한국어 초안 v2를 번역한 양식이에요. 지금 베트남어 칸 내용을 바꿔요 (저장 전까지는 되돌릴 수 있어요).</span></div>
    <div id="ctEd"></div>
    <p class="hint">${ct.updated_at ? `마지막 저장: ${esc(dt(ct.updated_at))}${ct.by ? " · " + esc(who(ct.by)) : ""}` : "아직 저장한 적 없어요 (지금 보이는 건 초안 v2 기본 양식이에요)"}</p>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn" data-pv>👀 예시 업체로 미리보기</button><button class="btn main" data-yes>저장</button></div></div>`;
  document.body.appendChild(d);
  let ed;
  const show = k => {
    if (ed) draft[lang] = ed.get();
    lang = k; d.querySelector("#ctViDef").hidden = k !== "vi" || typeof CONTRACT_DEFAULT_VI !== "string"; d.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("main", b.dataset.lang === k));
    ed = richEditor(d.querySelector("#ctEd"), draft[k] || "", { placeholder: k === "ko" ? "계약서 내용" : `${CT_LANGS.find(x => x[0] === k)[1]} 번역본을 붙여 넣어요. 비워 두면 한국어본으로 보내요.` });
  };
  d.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => show(b.dataset.lang));
  d.querySelector("[data-videf]").onclick = () => { if (typeof CONTRACT_DEFAULT_VI !== "string") return; if (ed && ed.get().trim() && !confirm("지금 베트남어 칸 내용을 기본 양식으로 바꿀까요?")) return; ed = null; d.querySelector("#ctEd").innerHTML = ""; draft.vi = CONTRACT_DEFAULT_VI; show("vi"); };
  d.querySelectorAll("[data-v]").forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => { if (!ed.el.contains(document.getSelection().anchorNode)) ed.el.focus(); document.execCommand("insertText", false, `{{${b.dataset.v}}}`); }; });
  show("ko");
  const company = () => { const o = {}; d.querySelectorAll("[data-co]").forEach(i => o[i.dataset.co] = i.value.trim()); return o; };
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-pv]").onclick = () => {
    draft[lang] = ed.get();
    const sample = { name: { ko: "예시 스파", vi: "Spa Mẫu", en: "Sample Spa" }, address: { vi: "123 Lê Lợi, Quận 1, TP.HCM" } };
    const c = { taxId: "0312345678", rep: "Nguyễn Văn A", person: "Ms. Linh", phone: "+84 90 000 0000", date: ctToday() };
    const f = ctFill(draft[lang] || draft.ko, ctVals(sample, c, 15, lang, company()));
    ctPreview(f.html, `예시 업체 미리보기 · 입력 필요 ${f.miss}개 · [대괄호] ${f.brackets}개${f.hidden ? ` · 비어서 숨긴 항목 ${f.hidden}개` : ""}`);
  };
  d.querySelector("[data-yes]").onclick = async () => {
    draft[lang] = ed.get();
    if (!richText(draft.ko)) { toast("한국어 양식이 비어 있어요"); return; }
    const value = { company: company(), ko: draft.ko, vi: richText(draft.vi) ? draft.vi : "", en: richText(draft.en) ? draft.en : "", ver: d.querySelector("#ctVer").value.trim() || "초안", updated_at: new Date().toISOString(), by: (ME.email || "").toLowerCase() };
    try { await q(sb.from("settings").upsert({ key: "contract_tpl", value }), "계약서 양식 저장"); } catch (e) { return; }
    CT = { ...value }; if (window.overlaySnap) d._snap = overlaySnap(d); toast("계약서 양식을 저장했어요 ✅");
    d.querySelectorAll("[data-lang]").forEach(b => { const k = b.dataset.lang; b.textContent = CT_LANGS.find(x => x[0] === k)[1] + (value[k] ? "" : " (비어 있음)"); });
  };
}
function ctPreview(html, title) {
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 90;
  d.innerHTML = `<div class="modal" style="width:min(880px,calc(100% - 24px))"><h2>${esc(title)}</h2><div class="ct-sheet"><div class="ct-paper">${html}</div></div><div class="btns"><button class="btn main" data-no>닫기</button></div></div>`;
  document.body.appendChild(d); d.querySelector("[data-no]").onclick = () => d.remove();
}

/* ---------- PDF 만들기 ---------- */
async function loadH2p() {
  if (window.html2pdf) return;
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/html2pdf.bundle.min.js"; s.onload = ok; s.onerror = () => no(new Error("PDF 도구를 불러오지 못했어요")); document.head.appendChild(s); });
}
async function ctPdf(html, o) {
  o = o || {};
  await loadH2p(); if (document.fonts) await document.fonts.ready;
  const wrap = document.createElement("div"); wrap.style.cssText = "position:fixed;left:-10000px;top:0;width:700px;background:#fff";
  wrap.innerHTML = `<div class="ct-paper ct-print${o.hl ? " hl" : ""}${o.sg ? " sg" : ""}">${o.banner || ""}${html.replace(/<mark class="ct-miss">([\s\S]*?)<\/mark>/g, "$1")}</div>`; document.body.appendChild(wrap);
  try {
    const pdf = await html2pdf().set({
      margin: [16, 16, 18, 16], image: { type: "jpeg", quality: 0.9 },
      html2canvas: { scale: 2, backgroundColor: "#ffffff", useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak: { mode: ["css", "legacy"], avoid: ["h2", "h3", "p", "blockquote", "li"] }
    }).from(wrap.firstElementChild).toPdf().get("pdf");
    const n = pdf.internal.getNumberOfPages();
    for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setFontSize(8); pdf.setTextColor(150); pdf.text(`Uncle Day Partner Agreement  -  ${i} / ${n}`, 105, 289, { align: "center" }); }
    return pdf.output("blob");
  } finally { wrap.remove(); }
}

/* ---------- 업체별 계약서 만들기·보내기 ---------- */
const CT_MSG = {
  ko: { subj: n => `[엉클데이] ${n} 입점 계약서`, body: (p, n, link) => `안녕하세요${p ? " " + p + "님" : ""}, 엉클데이입니다.\n${n} 입점 계약서를 보내드려요.${link ? `\n아래 링크에서 PDF를 받아 확인해 주세요 (${CT_LINK_DAYS}일 동안 열려요).\n${link}` : ""}\n궁금한 점은 편하게 말씀해 주세요. 감사합니다.` },
  vi: { subj: n => `[Uncle Day] Hợp đồng hợp tác - ${n}`, body: (p, n, link) => `Xin chào${p ? " " + p : ""}, đây là Uncle Day.\nChúng tôi gửi hợp đồng hợp tác cho ${n}.${link ? `\nVui lòng tải file PDF tại liên kết dưới đây (có hiệu lực ${CT_LINK_DAYS} ngày).\n${link}` : ""}\nNếu có câu hỏi, xin cứ liên hệ với chúng tôi. Cảm ơn!` },
  en: { subj: n => `[Uncle Day] Partnership Agreement - ${n}`, body: (p, n, link) => `Hello${p ? " " + p : ""}, this is Uncle Day.\nPlease find the partnership agreement for ${n}.${link ? `\nYou can download the PDF from the link below (valid for ${CT_LINK_DAYS} days).\n${link}` : ""}\nFeel free to reach out with any questions. Thank you!` }
};
const CT_VIA = { download: "📄 PDF 받기", share: "📤 공유", email: "✉️ 메일", zalo: "💬 잘로" };
const zaloUrl = z => { z = String(z || "").trim(); if (/^https?:\/\//i.test(z)) return z; const n = z.replace(/[^\d]/g, ""); return n ? `https://zalo.me/${n}` : ""; };

async function openContractSend(id, livePv, opts) {
  // 그룹 계약 모드: openContractSend(null, null, { group }) · 회사 정보는 그룹(contract_groups)에서 읽고 저장해요
  const G = opts && opts.group || null;
  if (G) id = "g:" + G.id;
  const s = G ? { id, name: { ko: G.name, vi: G.name, en: G.name }, address: {} } : shops.find(x => x.id === id); if (!s) { toast("먼저 업체를 저장해 주세요"); return; }
  let ct; try { ct = await loadCt(); } catch (e) { dbErr(e, "양식 불러오기"); return; }
  const pv = G ? { commission_rate: G.commission_rate, contract: G.info || {} } : (PRIV[id] = PRIV[id] || { commission_rate: 0, contract: {} });
  const c = pv.contract = { ...(pv.contract || {}), ...(livePv ? livePv.contract : {}) };
  if (G) G.info = c;
  const rate = livePv ? livePv.commission_rate : pv.commission_rate;
  // 그룹: 적용 업체 고르기 · 이전 계약서 무효 안내
  const gShops = G ? cgShopsOf(G.id).map(m => m.shop_id) : [];
  const gSel = new Set(gShops);
  const gOld = G && typeof ES !== "undefined" ? (ES.rows || []).some(r => !r.is_test && r.shop_id && gShops.includes(r.shop_id)) : false;
  let gSup = gOld;
  // 계약 유형: 소개 용역형은 그룹 계약에서만 · 갑 정보는 관리자 설정에서 읽어요 (코드 · 저장소에 값 없음)
  const INTRO_OK = !!(G && typeof CT_INTRO !== "undefined" && !CT_INTRO.err && typeof ctPartyALoad === "function");
  let partyA = INTRO_OK ? await ctPartyALoad().catch(() => ({})) : {};
  let ctype = INTRO_OK && c.ctype === "intro" ? "intro" : "platform", hlOn = c.ctHl !== false, rvOn = c.ctReview !== false;
  const srcOf = () => ctype === "intro" ? CT_INTRO : ct;
  if (!c.date) c.date = ctToday();
  delete c.ctLang;   // 예전 버전에서 저절로 저장된 값은 버려요
  let lang = c.ctLangs && ctHas(srcOf(), c.ctLangs) ? c.ctLangs : ctHas(srcOf(), "ko+vi") ? "ko+vi" : "ko";
  const F = [["legalName", "정식 상호 {{업체명}}", s.name.vi || s.name.en || s.name.ko], ["taxId", "세금번호 MST {{업체_세금번호}}", "예: 0312345678"], ["rep", "대표자 {{업체_대표자}} (선택 · 비우면 서명할 때 직접 적어요)", "사업자등록증의 대표자"],
    ["legalAddr", "사업장 주소 {{업체_주소}}", (s.address && (s.address.vi || s.address.en || s.address.ko)) || ""], ["person", "담당자 {{업체_담당자}}", "예: Ms. Linh"], ["phone", "전화", "+84 …"],
    ["zalo", "잘로 (보낼 곳)", "전화번호 또는 zalo.me 링크"], ["email", "이메일 (보낼 곳)", "name@example.com"], ["date", "계약일 {{계약일}}", ""]];
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 70;
  d.innerHTML = `<div class="modal ct-send" style="width:min(1180px,calc(100% - 24px))"><h2>📄 계약서 보내기 · ${G ? "🏢 " : ""}${esc(s.name.ko || s.name.en)}${G ? ` <small class="hint">그룹 계약 · 적용 업체 ${gShops.length}곳</small>` : ""}</h2>
    <div class="ct-cols"><div>
      <p class="hint" style="margin:0 0 8px">양식: <b>${esc(ct.ver)}</b> · <a href="#" data-tpl>양식 고치기</a> · 수수료율 <b>${rate ? +rate + "%" : "미입력"}</b> <small>(업체 정보에서 바꿔요)</small></p>
      <div class="ct-grid">${F.map(([k, n, ph]) => `<label class="f"><span>${esc(n)}</span><input data-k="${k}" ${k === "date" ? 'type="date"' : ""} value="${esc(c[k] || "")}" placeholder="${esc(ph)}"></label>`).join("")}
        <label class="f"><span>계약서 언어</span><select id="ctLang">${CT_COMBOS.map(([k, n]) => `<option value="${k}" ${k === lang ? "selected" : ""} ${ctHas(ct, k) ? "" : "disabled"}>${n}${ctHas(ct, k) ? "" : " (양식 없음)"}</option>`).join("")}</select></label>
        <label class="f"><span>메시지 언어</span><select id="msgLang">${CT_LANGS.map(([k, n]) => `<option value="${k}" ${k === (c.msgLang || "vi") ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
      <details class="box"${CT_BANK.some(([k]) => c[k]) ? " open" : ""}><summary>💳 이 계약만 다른 계좌로 받기 <small class="hint">(비우면 양식 설정의 엉클데이 계좌)</small></summary>
        <div class="ct-grid">${CT_BANK.map(([k, n, ph]) => Array.isArray(ph) ? `<label class="f"><span>${esc(n)}</span><select data-k="${k}"><option value="">양식 설정 따름</option>${ph.map(o => `<option ${c[k] === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>` : `<label class="f"><span>${esc(n)}</span><input data-k="${k}" value="${esc(c[k] || "")}" placeholder="양식 설정 따름" autocomplete="off"></label>`).join("")}</div></details>
      ${INTRO_OK ? `<div class="box" id="ctTypeBox"><h3>📑 계약 유형 <small>그룹 계약에서만 고를 수 있어요 · 다른 업체의 계약서는 그대로예요</small></h3>
        <label class="f"><span>계약 유형</span><select id="ctType"><option value="platform" ${ctype === "platform" ? "selected" : ""}>플랫폼형 (기본)</option><option value="intro" ${ctype === "intro" ? "selected" : ""}>소개 용역형 (고객 소개 협력자 용역 계약서)</option></select></label>
        <div id="ctIntroBox" ${ctype === "intro" ? "" : "hidden"}>
          <p class="hint" id="ctPaInfo" style="margin:6px 0"></p>
          <label class="cg-shops"><span style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="ctHl" ${hlOn ? "checked" : ""}> <span>🖍 형광펜 보기 <small class="hint">(미리보기 · PDF · 업체 링크 처음 화면에 켜 둬요 · 업체는 화면에서 끌 수 있어요)</small></span></span></label>
          <label class="cg-shops"><span style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="ctRv" ${rvOn ? "checked" : ""}> <span>📝 <b>검토용 초안</b>으로 만들기 <small class="hint">(변호사 확인 전 · 업체는 읽기만 하고 서명은 막혀요 · 나중에 계약 탭에서 같은 링크로 '서명 요청'으로 바꿔요)</small></span></span></label></div></div>` : ""}
      ${G ? `<div class="box" id="ctGrp"><h3>🏢 적용 업체 <small>이 계약서 별지에 자동으로 들어가요</small></h3>
        <div class="cg-shops">${gShops.map(sid => `<label><input type="checkbox" data-gs="${esc(sid)}" checked> <span>${esc(cgShopName(sid))}</span> <span class="hint">${cgRate(G, cgMemOf(sid)) != null ? cgRate(G, cgMemOf(sid)) + "%" : "수수료율 없음"}</span> ${cgStateChip(cgShopState(sid).k)}</label>`).join("")}</div>
        <label class="cg-shops"><span style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="gSup" ${gSup ? "checked" : ""}> <span>이전에 업체별로 각각 보낸 계약서는 무효라는 안내를 <b>계약서 별지와 보내는 메시지</b>에 넣기</span></span></label>
        <p class="hint" style="margin:4px 0 0">업체 · 수수료율 예외는 <a href="#" data-cgm>🏢 그룹 관리</a>에서 바꿔요. 서명 끝난 계약이 있는 업체는 그룹에 못 넣어요.</p></div>` : ""}
      <div id="ctWarn" class="ct-warn"></div>
      <div class="ct-acts">
        <button class="btn" data-a="download">📄 PDF 받기</button>
        ${navigator.canShare ? `<button class="btn" data-a="share" title="휴대폰에서 잘로·메일 앱으로 파일째 보내요">📤 공유 (파일째)</button>` : ""}
        <button class="btn main" data-a="zalo">💬 잘로로 보내기</button>
        <button class="btn main" data-a="email">✉️ 메일로 보내기</button>
      </div>
      <p class="hint">잘로·메일은 PDF를 비공개 저장소에 올리고 <b>${CT_LINK_DAYS}일짜리 링크</b>를 메시지에 넣어요. 잘로는 메시지를 복사해 대화창을 열어 드려요 (붙여넣기만 하면 돼요).</p>
      <div class="box" style="margin-top:8px"><h3>✍️ 전자서명 <small>업체가 링크로 읽고 서명해요 (가입 · 로그인 없음)</small></h3>
        <div class="ct-acts"><button class="btn main" data-es>✍️ 전자서명 링크 만들기</button></div>
        <p class="hint" id="ctEs">지금 미리보기 내용 그대로 얼려서 링크를 만들어요 · 만든 뒤에는 내용을 고칠 수 없어요 · 자동으로 보내지 않아요 (복사 · 잘로 · 왓츠앱)</p></div>
      <div class="box ct-log"><h3>보낸 기록 ${c.signedAt ? `<span class="badge new">✅ 서명 완료 ${esc(c.signedAt)}</span>` : ""}</h3><div id="ctLog"></div>
        <button class="btn sm" data-signed>${c.signedAt ? "서명 완료 표시 지우기" : "✅ 서명 받음으로 표시"}</button></div>
    </div><div class="ct-sheet"><div id="ctBar"></div><div class="ct-paper" id="ctPaper"></div></div></div>
    <div class="btns"><button class="btn" data-no>닫기</button></div></div>`;
  document.body.appendChild(d);
  const val = () => { d.querySelectorAll("[data-k]").forEach(i => { c[i.dataset.k] = i.value.trim(); }); lang = d.querySelector("#ctLang").value; c.msgLang = d.querySelector("#msgLang").value; };
  let cur;
  const draw = () => {
    val();
    const intro = ctype === "intro";
    const parts = lang.split("+").map(k => {
      const vals = ctVals(s, c, rate, k, ct.company); if (intro) Object.assign(vals, ctIntroVals(partyA, k));
      const r = ctFill(intro ? CT_INTRO[k] : (ct[k] || ct.ko), vals);
      if (G) { const gg = { ...G, nameShow: c.legalName || G.name }, rows = cgApxRows(gShops.filter(x => gSel.has(x)), G, k); r.html = intro ? ctGroupifyIntro(r.html, k, gg, rows, rate, gSup) : ctGroupify(r.html, k, gg, rows, rate, gSup); }
      return { k, ...r };
    });
    cur = { html: parts.map(x => `<section class="ct-part" lang="${x.k}">${x.html}</section>`).join(`<div class="html2pdf__page-break"></div>`),
      miss: parts.reduce((a, x) => a + x.miss, 0), brackets: parts.reduce((a, x) => a + x.brackets, 0), hidden: parts.reduce((a, x) => a + x.hidden, 0) };
    d.querySelector("#ctPaper").innerHTML = cur.html;
    d.querySelector("#ctPaper").className = "ct-paper" + (intro && hlOn ? " hl" : "") + (intro && !rvOn ? " sg" : "");
    cur.bar = intro ? ctIntroBar(rvOn, hlOn) : ""; d.querySelector("#ctBar").innerHTML = cur.bar;
    if (intro) { const pa = d.querySelector("#ctPaInfo"); if (pa) pa.innerHTML = ctPartyAReady(partyA) ? `👤 갑 정보: 입력됨 · <a href="#" data-pa>수정</a>` : `<b class="es-warnb">👤 갑 정보가 비어 있어요</b> · <a href="#" data-pa>입력하기</a> <span class="hint">(성명 · 국적 · 연락처 · 관리자만 읽는 곳에 저장)</span>`; const l = pa && pa.querySelector("[data-pa]"); if (l) l.onclick = e => { e.preventDefault(); openPartyA(async v => { partyA = await ctPartyALoad().catch(() => v); draw(); }); }; }
    d.querySelector("#ctWarn").innerHTML = (cur.miss || cur.brackets ? `⚠️ ${cur.miss ? `<b>입력 필요 ${cur.miss}개</b> (노란색 ⚠)` : ""}${cur.miss && cur.brackets ? " · " : ""}${cur.brackets ? `아직 정하지 않은 [대괄호] <b>${cur.brackets}개</b> — 양식에서 확정해 주세요` : ""}` : "✅ 빈 칸 없이 다 채워졌어요") + (cur.hidden ? ` <span class="hint">· 비어서 숨긴 항목 ${cur.hidden}개</span>` : "") + (String(c.rep || "").trim() ? "" : `<div class="hint" style="margin-top:4px">ℹ️ 대표자 이름이 비어 있어요. 서명하는 분이 서명할 때 직접 적어요.</div>`);
    d.querySelector("#ctWarn").classList.toggle("ok", !cur.miss && !cur.brackets);
  };
  const drawLog = () => {
    const L = (c.sends || []).slice().reverse();
    d.querySelector("#ctLog").innerHTML = L.length ? L.map(x => `<div class="ct-li"><span>${CT_VIA[x.via] || esc(x.via)}</span><span class="hint">${esc(dt(x.at))} · ${esc(who(x.by || ""))}${x.to ? " → " + esc(x.to) : ""} · ${esc(x.ver || "")}</span>${x.revoked ? `<span class="hint">🚫 링크 끊음 ${esc(dt(x.revoked))}</span>` : x.path ? `<button type="button" class="btn sm" data-open="${esc(x.path)}">열기</button>` : ""}</div>`).join("") + ((c.sends || []).some(x => x.path && !x.revoked) ? `<button type="button" class="btn sm" data-revoke style="margin-top:6px">🚫 보낸 PDF 링크 모두 끊기</button><div class="hint">저장소의 PDF 파일을 지워서 이미 보낸 임시 링크가 열리지 않게 해요 · 보낸 기록은 남아요</div>` : "") : `<div class="hint">아직 보낸 적 없어요.</div>`;
    const rv = d.querySelector("[data-revoke]"); if (rv) rv.onclick = async () => { if (!confirm("이미 보낸 PDF 임시 링크를 모두 끊을까요?\n받은 사람이 더는 열 수 없어요. (보낸 기록은 남아요)")) return; rv.disabled = true; const n = await cgRevokePdfs(G ? "group" : "shop", G ? G.id : id); if (n >= 0) { if (G) Object.assign(c, G.info); else { const r = await sb.from("shop_private").select("contract").eq("shop_id", id).maybeSingle(); if (r.data) c.sends = (r.data.contract || {}).sends || c.sends; } toast(n ? `PDF 링크 ${n}개를 끊었어요 ✅` : "끊을 링크가 없어요"); drawLog(); } else rv.disabled = false; };
    d.querySelectorAll("[data-open]").forEach(b => b.onclick = async () => { const w = window.open("", "_blank"); const u = await sb.storage.from("files").createSignedUrl(b.dataset.open, 300); if (u.error) { if (w) w.close(); dbErr(u.error, "열기"); return; } if (w) w.location = u.data.signedUrl; });
  };
  const persist = async () => {
    if (livePv) Object.assign(livePv.contract, c);
    if (G) { const r = await sb.rpc("cgroup_save", { p_id: G.id, p_name: G.name, p_rate: G.commission_rate, p_info: c }); if (r.error) { dbErr(r.error, "그룹 정보 저장"); return false; } return true; }
    const r = await sb.from("shop_private").upsert({ shop_id: id, contract: c }, { onConflict: "shop_id" });
    if (r.error) { dbErr(r.error, "계약 정보 저장"); return false; } return true;
  };
  d.querySelector("#ctLang").addEventListener("change", () => { c.ctLangs = d.querySelector("#ctLang").value; persist(); });   // 직접 고른 경우만 기억해요
  if (G) {
    d.querySelectorAll("[data-gs]").forEach(i => i.addEventListener("change", () => { if (i.checked) gSel.add(i.dataset.gs); else gSel.delete(i.dataset.gs); draw(); }));
    d.querySelector("#gSup").addEventListener("change", e => { gSup = e.target.checked; draw(); });
    d.querySelector("[data-cgm]").onclick = e => { e.preventDefault(); d.remove(); openCgroups(G.id, () => openCgroupSend(G.id)); };
  }
  const fillLangs = () => { const sel = d.querySelector("#ctLang"), src = srcOf(); if (!ctHas(src, lang)) lang = ctHas(src, "ko+vi") ? "ko+vi" : "ko"; sel.innerHTML = CT_COMBOS.map(([k, n]) => `<option value="${k}" ${k === lang ? "selected" : ""} ${ctHas(src, k) ? "" : "disabled"}>${n}${ctHas(src, k) ? "" : " (양식 없음)"}</option>`).join(""); };
  if (INTRO_OK) {
    const tp = d.querySelector("#ctType");
    tp.addEventListener("change", () => { ctype = tp.value; c.ctype = ctype; d.querySelector("#ctIntroBox").hidden = ctype !== "intro"; fillLangs(); draw(); persist(); });
    d.querySelector("#ctHl").addEventListener("change", e => { hlOn = e.target.checked; c.ctHl = hlOn; draw(); persist(); });
    d.querySelector("#ctRv").addEventListener("change", e => { rvOn = e.target.checked; c.ctReview = rvOn; draw(); persist(); });
    fillLangs();
  }
  d.querySelectorAll("[data-k], #ctLang, #msgLang").forEach(i => i.addEventListener(i.tagName === "SELECT" ? "change" : "input", draw));
  d.querySelectorAll("[data-k]").forEach(i => i.addEventListener("change", persist));
  d.querySelector("[data-tpl]").onclick = e => { e.preventDefault(); d.remove(); openContractTpl(); };
  d.querySelector("[data-no]").onclick = async () => { val(); await persist(); d.remove(); };
  d.querySelector("[data-signed]").onclick = async () => {
    if (c.signedAt) delete c.signedAt; else { c.signedAt = ctToday(); if (!c.date) c.date = c.signedAt; }
    if (await persist()) { toast(c.signedAt ? "서명 완료로 표시했어요 ✅ 서명본은 영업 카드 📎에 올려 두세요" : "표시를 지웠어요", 4000); d.remove(); openContractSend(G ? null : id, livePv, opts); }
  };
  const busy = (on, label) => d.querySelectorAll("[data-a]").forEach(b => { b.disabled = on; if (on && label && b.dataset.a === label[0]) { b.dataset.t = b.textContent; b.textContent = label[1]; } else if (!on && b.dataset.t) { b.textContent = b.dataset.t; delete b.dataset.t; } });
  d.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
    const via = b.dataset.a; draw();
    const name = c.legalName || s.name.vi || s.name.en || s.name.ko;
    if (via === "zalo" && !zaloUrl(c.zalo)) { toast("잘로 번호를 먼저 적어 주세요"); d.querySelector('[data-k="zalo"]').focus(); return; }
    if (via === "email" && !/^\S+@\S+\.\S+$/.test(c.email || "")) { toast("이메일 주소를 먼저 적어 주세요"); d.querySelector('[data-k="email"]').focus(); return; }
    if ((cur.miss || cur.brackets) && !confirm(`입력 필요 ${cur.miss}개, [대괄호] ${cur.brackets}개가 남아 있어요.\n그래도 ${via === "download" || via === "share" ? "PDF를 만들까요" : "보낼까요"}?`)) return;
    if (G && !gSel.size) { toast("적용할 업체를 하나 이상 골라 주세요"); return; }
    const fname = `UncleDay_${name.replace(/[\\/:*?"<>|]+/g, " ").trim()}_${lang.toUpperCase().replace("+", "-")}_${c.date || ctToday()}.pdf`;
    const w = via === "zalo" ? window.open("", "_blank") : null;   // 팝업 차단을 피하려고 미리 열어요
    busy(true, [via, "PDF 만드는 중…"]);
    try {
      const blob = await ctPdf(cur.html, ctype === "intro" ? { hl: hlOn, sg: !rvOn, banner: cur.bar } : null);
      const file = new File([blob], fname, { type: "application/pdf" });
      const msgLang = c.msgLang || "vi", M = CT_MSG[msgLang] || CT_MSG.ko;
      const log = { at: new Date().toISOString(), via, by: (ME.email || "").toLowerCase(), ver: ct.ver, lang };
      if (via === "download" || via === "share") {
        if (via === "share" && navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: M.subj(name), text: M.body(c.person, name, "") + (G ? cgNoteTxt(msgLang, gSup) : "") }); } catch (e) { if (e.name === "AbortError") { busy(false); if (w) w.close(); return; } throw e; }
        } else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      } else {
        const path = `contract/${id.replace(":", "-")}/${Date.now().toString(36)}.pdf`;
        const up = await sb.storage.from("files").upload(path, blob, { contentType: "application/pdf", upsert: false });
        if (up.error) throw Object.assign(new Error(/bucket|not found/i.test(up.error.message) ? "비공개 저장소가 아직 없어요. Supabase에서 supabase/files.sql을 먼저 실행해 주세요" : up.error.message), { keep: true });
        const sg = await sb.storage.from("files").createSignedUrl(path, CT_LINK_DAYS * 86400, { download: fname }); if (sg.error) throw sg.error;
        const text = M.body(c.person, name, sg.data.signedUrl) + (G ? cgNoteTxt(msgLang, gSup) : ""); log.path = path;
        if (via === "zalo") {
          try { await navigator.clipboard.writeText(text); } catch (e) {}
          if (w) w.location = zaloUrl(c.zalo); else window.open(zaloUrl(c.zalo), "_blank");
          log.to = c.zalo; toast("메시지를 복사했어요 📋 잘로 대화창에 붙여넣기(Ctrl+V)만 하세요", 6000);
        } else {
          log.to = c.email; location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(M.subj(name))}&body=${encodeURIComponent(text)}`;
          toast("메일 앱이 열렸어요. 내용을 확인하고 보내기를 누르세요 ✉️", 6000);
        }
      }
      c.sends = [...(c.sends || []), log].slice(-30); await persist(); drawLog();
    } catch (e) { if (w) w.close(); dbErr(e, "계약서 보내기"); }
    busy(false);
  });
  d.querySelector("[data-es]").onclick = async () => {
    draw();
    if (typeof esCreate !== "function") { toast("전자서명 기능을 불러오는 중이에요 · 잠시 뒤 다시 눌러 주세요"); return; }
    const nm = c.legalName || s.name.vi || s.name.en || s.name.ko;
    await persist();
    if (G && !gSel.size) { toast("적용할 업체를 하나 이상 골라 주세요"); return; }
    esCreate({ shopId: G ? null : id, group: G ? { id: G.id, shopIds: gShops.filter(x => gSel.has(x)), sup: gSup } : null, ctype, review: ctype === "intro" && rvOn, hl: hlOn, repEmpty: !String(c.rep || "").trim(), name: nm, lang, html: cur.miss ? cur.html : cur.html.replace(/<mark class="ct-miss">([\s\S]*?)<\/mark>/g, "$1"), rate, miss: cur.miss, brackets: cur.brackets, c });
  };
  draw(); drawLog();
  if (typeof esBadge === "function") esBadge(id).then(h => { const e = d.querySelector("#ctEs"); if (h && e) { e.innerHTML = h; const g = e.querySelector("[data-es-go]"); if (g) g.onclick = ev => { ev.preventDefault(); d.remove(); showTab("esign"); }; } });
}
