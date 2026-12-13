import { useEffect, useState } from "react";
import type { StreamEvent } from "../types/job";

const API_BASE = "http://127.0.0.1:8000";

export function useJobStream(jobId: string | null, onTerminalState?: () => void) {
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [latestStatus, setLatestStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      setEvents([]);
      setLatestStatus(null);
      return;
    }

    setEvents([]);
    const source = new EventSource(`${API_BASE}/jobs/${jobId}/stream`);

    source.onmessage = (event) => {
      try {
        const parsed: StreamEvent = JSON.parse(event.data);
        setLatestStatus(parsed.status);
        setEvents((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.status === parsed.status && last.message === parsed.message) {
            return prev;
          }
          return [...prev, parsed];
        });

        if (parsed.status === "COMPLETED" || parsed.status === "FAILED") {
          source.close();
          onTerminalState?.();
        }
      } catch {
        // Ignore non-JSON keep-alive frames
      }
    };

    source.onerror = () => {
      source.close();
    };

    return () => {
      source.close();
    };
  }, [jobId]);

  return { events, latestStatus };
}