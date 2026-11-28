import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Подборки редакции переехали на /collections (главная раздела); старые ссылки — 301.
export const load: PageServerLoad = () => redirect(301, '/collections');
