import type { CaseDefinition } from './catalog'

export default {
  id: '05',
  title: '组合继承',
  question: '谁提供字段和方法？',
  variants: [
    {
      id: 'base',
      label: '接上原型',
      source: `function Base(n) { this.name = n }
Base.prototype.greet = function () { return this.name }
function Child(n) { Base.call(this, n) }
Child.prototype = Object.create(Base.prototype)
const kid = new Child("Ada")
Child.prototype.constructor = Child
kid.greet = () => "local"
delete kid.greet
const word = kid.greet()`,
      steps: [
        {
          index: 2,
          line: 3,
          name: '字段',
          explain: 'Base.call 把字段写到当前接收者。',
        },
        {
          index: 4,
          line: 5,
          name: '继承',
          explain: 'kid 经 Child.prototype 继承 Base.prototype 的 greet。',
        },
        {
          index: 5,
          line: 6,
          name: '修复',
          explain: '补写 constructor 只改普通属性，不改变内部原型。',
        },
        {
          index: 6,
          line: 7,
          name: '遮蔽',
          explain: '实例的 greet 优先命中。',
        },
        {
          index: 8,
          line: 9,
          name: '结论',
          explain: '删除自有方法后再次使用共享方法，this 仍然是 kid。',
        },
      ],
      queries: [
        {
          id: 'method',
          start: 'kid',
          key: 'greet',
          expected: 'ƒ',
          result: 'word',
        },
        {
          id: 'name',
          start: 'kid',
          key: 'name',
          expected: '"Ada"',
        },
        {
          id: 'ctor',
          start: 'kid',
          key: 'constructor',
          expected: 'ƒ',
        },
      ],
    },
    {
      id: 'call',
      label: '只用 call',
      source: `function Base(n) { this.name = n }
Base.prototype.greet = function () { return this.name }
function Child(n) { Base.call(this, n) }
const kid = new Child("Ada")
const shared = kid.greet`,
      steps: [
        {
          index: 2,
          line: 3,
          name: '字段',
          explain: 'Base.call 借用初始化逻辑。',
        },
        {
          index: 4,
          line: 5,
          name: '结论',
          explain: 'name 在实例上。原型链没有经过 Base.prototype，找不到 greet。',
        },
      ],
      queries: [
        {
          id: 'method',
          start: 'kid',
          key: 'greet',
          result: 'shared',
        },
        {
          id: 'name',
          start: 'kid',
          key: 'name',
          expected: '"Ada"',
        },
      ],
    },
  ],
} satisfies CaseDefinition
