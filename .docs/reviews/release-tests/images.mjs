import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { p, out, init, test, finish } from './browser.mjs'
await init()
const tab = await p.context().newPage()
for (const group of ['flows', 'screens']) {
  const files =
    group === 'flows'
      ? ['home', 'old', 'example', 'lab'].flatMap((k) => ['dark', 'paper'].map((v) => k + '-' + v))
      : [1512, 1440, 1366, 1008, 736, 711, 710, 390, 320, 568].flatMap((w) =>
          [
            'basic',
            'shared',
            'map',
            'dense',
            'replace',
            'native',
            'replace-dialog',
            'empty',
            'editor',
            'success',
            'error',
          ].map((k) => w + '-' + k),
        )
  await test(group, async () => {
    const cols = group === 'flows' ? 4 : 11,
      width = group === 'flows' ? 250 : 132,
      height = group === 'flows' ? 185 : 140
    await tab.setViewportSize({ width: cols * width, height: Math.ceil(files.length / cols) * height })
    await tab.setContent(
      '<body style="margin:0;display:grid;grid-template-columns:repeat(' +
        cols +
        ',1fr);font:10px monospace;background:#888">' +
        files
          .map(
            (id) =>
              '<div>' +
              id +
              '<img style="display:block;object-fit:contain" width=' +
              width +
              ' height=' +
              (height - 16) +
              ' src="data:image/png;base64,' +
              readFileSync(out.replace(/-images$/, '-' + group) + '/' + id + '.png').toString('base64') +
              '"></div>',
          )
          .join('') +
        '</body>',
    )
    const areas = await tab.evaluate(async () =>
      Promise.all(
        [...document.images].map(async (img) => {
          await img.decode()
          return img.naturalWidth * img.naturalHeight
        }),
      ),
    )
    assert.ok(areas.every((n) => n > 10000))
    await tab.screenshot({ path: out + '/' + group + '.png' })
    return areas.length
  })
}
await tab.close()
await finish()
