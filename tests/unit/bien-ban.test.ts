import type { Cell, Worksheet } from 'exceljs'
import { describe, expect, it } from 'vitest'
import { dungBienBan, ketLuan, type DuLieuBienBan } from '@/features/debt/bienBan'
import { taoWorkbook } from '@/lib/excel'
import type { DebtDetail } from '@/lib/types'

const chiTiet: DebtDetail = {
  partner: { id: 'p1', code: 'KH00001', name: 'Công ty TNHH Khách A', is_customer: true, is_supplier: false, tax_code: '0101234567', address: '1 Lê Lợi, Hà Nội', phone: '0900', email: '', contact_person: 'Trần B', note: '', is_active: true, created_at: '', updated_at: '' },
  opening: 2_000_000,
  items: [
    { partner_id: 'p1', item_type: 'opening', item_id: 'o1', doc_no: 'Đầu kỳ', series: '', invoice_no: '', posting_date: '2025-12-31', doc_date: '2025-12-31', due_date: null, description: 'Số dư nợ đầu kỳ', total: 2_000_000, paid: 2_000_000, remaining: 0, overdue_days: null },
    { partner_id: 'p1', item_type: 'invoice', item_id: 'i1', doc_no: 'BH00001', series: '1C26TAA', invoice_no: '00000012', posting_date: '2026-03-01', doc_date: '2026-03-01', due_date: '2026-03-31', description: 'Bán hàng cho khách A', total: 11_000_000, paid: 4_000_000, remaining: 7_000_000, overdue_days: 0 },
  ],
  advances: [{ partner_id: 'p1', item_type: 'voucher', item_id: 'v2', doc_no: 'NTTK00001', posting_date: '2026-03-10', description: 'Khách ứng trước', total: 500_000, used: 0, remaining: 500_000 }],
  payments: [],
  ledger: [
    { kind: 'invoice', id: 'i1', posting_date: '2026-03-01', doc_date: '2026-03-01', doc_no: 'BH00001', series: '1C26TAA', invoice_no: '00000012', description: 'Bán hàng cho khách A', increase: 11_000_000, paid: 0, balance: 13_000_000 },
    { kind: 'voucher', id: 'v1', posting_date: '2026-03-03', doc_date: '2026-03-03', doc_no: 'PT00001', series: '', invoice_no: '', description: 'Thu tiền khách A', increase: 0, paid: 6_000_000, balance: 7_000_000 },
    { kind: 'voucher', id: 'v2', posting_date: '2026-03-10', doc_date: '2026-03-10', doc_no: 'NTTK00001', series: '', invoice_no: '', description: 'Khách ứng trước', increase: 0, paid: 500_000, balance: 6_500_000 },
  ],
}
const dl = (x: Partial<DuLieuBienBan> = {}): DuLieuBienBan => ({
  ben: 'receivable', tu: '2026-01-01', den: '2026-03-31', ngayLap: '2026-04-01', chiTiet,
  congTy: { company_name: 'Công ty CP Mẫu', tax_code: '0109999999', address: 'Hà Nội', phone: '', representative: 'Nguyễn A' }, ...x,
})
const dung = async (x?: Partial<DuLieuBienBan>) => {
  const wb = await taoWorkbook()
  const ws = dungBienBan(wb, dl(x))
  return { wb, ws }
}
const so = (o: Cell) => (typeof o.value === 'object' && o.value && 'result' in o.value ? o.value.result : o.value)
const chuCua = (ws: Worksheet) => { const ds: string[] = []; ws.eachRow((r) => ds.push(String(r.getCell(1).value ?? ''))); return ds }
const timDong = (ws: Worksheet, dau: string) => {
  let kq = 0
  ws.eachRow((r, i) => { if (!kq && String(r.getCell(1).value ?? '').startsWith(dau)) kq = i })
  expect(kq, `không thấy dòng "${dau}"`).toBeGreaterThan(0)
  return ws.getRow(kq)
}

