<script lang="ts" module>
	/** Оттенок (hue, oklch) для роли: бейдж, свечение и заглушка фото берут его из --h. */
	export const ROLE_HUE: Record<string, number> = {
		actor: 50,
		director: 295,
		writer: 235,
		producer: 85,
		composer: 350,
		cinematographer: 190,
		editor: 215,
		voice_actor: 15,
		author: 160,
		illustrator: 125,
		artist: 320,
		creator: 265,
		developer: 250,
		game_designer: 25
	};

	export function roleHue(role?: string | null): number {
		return (role && ROLE_HUE[role]) || 50;
	}
</script>

<script lang="ts">
	import { count, roleLabel } from '#lib/catalog/labels.ts';

	let {
		slug,
		name,
		photoUrl,
		role,
		worksCount = 0,
		topWorks = [],
		featured = false,
		rank
	}: {
		slug: string;
		name: string;
		original?: string | null;
		photoUrl?: string | null;
		role?: string | null;
		worksCount?: number;
		topWorks?: { slug: string; title: string; poster_url?: string | null }[];
		featured?: boolean;
		rank?: number;
	} = $props();

	let failed = $state(false);
	const initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0])
			.join('')
			.toUpperCase()
	);
	const posters = $derived(topWorks.filter((w) => w.poster_url).slice(0, 3));
</script>

<!-- Карточка в два этажа: фото сверху, имя и работы — на своей подложке под ним. Имя не лежит на
     лице и не спорит с картинкой, а длинное («Михаил Афанасьевич Булгаков») переносится на
     подложке спокойно, не наползая на кадр. Постеры работ — справа в подписи. -->
<a
	href="/people/{slug}"
	style="--h: {roleHue(role)}"
	class={[
		'group relative flex flex-col overflow-hidden rounded-box border border-base-content/10 bg-base-200 transition duration-300',
		'hover:-translate-y-1 hover:border-[oklch(0.7_0.15_var(--h)/0.6)] hover:shadow-[0_12px_32px_-12px_oklch(0.7_0.18_var(--h)/0.55)]',
		'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
	]}
>
	<div
		class={[
			'relative overflow-hidden [mask-image:linear-gradient(to_bottom,#000_72%,transparent)]',
			featured ? 'aspect-4/5' : 'aspect-3/4'
		]}
	>
		{#if photoUrl && !failed}
			<img
				src={photoUrl}
				alt=""
				loading="lazy"
				onerror={() => (failed = true)}
				class="absolute inset-0 size-full object-cover object-top transition duration-500"
			/>
		{:else}
			<div
				class="absolute inset-0 grid place-items-center bg-linear-to-br from-[oklch(0.5_0.14_var(--h)/0.55)] to-base-300"
				aria-hidden="true"
			>
				<span class={['font-black text-base-content/70', featured ? 'text-6xl' : 'text-5xl']}
					>{initials}</span
				>
			</div>
		{/if}

		{#if rank}
			<span
				class="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/60 text-xs font-black text-white backdrop-blur"
				aria-label="Место {rank}">{rank}</span
			>
		{/if}
		{#if role}
			<span
				class={[
					'absolute top-2 left-2 rounded-full bg-[oklch(0.3_0.08_var(--h)/0.75)] px-2 py-0.5 text-[11px] font-semibold text-[oklch(0.92_0.08_var(--h))] backdrop-blur',
					featured && 'hidden sm:block'
				]}>{roleLabel(role)}</span
			>
		{/if}
	</div>

	<div class="relative flex min-h-[4.25rem] items-start justify-between gap-2 px-3 pt-1 pb-3">
		<div class="min-w-0">
			<span
				class={[
					'line-clamp-2 leading-tight font-bold [overflow-wrap:anywhere] text-balance',
					featured ? 'text-sm sm:text-base' : 'text-sm'
				]}>{name}</span
			>
			{#if worksCount > 0}
				<span class="mt-1 block text-xs text-base-content/55"
					>{count(worksCount, ['работа', 'работы', 'работ'])}</span
				>
			{/if}
		</div>
		<!-- На телефоне постеры работ не показываем: карточка узкая, им там нет места. -->
		{#if posters.length}
			<span class="hidden shrink-0 -space-x-2 sm:flex" aria-hidden="true">
				{#each posters.slice(0, 2) as work, i (work.slug)}
					<img
						src={work.poster_url}
						alt=""
						loading="lazy"
						class={[
							'h-10 w-7 rounded-sm object-cover ring-1 ring-black/60 transition duration-300 group-hover:-translate-y-0.5',
							i > 0 && 'hidden md:block'
						]}
					/>
				{/each}
			</span>
		{/if}
	</div>
</a>
