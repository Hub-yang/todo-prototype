import type { Query } from '../core/lookup'
import item01 from './01-object'
import item02 from './02-new'
import item03 from './03-accessor'
import cat from './04-replace'
import item05 from './05-inheritance'
import item06 from './06-class'
import item07 from './07-builtins'
import item08 from './08-dictionary'

export interface ExampleQuery extends Query {
  id: string
  label?: string
  expected?: string
  note?: string
}
export interface KeyStep {
  // 新增步骤可插在中间，外部链接始终使用原有编号。
  linkStep?: number
  query?: string
  results?: string[]
  index: number
  line: number
  name: string
  explain: string
}
export interface Variant {
  id: string
  label: string
  source: string
  steps: KeyStep[]
  queries: ExampleQuery[]
}
export interface CaseDefinition {
  id: string
  title: string
  question: string
  variants: Variant[]
}
export const definitions: CaseDefinition[] = [item01, item02, item03, cat, item05, item06, item07, item08]
