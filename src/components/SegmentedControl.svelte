<script lang="ts">
  let {
    label,
    labelPrefix = '',
    id,
    options,
    value,
    onChange,
  }: {
    label: string;
    /** Screen-reader-only prefix (e.g. "Plan B: ") so mirrored Plan B groups never share Plan A's accessible name. */
    labelPrefix?: string;
    id: string;
    options: { value: string; label: string }[];
    value: string;
    onChange: (next: string) => void;
  } = $props();

  function onKeydown(e: KeyboardEvent) {
    const buttons = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    const idx = buttons.indexOf(e.target as HTMLButtonElement);
    if (idx < 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % buttons.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = buttons.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const target = buttons[nextIdx];
    onChange(options[nextIdx].value);
    target.focus();
  }
</script>

<div class="field">
  <span class="stepper-label" id={`${id}-label`}>{#if labelPrefix}<span class="visually-hidden">{labelPrefix}</span>{/if}{label}</span>
  <div class="segmented" role="radiogroup" tabindex={-1} aria-labelledby={`${id}-label`} onkeydown={onKeydown}>
    {#each options as opt (opt.value)}
      <button
        type="button"
        role="radio"
        aria-checked={value === opt.value}
        tabindex={value === opt.value ? 0 : -1}
        class="segmented-btn"
        class:selected={value === opt.value}
        onclick={() => onChange(opt.value)}>{opt.label}</button>
    {/each}
  </div>
</div>
