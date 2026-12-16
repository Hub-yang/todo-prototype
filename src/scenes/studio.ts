import type { GraphState, PropRow, ProtoNode } from '~/core'
import { resolveLookup } from '~/core'
import { BUILTINS } from './d2-builtins'

export const modes = [
  { id: 'basic', title: '基础查找', initial: 2 },
  { id: 'shared', title: '多实例继承', initial: 0 },
  { id: 'map', title: '内置全景', initial: 1 },
] as const

export type Mode = typeof modes[number]['id']

function prop(key: string, value = 'ƒ'): PropRow {
  return { key, value, kind: 'data' }
}

function graphFor(mode: Mode, own: boolean): GraphState {
  const nodes: ProtoNode[] = []
  const edges: GraphState['edges'] = []
  function add(id: string, kind: ProtoNode['kind'], props: PropRow[] = []) {
    nodes.push({ id, label: id, kind, props })
  }
  function connect(source: string, target: string, kind: 'proto' | 'prototype' | 'constructor' = 'proto') {
    const key = kind === 'proto' ? '[[Prototype]]' : kind
    nodes.find(n => n.id === source)!.props.push({
      key,
      value: target,
      kind: kind === 'proto' ? 'internal' : 'data',
      refTo: target,
    })
    edges.push({ id: `${source}:${kind}`, source, target, kind, sourceHandle: key })
  }
  const base = 'Object.prototype'
  const person = 'Person.prototype'
  if (mode === 'map') {
    add('arr', 'instance', [prop('length', '3')])
    connect('arr', 'Array.prototype')
    for (const { name, methods } of BUILTINS) {
      const proto = `${name}.prototype`
      add(name, 'function')
      add(proto, 'prototype', [prop(methods[0])])
      connect(name, proto, 'prototype')
      connect(proto, name, 'constructor')
      connect(proto, base)
    }
  }
  else {
    const props = mode === 'basic' ? [prop('name', '\'Ada\'')] : []
    if (own)
      props.push(prop('say'))
    add('p1', 'instance', props)
    connect('p1', person)
    if (mode === 'shared') {
      add('p2', 'instance')
      connect('p2', person)
    }
    add(person, 'prototype', [prop('say')])
    connect(person, base)
  }
  add(base, 'prototype', mode === 'map' ? [prop('hasOwnProperty'), prop('toString')] : [prop('toString')])
  add('null', 'null')
  connect(base, 'null')
  return { nodes, edges }
}

export function createDemo(mode: Mode, own: boolean) {
  const graph = graphFor(mode, own)
  const shared = mode === 'shared'
  const map = mode === 'map'
  const code = map
    ? ['const arr = [1, 2, 3]', 'const ap = Array.prototype']
    : ['function Person() {}', 'Person.prototype.say =', '  () => \'Hi\'', 'const p1 = new Person()', shared ? 'const p2 = new Person()' : 'p1.name = \'Ada\'']
  if (own && !map)
    code.push('p1.say = () => \'Mine\'')

  function example(text: string, title: string, detail: string) {
    const [source, key] = text.replace('()', '').split('.')
    const start = source === 'ap' ? 'Array.prototype' : source
    // 显式读取函数和原型的引用时，箭头指向属性值，不能当成一次继承查找。
    const ref = graph.edges.find(e => e.source === start && e.kind === key && e.kind !== 'proto')
    const result = resolveLookup(graph, start, key)
    const nodes = ref ? [start, ref.target] : result.nodePath
    const edges = ref ? [ref.id] : result.edgePath
    return { text, title, detail, key, start, nodes, edges, direct: !!ref, hit: ref ? null : result.hitNodeId }
  }
  const fly = () => example(map ? 'arr.fly' : 'p1.fly', '到达 null，查找结束', '整条原型链上都没有 fly，读取结果为 undefined。')
  function examples() {
    if (map) {
      return [
        example('arr.map', '在 Array.prototype 命中 map', '数组实例通过原型访问共享方法。'),
        example('arr.hasOwnProperty', '在 Object.prototype 命中', 'arr 和 Array.prototype 都没有自有的 hasOwnProperty。'),
        fly(),
        example('Array.prototype', '从 Array 读取 prototype', '紫线表示函数的自有属性，指向 Array.prototype。'),
        example('ap.constructor', '从原型回到 Array', '橙线表示原型的 constructor 属性，指向构造函数。'),
      ]
    }
    const say = own
      ? example('p1.say()', '自身的 say 屏蔽了原型方法', '调用返回 \'Mine\'，无需继续向上查找。')
      : example('p1.say()', '在 Person.prototype 命中 say', '找到方法后停止查找，调用返回 \'Hi\'。')
    return [
      shared ? say : example('p1.name', '在 p1 自身命中 name', '直接读取到 \'Ada\'，无需访问原型。'),
      shared ? example('p2.say()', 'p2 在共享原型上找到 say', own ? 'p1 的自有方法不影响 p2，调用仍返回 \'Hi\'。' : 'p2 与 p1 使用同一个方法，调用返回 \'Hi\'。') : say,
      example('p1.toString()', '在 Object.prototype 命中 toString', '查找在这里停止，调用得到 \'[object Object]\'。'),
      fly(),
    ]
  }
  return { code, graph, examples: examples() }
}
