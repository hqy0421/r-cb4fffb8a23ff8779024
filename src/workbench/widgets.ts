export function node<K extends keyof HTMLElementTagNameMap>(
  tag: K, text = '', style = '',
): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (style) item.className = style;
  return item;
}

export function labelled(label: string, control: HTMLElement): HTMLLabelElement {
  const item = node('label', '', 'stack');
  item.append(node('span', label), control);
  return item;
}

export function input(value: string, type = 'text'): HTMLInputElement {
  const item = node('input');
  item.type = type;
  item.value = value;
  return item;
}

export function choose(entries: Array<[string, string]>, selected?: string): HTMLSelectElement {
  const item = node('select');
  refill(item, entries, selected);
  return item;
}

export function refill(item: HTMLSelectElement, entries: Array<[string, string]>, selected = item.value): void {
  item.replaceChildren(...entries.map(([key, label]) => new Option(label, key)));
  if (entries.some(([key]) => key === selected)) item.value = selected;
}

export function button(caption: string, run: () => void): HTMLButtonElement {
  const item = node('button', caption);
  item.type = 'button';
  item.addEventListener('click', run);
  return item;
}

export function numeric(item: HTMLInputElement, label: string): number {
  const value = Number(item.value);
  if (!item.value.trim() || !Number.isFinite(value)) throw new Error(label + '须填写有效数值。');
  return value;
}

export function row(...items: HTMLElement[]): HTMLDivElement {
  const area = node('div', '', 'report-actions');
  area.append(...items);
  return area;
}

export function panel(title: string, ...items: HTMLElement[]): HTMLElement {
  const section = node('section', '', 'report-card');
  section.append(node('h3', title), ...items);
  return section;
}

export function table(columns: string[], records: Array<Array<string | number | HTMLElement>>): HTMLElement {
  const area = node('div', '', 'report-table');
  const view = node('table');
  const head = view.createTHead().insertRow();
  for (const value of columns) {
    const cell = node('th', value);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = view.createTBody();
  for (const record of records) {
    const entry = body.insertRow();
    for (const value of record) {
      const cell = entry.insertCell();
      if (value instanceof HTMLElement) cell.append(value);
      else cell.textContent = String(value);
    }
  }
  area.append(view);
  return area;
}

export function facts(entries: Array<[string, string | number]>): HTMLElement {
  const group = node('dl', '', 'report-facts');
  for (const [label, value] of entries) group.append(node('dt', label), node('dd', String(value)));
  return group;
}

export function download(name: string, text: string, type: string): void {
  const link = node('a');
  const url = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function message(caption = ''): HTMLParagraphElement {
  const item = node('p', caption, 'muted');
  item.setAttribute('role', 'status');
  return item;
}

export function guarded(message: HTMLElement, action: () => void | Promise<void>): () => Promise<void> {
  return async () => {
    message.textContent = '';
    try {
      await action();
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : String(error);
    }
  };
}

export const sideNames = { west: '西块', east: '东块' } as const;
export const sideChoices: Array<[string, string]> = Object.entries(sideNames);
