import { PrismaClient } from '@prisma/client'

// 개발 중 HMR 로 모듈이 다시 평가될 때마다 새 커넥션 풀이 생기는 것을 막는다.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
