<script lang="ts">
  import { currentWorkspace, menuState, userSettings } from '$states';
  import { getPreview } from '$lib/preview-store';
  import { renderListState } from './states.svelte';

  const SHOW_DELAY = 400;
  const MARGIN = 4;

  let url: string | null = $state(null);
  let src: string | null = $state(null);
  let anchor: DOMRect | null = $state(null);
  let height: number = $state(0);

  let hovered: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  let withImage = $derived(userSettings.value.display.show_previews);
  let blocked = $derived(renderListState.dragging || renderListState.selecting || menuState.open);

  let top = $derived.by(() => {
    if (!anchor) return 0;
    const below = anchor.bottom + MARGIN;
    return below + height > window.innerHeight ? anchor.top - MARGIN - height : below;
  });

  function hide() {
    clearTimeout(timer);
    hovered = null;
    if (src) URL.revokeObjectURL(src);
    src = null;
    url = null;
  }

  async function show(target: HTMLElement) {
    const id = Number(target.closest<HTMLElement>('.item')!.dataset.id);
    const tab = currentWorkspace.value.tabs.find((t) => t.id === id);
    if (!tab) return;
    const image = withImage && await getPreview(tab.url).catch(() => undefined);
    // The pointer could have left while it loaded
    if (hovered !== target || blocked) return;
    anchor = target.getBoundingClientRect();
    url = tab.url;
    src = image ? URL.createObjectURL(image) : null;
  }

  function handlePointerOver(ev: PointerEvent) {
    // The image is for the whole tab, while the URL alone is only for its link
    const selector = withImage ? '.item[data-type="tab"]' : '.item[data-type="tab"] .tab-title';
    const target = (ev.target as Element).closest<HTMLElement>(selector);
    if (target === hovered) return;
    hide();
    if (!target || blocked) return;
    hovered = target;
    timer = setTimeout(() => show(target), SHOW_DELAY);
  }

  $effect(() => {
    if (blocked) hide();
  });
</script>

<svelte:document
  onpointerover={handlePointerOver}
  onpointerleave={hide}
  onpointerdown={hide}
  onscrollcapture={hide}
/>

{#if url && anchor}
  <div
    class="tab-preview"
    class:with-image={src}
    style:top="{top}px"
    style:left="{anchor.left}px"
    bind:offsetHeight={height}
  >
    {#if src}
      <img {src} alt="" />
    {/if}
    <div class="url">{url}</div>
  </div>
{/if}

<style>
  .tab-preview {
    position: fixed;
    z-index: 50;
    pointer-events: none;
    background: var(--theme-color-main-bg);
    border: 1px solid hsl(0 0% 0% / .25);
    box-shadow: var(--shadow-m);
    max-width: min(40rem, 60vw);
  }
  .tab-preview.with-image {
    width: 322px;
  }
  .url {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
    margin: .4rem .6rem;
    font-size: .75rem;
    line-height: 1.3;
  }
  img {
    display: block;
    width: 320px;
    max-height: 240px;
    object-fit: cover;
    object-position: top;
  }
</style>
