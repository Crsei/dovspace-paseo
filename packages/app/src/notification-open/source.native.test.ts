import { beforeEach, describe, expect, it, vi } from "vitest";
import { createNotificationOpenRouter } from "./model";
import { createNotificationOpenSource } from "./source.native";

const expo = vi.hoisted(() => ({
  setNotificationHandler: vi.fn(),
  getLastNotificationResponse: vi.fn(),
  clearLastNotificationResponse: vi.fn(),
  addNotificationResponseReceivedListener: vi.fn(),
}));
vi.mock("expo-notifications", () => expo);
function response(identifier: string) {
  return {
    notification: {
      request: {
        identifier,
        content: {
          data: {
            reason: "plugin",
            serverId: "host/2",
            pluginId: "dovspace-bots-dev",
            screenId: "risk-inbox",
            url: "https://example.org",
            projectId: "PRJ-999",
            taskId: "TASK-777",
          },
        },
      },
    },
  };
}

describe("native risk notification handoff", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("does not clear a different response while an earlier tap waits for navigation", async () => {
    const source = createNotificationOpenSource();
    expo.getLastNotificationResponse.mockReturnValue(response("early"));
    const first = await source.takeLaunchTap();
    expect(first?.id).toBe("early");
    expo.getLastNotificationResponse.mockReturnValue(response("later"));
    source.acknowledge(first!);
    expect(expo.clearLastNotificationResponse).not.toHaveBeenCalled();
    const second = await source.takeLaunchTap();
    source.acknowledge(second!);
    expect(expo.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
    expo.getLastNotificationResponse.mockReturnValue(null);
    source.acknowledge(first!);
    expect(expo.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  });

  it("opens only the original risk inbox once on cold tap, replay and foreground delivery", async () => {
    const source = createNotificationOpenSource();
    const remove = vi.fn();
    expo.addNotificationResponseReceivedListener.mockReturnValue({ remove });
    expo.getLastNotificationResponse.mockReturnValue(response("cold"));
    const openRoute = vi.fn();
    const openAgent = vi.fn();
    const openTerminal = vi.fn();
    let ready = () => {};
    const pending = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const router = createNotificationOpenRouter({
      source,
      openAgent,
      openTerminal,
      openRoute,
      whenReadyToNavigate: () => pending,
    });
    const stop = router.start();
    const listener = expo.addNotificationResponseReceivedListener.mock.calls[0][0];
    listener(response("cold"));
    await Promise.resolve();
    expect(openRoute).not.toHaveBeenCalled();
    ready();
    await pending;
    await Promise.resolve();
    stop();
    const stopAgain = router.start();
    const next = expo.addNotificationResponseReceivedListener.mock.calls[1][0];
    next(response("cold"));
    expo.getLastNotificationResponse.mockReturnValue(response("warm"));
    next(response("warm"));
    await pending;
    await Promise.resolve();
    const route = "/h/host%2F2/plugin/dovspace-bots-dev/surface/risk-inbox";
    expect(openRoute.mock.calls).toEqual([[route], [route]]);
    expect(openAgent).not.toHaveBeenCalled();
    expect(openTerminal).not.toHaveBeenCalled();
    expect(expo.clearLastNotificationResponse).toHaveBeenCalledTimes(2);
    stopAgain();
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
