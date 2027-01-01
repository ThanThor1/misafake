// Ống nhắn tin giữa các lần bấm biểu tượng: chỉ một bản được giữ ống (và mở sổ), các lần bấm sau nhắn cho bản đó rồi thoát.
// Mỗi lời nhắn kết thúc bằng dấu xuống dòng. Không dùng cách đóng nửa ống để báo hết lời: ống của Windows không có kiểu đó,
// đóng là mất luôn lời đáp, bên gọi tưởng chưa ai nghe nên nhắn lại mãi và mỗi lần nhắn lại hiện thêm một cửa sổ.
import net from 'node:net'

/** @returns {Promise<string | null>} lời đáp; rỗng nếu bên kia tắt giữa chừng, null nếu không có ai giữ ống */
export const nhan = (ong, loi, cho = 30_000) => new Promise((ok) => {
  const c = net.connect(ong, () => c.write(loi + '\n')); let tra = ''
  c.on('data', (d) => { tra += d }); c.on('close', () => ok(tra)); c.on('error', () => ok(null)); c.setTimeout(cho, () => c.destroy())
})

/**
 * @param {(loi: string) => Promise<string>} nghe
 * @returns {Promise<net.Server | null>} null nếu đã có bản khác giữ ống
 */
export const giuOng = (ong, nghe) => new Promise((ok) => {
  const s = net.createServer((c) => {
    let x = '', xong = false
    c.on('data', async (d) => { x += d; if (xong || !x.includes('\n')) return; xong = true; c.end(await nghe(x.trim())) })
    c.on('error', () => {})
  })
  s.once('error', () => ok(null)); s.listen(ong, () => ok(s))
})
