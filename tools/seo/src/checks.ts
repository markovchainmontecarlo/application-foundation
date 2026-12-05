// Meta robots applies globally; Googlebot may additionally restrict public indexing.
// Agent-scoped X-Robots-Tag values must not masquerade as global exclusion.
export function indexingDirectives(document: Document, header: string) {
  const hasNoindex = (value: string) =>
    value
      .toLowerCase()
      .split(/[\s,]+/)
      .some((token) => ['noindex', 'none'].includes(token));
  let global = false;
  let google = false;
  for (const meta of document.querySelectorAll('meta[name]')) {
    const name = meta.getAttribute('name')?.toLowerCase();
    if (name === 'robots')
      global ||= hasNoindex(meta.getAttribute('content') ?? '');
    if (name === 'googlebot')
      google ||= hasNoindex(meta.getAttribute('content') ?? '');
  }
  let agent = '*';
  for (let directive of header.toLowerCase().split(',')) {
    const scoped = directive.trim().match(/^([a-z][a-z0-9_-]*):\s*(.*)$/);
    if (
      scoped &&
      ![
        'max-snippet',
        'max-image-preview',
        'max-video-preview',
        'unavailable_after',
      ].includes(scoped[1])
    ) {
      agent = scoped[1];
      directive = scoped[2];
    }
    if (hasNoindex(directive)) {
      if (agent === '*') global = true;
      if (agent === 'googlebot') google = true;
    }
  }
  return { global, google: global || google };
}

export function primaryText(document: Document, selector: string): string {
  const source = document.querySelector(selector);
  if (!source || source.closest('[hidden],[aria-hidden="true"]')) return '';
  const content = source.cloneNode(true) as Element;
  content
    .querySelectorAll('script,style,template,[hidden],[aria-hidden="true"]')
    .forEach((el) => el.remove());
  return content.textContent?.trim() ?? '';
}
