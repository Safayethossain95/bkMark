import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { computed, nextTick, ref } from "vue";
import gsap from "gsap";
import { auth, db } from "../firebase";
import { askConfirm } from "./useConfirm";

// In-Memory Shared State (Singleton across routes)
const bookmarks = ref([]);
const bookmarksLoading = ref(true);
const customLabels = ref([]);
const searchQuery = ref("");
const folderName = ref("");
const urlName = ref("");
const link = ref("");
const editingId = ref(null);
const formOpen = ref(false);
const formVisible = computed(() => formOpen.value);
const formEl = ref(null);
const searchInput = ref(null);

// Auth state
const authUser = ref(null);
const userId = ref(null);
const authLoading = ref(true);
const accountModalOpen = ref(false);
const themeDropdown = ref(false);
const authMode = ref("login");
const authEmail = ref("");
const authPassword = ref("");
const authError = ref("");
const friends = ref([]);
const friendsLoading = ref(false);
const friendRequests = ref([]);
const requestsLoading = ref(false);
const friendEmail = ref("");
const shareEmail = ref("");
const selectedShareBookmarkId = ref("");
const accountActionError = ref("");
const accountActionSuccess = ref("");
const SHARED_FOLDER_NAME = "Shared with Me";
const collapsedFolders = ref({});
const publicBookmarks = ref([]);
const publicLoading = ref(false);
const commentsMap = ref({});
const commentsLoadingMap = ref({});
let isAuthInitialized = false;

// Helpers & Memoization
const domainCache = new Map();
export function getDomain(link) {
  if (!link) return "";
  if (domainCache.has(link)) return domainCache.get(link);
  try {
    const d = new URL(link).hostname.replace("www.", "");
    domainCache.set(link, d);
    return d;
  } catch (e) {
    domainCache.set(link, link);
    return link;
  }
}

const faviconCache = new Map();
export function faviconUrl(link) {
  if (!link) return "";
  if (faviconCache.has(link)) return faviconCache.get(link);
  const d = getDomain(link);
  const url = d ? `https://www.google.com/s2/favicons?domain=${d}&sz=64` : "";
  faviconCache.set(link, url);
  return url;
}

export function normalizeEmail(email) {
  return (email || "").trim().toLowerCase();
}

export function sharedBookmarkDocId(recipientUid, sourceBookmarkId) {
  return `shared_${recipientUid}_${sourceBookmarkId}`;
}

// Themes
const themes = ref([
  {
    name: "Obsidian Slate",
    type: "gradient",
    value: "linear-gradient(135deg, #090d16 0%, #0f172a 50%, #1e293b 100%)",
    accent: "#38bdf8",
    isLight: false,
  },
  {
    name: "Ocean Drift",
    type: "gradient",
    value: "linear-gradient(135deg, #0b1f3a 0%, #126e82 55%, #4fd3c4 100%)",
    accent: "#4fd3c4",
    isLight: false,
  },
  {
    name: "Cyberpunk Noir",
    type: "gradient",
    value: "linear-gradient(135deg, #180928 0%, #2b0938 50%, #090c1f 100%)",
    accent: "#c084fc",
    isLight: false,
  },
  {
    name: "Sunset Bloom",
    type: "gradient",
    value: "linear-gradient(135deg, #371b58 0%, #c84b31 55%, #fcbf49 100%)",
    accent: "#fb923c",
    isLight: false,
  },
  {
    name: "Mint Glow",
    type: "gradient",
    value: "linear-gradient(135deg, #0f2027 0%, #2c5364 45%, #7fffd4 100%)",
    accent: "#34d399",
    isLight: false,
  },
  {
    name: "Peach Mist",
    type: "gradient",
    value: "linear-gradient(135deg, #3a1c71 0%, #d76d77 48%, #ffaf7b 100%)",
    accent: "#f472b6",
    isLight: false,
  },
  {
    name: "Lagoon Sky",
    type: "gradient",
    value: "linear-gradient(135deg, #0b132b 0%, #1c2541 35%, #3a86ff 100%)",
    accent: "#60a5fa",
    isLight: false,
  },
  {
    name: "Aurora Veil",
    type: "gradient",
    value: "linear-gradient(135deg, #1f1147 0%, #006d77 45%, #83c5be 100%)",
    accent: "#2dd4bf",
    isLight: false,
  },
  {
    name: "Blush Cream",
    type: "gradient",
    value: "linear-gradient(135deg, #fdf0d5 0%, #f7cad0 40%, #cdb4db 100%)",
    accent: "#e879f9",
    isLight: true,
  },
  {
    name: "Pure Clean Light",
    type: "gradient",
    value: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 50%, #cbd5e1 100%)",
    accent: "#0284c7",
    isLight: true,
  },
  { name: "Default Image", type: "image", value: "/images/background.png", isLight: false },
  { name: "Noir Gradient Image", type: "image", value: "/images/black-gd.jpg", isLight: false },
]);

