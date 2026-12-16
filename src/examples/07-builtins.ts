import type { CaseDefinition } from './catalog'

export default {
  id: '07',
  title: '内置对象全景',
  question: 'Function 为什么也是对象？',
  variants: [
    {
      id: 'base',
      label: '主线',
      source: `const items = []
const O = Object
const F = Function
const same = Object.getPrototypeOf(F) === F.prototype
const end = Object.getPrototypeOf(O.prototype)
const isObject = F instanceof O`,
      steps: [
        {
          index: 0,
          line: 1,
          name: '数组',
          explain: 'items 从 Array.prototype 继承 map。',
        },
        {
          index: 2,
          line: 3,
          name: '构造器',
          explain: 'Object 与 Function 都是函数对象。紫色指向各自的 prototype。',
        },
        {
          index: 3,
          line: 4,
          name: '重合',
          explain: 'Function 的内部原型与它的 prototype 属性指向同一对象，含义不同。',
        },
        {
          index: 5,
          line: 6,
          name: '结论',
          explain:
            'Function.prototype 继承 Object.prototype，后者指向 null。橙色反向引用表示自有 constructor。',
        },
      ],
      queries: [
        {
          id: 'map',
          start: 'items',
          key: 'map',
          expected: 'ƒ',
        },
        {
          id: 'fp',
          start: 'F',
          key: 'prototype',
        },
        {
          id: 'ctor',
          start: 'F',
          key: 'constructor',
          expected: 'ƒ',
        },
        {
          id: 'op',
          start: 'O',
          key: 'prototype',
        },
        {
          id: 'tail',
          start: 'O',
          key: 'missing',
        },
      ],
    },
  ],
} satisfies CaseDefinition
