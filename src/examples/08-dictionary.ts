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
          explain: 'dict 直接指向 null，没有 Object.prototype。',
        },
        {
          index: 4,
          line: 5,
          name: '存在',
          explain: 'hasOwn 只看自有属性得到 false。in 还能找到继承的 x，得到 true。',
        },
        {
          index: 6,
          line: 7,
          name: '普通判定',
          explain: 'obj 的链经过 Object.prototype，dict 的链没有经过它。结果依次是 true 和 false。',
        },
        {
          index: 8,
          line: 9,
          name: '结论',
          explain: '仅结果 · 自定义 Symbol.hasInstance 返回 false，不能用普通的原型身份比较来解释。',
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
      ],
    },
  ],
} satisfies CaseDefinition
