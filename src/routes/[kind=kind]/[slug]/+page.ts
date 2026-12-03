import { needsKindParts } from '#lib/components/card/kind-parts-check.ts';
import type { PageLoad } from './$types';

// Код частей картины и книги (просмотрщик, разбор, «Читать»…) — только для них: у фильма и
// сериала этот файл не загружается (kind-parts.ts). Выполняется и при пререндере — HTML полный.
export const load: PageLoad = async ({ data }) => ({
	...data,
	parts: needsKindParts(data.entity.kind)
		? await import('#lib/components/card/kind-parts.ts')
		: null
});
