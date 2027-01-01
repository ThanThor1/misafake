import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, CanhBao, DangTai, Field, Input } from '@/components/ui'
import { thongBaoLoi } from '@/lib/loi'
import { coCauHinh, goiMay, mayTinh, supabase, type TrangThaiMay } from '@/lib/supabase'

/** Bản máy tính: lần mở đầu tiên thì tạo tài khoản ngay trên màn hình, các lần sau đăng nhập như thường. */
export function DangNhap() {
  const [may, setMay] = useState<TrangThaiMay | null>(null)
  const [loi, setLoi] = useState('')
  useEffect(() => { if (mayTinh) goiMay<TrangThaiMay>('trang-thai').then(setMay).catch((e) => setLoi(thongBaoLoi(e))) }, [])
  if (loi) return <div className="flex h-full items-center justify-center p-4"><CanhBao mau="do">{loi}</CanhBao></div>
  if (mayTinh && !may) return <DangTai className="h-full" text="Đang mở sổ…" />
  return may && !may.coTaiKhoan ? <TaoTaiKhoan /> : <FormDangNhap emailSan={may?.email} />
}

const Dau = ({ mo }: { mo: string }) => <div className="flex items-center gap-3"><img src="/logo.svg" alt="" className="size-11" /><div><h1 className="text-xl font-bold">Sổ Gọn</h1><p className="text-mo">{mo}</p></div></div>

function TaoTaiKhoan() {
  const [email, setEmail] = useState('')
  const [mk, setMk] = useState('')
  const [lai, setLai] = useState('')
  const [loi, setLoi] = useState('')
  const [chay, setChay] = useState(false)
  const tao = async (e: React.FormEvent) => {
    e.preventDefault()
    const sai = !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Email chưa đúng.' : mk.length < 8 ? 'Mật khẩu cần ít nhất 8 ký tự.' : mk !== lai ? 'Hai lần nhập mật khẩu chưa giống nhau.' : ''
    setLoi(sai)
    if (sai || chay) return
    setChay(true)
    try {
      await goiMay('tao-tai-khoan', { email: email.trim(), password: mk })
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: mk })
      if (error) throw error
    } catch (x) { setLoi(thongBaoLoi(x)); setChay(false) }
  }
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={tao} noValidate className="khoi w-full max-w-[400px] space-y-4 p-7 shadow-sm">
        <Dau mo="Tạo tài khoản, chỉ làm một lần" />
        <Field label="Email" hint="Chỉ dùng để đăng nhập trên máy này, không gửi đi đâu."><Input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className="!h-9" /></Field>
        <Field label="Mật khẩu" hint="Ít nhất 8 ký tự. Hãy ghi lại ở chỗ an toàn."><Input type="password" autoComplete="new-password" value={mk} onChange={(e) => setMk(e.target.value)} className="!h-9" /></Field>
        <Field label="Nhập lại mật khẩu"><Input type="password" autoComplete="new-password" value={lai} onChange={(e) => setLai(e.target.value)} className="!h-9" /></Field>
        {loi && <div role="alert" className="text-am">{loi}</div>}
        <Button type="submit" kieu="chinh" dangChay={chay} className="!h-9 w-full">Tạo tài khoản và bắt đầu</Button>
        <p className="text-xs text-mo">Chuyển từ máy cũ sang? Cứ tạo tài khoản, rồi vào Thiết lập → Sao lưu, phục hồi để nạp file sao lưu.</p>
      </form>
    </div>)
}

function FormDangNhap({ emailSan }: { emailSan?: string }) {
  const [email, setEmail] = useState(() => emailSan || localStorage.getItem('email-gan-nhat') || '')
  const [mk, setMk] = useState('')
  const [hien, setHien] = useState(false)
  const [loi, setLoi] = useState('')
  const [chay, setChay] = useState(false)
  const vao = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !mk) { setLoi('Hãy nhập email và mật khẩu.'); return }
    setChay(true); setLoi('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: mk })
    setChay(false)
    if (error) setLoi(thongBaoLoi(error))
    else localStorage.setItem('email-gan-nhat', email.trim())
  }
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={vao} className="khoi w-full max-w-[380px] space-y-4 p-7 shadow-sm">
        <Dau mo="Kế toán nội bộ" />
        {!coCauHinh && <CanhBao mau="do">Phần mềm chưa được cấu hình kết nối dữ liệu. Xem mục Cài đặt trong README.</CanhBao>}
        <Field label="Email"><Input type="email" autoComplete="username" autoFocus={!email} value={email} onChange={(e) => setEmail(e.target.value)} className="!h-9" /></Field>
        <Field label="Mật khẩu">
          <span className="relative block"><Input type={hien ? 'text' : 'password'} autoComplete="current-password" autoFocus={!!email} value={mk} onChange={(e) => setMk(e.target.value)} className="!h-9 pr-9" />
            <button type="button" tabIndex={-1} aria-label={hien ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setHien(!hien)} className="absolute top-0 right-0 flex h-9 w-9 items-center justify-center text-mo">{hien ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
        </Field>
        {loi && <div role="alert" className="text-am">{loi}</div>}
        <Button type="submit" kieu="chinh" dangChay={chay} className="!h-9 w-full">Đăng nhập</Button>
        {mayTinh && <p className="text-xs text-mo">Quên mật khẩu? Xem mục “Quên mật khẩu” trong file hướng dẫn đi kèm. Dữ liệu sổ không mất.</p>}
      </form>
    </div>)
}
