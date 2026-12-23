<template>
  <Teleport to="body">
    <transition name="modal-bounce" :duration="{ enter: 300, leave: 180 }">
      <div
        v-if="isOpen"
        class="fixed inset-0 top-0 left-0 right-0 bottom-0 w-screen h-screen min-h-screen z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 m-0"
        @click.self="cancelAction"
      >
        <div
          :class="[
            isDark
              ? 'bg-[#202124] border-[#3c4043] text-gray-100 shadow-2xl shadow-black/60'
              : 'bg-white border-[#dadce0] text-slate-800 shadow-2xl shadow-slate-900/20',
            'modal-card-animate w-full max-w-sm rounded-2xl border p-5 space-y-4'
          ]"
        >
          <div class="flex items-start gap-3">
            <div
              :class="
                isDanger
                  ? 'bg-red-500/15 text-red-500'
                  : 'bg-amber-400/20 text-amber-500'
              "
              class="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
            >
              <svg v-if="isDanger" class="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
              </svg>
              <svg v-else class="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <h3 class="text-sm font-semibold leading-snug">{{ title }}</h3>
              <p v-if="message" :class="isDark ? 'text-gray-400' : 'text-slate-600'" class="text-xs mt-1 leading-relaxed">
                {{ message }}
              </p>
            </div>
          </div>

          <div v-if="showInput">
            <textarea
              v-model="inputValue"
              rows="3"
              :placeholder="inputPlaceholder"
              :class="isDark
                ? 'bg-black/20 border-white/10 text-gray-100 placeholder-gray-500 focus:border-amber-400/60'
                : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-amber-500'"
              class="w-full p-2.5 rounded-xl border text-xs resize-none outline-none leading-relaxed transition-colors"
            ></textarea>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t" :class="isDark ? 'border-white/10' : 'border-slate-200'">
            <button
              @click="cancelAction"
              type="button"
              :class="isDark ? 'text-gray-300 hover:bg-white/10' : 'text-slate-600 hover:bg-black/5'"
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
            >
              {{ cancelText }}
            </button>
            <button
              @click="confirmAction"
              type="button"
              :class="
                isDanger
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-amber-400 hover:bg-amber-500 text-slate-950'
              "
              class="px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              {{ confirmText }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { useConfirm } from '../composables/useConfirm';

defineProps({
  isDark: {
    type: Boolean,
    default: false,
  },
});

const {
  isOpen,
  title,
  message,
  confirmText,
  cancelText,
  isDanger,
  showInput,
  inputValue,
  inputPlaceholder,
  confirmAction,
  cancelAction,
} = useConfirm();
</script>
