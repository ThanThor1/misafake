// Tìm trình duyệt có sẵn trong máy và mở Sổ Gọn thành một cửa sổ riêng, không có thanh địa chỉ.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

function danhSach() {
  if (process.env.SO_GON_TRINH_DUYET) return process.env.SO_GON_TRINH_DUYET.split('|')
  if (process.platform !== 'win32') return ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(existsSync)
  const goc = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
  return ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'CocCoc/Browser/Application/browser.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe']
    .flatMap((x) => goc.map((g) => join(g, x))).filter(existsSync)
}

const chayRieng = (lenh, thamSo) => new Promise((ok) => {
  const p = spawn(lenh, thamSo, { stdio: 'ignore', detached: true })
  p.once('spawn', () => { p.unref(); ok(p) }); p.once('error', () => ok(null))
})

/**
 * Mở lần lượt từng trình duyệt cho tới khi trang thật sự nối được vào phần mềm; cái nào vừa mở đã tắt (hỏng, bị công ty chặn) thì
 * chuyển sang cái kế tiếp, cuối cùng nhờ trình duyệt mặc định của máy.
 * Hồ sơ trình duyệt để riêng: không dính tiện ích hay tab của người dùng, và tiến trình tắt đúng lúc cửa sổ đóng.
 * @param {() => number} soLanNoi số lần có trang nối vào, tính từ đầu
 * @returns tiến trình trình duyệt, hoặc null khi không theo dõi được lúc nào đóng
 */
export async function moTrinhDuyet(url, hoSo, soLanNoi, ghiLoi) {
  const co = [`--app=${url}`, `--user-data-dir=${hoSo}`, '--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--disable-sync', '--disable-features=Translate', '--lang=vi', '--start-maximized', ...(process.env.SO_GON_THAM_SO?.split(' ') ?? [])]
  const dau = soLanNoi()
  for (const x of danhSach()) {
    const p = await chayRieng(x, co)
    if (!p) { ghiLoi('Không mở được ' + x); continue }
    let ma, het = 0
    p.once('exit', (c) => { ma = c; het = Date.now() })
    for (;;) {
      await new Promise((r) => setTimeout(r, 200))
      if (soLanNoi() > dau) return het ? null : p
      // Đã tắt: có thể vừa nhờ cửa sổ đang mở hiện thêm trang, nên đợi thêm chút rồi mới kết luận là hỏng
      if (het && Date.now() - het > 4000) break
    }
    ghiLoi(`${x} tắt ngay khi mở, mã ${ma}`)
  }
  if (process.platform === 'win32') await chayRieng('rundll32.exe', ['url.dll,FileProtocolHandler', url])
  else await chayRieng(process.platform === 'darwin' ? 'open' : 'xdg-open', [url])
  return null
}

export const moThuMuc = (d) => chayRieng(process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open', [d])
