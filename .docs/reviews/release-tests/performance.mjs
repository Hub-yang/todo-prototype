import assert from 'node:assert/strict'
import { p, go, click, txt, test, init, run, finish } from './browser.mjs'
await init()
const p95 = (a) =>
  +a
    .slice()
    .sort((x, y) => x - y)
    [Math.ceil(a.length * 0.95) - 1].toFixed(2)
const measurement = (id, data, limit) => {
  const value = p95(data)
  console.log(id, data.length, value)
  assert.ok(value <= limit, id + ' ' + value + 'ms')
  return value
}
await go('/lab')
await run('const a={x:1};const v=a.x')
await test('worker', async () => {
  const worker = p.workers()[0]
  const [init, warm] = await p.evaluate(async (url) => {
    const warm = [],
      init = []
    for (let i = 0; i <= 30; i++) {
      const t = performance.now(),
        w = new Worker(url, { type: 'module' })
      try {
        for (let j = 0; j < 2; j++) {
          const s = performance.now()
          const r = await new Promise((resolve, reject) => {
            w.onmessage = (e) => resolve(e.data)
            w.onerror = () => reject(new Error('启动失败'))
            w.postMessage({ runId: j + 1, source: 'const a={x:5};const v=a.x' })
          })
          if (!r.value) throw Error(JSON.stringify(r))
          if (i) (j ? warm : init).push(performance.now() - (j ? s : t))
        }
      } finally {
        w.terminate()
      }
    }
    return [init, warm]
  }, worker.url())
  return [measurement('init', init, 1500), measurement('warm', warm, 100)]
})
const files = ['01-object', '04-replace', '06-class', '07-builtins']
for (const file of files)
  await test('perf-' + file, async () => {
    const def = (await import(process.cwd() + '/src/examples/' + file + '.ts')).default
    const [draw, ready] = await p.evaluate(async (code) => {
      const next = () => new Promise((r) => requestAnimationFrame(r)),
        el = (s) => document.querySelector(s),
        draw = [],
        ready = []
      for (let i = 0; i <= 30; i++) {
        const field = el('textarea')
        field.value = code + '\n// ' + i
        field.dispatchEvent(new Event('input', { bubbles: true }))
        await next()
        const t = performance.now()
        el('[data-run]').click()
        await next()
        while (el('[data-run]').textContent.includes('停止') && performance.now() - t < 5500) await next()
        await next()
        while (
          el('.vue-flow') &&
          getComputedStyle(el('.vue-flow')).opacity === '0' &&
          performance.now() - t < 1500
        )
          await next()
        if (
          !el('[data-edge]') ||
          !el('[data-node]') ||
          el('.notice,.diagnostic') ||
          getComputedStyle(el('.vue-flow')).opacity === '0'
        )
          throw Error(document.body.innerText.slice(0, 240))
        if (i) draw.push(performance.now() - t)
        el('[data-custom]').click()
        await next()
        el('.query-form button').click()
        await next()
        await next()
        if (el('dialog')) throw Error('dialog')
        if (i) ready.push(performance.now() - t)
      }
      return [draw, ready]
    }, def.variants[0].source)
    return [measurement(file + '-draw', draw, 500), measurement(file + '-ready', ready, 800)]
  })
for (const stable of [true, false])
  await test('frames-' + stable, async () => {
    const source =
      'let a={x:0};' + Array.from({ length: 4999 }, (_, i) => 'a.x=' + (stable ? 1 : i + 1) + ';').join('')
    const start = Date.now()
    await run(source)
    const duration = Date.now() - start
    console.log('frames', stable, duration, await txt('[data-progress]'))
    assert.match(await txt('[data-progress]'), /5000.*5000/)
    const tm = await p.evaluate(async (stable) => {
      const input = document.querySelector('input[type=range]'),
        times = []
      if (!input || +input.max !== 4999) throw Error('未生成5000帧')
      for (let i = 0; i < 90; i++) {
        const k = (i * 3001) % 5000,
          t = performance.now()
        input.value = String(k)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const s = document.querySelector('[data-result]').innerText
        if (!s.endsWith('· ' + (stable && k ? 1 : k))) throw Error([i, k, s])
        times.push(performance.now() - t)
      }
      return times
    }, stable)
    return { duration, p95: measurement('jump', tm, 100) }
  })
await test('stop', async () => {
  await p.fill('textarea', 'while(true){}')
  const tm = await p.evaluate(async () => {
    const a = [],
      b = document.querySelector('[data-run]'),
      frame = () => new Promise((r) => requestAnimationFrame(r))
    for (let i = 0; i < 30; i++) {
      b.click()
      await frame()
      await frame()
      if (!b.textContent.includes('停止')) throw Error('未启动')
      const t = performance.now()
      b.click()
      await frame()
      await frame()
      if (!b.textContent.includes('运行')) throw Error('未停止')
      a.push(performance.now() - t)
    }
    return a
  })
  return measurement('stop', tm, 100)
})
await test('switch', async () => {
  await go('/examples/01')
  const times = await p.evaluate(async () => {
    const a = [],
      el = (s) => document.querySelector(s),
      frame = () => new Promise((r) => requestAnimationFrame(r))
    for (const id of Array.from({ length: 31 }, () => ['04', '06', '07', '01']).flat()) {
      el('[data-do=choose]').click()
      await frame()
      const t = performance.now()
      el('[data-example="' + id + '"]').click()
      await frame()
      await frame()
      while (
        el('.vue-flow') &&
        getComputedStyle(el('.vue-flow')).opacity === '0' &&
        performance.now() - t < 1500
      )
        await frame()
      if (
        !el('[data-do=choose]').textContent.includes(id) ||
        !el('[data-edge]') ||
        getComputedStyle(el('.vue-flow')).opacity === '0'
      )
        throw Error('切换失败 ' + id)
      a.push(performance.now() - t)
    }
    return a.slice(4)
  })
  return [0, 1, 2, 3].map((i) =>
    measurement(
      'switch-' + i,
      times.filter((_, j) => j % 4 === i),
      200,
    ),
  )
})
await finish()
