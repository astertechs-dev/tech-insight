/**
 * あとから結果を決められる Promise。遅い返事を再現するときに使う。
 *
 * `Promise.withResolvers` と同じ形。新しい機能なので、画面のコードと同じ型の検査では使えない。
 */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}
