<template>
  <div v-if="authUser" class="font-google">
    <!-- Floating Facebook-Style Chat Window -->
    <transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-4 scale-95"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-3 scale-95"
    >
      <div
        v-if="isOpen"
        :class="
          isDark
            ? 'bg-[#242526] border-[#3e4043] text-[#e4e6eb] shadow-2xl shadow-black/60'
            : 'bg-white border-[#dadce0] text-[#050505] shadow-2xl shadow-slate-900/20'
        "
        class="fixed bottom-20 right-4 sm:right-5 z-[95] w-[calc(100vw-2rem)] sm:w-[340px] h-[440px] rounded-2xl border flex flex-col overflow-hidden"
      >
        <!-- Messenger Header -->
        <div
          :class="isDark ? 'border-[#3e4043] bg-[#242526]' : 'border-[#e4e6eb] bg-white'"
          class="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 flex-shrink-0"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              v-if="activePeer"
              @click="activePeer = null"
              type="button"
              :class="isDark ? 'hover:bg-[#3a3b3c] text-[#b0b3b8]' : 'hover:bg-[#f0f2f5] text-[#65676b]'"
              class="w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer flex-shrink-0"
              title="Back to chats"
            >
              <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
              </svg>
            </button>

            <div v-if="activePeer" class="relative flex-shrink-0">
              <img
                v-if="activePeer.photoURL"
                :src="activePeer.photoURL"
                alt="avatar"
                class="w-8 h-8 rounded-full object-cover"
              />
              <div
                v-else
                class="w-8 h-8 rounded-full bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center"
              >
                {{ getInitial(activePeer.email || activePeer.name) }}
              </div>
              <span
                v-if="activePeer.isOnline"
                class="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#31a24c] ring-2 ring-white dark:ring-[#242526]"
              ></span>
            </div>

            <div class="min-w-0">
              <h3 class="text-sm font-semibold truncate leading-tight">
                {{ activePeer ? (activePeer.name || getDisplayName(activePeer.email)) : 'Chats' }}
              </h3>
              <p
                v-if="activePeer"
                :class="activePeer.isOnline ? 'text-[#31a24c]' : (isDark ? 'text-[#b0b3b8]' : 'text-[#65676b]')"
                class="text-[11px] leading-tight"
              >
                {{ activePeer.isOnline ? 'Active now' : 'Offline' }}
              </p>
              <p
                v-else
                :class="isDark ? 'text-[#b0b3b8]' : 'text-[#65676b]'"
                class="text-[11px] leading-tight"
              >
                {{ onlineCount }} active now
              </p>
            </div>
          </div>

          <button
            @click="isOpen = false"
            type="button"
            :class="isDark ? 'hover:bg-[#3a3b3c] text-[#b0b3b8]' : 'hover:bg-[#f0f2f5] text-[#65676b]'"
            class="w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer flex-shrink-0"
            title="Close chat"
          >
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>

        <!-- View 1: Contacts / Active Users List -->
        <div v-if="!activePeer" class="flex-1 overflow-y-auto p-2 space-y-1">
          <div
            v-if="chatContacts.length === 0"
            :class="isDark ? 'text-[#b0b3b8]' : 'text-[#65676b]'"
            class="h-full flex flex-col items-center justify-center text-center px-4 text-xs"
          >
            <p class="font-medium">No contacts available yet</p>
            <p class="mt-1 opacity-80">Add friends in Share &amp; Publish to start chatting.</p>
          </div>

          <button
            v-for="person in chatContacts"
            :key="person.uid"
            @click="openConversation(person)"
            type="button"
            :class="isDark ? 'hover:bg-[#3a3b3c]' : 'hover:bg-[#f0f2f5]'"
            class="w-full flex items-center gap-3 p-2 rounded-xl transition text-left cursor-pointer"
          >
            <div class="relative flex-shrink-0">
              <img
                v-if="person.photoURL"
                :src="person.photoURL"
                alt="avatar"
                class="w-10 h-10 rounded-full object-cover"
              />
              <div
                v-else
                class="w-10 h-10 rounded-full bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center"
              >
                {{ getInitial(person.email || person.name) }}
              </div>
              <span
                v-if="person.isOnline"
                class="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#31a24c] ring-2 ring-white dark:ring-[#242526]"
                title="Active now"
              ></span>
            </div>

            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[13px] font-semibold truncate">
                  {{ person.name || getDisplayName(person.email) }}
                </span>
                <span
                  v-if="person.isOnline"
                  class="text-[10px] font-medium text-[#31a24c] flex-shrink-0"
                >
                  Active
                </span>
              </div>
              <p
                :class="isDark ? 'text-[#b0b3b8]' : 'text-[#65676b]'"
                class="text-[11px] truncate"
              >
                {{ person.email }}
              </p>
            </div>
          </button>
        </div>

        <!-- View 2: 1-on-1 Facebook Messenger Thread -->
        <template v-else>
          <div
            ref="messagesContainerRef"
            class="flex-1 overflow-y-auto p-3 space-y-2"
          >
            <div
              v-if="messages.length === 0"
              :class="isDark ? 'text-[#b0b3b8]' : 'text-[#65676b]'"
              class="h-full flex items-center justify-center text-xs text-center px-4"
            >
              Say hi to {{ activePeer.name || getDisplayName(activePeer.email) }}!
            </div>

            <div
              v-for="msg in messages"
              :key="msg.id"
              :class="msg.senderUid === authUser.uid ? 'justify-end' : 'justify-start'"
              class="flex"
            >
              <div
                :class="
                  msg.senderUid === authUser.uid
                    ? 'bg-[#0084ff] text-white rounded-2xl rounded-br-sm'
                    : isDark
                      ? 'bg-[#3a3b3c] text-[#e4e6eb] rounded-2xl rounded-bl-sm'
                      : 'bg-[#f0f0f0] text-[#050505] rounded-2xl rounded-bl-sm'
                "
                class="max-w-[78%] px-3 py-2 text-[13px] leading-snug break-words"
              >
                {{ msg.text }}
              </div>
            </div>
          </div>

          <!-- Message Input Bar -->
          <form
            @submit.prevent="sendMessage"
            :class="isDark ? 'border-[#3e4043]' : 'border-[#e4e6eb]'"
            class="p-2.5 border-t flex items-center gap-2 flex-shrink-0"
          >
            <input
              v-model="messageInput"
              type="text"
              placeholder="Aa"
              :class="
                isDark
                  ? 'bg-[#3a3b3c] text-[#e4e6eb] placeholder-[#b0b3b8]'
                  : 'bg-[#f0f2f5] text-[#050505] placeholder-[#65676b]'
              "
              class="flex-1 rounded-full px-3.5 py-2 text-[13px] outline-none"
            />
            <button
              type="submit"
              :disabled="!messageInput.trim()"
              class="w-8 h-8 rounded-full flex items-center justify-center text-[#0084ff] hover:bg-[#0084ff]/10 disabled:opacity-40 transition cursor-pointer flex-shrink-0"
              title="Send"
            >
              <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </form>
        </template>
      </div>
    </transition>

    <!-- Bottom-Right Theme Yellow Circle Chat Button -->
    <button
      @click="isOpen = !isOpen"
      type="button"
      class="fixed bottom-5 right-4 sm:right-5 z-[95] w-12 h-12 rounded-full bg-amber-400 hover:bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/25 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
      title="Chat"
      aria-label="Open chat"
    >
      <svg class="w-5 h-5 fill-current" viewBox="0 0 24 24">
        <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z" />
      </svg>

      <!-- Active indicator dot when someone is logged in / online -->
      <span
        v-if="onlineCount > 0"
        class="absolute top-0 right-0 w-3.5 h-3.5 rounded-full bg-[#31a24c] ring-2 ring-white dark:ring-[#202124]"
        title="Active users online"
      ></span>
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../firebase';

