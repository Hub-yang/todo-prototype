import type { CaseDefinition } from './catalog'

export default {
  id: '01',
  title: '对象与链尾',
  question: 'obj.x 在哪里？',
  variants: [
    {
      id: 'base',
      label: '主线',
      source: `const base = { x: 1 }
const obj = Object.create(base)
obj.y = 2
const dict = Object.create(null)
const inherited = obj.x
const own = obj.y
const missing = obj.z`,
      steps: [
        {
          index: 0,
          line: 1,
          name: '起点',
          explain: 'base 自有 x，值为 1。',
        },
        {
          index: 1,
          line: 2,
          name: '连接',
          explain: 'Object.create 让 obj 直接指向 base。',
        },
        {
          index: 2,
          line: 3,
          name: '自有',
          explain: 'y 写在 obj 上，读取只需检查一次。',
        },
        {
          index: 3,
          line: 4,
          name: '链尾',
          explain: 'dict 的内部原型直接是 null。',
        },
        {
          index: 6,
          line: 7,
          name: '结论',
          explain:
            'x 在 base 命中。查 z 一直走到 null，返回 undefined。切换到字典检查它有没有 toString。',
        },
      ],
      queries: [
        {
          id: 'x',
          start: 'obj',
          key: 'x',
          expected: '1',
          result: 'inherited',
        },
        {
          id: 'y',
          start: 'obj',
          key: 'y',
          expected: '2',
          result: 'own',
        },
        {
          id: 'missing',
          start: 'obj',
          key: 'z',
          result: 'missing',
        },
        {
          id: 'dict',
          start: 'dict',
          key: 'toString',
        },
      ],
    },
  ],
} satisfies CaseDefinition
