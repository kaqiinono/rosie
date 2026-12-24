import { changeShop, readShop } from '@/lib/spirit-pets/shop-api'

export const dynamic = 'force-dynamic'
export const GET = readShop

export function POST(req: Request) {
  return changeShop(req, 'shop')
}
