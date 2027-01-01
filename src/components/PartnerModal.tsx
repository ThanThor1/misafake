import { useEffect, useState } from 'react'
import { api, useGhi, usePartners } from '@/lib/api'
import type { Partner } from '@/lib/types'
import { Button, CanhBao, Checkbox, Field, Input, Modal, Textarea, enterSangO, hoiLai, toast } from './ui'

/** Thêm / sửa khách hàng, nhà cung cấp. Dùng ở Danh mục và ở dấu + trong ô chọn đối tượng. */
export function PartnerModal({ loai, partner, tenGoiY = '', onClose, onSaved }: {
  loai: 'customer' | 'supplier'; partner?: Partner; tenGoiY?: string; onClose: () => void; onSaved?: (p: Partner) => void
}) {
  const laMst = /^[\d-]{8,14}$/.test(tenGoiY.trim())
  const [f, setF] = useState(() => ({
    code: partner?.code ?? '', name: partner?.name ?? (laMst ? '' : tenGoiY), tax_code: partner?.tax_code ?? (laMst ? tenGoiY.trim() : ''), address: partner?.address ?? '',
    phone: partner?.phone ?? '', email: partner?.email ?? '', contact_person: partner?.contact_person ?? '', note: partner?.note ?? '',
    is_customer: partner?.is_customer ?? loai === 'customer', is_supplier: partner?.is_supplier ?? loai === 'supplier', is_active: partner?.is_active ?? true,
  }))
  const [thu, setThu] = useState(false)
  const [daSua, setDaSua] = useState(false)
  const { data: ds } = usePartners()
  const ghi = useGhi(api.savePartner)
  const dat = (p: Partial<typeof f>) => { setDaSua(true); setF((x) => ({ ...x, ...p })) }

  useEffect(() => {
    if (partner) return
    let con = true
    api.nextPartnerCode(loai).then((code) => { if (con) setF((x) => (x.code ? x : { ...x, code })) }).catch(() => { /* để trống, người dùng tự nhập */ })
    return () => { con = false }
  }, [partner, loai])

  const mst = f.tax_code.replace(/[\s-]/g, '')
  const mstLa = mst !== '' && !/^(\d{10}|\d{12}|\d{13})$/.test(mst)
  const trungMst = mst ? ds?.find((p) => p.id !== partner?.id && p.tax_code.replace(/[\s-]/g, '') === mst) : undefined

  const luu = async () => {
    setThu(true)
    if (!f.code.trim() || !f.name.trim() || (!f.is_customer && !f.is_supplier) || ghi.isPending) return
    try {
      const p = await ghi.mutateAsync({ id: partner?.id, ...f })
      toast.ok(partner ? 'Đã cất thay đổi.' : `Đã thêm ${p.name}.`)
      onSaved?.(p)
      onClose()
    } catch (e) { toast.loi(e) }
  }
  const dong = async () => { if (!daSua || await hoiLai({ title: 'Thoát mà không cất?', message: 'Thông tin vừa nhập sẽ bị mất.', ok: 'Thoát', huy: 'Ở lại' })) onClose() }
  const ten = loai === 'customer' ? 'khách hàng' : 'nhà cung cấp'
  return (
    <Modal title={(partner ? 'Sửa ' : 'Thêm ') + ten} width={680} onClose={dong} onSave={luu} footer={<><Button onClick={dong}>Hủy</Button><Button kieu="chinh" dangChay={ghi.isPending} onClick={luu}>Cất</Button></>}>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-6" onKeyDown={(e) => enterSangO(e)}>
        <Field label="Tên" required className="sm:col-span-4" error={thu && !f.name.trim() ? 'Chưa nhập tên' : undefined}><Input data-tu-dong value={f.name} loi={thu && !f.name.trim()} onChange={(e) => dat({ name: e.target.value })} /></Field>
        <Field label="Mã" required className="sm:col-span-2" error={thu && !f.code.trim() ? 'Chưa nhập mã' : undefined}><Input value={f.code} loi={thu && !f.code.trim()} onChange={(e) => dat({ code: e.target.value })} /></Field>
        <Field label="Mã số thuế" className="sm:col-span-2" hint={mstLa ? <span className="text-amber-700">MST thường có 10, 12 hoặc 13 số</span> : undefined}><Input value={f.tax_code} onChange={(e) => dat({ tax_code: e.target.value })} /></Field>
        <Field label="Địa chỉ" className="sm:col-span-4"><Input value={f.address} onChange={(e) => dat({ address: e.target.value })} /></Field>
        <Field label="Điện thoại" className="sm:col-span-2"><Input value={f.phone} onChange={(e) => dat({ phone: e.target.value })} /></Field>
        <Field label="Email" className="sm:col-span-2"><Input value={f.email} onChange={(e) => dat({ email: e.target.value })} /></Field>
        <Field label="Người liên hệ" className="sm:col-span-2"><Input value={f.contact_person} onChange={(e) => dat({ contact_person: e.target.value })} /></Field>
        <Field label="Ghi chú" className="sm:col-span-6"><Textarea value={f.note} onChange={(e) => dat({ note: e.target.value })} /></Field>
        <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-6">
          <Checkbox checked={f.is_customer} onChange={(v) => dat({ is_customer: v })}>Là khách hàng</Checkbox>
          <Checkbox checked={f.is_supplier} onChange={(v) => dat({ is_supplier: v })}>Là nhà cung cấp</Checkbox>
          {partner && <Checkbox checked={!f.is_active} onChange={(v) => dat({ is_active: !v })}>Ngừng theo dõi</Checkbox>}
        </div>
        {thu && !f.is_customer && !f.is_supplier && <div className="text-am sm:col-span-6">Chọn ít nhất một loại: khách hàng hoặc nhà cung cấp.</div>}
        {trungMst && <div className="sm:col-span-6"><CanhBao>MST này đã có ở đối tượng <b>{trungMst.code} - {trungMst.name}</b>. Kiểm tra lại để tránh nhập trùng.</CanhBao></div>}
      </div>
    </Modal>
  )
}
