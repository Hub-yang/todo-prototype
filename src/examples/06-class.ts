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
          explain: 'B 的内部原型是 A，B.prototype 的内部原型是 A.prototype。',
        },
        {
          index: 3,
          line: 4,
          name: '接收者',
          explain: '实例 obj 自有 n，值是 7。',
        },
        {
          index: 4,
          line: 5,
          name: '静态',
          explain: 'B.kind 经构造函数链命中 A。',
        },
        {
          index: 5,
          line: 6,
          name: '结论',
          explain: '仅结果 · super.read 从 A.prototype 取方法，以 obj 为 this，读到 7。plus 最终返回 8。',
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
      ],
    },
  ],
} satisfies CaseDefinition
