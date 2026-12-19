// Perf phase 3 (JS diet): react-hot-toast used to ship in the
// initial JS of every page because the cart/favorites hooks import
// it. Toasts only fire after a shopper action, so the library now
// loads on the first toast instead. The first call also announces
// itself so ToastProvider can mount the <Toaster /> (see
// providers/toast-provider.tsx); the toast is created right after
// the library loads and the Toaster renders it as soon as it
// mounts (react-hot-toast keeps unexpired toasts in its store).
// Admin components keep importing react-hot-toast directly — the
// provider mounts the Toaster immediately on /admin routes.

export const TOAST_NEEDED_EVENT = "zayy:toast-needed";

type ToastKind = "success" | "error";

let toastModule: Promise<typeof import("react-hot-toast")> | null = null;

function loadToast() {
  if (!toastModule) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(TOAST_NEEDED_EVENT));
    }
    toastModule = import("react-hot-toast");
  }
  return toastModule;
}

function fire(kind: ToastKind, message: string) {
  loadToast()
    .then((mod) => {
      mod.toast[kind](message);
    })
    .catch(() => {});
}

export const toast = {
  success: (message: string) => fire("success", message),
  error: (message: string) => fire("error", message),
};

export default toast;
