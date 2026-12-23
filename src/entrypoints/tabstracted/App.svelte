<script lang="ts">
  import { init, refresh } from '$libF/middleware.svelte';
  import { MainView } from '$features/content-view';
  import Sidebar from '$features/sidebar';
  import TabDragProvider from '$features/tab-drag/TabDragProvider.svelte';
  import { MenuHandler } from '$features/ui/menu';
  import { Toaster } from 'svelte-sonner';


  init();
</script>
<svelte:head>
  <link rel="preconnect" href="https://fonts.googleapis.com" >
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="">
	<link href="https://fonts.googleapis.com/css2?family=Radio+Canada:wght@300;400;500;600;700&display=swap" rel="stylesheet">
	<link href="https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&display=swap" rel="stylesheet">
	<link href="https://fonts.googleapis.com/css2?family=Mukta+Malar:wght@300;400;500;600;700&display=swap" rel="stylesheet">
	<link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet">
	<link href="https://fonts.googleapis.com/css2?family=Sarala:wght@300;400;500;600;700&display=swap" rel="stylesheet">
	<link href="https://fonts.googleapis.com/css2?family=Onest:wght@300;400;500;600;700&display=swap" rel="stylesheet">
</svelte:head>
<svelte:window onfocus={refresh}></svelte:window>

<MenuHandler />
<Toaster position="bottom-right" style="font-family: var(--theme-font), system-ui, sans-serif" />
<TabDragProvider>
  <div class="layout">
    <Sidebar />
    <MainView />
  </div>
</TabDragProvider>

<style>
</style>
