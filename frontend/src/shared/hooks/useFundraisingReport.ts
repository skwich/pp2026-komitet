import { useEffect, useState } from "react";

type ReportState<T> = {
  id: string;
  report?: T;
  error?: string;
};

export function useFundraisingReport<T>(
  id: string,
  loadReport: (id: string, signal: AbortSignal) => Promise<T>,
) {
  const [state, setState] = useState<ReportState<T>>({ id });

  useEffect(() => {
    const controller = new AbortController();
    loadReport(id, controller.signal).then(
      (report) => {
        if (!controller.signal.aborted) setState({ id, report });
      },
      (failure) => {
        if (!controller.signal.aborted) {
          const error = failure instanceof Error ? failure.message : "Не удалось загрузить отчёт.";
          setState({ id, error });
        }
      },
    );
    return () => controller.abort();
  }, [id, loadReport]);

  return state.id === id ? state : { id };
}
