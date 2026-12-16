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
          name: '声明',
          query: 'parent',
          explain: '此时只定义了 Child。Base.call 在创建实例时才执行，尚未写入 name。',
        },
        {
          index: 3,
          line: 4,
          linkStep: 6,
          name: '连接原型',
          query: 'childProto',
          explain: '新建的 Child.prototype 继承 Base.prototype。共享方法通过这条链提供。',
        },
        {
          index: 4,
          line: 5,
          linkStep: 2,
          name: '实例化',
          query: 'name',
          explain: 'new 调用 Child，Base.call 将 name 写在 kid 上。切换 kid.greet 可查看共享方法。',
        },
        {
          index: 5,
          line: 6,
          linkStep: 3,
          name: '补回 constructor',
          query: 'ctor',
          explain: '新增自有 constructor，指回 Child。此操作不改变 Child.prototype 的内部原型。',
        },
        {
          index: 6,
          line: 7,
          linkStep: 4,
          name: '新增遮蔽',
          query: 'method',
          explain: 'kid 自有的 greet 优先命中。此行只赋值，尚未调用它。',
        },
        {
          index: 7,
          line: 8,
          linkStep: 7,
          name: '删除遮蔽',
          query: 'method',
          explain: '删除 kid 自有的 greet，查找经 Child.prototype 回到 Base.prototype。',
        },
        {
          index: 8,
          line: 9,
          linkStep: 5,
          name: '结论',
          query: 'method',
          results: ['word'],
          explain: 'kid.greet 命中共享函数。以 kid 为接收者调用，this.name 为 Ada，word 得到 Ada。',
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
        {
          id: 'parent',
          start: 'Base',
          key: 'prototype',
          expected: '{…}',
        },
        {
          id: 'childProto',
          start: 'Child',
          key: 'prototype',
          expected: '{…}',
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
          name: '声明',
          query: 'parent',
          explain: 'Child 的函数体声明了借用 Base 初始化的逻辑，此时还没有实例。',
        },
        {
          index: 4,
          line: 5,
          name: '结论',
          query: 'method',
          results: ['shared'],
          explain: 'Base.call 写入了实例的 name，但没有连接 Base.prototype。读取 kid.greet 得到 undefined。',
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
        {
          id: 'parent',
          start: 'Base',
          key: 'prototype',
          expected: '{…}',
        },
      ],
    },
  ],
} satisfies CaseDefinition
