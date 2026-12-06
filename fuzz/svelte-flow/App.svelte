<!-- The provider the adapter hooks in Board.svelte reach the flow's store through. -->
<script lang="ts">
  import { SvelteFlowProvider } from "@xyflow/svelte";
  import Board from "./Board.svelte";
</script>

<SvelteFlowProvider>
  <Board />
</SvelteFlowProvider>
