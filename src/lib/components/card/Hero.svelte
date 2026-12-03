<script lang="ts">
	import type { Snippet } from 'svelte';
	import type {
		SchemaEntityDetail,
		SchemaEntitySummary,
		SchemaPaintingMetadata
	} from '#lib/api/generated/catalog.ts';
	import { keyFactRows } from '#lib/catalog/card.ts';
	import { sizeOf } from '#lib/catalog/labels.ts';
	import type { Canvas, ViewerFocus } from '#lib/catalog/paintings.ts';
	import type { TrailerSource } from '#lib/catalog/trailer.ts';
	import CardHero from '#lib/components/catalog/CardHero.svelte';
	import AboutCompact from '#lib/components/card/AboutCompact.svelte';
	import type { KindParts } from '#lib/components/card/kind-parts.ts';
	import Poster from '#lib/components/catalog/Poster.svelte';
	import { imageAt, shownCover, widthSet } from '#lib/catalog/image-size.ts';
	import TagChips from '#lib/components/catalog/TagChips.svelte';

	// Первый экран карточки:
	// - есть трейлер — шапка как у Okko (CardHero): трейлер фоном, текст поверх, постера нет;
	// - нет трейлера — постер слева, текст справа; на телефоне (< md) — постер слева, заголовок и
	//   кнопки справа, ниже на всю ширину реакции и плашка фактов.
	// В шапке только русское название, кнопки и под ними личные отметки. Описание, факты (год,
	// длительность, возраст), режиссёр и роли — ниже, во вкладке «О фильме». Под названием — жанры
	// (теги kind = genre), остальные теги — над «О фильме».
	// Кнопки «Трейлер» пока нет: трейлер и так идёт фоном (у CardHero — свои звук и полный экран).
	let {
		entity,
		trailers,
		similar,
		parent = null,
		canvas = null,
		parts = null,
		openCrop = $bindable(null),
		marks,
		actions
	}: {
		entity: SchemaEntityDetail;
		trailers: TrailerSource[];
		/** Похожие картины из статики: по ним листает ArtNav. */
		similar?: SchemaEntitySummary[];
		/** Сериал над названием сезона: «Сезон 2» сам по себе ничего не говорит. */
		parent?: { title: string; href: string } | null;
		/** Холст картины: исходник для увеличения, если он есть, иначе обложка. */
		canvas?: Canvas | null;
		/** Просмотрщик и листание картины (kind-parts.ts) — только у картины и книги. */
		parts?: KindParts | null;
		/** Фрагмент из ленты деталей: холст откроется увеличенным на этом месте. */
		openCrop?: ViewerFocus | null;
		/** Под кнопками, на всю ширину: реакции. */
		marks: Snippet;
		/** Кнопки: оценка, «Оценить», «В коллекцию», «Следить». */
		actions: Snippet;
	} = $props();

	const genres = $derived(entity.tags.filter((t) => t.kind === 'genre'));
	const plainTags = $derived(entity.tags.filter((t) => t.kind === 'tag'));

	/** Открыть холст целиком — тот же просмотр, что по щелчку, но кнопкой с подписью. */
	const WHOLE_CANVAS: ViewerFocus = { crop: { x: 0, y: 0, width: 1, height: 1 } };

	// «363 × 437 см» — тем же форматом, что в таблице фактов: один факт — один форматтер.
	const size = $derived(
		entity.kind === 'painting' ? sizeOf(entity.metadata as SchemaPaintingMetadata) : null
	);

	// Тень под текстом нужна только поверх трейлера: там за буквами движется картинка. На ровном
	// фоне она читается как грязь вокруг заголовка.
	const overVideo = $derived(trailers.length > 0);
	// Есть ли факты справа от постера: без них постер на телефоне выводится по центру, крупно.
	const hasFacts = $derived(entity.kind !== 'painting' && keyFactRows(entity).length > 0);
	/** Обложка для предзагрузки (без отключённых источников — Google Books). */
	const heroCover = $derived(shownCover(entity.cover_url));
	/**
	 * Пропорции холста: место под картину держим до её загрузки. Без них (w-auto) незагруженная
	 * картинка — крошечный блок, а потом прыжок на весь экран (CLS 0,36). Ширина — во всю колонку,
	 * но не выше 72vh.
	 */
	const canvasRatio = $derived(
		entity.cover_width && entity.cover_height ? entity.cover_width / entity.cover_height : null
	);
