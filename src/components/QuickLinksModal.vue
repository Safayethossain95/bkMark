<template>
  <Teleport to="body">
    <transition name="modal-bounce" :duration="{ enter: 380, leave: 200 }">
      <div
        v-if="isQuickLinksModalOpen"
        class="fixed inset-0 top-0 left-0 right-0 bottom-0 w-screen h-screen min-h-screen z-[999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 m-0 overflow-y-auto"
        @click.self="closeModal"
      >
        <div
          :class="[
            isDark
              ? 'bg-[#202124] border-[#3c4043] text-gray-100 shadow-2xl shadow-black/60'
              : 'bg-white border-[#dadce0] text-slate-800 shadow-2xl shadow-slate-900/20',
            'modal-card-animate w-full max-w-lg rounded-2xl border p-4 sm:p-6 transition-all space-y-4 max-h-[90vh] overflow-y-auto my-auto'
          ]"
        >
          <!-- Header -->
          <div :class="isDark ? 'border-white/10' : 'border-slate-200'" class="flex items-center justify-between border-b pb-3">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-500 flex items-center justify-center flex-shrink-0">
                <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"/>
                </svg>
              </div>
              <div>
                <h3 class="text-sm sm:text-base font-semibold">Quick Links</h3>
                <p :class="isDark ? 'text-gray-400' : 'text-slate-500'" class="text-[11px]">
                  Custom speed-dial shortcuts (50x50px, corners rounded 30px)
                </p>
              </div>
            </div>

            <button
              @click="closeModal"
              type="button"
              :class="isDark ? 'text-gray-400 hover:text-gray-200 hover:bg-white/10' : 'text-slate-500 hover:text-slate-800 hover:bg-black/5'"
              class="w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer text-sm"
              title="Close"
            >
              ✕
            </button>
          </div>

          <!-- Add / Edit Form Card -->
          <div
            :class="isDark ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'"
            class="rounded-xl border p-3.5 space-y-3"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-amber-500 flex items-center gap-1.5">
                <span>{{ editingId ? '✏️ Edit Quick Link' : '➕ Add Quick Link' }}</span>
              </span>
              <span v-if="editingId" class="text-[11px] text-gray-400">Editing #{{ editingIndex + 1 }}</span>
            </div>

            <!-- Form Inputs -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <!-- URL Input -->
              <div>
                <label :class="isDark ? 'text-gray-300' : 'text-slate-600'" class="block text-[11px] font-medium mb-1">
                  Website URL *
                </label>
                <input
                  v-model="formUrl"
                  @blur="handleUrlBlur"
                  @keydown.enter.prevent="submitForm"
                  type="text"
                  placeholder="https://example.com"
                  :class="isDark ? 'bg-black/20 border-white/10 text-gray-100 placeholder-gray-500' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'"
                  class="w-full px-3 py-1.5 rounded-lg border text-xs outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <!-- Title Input -->
              <div>
                <label :class="isDark ? 'text-gray-300' : 'text-slate-600'" class="block text-[11px] font-medium mb-1">
                  Display Title *
                </label>
                <input
                  v-model="formTitle"
                  @keydown.enter.prevent="submitForm"
                  type="text"
                  placeholder="e.g. Gmail"
                  :class="isDark ? 'bg-black/20 border-white/10 text-gray-100 placeholder-gray-500' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'"
                  class="w-full px-3 py-1.5 rounded-lg border text-xs outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <!-- Icon Preview & Controls Row -->
            <div class="flex items-center gap-3 pt-1">
              <!-- 50x50 Icon Preview with 30px rounded corners -->
              <div class="flex flex-col items-center gap-1 flex-shrink-0">
                <div
                  class="w-[50px] h-[50px] overflow-hidden flex items-center justify-center border shadow-xs transition-all relative"
                  :class="isDark ? 'bg-[#2a2b2d] border-[#44484d]' : 'bg-white border-slate-300'"
                  style="border-radius: 30px; width: 50px; height: 50px;"
                >
                  <img
                    v-if="formIcon"
                    :src="formIcon"
                    alt="Preview"
                    class="w-[30px] h-[30px] object-contain"
                    @error="onFormIconError"
                  />
                  <div v-else class="text-[10px] text-gray-400 text-center px-1">
                    No Icon
                  </div>

                  <!-- Fetching Spinner Overlay -->
                  <div
                    v-if="isFetchingIconLocal"
                    class="absolute inset-0 bg-black/40 flex items-center justify-center"
                    style="border-radius: 30px;"
                  >
                    <svg class="animate-spin h-4 w-4 text-amber-400" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                    </svg>
                  </div>
                </div>
                <span class="text-[9px] text-gray-400">50x50 (r:30px)</span>
              </div>

              <!-- Icon Actions -->
              <div class="flex-1 space-y-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <!-- Auto-Fetch Button -->
                  <button
                    @click="fetchIconNow"
                    :disabled="!formUrl.trim() || isFetchingIconLocal"
                    type="button"
                    :class="[
                      isDark ? 'bg-white/10 hover:bg-white/20 text-gray-200' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200',
                      !formUrl.trim() || isFetchingIconLocal ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    ]"
                    class="px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition"
                  >
                    <svg class="w-3 h-3 fill-current text-amber-500" viewBox="0 0 24 24">
                      <path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z"/>
                    </svg>
                    <span>{{ isFetchingIconLocal ? 'Fetching...' : 'Fetch Icon' }}</span>
                  </button>

                  <!-- Upload Custom File -->
                  <label
                    :class="isDark ? 'bg-white/10 hover:bg-white/20 text-gray-200' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'"
                    class="px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition cursor-pointer"
                    title="Upload image from computer"
                  >
                    <svg class="w-3 h-3 fill-current text-blue-500" viewBox="0 0 24 24">
                      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>
                    </svg>
                    <span>Upload Image</span>
                    <input type="file" accept="image/*" class="hidden" @change="handleFileUpload" />
                  </label>

                  <!-- Clear Icon -->
                  <button
                    v-if="formIcon"
                    @click="formIcon = ''"
                    type="button"
                    :class="isDark ? 'text-gray-400 hover:text-red-400' : 'text-slate-400 hover:text-red-600'"
                    class="text-[11px] px-1.5 py-0.5 cursor-pointer transition"
                  >
                    Clear
                  </button>
                </div>
                <p :class="isDark ? 'text-gray-400' : 'text-slate-500'" class="text-[10px] leading-tight">
                  Icons are fetched once and saved locally in your browser storage.
                </p>
              </div>
            </div>

            <!-- Form Submit Buttons -->
            <div class="flex items-center justify-end gap-2 pt-1 border-t" :class="isDark ? 'border-white/10' : 'border-slate-200'">
              <button
                v-if="editingId"
                @click="cancelEditing"
                type="button"
                :class="isDark ? 'text-gray-400 hover:text-gray-200' : 'text-slate-500 hover:text-slate-800'"
                class="px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition"
              >
                Cancel
              </button>

              <button
                @click="submitForm"
                :disabled="!formUrl.trim()"
                type="button"
                :class="!formUrl.trim() ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-amber-500'"
                class="px-4 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-semibold text-xs transition"
              >
                {{ editingId ? 'Update Link' : 'Add Link' }}
              </button>
            </div>
          </div>

          <!-- Quick Links List -->
          <div class="space-y-2">
            <div class="flex items-center justify-between px-1">
              <span :class="isDark ? 'text-gray-300' : 'text-slate-700'" class="text-xs font-semibold">
                Current Shortcuts ({{ quickLinks.length }})
              </span>
              <button
                @click="handleReset"
                type="button"
                :class="isDark ? 'text-amber-400 hover:text-amber-300' : 'text-amber-700 hover:text-amber-800'"
                class="text-[11px] font-medium transition cursor-pointer"
              >
                Restore 7 Defaults
              </button>
            </div>

            <div
              v-if="quickLinks.length === 0"
              :class="isDark ? 'bg-white/5 text-gray-400' : 'bg-slate-50 text-slate-500'"
              class="p-4 rounded-xl text-center text-xs"
            >
              No quick links yet. Add one above!
            </div>

            <div
              v-else
              class="space-y-1.5 max-h-[260px] overflow-y-auto pr-1"
            >
              <div
                v-for="(item, idx) in quickLinks"
                :key="item.id"
                :class="[
                  editingId === item.id
                    ? isDark ? 'bg-amber-400/10 border-amber-400/50' : 'bg-amber-50 border-amber-300'
                    : isDark ? 'bg-[#2a2b2d] border-[#3c4043] hover:border-[#5f6368]' : 'bg-white border-slate-200 hover:border-slate-300',
                  'flex items-center gap-2.5 p-2 rounded-xl border transition-all shadow-2xs'
                ]"
              >
                <!-- 50x50 preview -->
                <div
                  class="w-[50px] h-[50px] overflow-hidden flex items-center justify-center border shadow-xs flex-shrink-0"
                  :class="isDark ? 'bg-[#202124] border-[#44484d]' : 'bg-white border-slate-200'"
                  style="border-radius: 30px; width: 50px; height: 50px;"
                >
                  <img
                    :src="item.icon"
                    :alt="item.title"
                    class="w-[30px] h-[30px] object-contain"
                    @error="onItemIconError($event, item)"
                  />
                </div>

                <!-- Info -->
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-semibold truncate">{{ item.title }}</span>
                  </div>
                  <p :class="isDark ? 'text-gray-400' : 'text-slate-500'" class="text-[11px] truncate font-mono">
                    {{ item.url }}
                  </p>
                </div>

                <!-- Reorder buttons -->
                <div class="flex items-center gap-0.5">
                  <button
                    @click="moveQuickLink(idx, idx - 1)"
                    :disabled="idx === 0"
                    type="button"
                    :class="[
                      idx === 0 ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer hover:bg-white/10 dark:hover:bg-white/10',
                      isDark ? 'text-gray-300' : 'text-slate-600'
                    ]"
                    class="p-1 rounded transition"
                    title="Move up"
                  >
                    ▲
                  </button>
                  <button
                    @click="moveQuickLink(idx, idx + 1)"
                    :disabled="idx === quickLinks.length - 1"
                    type="button"
                    :class="[
                      idx === quickLinks.length - 1 ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer hover:bg-white/10 dark:hover:bg-white/10',
                      isDark ? 'text-gray-300' : 'text-slate-600'
                    ]"
                    class="p-1 rounded transition"
                    title="Move down"
                  >
                    ▼
                  </button>
                </div>

                <!-- Action buttons -->
                <div class="flex items-center gap-1 flex-shrink-0">
                  <button
                    @click="startEditing(item, idx)"
                    type="button"
                    :class="isDark ? 'text-gray-300 hover:text-amber-400 hover:bg-white/10' : 'text-slate-600 hover:text-amber-600 hover:bg-black/5'"
                    class="p-1.5 rounded-lg transition cursor-pointer text-xs"
                    title="Edit shortcut"
                  >
                    ✏️
                  </button>
                  <button
                    @click="handleDeleteQuickLink(item.id)"
                    type="button"
                    :class="isDark ? 'text-gray-400 hover:text-red-400 hover:bg-red-500/10' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'"
                    class="p-1.5 rounded-lg transition cursor-pointer text-xs"
                    title="Delete shortcut"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Modal Footer -->
          <div :class="isDark ? 'border-white/10' : 'border-slate-200'" class="flex items-center justify-between pt-3 border-t">
            <span :class="isDark ? 'text-gray-400' : 'text-slate-500'" class="text-[11px]">
              Displayed between Search bar and Pinned bookmarks
            </span>
            <button
              @click="closeModal"
              type="button"
              class="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 font-semibold text-xs transition cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useQuickLinks } from '../composables/useQuickLinks';
