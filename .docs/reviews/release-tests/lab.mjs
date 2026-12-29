import assert from 'node:assert/strict'
import { p, go, txt, click, l, settle, init, test, finish, run, sleep } from './browser.mjs'
await init()
const lab = 'nav button:has-text("自由实验")',
  cases = 'nav button:has-text("八个案例")',
  save = '[aria-label=导出图片]'
const code = 'const base={x:1,y:3};\nconst obj=Object.create(base);\nconst v=obj.x;'
const result = async (q, v) => {
  assert.ok((await txt('[data-custom]')).includes(q), await txt('[data-custom]'))
  assert.ok((await txt('[data-result]')).includes(v), await txt('[data-result]'))
}
const record = async (expected) => assert.ok((await txt('.px-info')).includes(expected), await txt('.px-info'))
const draft = () => l('textarea').inputValue()
await click(lab)
await l('textarea').waitFor()
await test('blank', async () => {
  assert.equal(await draft(), '')
  await click('.empty-lab button')
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'TEXTAREA')
  assert.equal(await p.locator('[data-play],.queries,[data-do=search]').count(), 0)
  assert.ok(await l(save).isDisabled())
  assert.equal(await p.locator('[aria-label=分享当前步骤]').count(), 0)
})
await test('editor', async () => {
  await p.fill('textarea', code)
  await l('textarea').evaluate((t) => {
    t.setSelectionRange(2, 6)
    t.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, isComposing: true, bubbles: true }),
    )
  })
  await settle(180)
  assert.equal(await p.locator('[data-node]').count(), 0)
  assert.deepEqual(await l('textarea').evaluate((t) => [t.selectionStart, t.selectionEnd]), [2, 6])
  await l('textarea').press('Control+Enter')
  await l('[data-result]').waitFor()
  await result('obj.x', '1')
  const step = await txt('[data-progress]')
  await l('textarea').press('ArrowLeft')
  await l('textarea').press('Space')
  assert.equal(await txt('[data-progress]'), step)
  assert.ok(await l(save).isDisabled())
  await p.fill('textarea', code.replace('x:1', 'x:5'))
  await l('textarea').press('Meta+Enter')
  await l('[data-run]:text("运行")').waitFor()
  await settle(180)
  await result('obj.x', '5')
})
await test('draft', async () => {
  await p.fill('textarea', code)
  await click(cases)
  await l('[data-fork]').waitFor()
  await click('[data-fork]')
  await click('dialog button:has-text("保留草稿")')
  assert.ok(p.url().includes('examples'))
  await click(lab)
  assert.equal(await draft(), code)
  await click(cases)
  await click('[data-do=choose]')
  await click('[data-example="04"]')
  await click('[data-query=after]')
  await click('[data-fork]')
  await click('dialog button:has-text("替换并载入")')
  await result('after.voice', 'new')
  const original = await draft()
  await run(original.replace('"new"', '"mint"'))
  await result('after.voice', 'mint')
  await click(cases)
  assert.equal(await l('[data-query][aria-pressed=true]').getAttribute('data-query'), 'after')
  await click(lab)
  assert.ok((await draft()).includes('mint'))
  await click('.editbar button')
  await click('dialog button:has-text("保留草稿")')
  assert.ok((await draft()).includes('mint'))
  await click('.editbar button')
  await click('dialog button:has-text("替换并载入")')
  assert.equal(await draft(), original)
})
await go('/lab')
await test('syntax-old', async () => {
  await run(code)
  await result('obj.x', '1')
  await run('let x=1;\nconst bad=;', true)
  await result('obj.x', '1')
  assert.ok(await l(save).isDisabled())
  assert.match(await txt('.notice'), /旧图/)
  await click('.previous button')
  assert.equal(await txt('.previous pre'), code)
  await click('.diagnostic button')
  assert.ok(await l('textarea').evaluate((t) => document.activeElement === t && t.selectionStart >= 9))
  await run(code)
  assert.ok(await l(save).isEnabled())
  assert.equal(await p.locator('.notice,.previous,.diagnostic').count(), 0)
})
await test('rapid-aba', async () => {
  await run(code)
  await p.fill('textarea', 'while(true){}')
  await click('[data-run]', 40)
  await p.fill('textarea', code.replace('x:1', 'x:9'))
  await click('[data-run]', 10)
  await p.fill('textarea', code)
  await click('[data-run]', 20)
  await l('[data-run]:text("运行")').waitFor()
  await sleep(3600)
  await result('obj.x', '1')
  assert.equal(await draft(), code)
  assert.ok(await l(save).isEnabled())
})
await test('override', async () => {
  await run(code)
  await click('[data-custom]')
  await p.fill('dialog input', 'y')
  await click('.query-form button')
  await result('obj.y', '3')
  await run(code.replace('y:3', 'y:8'))
  await result('obj.y', '8')
  await run('const alt={k:11};const v=alt.k')
  await result('alt.k', '11')
})
const samples = [
  ['empty', '', /空程序/],
  ['primitives', 'const x=1;const v=x+1', /v = 2/],
  ['log', 'console.log(Object.getPrototypeOf({})===Object.prototype)', /true/],
  ['object', 'const a={x:7};const v=a.x', /v = 7/],
  ['array', 'const a=[2];const v=a[0]', /v = 2/],
  ['arrow', 'const f=()=>1;const v=f.prototype', /v = undefined/],
  ['new', 'function A(){};A.prototype.x=2;const a=new A();const v=a.x', /v = 2/],
  [
    'class',
    'class A { get x(){return this.y} };class B extends A {get x(){return super.x+1}};const b=new B();b.y=5;const v=b.x',
    /v = 6/,
  ],
  [
    'calls',
    'function f(n){return this.x+n};const a={x:1};const v=f.call(a,1)+f.apply(a,[2])+f.bind(a)(3)',
    /v = 9/,
  ],
  [
    'chain',
    'const a={};const b={x:8};Object.setPrototypeOf(a,b);const v=Object.getPrototypeOf(a)===b',
    /v = true/,
  ],
  ['delete', 'const a=Object.create({x:4});a.x=1;delete a.x;const v=a.x', /v = 4/],
  ['define', 'const a={};Object.defineProperty(a,"x",{value:3});const v=a.x', /v = 3/],
  ['computed', 'const key="y";const a={[key]:4};const v=a[key]', /v = 4/],
  [
    'in',
    'const a=Object.create({x:1});const v="x" in a&&a instanceof Object&&!Object.hasOwn(a,"x")',
    /v = true/,
  ],
  ['null-dict', 'const a=Object.create(null);const v=a.toString', /v = undefined/],
  ['loop', 'let v=0;try{for(let i=0;i<3;i++)if(i) v+=i;throw 1}catch(e){v+=e}', /v = 4/],
  [
    'alias',
    'function A(){};const old=A.prototype;const a=new A();A.prototype={};const v=Object.getPrototypeOf(a)===old&&!(a instanceof A)',
    /v = true/,
  ],
  ['getter', 'const a={get x(){return 7}};a.x', /结果未记录/],
  ['empty-key', 'const a={"":7};const v=a[""]', /v = 7/],
  ['only-set', 'const a={set x(v){}};const v=a.x', /v = undefined/],
  ['string', 'const a={x:"x".repeat(101)};const v=a.x', /长度 101/],
  ['unicode', 'const 对象={"用户":"薄荷"};const 结果=对象.用户', /薄荷/],
]
for (const [id, src, expected] of samples)
  await test(id, async () => {
    await run(src)
    assert.match(await txt('main'), expected)
    if (id === 'empty-key') await result('a[""]', '7')
    if (id === 'only-set') await result('a.x', 'undefined')
    if (id === 'null-dict') await result('a.toString', '未命中')
  })
