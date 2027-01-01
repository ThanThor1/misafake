/** Định dạng hiển thị theo kiểu Việt Nam: 1.234.567 và dd/mm/yyyy, múi giờ Asia/Ho_Chi_Minh. */
export const MUI_GIO = 'Asia/Ho_Chi_Minh'

export function fmtTien(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return ''
  const r = Math.round(n)
  return (r < 0 ? '-' : '') + Math.abs(r).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Số có thể lẻ (số lượng, đơn giá, % thuế): 1234.5 -> "1.234,5" */
export function fmtSo(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return ''
  const [nguyen, le] = Math.abs(n).toFixed(4).split('.')
  const duoi = le.replace(/0+$/, '')
  return (n < 0 ? '-' : '') + nguyen.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (duoi ? ',' + duoi : '')
}

/** Đọc số người dùng gõ. Dấu chấm là phân cách nghìn, dấu phẩy là phần thập phân. */
export function docSo(text: string, thapPhan = false): number | null {
  const am = /^\s*-/.test(text)
  let t = text.replace(/[^\d.,]/g, '')
  if (!t) return null
  if (thapPhan) {
    // "18909.09": một dấu chấm và không phải nhóm 3 số -> hiểu là phần thập phân
    if (!t.includes(',') && /^\d+\.\d+$/.test(t) && !/^\d{1,3}\.\d{3}$/.test(t)) t = t.replace('.', ',')
    t = t.replace(/\./g, '').replace(',', '.').replace(/,/g, '')
  } else {
    t = t.replace(/\./g, '').replace(/,.*$/, '')
  }
  const n = Number(t)
  if (!Number.isFinite(n) || t === '' || t === '.') return null
  return am ? -n : n
}

export function homNay(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: MUI_GIO }).format(new Date())
}

/** "2026-03-05" -> "05/03/2026" */
export function fmtNgay(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export function fmtNgayGio(ts: string | null | undefined): string {
  if (!ts) return ''
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: MUI_GIO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(ts)).replace(/^(\d{2}:\d{2}) (.*)$/, '$2 $1')
}

export function taoNgay(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (y < 1900 || y > 2999 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}

/** Đọc ngày gõ tay: 5/3/2026, 05032026, 050326, 5/3 (năm nay), 5 (tháng này). Sai thì trả về null. */
export function docNgay(text: string, moc = homNay()): string | null {
  const t = text.trim()
  if (!t) return null
  const [ny, nm] = moc.split('-').map(Number)
  const nam = (y: string) => (y.length <= 2 ? 2000 + Number(y) : Number(y))
  let p = t.split(/[^\d]+/).filter(Boolean)
  if (p.length === 1) {
    const s = p[0]
    if (s.length === 8) p = [s.slice(0, 2), s.slice(2, 4), s.slice(4)]
    else if (s.length === 6) p = [s.slice(0, 2), s.slice(2, 4), s.slice(4)]
    else if (s.length === 4) p = [s.slice(0, 2), s.slice(2, 4)]
    else if (s.length > 2) return null
  }
  if (p.length > 3 || (p[2] && ![2, 4].includes(p[2].length))) return null
  return taoNgay(p[2] ? nam(p[2]) : ny, p[1] ? Number(p[1]) : nm, Number(p[0]))
}

export function congNgay(iso: string, soNgay: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + soNgay)
  return d.toISOString().slice(0, 10)
}

/** Bỏ dấu, chữ thường - dùng để tìm kiếm. */
export function boDau(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

export function khop(q: string, ...truong: (string | null | undefined)[]): boolean {
  const t = boDau(q.trim())
  if (!t) return true
  const nguon = boDau(truong.filter(Boolean).join(' '))
  return t.split(/\s+/).every((x) => nguon.includes(x))
}

/** Lọc theo chữ đang gõ, mã trùng hẳn đứng đầu rồi tới mã bắt đầu bằng chữ đó: gõ 334 phải ra TK 334, không phải 3334. */
export function locKhop<T>(q: string, ds: T[], ma: (x: T) => string, chu: (x: T) => string): T[] {
  const t = boDau(q.trim())
  const hang = (x: T) => { const m = boDau(ma(x)); return m === t ? 0 : m.startsWith(t) ? 1 : 2 }
  return ds.filter((x) => khop(q, chu(x))).map((x) => ({ x, h: hang(x) })).sort((a, b) => a.h - b.h).map((r) => r.x)
}