export function applyThemeToDocument(theme) {
  if (!theme || typeof document === "undefined") return;
  const isLight = Boolean(theme.isLight);
  const root = document.documentElement;

  if (isLight) {
    root.classList.add("theme-light");
    root.classList.remove("theme-dark");
    root.classList.remove("dark");
    root.style.colorScheme = "light";
    root.style.setProperty("--scrollbar-track", "transparent");
    root.style.setProperty("--scrollbar-thumb", "rgba(0, 0, 0, 0.22)");
    root.style.setProperty("--scrollbar-thumb-hover", theme.accent || "rgba(0, 0, 0, 0.45)");
    root.style.setProperty("--theme-accent", theme.accent || "#0284c7");
  } else {
    root.classList.add("theme-dark");
    root.classList.add("dark");
    root.classList.remove("theme-light");
    root.style.colorScheme = "dark";
    root.style.setProperty("--scrollbar-track", "transparent");
    root.style.setProperty("--scrollbar-thumb", "rgba(255, 255, 255, 0.22)");
    root.style.setProperty("--scrollbar-thumb-hover", theme.accent || "rgba(255, 255, 255, 0.45)");
    root.style.setProperty("--theme-accent", theme.accent || "#38bdf8");
  }
}

let _initialTheme = themes.value[1];
try {
  const stored = localStorage.getItem("selectedTheme");
  if (stored) {
    const found = themes.value.find((t) => t.name === stored);
    if (found) _initialTheme = found;
  }
} catch (e) { }

const selectedTheme = ref(_initialTheme);
applyThemeToDocument(_initialTheme);