import { askConfirm } from '../composables/useConfirm';

defineProps({
  isDark: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['toast']);

const {
  quickLinks,
  isQuickLinksModalOpen,
  closeQuickLinksModal,
  addQuickLink,
  updateQuickLink,
  deleteQuickLink,
  moveQuickLink,
  resetQuickLinks,
  fetchAndCacheIcon,
} = useQuickLinks();

const editingId = ref(null);
const editingIndex = ref(-1);
const formTitle = ref('');
const formUrl = ref('');
const formIcon = ref('');
const isFetchingIconLocal = ref(false);

function closeModal() {
  cancelEditing();
  closeQuickLinksModal();
}

function startEditing(item, idx) {
  editingId.value = item.id;
  editingIndex.value = idx;
  formTitle.value = item.title;
  formUrl.value = item.url;
  formIcon.value = item.icon;
}

function cancelEditing() {
  editingId.value = null;
  editingIndex.value = -1;
  formTitle.value = '';
  formUrl.value = '';
  formIcon.value = '';
  isFetchingIconLocal.value = false;
}

async function handleUrlBlur() {
  if (!formUrl.value.trim()) return;

  // Auto-fill title if empty
  if (!formTitle.value.trim()) {
    try {
      let raw = formUrl.value.trim();
      if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
      const host = new URL(raw).hostname.replace(/^www\./, '');
      const brand = host.split('.')[0];
      formTitle.value = brand.charAt(0).toUpperCase() + brand.slice(1);
    } catch (e) {}
  }

  // Auto-fetch icon only when adding a new entry
  if (!editingId.value && !formIcon.value) {
    await fetchIconNow();
  }
}

async function fetchIconNow() {
  if (!formUrl.value.trim()) return;
  isFetchingIconLocal.value = true;
  try {
    const iconUrl = await fetchAndCacheIcon(formUrl.value.trim());
    if (iconUrl) {
      formIcon.value = iconUrl;
    }
  } catch (e) {
    console.warn('Failed to fetch icon:', e);
  } finally {
    isFetchingIconLocal.value = false;
  }
}

function handleFileUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (evt) => {
    const dataUrl = evt.target?.result;
    if (!dataUrl || typeof dataUrl !== 'string') return;

    // Keep small SVGs as-is; resize raster images to 96x96 PNG so they always fit within Firestore's 1MB doc limit
    if (file.type === 'image/svg+xml') {
      formIcon.value = dataUrl;
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        const maxSize = 96;
        const scale = Math.min(1, maxSize / Math.max(img.width || maxSize, img.height || maxSize));
        const targetW = Math.max(1, Math.round((img.width || maxSize) * scale));
        const targetH = Math.max(1, Math.round((img.height || maxSize) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);
        formIcon.value = canvas.toDataURL('image/png');
      } catch (err) {
        formIcon.value = dataUrl;
      }
    };
    img.onerror = () => {
      formIcon.value = dataUrl;
    };
    img.src = dataUrl;
  };
  reader.readAsDataURL(file);
}

