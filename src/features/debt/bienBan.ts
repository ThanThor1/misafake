import type { Borders, Cell, Workbook, Worksheet } from 'exceljs'
import { DINH_DANG_TIEN, VIEN_O, ngayExcel } from '@/lib/excel'
import { fmtNgay, fmtTien } from '@/lib/format'
import { cong, docTien } from '@/lib/tien'
import type { Ben, DebtDetail, Settings } from '@/lib/types'

export interface DuLieuBienBan {
  ben: Ben; tu: string; den: string; ngayLap: string
  congTy: Pick<Settings, 'company_name' | 'tax_code' | 'address' | 'phone' | 'representative'>
  chiTiet: DebtDetail
}

const PHONG = 'Times New Roman'
const COT = [5, 11.5, 19, 33, 15.5, 15.5, 16]
const CHAM = '…………………………'

/** Ô công thức. ExcelJS bỏ mất kết quả bằng 0 nên trường hợp đó ghi thẳng số 0 để xem trước không bị trống. */
const congThuc = (formula: string, result: number) => (result === 0 ? 0 : { formula, result })

/** Câu kết luận: dương = còn nợ, âm = đã ứng trước, 0 = hết nợ. Bên A luôn là công ty đang dùng phần mềm. */
export function ketLuan(ben: Ben, duCuoi: number, den: string, tenA: string, tenB: string): string {
  const a = `Bên A (${tenA})`, b = `Bên B (${tenB})`
  const dau = `Tính đến hết ngày ${fmtNgay(den)}, `
  if (duCuoi === 0) return `${dau}${a} và ${b} đã thanh toán hết công nợ, hai bên không còn nợ nhau.`
  const so = `${fmtTien(Math.abs(duCuoi))} đồng`
  const [conNo, chuNo] = ben === 'receivable' ? [b, a] : [a, b]
  return duCuoi > 0
    ? `${dau}${conNo} còn phải thanh toán cho ${chuNo} số tiền là ${so}.`
    : `${dau}${conNo} không còn nợ và đang ứng trước cho ${chuNo} số tiền là ${so}.`
}

