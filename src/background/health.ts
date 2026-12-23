/** Runs a request to a source (a place for counting failures, one day). */
export const tracked = <T>(_source: string, run: () => Promise<T>): Promise<T> => run();
