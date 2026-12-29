/* 🌐 관리자 번역기 (머리글 🌐 버튼) — 관리자(full)만 · 현장 영업 계정에는 버튼이 없어요
 * 한국어 ↔ 베트남어(기본) · 영어 · 중국어 · 일본어 · [번역]을 누를 때만 번역해요 (글자를 칠 때마다 부르지 않아요)
 * 서버: Edge Function 'tr-text' (구글 번역 Basic) · 한도 universe173 · 입력한 글은 저장하지 않아요 (이 브라우저 메모리에만 잠깐)
 * 전화번호 · 이메일 · 주소(URL) · @아이디 · 예약번호는 보내기 전에 [#1] 로 가렸다가 결과에 되돌려 넣어요
 * 창: PC = 끌어서 옮기는 작은 창 · 900px 이하 = 아래에서 올라오는 시트 · 탭을 옮겨도 열려 있어요 */
const TR = { open: false, dir: "auto", busy: false, cache: new Map(), last: null, usage: null, limit: false, nokey: false };
const TR_DIRS = { auto: ["자동", null, null], "ko-vi": ["한→베", "ko", "vi"], "vi-ko": ["베→한", "vi", "ko"], "ko-en": ["한→영", "ko", "en"], "en-ko": ["영→한", "en", "ko"], "ko-zh": ["한→중", "ko", "zh-CN"], "ko-ja": ["한→일", "ko", "ja"] };
const TR_NAME = { ko: "한국어", vi: "베트남어", en: "영어", "zh-CN": "중국어", ja: "일본어" };
// 업체에 자주 보내는 문구 (한국어 · 베트남어 짝 · 번역 비용 없음 · 복사만) — 예약 정보가 채워지는 안내문은 예약 상세의 [업체에 알리기]를 써요
const TR_PH = [
  ["예약 가능한지 확인 부탁드립니다.", "Vui lòng kiểm tra giúp xem còn lịch đặt không ạ."],
  ["확인해 주셔서 감사합니다.", "Cảm ơn anh/chị đã xác nhận ạ."],
  ["손님이 조금 늦을 수 있어요.", "Khách có thể đến muộn một chút ạ."],
  ["시간을 바꾸고 싶어 해요. 가능한 시간을 알려 주세요.", "Khách muốn đổi giờ. Vui lòng cho biết khung giờ còn trống ạ."],
  ["예약을 취소해야 해요.", "Khách cần hủy lịch đặt ạ."],
  ["가격과 소요 시간을 다시 확인 부탁드립니다.", "Vui lòng xác nhận lại giá và thời gian thực hiện ạ."],
  ["인원이 바뀌었어요.", "Số lượng khách đã thay đổi ạ."],
  ["손님이 도착했어요.", "Khách đã đến nơi ạ."],
];
// 연락처 가리기: 원문 → 자리표시 [#n] · 되돌릴 표를 같이 돌려줘요
function trMask(t) {
  const map = []; const put = m => { map.push(m); return `[#${map.length}]`; };
  t = t.replace(/https?:\/\/[^\s<>"]+|www\.[^\s<>"]+/gi, put)
       .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, put)
       .replace(/\bUD-\d{4}-\d{4}\b/g, put)
       .replace(/(^|[\s(])(@[\w.]{3,})/g, (a, p, id) => p + put(id))
       .replace(/\+?\d[\d\s().-]{6,}\d/g, put);
  return { text: t, map };
}
function trUnmask(t, map) {
  const seen = new Set();
  const out = t.replace(/\[\s*#\s*(\d+)\s*\]/g, (a, n) => { const v = map[+n - 1]; if (v == null) return a; seen.add(+n); return v; });
  return { text: out, lost: map.length - seen.size };
}
// 입력 글자로 방향 짐작 (자동): 한글 → 한→베 · 베트남어 글자 → 베→한 · 그 밖 → 한국어로
function trGuess(t) {
  if (/[가-힣]/.test(t)) return ["ko", "vi"];
  if (/[ăâđêôơưĂÂĐÊÔƠƯạảãáàậẩẫấầặẳẵắằẹẻẽéèệểễếềịỉĩíìọỏõóòộổỗốồợởỡớờụủũúùựửữứừỵỷỹýỳ]/i.test(t)) return ["vi", "ko"];
  return [null, "ko"];
}
function trGoogleUrl(from, to, masked) {
  return "https://translate.google.com/?sl=" + encodeURIComponent(from || "auto") + "&tl=" + encodeURIComponent(to || "ko") + "&text=" + encodeURIComponent((masked || "").slice(0, 1500)) + "&op=translate";
}
async function trCall(text, from, to) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPA.url}/functions/v1/tr-text`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPA.key, Authorization: "Bearer " + (session ? session.access_token : SUPA.key) }, body: JSON.stringify({ text, from: from || undefined, to }) });
  const j = await r.json().catch(() => ({})); j._status = r.status; return j;
}
const trEl = id => document.getElementById(id);
function trBuild() {
  const d = document.createElement("div"); d.id = "trPanel"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "번역기"); d.hidden = true;
  d.innerHTML = `<div class="tr-h" id="trDrag"><b>🌐 번역기</b><span class="tr-us" id="trUs"></span><button type="button" class="tr-x" id="trClose" aria-label="번역기 닫기">✕</button></div>
  <div class="tr-b">
    <div class="tr-dir" id="trDir">${["auto", "ko-vi", "vi-ko"].map(k => `<button type="button" class="chip" data-trd="${k}">${TR_DIRS[k][0]}</button>`).join("")}<select id="trMore" aria-label="다른 방향"><option value="">다른 방향 ▾</option>${["ko-en", "en-ko", "ko-zh", "ko-ja"].map(k => `<option value="${k}">${TR_DIRS[k][0]}</option>`).join("")}</select><button type="button" class="btn sm" id="trSwap" title="방향을 서로 바꾸고 결과를 입력칸으로" aria-label="언어 서로 바꾸기">⇄</button></div>
    <textarea id="trIn" rows="4" maxlength="3000" placeholder="번역할 글 (Ctrl+Enter = 번역)" aria-label="번역할 글"></textarea>
    <div class="tr-act"><button type="button" class="btn main" id="trGo">번역</button><span class="hint" id="trCnt">0 / 3,000</span><button type="button" class="btn sm" id="trClr">지우기</button></div>
    <div class="tr-out" id="trOut" aria-live="polite"><small class="hint">번역 결과가 여기에 나와요</small></div>
    <div class="tr-act"><button type="button" class="btn sm" id="trCopy" disabled>번역문 복사</button><a class="btn sm" id="trG" href="#" target="_blank" rel="noopener noreferrer">구글 번역으로 열기 ↗</a></div>
    <small class="hint tr-note">업체 · 손님 전화번호나 아이디는 넣지 않아도 돼요 (자동으로 가려져요). 입력한 글은 저장하지 않아요.</small>
    <details class="tr-ph"><summary>업체에 자주 보내는 문구 (한 · 베)</summary>${TR_PH.map((p, i) => `<div class="tr-p"><div><span>${esc(p[0])}</span><span class="vi">${esc(p[1])}</span></div><button type="button" class="btn sm" data-trp="${i}" data-m="vi">베 복사</button><button type="button" class="btn sm" data-trp="${i}" data-m="both">한+베</button></div>`).join("")}</details>
  </div>`;
  document.body.appendChild(d); return d;
}
function trDirSync() {
  document.querySelectorAll("[data-trd]").forEach(b => b.classList.toggle("on", b.dataset.trd === TR.dir));
  const m = trEl("trMore"); if (m) m.value = ["ko-en", "en-ko", "ko-zh", "ko-ja"].includes(TR.dir) ? TR.dir : "";
}
function trGLink() {
  const t = trEl("trIn").value, [f0, t0] = TR.dir === "auto" ? trGuess(t) : [TR_DIRS[TR.dir][1], TR_DIRS[TR.dir][2]];
  trEl("trG").href = trGoogleUrl(f0, t0, trMask(t).text);
}
function trSetOut(html, text) {
  trEl("trOut").innerHTML = html; trEl("trCopy").disabled = !text; TR.last = text || null;
}
function trUsage() { const e = trEl("trUs"); if (e) e.textContent = TR.usage ? `오늘 ${TR.usage.day.toLocaleString()}자` : ""; }
async function trRun() {
  if (TR.busy) return; const raw = trEl("trIn").value.trim(); if (!raw) return toast("번역할 글을 적어 주세요");
  let from, to; if (TR.dir === "auto") [from, to] = trGuess(raw); else [from, to] = [TR_DIRS[TR.dir][1], TR_DIRS[TR.dir][2]];
  const mk = trMask(raw), key = `${from}|${to}|${mk.text}`;
  trGLink();
  let res = TR.cache.get(key);
  if (!res) {
    TR.busy = true; trEl("trGo").disabled = true; trEl("trGo").textContent = "번역 중…"; trSetOut(`<small class="hint">번역 중…</small>`);
    let j; try { j = await trCall(mk.text, from, to); } catch (e) { j = { error: "연결하지 못했어요 · 인터넷을 확인해 주세요", code: "upstream" }; }
    TR.busy = false; trEl("trGo").disabled = false; trEl("trGo").textContent = "번역";
    if (j.usage && j.usage.day != null) { TR.usage = j.usage; trUsage(); }
    if (j.error) {
      const lim = j.code === "limit"; if (lim) TR.limit = true;
      trSetOut(`<div class="tr-err">${esc(j.error)}${lim ? ` · 아래 <b>구글 번역으로 열기</b>를 써 주세요` : j.code === "nokey" ? ` · 아래 <b>구글 번역으로 열기</b>는 지금도 쓸 수 있어요` : ""}</div>`);
      trEl("trG").classList.add("main"); return;
    }
    res = { text: j.text, detected: j.detected }; TR.cache.set(key, res); if (TR.cache.size > 50) TR.cache.delete(TR.cache.keys().next().value);
  }
  trEl("trG").classList.remove("main");
  const un = trUnmask(res.text, mk.map);
  const nm = TR_NAME[to] || to, dn = !from && res.detected ? (TR_NAME[res.detected] || res.detected) : null;
  trSetOut(`<div class="tr-res" lang="${esc(to)}">${esc(un.text)}</div><small class="hint">${dn ? esc(dn) + " → " : ""}${esc(nm)}${un.lost ? ` · <b style="color:#b91c1c">⚠ 가려 둔 연락처 ${un.lost}개가 결과에서 빠졌어요 · 원문을 확인해 주세요</b>` : ""}</small>`, un.text);
}
function trBind(d) {
  trEl("trClose").onclick = () => trToggle(false);
  d.querySelectorAll("[data-trd]").forEach(b => b.onclick = () => { TR.dir = b.dataset.trd; trDirSync(); trGLink(); });
  trEl("trMore").onchange = e => { if (e.target.value) { TR.dir = e.target.value; trDirSync(); trGLink(); } };
  trEl("trGo").onclick = trRun;
  const ta = trEl("trIn");
  ta.oninput = () => { trEl("trCnt").textContent = `${ta.value.length.toLocaleString()} / 3,000`; trGLink(); };
  ta.onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); trRun(); } };
  trEl("trClr").onclick = () => { ta.value = ""; ta.oninput(); trSetOut(`<small class="hint">번역 결과가 여기에 나와요</small>`); ta.focus(); };
  trEl("trCopy").onclick = async () => { if (!TR.last) return; try { await navigator.clipboard.writeText(TR.last); toast("번역문을 복사했어요"); } catch (e) { toast("복사하지 못했어요 · 결과 글자를 직접 눌러 복사해 주세요"); } };
  trEl("trSwap").onclick = () => {
    const sw = { "ko-vi": "vi-ko", "vi-ko": "ko-vi", "ko-en": "en-ko", "en-ko": "ko-en" }; if (sw[TR.dir]) TR.dir = sw[TR.dir];
    else if (TR.dir === "auto" && TR.last) { const f = trGuess(ta.value)[0]; TR.dir = f === "vi" ? "ko-vi" : "vi-ko"; }
    if (TR.last) { ta.value = TR.last; ta.oninput(); trSetOut(`<small class="hint">⇄ 방향을 바꿨어요 · [번역]을 눌러 주세요</small>`); }
    trDirSync(); trGLink();
  };
  d.querySelectorAll("[data-trp]").forEach(b => b.onclick = async () => { const p = TR_PH[+b.dataset.trp], txt = b.dataset.m === "vi" ? p[1] : p[0] + "\n" + p[1]; try { await navigator.clipboard.writeText(txt); toast("복사했어요"); } catch (e) { toast("복사하지 못했어요"); } });
  // 창 끌기 (PC 만 · 머리글을 잡고 옮겨요)
  const hd = trEl("trDrag"); let dr = null;
  hd.onpointerdown = e => { if (innerWidth <= 900 || e.target.closest("button")) return; const r = d.getBoundingClientRect(); dr = { x: e.clientX - r.left, y: e.clientY - r.top }; hd.setPointerCapture(e.pointerId); };
  hd.onpointermove = e => { if (!dr) return; d.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - dr.x)) + "px"; d.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - dr.y)) + "px"; d.style.right = "auto"; d.style.bottom = "auto"; };
  hd.onpointerup = () => { dr = null; };
  d.addEventListener("keydown", e => { if (e.key === "Escape") trToggle(false); });
}
function trToggle(on) {
  let d = trEl("trPanel"); if (!d) { d = trBuild(); trBind(d); trDirSync(); trUsage(); }
  TR.open = on === undefined ? !TR.open : !!on; d.hidden = !TR.open;
  const b = trEl("trBtn"); if (b) b.setAttribute("aria-expanded", String(TR.open));
  if (TR.open) { trGLink(); setTimeout(() => { if (innerWidth > 900) trEl("trIn").focus(); }, 50); } else if (b) b.focus();
}
window.trToggle = trToggle;
