<script lang="ts">
	import EntityCard from '#lib/components/catalog/EntityCard.svelte';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import { TOP_SIZE } from '#lib/catalog/top.ts';
	import type { PageProps } from './$types';

	// Топ раздела: 100 лучших по рейтингу (top_rated) и над ним — топ-10 аниме у фильмов и
	// сериалов. Номер места — поверх постера; первые 12 обложек грузятся сразу, остальные — у экрана.
	let { data }: PageProps = $props();
	// Для поиска: «топ 100 лучших фильмов» — так и ищут; заголовок вкладки ≈ запрос.
	const WORDS: Record<string, { of: string; who: string }> = {
		movie: { of: 'фильмов всех времён', who: 'IMDb и зрителей' },
		series: { of: 'сериалов всех времён', who: 'IMDb и зрителей' },
		book: { of: 'книг всех времён', who: 'читателей' }
	};
	const words = $derived(
		WORDS[data.section.kind] ?? { of: data.section.title.toLowerCase(), who: 'зрителей' }
	);
	const title = $derived(`Топ-${TOP_SIZE} лучших ${words.of}`);
</script>

<Seo
	{title}
	description="{title}: рейтинг по оценкам {words.who} Кассандры — от классики до новинок."
/>

<header class="mb-8 flex flex-wrap items-end justify-between gap-4">
	<div>
		<p class="text-sm text-base-content/60">
			<a href="/{data.section.slug}" class="hover:text-primary">{data.section.title}</a>
		</p>
		<h1 class="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
		<p class="mt-1 text-sm text-base-content/70">
			По рейтингу с поправкой на число голосов: работа с горсткой оценок наверх не выходит.
		</p>
	</div>
</header>

{#snippet grid(items: typeof data.top, label: string, eager: number)}
	<ol
		class="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
		aria-label={label}
	>
		{#each items as entity, i (entity.slug)}
			<li class="relative">
				<span
					class="pointer-events-none absolute top-1.5 left-1.5 z-10 grid min-w-8 place-items-center rounded-full bg-base-100/85 px-2 py-0.5 text-sm font-black tabular-nums ring-1 ring-base-content/15 {i <
					3
						? 'text-primary'
						: ''}"
					aria-label="Место {i + 1}">{i + 1}</span
				>
				<EntityCard {entity} rating={data.ratings[entity.slug]} deferImage={i >= eager} />
			</li>
		{/each}
	</ol>
{/snippet}

{#if data.anime}
	<section class="mb-12" aria-labelledby="top-anime">
		<h2 id="top-anime" class="mb-4 text-2xl font-bold">Топ-10 аниме</h2>
		{@render grid(data.anime, 'Топ-10 аниме', 6)}
	</section>
	<h2 class="mb-4 text-2xl font-bold">Топ-{TOP_SIZE}</h2>
{/if}

{@render grid(data.top, title, data.anime ? 0 : 12)}
