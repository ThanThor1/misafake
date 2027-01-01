import { Field, Input } from '@/components/ui'
import type { Settings } from '@/lib/types'
import { Khoi, useFormThietLap } from './chung'

export function CongTy({ s }: { s: Settings }) {
  const { f, dat, nut } = useFormThietLap(s, (x) => (x.company_name.trim() ? null : 'Chưa nhập tên công ty.'))
  const mst = f.tax_code.replace(/[\s-]/g, '')
  const mstLa = mst !== '' && !/^(\d{10}|\d{12}|\d{13})$/.test(mst)
  const thieuTen = !f.company_name.trim()
  return (
    <Khoi title="Thông tin công ty" moTa="Dùng trên thanh đầu trang, file Excel và biên bản đối chiếu công nợ." chan={nut}>
      <div className="grid max-w-3xl gap-x-4 gap-y-3 sm:grid-cols-6">
        <Field label="Tên công ty" required className="sm:col-span-4" error={thieuTen ? 'Chưa nhập tên công ty' : undefined}><Input value={f.company_name} loi={thieuTen} onChange={(e) => dat({ company_name: e.target.value })} /></Field>
        <Field label="Mã số thuế" className="sm:col-span-2" hint={mstLa ? <span className="text-amber-700">MST thường có 10, 12 hoặc 13 số</span> : undefined}><Input value={f.tax_code} onChange={(e) => dat({ tax_code: e.target.value })} /></Field>
        <Field label="Địa chỉ" className="sm:col-span-6"><Input value={f.address} onChange={(e) => dat({ address: e.target.value })} /></Field>
        <Field label="Điện thoại" className="sm:col-span-3"><Input value={f.phone} onChange={(e) => dat({ phone: e.target.value })} /></Field>
        <Field label="Email" className="sm:col-span-3"><Input value={f.email} onChange={(e) => dat({ email: e.target.value })} /></Field>
        <Field label="Người đại diện" className="sm:col-span-3"><Input value={f.representative} onChange={(e) => dat({ representative: e.target.value })} /></Field>
        <Field label="Kế toán" className="sm:col-span-3"><Input value={f.accountant} onChange={(e) => dat({ accountant: e.target.value })} /></Field>
      </div>
    </Khoi>)
}
