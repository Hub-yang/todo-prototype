/** 仅在当前面板内滚动。scrollIntoView 还会带动外层页面或弹窗。 */
export function vFollowActive(panel: HTMLElement) {
  if (!panel.clientHeight || panel.scrollHeight === panel.clientHeight)
    return
  const row = panel.querySelector<HTMLElement>('[data-active=true], [aria-current=step]')
  if (!row)
    return
  const header = panel.querySelector<HTMLElement>('.file')?.offsetHeight ?? 0
  const top = row.offsetTop - panel.scrollTop
  if (top < header || top + row.offsetHeight > panel.clientHeight)
    panel.scrollTop = row.offsetTop - header
}
