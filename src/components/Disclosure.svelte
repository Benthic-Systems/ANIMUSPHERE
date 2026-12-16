<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<details class="disclosure">
  <summary>{title}</summary>
  <div class="disclosure-body">
    {@render children()}
  </div>
</details>
