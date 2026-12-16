import type { CaseDefinition } from './catalog'

export default {
  id: '03',
  title: '访问器与遮蔽',
  question: '为什么返回 undefined？',
  variants: [
    {
      id: 'base',
      label: '主线',
      source: `let reads = 0
const base = { get x() { reads++; return 7 } }
const obj = Object.create(base)
const first = obj.x
Object.defineProperty(obj, "x", { value: undefined, configurable: true })
const second = obj.x
delete obj.x
const third = obj.x`,
      steps: [
        {
          index: 2,
          line: 3,
          name: '继承',
          explain: 'x 是访问器。查询路径不会触发 getter。',
        },
        {
          index: 3,
          line: 4,
          name: '初读',
          explain: 'first 为 7，reads 变为 1。',
        },
        {
          index: 5,
          line: 6,
          name: '遮蔽',
          explain: '自有 x 的值是 undefined，依旧算命中。second 为 undefined，reads 仍为 1。',
        },
        {
          index: 6,
          line: 7,
          name: '删除',
          explain: '删除自有 x 后，又能查到原型上的 getter。',
        },
        {
          index: 7,
          line: 8,
          name: '结论',
          explain: 'third 为 7，reads 增至 2。回放只读取历史记录。',
        },
      ],
      queries: [
        {
          id: 'x',
          start: 'obj',
          key: 'x',
          expected: 'get',
        },
        {
          id: 'base',
          start: 'base',
          key: 'x',
          expected: 'get',
        },
      ],
    },
  ],
} satisfies CaseDefinition
