<script lang="ts">
  let { items }: { items: string[] } = $props();
</script>

<ul class="assumption-list">
  {#each items as item (item)}
    <li>{item}</li>
  {/each}
</ul>
