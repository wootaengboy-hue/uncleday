// 엉클데이 MCP 서버 (1단계: 읽기 + 문구 초안만)
// - 로그인한 관리자(full)의 토큰으로만 동작해요 (서비스 키 없음 · RLS 그대로)
// - 업체 · 손님 연락처 원본은 돌려주지 않아요 · 보내기 · 수정 도구 없음
// - 쓰기는 propose_reflect 하나뿐 · 제안만 남기고 사람이 승인해야 반영돼요 (universe200)
// - 배포: supabase functions deploy mcp --no-verify-jwt  (함수가 토큰을 직접 확인해요)
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@^2.0.0'
import { pipeline } from 'npm:@supabase/middleware@1'
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@1'
import { z } from 'npm:zod@^4.3.6'

const text = (o: unknown) => ({ content: [{ type: 'text' as const, text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] })
const clip = (s: unknown, n = 600) => (typeof s === 'string' && s.length > n ? s.slice(0, n) + '…' : s ?? null)

// deno-lint-ignore no-explicit-any
type Db = any

Deno.serve(
  pipeline(
    [withOAuthProtectedResource(), withSupabase({ auth: 'user' })],
    async (req: Request, { supabase }: { supabase: Db }) => {
      // 관리자(full) 만 — 그 밖의 계정은 도구가 아무것도 안 돌려줘요
      const { data: role } = await supabase.rpc('my_role')
      const isFull = role === 'full'
      const deny = () => text('관리자(full) 계정만 쓸 수 있어요.')

      const handler = createMcpHandler(() => {
        const server = new McpServer({ name: 'uncleday', version: '0.1.0' })
        const ro = { readOnlyHint: true }

        server.registerTool('whoami', { description: '지금 로그인한 계정의 권한을 보여 줘요', inputSchema: z.object({}), annotations: ro },
          async () => text({ role: role ?? null }))

        server.registerTool('list_inquiries', {
          description: '카톡 · 전화 등으로 받은 문의 기록 (최근 순 · 연락처 제외 · 테스트 제외)',
          inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20), days: z.number().int().min(1).max(90).default(14) }),
          annotations: ro,
        }, async ({ limit, days }: { limit: number; days: number }) => {
          if (!isFull) return deny()
          const since = new Date(Date.now() - days * 864e5).toISOString()
          const { data, error } = await supabase.from('inquiries')
            .select('id,asked_at,channel,country,shop_id,topics,body,result,booking_code,memo,wish_date,wish_people,wish_menu,is_test')
            .gte('asked_at', since).order('asked_at', { ascending: false }).limit(limit)
          if (error) throw new Error(error.message)
          return text((data ?? []).filter((r: Db) => !r.is_test).map((r: Db) => ({ ...r, is_test: undefined, body: clip(r.body), memo: clip(r.memo, 300) })))
        })

        server.registerTool('list_chat_notes', {
          description: '사이트 채팅 상담 기록 (최근 순 · 연락처 제외 · 테스트 제외)',
          inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20) }),
          annotations: ro,
        }, async ({ limit }: { limit: number }) => {
          if (!isFull) return deny()
          const { data, error } = await supabase.from('chat_notes')
            .select('thread_id,name,note,topics,result,booking_code,wish_date,wish_people,wish_menu,updated_at,is_test')
            .order('updated_at', { ascending: false }).limit(limit)
          if (error) throw new Error(error.message)
          return text((data ?? []).filter((r: Db) => !r.is_test).map((r: Db) => ({ ...r, is_test: undefined, note: clip(r.note, 1200) })))
        })

        server.registerTool('search_shops', {
          description: '업체 찾기 (이름 · 도시 · 분야 · 공개 여부 · 메뉴 수만 · 연락처 없음)',
          inputSchema: z.object({ query: z.string().min(1).max(60), limit: z.number().int().min(1).max(20).default(10) }),
          annotations: ro,
        }, async ({ query, limit }: { query: string; limit: number }) => {
          if (!isFull) return deny()
          const q = query.toLowerCase()
          const { data, error } = await supabase.from('shops').select('id,published,data').limit(1000)
          if (error) throw new Error(error.message)
          const hit = (data ?? []).filter((s: Db) => `${s.id} ${JSON.stringify(s.data?.name ?? '')} ${s.data?.city ?? ''}`.toLowerCase().includes(q)).slice(0, limit)
          return text(hit.map((s: Db) => ({
            id: s.id, published: s.published, name: s.data?.name ?? null, city: s.data?.city ?? null, cat: s.data?.cat ?? null,
            menus: Array.isArray(s.data?.menu) ? s.data.menu.length : 0, hours: s.data?.hours ?? null,
          })))
        })

        server.registerTool('shop_channels', {
          description: '업체에 어느 연락 수단이 있는지만 알려 줘요 (번호 · 주소 원본은 돌려주지 않아요)',
          inputSchema: z.object({ shop_id: z.string().min(1).max(80) }),
          annotations: ro,
        }, async ({ shop_id }: { shop_id: string }) => {
          if (!isFull) return deny()
          const { data, error } = await supabase.from('shop_private').select('contract').eq('shop_id', shop_id).maybeSingle()
          if (error) throw new Error(error.message)
          const c = data?.contract ?? {}
          const keys = ['zalo', 'whatsapp', 'kakao', 'line', 'wechat', 'email', 'phone']
          return text({ shop_id, has: Object.fromEntries(keys.map((k) => [k, !!String(c[k] ?? '').trim()])) })
        })

        // 제안 — 고객 기록에 '반영해 달라'는 요청만 남겨요. 실제 반영은 사람이 관리자 화면에서 승인해야 해요
        server.registerTool('propose_reflect', {
          description: '문의(또는 채팅 상담 기록)를 고객 기록에 반영하자는 제안을 남겨요. 바로 반영되지 않고 관리자가 화면에서 승인해야 해요',
          inputSchema: z.object({
            status: z.enum(['inquiry', 'booked', 'cancelled', 'visited']).describe('inquiry 문의중 · booked 예약 · cancelled 취소 · visited 방문 완료'),
            inquiry_id: z.string().uuid().optional(), thread_id: z.string().uuid().optional(),
            note: z.string().max(500).optional(),
          }),
        }, async ({ status, inquiry_id, thread_id, note }: Db) => {
          if (!isFull) return deny()
          if (!inquiry_id && !thread_id) return text('inquiry_id 나 thread_id 가 필요해요.')
          const { data, error } = await supabase.rpc('mcp_propose_reflect', { p_status: status, p_inquiry: inquiry_id ?? null, p_thread: thread_id ?? null, p_note: note ?? null })
          if (error) throw new Error(error.message)
          return text(data?.duplicate ? '같은 제안이 이미 대기 중이에요.' : '제안을 남겼어요. 관리자 화면 > 고객 > 문의 기록 위쪽에서 승인해 주세요.')
        })

        // 문구 초안 — 저장도 발송도 안 해요 (손님 연락처 · 이름 없음)
        server.registerTool('draft_vendor_inquiry', {
          description: '업체에 자리가 되는지 묻는 문구 초안 (영어 기본 · 베트남어 · 한국어). 보내지 않아요',
          inputSchema: z.object({
            shop_name: z.string().max(80), date: z.string().max(40), time: z.string().max(20),
            people: z.number().int().min(1).max(30), menu: z.string().max(120).optional(),
            lang: z.enum(['en', 'vi', 'ko']).default('en'),
          }),
          annotations: ro,
        }, ({ shop_name, date, time, people, menu, lang }: Db) => {
          const m = menu ? (lang === 'vi' ? `, dịch vụ: ${menu}` : lang === 'ko' ? `, 메뉴: ${menu}` : `, service: ${menu}`) : ''
          const t = lang === 'vi'
            ? `Xin chào ${shop_name}, Uncle Day xin hỏi: ngày ${date} lúc ${time} còn chỗ cho ${people} khách không${m}? Xin cảm ơn.`
            : lang === 'ko'
              ? `안녕하세요 ${shop_name}, 엉클데이입니다. ${date} ${time}에 ${people}명 예약 가능한지 확인 부탁드려요${m}. 감사합니다.`
              : `Hello ${shop_name}, this is Uncle Day. Is there availability on ${date} at ${time} for ${people} guest(s)${m}? Thank you.`
          return text(t)
        })

        server.registerTool('draft_guest_message', {
          description: '손님에게 보낼 안내 문구 초안 (한국어 · 영어 · 베트남어). 보내지 않아요',
          inputSchema: z.object({
            kind: z.enum(['confirmed', 'need_change', 'unavailable']),
            shop_name: z.string().max(80), date: z.string().max(40), time: z.string().max(20),
            people: z.number().int().min(1).max(30), lang: z.enum(['ko', 'en', 'vi']).default('ko'),
          }),
          annotations: ro,
        }, ({ kind, shop_name, date, time, people, lang }: Db) => {
          const L: Record<string, Record<string, string>> = {
            ko: { confirmed: `예약이 확정됐어요 ✅ ${shop_name} · ${date} ${time} · ${people}명`, need_change: `${shop_name}에서 ${date} ${time}이 어렵다고 해요. 다른 시간을 알려 주실래요?`, unavailable: `${shop_name}은(는) ${date}에 자리가 없어요. 다른 날짜나 업체를 안내해 드릴게요.` },
            en: { confirmed: `Your booking is confirmed ✅ ${shop_name} · ${date} ${time} · ${people} guest(s)`, need_change: `${shop_name} cannot take ${date} ${time}. Could you tell us another time?`, unavailable: `${shop_name} has no availability on ${date}. We can suggest another date or shop.` },
            vi: { confirmed: `Đặt chỗ đã được xác nhận ✅ ${shop_name} · ${date} ${time} · ${people} khách`, need_change: `${shop_name} không nhận được lúc ${date} ${time}. Bạn cho biết giờ khác nhé?`, unavailable: `${shop_name} đã hết chỗ ngày ${date}. Chúng tôi sẽ gợi ý ngày hoặc cửa hàng khác.` },
          }
          return text(L[lang][kind])
        })
        return server
      })
      return handler.fetch(req)
    },
  ),
)
