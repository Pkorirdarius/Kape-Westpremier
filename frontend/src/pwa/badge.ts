/** Tab/app badge count for new bookings. No-ops where the API is unavailable. */

type BadgeNavigator = {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function setPendingBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const badgeNavigator = navigator as unknown as BadgeNavigator;

  if (count > 0) {
    void badgeNavigator.setAppBadge?.(count).catch(() => undefined);
  } else {
    void badgeNavigator.clearAppBadge?.().catch(() => undefined);
  }
}
