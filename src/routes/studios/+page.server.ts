import { publicApi } from '#lib/api/client.ts';
import { orError } from '#lib/catalog/load.ts';
import { listStudios } from '#lib/catalog/studios.ts';
import type { PageServerLoad } from './$types';

// /studios — самые крупные студии (до 50). Поиск по названию и раздел страница грузит в браузере:
// адрес на сервере не читаем, чтобы первый экран был одинаковым для всех.
export const load: PageServerLoad = async ({ fetch, url }) => ({
	list: await orError(listStudios(publicApi(fetch, url)))
});
