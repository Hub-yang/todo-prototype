import type { CaseDefinition } from './catalog'

export default {
  id: '06',
  title: 'class 双链与 super',
  question: '静态方法和实例方法各走哪条链？',
  variants: [
    {
      id: 'base',
      label: '主线',
      source: `class A { static kind() { return "A" } read() { return this.n } }
class B extends A { plus() { return super.read() + 1 } }
const obj = new B()
obj.n = 7
const kind = B.kind()
const value = obj.plus()`,
      steps: [
        {
          index: 1,
          line: 2,
          name: '双链',
          query: 'kind',
          explain: 'B 的内部原型是 A，B.prototype 的内部原型是 A.prototype。静态方法和实例方法沿不同的链查找。',
        },
        {
          index: 3,
          line: 4,
          name: '接收者',
          query: 'n',
          explain: '实例 obj 自有 n，值是 7。稍后 read 通过 this.n 读取它。',
        },
        {
          index: 4,
          line: 5,
          name: '静态方法',
          query: 'kind',
          results: ['kind'],
          explain: 'B.kind 沿构造函数链命中 A，调用 B.kind() 返回字符串 A。',
        },
        {
          index: 5,
          line: 6,
          name: '实例方法与 super',
          query: 'plus',
          results: ['value'],
          explain: 'obj.plus 命中 B.prototype。方法内的 super.read 从 A.prototype 开始查找，调用时 this 仍是 obj。读到 7，加 1 返回 8。',
        },
      ],
      queries: [
        {
          id: 'kind',
          start: 'B',
          key: 'kind',
          expected: 'ƒ',
          result: 'kind',
        },
        {
          id: 'read',
          start: 'obj',
          key: 'read',
          expected: 'ƒ',
        },
        {
          id: 'plus',
          start: 'obj',
          key: 'plus',
          expected: 'ƒ',
          result: 'value',
        },
        {
          id: 'n',
          start: 'obj',
          key: 'n',
          expected: '7',
        },
      ],
    },
  ],
} satisfies CaseDefinition
