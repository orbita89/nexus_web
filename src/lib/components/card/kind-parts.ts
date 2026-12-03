/**
 * Части карточки, нужные только картинам: просмотрщик холста, листание, разбор, детали полотна,
 * «Ещё у автора». Отдельным файлом, который загрузчик страницы ([slug]/+page.ts) подключает только
 * для картины; книге — свой, поменьше (book-parts.ts), фильм и сериал не грузят ни один.
 * Загрузчик работает и на сервере — в статическом HTML всё на месте.
 */
export { default as ArtNav } from './ArtNav.svelte';
export { default as ArtViewer } from '#lib/components/catalog/ArtViewer.svelte';
export { default as Analysis } from './Analysis.svelte';
export { default as FragmentStrip } from './FragmentStrip.svelte';
export { default as ArtistWorks } from './ArtistWorks.svelte';

/** Части вида: у картины — все из этого файла, у книги — из book-parts.ts. */
export type KindParts = Partial<typeof import('./kind-parts.ts')> &
	Partial<typeof import('./book-parts.ts')>;
