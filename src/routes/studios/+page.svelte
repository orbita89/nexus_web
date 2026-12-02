<script lang="ts">
	import { guestApi } from '#lib/auth/session.svelte.ts';
	import { errorMessage } from '#lib/api/errors.ts';
	import { STUDIO_KINDS, listStudios, type StudioKind } from '#lib/catalog/studios.ts';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import StudioCard from '#lib/components/catalog/StudioCard.svelte';
	import type { PageProps } from './$types';

	// Студии: первый экран — самые крупные (с сервера); поиск по названию (опечатки прощаются) и
	// раздел — запросом из браузера, по мере ввода через 250 мс.
	let { data }: PageProps = $props();

	let text = $state('');
	let kind = $state<StudioKind>(undefined);
	let found = $state<typeof data.list | null>(null);
	let loading = $state(false);
	let failure = $state('');

	const list = $derived(found ?? data.list);

	$effect(() => {
		const q = text.trim();
		const k = kind;
		if (!q && !k) {
			found = null;
			failure = '';
			return;
		}
		let stale = false;
		const t = setTimeout(async () => {
			loading = true;
			try {
				const res = await listStudios(guestApi, { q, kind: k });
				if (!stale) {
					found = res;
					failure = '';
				}
			} catch (e) {
				if (!stale) failure = errorMessage(e);
			} finally {
				if (!stale) loading = false;
			}
		}, 250);
		return () => {
			stale = true;
			clearTimeout(t);
		};
	});
</script>

<Seo
	title="Студии"
	description="Киностудии, телеканалы и игровые студии в каталоге Кассандра: фильмы, сериалы и игры каждой."
/>

<header class="mb-6">
	<h1 class="text-3xl font-black tracking-tight sm:text-5xl">Студии</h1>
	<p class="mt-2 text-sm text-base-content/60">
		Кто снимает и делает: фильмы, сериалы и игры каждой студии.
	</p>
</header>

<div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
	<label class="relative block flex-1 sm:max-w-md">
		<span class="sr-only">Найти студию</span>
		<svg
			class="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-base-content/40"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg
		>
		<input
			type="search"
			bind:value={text}
			placeholder="Warner, Ubisoft, HBO…"
			class="input w-full rounded-full pl-12"
		/>
	</label>
	<div class="flex flex-wrap gap-2" role="group" aria-label="Раздел">
		{#each STUDIO_KINDS as k (k.title)}
			<button
				type="button"
				class={[
					'btn rounded-full btn-sm',
					kind === k.value ? 'btn-primary' : 'border-base-300 btn-ghost'
				]}
				aria-pressed={kind === k.value}
				onclick={() => (kind = k.value)}>{k.title}</button
			>
		{/each}
	</div>
</div>

{#if failure}
	<p class="text-error">{failure}</p>
{:else if !list.length}
	<p class="py-12 text-center text-base-content/60">
		{loading ? 'Ищем…' : 'Ничего не нашлось — попробуйте другое название.'}
	</p>
{:else}
	<ul
		class={[
			'grid grid-cols-1 gap-3 transition-opacity min-[30rem]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4',
			loading && 'opacity-60'
		]}
		aria-label="Студии"
	>
		{#each list as studio (studio.slug)}
			<li><StudioCard {studio} /></li>
		{/each}
	</ul>
{/if}
