import { isDistributedRateLimited, isLocallyRateLimited } from './rate-limit'

// Chat, writing coaching, picture writing and workbook recognition/grading share the per-account GLM allowance.
export async function reserveModelCall(userId: string) {
  const limit = Number(process.env.AI_CHAT_DAILY_LIMIT ?? 100)
  const maxRequests = Number.isInteger(limit) && limit >= 0 && limit <= 10_000 ? limit : 100
  if (!maxRequests) return false
  const policy = { maxRequests, windowMs: 86_400_000 }
  const pathname = '/api/ai/chat/glm-daily'
  const identity = `${pathname}:${userId}`
  const limited = await isDistributedRateLimited({ identity, pathname, policy })
  return !(limited ?? isLocallyRateLimited(identity, policy))
}
