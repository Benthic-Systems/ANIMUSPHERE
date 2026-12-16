<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, children }: { title?: string; children: Snippet } = $props();
</script>

<section class="panel">
  {#if title}<h2 class="panel-title">{title}</h2>{/if}
  {@render children()}
</section>
