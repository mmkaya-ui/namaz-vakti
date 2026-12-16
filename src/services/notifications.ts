export async function sendNotification(
  title: string,
  options: NotificationOptions = {}
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const notifOptions: NotificationOptions = {
    icon: '/icons/icon-192.png',
    badge: '/icons/favicon-32.png',
    ...options
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.active) {
        await reg.showNotification(title, notifOptions);
        return;
      }
    }
  } catch {
    // Fall back to standard Notification API
  }

  try {
    new Notification(title, notifOptions);
  } catch {
    // Some mobile browsers forbid window Notification outside SW
  }
}
