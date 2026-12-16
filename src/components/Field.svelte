<script lang="ts">
  import type { Snippet } from 'svelte';
  import HelpTip from './HelpTip.svelte';
  let {
    label,
    labelPrefix = '',
    id,
    hint,
    help,
    helpAriaLabel,
    error,
    children,
  }: { label: string; labelPrefix?: string; id: string; hint?: string; help?: string; helpAriaLabel?: string; error?: string; children: Snippet } = $props();
</script>

<div class="field">
  <div class="field-label-row">
    <label for={id}>{#if labelPrefix}<span class="visually-hidden">{labelPrefix}</span>{/if}{label}</label>
    {#if help}
      <HelpTip id={`${id}-help`} text={help} ariaLabel={helpAriaLabel ?? `Help for ${label}`} />
    {/if}
  </div>
  {@render children()}
  {#if hint}
    <p class="field-hint" id={`${id}-hint`}>{hint}</p>
  {/if}
  {#if error}
    <p class="field-error" id={`${id}-error`}>{error}</p>
  {/if}
</div>
