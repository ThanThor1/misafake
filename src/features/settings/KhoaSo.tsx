import { Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { Button, CanhBao, Field, hoiLai, toast, useLop } from '@/components/ui'
import { DateInput } from '@/components/ui/nhap'
import { api, useGhi } from '@/lib/api'
import { fmtNgay, homNay } from '@/lib/format'
import { tinhKy } from '@/lib/ky'
import type { Settings } from '@/lib/types'
import { Khoi } from './chung'

export function KhoaSo({ s }: { s: Settings }) {
  const [ngay, setNgay] = useState(() => { const d = tinhKy('thang-truoc').den; return d >= s.start_date && (!s.lock_date || d > s.lock_date) ? d : '' })
  const ghi = useGhi(api.saveSettings)
  const luu = async (lock_date: string | null, xong: string) => {
    try { await ghi.mutateAsync({ lock_date }); toast.ok(xong) } catch (e) { toast.loi(e) }
  }
  const khoa = async () => {
    if (ghi.isPending) return
    if (!ngay) return toast.loi('Hãy chọn ngày khóa sổ.')
    if (ngay < s.start_date) return toast.loi(`Ngày khóa sổ phải từ ngày bắt đầu ghi sổ (${fmtNgay(s.start_date)}) trở đi.`)
    if (ngay === s.lock_date) return toast.tin(`Sổ đang khóa đúng đến ngày ${fmtNgay(ngay)} rồi.`)
    const lui = s.lock_date !== null && ngay < s.lock_date
    const ok = await hoiLai({
      title: `Khóa sổ đến hết ngày ${fmtNgay(ngay)}?`,
      message: lui ? `Sổ đang khóa đến ${fmtNgay(s.lock_date)}. Lùi về ${fmtNgay(ngay)} nghĩa là chứng từ sau ngày này sẽ sửa, xóa được trở lại.`
        : `Chứng từ có ngày hạch toán từ ${fmtNgay(ngay)} trở về trước sẽ không thêm, sửa, xóa được nữa.${ngay >= homNay() ? '\n\nLưu ý: ngày này là hôm nay hoặc ở tương lai, bạn sẽ không lập được chứng từ mới cho đến hết ngày đó.' : ''}`,
      ok: 'Khóa sổ', nguyHiem: lui || ngay >= homNay(),
    })
    if (ok) await luu(ngay, `Đã khóa sổ đến hết ngày ${fmtNgay(ngay)}.`)
  }
  const mo = async () => {
    if (ghi.isPending) return
    if (await hoiLai({ title: 'Mở khóa sổ?', message: `Mọi chứng từ từ ${fmtNgay(s.lock_date)} trở về trước sẽ sửa và xóa được. Số liệu đã báo cáo có thể bị thay đổi.\n\nViệc mở khóa được ghi vào nhật ký.`, ok: 'Mở khóa', nguyHiem: true })) await luu(null, 'Đã mở khóa sổ. Nhớ khóa lại sau khi sửa xong.')
  }
  useLop(true, { onSave: khoa })
  return (
    <Khoi title="Khóa sổ" moTa="Sau khi đã đối chiếu và nộp báo cáo, hãy khóa sổ để số liệu cũ không bị sửa hoặc xóa nhầm.">
      <div className="max-w-xl space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-vien p-4">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${s.lock_date ? 'bg-brand-50 text-brand-700' : 'bg-[#eef1f4] text-mo'}`}>{s.lock_date ? <Lock size={19} /> : <LockOpen size={19} />}</span>
          <div className="min-w-0 flex-1"><div className="font-semibold">{s.lock_date ? `Đang khóa đến hết ngày ${fmtNgay(s.lock_date)}` : 'Sổ đang mở'}</div><div className="text-mo">{s.lock_date ? 'Chứng từ từ ngày này trở về trước không thêm, sửa, xóa được.' : `Mọi chứng từ từ ngày ${fmtNgay(s.start_date)} đều sửa được.`}</div></div>
          {s.lock_date && <Button icon={<LockOpen size={15} />} disabled={ghi.isPending} onClick={mo}>Mở khóa</Button>}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Khóa đến hết ngày" className="w-44"><DateInput value={ngay} onChange={setNgay} /></Field>
          <Button kieu="chinh" icon={<Lock size={15} />} title="Ctrl + S" dangChay={ghi.isPending} disabled={!ngay} onClick={khoa}>Khóa sổ</Button>
        </div>
        <CanhBao mau="lam">Khóa sổ cũng khóa phần số dư đầu kỳ. Phiếu thu chi lập sau ngày khóa vẫn thanh toán được cho hóa đơn trong kỳ đã khóa.</CanhBao>
      </div>
    </Khoi>)
}
