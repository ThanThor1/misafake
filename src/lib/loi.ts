/** Đổi mọi lỗi kỹ thuật thành câu tiếng Việt dễ hiểu. Lỗi nghiệp vụ từ database vốn đã là tiếng Việt nên giữ nguyên. */
export function thongBaoLoi(e: unknown): string {
  const x = e as { message?: string; code?: string; status?: number } | null
  const m = x?.message ?? String(e)
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(m)) return window.__CAU_HINH__?.mayTinh ? 'Sổ Gọn đã tắt. Bấm lại biểu tượng Sổ Gọn ngoài màn hình rồi thử lại, phần đang nhập ở đây vẫn còn.' : 'Không kết nối được tới máy chủ dữ liệu. Kiểm tra xem phần mềm đã khởi động chưa rồi bấm tải lại.'
  if (/invalid login credentials/i.test(m)) return 'Email hoặc mật khẩu không đúng.'
  if (/email not confirmed/i.test(m)) return 'Tài khoản chưa được xác nhận email.'
  if (/jwt expired|invalid jwt|jwt/i.test(m) && x?.code !== 'P0001') return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'
  if (/new password should be different/i.test(m)) return 'Mật khẩu mới phải khác mật khẩu cũ.'
  if (/password should be at least/i.test(m)) return 'Mật khẩu quá ngắn, cần ít nhất 8 ký tự.'
  if (/rate limit/i.test(m)) return 'Thử quá nhiều lần. Hãy đợi một phút rồi thử lại.'
  switch (x?.code) {
    case 'P0001': return m
    case '42501': return /[À-ỹ]/.test(m) ? m : 'Bạn không có quyền thực hiện thao tác này.'
    case '23505': return 'Dữ liệu bị trùng với bản ghi đã có (mã hoặc số chứng từ).'
    case '23503': return 'Dữ liệu này đang được dùng ở chỗ khác nên không thể xóa hoặc thay đổi.'
    case '23514': return 'Dữ liệu nhập chưa hợp lệ. Hãy kiểm tra lại các ô vừa nhập.'
    case '22003': return 'Số tiền quá lớn.'
    case '57014': return 'Máy chủ xử lý quá lâu. Hãy thử lại.'
  }
  return /[À-ỹ]/.test(m) ? m : `Có lỗi xảy ra: ${m}`
}
