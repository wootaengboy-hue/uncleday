/* 업체 연락 수단 읽기 (엉클데이 직원 · 관리자 전용 화면에서만 써요)
   업체 계약 정보 '카카오톡 / 기타 메신저' 칸에 적힌 글자 → [열기] 버튼 목록
   - 이 파일은 읽는 규칙만 있고 업체 연락처 · 번호를 담지 않아요. 값은 관리자(full)가 shop_private 에서 읽어 와서 이 함수에 넘겨요
   - 열기만 하고 메시지를 보내지 않아요 · 모든 링크는 noopener noreferrer (엉클데이 주소가 업체에 안 넘어가요)
   - 알아보지 못한 글자는 그대로 보여 주고 [복사] 버튼만 (잘못된 곳을 열지 않기) */
(function () {
  "use strict";
  var ORDER = ["kakao", "whatsapp", "zalo", "line", "telegram", "instagram", "tiktok", "wechat", "facebook", "web", "etc"];
  var NAME = { kakao: "카톡", whatsapp: "왓츠앱", zalo: "잘로", line: "라인", telegram: "텔레그램", wechat: "위챗", instagram: "인스타", tiktok: "틱톡", facebook: "페이스북", web: "홈페이지", etc: "기타" };
  var BTN = { kakao: "카톡 열기", whatsapp: "왓츠앱 열기", zalo: "잘로 열기", line: "라인 열기", telegram: "텔레그램 열기", wechat: "위챗 열기", instagram: "인스타 열기", tiktok: "틱톡 열기", facebook: "페이스북 열기", web: "홈페이지 열기" };
var ARIA = { kakao: "카카오톡 열기", whatsapp: "왓츠앱 열기", zalo: "잘로 열기", line: "라인 열기", telegram: "텔레그램 열기", wechat: "위챗 열기", instagram: "인스타그램 열기", tiktok: "틱톡 열기", facebook: "페이스북 열기", web: "홈페이지 열기" };
/* 앱 심볼: simple-icons (CC0) 의 path 를 그대로 (늘리거나 색을 바꾸지 않아요) · 외부 요청 없음 · 해당 서비스로 연결하는 버튼에만 써요 (엉클데이 로고 · 홍보물에 섞지 않기) */
var IC = {
  kakao: "M22.125 0H1.875C.8394 0 0 .8394 0 1.875v20.25C0 23.1606.8394 24 1.875 24h20.25C23.1606 24 24 23.1606 24 22.125V1.875C24 .8394 23.1606 0 22.125 0zM12 18.75c-.591 0-1.1697-.0413-1.7317-.1209-.5626.3965-3.813 2.6797-4.1198 2.7225 0 0-.1258.0489-.2328-.0141s-.0876-.2282-.0876-.2282c.0322-.2198.8426-3.0183.992-3.5333-2.7452-1.36-4.5701-3.7686-4.5701-6.5135C2.25 6.8168 6.6152 3.375 12 3.375s9.75 3.4418 9.75 7.6875c0 4.2457-4.3652 7.6875-9.75 7.6875zM8.0496 9.8672h-.8777v3.3417c0 .2963-.2523.5372-.5625.5372s-.5625-.2409-.5625-.5372V9.8672h-.8777c-.3044 0-.552-.2471-.552-.5508s.2477-.5508.552-.5508h2.8804c.3044 0 .552.2471.552.5508s-.2477.5508-.552.5508zm10.9879 2.9566a.558.558 0 0 1 .108.4167.5588.5588 0 0 1-.2183.371.5572.5572 0 0 1-.3383.1135.558.558 0 0 1-.4493-.2236l-1.3192-1.7479-.1952.1952v1.2273a.5635.5635 0 0 1-.5627.5628.563.563 0 0 1-.5625-.5625V9.3281c0-.3102.2523-.5625.5625-.5625s.5625.2523.5625.5625v1.209l1.5694-1.5694c.0807-.0807.1916-.1252.312-.1252.1404 0 .2814.0606.3871.1661.0985.0984.1573.2251.1654.3566.0082.1327-.036.2542-.1241.3425l-1.2818 1.2817 1.3845 1.8344zm-8.3502-3.5023c-.095-.2699-.3829-.5475-.7503-.5557-.3663.0083-.6542.2858-.749.5551l-1.3455 3.5415c-.1708.5305-.0217.7272.1333.7988a.8568.8568 0 0 0 .3576.0776c.2346 0 .4139-.0952.4678-.2481l.2787-.7297 1.7152.0001.2785.7292c.0541.1532.2335.2484.4681.2484a.8601.8601 0 0 0 .3576-.0775c.1551-.0713.3041-.2681.1329-.7999l-1.3449-3.5398zm-1.3116 2.4433l.5618-1.5961.5618 1.5961H9.3757zm5.9056 1.3836c0 .2843-.2418.5156-.5391.5156h-1.8047c-.2973 0-.5391-.2314-.5391-.5156V9.3281c0-.3102.2576-.5625.5742-.5625s.5742.2523.5742.5625v3.3047h1.1953c.2974 0 .5392.2314.5392.5156z",
  whatsapp: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
  facebook: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  zalo: "M12.49 10.2722v-.4496h1.3467v6.3218h-.7704a.576.576 0 01-.5763-.5729l-.0006.0005a3.273 3.273 0 01-1.9372.6321c-1.8138 0-3.2844-1.4697-3.2844-3.2823 0-1.8125 1.4706-3.2822 3.2844-3.2822a3.273 3.273 0 011.9372.6321l.0006.0005zM6.9188 7.7896v.205c0 .3823-.051.6944-.2995 1.0605l-.03.0343c-.0542.0615-.1815.206-.2421.2843L2.024 14.8h4.8948v.7682a.5764.5764 0 01-.5767.5761H0v-.3622c0-.4436.1102-.6414.2495-.8476L4.8582 9.23H.1922V7.7896h6.7266zm8.5513 8.3548a.4805.4805 0 01-.4803-.4798v-7.875h1.4416v8.3548H15.47zM20.6934 9.6C22.52 9.6 24 11.0807 24 12.9044c0 1.8252-1.4801 3.306-3.3066 3.306-1.8264 0-3.3066-1.4808-3.3066-3.306 0-1.8237 1.4802-3.3044 3.3066-3.3044zm-10.1412 5.253c1.0675 0 1.9324-.8645 1.9324-1.9312 0-1.065-.865-1.9295-1.9324-1.9295s-1.9324.8644-1.9324 1.9295c0 1.0667.865 1.9312 1.9324 1.9312zm10.1412-.0033c1.0737 0 1.945-.8707 1.945-1.9453 0-1.073-.8713-1.9436-1.945-1.9436-1.0753 0-1.945.8706-1.945 1.9436 0 1.0746.8697 1.9453 1.945 1.9453z",
  line: "M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314",
  telegram: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z",
  instagram: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"
};
var IC_TT = "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z";
  var BRAND = { tiktok: "#000000", kakao: "#191919", whatsapp: "#25D366", facebook: "#1877F2", zalo: "#0068FF", line: "#06C755", telegram: "#26A5E4", instagram: "#E4405F" };
  IC.tiktok = IC_TT;
  var LABEL = [
    ["kakao", /카톡|카카오|kakao/i], ["whatsapp", /왓츠앱|왓스앱|와츠앱|whats\s*app|(^|[^a-z])wa([^a-z]|$)/i],
    ["zalo", /잘로|zalo/i], ["line", /라인|(^|[^a-z])line([^a-z]|$)/i], ["telegram", /텔레그램|telegram/i],
    ["wechat", /위챗|wechat|weixin/i], ["instagram", /인스타|instagram/i], ["tiktok", /틱톡|tiktok/i]
  ];
  var HOST = [
    ["kakao", /(?:open|pf)\.kakao\.com/i], ["whatsapp", /(?:wa\.me|api\.whatsapp\.com|whatsapp\.com)/i], ["zalo", /zalo\.me/i],
    ["line", /line\.me/i], ["telegram", /(?:^|\/\/|\.)t\.me\/|telegram\.me/i], ["instagram", /instagram\.com/i], ["tiktok", /tiktok\.com/i], ["wechat", /weixin\.qq\.com|wechat\.com/i], ["facebook", /(?:facebook|fb)\.com|fb\.me/i]
  ];
  var URL_RE = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:open\.kakao\.com|pf\.kakao\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com|zalo\.me|line\.me|t\.me|telegram\.me|instagram\.com|tiktok\.com|weixin\.qq\.com|wechat\.com|facebook\.com|fb\.com|fb\.me)\/[^\s,;|·]*/i;
  var SAFE = /^[A-Za-z0-9._~:\/?#@!$&'()*+=%-]+$/;
  var SPLIT = /[\n\r,;|·]+|\s\/\s|\s+(?=(?:카톡|카카오|kakao|왓츠앱|왓스앱|와츠앱|whatsapp|잘로|zalo|라인|텔레그램|telegram|위챗|wechat|인스타|instagram|틱톡|tiktok)\s*[:：]?\s*[\s+0-9h@])/i;

  function intl(num) {            // 번호 → 국제번호 숫자만 (애매하면 "")
    var s = String(num || "").replace(/\(0\)/g, "");
    var plus = /^\s*\+/.test(s), d = s.replace(/\D/g, "");
    if (!d) return "";
    if (plus) { if (d.indexOf("840") === 0 && d.length === 12) d = "84" + d.slice(3); }   // +84 090… 처럼 0 이 한 번 더 들어간 경우
    else if (d.indexOf("00") === 0) d = d.slice(2);
    else if (d.charAt(0) === "0") d = "84" + d.slice(1);
    else if (d.indexOf("84") === 0) { /* 이미 국제번호 */ }
    else return "";
    return d.length >= 10 && d.length <= 15 ? d : "";
  }
  function local(d) { return d.indexOf("84") === 0 ? "0" + d.slice(2) : d; }   // 잘로는 베트남 번호를 0 으로 시작하는 형태로

  function fixUrl(u) {
    u = String(u || "").replace(/[)\].,;]+$/, "");
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    u = u.replace(/^http:/i, "https:");
    return SAFE.test(u) ? u : "";
  }
  // 인스타 · 틱톡 주소는 추적 글자(?igsh=… 등)를 지워요 (틱톡 짧은 주소 포함)
  function socialUrl(u) { return fixUrl(String(u || "").replace(/[?#].*$/, "")); }
  // 아이디(@handle) → 열기 주소 (글자 규칙을 지킨 것만 · 번호처럼 보이는 숫자만의 긴 글자는 거부)
  function handleUrl(kind, seg) {
    var t = String(seg || "").replace(/인스타그램|인스타|instagram|틱톡|tiktok/ig, " ").replace(/[:：]/g, " ").trim().split(/\s+/)[0] || "";
    t = t.replace(/^@+/, "");
    if (!t || /^\d{8,}$/.test(t)) return "";
    if (kind === "instagram") return /^[A-Za-z0-9._]{1,30}$/.test(t) ? "https://www.instagram.com/" + t + "/" : "";
    if (kind === "tiktok") return /^[A-Za-z0-9._]{2,24}$/.test(t) ? "https://www.tiktok.com/@" + t : "";
    return "";
  }
  // 페이스북: profile.php?id=숫자 만 물음표 글자를 남기고 나머지는 추적 글자를 지워요
  function fbUrl(u) {
    var id = String(u || "").match(/profile\.php\?(?:[^#]*&)?id=(\d+)/i);
    return id ? fixUrl(String(u).replace(/[?#].*$/, "") + "?id=" + id[1]) : socialUrl(u);
  }
  function fbHandle(seg) {
    var t = String(seg || "").replace(/페이스북|facebook|fb/ig, " ").replace(/[:：]/g, " ").trim().split(/\s+/)[0] || "";
    t = t.replace(/^@+/, "");
    return /^[A-Za-z0-9.]{5,50}$/.test(t) && !/^\d{8,}$/.test(t) ? "https://www.facebook.com/" + t : "";
  }
  // 라인: @공식계정 · 개인 아이디 → 친구 추가 주소
  function lineHandle(seg) {
    var t = String(seg || "").replace(/라인|line/ig, " ").replace(/[:：]/g, " ").trim().split(/\s+/)[0] || "";
    if (/^@[A-Za-z0-9._-]{3,20}$/.test(t)) return "https://line.me/R/ti/p/" + t;
    return /^[A-Za-z0-9._-]{4,20}$/.test(t) && !/^\d{8,}$/.test(t) ? "https://line.me/R/ti/p/~" + t : "";
  }
  // 홈페이지: https 주소나 도메인(점이 있고 공백 없음)만
  function webUrl(raw) {
    var t = String(raw || "").trim().split(/\s+/)[0] || "";
    if (!t || (!/^https?:\/\//i.test(t) && !/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t))) return "";
    return fixUrl(t);
  }
  function kakaoUrl(u) {
    var ch = u.match(/pf\.kakao\.com\/(_[A-Za-z0-9]+)/i), op = u.match(/open\.kakao\.com\/o\/[A-Za-z0-9]+/i);
    return ch ? "https://pf.kakao.com/" + ch[1] + "/chat" : op ? "https://" + op[0] : "";
  }

  // raw: 칸에 적힌 글자 · opts.bare: 이름표 없이 번호만 있을 때 어떤 수단으로 볼지 ("zalo" 처럼 · 없으면 복사만)
  function parse(raw, opts) {
    opts = opts || {};
    var out = [], seen = {}, pfx = opts.bare === "kakao_id" ? "kakao" : opts.bare === "wechat" ? "wechat" : "";
    if (opts.bare === "web") {   // 홈페이지 칸: 주소 하나
      var wu = webUrl(raw), wt = String(raw || "").trim();
      return !wt ? [] : [wu ? { kind: "web", href: wu, text: wt, label: BTN.web } : { kind: "etc", href: "", text: wt, label: "복사", pfx: "" }];
    }
    String(raw || "").split(SPLIT).forEach(function (seg) {
      seg = (seg || "").trim(); if (!seg) return;
      var kind = "", href = "", m = seg.match(URL_RE);
      if (m) {
        for (var i = 0; i < HOST.length; i++) if (HOST[i][1].test(m[0])) { kind = HOST[i][0]; break; }
        if (kind === "facebook" && opts.bare !== "facebook") kind = "";   // 페이스북은 전용 칸에서만 열어요 (카톡 칸에 섞인 것은 예전처럼 복사만)
        href = !kind ? "" : kind === "kakao" ? kakaoUrl(m[0]) : kind === "facebook" ? fbUrl(m[0]) : (kind === "instagram" || kind === "tiktok") ? socialUrl(m[0]) : fixUrl(m[0]);
        if (m.index > 0 && /[a-z0-9.-]/i.test(seg.charAt(m.index - 1))) { kind = ""; href = ""; }   // evilinstagram.com 처럼 다른 주소 안에 낀 것은 열지 않아요
      } else {
        for (var j = 0; j < LABEL.length; j++) if (LABEL[j][1].test(seg)) { kind = LABEL[j][0]; break; }
        var nm = seg.match(/\+?\d[\d\s().-]{7,}\d/);
        var num = nm ? intl(nm[0]) : "";
        if (!kind && num && opts.bare) kind = opts.bare;
        if (kind === "whatsapp" && num) href = "https://wa.me/" + num;
        else if (kind === "zalo" && num) href = "https://zalo.me/" + local(num);
        else if (kind === "instagram" || kind === "tiktok") href = handleUrl(kind, seg);
        else if (kind === "line") href = lineHandle(seg);
        if (!kind && !href && (opts.bare === "instagram" || opts.bare === "tiktok")) { var hu = handleUrl(opts.bare, seg); if (hu) { kind = opts.bare; href = hu; } }   // 전용 칸: 아이디만 써도 돼요
        if (!kind && !href && opts.bare === "facebook") { var fu = fbHandle(seg); if (fu) { kind = "facebook"; href = fu; } }
        if (!kind && !href && opts.bare === "line") { var lu = lineHandle(seg); if (lu) { kind = "line"; href = lu; } }
      }
      if (!kind || !href) { kind = kind || "etc"; href = ""; }
      var key = href || ("c:" + seg);
      if (seen[key]) return; seen[key] = 1;
      out.push({ kind: href ? kind : "etc", href: href, text: seg, label: href ? BTN[kind] : "복사", pfx: href ? "" : pfx });   // pfx: 전용 칸(위챗 · 카톡 아이디) 복사 칩에 붙일 채널 이름
    });
    out.sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind); });
    return out;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // 앱 심볼 (장식이라 aria-hidden · 버튼 글자는 그대로 · 20px / 모바일 18px)
  function icon(kind) {
    if (kind === "web") return '<span class="udct-ic" aria-hidden="true" style="font-size:16px;line-height:20px;text-align:center">🌐</span>';
    var d = IC[kind]; if (!d) return "";
    var inner = kind === "kakao"
      ? '<rect x=".6" y=".6" width="22.8" height="22.8" rx="1.4" fill="#191919"/><path fill="#FEE500" d="' + d + '"/>'   // 노란 타일 + 검정 말풍선
      : '<path fill="' + BRAND[kind] + '" d="' + d + '"/>';
    return '<svg class="udct-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' + inner + "</svg>";
  }
  // 열기 버튼 하나: kind 앱 심볼 + 글자 (cls 는 화면별 모양 클래스 · msgSrc 가 있으면 열 때 그 요소의 글(업체 알림 문구)을 클립보드에 복사)
  function link(kind, href, text, o) {
    o = o || {};
    return '<a class="' + (o.cls || "") + ' udct udct-' + kind + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="' + esc(ARIA[kind] || text) + '"' + (o.msgSrc ? ' data-udct-msg="' + esc(o.msgSrc) + '"' : "") + (o.title ? ' title="' + esc(o.title) + '"' : "") + ">" + icon(kind) + "<span>" + esc(text) + "</span></a>";
  }
  // o.short: 짧은 글자 (아이콘 + 이름만 · "열기" 는 뺌 · 복사 칩은 12자까지) — 직원 줄처럼 좁은 곳용
  var SHORT = { web: "홈페이지", kakao: "카톡", whatsapp: "왓츠앱", zalo: "잘로", line: "라인", telegram: "텔레그램", wechat: "위챗", instagram: "인스타", tiktok: "틱톡", facebook: "페이스북" };
  function html(items, o) {
    o = o || {};
    return items.map(function (it) {
      if (it.href) return link(it.kind, it.href, o.short && SHORT[it.kind] ? SHORT[it.kind] : it.label, { cls: o.cls, msgSrc: o.msgSrc, title: it.text });
      var lim = o.short ? 12 : 24, pre = it.pfx && NAME[it.pfx] ? NAME[it.pfx] + " " : "";
      return '<button type="button" class="' + (o.cls || "") + ' udct udct-etc" data-udct-copy="' + esc(it.text) + '" title="' + esc(it.text) + '"><span aria-hidden="true">📋</span><span>복사 · ' + esc(pre + (it.text.length > lim ? it.text.slice(0, lim - 1) + "…" : it.text)) + "</span></button>";
    }).join("");
  }
  // 버튼 모양 (한 곳에서): 둥근 모양 · 높이 일정 · 글자는 남색(4.5:1 이상) · 카톡만 노랑 · 나머지는 연한 브랜드 색 배경 + 브랜드 색 테두리
  if (!document.getElementById("udct-css")) {
    var st = document.createElement("style"); st.id = "udct-css";
    st.textContent = ".udct.udct{display:inline-flex;align-items:center;gap:8px;min-height:38px;box-sizing:border-box;max-width:100%;padding:6px 12px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#12284C;font-family:inherit;font-size:13px;font-weight:700;line-height:1.2;text-decoration:none;cursor:pointer;white-space:nowrap;vertical-align:middle}"
      + ".udct.udct>span:last-child{overflow:hidden;text-overflow:ellipsis}.udct.udct:hover{color:#12284C;filter:brightness(.96)}.udct.udct:focus-visible{outline:3px solid #12284C;outline-offset:2px}"
      + ".udct-ic{flex:none;width:20px;height:20px;display:block}@media(max-width:600px){.udct-ic{width:18px;height:18px}.udct.udct{padding:6px 10px}}"
      + ".udct.udct-kakao{background:#FEE500;border-color:#FEE500;color:#191919}.udct.udct-whatsapp{background:#E9FBF0;border-color:#25D366}.udct.udct-zalo{background:#E8F1FF;border-color:#0068FF}"
      + ".udct.udct-line{background:#E6F9EE;border-color:#06C755}.udct.udct-telegram{background:#E7F5FC;border-color:#26A5E4}.udct.udct-instagram{background:#FDECF0;border-color:#E4405F}.udct.udct-tiktok{background:#F3F3F3;border-color:#111}.udct.udct-facebook{background:#fff;border-color:#1877F2;color:#0F4FB8}";
    document.head.appendChild(st);
  }

  function say(t) {
    if (typeof window.toast === "function") { window.toast(t); return; }
    var d = document.createElement("div");
    d.textContent = t; d.setAttribute("role", "status");
    d.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#0e2843;color:#fff;padding:10px 16px;border-radius:12px;font:600 14px/1.4 sans-serif;z-index:99999;max-width:90vw;text-align:center";
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (ok, no) {
      try { var a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); ok(); } catch (e) { no(e); }
    });
  }
  document.addEventListener("click", function (e) {
    var cp = e.target.closest && e.target.closest("[data-udct-copy]");
    if (cp) { e.preventDefault(); copyText(cp.getAttribute("data-udct-copy")).then(function () { say("복사했어요"); }, function () { window.prompt("복사해서 쓰세요", cp.getAttribute("data-udct-copy")); }); return; }
    var a = e.target.closest && e.target.closest("a[data-udct-msg]");
    if (a) {   // 열 때 업체 알림 문구를 복사만 해요 (채팅창에 붙여 넣으세요 · 자동으로 보내지 않아요)
      var src = document.getElementById(a.getAttribute("data-udct-msg")), t = src ? src.textContent : "";
      if (t) copyText(t).then(function () { say("문구가 복사됐어요. 채팅창에 붙여 넣으세요"); }, function () {});
    }
  });

  // 여러 칸(카톡 / 기타 칸 + 잘로 칸)을 한 목록으로: 같은 주소는 한 번만 · 순서는 카톡 → 왓츠앱 → 잘로 → 라인 → 텔레그램 → 기타
  function all(list) {
    var seen = {}, out = [];
    list.forEach(function (p) { parse(p[0], p[1]).forEach(function (it) { var k = it.href || ("c:" + it.text); if (!seen[k]) { seen[k] = 1; out.push(it); } }); });
    return out.sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind); });
  }
  // 입력 검사: 열 수 없는 형식이면 안내 글을 돌려줘요 (저장은 막지 않아요 · 빈칸 · 위챗 · 카톡 아이디는 늘 통과)
  var HINT = { whatsapp: "번호를 +84…나 0으로 시작하게 적어 주세요", zalo: "번호를 +84…나 0으로 시작하게 적거나 zalo.me 주소로 적어 주세요", line: "@공식계정이나 아이디, 또는 line.me 주소로 적어 주세요",
    instagram: "@아이디나 instagram.com 주소로 적어 주세요", tiktok: "@아이디나 tiktok.com 주소로 적어 주세요", facebook: "페이지 주소나 @이름으로 적어 주세요", web: "https:// 로 시작하는 주소나 도메인으로 적어 주세요" };
  function check(kind, raw) {
    if (!String(raw || "").trim() || kind === "wechat" || kind === "kakao_id" || !HINT[kind]) return "";
    var its = parse(raw, { bare: kind });
    return its.some(function (x) { return x.href; }) ? "" : (NAME[kind] || kind) + ": 열 수 없는 형식이라 복사만 돼요 · " + HINT[kind];
  }
  // 한 업체의 연락 채널을 한 목록으로 (업체 페이지 직원 줄 · 업체 편집 열기 확인 줄 · 예약 상세 [업체에 알리기]가 모두 이 함수 하나를 써요)
  //   ct: shop_private.contract (관리자만 읽는 값) · src: shop_sources 의 {web, fb} (없으면 null) · o.phone: 전화 칸 번호를 왓츠앱 · 잘로 후보로도 (이미 그 채널이 열려 있으면 안 더해요)
  //   순서는 늘 같아요: 카톡 → 왓츠앱 → 잘로 → 라인 → 텔레그램 → 인스타 → 틱톡 → 위챗 → 페이스북 → 홈페이지 → 복사 칩 · 같은 주소는 한 번만
  var CHF = [["kakao_id", "kakao_id"], ["whatsapp", "whatsapp"], ["zalo", "zalo"], ["line", "line"], ["wechat", "wechat"], ["instagram", "instagram"], ["tiktok", "tiktok"], ["facebook", "facebook"], ["web", "web"]];
  function normU(u) { return String(u || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^(www|m|web|mobile)\./, "").replace(/[?#].*$/, "").replace(/\/+$/, ""); }
  function channels(ct, src, o) {
    ct = ct || {}; src = src || {}; o = o || {};
    var list = [[ct.kakao]];
    CHF.forEach(function (k) { list.push([ct[k[0]], { bare: k[1] }]); });
    list.push([src.fb, { bare: "facebook" }], [src.web, { bare: "web" }]);
    var its = all(list);
    if (o.phone) {
      var ph = String(ct.phone || "").split(/[,\/·]/)[0].trim();
      if (ph) ["whatsapp", "zalo"].forEach(function (k) {
        if (its.some(function (x) { return x.kind === k && x.href; })) return;
        parse(ph, { bare: k }).forEach(function (x) { if (x.href && !its.some(function (y) { return y.href === x.href; })) its.push(x); });
      });
    }
    var opened = {};
    its = its.filter(function (x) {   // 끝의 / · www · 추적 글자만 다른 같은 주소는 하나만 (먼저 나온 것을 남겨요)
      if (!x.href) return true;
      var k = normU(x.href); if (opened[k]) return false; opened[k] = 1; return true;
    });
    its = its.filter(function (x) {   // 같은 주소가 복사 칩으로 또 있으면 하나만
      if (x.href) return true;
      var m = String(x.text || "").match(/(?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}\/[^\s,;|·]*/i);
      return !(m && opened[normU(m[0])]);
    });
    return its.sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind); });
  }
  // 연락 수단이 하나라도 있나 (전화 · 이메일 포함)
  function hasAny(ct) { ct = ct || {}; return ["phone", "email", "kakao", "kakao_id", "whatsapp", "zalo", "line", "wechat", "instagram", "tiktok", "facebook", "web"].some(function (k) { return String(ct[k] || "").trim(); }); }
  window.UDCT = { parse: parse, all: all, check: check, channels: channels, hasAny: hasAny, html: html, link: link, icon: icon, intl: intl, NAME: NAME };
})();
