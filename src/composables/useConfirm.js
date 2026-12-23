import { ref } from 'vue';

const isOpen = ref(false);
const title = ref('Confirm');
const message = ref('Are you sure?');
const confirmText = ref('Confirm');
const cancelText = ref('Cancel');
const isDanger = ref(true);
const showInput = ref(false);
const inputValue = ref('');
const inputPlaceholder = ref('');

let resolvePromise = null;

export function askConfirm(options = {}) {
  showInput.value = false;
  inputValue.value = '';
  inputPlaceholder.value = '';

  if (typeof options === 'string') {
    title.value = 'Confirm';
    message.value = options;
    confirmText.value = 'Confirm';
    cancelText.value = 'Cancel';
    isDanger.value = true;
  } else {
    title.value = options.title || 'Confirm';
    message.value = options.message || 'Are you sure?';
    confirmText.value = options.confirmText || 'Confirm';
    cancelText.value = options.cancelText || 'Cancel';
    isDanger.value = options.danger !== undefined ? options.danger : true;
  }

  isOpen.value = true;

  return new Promise((resolve) => {
    resolvePromise = resolve;
  });
}

export function askPrompt(options = {}) {
  title.value = options.title || 'Enter Message';
  message.value = options.message || '';
  confirmText.value = options.confirmText || 'Confirm';
  cancelText.value = options.cancelText || 'Cancel';
  isDanger.value = options.danger !== undefined ? options.danger : false;
  showInput.value = true;
  inputValue.value = options.initialValue || '';
  inputPlaceholder.value = options.placeholder || 'Type a message...';

  isOpen.value = true;

  return new Promise((resolve) => {
    resolvePromise = resolve;
  });
}

export function useConfirm() {
  function confirmAction() {
    isOpen.value = false;
    if (resolvePromise) {
      resolvePromise(showInput.value ? { confirmed: true, value: inputValue.value } : true);
      resolvePromise = null;
    }
  }

  function cancelAction() {
    isOpen.value = false;
    if (resolvePromise) {
      resolvePromise(showInput.value ? { confirmed: false, value: '' } : false);
      resolvePromise = null;
    }
  }

  return {
    isOpen,
    title,
    message,
    confirmText,
    cancelText,
    isDanger,
    showInput,
    inputValue,
    inputPlaceholder,
    askConfirm,
    askPrompt,
    confirmAction,
    cancelAction,
  };
}
