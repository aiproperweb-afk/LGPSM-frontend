// The Excel file that is loading right now (being read, or being uploaded), shared by every page that takes one: while it loads, no
// other file can be added, to this session or any other. It lasts exactly as long as the work does.
export interface ExcelLoading { name: string }

let current: ExcelLoading | null = null;
let running = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const excelLoading = (): ExcelLoading | null => current;

export function onExcelLoadingChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Shows the loading bar for as long as `work` takes, whether it succeeds or not */
export async function whileLoadingExcel<T>(name: string, work: () => Promise<T>): Promise<T> {
  running += 1;
  if (!current) current = { name };
  changed();
  try {
    // let the bar be drawn before the work starts: reading a large sheet keeps the page busy
    await new Promise((resolve) => setTimeout(resolve, 30));
    return await work();
  } finally {
    running -= 1;
    if (!running) current = null;
    changed();
  }
}
