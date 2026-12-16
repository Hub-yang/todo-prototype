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
          query: 'base',
          explain: 'base 自有 x，值为 1。先确认属性写在哪个对象上。',
        },
        {
          index: 1,
          line: 2,
          name: '连接',
          query: 'x',
          explain: 'Object.create(base) 让 obj 的内部原型指向 base。此时可以推演 obj.x。',
        },
        {
          index: 2,
          line: 3,
          name: '新增自有属性',
          query: 'y',
          explain: '赋值把 y 写在 obj 上，查找只需检查 obj 自身。',
        },
        {
          index: 3,
          line: 4,
          name: '空原型字典',
          query: 'dict',
          explain: 'dict 直接指向 null，读不到 Object.prototype 上的 toString。',
        },
        {
          index: 4,
          line: 5,
          linkStep: 6,
          name: '读取继承属性',
          query: 'x',
          results: ['inherited'],
          explain: 'obj 上没有 x，沿内部原型到 base 命中 1。',
        },
        {
          index: 5,
          line: 6,
          linkStep: 7,
          name: '读取自有属性',
          query: 'y',
          results: ['own'],
          explain: 'obj 自己就有 y，返回 2，无需沿原型链向上查找。',
        },
        {
          index: 6,
          line: 7,
          linkStep: 5,
          name: '查找到链尾',
          query: 'missing',
          results: ['missing'],
          explain: 'obj、base 和 Object.prototype 都没有 z。到 null 停止，返回 undefined。',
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
        {
          id: 'base',
          start: 'base',
          key: 'x',
          expected: '1',
        },
      ],
    },
  ],
} satisfies CaseDefinition
