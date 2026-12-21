#!/usr/bin/env node
// Run with pnpm lint:html. Only the sanitized RichText component may inject markup.
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '..')
const boundary = 'packages/ui/src/RichText.tsx'
const banned = new Set(['innerHTML', 'outerHTML', 'srcDoc', 'srcdoc', 'insertAdjacentHTML', 'setHTML', 'setHTMLUnsafe'])
const ignore = new Set(['node_modules', 'dist', '.next', '.next-dev', 'coverage', 'tests', '__tests__'])
let failures = 0

function nameOf(node) {
  if (ts.isComputedPropertyName(node)) return nameOf(node.expression)
  return ts.isIdentifier(node) || ts.isStringLiteralLike(node) ? node.text : undefined
}

function inspect(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  function reject(node, name) {
    const { line, character } = tree.getLineAndCharacterOfPosition(node.getStart(tree))
    console.error(`${file}:${line + 1}:${character + 1} 禁止使用 ${name} 渲染界面。使用 JSX 或 @rosie/ui/RichText。`)
    failures++
  }
  function visit(node) {
    if (ts.isJsxAttribute(node) || ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
      const name = nameOf(node.name)
      const allowed = file === boundary && ts.isJsxAttribute(node)
      if ((name === 'dangerouslySetInnerHTML' && !allowed) || name === 'srcDoc' || name === 'srcdoc') {
        reject(node, name)
      }
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const name = ts.isPropertyAccessExpression(node) ? node.name.text : nameOf(node.argumentExpression)
      if (name === 'dangerouslySetInnerHTML' || banned.has(name)) {
        // Reading serialized content in the rich-text normalizer is not a render operation.
        const read = name === 'innerHTML' && file.startsWith('packages/ui/src/rich-text') &&
          ts.isReturnStatement(node.parent)
        if (!read) reject(node, name)
      }
      if ((name === 'write' || name === 'writeln') && node.expression.getText(tree) === 'document') reject(node, name)
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
}

async function scan(folder) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) {
      if (!ignore.has(entry.name)) await scan(path)
    } else if (entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const source = await readFile(path, 'utf8')
      if (/innerHTML|outerHTML|dangerouslySetInnerHTML|srcdoc|insertAdjacentHTML|setHTML|\bwrite(?:ln)?\b/i.test(source)) {
        inspect(relative(root, path).split(sep).join('/'), source)
      }
    }
  }
}

for (const group of ['apps', 'packages']) {
  for (const entry of await readdir(join(root, group), { withFileTypes: true })) {
    if (!entry.isDirectory() || ignore.has(entry.name)) continue
    const folder = join(root, group, entry.name)
    if ((await readdir(folder)).includes('src')) await scan(join(folder, 'src'))
  }
}
if (failures) process.exitCode = 1
