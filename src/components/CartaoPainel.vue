<template>
  <section class="cartao">
    <header v-if="titulo || $slots.accoes" class="cartao-cab">
      <div class="col">
        <h3 class="cartao-titulo">{{ titulo }}</h3>
        <p v-if="subtitulo" class="cartao-sub">{{ subtitulo }}</p>
      </div>
      <div class="cartao-accoes"><slot name="accoes" /></div>
    </header>
    <div :class="{ 'cartao-corpo': !semPadding }"><slot /></div>
  </section>
</template>

<script setup>
defineProps({
  titulo: { type: String, default: '' },
  subtitulo: { type: String, default: '' },
  semPadding: { type: Boolean, default: false },
})
</script>
