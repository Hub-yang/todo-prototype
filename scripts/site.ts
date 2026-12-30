// 这里只接收独立站点的源地址。先限定原始输入，URL 会把 /dir/.. 折叠成根路径。
export function siteOrigin(value: string): string {
  const invalid = new Error('VITE_SITE_ORIGIN 必须是正式 HTTPS 根地址，不含路径、凭据、查询或片段')
  if (!/^https:\/\/[\w.-]+(?::\d+)?\/?$/i.test(value) || !URL.canParse(value))
    throw invalid

  const url = new URL(value)
  const host = url.hostname
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)
    || /(?:^|\.)(?:localhost|test|local|invalid|example|example\.(?:com|org|net))$/.test(host)
    || url.port === '0') {
    throw invalid
  }
  return url.origin
}
