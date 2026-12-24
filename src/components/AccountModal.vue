<script setup>
import { computed, ref, watch } from "vue";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";

const props = defineProps({
  open: Boolean,
  authUser: Object,
  bookmarks: {
    type: Array,
    default: () => [],
  },
  friends: {
    type: Array,
    default: () => [],
  },
  friendsLoading: Boolean,
  friendRequests: {
    type: Array,
    default: () => [],
  },
  requestsLoading: Boolean,
  friendEmail: String,
  shareEmail: String,
  selectedBookmarkId: [String, Number, null],
  actionError: String,
  actionSuccess: String,
  isDark: Boolean,
});

const emit = defineEmits([
  "close",
  "logout",
  "update:friendEmail",
  "update:shareEmail",
  "update:selectedBookmarkId",
  "add-friend",
  "remove-friend",
  "approve-request",
  "delete-request",
  "share-bookmark",
  "publish-public",
]);

const activeTab = ref("share");
const bookmarkSearch = ref("");
const isBookmarkPickerOpen = ref(false);
const linkCopied = ref(false);
const avatarLoadFailed = ref(false);
const shareMode = ref("friend"); // 'friend' | 'public'
const publicShareMessage = ref("");

const SUPER_ADMIN_EMAIL = "safayet.hossain95@gmail.com";
const isSuperAdmin = computed(() => {
  return (props.authUser?.email || "").trim().toLowerCase() === SUPER_ADMIN_EMAIL;
});

const loginLogs = ref([]);
const loginLogsLoading = ref(false);
const loginLogsError = ref("");

async function loadLoginLogs() {
  if (!isSuperAdmin.value) return;
  loginLogsLoading.value = true;
  loginLogsError.value = "";
  try {
    let snap;
    try {
      const q = query(
        collection(db, "loginLogs"),
        orderBy("timestamp", "desc"),
        limit(100)
      );
      snap = await getDocs(q);
    } catch (orderErr) {
      const fallbackQ = query(collection(db, "loginLogs"), limit(100));
      snap = await getDocs(fallbackQ);
    }
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    items.sort((a, b) => {
      const tA = a.timestamp?.seconds ? a.timestamp.seconds * 1000 : new Date(a.timestamp || 0).getTime();
      const tB = b.timestamp?.seconds ? b.timestamp.seconds * 1000 : new Date(b.timestamp || 0).getTime();
      return tB - tA;
    });
    loginLogs.value = items;
  } catch (err) {
    console.error("Failed to load login logs:", err);
    loginLogsError.value = "Failed to load login logs.";
  } finally {
    loginLogsLoading.value = false;
  }
}

function formatLogTime(ts) {
  if (!ts) return "Unknown time";
  const ms = ts?.seconds ? ts.seconds * 1000 : new Date(ts).getTime();
  if (!ms || Number.isNaN(ms)) return "Unknown time";
  return new Date(ms).toLocaleString();
}

function formatDevice(ua) {
  if (!ua) return "Unknown device";
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  if (/windows/i.test(ua)) return "Windows";
  if (/macintosh|mac os/i.test(ua)) return "macOS";
  if (/linux/i.test(ua)) return "Linux";
  return "Browser";
}

const userAvatarUrl = computed(() => {
  if (props.authUser?.photoURL) {
    return props.authUser.photoURL;
  }
  const providerPhoto = props.authUser?.providerData?.find((p) => p?.photoURL)?.photoURL;
  if (providerPhoto) {
    return providerPhoto;
  }
  if (props.authUser?.email) {
    return `https://unavatar.io/${encodeURIComponent(props.authUser.email.trim())}?fallback=false`;
  }
  return null;
});

watch(
  () => props.authUser?.email,
  () => {
    avatarLoadFailed.value = false;
  }
);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      bookmarkSearch.value = "";
      isBookmarkPickerOpen.value = false;
      linkCopied.value = false;
      if (props.selectedBookmarkId) {
        activeTab.value = "share";
      }
    }
  },
);

watch(
  () => props.selectedBookmarkId,
  (newId) => {
    if (newId) {
      activeTab.value = "share";
    }
  },
);

const domainCache = new Map();
function domain(link) {
  if (!link) return "";
  if (domainCache.has(link)) return domainCache.get(link);
  try {
    const raw = link.startsWith("http") ? link : `https://${link}`;
    const d = new URL(raw).hostname.replace(/^www\./, "");
    domainCache.set(link, d);
    return d;
  } catch (e) {
    domainCache.set(link, link);
    return link;
  }
}

const faviconCache = new Map();
function favicon(link) {
  if (!link) return "";
  if (faviconCache.has(link)) return faviconCache.get(link);
  const d = domain(link);
  const url = d ? `https://www.google.com/s2/favicons?domain=${d}&sz=64` : "";
  faviconCache.set(link, url);
  return url;
}

const selectedBookmark = computed(() => {
  if (!props.selectedBookmarkId) return null;
  return (
    props.bookmarks.find(
      (b) => String(b.id) === String(props.selectedBookmarkId),
    ) || null
  );
});

