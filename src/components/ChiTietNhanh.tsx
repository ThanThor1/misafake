import { clsx } from 'clsx'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useXemNhanh } from '@/lib/api'
import { fmtSo, fmtTien } from '@/lib/format'
import type { Invoice, Voucher } from '@/lib/types'
import { DangTai, TrangThaiLoi } from './ui'

interface Cot { ten: string; rong?: number; phai?: boolean }

/** Khung "Chi tiết" dưới danh sách: xem nhanh dòng hạch toán, dòng hàng của chứng từ đang chọn mà không phải mở ra. */
export function ChiTietNhanh({ loai, id, so }: { loai: 'voucher' | 'invoice'; id: string; so: string }) {
  // Màn thấp thì để danh sách rộng hết cỡ, người dùng tự mở khi cần; đã bấm một lần thì nhớ theo ý người dùng
  const [mo, setMo] = useState(() => { const v = localStorage.getItem('khung-chi-tiet'); return v ? v === '1' : window.innerHeight >= 800 })
  const { data, error, refetch } = useXemNhanh(mo ? loai : null, id)
  const doi = () => { localStorage.setItem('khung-chi-tiet', mo ? '0' : '1'); setMo(!mo) }
  return (
    <section aria-label="Chi tiết chứng từ" className="shrink-0 border-t border-vien">
      <button type="button" aria-expanded={mo} title={mo ? 'Thu gọn khung chi tiết' : 'Mở khung chi tiết'} onClick={doi} className="flex h-8 w-full items-center gap-2 bg-[#f7f9fa] px-3 text-left hover:bg-[#eef1f4]">
        <b className="font-semibold">Chi tiết</b><span className="text-mo">{so}</span><span className="ml-auto text-mo">{mo ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</span>
      </button>
      {mo && (
        <div className="h-44 overflow-auto border-t border-vien">
          {data ? (data.d ? (data.loai === 'voucher' ? <Phieu v={data.d as Voucher} /> : <HoaDon h={data.d as Invoice} />) : <div className="px-3 py-4 text-mo">Chứng từ này đã bị xóa.</div>)
            : error ? <TrangThaiLoi className="!py-4" error={error} onRetry={() => void refetch()} /> : <DangTai className="!py-6" />}
        </div>)}
    </section>)
}

function Bang({ cot, dong, tong }: { cot: Cot[]; dong: ReactNode[][]; tong: ReactNode[] }) {
  const o = (c: Cot) => clsx('px-2.5 py-1.5', c.phai && 'so text-right')
  return (
    <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: cot.reduce((t, c) => t + (c.rong ?? 200), 0) }}>
      <colgroup>{cot.map((c) => <col key={c.ten} style={c.rong ? { width: c.rong } : undefined} />)}</colgroup>
      <thead><tr>{cot.map((c) => <th key={c.ten} className={clsx(o(c), 'sticky top-0 border-b border-vien bg-[#f1f4f7] text-xs font-semibold text-[#465361]', !c.phai && 'text-left')}>{c.ten}</th>)}</tr></thead>
      <tbody>{dong.map((d, i) => <tr key={i}>{d.map((x, n) => <td key={n} className={clsx(o(cot[n]), 'truncate border-b border-[#edf0f3]')}>{x}</td>)}</tr>)}</tbody>
      <tfoot><tr className="font-semibold">{tong.map((x, n) => <td key={n} className={clsx(o(cot[n]), 'sticky bottom-0 border-t border-vien bg-[#f7f9fa]')}>{x}</td>)}</tr></tfoot>
    </table>)
}

function Phieu({ v }: { v: Voucher }) {
  return (
    <>
      <Bang cot={[{ ten: '#', rong: 40 }, { ten: 'Diễn giải' }, { ten: 'TK Nợ', rong: 90 }, { ten: 'TK Có', rong: 90 }, { ten: 'Số tiền', rong: 150, phai: true }]}
        dong={v.lines.map((l, i) => [i + 1, <span title={l.description || v.description}>{l.description || v.description}</span>, l.debit_account, l.credit_account, fmtTien(l.amount)])} tong={['', 'Tổng', '', '', fmtTien(v.total)]} />
      {v.allocations.length > 0 && <div className="px-3 py-2 text-mo">Thanh toán cho: {v.allocations.map((a) => `${a.doc_no} (${fmtTien(a.amount)})`).join(', ')}</div>}
    </>)
}

function HoaDon({ h }: { h: Invoice }) {
  const ban = h.kind === 'sale'
  return (
    <Bang cot={[{ ten: '#', rong: 40 }, { ten: 'Tên hàng hóa, dịch vụ' }, { ten: 'ĐVT', rong: 70 }, { ten: 'Số lượng', rong: 90, phai: true }, { ten: 'Đơn giá', rong: 120, phai: true }, { ten: 'Thành tiền', rong: 130, phai: true },
      { ten: '% thuế GTGT', rong: 110, phai: true }, { ten: 'Tiền thuế', rong: 120, phai: true }, { ten: ban ? 'TK Nợ' : 'TK Có', rong: 76 }, { ten: ban ? 'TK doanh thu' : 'TK hàng/chi phí', rong: 116 }, { ten: 'TK thuế', rong: 76 }]}
      dong={h.lines.map((l, i) => [i + 1, <span title={l.item_name}>{l.item_name}</span>, l.unit, fmtSo(l.quantity), fmtSo(l.unit_price), fmtTien(l.amount),
        l.vat_exempt ? 'Không chịu thuế' : l.vat_rate === null ? '' : `${fmtSo(l.vat_rate)}%`, fmtTien(l.vat_amount), h.payment_account, l.account_code, l.vat_account])}
      tong={['', 'Tổng', '', '', '', fmtTien(h.subtotal), '', fmtTien(h.vat_total), '', '', '']} />)
}
