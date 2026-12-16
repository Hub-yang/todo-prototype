import type { CaseDefinition } from './catalog'

export default {
  id: '08',
  title: '判定与空原型字典',
  question: '有属性就等于自有吗？',
  variants: [
    {
      id: 'base',
      label: '主线',
      source: `const base = { x: 1 }
const obj = Object.create(base)
const dict = Object.create(null)
const own = Object.hasOwn(obj, "x")
const exists = "x" in obj
const ordinary = obj instanceof Object
const bare = dict instanceof Object
const rule = { [Symbol.hasInstance]() { return false } }
const custom = obj instanceof rule`,
      steps: [
        {
          index: 2,
          line: 3,
          name: '字典',
          query: 'dict',
          explain: 'dict 的内部原型是 null，所以查找 toString 时不会经过 Object.prototype。',
        },
        {
          index: 4,
          line: 5,
          name: '自有与存在',
          query: 'own',
          results: ['own', 'exists'],
          explain: 'Object.hasOwn(obj, "x") 只查 obj 自身，结果为 false。"x" in obj 还检查原型，在 base 找到 x，结果为 true。',
        },
        {
          index: 6,
          line: 7,
          name: '普通判定',
          query: 'obj',
          results: ['ordinary', 'bare'],
          explain: '图中查 toString 可看到 Object.prototype。obj 的链包含它，dict 的链不包含它，因此两次 instanceof Object 分别为 true 和 false。',
        },
        {
          index: 8,
          line: 9,
          name: '自定义判定',
          query: 'rule',
          results: ['custom'],
          explain: 'rule 自有 Symbol.hasInstance。obj instanceof rule 调用这个方法得到 false，图中只推演方法的位置。',
        },
      ],
      queries: [
        {
          id: 'own',
          start: 'obj',
          key: 'x',
          expected: '1',
        },
        {
          id: 'dict',
          start: 'dict',
          key: 'toString',
        },
        {
          id: 'obj',
          start: 'obj',
          key: 'toString',
          expected: 'ƒ',
        },
        {
          id: 'rule',
          label: 'Symbol.hasInstance',
          start: 'rule',
          key: '@symbol:Symbol.hasInstance',
          expected: 'ƒ',
        },
      ],
    },
  ],
} satisfies CaseDefinition
