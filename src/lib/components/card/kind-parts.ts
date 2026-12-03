/**
 * Части карточки, нужные только картинам и книгам: просмотрщик холста, листание, разбор, детали
 * полотна, «Ещё у автора», «Читать». Отдельным файлом, который загрузчик страницы
 * ([slug]/+page.ts) подключает только для этих видов: фильм и сериал их код не грузят вовсе.
 * Загрузчик работает и на сервере — в статическом HTML картины и книги всё на месте.
 */
export { default as ArtNav } from './ArtNav.svelte';
export { default as ArtViewer } from '#lib/components/catalog/ArtViewer.svelte';
export { default as Analysis } from './Analysis.svelte';
export { default as FragmentStrip } from './FragmentStrip.svelte';
export { default as ArtistWorks } from './ArtistWorks.svelte';
export { default as ReadButton } from './ReadButton.svelte';

export type KindParts = typeof import('./kind-parts.ts');
