import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronDown, Landmark } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, Menu } from '@/components/ui'
import { fmtNgay, fmtTien } from '@/lib/format'
import { duongDan } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { Ben, DueItem, LoaiPhieu } from '@/lib/types'

function HanTra({ ngay }: { ngay: number }) {
  if (ngay < 0) return <Badge mau="do">Quá hạn {-ngay} ngày</Badge>
  if (ngay === 0) return <Badge mau="vang">Đến hạn hôm nay</Badge>
  return <Badge mau="vang">Còn {ngay} ngày</Badge>
}

/** Danh sách khoản nợ quá hạn và sắp đến hạn của một bên, kèm nút thu / trả nhanh. */
export function HoaDonDenHan({ ben, items, soNgay }: { ben: Ben; items: DueItem[]; soNgay: number }) {
  const nav = useNavigate()
  const thu = ben === 'receivable'
  const ds = items.filter((x) => x.side === ben)
  const mo = (loai: LoaiPhieu, x: DueItem) => nav(duongDan.phieuMoi(loai, { lyDo: thu ? 'collect_invoice' : 'pay_invoice', doiTuong: x.partner_id, hoaDon: x.item_id }))
  return (
    <section className="khoi flex min-w-0 flex-col" aria-labelledby={`den-han-${ben}`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-vien px-4 py-2.5">
        <h2 id={`den-han-${ben}`} className="font-semibold">{thu ? 'Phải thu' : 'Phải trả'} quá hạn và sắp đến hạn</h2>
        {ds.length > 0 && <span className="so shrink-0 font-semibold">{fmtTien(cong(ds.map((x) => x.remaining)))}</span>}
      </div>
      {ds.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 px-4 py-9 text-center text-mo"><CheckCircle2 size={26} strokeWidth={1.5} className="text-brand-500" />{thu ? `Không có khoản phải thu nào quá hạn hoặc đến hạn trong ${soNgay} ngày tới.` : `Không có khoản phải trả nào quá hạn hoặc đến hạn trong ${soNgay} ngày tới.`}</div>
      ) : (
        <ul className="max-h-[336px] divide-y divide-[#edf0f3] overflow-y-auto">
          {ds.map((x) => (
            <li key={x.item_type + x.item_id} className="flex items-center gap-3 px-4 py-2 hover:bg-[#f3f8f6]">
              <div className="min-w-0 flex-1">
                <Link to={duongDan.congNo(ben, x.partner_id)} className="block truncate font-medium hover:text-brand-700 hover:underline">{x.partner_name}</Link>
                <span className="block truncate text-xs text-mo">{x.item_type === 'opening' ? 'Nợ đầu kỳ' : x.invoice_no ? `HĐ ${x.invoice_no} (${x.doc_no})` : x.doc_no} · hạn {fmtNgay(x.due_date)}</span>
              </div>
              <div className="shrink-0 text-right"><div className="so font-semibold">{fmtTien(x.remaining)}</div><HanTra ngay={x.days_left} /></div>
              <Menu width={190} items={thu
                ? [{ label: 'Thu tiền mặt', icon: <ArrowDownToLine size={15} />, onClick: () => mo('PT', x) }, { label: 'Thu tiền gửi', icon: <Landmark size={15} />, onClick: () => mo('NTTK', x) }]
                : [{ label: 'Trả tiền mặt', icon: <ArrowUpFromLine size={15} />, onClick: () => mo('PC', x) }, { label: 'Trả chuyển khoản', icon: <Landmark size={15} />, onClick: () => mo('UNC', x) }]}
                trigger={({ ref, onClick, open }) => <Button ref={ref} kieu="nhat" className="!h-7 !px-2" aria-expanded={open} aria-label={`${thu ? 'Thu' : 'Trả'} tiền ${x.partner_name}`} onClick={onClick}>{thu ? 'Thu' : 'Trả'}<ChevronDown size={13} /></Button>} />
            </li>))}
        </ul>)}
      {ds.length > 0 && <Link to={duongDan.congNo(ben)} className="border-t border-vien px-4 py-2 text-center font-medium text-brand-700 hover:bg-brand-50">Xem toàn bộ công nợ</Link>}
    </section>)
}
