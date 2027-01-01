// Trả lời đúng những yêu cầu mà giao diện gửi qua supabase-js (đăng nhập, gọi hàm, đọc/ghi bảng), nhưng chạy ngay trong máy.
// Không mở cổng mạng nào: chỉ cửa sổ của phần mềm gọi được.
import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ghiChac } from './so.mjs'

const bam = promisify(scrypt)
const b64 = (x) => Buffer.from(x).toString('base64url')
const HAN = 3600

class LoiHTTP extends Error { constructor(status, body) { super(body.message ?? body.msg); this.status = status; this.body = body } }
const loiAuth = (status, code, msg) => new LoiHTTP(status, { code, error_code: code, msg })
const tenCot = (x) => { if (!/^[a-z_][a-z0-9_]*$/.test(x)) throw new LoiHTTP(400, { code: 'PGRST100', message: 'Tên cột không hợp lệ' }); return `"${x}"` }

export class MayChu {
  constructor(so) { this.so = so; this.fileTK = join(so.o.thuMuc, 'tai-khoan.json'); this.saiLienTiep = 0; this.khoaDen = 0 }

  async mo() { this.tk = existsSync(this.fileTK) ? JSON.parse(await readFile(this.fileTK, 'utf8')) : null }

  /** @param {{ method: string, url: string, headers?: Record<string, string>, body?: string | null }} yc
   *  @returns {Promise<{ status: number, headers: Record<string, string>, body: string | null }>} */
  async xuLy({ method, url, headers = {}, body }) {
    const u = new URL(url, 'http://may-tinh'), h = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
    try {
      const du = body ? JSON.parse(body) : undefined
      if (u.pathname.startsWith('/may/')) return await this.may(method, u.pathname.slice(5), du)
      if (u.pathname.startsWith('/auth/v1/')) return await this.auth(method, u.pathname.slice(9), u.searchParams, h, du)
      if (u.pathname.startsWith('/rest/v1/')) return await this.rest(method, u.pathname.slice(9), u.searchParams, h, du)
      return tra(404, { message: 'Không có đường dẫn này' })
    } catch (e) {
      if (e instanceof LoiHTTP) return tra(e.status, e.body)
      // Lỗi từ database: giữ mã lỗi để giao diện dịch ra tiếng Việt
      if (e.code && e.severity) return tra(e.code === '42501' ? 403 : ['23503', '23505'].includes(e.code) ? 409 : 400, { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null })
      this.so.o.ghiLoi(`${method} ${u.pathname}: ${e.stack}`)
      return tra(500, { code: 'XX000', message: e.message, details: null, hint: null })
    }
  }

  // ----- Riêng của bản máy tính -----
  async may(method, viec, du) {
    if (method === 'GET' && viec === 'trang-thai') return tra(200, { coTaiKhoan: !!this.tk, email: this.tk?.email ?? '', saoLuuCuoi: this.so.saoLuuCuoi, thuMucSaoLuu: this.so.o.saoLuu[0] })
    if (method === 'POST' && viec === 'tao-tai-khoan') {
      if (this.tk) throw loiAuth(409, 'user_already_exists', 'Máy này đã có tài khoản. Hãy đăng nhập.')
      const email = String(du?.email ?? '').trim().toLowerCase()
      if (!/^\S+@\S+\.\S+$/.test(email)) throw loiAuth(400, 'validation_failed', 'Email chưa đúng.')
      // Sổ đã có chủ (vừa đặt lại mật khẩu) thì giữ nguyên người chủ đó
      await this.luuTK({ id: (await this.so.chuSo()) ?? randomUUID(), email, tao: new Date().toISOString(), khoa: randomBytes(32).toString('hex') }, du?.password)
      return tra(200, { ok: true })
    }
    return tra(404, { message: 'Không có chức năng này' })
  }
  async luuTK(tk, matKhau) {
    if (typeof matKhau !== 'string' || matKhau.length < 8) throw loiAuth(422, 'weak_password', 'Password should be at least 8 characters.')
    const muoi = randomBytes(16).toString('hex')
    const moi = { ...tk, muoi, bam: (await bam(matKhau.normalize('NFC'), muoi, 32)).toString('hex') }
    await ghiChac(this.fileTK, JSON.stringify(moi, null, 2)); this.tk = moi
  }
  async dungMatKhau(mk) { return timingSafeEqual(await bam(String(mk ?? '').normalize('NFC'), this.tk.muoi, 32), Buffer.from(this.tk.bam, 'hex')) }

