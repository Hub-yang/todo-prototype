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
          explain: 'Cat.prototype 指向最初的对象，voice 是它的自有属性。',
        },
        {
          index: 2,
          line: 3,
          name: '旧实例',
          explain: 'new 把 before 的内部原型设为此刻的 Cat.prototype。',
        },
        {
          index: 3,
          line: 4,
          name: '替换',
          explain: '只改变 Cat 的 prototype 引用。旧对象仍由 before 持有，新对象没有自有 constructor。',
        },
        {
          index: 4,
          line: 5,
          name: '新实例',
          explain: 'after 连到新原型，沿两条薄荷线对照。',
        },
        {
          index: 8,
          line: 9,
          name: '结论',
          explain:
            'before 仍读到 old，after 读到 new。instanceof 比较的是当前 Cat.prototype，所以依次为 false 和 true。',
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
      ],
    },
  ],
} satisfies CaseDefinition
