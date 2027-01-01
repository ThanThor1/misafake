// Sổ Gọn trên máy tính: mở sổ trong máy, phục vụ giao diện ở 127.0.0.1 (chỉ máy này vào được) và hiện bằng Chrome/Edge có sẵn.
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { giuOng, nhan } from './ong.mjs'
import { thuMucDocuments } from './thu-muc.mjs'
import { moThuMuc, moTrinhDuyet } from './trinh-duyet.mjs'

const goc = fileURLToPath(new URL('..', import.meta.url)), web = join(goc, 'dist'), win = process.platform === 'win32'
const rieng = process.env.SO_GON_DU_LIEU // đặt dữ liệu ở chỗ khác, dùng khi kiểm thử
const duLieu = rieng || (win ? join(process.env.APPDATA ?? join(homedir(), 'AppData/Roaming'), 'SoGon') : join(homedir(), '.so-gon'))
mkdirSync(duLieu, { recursive: true })
const ghiLoi = (m) => { try { appendFileSync(join(duLieu, 'loi.txt'), `${new Date().toISOString()} ${m}\n`) } catch { /* không ghi được thì thôi */ } }
process.on('uncaughtException', (e) => ghiLoi('Lỗi: ' + e.stack))
process.on('unhandledRejection', (e) => ghiLoi('Lỗi: ' + (e?.stack ?? e)))

const CHO_NGAM = Number(process.env.SO_GON_CHO_NGAM ?? 180_000)
const TOI_DA_CUA_SO = 4 // mỗi cửa sổ giữ một kết nối, trình duyệt chỉ cho 6 kết nối tới một địa chỉ: mở nữa là trang treo
const ketNoi = new Set()
let cong, soLanNoi = 0, trinhDuyet = null, lanCuoiCoNguoi = Date.now(), chuaAiVao = true, dangThoat = false, xongDong, sanPhucVu
const phucVu = new Promise((r) => { sanPhucVu = r })

// ----- Chỉ một bản được mở sổ. Ống này tự mất khi chương trình tắt, kể cả tắt ngang. -----
const ma = createHash('sha256').update(duLieu.toLowerCase()).digest('hex').slice(0, 16)
const ong = win ? `\\\\.\\pipe\\so-gon-${ma}` : `\0so-gon-${ma}`
async function nghe(x) {
  await phucVu
  if (dangThoat) return 'dang-dong'
  if (x === 'thoat') { if (ketNoi.size) return 'dang-mo'; await thoat(false); setImmediate(() => process.exit(0)); return 'da-thoat' }
  void hienCuaSo(); return 'ok'
}

if (process.argv.includes('--thoat')) process.exit((await nhan(ong, 'thoat')) === 'dang-mo' ? 1 : 0) // trình cài đặt gọi trước khi chép đè
for (let lan = 0; !(await giuOng(ong, nghe)); lan++) {
  if ((await nhan(ong, 'mo')) === 'ok' || lan > 60) process.exit(0)
  await new Promise((r) => setTimeout(r, 500)) // bản trước đang đóng dở: đợi nó xong rồi mở
}

