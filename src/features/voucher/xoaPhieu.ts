import { hoiLai } from '@/components/ui'
import { fmtTien } from '@/lib/format'
import type { Voucher } from '@/lib/types'
import { laChuyenTien } from './trangThai'

/** Hỏi lại trước khi xóa phiếu, nói rõ hóa đơn nào sẽ trở lại trạng thái còn nợ. */
export function hoiXoaPhieu(v: Voucher): Promise<boolean> {
  const hd = v.allocations.map((a) => `• ${a.doc_no}${a.invoice_no ? ` (số HĐ ${a.invoice_no})` : ''}: ${fmtTien(a.amount)} đồng`)
  const y = hd.length
    ? `Phiếu đang ghi nhận thanh toán cho:\n${hd.join('\n')}\n\nXóa phiếu thì các khoản này trở lại trạng thái còn nợ.`
    : laChuyenTien(v.reason) ? 'Chứng từ này sẽ biến mất ở cả sổ quỹ và sổ tiền gửi.' : 'Chứng từ sẽ bị xóa khỏi sổ và số dư được tính lại.'
  return hoiLai({ title: `Xóa ${v.doc_no} - ${fmtTien(v.total)} đồng?`, message: y, ok: 'Xóa', huy: 'Không xóa', nguyHiem: true })
}
