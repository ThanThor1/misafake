import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, Field, Input, toast, useLop } from '@/components/ui'
import { thongBaoLoi } from '@/lib/loi'
import { mayTinh, supabase } from '@/lib/supabase'
import { Khoi } from './chung'

export function TaiKhoanDangNhap() {
  const { data: email } = useQuery({ queryKey: ['email-dang-nhap'], queryFn: async () => (await supabase.auth.getSession()).data.session?.user.email ?? '' })
  const [cu, setCu] = useState('')
  const [moi, setMoi] = useState('')
  const [lai, setLai] = useState('')
  const [thu, setThu] = useState(false)
  const [loiCu, setLoiCu] = useState('')
  const [chay, setChay] = useState(false)
  const loiMoi = moi.length < 8 ? 'Cần ít nhất 8 ký tự' : moi === cu ? 'Mật khẩu mới phải khác mật khẩu cũ' : undefined
  const loiLai = lai !== moi ? 'Hai lần nhập chưa giống nhau' : undefined
  const doi = async () => {
    setThu(true); setLoiCu(cu ? '' : 'Chưa nhập mật khẩu hiện tại')
    if (!cu || loiMoi || loiLai || !email || chay) return
    setChay(true)
    try {
      const a = await supabase.auth.signInWithPassword({ email, password: cu })
      if (a.error) { if (/invalid login credentials/i.test(a.error.message)) setLoiCu('Mật khẩu hiện tại không đúng'); else toast.loi(thongBaoLoi(a.error)); return }
      const b = await supabase.auth.updateUser({ password: moi })
      if (b.error) throw b.error
      setCu(''); setMoi(''); setLai(''); setThu(false)
      toast.ok('Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.')
    } catch (e) { toast.loi(e) } finally { setChay(false) }
  }
  useLop(true, { onSave: doi })
  return (
    <Khoi title="Tài khoản đăng nhập" moTa={<>Đang dùng: <b className="text-chu">{email || '…'}</b></>}>
      <form className="max-w-sm space-y-3" onSubmit={(e) => { e.preventDefault(); void doi() }}>
        <h3 className="font-semibold">Đổi mật khẩu</h3>
        <input type="email" autoComplete="username" value={email ?? ''} readOnly tabIndex={-1} className="hidden" aria-hidden="true" />
        <Field label="Mật khẩu hiện tại" error={thu && loiCu ? loiCu : undefined}><Input type="password" autoComplete="current-password" value={cu} loi={thu && !!loiCu} onChange={(e) => { setCu(e.target.value); setLoiCu('') }} /></Field>
        <Field label="Mật khẩu mới" error={thu ? loiMoi : undefined} hint="Ít nhất 8 ký tự."><Input type="password" autoComplete="new-password" value={moi} loi={thu && !!loiMoi} onChange={(e) => setMoi(e.target.value)} /></Field>
        <Field label="Nhập lại mật khẩu mới" error={thu ? loiLai : undefined}><Input type="password" autoComplete="new-password" value={lai} loi={thu && !!loiLai} onChange={(e) => setLai(e.target.value)} /></Field>
        <Button type="submit" kieu="chinh" dangChay={chay}>Đổi mật khẩu</Button>
      </form>
      <p className="mt-4 max-w-xl text-mo">{mayTinh ? 'Quên mật khẩu: xem mục “Quên mật khẩu” trong file hướng dẫn đi kèm phần mềm. Dữ liệu sổ không mất.' : 'Quên mật khẩu: xem mục đặt lại mật khẩu trong file README kèm phần mềm.'}</p>
    </Khoi>)
}
