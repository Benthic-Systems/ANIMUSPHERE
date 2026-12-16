<script lang="ts">
  import type { Snippet } from 'svelte';
  let {
    label,
    id,
    hint,
    error,
    children,
  }: { label: string; id: string; hint?: string; error?: string; children: Snippet } = $props();
</script>

<div class="field">
  <label for={id}>{label}</label>
  {@render children()}
  {#if hint}
    <p class="field-hint" id={`${id}-hint`}>{hint}</p>
  {/if}
  {#if error}
    <p class="field-error" id={`${id}-error`}>{error}</p>
  {/if}
</div>
