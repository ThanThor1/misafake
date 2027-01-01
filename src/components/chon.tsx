import { useMemo, useState } from 'react'
import { useAccounts, usePartners } from '@/lib/api'
import { fmtTien } from '@/lib/format'
import type { Account, Partner, PartnerRow } from '@/lib/types'
import { ComboBox } from './ui/nhap'
import { PartnerModal } from './PartnerModal'

/**
 * Ô chọn đối tượng: tìm theo mã, tên, MST; dấu + thêm mới tại chỗ.
 * loai: 'customer' | 'supplier' lọc theo loại; bỏ trống thì hiện tất cả.
 */
export function PartnerPicker({ value, onChange, loai, themLoai, disabled, readOnly, loi, autoFocus, id, hienMa = true }: {
  value: string | null; onChange: (p: Partner | null) => void; loai?: 'customer' | 'supplier'
  themLoai?: 'customer' | 'supplier' // loại tạo ra khi bấm dấu + mà không lọc theo loai
  disabled?: boolean; readOnly?: boolean; loi?: boolean; autoFocus?: boolean; id?: string; hienMa?: boolean
}) {
  const { data } = usePartners()
  const [them, setThem] = useState<string | null>(null)
  const [vuaThem, setVuaThem] = useState<Partner | null>(null)
  const ds = useMemo(() => {
    const goc: (Partner | PartnerRow)[] = (data ?? []).filter((p) => p.id === value || (p.is_active && (!loai || (loai === 'customer' ? p.is_customer : p.is_supplier))))
    return vuaThem && !goc.some((p) => p.id === vuaThem.id) ? [vuaThem, ...goc] : goc
  }, [data, loai, value, vuaThem])
  const ten = loai === 'customer' ? 'khách hàng' : loai === 'supplier' ? 'nhà cung cấp' : 'đối tượng'
  return (
    <>
      <ComboBox<Partner | PartnerRow> id={id} aria-label={`Chọn ${ten}`} items={ds} value={value} onChange={onChange} disabled={disabled} readOnly={readOnly} loi={loi} autoFocus={autoFocus} dropWidth={620}
        getKey={(p) => p.id} getText={(p) => (hienMa ? p.code : p.name)} getSearch={(p) => `${p.code} ${p.name} ${p.tax_code}`} placeholder="Gõ mã, tên hoặc MST"
        cot={[
          { header: 'Mã', width: 96, render: (p) => p.code },
          { header: 'Tên', render: (p) => p.name },
          { header: 'Mã số thuế', width: 112, render: (p) => p.tax_code },
          { header: loai === 'supplier' ? 'Đang nợ họ' : 'Đang nợ', width: 104, render: (p) => ('receivable' in p ? <span className="so block text-right">{fmtTien(loai === 'supplier' ? p.payable : p.receivable)}</span> : null) },
        ]}
        onCreate={(t) => setThem(t)} createLabel={`Thêm ${ten}`} />
      {them !== null && <PartnerModal loai={loai ?? themLoai ?? 'customer'} tenGoiY={them} onClose={() => setThem(null)} onSaved={(p) => { setVuaThem(p); setThem(null); onChange(p) }} />}
    </>
  )
}

/** Ô chọn tài khoản. batDau: chỉ hiện các tài khoản bắt đầu bằng một trong các đầu số này. */
export function AccountPicker({ value, onChange, batDau, disabled, readOnly, luoi, loi, 'aria-label': al = 'Tài khoản' }: {
  value: string; onChange: (code: string) => void; batDau?: string[]; disabled?: boolean; readOnly?: boolean; luoi?: boolean; loi?: boolean; 'aria-label'?: string
}) {
  const { data } = useAccounts()
  const ds = useMemo(() => (data ?? []).filter((a) => a.code === value || (a.is_active && (!batDau || batDau.some((x) => a.code.startsWith(x))))), [data, value, batDau?.join()]) // eslint-disable-line
  return (
    <ComboBox<Account> aria-label={al} items={ds} value={value || null} onChange={(a) => onChange(a?.code ?? '')} disabled={disabled} readOnly={readOnly} luoi={luoi} loi={loi} dropWidth={380}
      getKey={(a) => a.code} getText={(a) => a.code} getSearch={(a) => `${a.code} ${a.name}`}
      cot={[{ header: 'Số TK', width: 76, render: (a) => a.code }, { header: 'Tên tài khoản', render: (a) => a.name }]} />
  )
}
