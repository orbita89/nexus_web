import type { LayoutServerLoad } from './$types';

// Корневой layout данных с сервера не берёт. Баннеры раньше грузились здесь для каждой страницы —
// теперь только в разделах каталога ([kind=kind]/+page.server.ts, docs/banners.md). Файл можно
// удалить; пустой load ничего не запрашивает и не перезапускается при переходах.
export const load: LayoutServerLoad = () => ({});
