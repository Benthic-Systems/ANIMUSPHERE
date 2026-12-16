<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, children }: { title?: string; children: Snippet } = $props();
</script>

<section class="panel">
  {#if title}<h3 class="panel-title">{title}</h3>{/if}
  {@render children()}
</section>
