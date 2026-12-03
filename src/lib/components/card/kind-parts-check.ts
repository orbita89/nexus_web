/** Нужны ли виду части картины и книги (kind-parts.ts). Отдельно — чтобы не тянуть их статически. */
export const needsKindParts = (kind: string) => kind === 'painting' || kind === 'book';
