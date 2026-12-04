<script setup lang="ts">
// Any address the site doesn't have shows <NotFound>, which sends a real 404.
// Redirecting it to the homepage looked like a "soft 404" to search engines,
// which then kept old addresses around instead of dropping them.
definePageMeta({
  theme: "light",
})
</script>

<template>
  <NotFound />
</template>