/** Dựng trang biên bản vào workbook. Không đụng tới trình duyệt nên kiểm thử được. */
export function dungBienBan(wb: Workbook, d: DuLieuBienBan): Worksheet {
  const { chiTiet: ct, congTy } = d
  const tang = cong(ct.ledger.map((x) => x.increase)), giam = cong(ct.ledger.map((x) => x.paid))
  const duCuoi = ct.opening + tang - giam
  const ws = wb.addWorksheet('Đối chiếu công nợ', {
    pageSetup: {
      paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
      margins: { left: 0.6, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: '&C&"Times New Roman,Regular"&10Trang &P/&N' },
  })
  ws.columns = COT.map((width) => ({ width }))
  let r = 0

  const chu = (o: Cell, x: { dam?: boolean; nghieng?: boolean; co?: number; gach?: boolean } = {}) => {
    o.font = { name: PHONG, size: x.co ?? 12, bold: x.dam, italic: x.nghieng, underline: x.gach }
  }
  /** Một dòng chữ trải hết chiều ngang. Ô gộp không tự giãn nên phải tính trước chiều cao. */
  const dong = (text: string, x: Parameters<typeof chu>[1] & { giua?: boolean; tu?: number; den?: number } = {}) => {
    const { tu = 1, den = 7 } = x
    r++
    ws.mergeCells(r, tu, r, den)
    const o = ws.getCell(r, tu)
    o.value = text
    chu(o, x)
    o.alignment = { horizontal: x.giua ? 'center' : 'left', vertical: 'middle', wrapText: true }
    const co = x.co ?? 12
    const kyTu = (COT.slice(tu - 1, den).reduce((a, b) => a + b, 0) * (x.dam ? 0.98 : 1.06) * 11) / co
    ws.getRow(r).height = Math.max(1, Math.ceil(text.length / kyTu)) * co * 1.36 + 1
    return o
  }
  const muc = (text: string) => { r++; ws.getRow(r).height = 7; return dong(text, { dam: true }) }
  const tieuDeBang = (ds: string[]) => {
    r++
    ws.getRow(r).height = 32
    ds.forEach((t, i) => {
      const o = ws.getCell(r, i + 1)
      o.value = t
      chu(o, { dam: true, co: 11 })
      o.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      o.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEFF1' } }
      o.border = VIEN_O as Partial<Borders>
    })
  }
  type GiaTri = string | number | Date | null | { formula: string; result: number }
  /** Một dòng của bảng 7 cột: cột nào là số thì định dạng tiền, là ngày thì dd/mm/yyyy. */
  const dongBang = (gt: GiaTri[], x: { dam?: boolean; gopDen?: number } = {}) => {
    r++
    let soDong = 1
    gt.forEach((v, i) => {
      const o = ws.getCell(r, i + 1)
      o.value = v
      chu(o, { dam: x.dam, co: 11 })
      o.border = VIEN_O as Partial<Borders>
      const laSo = i >= 4 && (typeof v === 'number' || (v !== null && typeof v === 'object' && 'formula' in v))
      if (laSo) o.numFmt = DINH_DANG_TIEN
      if (v instanceof Date) o.numFmt = 'dd/mm/yyyy'
      o.alignment = { vertical: 'middle', wrapText: !laSo, horizontal: laSo ? 'right' : v instanceof Date || i === 0 ? 'center' : 'left' }
      if (typeof v === 'string' && !x.gopDen) soDong = Math.max(soDong, Math.ceil(v.length / (COT[i] * 0.98)))
    })
    if (x.gopDen) { ws.mergeCells(r, 1, r, x.gopDen); ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle' } }
    ws.getRow(r).height = Math.max(18, soDong * 15 + 3)
  }

  dong('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { dam: true, giua: true })
  dong('Độc lập - Tự do - Hạnh phúc', { dam: true, giua: true, gach: true })
  r++
  dong('BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ', { dam: true, giua: true, co: 17 })
  dong(`Từ ngày ${fmtNgay(d.tu)} đến ngày ${fmtNgay(d.den)}`, { nghieng: true, giua: true })
  r++
  const [nam, thang, ngay] = d.ngayLap.split('-')
  dong(`Hôm nay, ngày ${ngay} tháng ${thang} năm ${nam}, hai bên gồm có:`)

  const benNao = (ten: string, vaiTro: string, x: { ten: string; mst: string; diaChi: string; dt: string; daiDien: string }) => {
    muc(`${ten} (${vaiTro}): ${x.ten}`)
    dong(`Mã số thuế: ${x.mst || CHAM}          Điện thoại: ${x.dt || CHAM}`)
    dong(`Địa chỉ: ${x.diaChi || CHAM + CHAM}`)
    dong(`Đại diện: ${x.daiDien || CHAM}          Chức vụ: ${CHAM}`)
  }
  const p = ct.partner, thu = d.ben === 'receivable'
  benNao('BÊN A', thu ? 'Bên bán' : 'Bên mua', { ten: congTy.company_name, mst: congTy.tax_code, diaChi: congTy.address, dt: congTy.phone, daiDien: congTy.representative })
  benNao('BÊN B', thu ? 'Bên mua' : 'Bên bán', { ten: p.name, mst: p.tax_code, diaChi: p.address, dt: p.phone, daiDien: p.contact_person })
  r++
  ws.getRow(r).height = 7
  dong('Hai bên cùng đối chiếu và thống nhất số liệu công nợ như sau (đơn vị tính: đồng):')

  // I. Phát sinh trong kỳ. Dùng công thức để sửa trên Excel thì số tự tính lại.
  muc('I. PHÁT SINH TRONG KỲ')
  tieuDeBang(['STT', 'Ngày', 'Số chứng từ / Số hóa đơn', 'Diễn giải', 'Phát sinh tăng', 'Đã thanh toán', 'Còn lại'])
  dongBang(['Số dư đầu kỳ', null, null, null, null, null, ct.opening], { dam: true, gopDen: 4 })
  const rDau = r
  ct.ledger.forEach((x, i) => {
    const so = x.invoice_no ? `HĐ ${`${x.series} ${x.invoice_no}`.trim()}` : x.doc_no
    dongBang([i + 1, ngayExcel(x.doc_date), so, x.description, x.increase || null, x.paid || null, congThuc(`G${r}+E${r + 1}-F${r + 1}`, x.balance)])
  })
  const rCuoi = r
  const tong = (cot: string, v: number): GiaTri => (rCuoi > rDau ? congThuc(`SUM(${cot}${rDau + 1}:${cot}${rCuoi})`, v) : 0)
  dongBang(['Cộng phát sinh', null, null, null, tong('E', tang), tong('F', giam), null], { dam: true, gopDen: 4 })
  dongBang(['Số dư cuối kỳ', null, null, null, null, null, congThuc(`G${rDau}+E${r}-F${r}`, duCuoi)], { dam: true, gopDen: 4 })

  // II. Hóa đơn còn nợ tại ngày chốt
  const conNo = ct.items.filter((x) => x.remaining > 0)
  const ungTruoc = cong(ct.advances.map((x) => x.remaining))
  if (conNo.length > 0) {
    muc(`II. CÁC HÓA ĐƠN CHƯA THANH TOÁN HẾT ĐẾN NGÀY ${fmtNgay(d.den)}`)
    tieuDeBang(['STT', 'Ngày hóa đơn', 'Số hóa đơn', 'Diễn giải', 'Hạn thanh toán', 'Tổng tiền', 'Còn nợ'])
    const r1 = r + 1
    conNo.forEach((x, i) => {
      const dauKy = x.item_type === 'opening'
      dongBang([i + 1, dauKy ? null : ngayExcel(x.doc_date), dauKy ? 'Nợ đầu kỳ' : x.invoice_no ? `${x.series} ${x.invoice_no}`.trim() : x.doc_no, x.description, ngayExcel(x.due_date), x.total, x.remaining])
    })
    const r2 = r
    dongBang(['Cộng còn nợ', null, null, null, null, null, congThuc(`SUM(G${r1}:G${r2})`, cong(conNo.map((x) => x.remaining)))], { dam: true, gopDen: 4 })
    if (ungTruoc > 0) {
      dongBang(['Trừ: tiền ứng trước chưa đối trừ vào hóa đơn', null, null, null, null, null, -ungTruoc], { gopDen: 4 })
      dongBang(['Còn nợ sau khi trừ ứng trước', null, null, null, null, null, congThuc(`G${r - 1}+G${r}`, cong(conNo.map((x) => x.remaining)) - ungTruoc)], { dam: true, gopDen: 4 })
    }
  }

  muc(`${conNo.length > 0 ? 'III' : 'II'}. KẾT LUẬN`)
  dong(ketLuan(d.ben, duCuoi, d.den, congTy.company_name, p.name))
  if (duCuoi !== 0) dong(`(Bằng chữ: ${docTien(Math.abs(duCuoi))}.)`, { nghieng: true })
  dong('Biên bản được lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản.')

  r += 2
  const ky = (tu: number, den: number, ten: string, congTyTen: string) => {
    const viet = (rr: number, t: string, x: Parameters<typeof chu>[1]) => {
      ws.mergeCells(rr, tu, rr, den)
      const o = ws.getCell(rr, tu)
      o.value = t; chu(o, x)
      o.alignment = { horizontal: 'center', vertical: 'top', wrapText: true }
    }
    viet(r, ten, { dam: true })
    viet(r + 1, '(Ký, ghi rõ họ tên, đóng dấu)', { nghieng: true, co: 11 })
    viet(r + 6, congTyTen, { dam: true })
  }
  ky(1, 4, 'ĐẠI DIỆN BÊN A', congTy.representative)
  ky(5, 7, 'ĐẠI DIỆN BÊN B', p.contact_person)
  ws.pageSetup.printArea = `A1:G${r + 6}`
  return ws
}
