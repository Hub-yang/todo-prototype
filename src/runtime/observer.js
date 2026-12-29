// 只在虚拟机内载入。以描述符观察属性，保留共享引用，拒绝调用 getter。
const __protoLab = (() => {
  const Map = globalThis.Map
  const WeakMap = globalThis.WeakMap
  const String = globalThis.String
  const RangeError = globalThis.RangeError
  // 禁用别名和计算属性取得的动态构造器，保留 Function 的原型身份。
  const denied = function Function() {
    throw new RangeError('DynamicCode')
  }
  // 替代函数仍需保持原生构造器可观察的长度和只读 prototype。
  Object.defineProperty(denied, 'length', { value: Function.length })
  Object.defineProperty(denied, 'prototype', { value: Function.prototype, writable: false })
  Object.defineProperty(denied.prototype, 'constructor', { value: denied })
  globalThis.Function = denied
  globalThis.Proxy = undefined
  Reflect.deleteProperty(globalThis, 'eval')
  const hasInstance = Symbol.hasInstance
  const objectProto = Object.prototype
  const arrayProto = Array.prototype
  const has = Object.hasOwn
  const same = Object.is
  const proto = Object.getPrototypeOf
  const own = Reflect.ownKeys
  const descriptor = Object.getOwnPropertyDescriptor
  // 私有集合只使用启动时的方法。脚本仍可自由修改它自己的 Map 和 WeakMap。
  const setProto = Object.setPrototypeOf
  const mapOps = Object.create(null, Object.getOwnPropertyDescriptors(Map.prototype))
  const weakOps = Object.create(null, Object.getOwnPropertyDescriptors(WeakMap.prototype))
  const makeMap = () => setProto(new Map(), mapOps)
  const makeWeakMap = () => setProto(new WeakMap(), weakOps)
  const append = Function.prototype.call.bind(arrayProto.push)
  // 观察器本身的迭代与格式化不能经过用户 getter。只比较描述符，不读取被替换的属性。
  function protoOfIterator(obj) {
    return Object.getPrototypeOf(obj[Symbol.iterator]())
  }
  const dependencies = [
    [arrayProto, ['join', 'includes', Symbol.iterator]],
    [protoOfIterator([]), ['next']],
    [protoOfIterator(new Map()), ['next']],
    [String.prototype, ['slice', 'startsWith', 'includes', 'trim']],
  ].flatMap(([owner, names]) => names.map(key => ({ owner, key, original: descriptor(owner, key) })))

  function checkObserver() {
    if (
      has(objectProto, 'toJSON')
      || has(arrayProto, 'toJSON')
      || proto(arrayProto) !== objectProto
      || arrayProto.length
    ) {
      throw new RangeError('UnsafeObserver')
    }
    for (let i = 0; i < dependencies.length; i++) {
      const { owner, key, original } = dependencies[i]
      const d = descriptor(owner, key)
      if (
        !d
        || has(d, 'value') !== has(original, 'value')
        || (has(d, 'value') ? d.value !== original.value : d.get !== original.get)
      ) {
        throw new RangeError('UnsafeObserver')
      }
    }
    const keys = own(objectProto)
    for (let i = 0; i < keys.length; i++) {
      if (typeof keys[i] === 'string' && +keys[i] >= 0)
        throw new RangeError('UnsafeObserver')
    }
  }
  const cache = makeWeakMap()
  // 内置方法数量远大于示例的用户属性。先逐项比对描述符，未改变时只重放其出边。
  function matches(obj, snapshot, ds, keys, pending) {
    if (!snapshot || snapshot.keys.length !== keys.length)
      return false
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i]
      if (key !== snapshot.keys[i])
        return false
      const a = snapshot.ds[key]
      const b = ds[key]
      if (a.enumerable !== b.enumerable || a.configurable !== b.configurable)
        return false
      const data = has(b, 'value')
      if (has(a, 'value') !== data)
        return false
      if (!data) {
        if (a.get !== b.get || a.set !== b.set)
          return false
        continue
      }
      if (a.writable !== b.writable || !same(a.value, b.value))
        return false
      // 固定出边每帧都会重放。其他内置方法一旦被用户绑定，需要重新生成引用。
      const fixed = key === 'constructor' || (key === 'prototype' && typeof obj === 'function')
      if (!fixed && typeof b.value === 'function' && pending.has(b.value))
        return false
    }
    return true
  }
  const roots = makeMap()
  const names = makeWeakMap()
  const ids = makeWeakMap()
  const keys = makeMap()
  const builtins = makeMap()
  const events = []
  const logs = []
  const descriptors = Object.getOwnPropertyDescriptors
  const encode = JSON.stringify
  for (const fn of [
    Object,
    Function,
    Array,
    Date,
    Number,
    String,
    Boolean,
    RegExp,
    Map,
    Set,
    Error,
    Symbol,
    BigInt,
  ]) {
    builtins.set(fn, fn.name)
    builtins.set(fn.prototype, `${fn.name}.prototype`)
  }
  let count = 0
  let budget = 0
  // 每个对象只比较上一次状态，未变化的节点和边集合共享同一份记录。
  const last = makeMap()
  const pool = []
  function intern(id, item) {
    const json = encode(item)
    if (last.get(id)?.json === json)
      return last.get(id).index
    budget += json.length
    const index = append(pool, item) - 1
    last.set(id, { json, index })
    return index
  }
  function repr(value) {
    if (typeof value === 'symbol') {
      if (!keys.has(value))
        keys.set(value, keys.size + 1)
      return `${String(value)}#${keys.get(value)}`
    }
    if (value !== null && ['object', 'function'].includes(typeof value))
      return typeof value === 'function' ? 'ƒ' : '{…}'
    return typeof value === 'string'
      ? value.length > 80 ? `${encode(value.slice(0, 80))}…（长度 ${value.length}）` : encode(value)
      : String(value) + (typeof value === 'bigint' ? 'n' : '')
  }
  function log(...args) {
    checkObserver()
    if (logs.length >= 200)
      throw new RangeError('LogLimit')
    const entry = []
    for (const arg of args) append(entry, repr(arg))
    budget += encode(entry).length
    append(logs, entry)
  }
  function frame(line, end, column, startOffset, endOffset, additions, unboundRead) {
    checkObserver()
    for (const [name, read] of additions) roots.set(name, read)
    const bindings = []
    if (events.length >= 5000)
      throw new RangeError('EventLimit')
    const pending = makeMap()
    const nodes = []
    const edges = []
    function visit(v, label) {
      if (v === null)
        return 'null'
      if (!['object', 'function'].includes(typeof v))
        return
      if (!ids.has(v)) {
        if (++count > 500)
          throw new RangeError('ObjectLimit')
        ids.set(v, `n${count}`)
      }
      if (!pending.has(v))
        pending.set(v, [])
      if (label)
        append(pending.get(v), label)
      return ids.get(v)
    }
    for (const [name, read] of roots) {
      const value = read()
      append(bindings, {
        name,
        value: repr(value),
        refTo: value === null ? undefined : visit(value, name),
      })
    }
    for (const [obj, aliases] of pending) {
      const id = ids.get(obj)
      const builtin = builtins.get(obj)
      const old = names.get(obj)
      const label = builtin || aliases.join(' = ') || (old ? `旧 ${old}` : id)
      if (!old && aliases.length)
        names.set(obj, label)
      const kind
        = typeof obj === 'function' ? 'function' : label.includes('.prototype') ? 'prototype' : 'plain'
      const props = []
      const connect = (target, kind) =>
        append(edges, { source: id, target, kind, id: `${id}-${kind}-${target}` })
      const parent = visit(proto(obj))
      connect(parent, 'proto')
      const ds = descriptors(obj)
      const allKeys = own(ds)
      const prior = cache.get(obj)
      if (builtin && matches(obj, prior, ds, allKeys, pending)) {
        for (const [value, kind] of prior.links) {
          const target = visit(value)
          if (kind)
            connect(target, kind)
        }
        append(nodes, prior.index)
        continue
      }
      const links = []
      let reusable = !!builtin
      for (const k of allKeys) {
        const d = ds[k]
        const key = k === hasInstance
          ? '@symbol:Symbol.hasInstance'
          : typeof k === 'symbol'
            ? `@symbol:${repr(k)}`
            : k === '' ? '@empty' : k.startsWith('@') ? `@string:${k}` : k
        const data = has(d, 'value')
        const v = data ? d.value : undefined
        const row = {
          refTo: undefined,
          key,
          kind: data ? 'data' : 'accessor',
          value: data
            ? repr(v)
            : [has(d, 'get') && d.get ? 'get' : '', has(d, 'set') && d.set ? 'set' : ''].join(' ').trim() || '无 getter',
          enumerable: d.enumerable,
          writable: data ? d.writable : undefined,
        }
        if (data && v != null) {
          if (key === 'prototype' && typeof obj === 'function') {
            row.refTo = visit(v, `${label}.prototype`)
            if (row.refTo)
              connect(row.refTo, 'prototype')
          }
          else if (key === 'constructor' && typeof v === 'function') {
            row.refTo = visit(v)
            connect(row.refTo, 'constructor')
          }
          else if (typeof v === 'object' || (typeof v === 'function' && (!builtin || pending.has(v)))) {
            row.refTo = visit(v)
          }
        }
        if (builtin && row.refTo) {
          const relation
            = key === 'prototype' && typeof obj === 'function'
              ? 'prototype'
              : key === 'constructor' && typeof v === 'function'
                ? 'constructor'
                : undefined
          if (!relation)
            reusable = false
          append(links, [v, relation])
        }
        append(props, row)
      }
      const index = intern(id, { id, label, kind, props, meta: { builtin: !!builtin } })
      append(nodes, index)
      if (reusable)
        cache.set(obj, { index, ds, keys: allKeys, links })
      else if (prior)
        cache.delete(obj)
    }
    if (nodes.length)
      append(nodes, intern('null', { id: 'null', label: 'null', kind: 'null', props: [] }))
    const entry = {
      line,
      end,
      column,
      startOffset,
      endOffset,
      unboundRead,
      bindings,
      nodes,
      edges: intern('edges', edges),
      logCount: logs.length,
    }
    budget += encode(entry).length
    if (budget > 1800000)
      throw new RangeError('TraceLimit')
    append(events, entry)
  }
  return { frame, log, finish: suggestion => encode({ version: 1, pool, events, logs, suggestion }) }
})()
globalThis.console = Object.freeze({ log: __protoLab.log })
