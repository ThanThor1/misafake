import { AccountPicker } from '@/components/chon'
import { Field } from '@/components/ui'
import { NumberInput } from '@/components/ui/nhap'
import { useAccounts } from '@/lib/api'
import { fmtTien } from '@/lib/format'
import type { Settings } from '@/lib/types'
import { Khoi, useFormThietLap } from './chung'

type KhoaTK = 'acc_cash' | 'acc_bank' | 'acc_receivable' | 'acc_payable' | 'acc_revenue' | 'acc_vat_out' | 'acc_purchase' | 'acc_vat_in' | 'acc_expense' | 'acc_other_in' | 'acc_other_out'
const NHOM: { ten: string; muc: { k: KhoaTK; ten: string; batDau?: string[] }[] }[] = [
  { ten: 'Tiền và công nợ', muc: [
    { k: 'acc_cash', ten: 'Tiền mặt', batDau: ['111'] }, { k: 'acc_bank', ten: 'Tiền gửi ngân hàng', batDau: ['112'] },
    { k: 'acc_receivable', ten: 'Phải thu khách hàng', batDau: ['131'] }, { k: 'acc_payable', ten: 'Phải trả nhà cung cấp', batDau: ['331'] }] },
  { ten: 'Hóa đơn', muc: [
    { k: 'acc_revenue', ten: 'Doanh thu bán hàng', batDau: ['511', '515', '711'] }, { k: 'acc_vat_out', ten: 'Thuế GTGT đầu ra', batDau: ['333'] },
    { k: 'acc_purchase', ten: 'Hàng mua vào', batDau: ['15', '2', '6'] }, { k: 'acc_vat_in', ten: 'Thuế GTGT đầu vào', batDau: ['133'] }] },
  { ten: 'Phiếu thu, phiếu chi', muc: [
    { k: 'acc_expense', ten: 'Chi phí', batDau: ['6', '8', '2', '15'] }, { k: 'acc_other_in', ten: 'Thu khác' }, { k: 'acc_other_out', ten: 'Chi khác' }] },
]
const TAT_CA = NHOM.flatMap((n) => n.muc)

export function MacDinh({ s }: { s: Settings }) {
  const { data: tk } = useAccounts()
  const { f, dat, nut } = useFormThietLap(s, (x) => {
    const thieu = TAT_CA.find((m) => !x[m.k])
    if (thieu) return `Chưa chọn tài khoản cho mục "${thieu.ten}".`
    if (x.cash_vat_threshold === null || x.default_due_days === null || x.due_soon_days === null) return 'Còn ô số chưa nhập. Nhập 0 nếu không dùng.'
    if (x.default_due_days > 3650) return 'Số ngày nợ mặc định tối đa là 3.650 ngày.'
    if (x.due_soon_days > 365) return 'Số ngày báo trước tối đa là 365 ngày.'
    return null
  })
  // Ô để trống được giữ là null cho tới lúc cất, để người dùng xóa đi gõ lại
  const so = (k: 'cash_vat_threshold' | 'default_due_days' | 'due_soon_days') => ({ value: f[k] as number | null, onChange: (v: number | null) => dat({ [k]: v } as Partial<Settings>) })
  return (
    <Khoi title="Mặc định khi lập chứng từ" moTa="Phần mềm điền sẵn theo các giá trị này. Bạn vẫn sửa được trên từng chứng từ, chứng từ đã cất không thay đổi." chan={nut}>
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-3">
        {NHOM.map((n) => (
          <div key={n.ten}>
            <h3 className="mb-2 font-semibold">{n.ten}</h3>
            <div className="space-y-3">
              {n.muc.map((m) => (
                <Field key={m.k} label={m.ten} error={!f[m.k] ? 'Chưa chọn tài khoản' : undefined} hint={tk?.find((a) => a.code === f[m.k])?.name}>
                  <AccountPicker aria-label={m.ten} value={f[m.k]} batDau={m.batDau} loi={!f[m.k]} onChange={(v) => dat({ [m.k]: v } as Partial<Settings>)} />
                </Field>))}
            </div>
          </div>))}
      </div>
      <h3 className="mt-6 mb-2 border-t border-vien pt-4 font-semibold">Cảnh báo và hạn thanh toán</h3>
      <div className="grid gap-x-8 gap-y-3 lg:grid-cols-3">
        <Field label="Ngưỡng cảnh báo trả tiền mặt (đồng)" hint={`Hóa đơn mua vào từ ${fmtTien(f.cash_vat_threshold ?? 0)} đồng trở lên mà trả bằng tiền mặt có thể không được khấu trừ thuế GTGT. Phần mềm sẽ nhắc nhưng vẫn cho cất.`}><NumberInput {...so('cash_vat_threshold')} /></Field>
        <Field label="Số ngày nợ mặc định" hint="Hạn thanh toán = ngày hóa đơn + số ngày này."><NumberInput {...so('default_due_days')} /></Field>
        <Field label="Báo trước khi đến hạn (ngày)" hint="Hóa đơn còn từng này ngày sẽ hiện ở màn Tổng quan."><NumberInput {...so('due_soon_days')} /></Field>
      </div>
    </Khoi>)
}
