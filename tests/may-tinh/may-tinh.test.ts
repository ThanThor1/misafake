import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MayChu } from '../../may-tinh/may-chu.mjs'
import { giuOng, nhan } from '../../may-tinh/ong.mjs'
import { So, timSaoLuu } from '../../may-tinh/so.mjs'
import { docPersonal, thuMucDocuments } from '../../may-tinh/thu-muc.mjs'

// Phần mềm máy tính: đi qua đúng thư viện supabase-js mà giao diện dùng, sổ ghi thật xuống đĩa.
const goc = mkdtempSync(join(tmpdir(), 'so-gon-test-')), migrations = join(process.cwd(), 'supabase/migrations')
const TK = { email: 'ketoan@example.com', password: 'mật khẩu 123' }
const moDs: So[] = []
let mau = ''

async function mo(thuMuc: string) {
  const so = new So({ thuMuc, migrations, saoLuu: [join(thuMuc, 'sao-luu')], choSaoLuu: 3_600_000, ghiLoi: () => {} })
  await so.mo(); moDs.push(so)
  const mc = new MayChu(so); await mc.mo()
  const kho = new Map<string, string>()
  const sb = createClient('http://so-gon', 'may-tinh', {
    auth: { autoRefreshToken: false, storage: { getItem: (k) => kho.get(k) ?? null, setItem: (k, v) => void kho.set(k, v), removeItem: (k) => void kho.delete(k) } },
    global: { fetch: async (d, o) => { const r = await mc.xuLy({ method: o?.method ?? 'GET', url: String(d).replace('http://so-gon', ''), headers: Object.fromEntries(new Headers(o?.headers)), body: o?.body as string }); return new Response(r.body, { status: r.status, headers: r.headers }) } },
  })
  const may = (viec: string, du: unknown) => mc.xuLy({ method: 'POST', url: '/may/' + viec, body: JSON.stringify(du) })
  return { so, mc, sb, may }
}
const dong = async (so: So) => { moDs.splice(moDs.indexOf(so), 1); await so.dong() }
async function vao(thuMuc: string) { const x = await mo(thuMuc); await x.may('tao-tai-khoan', TK); const r = await x.sb.auth.signInWithPassword(TK); if (r.error) throw r.error; await rpc(x.sb, 'claim_membership'); return x }
async function rpc<T = any>(sb: SupabaseClient, f: string, a = {}): Promise<T> { const { data, error } = await sb.rpc(f, a); if (error) throw error; return data }
const phieu = (tien: number, no = '1111', co = '711') => ({ p: { doc_type: 'PT', reason: 'other_in', auto_no: true, posting_date: '2026-03-01', doc_date: '2026-03-01', description: 'Thu', lines: [{ description: '', debit_account: no, credit_account: co, amount: tien }] } })
const quy = async (sb: SupabaseClient) => Number((await rpc(sb, 'cash_book', { p_channel: 'cash', p_from: '2026-01-01', p_to: '2026-12-31' })).closing)
/** Thư mục có sẵn sổ và tài khoản, chép từ bản mẫu cho nhanh. */
const banSao = (ten: string) => { const d = join(goc, ten); cpSync(mau, d, { recursive: true }); return d }

beforeAll(async () => {
  mau = join(goc, 'mau')
  const { so, sb } = await vao(mau)
  await so.pg!.exec(`update public.company_settings set start_date = '2026-01-01'`)
  expect(await quy(sb)).toBe(0)
  await dong(so); rmSync(join(mau, 'sao-luu'), { recursive: true, force: true })
})
afterAll(async () => { for (const s of moDs) await s.pg!.close().catch(() => {}); rmSync(goc, { recursive: true, force: true }) })

