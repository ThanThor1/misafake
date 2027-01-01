import { useState } from 'react'
import { homNay, taoNgay } from './format'

export type KieuKy = 'thang-nay' | 'thang-truoc' | 'quy-nay' | 'nam-nay' | 'nam-truoc' | 'tuy-chon'
export interface Ky { kieu: KieuKy; tu: string; den: string }

export const TEN_KY: Record<KieuKy, string> = {
  'thang-nay': 'Tháng này', 'thang-truoc': 'Tháng trước', 'quy-nay': 'Quý này', 'nam-nay': 'Năm nay', 'nam-truoc': 'Năm trước', 'tuy-chon': 'Tùy chọn',
}

const cuoiThang = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)

export function tinhKy(kieu: Exclude<KieuKy, 'tuy-chon'>, moc = homNay()): Ky {
  const [y, m] = moc.split('-').map(Number)
  const thang = (yy: number, a: number, b: number): Ky => ({ kieu, tu: taoNgay(yy, a, 1)!, den: cuoiThang(yy, b) })
  switch (kieu) {
    case 'thang-nay': return thang(y, m, m)
    case 'thang-truoc': return m === 1 ? thang(y - 1, 12, 12) : thang(y, m - 1, m - 1)
    case 'quy-nay': { const q = Math.floor((m - 1) / 3) * 3 + 1; return thang(y, q, q + 2) }
    case 'nam-nay': return thang(y, 1, 12)
    case 'nam-truoc': return thang(y - 1, 1, 12)
  }
}

/** Nhớ kỳ đang chọn của từng màn trong phiên làm việc. */
export function useKy(khoa: string, macDinh: Exclude<KieuKy, 'tuy-chon'> = 'thang-nay') {
  const [ky, set] = useState<Ky>(() => {
    try {
      const luu = JSON.parse(sessionStorage.getItem('ky:' + khoa) ?? 'null') as Ky | null
      if (luu) return luu.kieu === 'tuy-chon' ? luu : tinhKy(luu.kieu)
    } catch { /* dữ liệu hỏng thì dùng mặc định */ }
    return tinhKy(macDinh)
  })
  return [ky, (k: Ky) => { sessionStorage.setItem('ky:' + khoa, JSON.stringify(k)); set(k) }] as const
}