</script>

<svelte:head>
	{#if !trailers.length && entity.kind !== 'painting' && heroCover}
		<!-- Постер — главная картинка (LCP): просим браузер качать его сразу из <head>, не дожидаясь
		     разметки. Те же src/srcset/sizes, что у Poster, — иначе скачается второй файл. -->
		<link
			rel="preload"
			as="image"
			href={imageAt(heroCover, 342)}
			imagesrcset={widthSet(heroCover, [185, 342, 500])}
			imagesizes="(min-width: 48rem) 16rem, 165px"
			fetchpriority="high"
		/>
	{/if}
</svelte:head>

{#snippet head()}
	{#if parent}
		<a
			href={parent.href}
			class={[
				'mb-1 inline-block text-sm font-semibold text-base-content/60 transition-colors hover:text-primary',
				overVideo && 'drop-shadow-lg'
			]}>{parent.title}</a
		>
	{/if}
	<div class="flex flex-wrap items-baseline gap-3">
		<h1
			class={[
				'text-2xl leading-tight font-black tracking-tight text-balance sm:text-4xl',
				overVideo && 'drop-shadow-lg'
			]}
		>
			{entity.title}
		</h1>
		{#if genres.length}
			<ul class="flex flex-wrap gap-x-2 text-sm text-base-content/70" aria-label="Жанры">
				{#each genres as genre, i (genre.slug)}
					<li>
						{#if i}<span class="mr-2 text-base-content/30" aria-hidden="true">·</span>{/if}<a
							href="/tags/{genre.slug}"
							class="inline-flex min-h-6 items-center hover:text-primary">{genre.name}</a
						>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	<!-- Теги — здесь же, под жанрами: это признаки самой работы, и их место рядом с названием.
	     Отдельной строкой посреди страницы они висели в пустоте между кнопками и «О фильме». -->
	{#if plainTags.length}
		<div class="mt-2.5"><TagChips tags={plainTags} counts={false} /></div>
	{/if}
{/snippet}

<!-- Ряд кнопок: на телефоне «Оценить» на всю ширину, остальные — одной строкой под ней; на md и шире — в ряд. -->
{#snippet actionsRow(grid: boolean)}
	<div
		class={[
			'mt-3 md:mt-7 md:flex md:flex-wrap md:items-center md:gap-3',
			grid
				? 'flex flex-col items-stretch gap-2 md:flex-row md:items-center md:gap-3'
				: 'flex flex-wrap items-center gap-3'
		]}
	>
		{@render actions()}
	</div>
{/snippet}

{#snippet content()}
	{@render head()}
	{@render actionsRow(false)}
	<div class="mt-4">{@render marks()}</div>
{/snippet}

{#if trailers.length}
	<CardHero sources={trailers} title={entity.title} kind={entity.kind} coverUrl={entity.cover_url}>
		{@render content()}
	</CardHero>
{:else if parts?.ArtNav && parts.ArtViewer && entity.kind === 'painting' && entity.cover_url}
	<!-- Картина — сама страница: холст во всю ширину и почти во всю высоту экрана, название и
	     кнопки под ним. Щелчок открывает её во весь экран с увеличением — в исходном разрешении,
	     если оно есть: по обложке выдачи второй шаг увеличения уже расплывается. -->
	<section aria-label="Шапка: {entity.title}" class="mb-12">
		<!-- Листание холстов: следующая картина того ряда, из которого сюда пришли. Стрелки — парой под холстом, не в его полях. -->
		<parts.ArtNav slug={entity.slug} {similar}>
			<parts.ArtViewer
				src={canvas?.src ?? entity.cover_url}
				title={entity.title}
				max={canvas?.width && canvas.width >= 2000 ? 16 : 6}
				bind:open={openCrop}
			>
				<img
					src={imageAt(entity.cover_url, 1280)}
					srcset={widthSet(entity.cover_url, [500, 960, 1280, 1920])}
					sizes={canvasRatio ? `min(100vw, ${(72 * canvasRatio).toFixed(1)}vh)` : '100vw'}
					alt="Картина: {entity.title}"
					fetchpriority="high"
					width={entity.cover_width ?? undefined}
					height={entity.cover_height ?? undefined}
					style={canvasRatio
						? `aspect-ratio: ${canvasRatio}; width: min(100%, calc(72vh * ${canvasRatio.toFixed(4)}))`
						: undefined}
					class={[
						'mx-auto max-h-[72vh] max-w-full rounded-box shadow-xl ring-1 ring-base-content/5',
						canvasRatio ? 'h-auto' : 'w-auto'
					]}
				/>
			</parts.ArtViewer>
			{#snippet tools()}
				<button
					type="button"
					class="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition hover:bg-base-100 hover:text-primary sm:px-4"
					aria-label="Во весь экран"
					onclick={() => (openCrop = WHOLE_CANVAS)}
				>
					<svg
						class="size-4"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path
							d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2 2v-3M16 21h3a2 2 0 0 0 2-2v-3"
						/>
					</svg>
					<span class="max-[380px]:hidden">Во весь экран</span>
				</button>
				{#if size}
					<!-- Размер холста — не украшение: «Ночной дозор» 363 × 437 см, и без этой строчки
					     он на экране такой же, как миниатюра. На узком экране остаётся вместе с подписью; совсем узкий (<380px) — только значок. -->
					<span class="pr-2 pl-1 text-xs whitespace-nowrap text-base-content/70 tabular-nums"
						>{size}</span
					>
				{/if}
			{/snippet}
		</parts.ArtNav>

		<div class="mx-auto mt-6 max-w-2xl">{@render content()}</div>
	</section>
{:else}
	<section
		aria-label="Шапка: {entity.title}"
		class={[
			'mb-12 grid items-start gap-x-3 gap-y-2 md:grid-cols-[16rem_1fr] md:gap-x-10 md:gap-y-0',
			hasFacts ? 'grid-cols-[165px_minmax(0,1fr)] max-md:grid-rows-[auto_1fr]' : 'grid-cols-1'
		]}
	>
		<div
			class={[
				'col-start-1 row-start-1 md:row-span-2',
				hasFacts
					? 'row-span-2 w-[165px] rounded-xl md:w-auto'
					: 'mx-auto w-full max-w-[240px] md:mx-0 md:max-w-none'
			]}
		>
			<Poster
				title={entity.title}
				kind={entity.kind}
				coverUrl={entity.cover_url}
				width={entity.cover_width}
				height={entity.cover_height}
				alt="{entity.kind === 'painting' ? 'Картина' : 'Постер'}: {entity.title}"
				sizes="(min-width: 48rem) 16rem, 165px"
				eager
			/>
		</div>

		<!-- На телефоне эта обёртка не участвует в раскладке (contents): её части встают в сетку
		     секции. На md и шире — обычный блок справа от постера. -->
		<div class="contents md:col-start-2 md:row-start-1 md:block md:max-w-2xl md:min-w-0 md:pt-4">
			<div
				class={[
					'min-w-0 md:block',
					hasFacts
						? 'max-md:col-start-2 max-md:row-start-1'
						: 'max-md:col-start-1 max-md:row-start-2'
				]}
			>
				{@render head()}
			</div>
			<div
				class={[
					'min-w-0',
					hasFacts
						? 'max-md:col-start-2 max-md:row-start-2'
						: 'max-md:col-start-1 max-md:row-start-3'
				]}
			>
				{@render actionsRow(true)}
			</div>
			<div
				class={[
					'mt-4 min-w-0',
					hasFacts
						? 'max-md:col-span-full max-md:row-start-3'
						: 'max-md:col-start-1 max-md:row-start-4'
				]}
			>
				{@render marks()}
			</div>
		</div>

		{#if hasFacts}
			<div class="col-span-full row-start-4 min-w-0 md:col-span-1 md:col-start-2 md:row-start-2">
				<AboutCompact {entity} />
			</div>
		{/if}
	</section>
{/if}
