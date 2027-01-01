import { fmtNgay } from './format'

export interface CotExcel<T> { header: string; width?: number; type?: 'text' | 'money' | 'number' | 'date'; value: (r: T) => string | number | null | undefined; total?: number }

const VIEN = { style: 'thin' as const, color: { argb: 'FFBFC7D1' } }
export const VIEN_O = { top: VIEN, left: VIEN, bottom: VIEN, right: VIEN }
export const DINH_DANG_TIEN = '#,##0;[Red]-#,##0'

/** Thư viện Excel khá nặng nên chỉ tải khi người dùng bấm xuất. */
export async function taoWorkbook() {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Sổ Gọn'
  return wb
}

export function ngayExcel(iso: string | null | undefined): Date | null {
  return iso ? new Date(iso.slice(0, 10) + 'T00:00:00Z') : null
}

export async function taiVe(wb: { xlsx: { writeBuffer(): Promise<ArrayBuffer | Uint8Array> } }, tenFile: string) {
  const buf = await wb.xlsx.writeBuffer()
  taiBlob(new Blob([buf as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), tenFile)
}

export function taiBlob(blob: Blob, tenFile: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = tenFile
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Xuất một bảng danh sách ra Excel: tên công ty, tiêu đề, kỳ, bảng có dòng tổng. */
export async function xuatBang<T>(o: {
  tenFile: string; congTy?: string; tieuDe: string; phuDe?: string; cot: CotExcel<T>[]; rows: T[]; dongDau?: (string | number | null)[]; coTong?: boolean
}) {
  const wb = await taoWorkbook()
  const ws = wb.addWorksheet('Dữ liệu', { views: [{ state: 'frozen', ySplit: 5 }] })
  const n = o.cot.length
  ws.columns = o.cot.map((c) => ({ width: c.width ?? (c.type === 'money' ? 16 : c.type === 'date' ? 13 : 22) }))
  ws.getCell(1, 1).value = o.congTy ?? ''
  ws.getCell(1, 1).font = { bold: true }
  ws.mergeCells(2, 1, 2, n)
  ws.getCell(2, 1).value = o.tieuDe.toUpperCase()
  ws.getCell(2, 1).font = { bold: true, size: 15 }
  ws.getCell(2, 1).alignment = { horizontal: 'center' }
  ws.mergeCells(3, 1, 3, n)
  ws.getCell(3, 1).value = o.phuDe ?? ''
  ws.getCell(3, 1).font = { italic: true }
  ws.getCell(3, 1).alignment = { horizontal: 'center' }

  const dau = ws.getRow(5)
  o.cot.forEach((c, i) => {
    const o1 = dau.getCell(i + 1)
    o1.value = c.header
    o1.font = { bold: true }
    o1.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    o1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE3F3EB' } }
    o1.border = VIEN_O
  })
  let dong = 6
  const ghi = (gt: (c: CotExcel<T>, i: number) => string | number | null | undefined, dam = false) => {
    const row = ws.getRow(dong++)
    o.cot.forEach((c, i) => {
      const cell = row.getCell(i + 1)
      const v = gt(c, i)
      cell.value = c.type === 'date' && typeof v === 'string' && /^\d{4}-/.test(v) ? ngayExcel(v) : v ?? null
      if (c.type === 'money') cell.numFmt = DINH_DANG_TIEN
      if (c.type === 'date') { cell.numFmt = 'dd/mm/yyyy'; cell.alignment = { horizontal: 'center' } }
      cell.border = VIEN_O
      if (dam) cell.font = { bold: true }
    })
  }
  if (o.dongDau) ghi((_, i) => o.dongDau![i], true)
  o.rows.forEach((r) => ghi((c) => c.value(r)))
  if (o.coTong !== false) ghi((c, i) => c.total ?? (i === 0 ? 'Tổng cộng' : null), true)
  await taiVe(wb, `${o.tenFile}.xlsx`)
}

export const tenKyExcel = (tu: string, den: string) => `Từ ngày ${fmtNgay(tu)} đến ngày ${fmtNgay(den)}`