await test('getter-replay', async () => {
  await run('let n=0;const base={get x(){return ++n}};const a=Object.create(base);const v=a.x')
  for (let i = 0; i < 3; i++) {
    await record('n = 1')
    await click('[data-prev]')
    await record('n = 0')
    await click('[data-next]')
    await record('v = 1')
  }
})
await test('symbol', async () => {
  await run('const k=Symbol("x"),j=Symbol("x");const a={[k]:1,[j]:2};const o=Object.create(a)')
  await click('[data-custom]')
  await p.selectOption('.query-form select', { label: 'o' })
  await click('.query-form button:has-text("Symbol(x)#2")')
  await result('o[Symbol(x)#2]', '2')
  await run('const o={x:4};const v=o.x')
  await result('o.x', '4')
})
for (const value of ['null', 'undefined', '4'])
  await test('rebind-' + value, async () => {
    await run('const base={x:5};let a=Object.create(base);a=' + value)
    await click('[data-prev]')
    await click('[data-custom]')
    await p.selectOption('.query-form select', { label: 'a' })
    await p.fill('.query-form input', 'x')
    await click('.query-form button')
    await click('[data-next]')
    assert.match(await txt('.status'), value === '4' ? /原始值/ : /TypeError/)
  })
await test('leave-prompt', async () => {
  await p.fill('textarea', code)
  await l('textarea').press('End')
  const seen = []
  p.on('dialog', (d) => seen.push(d.type()))
  await p.reload({ timeout: 3000 }).catch(() => {})
  await settle(160)
  assert.ok(seen.includes('beforeunload'))
  assert.equal(await draft(), code)
})
await finish()
