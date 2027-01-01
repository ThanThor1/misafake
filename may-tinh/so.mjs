// Sổ kế toán nằm trong một thư mục trên máy: mở database nhúng, cập nhật cấu trúc, sao lưu, ghi chắc xuống đĩa.
// Không phụ thuộc Electron nên test được bằng Node.
import { PGlite } from '@electric-sql/pglite'
import { randomUUID } from 'node:crypto'
import { closeSync, existsSync } from 'node:fs'
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

/** 20260305-091502 theo giờ Việt Nam */
export function dauThoiGian(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]))
  return `${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`
}

/** Ghi ra file tạm, ép xuống đĩa rồi mới đổi tên: mất điện giữa chừng thì file cũ vẫn nguyên. */
export async function ghiChac(duong, noiDung) {
  const tam = duong + '.tam'
  const f = await open(tam, 'w')
  try { await f.writeFile(noiDung); await f.sync() } finally { await f.close() }
  await doiTen(tam, duong)
}

/** Trên Windows, phần mềm diệt virus hay giữ file vài giây ngay sau khi ghi, nên phải thử lại. */
async function doiTen(tu, den) {
  for (let lan = 0; ; lan++) {
    try { return await rename(tu, den) } catch (e) {
      if (lan >= 40 || !['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY'].includes(e.code)) throw e
      await new Promise((r) => setTimeout(r, 250))
    }
  }
}

/** Sổ hỏng thì database nhúng bỏ dở mà không đóng file. Windows không cho đổi tên thư mục còn file đang mở, nên phải tự đóng. */
function nhaFile(pg) {
  for (const s of pg?.Module?.FS?.streams ?? []) if (Number.isInteger(s?.nfd)) { try { closeSync(s.nfd) } catch { /* đã đóng */ } s.nfd = null }
}
async function moDatabase(duong) {
  const pg = new PGlite(duong)
  try { await pg.waitReady; return pg } catch (e) { nhaFile(pg); throw e }
}

const demChungTu = (f) => (f?.data?.vouchers?.length ?? 0) + (f?.data?.invoices?.length ?? 0)
async function docSaoLuu(duong) {
  const f = JSON.parse(await readFile(duong, 'utf8'))
  if (f?.app !== 'so-gon' || typeof f.data !== 'object' || !f.data) throw new Error('Không phải file sao lưu của Sổ Gọn')
  return f
}

/** Các file sao lưu đọc được, mới nhất trước. */
export async function timSaoLuu(cacThuMuc, toiDa = 5) {
  const ds = []
  for (const tm of cacThuMuc) for (const ten of await readdir(tm).catch(() => [])) {
    if (ten.endsWith('.json')) ds.push({ duong: join(tm, ten), ten, luc: (await stat(join(tm, ten))).mtimeMs })
  }
  const kq = []
  for (const x of ds.sort((a, b) => b.luc - a.luc)) {
    try { const f = await docSaoLuu(x.duong); kq.push({ ...x, luc: f.exported_at, chungTu: demChungTu(f) }) } catch { /* file hỏng thì bỏ qua, dùng bản cũ hơn */ }
    if (kq.length >= toiDa) break
  }
  return kq
}

export class So {
  /** @param {{ thuMuc: string, migrations: string, saoLuu: string[], giuLai?: number, choSaoLuu?: number, ghiLoi?: (m: string) => void }} o */
  constructor(o) {
    this.o = { giuLai: 60, choSaoLuu: 60_000, ghiLoi: console.error, ...o }
    this.duongSo = join(o.thuMuc, 'so')
    this.saoLuuCuoi = null
    this.coThayDoi = false
    this.lanDongBo = 0
  }

  async mo() {
    await mkdir(this.o.thuMuc, { recursive: true })
    if (!existsSync(this.duongSo)) await this.dungMoi()
    this.pg = await moDatabase(this.duongSo)
    await this.capNhat()
    await this.dongBoDia()
  }

