// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useCachedQuery, FOCUS_REVALIDATE_THROTTLE_MS } from "../useCachedQuery";
import { clearCache, invalidate } from "../../services/queryCache";

let keyCounter = 0;
function uniqueKey(prefix = "test-key"): string {
  keyCounter += 1;
  return `${prefix}-${keyCounter}`;
}

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("useCachedQuery (#1807)", () => {
  beforeEach(() => {
    clearCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("fetches on mount and exposes success data", async () => {
    const fetcher = vi.fn(async () => "hello");
    const { result } = renderHook(() => useCachedQuery(uniqueKey(), fetcher));

    expect(result.current.status).toBe("pending");
    await flush();

    expect(result.current.status).toBe("success");
    expect(result.current.data).toBe("hello");
    expect(result.current.error).toBeNull();
    expect(result.current.isStale).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("serves fresh cached data on remount without refetching", async () => {
    const key = uniqueKey();
    const first = vi.fn(async () => "cached-value");
    const firstHook = renderHook(() => useCachedQuery(key, first));
    await flush();
    expect(firstHook.result.current.data).toBe("cached-value");
    firstHook.unmount();

    const second = vi.fn(async () => "should-not-fetch");
    const secondHook = renderHook(() => useCachedQuery(key, second));
    await flush();

    expect(secondHook.result.current.data).toBe("cached-value");
    expect(second).not.toHaveBeenCalled();
  });

  it("refetches when the key is invalidated elsewhere", async () => {
    const key = uniqueKey("vault");
    let value = 0;
    const fetcher = vi.fn(async () => `v${++value}`);
    const { result } = renderHook(() => useCachedQuery(key, fetcher));
    await flush();
    expect(result.current.data).toBe("v1");

    await act(async () => {
      invalidate(key);
    });
    await flush();

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.data).toBe("v2");
  });

  it("revalidates on focus at most once per 30s per key", async () => {
    vi.useFakeTimers();
    const key = uniqueKey("focus");
    const fetcher = vi.fn(async () => "data");
    renderHook(() => useCachedQuery(key, fetcher));
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    // First focus: revalidates.
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(fetcher).toHaveBeenCalledTimes(2);

    // Second focus within the throttle window: skipped.
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(fetcher).toHaveBeenCalledTimes(2);

    // After the throttle window: revalidates again.
    vi.setSystemTime(Date.now() + FOCUS_REVALIDATE_THROTTLE_MS + 1);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("revalidates when the tab becomes visible again", async () => {
    const key = uniqueKey("visibility");
    const fetcher = vi.fn(async () => "data");
    renderHook(() => useCachedQuery(key, fetcher));
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetcher).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not update state or warn when unmounted during a fetch", async () => {
    const key = uniqueKey("unmount");
    let resolveFetch!: (value: string) => void;
    const fetcher = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = renderHook(() => useCachedQuery(key, fetcher));
    unmount();

    await act(async () => {
      resolveFetch("late");
      await Promise.resolve();
    });

    expect(errorSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("unmounted"),
    );
    expect(errorSpy.mock.calls.flat().join(" ")).not.toContain("not wrapped in act");
  });

  it("drops old data immediately when the key changes", async () => {
    const keyA = uniqueKey("a");
    const keyB = uniqueKey("b");
    const fetcherA = vi.fn(async () => "A");
    let resolveB!: (value: string) => void;
    const fetcherB = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveB = resolve;
        }),
    );

    const { result, rerender } = renderHook(
      ({ k, fetcher }: { k: string; fetcher: () => Promise<string> }) =>
        useCachedQuery(k, fetcher),
      { initialProps: { k: keyA, fetcher: fetcherA } },
    );
    await flush();
    expect(result.current.data).toBe("A");

    rerender({ k: keyB, fetcher: fetcherB });
    await flush();

    expect(result.current.data).toBeUndefined();
    expect(result.current.status).toBe("pending");

    await act(async () => {
      resolveB("B");
    });
    expect(result.current.data).toBe("B");
  });

  it("keeps previous data while the new key loads when keepPreviousData is set", async () => {
    const keyA = uniqueKey("keep-a");
    const keyB = uniqueKey("keep-b");
    let resolveB!: (value: string) => void;

    const { result, rerender } = renderHook(
      ({ k, fetcher }: { k: string; fetcher: () => Promise<string> }) =>
        useCachedQuery(k, fetcher, { keepPreviousData: true }),
      { initialProps: { k: keyA, fetcher: async () => "A" } },
    );
    await flush();
    expect(result.current.data).toBe("A");

    rerender({
      k: keyB,
      fetcher: () =>
        new Promise<string>((resolve) => {
          resolveB = resolve;
        }),
    });
    await flush();

    expect(result.current.data).toBe("A");
    expect(result.current.isStale).toBe(true);

    await act(async () => {
      resolveB("B");
    });
    expect(result.current.data).toBe("B");
  });

  it("does not fetch while disabled and fetches once enabled", async () => {
    const key = uniqueKey("disabled");
    const fetcher = vi.fn(async () => "data");
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useCachedQuery(key, fetcher, { enabled }),
      { initialProps: { enabled: false } },
    );
    await flush();

    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.status).toBe("pending");
    expect(result.current.data).toBeUndefined();

    rerender({ enabled: true });
    await flush();

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.data).toBe("data");
  });

  it("exposes fetch errors and recovers on refetch", async () => {
    const key = uniqueKey("error");
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValue("recovered");
    const { result } = renderHook(() => useCachedQuery(key, fetcher));
    await flush();

    expect(result.current.status).toBe("error");
    expect(result.current.error?.message).toBe("network down");

    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.status).toBe("success");
    expect(result.current.data).toBe("recovered");
    expect(result.current.error).toBeNull();
  });
});
