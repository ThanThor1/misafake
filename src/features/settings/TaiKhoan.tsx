import { Pencil, Plus, Power, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AccountPicker } from '@/components/chon'
import { Badge, Button, Checkbox, Field, Input, Modal, enterSangO, hoiLai, toast } from '@/components/ui'
import { DataTable } from '@/components/ui/bang'
import { api, useAccounts, useGhi } from '@/lib/api'
import { khop } from '@/lib/format'
import type { Account, Settings } from '@/lib/types'
import { useChanRoi } from './chung'

interface DongTK extends Account { cap: number }

/** Xếp tài khoản con ngay dưới tài khoản cha và tính cấp để thụt lề. */
function xepCay(ds: Account[]): DongTK[] {
  const ma = new Set(ds.map((a) => a.code)), con = new Map<string, Account[]>(), kq: DongTK[] = [], daCo = new Set<string>()
  for (const a of ds) {
    const cha = a.parent_code && ma.has(a.parent_code) && a.parent_code !== a.code ? a.parent_code : ''
    con.set(cha, [...(con.get(cha) ?? []), a])
  }
  const di = (cha: string, cap: number) => {
    for (const a of (con.get(cha) ?? []).sort((x, y) => (x.code < y.code ? -1 : 1))) {
      if (daCo.has(a.code)) continue
      daCo.add(a.code); kq.push({ ...a, cap }); di(a.code, cap + 1)
    }
  }
  di('', 0)
  for (const a of ds) if (!daCo.has(a.code)) kq.push({ ...a, cap: 0 }) // cha con vòng tròn: vẫn phải hiện ra
  return kq
}

const laMacDinh = (code: string, s: Settings) => Object.entries(s).some(([k, v]) => k.startsWith('acc_') && v === code)

export function TaiKhoan({ s }: { s: Settings }) {
  const { data, error, isLoading, refetch } = useAccounts()
  const [q, setQ] = useState('')
  const [hienNgung, setHienNgung] = useState(true)
  const [form, setForm] = useState<{ tk?: Account; cha?: string } | null>(null)
  const xoa = useGhi(api.deleteAccount), luu = useGhi((a: Account) => api.saveAccount(a, false))
  const rows = useMemo(() => (data ? xepCay(data).filter((a) => (hienNgung || a.is_active) && khop(q, a.code, a.name)) : undefined), [data, q, hienNgung])
  const soNgung = data?.filter((a) => !a.is_active).length ?? 0

  const xoaTK = async (a: Account) => {
    if (!(await hoiLai({ title: `Xóa tài khoản ${a.code}?`, message: `${a.code} - ${a.name}\n\nTài khoản đã có phát sinh sẽ không xóa được.`, ok: 'Xóa', nguyHiem: true }))) return
    try { await xoa.mutateAsync(a.code); toast.ok(`Đã xóa tài khoản ${a.code}.`) } catch (e) { toast.loi(e) }
  }
  const doiTrangThai = async (a: Account) => {
    if (a.is_active && laMacDinh(a.code, s)) return toast.loi(`Tài khoản ${a.code} đang là tài khoản mặc định. Hãy đổi mặc định sang tài khoản khác trước.`)
    try { await luu.mutateAsync({ ...a, is_active: !a.is_active }); toast.ok(a.is_active ? `Đã ngừng sử dụng tài khoản ${a.code}.` : `Tài khoản ${a.code} dùng lại được.`) } catch (e) { toast.loi(e) }
  }
  return (
    <section className="khoi flex flex-1 flex-col lg:min-h-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-vien px-3 py-2.5">
        <h2 className="sr-only">Danh mục tài khoản</h2>
        <span className="relative w-full sm:w-72"><Search size={15} className="pointer-events-none absolute top-2 left-2.5 text-mo" /><Input aria-label="Tìm tài khoản" placeholder="Tìm số hiệu hoặc tên tài khoản" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></span>
        {soNgung > 0 && <Checkbox checked={hienNgung} onChange={setHienNgung}>Hiện {soNgung} tài khoản ngừng sử dụng</Checkbox>}
        <Button kieu="chinh" className="ml-auto" icon={<Plus size={15} />} onClick={() => setForm({})}>Thêm tài khoản</Button>
      </div>
      <DataTable<DongTK> rows={rows} rowKey={(a) => a.code} loading={isLoading} error={data ? undefined : error} onRetry={refetch} phanTrang={false}
        lopDong={(a) => (a.is_active ? undefined : 'text-mo')}
        trong={{ title: 'Không tìm thấy tài khoản', hint: 'Thử tìm bằng số hiệu hoặc một phần tên.' }}
        cot={[
          { key: 'code', header: 'Số hiệu', width: 150, render: (a) => <button type="button" onClick={() => setForm({ tk: a })} style={{ paddingLeft: a.cap * 18 }} className={`text-left hover:text-brand-700 hover:underline ${a.cap === 0 ? 'font-semibold' : ''}`}>{a.code}</button> },
          { key: 'name', header: 'Tên tài khoản', render: (a) => <span title={a.name} className={a.cap === 0 ? 'font-semibold' : undefined}>{a.name}</span> },
          { key: 'cha', header: 'Thuộc tài khoản', width: 120, render: (a) => a.parent_code },
          { key: 'tt', header: 'Trạng thái', width: 190, render: (a) => <span className="flex gap-1.5">{a.is_active ? <Badge mau="xanh">Đang dùng</Badge> : <Badge mau="xam">Ngừng sử dụng</Badge>}{laMacDinh(a.code, s) && <Badge mau="lam">Mặc định</Badge>}</span> },
        ]}
        menu={(a) => [
          { label: 'Sửa', icon: <Pencil size={14} />, onClick: () => setForm({ tk: a }) },
          { label: 'Thêm tài khoản con', icon: <Plus size={14} />, onClick: () => setForm({ cha: a.code }), an: !a.is_active },
          { label: a.is_active ? 'Ngừng sử dụng' : 'Dùng lại', icon: <Power size={14} />, onClick: () => void doiTrangThai(a) },
          { label: 'Xóa', icon: <Trash2 size={14} />, onClick: () => void xoaTK(a), nguyHiem: true, vach: true },
        ]} />
      {rows && <div className="border-t border-vien px-3 py-2 text-mo">Tổng số: <b className="text-chu">{rows.length}</b> tài khoản</div>}
      {form && data && <FormTK key={form.tk?.code ?? 'moi'} tk={form.tk} cha={form.cha} ds={data} s={s} onClose={() => setForm(null)} />}
    </section>)
}

