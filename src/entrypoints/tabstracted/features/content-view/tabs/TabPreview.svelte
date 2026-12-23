<script lang="ts">
  import { currentWorkspace, menuState, userSettings } from '$states';
  import { getPreview } from '$lib/preview-store';
  import { renderListState } from './states.svelte';

  const SHOW_DELAY = 400;
  const MARGIN = 4;

  let src: string | null = $state(null);
  let anchor: DOMRect | null = $state(null);
  let height: number = $state(0);

  let hovered: Element | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  let enabled = $derived(userSettings.value.display.show_previews);
  let blocked = $derived(renderListState.dragging || menuState.open);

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
  }

  async function show(item: HTMLElement) {
    const tab = currentWorkspace.value.tabs.find((t) => t.id === Number(item.dataset.id));
    const image = tab && await getPreview(tab.url).catch(() => undefined);
    // The pointer could have left while it loaded
    if (!image || hovered !== item || blocked) return;
    anchor = item.getBoundingClientRect();
    src = URL.createObjectURL(image);
  }

  function handlePointerOver(ev: PointerEvent) {
    const item = (ev.target as Element).closest<HTMLElement>('.item[data-type="tab"]');
    if (item === hovered) return;
    hide();
    if (!item || !enabled || blocked) return;
    hovered = item;
    timer = setTimeout(() => show(item), SHOW_DELAY);
  }

  $effect(() => {
    if (!enabled || blocked) hide();
  });
</script>

<svelte:document
  onpointerover={handlePointerOver}
  onpointerleave={hide}
  onpointerdown={hide}
  onscrollcapture={hide}
/>

{#if src && anchor}
  <div
    class="tab-preview"
    style:top="{top}px"
    style:left="{anchor.left}px"
    bind:offsetHeight={height}
  >
    <img {src} alt="" />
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
  }
  img {
    display: block;
    width: 320px;
    max-height: 240px;
    object-fit: cover;
    object-position: top;
  }
</style>
