import type { CaseDefinition } from './catalog'

export default {
  id: '04',
  title: '替换 prototype',
  question: '旧实例会跟着变吗？',
  variants: [
    {
      id: 'base',
      label: '主线',
      source: `function Cat() {}
Cat.prototype.voice = "old"
const before = new Cat()
Cat.prototype = { voice: "new" }
const after = new Cat()
const oldVoice = before.voice
const newVoice = after.voice
const oldMatch = before instanceof Cat
const newMatch = after instanceof Cat`,
      steps: [
        {
          index: 1,
          line: 2,
          name: '原型',
          query: 'prototype',
          explain: 'Cat.prototype 指向最初的原型对象，voice 写在该对象上。',
        },
        {
          index: 2,
          line: 3,
          name: '旧实例',
          query: 'before',
          explain: 'before 的内部原型指向此刻的 Cat.prototype，能读到 old。',
        },
        {
          index: 3,
          line: 4,
          name: '替换引用',
          query: 'before',
          explain: 'Cat.prototype 已指向新对象，before 仍引用旧原型。新对象没有自有 constructor。',
        },
        {
          index: 4,
          line: 5,
          name: '新实例',
          query: 'after',
          explain: 'after 连接新原型，读到 new。切换 before.voice 可对照旧原型的 old。',
        },
        {
          index: 8,
          line: 9,
          name: '结论',
          query: 'before',
          results: ['oldVoice', 'newVoice', 'oldMatch', 'newMatch'],
          explain: 'before 读到 old，after 读到 new。只有 after 的链包含当前 Cat.prototype，所以 instanceof Cat 依次为 false、true。',
        },
      ],
      queries: [
        {
          id: 'before',
          start: 'before',
          key: 'voice',
          expected: '"old"',
          result: 'oldVoice',
        },
        {
          id: 'after',
          start: 'after',
          key: 'voice',
          expected: '"new"',
          result: 'newVoice',
        },
        {
          id: 'ctor',
          start: 'after',
          key: 'constructor',
          expected: 'ƒ',
        },
        {
          id: 'prototype',
          start: 'Cat',
          key: 'prototype',
          expected: '{…}',
        },
      ],
    },
  ],
} satisfies CaseDefinition
