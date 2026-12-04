<script lang="ts">
	import { guestApi } from '#lib/auth/session.svelte.ts';
	import { unwrap } from '#lib/api/errors.ts';
	import {
		AWARD_EDITIONS_SHOWN,
		awardCatalogHref,
		tileEdition,
		editionHref,
		numberLabel,
		seasonLabel,
		yearsLabel
	} from '#lib/catalog/awards.ts';
	import { KINDS } from '#lib/catalog/kinds.ts';
	import { count } from '#lib/catalog/labels.ts';
	import AwardLogo from '#lib/components/catalog/AwardLogo.svelte';
	import ChatButton from '#lib/components/chat/ChatButton.svelte';
	import EmptyState from '#lib/components/catalog/EmptyState.svelte';
	import Poster from '#lib/components/catalog/Poster.svelte';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import type { PageProps } from './$types';

	// Премия: описание и сетка церемоний, новые сверху. Описание, логотип, сайт и страна часто
	// пустые — блок с ними рисуем только когда есть что показать.
	let { data }: PageProps = $props();

	const award = $derived(data.award);
	// Церемонии старше первых AWARD_EDITIONS_SHOWN — по кнопке, одним запросом за всю премию.
	let rest = $state<{ slug: string; list: typeof data.award.editions }>({ slug: '', list: [] });
	let loading = $state(false);
	const editions = $derived(
		rest.slug === award.slug ? [...award.editions, ...rest.list] : award.editions
	);
	const more = $derived((award.editions_count ?? 0) > editions.length);
	async function showMore() {
		loading = true;
		try {
			const full = await unwrap(
				guestApi.catalog.GET('/api/v1/catalog/awards/{slug}', {
					params: { path: { slug: award.slug } }
				})
			);
			rest = {
				slug: award.slug,
				list: full.editions.slice(AWARD_EDITIONS_SHOWN).map(tileEdition)
			};
		} finally {
			loading = false;
		}
	}
	const years = $derived(yearsLabel(award));
	// kindByApi на неизвестном типе вернул бы undefined, а старый бэкенд может не прислать kinds.
	const kinds = $derived(
		(award.kinds ?? []).flatMap((k) => KINDS.find((known) => known.kind === k)?.title ?? [])
	);
	const facts = $derived(
		[award.country, years, ...kinds].filter((f): f is string => typeof f === 'string')
	);
</script>

<Seo
	title={award.title}
	description={award.description ??
		`${award.full_title ?? award.title}: церемонии по годам, победители и номинанты.`}
	image={award.logo_url}
/>

<nav class="mb-4 text-sm text-base-content/50" aria-label="Хлебные крошки">
	<a href="/awards" class="link-hover">Награды</a>
</nav>

<header class="mb-8 flex flex-wrap items-start gap-4">
	<AwardLogo title={award.title} logoUrl={award.logo_url} size="size-20" />
	<div class="min-w-0 flex-1">
		<h1 class="text-3xl font-black sm:text-4xl">{award.title}</h1>
		{#if award.full_title}
			<p class="mt-1 text-sm text-base-content/60">{award.full_title}</p>
		{/if}
		{#if facts.length}
			<p class="mt-2 text-sm text-base-content/50">{facts.join(' · ')}</p>
		{/if}
		<a
			href={awardCatalogHref(award.kinds, award.slug)}
			class="mt-2 mr-3 inline-block link text-sm link-primary">Работы премии в каталоге</a
		>
		{#if award.site_url}
			<a
				href={award.site_url}
				target="_blank"
				rel="noreferrer nofollow"
				class="mt-2 inline-block link text-sm link-primary">Официальный сайт</a
			>
		{/if}
		<div class="mt-4">
			<ChatButton
				meta={{
					room: `award:${award.slug}`,
					title: award.title,
					href: `/awards/${award.slug}`,
					image: award.logo_url ?? null
				}}
			/>
		</div>
	</div>
</header>

{#if award.description}
	<p class="mb-10 max-w-3xl whitespace-pre-wrap text-base-content/80">{award.description}</p>
{/if}

<h2 class="mb-4 text-xl font-bold">
	Церемонии
	{#if award.editions_count}
		<span class="ml-1 text-sm font-normal text-base-content/50"
			>{count(award.editions_count, ['год', 'года', 'лет'])}</span
		>
	{/if}
</h2>

{#if editions.length}
	<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each editions as edition (edition.year)}
			{@const season = seasonLabel(edition)}
			{@const number = numberLabel(edition.number)}
			<li>
				<a
					href={editionHref(award.slug, edition.year)}
					class="group flex h-full flex-col gap-3 rounded-box border border-base-300 p-4 transition-colors hover:border-primary hover:bg-base-200"
				>
					<span class="flex items-baseline gap-2">
						<span class="text-2xl font-black group-hover:text-primary">{edition.year}</span>
						{#if number}<span class="text-xs text-base-content/50">{number}</span>{/if}
					</span>
					{#if season}<span class="-mt-2 text-xs text-base-content/50">{season}</span>{/if}
					{#if edition.top.length}
						<!-- Победители главной категории: по ним год узнают быстрее, чем по номеру. -->
						<span class="flex gap-2">
							{#each edition.top as entity (entity.slug)}
								<span class="w-12 shrink-0">
									<Poster
										title={entity.title}
										kind={entity.kind}
										coverUrl={entity.cover_url}
										thumb
										small
									/>
								</span>
							{/each}
						</span>
					{/if}
					<span class="mt-auto text-xs text-base-content/50">
						{count(edition.nominations_count, ['номинация', 'номинации', 'номинаций'])}
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if more}
		<div class="mt-8 flex justify-center">
			<button class="btn btn-outline" onclick={showMore} disabled={loading}>
				{loading ? 'Загружаем…' : 'Показать ещё'}
			</button>
		</div>
	{/if}
{:else}
	<EmptyState title="Церемоний пока нет">
		Премия заведена, но ни одной церемонии ещё не залито.
	</EmptyState>
{/if}
