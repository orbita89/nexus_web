<script lang="ts">
	import type { SchemaEntitySummary } from '#lib/api/generated/catalog.ts';
	import { unwrap } from '#lib/api/errors.ts';
	import { browserApi, liveQuery } from '#lib/social/card-live.svelte.ts';
	import { Near } from '#lib/utils/near.svelte.ts';
	import PosterStrip from '#lib/components/catalog/PosterStrip.svelte';

	// «Рекомендации» под «О фильме» — подбор делает бэкенд: GET /catalog/entities/{slug}/similar →
	// Page<EntitySummary>, без токена. Только в браузере: в статике подборка устарела бы. Пока
	// грузится — скелетон постеров; пустая подборка или ошибка — раздела нет.
	let { slug, items: baked }: { slug: string; items?: SchemaEntitySummary[] } = $props();

	const LIMIT = 12;
	/** Блок внизу страницы: грузим, когда до него долистали (скелетон до того — на месте). */
	const near = new Near();
	/** Мест в скелетоне загрузки. */
	const PLACES = 6;

	const recommended = liveQuery(
		() => (baked === undefined && near.ready ? slug : null),
		async (slug) =>
			!slug
				? null
				: (
						await unwrap(
							browserApi().catalog.GET('/api/v1/catalog/entities/{slug}/similar', {
								params: { path: { slug }, query: { limit: LIMIT } }
							})
						)
					).items
	);
	const items = $derived(baked ?? recommended.current?.data ?? []);
	// До экрана запроса нет, но место под блок держим: иначе он спрятался бы как пустой.
	const loading = $derived(
		baked === undefined &&
			(!near.ready || !recommended.current || recommended.current.data === null)
	);
</script>

{#if loading || items.length}
	<section
		bind:this={near.el}
		id="recommendations"
		aria-labelledby="recommendations-title"
		class="mb-14 scroll-mt-32 offscreen md:scroll-mt-28"
	>
		<h2 id="recommendations-title" class="mb-4 text-2xl font-bold">Рекомендации</h2>
		{#if loading}
			<!-- Неподвижные плитки, не skeleton: ряд ниже первого экрана, а анимация skeleton
			     перерисовывает каждую плитку на каждом кадре, пока грузится страница. -->
			<ul class="flex gap-4 overflow-hidden pt-1.5 pb-3" aria-hidden="true">
				{#each { length: PLACES }, i (i)}
					<li class="aspect-2/3 w-32 shrink-0 rounded-box bg-base-200 sm:w-36 lg:w-40"></li>
				{/each}
			</ul>
		{:else}
			<PosterStrip entities={items} label="Рекомендации" />
		{/if}
	</section>
{/if}
