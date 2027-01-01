import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Check, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useOpeningBalances, usePartners, useSettings } from '@/lib/api'
import { duongDan } from '@/lib/nghiepvu'
import { supabase } from '@/lib/supabase'

/** Có chứng từ nào chưa: chỉ đếm, không tải dữ liệu. */
const useCoChungTu = () => useQuery({
  queryKey: ['co-chung-tu'],
  queryFn: async () => {
    const [a, b] = await Promise.all([
      supabase.from('vouchers').select('id', { count: 'exact', head: true }),
      supabase.from('invoices').select('id', { count: 'exact', head: true }),
    ])
    if (a.error) throw a.error
    if (b.error) throw b.error
    return (a.count ?? 0) + (b.count ?? 0) > 0
  },
})

/** Hướng dẫn 4 bước, chỉ hiện khi sổ chưa có chứng từ nào. */
export function BatDau() {
  const { data: coChungTu } = useCoChungTu()
  const { data: s } = useSettings()
  const { data: doiTuong } = usePartners()
  const { data: dauKy } = useOpeningBalances()
  if (coChungTu !== false) return null
  const buoc = [
    { ten: 'Thông tin công ty', mo: 'Tên, mã số thuế, địa chỉ để in lên file Excel.', to: '/thiet-lap/cong-ty', xong: !!s && (s.tax_code.trim() !== '' || s.company_name !== 'Công ty của tôi') },
    { ten: 'Số dư đầu kỳ', mo: 'Tiền đang có trong quỹ, ngân hàng và công nợ cũ.', to: '/thiet-lap/so-du-dau-ky', xong: !!dauKy?.length },
    { ten: 'Khách hàng, nhà cung cấp', mo: 'Nhập sẵn, hoặc thêm ngay lúc lập chứng từ.', to: '/danh-muc', xong: !!doiTuong?.length },
    { ten: 'Chứng từ đầu tiên', mo: 'Lập hóa đơn bán, hóa đơn mua hoặc phiếu thu chi.', to: duongDan.hoaDonMoi('sale'), xong: false },
  ]
  const tiep = buoc.findIndex((b) => !b.xong)
  return (
    <section className="khoi p-4" aria-labelledby="bat-dau">
      <h2 id="bat-dau" className="text-base font-semibold">Bắt đầu với 4 bước</h2>
      <p className="mb-3 text-mo">Làm lần lượt từ trái sang phải. Khối này tự ẩn khi bạn có chứng từ đầu tiên.</p>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {buoc.map((b, i) => (
          <li key={b.ten}>
            <Link to={b.to} className={clsx('flex h-full items-start gap-3 rounded-md border p-3 hover:border-brand-400', i === tiep ? 'border-brand-500 bg-brand-50' : 'border-vien')}>
              <span className={clsx('so flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold', b.xong ? 'bg-brand-600 text-white' : i === tiep ? 'bg-white text-brand-700 ring-1 ring-brand-500' : 'bg-[#eef1f4] text-mo')}>{b.xong ? <Check size={15} aria-label="Đã xong" /> : i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{b.ten}</span><span className="block text-xs text-mo">{b.mo}</span></span>
              <ChevronRight size={16} className="mt-1.5 shrink-0 text-mo" />
            </Link>
          </li>))}
      </ol>
    </section>)
}
