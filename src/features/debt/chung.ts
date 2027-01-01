import { useState } from 'react'
import { toast } from '@/components/ui'
import { taoWorkbook, taiVe } from '@/lib/excel'
import { boDau, homNay } from '@/lib/format'
import type { Ky } from '@/lib/ky'
import { supabase } from '@/lib/supabase'
import type { Ben, DebtDetail, LoaiKhoanNo, LoaiPhieu, LyDo, Settings } from '@/lib/types'
import { dungBienBan } from './bienBan'

export const BEN_TU_URL: Record<string, Ben> = { 'phai-thu': 'receivable', 'phai-tra': 'payable' }

/** Chữ dùng trên màn hình cho từng bên công nợ */
export const CHU: Record<Ben, {
  tieuDe: string; doiTuong: string; conNo: string; hanhDong: string; ungTruoc: string; chuThichAm: string
  tienMat: LoaiPhieu; tienGui: LoaiPhieu; lyDo: LyDo
}> = {
  receivable: {
    tieuDe: 'Phải thu khách hàng', doiTuong: 'khách hàng', conNo: 'Còn phải thu', hanhDong: 'Thu tiền', ungTruoc: 'Khách ứng trước chưa trừ',
    chuThichAm: 'Số âm (màu đỏ) nghĩa là khách hàng đã ứng trước nhiều hơn số còn nợ.', tienMat: 'PT', tienGui: 'NTTK', lyDo: 'collect_invoice',
  },
  payable: {
    tieuDe: 'Phải trả nhà cung cấp', doiTuong: 'nhà cung cấp', conNo: 'Còn phải trả', hanhDong: 'Trả tiền', ungTruoc: 'Đã ứng trước chưa trừ',
    chuThichAm: 'Số âm (màu đỏ) nghĩa là công ty đã ứng trước cho nhà cung cấp nhiều hơn số còn nợ.', tienMat: 'PC', tienGui: 'UNC', lyDo: 'pay_invoice',
  },
}

/** "1C26TAA 00000123" nếu có số hóa đơn, không thì số chứng từ */
export function tenKhoanNo(x: { item_type?: LoaiKhoanNo; target_type?: LoaiKhoanNo; doc_no: string; series?: string; invoice_no?: string }): string {
  if ((x.item_type ?? x.target_type) === 'opening') return 'Nợ đầu kỳ'
  return x.invoice_no ? `${x.series ?? ''} ${x.invoice_no}`.trim() : x.doc_no
}

/** Xuất biên bản đối chiếu công nợ: luôn lấy số liệu mới nhất từ database ngay lúc bấm. */
export function useXuatBienBan(ben: Ben, ky: Ky, settings: Settings | undefined) {
  const [dang, setDang] = useState<string | null>(null)
  const xuat = async (partnerId: string) => {
    if (dang || !settings) return
    setDang(partnerId)
    try {
      // Kỳ "Năm nay" kéo tới 31/12: biên bản chỉ chốt đến hôm nay, không chốt số của ngày chưa tới
      const nay = homNay()
      const den = ky.den > nay && ky.tu <= nay ? nay : ky.den
      const { data, error } = await supabase.rpc('debt_detail', { p_side: ben, p_partner: partnerId, p_from: ky.tu, p_to: den })
      if (error) throw error
      const chiTiet = data as DebtDetail
      const wb = await taoWorkbook()
      dungBienBan(wb, { ben, tu: ky.tu, den, ngayLap: nay, congTy: settings, chiTiet })
      const ten = boDau(chiTiet.partner.code).toUpperCase().replace(/[^A-Z0-9._-]+/g, '-')
      await taiVe(wb, `Doi-chieu-cong-no_${ten}_${den.split('-').reverse().join('-')}.xlsx`)
      toast.ok(`Đã xuất biên bản đối chiếu với ${chiTiet.partner.name}.`)
    } catch (e) { toast.loi(e) } finally { setDang(null) }
  }
  return { xuat, dang }
}
