// Database chạy ở luồng riêng để giao diện vẫn mở được trong lúc đang mở sổ hoặc tính toán lâu.
import { parentPort } from 'node:worker_threads'
import { MayChu } from './may-chu.mjs'
import { So, timSaoLuu } from './so.mjs'

const gui = (x) => parentPort.postMessage(x)
let so, mc, sanSang = false
const hong = async (e, boQua) => gui({ loai: 'hong', m: e.message, chiTiet: e.stack, banMoiHon: !!e.banMoiHon, saoLuu: e.banMoiHon ? [] : (await timSaoLuu(so.o.saoLuu)).filter((x) => x.duong !== boQua) })

parentPort.on('message', async (x) => {
  if (x.loai === 'mo') {
    so = new So({ ...x.o, ghiLoi: (m) => gui({ loai: 'loi', m }) }); mc = new MayChu(so)
    try { await mc.mo(); await so.mo(); sanSang = true; gui({ loai: 'san-sang' }) } catch (e) { await hong(e) }
  } else if (x.loai === 'yeu-cau') gui({ loai: 'tra-loi', id: x.id, kq: await mc.xuLy(x.yc) })
  else if (x.loai === 'dung-lai') {
    try { await so.dungLaiTu(x.duong, mc.tk && { id: mc.tk.id, email: mc.tk.email }); sanSang = true; gui({ loai: 'san-sang' }) } catch (e) { await hong(e, e.syscall ? undefined : x.duong) } // lỗi ổ đĩa, không phải tại bản sao lưu: vẫn cho thử lại bản đó
  } else if (x.loai === 'dong') {
    try { if (sanSang) await so.dong() } catch (e) { gui({ loai: 'loi', m: 'Đóng sổ: ' + e.stack }) }
    gui({ loai: 'da-dong' })
  }
})
