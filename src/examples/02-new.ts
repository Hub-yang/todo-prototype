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
          query: 'prototype',
          explain: 'User 自有 prototype。它指向实例将共享的对象，区别于 User 自己的内部原型。',
        },
        {
          index: 2,
          line: 3,
          name: '实例',
          query: 'name',
          explain: 'new 创建实例并以它为 this 调用 User。name 写在 user 自身。',
        },
        {
          index: 4,
          line: 5,
          linkStep: 4,
          name: '读取字段',
          query: 'name',
          results: ['nameValue'],
          explain: 'user.name 直接命中自有属性，得到 Ada。',
        },
        {
          index: 5,
          line: 6,
          linkStep: 5,
          name: '共享属性',
          query: 'role',
          results: ['shared'],
          explain: 'user 没有自有 role，沿内部原型到 User.prototype 读到 reader。',
        },
        {
          index: 6,
          line: 7,
          linkStep: 3,
          name: '结论',
          query: 'arrow',
          results: ['hasProto'],
          explain: '箭头函数默认没有自有 prototype。这里读取 arrow.prototype 得到 undefined，不能据此判断一般函数能否构造。',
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
          query: 'arrow',
          explain: 'arrow 也是函数对象。它的内部原型是 Function.prototype，读取 arrow.prototype 却找不到该属性。',
        },
        {
          index: 2,
          line: 3,
          name: '结论',
          query: 'arrow',
          results: ['reason'],
          explain: '读取 arrow.prototype 得到 undefined。执行 new arrow() 则抛 TypeError，即使手动补上 prototype，箭头函数也没有构造能力。',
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
