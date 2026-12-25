import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cover, sizeOf, Thumbnail } from "./thumbnail";

describe("Thumbnail", () => {
  it("技術の名前を書き、背景にはじめの 2 文字を置く。読み上げには使わない", () => {
    const article = { title: "Automating Docker: Zero-downtime", category: "DevOps" };
    const { container } = render(<Thumbnail article={article} />);

    const frame = container.firstElementChild!;
    expect([...frame.children].map((part) => part.textContent)).toEqual(["Do", "Docker"]);
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(frame).toHaveClass("bg-devops");
  });

  it("技術の名前を読み取れなければ、カテゴリの名前を書く。知らないカテゴリは灰色にする", () => {
    const { container } = render(<Thumbnail article={{ title: "日報", category: "Mobile" }} />);

    expect(container.firstElementChild!.lastElementChild).toHaveTextContent("Mobile");
    expect(container.firstElementChild).toHaveClass("bg-control");
  });
});

describe("Cover", () => {
  it("題名の、はじめの半分を入れる", () => {
    const article = { title: "Automating Docker: Zero-downtime", category: "DevOps" };
    const { container } = render(<Cover article={article} />);

    expect(container).toHaveTextContent(/^Automating Docker$/);
  });
});

describe("sizeOf", () => {
  it("短い名前は同じ大きさにそろえ、長い名前や日本語は、枠に収まるように小さくする", () => {
    expect(sizeOf("AWS")).toBe(15);
    expect(sizeOf("Hugging Face")).toBeLessThan(15);
    expect(sizeOf("プロジェクト管理")).toBeCloseTo(10.5);
    expect(sizeOf("長".repeat(100))).toBe(6);
  });
});
