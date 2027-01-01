// Chạy không có cửa sổ dòng lệnh nên không có chỗ in chữ: thay bằng chỗ in rỗng, nếu không Node có thể tắt ngay lúc mở.
const { Writable, Readable } = require('node:stream')
for (const ten of ['stdout', 'stderr']) Object.defineProperty(process, ten, { configurable: true, enumerable: true, value: new Writable({ write(_x, _m, xong) { xong() } }) })
Object.defineProperty(process, 'stdin', { configurable: true, enumerable: true, value: Readable.from([]) })
import('./main.mjs').catch((e) => {
  const { appendFileSync, mkdirSync } = require('node:fs'), { join } = require('node:path')
  const d = process.env.SO_GON_DU_LIEU || join(process.env.APPDATA || require('node:os').homedir(), 'SoGon')
  try { mkdirSync(d, { recursive: true }); appendFileSync(join(d, 'loi.txt'), `${new Date().toISOString()} Không khởi động được: ${e.stack}\n`) } catch { /* hết cách */ }
  process.exit(1)
})
