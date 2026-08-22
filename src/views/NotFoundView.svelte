<script>import { getContext } from 'svelte';import { APP_CONTEXT } from '../app/context.js';import AppShell from '../components/AppShell.svelte';const { router }=getContext(APP_CONTEXT);</script>
<AppShell><section class="panel empty"><p class="eyebrow">Not found</p><h1>This page is missing.</h1><a use:router.link class="button primary" href="/routines">Back to routines</a></section></AppShell>
