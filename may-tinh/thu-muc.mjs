// Tìm thư mục Documents thật của người dùng trên Windows.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

/** Lấy đường dẫn "Personal" trong nội dung file .reg, đủ dấu tiếng Việt. */
export function docPersonal(reg, env = process.env) {
  const v = /^"Personal"=(hex\(2\):(?:[0-9a-f]{2},?(?:\\\r?\n\s*)?)*|"(?:[^"\\]|\\.)*")/im.exec(reg)?.[1]
  if (!v) return null
  const d = v[0] === '"' ? v.slice(1, -1).replace(/\\(.)/g, '$1') : Buffer.from(v.slice(7).replace(/[^0-9a-f]/gi, ''), 'hex').toString('utf16le').replace(/\0+$/, '')
  return d.replace(/%([^%]+)%/g, (_, k) => env[k] ?? '')
}

/**
 * OneDrive hoặc người dùng có thể đã chuyển thư mục này đi chỗ khác, nên phải hỏi Windows.
 * Dùng "reg export" vì nó ghi ra UTF-16; "reg query" in theo bảng mã dòng lệnh nên làm hỏng tên có dấu như "Tài liệu".
 */
export async function thuMucDocuments() {
  const macDinh = join(homedir(), 'Documents')
  if (process.platform !== 'win32') return macDinh
  const tam = join(tmpdir(), `so-gon-${process.pid}.reg`)
  try {
    await new Promise((ok) => execFile('reg.exe', ['export', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', tam, '/y'], { windowsHide: true, timeout: 5000 }, ok))
    const d = docPersonal(await readFile(tam, 'utf16le'))
    return d && /^([a-z]:|\\)\\/i.test(d) && existsSync(d) ? d : macDinh
  } catch { return macDinh } finally { await rm(tam, { force: true }).catch(() => {}) }
}
