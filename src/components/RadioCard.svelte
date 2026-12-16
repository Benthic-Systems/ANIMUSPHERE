<script lang="ts">
  let {
    selected,
    title,
    description,
    onSelect,
  }: { selected: boolean; title: string; description: string; onSelect: () => void } = $props();
</script>

<button
  type="button"
  role="radio"
  aria-checked={selected}
  class="radio-card"
  class:selected
  onclick={onSelect}
>
  <span class="radio-card-title">{title}</span>
  <span class="radio-card-desc">{description}</span>
</button>
