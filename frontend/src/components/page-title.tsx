/** ブラウザーのタブに出す名前。条件が変わると一緒に変わるように、画面の中に置く。 */
export function PageTitle({ name }: { name: string }) {
  return <title>{`${name} | TechInsight`}</title>;
}