export function useBookmarks() {
  const filteredBookmarks = computed(() => {
    if (!searchQuery.value) return bookmarks.value;
    const q = searchQuery.value.toLowerCase().trim();
    return bookmarks.value.filter((b) =>
      (b.name || "").toLowerCase().includes(q) ||
      (b.folderName || "").toLowerCase().includes(q) ||
      (b.link || "").toLowerCase().includes(q)
    );
  });

  const groupedBookmarks = computed(() => {
    const groups = {};
    filteredBookmarks.value.forEach((bookmark) => {
      const fName = bookmark.folderName && bookmark.folderName.trim() ? bookmark.folderName.trim() : "General";
      if (!groups[fName]) {
        groups[fName] = [];
      }
      groups[fName].push(bookmark);
    });

    const sortedGroups = {};
    Object.keys(groups)
      .sort((a, b) => groups[b].length - groups[a].length)
      .forEach((folder) => {
        sortedGroups[folder] = groups[folder];
      });

    return sortedGroups;
  });

  const allFoldersList = computed(() => {
    const set = new Set();
    bookmarks.value.forEach((b) => {
      if (b.folderName && b.folderName.trim()) set.add(b.folderName.trim());
    });
    return Array.from(set).sort();
  });

  const backgroundStyle = computed(() => {
    const t = selectedTheme.value;
    if (!t) return {};
    if (t.type === "image") {
      return {
        backgroundImage: `url(${t.value})`,
        backgroundSize: "cover",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "center",
      };
    }
    return {
      backgroundImage: t.value,
      backgroundSize: "cover",
    };
  });

  function previewStyle(theme) {
    if (!theme) return {};
    if (theme.type === "image") {
      return {
        backgroundImage: `url(${theme.value})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
    return {
      backgroundImage: theme.value,
      backgroundSize: "cover",
    };
  }

  function selectTheme(theme) {
    selectedTheme.value = theme;
    applyThemeToDocument(theme);
    try {
      localStorage.setItem("selectedTheme", theme.name);
    } catch (e) { }
    themeDropdown.value = false;
  }

  async function findUserByEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;

    const directQuery = query(
      collection(db, "users"),
      where("email", "==", normalized),
      limit(1)
    );
    const directSnap = await getDocs(directQuery);
    if (!directSnap.empty) {
      return directSnap.docs[0].data();
    }

    const rawQuery = query(
      collection(db, "users"),
      where("email", "==", email.trim()),
      limit(1)
    );
    const rawSnap = await getDocs(rawQuery);
    if (!rawSnap.empty) {
      return rawSnap.docs[0].data();
    }

    return null;
  }

  const saveBookmarksCache = (uid, items) => {
    if (!uid || !Array.isArray(items)) return;
    try {
      localStorage.setItem(`bkmark_cache_${uid}`, JSON.stringify(items));
    } catch (e) {}
  };

  const sortBookmarksList = (items, uid) => {
    let localOrder = null;
    try {
      const cached = localStorage.getItem(`bkmark_order_${uid}`);
      if (cached) localOrder = JSON.parse(cached);
    } catch (e) {}

    return [...items].sort((a, b) => {
      if (localOrder && Array.isArray(localOrder)) {
        const idxA = localOrder.indexOf(a.id);
        const idxB = localOrder.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
      }

      const orderA = a.order ?? a.sortOrder;
      const orderB = b.order ?? b.sortOrder;
      if (orderA !== undefined && orderB !== undefined) {
        return orderA - orderB;
      }
      if (orderA !== undefined) return -1;
      if (orderB !== undefined) return 1;

      const timeA = a.createdAt?.seconds
        ? a.createdAt.seconds * 1000
        : a.createdAt
        ? new Date(a.createdAt).getTime()
        : 0;
      const timeB = b.createdAt?.seconds
        ? b.createdAt.seconds * 1000
        : b.createdAt
        ? new Date(b.createdAt).getTime()
        : 0;
      return timeB - timeA;
    });
  };

  const loadBookmarks = async (uid) => {
    if (!uid) {
      bookmarksLoading.value = false;
      return;
    }

    // 1. Instant hydration from localStorage cache (0ms startup)
    let hasCachedBookmarks = false;
    try {
      const cachedRaw = localStorage.getItem(`bkmark_cache_${uid}`);
      if (cachedRaw) {
        const cachedItems = JSON.parse(cachedRaw);
        if (Array.isArray(cachedItems) && cachedItems.length > 0) {
          bookmarks.value = sortBookmarksList(cachedItems, uid);
          bookmarksLoading.value = false;
          hasCachedBookmarks = true;
        }
      }
    } catch (e) {}

    if (!hasCachedBookmarks) {
      bookmarksLoading.value = true;
    }

    // 2. Refresh from Firestore in background (or foreground if no cache yet)
    try {
      const q = query(collection(db, "bookmarks"), where("userId", "==", uid));
      const querySnapshot = await getDocs(q);

      const items = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      const sorted = sortBookmarksList(items, uid);
      bookmarks.value = sorted;
      saveBookmarksCache(uid, sorted);
    } catch (error) {
      console.error("Error loading bookmarks:", error);
    } finally {
      bookmarksLoading.value = false;
    }
  };

  const loadCustomLabels = async (uid) => {
    const targetUid = uid || userId.value || auth.currentUser?.uid;
    const key = `bkmark_custom_labels_${targetUid || "guest"}`;

    let localList = [];
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localList = parsed.map((f) => (f || "").trim()).filter(Boolean);
        }
      }
    } catch (e) {}

    if (localList.length > 0) {
      customLabels.value = localList;
    }

    if (!targetUid) return;

    try {
      const userSnap = await getDoc(doc(db, "users", targetUid));
      if (userSnap.exists()) {
        const data = userSnap.data() || {};
        const dbLabels = Array.isArray(data.customFolders)
          ? data.customFolders.map((f) => (f || "").trim()).filter(Boolean)
          : [];

        const merged = Array.from(new Set([...dbLabels, ...localList]));
        customLabels.value = merged;
        try {
          localStorage.setItem(key, JSON.stringify(merged));
        } catch (e) {}
      }
    } catch (err) {
      console.warn("Failed to load custom labels from Firestore:", err);
    }
  };

  const saveCustomLabels = async (labels, uid) => {
    const targetUid = uid || userId.value || auth.currentUser?.uid;
    const cleanLabels = Array.from(
      new Set(
        (Array.isArray(labels) ? labels : customLabels.value)
          .map((f) => (f || "").trim())
          .filter((f) => f && f.toLowerCase() !== "general")
      )
    );

    customLabels.value = cleanLabels;

    const key = `bkmark_custom_labels_${targetUid || "guest"}`;
    try {
      localStorage.setItem(key, JSON.stringify(cleanLabels));
    } catch (e) {}

    if (!targetUid) return;

    setDoc(
      doc(db, "users", targetUid),
      { customFolders: cleanLabels },
      { merge: true }
    ).catch((err) => {
      console.error("Failed to save custom labels to Firestore:", err);
    });
  };

  const saveBookmarksOrder = async (newList) => {
    if (!newList || !newList.length) return;

    // 1. Instant local persistence
    try {
      const uid = userId.value;
      if (uid) {
        const idList = newList.map((b) => b.id);
        localStorage.setItem(`bkmark_order_${uid}`, JSON.stringify(idList));
      }
    } catch (err) {
      console.warn("Error saving order to localStorage:", err);
    }

    // 2. Persist order index in Firestore in batches
    if (!userId.value) return;

    try {
      const chunkSize = 400;
      for (let i = 0; i < newList.length; i += chunkSize) {
        const chunk = newList.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((b, chunkIdx) => {
          const globalIdx = i + chunkIdx;
          const bRef = doc(db, "bookmarks", b.id);
          batch.update(bRef, { order: globalIdx });
        });
        await batch.commit();
      }
    } catch (err) {
      console.warn("Error persisting bookmark order to Firestore:", err);
    }
  };

  const loadPublicBookmarks = async () => {
    publicLoading.value = true;
    try {
      let snapshot;
      try {
        const q = query(
          collection(db, "publicBookmarks"),
          orderBy("createdAt", "desc"),
          limit(100)
        );
        snapshot = await getDocs(q);
      } catch (orderErr) {
        console.warn("Public bookmarks query without orderBy index:", orderErr?.message || orderErr);
        const fallbackQ = query(collection(db, "publicBookmarks"), limit(100));
        snapshot = await getDocs(fallbackQ);
      }

      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      // Sort descending by date
      items.sort((a, b) => {
        const timeA = a.createdAt?.toMillis
          ? a.createdAt.toMillis()
          : a.createdAt?.seconds
          ? a.createdAt.seconds * 1000
          : a.createdAt
          ? new Date(a.createdAt).getTime()
          : 0;
        const timeB = b.createdAt?.toMillis
          ? b.createdAt.toMillis()
          : b.createdAt?.seconds
          ? b.createdAt.seconds * 1000
          : b.createdAt
          ? new Date(b.createdAt).getTime()
          : 0;
        return timeB - timeA;
      });

      publicBookmarks.value = items;
    } catch (error) {
      console.error("Error loading public bookmarks:", error);
    } finally {
      publicLoading.value = false;
    }
  };

  const publishToPublic = async (bookmark) => {
    if (!bookmark?.name || !bookmark?.link) {
      throw new Error("Bookmark title and URL are required.");
    }
    const payload = {
      name: bookmark.name.trim(),
      link: bookmark.link.trim(),
      notes: (bookmark.notes || "").trim(),
      folderName: (bookmark.folderName || "General").trim(),
      color: bookmark.color || "#ffffff",
      authorEmail: normalizeEmail(authUser.value?.email) || "Community User",
      authorUid: userId.value || "anonymous",
      authorPhotoURL: authUser.value?.photoURL || "",
      createdAt: new Date(),
    };

    const docRef = await addDoc(collection(db, "publicBookmarks"), payload);
    const newItem = { id: docRef.id, ...payload };
    publicBookmarks.value.unshift(newItem);

    // Save to user's personal bookmarks database as well
    if (userId.value) {
      try {
        const existingIndex = bookmarks.value.findIndex(
          (b) => b.link && b.link.trim().toLowerCase() === payload.link.toLowerCase()
        );
        if (existingIndex === -1) {
          const userBookmarkData = {
            userId: userId.value,
            folderName: payload.folderName || "General",
            name: payload.name,
            link: payload.link,
            notes: payload.notes || "",
            color: payload.color || "#ffffff",
            createdAt: new Date(),
          };
          const userDocRef = await addDoc(collection(db, "bookmarks"), userBookmarkData);
          bookmarks.value.push({
            id: userDocRef.id,
            ...userBookmarkData,
          });
        } else {
          // If already in collection, ensure notes are updated if new notes were provided
          const existing = bookmarks.value[existingIndex];
          if (payload.notes && !existing.notes) {
            await updateDoc(doc(db, "bookmarks", existing.id), {
              notes: payload.notes,
              updatedAt: new Date(),
            });
            bookmarks.value[existingIndex].notes = payload.notes;
          }
        }
      } catch (saveDbErr) {
        console.error("Error saving published bookmark to personal bookmarks collection:", saveDbErr);
      }
    }

    return newItem;
  };

  const deletePublicBookmark = async (id) => {
    try {
      await deleteDoc(doc(db, "publicBookmarks", id));
      publicBookmarks.value = publicBookmarks.value.filter((b) => b.id !== id);
    } catch (error) {
      console.error("Error deleting public bookmark:", error);
      throw error;
    }
  };

  const savePublicBookmark = async (publicItem) => {
    const customPayload = {
      name: publicItem.name,
      link: publicItem.link,
      folderName: publicItem.folderName || "General",
      notes: publicItem.notes ? `[Public] ${publicItem.notes}` : `Saved from Public Feed (${publicItem.authorEmail || "Public"})`,
      color: publicItem.color || "#ffffff",
    };
    return await addBookmark(customPayload);
  };

  const loadComments = async (bookmarkId) => {
    if (!bookmarkId) return [];
    commentsLoadingMap.value[bookmarkId] = true;
    try {
      let snapshot;
      try {
        const q = query(
          collection(db, "feedComments"),
          where("bookmarkId", "==", String(bookmarkId)),
          orderBy("createdAt", "asc")
        );
        snapshot = await getDocs(q);
      } catch (orderErr) {
        console.warn("Feed comments fallback without orderBy:", orderErr?.message || orderErr);
        const fallbackQ = query(
          collection(db, "feedComments"),
          where("bookmarkId", "==", String(bookmarkId))
        );
        snapshot = await getDocs(fallbackQ);
      }

      const list = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));

      list.sort((a, b) => {
        const tA = a.createdAt?.toMillis
          ? a.createdAt.toMillis()
          : a.createdAt?.seconds
          ? a.createdAt.seconds * 1000
          : a.createdAt
          ? new Date(a.createdAt).getTime()
          : 0;
        const tB = b.createdAt?.toMillis
          ? b.createdAt.toMillis()
          : b.createdAt?.seconds
          ? b.createdAt.seconds * 1000
          : b.createdAt
          ? new Date(b.createdAt).getTime()
          : 0;
        return tA - tB;
      });

      commentsMap.value[bookmarkId] = list;
      return list;
    } catch (err) {
      console.error("Error loading comments:", err);
      return [];
    } finally {
      commentsLoadingMap.value[bookmarkId] = false;
    }
  };

  const addComment = async (bookmarkId, text) => {
    if (!bookmarkId || !text || !text.trim()) return null;
    const newComment = {
      bookmarkId: String(bookmarkId),
      text: text.trim(),
      authorEmail: normalizeEmail(authUser.value?.email) || "Anonymous",
      authorUid: userId.value || "anonymous",
      authorPhotoURL: authUser.value?.photoURL || "",
      createdAt: new Date(),
    };

    try {
      const docRef = await addDoc(collection(db, "feedComments"), newComment);
      const saved = { id: docRef.id, ...newComment };
      if (!commentsMap.value[bookmarkId]) {
        commentsMap.value[bookmarkId] = [];
      }
      commentsMap.value[bookmarkId].push(saved);
      return saved;
    } catch (err) {
      console.error("Error adding comment:", err);
      throw err;
    }
  };

  const deleteComment = async (bookmarkId, commentId) => {
    try {
      await deleteDoc(doc(db, "feedComments", commentId));
      if (commentsMap.value[bookmarkId]) {
        commentsMap.value[bookmarkId] = commentsMap.value[bookmarkId].filter(
          (c) => c.id !== commentId
        );
      }
    } catch (err) {
      console.error("Error deleting comment:", err);
      throw err;
    }
  };

  const toggleLike = async (bookmark, isPublic = true) => {
    if (!bookmark?.id) return;
    const userIdentifier = normalizeEmail(authUser.value?.email) || userId.value || "guest";
    if (!bookmark.likes) bookmark.likes = [];
    const idx = bookmark.likes.indexOf(userIdentifier);
    if (idx !== -1) {
      bookmark.likes.splice(idx, 1);
    } else {
      bookmark.likes.push(userIdentifier);
    }

    try {
      const collName = isPublic ? "publicBookmarks" : "bookmarks";
      const docRef = doc(db, collName, bookmark.id);
      await updateDoc(docRef, {
        likes: bookmark.likes,
      });
    } catch (err) {
      console.warn("Could not persist like to Firestore:", err?.message || err);
    }
  };

  const loadFriends = async (uid) => {
    if (!uid) return;
    friendsLoading.value = true;
    try {
      const snapshot = await getDocs(collection(db, "users", uid, "friends"));
      friends.value = snapshot.docs.map((friendDoc) => ({
        id: friendDoc.id,
        ...friendDoc.data(),
      }));
    } catch (error) {
      console.error("Error loading friends:", error);
      accountActionError.value = "Failed to load friends.";
    } finally {
      friendsLoading.value = false;
    }
  };

  const loadFriendRequests = async (uid) => {
    if (!uid) return;
    requestsLoading.value = true;
    try {
      const snapshot = await getDocs(
        collection(db, "users", uid, "friendRequestsIncoming")
      );
      friendRequests.value = snapshot.docs.map((requestDoc) => ({
        id: requestDoc.id,
        ...requestDoc.data(),
      }));
    } catch (error) {
      console.error("Error loading friend requests:", error);
      accountActionError.value = "Failed to load friend requests.";
    } finally {
      requestsLoading.value = false;
    }
  };

  const upsertSharedBookmarkForRecipient = async ({
    recipientUid,
    senderEmail,
    sourceBookmark,
  }) => {
    const sharedId = sharedBookmarkDocId(recipientUid, sourceBookmark.id);
    await setDoc(doc(db, "bookmarks", sharedId), {
      userId: recipientUid,
      folderName: SHARED_FOLDER_NAME,
      name: sourceBookmark.name,
      link: sourceBookmark.link,
      shared: true,
      sharedSourceId: sourceBookmark.id,
      sharedFrom: normalizeEmail(senderEmail),
      updatedAt: new Date(),
    });
  };

  const backfillIncomingSharedBookmarks = async (uid) => {
    if (!uid) return;
    try {
      const incomingShares = await getDocs(
        query(collection(db, "sharedBookmarks"), where("toUid", "==", uid))
      );

      for (const shareDoc of incomingShares.docs) {
        const share = shareDoc.data();
        if (!share?.bookmarkId || !share?.bookmarkLink) continue;

        await upsertSharedBookmarkForRecipient({
          recipientUid: uid,
          senderEmail: share.fromEmail || "",
          sourceBookmark: {
            id: share.bookmarkId,
            name: share.bookmarkName || "Shared Bookmark",
            link: share.bookmarkLink,
          },
        });
      }
    } catch (error) {
      console.warn("Shared bookmark backfill skipped:", error?.message || error);
    }
  };

  const updateBookmark = async (id, payload) => {
    const targetId = id || editingId.value;
    if (!targetId) return;

    const existing = bookmarks.value.find((b) => String(b.id) === String(targetId));
    const fVal = payload?.folderName ?? existing?.folderName ?? folderName.value ?? "General";
    const uVal = payload?.name ?? existing?.name ?? urlName.value;
    const lVal = payload?.link ?? existing?.link ?? link.value;

    if (!uVal || !lVal) {
      alert("Please enter a bookmark title and URL");
      return;
    }

    const uid = userId.value || auth.currentUser?.uid;
    if (!uid) throw new Error("Not authenticated");

    const docRef = doc(db, "bookmarks", targetId);
    const updateData = {
      userId: uid,
      folderName: fVal || "General",
      name: uVal,
      link: lVal,
      updatedAt: new Date(),
    };
    if (payload?.notes !== undefined) updateData.notes = payload.notes;
    if (payload?.color !== undefined) updateData.color = payload.color;
    if (payload?.pinned !== undefined) updateData.pinned = payload.pinned;

    // Optimistic UI update so saving feels instant even on slow connections
    const index = bookmarks.value.findIndex((b) => String(b.id) === String(targetId));
    const previousBookmark = index !== -1 ? { ...bookmarks.value[index] } : null;
    if (index !== -1) {
      bookmarks.value[index] = {
        ...bookmarks.value[index],
        ...payload,
        id: targetId,
        folderName: fVal || "General",
        name: uVal,
        link: lVal,
      };
      saveBookmarksCache(uid, bookmarks.value);
    }
    if (editingId.value === targetId) {
      editingId.value = null;
      clearForm();
      formOpen.value = false;
    }

    updateDoc(docRef, updateData).catch((error) => {
      console.error("Error updating bookmark:", error);
      if (index !== -1 && previousBookmark) {
        bookmarks.value[index] = previousBookmark;
      }
      alert("Error updating bookmark. Please try again.");
    });
  };

  const addBookmark = async (customPayload) => {
    const targetId = customPayload ? customPayload.id : editingId.value;
    if (targetId) {
      return await updateBookmark(targetId, customPayload);
    }

    const fVal = customPayload?.folderName || folderName.value || "General";
    const uVal = customPayload?.name || urlName.value;
    const lVal = customPayload?.link || link.value;

    if (!uVal || !lVal) {
      alert("Please enter a bookmark title and URL");
      return;
    }

    const uid = userId.value || auth.currentUser?.uid;
    if (!uid) throw new Error("Not authenticated");

    const newDocRef = doc(collection(db, "bookmarks"));
    const newDocData = {
      userId: uid,
      folderName: fVal,
      name: uVal,
      link: lVal,
      order: 0,
      createdAt: new Date(),
    };
    if (customPayload?.notes !== undefined) newDocData.notes = customPayload.notes;
    if (customPayload?.color !== undefined) newDocData.color = customPayload.color;
    if (customPayload?.pinned !== undefined) newDocData.pinned = customPayload.pinned;

    // Optimistic UI update so saving is instant
    bookmarks.value.unshift({
      id: newDocRef.id,
      ...newDocData,
    });

    // Re-index orders
    bookmarks.value.forEach((b, idx) => {
      b.order = idx;
    });
    try {
      const idList = bookmarks.value.map((b) => b.id);
      localStorage.setItem(`bkmark_order_${uid}`, JSON.stringify(idList));
      saveBookmarksCache(uid, bookmarks.value);
    } catch (e) {}

    clearForm();
    formOpen.value = false;

    setDoc(newDocRef, newDocData).catch((error) => {
      console.error("Error saving bookmark:", error);
      bookmarks.value = bookmarks.value.filter((b) => b.id !== newDocRef.id);
      alert("Error saving bookmark. Please try again.");
    });
  };

  const editBookmark = (bookmark) => {
    folderName.value = bookmark.folderName;
    urlName.value = bookmark.name;
    link.value = bookmark.link;
    editingId.value = bookmark.id;
    formOpen.value = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteBookmark = async (id) => {
    const confirmed = await askConfirm({
      title: "Delete Bookmark",
      message: "Are you sure you want to delete this bookmark?",
      confirmText: "Delete",
      danger: true,
    });
    if (confirmed) {
      const previous = [...bookmarks.value];
      bookmarks.value = bookmarks.value.filter((b) => b.id !== id);
      const uid = userId.value || auth.currentUser?.uid;
      saveBookmarksCache(uid, bookmarks.value);
      deleteDoc(doc(db, "bookmarks", id)).catch((error) => {
        console.error("Error deleting bookmark:", error);
        bookmarks.value = previous;
        saveBookmarksCache(uid, bookmarks.value);
        alert("Error deleting bookmark. Please try again.");
      });
    }
  };

  const clearForm = () => {
    folderName.value = "";
    urlName.value = "";
    link.value = "";
    editingId.value = null;
  };

  const openFirstResult = () => {
    if (filteredBookmarks.value.length > 0) {
      const firstBookmark = filteredBookmarks.value[0];
      window.open(firstBookmark.link, "_blank");
    }
  };

  const signup = async () => {
    authError.value = "";
    try {
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        authEmail.value,
        authPassword.value
      );
      authUser.value = userCredential.user;
      userId.value = userCredential.user.uid;
      await setDoc(doc(db, "users", userCredential.user.uid), {
        email: normalizeEmail(userCredential.user.email),
        uid: userCredential.user.uid,
        createdAt: new Date(),
      });
      authEmail.value = "";
      authPassword.value = "";
      accountModalOpen.value = false;
      recordLoginLog(userCredential.user, true);
      await Promise.all([
        loadFriends(userCredential.user.uid),
        loadFriendRequests(userCredential.user.uid),
      ]);
    } catch (e) {
      authError.value = (e.code ? e.code + ": " : "") + e.message;
    }
  };

  const login = async () => {
    authError.value = "";
    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        authEmail.value,
        authPassword.value
      );
      authUser.value = userCredential.user;
      userId.value = userCredential.user.uid;
      authEmail.value = "";
      authPassword.value = "";
      accountModalOpen.value = false;
      recordLoginLog(userCredential.user, true);
      await Promise.all([
        loadBookmarks(userCredential.user.uid),
        loadFriends(userCredential.user.uid),
        loadFriendRequests(userCredential.user.uid),
      ]);
    } catch (e) {
      authError.value = (e.code ? e.code + ": " : "") + e.message;
    }
  };

  const loginWithGoogle = async () => {
    authError.value = "";
    try {
      const provider = new GoogleAuthProvider();
      const userCredential = await signInWithPopup(auth, provider);
      authUser.value = userCredential.user;
      userId.value = userCredential.user.uid;

      await setDoc(
        doc(db, "users", userCredential.user.uid),
        {
          email: normalizeEmail(userCredential.user.email),
          uid: userCredential.user.uid,
          createdAt: new Date(),
        },
        { merge: true }
      );

      accountModalOpen.value = false;
      recordLoginLog(userCredential.user, true);
      await Promise.all([
        loadBookmarks(userCredential.user.uid),
        loadFriends(userCredential.user.uid),
        loadFriendRequests(userCredential.user.uid),
      ]);
    } catch (e) {
      authError.value = (e.code ? e.code + ": " : "") + e.message;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      authUser.value = null;
      userId.value = null;
      bookmarks.value = [];
      bookmarksLoading.value = false;
      friends.value = [];
      friendRequests.value = [];
      friendEmail.value = "";
      shareEmail.value = "";
      selectedShareBookmarkId.value = "";
      accountModalOpen.value = false;
    } catch (e) {
      console.error("Logout error:", e);
    }
  };

  const openAccountModal = () => {
    accountActionError.value = "";
    accountActionSuccess.value = "";
    themeDropdown.value = false;
    accountModalOpen.value = true;
    if (userId.value) {
      loadFriends(userId.value);
      loadFriendRequests(userId.value);
    }
  };

  const openShareModalForBookmark = (bookmark) => {
    selectedShareBookmarkId.value = bookmark.id;
    openAccountModal();
  };

  const closeAccountModal = () => {
    accountModalOpen.value = false;
    accountActionError.value = "";
    accountActionSuccess.value = "";
  };

  const addFriendByEmail = async () => {
    accountActionError.value = "";
    accountActionSuccess.value = "";

    const uid = userId.value;
    const email = normalizeEmail(friendEmail.value);
    if (!uid || !email) {
      accountActionError.value = "Enter a valid friend email.";
      return;
    }

    if (email === normalizeEmail(authUser.value?.email)) {
      accountActionError.value = "You cannot add yourself.";
      return;
    }

    try {
      const friendUser = await findUserByEmail(email);
      if (!friendUser) {
        accountActionError.value = "No user found with this email.";
        return;
      }

      if (friends.value.some((f) => f.uid === friendUser.uid)) {
        accountActionError.value = "This user is already your friend.";
        return;
      }

      await setDoc(doc(db, "users", uid, "friendRequestsOutgoing", friendUser.uid), {
        toUid: friendUser.uid,
        toEmail: normalizeEmail(friendUser.email),
        fromUid: uid,
        fromEmail: normalizeEmail(authUser.value?.email),
        createdAt: new Date(),
      });

      await setDoc(
        doc(db, "users", friendUser.uid, "friendRequestsIncoming", uid),
        {
          fromUid: uid,
          fromEmail: normalizeEmail(authUser.value?.email),
          createdAt: new Date(),
        }
      );

      friendEmail.value = "";
      accountActionSuccess.value = `Friend request sent to ${friendUser.email}.`;
    } catch (error) {
      console.error("Error adding friend:", error);
      accountActionError.value = "Failed to send friend request.";
    }
  };

  const removeFriend = async (friendUid) => {
    const confirmed = await askConfirm({
      title: "Remove Friend",
      message: "Are you sure you want to remove this friend?",
      confirmText: "Remove",
      danger: true,
    });
    if (!confirmed) return;
    accountActionError.value = "";
    accountActionSuccess.value = "";

    const currentUid = userId.value;
    if (!currentUid || !friendUid) return;

    try {
      await deleteDoc(doc(db, "users", currentUid, "friends", friendUid));
      await deleteDoc(doc(db, "users", friendUid, "friends", currentUid));
      friends.value = friends.value.filter((f) => f.uid !== friendUid);
      accountActionSuccess.value = "Friend removed.";
    } catch (error) {
      console.error("Error removing friend:", error);
      accountActionError.value = "Failed to remove friend.";
    }
  };

  const approveFriendRequest = async (request) => {
    accountActionError.value = "";
    accountActionSuccess.value = "";

    const currentUid = userId.value;
    const currentEmail = normalizeEmail(authUser.value?.email);
    const requesterUid = request?.fromUid;
    const requesterEmail = normalizeEmail(request?.fromEmail);

    if (!currentUid || !requesterUid) return;

    try {
      await setDoc(doc(db, "users", currentUid, "friends", requesterUid), {
        uid: requesterUid,
        email: requesterEmail,
        approvedAt: new Date(),
      });

      await setDoc(doc(db, "users", requesterUid, "friends", currentUid), {
        uid: currentUid,
        email: currentEmail,
        approvedAt: new Date(),
      });

      await deleteDoc(
        doc(db, "users", currentUid, "friendRequestsIncoming", requesterUid)
      );
      await deleteDoc(
        doc(db, "users", requesterUid, "friendRequestsOutgoing", currentUid)
      );

      accountActionSuccess.value = `${requesterEmail} is now your friend.`;
      await loadFriends(currentUid);
      await loadFriendRequests(currentUid);
    } catch (error) {
      console.error("Error approving friend request:", error);
      accountActionError.value = "Failed to approve request.";
    }
  };

  const deleteFriendRequest = async (request) => {
    accountActionError.value = "";
    accountActionSuccess.value = "";

    const currentUid = userId.value;
    const requesterUid = request?.fromUid;
    if (!currentUid || !requesterUid) return;

    try {
      await deleteDoc(
        doc(db, "users", currentUid, "friendRequestsIncoming", requesterUid)
      );
      await deleteDoc(
        doc(db, "users", requesterUid, "friendRequestsOutgoing", currentUid)
      );

      friendRequests.value = friendRequests.value.filter(
        (r) => String(r.fromUid) !== String(requesterUid)
      );
      accountActionSuccess.value = "Friend request removed.";
    } catch (error) {
      console.error("Error deleting friend request:", error);
      accountActionError.value = "Failed to delete request.";
    }
  };

  const shareBookmarkByEmail = async () => {
    accountActionError.value = "";
    accountActionSuccess.value = "";

    const ownerUid = userId.value;
    const recipientEmail = normalizeEmail(shareEmail.value);
    const bookmarkId = selectedShareBookmarkId.value;

    if (!ownerUid || !bookmarkId || !recipientEmail) {
      accountActionError.value = "Select a bookmark and recipient email.";
      return;
    }

    const bookmark = bookmarks.value.find((b) => String(b.id) === String(bookmarkId));
    if (!bookmark) {
      accountActionError.value = "Bookmark not found.";
      return;
    }

    if (recipientEmail === normalizeEmail(authUser.value?.email)) {
      accountActionError.value = "You cannot share with yourself.";
      return;
    }

    try {
      const recipient = await findUserByEmail(recipientEmail);
      if (!recipient) {
        accountActionError.value = "Recipient is not registered.";
        return;
      }

      await upsertSharedBookmarkForRecipient({
        recipientUid: recipient.uid,
        senderEmail: authUser.value?.email || "",
        sourceBookmark: bookmark,
      });

      await addDoc(collection(db, "sharedBookmarks"), {
        fromUid: ownerUid,
        fromEmail: normalizeEmail(authUser.value?.email),
        toUid: recipient.uid,
        toEmail: normalizeEmail(recipient.email),
        bookmarkId: bookmark.id,
        bookmarkName: bookmark.name,
        bookmarkLink: bookmark.link,
        folderName: bookmark.folderName || "",
        createdAt: new Date(),
      });

      accountActionSuccess.value = `Shared "${bookmark.name}" with ${recipient.email}!`;
    } catch (error) {
      console.error("Error sharing bookmark:", error);
      accountActionError.value = "Failed to share bookmark.";
    }
  };

  const collapseAllFolders = () => {
    Object.keys(groupedBookmarks.value).forEach((folder) => {
      collapsedFolders.value[folder] = true;
    });
  };

  const expandAllFolders = () => {
    Object.keys(groupedBookmarks.value).forEach((folder) => {
      collapsedFolders.value[folder] = false;
    });
  };

  const toggleFolderCollapse = async (folderName) => {
    collapsedFolders.value[folderName] = !collapsedFolders.value[folderName];

    if (!collapsedFolders.value[folderName]) {
      await nextTick();
      const itemsContainer = document.querySelector(
        `[data-folder="${folderName}"] .space-y-3`
      );
      if (!itemsContainer) return;
      const items = itemsContainer.querySelectorAll(".bookmark-row");
      if (!items || items.length === 0) return;

      gsap.fromTo(
        items,
        { scale: 0.94, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.25,
          ease: "power2.out",
          stagger: 0.015,
        }
      );
    }
  };

  async function recordLoginLog(user, force = false) {
    if (!user?.uid) return;
    const sessionKey = `bkmark_login_logged_${user.uid}`;
    try {
      if (!force && sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, "1");
    } catch (e) {}

    let ip = "Unknown";
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch("https://api.ipify.org?format=json", {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.ip) ip = data.ip;
      }
    } catch (e) {
      try {
        const res2 = await fetch("https://ipapi.co/json/");
        if (res2.ok) {
          const data2 = await res2.json();
          if (data2?.ip) ip = data2.ip;
        }
      } catch (e2) {}
    }

    try {
      await addDoc(collection(db, "loginLogs"), {
        uid: user.uid,
        email: normalizeEmail(user.email),
        displayName: user.displayName || "",
        photoURL: user.photoURL || "",
        ip,
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
        provider: user.providerData?.[0]?.providerId || "password",
        timestamp: new Date(),
      });
    } catch (err) {
      console.warn("Failed to record login log:", err);
    }
  }

  function initAuth() {
    if (isAuthInitialized) return;
    isAuthInitialized = true;

    onAuthStateChanged(auth, async (user) => {
      if (user) {
        authUser.value = user;
        userId.value = user.uid;
        authLoading.value = false;
        loadBookmarks(user.uid);
        loadCustomLabels(user.uid);
        // Defer secondary queries so primary bookmarks render immediately
        setTimeout(() => {
          if (user.photoURL) {
            setDoc(doc(db, "users", user.uid), { photoURL: user.photoURL }, { merge: true }).catch(() => {});
          }
          recordLoginLog(user);
          loadPublicBookmarks();
          backfillIncomingSharedBookmarks(user.uid);
          loadFriends(user.uid);
          loadFriendRequests(user.uid);
        }, 150);
      } else {
        loadPublicBookmarks();
        authUser.value = null;
        userId.value = null;
        bookmarks.value = [];
        customLabels.value = [];
        friends.value = [];
        friendRequests.value = [];
        accountModalOpen.value = false;
        authLoading.value = false;
        bookmarksLoading.value = false;
      }
    });
  }

  return {
    bookmarks,
    bookmarksLoading,
    searchQuery,
    folderName,
    urlName,
    link,
    editingId,
    formOpen,
    formVisible,
    formEl,
    searchInput,
    authUser,
    userId,
    authLoading,
    accountModalOpen,
    themeDropdown,
    authMode,
    authEmail,
    authPassword,
    authError,
    friends,
    friendsLoading,
    friendRequests,
    requestsLoading,
    friendEmail,
    shareEmail,
    selectedShareBookmarkId,
    accountActionError,
    accountActionSuccess,
    SHARED_FOLDER_NAME,
    collapsedFolders,
    themes,
    selectedTheme,
    filteredBookmarks,
    groupedBookmarks,
    allFoldersList,
    backgroundStyle,
    previewStyle,
    selectTheme,
    loadBookmarks,
    loadFriends,
    loadFriendRequests,
    addBookmark,
    updateBookmark,
    editBookmark,
    deleteBookmark,
    clearForm,
    openFirstResult,
    signup,
    login,
    loginWithGoogle,
    logout,
    openAccountModal,
    openShareModalForBookmark,
    closeAccountModal,
    addFriendByEmail,
    removeFriend,
    approveFriendRequest,
    deleteFriendRequest,
    shareBookmarkByEmail,
    publicBookmarks,
    publicLoading,
    loadPublicBookmarks,
    publishToPublic,
    deletePublicBookmark,
    savePublicBookmark,
    commentsMap,
    commentsLoadingMap,
    loadComments,
    addComment,
    deleteComment,
    toggleLike,
    collapseAllFolders,
    expandAllFolders,
    toggleFolderCollapse,
    initAuth,
    faviconUrl,
    getDomain,
    saveBookmarksOrder,
    customLabels,
    loadCustomLabels,
    saveCustomLabels,
  };
}