// ----- Database -----
const trongDocuments = (d) => join(d, 'Sổ Gọn', 'Sao lưu tự động')
// Bản 1.2.1 trở về trước để nhầm vào chỗ mặc định khi tên thư mục Documents có dấu: vẫn tìm ở đó để khôi phục được
const choCu = trongDocuments(join(homedir(), 'Documents'))
const saoLuu = [...new Set([rieng ? join(rieng, 'sao-luu') : trongDocuments(await thuMucDocuments()), join(duLieu, 'sao-luu'), ...(!rieng && existsSync(choCu) ? [choCu] : [])])]
let tinhTrang = { ma: 'dang-mo' }, luong, stt = 0, soLanHong = 0
const doi = new Map()
function chaySo() {
  tinhTrang = { ma: 'dang-mo' }
  luong = new Worker(new URL('./tien-trinh-so.mjs', import.meta.url))
  luong.on('message', (x) => {
    if (x.loai === 'tra-loi') { doi.get(x.id)?.(x.kq); doi.delete(x.id) } else if (x.loai === 'loi') ghiLoi(x.m)
    else if (x.loai === 'san-sang') tinhTrang = { ma: 'san-sang' }
    else if (x.loai === 'hong') { ghiLoi('Không mở được sổ: ' + x.chiTiet); tinhTrang = { ma: 'hong', loi: x.m, banMoiHon: x.banMoiHon, saoLuu: x.saoLuu } } else if (x.loai === 'da-dong') xongDong?.()
  })
  luong.on('error', (e) => ghiLoi('Luồng dữ liệu: ' + e.stack))
  luong.on('exit', () => {
    if (dangThoat) return xongDong?.()
    for (const f of doi.values()) f({ status: 503, headers: { 'content-type': 'application/json' }, body: '{"message":"Phần dữ liệu vừa khởi động lại. Hãy kiểm tra chứng từ vừa cất rồi thử lại."}' })
    doi.clear()
    if (++soLanHong <= 3) setTimeout(chaySo, 500); else tinhTrang = { ma: 'hong', loi: 'Phần dữ liệu dừng nhiều lần. Hãy đóng Sổ Gọn rồi mở lại.', saoLuu: [] }
  })
  luong.postMessage({ loai: 'mo', o: { thuMuc: duLieu, migrations: join(goc, 'supabase', 'migrations'), saoLuu } })
}
const hoiSo = (yc) => new Promise((r) => { const id = ++stt; doi.set(id, r); luong.postMessage({ loai: 'yeu-cau', id, yc }) })

