// Tạo file .env với khóa bí mật ngẫu nhiên. Không ghi đè nếu .env đã có.
import { createHmac, randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

const file = process.argv[2] ?? '.env'
if (existsSync(file)) { console.log(`Đã có ${file}, giữ nguyên.`); process.exit(0) }

const secret = randomBytes(32).toString('hex')
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
const jwt = (role) => {
  const iat = Math.floor(Date.now() / 1000)
  const than = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'supabase', iat, exp: iat + 20 * 365 * 86400 })}`
  return `${than}.${createHmac('sha256', secret).update(than).digest('base64url')}`
}
const cong = process.env.CONG ?? '8686', anon = jwt('anon')
writeFileSync(file, `# File bí mật, KHÔNG gửi cho ai và KHÔNG đưa lên mạng.
CONG=${cong}
# 127.0.0.1: chỉ máy này mở được. Đổi thành 0.0.0.0 nếu muốn xem từ điện thoại cùng mạng Wi-Fi.
DIA_CHI=127.0.0.1
SO_BAN_SAO_LUU=60

POSTGRES_PASSWORD=${randomBytes(24).toString('hex')}
JWT_SECRET=${secret}
ANON_KEY=${anon}
SERVICE_ROLE_KEY=${jwt('service_role')}

# Dùng cho "npm run dev" (chỉ có khóa công khai)
VITE_SUPABASE_ANON_KEY=${anon}
`, { mode: 0o600 })
console.log(`Đã tạo ${file}.`)
