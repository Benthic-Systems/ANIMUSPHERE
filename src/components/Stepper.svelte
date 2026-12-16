<script lang="ts">
  let {
    label,
    id,
    value,
    min,
    max,
    onChange,
    disabled = false,
  }: {
    label: string;
    id: string;
    value: number;
    min: number;
    max: number;
    onChange: (next: number) => void;
    disabled?: boolean;
  } = $props();
</script>

<div class="field stepper-field">
  <span class="stepper-label" id={`${id}-label`}>{label}</span>
  <div class="stepper" role="group" aria-labelledby={`${id}-label`}>
    <button
      type="button"
      class="stepper-btn"
      disabled={disabled || value <= min}
      aria-label={`Decrease ${label}`}
      onclick={() => onChange(Math.max(min, value - 1))}>−</button>
    <span class="stepper-value tnum" aria-live="off">{value}</span>
    <button
      type="button"
      class="stepper-btn"
      disabled={disabled || value >= max}
      aria-label={`Increase ${label}`}
      onclick={() => onChange(Math.min(max, value + 1))}>+</button>
  </div>
</div>
