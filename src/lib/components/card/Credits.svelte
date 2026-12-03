<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { SchemaEntityCredit, SchemaPersonRef } from '#lib/api/generated/catalog.ts';
	import type { CreditGroup } from '#lib/catalog/card.ts';
	import { roleLabel } from '#lib/catalog/labels.ts';
	import PersonAvatar from '#lib/components/catalog/PersonAvatar.svelte';
	import { Near } from '#lib/utils/near.svelte.ts';
	import { guestApi } from '#lib/auth/session.svelte.ts';
	import { unwrap } from '#lib/api/errors.ts';

	// Титры: вкладка «В РОЛЯХ» (актёры, по группам с «Показать всех») и вкладка «СОЗДАТЕЛИ» —
	// все остальные участники проекта, один человек — одна карточка с его ролями через запятую.
	let { groups, slug }: { groups: CreditGroup[]; slug: string } = $props();

	// В статике у больших групп актёров только первые (trimCast в card.ts). «Показать всех» —
	// догружаем полный список титров один раз и дальше показываем из него.
	let full = $state<SchemaEntityCredit[] | null>(null);
	let loadingAll = $state(false);
	const creditsOf = (group: CreditGroup) =>
		full && group.credits.length < group.total
			? full.filter(
					(c, i, all) =>
						c.role === group.role &&
						all.findIndex((x) => x.role === c.role && x.person.id === c.person.id) === i
				)
			: group.credits;

	async function showAll(group: CreditGroup) {
		if (group.credits.length < group.total && !full) {
			loadingAll = true;
			try {
				const entity = await unwrap(
					guestApi.catalog.GET('/api/v1/catalog/entities/{slug}', { params: { path: { slug } } })
				);
				full = entity.credits;
			} catch {
				// Не загрузилось — остаются те, что есть; кнопка остаётся, можно нажать ещё раз.
				return;
			} finally {
				loadingAll = false;
			}
		}
		open.add(group.role);
	}

	const CAST = ['actor', 'voice_actor'];
	const castGroups = $derived(groups.filter((g) => CAST.includes(g.role)));
	const crewGroups = $derived(groups.filter((g) => !CAST.includes(g.role)));

	/** Создатели: человек из нескольких ролей — одна карточка; роли — в порядке групп. */
	const creators = $derived.by(() => {
		const byPerson = new Map<string, { person: SchemaPersonRef; roles: string[] }>();
		for (const group of crewGroups) {
			for (const credit of group.credits) {
				const key = String(credit.person.id);
				const entry = byPerson.get(key) ?? { person: credit.person, roles: [] };
				const label = roleLabel(group.role);
				if (!entry.roles.includes(label)) entry.roles.push(label);
				byPerson.set(key, entry);
			}
		}
		return [...byPerson.entries()].map(([key, v]) => ({ key, person: v.person, roles: v.roles }));
	});

	const castCount = $derived(castGroups.reduce((n, g) => n + g.total, 0));
	const hasCast = $derived(castGroups.length > 0);
	const hasCreators = $derived(creators.length > 0);
	const hasTabs = $derived(hasCast && hasCreators);

	let tab = $state<'cast' | 'creators'>('cast');
	const active = $derived(hasCast && (tab === 'cast' || !hasCreators) ? 'cast' : 'creators');

	const open = new SvelteSet<string>();
	// Фото актёров (до 15–20 штук, ~45 КБ) — только когда блок подходит к экрану: loading="lazy"
	// у Chrome срабатывает за 1–2 экрана и на телефоне качал их сразу. До этого — инициалы.
	const near = new Near();
</script>

{#snippet avatarLine(name: string, photoUrl: string | null | undefined, slug: string, sub?: string)}
	<a
		href="/people/{slug}"
		class="group -mx-2 flex items-center gap-3 rounded-box px-2 py-1.5 transition-colors hover:bg-base-content/5"
	>
		<PersonAvatar {name} photoUrl={near.ready ? photoUrl : null} size="sm" />
		<span class="min-w-0">
			<span class="block truncate text-sm font-medium group-hover:text-primary">{name}</span>
			{#if sub}
				<span class="block truncate text-xs text-base-content/70">{sub}</span>
			{/if}
		</span>
	</a>
{/snippet}

<!-- offscreen: блок обычно ниже первого экрана — пока к нему не подошли, браузер не раскладывает
     его и не качает аватары (их до 15–20 штук). -->
<div
	bind:this={near.el}
	id="credits"
	class="grid scroll-mt-32 gap-x-8 gap-y-6 rounded-box bg-base-200 p-5 ring-1 ring-base-content/5 offscreen sm:grid-cols-2 sm:p-7 md:scroll-mt-28 lg:grid-cols-3"
	role="group"
	aria-label="Съёмочная группа и актёры"
>
	{#if hasTabs}
		<div
			class="flex items-baseline gap-6 border-b border-base-content/10 sm:col-span-2 lg:col-span-3"
			role="tablist"
		>
			<button
				type="button"
				role="tab"
				aria-selected={active === 'cast'}
				class={[
					'-mb-px border-b-2 pb-2 text-xs font-semibold tracking-widest uppercase transition-colors',
					active === 'cast'
						? 'border-primary text-base-content'
						: 'border-transparent text-base-content/70 hover:text-base-content'
				]}
				onclick={() => (tab = 'cast')}
			>
				В ролях <span class="font-normal tracking-normal text-base-content/70">{castCount}</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={active === 'creators'}
				class={[
					'-mb-px border-b-2 pb-2 text-xs font-semibold tracking-widest uppercase transition-colors',
					active === 'creators'
						? 'border-primary text-base-content'
						: 'border-transparent text-base-content/70 hover:text-base-content'
				]}
				onclick={() => (tab = 'creators')}
			>
				Создатели <span class="font-normal tracking-normal text-base-content/70"
					>{creators.length}</span
				>
			</button>
		</div>
	{/if}

	{#if active === 'cast'}
		{#each castGroups as group (group.role)}
			{@const all = open.has(group.role)}
			<div class="min-w-0 sm:col-span-2 lg:col-span-3">
				{#if !hasTabs || group.role !== 'actor'}
					<h3
						class="mb-2 flex items-baseline gap-2 text-xs font-semibold tracking-widest text-base-content/50 uppercase"
					>
						{group.title}
						{#if group.total > 1}<span class="font-normal tracking-normal text-base-content/70"
								>{group.total}</span
							>{/if}
					</h3>
				{/if}
				<ul class="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3" aria-label={group.title}>
					{#each all ? creditsOf(group) : group.credits.slice(0, group.shown) as credit (credit.id)}
						<li class="min-w-0">
							{@render avatarLine(
								credit.person.full_name,
								credit.person.photo_url,
								credit.person.slug,
								credit.character_name ?? undefined
							)}
						</li>
					{/each}
				</ul>
				{#if group.total > group.shown}
					<button
						type="button"
						class="mt-1 cursor-pointer text-sm text-primary hover:underline"
						aria-expanded={all}
						disabled={loadingAll}
						onclick={() => (all ? open.delete(group.role) : showAll(group))}
					>
						{all ? 'Свернуть' : `Показать всех (${group.total})`}
					</button>
				{/if}
			</div>
		{/each}
	{:else}
		<ul class="grid gap-x-6 gap-y-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3">
			{#each creators as creator (creator.key)}
				<li class="min-w-0">
					{@render avatarLine(
						creator.person.full_name,
						creator.person.photo_url,
						creator.person.slug,
						creator.roles.join(', ')
					)}
				</li>
			{/each}
		</ul>
	{/if}
</div>