function onFormIconError() {
  // If icon failed to load, fallback to domain favicon
  if (formUrl.value.trim()) {
    try {
      const u = new URL(formUrl.value.startsWith('http') ? formUrl.value : `https://${formUrl.value}`);
      formIcon.value = `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=128`;
    } catch (e) {}
  }
}

function onItemIconError(e, item) {
  try {
    const u = new URL(item.url.startsWith('http') ? item.url : `https://${item.url}`);
    e.target.src = `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=128`;
  } catch (err) {}
}

async function submitForm() {
  if (!formUrl.value.trim()) return;

  // Auto-fetch icon only when adding a new entry
  if (!editingId.value && !formIcon.value) {
    await fetchIconNow();
  }

  if (editingId.value) {
    await updateQuickLink(editingId.value, {
      title: formTitle.value,
      url: formUrl.value,
      icon: formIcon.value,
    });
    emit('toast', 'Quick link updated');
  } else {
    await addQuickLink({
      title: formTitle.value,
      url: formUrl.value,
      icon: formIcon.value,
    });
    emit('toast', 'Quick link added');
  }

  cancelEditing();
}

function handleDeleteQuickLink(id) {
  deleteQuickLink(id);
  emit('toast', 'Quick link deleted');
}

async function handleReset() {
  const confirmed = await askConfirm({
    title: 'Restore Defaults',
    message: 'Restore the default 7 quick links (Gmail, YouTube, GitHub, Gemini, Facebook, Keep, Sheets)?',
    confirmText: 'Restore',
    danger: false,
  });
  if (confirmed) {
    resetQuickLinks();
    cancelEditing();
    emit('toast', 'Restored default quick links');
  }
}
</script>