const filteredShareBookmarks = computed(() => {
  if (!bookmarkSearch.value.trim()) return props.bookmarks;
  const q = bookmarkSearch.value.toLowerCase().trim();
  return props.bookmarks.filter(
    (b) =>
      (b.name || "").toLowerCase().includes(q) ||
      (b.folderName || "").toLowerCase().includes(q) ||
      (b.link || "").toLowerCase().includes(q),
  );
});

function selectBookmark(bookmark) {
  emit("update:selectedBookmarkId", bookmark.id);
  isBookmarkPickerOpen.value = false;
  bookmarkSearch.value = "";
}

function clearSelectedBookmark() {
  emit("update:selectedBookmarkId", null);
  isBookmarkPickerOpen.value = false;
}

function updateFriendEmail(e) {
  emit("update:friendEmail", e.target.value);
}

function updateShareEmail(e) {
  emit("update:shareEmail", e.target.value);
}

function selectFriendForShare(email) {
  emit("update:shareEmail", email || "");
}

function quickShareWithFriend(friend) {
  emit("update:shareEmail", friend.email);
  activeTab.value = "share";
}

async function copySelectedLink() {
  const linkToCopy = selectedBookmark.value?.link;
  if (!linkToCopy) return;
  try {
    await navigator.clipboard.writeText(linkToCopy);
    linkCopied.value = true;
    setTimeout(() => {
      linkCopied.value = false;
    }, 2200);
  } catch (e) {}
}
</script>

