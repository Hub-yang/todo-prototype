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
          query: 'map',
          explain: 'items 自身没有 map，从 Array.prototype 继承此方法。',
        },
        {
          index: 2,
          line: 3,
          name: '构造器',
          query: 'op',
          explain: 'O 是 Object，F 是 Function。O.prototype 是 Object 的自有属性，紫线指向 Object.prototype。',
        },
        {
          index: 3,
          line: 4,
          name: '两条指向',
          query: 'fp',
          results: ['same'],
          explain: 'F 就是 Function。紫线表示 F.prototype，薄荷线表示 F 的内部原型。两者指向同一对象，橙线是 constructor 反向引用。',
        },
        {
          index: 5,
          line: 6,
          name: '函数也是对象',
          query: 'ctor',
          results: ['end', 'isObject'],
          explain: 'F.constructor 在 Function.prototype 命中。继续沿内部原型可达 Object.prototype，所以 F instanceof O 为 true。再上一层是 null。',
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
