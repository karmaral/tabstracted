<script lang="ts">
  interface Props {
    x: number;
    y: number;
    amount: number;
  };
  let { x, y, amount }: Props = $props();
</script>

<div class="drag-card" style:left="{x}px" style:top="{y}px">
  {amount} tab{amount === 1 ? '' : 's'}
</div>

<style>
  .drag-card {
    position: fixed;
    z-index: var(--z-modals);
    translate: .75rem .75rem;
    pointer-events: none;
    padding: .4rem .75rem;
    font-size: .85rem;
    background: var(--theme-color-main-bg);
    border: 1px solid hsl(0 0% 0% / .25);
    box-shadow: var(--shadow-m);
  }
</style>
