import { BookOpen, CircleSlash, FileSpreadsheet, Pencil, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Trang } from '@/components/layout/Shell'
import { PartnerModal } from '@/components/PartnerModal'
import { Badge, Button, IconButton, Input, Select, Tabs, Tien, hoiLai, toast, useLop, type MucMenu } from '@/components/ui'
import { DataTable, type Cot } from '@/components/ui/bang'
import { api, useGhi, usePartners, useSettings } from '@/lib/api'
import { xuatBang } from '@/lib/excel'
import { fmtNgay, homNay, khop } from '@/lib/format'
import { duongDan } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { Partner, PartnerRow } from '@/lib/types'

type Tab = 'khach-hang' | 'nha-cung-cap'
type Loc = 'dang' | 'ngung' | 'tat-ca'

export function PartnersPage() {
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const tab: Tab = sp.get('tab') === 'nha-cung-cap' ? 'nha-cung-cap' : 'khach-hang'
  const laKhach = tab === 'khach-hang', loai = laKhach ? 'customer' : 'supplier', ten = laKhach ? 'khách hàng' : 'nhà cung cấp'
  const ben = laKhach ? 'receivable' : 'payable'
  const { data, error, isFetching, refetch } = usePartners()
  const { data: s } = useSettings()
  const [q, setQ] = useState('')
  const [loc, setLoc] = useState<Loc>('dang')
  const [form, setForm] = useState<{ partner?: Partner } | null>(null)
  const luu = useGhi(api.savePartner), xoa = useGhi(api.deletePartner)

  const cuaTab = useMemo(() => data?.filter((p) => (laKhach ? p.is_customer : p.is_supplier)), [data, laKhach])
  const rows = useMemo(() => cuaTab?.filter((p) => (loc === 'tat-ca' || p.is_active === (loc === 'dang')) && khop(q, p.code, p.name, p.tax_code, p.phone, p.address, p.contact_person)), [cuaTab, loc, q])
  const no = (p: PartnerRow) => p[ben]
  const tongNo = cong((rows ?? []).map(no))

  const doiTheoDoi = async (p: PartnerRow) => {
    try { await luu.mutateAsync({ ...p, is_active: !p.is_active }); toast.ok(p.is_active ? `Đã ngừng theo dõi ${p.name}.` : `Đã theo dõi lại ${p.name}.`) } catch (e) { toast.loi(e) }
  }
  const xoaDt = async (p: PartnerRow) => {
    if (!(await hoiLai({ title: `Xóa ${ten}?`, message: `Xóa "${p.code} - ${p.name}" khỏi danh mục. Thao tác này không hoàn tác được.`, ok: 'Xóa', nguyHiem: true }))) return
    try { await xoa.mutateAsync(p.id); toast.ok(`Đã xóa ${p.name}.`) } catch (e) { toast.loi(e) }
  }
  const menu = (p: PartnerRow): MucMenu[] => [
    { label: 'Sửa', icon: <Pencil size={15} />, onClick: () => setForm({ partner: p }) },
    { label: p.is_active ? 'Ngừng theo dõi' : 'Theo dõi lại', icon: p.is_active ? <CircleSlash size={15} /> : <RotateCcw size={15} />, onClick: () => doiTheoDoi(p) },
    { label: 'Xóa', icon: <Trash2 size={15} />, nguyHiem: true, vach: true, onClick: () => xoaDt(p) },
  ]
  const cot: Cot<PartnerRow>[] = [
    { key: 'code', header: 'Mã', width: 110, sort: (p) => p.code, render: (p) => p.code },
    { key: 'name', header: `Tên ${ten}`, sort: (p) => p.name, render: (p) => <Link to={duongDan.congNo(ben, p.id)} title={p.name} className="font-medium text-brand-700 hover:underline">{p.name}</Link> },
    { key: 'mst', header: 'Mã số thuế', width: 124, sort: (p) => p.tax_code, render: (p) => <span className="so">{p.tax_code}</span> },
    { key: 'dc', header: 'Địa chỉ', render: (p) => <span title={p.address}>{p.address}</span> },
    { key: 'dt', header: 'Điện thoại', width: 116, render: (p) => <span className="so">{p.phone}</span> },
    { key: 'no', header: laKhach ? 'Còn phải thu' : 'Còn phải trả', width: 132, align: 'right', sort: no, render: (p) => <span title={no(p) < 0 ? 'Số âm: đang ứng trước' : undefined}><Tien v={no(p)} /></span>, total: <Tien v={tongNo} /> },
    { key: 'tt', header: 'Trạng thái', width: 128, align: 'center', render: (p) => (p.is_active ? <Badge mau="xanh">Đang theo dõi</Badge> : <Badge mau="xam">Ngừng theo dõi</Badge>) },
  ]
  const xuatExcel = async () => {
    if (!rows?.length) return toast.canhBao('Không có dòng nào để xuất.')
    try {
      await xuatBang<PartnerRow>({
        tenFile: `${laKhach ? 'Khach-hang' : 'Nha-cung-cap'}_${homNay()}`, congTy: s?.company_name, tieuDe: `Danh sách ${ten}`, phuDe: `Ngày xuất ${fmtNgay(homNay())}`, rows,
        cot: [
          { header: 'Mã', width: 13, value: (p) => p.code }, { header: `Tên ${ten}`, width: 38, value: (p) => p.name }, { header: 'Mã số thuế', width: 16, value: (p) => p.tax_code },
          { header: 'Địa chỉ', width: 44, value: (p) => p.address }, { header: 'Điện thoại', width: 15, value: (p) => p.phone }, { header: 'Email', width: 24, value: (p) => p.email },
          { header: 'Người liên hệ', width: 20, value: (p) => p.contact_person }, { header: laKhach ? 'Còn phải thu' : 'Còn phải trả', type: 'money', value: no, total: tongNo },
          { header: 'Trạng thái', width: 16, value: (p) => (p.is_active ? 'Đang theo dõi' : 'Ngừng theo dõi') },
        ],
      })
    } catch (e) { toast.loi(e) }
  }
  useLop(true, { phim: { 'ctrl+1': () => setForm({}) } })
  const nutThem = <Button kieu="chinh" title="Ctrl + 1" icon={<Plus size={15} />} onClick={() => setForm({})}>Thêm {ten}</Button>

  return (
    <Trang title="Danh mục" tabs={<Tabs<Tab> value={tab} onChange={(v) => { setQ(''); setSp({ tab: v }, { replace: true }) }} items={[{ value: 'khach-hang', label: 'Khách hàng' }, { value: 'nha-cung-cap', label: 'Nhà cung cấp' }]} />}
      phai={<Link to="/thiet-lap/tai-khoan" className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline"><BookOpen size={15} />Danh mục tài khoản</Link>}>
      <section className="khoi flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-vien p-2.5">
          <span className="relative w-full sm:w-72"><Search size={14} className="pointer-events-none absolute top-2 left-2.5 text-mo" /><Input aria-label={`Tìm ${ten}`} className="!pl-8" placeholder="Tìm mã, tên, MST, điện thoại" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <Select<Loc> aria-label="Lọc trạng thái" className="w-40" value={loc} onChange={setLoc} options={[{ value: 'dang', label: 'Đang theo dõi' }, { value: 'ngung', label: 'Ngừng theo dõi' }, { value: 'tat-ca', label: 'Tất cả' }]} />
          <div className="ml-auto flex items-center gap-1.5">
            <IconButton nhan="Tải lại" onClick={() => refetch().then((r) => { if (r.error) toast.loi(r.error) })}><RefreshCw size={16} className={isFetching ? 'animate-spin' : undefined} /></IconButton>
            <IconButton nhan="Xuất Excel" onClick={xuatExcel}><FileSpreadsheet size={17} /></IconButton>
            {nutThem}
          </div>
        </div>
        <DataTable<PartnerRow> key={tab} rows={rows} cot={cot} rowKey={(p) => p.id} loading={!data} error={data ? undefined : error} onRetry={refetch} tong
          onXem={(p) => nav(duongDan.congNo(ben, p.id))} menu={menu} lopDong={(p) => (p.is_active ? undefined : 'text-mo')}
          trong={cuaTab?.length ? { title: `Không có ${ten} nào khớp`, hint: loc === 'dang' ? 'Thử đổi từ khóa, hoặc chọn "Tất cả" để xem cả đối tượng đã ngừng theo dõi.' : 'Thử đổi từ khóa hoặc bộ lọc.' }
            : { title: `Chưa có ${ten} nào`, hint: 'Có thể thêm ở đây, hoặc bấm dấu + ngay trong ô chọn đối tượng khi lập chứng từ.', action: nutThem }} />
      </section>
      {form && <PartnerModal loai={loai} partner={form.partner} onClose={() => setForm(null)} />}
    </Trang>)
}
