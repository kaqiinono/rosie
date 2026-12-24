import { changeShop } from '@/lib/spirit-pets/shop-api'

export function POST(req: Request) {
  return changeShop(req, 'exchange')
}
