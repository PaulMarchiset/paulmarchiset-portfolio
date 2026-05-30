<script setup lang="ts">
import { useMenuStore } from '../../stores/menu'
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import gsap from 'gsap'

const menuStore = useMenuStore()
const route = useRoute()

// For a real navigation the menu closes in app.vue's page:finish hook, once the
// new page has loaded. Clicking the page you're already on triggers no
// navigation, so close the menu here instead.
const handleLinkClick = (path: string) => {
  if (route.path === path) menuStore.isOpen = false
}

onMounted(() => {
    const links = document.querySelectorAll('#menu a')
    links.forEach(link => {
        link.addEventListener('mouseenter', () => {
            gsap.to(link, { x: 5, duration: 0.2, ease: "cubic-bezier(0.83, 0, 0.29, 0.99)" })
        })
        link.addEventListener('mouseleave', () => {
            gsap.to(link, { x: 0, duration: 0.2, ease: "cubic-bezier(0.83, 0, 0.29, 0.99)" })
        })
    })
})

</script>


<template>
    <nav id="menu"
        class="menu h-screen w-full bg-(--main-white) flex flex-col justify-center gap-12 px-12 lg:px-24 lg:py-12 pb-0 lg:pb-0 capitalize fixed top-0 z-0 font-serif text-7xl font-light">
        <NuxtLink to="/project" aria-label="Go to projects" class=" w-fit" @click="handleLinkClick('/project')">works</NuxtLink>
        <NuxtLink to="/photo" aria-label="Go to photos" class=" w-fit" @click="handleLinkClick('/photo')">photos</NuxtLink>
        <NuxtLink to="/about" aria-label="Go to about" class="w-fit" @click="handleLinkClick('/about')">about</NuxtLink>
        <NuxtLink to="/contact" aria-label="Go to contact" class=" w-fit" @click="handleLinkClick('/contact')">contact</NuxtLink>
    </nav>
</template>