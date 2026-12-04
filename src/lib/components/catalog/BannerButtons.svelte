<script lang="ts">
	import type { BannerButton } from '#lib/catalog/banners.ts';
	import { isExternal } from '#lib/catalog/bannerHtml.ts';

	let { buttons, light = false }: { buttons: BannerButton[]; light?: boolean } = $props();

	// Компактно: primary/secondary — маленькие кнопки, ghost — просто ссылка со стрелкой.
	const STYLE: Record<BannerButton['style'], string> = {
		primary: 'btn btn-sm btn-primary',
		secondary: 'btn btn-sm btn-secondary',
		ghost: 'link text-sm font-medium link-hover opacity-90 hover:opacity-100 after:content-["_→"]'
	};
	// light — на тёмном баннере-витрине: главная кнопка белой «пилюлей», как у стримингов.
	const LIGHT: Record<BannerButton['style'], string> = {
		...STYLE,
		primary:
			'btn rounded-full border-0 bg-white px-6 font-semibold max-@2xl:btn-sm text-black shadow-lg hover:bg-white/90 after:content-["_→"]'
	};
	const styles = $derived(light ? LIGHT : STYLE);
</script>

{#if buttons.length}
	<div class="{light ? 'mt-[2cqw]' : 'mt-3'} flex flex-wrap items-center gap-x-4 gap-y-2">
		{#each buttons as b, i (i)}
			{#if isExternal(b.url)}
				<a href={b.url} target="_blank" rel="noopener" class={styles[b.style]}>{b.label}</a>
			{:else}
				<a href={b.url} class={styles[b.style]}>{b.label}</a>
			{/if}
		{/each}
	</div>
{/if}