// ----- Giao diện -----
const KIEU = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }
const AN_TOAN = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" }
async function traLoi(req, res) {
  const gui = (ma, than, h = {}) => { res.writeHead(ma, { ...AN_TOAN, ...h }); res.end(than) }
  const json = (ma, x) => gui(ma, JSON.stringify(x), { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  // Trang web lạ mở trong máy này không được gọi vào sổ: sai tên máy chủ hoặc sai nguồn thì từ chối
  if (req.headers.host !== `127.0.0.1:${cong}` || (req.headers.origin && req.headers.origin !== `http://127.0.0.1:${cong}`) || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return json(403, { message: 'Không được phép' })
  const u = new URL(req.url, `http://127.0.0.1:${cong}`), doc = req.method === 'GET' || req.method === 'HEAD'

  if (u.pathname === '/may/giu') { // cửa sổ giữ kết nối này suốt lúc mở, nhờ đó biết khi nào không còn ai dùng
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write(':ok\n\n')
    ketNoi.add(res); chuaAiVao = false; soLanNoi++
    return res.on('close', () => { ketNoi.delete(res); lanCuoiCoNguoi = Date.now() })
  }
  if (/^\/(rest\/v1|auth\/v1|may)\//.test(u.pathname)) {
    if (u.pathname === '/may/tinh-trang') return json(200, { ...tinhTrang, saoLuu: tinhTrang.saoLuu?.map(({ ten, luc, chungTu }) => ({ ten, luc, chungTu })) })
    let than = ''
    if (!doc) { req.setEncoding('utf8'); for await (const x of req) { than += x; if (than.length > 5e8) return json(413, { message: 'File quá lớn' }) } }
    if (!doc && u.pathname === '/may/mo-thu-muc') { const d = than.includes('du-lieu') ? duLieu : saoLuu[0]; mkdirSync(d, { recursive: true }); await moThuMuc(d); return gui(204) }
    if (!doc && u.pathname === '/may/khoi-phuc') {
      const x = tinhTrang.ma === 'hong' && tinhTrang.saoLuu?.find((s) => s.ten === JSON.parse(than).ten)
      if (!x) return json(409, { message: 'Không khôi phục được lúc này' })
      tinhTrang = { ma: 'dang-mo' }; luong.postMessage({ loai: 'dung-lai', duong: x.duong }); return gui(204)
    }
    if (tinhTrang.ma !== 'san-sang') return json(503, { message: 'Sổ đang mở, hãy đợi vài giây.' })
    const kq = await hoiSo({ method: req.method, url: u.pathname + u.search, headers: req.headers, body: than || null })
    return gui(kq.status, kq.body ?? undefined, kq.headers)
  }
  if (!doc) return json(405, { message: 'Không hỗ trợ' })
  if (u.pathname === '/config.js') return gui(200, `window.__CAU_HINH__ = ${JSON.stringify({ mayTinh: true, anonKey: 'may-tinh' })}`, { 'content-type': KIEU['.js'], 'cache-control': 'no-store' })
  let d = normalize(join(web, decodeURIComponent(u.pathname)))
  if (!d.startsWith(web + sep) || !KIEU[extname(d)]) d = join(web, 'index.html')
  const tinh = d.includes(`${sep}assets${sep}`)
  try { gui(200, await readFile(d), { 'content-type': KIEU[extname(d)], 'cache-control': tinh ? 'max-age=31536000, immutable' : 'no-cache' }) } catch { gui(404) }
}

const may = createServer((q, s) => traLoi(q, s).catch((e) => { ghiLoi(`${q.method} ${q.url}: ${e.stack}`); if (!s.headersSent) s.writeHead(500, { 'content-type': 'application/json' }); s.end('{"message":"Có lỗi trong phần mềm. Hãy thử lại."}') }))
may.requestTimeout = 0
// Giữ nguyên một cổng để trình duyệt nhớ đăng nhập; cổng bị phần mềm khác chiếm thì dùng cổng kế tiếp
for (cong of [47686, 47687, 47711, 38686, 28686, 0]) {
  if (await new Promise((ok) => { may.once('error', () => ok(false)); may.listen(cong, '127.0.0.1', () => ok(true)) })) break
}
cong = may.address().port

/** Bấm biểu tượng liên tiếp lúc cửa sổ còn đang mở ra thì chỉ tính là một lần. */
let dangHien = null, lucHien = 0
function hienCuaSo() {
  if (dangHien && Date.now() - lucHien < 15_000) return dangHien
  lucHien = Date.now()
  const p = moCuaSo().finally(() => { if (dangHien === p) dangHien = null })
  return (dangHien = p)
}
async function moCuaSo() {
  if (ketNoi.size >= TOI_DA_CUA_SO) return
  const p = await moTrinhDuyet(`http://127.0.0.1:${cong}/`, join(duLieu, 'trinh-duyet'), () => soLanNoi, ghiLoi)
  if (trinhDuyet || !p) return
  if (p.exitCode !== null) { lanCuoiCoNguoi = Date.now(); return }
  trinhDuyet = p; p.on('exit', () => { trinhDuyet = null; lanCuoiCoNguoi = Date.now() })
}
async function thoat(tatLuon = true) {
  if (dangThoat) return
  dangThoat = true
  await Promise.race([new Promise((r) => { xongDong = r; luong.postMessage({ loai: 'dong' }) }), new Promise((r) => setTimeout(r, 20_000))])
  trinhDuyet?.kill()
  if (tatLuon) process.exit(0)
}

chaySo(); sanPhucVu()
await hienCuaSo()
// Cửa sổ đã đóng hết: sao lưu, đóng sổ rồi tắt. Trang đang mở luôn tự nối lại sau vài giây,
// nên 3 phút không có kết nối nào nghĩa là trình duyệt chỉ còn chạy ngầm.
setInterval(() => {
  if (ketNoi.size || tinhTrang.ma === 'dang-mo') return
  if (Date.now() - lanCuoiCoNguoi > (trinhDuyet ? CHO_NGAM : chuaAiVao ? 120_000 : 6_000)) void thoat()
}, 1000)
