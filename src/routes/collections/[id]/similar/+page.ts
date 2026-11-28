import { loadCollection } from '#lib/social/collectionLoad.ts';
import type { PageLoad } from './$types';

// Похожие подборки: связи админа, затем ранжированные особые. У подборки редакции данные уже
// загружены сервером (+page.server.ts, статика), у пользовательской — здесь.
export const load: PageLoad = async (event) =>
	!event.data.live
		? { collection: event.data.collection, others: event.data.others }
		: loadCollection(event, { suffix: '/similar' });