const props = defineProps({
  authUser: Object,
  friends: {
    type: Array,
    default: () => [],
  },
  isDark: {
    type: Boolean,
    default: false,
  },
});

const isOpen = ref(false);
const activePeer = ref(null);
const messageInput = ref('');
const messages = ref([]);
const onlineUsersMap = ref({});
const messagesContainerRef = ref(null);

let unsubscribeUsers = null;
let unsubscribeMessages = null;

function getDisplayName(email) {
  if (!email) return 'User';
  return email.split('@')[0] || email;
}

function getInitial(str) {
  if (!str) return 'U';
  return str.trim().charAt(0).toUpperCase();
}

// Subscribe to online users in Firestore
watch(
  () => props.authUser?.uid,
  (uid) => {
    if (unsubscribeUsers) {
      unsubscribeUsers();
      unsubscribeUsers = null;
    }
    if (!uid) return;

    const q = query(collection(db, 'users'), limit(50));
    unsubscribeUsers = onSnapshot(q, (snap) => {
      const map = {};
      snap.forEach((d) => {
        const data = d.data() || {};
        map[d.id] = {
          uid: d.id,
          email: data.email || '',
          name: data.name || '',
          photoURL: data.photoURL || '',
          isOnline: Boolean(data.isOnline),
        };
      });
      onlineUsersMap.value = map;
    });
  },
  { immediate: true }
);

const chatContacts = computed(() => {
  const myUid = props.authUser?.uid;
  const merged = new Map();

  props.friends.forEach((f) => {
    if (!f?.uid || f.uid === myUid) return;
    const live = onlineUsersMap.value[f.uid] || {};
    merged.set(f.uid, {
      uid: f.uid,
      email: f.email || live.email || '',
      name: live.name || '',
      photoURL: live.photoURL || '',
      isOnline: Boolean(live.isOnline),
    });
  });

  Object.values(onlineUsersMap.value).forEach((u) => {
    if (!u.uid || u.uid === myUid) return;
    if (u.isOnline && !merged.has(u.uid)) {
      merged.set(u.uid, u);
    }
  });

  return Array.from(merged.values()).sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
});

const onlineCount = computed(() => {
  return chatContacts.value.filter((c) => c.isOnline).length;
});

function openConversation(person) {
  activePeer.value = person;
  if (unsubscribeMessages) {
    unsubscribeMessages();
    unsubscribeMessages = null;
  }
  messages.value = [];

  const myUid = props.authUser?.uid;
  if (!myUid || !person?.uid) return;

  const chatId = [myUid, person.uid].sort().join('_');
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );

  unsubscribeMessages = onSnapshot(q, (snap) => {
    messages.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    nextTick(() => {
      if (messagesContainerRef.value) {
        messagesContainerRef.value.scrollTop = messagesContainerRef.value.scrollHeight;
      }
    });
  });
}

async function sendMessage() {
  const text = messageInput.value.trim();
  const myUid = props.authUser?.uid;
  if (!text || !myUid || !activePeer.value?.uid) return;

  messageInput.value = '';
  const chatId = [myUid, activePeer.value.uid].sort().join('_');

  try {
    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      text,
      senderUid: myUid,
      senderEmail: props.authUser?.email || '',
      createdAt: new Date(),
    });
  } catch (err) {
    console.error('Failed to send message:', err);
  }
}

onUnmounted(() => {
  if (unsubscribeUsers) unsubscribeUsers();
  if (unsubscribeMessages) unsubscribeMessages();
});
</script>
