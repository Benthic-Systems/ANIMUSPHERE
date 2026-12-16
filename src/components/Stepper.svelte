<script lang="ts">
  let {
    label,
    labelPrefix = '',
    id,
    value,
    min,
    max,
    onChange,
    disabled = false,
  }: {
    label: string;
    /** Screen-reader-only prefix (e.g. "Plan B: ") so mirrored Plan B steppers never share Plan A's accessible name. */
    labelPrefix?: string;
    id: string;
    value: number;
    min: number;
    max: number;
    onChange: (next: number) => void;
    disabled?: boolean;
  } = $props();
</script>

<div class="field stepper-field">
  <span class="stepper-label" id={`${id}-label`}>{#if labelPrefix}<span class="visually-hidden">{labelPrefix}</span>{/if}{label}</span>
  <div class="stepper" role="group" aria-labelledby={`${id}-label`}>
    <button
      type="button"
      class="stepper-btn"
      disabled={disabled || value <= min}
      aria-label={`Decrease ${labelPrefix}${label}`}
      onclick={() => onChange(Math.max(min, value - 1))}>−</button>
    <span class="stepper-value tnum" aria-live="off">{value}</span>
    <button
      type="button"
      class="stepper-btn"
      disabled={disabled || value >= max}
      aria-label={`Increase ${labelPrefix}${label}`}
      onclick={() => onChange(Math.min(max, value + 1))}>+</button>
  </div>
</div>
