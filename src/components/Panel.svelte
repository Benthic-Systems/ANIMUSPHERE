<script lang="ts">
  import type { Snippet } from 'svelte';
  import HelpTip from './HelpTip.svelte';
  let { title, help, helpId, children }: { title?: string; help?: string; helpId?: string; children: Snippet } = $props();
</script>

<section class="panel">
  {#if title}
    <div class="panel-title-row">
      <h2 class="panel-title">{title}</h2>
      {#if help && helpId}
        <HelpTip id={helpId} text={help} ariaLabel={`Help for ${title}`} />
      {/if}
    </div>
  {/if}
  {@render children()}
</section>