  /** Dựng sổ ở thư mục tạm, xong hẳn mới đưa vào dùng: tắt máy giữa chừng thì lần sau làm lại từ đầu, không có sổ dở dang. */
  async dungMoi(napDuLieu) {
    const moi = this.duongSo + '.moi'
    await rm(moi, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
    this.pg = await moDatabase(moi)
    try {
      await this.pg.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
                          grant usage on schema public to anon, authenticated, service_role;
                          create schema supabase_migrations;
                          create table supabase_migrations.schema_migrations (version text primary key, name text, statements text[]);`)
      await this.capNhat()
      await napDuLieu?.()
    } finally { await this.pg.close() }
    if (existsSync(this.duongSo)) await doiTen(this.duongSo, `${this.duongSo}-hong-${dauThoiGian()}`)
    await doiTen(moi, this.duongSo)
  }

  /** Chạy các migration chưa có, mỗi file một transaction, y như bản Docker và Supabase CLI. */
  async capNhat() {
    const files = (await readdir(this.o.migrations)).filter((x) => /^\d+_.*\.sql$/.test(x)).sort()
    const da = new Set((await this.pg.query('select version from supabase_migrations.schema_migrations')).rows.map((x) => x.version))
    const co = new Set(files.map((f) => f.split('_')[0]))
    if ([...da].some((v) => !co.has(v))) throw Object.assign(new Error('Sổ này được tạo bằng bản Sổ Gọn mới hơn. Hãy cài bản mới nhất rồi mở lại.'), { banMoiHon: true })
    const can = files.filter((f) => !da.has(f.split('_')[0]))
    if (can.length && da.size) await this.saoLuu('truoc-nang-cap')
    for (const f of can) {
      const sql = await readFile(join(this.o.migrations, f), 'utf8')
      await this.pg.transaction(async (tx) => {
        await tx.exec(sql)
        await tx.query('insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)', [f.split('_')[0], f.replace(/^\d+_|\.sql$/g, '')])
      })
    }
  }

  /** Mỗi yêu cầu là một transaction dưới quyền người đăng nhập, nên RLS và mọi ràng buộc giữ nguyên như chạy trên máy chủ. */
  lam(nguoi, fn) {
    return this.pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [nguoi ? JSON.stringify({ sub: nguoi.id, email: nguoi.email, role: 'authenticated' }) : ''])
      await tx.exec(`set local role ${nguoi ? 'authenticated' : 'anon'}`)
      return fn(tx)
    })
  }

  async chuSo() { return (await this.pg.query('select user_id from public.app_members order by created_at limit 1')).rows[0]?.user_id ?? null }

  daGhi() {
    this.coThayDoi = true
    clearTimeout(this.henDongBo); this.henDongBo = setTimeout(() => void this.dongBoDia().catch((e) => this.o.ghiLoi('Đồng bộ đĩa: ' + e.message)), 300)
    this.henSaoLuu ??= setTimeout(() => { this.henSaoLuu = undefined; void this.saoLuuNgay() }, this.o.choSaoLuu)
  }

  /** Database nhúng không tự ép dữ liệu xuống đĩa; làm việc đó sau mỗi lần ghi để mất điện không mất chứng từ. */
  async dongBoDia() {
    const tu = this.lanDongBo; this.lanDongBo = Date.now() - 2000
    for (const x of await readdir(this.duongSo, { recursive: true, withFileTypes: true })) {
      if (!x.isFile()) continue
      const d = join(x.parentPath, x.name)
      try {
        if ((await stat(d)).mtimeMs < tu) continue
        const f = await open(d, 'r+'); try { await f.sync() } finally { await f.close() }
      } catch (e) { if (e.code !== 'ENOENT') throw e }
    }
  }

  /** Ghi một file sao lưu. Thư mục chính không ghi được (hết quyền, ổ đầy…) thì dùng thư mục dự phòng. */
  saoLuu(dau) { return (this.hangSaoLuu = (this.hangSaoLuu ?? Promise.resolve()).catch(() => {}).then(() => this.ghiSaoLuu(dau))) }
  async ghiSaoLuu(dau) {
    const noiDung = (await this.pg.query('select app.export_backup()::text as kq')).rows[0].kq
    const luc = dauThoiGian(), theoNgay = dau === 'tu-dong', ten = theoNgay ? `tu-dong-${luc.slice(0, 8)}.json` : `${dau}-${luc}.json`
    let loi
    for (const tm of this.o.saoLuu) {
      try {
        await mkdir(tm, { recursive: true })
        const d = join(tm, ten)
        // Sổ vừa bị làm trống: giữ bản có số liệu của hôm nay, không ghi đè
        if (theoNgay && demChungTu(JSON.parse(noiDung)) === 0 && existsSync(d)) {
          const cu = await docSaoLuu(d).catch(() => null)
          if (demChungTu(cu) > 0) await doiTen(d, join(tm, `giu-lai-${luc}.json`))
        }
        await ghiChac(d, noiDung)
        const cu = (await readdir(tm)).filter((x) => /^tu-dong-\d{8}\.json$/.test(x)).sort().reverse().slice(this.o.giuLai)
        for (const x of cu) await rm(join(tm, x), { force: true })
        this.saoLuuCuoi = { luc: new Date().toISOString(), thuMuc: tm, ten }
        return d
      } catch (e) { loi = e; this.o.ghiLoi(`Sao lưu vào ${tm}: ${e.message}`) }
    }
    throw loi
  }

  async saoLuuNgay() {
    if (!this.coThayDoi) return
    this.coThayDoi = false
    try { await this.saoLuu('tu-dong') } catch (e) { this.coThayDoi = true; this.saoLuuCuoi = { luc: new Date().toISOString(), loi: e.message } }
  }

  /** Sổ hỏng không mở được: cất nguyên thư mục hỏng sang bên, dựng sổ mới từ file sao lưu. */
  async dungLaiTu(duongFile, nguoi) {
    const f = await docSaoLuu(duongFile), n = nguoi ?? { id: randomUUID(), email: '' }
    try { await Promise.race([this.pg?.close(), new Promise((r) => setTimeout(r, 5000))]) } catch { /* đang hỏng sẵn */ }
    nhaFile(this.pg)
    await this.dungMoi(async () => {
      await this.lam(n, (tx) => tx.query('select public.claim_membership()'))
      await this.lam(n, (tx) => tx.query('select public.import_backup($1)', [f]))
    })
    await this.mo()
  }

  async dong() {
    clearTimeout(this.henDongBo); clearTimeout(this.henSaoLuu)
    await this.saoLuuNgay()
    await this.pg.close()
    await this.dongBoDia()
  }
}