describe('đăng nhập', () => {
  it('tạo tài khoản một lần, sai mật khẩu bị từ chối, chưa đăng nhập không đọc được gì', async () => {
    const { so, sb, may, mc } = await mo(banSao('dang-nhap'))
    expect((await may('tao-tai-khoan', { email: 'khac@example.com', password: '12345678' })).status).toBe(409)
    expect((await sb.from('partners').select('*')).error).toBeTruthy()
    expect((await sb.rpc('check_books')).error).toBeTruthy()
    expect((await sb.auth.signInWithPassword({ ...TK, password: 'sai mật khẩu' })).error?.message).toBe('Invalid login credentials')
    expect((await sb.auth.signInWithPassword(TK)).error).toBeNull()
    expect((await sb.from('accounts').select('code').eq('code', '1111').single()).data).toEqual({ code: '1111' })
    // làm mới phiên, token giả bị loại
    expect((await sb.auth.refreshSession()).data.session?.user.email).toBe(TK.email)
    const { data } = await sb.auth.getSession(), t = data.session!.access_token
    const goi = (auth: string) => mc.xuLy({ method: 'GET', url: '/rest/v1/accounts?select=code', headers: { Authorization: 'Bearer ' + auth } })
    expect((await goi(t)).status).toBe(200)
    expect((await goi(t.slice(0, -4) + 'AAAA')).status).toBe(401)
    expect((await goi(data.session!.refresh_token)).status).toBe(401)
    // đổi mật khẩu
    expect((await sb.auth.updateUser({ password: TK.password })).error?.message).toMatch(/different/)
    expect((await sb.auth.updateUser({ password: 'mật khẩu mới 9' })).error).toBeNull()
    expect((await sb.auth.signInWithPassword(TK)).error).toBeTruthy()
    expect((await sb.auth.signInWithPassword({ ...TK, password: 'mật khẩu mới 9' })).error).toBeNull()
    expect(readFileSync(join(so.o.thuMuc, 'tai-khoan.json'), 'utf8')).not.toContain('mật khẩu')
  })

  it('sai 5 lần thì phải đợi', async () => {
    const { sb } = await mo(banSao('sai-nhieu'))
    for (let i = 0; i < 5; i++) await sb.auth.signInWithPassword({ ...TK, password: 'saisaisai' })
    expect((await sb.auth.signInWithPassword(TK)).error?.message).toMatch(/rate limit/)
  })

  it('quên mật khẩu: xóa tai-khoan.json rồi tạo lại, sổ cũ vẫn dùng được', async () => {
    const d = banSao('quen')
    rmSync(join(d, 'tai-khoan.json'))
    const { sb, may } = await mo(d)
    await may('tao-tai-khoan', { email: 'moi@example.com', password: 'matkhaumoi' })
    await sb.auth.signInWithPassword({ email: 'moi@example.com', password: 'matkhaumoi' })
    expect(await rpc(sb, 'claim_membership')).toBe(true)
    expect(await quy(sb)).toBe(0)
  })
})

describe('đọc ghi như trên máy chủ', () => {
  it('thêm, sửa, xóa, đếm, phân trang và giữ mã lỗi database', async () => {
    const { sb } = await vao(banSao('doc-ghi'))
    const { data: a } = await sb.from('partners').insert({ code: 'KH00001', name: 'Công ty A', is_customer: true }).select().single()
    expect(a).toMatchObject({ code: 'KH00001', name: 'Công ty A', is_active: true })
    expect((await sb.from('partners').update({ name: 'Công ty A2' }).eq('id', a.id).select().single()).data.name).toBe('Công ty A2')
    expect((await sb.from('partners').insert({ code: 'KH00001', name: 'Trùng', is_customer: true })).error?.code).toMatch(/23505|P0001/)
    expect((await sb.from('vouchers').select('id', { count: 'exact', head: true })).count).toBe(0)
    const nk = await sb.from('audit_logs').select('*', { count: 'exact' }).order('at', { ascending: false }).range(0, 0)
    expect(nk.data).toHaveLength(1); expect(nk.count).toBeGreaterThan(1)
    expect((await sb.from('accounts').select('code,name').order('code')).data!.length).toBeGreaterThan(20)
    expect((await sb.from('partners').select('*').eq('id', '00000000-0000-0000-0000-000000000009').single()).error?.code).toBe('PGRST116')
    // Ghi thẳng vào bảng chứng từ, xóa không điều kiện: đều bị chặn
    expect((await sb.from('journal_lines').delete().eq('line_no', 1)).error?.code).toBe('42501')
    expect((await sb.from('partners').delete()).error).toBeTruthy()
    expect((await sb.from('partners').delete().eq('id', a.id)).error).toBeNull()
    expect((await sb.rpc('save_voucher', phieu(0))).error?.message).toMatch(/[À-ỹ]/)
  })
})

