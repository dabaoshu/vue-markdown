<template>
  <div class="container" :class="{ 'container--fluid': route.path === '/aichat' }">
    <h4 v-if="route.path !== '/aichat'">Vue Markdown Demo</h4>
    <router-view />
  </div>
</template>

<script lang="ts" setup>
  import { useRoute } from 'vue-router';

  /**
   * 根组件仅负责提供基础布局与路由出口。
   * 对话页按原型铺满内容区，不再套演示页的 1200 宽度。
   */
  const route = useRoute();
</script>

<style lang="scss">
  .container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 20px;
  }

  #app:has(.container--fluid) {
    width: 100%;
    max-width: none;
    padding: 0;
  }

  .container--fluid {
    max-width: none;
    width: 100%;
    height: 100vh;
    padding: 0;
  }

  h1 {
    margin-bottom: 20px;
    color: #333;
    text-align: center;
  }
</style>
