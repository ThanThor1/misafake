// Tạo file cài Windows: phat-hanh/SoGon-CaiDat-<phiên bản>.exe
// Cần NSIS (makensis). Máy Linux không có NSIS thì tự dùng Docker.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import * as ResEdit from 'resedit'

const NODE = 'v24.24.0'
const goc = join(import.meta.dirname, '..'), ra = join(goc, 'phat-hanh'), tam = join(ra, '.tam'), app = join(tam, 'app')
const { version } = JSON.parse(readFileSync(join(goc, 'package.json'), 'utf8'))
if (!existsSync(join(goc, 'dist/index.html'))) throw new Error('Chưa có thư mục dist. Hãy chạy: npm run dong-goi')

// 1. Node cho Windows, tải một lần, đối chiếu mã kiểm tra do nodejs.org công bố
const kho = join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'so-gon-dong-goi'), nodeExe = join(kho, `node-${NODE}-win-x64.exe`)
mkdirSync(kho, { recursive: true })
if (!existsSync(nodeExe)) {
  const tai = async (d) => { const r = await fetch(`https://nodejs.org/dist/${NODE}/${d}`); if (!r.ok) throw new Error(`Không tải được ${d}: ${r.status}`); return Buffer.from(await r.arrayBuffer()) }
  const [exe, ma] = await Promise.all([tai('win-x64/node.exe'), tai('SHASUMS256.txt')])
  if (!ma.toString().includes(`${createHash('sha256').update(exe).digest('hex')}  win-x64/node.exe`)) throw new Error('File node.exe tải về không đúng mã kiểm tra')
  writeFileSync(nodeExe, exe)
}

// 2. Gom file
rmSync(tam, { recursive: true, force: true }); mkdirSync(app, { recursive: true })
for (const d of ['dist', 'supabase/migrations']) cpSync(join(goc, d), join(app, d), { recursive: true })
cpSync(join(goc, 'may-tinh'), join(app, 'may-tinh'), { recursive: true, filter: (x) => statSync(x).isDirectory() ? !x.endsWith('icon') : /\.[cm]js$/.test(x) })
const pg = 'node_modules/@electric-sql/pglite'
for (const f of ['package.json', 'LICENSE']) cpSync(join(goc, pg, f), join(app, pg, f))
cpSync(join(goc, pg, 'dist'), join(app, pg, 'dist'), { recursive: true, filter: (x) => statSync(x).isDirectory() ? !/[\\/](contrib|live|worker|node-postgres)$/.test(x) : /\.(js|wasm|data)$/.test(x) })
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'so-gon', version, type: 'module', private: true }))

// 3. SoGon.exe = Node, mang biểu tượng và tên riêng, không hiện cửa sổ đen
const exe = ResEdit.NtExecutable.from(readFileSync(nodeExe), { ignoreCert: true }), res = ResEdit.NtExecutableResource.from(exe)
const icon = ResEdit.Data.IconFile.from(readFileSync(join(goc, 'may-tinh/icon/icon.ico')))
for (const g of ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icon.icons.map((x) => x.data))
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0], lang = vi.getAllLanguagesForStringValues()[0], so = [...version.split('.').map(Number), 0]
vi.setFileVersion(...so); vi.setProductVersion(...so)
vi.setStringValues(lang, { ProductName: 'Sổ Gọn', FileDescription: 'Sổ Gọn', CompanyName: 'Sổ Gọn', InternalName: 'SoGon', OriginalFilename: 'SoGon.exe', FileVersion: version, ProductVersion: version })
vi.outputToResourceEntries(res.entries); res.outputResource(exe)
const byte = Buffer.from(exe.generate()), pe = byte.readUInt32LE(0x3c)
byte.writeUInt16LE(2, pe + 24 + 68) // Subsystem: 3 = dòng lệnh, 2 = cửa sổ
writeFileSync(join(tam, 'SoGon.exe'), byte)

// 4. Trình cài đặt
const thamSo = (g) => ['-V2', '-INPUTCHARSET', 'UTF8', `-DPHIEN_BAN=${version}`, `${g}/may-tinh/cai-dat.nsi`]
// Trình cài NSIS trên Windows không tự thêm vào PATH nên tìm thêm ở chỗ cài mặc định
const nsis = ['makensis', ...[process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map((d) => join(d, 'NSIS', 'makensis.exe'))].find((x) => spawnSync(x, ['-VERSION']).status === 0)
if (nsis) execFileSync(nsis, thamSo(goc), { stdio: 'inherit' })
else {
  execFileSync('docker', ['build', '-q', '-t', 'so-gon-nsis', '-'], { input: 'FROM debian:stable-slim\nRUN apt-get update -qq && apt-get install -y -qq --no-install-recommends nsis\n', stdio: ['pipe', 'ignore', 'inherit'] })
  execFileSync('docker', ['run', '--rm', ...(process.getuid ? ['-u', `${process.getuid()}:${process.getgid()}`] : []), '-v', `${goc}:/project`, 'so-gon-nsis', 'makensis', ...thamSo('/project')], { stdio: 'inherit' })
}
rmSync(tam, { recursive: true, force: true })
cpSync(join(goc, 'may-tinh/HUONG-DAN.txt'), join(ra, 'HUONG-DAN.txt'))
const file = join(ra, `SoGon-CaiDat-${version}.exe`)
console.log(`Xong: ${file} (${(statSync(file).size / 1048576).toFixed(1)} MB)`)