describe('an toàn dữ liệu', () => {
  it('đóng rồi mở lại: số liệu còn nguyên và có file sao lưu trong ngày', async () => {
    const d = banSao('dong-mo')
    const x = await vao(d); await rpc(x.sb, 'save_voucher', phieu(1_234_567)); await dong(x.so)
    expect(readdirSync(join(d, 'sao-luu')).filter((f) => /^tu-dong-\d{8}\.json$/.test(f))).toHaveLength(1)
    const y = await vao(d); expect(await quy(y.sb)).toBe(1_234_567)
  })

  it('tắt ngang ngay sau khi Cất: chứng từ đã cất không mất', async () => {
    const d = banSao('tat-ngang')
    const ma = `import { So } from ${JSON.stringify(pathToFileURL(join(process.cwd(), 'may-tinh/so.mjs')).href)}
      const so = new So({ thuMuc: ${JSON.stringify(d)}, migrations: ${JSON.stringify(migrations)}, saoLuu: [${JSON.stringify(join(d, 'sao-luu'))}] }); await so.mo()
      const n = { id: await so.chuSo(), email: 'a@b.c' }
      for (let i = 0; i < 20; i++) await so.lam(n, (tx) => tx.query('select public.save_voucher($1)', [${JSON.stringify(phieu(1000).p)}]))
      console.log('XONG'); setInterval(() => {}, 1000)`
    const p = spawn(process.execPath, ['--input-type=module', '-e', ma], { stdio: ['ignore', 'pipe', 'inherit'] })
    await new Promise<void>((ok, hong) => { p.stdout.on('data', (b) => { if (String(b).includes('XONG')) ok() }); p.on('exit', (m) => hong(new Error('Tiến trình con dừng, mã ' + m))) })
    const het = new Promise((r) => p.on('exit', r)); p.kill('SIGKILL'); await het
    const { sb } = await vao(d)
    expect(await quy(sb)).toBe(20_000)
    expect(await rpc(sb, 'check_books')).toMatchObject({ unbalanced: 0, voucher_count: 20 })
  })

  it.each<[string, (so: string) => void]>([
    ['hỏng pg_control', (so) => writeFileSync(join(so, 'global/pg_control'), 'hong')],
    ['mất PG_VERSION', (so) => rmSync(join(so, 'PG_VERSION'))],
  ])('sổ hỏng (%s): báo lỗi, dựng lại được từ bản sao lưu, sổ hỏng được cất riêng', async (ten, lamHong) => {
    const d = banSao('hong ' + ten)
    const x = await vao(d); await rpc(x.sb, 'save_voucher', phieu(777_000)); const chu = await x.so.chuSo(); await dong(x.so)
    lamHong(join(d, 'so'))
    writeFileSync(join(d, 'sao-luu/tu-dong-20990101.json'), '{hong')
    const so = new So({ thuMuc: d, migrations, saoLuu: [join(d, 'sao-luu')], ghiLoi: () => {} })
    await expect(so.mo()).rejects.toBeTruthy()
    const ds = await timSaoLuu([join(d, 'sao-luu')])
    expect(ds).toHaveLength(1); expect(ds[0].chungTu).toBe(1)
    await so.dungLaiTu(ds[0].duong, { id: chu, email: TK.email }); moDs.push(so); await dong(so)
    expect(readdirSync(d).filter((f) => f.startsWith('so-hong-'))).toHaveLength(1)
    const y = await vao(d); expect(await quy(y.sb)).toBe(777_000)
  })

  it('phục hồi: tự cất bản hiện tại trước; sổ trống không ghi đè bản có số liệu', async () => {
    const d = banSao('phuc-hoi'), { so, sb } = await vao(d)
    const trong = await rpc(sb, 'export_backup')
    await rpc(sb, 'save_voucher', phieu(500)); await so.saoLuuNgay()
    await rpc(sb, 'import_backup', { p: trong }); expect(await quy(sb)).toBe(0)
    await so.saoLuuNgay()
    const ds = readdirSync(join(d, 'sao-luu')), doc = (dau: string) => JSON.parse(readFileSync(join(d, 'sao-luu', ds.find((f) => f.startsWith(dau))!), 'utf8'))
    expect(doc('truoc-phuc-hoi').data.vouchers).toHaveLength(1)
    expect(doc('giu-lai').data.vouchers).toHaveLength(1)
    await rpc(sb, 'import_backup', { p: doc('giu-lai') }); expect(await quy(sb)).toBe(500)
  })

  it('nâng cấp: chạy migration mới, sao lưu trước; bản cũ không mở sổ của bản mới', async () => {
    const d = banSao('nang-cap'), mig = join(goc, 'mig'); mkdirSync(mig); cpSync(migrations, mig, { recursive: true })
    writeFileSync(join(mig, '20990101000000_them.sql'), 'create table public.thu_nang_cap (id int);')
    const so = new So({ thuMuc: d, migrations: mig, saoLuu: [join(d, 'sao-luu')], ghiLoi: () => {} }); await so.mo()
    expect((await so.pg!.query('select * from public.thu_nang_cap')).rows).toEqual([])
    expect(readdirSync(join(d, 'sao-luu'))[0]).toMatch(/^truoc-nang-cap-/)
    await so.dong()
    const cu = new So({ thuMuc: d, migrations, saoLuu: [], ghiLoi: () => {} })
    await expect(cu.mo()).rejects.toMatchObject({ banMoiHon: true }); await cu.pg!.close()
  })
})

