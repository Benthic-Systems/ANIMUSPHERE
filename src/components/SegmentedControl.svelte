<script lang="ts">
  let {
    label,
    options,
    value,
    onChange,
  }: {
    label: string;
    options: { value: string; label: string }[];
    value: string;
    onChange: (next: string) => void;
  } = $props();
</script>

<div class="field">
  <span class="stepper-label" id={`${label}-segment-label`}>{label}</span>
  <div class="segmented" role="radiogroup" aria-labelledby={`${label}-segment-label`}>
    {#each options as opt (opt.value)}
      <button
        type="button"
        role="radio"
        aria-checked={value === opt.value}
        class="segmented-btn"
        class:selected={value === opt.value}
        onclick={() => onChange(opt.value)}>{opt.label}</button>
    {/each}
  </div>
</div>
