import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants'
import { readFileSync } from 'fs'
import { resolve } from 'path'

/** Dynamically read all @rosie/* workspace package names from pnpm-workspace packages/ dir */
function getRosiePackages(): string[] {
  try {
    const pkgJsonPath = resolve(__dirname, 'package.json')
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    return Object.keys(deps).filter((name) => name.startsWith('@rosie/'))
  } catch {
    // Fallback to hardcoded list if dynamic detection fails
    return ['@rosie/core', '@rosie/rewards', '@rosie/spirit-pets', '@rosie/player', '@rosie/ui', '@rosie/calc', '@rosie/math-kit', '@rosie/math-content', '@rosie/math', '@rosie/english', '@rosie/exams', '@rosie/audio', '@rosie/chinese', '@rosie/tasks']
  }
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 开发指示器悬浮球会挡住页面左上角的面包屑
  devIndicators: false,

  transpilePackages: getRosiePackages(),

  // Files are read by slug at runtime. Keep them outside the public static directory.
  outputFileTracingIncludes: {
    '/api/chinese/parent-reviews': ['./public/chinese/picture-writing/*.jpg'],
    '/api/chinese/picture-writing': ['./public/chinese/picture-writing/*.jpg'],
    '/api/workbook/page': ['./workbook-library/*.jpg'],
    '/stories/**': ['./story-library/**/*.json.gz'],
    '/api/stories/chapter': ['./story-library/**/*.json.gz'],
    '/api/stories/timing': ['./story-library/**/*.json.gz'],
    '/api/admin/audio-alignment': ['./story-library/**/*.json.gz'],
    '/api/baidu/audio/alignment': ['./story-library/**/*.json.gz'],
    '/api/ai/knowledge/sync-catalog': ['./story-library/**/*.json.gz'],
  },

  redirects: async () => [
    { source: '/english/words/reading/story/:path*', destination: '/stories/:path*', permanent: true },
    { source: '/english/words/reading', has: [{ type: 'query', key: 'collection', value: 'story' }], destination: '/stories', permanent: true },
    { source: '/tasks/:retired(schedule|pool|templates|materials)', destination: '/tasks/timetable', permanent: true },
    { source: '/admin/calc', destination: '/setting/calc', permanent: false },
    { source: '/admin/awards', destination: '/setting/awards', permanent: false },
    { source: '/admin/plans/:path*', destination: '/setting/plans/:path*', permanent: false },
  ],

  headers: async () => [
    {
      source: '/sw.js',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        { key: 'Service-Worker-Allowed', value: '/' },
      ],
    },
    {
      source: '/manifest.json',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
      ],
    },
  ],
}

export default function configForPhase(phase: string): NextConfig {
  return { ...nextConfig, distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next' }
}
