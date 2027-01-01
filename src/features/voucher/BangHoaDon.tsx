import { useNavigate } from 'react-router-dom'
import { BangNhap, type CotNhap } from '@/components/ChungTu'
import { Badge, Checkbox } from '@/components/ui'
import { NumberInput } from '@/components/ui/nhap'
import { fmtNgay, fmtTien, homNay } from '@/lib/format'
import { duongDan } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { OpenItem, VoucherAllocation } from '@/lib/types'
import { khoaNo, soNgay } from './trangThai'

const o = 'block truncate px-2 py-1.5'

function Han({ han }: { han: string | null }) {
  if (!han) return <span className={o + ' text-mo'}>Không ghi hạn</span>
  const qua = soNgay(han, homNay())
  return <span className={o}>{fmtNgay(han)} {qua > 0 && <Badge mau="do">Quá {qua} ngày</Badge>}</span>
}

/** Bảng hóa đơn còn nợ để tích chọn và nhập số tiền trả từng hóa đơn. */
export function BangConNo({ items, chia, thu, loi, onTich, onTichHet, onSoTien, onChot }: {
  items: OpenItem[]; chia: Record<string, number | null>; thu: boolean; loi: boolean
  onTich: (it: OpenItem, on: boolean) => void; onTichHet: (on: boolean) => void; onSoTien: (it: OpenItem, v: number | null) => void; onChot: () => void
}) {
  const rows = items.map((it) => ({ ...it, khoa: khoaNo(it.item_type, it.item_id) }))
  const so = rows.filter((r) => r.khoa in chia).length
  const cot: CotNhap<(typeof rows)[number]>[] = [
    { key: 'tich', width: 44, align: 'center', header: <Checkbox nhan="Chọn tất cả hóa đơn" checked={so === rows.length} motPhan={so > 0} onChange={onTichHet} />, total: '',
      render: (r) => <Checkbox nhan={`Chọn ${r.doc_no}`} checked={r.khoa in chia} onChange={(v) => onTich(r, v)} /> },
    { key: 'so', header: 'Số chứng từ', width: 112, total: 'Tổng', render: (r) => <span className={o}>{r.doc_no}</span> },
    { key: 'hd', header: 'Hóa đơn', width: 140, render: (r) => <span className={o} title={`${r.series} ${r.invoice_no}`}>{r.series} {r.invoice_no}</span> },
    { key: 'ngay', header: 'Ngày', width: 96, render: (r) => <span className={o + ' so'}>{fmtNgay(r.doc_date)}</span> },
    { key: 'han', header: 'Hạn thanh toán', width: 186, render: (r) => <Han han={r.due_date} /> },
    { key: 'mota', header: 'Diễn giải', render: (r) => <span className={o} title={r.description}>{r.description}</span> },
    { key: 'tong', header: 'Tổng tiền', width: 118, align: 'right', total: fmtTien(cong(rows.map((r) => r.total))), render: (r) => <span className={o + ' so'}>{fmtTien(r.total)}</span> },
    { key: 'tra', header: thu ? 'Đã thu' : 'Đã trả', width: 118, align: 'right', total: fmtTien(cong(rows.map((r) => r.paid))), render: (r) => <span className={o + ' so text-mo'}>{fmtTien(r.paid)}</span> },
    { key: 'con', header: 'Còn nợ', width: 118, align: 'right', total: fmtTien(cong(rows.map((r) => r.remaining))), render: (r) => <span className={o + ' so font-medium'}>{fmtTien(r.remaining)}</span> },
    { key: 'nay', header: thu ? 'Thu lần này' : 'Trả lần này', width: 140, align: 'right', total: fmtTien(cong(Object.values(chia))),
      render: (r) => <NumberInput luoi loi={loi || (chia[r.khoa] ?? 0) > r.remaining} aria-label={`Số tiền cho ${r.doc_no}`} value={chia[r.khoa] ?? null} onChange={(v) => onSoTien(r, v)} onBlur={onChot} className="font-semibold" /> },
  ]
  return <BangNhap rows={rows} cot={cot} readOnly />
}

/** Bảng các hóa đơn phiếu này đã thanh toán hoặc đối trừ (chỉ xem). */
export function BangDaTra({ ds, thu }: { ds: VoucherAllocation[]; thu: boolean }) {
  const nav = useNavigate()
  const rows = ds.map((a) => ({ ...a, khoa: a.id }))
  const cot: CotNhap<(typeof rows)[number]>[] = [
    { key: 'so', header: 'Số chứng từ', width: 130, render: (r) => r.target_type === 'opening' ? <span className={o}>{r.doc_no}</span>
      : <button type="button" className={o + ' text-brand-700 hover:underline'} onClick={() => nav(r.target_type === 'invoice' ? duongDan.hoaDon(r.target_id) : duongDan.phieu(r.target_id))}>{r.doc_no}</button> },
    { key: 'hd', header: 'Hóa đơn', render: (r) => <span className={o}>{r.series} {r.invoice_no}</span> },
    { key: 'ngay', header: 'Ngày', width: 100, render: (r) => <span className={o + ' so'}>{fmtNgay(r.doc_date)}</span> },
    { key: 'han', header: 'Hạn thanh toán', width: 120, render: (r) => <span className={o + ' so'}>{fmtNgay(r.due_date)}</span> },
    { key: 'tong', header: 'Tổng tiền', width: 140, align: 'right', render: (r) => <span className={o + ' so'}>{fmtTien(r.total)}</span> },
    { key: 'nay', header: thu ? 'Thu bằng phiếu này' : 'Trả bằng phiếu này', width: 160, align: 'right', total: fmtTien(cong(rows.map((r) => r.amount))), render: (r) => <span className={o + ' so font-semibold'}>{fmtTien(r.amount)}</span> },
  ]
  return <BangNhap rows={rows} cot={cot} readOnly />
}