  // ----- Đăng nhập -----
  ky(kieu, giay) {
    const now = Math.floor(Date.now() / 1000)
    const than = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ sub: this.tk.id, email: this.tk.email, role: 'authenticated', aud: 'authenticated', kieu, iat: now, exp: now + giay }))}`
    return `${than}.${createHmac('sha256', this.tk.khoa).update(than).digest('base64url')}`
  }
  doc(token, kieu) {
    const [a, b, c] = String(token ?? '').split('.')
    if (!this.tk || !c) return null
    const dung = createHmac('sha256', this.tk.khoa).update(`${a}.${b}`).digest(), gui = Buffer.from(c, 'base64url')
    if (dung.length !== gui.length || !timingSafeEqual(dung, gui)) return null
    const x = JSON.parse(Buffer.from(b, 'base64url').toString())
    return x.kieu === kieu && x.sub === this.tk.id ? x : null
  }
  nguoi() { return { id: this.tk.id, aud: 'authenticated', role: 'authenticated', email: this.tk.email, app_metadata: {}, user_metadata: {}, identities: [], created_at: this.tk.tao } }
  phien() { return { access_token: this.ky('truy-cap', HAN), token_type: 'bearer', expires_in: HAN, expires_at: Math.floor(Date.now() / 1000) + HAN, refresh_token: this.ky('lam-moi', 90 * 86400), user: this.nguoi() } }
  xacThuc(h) {
    const x = this.doc(h.authorization?.replace(/^Bearer /i, ''), 'truy-cap')
    return x && x.exp > Date.now() / 1000 ? { id: x.sub, email: x.email } : null
  }
  async auth(method, viec, q, h, du) {
    if (method === 'POST' && viec === 'token') {
      if (q.get('grant_type') === 'refresh_token') {
        const x = this.doc(du?.refresh_token, 'lam-moi')
        if (!x || x.exp < Date.now() / 1000) throw loiAuth(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
        return tra(200, this.phien())
      }
      if (Date.now() < this.khoaDen) throw loiAuth(429, 'over_request_rate_limit', 'Request rate limit reached')
      if (!this.tk || String(du?.email ?? '').trim().toLowerCase() !== this.tk.email || !(await this.dungMatKhau(du?.password))) {
        if (++this.saiLienTiep >= 5) { this.khoaDen = Date.now() + 60_000; this.saiLienTiep = 0 }
        throw loiAuth(400, 'invalid_credentials', 'Invalid login credentials')
      }
      this.saiLienTiep = 0
      return tra(200, this.phien())
    }
    if (method === 'POST' && viec === 'logout') return tra(204)
    if (viec === 'user') {
      if (!this.xacThuc(h)) throw loiAuth(401, 'bad_jwt', 'invalid JWT')
      if (method === 'PUT' && du?.password !== undefined) {
        if (await this.dungMatKhau(du.password)) throw loiAuth(422, 'same_password', 'New password should be different from the old password.')
        await this.luuTK(this.tk, du.password)
      }
      return tra(200, this.nguoi())
    }
    return tra(404, { msg: 'Không có chức năng này' })
  }

  // ----- Dữ liệu -----
  async rest(method, duong, q, h, du) {
    const nguoi = this.xacThuc(h)
    if (!nguoi) throw new LoiHTTP(401, { code: 'PGRST301', message: 'JWT expired', details: null, hint: null })
    if (duong.startsWith('rpc/')) {
      if (method !== 'POST') return tra(405, { message: 'Chỉ nhận POST' })
      const ten = duong.slice(4), a = Object.entries(du ?? {}), ghi = GHI.has(ten)
      if (ten === 'import_backup') await this.so.saoLuu('truoc-phuc-hoi')
      const r = await this.so.lam(nguoi, (tx) => tx.query(`select to_json(public.${tenCot(ten)}(${a.map(([k], i) => `${tenCot(k)} => $${i + 1}`).join(', ')}))::text as kq`, a.map(([, v]) => v)))
      if (ghi) this.so.daGhi()
      return tra(200, r.rows[0].kq ?? 'null')
    }

    const bang = `public.${tenCot(duong)}`, cot = (q.get('select') ?? '*').split(',').map((c) => (c === '*' ? '*' : tenCot(c))).join(',')
    const thamSo = [], loc = []
    for (const [k, v] of q) {
      if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) continue
      if (!v.startsWith('eq.')) throw new LoiHTTP(400, { code: 'PGRST100', message: `Chưa hỗ trợ điều kiện ${v}` })
      thamSo.push(v.slice(3)); loc.push(`${tenCot(k)} = $${thamSo.length}`)
    }
    const where = loc.length ? ` where ${loc.join(' and ')}` : '', prefer = h.prefer ?? ''
    const mot = (h.accept ?? '').includes('vnd.pgrst.object')
    const traDong = (json, status, them) => {
      if (!mot) return tra(status, json, them)
      const ds = JSON.parse(json)
      if (ds.length !== 1) throw new LoiHTTP(406, { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object', details: `The result contains ${ds.length} rows`, hint: null })
      return tra(status, JSON.stringify(ds[0]), them)
    }

    if (method === 'GET' || method === 'HEAD') {
      const sap = (q.get('order') ?? '').split(',').filter(Boolean).map((x) => { const [c, ...d] = x.split('.'); return tenCot(c) + (d.includes('desc') ? ' desc' : '') }).join(', ')
      const gioiHan = q.has('limit') ? Number(q.get('limit')) : null, tu = Number(q.get('offset') ?? 0)
      const [ds, tong] = await this.so.lam(nguoi, async (tx) => [
        method === 'HEAD' ? null : (await tx.query(`select coalesce(json_agg(t), '[]')::text as kq, count(*)::int as so from (select ${cot} from ${bang}${where}${sap ? ` order by ${sap}` : ''}${gioiHan !== null ? ` limit ${Math.trunc(gioiHan)}` : ''} offset ${Math.trunc(tu)}) t`, thamSo)).rows[0],
        prefer.includes('count=exact') ? (await tx.query(`select count(*)::int as n from ${bang}${where}`, thamSo)).rows[0].n : '*',
      ])
      const dai = ds?.so ? `${tu}-${tu + ds.so - 1}` : '*'
      return method === 'HEAD' ? tra(200, undefined, { 'content-range': `${dai}/${tong}` }) : traDong(ds.kq, 200, { 'content-range': `${dai}/${tong}` })
    }

    const c = Object.entries(du ?? {})
    let sql
    if (method === 'POST') { sql = `insert into ${bang} (${c.map(([k]) => tenCot(k)).join(', ')}) values (${c.map((_, i) => `$${i + 1}`).join(', ')})`; thamSo.push(...c.map(([, v]) => v)) }
    else if (!where) throw new LoiHTTP(400, { code: '21000', message: 'Thiếu điều kiện chọn dòng', details: null, hint: null })
    else if (method === 'PATCH') { sql = `update ${bang} set ${c.map(([k], i) => `${tenCot(k)} = $${thamSo.length + i + 1}`).join(', ')}${where}`; thamSo.push(...c.map(([, v]) => v)) }
    else if (method === 'DELETE') sql = `delete from ${bang}${where}`
    else return tra(405, { message: 'Không hỗ trợ' })
    const r = await this.so.lam(nguoi, (tx) => tx.query(`with t as (${sql} returning ${cot}) select coalesce(json_agg(t), '[]')::text as kq from t`, thamSo))
    this.so.daGhi()
    return prefer.includes('return=representation') ? traDong(r.rows[0].kq, method === 'POST' ? 201 : 200) : tra(method === 'POST' ? 201 : 204)
  }
}

/** Các hàm làm thay đổi dữ liệu: gọi xong thì ghi chắc xuống đĩa và hẹn sao lưu. */
const GHI = new Set(['save_voucher', 'delete_voucher', 'save_invoice', 'delete_invoice', 'apply_advances', 'remove_allocation', 'save_opening_balances', 'import_backup', 'claim_membership'])

const tra = (status, body, headers = {}) => ({ status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }, body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body) })
