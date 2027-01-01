// MCP 출력 공용 '연락처 가림' 함수 — Claude 에게 나가는 모든 글(문자열 값)에서 연락처 모양을 [연락처 가림] 으로 바꿔요
// - 순수 함수 (Deno · Node 어디서나 같게 동작) · 같은 규칙을 DB 쪽 mcp_scrub() (universe202) 도 써요
// - 날짜 · 시간 · 예약번호(UD-MMDD-NNNN) · UUID · 가격(₫ · 원 · 1.200.000)은 먼저 보호해서 안 가려요
export const MASK = '[연락처 가림]'

const PROTECT: RegExp[] = [
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,                                   // UUID
  /\bUD-\d{4}-\d{4}\b/gi,                                                                              // 예약번호
  /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?/g,          // 2027-01-05 · ISO 시각
  /\d{4}[/.]\d{1,2}[/.]\d{1,2}/g, /\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}(?![\d.-])/g,                         // 날짜 (점 · 슬래시)
  /\d{1,2}:\d{2}(?::\d{2})?/g,                                                                         // 14:00
  /[₫đĐ]\s?\d[\d.,]*\s?[KkMm]?/g, /\d[\d.,]*\s?[KkMm]?\s?(?:₫|đ|Đ|vnd|VND|원|만원)/g,                   // 가격
  /(?<![\w.])[1-9]\d{0,2}(?:\.\d{3}){2,}(?![\w.]*\d)/g,                                                // 1.200.000 (0 으로 시작하지 않는 점 묶음 = 가격)
]
const KW = '(?:(?<![A-Za-z])(?:kakao\\s?talk|kakao|zalo|whats\\s?app|line|wechat|telegram|facebook|instagram)(?![A-Za-z])|카카오톡|카카오|카톡|잘로|왓츠앱|왓쯔앱|와츠앱|라인|위챗|텔레그램|페이스북|페북|인스타그램|인스타)'
const TOK = '[A-Za-z0-9_.\\-+@]'
const RULES: Array<[RegExp, string]> = [
  [/[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+/g, MASK],                                                       // 이메일
  [/(?:https?:\/\/)?(?:[\w-]+\.)*(?:kakao\.com|kakaocdn\.net|zalo\.me|zaloapp\.com|wa\.me|whatsapp\.com|line\.me|lin\.ee|weixin\.qq\.com|wechat\.com|t\.me|telegram\.(?:me|org)|facebook\.com|fb\.com|fb\.me|m\.me|messenger\.com|instagram\.com)(?:[/?#]\S*)?/gi, MASK], // 메신저 · SNS 링크
  [new RegExp(`(${KW}\\s*(?:ID|아이디|계정|번호|채널)?\\s*[:：=]\\s*)${TOK}{3,}`, 'gi'), `$1${MASK}`],                       // 카톡 ID: abc123
  [new RegExp(`(${KW}\\s*(?:ID|아이디|계정|번호)\\s+)${TOK}{3,}`, 'gi'), `$1${MASK}`],                                     // 카톡 아이디 abc
  [new RegExp(`(${KW}\\s+)(?=${TOK}*\\d)${TOK}{3,}`, 'gi'), `$1${MASK}`],                                                  // 잘로 abc123 (숫자가 든 것만)
  [/(?<![\w.@])@[A-Za-z0-9_.]{3,}/g, MASK],                                                                                // @아이디
  [/(?<!\w)\(?\+?\d(?:[\s().\-]{0,2}\d){6,}/g, MASK],                                                                      // 전화번호 (숫자 7개 이상)
]
const pc = (i: number) => String.fromCharCode(0xe100 + i)
export function scrubText(s: string): string {
  if (!s) return s
  const held: string[] = []
  let t = s
  for (const re of PROTECT) t = t.replace(re, (m) => { held.push(m); return '\ue000' + pc(held.length - 1) + '\ue001' })
  for (const [re, to] of RULES) t = t.replace(re, to)
  return t.replace(/\ue000(.)\ue001/g, (_m, c: string) => held[c.charCodeAt(0) - 0xe100] ?? '')
}
// 값 안에 든 글이 아니라 '식별자'인 칸은 그대로 (토큰이 깨지면 안 돼요)
const SAFE_KEY = /^(id|confirm_token)$|_id$|_at$|_token$/
export function scrub<T>(v: T, key = ''): T {
  if (typeof v === 'string') return (SAFE_KEY.test(key) ? v : scrubText(v)) as unknown as T
  if (Array.isArray(v)) return v.map((x) => scrub(x, key)) as unknown as T
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, scrub(x, k)])) as unknown as T
  return v
}
