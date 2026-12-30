import * as Notifications from "expo-notifications";
import type { NotificationOpenSource, NotificationTap } from "./source";

function toTap(response: Notifications.NotificationResponse): NotificationTap {
  return {
    id: response.notification.request.identifier,
    data: response.notification.request.content.data,
  };
}

export function createNotificationOpenSource(): NotificationOpenSource {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: false,
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  return {
    subscribe(onTap) {
      const subscription = Notifications.addNotificationResponseReceivedListener((response) =>
        onTap(toTap(response)),
      );
      return () => subscription.remove();
    },
    async takeLaunchTap() {
      const response = Notifications.getLastNotificationResponse();
      return response ? toTap(response) : null;
    },
    acknowledge(tap) {
      // The navigator may have waited for host restore while a newer tap arrived.
      const current = Notifications.getLastNotificationResponse();
      if (current?.notification.request.identifier === tap.id) {
        Notifications.clearLastNotificationResponse();
      }
    },
  };
}
