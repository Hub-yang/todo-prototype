import type { Trace } from '../core/observation'
import type { Failure } from './engine'
import { parse } from '@babel/parser'
import { stringKey } from '../core/observation'
import { limits } from './limits'

interface SyntaxNode {
  type?: string
  property?: SyntaxNode
  name?: string
  async?: boolean
  generator?: boolean
  callee?: SyntaxNode
  value?: unknown
  loc?: { start: { line: number, column: number } } | null
}
const unsupported = new Set([
  'WithStatement',
  'AwaitExpression',
  'ImportExpression',
  'YieldExpression',
  'ArrayPattern',
  'ObjectPattern',
  'UsingDeclaration',
])
function check(node: SyntaxNode): Failure | undefined {
  if (!node || typeof node !== 'object')
    return
  const name = node.name ?? node.type ?? ''
  if (
    unsupported.has(name)
    || node.async === true
    || node.generator === true
    || (node.type === 'Identifier' && ['Proxy', 'eval', '__protoLab'].includes(name))
    || (node.type === 'MemberExpression'
      && ['Proxy', 'eval', 'Function'].includes(String(node.property?.value)))
    || node.callee?.name === 'Function'
  ) {
    return {
      error: 'unsupported',
      message: `暂不支持 ${name} 或动态执行，请使用同步脚本和简单变量声明`,
      line: node.loc?.start.line,
      column: (node.loc?.start.column ?? 0) + 1,
    }
  }
  for (const [k, child] of Object.entries(node)) {
    if (k === 'loc' || k === 'extra')
      continue
    const issue = check(child)
    if (issue)
      return issue
  }
}
// 块、循环和 catch 内的 var 仍然属于脚本，函数与类各有独立作用域。
function scriptVars(value: unknown, names: string[]) {
  if (!value || typeof value !== 'object')
    return
  if (Array.isArray(value)) {
    for (const child of value) scriptVars(child, names)
    return
  }
  const node = value as { type?: string, kind?: string, declarations?: { id: SyntaxNode }[] }
  if (!node.type || /Function|Method|Class/.test(node.type))
    return
  if (node.type === 'VariableDeclaration') {
    if (node.kind === 'var') {
      for (const d of node.declarations ?? []) {
        if (d.id.name)
          names.push(d.id.name)
      }
    }
    return
  }
  for (const child of Object.values(value)) scriptVars(child, names)
}
export interface Range {
  line: number
  start: { column: number, offset: number }
  offset: number
  end: number
  column: number
  extra: number
}
type Statement = ReturnType<typeof parse>['program']['body'][number]

// 只提取源码里确定的名称，绝不为推断键或起点重复执行用户表达式。
function suggestedRead(statement: Statement): Trace['suggestion'] {
  const expr = statement.type === 'ExpressionStatement'
    ? statement.expression
    : statement.type === 'VariableDeclaration' && statement.declarations.length === 1
      ? statement.declarations[0].init
      : undefined
  if (expr?.type !== 'MemberExpression' || expr.object.type !== 'Identifier')
    return
  const { property, computed } = expr
  const start = expr.object.name
  if (!computed && property.type === 'Identifier')
    return { start, key: stringKey(property.name) }
  if (computed && (property.type === 'StringLiteral' || property.type === 'NumericLiteral'))
    return { start, key: stringKey(String(property.value)) }
}

export function instrument(source: string) {
  if (new TextEncoder().encode(source).length > limits.source)
    return { error: 'source', message: '代码超过 100 KiB，请缩短后再试' }
  try {
    const { program } = parse(source, { sourceType: 'script' })
    const issue = check(program)
    if (issue)
      return issue
    const ranges: Range[] = []
    let code = ''
    let offset = 0
    let suggestion: Trace['suggestion']
    for (const statement of program.body) {
      if (statement.type === 'EmptyStatement')
        continue
      if (ranges.length >= limits.frames)
        return { error: 'capacity', message: '语句超过 5000 帧，请拆分运行' }
      const read = suggestedRead(statement)
      suggestion = read ?? suggestion
      const unbound = read && statement.type === 'ExpressionStatement'
      const names: string[] = []
      if (statement.type === 'VariableDeclaration') {
        for (const d of statement.declarations) {
          if (d.id.type === 'Identifier')
            names.push(d.id.name)
        }
      }
      if (
        (statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration')
        && statement.id
      ) {
        names.push(statement.id.name)
      }
      if (statement.type !== 'VariableDeclaration' && statement.type !== 'ExpressionStatement')
        scriptVars(statement, names)
      // 只登记新增绑定，后续读取闭包。避免重复拼接所有名字和提前读取暂时性死区。
      const readers = names.map(n => `[${JSON.stringify(n)},()=>${n}]`)
      const { start, end } = statement.loc!
      const insert = `;__protoLab.frame(${start.line},${end.line},${start.column + 1},${statement.start},${statement.end},[${readers.join(',')}]${unbound ? ',true' : ''});`
      ranges.push({
        line: start.line,
        start: { column: start.column + 1, offset: statement.start! },
        offset: statement.end!,
        end: end.line,
        column: end.column + 1,
        extra: insert.length,
      })
      code += source.slice(offset, statement.end!)
      offset = statement.end!
      // 分隔注释和指令同样保留
      code += insert
    }
    return {
      observerName: '__protoLab',
      suggestion,
      code: `${code + source.slice(offset)}\n;__protoLab.finish(${JSON.stringify(suggestion) ?? ''})`,
      ranges,
    }
  }
  catch (e) {
    const err = e as { loc?: { line: number, column: number }, message: string }
    return {
      error: 'syntax',
      message: `请检查语法与括号，仅支持同步 Script。${err.message.replace(/ \(\d+:\d+\)$/, '').slice(0, 160)}`,
      line: err.loc?.line,
      column: err.loc ? err.loc.column + 1 : undefined,
    }
  }
}

export function originalColumn(ranges: Range[], line: number, column: number) {
  let original = column
  for (const r of ranges) {
    if (r.end === line && original >= r.column + r.extra)
      original -= r.extra
  }
  return original
}