<template>
  <div v-if="open" class="w-full max-w-6xl mx-auto space-y-6 font-google">
    <!-- Clean Google / Chrome Settings Page Header -->
    <header
      class="flex flex-wrap items-center justify-between gap-4 pb-2 select-none"
    >
          <div class="flex items-center gap-3.5 min-w-0">
            <div
              class="h-11 w-11 rounded-full flex items-center justify-center flex-shrink-0 text-sm font-semibold bg-[#1a73e8] dark:bg-[#8ab4f8] text-white dark:text-[#202124] shadow-xs overflow-hidden ring-2 ring-black/5 dark:ring-white/10"
            >
              <img
                v-if="userAvatarUrl && !avatarLoadFailed"
                :src="userAvatarUrl"
                alt="Profile photo"
                class="w-full h-full object-cover rounded-full"
                referrerpolicy="no-referrer"
                @error="avatarLoadFailed = true"
              />
              <span v-else>
                {{ authUser?.email ? authUser.email.charAt(0).toUpperCase() : "G" }}
              </span>
            </div>
            <div class="min-w-0">
              <h1
                class="text-lg sm:text-xl font-semibold tracking-tight text-[#202124] dark:text-[#e8eaed] truncate"
              >
                <span v-if="activeTab === 'share' && selectedBookmark">
                  Share "{{ selectedBookmark.name }}"
                </span>
                <span v-else-if="activeTab === 'share'">
                  Share & Publish
                </span>
                <span v-else-if="activeTab === 'friends'">
                  Collaborators & Friends
                </span>
                <span v-else-if="activeTab === 'log'">
                  Security & Login Logs
                </span>
                <span v-else>Account Settings</span>
              </h1>
              <p
                class="text-xs text-[#5f6368] dark:text-[#9aa0a6] truncate max-w-[260px] sm:max-w-md"
              >
                {{ authUser?.email }}
              </p>
            </div>
          </div>

          <button
            @click="$emit('close')"
            type="button"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border border-[#dadce0] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] text-[#3c4043] dark:text-[#e8eaed] hover:bg-[#f1f3f4] dark:hover:bg-[#3c4043]/60 transition cursor-pointer"
            aria-label="Back to Bookmarks"
          >
            <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
            </svg>
            <span>Back to Bookmarks</span>
          </button>
        </header>

        <!-- Clean Underline Navigation Tabs -->
        <nav
          class="flex items-center gap-1 sm:gap-2 border-b border-[#dadce0] dark:border-[#3c4043] overflow-x-auto"
          aria-label="Settings sections"
        >
            <button
              @click="activeTab = 'share'"
              type="button"
              :class="
                activeTab === 'share'
                  ? 'border-[#1a73e8] dark:border-[#8ab4f8] text-[#1a73e8] dark:text-[#8ab4f8] font-semibold'
                  : 'border-transparent text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#202124] dark:hover:text-white font-medium hover:bg-black/5 dark:hover:bg-white/5'
              "
              class="inline-flex items-center gap-2 border-b-2 py-2.5 px-4 text-xs sm:text-sm transition cursor-pointer whitespace-nowrap"
            >
              <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24">
                <path
                  d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z"
                />
              </svg>
              <span>Share</span>
            </button>

            <button
              @click="activeTab = 'friends'"
              type="button"
              :class="
                activeTab === 'friends'
                  ? 'border-[#1a73e8] dark:border-[#8ab4f8] text-[#1a73e8] dark:text-[#8ab4f8] font-semibold'
                  : 'border-transparent text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#202124] dark:hover:text-white font-medium hover:bg-black/5 dark:hover:bg-white/5'
              "
              class="inline-flex items-center gap-2 border-b-2 py-2.5 px-4 text-xs sm:text-sm transition cursor-pointer whitespace-nowrap"
            >
              <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24">
                <path
                  d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
                />
              </svg>
              <span>Friends</span>
              <span
                v-if="friendRequests.length > 0"
                class="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#d93025] text-white px-1 text-[9px] font-bold"
              >
                {{ friendRequests.length }}
              </span>
            </button>

            <button
              @click="activeTab = 'profile'"
              type="button"
              :class="
                activeTab === 'profile'
                  ? 'border-[#1a73e8] dark:border-[#8ab4f8] text-[#1a73e8] dark:text-[#8ab4f8] font-semibold'
                  : 'border-transparent text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#202124] dark:hover:text-white font-medium hover:bg-black/5 dark:hover:bg-white/5'
              "
              class="inline-flex items-center gap-2 border-b-2 py-2.5 px-4 text-xs sm:text-sm transition cursor-pointer whitespace-nowrap"
            >
              <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24">
                <path
                  d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"
                />
              </svg>
              <span>Account</span>
            </button>

            <button
              v-if="isSuperAdmin"
              @click="
                activeTab = 'log';
                loadLoginLogs();
              "
              type="button"
              :class="
                activeTab === 'log'
                  ? 'border-[#1a73e8] dark:border-[#8ab4f8] text-[#1a73e8] dark:text-[#8ab4f8] font-semibold'
                  : 'border-transparent text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#202124] dark:hover:text-white font-medium hover:bg-black/5 dark:hover:bg-white/5'
              "
              class="inline-flex items-center gap-2 border-b-2 py-2.5 px-4 text-xs sm:text-sm transition cursor-pointer whitespace-nowrap"
            >
              <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24">
                <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"/>
              </svg>
              <span>Log</span>
            </button>
        </nav>

        <!-- Page Body Content -->
        <div class="space-y-5">
          <!-- Google Status Alert Banners -->
          <div
            v-if="actionError"
            class="flex items-start gap-2.5 rounded-lg border border-[#f28b82]/50 bg-[#fce8e6] dark:bg-[#4a2422]/60 p-3 text-xs text-[#d93025] dark:text-[#f28b82] font-medium leading-relaxed"
          >
            <svg
              class="h-4 w-4 flex-shrink-0 fill-current mt-0.5"
              viewBox="0 0 24 24"
            >
              <path
                d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"
              />
            </svg>
            <span class="flex-1">{{ actionError }}</span>
          </div>

          <div
            v-else-if="actionSuccess"
            class="flex items-start gap-2.5 rounded-lg border border-[#a8dab5]/50 bg-[#e6f4ea] dark:bg-[#234024]/60 p-3 text-xs text-[#137333] dark:text-[#81c995] font-medium leading-relaxed"
          >
            <svg
              class="h-4 w-4 flex-shrink-0 fill-current mt-0.5"
              viewBox="0 0 24 24"
            >
              <path
                d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"
              />
            </svg>
            <span class="flex-1">{{ actionSuccess }}</span>
          </div>

          <!-- TAB 1: SHARE BOOKMARK (Google Keep / Chrome Settings 2-Column Layout) -->
          <div v-if="activeTab === 'share'" class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <!-- Left Column: Bookmark Selection Panel -->
            <div
              class="lg:col-span-6 rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] overflow-hidden"
            >
              <div class="px-6 pt-5 pb-3.5 flex items-center justify-between gap-3">
                <span
                  class="text-[11px] font-bold uppercase tracking-[0.08em] text-[#5f6368] dark:text-[#9aa0a6]"
                >
                  Bookmarks to Share
                </span>
                <span
                  v-if="bookmarks.length > 0"
                  class="text-xs text-[#5f6368] dark:text-[#9aa0a6] whitespace-nowrap"
                >
                  <strong class="text-[#202124] dark:text-[#e8eaed]">{{ bookmarks.length }}</strong> in collection
                </span>
              </div>

              <!-- Selected Bookmark Keep Card -->
              <div
                v-if="selectedBookmark"
                class="flex items-center justify-between gap-3 rounded-md border border-[#dadce0] dark:border-[#3c4043] bg-white dark:bg-[#202124] p-2.5 shadow-none"
              >
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    class="h-7 w-7 flex-shrink-0 flex items-center justify-center rounded bg-[#f1f3f4] dark:bg-[#303134] overflow-hidden border border-[#dadce0]/50 dark:border-white/5"
                  >
                    <img
                      :src="favicon(selectedBookmark.link)"
                      alt="icon"
                      class="h-4 w-4 object-contain"
                      loading="lazy"
                    />
                  </div>
                  <div class="min-w-0 flex-1">
                    <p
                      class="truncate text-xs font-semibold text-[#202124] dark:text-[#e8eaed]"
                    >
                      {{ selectedBookmark.name }}
                    </p>
                    <p
                      class="truncate text-[11px] text-[#5f6368] dark:text-[#9aa0a6] mt-0.5"
                    >
                      {{ domain(selectedBookmark.link) }}
                      <span class="mx-1">•</span>
                      <span
                        class="inline-block px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 font-medium text-[10px]"
                      >
                        #{{ selectedBookmark.folderName || "General" }}
                      </span>
                    </p>
                  </div>
                </div>

                <div class="flex items-center gap-1 flex-shrink-0">
                  <button
                    @click="isBookmarkPickerOpen = !isBookmarkPickerOpen"
                    type="button"
                    class="rounded-md border border-[#dadce0] dark:border-[#5f6368] px-2.5 py-1 text-xs text-[#1a73e8] dark:text-[#8ab4f8] hover:bg-[#1a73e8]/5 dark:hover:bg-[#8ab4f8]/10 transition font-medium cursor-pointer"
                  >
                    Change
                  </button>
                  <button
                    @click="clearSelectedBookmark"
                    type="button"
                    class="h-7 w-7 rounded-md flex items-center justify-center text-[#5f6368] dark:text-[#9aa0a6] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                    title="Clear selection"
                  >
                    <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                      <path
                        d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                      />
                    </svg>
                  </button>
                </div>
              </div>

              <!-- Empty selection or Change picker -->
              <div
                v-if="!selectedBookmark || isBookmarkPickerOpen"
                class="space-y-3 px-5 pb-4"
              >
                <div class="relative">
                  <svg
                    class="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5f6368] dark:text-[#9aa0a6]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m16 16 4 4" />
                  </svg>
                  <input
                    v-model="bookmarkSearch"
                    type="text"
                    placeholder="Search your bookmarks..."
                    class="w-full h-[46px] rounded-[12px] border border-[#dadce0] dark:border-[#5f6368] bg-white dark:bg-[#202124] pl-10 pr-3.5 text-sm text-[#202124] dark:text-[#e8eaed] placeholder-[#9aa0a6] dark:placeholder-[#5f6368] outline-none transition focus:border-[#1a73e8] dark:focus:border-[#8ab4f8] focus:ring-3 focus:ring-[#1a73e8]/15"
                  />
                </div>

                <div
                  class="max-h-[460px] overflow-y-auto space-y-1 pr-1"
                >
                  <div
                    v-if="filteredShareBookmarks.length === 0"
                    class="py-8 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
                  >
                    No bookmarks match your search.
                  </div>
                  <div
                    v-for="bookmark in filteredShareBookmarks"
                    :key="bookmark.id"
                    @click="selectBookmark(bookmark)"
                    class="flex items-center gap-3 rounded-[13px] border p-3 transition cursor-pointer"
                    :class="
                      String(selectedBookmarkId) === String(bookmark.id)
                        ? 'bg-[#f1f6fe] dark:bg-[#1a73e8]/15 border-[#b8d1fb] dark:border-[#8ab4f8]/40'
                        : 'border-transparent hover:bg-[#f8fafd] dark:hover:bg-[#303134]/60'
                    "
                  >
                    <div
                      class="w-[38px] h-[38px] flex-shrink-0 flex items-center justify-center rounded-[11px] bg-[#f1f3f4] dark:bg-white/10 overflow-hidden"
                    >
                      <img
                        :src="favicon(bookmark.link)"
                        alt="icon"
                        class="w-[21px] h-[21px] object-contain"
                        loading="lazy"
                      />
                    </div>
                    <div class="min-w-0 flex-1">
                      <p
                        class="truncate text-sm font-semibold text-[#202124] dark:text-[#e8eaed]"
                      >
                        {{ bookmark.name }}
                      </p>
                      <p
                        class="truncate text-xs text-[#5f6368] dark:text-[#9aa0a6] mt-0.5"
                      >
                        {{ domain(bookmark.link) }}
                      </p>
                    </div>
                    <span
                      class="text-[11px] text-[#5f6368] dark:text-[#9aa0a6] bg-[#f1f3f4] dark:bg-white/10 rounded-full px-2.5 py-1 whitespace-nowrap flex-shrink-0"
                    >
                      #{{ bookmark.folderName || "General" }}
                    </span>
                    <span
                      class="w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 text-[11px] transition"
                      :class="
                        String(selectedBookmarkId) === String(bookmark.id)
                          ? 'bg-[#1a73e8] border-[#1a73e8] text-white'
                          : 'border-[#bdc1c6] dark:border-[#5f6368] text-transparent'
                      "
                    >
                      ✓
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Right Column: Share Mode, Recipients / Message & Actions -->
            <div class="lg:col-span-6 space-y-4">
              <!-- 2. Share Mode Toggle (Friend vs Public) -->
              <div
                class="grid grid-cols-2 gap-1 p-1.5 rounded-[14px] bg-[#eef0f2] dark:bg-[#303134] border border-[#e0e3e7] dark:border-[#3c4043]"
              >
                <button
                  @click="shareMode = 'friend'"
                  type="button"
                  :class="
                    shareMode === 'friend'
                      ? 'bg-white dark:bg-[#202124] text-[#1a73e8] dark:text-[#8ab4f8] shadow-xs font-semibold'
                      : 'text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#202124] dark:hover:text-white font-semibold'
                  "
                  class="py-2.5 px-3 rounded-[10px] text-[13px] transition cursor-pointer"
                >
                  Send to a friend
                </button>
                <button
                  @click="shareMode = 'public'"
                  type="button"
                  :class="
                    shareMode === 'public'
                      ? 'bg-white dark:bg-[#202124] text-[#1a73e8] dark:text-[#8ab4f8] shadow-xs font-semibold'
                      : 'text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#202124] dark:hover:text-white font-semibold'
                  "
                  class="py-2.5 px-3 rounded-[10px] text-[13px] transition cursor-pointer"
                >
                  Public share · Feed
                </button>
              </div>

            <!-- 2a. Recipient Input & Collaborator Selection (Friend Mode) -->
            <div
              v-if="shareMode === 'friend'"
              class="rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] p-5 space-y-4"
            >
              <span
                class="text-[12px] font-bold uppercase tracking-[0.07em] text-[#5f6368] dark:text-[#9aa0a6] block"
              >
                Add People & Collaborators
              </span>

              <!-- Quick Friends Chips -->
              <div v-if="friends.length > 0">
                <p
                  class="text-[13px] text-[#5f6368] dark:text-[#9aa0a6] mb-2.5"
                >
                  Connected friends
                </p>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="friend in friends"
                    :key="friend.uid"
                    @click="selectFriendForShare(friend.email)"
                    type="button"
                    class="inline-flex items-center gap-2 rounded-[9px] border px-2.5 py-1.5 text-xs transition cursor-pointer"
                    :class="
                      shareEmail?.toLowerCase() === friend.email?.toLowerCase()
                        ? 'border-[#1a73e8] bg-[#e8f0fe] dark:bg-[#1a73e8]/20 text-[#174ea6] dark:text-[#8ab4f8] font-semibold'
                        : 'border-[#dadce0] dark:border-[#5f6368] bg-white dark:bg-[#202124] text-[#3c4043] dark:text-[#e8eaed] hover:border-[#9bbcf3] hover:bg-[#f8fbff] dark:hover:bg-[#303134]'
                    "
                  >
                    <span
                      class="h-5 w-5 rounded-[6px] bg-[#fbbc04] text-white flex items-center justify-center text-[10px] font-bold"
                    >
                      {{ friend.email?.charAt(0).toUpperCase() }}
                    </span>
                    <span>{{ friend.email }}</span>
                  </button>
                </div>
              </div>

              <!-- Recipient Email Input -->
              <div class="relative">
                <input
                  :value="shareEmail"
                  @input="updateShareEmail"
                  type="email"
                  placeholder="Add an email address"
                  class="w-full h-[46px] rounded-[11px] border border-[#dadce0] dark:border-[#5f6368] bg-white dark:bg-[#202124] px-3.5 text-xs sm:text-sm text-[#202124] dark:text-[#e8eaed] placeholder-[#9aa0a6] dark:placeholder-[#5f6368] outline-none transition focus:border-[#1a73e8] dark:focus:border-[#8ab4f8] focus:ring-3 focus:ring-[#1a73e8]/15"
                />
              </div>
            </div>

            <!-- 2b. Public Share Message Input (Public Mode) -->
            <div
              v-else
              class="rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] p-5 space-y-3"
            >
              <span
                class="text-[12px] font-bold uppercase tracking-[0.07em] text-[#5f6368] dark:text-[#9aa0a6] block"
              >
                Public Feed Message
              </span>
              <textarea
                v-model="publicShareMessage"
                rows="3"
                placeholder="Say something about this bookmark..."
                class="w-full rounded-[11px] border border-[#dadce0] dark:border-[#5f6368] bg-white dark:bg-[#202124] px-3.5 py-2.5 text-xs sm:text-sm text-[#202124] dark:text-[#e8eaed] placeholder-[#9aa0a6] dark:placeholder-[#5f6368] outline-none transition resize-none focus:border-[#1a73e8] dark:focus:border-[#8ab4f8] focus:ring-3 focus:ring-[#1a73e8]/15"
              ></textarea>
            </div>

            <!-- 3. General Access Info Note (Keep Minimal) -->
            <div
              class="flex items-start gap-2.5 rounded-lg border border-[#dadce0] dark:border-[#3c4043] bg-white dark:bg-[#202124] p-3 text-xs text-[#5f6368] dark:text-[#9aa0a6]"
            >
              <div
                class="h-6 w-6 rounded bg-amber-400/15 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 mt-0.5"
              >
                <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"
                  />
                </svg>
              </div>
              <div v-if="shareMode === 'friend'">
                <p class="font-medium text-[#202124] dark:text-[#e8eaed]">
                  Shared directly to friend's bk Keep Bookmarks
                </p>
                <p class="mt-0.5 text-[11px] leading-relaxed">
                  The recipient will see this bookmark inside their "Shared with
                  Me" label with your sender note.
                </p>
              </div>
              <div v-else>
                <p class="font-medium text-[#202124] dark:text-[#e8eaed]">
                  Published to Public Feed
                </p>
                <p class="mt-0.5 text-[11px] leading-relaxed">
                  Anyone on bkKeep will be able to view this bookmark and your
                  message in the Public Feed.
                </p>
              </div>
            </div>

            <!-- Bottom Action Footer -->
            <div
              class="flex items-center justify-between pt-2.5 border-t border-[#dadce0] dark:border-[#3c4043]"
            >
              <!-- Copy Link Button (Keep Style) -->
              <button
                @click="copySelectedLink"
                :disabled="!selectedBookmark?.link"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-md border border-[#dadce0] dark:border-[#5f6368] hover:bg-[#f1f3f4] dark:hover:bg-[#303134] text-[#1a73e8] dark:text-[#8ab4f8] px-3.5 py-1.5 text-xs font-medium transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                  <path
                    d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z"
                  />
                </svg>
                <span>{{ linkCopied ? "Link Copied!" : "Copy link" }}</span>
              </button>

              <!-- Send / Publish Button (Google Keep Style Solid Button) -->
              <button
                v-if="shareMode === 'friend'"
                @click="$emit('share-bookmark')"
                :disabled="!selectedBookmarkId || !shareEmail?.trim()"
                type="button"
                class="inline-flex items-center justify-center gap-2 rounded-md bg-[#1a73e8] hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:hover:bg-[#93bbf9] text-white dark:text-[#202124] px-5 py-1.5 text-xs font-semibold shadow-none transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Send Bookmark</span>
                <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </button>
              <button
                v-else
                @click="
                  $emit('publish-public', {
                    bookmark: selectedBookmark,
                    message: publicShareMessage,
                  });
                  publicShareMessage = '';
                "
                :disabled="!selectedBookmark"
                type="button"
                class="inline-flex items-center justify-center gap-2 rounded-md bg-amber-400 hover:bg-amber-500 text-slate-950 px-5 py-1.5 text-xs font-semibold shadow-none transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Publish to Public Feed</span>
                <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
                </svg>
              </button>
            </div>
            </div>
          </div>

          <!-- TAB 2: FRIENDS & COLLABORATORS -->
          <div v-else-if="activeTab === 'friends'" class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <!-- Add Friend Card -->
            <div
              class="lg:col-span-5 rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] p-5"
            >
              <span
                class="text-[12px] font-bold uppercase tracking-[0.07em] text-[#5f6368] dark:text-[#9aa0a6] block mb-3"
              >
                Add Friend by Email
              </span>
              <div class="flex gap-2">
                <input
                  :value="friendEmail"
                  @input="updateFriendEmail"
                  type="email"
                  placeholder="colleague@example.com"
                  class="flex-1 rounded-md border border-[#dadce0] dark:border-[#5f6368] bg-white dark:bg-[#202124] px-3 py-1.5 text-xs text-[#202124] dark:text-[#e8eaed] placeholder-[#9aa0a6] dark:placeholder-[#5f6368] outline-none transition focus:border-amber-500 dark:focus:border-amber-400"
                />
                <button
                  @click="$emit('add-friend')"
                  type="button"
                  class="rounded-md bg-[#1a73e8] hover:bg-[#1557b0] dark:bg-[#8ab4f8] dark:hover:bg-[#93bbf9] text-white dark:text-[#202124] px-4 py-1.5 text-xs font-semibold transition cursor-pointer"
                >
                  Send Invite
                </button>
              </div>
            </div>

            <!-- Right Column: Incoming Requests & Connected Friends -->
            <div class="lg:col-span-7 space-y-5">
            <!-- Incoming Friend Requests -->
            <div
              class="rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] p-5"
            >
              <div class="mb-2.5 flex items-center justify-between">
                <span
                  class="text-[11px] font-semibold uppercase tracking-wider text-[#5f6368] dark:text-[#9aa0a6]"
                >
                  Incoming Friend Requests
                </span>
                <span
                  v-if="friendRequests.length > 0"
                  class="rounded-full bg-[#d93025] text-white px-2 py-0.2 text-[10px] font-bold"
                >
                  {{ friendRequests.length }}
                </span>
              </div>

              <div
                v-if="requestsLoading"
                class="py-4 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
              >
                Loading requests...
              </div>
              <div
                v-else-if="friendRequests.length === 0"
                class="rounded-md border border-dashed border-[#dadce0] dark:border-[#3c4043] bg-white/50 dark:bg-[#202124]/50 p-3 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
              >
                No pending requests.
              </div>
              <div v-else class="space-y-2">
                <div
                  v-for="request in friendRequests"
                  :key="request.fromUid"
                  class="flex items-center justify-between gap-3 rounded-md border border-[#dadce0] dark:border-[#3c4043] bg-white dark:bg-[#202124] p-2.5 shadow-none"
                >
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      class="h-7 w-7 rounded-md bg-amber-500 text-white flex items-center justify-center text-xs font-bold flex-shrink-0"
                    >
                      {{ request.fromEmail?.charAt(0).toUpperCase() }}
                    </div>
                    <span
                      class="truncate text-xs font-medium text-[#202124] dark:text-[#e8eaed]"
                    >
                      {{ request.fromEmail }}
                    </span>
                  </div>

                  <div class="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      @click="$emit('approve-request', request)"
                      type="button"
                      class="rounded-md bg-[#1a73e8] hover:bg-[#1557b0] text-white px-3 py-1 text-xs font-medium transition cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      @click="$emit('delete-request', request)"
                      type="button"
                      class="rounded-md border border-[#dadce0] dark:border-[#5f6368] text-[#5f6368] dark:text-[#9aa0a6] hover:bg-black/5 dark:hover:bg-white/10 px-3 py-1 text-xs font-medium transition cursor-pointer"
                    >
                      Ignore
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Connected Friends List -->
            <div
              class="rounded-lg border border-[#dadce0] dark:border-[#3c4043] bg-[#f8f9fa] dark:bg-[#303134]/30 p-3.5"
            >
              <div class="mb-2.5 flex items-center justify-between">
                <span
                  class="text-[11px] font-semibold uppercase tracking-wider text-[#5f6368] dark:text-[#9aa0a6]"
                >
                  Connected Friends
                </span>
                <span
                  class="text-xs font-medium text-[#5f6368] dark:text-[#9aa0a6]"
                >
                  {{ friends.length }} friends
                </span>
              </div>

              <div
                v-if="friendsLoading"
                class="py-4 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
              >
                Loading friends...
              </div>
              <div
                v-else-if="friends.length === 0"
                class="rounded-md border border-dashed border-[#dadce0] dark:border-[#3c4043] bg-white/50 dark:bg-[#202124]/50 p-3 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
              >
                No friends added yet. Enter an email above to connect!
              </div>
              <div v-else class="space-y-1.5">
                <div
                  v-for="friend in friends"
                  :key="friend.uid"
                  class="flex items-center justify-between gap-3 rounded-md border border-[#dadce0] dark:border-[#3c4043] bg-white dark:bg-[#202124] p-2.5 shadow-none"
                >
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      class="h-7 w-7 flex-shrink-0 flex items-center justify-center rounded bg-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-bold border border-amber-500/30"
                    >
                      {{ friend.email?.charAt(0).toUpperCase() }}
                    </div>
                    <div class="min-w-0 flex-1">
                      <p
                        class="truncate text-xs font-medium text-[#202124] dark:text-[#e8eaed]"
                      >
                        {{ friend.email }}
                      </p>
                      <p class="text-[10px] text-[#5f6368] dark:text-[#9aa0a6]">
                        Connected collaborator
                      </p>
                    </div>
                  </div>

                  <div class="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      @click="quickShareWithFriend(friend)"
                      type="button"
                      class="rounded-md border border-[#dadce0] dark:border-[#5f6368] bg-[#f8f9fa] dark:bg-[#303134] text-[#1a73e8] dark:text-[#8ab4f8] hover:bg-[#1a73e8]/10 px-2.5 py-1 text-xs font-medium transition cursor-pointer"
                    >
                      Share Note
                    </button>
                    <button
                      @click="$emit('remove-friend', friend.uid)"
                      type="button"
                      class="h-7 w-7 rounded-md flex items-center justify-center text-[#5f6368] dark:text-[#9aa0a6] hover:text-[#d93025] hover:bg-red-50 dark:hover:bg-red-950/20 transition cursor-pointer"
                      title="Remove connection"
                    >
                      <svg class="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                        <path
                          d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            </div>
          </div>

          <!-- TAB 3: GOOGLE ACCOUNT & STATS -->
          <div v-else-if="activeTab === 'profile'" class="max-w-3xl space-y-5">
            <div
              class="rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] p-6"
            >
              <div class="flex items-center gap-3.5">
                <div
                  class="h-12 w-12 rounded-full flex items-center justify-center bg-[#1a73e8] dark:bg-[#8ab4f8] text-white dark:text-[#202124] text-lg font-bold shadow-sm overflow-hidden"
                >
                  <img
                    v-if="userAvatarUrl && !avatarLoadFailed"
                    :src="userAvatarUrl"
                    alt="Profile photo"
                    class="w-full h-full object-cover rounded-full"
                    referrerpolicy="no-referrer"
                    @error="avatarLoadFailed = true"
                  />
                  <span v-else>{{ authUser?.email?.charAt(0).toUpperCase() }}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div
                    class="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-semibold uppercase tracking-wider mb-0.5"
                  >
                    <span>bk Keep Account</span>
                  </div>
                  <h3
                    class="truncate text-sm sm:text-base font-medium text-[#202124] dark:text-[#e8eaed]"
                  >
                    {{ authUser?.email }}
                  </h3>
                  <p
                    class="text-[11px] text-[#5f6368] dark:text-[#9aa0a6] font-mono mt-0.5 truncate"
                  >
                    User UID: {{ authUser?.uid }}
                  </p>
                </div>
              </div>

              <!-- Metrics -->
              <div
                class="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#dadce0] dark:border-[#3c4043] pt-3.5"
              >
                <div
                  class="rounded-md bg-white dark:bg-[#202124] border border-[#dadce0] dark:border-[#3c4043] p-3 text-center"
                >
                  <p
                    class="text-xl font-normal text-[#202124] dark:text-[#e8eaed]"
                  >
                    {{ bookmarks.length }}
                  </p>
                  <p
                    class="text-[11px] text-[#5f6368] dark:text-[#9aa0a6] mt-0.5"
                  >
                    Saved Bookmarks
                  </p>
                </div>
                <div
                  class="rounded-md bg-white dark:bg-[#202124] border border-[#dadce0] dark:border-[#3c4043] p-3 text-center"
                >
                  <p
                    class="text-xl font-normal text-[#202124] dark:text-[#e8eaed]"
                  >
                    {{ friends.length }}
                  </p>
                  <p
                    class="text-[11px] text-[#5f6368] dark:text-[#9aa0a6] mt-0.5"
                  >
                    Connected Friends
                  </p>
                </div>
              </div>

              <!-- Sign Out Button -->
              <div
                class="mt-4 pt-3 border-t border-[#dadce0] dark:border-[#3c4043]"
              >
                <button
                  @click="$emit('logout')"
                  type="button"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#dadce0] dark:border-[#5f6368] text-[#d93025] dark:text-[#f28b82] hover:bg-red-50 dark:hover:bg-red-950/20 py-2 px-4 text-xs font-semibold transition cursor-pointer"
                >
                  <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24">
                    <path
                      d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z"
                    />
                  </svg>
                  <span>Sign out of bk Keep</span>
                </button>
              </div>
            </div>
          </div>

          <!-- TAB 4: SUPER ADMIN LOGIN IP LOGS -->
          <div v-else-if="activeTab === 'log' && isSuperAdmin" class="rounded-[18px] border border-[#e0e3e7] dark:border-[#3c4043] bg-white dark:bg-[#292a2d] shadow-[0_1px_2px_rgba(60,64,67,0.08),0_4px_12px_rgba(60,64,67,0.06)] p-5 space-y-4">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-[12px] font-bold uppercase tracking-[0.07em] text-[#5f6368] dark:text-[#9aa0a6]">
                  Login IP Logs
                </span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-400/20 text-amber-700 dark:text-amber-300">
                  {{ loginLogs.length }}
                </span>
              </div>
              <button
                @click="loadLoginLogs"
                type="button"
                :disabled="loginLogsLoading"
                class="px-2.5 py-1 rounded-md text-[11px] font-medium border border-[#dadce0] dark:border-[#3c4043] hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
              >
                {{ loginLogsLoading ? 'Refreshing...' : 'Refresh' }}
              </button>
            </div>

            <div
              v-if="loginLogsError"
              class="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500"
            >
              {{ loginLogsError }}
            </div>

            <div
              v-else-if="loginLogsLoading && loginLogs.length === 0"
              class="py-8 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
            >
              Loading login logs...
            </div>

            <div
              v-else-if="loginLogs.length === 0"
              class="py-8 text-center text-xs text-[#5f6368] dark:text-[#9aa0a6]"
            >
              No login logs recorded yet.
            </div>

            <div v-else class="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              <div
                v-for="entry in loginLogs"
                :key="entry.id"
                class="rounded-lg border border-[#dadce0] dark:border-[#3c4043] bg-[#f8f9fa] dark:bg-[#303134]/40 p-3 flex items-start gap-3"
              >
                <img
                  v-if="entry.photoURL"
                  :src="entry.photoURL"
                  alt="avatar"
                  class="w-8 h-8 rounded-full object-cover flex-shrink-0 border border-black/10 dark:border-white/10"
                />
                <div
                  v-else
                  class="w-8 h-8 rounded-full bg-amber-400/20 text-amber-600 dark:text-amber-300 flex items-center justify-center text-xs font-bold flex-shrink-0"
                >
                  {{ (entry.email || 'U').charAt(0).toUpperCase() }}
                </div>

                <div class="flex-1 min-w-0 space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-semibold text-[#202124] dark:text-[#e8eaed] truncate">
                      {{ entry.displayName || entry.email || 'Unknown User' }}
                    </span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-400 flex-shrink-0">
                      {{ entry.ip || 'Unknown IP' }}
                    </span>
                  </div>

                  <p class="text-[11px] text-[#5f6368] dark:text-[#9aa0a6] truncate">
                    {{ entry.email || 'No email' }}
                  </p>

                  <div class="flex flex-wrap items-center gap-2 text-[10px] text-[#5f6368] dark:text-[#9aa0a6]">
                    <span>{{ formatLogTime(entry.timestamp) }}</span>
                    <span>•</span>
                    <span>{{ formatDevice(entry.userAgent) }}</span>
                    <span>•</span>
                    <span class="font-mono">{{ entry.provider || 'password' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
    </div>
</template>
