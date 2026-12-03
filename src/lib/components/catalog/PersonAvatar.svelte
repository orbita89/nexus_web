<script lang="ts">
	let {
		name,
		photoUrl,
		size = 'md'
	}: { name: string; photoUrl?: string | null; size?: 'sm' | 'md' | 'xl' | 'lg' } = $props();

	let failed = $state(false);
	// TMDB отдаёт фото в нескольких размерах: для кружка в 40–96 px не тянем h632 (~50 КБ), а w185
	// (~8 КБ, хватает и для экранов 2x). Большой портрет (lg, квадрат 160–192 px) — w342 (~20 КБ),
	// а не h632: страниц людей очень много, каждый килобайт на них считается.
	const src = $derived(
		photoUrl
			? photoUrl.replace(
					/^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:h632|original|w\d{2,4})\//,
					size === 'sm' ? '$1w92/' : size === 'lg' ? '$1w342/' : '$1w185/'
				)
			: photoUrl
	);
	const initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0])
			.join('')
			.toUpperCase()
	);
</script>

<div class={['avatar', { 'avatar-placeholder': !photoUrl || failed }]} aria-hidden="true">
	<div
		class={[
			'ring-1 ring-base-content/10',
			size === 'lg' ? 'aspect-square rounded-box' : 'rounded-full',
			{
				'w-10': size === 'sm',
				'w-16': size === 'md',
				'w-16 lg:w-20 2xl:w-24': size === 'xl',
				'w-40 sm:w-48': size === 'lg',
				'bg-linear-to-br from-primary/40 to-base-300 text-base-content': !photoUrl || failed
			}
		]}
	>
		{#if photoUrl && !failed}
			<img
				{src}
				alt=""
				loading={size === 'lg' ? 'eager' : 'lazy'}
				fetchpriority={size === 'lg' ? 'high' : undefined}
				onerror={() => (failed = true)}
				class={size === 'lg' ? 'size-full object-cover object-top' : undefined}
			/>
		{:else}
			<span
				class={{
					'text-xs': size === 'sm',
					'text-xl': size === 'md' || size === 'xl',
					'text-5xl': size === 'lg'
				}}>{initials}</span
			>
		{/if}
	</div>
</div>
