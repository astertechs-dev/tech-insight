import { Component, type ComponentPropsWithoutRef, createRef } from "react";

/**
 * 中を操作していた人の現在地を、操作していたものが画面から消えても、近くに残す枠。
 *
 * 何もしないと、現在地はページ全体に戻り、どこを操作していたのかが分からなくなる。
 * 枠を重ねたときは、消えずに残った枠のうち、いちばん内側に移す。
 *
 * 消える直前の現在地を知るには `getSnapshotBeforeUpdate` が要り、同じことのできる Hook はない。
 */
export class KeepPlace extends Component<ComponentPropsWithoutRef<"div">> {
  private readonly frame = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(): boolean {
    return this.frame.current?.contains(document.activeElement) ?? false;
  }

  componentDidUpdate(_props: unknown, _state: unknown, wasInside: boolean) {
    if (wasInside && document.activeElement === document.body) {
      this.frame.current?.focus({ preventScroll: true });
    }
  }

  render() {
    const { className = "", ...props } = this.props;
    return (
      <div ref={this.frame} tabIndex={-1} className={`outline-none ${className}`} {...props} />
    );
  }
}
