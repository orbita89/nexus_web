<script lang="ts">
	import { unwrap } from '#lib/api/errors.ts';
	import type { SchemaEntitySummary } from '#lib/api/generated/catalog.ts';
	import { browserApi, liveQuery } from '#lib/social/card-live.svelte.ts';
	import { Near } from '#lib/utils/near.svelte.ts';
	import PosterStrip from '#lib/components/catalog/PosterStrip.svelte';

	// Другие работы того же автора вместо (картины) или рядом с (книги) общими рекомендациями:
	// - картина: «Другие работы художника» — с холста уходят в соседний зал того же автора;
	// - книга: «Ещё книги автора» — только книги (kind=book), без экранизаций и прочего.
	//
	// Только в браузере, как и рекомендации: страница карточки остаётся статикой.
	let {
		slug,
		artist,
		role = 'artist',
		kind,
		works
	}: {
		/** Текущая работа: её саму в ленте не показываем. */
		slug: string;
		/** Автор (художник, писатель): по нему ищем остальные работы. */
		artist: { slug: string; name: string };
		/** Роль автора в работе: у картины `artist`, у книги `author`. */
		role?: 'artist' | 'author';
		/** Сузить выдачу до типа (у книги — `book`); без него — все работы автора. */
		kind?: 'book';
		/** Готовый список из статики страницы (+page.server.ts): тогда своего запроса нет. */
		works?: SchemaEntitySummary[];
	} = $props();

	const isBook = $derived(role === 'author');
	const heading = $derived(isBook ? 'Ещё книги автора' : `Другие работы художника: ${artist.name}`);
	const linkLabel = $derived(isBook ? 'Все книги автора →' : 'Все работы автора →');

	const LIMIT = 12;
	/** Блок внизу страницы: грузим, когда до него долистали (скелетон до того — на месте). */
	const near = new Near();
	/** Мест в скелетоне загрузки. */
	const PLACES = 6;

	const fetched = liveQuery(
		// Список уже пришёл со страницы — не спрашиваем; иначе — когда блок почти на экране.
		() => (works === undefined && near.ready ? ([artist.slug, role, kind] as const) : null),
		async (key) =>
			!key
				? null
				: (
						await unwrap(
							browserApi().catalog.GET('/api/v1/catalog/search', {
								params: {
									query: {
										person: key[0],
										role: key[1],
										sort: 'rating',
										limit: LIMIT,
										...(key[2] ? { kind: [key[2]] } : {})
									}
								}
							})
						)
					).items
	);
	const items = $derived(
		(works ?? fetched.current?.data ?? []).filter((item) => item.slug !== slug)
	);
	// До экрана запроса нет, но место под блок держим: иначе он спрятался бы как пустой.
	const loading = $derived(
		works === undefined && (!near.ready || !fetched.current || fetched.current.data === null)
	);
</script>

{#if loading || items.length}
	<section
		bind:this={near.el}
		id="artist-works"
		aria-labelledby="artist-works-title"
		class="mb-14 scroll-mt-32 md:scroll-mt-28"
	>
		<div class="mb-4 flex flex-wrap items-baseline justify-between gap-3">
			<h2 id="artist-works-title" class="text-2xl font-bold">{heading}</h2>
			<a href="/people/{artist.slug}" class="text-sm text-primary hover:underline">{linkLabel}</a>
		</div>
		{#if loading}
			<ul class="flex gap-4 overflow-hidden pt-1.5 pb-3" aria-hidden="true">
				{#each { length: PLACES }, i (i)}
					<li
						class={[
							'shrink-0 skeleton rounded-box',
							isBook ? 'aspect-[2/3] w-32 sm:w-40' : 'aspect-square w-40 sm:w-48 lg:w-56'
						]}
					></li>
				{/each}
			</ul>
		{:else}
			<!-- wide: у картины плитка квадратная, в постерной ширине она читается как марка. -->
			<PosterStrip entities={items} label={heading} wide={!isBook} />
		{/if}
	</section>
{/if}
