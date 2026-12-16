import type { CaseDefinition } from './catalog'

export default {
  id: '02',
  title: 'new 与箭头函数',
  question: '实例为什么有 role？',
  variants: [
    {
      id: 'base',
      label: '普通构造',
      source: `function User(name) { this.name = name }
User.prototype.role = "reader"
const user = new User("Ada")
const arrow = () => user
const nameValue = user.name
const shared = user.role
const hasProto = Object.hasOwn(arrow, "prototype")`,
      steps: [
        {
          index: 0,
          line: 1,
          name: '构造函数',
          explain: 'User 自有 prototype，它的内部原型指向 Function.prototype。',
        },
        {
          index: 2,
          line: 3,
          name: '实例',
          explain: 'new 创建实例并以它为 this 调用 User，name 写在实例上。',
        },
        {
          index: 6,
          line: 7,
          name: '结论',
          explain: 'role 来自共享原型。箭头函数没有默认自有 prototype，也不能作为构造器。',
        },
      ],
      queries: [
        {
          id: 'role',
          start: 'user',
          key: 'role',
          expected: '"reader"',
          result: 'shared',
        },
        {
          id: 'name',
          start: 'user',
          key: 'name',
          expected: '"Ada"',
          result: 'nameValue',
        },
        {
          id: 'prototype',
          start: 'User',
          key: 'prototype',
        },
        {
          id: 'arrow',
          start: 'arrow',
          key: 'prototype',
        },
      ],
    },
    {
      id: 'error',
      label: '尝试 new 箭头',
      source: `const arrow = () => ({})
let reason
try { new arrow() } catch (e) { reason = e.name }`,
      steps: [
        {
          index: 0,
          line: 1,
          name: '箭头',
          explain: '箭头函数也是函数对象，可以查到 Function.prototype。',
        },
        {
          index: 2,
          line: 3,
          name: '结论',
          explain: '仅结果 · new arrow() 抛出 TypeError。能否构造取决于内部构造能力。',
        },
      ],
      queries: [
        {
          id: 'arrow',
          start: 'arrow',
          key: 'prototype',
          result: 'reason',
        },
      ],
    },
  ],
} satisfies CaseDefinition