function FormTK({ tk, cha, ds, s, onClose }: { tk?: Account; cha?: string; ds: Account[]; s: Settings; onClose: () => void }) {
  const [f, setF] = useState<Account>(() => tk ?? { code: cha ?? '', name: '', parent_code: cha ?? null, is_active: true })
  const [daChonCha, setDaChonCha] = useState(!!tk)
  const [daSua, setDaSua] = useState(false)
  const [thu, setThu] = useState(false)
  const ghi = useGhi((a: Account) => api.saveAccount(a, !tk))
  useChanRoi(daSua)
  const dat = (p: Partial<Account>) => { setDaSua(true); setF((x) => ({ ...x, ...p })) }
  const doiMa = (v: string) => {
    const code = v.replace(/\s/g, '')
    // Gợi ý tài khoản cha: số hiệu đã có dài nhất trùng phần đầu
    const goiY = ds.filter((a) => a.code !== code && code.startsWith(a.code)).sort((a, b) => b.code.length - a.code.length)[0]?.code ?? null
    dat({ code, ...(daChonCha ? {} : { parent_code: goiY }) })
  }
  const vongLap = (() => { // tài khoản cha không được là chính nó hoặc con cháu của nó
    let p = f.parent_code
    for (let i = 0; p && i < 20; i++) { if (p === f.code) return true; p = ds.find((a) => a.code === p)?.parent_code ?? null }
    return false
  })()
  const loiMa = !f.code ? 'Chưa nhập số hiệu' : !/^[0-9]{3}[0-9A-Za-z.-]{0,17}$/.test(f.code) ? 'Bắt đầu bằng 3 chữ số, chỉ gồm số, chữ không dấu, dấu chấm hoặc gạch ngang' : !tk && ds.some((a) => a.code === f.code) ? 'Số hiệu này đã có' : undefined
  const loiTen = !f.name.trim() ? 'Chưa nhập tên' : undefined
  const loiCha = vongLap ? 'Tài khoản cha không hợp lệ' : undefined
  const luu = async () => {
    setThu(true)
    if (loiMa || loiTen || loiCha || ghi.isPending) return
    if (tk?.is_active && !f.is_active && laMacDinh(tk.code, s)) return toast.loi(`Tài khoản ${tk.code} đang là tài khoản mặc định. Hãy đổi mặc định sang tài khoản khác trước.`)
    try { await ghi.mutateAsync({ ...f, name: f.name.trim() }); toast.ok(tk ? 'Đã cất thay đổi.' : `Đã thêm tài khoản ${f.code}.`); onClose() } catch (e) { toast.loi(e) }
  }
  const dong = async () => { if (!daSua || await hoiLai({ title: 'Thoát mà không cất?', message: 'Thông tin vừa nhập sẽ bị mất.', ok: 'Thoát', huy: 'Ở lại' })) onClose() }
  return (
    <Modal title={tk ? `Sửa tài khoản ${tk.code}` : 'Thêm tài khoản'} width={520} onClose={dong} onSave={luu} footer={<><Button onClick={dong}>Hủy</Button><Button kieu="chinh" dangChay={ghi.isPending} onClick={luu}>Cất</Button></>}>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2" onKeyDown={(e) => enterSangO(e)}>
        <Field label="Số hiệu" required error={thu ? loiMa : undefined} hint={tk ? 'Không đổi được số hiệu đã tạo.' : 'Ví dụ: 1121VCB cho tài khoản tại một ngân hàng.'}><Input value={f.code} readOnly={!!tk} loi={thu && !!loiMa} onChange={(e) => doiMa(e.target.value)} /></Field>
        <Field label="Thuộc tài khoản" error={loiCha} hint="Để trống nếu là tài khoản cấp 1."><AccountPicker aria-label="Thuộc tài khoản" value={f.parent_code ?? ''} loi={!!loiCha} onChange={(v) => { setDaChonCha(true); dat({ parent_code: v || null }) }} /></Field>
        <Field label="Tên tài khoản" required className="sm:col-span-2" error={thu ? loiTen : undefined}><Input value={f.name} loi={thu && !!loiTen} onChange={(e) => dat({ name: e.target.value })} /></Field>
        {tk && <div className="sm:col-span-2"><Checkbox checked={!f.is_active} onChange={(v) => dat({ is_active: !v })}>Ngừng sử dụng</Checkbox></div>}
      </div>
    </Modal>)
}
