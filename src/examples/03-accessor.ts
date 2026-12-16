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
          query: 'x',
          results: ['reads'],
          explain: 'x 是 base 上的 getter。路径推演只读描述符，尚未调用 getter。',
        },
        {
          index: 3,
          line: 4,
          name: '初读',
          query: 'x',
          results: ['reads', 'first'],
          explain: 'obj.x 命中 base 的 getter，读取返回 7，reads 变为 1。',
        },
        {
          index: 5,
          line: 6,
          name: '新增遮蔽',
          query: 'x',
          results: ['reads', 'second'],
          explain: '新定义的自有 x 已命中，值是 undefined。查找在此停止，reads 仍为 1。',
        },
        {
          index: 6,
          line: 7,
          name: '删除遮蔽',
          query: 'x',
          results: ['reads'],
          explain: '删除自有 x 后，查找又能到达 base。此行没有读取 x，reads 仍为 1。',
        },
        {
          index: 7,
          line: 8,
          name: '再次读取',
          query: 'x',
          results: ['reads', 'third'],
          explain: '第三次读取调用 getter，得到 7，reads 增至 2。回放不会重复调用。',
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
