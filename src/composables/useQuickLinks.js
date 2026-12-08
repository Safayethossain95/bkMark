import { ref, watch } from 'vue';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

const STORAGE_KEY = 'bkmark_quick_links_v1';

export const DEFAULT_QUICK_LINKS = [
  {
    id: 'gmail',
    title: 'Gmail',
    url: 'https://mail.google.com',
    icon: '/icons/quicklinks/gmail.png',
  },
  {
    id: 'youtube',
    title: 'YouTube',
    url: 'https://www.youtube.com',
    icon: '/icons/quicklinks/youtube.png',
  },
  {
    id: 'github',
    title: 'GitHub',
    url: 'https://github.com',
    icon: '/icons/quicklinks/github.png',
  },
  {
    id: 'gemini',
    title: 'Gemini',
    url: 'https://gemini.google.com',
    icon: '/icons/quicklinks/gemini.png',
  },
  {
    id: 'facebook',
    title: 'Facebook',
    url: 'https://www.facebook.com',
    icon: '/icons/quicklinks/facebook.png',
  },
  {
    id: 'keep',
    title: 'Google Keep',
    url: 'https://keep.google.com',
    icon: '/icons/quicklinks/keep.png',
  },
  {
    id: 'sheets',
    title: 'Google Sheets',
    url: 'https://sheets.google.com',
    icon: '/icons/quicklinks/sheets.png',
  },
];

// Shared singleton state
const quickLinks = ref([]);
const isQuickLinksModalOpen = ref(false);
const isFetchingIcon = ref(false);
let activeUid = null;
let suppressDbSync = false;

function getUserStorageKey(uid) {
  return uid ? `bkmark_quick_links_${uid}` : STORAGE_KEY;
}

function loadQuickLinks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        quickLinks.value = parsed;
        return;
      }
    }
  } catch (e) {
    console.warn('Failed to parse saved quick links:', e);
  }
  // Fallback to default links
  suppressDbSync = true;
  quickLinks.value = JSON.parse(JSON.stringify(DEFAULT_QUICK_LINKS));
  saveQuickLinks(false);
  suppressDbSync = false;
}

function saveQuickLinks(syncToDb = true) {
  const uid = activeUid || auth.currentUser?.uid;
  const serialized = JSON.stringify(quickLinks.value);
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
    if (uid) {
      localStorage.setItem(getUserStorageKey(uid), serialized);
    }
  } catch (e) {
    console.warn('Failed to save quick links:', e);
  }

  if (syncToDb && !suppressDbSync && uid) {
    const cleanLinks = quickLinks.value.map((item) => ({
      id: String(item.id || ''),
      title: String(item.title || 'Quick Link'),
      url: String(item.url || ''),
      icon: String(item.icon || ''),
    }));
    setDoc(doc(db, 'users', uid), { quickLinks: cleanLinks }, { merge: true }).catch((err) => {
      console.warn('Failed to sync quick links to Firestore:', err);
    });
  }
}

async function loadQuickLinksFromDb(uid) {
  if (!uid) return;
  activeUid = uid;

  // Hydrate user-specific local cache first if present
  try {
    const userRaw = localStorage.getItem(getUserStorageKey(uid));
    if (userRaw) {
      const parsed = JSON.parse(userRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        suppressDbSync = true;
        quickLinks.value = parsed;
        suppressDbSync = false;
      }
    }
  } catch (e) {}

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data() || {};
      if (Array.isArray(data.quickLinks) && data.quickLinks.length > 0) {
        suppressDbSync = true;
        quickLinks.value = data.quickLinks;
        saveQuickLinks(false);
        suppressDbSync = false;
        return;
      }
    }
    // DB doesn't have quickLinks yet — upload current quickLinks to DB so existing entries are preserved
    if (quickLinks.value.length > 0) {
      saveQuickLinks(true);
    }
  } catch (err) {
    console.warn('Failed to load quick links from Firestore:', err);
  }
}

// Watch and persist
watch(
  quickLinks,
  () => {
    saveQuickLinks(!suppressDbSync);
  },
  { deep: true }
);