describe('Biên bản đối chiếu công nợ', () => {
  it('số dư đầu kỳ, cộng phát sinh, số dư cuối kỳ khớp nhau', async () => {
    const { ws } = await dung()
    expect(so(timDong(ws, 'Số dư đầu kỳ').getCell(7))).toBe(2_000_000)
    const cong = timDong(ws, 'Cộng phát sinh')
    expect([so(cong.getCell(5)), so(cong.getCell(6))]).toEqual([11_000_000, 6_500_000])
    expect(so(timDong(ws, 'Số dư cuối kỳ').getCell(7))).toBe(6_500_000)
  })
  it('công thức trỏ đúng ô: tính lại từ đầu ra đúng kết quả đã ghi', async () => {
    const { ws } = await dung()
    const tinh = (dc: string): number => {
      const v = ws.getCell(dc).value
      if (v === null || typeof v === 'number') return v ?? 0
      const f = (v as { formula: string }).formula
      const sum = /^SUM\(([A-Z])(\d+):[A-Z](\d+)\)$/.exec(f)
      if (sum) { let t = 0; for (let i = Number(sum[2]); i <= Number(sum[3]); i++) t += tinh(sum[1] + i); return t }
      expect(f).toMatch(/^[A-Z]\d+([+-][A-Z]\d+)+$/)
      return [...f.matchAll(/([+-]?)([A-Z]\d+)/g)].reduce((t, m) => t + (m[1] === '-' ? -1 : 1) * tinh(m[2]), 0)
    }
    let n = 0
    ws.eachRow((r) => r.eachCell((o) => {
      if (o.type === 6 && o.master === o) { n++; expect(tinh(o.address), o.address).toBe((o.value as { result: number }).result) }
    }))
    expect(n).toBe(3 + 2 + 1 + 2)
  })
  it('liệt kê hóa đơn chưa trả hết, trừ ứng trước ra đúng số dư cuối kỳ', async () => {
    const { ws } = await dung()
    expect(so(timDong(ws, 'Cộng còn nợ').getCell(7))).toBe(7_000_000)
    expect(so(timDong(ws, 'Trừ: tiền ứng trước').getCell(7))).toBe(-500_000)
    expect(so(timDong(ws, 'Còn nợ sau khi trừ').getCell(7))).toBe(6_500_000)
    const soHd: string[] = []
    ws.getColumn(3).eachCell((o) => soHd.push(String(o.value)))
    expect(soHd).toContain('HĐ 1C26TAA 00000012')
    expect(soHd).not.toContain('Nợ đầu kỳ') // đã trả hết
  })
  it('câu kết luận nêu đúng ai nợ ai, bằng số và bằng chữ', async () => {
    const ds = chuCua((await dung()).ws)
    expect(ds).toContain('Tính đến hết ngày 31/03/2026, Bên B (Công ty TNHH Khách A) còn phải thanh toán cho Bên A (Công ty CP Mẫu) số tiền là 6.500.000 đồng.')
    expect(ds).toContain('(Bằng chữ: Sáu triệu năm trăm nghìn đồng.)')
    expect(ketLuan('payable', 1000, '2026-03-31', 'X', 'Y')).toContain('Bên A (X) còn phải thanh toán cho Bên B (Y) số tiền là 1.000 đồng')
    expect(ketLuan('receivable', -1000, '2026-03-31', 'X', 'Y')).toContain('Bên B (Y) không còn nợ và đang ứng trước cho Bên A (X) số tiền là 1.000 đồng')
    expect(ketLuan('payable', -1000, '2026-03-31', 'X', 'Y')).toContain('Bên A (X) không còn nợ và đang ứng trước cho Bên B (Y)')
    expect(ketLuan('payable', 0, '2026-03-31', 'X', 'Y')).toContain('không còn nợ nhau')
  })
  it('kỳ không phát sinh, hết nợ: không có bảng hóa đơn, không có dòng bằng chữ', async () => {
    const { ws } = await dung({ chiTiet: { ...chiTiet, opening: 0, items: [], advances: [], ledger: [] } })
    expect(so(timDong(ws, 'Cộng phát sinh').getCell(5))).toBe(0)
    expect(so(timDong(ws, 'Số dư cuối kỳ').getCell(7))).toBe(0)
    const ds = chuCua(ws).join('\n')
    expect(ds).toContain('II. KẾT LUẬN')
    expect(ds).not.toMatch(/Bằng chữ|CHƯA THANH TOÁN HẾT/)
  })
  it('in A4 dọc vừa một trang ngang và mở lại được', async () => {
    const { wb } = await dung()
    const buf = await wb.xlsx.writeBuffer()
    const wb2 = await taoWorkbook()
    await wb2.xlsx.load(buf as ArrayBuffer)
    const ws = wb2.worksheets[0]
    expect(ws.pageSetup).toMatchObject({ paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 })
    expect(so(timDong(ws, 'Số dư cuối kỳ').getCell(7))).toBe(6_500_000)
  })
})
