import { useEffect, useState } from "react";
import { getFundraisingReport, type FundraisingReport } from "../api/FundraisingReport";

type ReportState = {
  id: string;
  report?: FundraisingReport;
  error?: string;
};

export function useFundraisingReport(id: string) {
  const [state, setState] = useState<ReportState>({ id });

  useEffect(() => {
    const controller = new AbortController();
    getFundraisingReport(id, controller.signal).then(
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
  }, [id]);

  return state.id === id ? state : { id };
}