/**
 * Fetch icon from website/icon provider and convert to Base64 Data URL so it is stored permanently in localStorage.
 * This guarantees the icon is fetched over the network only once.
 */
export async function fetchAndCacheIcon(url) {
  if (!url || !url.trim()) return '';

  let hostname = '';
  try {
    let cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}`;
    }
    hostname = new URL(cleanUrl).hostname;
  } catch (e) {
    return '';
  }

  isFetchingIcon.value = true;
  const sources = [
    `https://unavatar.io/${hostname}`,
    `https://icon.horse/icon/${hostname}`,
  ];

  for (const src of sources) {
    try {
      const resp = await fetch(src, { mode: 'cors' });
      if (resp.ok) {
        const blob = await resp.blob();
        if (blob && blob.size > 0) {
          const dataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
          });
          if (dataUrl && typeof dataUrl === 'string' && dataUrl.startsWith('data:image')) {
            isFetchingIcon.value = false;
            return dataUrl;
          }
        }
      }
    } catch (err) {
      // Try next source
    }
  }

  isFetchingIcon.value = false;
  // Fallback to high-res Google favicon service URL
  return `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`;
}

// Auto-load on initial import
loadQuickLinks();

export function useQuickLinks() {
  function openQuickLinksModal() {
    isQuickLinksModalOpen.value = true;
  }

  function closeQuickLinksModal() {
    isQuickLinksModalOpen.value = false;
  }

  async function addQuickLink({ title, url, icon }) {
    let formattedUrl = (url || '').trim();
    if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    let finalTitle = (title || '').trim();
    if (!finalTitle && formattedUrl) {
      try {
        const host = new URL(formattedUrl).hostname.replace(/^www\./, '');
        const brand = host.split('.')[0];
        finalTitle = brand.charAt(0).toUpperCase() + brand.slice(1);
      } catch (e) {
        finalTitle = 'Link';
      }
    }

    let finalIcon = icon;
    if (!finalIcon && formattedUrl) {
      finalIcon = await fetchAndCacheIcon(formattedUrl);
    }

    const newItem = {
      id: `ql_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: finalTitle || 'Quick Link',
      url: formattedUrl,
      icon: finalIcon || `https://www.google.com/s2/favicons?domain=${formattedUrl}&sz=128`,
    };

    quickLinks.value.push(newItem);
    saveQuickLinks();
    return newItem;
  }

  async function updateQuickLink(id, { title, url, icon }) {
    const index = quickLinks.value.findIndex((item) => item.id === id);
    if (index === -1) return;

    let formattedUrl = (url || '').trim();
    if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const existing = quickLinks.value[index];
    const finalIcon = icon || existing.icon;

    quickLinks.value[index] = {
      ...existing,
      title: (title || '').trim() || existing.title,
      url: formattedUrl || existing.url,
      icon: finalIcon,
    };
    saveQuickLinks();
  }

  function deleteQuickLink(id) {
    quickLinks.value = quickLinks.value.filter((item) => item.id !== id);
    saveQuickLinks();
  }

  function moveQuickLink(fromIndex, toIndex) {
    if (
      fromIndex < 0 ||
      fromIndex >= quickLinks.value.length ||
      toIndex < 0 ||
      toIndex >= quickLinks.value.length
    ) {
      return;
    }
    const item = quickLinks.value.splice(fromIndex, 1)[0];
    quickLinks.value.splice(toIndex, 0, item);
    saveQuickLinks();
  }

  function resetQuickLinks() {
    quickLinks.value = JSON.parse(JSON.stringify(DEFAULT_QUICK_LINKS));
    saveQuickLinks();
  }

  return {
    quickLinks,
    isQuickLinksModalOpen,
    isFetchingIcon,
    openQuickLinksModal,
    closeQuickLinksModal,
    addQuickLink,
    updateQuickLink,
    deleteQuickLink,
    moveQuickLink,
    resetQuickLinks,
    fetchAndCacheIcon,
    loadQuickLinksFromDb,
  };
}
