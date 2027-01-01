import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, CanhBao, DangTai, Modal, Tien, TrangThaiLoi, TrangThaiTrong, enterSangO, toast } from '@/components/ui'
import { NumberInput } from '@/components/ui/nhap'
import { api, useGhi, useOpenItems } from '@/lib/api'
import { fmtNgay, fmtTien } from '@/lib/format'
import { duongDan } from '@/lib/nghiepvu'
import { cong, phanBo } from '@/lib/tien'
import type { Ben } from '@/lib/types'
import { tenKhoanNo } from './chung'

/** Trừ tiền ứng trước vào các hóa đơn còn nợ. Tự chia sẵn theo hạn thanh toán, người dùng sửa được từng số. */
export function DoiTruModal({ ben, partnerId, tenDoiTuong, onClose }: { ben: Ben; partnerId: string; tenDoiTuong: string; onClose: () => void }) {
  const { data, error, refetch } = useOpenItems(ben, partnerId)
  const ghi = useGhi(api.applyAdvances)
  const [sua, setSua] = useState<Record<string, number> | null>(null) // null: đang dùng số chia sẵn
  const items = data?.items ?? [], ung = data?.advance ?? 0
  const chiaSan = useMemo(() => {
    const ds = data?.items ?? []
    const { chia } = phanBo(data?.advance ?? 0, ds.map((x) => x.remaining))
    return Object.fromEntries(ds.map((x, i) => [x.item_id, chia[i]]))
  }, [data])
  const so = sua ?? chiaSan
  const tong = cong(items.map((x) => so[x.item_id]))
  const vuot = tong > ung

  const luu = async () => {
    if (ghi.isPending || !data || ung <= 0) return
    const targets = items.filter((x) => (so[x.item_id] ?? 0) > 0).map((x) => ({ target_type: x.item_type, target_id: x.item_id, amount: Math.min(so[x.item_id], x.remaining) }))
    if (!targets.length) return toast.canhBao('Chưa nhập số tiền đối trừ cho hóa đơn nào.')
    if (vuot) return toast.canhBao(`Tổng đối trừ vượt quá tiền ứng trước còn lại (${fmtTien(ung)}).`)
    try {
      await ghi.mutateAsync({ side: ben, partner_id: partnerId, targets })
      toast.ok(`Đã trừ ${fmtTien(tong)} đồng tiền ứng trước vào ${targets.length} khoản nợ.`)
      onClose()
    } catch (e) { toast.loi(e) }
  }

  return (
    <Modal title={`Đối trừ ứng trước - ${tenDoiTuong}`} width={820} onClose={onClose} onSave={luu} footer={<>
      <Button onClick={onClose}>Hủy</Button>
      <Button kieu="chinh" dangChay={ghi.isPending} disabled={!data || tong <= 0 || vuot} onClick={luu}>Đối trừ</Button></>}>
      {error ? <TrangThaiLoi error={error} onRetry={refetch} /> : !data ? <DangTai /> : ung <= 0 ? (
        <TrangThaiTrong title="Không còn tiền ứng trước để đối trừ" />
      ) : items.length === 0 ? (
        <TrangThaiTrong title="Không còn hóa đơn nào chưa thanh toán" hint={`Tiền ứng trước ${fmtTien(ung)} đồng sẽ được trừ khi có hóa đơn mới.`} />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
            <span><span className="text-mo">Tiền ứng trước còn: </span><Tien v={ung} dam /></span>
            <span><span className="text-mo">Đối trừ lần này: </span><Tien v={tong} dam mau={vuot ? 'am' : 'chinh'} /></span>
            <span><span className="text-mo">Còn lại sau đối trừ: </span><Tien v={ung - tong} dam /></span>
            {sua && <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setSua(null)}>Chia lại theo hạn</button>}
          </div>
          {vuot && <CanhBao mau="do">Tổng đối trừ đang vượt tiền ứng trước {fmtTien(tong - ung)} đồng. Hãy giảm bớt ở một hóa đơn.</CanhBao>}
          <div className="overflow-x-auto" onKeyDown={(e) => enterSangO(e)}>
            <table className="w-full min-w-[640px] border-separate border-spacing-0 border-t border-l border-[#e6eaee] [&_td]:border-r [&_td]:border-b [&_td]:border-[#e6eaee] [&_th]:border-r [&_th]:border-b [&_th]:border-[#e6eaee]">
              <thead><tr className="bg-[#f1f4f7] text-xs text-[#465361] [&_th]:px-2.5 [&_th]:py-2 [&_th]:font-semibold">
                <th className="text-left">Hóa đơn</th><th className="text-left">Ngày</th><th className="text-left">Hạn thanh toán</th><th className="text-right">Tổng tiền</th><th className="text-right">Còn nợ</th><th className="w-40 text-right">Đối trừ</th></tr></thead>
              <tbody>{items.map((x) => (
                <tr key={x.item_id} className="[&_td]:px-2.5">
                  <td>{x.item_type === 'invoice' ? <Link className="text-brand-700 hover:underline" to={duongDan.hoaDon(x.item_id)}>{tenKhoanNo(x)}</Link> : tenKhoanNo(x)}{x.item_type !== 'opening' && x.invoice_no && <span className="ml-1.5 text-xs text-mo">{x.doc_no}</span>}</td>
                  <td className="so">{x.item_type === 'opening' ? '' : fmtNgay(x.doc_date)}</td><td className="so">{fmtNgay(x.due_date) || <span className="text-mo">Không có hạn</span>}</td>
                  <td className="so text-right">{fmtTien(x.total)}</td><td className="so text-right">{fmtTien(x.remaining)}</td>
                  <td className="!p-0"><NumberInput luoi aria-label={`Đối trừ vào ${tenKhoanNo(x)}`} value={so[x.item_id] || null} onChange={(v) => setSua({ ...so, [x.item_id]: Math.min(v ?? 0, x.remaining) })} /></td>
                </tr>))}</tbody>
            </table>
          </div>
          <p className="text-xs text-mo">Phiếu ứng trước cũ nhất được trừ trước. Có thể bỏ đối trừ sau này trong chi tiết công nợ, tab Lịch sử thanh toán.</p>
        </div>)}
    </Modal>)
}
