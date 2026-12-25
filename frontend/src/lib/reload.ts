/** 今の URL を読み込み直す。jsdom ではできないので、テストで差し替えられるように分けてある。 */
export const reload = () => window.location.reload();