describe('riêng của Windows', () => {
  it('bấm biểu tượng lần nữa: nhắn đúng một lần, nhận được lời đáp dù bên kia trả lời chậm', async () => {
    const ong = process.platform === 'win32' ? `\\\\.\\pipe\\so-gon-test-${process.pid}` : `\0so-gon-test-${process.pid}`, da: string[] = []
    expect(await nhan(ong, 'mo')).toBeNull()
    const s = await giuOng(ong, async (x) => { da.push(x); await new Promise((r) => setTimeout(r, 300)); return 'ok' })
    expect(s).toBeTruthy(); expect(await giuOng(ong, async () => '')).toBeNull()
    expect(await nhan(ong, 'mo')).toBe('ok'); expect(da).toEqual(['mo'])
    s!.close()
  })

  it('đọc đúng đường dẫn Documents có dấu, kể cả dấu tổ hợp', () => {
    const hex = (x: string) => [...Buffer.from(x + '\0', 'utf16le')].map((b) => b.toString(16).padStart(2, '0')).join(',').replace(/(.{60},)/g, '$1\\\r\n  ')
    const reg = (v: string) => `Windows Registry Editor Version 5.00\r\n\r\n[HKEY_CURRENT_USER\\X]\r\n"My Music"="C:\\\\Nhac"\r\n"Personal"=${v}\r\n"Zz"="khac"\r\n`
    const taiLieu = 'OneDrive\\Ta\u0300i lie\u0323\u0302u'
    expect(docPersonal(reg('hex(2):' + hex('%USERPROFILE%\\' + taiLieu)), { USERPROFILE: 'C:\\Users\\Đặng' })).toBe('C:\\Users\\Đặng\\' + taiLieu)
    expect(docPersonal(reg('"D:\\\\Tài liệu"'))).toBe('D:\\Tài liệu')
    expect(docPersonal('')).toBeNull()
  })

  it.runIf(process.platform === 'win32')('thư mục Documents trùng với chỗ Windows báo', async () => {
    const that = Buffer.from(execFileSync('powershell.exe', ['-NoProfile', '-Command', "[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([Environment]::GetFolderPath('MyDocuments')))"], { encoding: 'utf8' }), 'base64').toString('utf8')
    expect((await thuMucDocuments()).toLowerCase()).toBe(that.toLowerCase())
  })
})
