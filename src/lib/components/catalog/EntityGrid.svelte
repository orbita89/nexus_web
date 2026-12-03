<script lang="ts">
	import type { SchemaEntitySummary } from '#lib/api/generated/catalog.ts';
	import type { Ratings } from '#lib/catalog/load.ts';
	import { withItems, type Row } from '#lib/catalog/row.ts';
	import ArtWall from './ArtWall.svelte';
	import EntityCard from './EntityCard.svelte';

	let {
		entities,
		caption,
		showKind = false,
		wall = false,
		row,
		ratings = {}
	}: {
		entities: SchemaEntitySummary[];
		/** Подпись под карточкой: роль человека в работе. */
		caption?: (entity: SchemaEntitySummary) => string | undefined;
		showKind?: boolean;
		/** Стена картин: колонки вместо сетки, высота карточки — по холсту. */
		wall?: boolean;
		/** Параметры этой выдачи: по ним карточка листает соседние работы (row.ts). */
		row?: Row;
		/** Оценки по slug (ratingsFor). */
		ratings?: Ratings;
	} = $props();

	/** Ряд вместе с показанными работами: карточка листает их без запроса соседей. */
	const listed = $derived(withItems(row, entities));
	// Ширина плитки сетки (колонки — как у <ul> ниже, за вычетом отступов страницы и промежутков):
	// по ней браузер берёт постер нужного размера. Без этого — «половина экрана» на телефоне и
	// w500 (~75 КБ) там, где хватает w342 (~40 КБ).
	const tileSizes =
		'(min-width: 2400px) 8vw, (min-width: 1900px) 9vw, (min-width: 96rem) 11vw, (min-width: 64rem) 14vw, (min-width: 48rem) calc((100vw - 6rem) / 4), (min-width: 40rem) calc((100vw - 4rem) / 3), calc((100vw - 3rem) / 2)';
	/** Первые плитки — с обложкой прямо в HTML (верх сетки на экране сразу); остальные — когда
	 *  подходят к экрану (EntityCard deferImage). */
	const EAGER = 6;
</script>

{#snippet tile(entity: SchemaEntitySummary, index = 0)}
	<EntityCard
		{entity}
		{showKind}
		{wall}
		row={listed}
		caption={caption?.(entity)}
		rating={ratings[entity.slug]}
		sizes={wall ? undefined : tileSizes}
		deferImage={!wall && index >= EAGER}
	/>
{/snippet}

{#if wall}
	<!-- Стена картин: колонки собираются сами, холсты не переезжают при догрузке. -->
	<ArtWall items={entities} key={(entity) => entity.id} {tile} />
{:else}
	<ul
		class="grid grid-cols-2 gap-x-4 gap-y-6 min-[1900px]:grid-cols-10 min-[2400px]:grid-cols-12 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8"
	>
		{#each entities as entity, index (entity.id)}
			<li>{@render tile(entity, index)}</li>
		{/each}
	</ul>
{/if}
