import { ref } from 'vue';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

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
const quickLinksLoading = ref(true);
const isQuickLinksModalOpen = ref(false);
const isFetchingIcon = ref(false);
let activeUid = null;
let unsubscribeQuickLinks = null;

function saveQuickLinks() {
  const uid = activeUid || auth.currentUser?.uid;
  if (!uid) return;

  const cleanLinks = quickLinks.value.map((item) => ({
    id: String(item.id || ''),
    title: String(item.title || 'Quick Link'),
    url: String(item.url || ''),
    icon: String(item.icon || ''),
  }));

  setDoc(doc(db, 'users', uid), { quickLinks: cleanLinks }, { merge: true }).catch((err) => {
    console.warn('Failed to save quick links to Firestore:', err);
  });
}

function loadQuickLinksFromDb(uid) {
  if (!uid) return;
  if (activeUid === uid && unsubscribeQuickLinks) return;

  if (unsubscribeQuickLinks) {
    unsubscribeQuickLinks();
    unsubscribeQuickLinks = null;
  }

  activeUid = uid;
  quickLinksLoading.value = true;
  unsubscribeQuickLinks = onSnapshot(
    doc(db, 'users', uid),
    (userSnap) => {
      if (userSnap.exists()) {
        const data = userSnap.data() || {};
        if (Array.isArray(data.quickLinks)) {
          quickLinks.value = data.quickLinks;
          quickLinksLoading.value = false;
          return;
        }
      }
      quickLinks.value = [];
      quickLinksLoading.value = false;
    },
    (err) => {
      console.warn('Failed to subscribe to quick links from Firestore:', err);
      quickLinksLoading.value = false;
    }
  );
}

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
            // Resize large raster icons to max 96x96 PNG so unlimited quick links fit in Firestore
            const finalDataUrl = await new Promise((resolve) => {
              if (dataUrl.startsWith('data:image/svg') || dataUrl.length < 15000) {
                resolve(dataUrl);
                return;
              }
              const img = new Image();
              img.onload = () => {
                try {
                  const maxSize = 96;
                  const scale = Math.min(1, maxSize / Math.max(img.width || maxSize, img.height || maxSize));
                  const w = Math.max(1, Math.round((img.width || maxSize) * scale));
                  const h = Math.max(1, Math.round((img.height || maxSize) * scale));
                  const canvas = document.createElement('canvas');
                  canvas.width = w;
                  canvas.height = h;
                  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                  resolve(canvas.toDataURL('image/png'));
                } catch (e) {
                  resolve(dataUrl);
                }
              };
              img.onerror = () => resolve(dataUrl);
              img.src = dataUrl;
            });
            isFetchingIcon.value = false;
            return finalDataUrl;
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
    quickLinksLoading,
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
