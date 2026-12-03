<script lang="ts">
	import { errorMessage, unwrap } from '#lib/api/errors.ts';
	import { api, session } from '#lib/auth/session.svelte.ts';
	import { me } from '#lib/social/me.svelte.ts';
	import {
		applyReaction,
		EMOJI_PALETTE,
		isMine,
		SHOWN_REACTIONS,
		type ReactionItem
	} from '#lib/social/reactions.ts';

	// Реакции как в чате: что уже поставили — видно всем, со счётчиками; «+» открывает палитру и
	// добавляет свою. Своих может быть несколько, повторное нажатие снимает.
	//
	// Своего запроса нет: числа — из сводки карточки (GET …/rating, reaction_items), свои — из
	// снимка «моего» (me.svelte.ts). Нажатие меняет строку и снимок сразу, ошибка — откат.
	let {
		slug,
		released = true,
		counts
	}: {
		slug: string;
		released?: boolean;
		/** reaction_items сводки; пока она грузится — undefined. */
		counts?: { emoji: string; count: number }[];
	} = $props();

	/** Строка после своих нажатий на этой странице; до них — из сводки. */
	let local = $state<ReactionItem[] | null>(null);
	let busy = $state('');
	let error = $state('');
	let open = $state(false);
	let box = $state<HTMLDivElement>();

	$effect(() => {
		void slug;
		void counts;
		local = null;
		error = '';
	});

	const mine = $derived(session.status === 'authed' ? (me.entity(slug).reactions ?? []) : []);
	const items = $derived<ReactionItem[]>(
		local ?? (counts ?? []).map((r) => ({ ...r, mine: mine.includes(r.emoji) }))
	);
	const shown = $derived(items.slice(0, SHOWN_REACTIONS));
	const rest = $derived(Math.max(0, items.length - SHOWN_REACTIONS));
	const canReact = $derived(released && session.status === 'authed' && me.ready);

	async function toggle(emoji: string) {
		if (busy || !canReact) return;
		const on = !isMine(items, emoji);
		const before = { local, mine };
		local = applyReaction(items, emoji, on);
		me.patchEntity(slug, { reactions: on ? [...mine, emoji] : mine.filter((e) => e !== emoji) });
		busy = emoji;
		error = '';
		const params = { path: { slug } };
		try {
			await unwrap(
				on
					? api.social.PUT('/api/v1/social/entities/{slug}/reaction', { params, body: { emoji } })
					: api.social.DELETE('/api/v1/social/entities/{slug}/reaction', {
							params,
							body: { emoji }
						})
			);
		} catch (e) {
			local = before.local;
			me.patchEntity(slug, { reactions: before.mine });
			error = errorMessage(e);
		} finally {
			busy = '';
		}
	}

	function pick(emoji: string) {
		open = false;
		void toggle(emoji);
	}
</script>

<svelte:window
	onclick={(e) => {
		if (open && box && !box.contains(e.target as Node)) open = false;
	}}
	onkeydown={(e) => {
		if (open && e.key === 'Escape') open = false;
	}}
/>

<!-- min-h-7 — место под строку держится сразу: счётчики и «☺+» приходят после загрузки, и без
     него блок под шапкой (факты) съезжал вниз — сдвиг вёрстки (CLS). -->
<div
	class="flex min-h-7 max-w-full min-w-0 items-center gap-2 max-md:w-full md:flex-wrap"
	bind:this={box}
>
	<div
		class="flex min-w-0 flex-wrap gap-0.5 max-md:shrink max-md:[scrollbar-width:none] max-md:flex-nowrap max-md:overflow-x-auto md:flex-wrap max-md:[&::-webkit-scrollbar]:hidden"
		role="group"
		aria-label="Реакции"
	>
		{#each shown as item (item.emoji)}
			<button
				class={[
					'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-base-content/5 disabled:opacity-50',
					item.mine && 'font-semibold text-primary'
				]}
				aria-pressed={item.mine}
				aria-label="{item.emoji} — {item.count}"
				disabled={!canReact || busy === item.emoji}
				onclick={() => toggle(item.emoji)}
			>
				<span class="text-base leading-none">{item.emoji}</span>
				<span class="text-xs tabular-nums">{item.count}</span>
			</button>
		{/each}
		{#if rest}
			<span class="self-center text-xs text-base-content/70">ещё {rest}</span>
		{/if}
	</div>

	<!-- «+» — своя реакция: палитра частых эмодзи. Бэкенд принимает любой, но выбор из тысячи
	     никому не нужен; у гостя и до премьеры кнопки нет. -->
	{#if canReact}
		<div class="relative shrink-0">
			<button
				class="inline-flex h-7 min-w-[1.75rem] shrink-0 items-center justify-center gap-0.5 rounded-md px-1 text-base-content/60 transition-colors hover:bg-base-content/5"
				aria-label="Добавить реакцию"
				aria-expanded={open}
				title="Добавить реакцию"
				onclick={() => (open = !open)}
			>
				<svg
					class="size-4"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					aria-hidden="true"
				>
					<circle cx="12" cy="12" r="9" />
					<path d="M9 10h.01M15 10h.01M8.5 14.5a4.5 4.5 0 0 0 7 0" stroke-linecap="round" />
				</svg>
				<span class="text-base leading-none">+</span>
			</button>
			{#if open}
				<div
					class="absolute top-full left-0 z-30 mt-2 grid w-64 max-w-[calc(100vw-2rem)] grid-cols-6 gap-1 rounded-box border border-base-300 bg-base-200 p-2 shadow-xl md:right-0 md:left-auto"
					role="group"
					aria-label="Выбор реакции"
				>
					{#each EMOJI_PALETTE as emoji (emoji)}
						<button
							class={[
								'rounded-lg p-1.5 text-xl leading-none transition hover:bg-base-300',
								isMine(items, emoji) && 'bg-primary/20'
							]}
							aria-label={emoji}
							onclick={() => pick(emoji)}>{emoji}</button
						>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>
{#if error}<p role="alert" class="mt-2 text-sm text-error">{error}</p>{/if}
