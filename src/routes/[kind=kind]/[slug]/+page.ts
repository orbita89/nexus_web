import type { KindParts } from '#lib/components/card/kind-parts.ts';
import type { PageLoad } from './$types';

// Код частей картины (просмотрщик, разбор…) и книги («Читать», «Ещё у автора») — только им, и
// каждому свой файл: фильм и сериал не грузят ни одного, книга — без кода картины. Выполняется
// и при пререндере — HTML полный.
export const load: PageLoad = async ({ data }) => {
	const kind = data.entity.kind;
	const parts: KindParts | null =
		kind === 'painting'
			? await import('#lib/components/card/kind-parts.ts')
			: kind === 'book'
				? await import('#lib/components/card/book-parts.ts')
				: null;
	return { ...data, parts };
};
