<script lang="ts">
	import { imageAt } from '#lib/catalog/image-size.ts';
	import type { BannerView as Banner } from '#lib/catalog/banners.ts';
	import BannerButtons from './BannerButtons.svelte';
	import BannerHtml from './BannerHtml.svelte';

	// Баннер подборки «стеной постеров»: продаёт состав, а не случайный кадр (кадр 3:1 из постера —
	// это «одни головы»). Постеры — `slides[].image_url` (поле устаревших слайдов, бэкенд его
	// хранит и у html). Слева текст, справа 5–6 постеров ступенькой в перспективе, растворяются
	// в фоне под текстом. Скорость: высокий приоритет — только первому постеру видимого
	// слайда (LCP), остальные 6 картинок ему не мешают. Без web-шрифтов: плотность даёт кегль, вес и трекинг.
	let { banner, active }: { banner: Banner; active: boolean } = $props();

	const posters = $derived(
		banner.slides
			.flatMap((s) => (s.image_url ? [{ url: s.image_url, title: s.title }] : []))
			.slice(0, 6)
	);
	/** Ступенька: постеры то выше, то ниже — живее ровного ряда. */
	const SHIFT = ['-6%', '5%', '-3%', '7%', '-5%', '3%'];
</script>

<div class="@container relative h-full w-full overflow-hidden bg-[#0c0b12] text-white">
	<!-- Свечение в цветах подборки: первый постер, сильно размытый. Без маски — только opacity. -->
	{#if posters[0]}
		<img
			src={imageAt(posters[0].url, 300)}
			alt=""
			class="absolute inset-0 h-full w-full scale-150 object-cover opacity-35 blur-3xl saturate-150"
			fetchpriority="low"
			loading={active ? 'eager' : 'lazy'}
			decoding="async"
		/>
	{/if}

	<div
		class="absolute inset-y-0 right-0 flex w-full items-center justify-end gap-2.5 pr-4 [perspective:1400px] @2xl:w-[60%] @2xl:gap-3.5 @2xl:pr-10"
		aria-hidden="true"
	>
		{#each posters as p, i (i)}
			<img
				src={imageAt(p.url, 342)}
				alt=""
				style:translate="0 {SHIFT[i]}"
				fetchpriority={active && i === 0 ? 'high' : 'low'}
				width="342"
				height="513"
				class="aspect-2/3 h-[70%] shrink-0 [transform:rotateY(-14deg)] rounded-lg object-cover shadow-[0_18px_40px_-10px_rgb(0_0_0/0.85)] ring-1 ring-white/12 @2xl:h-[78%] @2xl:rounded-xl"
				loading={active ? 'eager' : 'lazy'}
				decoding="async"
			/>
		{/each}
	</div>

	<!-- Постеры растворяются под текстом: слева сплошной фон, к середине — прозрачно. -->
	<div
		class="absolute inset-0 bg-linear-to-t from-[#0c0b12] via-[#0c0b12]/85 via-45% to-[#0c0b12]/10 @2xl:bg-linear-to-r @2xl:from-[#0c0b12] @2xl:via-[#0c0b12]/90 @2xl:via-40% @2xl:to-transparent @2xl:to-75%"
	></div>

	<div
		class="relative flex h-full flex-col justify-end px-[5cqw] pb-[5cqw] @2xl:w-[50%] @2xl:justify-center @2xl:pb-0"
	>
		{#if banner.subtitle}
			<p
				class="mb-[1.4cqw] flex items-center gap-2.5 text-[clamp(0.62rem,1.1cqw,0.78rem)] font-semibold tracking-[0.24em] text-white/65 uppercase"
			>
				<span class="h-px w-7 bg-primary"></span>{banner.subtitle}
			</p>
		{/if}
		<h2
			class="line-clamp-2 text-[clamp(1.35rem,4.6cqw,3rem)] leading-[1.04] font-extrabold tracking-[-0.025em] text-balance @2xl:text-[clamp(1.35rem,3.6cqw,3rem)]"
		>
			{banner.title}
		</h2>
		{#if banner.content_html}
			<BannerHtml
				html={banner.content_html}
				class="max-@md:hidden mt-[1.2cqw] line-clamp-2 max-w-md text-[clamp(0.78rem,1.5cqw,0.95rem)] text-white/70"
			/>
		{/if}
		<BannerButtons buttons={banner.buttons} light />
	</div>
</div>
