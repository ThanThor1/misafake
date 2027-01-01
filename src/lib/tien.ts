/**
 * Phép tính tiền chính xác bằng số nguyên (BigInt), không dùng số thực dấu phẩy động.
 * Kết quả luôn làm tròn đến đồng, nửa đồng làm tròn lên (theo trị tuyệt đối) - giống round() của Postgres.
 */
function tachSo(n: number): [bigint, number] {
  // Tối đa 6 số lẻ là đủ cho số lượng, đơn giá và % thuế
  let s = n.toFixed(6)
  s = s.replace(/0+$/, '').replace(/\.$/, '')
  const [a, b = ''] = s.split('.')
  return [BigInt(a + b), b.length]
}

function chiaTron(tu: bigint, mau: bigint): number {
  const am = tu < 0n
  const t = am ? -tu : tu
  const q = (t * 2n + mau) / (mau * 2n)
  return Number(am ? -q : q)
}

/** Thành tiền = số lượng x đơn giá */
export function nhanTien(soLuong: number, donGia: number): number {
  const [a, x] = tachSo(soLuong)
  const [b, y] = tachSo(donGia)
  return chiaTron(a * b, 10n ** BigInt(x + y))
}

/** Tiền thuế = tiền hàng x % thuế */
export function tinhThue(tienHang: number, phanTram: number): number {
  const [a, x] = tachSo(tienHang)
  const [b, y] = tachSo(phanTram)
  return chiaTron(a * b, 100n * 10n ** BigInt(x + y))
}

export const cong = (ds: (number | null | undefined)[]): number => ds.reduce<number>((s, x) => s + (x ?? 0), 0)

/** Chia một số tiền vào các khoản nợ theo thứ tự (khoản đầu danh sách trước). Phần dư là tiền ứng trước. */
export function phanBo(soTien: number, conLai: number[]): { chia: number[]; du: number } {
  let du = Math.max(0, Math.round(soTien))
  const chia = conLai.map((c) => {
    const x = Math.min(du, Math.max(0, c))
    du -= x
    return x
  })
  return { chia, du }
}

const CHU_SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
function docBaSo(n: number, day: boolean): string {
  const tr = Math.floor(n / 100), ch = Math.floor((n % 100) / 10), dv = n % 10
  const kq: string[] = []
  if (day || tr > 0) kq.push(CHU_SO[tr], 'trăm')
  if (ch === 0) {
    if (dv > 0 && (day || tr > 0)) kq.push('lẻ')
  } else kq.push(...(ch === 1 ? ['mười'] : [CHU_SO[ch], 'mươi']))
  if (dv === 1 && ch > 1) kq.push('mốt')
  else if (dv === 5 && ch > 0) kq.push('lăm')
  else if (dv > 0) kq.push(CHU_SO[dv])
  return kq.join(' ')
}

/** 1234567 -> "Một triệu hai trăm ba mươi bốn nghìn năm trăm sáu mươi bảy đồng" */
export function docTien(n: number): string {
  const so = Math.abs(Math.round(n))
  if (so === 0) return 'Không đồng'
  const doc = (x: number, day: boolean): string => {
    if (x >= 1e9) {
      const tren = Math.floor(x / 1e9), duoi = x % 1e9
      return `${doc(tren, day)} tỷ${duoi ? ' ' + doc(duoi, true) : ''}`
    }
    const kq: string[] = []
    let d = day
    for (const [gia, ten] of [[1e6, 'triệu'], [1e3, 'nghìn'], [1, '']] as const) {
      const nhom = Math.floor(x / gia) % 1000
      if (nhom > 0) kq.push(docBaSo(nhom, d) + (ten ? ' ' + ten : ''))
      if (nhom > 0 || d) d = true
    }
    return kq.join(' ')
  }
  const s = (n < 0 ? 'âm ' : '') + doc(so, false) + ' đồng'
  return s[0].toUpperCase() + s.slice(1)
}
