import type { ExampleSelection } from './useExample'
import { parseExample } from './useExample'

export function buildExampleLink(s: ExampleSelection, base: string) {
  const url = new URL(base)
  url.search = ''
  const { id, variant, step, q } = parseExample(s.id, {
    variant: s.variant,
    step: String(s.step),
    q: s.q,
  })
  url.hash = `/examples/${id}?${new URLSearchParams({ variant, step: String(step), q })}`
  return url.href
}
